import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { main } from "../../src/cli.js";
import { BrowserUnavailableError } from "../../src/probe/types.js";
import { FixtureModelProbe } from "../helpers/fixture-model.js";

const root = path.resolve(import.meta.dirname, "../..");
const tmp: string[] = [];
afterAll(async () => {
  for (const d of tmp) await rm(d, { recursive: true, force: true });
});

async function run(args: string[], probe?: FixtureModelProbe) {
  let out = "";
  let err = "";
  const code = await main(args, { stdout: (s) => (out += s), stderr: (s) => (err += s), cwd: root, ...(probe ? { probeFactory: () => probe } : {}) });
  return { code, out, err };
}

describe("cli", () => {
  it("prints help and version", async () => {
    expect((await run(["--help"])).out).toContain("widthhunt scan --config <file>");
    expect((await run(["--version"])).out.trim()).toBe("0.1.0");
  });

  it("returns 2 for usage and config errors", async () => {
    expect((await run([])).code).toBe(2);
    expect((await run(["scan"])).err).toContain("--config <file> is required");
    expect((await run(["frobnicate"])).code).toBe(2);
    expect((await run(["scan", "-c", "examples/header.json", "--mode", "fast"])).code).toBe(2);
    expect((await run(["scan", "-c", "missing.json"])).err).toContain("Cannot read config file");
    expect((await run(["scan", "-c", "examples/header.json", "--panels", "0,abc"])).code).toBe(2);
  });

  it("plans without a browser", async () => {
    const r = await run(["plan", "-c", "examples/header.json", "--mode", "sample", "--format", "json"]);
    expect(r.code).toBe(0);
    const plan = JSON.parse(r.out);
    expect(plan).toMatchObject({ schema: "widthhunt/plan@1", mode: "sample", perCombination: 16, combinations: 2 });
  });

  it("scan exits 1 on blocking intervals and prints versioned JSON", async () => {
    const out = await mkdtemp(path.join(os.tmpdir(), "widthhunt-cli-"));
    tmp.push(out);
    const reportFile = path.join(out, "report.json");
    const r = await run(["scan", "-c", "examples/header.json", "--mode", "exact", "--min", "700", "--max", "715", "-f", "json", "-o", out, "--report", reportFile], new FixtureModelProbe());
    expect(r.code).toBe(1);
    const report = JSON.parse(r.out);
    expect(report.schema).toBe("widthhunt/report@1");
    expect(report.intervals.map((i: { id: string }) => i.id)).toEqual(["es-p0-blocked-703-710"]);
    expect(JSON.parse(await readFile(reportFile, "utf8")).verdict).toBe("fail");
    expect(r.err).toContain("scanning locale=es");
  });

  it("--fail-on controls the exit code", async () => {
    const args = ["scan", "-c", "examples/header.json", "--min", "598", "--max", "614", "--no-screenshots", "--no-emit-test"];
    expect((await run(args, new FixtureModelProbe())).code).toBe(0);
    expect((await run([...args, "--fail-on", "visual"], new FixtureModelProbe())).code).toBe(1);
    expect((await run(["scan", "-c", "examples/header.json", "--min", "370", "--max", "390", "--fail-on", "never", "--no-screenshots"], new FixtureModelProbe())).code).toBe(0);
  });

  it("the fixed config passes", async () => {
    const r = await run(["scan", "-c", "examples/header-fixed.json", "--no-screenshots", "--no-emit-test"], new FixtureModelProbe({ fixed: true }));
    expect(r.code).toBe(0);
    expect(r.out).toContain("Verdict: PASS");
    expect(r.out).toContain("decorative layer");
  });

  it("returns 3 when Chromium is missing and 4 when the control is never found", async () => {
    const missing = await run(["scan", "-c", "examples/header.json"], new FixtureModelProbe({ failStart: new BrowserUnavailableError("Chromium is not installed for Playwright.") }));
    expect(missing.code).toBe(3);
    expect(missing.err).toContain("Chromium is not installed");
    const notFound = await run(["scan", "-c", "examples/header.json", "--min", "400", "--max", "402", "--no-screenshots", "--no-emit-test"], new FixtureModelProbe({ missingFor: ["en", "es"] }));
    expect(notFound.code).toBe(4);
  });
});
