import type { Browser, BrowserContext, Page } from "playwright";
import { parseClickError } from "../classify.js";
import type { PanelBinding, QueryParamBinding, RawMeasurement, ScanConfig } from "../types.js";
import { drawAnnotation, measureControl, pageWidths, removeAnnotation } from "./in-page.js";
import { BrowserUnavailableError, TargetError, type Annotation, type Probe, type ProbeSession, type SessionOptions } from "./types.js";

export interface PlaywrightProbeOptions {
  /** Extra launch flags or an explicit Chromium executable. */
  executablePath?: string;
  headless?: boolean;
  navigationTimeoutMs?: number;
}

function withParam(url: string, binding: QueryParamBinding | undefined, value: string): string {
  if (!binding) return url;
  const u = new URL(url);
  u.searchParams.set(binding.query, value);
  return u.toString();
}

export function sessionUrl(url: string, locale: string, panelWidth: number, localeBinding?: QueryParamBinding, panelBinding?: PanelBinding): string {
  let out = withParam(url, localeBinding, locale);
  if (panelBinding && "query" in panelBinding) out = withParam(out, panelBinding, String(panelWidth));
  return out;
}

/** Real browser probe: Chromium driven by Playwright. */
export class PlaywrightProbe implements Probe {
  private browser: Browser | null = null;

  constructor(
    private readonly config: ScanConfig,
    private readonly options: PlaywrightProbeOptions = {},
  ) {}

  async start(): Promise<{ browser: string; browserVersion: string }> {
    let chromium: typeof import("playwright").chromium;
    try {
      ({ chromium } = await import("playwright"));
    } catch (err) {
      throw new BrowserUnavailableError(`The playwright package could not be loaded: ${(err as Error).message}`);
    }
    try {
      this.browser = await chromium.launch({
        headless: this.options.headless ?? true,
        ...(this.options.executablePath ? { executablePath: this.options.executablePath } : {}),
      });
    } catch (err) {
      const msg = (err as Error).message ?? String(err);
      const hint = /Executable doesn't exist|browserType\.launch|install/i.test(msg)
        ? "Chromium is not installed for Playwright. Run: npx playwright install chromium"
        : "Chromium failed to start.";
      throw new BrowserUnavailableError(`${hint}\n${firstLines(msg, 1)}`);
    }
    return { browser: "chromium", browserVersion: this.browser.version() };
  }

  async open(opts: SessionOptions): Promise<ProbeSession> {
    if (!this.browser) throw new Error("PlaywrightProbe.start() must run before open()");
    const cfg = this.config;
    const context = await this.browser.newContext({
      locale: opts.locale,
      viewport: { width: cfg.widths.min, height: cfg.height },
      deviceScaleFactor: 1,
      reducedMotion: "reduce",
      serviceWorkers: "block",
    });
    const page = await context.newPage();
    page.setDefaultTimeout(this.options.navigationTimeoutMs ?? 15000);
    const url = sessionUrl(opts.url, opts.locale, opts.panelWidth, cfg.localeBinding, cfg.panelBinding);
    try {
      const response = await page.goto(url, { waitUntil: "load" });
      if (response && response.status() >= 400) throw new TargetError(`The page answered HTTP ${response.status()}: ${url}`);
      const binding = cfg.panelBinding;
      if (binding && "cssVar" in binding) {
        await page.evaluate(
          ([selector, name, value]) => {
            const el = document.querySelector(selector) as HTMLElement | null;
            if (el) el.style.setProperty(name, value);
          },
          [binding.selector ?? ":root", binding.cssVar, `${opts.panelWidth}px`] as const,
        );
      }
      if (cfg.wait.selector) await page.waitForSelector(cfg.wait.selector, { state: "attached" });
      if (cfg.wait.fonts) await page.evaluate(async () => { await document.fonts.ready; });
    } catch (err) {
      await context.close().catch(() => undefined);
      if (err instanceof TargetError) throw err;
      throw new TargetError(`Could not open ${url}: ${firstLines((err as Error).message, 4)}`);
    }
    return new PlaywrightSession(context, page, cfg, opts);
  }

  async stop(): Promise<void> {
    await this.browser?.close().catch(() => undefined);
    this.browser = null;
  }
}

class PlaywrightSession implements ProbeSession {
  constructor(
    private readonly context: BrowserContext,
    private readonly page: Page,
    private readonly cfg: ScanConfig,
    private readonly opts: SessionOptions,
  ) {}

  private control() {
    return this.page.getByRole(this.cfg.control.role as Parameters<Page["getByRole"]>[0], {
      name: this.opts.controlName,
      exact: this.cfg.control.exact ?? true,
    });
  }

  private async resize(width: number): Promise<void> {
    const current = this.page.viewportSize();
    if (!current || current.width !== width || current.height !== this.cfg.height) {
      await this.page.setViewportSize({ width, height: this.cfg.height });
    }
    // Two animation frames let style, container queries and layout settle after the resize.
    await this.page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    if (this.cfg.wait.settleMs) await this.page.waitForTimeout(this.cfg.wait.settleMs);
    await this.page.evaluate(() => window.scrollTo(0, 0));
  }

  async measure(width: number): Promise<RawMeasurement> {
    await this.resize(width);
    const container = this.cfg.container ?? null;
    const locator = this.control();
    const count = await locator.count();
    if (count === 0) {
      const w = await this.page.evaluate(pageWidths, container);
      return { ...w, controlCount: 0, click: { attempted: false, ok: false } };
    }
    const first = locator.first();
    const m = await first.evaluate(measureControl, container);
    const raw: RawMeasurement = {
      viewportWidth: m.viewportWidth,
      layoutWidth: m.layoutWidth,
      containerWidth: m.containerWidth,
      documentScrollWidth: m.documentScrollWidth,
      controlCount: count,
      control: {
        rect: m.rect,
        visibleFraction: m.visibleFraction,
        cssHidden: m.cssHidden,
        labelClipped: m.labelClipped,
        decorativeOverlaps: m.decorativeOverlaps,
      },
      click: { attempted: true, ok: true },
    };
    try {
      // Trial click: Playwright runs every actionability check, including "receives events",
      // without dispatching the click.
      await first.click({ trial: true, timeout: this.cfg.clickTimeoutMs });
    } catch (err) {
      const message = (err as Error).message ?? String(err);
      const parsed = parseClickError(message);
      raw.click = { attempted: true, ok: false, reason: parsed.reason, ...(parsed.interceptedBy ? { interceptedBy: parsed.interceptedBy } : {}), message: firstLines(message, 1) };
    }
    // The trial click may scroll; measure from a clean scroll position next time.
    await this.page.evaluate(() => window.scrollTo(0, 0));
    return raw;
  }

  async screenshot(width: number, file: string, note: Annotation): Promise<void> {
    await this.resize(width);
    const locator = this.control();
    let rect: { x: number; y: number; width: number; height: number } | null = null;
    if ((await locator.count()) > 0) {
      rect = await locator.first().evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.left, y: r.top, width: r.width, height: r.height };
      });
    }
    await this.page.evaluate(drawAnnotation, { rect, title: note.title, lines: note.lines });
    try {
      await this.page.screenshot({ path: file, fullPage: false });
    } finally {
      await this.page.evaluate(removeAnnotation);
    }
  }

  async close(): Promise<void> {
    await this.context.close().catch(() => undefined);
  }
}

function firstLines(text: string, n: number): string {
  return text.split("\n").slice(0, n).join("\n");
}
