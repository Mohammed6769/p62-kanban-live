import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startApp } from './helpers.ts';

let t: Awaited<ReturnType<typeof startApp>>;
before(async () => { t = await startApp(); });
after(() => t?.close());

test('a guest (invitat) cannot move a card over WebSocket: refused, column and order unchanged', async () => {
  const guest = await t.user('invitat', 'guest');
  const [from, to] = await t.columns();
  const first = await t.card(from!, 'First');
  const second = await t.card(from!, 'Second');
  const order = async () => (await t.board()).cards
    .map((c: any) => ({ id: c.id, columnId: c.columnId, position: c.position, version: c.version }))
    .sort((a: any, b: any) => a.id.localeCompare(b.id));
  const before = await order();
  const stored = await t.snapshot();

  const ws = await t.connect(guest.token);
  const moves = [
    { cardId: second.id, version: second.version, toColumnId: to, afterCardId: null },
    { cardId: first.id, version: first.version, toColumnId: from, afterCardId: second.id },
  ];
  for (const move of moves) {
    const reply = await ws.request('card.move', move);
    assert.equal(reply.type, 'error');
    assert.equal(reply.error.code, 'forbidden');
  }
  assert.deepEqual(await order(), before);
  assert.deepEqual(await t.snapshot(), stored);

  const allowed = await (await t.connect(t.coord)).request('card.move', moves[0]!);
  assert.equal(allowed.type, 'ok', 'the same message is valid for a role that may move cards');
});
