import { test, expect } from '@playwright/test';

test('multi-tab streaming shows subscribers in /health', async ({ browser }) => {
  const page1 = await browser.newPage();
  const page2 = await browser.newPage();
  await page1.goto('http://localhost:3000/');
  await page2.goto('http://localhost:3000/');

  const addTicker = async (page: any, t: string) => {
    await page.getByPlaceholder('Add ticker e.g. BTCUSD').fill(t);
    await page.getByRole('button', { name: 'Add' }).click();
  };

  await addTicker(page1, 'BTCUSD');
  await page1.getByRole('button', { name: 'Refresh' }).click();

  // Wait for a price to appear on either tab
  await expect(page1.locator('li', { hasText: 'BTCUSD:' })).toContainText(/\d/);

  // Check health subscribers > 0
  const res = await page1.request.get('http://localhost:8080/health');
  const json = await res.json();
  expect((json.bus?.subscribers ?? 0)).toBeGreaterThan(0);

  await page1.close();
  await page2.close();
});


