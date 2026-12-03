import { api, COORDINATOR, dialog, expect, makeUser, PASSWORD, signIn, test, unique, confirmDialog } from './helpers.ts';

test('sign in: a wrong password keeps the username; the right one opens the Board; sign out returns', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  const submit = page.getByRole('button', { name: 'Sign in', exact: true });
  await expect(submit).toBeDisabled();
  await page.getByLabel('Username or email').fill(COORDINATOR);
  await page.getByLabel('Password').fill(unique('wrong'));
  await submit.click();
  await expect(page.getByRole('alert')).toContainText('Wrong username, email or password.');
  await expect(page.getByLabel('Username or email')).toHaveValue(COORDINATOR);
  await page.getByLabel('Password').fill(PASSWORD);
  await submit.click();
  await expect(page.getByRole('heading', { name: 'Your boards' })).toBeVisible();
  await page.getByRole('button', { name: 'Open Demo Fleet' }).click();
  await expect(page.getByRole('heading', { name: 'Board', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Board', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
});

test('a session ended elsewhere returns to sign-in', async ({ openAs }) => {
  const user = await makeUser('member');
  const page = await openAs(user);
  await expect(page.getByRole('heading', { name: 'Board', exact: true })).toBeVisible();
  await api('POST', '/api/auth/logout', user.token);
  await expect(page.getByText('Sign in again.')).toBeVisible();
});

test('the Coordinator invites a user, who sets a password through the link; the link works once', async ({ openAs, browser }) => {
  const admin = await openAs({ token: await signIn(COORDINATOR) }, '/admin');
  const username = unique('invited');
  const invite = admin.getByRole('button', { name: 'Invite user' });
  await admin.getByLabel('Username', { exact: true }).fill(username);
  await expect(invite).toBeDisabled();
  await admin.getByLabel('Role', { exact: true }).selectOption('member');
  await invite.click();
  await expect(admin.getByText('Invite created.')).toBeVisible();
  const link = await admin.getByLabel('Invite link').inputValue();
  expect(link).toContain('/invite/');

  const context = await browser.newContext();
  const guest = await context.newPage();
  await guest.goto(link);
  await guest.getByLabel('New password').fill(PASSWORD);
  await guest.getByRole('button', { name: 'Set password and sign in' }).click();
  await expect(guest.getByRole('heading', { name: 'Board', exact: true })).toBeVisible();
  await guest.getByRole('button', { name: 'Sign out' }).click();
  await guest.goto(link);
  await guest.getByLabel('New password').fill(PASSWORD);
  await guest.getByRole('button', { name: 'Set password and sign in' }).click();
  await expect(guest.getByRole('alert')).toContainText('This invite is not valid. Ask the Coordinator for a new one.');
  await guest.getByRole('link', { name: 'Go to sign in' }).click();
  await expect(guest.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await context.close();

  await admin.reload();
  await admin.getByLabel(`Role for ${username}`).selectOption('guest');
  await admin.getByRole('row', { name: new RegExp(username) }).getByRole('button', { name: 'Save role' }).click();
  await expect(confirmDialog(admin)).toContainText('from Member to Guest');
  await confirmDialog(admin).getByRole('button', { name: 'Save role' }).click();
  await expect(admin.getByText('Role saved.')).toBeVisible();
  await expect(dialog(admin, 'Resolve conflict')).toHaveCount(0);
});
