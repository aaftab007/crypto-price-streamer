import type { Page } from "playwright";
import { PlaywrightManager } from "./manager.js";
import { attachTradingViewObserver, type TradingViewObserverTeardown } from "./ticker-observer.js";
import { PriceBus } from "../bus/price-bus.js";

type TickerKey = string;

interface TickerEntry {
  ticker: string;
  refs: number;
  page: Page | null;
  teardown: TradingViewObserverTeardown | null;
  lastPrice: number | null;
  lastTsMs: number | null;
  lastUsedMs: number;
  idleTimer: NodeJS.Timeout | null;
  recovering: boolean;
}

/**
 * Tracks per-ticker Playwright pages with simple reference counting.
 * M5 scope: lifecycle only (no streaming yet).
 */
export class TickerRegistry {
  private static instance: TickerRegistry | null = null;

  private readonly manager = PlaywrightManager.getInstance();
  private readonly entries: Map<TickerKey, TickerEntry> = new Map();
  private readonly warmIdleMs: number = Number(process.env.PLAYWRIGHT_WARM_IDLE_MS ?? 30000);
  private readonly maxPages: number = Number(process.env.PLAYWRIGHT_MAX_PAGES ?? 20);

  private constructor() {}

  static getInstance(): TickerRegistry {
    if (!this.instance) this.instance = new TickerRegistry();
    return this.instance;
  }

  /** Normalize ticker key */
  private key(t: string): TickerKey {
    return t.trim().toUpperCase();
  }

  /** Ensure page exists and increment refcount. */
  async acquire(ticker: string): Promise<void> {
    const k = this.key(ticker);
    const existing = this.entries.get(k);
    if (existing) {
      existing.refs += 1;
      if (existing.idleTimer) {
        clearTimeout(existing.idleTimer);
        existing.idleTimer = null;
      }
      console.log(`[REG] Acquire ${k} -> refs=${existing.refs}`);
      return;
    }
    // Enforce capacity before opening
    await this.evictIfNeeded();
    const entry: TickerEntry = {
      ticker: k,
      refs: 1,
      page: null,
      teardown: null,
      lastPrice: null,
      lastTsMs: null,
      lastUsedMs: Date.now(),
      idleTimer: null,
      recovering: false,
    };
    this.entries.set(k, entry);
    await this.openAndAttach(k, entry);
  }

  /** Decrement refcount; close page if zero. */
  async release(ticker: string): Promise<void> {
    const k = this.key(ticker);
    const entry = this.entries.get(k);
    if (!entry) return;
    entry.refs -= 1;
    console.log(`[REG] Release ${k} -> refs=${entry.refs}`);
    if (entry.refs <= 0) {
      if (entry.idleTimer) clearTimeout(entry.idleTimer);
      entry.idleTimer = setTimeout(() => {
        void this.closeNow(k).catch((e) => console.error(`[REG] Warm idle close error for ${k}:`, e));
      }, this.warmIdleMs);
      console.log(`[REG] Scheduled warm idle close for ${k} in ${this.warmIdleMs}ms`);
    }
  }

  /** Close all pages, used on shutdown. */
  async closeAll(): Promise<void> {
    const closers: Promise<void>[] = [];
    for (const [k, entry] of this.entries) {
      console.log(`[REG] Closing page for ${k}`);
      closers.push(entry.page?.close().catch(() => {}) as Promise<void>);
      this.entries.delete(k);
    }
    await Promise.allSettled(closers);
  }

  /** For observability */
  summary() {
    return {
      count: this.entries.size,
      openPages: Array.from(this.entries.values()).filter((e) => !!e.page).length,
      lastPrices: Array.from(this.entries.values()).filter((e) => e.lastPrice != null).length,
      tickers: Array.from(this.entries.keys()).sort((a, b) => a.localeCompare(b)),
    };
  }

  /** Return last known price for a ticker, if available. */
  getLast(ticker: string): { price: number; tsMs: number } | null {
    const k = this.key(ticker);
    const e = this.entries.get(k);
    if (e && e.lastPrice != null) {
      const ts = e.lastTsMs != null ? Number(e.lastTsMs) : Date.now();
      return { price: e.lastPrice, tsMs: ts };
    }
    return null;
  }

  /** Internal helpers */
  private async openAndAttach(k: string, entry: TickerEntry): Promise<void> {
    console.log(`[REG] Create page for ${k}`);
    const page = await this.manager.createPage();
    entry.page = page;
    entry.recovering = false;
    page.on("close", () => this.onPageClosed(k, "close"));
    page.on("crash", () => this.onPageClosed(k, "crash"));
    console.log(`[REG] ${k} page ready; attaching observer`);
    try {
      entry.teardown = await attachTradingViewObserver(page, k, (price, tsMs) => {
        entry.lastPrice = price;
        entry.lastTsMs = tsMs;
        entry.lastUsedMs = Number(tsMs);
        PriceBus.getInstance().publish({ ticker: k, price, tsMs });
        console.log(`[OBS] ${k} -> ${price}`);
      });
    } catch (e) {
      console.error(`[REG] Failed to attach observer for ${k}:`, e);
      // Schedule a retry if still referenced
      if (entry.refs > 0 && !entry.recovering) {
        entry.recovering = true;
        setTimeout(() => { void this.openAndAttach(k, entry); }, 1000);
      }
    }
  }

  private async onPageClosed(k: string, reason: string) {
    const entry = this.entries.get(k);
    if (!entry) return;
    console.warn(`[REG] Page ${reason} for ${k}`);
    if (entry.refs > 0 && !entry.recovering) {
      entry.recovering = true;
      try { await entry.teardown?.detach(); } catch {}
      setTimeout(() => { void this.openAndAttach(k, entry); }, 1000);
    }
  }

  private async closeNow(k: string): Promise<void> {
    const entry = this.entries.get(k);
    if (!entry) return;
    if (entry.idleTimer) { clearTimeout(entry.idleTimer); entry.idleTimer = null; }
    this.entries.delete(k);
    try {
      await entry.teardown?.detach();
      await entry.page?.close();
      console.log(`[REG] Closed page for ${k}`);
    } catch (e) {
      console.error(`[REG] Error closing page for ${k}:`, e);
    }
  }

  private async evictIfNeeded(): Promise<void> {
    if (this.entries.size < this.maxPages) return;
    // Find least recently used with refs==0
    let victimKey: string | null = null;
    let oldest = Number.POSITIVE_INFINITY;
    for (const [k, e] of this.entries) {
      if (e.refs > 0) continue;
      const t = e.lastUsedMs || 0;
      if (t < oldest) { oldest = t; victimKey = k; }
    }
    if (victimKey) {
      console.warn(`[REG] Evicting idle page ${victimKey} due to maxPages=${this.maxPages}`);
      await this.closeNow(victimKey);
    }
  }
}


