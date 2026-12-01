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

const inColumn = async (columnId: string) => (await t.board()).cards.filter((c: any) => c.columnId === columnId);

test('different cards moved to the same spot at once: both succeed, distinct ordered keys, others keep theirs', async () => {
  const anchor = await t.card(cols[1], 'anchor');
  const tail = await t.card(cols[1], 'tail');
  const movers = [];
  for (let i = 0; i < 8; i++) movers.push(await t.card(cols[0], `mover ${i}`));
  const a = await t.connect(t.coord);
  const b = await t.connect(member.token);

  const replies = await Promise.all(movers.map((m, i) => (i % 2 ? a : b).request('card.move', {
    cardId: m.id, version: m.version, toColumnId: cols[1], afterCardId: anchor.id,
  })));
  assert.deepEqual(replies.map((r) => r.type), Array(8).fill('ok'));

  const cards = await inColumn(cols[1]);
  assert.equal(cards.length, 10);
  assert.equal(new Set(cards.map((c: any) => c.position)).size, 10);
  assert.deepEqual(cards.map((c: any) => c.position), cards.map((c: any) => c.position).sort());
  assert.equal(cards[0].id, anchor.id);
  assert.equal(cards[9].id, tail.id);
  for (const original of [anchor, tail]) {
    const now = cards.find((c: any) => c.id === original.id);
    assert.equal(now.position, original.position);
    assert.equal(now.version, original.version);
  }
});

test('two concurrent moves of one card: one succeeds, the other is rejected with the server card', async () => {
  const card = await t.card(cols[0], 'contested');
  const a = await t.connect(t.coord);
  const b = await t.connect(member.token);
  const replies = await Promise.all([
    a.request('card.move', { cardId: card.id, version: card.version, toColumnId: cols[2], afterCardId: null }),
    b.request('card.move', { cardId: card.id, version: card.version, toColumnId: cols[3], afterCardId: null }),
  ]);
  const winner = replies.find((r) => r.type === 'ok');
  const loser = replies.find((r) => r.type === 'error');
  assert.ok(winner && loser, JSON.stringify(replies));
  assert.equal(loser.error.code, 'move_rejected');
  assert.ok(loser.error.message);
  assert.deepEqual(loser.error.current, winner.result.card);
  const moved = (await t.ok('GET', `/api/cards/${card.id}`, t.coord));
  assert.equal(moved.history.filter((e: any) => e.type === 'card.moved').length, 1);
});

test('a move whose anchor card left the column is rejected', async () => {
  const anchor = await t.card(cols[2], 'leaving');
  const card = await t.card(cols[0]);
  await t.ok('POST', `/api/cards/${anchor.id}/move`, t.coord, { version: anchor.version, toColumnId: cols[3], afterCardId: null });
  const res = await t.api('POST', `/api/cards/${card.id}/move`, t.coord, { version: card.version, toColumnId: cols[2], afterCardId: anchor.id });
  assert.equal(res.status, 409);
  assert.equal(res.body.error.code, 'move_rejected');
});

test('a card can be reordered to the top, the bottom, and after itself is invalid', async () => {
  const { column } = await t.ok('POST', '/api/columns', t.coord, { name: 'order' });
  const [one, two, three] = [await t.card(column.id, '1'), await t.card(column.id, '2'), await t.card(column.id, '3')];
  const first = (await t.ok('POST', `/api/cards/${three.id}/move`, t.coord, { version: three.version, toColumnId: column.id, afterCardId: null })).card;
  await t.ok('POST', `/api/cards/${one.id}/move`, t.coord, { version: one.version, toColumnId: column.id, afterCardId: two.id });
  assert.deepEqual((await inColumn(column.id)).map((c: any) => c.title), ['3', '2', '1']);
  const self = await t.api('POST', `/api/cards/${first.id}/move`, t.coord, { version: first.version, toColumnId: column.id, afterCardId: first.id });
  assert.equal(self.status, 400);
});
