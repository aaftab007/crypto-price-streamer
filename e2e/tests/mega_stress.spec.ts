import { test, expect } from '@playwright/test';

// Mega stress: add many tickers and spawn multiple pages; ensure system stays responsive.
// Environment caps can be set externally, e.g. PLAYWRIGHT_MAX_PAGES, PLAYWRIGHT_WARM_IDLE_MS.

function genTickers(n: number): string[] {
  const base = ['BTCUSD','ETHUSD','SOLUSD','ADAUSD','XRPUSD','DOGEUSD','LTCUSD','DOTUSD','MATICUSD','BNBUSD'];
  const out: string[] = [];
  for (let i = 0; i < n; i++) out.push(base[i % base.length]);
  return Array.from(new Set(out));
}

test('mega stress: many tickers and pages remain responsive', async ({ browser, request }) => {
  const env = (globalThis as any).process?.env ?? {};
  const count = Number((env.MEGA_TICKERS as string | undefined) || 12);
  const tickers = genTickers(count);

  for (const t of tickers) {
    await request.post('http://localhost:8080/price.v1.WatchlistService/AddTicker', { data: { ticker: t } });
  }

  // Open multiple pages (simulating multiple clients)
  const pageCount = Math.max(1, Number((env.MEGA_PAGES as string | undefined) || 3));
  const pages = [] as import('@playwright/test').Page[];
  for (let i = 0; i < pageCount; i++) pages.push(await browser.newPage());
  for (const p of pages) await p.goto('http://localhost:3000/');

  // Expect some prices to appear quickly on first page
  const anyRow = pages[0].locator('ul > li').first();
  await expect(anyRow).toContainText(/:\s*\d/);

  // Health should show non-zero openPages and subscribers
  const health = await request.get('http://localhost:8080/health');
  const json = await health.json();
  expect((json.registry?.openPages ?? 0)).toBeGreaterThan(0);
  expect((json.bus?.subscribers ?? 0)).toBeGreaterThan(0);

  for (const p of pages) await p.close();
});


