import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { messageOf, type Api } from '../lib/api.ts';
import type { User, WorkspaceInfo } from '../lib/types.ts';
import { AuthShowcase } from '../components/AuthShowcase.tsx';
import { Avatar, Banner, ErrorBlock, ROLE_NAMES, Skeleton } from '../components/ui.tsx';
import { ThemeToggle } from '../components/ThemeToggle.tsx';
import { Link } from '../components/Link.tsx';

type Props = { api: Api; user: User; onOpen(boardId: string): void; signOut(): void };

export function Hub({ api, user, onOpen, signOut }: Props) {
  const [boards, setBoards] = useState<WorkspaceInfo[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const load = useCallback(() => {
    setLoadFailed(false);
    api<{ workspaces: WorkspaceInfo[] }>('GET', '/api/workspaces').then((r) => setBoards(r.workspaces)).catch(() => setLoadFailed(true));
  }, [api]);
  useEffect(load, [load]);

  return (
    <main className="auth">
      <AuthShowcase />
      <section className="auth-side">
        <div className="auth-form wide stack">
          <header className="stack">
            <div className="row">
              <h1 className="grow">Your boards</h1>
              <ThemeToggle />
              {user.siteAdmin && <Link to="/site-admin" className="button">Site admin</Link>}
              <button type="button" onClick={signOut}>Sign out</button>
            </div>
            <p className="muted row"><Avatar size="sm" user={user} />Signed in as {user.displayName}. Open a board, create one or join with a code.</p>
          </header>
          {loadFailed && <ErrorBlock message="Could not load your boards." onRetry={load} />}
          {boards?.length === 0 && <p className="muted">You are not in a workspace yet. Join one with an invite code, or create your own.</p>}
          {!boards ? !loadFailed && <Skeleton label="Loading boards" /> : (
            <ul className="hub-boards" aria-label="Your boards">
              {boards.map((board) => (
                <li key={board.id} className="hub-board">
                  <div className="stack">
                    <h3>{board.name}</h3>
                    <div className="hub-meta caption muted">
                      <span className={`label label-${board.role === 'coordinator' ? 'purple' : board.role === 'member' ? 'blue' : 'gray'}`}>{ROLE_NAMES[board.role]}</span>
                      <span>{board.cardCount} {board.cardCount === 1 ? 'card' : 'cards'}</span>
                      <span>{board.memberCount} {board.memberCount === 1 ? 'member' : 'members'}</span>
                    </div>
                  </div>
                  <button type="button" className="primary" aria-label={`Open ${board.name}`} onClick={() => onOpen(board.id)}>Open</button>
                </li>
              ))}
            </ul>
          )}
          <div className="hub-forms">
            <CreateBoard api={api} onOpen={onOpen} />
            <JoinBoard api={api} onOpen={onOpen} />
          </div>
        </div>
      </section>
    </main>
  );
}

function useAction(run: () => Promise<WorkspaceInfo>, done: (board: WorkspaceInfo) => void) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState('');
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setFailure('');
    try {
      done(await run());
    } catch (error) {
      setFailure(messageOf(error));
      setBusy(false);
    }
  }
  return { busy, failure, submit };
}

function CreateBoard({ api, onOpen }: { api: Api; onOpen(boardId: string): void }) {
  const [name, setName] = useState('');
  const { busy, failure, submit } = useAction(
    async () => (await api<{ workspace: WorkspaceInfo }>('POST', '/api/workspaces', { name: name.trim() })).workspace,
    (board) => onOpen(board.id));
  const ready = name.trim().length >= 2;
  return (
    <form className="panel stack" aria-label="Create new Kanban board" onSubmit={(e) => void submit(e)}>
      <h2>Create new Kanban board</h2>
      <label className="field">Board name
        <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="e.g. Product roadmap" />
      </label>
      <p className="caption muted">2 to 60 characters. You become its Coordinator.</p>
      {failure && <ErrorBlock message={failure} />}
      <button type="submit" className="primary" disabled={!ready || busy}>{busy ? 'Creating…' : 'Create board'}</button>
    </form>
  );
}

function JoinBoard({ api, onOpen }: { api: Api; onOpen(boardId: string): void }) {
  const [code, setCode] = useState('');
  const { busy, failure, submit } = useAction(
    async () => (await api<{ workspace: WorkspaceInfo }>('POST', '/api/workspaces/join', { code: code.trim() })).workspace,
    (board) => onOpen(board.id));
  return (
    <form className="panel stack" aria-label="Join a board with code" onSubmit={(e) => void submit(e)}>
      <h2>Join a board with code</h2>
      <label className="field">Join code
        <input value={code} maxLength={40} autoCapitalize="characters" onChange={(e) => setCode(e.target.value)} placeholder="KRO-XXXX" />
      </label>
      <Banner tone="info" icon="sync">You join as a Guest. The board&apos;s Coordinator can change your role.</Banner>
      {failure && <ErrorBlock message={failure} />}
      <button type="submit" className="primary" disabled={!code.trim() || busy}>{busy ? 'Joining…' : 'Join board'}</button>
    </form>
  );
}
