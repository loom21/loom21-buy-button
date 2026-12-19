import type { Page } from '@playwright/test';
// @ts-expect-error: a plain JS module, shared with the demo server
import { createMockApi, MOCK_KEY } from '../mock/mock-api.mjs';

type MockApi = ReturnType<typeof createMockApi>;
type Request = { method: string; path: string; headers: Record<string, string>; body?: { [k: string]: unknown } };

const BASE = '/sf/storefront/v1';
export const button = (attrs = '', product = 'raw-honey-500g') =>
  `<loom21-buy-button key="${MOCK_KEY}" product="${product}" api-base="${BASE}" ${attrs}></loom21-buy-button>`;

/** The fixture page with buttons, and the API answered by the mock with these options. */
export async function setup(page: Page, options: object = {}, html = button()): Promise<MockApi> {
  const api = createMockApi(options);
  await page.route(`**${BASE}/**`, async route => {
    const req = route.request();
    const answer = api.handle({
      method: req.method(),
      path: new URL(req.url()).pathname,
      headers: await req.allHeaders(),
      body: req.postData() ? JSON.parse(req.postData()!) : undefined,
    });
    await route.fulfill({ status: answer.status, headers: answer.headers, body: answer.body == null ? '' : JSON.stringify(answer.body) });
  });
  await page.goto('/test/e2e/fixture.html');
  await addButtons(page, html);
  return api;
}

export async function addButtons(page: Page, html: string): Promise<void> {
  await page.evaluate(h => (document.getElementById('host')!.innerHTML = h), html);
}

export const requests = (api: MockApi, method: string, path: RegExp | string): Request[] =>
  (api.state.requests as Request[]).filter(r => r.method === method && (typeof path === 'string' ? r.path === path : path.test(r.path)));
export const events = (page: Page) => page.evaluate(() => (window as unknown as { __events: { name: string; detail: Record<string, unknown> }[] }).__events);
export const dialog = (page: Page) => page.getByRole('dialog');

export async function fillForm(page: Page): Promise<void> {
  await dialog(page).getByLabel(/^Email/).fill('maria@example.com');
  await dialog(page).getByLabel('Name', { exact: true }).fill('Maria Petrova');
}

export const noShipping = { shippingMethods: [] };
