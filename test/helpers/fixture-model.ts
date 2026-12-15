/**
 * A simulated probe for engine tests. It does NOT measure a browser: it returns the raw
 * facts that the synthetic fixture page (examples/site/header.html) is designed to produce,
 * so the engine logic (planning, refinement, neighbours, intervals, reports) can be tested
 * without Chromium. Real measurements are covered by test/browser.
 */
import type { Probe, ProbeSession, SessionOptions } from "../../src/probe/types.js";
import type { RawMeasurement } from "../../src/types.js";

export interface ModelOptions {
  fixed?: boolean;
  /** Called for every measured width, to count probe calls. */
  onMeasure?: (locale: string, panelWidth: number, width: number) => void;
  /** Make the control disappear for these locales (simulates a wrong accessible name). */
  missingFor?: string[];
  failStart?: Error;
}

export function fixtureFacts(locale: string, panelWidth: number, width: number, fixed: boolean): RawMeasurement {
  const container = width - panelWidth;
  const raw: RawMeasurement = {
    viewportWidth: width,
    layoutWidth: width,
    containerWidth: container,
    documentScrollWidth: width,
    controlCount: 1,
    control: { rect: { x: width - 60, y: 12, width: 46, height: 32 }, visibleFraction: 1, cssHidden: false, labelClipped: false, decorativeOverlaps: [] },
    click: { attempted: true, ok: true },
  };
  if (!fixed && container >= 375 && container <= 381) {
    raw.click = { attempted: true, ok: false, reason: "intercepted", interceptedBy: "div.promo", message: "Timeout 400ms exceeded." };
  }
  if (container >= 540 && container <= 560) raw.control!.decorativeOverlaps = ["div.sparkle"];
  if (!fixed && container >= 600 && container <= 612) {
    raw.control!.labelClipped = true;
    raw.documentScrollWidth = width + 24;
  }
  if (!fixed && locale === "es" && container >= 703 && container <= 710) {
    raw.control!.visibleFraction = 0;
    raw.control!.rect = { ...raw.control!.rect, x: width + 40 };
    raw.click = { attempted: true, ok: false, reason: "outside-viewport", message: "Timeout 400ms exceeded." };
  }
  return raw;
}

export class FixtureModelProbe implements Probe {
  screenshots: Array<{ width: number; file: string; title: string }> = [];
  constructor(private readonly opts: ModelOptions = {}) {}
  async start() {
    if (this.opts.failStart) throw this.opts.failStart;
    return { browser: "model", browserVersion: "0" };
  }
  async open(s: SessionOptions): Promise<ProbeSession> {
    const self = this;
    return {
      async measure(width: number) {
        self.opts.onMeasure?.(s.locale, s.panelWidth, width);
        if (self.opts.missingFor?.includes(s.locale)) {
          return { viewportWidth: width, layoutWidth: width, containerWidth: width - s.panelWidth, documentScrollWidth: width, controlCount: 0, click: { attempted: false, ok: false } };
        }
        return fixtureFacts(s.locale, s.panelWidth, width, Boolean(self.opts.fixed));
      },
      async screenshot(width: number, file: string, note) {
        self.screenshots.push({ width, file, title: note.title });
      },
      async close() {},
    };
  }
  async stop() {}
}

export const baseConfig = {
  target: { file: "site/header.html", query: { variant: "broken" } },
  control: { role: "button", name: { en: "Save", es: "Guardar cambios" } },
  locales: ["en", "es"],
  localeBinding: { query: "lang" },
  panelWidths: [0],
  panelBinding: { query: "panel" },
  widths: { min: 360, max: 720, step: 24 },
  height: 480,
  container: ".header",
  wait: { fonts: true, selector: 'body[data-ready="1"]' },
  mode: "exact",
};
