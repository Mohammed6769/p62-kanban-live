import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changesOf, createDraftStore, fieldsOf } from '../src/lib/drafts.ts';
import { syncDrafts } from '../src/lib/sync.ts';
import { ApiError, NetworkError } from '../src/lib/api.ts';
import { card, memoryStorage } from './fixtures.ts';

const edit = (title: string) => ({ ...fieldsOf(card()), title });

test('a draft survives a reload, per user, and keeps the version it started from', () => {
  const storage = memoryStorage();
  createDraftStore(storage, 'u1').edit(card(), edit('mine'), false);
  const reloaded = createDraftStore(storage, 'u1');
  reloaded.edit(card({ version: 4, title: 'theirs' }), edit('mine again'), true);
  const draft = createDraftStore(storage, 'u1').get('c1')!;
  assert.equal(draft.baseVersion, 1);
  assert.equal(draft.offline, true);
  assert.deepEqual(changesOf(draft), { title: 'mine again' });
  assert.equal(createDraftStore(storage, 'u2').get('c1'), undefined);
});

test('editing back to the starting values removes the draft; damaged storage is ignored', () => {
  const storage = memoryStorage();
  const store = createDraftStore(storage, 'u1');
  store.edit(card(), edit('mine'), false);
  store.edit(card(), edit(card().title), false);
  assert.equal(store.get('c1'), undefined);
  storage.setItem('p62.drafts.u1', '{broken');
  assert.deepEqual(createDraftStore(storage, 'u1').all(), []);
});

test('the user\'s own move keeps the draft based on the new version, but another change does not', () => {
  const store = createDraftStore(memoryStorage(), 'u1');
  store.edit(card(), edit('mine'), false);
  store.rebase('c1', 1, 2);
  assert.equal(store.get('c1')!.baseVersion, 2);
  store.rebase('c1', 5, 6);
  assert.equal(store.get('c1')!.baseVersion, 2);
});

function setup(offline = true) {
  const store = createDraftStore(memoryStorage(), 'u1');
  store.edit(card(), edit('mine'), offline);
  const saved: unknown[] = [];
  return {
    store, saved,
    deps: {
      store,
      fetchCard: async () => card(),
      canEdit: () => true,
      save: async (id: string, version: number, changes: unknown) => {
        saved.push({ id, version, changes });
        return card({ title: 'mine', version: 2 });
      },
    },
  };
}

test('on reconnect an offline draft with an unchanged server version is sent, then removed', async () => {
  const { deps, saved, store } = setup();
  assert.deepEqual((await syncDrafts(deps)).saved.map((c) => c.title), ['mine']);
  assert.deepEqual(saved, [{ id: 'c1', version: 1, changes: { title: 'mine' } }]);
  assert.equal(store.get('c1'), undefined);
});

test('a draft edited only online is not sent', async () => {
  const { deps, saved, store } = setup(false);
  await syncDrafts(deps);
  assert.deepEqual(saved, []);
  assert.ok(store.get('c1'));
});

test('a stale offline draft is never sent: it is kept as a conflict', async () => {
  const { deps, saved, store } = setup();
  const result = await syncDrafts({ ...deps, fetchCard: async () => card({ version: 2, title: 'theirs' }) });
  assert.deepEqual(saved, []);
  assert.equal(result.conflicts, 1);
  assert.equal(store.get('c1')!.state, 'conflict');
  assert.equal(store.get('c1')!.values.title, 'mine');
});

test('a conflict answered by the server while saving keeps the draft', async () => {
  const { deps, store } = setup();
  await syncDrafts({ ...deps, save: async () => { throw new ApiError(409, 'conflict', 'changed', card({ version: 2 })); } });
  assert.equal(store.get('c1')!.state, 'conflict');
});

test('a missing, archived or no longer editable card blocks the draft without losing it', async () => {
  for (const over of [
    { fetchCard: async () => { throw new ApiError(404, 'not_found', 'gone'); } },
    { fetchCard: async () => card({ archivedAt: 'x', version: 2 }) },
    { canEdit: () => false },
  ]) {
    const { deps, saved, store } = setup();
    await syncDrafts({ ...deps, ...over });
    assert.deepEqual(saved, []);
    assert.equal(store.get('c1')!.state, 'blocked');
    assert.equal(store.get('c1')!.values.title, 'mine');
  }
});

test('a network failure leaves the offline draft to be tried again', async () => {
  const { deps, store } = setup();
  await syncDrafts({ ...deps, fetchCard: async () => { throw new NetworkError(); } });
  assert.equal(store.get('c1')!.offline, true);
  assert.equal(store.get('c1')!.state, 'editing');
});

test('typing during a sync is not lost', async () => {
  const { deps, store } = setup();
  await syncDrafts({
    ...deps,
    save: async () => {
      store.edit(card(), edit('mine, typed during save'), true);
      return card({ title: 'mine', version: 2 });
    },
  });
  assert.equal(store.get('c1')!.values.title, 'mine, typed during save');
  assert.equal(store.get('c1')!.baseVersion, 2);
});
