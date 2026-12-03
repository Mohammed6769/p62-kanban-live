import { CHECK, api, cardIn, confirmDialog, expect, makeCard, makeUser, signIn, COORDINATOR, test, unique } from './helpers.ts';

test('the Coordinator builds, edits, assigns and deletes a custom role; the member feels each change', async ({ openAs }) => {
  const name = unique('Dispatcher ');
  const renamed = `${name} Plus`;
  const member = await makeUser('member');
  const card = await makeCard(await signIn(COORDINATOR), CHECK);
  const admin = await openAs({ token: await signIn(COORDINATOR) }, '/admin');
  const roles = admin.getByRole('region', { name: 'Roles and permissions' });
  await expect(roles.getByRole('heading', { name: 'Roles & Permissions' })).toBeVisible();

  const form = roles.getByRole('form', { name: 'Create a role' });
  await form.getByLabel('Role name').fill(name);
  await form.getByRole('radio', { name: 'Teal' }).click();
  await form.getByLabel('Comment').check();
  await form.getByLabel('Move cards').check();
  await form.getByRole('button', { name: 'Create role' }).click();
  await expect(roles.getByText('Role created.')).toBeVisible();
  await expect(roles.getByRole('list', { name: `Active permissions of ${name}` })).toContainText('Move cards');
  await roles.getByRole('button', { name: `Edit role ${name}` }).click();
  const row = roles.getByRole('form', { name: `Role ${name}` });
  await expect(row.getByLabel('Comment')).toBeChecked();
  await expect(row.getByLabel('Create cards')).not.toBeChecked();

  await admin.getByLabel(`Role for ${member.username}`).selectOption({ label: name });
  await admin.getByRole('row', { name: new RegExp(member.username) }).getByRole('button', { name: 'Save role' }).click();
  await expect(confirmDialog(admin)).toContainText(`from Member to ${name}`);
  await confirmDialog(admin).getByRole('button', { name: 'Save role' }).click();
  await expect(admin.getByText('Role saved.')).toBeVisible();
  await expect(admin.getByRole('row', { name: new RegExp(member.username) }).locator('[data-role-badge]')).toHaveText(name);

  const page = await openAs(member);
  await expect(page.locator('header [data-role-badge]')).toHaveText(name);
  await expect(page.locator('header [data-role-badge]')).toHaveClass(/label-teal/);
  await expect(cardIn(page, card.title)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add card' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Manage labels' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Admin|Invite/ })).toHaveCount(0);
  await expect(cardIn(page, card.title).getByRole('button', { name: 'Move to…' })).toBeVisible();
  const refused = await fetch(`${new URL(page.url()).origin}/api/cards`, {
    method: 'POST',
    headers: { authorization: `Bearer ${member.token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ columnId: card.columnId, title: 'blocked' }),
  });
  expect(refused.status).toBe(403);

  await row.getByLabel(`Name of ${name}`).fill(renamed);
  await row.getByLabel('Create cards').check();
  await row.getByRole('button', { name: 'Save role' }).click();
  await expect(roles.getByRole('listitem', { name: `Custom role ${renamed}` })).toBeVisible();
  await page.reload();
  await expect(page.locator('header [data-role-badge]')).toHaveText(renamed);
  await expect(page.getByRole('button', { name: 'Add card' }).first()).toBeVisible();

  await roles.getByRole('button', { name: `Delete role ${renamed}` }).click();
  await expect(confirmDialog(admin)).toContainText('1 member with this role become Members');
  await confirmDialog(admin).getByRole('button', { name: 'Delete role' }).click();
  await expect(admin.getByText('Role deleted.')).toBeVisible();
  await page.reload();
  await expect(page.locator('header [data-role-badge]')).toHaveText('Member');
  await expect(page.getByRole('button', { name: 'Add card' }).first()).toBeVisible();
  await expect(admin.getByRole('row', { name: new RegExp(member.username) }).locator('[data-role-badge]')).toHaveText('Member');
});

test('a Member cannot open Roles & Permissions or call the roles API', async ({ openAs }) => {
  const member = await makeUser('member');
  const page = await openAs(member, '/admin');
  await expect(page.getByRole('heading', { name: 'Roles & Permissions' })).toHaveCount(0);
  await expect(api('GET', '/api/roles', member.token)).rejects.toThrow(/403/);
});
