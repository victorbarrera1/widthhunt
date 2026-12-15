import path from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { ConfigError, loadConfigFile, type ConfigOverrides } from "./config.js";
import { BrowserUnavailableError, TargetError } from "./probe/types.js";
import { toHuman } from "./report.js";
import { runScan, playwrightProbeFactory, type ProbeFactory } from "./run.js";
import { VERSION } from "./version.js";

export const scanLayoutInput = {
  configPath: z.string().min(1).optional().describe("Path to a WidthHunt JSON config, relative to the server's working directory."),
  config: z.record(z.string(), z.unknown()).optional().describe("Inline WidthHunt config with the same fields as the JSON file. Use either configPath or config."),
  mode: z.enum(["exact", "sample"]).optional().describe("exact measures every pixel; sample measures every step pixels and declares the rest as not verified."),
  min: z.number().int().min(100).max(8000).optional().describe("First viewport width in CSS pixels."),
  max: z.number().int().min(100).max(8000).optional().describe("Last viewport width in CSS pixels."),
  step: z.number().int().min(1).max(2000).optional().describe("Sample step in CSS pixels."),
  locales: z.array(z.string().min(2)).min(1).optional().describe("Locales to test, for example [\"en\", \"es\"]."),
  panelWidths: z.array(z.number().int().min(0).max(4000)).min(1).optional().describe("Side panel widths in CSS pixels."),
  refine: z.boolean().optional().describe("Sample mode: rescan every pixel between two samples whose status differs."),
  outDir: z.string().min(1).optional().describe("Folder for annotated screenshots and repro tests. Defaults to widthhunt-out in the working directory."),
  includeMeasurements: z.boolean().optional().describe("Include every per-width measurement in the result. Off by default to keep the answer short."),
};

export interface ServerOptions {
  probeFactory?: ProbeFactory;
  cwd?: string;
  log?: (message: string) => void;
}

export function createServer(options: ServerOptions = {}): McpServer {
  const cwd = options.cwd ?? process.cwd();
  const log = options.log ?? ((m: string) => process.stderr.write(`widthhunt-mcp: ${m}\n`));
  const server = new McpServer({ name: "widthhunt", version: VERSION });

  server.registerTool(
    "scan_layout",
    {
      title: "Scan layout widths",
      description:
        "Resize a page in headless Chromium across viewport widths, side panel widths and locales, and report the intervals where a control " +
        "(found by ARIA role and accessible name) is blocked (hidden, cut off, outside the viewport or covered so it cannot receive a click) " +
        "or only visually broken (clipped label, sideways page scroll). Decorative layers that let clicks through are not counted as blocking. " +
        "Sample mode lists the widths it did not verify.",
      inputSchema: scanLayoutInput,
    },
    async (args) => {
      try {
        if (Boolean(args.configPath) === Boolean(args.config)) {
          return { isError: true, content: [{ type: "text", text: "Pass exactly one of configPath or config." }] };
        }
        let raw: unknown;
        let baseDir = cwd;
        if (args.configPath) {
          const file = path.resolve(cwd, args.configPath);
          raw = (await loadConfigFile(file)).raw;
          baseDir = path.dirname(file);
        } else {
          raw = args.config;
        }
        const overrides: ConfigOverrides = {};
        if (args.mode) overrides.mode = args.mode;
        if (args.min !== undefined) overrides.min = args.min;
        if (args.max !== undefined) overrides.max = args.max;
        if (args.step !== undefined) overrides.step = args.step;
        if (args.locales) overrides.locales = args.locales;
        if (args.panelWidths) overrides.panelWidths = args.panelWidths;
        if (args.refine !== undefined) overrides.refine = args.refine;
        const report = await runScan(
          raw,
          baseDir,
          overrides,
          { outDir: path.resolve(cwd, args.outDir ?? "widthhunt-out"), log },
          options.probeFactory ?? playwrightProbeFactory(),
        );
        const structured = args.includeMeasurements ? report : { ...report, measurements: [] };
        return {
          content: [{ type: "text", text: toHuman(report, cwd) }],
          structuredContent: structured as unknown as Record<string, unknown>,
        };
      } catch (err) {
        const kind = err instanceof ConfigError ? "config error" : err instanceof BrowserUnavailableError ? "browser unavailable" : err instanceof TargetError ? "page unreachable" : "unexpected error";
        log(`${kind}: ${(err as Error).message}`);
        return { isError: true, content: [{ type: "text", text: `${kind}: ${(err as Error).message}` }] };
      }
    },
  );
  return server;
}
