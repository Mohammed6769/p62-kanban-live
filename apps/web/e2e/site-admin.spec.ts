import type { Page } from '@playwright/test';
import { api, BASE, confirmDialog, COORDINATOR, dialog, expect, PASSWORD, signIn, test, unique } from './helpers.ts';

async function signUpAccountOnly(page: Page, username: string) {
  await page.goto('/sign-up');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Display name').fill('Only Account');
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByLabel('Just create my account').check();
  await expect(page.getByLabel('Workspace name')).toHaveCount(0);
  await page.getByRole('button', { name: 'Sign up' }).click();
  await expect(page.getByRole('heading', { name: 'Your boards' })).toBeVisible();
}

test('sign up without a workspace, then join one with an invite code', async ({ page }) => {
  const owner = await api('POST', '/api/auth/signup', undefined, { username: unique('owner'), displayName: 'Code Owner', password: PASSWORD, workspaceName: 'Code board' });
  const code = (await api('GET', '/api/workspaces/current', owner.token)).workspace.joinCode as string;
  await signUpAccountOnly(page, unique('only'));
  await expect(page).toHaveURL(/\/workspaces$/);
  await expect(page.getByText('You are not in a workspace yet.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Admin' })).toHaveCount(0);
  await page.reload();
  await page.goto('/accept-invite');
  const form = page.getByRole('form', { name: 'Join a board with code' });
  await form.getByLabel('Join code').fill(code);
  await form.getByRole('button', { name: 'Join board' }).click();
  await expect(page.locator('.board-name')).toHaveText('Code board');
});

test('sign up without a workspace, then create one later', async ({ page }) => {
  await signUpAccountOnly(page, unique('later'));
  const form = page.getByRole('form', { name: 'Create new Kanban board' });
  await form.getByLabel('Board name').fill('Started later');
  await form.getByRole('button', { name: 'Create board' }).click();
  await expect(page.locator('.board-name')).toHaveText('Started later');
});

test('sign up with a named workspace opens it', async ({ page }) => {
  await page.goto('/sign-up');
  await page.getByLabel('Username').fill(unique('named'));
  await page.getByLabel('Display name').fill('Named Starter');
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByLabel('Workspace name').fill('My atelier');
  await page.getByRole('button', { name: 'Sign up' }).click();
  await expect(page.locator('.board-name')).toHaveText('My atelier');
});

test('the site administrator resets a password, changes a role, and deletes an account and a workspace', async ({ openAs }) => {
  const username = unique('target');
  const workspaceName = unique('Space ');
  const target = await api('POST', '/api/auth/signup', undefined, { username, displayName: 'Target Person', password: PASSWORD, workspaceName });
  const mate = unique('mate');
  await api('POST', '/api/invites', target.token, { username: mate, role: 'member' });

  const page = await openAs({ token: await signIn(COORDINATOR) }, '/site-admin');
  const accounts = page.getByRole('region', { name: 'All accounts' });
  const row = accounts.getByRole('row').filter({ hasText: `@${username}` });
  await expect(row).toContainText('Hashed (scrypt)');
  await expect(accounts.getByRole('row').filter({ hasText: `@${mate}` })).toContainText('Not set (invite pending)');
  await expect(page.getByRole('region', { name: 'Active invites' }).getByRole('row').filter({ hasText: mate })).toContainText(workspaceName);

  await page.getByRole('button', { name: `Reset password of ${username}` }).click();
  const reset = dialog(page, 'Reset password');
  await expect(reset.getByRole('button', { name: 'Set password' })).toBeDisabled();
  await reset.getByLabel('New password').fill('a-fresh-password');
  await reset.getByRole('button', { name: 'Set password' }).click();
  await expect(page.getByText(`New password set for ${username}.`)).toBeVisible();
  const login = (password: string) => fetch(`${BASE}/api/auth/login`, { method: 'POST', body: JSON.stringify({ login: username, password }) });
  expect((await login('a-fresh-password')).status).toBe(200);

  await page.getByLabel(`Role of ${mate} in ${workspaceName}`).selectOption('guest');
  await confirmDialog(page).getByRole('button', { name: 'Save role' }).click();
  await expect(page.getByText('Role saved.')).toBeVisible();
  await expect(page.getByLabel(`Role of ${mate} in ${workspaceName}`)).toHaveValue('guest');

  await page.getByRole('button', { name: `Delete workspace ${workspaceName}` }).click();
  await confirmDialog(page).getByRole('button', { name: 'Delete workspace' }).click();
  await expect(page.getByText('Workspace deleted.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'All workspaces' }).getByText(workspaceName)).toHaveCount(0);

  await page.getByRole('button', { name: `Delete account ${username}` }).click();
  await confirmDialog(page).getByRole('button', { name: 'Delete account' }).click();
  await expect(page.getByText('Account deleted.', { exact: true }).first()).toBeVisible();
  await expect(row).toContainText('Account deleted');
  expect((await login('a-fresh-password')).status).toBe(401);
});

test('the dedicated site administrator signs in with a spaced name and reaches /site-admin from the hub', async ({ page }) => {
  await page.goto('/sign-in');
  await page.getByLabel('Username or email').fill(process.env.SITE_ADMIN_USERNAME!);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('link', { name: 'Site admin' }).click();
  await expect(page).toHaveURL(/\/site-admin$/);
  await expect(page.getByRole('region', { name: 'All accounts' })).toContainText(`@${process.env.SITE_ADMIN_USERNAME}`);
  await expect(page.getByRole('region', { name: 'All workspaces' })).toContainText('Demo Fleet');
});

test('another workspace Coordinator sees no site administration', async ({ openAs }) => {
  const other = await api('POST', '/api/auth/signup', undefined, { username: unique('plain'), displayName: 'Plain Owner', password: PASSWORD });
  const page = await openAs(other, '/admin');
  await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'All accounts' })).toHaveCount(0);
  await page.goto('/site-admin');
  await expect(page.getByText('Only the site administrator can open this page.')).toBeVisible();
  await expect(page.getByRole('table')).toHaveCount(0);
  const refused = await fetch(`${BASE}/api/site-admin/overview`, { headers: { authorization: `Bearer ${other.token}` } });
  expect(refused.status).toBe(403);
});
