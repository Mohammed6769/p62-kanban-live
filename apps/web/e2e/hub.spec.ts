import type { Browser } from '@playwright/test';
import { api, BASE, column, expect, PASSWORD, test, unique } from './helpers.ts';

async function inBoard(browser: Browser, token: string, boardId: string, path: string, permissions: string[] = []) {
  const context = await browser.newContext({
    permissions,
    storageState: { cookies: [], origins: [{ origin: new URL(BASE).origin, localStorage: [
      { name: 'p62.token', value: token }, { name: 'p62.workspace', value: boardId }] }] },
  });
  const page = await context.newPage();
  await page.goto(path);
  return { page, context };
}

const current = async (token: string, boardId: string) => (await fetch(`${BASE}/api/workspaces/current`, {
  headers: { authorization: `Bearer ${token}`, 'x-workspace': boardId },
}).then((r) => r.json())).workspace;

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

async function newAccount(prefix: string, displayName = 'Hub Tester') {
  const username = unique(prefix);
  const res = await api('POST', '/api/auth/signup', undefined, { username, displayName, password: PASSWORD });
  return { username, token: res.token as string, id: res.user.id as string };
}

test('signing in lands on the hub; boards are listed by name and open by name; Boards returns to it', async ({ page }) => {
  const user = await newAccount('hub');
  await api('POST', '/api/workspaces', user.token, { name: 'Roadmap 2027' });
  await page.goto('/sign-in');
  await page.getByLabel('Username or email').fill(user.username);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your boards' })).toBeVisible();
  await expect(page).toHaveURL(/\/workspaces$/);
  const list = page.getByRole('list', { name: 'Your boards' });
  await expect(list.getByRole('heading', { name: 'Roadmap 2027' })).toBeVisible();
  const item = list.getByRole('listitem').filter({ hasText: 'Roadmap 2027' });
  await expect(item).toContainText('Coordinator');
  await expect(item).toContainText('0 cards');
  await expect(item).toContainText('1 member');
  await expect(page.locator('.auth-showcase')).toContainText('KanbanRO');
  await page.getByRole('button', { name: 'Open Roadmap 2027' }).click();
  await expect(page.locator('.board-name')).toHaveText('Roadmap 2027');
  await expect(page).toHaveTitle('KanbanRO');
  await page.getByRole('link', { name: 'Boards' }).click();
  await expect(page.getByRole('heading', { name: 'Your boards' })).toBeVisible();
});

test('creating a board from the hub needs a name and opens it with default columns', async ({ openAs }) => {
  const user = await newAccount('maker');
  const page = await openAs(user, '/workspaces');
  const form = page.getByRole('form', { name: 'Create new Kanban board' });
  const create = form.getByRole('button', { name: 'Create board' });
  await expect(create).toBeDisabled();
  await form.getByLabel('Board name').fill('Ops weekly');
  await create.click();
  await expect(page.locator('.board-name')).toHaveText('Ops weekly');
  for (const name of ['To Do', 'In Progress', 'Done']) await expect(column(page, name)).toBeVisible();
});

test('joining with a code opens the board as a Guest; the Coordinator then changes the role in Admin', async ({ openAs }) => {
  const owner = await newAccount('owner', 'Board Owner');
  const { workspace } = await api('POST', '/api/workspaces', owner.token, { name: 'Shared plans' });
  const code = (await current(owner.token, workspace.id)).joinCode as string;
  const guest = await newAccount('joiner', 'Join Er');

  const page = await openAs(guest, '/workspaces');
  const form = page.getByRole('form', { name: 'Join a board with code' });
  await form.getByLabel('Join code').fill('KRO-ZZZZ');
  await form.getByRole('button', { name: 'Join board' }).click();
  await expect(form.getByRole('alert')).toContainText('No board has this code');
  await form.getByLabel('Join code').fill(code.toLowerCase());
  await form.getByRole('button', { name: 'Join board' }).click();
  await expect(page.locator('.board-name')).toHaveText('Shared plans');
  await expect(page.locator('[data-role-badge]').first()).toHaveText('Guest');

  const admin = await openAs(owner, '/workspaces');
  await admin.getByRole('button', { name: 'Open Shared plans' }).click();
  await admin.getByRole('link', { name: 'Admin' }).click();
  await expect(admin.getByLabel('Board join code')).toHaveText(code);
  await admin.getByLabel(`Role for ${guest.username}`).selectOption('member');
  await admin.getByRole('row').filter({ hasText: guest.username }).getByRole('button', { name: 'Save role' }).click();
  await admin.getByRole('alertdialog').getByRole('button', { name: 'Save role' }).click();
  await expect(admin.getByText('Role saved.')).toBeVisible();
});

test('Admin: copy and regenerate the join code, and rename the board', async ({ browser }) => {
  const owner = await newAccount('admin', 'Code Owner');
  const { workspace } = await api('POST', '/api/workspaces', owner.token, { name: 'Before rename' });
  const { page, context } = await inBoard(browser, owner.token, workspace.id, '/admin');
  const code = page.getByLabel('Board join code');
  await expect(code).toHaveText(/^KRO-[A-Z0-9]{4}$/);
  const before = await code.innerText();
  await page.getByRole('button', { name: 'Copy code' }).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  await page.getByRole('button', { name: 'Regenerate code' }).click();
  await expect(code).not.toHaveText(before);
  await page.getByLabel('Board name').fill('After rename');
  await page.getByRole('button', { name: 'Rename board' }).click();
  await expect(page.getByText('Board renamed.')).toBeVisible();
  await page.getByRole('link', { name: 'Back to Board' }).click();
  await expect(page.locator('.board-name')).toHaveText('After rename');
  await context.close();
});

test('profile: upload, change and remove a picture; it shows in the header, the card and the team table', async ({ openAs }) => {
  const user = await newAccount('pic', 'Pic Person');
  const board = await api('GET', '/api/board', user.token);
  await api('POST', '/api/cards', user.token, { columnId: board.columns[0].id, title: 'Avatar card', assigneeId: user.id });
  const page = await openAs(user);
  const chip = page.getByRole('button', { name: 'Profile' });
  await expect(chip.locator('[data-avatar="initials"]')).toBeVisible();
  await chip.click();
  const profile = page.getByRole('dialog', { name: 'Profile' });
  await profile.getByLabel('Profile picture file').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: PNG });
  await expect(profile.locator('[data-avatar="image"]')).toBeVisible();
  await expect(profile.getByRole('button', { name: 'Change picture' })).toBeVisible();
  await profile.getByLabel('Profile picture file').setInputFiles({ name: 'bad.gif', mimeType: 'image/gif', buffer: PNG });
  await expect(profile.getByRole('alert')).toContainText('PNG, JPEG or WebP');
  await profile.getByRole('button', { name: 'Close' }).click();
  await expect(chip.locator('[data-avatar="image"]')).toBeVisible();
  await expect(page.getByRole('article', { name: 'Avatar card' }).locator('[data-avatar="image"]')).toBeVisible();
  await page.getByRole('link', { name: 'Admin' }).click();
  await expect(page.getByRole('table').locator('[data-avatar="image"]')).toBeVisible();
  await page.getByRole('link', { name: 'Back to Board' }).click();
  await chip.click();
  await profile.getByRole('button', { name: 'Remove picture' }).click();
  await expect(profile.locator('[data-avatar="initials"]')).toBeVisible();
  await profile.getByRole('button', { name: 'Close' }).click();
  await expect(chip.locator('[data-avatar="initials"]')).toBeVisible();
});

test('a member who can invite opens Admin and promotes a Guest, but cannot touch the Coordinator', async ({ browser }) => {
  const owner = await newAccount('boss', 'The Boss');
  const { workspace } = await api('POST', '/api/workspaces', owner.token, { name: 'Delegation' });
  const code = (await current(owner.token, workspace.id)).joinCode as string;
  const helper = await newAccount('helper', 'Helper Hand');
  const newbie = await newAccount('newbie', 'New Bie');
  await api('POST', '/api/workspaces/join', helper.token, { code });
  await api('POST', '/api/workspaces/join', newbie.token, { code });
  await fetch(`${BASE}/api/users/${helper.id}/role`, {
    method: 'PATCH', body: JSON.stringify({ role: 'member' }),
    headers: { authorization: `Bearer ${owner.token}`, 'x-workspace': workspace.id, 'content-type': 'application/json' },
  });

  const { page, context } = await inBoard(browser, helper.token, workspace.id, '/admin');
  await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();
  await expect(page.getByLabel(`Role for ${owner.username}`)).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Regenerate code' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Rename board' })).toHaveCount(0);
  await page.getByLabel(`Role for ${newbie.username}`).selectOption('member');
  await page.getByRole('row').filter({ hasText: newbie.username }).getByRole('button', { name: 'Save role' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Save role' }).click();
  await expect(page.getByText('Role saved.')).toBeVisible();
  await context.close();
});
