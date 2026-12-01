import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createNotificationFeed, createLatest, coalesce } from '../src/lib/async.ts';
import { changedSides } from '../src/lib/conflict.ts';
import { createDraftStore, fieldsOf } from '../src/lib/drafts.ts';
import { confirmRemoval, removalRequest } from '../src/lib/removal.ts';
import type { Notification } from '../src/lib/types.ts';
import { card, memoryStorage } from './fixtures.ts';

test('a conflict for a draft that is already gone stores nothing', () => {
  const store = createDraftStore(memoryStorage(), 'u1');
  assert.equal(store.markConflict('c1'), false);
  assert.deepEqual(store.all(), []);
  store.edit(card(), { ...fieldsOf(card()), title: 'mine' }, true);
  assert.equal(store.markConflict('c1'), true);
  assert.equal(store.get('c1')!.state, 'conflict');
  assert.equal(store.get('c1')!.offline, false);
});

test('a broken draft already saved on the device is ignored, and good ones are kept', () => {
  const storage = memoryStorage();
  const good = { cardId: 'c2', baseVersion: 1, base: fieldsOf(card()), values: fieldsOf(card()), offline: false, state: 'editing' };
  storage.setItem('p62.drafts.u1', JSON.stringify([{ state: 'conflict', offline: false }, null, good]));
  assert.deepEqual(createDraftStore(storage, 'u1').all(), [good]);
});

test('the conflict screen marks only the side that changed a field', () => {
  const base = fieldsOf(card({ title: 'old', description: 'min 50' }));
  const values = { ...base, title: 'mine' };
  const server = { ...base, description: 'min 60' };
  assert.deepEqual(changedSides(base, values, server, 'title'), { draft: true, server: false });
  assert.deepEqual(changedSides(base, values, server, 'description'), { draft: false, server: true });
});

test('archive and delete send the version shown when the confirmation opened', () => {
  const shown = card({ version: 5 });
  const archive = confirmRemoval('archive', shown);
  const remove = confirmRemoval('delete', shown);
  shown.version = 6;
  assert.deepEqual(removalRequest(archive, 'c1'), ['POST', '/api/cards/c1/archive', { version: 5 }]);
  assert.deepEqual(removalRequest(remove, 'c1'), ['DELETE', '/api/cards/c1', { version: 5 }]);
});

const gate = () => {
  let open!: () => void;
  const wait = new Promise<void>((resolve) => { open = resolve; });
  return { wait, open };
};

test('a call made during a run starts one more run after it, even if that run fails', async () => {
  for (const fails of [false, true]) {
    const first = gate();
    let runs = 0;
    const sync = coalesce(async () => {
      if (++runs > 1) return;
      await first.wait;
      if (fails) throw new Error('offline');
    });
    const running = sync();
    void sync();
    void sync();
    assert.equal(runs, 1);
    first.open();
    await running;
    assert.equal(runs, 2);
    await sync();
    assert.equal(runs, 3);
  }
});

test('a failure with no call waiting is reported', async () => {
  await assert.rejects(coalesce(async () => { throw new Error('broken'); })(), /broken/);
});

test('only the latest request is current', () => {
  const begin = createLatest();
  const older = begin();
  const newer = begin();
  assert.equal(older(), false);
  assert.equal(newer(), true);
});

const note = (id: string, minute: number, readAt: string | null = null): Notification =>
  ({ id, type: 'mention', cardId: 'c1', createdAt: `2026-12-01T10:0${minute}:00.000Z`, readAt });

test('a slow notification load keeps what arrived or was read while it ran', () => {
  const feed = createNotificationFeed();
  const request = feed.begin();
  feed.arrived('pushed');
  const merged = request.merge([note('a', 1)], [note('pushed', 2), note('a', 1, 'read'), note('deleted', 0)]);
  assert.deepEqual(merged, [note('pushed', 2), note('a', 1, 'read')]);
});

test('an older notification load is not applied after a newer one started', () => {
  const feed = createNotificationFeed();
  const older = feed.begin();
  const newer = feed.begin();
  assert.equal(older.isCurrent(), false);
  assert.equal(newer.isCurrent(), true);
});

test('nginx does not log invite links, nor let them leak through Referer', () => {
  const conf = readFileSync(new URL('../nginx.conf', import.meta.url), 'utf8');
  const block = /location \/invite\/ \{([^}]*)\}/.exec(conf)?.[1] ?? '';
  assert.match(block, /access_log off;/);
  assert.match(block, /add_header Referrer-Policy "no-referrer"/);
  assert.match(block, /try_files \/index\.html =404;/);
});
