import type { IncomingMessage, ServerResponse } from 'node:http';
import type pg from 'pg';
import { findAction } from './actions.ts';
import * as auth from './auth.ts';
import { getArchived, getBoard, getCard } from './cards.ts';
import { AppError, toAppError } from './errors.ts';
import type { LoginLimit } from './login-limit.ts';
import { listNotifications } from './notifications.ts';
import * as roles from './roles.ts';
import type { User } from './permissions.ts';
import { id } from './validate.ts';
import * as spaces from './workspaces.ts';
import type { Hub } from './ws.ts';

const MAX_BODY = 100_000;
const MAX_AVATAR_BODY = 1_600_000;

async function readBody(req: IncomingMessage, limit = MAX_BODY): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new AppError('invalid', 'The request is too large.');
    chunks.push(chunk);
  }
  if (!size) return {};
  let body: unknown;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new AppError('invalid', 'The request body must be JSON.');
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new AppError('invalid', 'The request body must be a JSON object.');
  }
  return body as Record<string, unknown>;
}

/** The web proxy sets X-Real-IP. The API must be reachable only through it or from localhost. */
function clientIp(req: IncomingMessage): string {
  return String(req.headers['x-real-ip'] ?? req.socket.remoteAddress ?? '');
}

type Request = { user: User; tokenHash: string; body: Record<string, unknown>; param: string };
type Reply = { status?: number; body?: unknown };
type Route = [method: string, path: RegExp, run: (request: Request) => Promise<Reply>];

const path = (pattern: string) => new RegExp(`^${pattern.replace(':id', '([^/]+)')}$`);

export function createHandler(pool: pg.Pool, hub: () => Hub, loginLimit: LoginLimit) {
  /** A route for a shared action; `key` names the field the :id in the path fills. */
  const change = (method: string, pattern: string, type: string, key?: string): Route =>
    [method, path(pattern), async ({ user, body, param }) => {
      const { result, published } = await findAction(type)(pool, user, key ? { ...body, [key]: param } : body);
      hub().publish(published);
      return { body: result };
    }];
  const read = (pattern: string, run: (request: Request) => Promise<unknown>): Route =>
    ['GET', path(pattern), async (request) => ({ body: await run(request) })];

  const routes: Route[] = [
    ['POST', path('/api/auth/logout'), async ({ tokenHash }) => {
      await auth.logout(pool, tokenHash);
      hub().closeSession(tokenHash);
      return { status: 204 };
    }],
    read('/api/me', async ({ user }) => ({ user })),
    read('/api/users', ({ user }) => auth.listUsers(pool, user)),
    read('/api/workspaces', ({ user }) => spaces.listWorkspaces(pool, user.id)),
    read('/api/workspaces/current', ({ user }) => spaces.currentWorkspace(pool, user)),
    ['POST', path('/api/workspaces'), async ({ user, body }) => ({ status: 201, body: await spaces.createNamedWorkspace(pool, user, body) })],
    ['PATCH', path('/api/workspaces/current'), async ({ user, body }) => ({ body: await spaces.renameWorkspace(pool, user, body) })],
    ['POST', path('/api/workspaces/join'), async ({ user, body }) => ({ body: await spaces.joinWorkspace(pool, user, body) })],
    ['POST', path('/api/workspaces/join-code/regenerate'), async ({ user }) => ({ body: await spaces.regenerateJoinCode(pool, user) })],
    ['PUT', path('/api/me/avatar'), async ({ user, body }) => ({ body: await spaces.setAvatar(pool, user, body) })],
    ['DELETE', path('/api/me/avatar'), async ({ user }) => ({ body: await spaces.setAvatar(pool, user, { avatarUrl: null }) })],
    read('/api/board', ({ user }) => getBoard(pool, user.boardId)),
    read('/api/cards/archived', ({ user }) => getArchived(pool, user.boardId)),
    read('/api/cards/:id', async ({ user, param }) => {
      if (!id.safeParse(param).success) throw new AppError('not_found', 'This card is not available.');
      return getCard(pool, user.boardId, param);
    }),
    read('/api/notifications', ({ user }) => listNotifications(pool, user)),
    read('/api/roles', ({ user }) => roles.listRoles(pool, user)),
    read('/api/roles/assignable', ({ user }) => roles.assignableRoles(pool, user)),
    ['POST', path('/api/roles'), async ({ user, body }) => ({ status: 201, body: await roles.createRole(pool, user, body) })],
    ['PATCH', path('/api/roles/:id'), async ({ user, body, param }) => ({ body: await roles.updateRole(pool, user, { ...body, roleId: param }) })],
    ['DELETE', path('/api/roles/:id'), async ({ user, param }) => ({ body: await roles.deleteRole(pool, user, { roleId: param }) })],
    ['POST', path('/api/invites'), async ({ user, body }) => ({ status: 201, body: await auth.invite(pool, user, body) })],
    ['PATCH', path('/api/users/:id/role'), async ({ user, body, param }) =>
      ({ body: await auth.changeRole(pool, user, { ...body, userId: param }) })],
    change('POST', '/api/cards', 'card.create'),
    change('PATCH', '/api/cards/:id', 'card.update', 'cardId'),
    change('DELETE', '/api/cards/:id', 'card.delete', 'cardId'),
    change('POST', '/api/cards/:id/move', 'card.move', 'cardId'),
    change('POST', '/api/cards/:id/archive', 'card.archive', 'cardId'),
    change('POST', '/api/cards/:id/restore', 'card.restore', 'cardId'),
    change('POST', '/api/cards/:id/comments', 'comment.add', 'cardId'),
    change('POST', '/api/columns', 'column.create'),
    change('PATCH', '/api/columns/:id', 'column.rename', 'columnId'),
    change('POST', '/api/columns/:id/move', 'column.move', 'columnId'),
    change('DELETE', '/api/columns/:id', 'column.delete', 'columnId'),
    change('POST', '/api/labels', 'label.create'),
    change('PATCH', '/api/labels/:id', 'label.update', 'labelId'),
    change('DELETE', '/api/labels/:id', 'label.delete', 'labelId'),
    change('POST', '/api/notifications/read-all', 'notification.readAll'),
    change('POST', '/api/notifications/:id/read', 'notification.read', 'notificationId'),
  ];

  async function respond(req: IncomingMessage): Promise<Reply> {
    const { pathname } = new URL(req.url ?? '/', 'http://localhost');
    const method = req.method ?? 'GET';
    if (method === 'GET' && pathname === '/health') {
      await pool.query('SELECT 1');
      return { body: { ok: true } };
    }
    if (method === 'POST' && pathname === '/api/auth/login') return { body: await auth.login(pool, loginLimit, clientIp(req), await readBody(req)) };
    if (method === 'POST' && pathname === '/api/auth/signup') return { status: 201, body: await auth.signup(pool, await readBody(req)) };
    if (method === 'POST' && pathname === '/api/invites/accept') return { body: await auth.acceptInvite(pool, loginLimit, clientIp(req), await readBody(req)) };

    const token = /^Bearer (\S+)$/.exec(req.headers.authorization ?? '')?.[1];
    const tokenHash = token ? auth.hashToken(token) : '';
    const wanted = req.headers['x-workspace'];
    const workspace = typeof wanted === 'string' && id.safeParse(wanted).success ? wanted : undefined;
    const user = token ? await auth.sessionUser(pool, tokenHash, workspace) : undefined;
    if (!user) throw new AppError('unauthorized', 'Sign in again.');
    if (wanted !== undefined && user.boardId !== wanted) throw new AppError('forbidden', 'You are not in this workspace.');
    for (const [routeMethod, pattern, run] of routes) {
      const match = method === routeMethod && pattern.exec(pathname);
      if (match) {
        return run({ user, tokenHash, param: match[1] ?? '', body: method === 'GET' ? {} : await readBody(req, pathname === '/api/me/avatar' ? MAX_AVATAR_BODY : MAX_BODY) });
      }
    }
    throw new AppError('not_found', 'Not found.');
  }

  return async (req: IncomingMessage, res: ServerResponse) => {
    let reply: Reply;
    try {
      reply = await respond(req);
    } catch (error) {
      const appError = toAppError(error);
      reply = { status: appError.status, body: { error: appError } };
    }
    res.writeHead(reply.status ?? 200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(reply.body === undefined ? undefined : JSON.stringify(reply.body));
  };
}
