import { api, boardData, cardIn, CHECK, column, confirmDialog, COORDINATOR, dialog, expect, makeCard, makeUser, PASSWORD, signIn, test, unique } from './helpers.ts';

test('anyone can sign up and becomes the Coordinator of their own board, who invites from Admin', async ({ page }) => {
  const username = unique('signup');
  await page.goto('/');
  await page.getByRole('link', { name: 'Create an account' }).click();
  const submit = page.getByRole('button', { name: 'Sign up' });
  await page.getByLabel('Username').fill(username);
  await page.getByLabel('Display name').fill(`Dana ${username}`);
  await page.getByLabel('Password').fill('1234567');
  await expect(submit).toBeDisabled();
  await page.getByLabel('Username').fill(COORDINATOR);
  await page.getByLabel('Password').fill(PASSWORD);
  await submit.click();
  await expect(page.getByRole('alert')).toContainText('This username is already taken.');
  await page.getByLabel('Username').fill(username);
  await submit.click();
  await expect(page.getByRole('heading', { name: 'Board', exact: true })).toBeVisible();
  await expect(page.getByText(`Dana ${username}`, { exact: true })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Filters' })).toContainText('Bug');

  await page.getByRole('link', { name: 'Admin' }).click();
  await expect(page.getByLabel('Role', { exact: true }).getByRole('option')).toHaveText(['Choose a role', 'Coordinator', 'Member', 'Guest']);
  await page.getByLabel('Username', { exact: true }).fill(unique('friend'));
  await page.getByLabel('Role', { exact: true }).selectOption('guest');
  await page.getByRole('button', { name: 'Invite user' }).click();
  expect(await page.getByLabel('Invite link').inputValue()).toContain('/invite/');
});

test('labels are created, renamed, recolored, filtered and deleted on the board, live for others', async ({ openAs }) => {
  const member = await openAs(await makeUser('member'));
  const coordinator = await openAs(await makeUser('coordinator'));
  const first = unique('Inspect ');
  const renamed = unique('Checked ');

  await member.getByRole('button', { name: 'Manage labels' }).click();
  const box = dialog(member, 'Board labels');
  await box.getByLabel('New label', { exact: true }).fill(first);
  await box.getByRole('radiogroup', { name: 'New label color' }).getByRole('radio', { name: 'Purple' }).click();
  await box.getByRole('button', { name: 'Create label' }).click();
  await box.getByLabel(`Name of ${first}`).fill(renamed);
  await box.getByRole('radiogroup', { name: `Color of ${first}` }).getByRole('radio', { name: 'Teal' }).click();
  await box.getByRole('form', { name: `Label ${first}` }).getByRole('button', { name: 'Save' }).click();
  await expect(box.getByRole('form', { name: `Label ${renamed}` }).locator('.label')).toHaveClass(/label-teal/);
  await expect(box.getByRole('button', { name: 'Delete' })).toHaveCount(0);
  await box.getByRole('button', { name: 'Close' }).click();

  const token = await signIn(COORDINATOR);
  const id = (await boardData(token)).labels.find((l: any) => l.name === renamed).id;
  const tagged = await makeCard(token, CHECK);
  await api('PATCH', `/api/cards/${tagged.id}`, token, { version: tagged.version, changes: { labels: [id] } });
  const other = await makeCard(token, CHECK);
  const filter = coordinator.getByRole('group', { name: 'Filters' }).getByRole('button', { name: renamed });
  await filter.click();
  await expect(cardIn(coordinator, tagged.title)).toContainText(renamed);
  await expect(cardIn(coordinator, other.title)).toHaveCount(0);

  await coordinator.getByRole('button', { name: 'Manage labels' }).click();
  await dialog(coordinator, 'Board labels').getByRole('form', { name: `Label ${renamed}` }).getByRole('button', { name: 'Delete' }).click();
  await confirmDialog(coordinator).getByRole('button', { name: 'Delete label' }).click();
  await dialog(coordinator, 'Board labels').getByRole('button', { name: 'Close' }).click();
  await expect(filter).toHaveCount(0);
  await expect(cardIn(coordinator, other.title)).toBeVisible();
  await expect(cardIn(member, tagged.title)).not.toContainText(renamed);
});

test('the Coordinator deletes a column once it is empty', async ({ openAs }) => {
  const admin = await makeUser('coordinator');
  const name = unique('Temp ');
  await api('POST', '/api/columns', admin.token, { name });
  const card = await makeCard(admin.token, name);
  const page = await openAs(admin);
  const remove = async () => {
    await page.getByRole('button', { name: `Column menu: ${name}` }).click();
    await page.getByRole('button', { name: 'Delete column' }).click();
    await confirmDialog(page).getByRole('button', { name: 'Delete column' }).click();
  };
  await remove();
  await expect(page.getByRole('alert')).toContainText('Move or archive the cards in this column first.');
  await dialog(page, 'Column').getByRole('button', { name: 'Close' }).click();
  await api('POST', `/api/cards/${card.id}/archive`, admin.token, { version: card.version });
  await remove();
  await expect(column(page, name)).toHaveCount(0);
});
