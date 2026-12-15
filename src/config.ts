import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import type { ScanConfig } from "./types.js";

export class ConfigError extends Error {
  override name = "ConfigError";
}

const px = (label: string) => z.number().int(`${label} must be a whole number of CSS pixels`);

export const MAX_EXACT_WIDTHS = 2000;

const queryBinding = z.object({ query: z.string().min(1) }).strict();
const cssVarBinding = z.object({ cssVar: z.string().regex(/^--[\w-]+$/, "cssVar must look like --panel-width"), selector: z.string().min(1).optional() }).strict();

export const configSchema = z
  .object({
    $schema: z.string().optional(),
    description: z.string().optional(),
    target: z
      .object({
        url: z.string().url().optional(),
        file: z.string().min(1).optional(),
        query: z.record(z.string(), z.string()).optional(),
      })
      .strict()
      .refine((t) => Boolean(t.url) !== Boolean(t.file), { message: "target needs exactly one of url or file" }),
    control: z
      .object({
        role: z.string().min(1),
        name: z.union([z.string().min(1), z.record(z.string(), z.string().min(1))]),
        exact: z.boolean().optional(),
      })
      .strict(),
    locales: z.array(z.string().regex(/^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, "locale must be a BCP 47 code such as en or es-CL")).min(1).default(["en"]),
    localeBinding: queryBinding.optional(),
    panelWidths: z.array(px("panel width").min(0).max(4000)).min(1).default([0]),
    panelBinding: z.union([queryBinding, cssVarBinding]).optional(),
    widths: z
      .object({
        min: px("widths.min").min(100).max(8000),
        max: px("widths.max").min(100).max(8000),
        step: px("widths.step").min(1).max(2000).optional(),
      })
      .strict()
      .refine((w) => w.min <= w.max, { message: "widths.min must not be greater than widths.max" }),
    height: px("height").min(200).max(4000).default(720),
    container: z.string().min(1).optional(),
    wait: z
      .object({
        fonts: z.boolean().optional(),
        selector: z.string().min(1).optional(),
        settleMs: z.number().int().min(0).max(5000).optional(),
      })
      .strict()
      .default({}),
    mode: z.enum(["exact", "sample"]).default("sample"),
    refine: z.boolean().default(true),
    clickTimeoutMs: z.number().int().min(50).max(10000).default(400),
  })
  .strict();

export type RawConfig = z.input<typeof configSchema>;

function formatZodError(err: z.ZodError): string {
  return err.issues
    .map((i) => {
      const where = i.path.length ? i.path.join(".") : "(root)";
      return `  - ${where}: ${i.message}`;
    })
    .join("\n");
}

/**
 * Validate a config object and fill defaults. `baseDir` resolves `target.file`.
 * Throws ConfigError with a readable list of problems.
 */
export function parseConfig(input: unknown, baseDir: string = process.cwd()): ScanConfig {
  const parsed = configSchema.safeParse(input);
  if (!parsed.success) {
    throw new ConfigError(`Invalid WidthHunt config:\n${formatZodError(parsed.error)}`);
  }
  const c = parsed.data;
  const panelWidths = [...new Set(c.panelWidths)].sort((a, b) => a - b);
  if (panelWidths.some((p) => p > 0) && !c.panelBinding) {
    throw new ConfigError("Invalid WidthHunt config:\n  - panelBinding: required when a panel width is greater than 0 (use { \"query\": \"panel\" } or { \"cssVar\": \"--panel-width\" })");
  }
  if (typeof c.control.name === "object") {
    const missing = c.locales.filter((l) => !(l in (c.control.name as Record<string, string>)));
    if (missing.length) {
      throw new ConfigError(`Invalid WidthHunt config:\n  - control.name: no accessible name for locale(s) ${missing.join(", ")}`);
    }
  }
  const span = c.widths.max - c.widths.min + 1;
  if (c.mode === "exact" && span * c.locales.length * panelWidths.length > MAX_EXACT_WIDTHS) {
    throw new ConfigError(
      `Invalid WidthHunt config:\n  - widths: exact mode would measure ${span * c.locales.length * panelWidths.length} widths (limit ${MAX_EXACT_WIDTHS}); narrow the range or use sample mode`,
    );
  }
  const target = { ...c.target };
  if (target.file) target.file = path.resolve(baseDir, target.file);
  const config: ScanConfig = {
    target,
    control: { role: c.control.role, name: c.control.name, exact: c.control.exact ?? true },
    locales: [...new Set(c.locales)],
    panelWidths,
    widths: { min: c.widths.min, max: c.widths.max, step: c.widths.step ?? 16 },
    height: c.height,
    wait: { fonts: c.wait.fonts ?? true, settleMs: c.wait.settleMs ?? 0, ...(c.wait.selector ? { selector: c.wait.selector } : {}) },
    mode: c.mode,
    refine: c.refine,
    clickTimeoutMs: c.clickTimeoutMs,
  };
  if (c.localeBinding) config.localeBinding = c.localeBinding;
  if (c.panelBinding) config.panelBinding = c.panelBinding;
  if (c.container) config.container = c.container;
  return config;
}

export async function loadConfigFile(file: string): Promise<{ raw: unknown; config: ScanConfig }> {
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch (err) {
    throw new ConfigError(`Cannot read config file ${file}: ${(err as Error).message}`);
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    throw new ConfigError(`Config file ${file} is not valid JSON: ${(err as Error).message}`);
  }
  return { raw, config: parseConfig(raw, path.dirname(path.resolve(file))) };
}

/** Overrides accepted by the CLI and the MCP tool. They are applied before validation. */
export interface ConfigOverrides {
  mode?: "exact" | "sample";
  min?: number;
  max?: number;
  step?: number;
  locales?: string[];
  panelWidths?: number[];
  refine?: boolean;
}

export function applyOverrides(raw: unknown, o: ConfigOverrides): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const copy = structuredClone(raw) as Record<string, unknown>;
  const widths = { ...((copy.widths as Record<string, unknown>) ?? {}) };
  if (o.min !== undefined) widths.min = o.min;
  if (o.max !== undefined) widths.max = o.max;
  if (o.step !== undefined) widths.step = o.step;
  copy.widths = widths;
  if (o.mode) copy.mode = o.mode;
  if (o.locales) copy.locales = o.locales;
  if (o.panelWidths) copy.panelWidths = o.panelWidths;
  if (o.refine !== undefined) copy.refine = o.refine;
  return copy;
}

export function controlNameFor(config: ScanConfig, locale: string): string {
  const n = config.control.name;
  return typeof n === "string" ? n : (n[locale] ?? Object.values(n)[0] ?? "");
}
