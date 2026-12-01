import { randomBytes } from 'node:crypto';
import { expect, test as base, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test';

export const BASE = process.env.E2E_BASE_URL ?? 'http://web';
export const COORDINATOR = process.env.COORDINATOR_USERNAME!;
export const PASSWORD = process.env.COORDINATOR_PASSWORD!;

export async function api(method: string, path: string, token?: string, body?: unknown): Promise<any> {
  const res = await fetch(BASE + path, {
    method,
    headers: { ...(token && { authorization: `Bearer ${token}` }), 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${text}`);
  return text ? JSON.parse(text) : undefined;
}

export const signIn = async (login: string) => (await api('POST', '/api/auth/login', undefined, { login, password: PASSWORD })).token as string;

export type Account = { id: string; username: string; token: string };
export const unique = (prefix: string) => `${prefix}${randomBytes(3).toString('hex')}`;

export async function makeUser(role: 'coordinator' | 'member' | 'guest', username = unique(role)): Promise<Account> {
  const invite = await api('POST', '/api/invites', await signIn(COORDINATOR), { username, role });
  const accepted = await api('POST', '/api/invites/accept', undefined, { token: invite.inviteToken, password: PASSWORD });
  return { id: accepted.user.id, username, token: accepted.token };
}

export async function boardData(token: string) {
  return api('GET', '/api/board', token);
}
export async function columnId(token: string, name: string): Promise<string> {
  return (await boardData(token)).columns.find((c: any) => c.name === name).id;
}
export async function labelIds(token: string, ...names: string[]): Promise<string[]> {
  const { labels } = await boardData(token);
  return names.map((name) => labels.find((l: any) => l.name === name).id);
}
export async function makeCard(token: string, column: string, title = unique('Truck '), extra: { labels?: string[]; [key: string]: unknown } = {}) {
  const labels = extra.labels && await labelIds(token, ...extra.labels);
  return (await api('POST', '/api/cards', token, { columnId: await columnId(token, column), title, ...extra, ...(labels && { labels }) })).card;
}
export const getCard = async (token: string, id: string) => (await api('GET', `/api/cards/${id}`, token)).card;
export async function apiMove(token: string, card: any, column: string, afterCardId: string | null = null) {
  return (await api('POST', `/api/cards/${card.id}/move`, token,
    { version: card.version, toColumnId: await columnId(token, column), afterCardId })).card;
}

export const CHECK = 'De verificat / Achiziție';
export const PREP = 'În pregătire / Service & Acte';
export const READY = 'Gata de vânzare';
export const RESERVED = 'Rezervat / Negociere';
export const SOLD = 'Vândut & Livrat';

export const column = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
export const cardIn = (scope: Page | Locator, title: string) => scope.getByRole('article', { name: title, exact: true });
export const dialog = (page: Page, name: string | RegExp) => page.getByRole('dialog', { name });
export const confirmDialog = (page: Page) => page.getByRole('alertdialog');

export async function openCard(page: Page, title: string) {
  await cardIn(page, title).getByRole('button', { name: title, exact: true }).click();
  const box = dialog(page, title);
  await expect(box).toBeVisible();
  return box;
}

export const test = base.extend<{ openAs: (account: { token: string }, path?: string) => Promise<Page> }>({
  openAs: async ({ browser }, use) => {
    const contexts: BrowserContext[] = [];
    await use(async (account, path = '/') => {
      const context = await signedInContext(browser, account.token);
      contexts.push(context);
      const page = await context.newPage();
      await page.goto(path);
      return page;
    });
    for (const context of contexts) await context.close();
  },
});

export const signedInContext = (browser: Browser, token: string, options: Parameters<Browser['newContext']>[0] = {}) =>
  browser.newContext({
    ...options,
    storageState: { cookies: [], origins: [{ origin: new URL(BASE).origin, localStorage: [{ name: 'p62.token', value: token }] }] },
  });

export { expect };
