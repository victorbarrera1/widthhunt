import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { parseConfig } from "../../src/config.js";
import { BrowserUnavailableError } from "../../src/probe/types.js";
import { scan } from "../../src/scan.js";
import { baseConfig, FixtureModelProbe } from "../helpers/fixture-model.js";

// Engine behaviour against a simulated probe that reproduces the fixture's designed bands.
// The same expectations run against real Chromium in test/browser.
const examples = path.resolve(import.meta.dirname, "../../examples");
const tmp: string[] = [];
afterAll(async () => {
  for (const d of tmp) await rm(d, { recursive: true, force: true });
});

const blocked = (r: Awaited<ReturnType<typeof scan>>) =>
  r.intervals.filter((i) => i.severity === "blocked").map((i) => `${i.locale}:${i.fromWidth}-${i.toWidth}`);

describe("exact scan of the broken header", async () => {
  const out = await mkdtemp(path.join(os.tmpdir(), "widthhunt-engine-"));
  tmp.push(out);
  const probe = new FixtureModelProbe();
  const report = await scan(parseConfig(baseConfig, examples), probe, { outDir: out });

  it("finds both blocking bands, the second only in Spanish", () => {
    expect(blocked(report)).toEqual(["en:375-381", "es:375-381", "es:703-710"]);
  });

  it("verifies the neighbour pixels of every interval", () => {
    for (const iv of report.intervals) {
      expect(iv.exactBounds).toBe(true);
      expect(iv.neighbours.before.width).toBe(iv.fromWidth - 1);
      expect(iv.neighbours.after.width).toBe(iv.toWidth + 1);
      expect(iv.neighbours.before.status).not.toBe(iv.severity);
      expect(iv.neighbours.after.status).not.toBe(iv.severity);
    }
  });

  it("shows English passing at the Spanish-only widths", () => {
    const es = report.intervals.find((i) => i.id === "es-p0-blocked-703-710")!;
    expect(es.otherLocales.en!.summary).toBe("ok at all 8 widths");
  });

  it("does not count the decorative overlay as a block", () => {
    expect(report.intervals.some((i) => i.fromWidth <= 560 && i.toWidth >= 540)).toBe(false);
    expect(report.summary.decorativeOverlapWidths).toBe(2 * 21);
  });

  it("reports the visual-only band apart from blocks", () => {
    const visual = report.intervals.filter((i) => i.severity === "visual");
    expect(visual.map((i) => `${i.locale}:${i.fromWidth}-${i.toWidth}`)).toEqual(["en:600-612", "es:600-612"]);
    expect(visual[0]!.issueKinds.sort()).toEqual(["label-clipped", "page-overflow-x"]);
  });

  it("records viewport and container widths and leaves nothing unverified", () => {
    expect(report.coverage.unverified).toEqual([]);
    expect(report.coverage.measured.map((m) => m.widths.length)).toEqual([361, 361]);
    const m = report.measurements.find((x) => x.viewportWidth === 377 && x.locale === "es")!;
    expect(m.containerWidth).toBe(377);
    expect(report.verdict).toBe("fail");
  });

  it("takes one annotated screenshot and writes one repro test per interval", async () => {
    expect(probe.screenshots.map((s) => s.width)).toEqual([375, 600, 375, 600, 703]);
    for (const iv of report.intervals) {
      expect(iv.firstFailure.screenshot).toMatch(/\.png$/);
      const src = await readFile(iv.firstFailure.reproTest!, "utf8");
      expect(src).toContain(`width: ${iv.firstFailure.width}`);
    }
  });
});

describe("fixed header", () => {
  it("passes with no blocking or visual interval and still ignores the decorative overlay", async () => {
    const r = await scan(parseConfig({ ...baseConfig, target: { file: "site/header.html", query: { variant: "fixed" } } }, examples), new FixtureModelProbe({ fixed: true }));
    expect(r.verdict).toBe("pass");
    expect(r.intervals).toEqual([]);
    expect(r.summary.decorativeOverlapWidths).toBe(42);
  });
});

describe("sample mode", () => {
  it("declares every width it did not verify, and misses narrow bands between samples", async () => {
    const calls: number[] = [];
    const r = await scan(
      parseConfig({ ...baseConfig, mode: "sample", refine: false, locales: ["es"] }, examples),
      new FixtureModelProbe({ onMeasure: (_l, _p, w) => calls.push(w) }),
    );
    expect(calls).toEqual([360, 384, 408, 432, 456, 480, 504, 528, 552, 576, 600, 624, 648, 672, 696, 720]);
    expect(blocked(r)).toEqual([]);
    const unverified = r.coverage.unverified.reduce((n, u) => n + (u.to - u.from + 1), 0);
    expect(unverified).toBe(361 - 16);
    expect(r.coverage.unverified).toContainEqual({ locale: "es", panelWidth: 0, from: 697, to: 719 });
    expect(r.verdictReason).toContain("not measured");
  });

  it("refines the pixels between two samples whose status differs", async () => {
    const r = await scan(parseConfig({ ...baseConfig, mode: "sample", widths: { min: 360, max: 720, step: 4 }, locales: ["es"] }, examples), new FixtureModelProbe());
    expect(blocked(r)).toEqual(["es:375-381", "es:703-710"]);
    const ivs = r.intervals.filter((i) => i.severity === "blocked");
    expect(ivs.every((i) => i.exactBounds)).toBe(true);
    // Pixels between two failing samples are not refined: they are reported, not assumed observed.
    expect(ivs.map((i) => i.unmeasuredInside)).toEqual([3, 3]);
    expect(r.measurements.some((m) => m.origin === "refine")).toBe(true);
    expect(r.coverage.unverified.length).toBeGreaterThan(0);
  });
});

describe("side panel", () => {
  it("moves the bands by the panel width because they follow the container", async () => {
    const r = await scan(
      parseConfig({ ...baseConfig, panelWidths: [240], widths: { min: 600, max: 960 } }, examples),
      new FixtureModelProbe(),
    );
    expect(blocked(r)).toEqual(["en:615-621", "es:615-621", "es:943-950"]);
    const iv = r.intervals.find((i) => i.id === "es-p240-blocked-943-950")!;
    expect([iv.containerFrom, iv.containerTo]).toEqual([703, 710]);
  });
});

describe("range edges", () => {
  it("measures one pixel past the range and says so when the band continues beyond it", async () => {
    const r = await scan(parseConfig({ ...baseConfig, locales: ["es"], widths: { min: 705, max: 720 } }, examples), new FixtureModelProbe());
    const iv = r.intervals[0]!;
    // 704 is outside the range but was measured as the neighbour check, and it also fails.
    expect(iv.fromWidth).toBe(704);
    expect(iv.neighbours.before).toEqual({ width: 703, status: "not-measured" });
    expect(iv.exactBounds).toBe(false);
    expect(r.measurements.find((m) => m.viewportWidth === 704)!.origin).toBe("neighbour");
  });
});

describe("inconclusive and environment errors", () => {
  it("is inconclusive when the control is never found for a locale", async () => {
    const r = await scan(parseConfig({ ...baseConfig, widths: { min: 400, max: 410 } }, examples), new FixtureModelProbe({ missingFor: ["es"] }));
    expect(r.verdict).toBe("inconclusive");
    expect(r.verdictReason).toContain("es/panel 0px");
  });

  it("propagates a missing browser", async () => {
    await expect(scan(parseConfig(baseConfig, examples), new FixtureModelProbe({ failStart: new BrowserUnavailableError("no chromium") }))).rejects.toThrow("no chromium");
  });
});
