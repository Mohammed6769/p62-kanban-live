// Live sync over WebSocket (D-006, C-001).
import type { Server } from 'node:http';
import type pg from 'pg';
import { WebSocket, WebSocketServer } from 'ws';
import { z } from 'zod';
import { findAction } from './actions.ts';
import { hashToken, sessionUser } from './auth.ts';
import { AppError, toAppError } from './errors.ts';
import { eventsAfter, lastSeq } from './events.ts';
import { presenceList, type Present } from './presence.ts';
import { id, parse, text } from './validate.ts';
import type { Published } from './write.ts';

const REPLAY_PAGE = 500;
const CLOSE = { badHello: 4400, unauthorized: 4401, timeout: 4408 };

const helloSchema = z.object({ type: z.literal('hello'), token: text(200), lastSeq: z.int().nonnegative().optional() });
const viewSchema = z.object({ cardId: id.nullable() });

type Connection = Present & {
  socket: WebSocket;
  tokenHash: string;
  /** seq of the last event sent on this socket */
  cursor: number;
  /** outgoing events and notifications, one at a time, so order is kept */
  outbox: Promise<void>;
};

const send = (socket: WebSocket, message: unknown) => {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
};

export function createHub(server: Server, pool: pg.Pool, timeoutMs: number) {
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 100_000 });
  const connections = new Set<Connection>();
  let lastPresence = '';

  function broadcastPresence(joined?: Connection) {
    const users = presenceList(connections);
    const serialized = JSON.stringify(users);
    const changed = serialized !== lastPresence;
    lastPresence = serialized;
    for (const c of changed ? connections : joined ? [joined] : []) send(c.socket, { type: 'presence', users });
  }

  function drop(connection: Connection, code: number) {
    if (connections.delete(connection)) broadcastPresence();
    connection.socket.close(code);
  }

  /** Re-reads the session and role. Closes the socket when the session is gone. */
  async function refresh(connection: Connection): Promise<boolean> {
    const user = await sessionUser(pool, connection.tokenHash);
    if (!user) {
      drop(connection, CLOSE.unauthorized);
      return false;
    }
    connection.username = user.username;
    connection.role = user.role;
    return true;
  }

  function queue(connection: Connection, task: () => Promise<void>): Promise<void> {
    connection.outbox = connection.outbox
      .then(async () => { if (connections.has(connection) && await refresh(connection)) await task(); })
      .catch((error) => { console.error(error); drop(connection, 1011); });
    return connection.outbox;
  }

  /** Sends every logged event after the cursor. Replay and live delivery are the same path. */
  const pump = (connection: Connection) => queue(connection, async () => {
    for (;;) {
      const events = await eventsAfter(pool, connection.cursor, REPLAY_PAGE);
      for (const event of events) {
        send(connection.socket, { type: 'event', event });
        connection.cursor = event.seq;
      }
      if (events.length < REPLAY_PAGE) return;
    }
  });

  /** `joined` runs as soon as the connection exists, so a close or timeout during replay removes it. */
  async function hello(socket: WebSocket, message: unknown, joined: (connection: Connection) => void): Promise<void> {
    const parsed = helloSchema.safeParse(message);
    if (!parsed.success) return void socket.close(CLOSE.badHello);
    const tokenHash = hashToken(parsed.data.token);
    const user = await sessionUser(pool, tokenHash);
    if (!user) return void socket.close(CLOSE.unauthorized);
    const head = await lastSeq(pool);
    if ((parsed.data.lastSeq ?? 0) > head) {
      send(socket, { type: 'error', error: new AppError('invalid', 'lastSeq is ahead of the server. Reload the board.') });
      return void socket.close(CLOSE.badHello);
    }
    if (socket.readyState !== WebSocket.OPEN) return;
    const connection: Connection = {
      socket, tokenHash, userId: user.id, username: user.username, role: user.role, cardId: null,
      cursor: parsed.data.lastSeq ?? head, outbox: Promise.resolve(),
    };
    send(socket, { type: 'ready', user, lastSeq: head });
    connections.add(connection);
    joined(connection);
    await pump(connection);
    send(socket, { type: 'replay.done' });
    if (connections.has(connection)) broadcastPresence(connection);
  }

  async function handle(connection: Connection, message: any) {
    const requestId = typeof message?.requestId === 'string' ? message.requestId : undefined;
    try {
      const user = await sessionUser(pool, connection.tokenHash);
      if (!user) return drop(connection, CLOSE.unauthorized);
      if (message?.type === 'heartbeat') {
        await refresh(connection);
        send(connection.socket, { type: 'heartbeat.ack' });
        broadcastPresence();
      } else if (message?.type === 'presence.view') {
        connection.cardId = parse(viewSchema, message).cardId;
        broadcastPresence();
      } else {
        const { result, published } = await findAction(message?.type)(pool, user, message);
        send(connection.socket, { type: 'ok', requestId, result });
        publish(published);
      }
    } catch (error) {
      send(connection.socket, { type: 'error', requestId, error: toAppError(error) });
    }
  }

  wss.on('connection', (socket) => {
    let connection: Connection | undefined;
    let inbox = Promise.resolve();
    // Silence for the whole timeout, before or after hello, closes the socket.
    const silence = setTimeout(() => (connection ? drop(connection, CLOSE.timeout) : socket.close(CLOSE.timeout)), timeoutMs);
    let greeted = false;

    socket.on('message', (data) => {
      if (greeted) silence.refresh();
      greeted = true;
      inbox = inbox.then(async () => {
        let message: unknown;
        try {
          message = JSON.parse(String(data));
        } catch {
          return send(socket, { type: 'error', error: new AppError('invalid', 'Messages must be JSON.') });
        }
        if (connection) return handle(connection, message);
        await hello(socket, message, (joined) => {
          connection = joined;
          silence.refresh();
        });
      }).catch((error) => { console.error(error); socket.close(1011); });
    });
    socket.on('error', () => socket.terminate());
    socket.on('close', () => {
      clearTimeout(silence);
      if (connection && connections.delete(connection)) broadcastPresence();
    });
  });

  /** Call after a commit: pushes new events to everyone and notifications to their recipients. */
  function publish({ notifications }: Published) {
    for (const connection of connections) {
      void pump(connection);
      for (const { userId, ...notification } of notifications) {
        if (userId === connection.userId) {
          void queue(connection, async () => send(connection.socket, { type: 'notification', notification }));
        }
      }
    }
  }

  return {
    publish,
    closeSession(tokenHash: string) {
      for (const c of connections) if (c.tokenHash === tokenHash) drop(c, CLOSE.unauthorized);
    },
    async close() {
      const pending = [...connections].map((c) => c.outbox);
      connections.clear();
      for (const socket of wss.clients) socket.terminate();
      wss.close();
      await Promise.all(pending);
    },
  };
}

export type Hub = ReturnType<typeof createHub>;
