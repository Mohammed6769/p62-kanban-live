import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { startApp } from './helpers.ts';

const dir = mkdtempSync(join(tmpdir(), 'web-'));
mkdirSync(join(dir, 'assets'));
writeFileSync(join(dir, 'index.html'), '<!doctype html><title>KanbanRO</title>');
writeFileSync(join(dir, 'assets', 'app-1.js'), 'export {}');
writeFileSync(join(tmpdir(), 'secret-outside.txt'), 'secret');

let t: Awaited<ReturnType<typeof startApp>>;
let base: string;
before(async () => {
  t = await startApp({ webDir: dir });
  base = t.base;
});
after(() => t?.close());

test('client routes get index.html, assets get their type, and the API is untouched', async () => {
  for (const path of ['/', '/workspaces', '/board', '/admin', '/sign-in', '/sign-up', '/invite/abc', '/cards/1']) {
    const res = await fetch(base + path);
    assert.equal(res.status, 200, path);
    assert.match(res.headers.get('content-type')!, /text\/html/);
    assert.match(await res.text(), /KanbanRO/);
  }
  const js = await fetch(`${base}/assets/app-1.js`);
  assert.match(js.headers.get('content-type')!, /javascript/);
  assert.match(js.headers.get('cache-control')!, /immutable/);
  assert.equal((await fetch(`${base}/invite/abc`)).headers.get('referrer-policy'), 'no-referrer');
  assert.deepEqual(await (await fetch(`${base}/health`)).json(), { ok: true });
  const unknown = await fetch(`${base}/api/nothing`, { headers: { authorization: 'Bearer x' } });
  assert.equal(unknown.status, 401);
  assert.equal((await fetch(`${base}/api/me`)).status, 401);
  assert.equal((await fetch(`${base}/missing.js`)).status, 404);
  assert.equal((await fetch(`${base}/..%2fsecret-outside.txt`)).status, 404);
  assert.equal((await fetch(`${base}/`, { method: 'POST' })).status, 401);
});
