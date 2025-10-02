import { test, expect } from '@playwright/test';

test.describe('App UI - add/remove/sort/last-updated', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('add BTCUSD and see live price + last updated', async ({ page }) => {
    const input = page.getByPlaceholder('Add ticker e.g. BTCUSD');
    await input.fill('BTCUSD');
    await page.getByRole('button', { name: 'Add' }).click();
    await page.getByRole('button', { name: 'Refresh' }).click();

    const item = page.locator('li', { hasText: 'BTCUSD:' });
    await expect(item).toBeVisible();

    // Wait for price to appear (snapshot should make it quick)
    await expect(item).toContainText(/BTCUSD:\s+\d/);

    // Last updated timestamp appears after first tick
    await expect(item).toContainText('updated');
  });

  test('alphabetical sorting after adding multiple tickers', async ({ page }) => {
    const input = page.getByPlaceholder('Add ticker e.g. BTCUSD');
    const add = page.getByRole('button', { name: 'Add' });
    await input.fill('ETHUSD'); await add.click();
    await input.fill('BTCUSD'); await add.click();
    await page.getByRole('button', { name: 'Refresh' }).click();

    const items = page.locator('ul > li');
    const texts = await items.allTextContents();
    // Expect BTCUSD to appear before ETHUSD
    const idxB = texts.findIndex(t => /BTCUSD:/.test(t));
    const idxE = texts.findIndex(t => /ETHUSD:/.test(t));
    expect(idxB).toBeGreaterThanOrEqual(0);
    expect(idxE).toBeGreaterThan(idxB);
  });

  test('remove ticker hides it from the list', async ({ page }) => {
    const input = page.getByPlaceholder('Add ticker e.g. BTCUSD');
    const add = page.getByRole('button', { name: 'Add' });
    await input.fill('BTCUSD'); await add.click();
    await page.getByRole('button', { name: 'Refresh' }).click();

    const row = page.locator('li', { hasText: 'BTCUSD:' });
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: 'Remove' }).click();
    await page.getByRole('button', { name: 'Refresh' }).click();
    await expect(page.locator('li', { hasText: 'BTCUSD:' })).toHaveCount(0);
  });
});


