import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { classify } from "./classify.js";
import { controlNameFor } from "./config.js";
import { buildReproTest } from "./emit-test.js";
import { gaps, planWidths } from "./plan.js";
import type { Probe, ProbeSession } from "./probe/types.js";
import { serveDirectory, type StaticServer } from "./static-server.js";
import type { Interval, Issue, IssueKind, Measurement, NeighbourCheck, ScanConfig, ScanReport, Status, UnverifiedRange } from "./types.js";
import { VERSION } from "./version.js";

export interface ScanOptions {
  /** Folder for screenshots and repro tests. Nothing is written when undefined. */
  outDir?: string;
  screenshots?: boolean;
  emitTests?: boolean;
  /** Progress messages. The MCP server routes them to stderr. */
  log?: (message: string) => void;
}

interface Key {
  locale: string;
  panelWidth: number;
}

const keyOf = (k: Key) => `${k.locale}|${k.panelWidth}`;

/** Resolve the page address. A `file` target is served on a dynamic loopback port. */
async function resolveTarget(config: ScanConfig): Promise<{ url: string; reproUrl: string; server: StaticServer | null; label: string }> {
  const extra = config.target.query ?? {};
  const addQuery = (base: string) => {
    const u = new URL(base);
    for (const [k, v] of Object.entries(extra)) u.searchParams.set(k, v);
    return u.toString();
  };
  if (config.target.file) {
    const server = await serveDirectory(path.dirname(config.target.file));
    const url = addQuery(`${server.origin}/${encodeURIComponent(path.basename(config.target.file))}`);
    return { url, reproUrl: addQuery(pathToFileURL(config.target.file).toString()), server, label: config.target.file };
  }
  const url = addQuery(config.target.url!);
  return { url, reproUrl: url, server: null, label: config.target.url! };
}

/** Group measured widths of one locale and panel into runs of equal status (ok runs are dropped). */
export function buildIntervals(measurements: Measurement[], allMeasurements: Measurement[] = measurements): Interval[] {
  const byKey = new Map<string, Measurement[]>();
  for (const m of measurements) {
    const k = keyOf(m);
    const list = byKey.get(k) ?? [];
    list.push(m);
    byKey.set(k, list);
  }
  const lookup = new Map<string, Measurement>();
  for (const m of allMeasurements) lookup.set(`${m.locale}|${m.panelWidth}|${m.viewportWidth}`, m);
  const locales = [...new Set(allMeasurements.map((m) => m.locale))];

  const intervals: Interval[] = [];
  for (const list of byKey.values()) {
    const sorted = [...list].sort((a, b) => a.viewportWidth - b.viewportWidth);
    let i = 0;
    while (i < sorted.length) {
      const start = sorted[i]!;
      let j = i;
      while (j + 1 < sorted.length && sorted[j + 1]!.status === start.status) j++;
      if (start.status !== "ok") {
        const run = sorted.slice(i, j + 1);
        const from = run[0]!.viewportWidth;
        const to = run[run.length - 1]!.viewportWidth;
        const severity = start.status as "blocked" | "visual";
        const neighbour = (w: number): NeighbourCheck => {
          const m = lookup.get(`${start.locale}|${start.panelWidth}|${w}`);
          return { width: w, status: m ? m.status : "not-measured" };
        };
        const before = neighbour(from - 1);
        const after = neighbour(to + 1);
        const unmeasuredInside = to - from + 1 - run.length;
        const exactBounds = before.status !== "not-measured" && before.status !== severity && after.status !== "not-measured" && after.status !== severity;
        const kinds = new Set<IssueKind>();
        for (const m of run) for (const iss of m.issues) if (iss.severity === severity) kinds.add(iss.kind);
        const containers = run.map((m) => m.containerWidth).filter((c): c is number => c !== null);
        const otherLocales: Interval["otherLocales"] = {};
        for (const other of locales) {
          if (other === start.locale) continue;
          const statuses: Status[] = [];
          let missing = 0;
          for (const m of run) {
            const o = lookup.get(`${other}|${start.panelWidth}|${m.viewportWidth}`);
            if (o) statuses.push(o.status);
            else missing++;
          }
          otherLocales[other] = { statuses, summary: summariseStatuses(statuses, missing) };
        }
        const first = run[0]!;
        intervals.push({
          id: `${start.locale}-p${start.panelWidth}-${severity}-${from}-${to}`,
          locale: start.locale,
          panelWidth: start.panelWidth,
          severity,
          fromWidth: from,
          toWidth: to,
          containerFrom: containers.length ? Math.min(...containers) : null,
          containerTo: containers.length ? Math.max(...containers) : null,
          measuredWidths: run.map((m) => m.viewportWidth),
          exactBounds,
          unmeasuredInside,
          issueKinds: [...kinds],
          firstFailure: { width: first.viewportWidth, issues: first.issues.filter((x) => x.severity === severity) },
          neighbours: { before, after },
          otherLocales,
        });
      }
      i = j + 1;
    }
  }
  return intervals.sort((a, b) => a.panelWidth - b.panelWidth || a.fromWidth - b.fromWidth || a.locale.localeCompare(b.locale));
}

function summariseStatuses(statuses: Status[], missing: number): string {
  const total = statuses.length + missing;
  if (statuses.length === 0) return "not measured at these widths";
  const count = (s: Status) => statuses.filter((x) => x === s).length;
  const parts: string[] = [];
  for (const s of ["ok", "visual", "blocked"] as Status[]) {
    const n = count(s);
    if (n) parts.push(n === total ? `${s} at all ${total} widths` : `${s} at ${n} of ${total} widths`);
  }
  if (missing) parts.push(`not measured at ${missing}`);
  return parts.join(", ");
}

/**
 * Run a scan. The engine is independent of the browser: `probe` supplies raw facts
 * for each width, and the engine plans widths, refines, checks neighbours and groups intervals.
 */
export async function scan(config: ScanConfig, probe: Probe, options: ScanOptions = {}): Promise<ScanReport> {
  const log = options.log ?? (() => undefined);
  const started = Date.now();
  const startedAt = new Date(started).toISOString();
  const target = await resolveTarget(config);
  const measurements: Measurement[] = [];
  const screenshotJobs: Array<{ interval: Interval }> = [];
  let env = { browser: "unknown", browserVersion: "unknown" };
  const neverFound: Key[] = [];
  try {
    env = await probe.start();
    for (const panelWidth of config.panelWidths) {
      for (const locale of config.locales) {
        const controlName = controlNameFor(config, locale);
        log(`scanning locale=${locale} panel=${panelWidth}px widths=${config.widths.min}-${config.widths.max} mode=${config.mode}`);
        const session = await probe.open({ url: target.url, locale, panelWidth, controlName });
        try {
          const local = new Map<number, Measurement>();
          let controlSeen = false;
          const measure = async (w: number, origin: Measurement["origin"]) => {
            if (local.has(w)) return local.get(w)!;
            const raw = await session.measure(w);
            if (raw.controlCount > 0) controlSeen = true;
            const { status, issues } = classify(raw);
            const m: Measurement = {
              locale,
              panelWidth,
              viewportWidth: w,
              layoutWidth: raw.layoutWidth,
              containerWidth: raw.containerWidth,
              status,
              issues,
              origin,
            };
            local.set(w, m);
            return m;
          };
          const plan = planWidths(config.widths, config.mode);
          for (const w of plan) await measure(w, "plan");

          if (config.mode === "sample" && config.refine) {
            for (let i = 0; i + 1 < plan.length; i++) {
              const a = local.get(plan[i]!)!;
              const b = local.get(plan[i + 1]!)!;
              if (a.status !== b.status) for (let w = a.viewportWidth + 1; w < b.viewportWidth; w++) await measure(w, "refine");
            }
          }

          // Neighbour pixels: confirm the edges of every non-ok run whose neighbour was not measured
          // and is adjacent to a measured pixel (range edges, refined boundaries).
          const pass1 = buildIntervals([...local.values()]);
          for (const iv of pass1) {
            for (const w of [iv.fromWidth - 1, iv.toWidth + 1]) {
              const contiguousEdge = config.mode === "exact" || config.refine;
              if (!local.has(w) && contiguousEdge && w >= 100) await measure(w, "neighbour");
            }
          }
          measurements.push(...local.values());
          if (!controlSeen) neverFound.push({ locale, panelWidth });

          // Screenshots of the first failure of each interval, taken while the page is still open.
          const sessionIntervals = buildIntervals([...local.values()]);
          if (options.outDir && options.screenshots !== false) {
            await mkdir(path.join(options.outDir, "screenshots"), { recursive: true });
            for (const iv of sessionIntervals) {
              const file = path.join(options.outDir, "screenshots", `${iv.id}.png`);
              await session.screenshot(iv.firstFailure.width, file, {
                title: `WidthHunt · ${iv.severity} · ${iv.firstFailure.width}px · ${locale} · panel ${panelWidth}px`,
                lines: iv.firstFailure.issues.map((x) => `${x.kind}: ${x.detail}`),
              });
              screenshotJobs.push({ interval: { ...iv, firstFailure: { ...iv.firstFailure, screenshot: file } } });
            }
          }
        } finally {
          await session.close();
        }
      }
    }
  } finally {
    await probe.stop();
    await target.server?.close();
  }

  measurements.sort((a, b) => a.panelWidth - b.panelWidth || a.locale.localeCompare(b.locale) || a.viewportWidth - b.viewportWidth);
  const intervals = buildIntervals(measurements);
  for (const iv of intervals) {
    const shot = screenshotJobs.find((s) => s.interval.id === iv.id);
    if (shot?.interval.firstFailure.screenshot) iv.firstFailure.screenshot = shot.interval.firstFailure.screenshot;
  }
  if (options.outDir && options.emitTests !== false) {
    await mkdir(path.join(options.outDir, "repro"), { recursive: true });
    for (const iv of intervals) {
      const file = path.join(options.outDir, "repro", `${iv.id}.spec.ts`);
      await writeFile(file, buildReproTest(config, iv, target.reproUrl), "utf8");
      iv.firstFailure.reproTest = file;
    }
  }

  const measured: ScanReport["coverage"]["measured"] = [];
  const unverified: UnverifiedRange[] = [];
  for (const panelWidth of config.panelWidths) {
    for (const locale of config.locales) {
      const widths = measurements.filter((m) => m.locale === locale && m.panelWidth === panelWidth).map((m) => m.viewportWidth);
      measured.push({ locale, panelWidth, widths });
      for (const g of gaps(config.widths, widths)) unverified.push({ locale, panelWidth, ...g });
    }
  }

  const blocked = intervals.filter((i) => i.severity === "blocked");
  const visual = intervals.filter((i) => i.severity === "visual");
  const allMissing = neverFound.length === config.locales.length * config.panelWidths.length;
  let verdict: ScanReport["verdict"];
  let verdictReason: string;
  if (allMissing) {
    verdict = "inconclusive";
    verdictReason = "The control was never found at any width. Check control.role and control.name.";
  } else if (neverFound.length) {
    verdict = "inconclusive";
    verdictReason = `The control was never found for ${neverFound.map((k) => `${k.locale}/panel ${k.panelWidth}px`).join(", ")}. Check the accessible name for that locale.`;
  } else if (blocked.length) {
    verdict = "fail";
    verdictReason = `${blocked.length} interval(s) where the control cannot be used.`;
  } else {
    verdict = "pass";
    verdictReason = visual.length ? `No blocking interval; ${visual.length} visual-only interval(s).` : "No blocking or visual interval at the measured widths.";
  }
  if (verdict !== "inconclusive" && unverified.length) verdictReason += " Some widths were not measured; see coverage.unverified.";

  const decorativeOverlapWidths = measurements.filter((m) => m.issues.some((i: Issue) => i.kind === "decorative-overlap")).length;

  return {
    schema: "widthhunt/report@1",
    tool: { name: "widthhunt", version: VERSION },
    startedAt,
    durationMs: Date.now() - started,
    verdict,
    verdictReason,
    config: {
      target: target.label,
      control: config.control,
      mode: config.mode,
      refine: config.refine,
      widths: config.widths,
      height: config.height,
      locales: config.locales,
      panelWidths: config.panelWidths,
      container: config.container ?? null,
    },
    environment: { ...env, platform: `${process.platform}-${process.arch}`, node: process.version },
    coverage: { measuredCount: measurements.length, measured, unverified },
    summary: { blockedIntervals: blocked.length, visualIntervals: visual.length, decorativeOverlapWidths },
    intervals,
    measurements,
  };
}
