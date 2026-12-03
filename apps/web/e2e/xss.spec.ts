import { api, cardIn, CHECK, expect, makeCard, makeUser, openCard, test, unique } from './helpers.ts';

test('HTML and script payloads in a title, description and comment show as text and never run', async ({ openAs }) => {
  const user = await makeUser('member');
  const marker = unique('xss');
  const payload = `<img src=x onerror="window.pwned=1">${marker}`;
  const card = await makeCard(user.token, CHECK, payload, { description: `<script>window.pwned=1</script>${marker}` });
  await api('POST', `/api/cards/${card.id}/comments`, user.token, { body: `<svg onload="window.pwned=1">${marker}` });
  const page = await openAs(user);
  let dialogs = 0;
  page.on('dialog', (shown) => { dialogs += 1; void shown.dismiss(); });
  await expect(cardIn(page, payload)).toContainText(payload);
  const box = await openCard(page, payload);
  await expect(box.getByLabel('Description')).toHaveValue(`<script>window.pwned=1</script>${marker}`);
  await expect(box.getByText(`<svg onload="window.pwned=1">${marker}`)).toBeVisible();
  await expect(page.locator('img[src="x"], svg[onload]')).toHaveCount(0);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => (window as any).pwned)).toBeUndefined();
  expect(dialogs).toBe(0);
});
