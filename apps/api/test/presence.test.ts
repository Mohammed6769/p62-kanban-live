import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { startApp } from './helpers.ts';

let t: Awaited<ReturnType<typeof startApp>>;
before(async () => { t = await startApp({ presenceTimeoutMs: 600 }); });
after(() => t?.close());

const names = (m: any) => m.users.map((u: any) => u.username).sort().join();
const presence = (expected: string) => (m: any) => m.type === 'presence' && names(m) === expected;

test('join, card view, leave and heartbeat timeout', async () => {
  const guest = await t.user('gigi', 'guest');
  const a = await t.connect(t.coord);
  a.keepAlive(150);
  const b = await t.connect(guest.token);
  b.keepAlive(150);
  await a.next(presence('coord,gigi'));

  const cardId = (await t.card((await t.columns())[0])).id;
  b.send({ type: 'presence.view', cardId });
  await a.next((m) => m.type === 'presence' && m.users.some((u: any) => u.username === 'gigi' && u.cardIds.includes(cardId)));

  a.messages.length = 0;
  b.close();
  await a.next(presence('coord'));

  const silent = await t.connect(guest.token);
  await a.next(presence('coord,gigi'));
  a.messages.length = 0;
  assert.equal(await silent.closed, 4408);
  await a.next(presence('coord'));
});

test('a heartbeat is acknowledged and keeps the socket open past the timeout', async () => {
  const a = await t.connect(t.coord);
  a.keepAlive(150);
  await a.next((m) => m.type === 'heartbeat.ack');
  await new Promise((r) => setTimeout(r, 1300));
  assert.equal(a.socket.readyState, a.socket.OPEN);
});

test('a user with two tabs appears once and stays until both close', async () => {
  const one = await t.connect(t.coord);
  one.keepAlive(150);
  const member = await t.user('maria', 'member');
  const tab1 = await t.connect(member.token);
  const tab2 = await t.connect(member.token);
  tab1.keepAlive(150);
  tab2.keepAlive(150);
  await one.next(presence('coord,maria'));
  tab1.close();
  await tab1.closed;
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(names(one.messages.filter((m) => m.type === 'presence').at(-1)), 'coord,maria');
});

test('a socket that never says hello is closed', async () => {
  const { Client } = await import('./helpers.ts');
  const ws = new Client(t.base.replace('http', 'ws') + '/ws');
  await ws.open();
  assert.equal(await ws.closed, 4408);
});

test('a client that leaves while hello or replay is still running does not stay present', async () => {
  const { Client } = await import('./helpers.ts');
  const leaver = await t.user('leaver', 'member');
  const observer = await t.connect(t.coord);
  observer.keepAlive(150);
  for (const delayMs of [0, 1, 2, 3, 4, 5, 6, 8, 10, 12]) {
    const ws = new Client(t.base.replace('http', 'ws') + '/ws');
    await ws.open();
    ws.send({ type: 'hello', token: leaver.token, lastSeq: 0 });
    await new Promise((r) => setTimeout(r, delayMs));
    ws.close();
    await ws.closed;
  }
  await new Promise((r) => setTimeout(r, 800));
  const fresh = await t.connect(t.coord);
  const seen = await fresh.next((m) => m.type === 'presence');
  assert.ok(!seen.users.some((u: any) => u.username === 'leaver'), names(seen));
});
