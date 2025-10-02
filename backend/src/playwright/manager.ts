import { chromium, type Browser, type Page } from "playwright";

/**
 * Singleton that manages a single headed Chromium browser instance.
 * Ensures efficient reuse across all tickers/clients.
 */
export class PlaywrightManager {
  private static instance: PlaywrightManager | null = null;

  private browser: Browser | null = null;
  private isStarting: boolean = false;
  private keepalivePage: Page | null = null;

  private constructor() {}

  static getInstance(): PlaywrightManager {
    if (!this.instance) {
      this.instance = new PlaywrightManager();
    }
    return this.instance;
  }

  /** Start browser in headed mode if not already running. */
  async start(): Promise<void> {
    if (this.browser || this.isStarting) return;
    this.isStarting = true;
    console.log("[PW] Launching Chromium (headed)...");
    try {
      this.browser = await chromium.launch({ headless: false });
      this.keepalivePage = await this.browser.newPage();
      await this.keepalivePage.goto("about:blank");
      console.log("[PW] Chromium launched (keepalive page opened)");
    } catch (error) {
      console.error("[PW] Failed to launch Chromium:", error);
      throw error;
    } finally {
      this.isStarting = false;
    }
  }

  /** Ensure browser is started and return it. */
  async getBrowser(): Promise<Browser> {
    if (!this.browser) {
      await this.start();
    }
    if (!this.browser) {
      throw new Error("[PW] Browser not available after start()");
    }
    return this.browser;
  }

  /** Create a new page from the shared browser. */
  async createPage() {
    const browser = await this.getBrowser();
    const page = await browser.newPage();
    console.log("[PW] New page created");
    return page;
  }

  /** Close the browser if running. */
  async stop(): Promise<void> {
    if (!this.browser) return;
    console.log("[PW] Closing Chromium...");
    try {
      await this.keepalivePage?.close().catch(() => {});
      this.keepalivePage = null;
      await this.browser.close();
      console.log("[PW] Chromium closed");
    } catch (error) {
      console.error("[PW] Error closing Chromium:", error);
    } finally {
      this.browser = null;
    }
  }
}


