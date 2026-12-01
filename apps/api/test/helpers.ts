import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import WebSocket from 'ws';
import { createApp, type App, type AppOptions } from '../src/server.ts';

const adminUrl = process.env.TEST_DATABASE_URL;
if (!adminUrl) throw new Error('TEST_DATABASE_URL is not set (PostgreSQL URL allowed to create databases)');

export const PASSWORD = randomBytes(12).toString('hex');

async function admin(sql: string) {
  const client = new pg.Client({ connectionString: adminUrl });
  await client.connect();
  try { await client.query(sql); } finally { await client.end(); }
}

export async function startApp(options: Partial<AppOptions> = {}) {
  const name = `test_${randomBytes(6).toString('hex')}`;
  await admin(`CREATE DATABASE ${name}`);
  const url = new URL(adminUrl!);
  url.pathname = `/${name}`;
  const app: App = await createApp({
    databaseUrl: url.toString(), port: 0,
    coordinator: { username: 'coord', password: PASSWORD }, ...options,
  });
  const base = `http://127.0.0.1:${app.port}`;
  const sockets: Client[] = [];

  async function api(method: string, path: string, token?: string, body?: unknown, headers?: Record<string, string>) {
    const res = await fetch(base + path, {
      method,
      headers: { ...(token && { authorization: `Bearer ${token}` }), 'content-type': 'application/json', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : undefined };
  }

  async function ok(method: string, path: string, token?: string, body?: unknown) {
    const res = await api(method, path, token, body);
    assert.ok(res.status < 300, `${method} ${path} -> ${res.status} ${JSON.stringify(res.body)}`);
    return res.body;
  }

  const login = async (name: string) =>
    (await ok('POST', '/api/auth/login', undefined, { login: name, password: PASSWORD })).token as string;

  const coord = 'coordinator' in options && !options.coordinator ? '' : await login('coord');

  async function user(username: string, role: 'coordinator' | 'member' | 'guest') {
    const invite = await ok('POST', '/api/invites', coord, { username, role });
    const accepted = await ok('POST', '/api/invites/accept', undefined, { token: invite.inviteToken, password: PASSWORD });
    return { token: accepted.token as string, id: accepted.user.id as string };
  }

  const board = () => ok('GET', '/api/board', coord);
  /** Column ids in board order: [verificare, pregatire, gata, rezervat, livrat] */
  const columns = async () => (await board()).columns.map((c: any) => c.id as string);
  const card = async (columnId: string, title = 'Truck 2020 VIN123', token = coord) =>
    (await ok('POST', '/api/cards', token, { columnId, title })).card;

  async function connect(token: string, lastSeq?: number) {
    const client = new Client(`ws://127.0.0.1:${app.port}/ws`);
    sockets.push(client);
    await client.open();
    client.send({ type: 'hello', token, ...(lastSeq !== undefined && { lastSeq }) });
    client.ready = await client.next((m) => m.type === 'ready');
    await client.next((m) => m.type === 'replay.done');
    return client;
  }

  /** Counts of everything a change could touch. */
  async function snapshot() {
    const tables = ['cards', 'columns', 'labels', 'comments', 'notifications', 'event_log'];
    const out: Record<string, unknown> = {};
    for (const t of tables) out[t] = (await app.pool.query(`SELECT * FROM ${t} ORDER BY 1, 2`)).rows;
    return out;
  }

  async function close() {
    for (const s of sockets) s.close();
    await app.close();
    await admin(`DROP DATABASE ${name} WITH (FORCE)`);
  }

  return { app, base, api, ok, login, coord, user, board, columns, card, connect, snapshot, close };
}

export class Client {
  messages: any[] = [];
  ready: any;
  closed: Promise<number>;
  socket: WebSocket;
  #waiters: (() => void)[] = [];
  #heartbeat?: NodeJS.Timeout;
  #requests = 0;

  constructor(url: string) {
    this.socket = new WebSocket(url);
    this.socket.on('message', (data) => { this.messages.push(JSON.parse(String(data))); this.#wake(); });
    this.socket.on('error', () => {});
    this.closed = new Promise((resolve) => this.socket.on('close', (code) => {
      clearInterval(this.#heartbeat); resolve(code); this.#wake();
    }));
  }

  #wake() { for (const w of this.#waiters.splice(0)) w(); }
  open() { return new Promise<void>((res, rej) => { this.socket.once('open', () => res()); this.socket.once('error', rej); }); }
  send(message: unknown) { this.socket.send(typeof message === 'string' ? message : JSON.stringify(message)); }
  keepAlive(ms: number) { this.#heartbeat = setInterval(() => this.send({ type: 'heartbeat' }), ms); }
  close() { clearInterval(this.#heartbeat); this.socket.close(); }

  async next(match: (m: any) => boolean, timeoutMs = 3000): Promise<any> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const found = this.messages.find(match);
      if (found) return found;
      const left = deadline - Date.now();
      if (left <= 0 || this.socket.readyState === WebSocket.CLOSED) {
        throw new Error(`no matching message; got ${JSON.stringify(this.messages).slice(0, 2000)}`);
      }
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, left);
        this.#waiters.push(() => { clearTimeout(timer); resolve(); });
      });
    }
  }

  request(type: string, fields: Record<string, unknown> = {}) {
    const requestId = `r${++this.#requests}`;
    this.send({ type, requestId, ...fields });
    return this.next((m) => m.requestId === requestId);
  }

  events() { return this.messages.filter((m) => m.type === 'event').map((m) => m.event); }
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
