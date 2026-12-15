// Acceptance tests against real Chromium. They need `npx playwright install chromium` and fail
// clearly when the browser is missing, so a green run here means the measurements are real.
import os from "node:os";
import path from "node:path";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { afterAll, describe, expect, it } from "vitest";
import { loadConfigFile, runScan } from "../../dist/index.js";
import type { ScanReport } from "../../dist/index.js";

const examples = path.resolve(import.meta.dirname, "../../examples");
const out = await mkdtemp(path.join(os.tmpdir(), "widthhunt-browser-"));
afterAll(() => rm(out, { recursive: true, force: true }));

async function run(name: string, overrides: Record<string, unknown> = {}): Promise<ScanReport> {
  const { raw } = await loadConfigFile(path.join(examples, name));
  return runScan(raw, examples, overrides, { outDir: path.join(out, name), log: () => {} });
}
const ids = (r: ScanReport, s: "blocked" | "visual") => r.intervals.filter((i) => i.severity === s).map((i) => `${i.locale}:${i.fromWidth}-${i.toWidth}`);

describe("broken header in Chromium", { timeout: 300_000 }, () => {
  let report: ScanReport;
  it("finds the two blocking bands, the second only in Spanish", async () => {
    report = await run("header.json");
    expect(ids(report, "blocked")).toEqual(["en:375-381", "es:375-381", "es:703-710"]);
  });
  it("confirms the neighbour pixels pass", () => {
    for (const iv of report.intervals.filter((i) => i.severity === "blocked")) {
      expect(iv.exactBounds).toBe(true);
      expect([iv.neighbours.before.status, iv.neighbours.after.status]).toEqual(["ok", "ok"]);
    }
  });
  it("measures the container as viewport minus panel", () => {
    const m = report.measurements.find((x) => x.viewportWidth === 706 && x.locale === "es")!;
    expect(m.containerWidth).toBe(706);
  });
  it("does not report the decorative overlay as a block", () => {
    expect(report.intervals.some((i) => i.fromWidth <= 560 && i.toWidth >= 540)).toBe(false);
    expect(report.summary.decorativeOverlapWidths).toBeGreaterThan(0);
  });
  it("keeps the visual-only band apart", () => {
    expect(ids(report, "visual")).toEqual(["en:600-612", "es:600-612"]);
  });
  it("writes a screenshot and a repro test for each interval", async () => {
    for (const iv of report.intervals) {
      expect((await stat(iv.firstFailure.screenshot!)).size).toBeGreaterThan(1000);
      expect((await stat(iv.firstFailure.reproTest!)).size).toBeGreaterThan(100);
    }
  });
});

describe("fixed header in Chromium", { timeout: 300_000 }, () => {
  it("passes at every pixel in both languages", async () => {
    const r = await run("header-fixed.json");
    expect(r.verdict).toBe("pass");
    expect(r.intervals).toEqual([]);
  });
});

describe("sample mode in Chromium", { timeout: 300_000 }, () => {
  it("declares the widths it did not measure", async () => {
    const r = await run("header.json", { mode: "sample", refine: false });
    expect(r.coverage.unverified.length).toBeGreaterThan(0);
    expect(r.verdictReason).toContain("not measured");
  });
});

describe("side panel in Chromium", { timeout: 300_000 }, () => {
  it("moves the bands by the panel width", async () => {
    const r = await run("header-panel.json", { mode: "exact" });
    expect(ids(r, "blocked")).toEqual(expect.arrayContaining(["en:615-621", "es:615-621", "es:943-950"]));
  });
});
