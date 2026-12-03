import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as p from '../src/lib/permissions.ts';
import { PERMISSIONS, type Permissions, type User } from '../src/lib/types.ts';
import { card, columns } from './fixtures.ts';

const flags = (on: string[]) => Object.fromEntries(PERMISSIONS.map((k) => [k, on.includes(k)])) as Permissions;
const custom = (...on: string[]): User => ({
  id: 'u', username: 'u', displayName: 'U', role: 'member', boardId: 'b',
  permissions: flags(on), customRole: { id: 'r', name: 'Dispatcher', color: 'teal' },
});
const sold = card({ columnId: 'sold' });

test('built-in roles given as plain strings behave as before', () => {
  assert.equal(p.canArchive('member'), true);
  assert.equal(p.canArchive('guest'), false);
  assert.equal(p.canMove('member', card(), columns), true);
  assert.deepEqual(p.invitableRoles('member'), ['member', 'guest']);
});

test('a custom role gets only the actions it is granted', () => {
  const none = custom();
  assert.equal(p.canCreateIn(none, columns[0]!), false);
  assert.equal(p.canEdit(none, card(), columns), false);
  assert.equal(p.canMove(none, card(), columns), false);
  assert.deepEqual(p.moveTargets(none, card(), columns), []);
  assert.equal(p.canComment(none, card()), false);
  assert.equal(p.canManageLabels(none), false);
  assert.equal(p.canManageColumns(none), false);
  assert.equal(p.canArchive(none), false);
  assert.deepEqual(p.invitableRoles(none), []);

  assert.equal(p.canCreateIn(custom('can_create_cards'), columns[0]!), true);
  assert.equal(p.canEdit(custom('can_edit_cards'), card(), columns), true);
  assert.equal(p.canMove(custom('can_move_cards'), card(), columns), true);
  assert.equal(p.canEdit(custom('can_move_cards'), card(), columns), false);
  assert.deepEqual(p.moveTargets(custom('can_move_cards'), card(), columns).map((c) => c.id), ['prep', 'ready', 'reserved']);
  assert.equal(p.canComment(custom('can_comment'), card()), true);
  assert.equal(p.canManageLabels(custom('can_manage_labels')), true);
  assert.deepEqual(p.invitableRoles(custom('can_invite')), ['member', 'guest']);
});

test('delete, restore, label delete and columns are open to a custom role only through its permission', () => {
  assert.equal(p.canDelete(custom()), false);
  assert.equal(p.canDelete(custom('can_delete_or_archive_cards')), true);
  assert.equal(p.canRestore(custom('can_delete_or_archive_cards')), true);
  assert.equal(p.canDelete('member'), false);
  assert.equal(p.canDeleteLabel(custom('can_manage_labels')), true);
  assert.equal(p.canDeleteLabel('member'), false);
  assert.equal(p.canManageColumns(custom('can_manage_columns')), true);
  assert.equal(p.canManageColumns('member'), false);
});

test('a custom role never reaches the delivered column or delivered cards', () => {
  const all = custom(...PERMISSIONS);
  assert.equal(p.canEdit(all, sold, columns), false);
  assert.equal(p.canMove(all, sold, columns), false);
  assert.equal(p.canCreateIn(all, columns[4]!), false);
  assert.equal(p.moveTargets(all, card(), columns).some((c) => c.id === 'sold'), false);
});
