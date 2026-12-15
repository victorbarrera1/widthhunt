#!/usr/bin/env node
import { realpathSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { applyOverrides, ConfigError, loadConfigFile, parseConfig, type ConfigOverrides } from "./config.js";
import { EXIT } from "./exit-codes.js";
import { gaps, planWidths } from "./plan.js";
import { PlaywrightProbe } from "./probe/playwright.js";
import { BrowserUnavailableError, TargetError } from "./probe/types.js";
import { toHuman, toJson } from "./report.js";
import { runScan, playwrightProbeFactory, type ProbeFactory } from "./run.js";
import type { ScanReport } from "./types.js";
import { VERSION } from "./version.js";

export const HELP = `widthhunt ${VERSION}
Find the screen widths, side-panel widths and languages where a critical control stops being usable.

Usage:
  widthhunt scan --config <file> [options]     measure widths in Chromium and report failing intervals
  widthhunt plan --config <file> [options]     list the widths a scan would measure, without a browser
  widthhunt doctor                             check that Playwright can start Chromium
  widthhunt --help | --version

Scan and plan options:
  -c, --config <file>      JSON config (see docs/config.md)
  -m, --mode <mode>        exact (every pixel) or sample (every --step pixels)
      --min <px>           first viewport width
      --max <px>           last viewport width
      --step <px>          sample step
      --locales <a,b>      override the locales, for example en,es
      --panels <a,b>       override the side panel widths, for example 0,240
      --no-refine          sample mode: do not rescan between samples whose status differs

Scan only:
  -f, --format <fmt>       human (default) or json (schema widthhunt/report@1)
  -o, --out <dir>          folder for screenshots and repro tests (default: widthhunt-out)
      --no-screenshots     skip annotated screenshots
      --no-emit-test       skip the generated Playwright repro tests
      --report <file>      also write the JSON report to this file
      --fail-on <level>    blocked (default), visual or never: what makes the exit code 1
      --chromium <path>    use this Chromium executable

Exit codes:
  0  no interval matched --fail-on        3  environment problem (Chromium missing, page unreachable)
  1  intervals matched --fail-on          4  inconclusive (control never found)
  2  usage or config error                5  unexpected internal error

Example:
  widthhunt scan --config examples/header.json --mode exact
`;

export interface CliIO {
  stdout: (s: string) => void;
  stderr: (s: string) => void;
  cwd: string;
  probeFactory?: ProbeFactory;
}

const defaultIO: CliIO = {
  stdout: (s) => process.stdout.write(s),
  stderr: (s) => process.stderr.write(s),
  cwd: process.cwd(),
};

class UsageError extends Error {}

function intList(value: string | undefined, flag: string): number[] | undefined {
  if (value === undefined) return undefined;
  const items = value.split(",").map((s) => s.trim()).filter(Boolean);
  const nums = items.map(Number);
  if (!items.length || nums.some((n) => !Number.isInteger(n) || n < 0)) throw new UsageError(`${flag} expects comma-separated whole numbers, got "${value}"`);
  return nums;
}

function int(value: string | undefined, flag: string): number | undefined {
  if (value === undefined) return undefined;
  const n = Number(value);
  if (!Number.isInteger(n)) throw new UsageError(`${flag} expects a whole number, got "${value}"`);
  return n;
}

export async function main(argv: string[], io: CliIO = defaultIO): Promise<number> {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        help: { type: "boolean", short: "h" },
        version: { type: "boolean", short: "v" },
        config: { type: "string", short: "c" },
        mode: { type: "string", short: "m" },
        min: { type: "string" },
        max: { type: "string" },
        step: { type: "string" },
        locales: { type: "string" },
        panels: { type: "string" },
        "no-refine": { type: "boolean" },
        format: { type: "string", short: "f" },
        out: { type: "string", short: "o" },
        "no-screenshots": { type: "boolean" },
        "no-emit-test": { type: "boolean" },
        "emit-test": { type: "boolean" },
        report: { type: "string" },
        "fail-on": { type: "string" },
        chromium: { type: "string" },
      },
    });
  } catch (err) {
    io.stderr(`widthhunt: ${(err as Error).message}\nRun widthhunt --help for usage.\n`);
    return EXIT.USAGE;
  }
  const { values: v, positionals } = parsed;
  if (v.version) {
    io.stdout(`${VERSION}\n`);
    return EXIT.OK;
  }
  const command = positionals[0];
  if (v.help || !command || command === "help") {
    io.stdout(HELP);
    return command || v.help ? EXIT.OK : EXIT.USAGE;
  }

  try {
    if (command === "doctor") return await doctor(io, v.chromium);
    if (command !== "scan" && command !== "plan") throw new UsageError(`unknown command "${command}"`);
    if (!v.config) throw new UsageError("--config <file> is required");
    if (v.mode && v.mode !== "exact" && v.mode !== "sample") throw new UsageError(`--mode must be exact or sample, got "${v.mode}"`);
    const format = v.format ?? "human";
    if (format !== "human" && format !== "json") throw new UsageError(`--format must be human or json, got "${format}"`);
    const failOn = v["fail-on"] ?? "blocked";
    if (!["blocked", "visual", "never"].includes(failOn)) throw new UsageError(`--fail-on must be blocked, visual or never, got "${failOn}"`);

    const overrides: ConfigOverrides = {};
    if (v.mode) overrides.mode = v.mode as "exact" | "sample";
    const min = int(v.min, "--min");
    const max = int(v.max, "--max");
    const step = int(v.step, "--step");
    if (min !== undefined) overrides.min = min;
    if (max !== undefined) overrides.max = max;
    if (step !== undefined) overrides.step = step;
    if (v.locales) overrides.locales = v.locales.split(",").map((s) => s.trim()).filter(Boolean);
    const panels = intList(v.panels, "--panels");
    if (panels) overrides.panelWidths = panels;
    if (v["no-refine"]) overrides.refine = false;

    const configPath = path.resolve(io.cwd, v.config);
    const { raw } = await loadConfigFile(configPath);
    const baseDir = path.dirname(configPath);

    if (command === "plan") {
      const config = parseConfig(applyOverrides(raw, overrides), baseDir);
      const widths = planWidths(config.widths, config.mode);
      const unverified = gaps(config.widths, widths);
      const combos = config.locales.length * config.panelWidths.length;
      if (format === "json") {
        io.stdout(JSON.stringify({ schema: "widthhunt/plan@1", mode: config.mode, refine: config.refine, widths, perCombination: widths.length, combinations: combos, unverified }, null, 2) + "\n");
      } else {
        io.stdout(`${config.mode} plan: ${widths.length} widths x ${combos} locale/panel combination(s) = ${widths.length * combos} measurements\n`);
        io.stdout(`widths: ${widths.join(", ")}\n`);
        io.stdout(unverified.length ? `not verified unless refined: ${unverified.map((g) => (g.from === g.to ? g.from : `${g.from}-${g.to}`)).join(", ")}\n` : "every pixel in the range is measured\n");
      }
      return EXIT.OK;
    }

    const outDir = path.resolve(io.cwd, v.out ?? "widthhunt-out");
    const factory = io.probeFactory ?? playwrightProbeFactory(v.chromium ? { executablePath: v.chromium } : {});
    const report: ScanReport = await runScan(
      raw,
      baseDir,
      overrides,
      {
        outDir,
        screenshots: !v["no-screenshots"],
        emitTests: !v["no-emit-test"],
        log: (m) => io.stderr(`widthhunt: ${m}\n`),
      },
      factory,
    );
    if (v.report) await writeFile(path.resolve(io.cwd, v.report), toJson(report) + "\n", "utf8");
    io.stdout((format === "json" ? toJson(report) : toHuman(report, io.cwd)) + "\n");
    if (report.verdict === "inconclusive") return EXIT.INCONCLUSIVE;
    if (failOn === "never") return EXIT.OK;
    if (report.summary.blockedIntervals > 0) return EXIT.ISSUES;
    if (failOn === "visual" && report.summary.visualIntervals > 0) return EXIT.ISSUES;
    return EXIT.OK;
  } catch (err) {
    if (err instanceof UsageError || err instanceof ConfigError) {
      io.stderr(`widthhunt: ${err.message}\n`);
      return EXIT.USAGE;
    }
    if (err instanceof BrowserUnavailableError || err instanceof TargetError) {
      io.stderr(`widthhunt: ${err.message}\n`);
      return EXIT.ENVIRONMENT;
    }
    io.stderr(`widthhunt: unexpected error: ${(err as Error).stack ?? String(err)}\n`);
    return EXIT.INTERNAL;
  }
}

async function doctor(io: CliIO, chromium: string | undefined): Promise<number> {
  io.stdout(`widthhunt ${VERSION}\nnode ${process.version} on ${process.platform}-${process.arch}\n`);
  const probe = new PlaywrightProbe(
    parseConfig({ target: { url: "http://127.0.0.1/" }, control: { role: "button", name: "x" }, widths: { min: 320, max: 320 } }),
    chromium ? { executablePath: chromium } : {},
  );
  try {
    const env = await probe.start();
    io.stdout(`chromium ${env.browserVersion}: OK\n`);
    return EXIT.OK;
  } catch (err) {
    io.stdout(`chromium: NOT AVAILABLE\n${(err as Error).message}\n`);
    return EXIT.ENVIRONMENT;
  } finally {
    await probe.stop();
  }
}

const isEntry = (() => {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return realpathSync(entry) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (isEntry) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (err) => {
      process.stderr.write(`widthhunt: ${(err as Error).stack ?? String(err)}\n`);
      process.exitCode = EXIT.INTERNAL;
    },
  );
}
