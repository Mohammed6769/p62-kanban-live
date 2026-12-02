import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextTheme, resolveTheme } from '../src/lib/theme.ts';

test('a stored choice wins over the system preference', () => {
  assert.equal(resolveTheme('light', true), 'light');
  assert.equal(resolveTheme('dark', false), 'dark');
});

test('without a stored choice the system preference decides', () => {
  assert.equal(resolveTheme(null, true), 'dark');
  assert.equal(resolveTheme(null, false), 'light');
  assert.equal(resolveTheme('blue', true), 'dark');
});

test('toggling flips the theme', () => {
  assert.equal(nextTheme('light'), 'dark');
  assert.equal(nextTheme('dark'), 'light');
});
