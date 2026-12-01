import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startApp } from './helpers.ts';

let t: Awaited<ReturnType<typeof startApp>>;
let cols: string[];
let member: { token: string; id: string };

before(async () => {
  t = await startApp();
  cols = await t.columns();
  member = await t.user('maria', 'member');
});
after(() => t?.close());

test('simultaneous edits of different fields from one version: one saves, one gets the server card', async () => {
  const card = await t.card(cols[0]);
  const a = await t.connect(t.coord);
  const b = await t.connect(member.token);
  const replies = await Promise.all([
    a.request('card.update', { cardId: card.id, version: card.version, changes: { description: 'min price 40000' } }),
    b.request('card.update', { cardId: card.id, version: card.version, changes: { title: 'Renamed' } }),
  ]);
  const winner = replies.find((r) => r.type === 'ok');
  const loser = replies.find((r) => r.type === 'error');
  assert.ok(winner && loser, JSON.stringify(replies));
  assert.equal(loser.error.code, 'conflict');
  assert.deepEqual(loser.error.current, winner.result.card);
  assert.equal(winner.result.card.version, card.version + 1);
  const detail = await t.ok('GET', `/api/cards/${card.id}`, t.coord);
  assert.deepEqual(detail.card, winner.result.card);
  assert.equal(detail.history.filter((e: any) => e.type === 'card.updated').length, 1);
});

test('the rejected user can save again on top of the server version', async () => {
  const card = await t.card(cols[0]);
  const first = (await t.ok('PATCH', `/api/cards/${card.id}`, t.coord, { version: 1, changes: { title: 'A' } })).card;
  const stale = await t.api('PATCH', `/api/cards/${card.id}`, member.token, { version: 1, changes: { title: 'B' } });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.error.current.title, 'A');
  const merged = (await t.ok('PATCH', `/api/cards/${card.id}`, member.token, { version: first.version, changes: { title: 'A + B' } })).card;
  assert.equal(merged.title, 'A + B');
});

test('archive, delete and restore also check the version', async () => {
  const card = await t.card(cols[0]);
  const edited = (await t.ok('PATCH', `/api/cards/${card.id}`, t.coord, { version: 1, changes: { title: 'new' } })).card;
  for (const [method, path] of [['POST', `/api/cards/${card.id}/archive`], ['DELETE', `/api/cards/${card.id}`]]) {
    const res = await t.api(method, path, t.coord, { version: 1 });
    assert.equal(res.body.error.code, 'conflict', path);
  }
  const archived = (await t.ok('POST', `/api/cards/${card.id}/archive`, t.coord, { version: edited.version })).card;
  const res = await t.api('POST', `/api/cards/${card.id}/restore`, t.coord, { version: edited.version });
  assert.equal(res.body.error.code, 'conflict');
  await t.ok('DELETE', `/api/cards/${card.id}`, t.coord, { version: archived.version });
});

test('history records who changed what, and survives deleting the card', async () => {
  const card = await t.card(cols[0], 'Before');
  await t.ok('PATCH', `/api/cards/${card.id}`, member.token, { version: 1, changes: { title: 'After' } });
  const [, update] = (await t.ok('GET', `/api/cards/${card.id}`, t.coord)).history;
  assert.equal(update.actor.username, 'maria');
  assert.ok(update.at);
  assert.deepEqual(update.data.changes, { title: { from: 'Before', to: 'After' } });
  await t.ok('DELETE', `/api/cards/${card.id}`, t.coord, { version: 2 });
  const rows = await t.app.pool.query('SELECT type FROM event_log WHERE card_id=$1 ORDER BY seq', [card.id]);
  assert.deepEqual(rows.rows.map((r) => r.type), ['card.created', 'card.updated', 'card.deleted']);
});
