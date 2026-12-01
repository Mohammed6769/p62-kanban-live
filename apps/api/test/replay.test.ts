import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { sleep, startApp } from './helpers.ts';

let t: Awaited<ReturnType<typeof startApp>>;
let cols: string[];
let member: { token: string; id: string };

before(async () => {
  t = await startApp();
  cols = await t.columns();
  member = await t.user('maria', 'member');
});
after(() => t?.close());

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

test('after a real 30 s offline gap, missed events arrive once and in order, including changes during replay', { timeout: 60_000 }, async () => {
  const offline = await t.connect(member.token);
  const first = await t.card(cols[0], 'seen before disconnect');
  const seen = (await offline.next((m) => m.type === 'event' && m.event.cardId === first.id)).event.seq;
  offline.close();
  await offline.closed;
  const goneAt = Date.now();

  const online = await t.connect(t.coord);
  online.keepAlive(5000);
  let card = await t.card(cols[0], 'made while offline');
  card = (await t.ok('PATCH', `/api/cards/${card.id}`, t.coord, { version: card.version, changes: { title: 'edited' } })).card;
  card = (await t.ok('POST', `/api/cards/${card.id}/move`, t.coord, { version: card.version, toColumnId: cols[1], afterCardId: null })).card;
  await t.ok('POST', `/api/cards/${card.id}/comments`, t.coord, { body: 'while you were away' });
  await sleep(30_050 - (Date.now() - goneAt)); // timers can fire 1 ms early
  assert.ok(Date.now() - goneAt >= 30_000);

  // keep writing while the client reconnects
  const during = Promise.all(range(1, 10).map((i) => t.card(cols[2], `during replay ${i}`)));
  const back = await t.connect(member.token, seen);
  await during;
  const afterReplay = await t.card(cols[0], 'live again');
  await back.next((m) => m.type === 'event' && m.event.cardId === afterReplay.id);

  const last = (await t.board()).board.lastSeq;
  assert.deepEqual(back.events().map((e) => e.seq), range(seen + 1, last));
  assert.deepEqual(back.events().slice(0, 4).map((e) => e.type), ['card.created', 'card.updated', 'card.moved', 'comment.added']);
});

test('lastSeq equal to the current one replays nothing; without lastSeq only live events arrive', async () => {
  const { board } = await t.board();
  const current = await t.connect(member.token, board.lastSeq);
  const fresh = await t.connect(member.token);
  assert.equal(current.events().length, 0);
  assert.equal(fresh.events().length, 0);
  assert.equal(fresh.ready.lastSeq, board.lastSeq);
  const card = await t.card(cols[0]);
  for (const ws of [current, fresh]) {
    const message = await ws.next((m) => m.type === 'event');
    assert.equal(message.event.cardId, card.id);
    assert.equal(message.event.seq, board.lastSeq + 1);
  }
});

test('a lastSeq from the future is refused', async () => {
  await assert.rejects(t.connect(member.token, 1_000_000));
});

test('concurrent changes produce a gapless sequence', async () => {
  await Promise.all(range(1, 20).map((i) => t.card(cols[i % 4], `bulk ${i}`)));
  const rows = (await t.app.pool.query('SELECT seq::int FROM event_log ORDER BY seq')).rows.map((r) => r.seq);
  assert.deepEqual(rows, range(1, rows.length));
});

test('logout closes the open socket with 4401', async () => {
  const token = await t.login('maria');
  const ws = await t.connect(token);
  await t.ok('POST', '/api/auth/logout', token);
  assert.equal(await ws.closed, 4401);
});

test('an expired session stops working and its socket closes on the next heartbeat', async () => {
  const token = await t.login('maria');
  const ws = await t.connect(token);
  await t.app.pool.query(`UPDATE sessions SET expires_at = now() - interval '1 second' WHERE user_id=$1`, [member.id]);
  assert.equal((await t.api('GET', '/api/me', token)).status, 401);
  ws.send({ type: 'heartbeat' });
  assert.equal(await ws.closed, 4401);
});
