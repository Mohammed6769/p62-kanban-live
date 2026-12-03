import type { Page } from '@playwright/test';
import { api, apiMove, CHECK, PREP, READY, RESERVED, SOLD, cardIn, COORDINATOR, dialog, expect, makeCard, makeUser, openCard, PASSWORD, signedInContext, signIn, test } from './helpers.ts';

const SCREENS = process.env.E2E_SCREENS ?? 'test-results/screens';
const SIZES = [{ suffix: '', width: 1440, height: 900 }, { suffix: '.small', width: 360, height: 780 }];

async function noSidewaysScroll(page: Page, what: string) {
  const wider = await page.evaluate(() => {
    const open = [...document.querySelectorAll('dialog[open]')];
    return [document.documentElement, ...open].filter((e) => e.scrollWidth > e.clientWidth + 1).length;
  });
  expect(wider, `${what} scrolls sideways`).toBe(0);
}

test.describe.configure({ mode: 'serial' });

let data: { coordinator: string; main: any; sold: any };

test.beforeAll(async () => {
  const coordinator = await signIn(COORDINATOR);
  const ana = await makeUser('member', 'ana');
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const main = await makeCard(coordinator, CHECK, 'Volvo FH 500 2020 YV2RT40A1LB123456', {
    description: '612 000 km, Euro 6, retarder. Minimum price 38 500 EUR.', assigneeId: ana.id, dueDate: day(1), labels: ['Urgent', 'Leasing'],
  });
  await makeCard(coordinator, CHECK, 'DAF XF 480 2019 XLRTEH4300G987654', { dueDate: day(-3), labels: ['Fără RAR'] });
  await makeCard(coordinator, PREP, 'MAN TGX 18.470 2021 WMA06XZZ9MM456789', { assigneeId: ana.id });
  await makeCard(coordinator, READY, 'Mercedes-Benz Actros 1845 2022 W1T96340310654321', { labels: ['Export'] });
  await makeCard(coordinator, RESERVED, 'Scania S500 2021 YS2S4X20005612345');
  const sold = await apiMove(coordinator, await makeCard(coordinator, CHECK, 'Iveco S-Way 2020 WJMM1VTH60C112233'), SOLD);
  await api('POST', `/api/cards/${main.id}/comments`, ana.token, { cardId: main.id, body: `@${COORDINATOR} documents arrive tomorrow` });
  const old = await makeCard(coordinator, CHECK, 'Renault T480 2018 VF611A164JD001122', { labels: ['Export'] });
  await api('POST', `/api/cards/${old.id}/archive`, coordinator, { version: old.version });
  data = { coordinator, main, sold };
});

for (const theme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    test(`screenshots ${theme} ${size.width}px, without sideways scroll`, async ({ browser }) => {
      const options = { viewport: { width: size.width, height: size.height }, colorScheme: theme, hasTouch: size.width === 360 };
      const shoot = async (page: Page, id: string) => {
        await noSidewaysScroll(page, `${id} ${theme} ${size.width}`);
        await page.screenshot({ path: `${SCREENS}/${id}.${theme}${size.suffix}.png`, animations: 'disabled' });
      };

      const anonymous = await browser.newContext(options);
      const signedOut = await anonymous.newPage();
      await signedOut.goto('/');
      await expect(signedOut.getByRole('heading', { name: 'Sign in' })).toBeVisible();
      await shoot(signedOut, 'DS-007');
      await signedOut.getByRole('link', { name: 'Create an account' }).click();
      await expect(signedOut.getByRole('heading', { name: 'Sign up' })).toBeVisible();
      await shoot(signedOut, 'DS-007-signup');
      await signedOut.goto('/invite/not-a-real-token');
      await signedOut.getByLabel('New password').fill(PASSWORD);
      await signedOut.getByRole('button', { name: 'Set password and sign in' }).click();
      await expect(signedOut.getByRole('alert')).toBeVisible();
      await shoot(signedOut, 'DS-007-accept');
      await anonymous.close();

      const context = await signedInContext(browser, data.coordinator, options);
      const page = await context.newPage();
      await page.goto('/workspaces');
      await expect(page.getByRole('button', { name: 'Open Demo Fleet' })).toBeVisible();
      await shoot(page, 'DS-007-hub');
      await page.goto('/');
      await expect(cardIn(page, data.main.title)).toBeVisible();
      await shoot(page, 'DS-001');

      await page.getByRole('button', { name: /^Notifications/ }).click();
      await expect(page.getByRole('region', { name: 'Notifications' })).toContainText('You were mentioned');
      await shoot(page, 'DS-006');
      await page.keyboard.press('Escape');

      await page.getByRole('button', { name: 'Manage labels' }).click();
      await expect(dialog(page, 'Board labels')).toBeVisible();
      await shoot(page, 'DS-001-labels');
      await page.keyboard.press('Escape');

      const box = await openCard(page, data.main.title);
      await expect(box.getByRole('region', { name: 'Comments' })).toContainText('documents arrive tomorrow');
      await shoot(page, 'DS-002');

      await box.getByLabel('Description').fill('612 000 km. Minimum price 37 000 EUR.');
      const current = (await api('GET', `/api/cards/${data.main.id}`, data.coordinator)).card;
      await api('PATCH', `/api/cards/${data.main.id}`, data.coordinator,
        { version: current.version, changes: { description: `613 000 km, new tyres (${theme} ${size.width}). Minimum price 38 000 EUR.` } });
      await box.getByRole('button', { name: 'Save changes' }).click();
      const conflict = dialog(page, 'Resolve conflict');
      await expect(conflict).toContainText('new tyres');
      await shoot(page, 'DS-003');
      await conflict.getByRole('button', { name: 'Use server version' }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Discard draft' }).click();
      await page.keyboard.press('Escape');

      await page.goto('/archived');
      await expect(page.getByRole('row', { name: /Renault/ })).toBeVisible();
      await shoot(page, 'DS-004');
      await page.goto('/admin');
      await expect(page.getByRole('row', { name: /ana/ }).first()).toBeVisible();
      await shoot(page, 'DS-005');
      await page.getByRole('button', { name: 'All accounts' }).click();
      await expect(page.getByRole('region', { name: 'Active invites' })).toBeVisible();
      await shoot(page, 'DS-005-site');
      await context.close();
    });
  }
}
