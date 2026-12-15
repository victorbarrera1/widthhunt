import { applyOverrides, parseConfig, type ConfigOverrides } from "./config.js";
import { PlaywrightProbe, type PlaywrightProbeOptions } from "./probe/playwright.js";
import type { Probe } from "./probe/types.js";
import { scan, type ScanOptions } from "./scan.js";
import type { ScanConfig, ScanReport } from "./types.js";

export type ProbeFactory = (config: ScanConfig) => Probe;

export const playwrightProbeFactory =
  (options: PlaywrightProbeOptions = {}): ProbeFactory =>
  (config) =>
    new PlaywrightProbe(config, options);

/** Validate a raw config (file content or MCP argument), apply overrides and scan. */
export async function runScan(
  raw: unknown,
  baseDir: string,
  overrides: ConfigOverrides,
  options: ScanOptions,
  probeFactory: ProbeFactory = playwrightProbeFactory(),
): Promise<ScanReport> {
  const config = parseConfig(applyOverrides(raw, overrides), baseDir);
  return scan(config, probeFactory(config), options);
}
