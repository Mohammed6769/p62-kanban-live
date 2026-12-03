import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ApiError, messageOf, type Api } from './lib/api.ts';
import { coalesce, createNotificationFeed } from './lib/async.ts';
import { createDraftStore, type Draft, type DraftStore } from './lib/drafts.ts';
import { noFilters, type Filters } from './lib/filters.ts';
import { connectLive, type Live, type Status } from './lib/live.ts';
import { optimisticPosition } from './lib/order.ts';
import { canEdit, needsMoveConfirm } from './lib/permissions.ts';
import { applyCard, applyEvent, fromSnapshot, type BoardState } from './lib/store.ts';
import { syncDrafts } from './lib/sync.ts';
import type { Card, Notification, Present, Snapshot, User, WorkspaceInfo } from './lib/types.ts';
import { Confirm } from './components/ui.tsx';

type Move = { card: Card; toColumnId: string; afterCardId: string | null };

type Workspace = {
  api: Api;
  me: User;
  updateMe(patch: Partial<User>): void;
  signOut(): void;
  workspaces: WorkspaceInfo[];
  boardName: string;
  reloadWorkspaces(): void;
  switchWorkspace(boardId: string): void;
  board: BoardState | null;
  boardError: string;
  loadBoard(): void;
  applyReply(card: Card): void;
  users: User[];
  loadUsers(): void;
  status: Status;
  online: boolean;
  disconnected: boolean;
  backOnline: boolean;
  presence: Present[];
  view(cardId: string | null): void;
  notifications: Notification[] | null;
  notificationsError: string;
  loadNotifications(): void;
  markRead(notificationId: string): Promise<void>;
  markAllRead(): Promise<void>;
  drafts: DraftStore;
  draftList: Draft[];
  reviewing: string | null;
  review(cardId: string | null): void;
  moving: Record<string, { columnId: string; position: string }>;
  move(card: Card, toColumnId: string, afterCardId: string | null): void;
  rejected: string;
  dismissRejected(): void;
  filters: Filters;
  setFilters(filters: Filters): void;
  unsent: Map<string, unknown>;
};

const Context = createContext<Workspace | null>(null);
export const useWorkspace = () => useContext(Context)!;

type Props = {
  api: Api; token: string; user: User; onSessionEnded(): void; signOut(): void; onSwitch(boardId: string): void; children: ReactNode;
};

export function WorkspaceProvider({ api, token, user, onSessionEnded, signOut, onSwitch, children }: Props) {
  const [me, setMe] = useState(user);
  const meRef = useRef(me);
  meRef.current = me;
  const [board, setBoard] = useState<BoardState | null>(null);
  const boardRef = useRef<BoardState | null>(null);
  const [boardError, setBoardError] = useState('');
  const [users, setUsers] = useState<User[]>([]);
  const [workspaces, setWorkspaces] = useState<WorkspaceInfo[]>([]);
  const [status, setStatus] = useState<Status>(navigator.onLine ? 'connecting' : 'offline');
  const [backOnline, setBackOnline] = useState(false);
  const [presence, setPresence] = useState<Present[]>([]);
  const [notifications, setNotifications] = useState<Notification[] | null>(null);
  const [notificationsError, setNotificationsError] = useState('');
  const [reviewing, setReviewing] = useState<string | null>(null);
  const [moving, setMoving] = useState<Workspace['moving']>({});
  const [confirming, setConfirming] = useState<Move | null>(null);
  const [rejected, setRejected] = useState('');
  const [filters, setFilters] = useState<Filters>(noFilters);
  const live = useRef<Live | null>(null);
  const viewing = useRef<string | null>(null);
  const feed = useRef(createNotificationFeed()).current;
  const unsent = useRef(new Map<string, unknown>()).current;

  const drafts = useMemo(() => createDraftStore(localStorage, user.id), [user.id]);
  const draftList = useSyncExternalStore(drafts.subscribe, drafts.all);

  useEffect(() => {
    if (board) drafts.pruneLabels(board.labels.map((l) => l.id));
  }, [board?.labels, drafts]);

  const update = useCallback((change: (state: BoardState) => BoardState) => {
    if (!boardRef.current) return;
    boardRef.current = change(boardRef.current);
    setBoard(boardRef.current);
  }, []);
  const applyReply = useCallback((card: Card) => update((state) => applyCard(state, card)), [update]);

  const loadUsers = useCallback(() => {
    api<{ users: User[] }>('GET', '/api/users').then((r) => {
      setUsers(r.users);
      const self = r.users.find((u) => u.id === meRef.current.id);
      const access = (u: User) => JSON.stringify([u.role, u.permissions, u.customRole]);
      if (self && access(self) !== access(meRef.current)) {
        setMe((current) => ({ ...current, role: self.role, permissions: self.permissions, customRole: self.customRole }));
      }
    }).catch(() => {});
  }, [api]);

  const loadNotifications = useCallback(() => {
    if (meRef.current.role === 'guest') return;
    setNotificationsError('');
    const request = feed.begin();
    api<{ notifications: Notification[] }>('GET', '/api/notifications')
      .then((r) => { if (request.isCurrent()) setNotifications((list) => request.merge(r.notifications, list ?? [])); })
      .catch((error) => { if (request.isCurrent()) setNotificationsError(messageOf(error)); });
  }, [api, feed]);

  const fetchSnapshot = useCallback(async () => {
    boardRef.current = fromSnapshot(await api<Snapshot>('GET', '/api/board'));
    setBoard(boardRef.current);
  }, [api]);

  const sync = useMemo(() => coalesce(async () => {
    if (meRef.current.role === 'guest') return;
    const { saved } = await syncDrafts({
      store: drafts,
      fetchCard: async (id) => (await api<{ card: Card }>('GET', `/api/cards/${id}`)).card,
      canEdit: (card) => canEdit(meRef.current, card, boardRef.current!.columns),
      save: async (cardId, version, changes) =>
        (await api<{ card: Card }>('PATCH', `/api/cards/${cardId}`, { version, changes })).card,
    });
    saved.forEach(applyReply);
  }), [api, drafts, applyReply]);

  const reloadWorkspaces = useCallback(() => {
    api<{ workspaces: WorkspaceInfo[] }>('GET', '/api/workspaces').then((r) => setWorkspaces(r.workspaces)).catch(() => {});
  }, [api]);
  useEffect(reloadWorkspaces, [reloadWorkspaces]);

  const [loadAttempt, setLoadAttempt] = useState(0);
  useEffect(() => {
    let stopped = false;
    let wasDisconnected = false;
    let hideBackOnline: ReturnType<typeof setTimeout>;
    const goOffline = () => live.current?.offline();
    const goOnline = () => live.current?.online();
    setBoardError('');

    fetchSnapshot().then(() => {
      if (stopped) return;
      loadUsers();
      loadNotifications();
      live.current = connectLive({
        url: `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`,
        token,
        boardId: user.boardId ?? undefined,
        lastSeq: () => boardRef.current!.lastSeq,
        onStatus(next) {
          setStatus(next);
          if (next !== 'online') {
            wasDisconnected = next !== 'connecting';
            setBackOnline(false);
            return;
          }
          if (wasDisconnected) {
            setBackOnline(true);
            clearTimeout(hideBackOnline);
            hideBackOnline = setTimeout(() => setBackOnline(false), 5000);
          }
          wasDisconnected = false;
          loadUsers();
          loadNotifications();
          void sync();
        },
        onReady: (next) => setMe(next),
        onEvent: (event) => update((state) => applyEvent(state, event)),
        onPresence(list) {
          setPresence(list);
          const own = list.find((p) => p.id === user.id);
          if (own && own.role !== meRef.current.role) setMe((current) => ({ ...current, role: own.role }));
        },
        onNotification: (n) => {
          feed.arrived(n.id);
          setNotifications((list) => [n, ...(list ?? []).filter((x) => x.id !== n.id)]);
        },
        onSessionEnded,
        onReload: () => { fetchSnapshot().catch(() => {}); },
      });
      live.current.view(viewing.current);
      if (!navigator.onLine) goOffline();
      addEventListener('offline', goOffline);
      addEventListener('online', goOnline);
    }).catch((error) => { if (!stopped) setBoardError(messageOf(error)); });

    return () => {
      stopped = true;
      clearTimeout(hideBackOnline);
      removeEventListener('offline', goOffline);
      removeEventListener('online', goOnline);
      live.current?.stop();
      live.current = null;
    };
  }, [token, user.id, user.boardId, loadAttempt, fetchSnapshot, loadUsers, loadNotifications, sync, update, onSessionEnded]);

  const view = useCallback((cardId: string | null) => {
    viewing.current = cardId;
    live.current?.view(cardId);
  }, []);

  const perform = useCallback(async ({ card, toColumnId, afterCardId }: Move) => {
    const inColumn = Object.values(boardRef.current!.cards).filter((c) => c.columnId === toColumnId);
    setRejected('');
    setMoving((all) => ({ ...all, [card.id]: { columnId: toColumnId, position: optimisticPosition(inColumn, card.id, afterCardId) } }));
    try {
      const result = await api<{ card: Card }>('POST', `/api/cards/${card.id}/move`, { version: card.version, toColumnId, afterCardId });
      drafts.rebase(card.id, card.version, result.card.version);
      applyReply(result.card);
    } catch (error) {
      if (error instanceof ApiError && error.current) applyReply(error.current);
      setRejected(messageOf(error));
    } finally {
      setMoving(({ [card.id]: _, ...rest }) => rest);
    }
  }, [api, drafts, applyReply]);

  const move = useCallback((card: Card, toColumnId: string, afterCardId: string | null) => {
    const next = { card, toColumnId, afterCardId };
    if (needsMoveConfirm(card, toColumnId, boardRef.current!.columns)) setConfirming(next);
    else void perform(next);
  }, [perform]);

  const markRead = useCallback(async (notificationId: string) => {
    await api('POST', `/api/notifications/${notificationId}/read`, {});
    setNotifications((list) => list?.map((n) => (n.id === notificationId ? { ...n, readAt: n.readAt ?? new Date().toISOString() } : n)) ?? null);
  }, [api]);
  const markAllRead = useCallback(async () => {
    await api('POST', '/api/notifications/read-all', {});
    setNotifications((list) => list?.map((n) => ({ ...n, readAt: n.readAt ?? new Date().toISOString() })) ?? null);
  }, [api]);

  const value: Workspace = {
    api, me, updateMe: (patch) => { setMe((current) => ({ ...current, ...patch })); loadUsers(); }, signOut, workspaces, boardName: workspaces.find((x) => x.id === user.boardId)?.name ?? '', reloadWorkspaces, switchWorkspace: onSwitch, board, boardError, loadBoard: () => setLoadAttempt((n) => n + 1), applyReply,
    users, loadUsers, status, online: status === 'online',
    disconnected: status === 'offline' || status === 'reconnecting', backOnline, presence, view,
    notifications, notificationsError, loadNotifications, markRead, markAllRead,
    drafts, draftList, reviewing, review: setReviewing, moving, move, rejected, dismissRejected: () => setRejected(''),
    filters, setFilters, unsent,
  };

  return (
    <Context.Provider value={value}>
      {children}
      {confirming && (
        <Confirm
          title="Move card"
          message={`Move this card out of ${board?.columns.find((c) => c.id === confirming.card.columnId)?.name}? It will no longer count as delivered.`}
          action="Move card"
          disabled={status !== 'online'}
          onCancel={() => setConfirming(null)}
          onConfirm={() => { setConfirming(null); void perform(confirming); }}
        />
      )}
    </Context.Provider>
  );
}
