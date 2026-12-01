import { CHECK, READY, cardIn, column, confirmDialog, COORDINATOR, dialog, expect, makeCard, makeUser, openCard, signIn, test, unique } from './helpers.ts';

test('create, edit, comment with a mention, history, archive, restore and delete a card, live for another user', async ({ openAs }) => {
  const coordinator = { token: await signIn(COORDINATOR) };
  const member = await makeUser('member');
  const guest = await makeUser('guest');
  const boss = await openAs(coordinator);
  const other = await openAs(member);
  const title = unique('Scania R450 2021 ');

  await column(boss, CHECK).getByRole('button', { name: 'Add card' }).click();
  const create = dialog(boss, 'New card');
  await create.getByLabel('Title').fill(title);
  await create.getByLabel('Description').fill('420 000 km, minimum 41 000 EUR');
  await create.getByLabel('Assignee').selectOption(member.id);
  await create.getByLabel('Urgent').check();
  await create.getByRole('button', { name: 'Create card' }).click();
  await expect(cardIn(column(other, CHECK), title)).toBeVisible();

  const box = await openCard(boss, title);
  await box.getByLabel('Description').fill('421 000 km');
  await box.getByRole('button', { name: 'Save changes' }).click();
  await expect(box.getByText('Saved', { exact: true })).toBeVisible();

  const comment = box.getByLabel('Write a comment, @ to mention');
  await comment.pressSequentially(`@${member.username.slice(0, -1)}`);
  await expect(box.getByRole('option', { name: guest.username })).toHaveCount(0);
  await box.getByRole('listbox').getByRole('option', { name: member.username }).click();
  await comment.pressSequentially('please check');
  await box.getByRole('button', { name: 'Add comment' }).click();
  await expect(box.getByRole('region', { name: 'Comments' })).toContainText('please check');
  const history = box.getByRole('region', { name: 'Card history' });
  await expect(history).toContainText('created the card');
  await expect(history).toContainText('changed Description');
  await expect(history.getByRole('textbox')).toHaveCount(0);

  const bell = other.getByRole('button', { name: 'Notifications, 1 unread' });
  await bell.click();
  const panel = other.getByRole('region', { name: 'Notifications' });
  await expect(panel).toContainText('You were mentioned');
  await panel.getByRole('button', { name: new RegExp(title) }).click();
  await expect(dialog(other, title)).toBeVisible();
  await expect(other.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();

  await box.getByRole('button', { name: 'Archive card' }).click();
  await expect(confirmDialog(boss)).toContainText('The Coordinator can restore it to Gata de vânzare.');
  await confirmDialog(boss).getByRole('button', { name: 'Archive card' }).click();
  await expect(cardIn(boss, title)).toHaveCount(0);
  await expect(dialog(other, title)).toContainText('This card was archived.');

  await boss.getByRole('link', { name: 'Archived cards' }).click();
  const row = boss.getByRole('row', { name: new RegExp(title) });
  await row.getByRole('button', { name: 'Restore' }).click();
  await confirmDialog(boss).getByRole('button', { name: 'Restore' }).click();
  await expect(boss.getByText('Card restored to Gata de vânzare.')).toBeVisible();
  await boss.getByRole('link', { name: 'Back to Board' }).click();
  await expect(cardIn(column(boss, READY), title)).toBeVisible();

  const again = await openCard(boss, title);
  await again.getByRole('button', { name: 'Delete card' }).click();
  await expect(confirmDialog(boss)).toContainText('Delete this card? This cannot be undone.');
  await confirmDialog(boss).getByRole('button', { name: 'Delete card' }).click();
  await expect(cardIn(boss, title)).toHaveCount(0);
});

test('Mark all read clears the badge', async ({ openAs }) => {
  const coordinator = await makeUser('coordinator');
  await makeCard(coordinator.token, 'Rezervat / Negociere');
  const page = await openAs(coordinator);
  await page.getByRole('button', { name: /Notifications, \d+ unread/ }).click();
  const panel = page.getByRole('region', { name: 'Notifications' });
  await expect(panel).toContainText('Card reserved or in negotiation');
  await panel.getByRole('button', { name: 'Mark all read' }).click();
  await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible();
});

test('filters: mine, overdue and label', async ({ openAs }) => {
  const member = await makeUser('member');
  const late = await makeCard(member.token, CHECK, unique('Late '), { assigneeId: member.id, dueDate: '2020-01-01', labels: ['Export'] });
  const other = await makeCard(member.token, CHECK, unique('Other '), { labels: ['Leasing'] });
  const page = await openAs(member);
  const filters = page.getByRole('group', { name: 'Filters' });
  await expect(cardIn(page, late.title)).toContainText('Overdue');
  await filters.getByLabel('Mine').check();
  await expect(cardIn(page, other.title)).toHaveCount(0);
  await expect(cardIn(page, late.title)).toBeVisible();
  await filters.getByLabel('Overdue').check();
  await filters.getByRole('button', { name: 'Leasing' }).click();
  await expect(cardIn(page, late.title)).toHaveCount(0);
  await expect(column(page, CHECK)).toContainText('No matching cards.');
  await filters.getByRole('button', { name: 'Export' }).click();
  await expect(cardIn(page, late.title)).toBeVisible();
  await filters.getByRole('button', { name: 'Clear filters' }).click();
  await expect(cardIn(page, other.title)).toBeVisible();
});

test('markup in a title or comment is shown as text', async ({ openAs }) => {
  const member = await makeUser('member');
  const card = await makeCard(member.token, CHECK, unique('<img src=x onerror=alert(1)> '));
  const page = await openAs(member);
  await expect(cardIn(page, card.title)).toBeVisible();
  await expect(page.locator('img')).toHaveCount(0);
});
