import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { migrate } from '../src/db.ts';
import { startApp } from './helpers.ts';

let t: Awaited<ReturnType<typeof startApp>>;
before(async () => { t = await startApp(); });
after(() => t?.close());

test('seed: one board, the five columns in order, no sample cards', async () => {
  const board = await t.board();
  assert.deepEqual(board.columns.map((c: any) => [c.name, c.kind]), [
    ['De verificat / Achiziție', null], ['În pregătire / Service & Acte', null], ['Gata de vânzare', 'ready'],
    ['Rezervat / Negociere', 'reserved'], ['Vândut & Livrat', 'delivered'],
  ]);
  assert.deepEqual(board.cards, []);
});

test('migrations can run again without changing anything', async () => {
  const before = await t.snapshot();
  await migrate(t.app.pool);
  assert.deepEqual(await t.snapshot(), before);
});

test('the event log refuses update, delete and truncate', async () => {
  await t.card((await t.columns())[0]);
  for (const sql of [`UPDATE event_log SET type='x'`, 'DELETE FROM event_log', 'TRUNCATE event_log']) {
    await assert.rejects(t.app.pool.query(sql), /append-only/, sql);
  }
});
