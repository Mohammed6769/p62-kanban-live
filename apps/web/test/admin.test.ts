import assert from 'node:assert/strict';
import { test } from 'node:test';
import { passwordLabel } from '../src/lib/admin.ts';

test('a password is only ever described, never shown', () => {
  assert.equal(passwordLabel({ active: true, passwordStatus: 'hashed' }), 'Hashed (scrypt)');
  assert.equal(passwordLabel({ active: true, passwordStatus: 'not_set' }), 'Not set (invite pending)');
  assert.equal(passwordLabel({ active: false, passwordStatus: 'not_set' }), 'Account deleted');
});
