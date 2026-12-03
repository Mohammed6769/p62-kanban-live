import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { PASSWORD, startApp } from './helpers.ts';

let t: Awaited<ReturnType<typeof startApp>>;
before(async () => { t = await startApp({ demo: true }); });
after(() => t?.close());

const signup = async (username: string) => {
  const res = await t.api('POST', '/api/auth/signup', undefined, { username, displayName: `The ${username}`, password: PASSWORD });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return { token: res.body.token as string, id: res.body.user.id as string };
};
const inBoard = (token: string, boardId: string) => ({ 'x-workspace': boardId, token });

test('creating a board needs a 2 to 60 character name, adds default columns and labels, and makes the creator Coordinator', async () => {
  const u = await signup('maker');
  for (const name of [undefined, '', ' a ', 'x'.repeat(61)]) {
    assert.equal((await t.api('POST', '/api/workspaces', u.token, name === undefined ? {} : { name })).status, 400);
  }
  const res = await t.api('POST', '/api/workspaces', u.token, { name: '  Marketing Q1  ' });
  assert.equal(res.status, 201);
  const w = res.body.workspace;
  assert.deepEqual([w.name, w.role, w.cardCount, w.memberCount, w.slug], ['Marketing Q1', 'coordinator', 0, 1, null]);
  const board = await t.api('GET', '/api/board', u.token, undefined, { 'x-workspace': w.id });
  assert.deepEqual(board.body.columns.map((c: any) => c.name), ['To Do', 'In Progress', 'Done']);
  assert.deepEqual(board.body.labels.map((l: any) => l.name), ['Bug', 'Feature', 'Urgent', 'Blocked']);
  const list = (await t.ok('GET', '/api/workspaces', u.token)).workspaces;
  assert.deepEqual(list.map((x: any) => x.name), ["The maker's workspace", 'Marketing Q1']);
});

test('the Coordinator renames the board; a member cannot', async () => {
  const u = await signup('renamer');
  const { workspace } = (await t.ok('POST', '/api/workspaces', u.token, { name: 'Old name' }));
  const h = { 'x-workspace': workspace.id };
  assert.equal((await t.api('PATCH', '/api/workspaces/current', u.token, { name: 'N' }, h)).status, 400);
  const renamed = await t.api('PATCH', '/api/workspaces/current', u.token, { name: 'New name' }, h);
  assert.equal(renamed.body.workspace.name, 'New name');
  const other = await signup('outsider');
  const joined = await t.ok('POST', '/api/workspaces/join', other.token, { code: renamed.body.workspace.joinCode });
  assert.equal(joined.workspace.role, 'guest');
  assert.equal((await t.api('PATCH', '/api/workspaces/current', other.token, { name: 'Hijack' }, h)).status, 403);
});

test('every board has a unique KRO-XXXX join code, shown only to people who can invite, and the Coordinator can regenerate it', async () => {
  const u = await signup('coder');
  const { workspace } = await t.ok('POST', '/api/workspaces', u.token, { name: 'Coded board' });
  const h = { 'x-workspace': workspace.id };
  const current = (await t.api('GET', '/api/workspaces/current', u.token, undefined, h)).body.workspace;
  assert.match(current.joinCode, /^KRO-[A-Z0-9]{4}$/);
  const demo = (await t.ok('GET', '/api/workspaces/current', t.coord)).workspace;
  assert.match(demo.joinCode, /^KRO-[A-Z0-9]{4}$/);
  assert.notEqual(demo.joinCode, current.joinCode);

  const guest = await signup('visitor');
  await t.ok('POST', '/api/workspaces/join', guest.token, { code: current.joinCode });
  const asGuest = await t.api('GET', '/api/workspaces/current', guest.token, undefined, h);
  assert.equal(asGuest.body.workspace.joinCode, undefined);
  assert.equal((await t.api('POST', '/api/workspaces/join-code/regenerate', guest.token, {}, h)).status, 403);

  const fresh = (await t.api('POST', '/api/workspaces/join-code/regenerate', u.token, {}, h)).body.joinCode;
  assert.match(fresh, /^KRO-[A-Z0-9]{4}$/);
  assert.notEqual(fresh, current.joinCode);
  assert.equal((await t.api('POST', '/api/workspaces/join', (await signup('late')).token, { code: current.joinCode })).status, 404);
});

test('joining with a code makes a guest, is idempotent and case-insensitive, and rejects unknown codes', async () => {
  const owner = await signup('host');
  const { workspace } = await t.ok('POST', '/api/workspaces', owner.token, { name: 'Open house' });
  const code = (await t.api('GET', '/api/workspaces/current', owner.token, undefined, { 'x-workspace': workspace.id })).body.workspace.joinCode;
  const guest = await signup('joiner');
  const first = await t.ok('POST', '/api/workspaces/join', guest.token, { code: ` ${code.toLowerCase()} ` });
  assert.deepEqual([first.workspace.id, first.workspace.name, first.workspace.role, first.workspace.memberCount], [workspace.id, 'Open house', 'guest', 2]);
  const again = await t.ok('POST', '/api/workspaces/join', guest.token, { code });
  assert.equal(again.workspace.memberCount, 2);
  assert.equal((await t.api('POST', '/api/workspaces/join', guest.token, { code: 'KRO-NOPE' })).status, 404);
  assert.equal((await t.api('POST', '/api/workspaces/join', guest.token, {})).status, 400);
  assert.equal((await t.api('POST', '/api/workspaces/join', undefined, { code })).status, 401);
  const asGuest = await t.api('POST', '/api/cards', guest.token, { columnId: (await t.api('GET', '/api/board', guest.token, undefined, { 'x-workspace': workspace.id })).body.columns[0].id, title: 'no' }, { 'x-workspace': workspace.id });
  assert.equal(asGuest.status, 403);
});

test('a joined guest can be promoted by a member who can invite, but not to or from Coordinator', async () => {
  const owner = await signup('boss');
  const { workspace } = await t.ok('POST', '/api/workspaces', owner.token, { name: 'Promo board' });
  const h = { 'x-workspace': workspace.id };
  const code = (await t.api('GET', '/api/workspaces/current', owner.token, undefined, h)).body.workspace.joinCode;
  const helper = await signup('helper');
  const target = await signup('target');
  await t.ok('POST', '/api/workspaces/join', helper.token, { code });
  await t.ok('POST', '/api/workspaces/join', target.token, { code });
  assert.equal((await t.api('PATCH', `/api/users/${target.id}/role`, helper.token, { role: 'member' }, h)).status, 403);
  await t.api('PATCH', `/api/users/${helper.id}/role`, owner.token, { role: 'member' }, h);
  const ok = await t.api('PATCH', `/api/users/${target.id}/role`, helper.token, { role: 'member' }, h);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.user.role, 'member');
  assert.equal((await t.api('PATCH', `/api/users/${target.id}/role`, helper.token, { role: 'coordinator' }, h)).status, 403);
  const me = (await t.ok('GET', '/api/users', owner.token)).users;
  assert.ok(me.length >= 1);
  const ownerId = (await t.api('GET', '/api/users', owner.token, undefined, h)).body.users.find((u: any) => u.role === 'coordinator').id;
  assert.equal((await t.api('PATCH', `/api/users/${ownerId}/role`, helper.token, { role: 'guest' }, h)).status, 403);
  assert.equal((await t.api('GET', '/api/roles/assignable', helper.token, undefined, h)).status, 200);
  assert.equal((await t.api('GET', '/api/roles/assignable', target.token, undefined, h)).status, 200);
  assert.equal((await t.api('GET', '/api/roles', helper.token, undefined, h)).status, 403);
});

test('demo trucks stay inside Demo Fleet: new users never see them unless they join it', async () => {
  const u = await signup('fresh');
  const own = await t.ok('GET', '/api/board', u.token);
  assert.deepEqual(own.cards, []);
  const demoBoard = await t.board();
  assert.ok(demoBoard.cards.length >= 40);
  const { workspaces } = await t.ok('GET', '/api/workspaces', u.token);
  assert.ok(!workspaces.some((w: any) => w.slug === 'demo-fleet'));
  const demo = (await t.ok('GET', '/api/workspaces', t.coord)).workspaces[0];
  assert.deepEqual([demo.name, demo.slug, demo.cardCount >= 40], ['Demo Fleet', 'demo-fleet', true]);
  const code = (await t.ok('GET', '/api/workspaces/current', t.coord)).workspace.joinCode;
  const joined = await t.ok('POST', '/api/workspaces/join', u.token, { code });
  assert.equal(joined.workspace.slug, 'demo-fleet');
});

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
const dataUrl = (type: string, bytes: Buffer) => `data:${type};base64,${bytes.toString('base64')}`;

test('every user can upload, change and remove a validated profile picture', async () => {
  const u = await signup('pic');
  assert.equal((await t.ok('GET', '/api/me', u.token)).user.avatarUrl, null);
  const url = dataUrl('image/png', PNG);
  const set = await t.api('PUT', '/api/me/avatar', u.token, { avatarUrl: url });
  assert.equal(set.status, 200);
  assert.equal(set.body.user.avatarUrl, url);
  assert.equal((await t.ok('GET', '/api/me', u.token)).user.avatarUrl, url);
  assert.equal((await t.ok('GET', '/api/users', u.token)).users[0].avatarUrl, url);
  const jpeg = dataUrl('image/jpeg', Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(16)]));
  assert.equal((await t.api('PUT', '/api/me/avatar', u.token, { avatarUrl: jpeg })).status, 200);
  const webp = dataUrl('image/webp', Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(8)]));
  assert.equal((await t.api('PUT', '/api/me/avatar', u.token, { avatarUrl: webp })).status, 200);
  const removed = await t.api('DELETE', '/api/me/avatar', u.token);
  assert.equal(removed.body.user.avatarUrl, null);
  assert.equal((await t.ok('GET', '/api/me', u.token)).user.avatarUrl, null);
});

test('profile pictures must be PNG, JPEG or WebP, really are, and are at most 1 MB', async () => {
  const u = await signup('badpic');
  const put = (avatarUrl: unknown) => t.api('PUT', '/api/me/avatar', u.token, { avatarUrl });
  assert.equal((await put(dataUrl('image/gif', PNG))).status, 400);
  assert.equal((await put(dataUrl('image/svg+xml', Buffer.from('<svg/>')))).status, 400);
  assert.equal((await put('https://example.com/a.png')).status, 400);
  assert.equal((await put(dataUrl('image/png', Buffer.from('not a png at all')))).status, 400);
  assert.equal((await put(dataUrl('image/png', Buffer.concat([PNG, Buffer.alloc(1_000_000)])))).status, 400);
  assert.equal((await put(dataUrl('image/png', Buffer.concat([PNG, Buffer.alloc(990_000)])))).status, 200);
  assert.equal((await t.api('PUT', '/api/me/avatar', undefined, { avatarUrl: null })).status, 401);
});
