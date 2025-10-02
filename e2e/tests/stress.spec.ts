import { test, expect } from '@playwright/test';

// Basic stress: add several tickers and open two tabs; verify prices and /health
const DEFAULT_TICKERS = ['BTCUSD', 'ETHUSD', 'SOLUSD', 'ADAUSD', 'XRPUSD'];

test('stress: multi-ticker, two tabs streaming', async ({ browser, request }) => {
  const env = (globalThis as any).process?.env ?? {};
  const tickers = ((env.STRESS_TICKERS as string | undefined)?.split(',').map(s => s.trim().toUpperCase()).filter(Boolean)) || DEFAULT_TICKERS;

  // Add tickers via backend API to speed up setup
  for (const t of tickers) {
    await request.post('http://localhost:8080/price.v1.WatchlistService/AddTicker', {
      data: { ticker: t },
    });
  }

  const page1 = await browser.newPage();
  const page2 = await browser.newPage();
  await page1.goto('http://localhost:3000/');
  await page2.goto('http://localhost:3000/');

  // Expect at least one ticker to get a price within timeout (snapshot + stream)
  const anyRow = page1.locator('ul > li').first();
  await expect(anyRow).toContainText(/:\s*\d/);

  // Health should show some open pages
  const health = await request.get('http://localhost:8080/health');
  const json = await health.json();
  expect((json.registry?.openPages ?? 0)).toBeGreaterThan(0);
  expect((json.bus?.subscribers ?? 0)).toBeGreaterThan(0);

  await page1.close();
  await page2.close();
});


