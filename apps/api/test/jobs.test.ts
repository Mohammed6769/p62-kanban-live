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

const DAY = 86_400_000;
const dueNotices = async (token: string) =>
  (await t.ok('GET', '/api/notifications', token)).notifications.filter((n: any) => n.type === 'due_soon');

test('delivered cards are archived 30 days after delivery, once, by the system', async () => {
  const card = await t.card(cols[3]);
  const delivered = (await t.ok('POST', `/api/cards/${card.id}/move`, t.coord, { version: 1, toColumnId: cols[4], afterCardId: null })).card;
  const at = new Date(delivered.deliveredAt).getTime();
  await t.app.runJobs(new Date(at + 30 * DAY - 60_000));
  assert.equal((await t.ok('GET', `/api/cards/${card.id}`, t.coord)).card.archivedAt, null);
  await t.app.runJobs(new Date(at + 30 * DAY + 60_000));
  await t.app.runJobs(new Date(at + 31 * DAY));
  const detail = await t.ok('GET', `/api/cards/${card.id}`, t.coord);
  assert.ok(detail.card.archivedAt);
  const archived = detail.history.filter((e: any) => e.type === 'card.archived');
  assert.equal(archived.length, 1);
  assert.equal(archived[0].actor, null);
});

test('due soon: 48 h before the end of the due day in Europe/Bucharest, once per card and date', async () => {
  const { card } = await t.ok('POST', '/api/cards', t.coord, { columnId: cols[0], title: 'due', assigneeId: member.id, dueDate: '2027-01-10' });
  // end of 10 Jan in Bucharest (UTC+2) is 2027-01-10T22:00Z
  await t.app.runJobs(new Date('2027-01-08T21:59:00Z'));
  assert.equal((await dueNotices(member.token)).length, 0);
  await t.app.runJobs(new Date('2027-01-08T22:01:00Z'));
  await t.app.runJobs(new Date('2027-01-09T12:00:00Z'));
  assert.equal((await dueNotices(member.token)).length, 1);
  assert.equal((await dueNotices(t.coord)).length, 1);

  await t.ok('PATCH', `/api/cards/${card.id}`, t.coord, { version: 1, changes: { dueDate: '2027-01-11' } });
  await t.app.runJobs(new Date('2027-01-10T12:00:00Z'));
  assert.equal((await dueNotices(member.token)).length, 2);
});

test('due soon follows summer time and skips overdue and archived cards', async () => {
  const before = (await dueNotices(t.coord)).length;
  await t.ok('POST', '/api/cards', t.coord, { columnId: cols[0], title: 'overdue', dueDate: '2027-06-01' });
  const { card } = await t.ok('POST', '/api/cards', t.coord, { columnId: cols[0], title: 'gone', dueDate: '2027-07-10' });
  await t.ok('POST', `/api/cards/${card.id}/archive`, t.coord, { version: 1 });
  await t.ok('POST', '/api/cards', t.coord, { columnId: cols[0], title: 'summer', dueDate: '2027-07-10' });
  // UTC+3 in July: the deadline is 2027-07-10T21:00Z
  await t.app.runJobs(new Date('2027-07-08T20:59:00Z'));
  assert.equal((await dueNotices(t.coord)).length, before);
  await t.app.runJobs(new Date('2027-07-08T21:01:00Z'));
  assert.equal((await dueNotices(t.coord)).length, before + 1);
});
