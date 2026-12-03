import type { BoardEvent, Notification, Present, User } from './types.ts';

export type Status = 'connecting' | 'online' | 'reconnecting' | 'offline';

type SocketLike = {
  send(data: string): void;
  close(): void;
  onopen?: any;
  onmessage?: any;
  onclose?: any;
};

type Options = {
  url: string;
  token: string;
  boardId?: string;
  lastSeq(): number;
  socket?: (url: string) => SocketLike;
  onStatus(status: Status): void;
  onReady(user: User): void;
  onEvent(event: BoardEvent): void;
  onPresence(users: Present[]): void;
  onNotification(notification: Notification): void;
  onSessionEnded(): void;
  onReload(): void;
};

const HEARTBEAT_MS = 10_000;
const SILENCE_MS = 25_000;
const MAX_WAIT_MS = 10_000;

export function connectLive(options: Options) {
  const open = options.socket ?? ((url: string) => new WebSocket(url) as SocketLike);
  let socket: SocketLike | undefined;
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let attempts = 0;
  let heard = 0;
  let viewing: string | null = null;
  let ready = false;

  const send = (message: unknown) => socket?.send(JSON.stringify(message));

  function release() {
    clearInterval(heartbeat);
    clearTimeout(retry);
    if (socket) {
      socket.onopen = socket.onmessage = socket.onclose = undefined;
      socket.close();
    }
    socket = undefined;
    ready = false;
  }

  function reconnect() {
    release();
    options.onStatus('reconnecting');
    retry = setTimeout(connect, Math.min(500 * 2 ** attempts++, MAX_WAIT_MS));
  }

  function connect() {
    release();
    const current = open(options.url);
    socket = current;
    heard = Date.now();
    heartbeat = setInterval(() => {
      if (Date.now() - heard >= SILENCE_MS) return reconnect();
      if (ready) send({ type: 'heartbeat' });
    }, HEARTBEAT_MS);
    current.onopen = () => send({ type: 'hello', token: options.token, boardId: options.boardId, lastSeq: options.lastSeq() });
    current.onmessage = ({ data }: { data: string }) => {
      heard = Date.now();
      const message = JSON.parse(data);
      if (message.type === 'ready') options.onReady(message.user);
      else if (message.type === 'event') options.onEvent(message.event);
      else if (message.type === 'presence') options.onPresence(message.users);
      else if (message.type === 'notification') options.onNotification(message.notification);
      else if (message.type === 'error' && message.error?.code === 'invalid' && !ready) options.onReload();
      else if (message.type === 'replay.done') {
        ready = true;
        attempts = 0;
        if (viewing) send({ type: 'presence.view', cardId: viewing });
        options.onStatus('online');
      }
    };
    current.onclose = ({ code }: { code: number }) => {
      if (code !== 4401) return reconnect();
      release();
      options.onSessionEnded();
    };
  }

  connect();
  return {
    view(cardId: string | null) {
      viewing = cardId;
      if (ready) send({ type: 'presence.view', cardId });
    },
    offline() {
      release();
      options.onStatus('offline');
    },
    online() {
      attempts = 0;
      options.onStatus('reconnecting');
      connect();
    },
    stop: release,
  };
}

export type Live = ReturnType<typeof connectLive>;
