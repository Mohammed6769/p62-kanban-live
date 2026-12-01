import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as p from '../src/lib/permissions.ts';
import { card, columns } from './fixtures.ts';

const sold = card({ columnId: 'sold' });
const targets = (role: 'coordinator' | 'member' | 'guest', c = card()) => p.moveTargets(role, c, columns).map((x) => x.id);

test('a Guest can do nothing', () => {
  assert.equal(p.canWrite('guest'), false);
  assert.equal(p.canEdit('guest', card(), columns), false);
  assert.equal(p.canComment('guest', card()), false);
  assert.equal(p.canCreateIn('guest', columns[0]!), false);
  assert.deepEqual(targets('guest'), []);
});

test('a Member cannot manage columns, delete, restore, or move into or out of the delivered column', () => {
  assert.equal(p.canManageColumns('member'), false);
  assert.equal(p.canDelete('member'), false);
  assert.equal(p.canRestore('member'), false);
  assert.deepEqual(targets('member'), ['prep', 'ready', 'reserved']);
  assert.deepEqual(targets('member', sold), []);
  assert.equal(p.canEdit('member', sold, columns), false);
  assert.equal(p.canComment('member', sold), true);
  assert.equal(p.canEdit('member', card(), columns), true);
});

test('the Coordinator can move into and back out of the delivered column; moving out needs confirmation', () => {
  assert.deepEqual(targets('coordinator'), ['prep', 'ready', 'reserved', 'sold']);
  assert.deepEqual(targets('coordinator', sold), ['check', 'prep', 'ready', 'reserved']);
  assert.equal(p.needsMoveConfirm(sold, 'ready', columns), true);
  assert.equal(p.needsMoveConfirm(sold, 'sold', columns), false);
  assert.equal(p.needsMoveConfirm(card(), 'sold', columns), false);
});

test('archived cards are read-only; new cards never start in the delivered column', () => {
  const archived = card({ archivedAt: 'x' });
  assert.equal(p.canEdit('coordinator', archived, columns), false);
  assert.equal(p.canComment('coordinator', archived), false);
  assert.equal(p.canCreateIn('coordinator', columns[4]!), false);
});
