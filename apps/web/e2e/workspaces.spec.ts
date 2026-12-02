import { api, CHECK, column, COORDINATOR, expect, PASSWORD, signIn, test, unique } from './helpers.ts';

test('the sign-in showcase is a general workflow preview, not a fleet pitch', async ({ page }) => {
  await page.goto('/');
  const showcase = page.locator('.auth-showcase');
  await expect(showcase).toContainText('P62 Board');
  for (const text of ['Backlog', 'In Progress', 'Review', 'Done', 'Software', 'Operations', 'Sales', 'Fleet']) {
    await expect(showcase).toContainText(text);
  }
  await expect(showcase).not.toContainText(/truck|dealership|RAR/i);
});

test('a new sign-up gets a clean personal board and the summary adapts to it', async ({ page }) => {
  const username = unique('solo');
  await page.goto('/sign-up');
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Display name').fill('Solo Planner');
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign up' }).click();
  await expect(page.getByRole('heading', { name: 'Board', exact: true })).toBeVisible();
  for (const name of ['To Do', 'In Progress', 'Done']) await expect(column(page, name)).toBeVisible();
  await expect(column(page, CHECK)).toHaveCount(0);
  const summary = page.getByRole('list', { name: 'Board summary' });
  await expect(summary).toContainText('Active cards');
  await expect(summary).toContainText('Done');
  await expect(summary).toContainText('Overdue alerts');
  await expect(summary).not.toContainText('Portfolio value');
  await expect(page.getByRole('group', { name: 'Filters' })).toContainText('Bug');
  await expect(page.getByLabel('Workspace')).toHaveCount(0);

  const token = (await api('POST', '/api/auth/login', undefined, { login: username, password: PASSWORD })).token as string;
  const board = await api('GET', '/api/board', token);
  await api('POST', '/api/cards', token, {
    columnId: board.columns[0].id, title: 'Priced task', description: 'Minimum price 12 000 EUR.',
  });
  await page.reload();
  await expect(summary).toContainText('Portfolio value');
});

test('an existing account invited to the demo board switches between workspaces', async ({ browser }) => {
  const username = unique('both');
  const own = await api('POST', '/api/auth/signup', undefined, { username, displayName: 'Both Boards', password: PASSWORD });
  const invite = await api('POST', '/api/invites', await signIn(COORDINATOR), { username, role: 'member' });
  await api('POST', '/api/invites/accept', undefined, { token: invite.inviteToken, password: PASSWORD });

  const context = await browser.newContext({
    storageState: { cookies: [], origins: [{ origin: new URL(process.env.E2E_BASE_URL ?? 'http://web').origin, localStorage: [{ name: 'p62.token', value: own.token }] }] },
  });
  const page = await context.newPage();
  await page.goto('/');
  await expect(column(page, 'To Do')).toBeVisible();
  await page.getByLabel('Workspace').selectOption({ label: 'Demo Fleet' });
  await expect(column(page, CHECK)).toBeVisible();
  await expect(column(page, 'To Do')).toHaveCount(0);
  await page.reload();
  await expect(column(page, CHECK)).toBeVisible();
  await context.close();
});
