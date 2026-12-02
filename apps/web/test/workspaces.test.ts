import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { createApi } from '../src/lib/api.ts';
import { connectLive } from '../src/lib/live.ts';

test('every request names the active workspace, once signed in', async (t) => {
  const seen: Record<string, string>[] = [];
  t.mock.method(globalThis, 'fetch', async (_url: string, init: { headers: Record<string, string> }) => {
    seen.push(init.headers);
    return new Response('{}', { status: 200 });
  });
  let board: string | null = 'b1';
  const api = createApi(() => 'tok', () => {}, () => board);
  await api('GET', '/api/board');
  board = null;
  await api('GET', '/api/board');
  const signedOut = createApi(() => null, () => {}, () => 'b1');
  await signedOut('POST', '/api/auth/login', {});
  assert.equal(seen[0]!['x-workspace'], 'b1');
  assert.equal(seen[1]!['x-workspace'], undefined);
  assert.equal(seen[2]!['x-workspace'], undefined);
});

test('the live connection says which workspace it joins', (t) => {
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  const sent: any[] = [];
  const socket = { send: (data: string) => sent.push(JSON.parse(data)), close() {}, onopen: undefined as any };
  const live = connectLive({
    url: 'ws://x/ws', token: 't', boardId: 'b2', lastSeq: () => 0, socket: () => socket,
    onStatus() {}, onEvent() {}, onReady() {}, onPresence() {}, onNotification() {}, onSessionEnded() {}, onReload() {},
  });
  t.after(() => { live.stop(); mock.timers.reset(); });
  socket.onopen();
  assert.deepEqual(sent[0], { type: 'hello', token: 't', boardId: 'b2', lastSeq: 0 });
});
