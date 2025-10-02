import type { Page } from "playwright";

export interface TradingViewObserverTeardown {
  detach: () => Promise<void>;
}

/**
 * Navigate a page to TradingView symbol view and attach a DOM observer that
 * emits price changes via the provided callback.
 */
export async function attachTradingViewObserver(
  page: Page,
  ticker: string,
  onPrice: (price: number, tsMs: number) => void,
): Promise<TradingViewObserverTeardown> {
  const symbol = ticker.trim().toUpperCase();
  const url = `https://www.tradingview.com/symbols/${encodeURIComponent(symbol)}/?exchange=BINANCE`;
  console.log(`[OBS] Navigating ${symbol} -> ${url}`);

  // Ensure binding exists before we evaluate observer code
  await page.exposeBinding("onPriceUpdate", (_source, payload) => {
    try {
      const { price, tsMs } = payload as { price: number; tsMs: number };
      if (typeof price === "number" && Number.isFinite(price)) {
        onPrice(price, tsMs);
      }
    } catch (err) {
      console.error(`[OBS] onPriceUpdate handler error for ${symbol}:`, err);
    }
  });

  // Also expose a plain function callable from init script
  await page.exposeFunction("notifyPrice", (raw: string) => {
    const cleaned = String(raw)
      .replace(/[^0-9.,\s]/g, "")
      .replace(/\s/g, "")
      .replace(/,(?=\d{3}(\D|$))/g, "")
      .replace(/(\d),(\d{2})$/, "$1.$2");
    const num = Number.parseFloat(cleaned);
    if (!Number.isFinite(num) || num <= 0 || num > 1_000_000) return;
    onPrice(num, Date.now());
  });

  // Inject robust observer at document-start before navigation
  const initScript = `(() => {
    function qs(sel){ return document.querySelector(sel); }
    var selectors = [
      '.tv-symbol-price-quote__value.js-symbol-last',
      '.tv-symbol-price-quote__value',
      '[data-field="last"]',
      '[data-name="price"]',
      '.last-price-value',
      '.js-symbol-last'
    ];
    var priceRe = /(?:\\d{1,3}(?:,\\d{3})*(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)/;
    function extract(el){
      var t = (el && el.textContent) ? String(el.textContent).trim() : '';
      var m = t.match(priceRe); return m ? m[0] : '';
    }
    function find(){
      for (var i=0;i<selectors.length;i++){ var el = qs(selectors[i]); if (el) return el; }
      var all = Array.from(document.querySelectorAll('span,div'));
      for (var i=0;i<all.length;i++){ if (priceRe.test((all[i].textContent||''))) return all[i]; }
      return null;
    }
    function start(){
      var node = find();
      if (!node){ setTimeout(start, 100); return; }
      var last = extract(node);
      if (last && window.notifyPrice) try { window.notifyPrice(last); } catch {}
      var mo = new MutationObserver(function(){
        if (!document.contains(node)) { node = find(); if (!node) return; }
        var cur = extract(node);
        if (cur && cur !== last){ last = cur; if (window.notifyPrice) try { window.notifyPrice(cur); } catch {} }
      });
      try { mo.observe(node, { childList: true, characterData: true, subtree: true }); } catch {}
    }
    if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', start); } else { start(); }
  })();`;
  await page.addInitScript({ content: initScript });

  try {
    await page.goto(url, { waitUntil: "networkidle", timeout: 60_000 });
  } catch (err) {
    console.error(`[OBS] Navigation error for ${symbol}:`, err);
  }

  // Try to dismiss cookie banners or modals that may block the price element
  try {
    const cookieSelectors = [
      'button:has-text("Accept All")',
      'button:has-text("Accept all")',
      'button:has-text("I agree")',
      '[data-name="accept-all"]',
      'button[aria-label*="Accept"]',
    ];
    for (const sel of cookieSelectors) {
      const el = page.locator(sel);
      if (await el.first().isVisible().catch(() => false)) {
        await el.first().click({ timeout: 2000 }).catch(() => {});
        console.log(`[OBS] Clicked cookie consent button (${sel}) for ${symbol}`);
        break;
      }
    }
  } catch (err) {
    console.warn(`[OBS] Cookie consent handling error for ${symbol}:`, err);
  }

  // Attach immediately; the init script above will push updates via notifyPrice

  // Node-side polling fallback: query the DOM periodically and emit when it changes
  let stopped = false;
  let lastPrice: number | null = null;
  const poll = async () => {
    if (stopped) return;
    try {
      const raw = await page.evaluate(() => {
        const selectors = [
          '[data-test="instrument-price-last"]',
          '[data-qa="instrument-price-last"]',
          'div[class*="priceValue"]',
          'div[class*="tv-symbol-price-quote__value"]',
          'span[data-field="value"]',
          'div[data-role="quote"] span',
          'div[class*="symbolHeader"] span[class*="price"]',
          'span[class*="lastValue"], span[class*="last-price"]',
          'span[class*="price"]',
          '[aria-label*="Price" i]',
          '[aria-label*="Last" i]',
        ];
        const pick = () => {
          for (const sel of selectors) {
            const el = document.querySelector(sel);
            if (el && el.textContent && el.textContent.trim().length > 0) return el.textContent.trim();
          }
          const all = Array.from(document.querySelectorAll('span, div'));
          let best = null;
          for (const el of all) {
            const txt = (el.textContent || '').trim();
            if (!/[0-9]/.test(txt)) continue;
            const style = window.getComputedStyle(el);
            const fontSize = parseFloat(style.fontSize || '0');
            const rect = el.getBoundingClientRect();
            const area = Math.max(1, rect.width * rect.height);
            const score = (fontSize + 1) * Math.sqrt(area);
            if (!best || score > best.score) best = { txt, score };
          }
          return best ? best.txt : null;
        };
        return pick();
      });
      if (raw && /[0-9]/.test(raw)) {
        const numeric = Number.parseFloat(
          String(raw)
            .replace(/[^0-9.,\s]/g, '')
            .replace(/\s/g, '')
            .replace(/,(?=\d{3}(\D|$))/g, '')
            .replace(/(\d),(\d{2})$/,'$1.$2')
        );
        if (Number.isFinite(numeric) && numeric > 0 && numeric < 1_000_000) {
          if (lastPrice == null || Math.abs(numeric - lastPrice) > 1e-9) {
            lastPrice = numeric;
            onPrice(numeric, Date.now());
          }
        }
      }
    } catch (_) {
      // ignore polling errors
    } finally {
      if (!stopped) setTimeout(poll, 500);
    }
  };
  void poll();

  const detach = async () => {
    try {
      await page.evaluate('(() => { try { window.__tvPriceObserver__?.disconnect?.(); window.__tvPriceObserver__ = null; clearInterval(window.__tvPriceInterval__); window.__tvPriceInterval__ = null; } catch {} })()');
    } catch {
      // ignore
    }
    stopped = true;
  };

  console.log(`[OBS] Observer attached for ${symbol}`);
  return { detach };
}


