import { expect, test } from '@playwright/test';
import { button, dialog, fillForm, noShipping, requests, setup } from './helpers';

test('a product with variants: pick size and colour, see that variant, and order it', async ({ page }) => {
  const api = await setup(page, noShipping, button('quantity="5"', 't-shirt'));
  await expect(page.getByText('from €24.00 · 26,400 sats')).toBeVisible(); // the cheapest, 20 + 20% VAT
  await page.getByRole('button', { name: 'Buy now' }).click();

  const size = dialog(page).getByLabel('Size');
  const colour = dialog(page).getByLabel('Colour');
  const photo = dialog(page).locator('img');
  await expect(size).toBeFocused();
  await expect(size.locator('option').first()).toHaveText('Choose Size');
  await expect(dialog(page).getByText('from €24.00')).toBeVisible();
  await expect(photo).toHaveAttribute('src', /honey/);
  await fillForm(page);

  await size.selectOption('S');
  expect(requests(api, 'POST', '/quotes')).toHaveLength(0); // nothing to price yet
  await colour.selectOption('Black');
  await expect(dialog(page).locator('#l21p')).toHaveText('€30.00 · 33,000 sats');
  await expect(photo).toHaveAttribute('src', /candle/);
  await expect(dialog(page).getByRole('spinbutton')).toHaveValue('3'); // only 3 of these
  await expect(dialog(page).getByRole('button', { name: 'Pay €90.00' })).toBeVisible();
  await expect(dialog(page).getByLabel(/^Email/)).toHaveValue('maria@example.com'); // the form is kept

  await colour.selectOption('White');
  await expect(photo).toHaveAttribute('src', /honey/);
  await expect(dialog(page).getByRole('button', { name: 'Pay €72.00' })).toBeVisible();
  await colour.selectOption('Black');
  await dialog(page).getByRole('button', { name: 'Pay €90.00' }).click();
  await expect(dialog(page).getByRole('img', { name: 'Lightning invoice QR code' })).toBeVisible();
  await expect(dialog(page).getByText('S / Black')).toBeVisible();
  expect(requests(api, 'POST', '/checkouts')[0].body).toMatchObject({ items: [{ productId: 102, quantity: 3 }] });
  expect(requests(api, 'POST', '/quotes').flatMap(r => (r.body!.items as { productId: number }[]).map(i => i.productId))).not.toContain(100);
});

test('a sold-out or missing combination is disabled, and a pick can be taken back', async ({ page }) => {
  await setup(page, noShipping, button('', 't-shirt'));
  await page.getByRole('button', { name: 'Buy now' }).click();
  const size = dialog(page).getByLabel('Size');
  const colour = dialog(page).getByLabel('Colour');
  const black = colour.locator('option[value=Black]');
  await expect(black).not.toHaveAttribute('disabled');
  for (const value of ['M', 'L']) {
    await size.selectOption(value);
    await expect(black).toHaveAttribute('disabled');
    await expect(black).toHaveText('Black (Sold out)');
  }

  await colour.selectOption('White');
  await expect(dialog(page).getByRole('button', { name: 'Pay €24.00' })).toBeVisible();
  await size.selectOption(''); // the total goes with the pick
  await expect(dialog(page).getByRole('button', { name: 'Pay', exact: true })).toBeVisible();
  await expect(dialog(page).getByText('from €24.00')).toBeVisible();
  await colour.selectOption('Black');
  await expect(size.locator('option:disabled')).toHaveText(['M (Sold out)', 'L (Sold out)']);
});

test('paying without a pick marks the options and sends nothing', async ({ page }) => {
  const api = await setup(page, noShipping, button('', 't-shirt'));
  await page.getByRole('button', { name: 'Buy now' }).click();
  await fillForm(page);
  await dialog(page).getByLabel('Colour').selectOption('White');
  await dialog(page).getByRole('button', { name: 'Pay', exact: true }).click();
  await expect(dialog(page).getByRole('alert')).toHaveText('Please check the highlighted fields.');
  await expect(dialog(page).getByLabel('Size')).toHaveAttribute('aria-invalid', 'true');
  await expect(dialog(page).getByLabel('Size')).toBeFocused();
  await expect(dialog(page).getByLabel('Colour')).not.toHaveAttribute('aria-invalid', 'true');
  expect(requests(api, 'POST', '/checkouts')).toHaveLength(0);
});

test("a variant's own id is sold like a product without variants", async ({ page }) => {
  const api = await setup(page, noShipping, button('', '102'));
  await expect(page.getByText('€30.00 · 33,000 sats')).toBeVisible();
  await page.getByRole('button', { name: 'Buy now' }).click();
  await expect(dialog(page).getByRole('heading', { name: 'T-shirt — S / Black' })).toBeVisible();
  await expect(dialog(page).locator('select')).toHaveCount(0);
  await fillForm(page);
  await dialog(page).getByRole('button', { name: 'Pay €30.00' }).click();
  await expect(dialog(page).getByRole('img', { name: 'Lightning invoice QR code' })).toBeVisible();
  expect(requests(api, 'POST', '/checkouts')[0].body).toMatchObject({ items: [{ productId: 102, quantity: 1 }] });
});

test('the only variant is picked already; the picker speaks Bulgarian', async ({ page }) => {
  await setup(page, noShipping, button('', 'one-size-cap') + button('locale="bg"', 't-shirt'));
  await page.getByRole('button', { name: 'Buy now' }).click();
  await expect(dialog(page).getByLabel('Size')).toHaveValue('One size');
  await expect(dialog(page).getByRole('button', { name: 'Pay €18.00' })).toBeVisible();
  await page.keyboard.press('Escape');

  await expect(page.getByText(/^от 24,00/)).toBeVisible();
  await page.getByRole('button', { name: 'Купи' }).click();
  await dialog(page).getByLabel('Size').selectOption('M');
  await expect(dialog(page).getByLabel('Size').locator('option').first()).toHaveText('Изберете Size');
  await expect(dialog(page).getByLabel('Colour').locator('option[value=Black]')).toHaveText('Black (Изчерпан)');
});

test("a group without a photo shows each variant's own, and none for a variant without", async ({ page }) => {
  await setup(page, noShipping, button('', 'mug'));
  await page.getByRole('button', { name: 'Buy now' }).click();
  const photo = dialog(page).locator('.hd > img');
  const colour = dialog(page).getByLabel('Colour');
  await expect(photo).toBeHidden();
  await colour.selectOption('Blue');
  await expect(photo).toHaveAttribute('src', /candle/);
  await expect(dialog(page).getByRole('button', { name: 'Pay €14.40' })).toBeVisible(); // the quote still comes
  await colour.selectOption('Red');
  await expect(photo).toBeHidden();
  await expect(dialog(page).getByRole('button', { name: 'Pay €14.40' })).toBeVisible();
});

test('the options are locked while the checkout is made, and Pay stays off', async ({ page }) => {
  const api = await setup(page, noShipping, button('', 't-shirt'));
  let release!: () => void;
  const held = new Promise<void>(resolve => (release = resolve));
  await page.route('**/checkouts', async route => {
    await held;
    await route.fallback();
  });
  await page.getByRole('button', { name: 'Buy now' }).click();
  await fillForm(page);
  await dialog(page).getByLabel('Size').selectOption('S');
  await dialog(page).getByLabel('Colour').selectOption('White');
  await dialog(page).getByRole('button', { name: 'Pay €24.00' }).click();
  await expect(dialog(page).getByLabel('Size')).toBeDisabled();
  await expect(dialog(page).getByLabel('Colour')).toBeDisabled();
  await expect(dialog(page).locator('[part=pay]')).toBeDisabled();
  release();
  await expect(dialog(page).getByText('S / White')).toBeVisible();
  expect(requests(api, 'POST', '/checkouts')[0].body).toMatchObject({ items: [{ productId: 101 }] });
});
