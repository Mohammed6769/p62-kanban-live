import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { connectLive } from '../src/lib/live.ts';

class FakeSocket {
  static all: FakeSocket[] = [];
  sent: any[] = [];
  onopen?: () => void;
  onmessage?: (message: { data: string }) => void;
  onclose?: (close: { code: number }) => void;
  closed = false;
  url: string;
  constructor(url: string) { this.url = url; FakeSocket.all.push(this); }
  send(data: string) { this.sent.push(JSON.parse(data)); }
  close() { this.closed = true; }
  server(message: unknown) { this.onmessage?.({ data: JSON.stringify(message) }); }
}

function setup() {
  FakeSocket.all = [];
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'] });
  const log: string[] = [];
  let seq = 4;
  const live = connectLive({
    url: 'ws://x/ws', token: 't', lastSeq: () => seq,
    socket: (url) => new FakeSocket(url),
    onStatus: (status) => log.push(status),
    onEvent: (e) => { seq = e.seq; },
    onReady: () => {}, onPresence: () => {}, onNotification: () => {},
    onSessionEnded: () => log.push('ended'),
    onReload: () => log.push('reload'),
  });
  return { live, log, last: () => FakeSocket.all.at(-1)! };
}
const greet = (socket: FakeSocket) => {
  socket.onopen!();
  socket.server({ type: 'ready', user: {}, lastSeq: 4 });
  socket.server({ type: 'replay.done' });
};

test('reconnect sends the last sequence number received, and is online only after the replay', (t) => {
  const { live, log, last } = setup();
  t.after(() => { live.stop(); mock.timers.reset(); });
  last().onopen!();
  assert.deepEqual(last().sent[0], { type: 'hello', token: 't', lastSeq: 4 });
  assert.equal(log.includes('online'), false);
  last().server({ type: 'replay.done' });
  assert.equal(log.at(-1), 'online');
  last().server({ type: 'event', event: { seq: 9 } });
  last().onclose!({ code: 1006 });
  assert.equal(log.at(-1), 'reconnecting');
  mock.timers.tick(1000);
  assert.equal(FakeSocket.all.length, 2);
  last().onopen!();
  assert.equal(last().sent[0].lastSeq, 9);
});

test('heartbeats go every 10 s and a silent server is reconnected', (t) => {
  const { live, last } = setup();
  t.after(() => { live.stop(); mock.timers.reset(); });
  greet(last());
  mock.timers.tick(10_000);
  assert.equal(last().sent.at(-1).type, 'heartbeat');
  const first = last();
  for (let i = 0; i < 4; i++) mock.timers.tick(10_000);
  assert.equal(first.closed, true);
});

test('the open card is sent again after a reconnect', (t) => {
  const { live, last } = setup();
  t.after(() => { live.stop(); mock.timers.reset(); });
  greet(last());
  live.view('c1');
  assert.deepEqual(last().sent.at(-1), { type: 'presence.view', cardId: 'c1' });
  last().onclose!({ code: 4408 });
  mock.timers.tick(1000);
  greet(last());
  assert.deepEqual(last().sent.at(-1), { type: 'presence.view', cardId: 'c1' });
});

test('an ended session stops; a sequence number ahead of the server reloads the board', (t) => {
  const { live, log, last } = setup();
  t.after(() => { live.stop(); mock.timers.reset(); });
  last().onopen!();
  last().server({ type: 'error', error: { code: 'invalid', message: 'lastSeq is ahead' } });
  assert.ok(log.includes('reload'));
  last().onclose!({ code: 4401 });
  assert.equal(log.at(-1), 'ended');
  mock.timers.tick(60_000);
  assert.equal(FakeSocket.all.length, 1);
});

test('going offline drops the socket at once; coming back connects at once', (t) => {
  const { live, log, last } = setup();
  t.after(() => { live.stop(); mock.timers.reset(); });
  greet(last());
  live.offline();
  assert.equal(log.at(-1), 'offline');
  mock.timers.tick(60_000);
  assert.equal(FakeSocket.all.length, 1);
  live.online();
  assert.equal(FakeSocket.all.length, 2);
});
