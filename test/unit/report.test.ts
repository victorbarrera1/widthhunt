import { describe, expect, it } from "vitest";
import { parseConfig } from "../../src/config.js";
import { buildReproTest } from "../../src/emit-test.js";
import { toHuman, toJson } from "../../src/report.js";
import { scan } from "../../src/scan.js";
import { baseConfig, FixtureModelProbe } from "../helpers/fixture-model.js";
import path from "node:path";

const examples = path.resolve(import.meta.dirname, "../../examples");

describe("reports", async () => {
  const config = parseConfig({ ...baseConfig, widths: { min: 700, max: 715 } }, examples);
  const report = await scan(config, new FixtureModelProbe());

  it("JSON carries the versioned schema and can drop measurements", () => {
    const full = JSON.parse(toJson(report));
    expect(full.schema).toBe("widthhunt/report@1");
    expect(full.measurements.length).toBeGreaterThan(0);
    expect(JSON.parse(toJson(report, { includeMeasurements: false })).measurements).toBeUndefined();
  });

  it("human output names the interval, the neighbours and the other locale", () => {
    const text = toHuman(report, examples);
    expect(text).toContain("BLOCKED 703-710px (container 703-710px)  locale es  panel 0px  [exact bounds]");
    expect(text).toContain("neighbours: 702px ok, 711px ok");
    expect(text).toContain("same widths in en: ok at all 8 widths");
    expect(text).toMatch(/Verdict: FAIL/);
  });

  it("repro test pins the minimal parameters and uses a file URL for local targets", () => {
    const iv = report.intervals[0]!;
    const src = buildReproTest(config, iv, "file:///work/examples/site/header.html?variant=broken");
    expect(src).toContain('test.use({ locale: "es", viewport: { width: 703, height: 480 }');
    expect(src).toContain('"file:///work/examples/site/header.html?variant=broken&lang=es&panel=0"');
    expect(src).toContain('name: "Guardar cambios", exact: true');
    expect(src).toContain("click({ trial: true");
    expect(src).toContain('waitForSelector("body[data-ready=\\"1\\"]"');
  });

  it("repro test for a visual interval asserts the visual problem", async () => {
    const c = parseConfig({ ...baseConfig, widths: { min: 598, max: 614 } }, examples);
    const r = await scan(c, new FixtureModelProbe());
    const iv = r.intervals.find((i) => i.severity === "visual")!;
    const src = buildReproTest(c, iv, "http://127.0.0.1:9/header.html");
    expect(src).toContain("page scrolls sideways");
    expect(src).toContain("label is cut");
    expect(src).not.toContain("trial: true");
  });
});
