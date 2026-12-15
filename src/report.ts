import path from "node:path";
import type { Interval, ScanReport } from "./types.js";

export function toJson(report: ScanReport, opts: { includeMeasurements?: boolean } = {}): string {
  const out = opts.includeMeasurements === false ? { ...report, measurements: undefined } : report;
  return JSON.stringify(out, null, 2);
}

function range(from: number, to: number): string {
  return from === to ? `${from}px` : `${from}-${to}px`;
}

function rel(file: string | undefined, cwd: string): string | undefined {
  if (!file) return undefined;
  const r = path.relative(cwd, file);
  return r.startsWith("..") ? file : r;
}

function intervalLine(iv: Interval, cwd: string): string[] {
  const lines: string[] = [];
  const container = iv.containerFrom !== null ? ` (container ${iv.containerFrom === iv.containerTo ? iv.containerFrom : `${iv.containerFrom}-${iv.containerTo}`}px)` : "";
  const gaps = iv.unmeasuredInside > 0 ? `, ${iv.unmeasuredInside} px inside not measured` : "";
  const bounds = `${iv.exactBounds ? "exact bounds" : "bounds not exact"}${gaps}`;
  lines.push(`  ${iv.severity === "blocked" ? "BLOCKED" : "VISUAL "} ${range(iv.fromWidth, iv.toWidth)}${container}  locale ${iv.locale}  panel ${iv.panelWidth}px  [${bounds}]`);
  lines.push(`    why: ${iv.firstFailure.issues.map((i) => `${i.kind}${i.element ? ` (${i.element})` : ""}`).join(", ")}`);
  lines.push(`    neighbours: ${iv.neighbours.before.width}px ${iv.neighbours.before.status}, ${iv.neighbours.after.width}px ${iv.neighbours.after.status}`);
  for (const [loc, o] of Object.entries(iv.otherLocales)) lines.push(`    same widths in ${loc}: ${o.summary}`);
  const shot = rel(iv.firstFailure.screenshot, cwd);
  const test = rel(iv.firstFailure.reproTest, cwd);
  if (shot) lines.push(`    screenshot: ${shot}`);
  if (test) lines.push(`    repro test: ${test}`);
  return lines;
}

export function toHuman(report: ScanReport, cwd: string = process.cwd()): string {
  const c = report.config;
  const lines: string[] = [];
  const name = typeof c.control.name === "string" ? c.control.name : Object.entries(c.control.name).map(([k, v]) => `${k}: ${v}`).join(", ");
  lines.push(`WidthHunt ${report.tool.version} · ${c.mode} scan · ${c.widths.min}-${c.widths.max}px${c.mode === "sample" ? ` step ${c.widths.step}` : ""} · locales ${c.locales.join(", ")} · panels ${c.panelWidths.join(", ")}px`);
  lines.push(`Control: ${c.control.role} "${name}"  ·  ${report.coverage.measuredCount} widths measured in ${(report.durationMs / 1000).toFixed(1)}s  ·  ${report.environment.browser} ${report.environment.browserVersion}`);
  lines.push("");
  const blocked = report.intervals.filter((i) => i.severity === "blocked");
  const visual = report.intervals.filter((i) => i.severity === "visual");
  if (blocked.length) {
    lines.push(`Blocking intervals (${blocked.length}):`);
    for (const iv of blocked) lines.push(...intervalLine(iv, cwd));
    lines.push("");
  }
  if (visual.length) {
    lines.push(`Visual-only intervals (${visual.length}), the control still works:`);
    for (const iv of visual) lines.push(...intervalLine(iv, cwd));
    lines.push("");
  }
  if (report.summary.decorativeOverlapWidths) {
    lines.push(`Not counted as blocking: ${report.summary.decorativeOverlapWidths} width(s) where a decorative layer with pointer-events: none covers the control and the click still reaches it.`);
    lines.push("");
  }
  if (report.coverage.unverified.length) {
    const total = report.coverage.unverified.reduce((n, u) => n + (u.to - u.from + 1), 0);
    lines.push(`Not verified (${total} width/locale/panel combinations were not measured):`);
    const shown = report.coverage.unverified.slice(0, 8);
    for (const u of shown) lines.push(`  ${range(u.from, u.to)}  locale ${u.locale}  panel ${u.panelWidth}px`);
    if (report.coverage.unverified.length > shown.length) lines.push(`  ... ${report.coverage.unverified.length - shown.length} more ranges in the JSON report`);
    lines.push("");
  }
  lines.push(`Verdict: ${report.verdict.toUpperCase()} · ${report.verdictReason}`);
  return lines.join("\n");
}
