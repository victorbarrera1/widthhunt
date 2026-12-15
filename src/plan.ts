import type { WidthRange } from "./types.js";

/** Widths that the plan measures, in ascending order. */
export function planWidths(range: WidthRange, mode: "exact" | "sample"): number[] {
  const { min, max } = range;
  if (mode === "exact") {
    const out: number[] = [];
    for (let w = min; w <= max; w++) out.push(w);
    return out;
  }
  const step = Math.max(1, range.step ?? 16);
  const out: number[] = [];
  for (let w = min; w <= max; w += step) out.push(w);
  if (out[out.length - 1] !== max) out.push(max);
  return out;
}

/** Inclusive ranges inside [min, max] that are not in `measured`. */
export function gaps(range: WidthRange, measured: Iterable<number>): Array<{ from: number; to: number }> {
  const seen = new Set<number>();
  for (const w of measured) if (w >= range.min && w <= range.max) seen.add(w);
  const out: Array<{ from: number; to: number }> = [];
  let start: number | null = null;
  for (let w = range.min; w <= range.max; w++) {
    if (!seen.has(w)) {
      if (start === null) start = w;
    } else if (start !== null) {
      out.push({ from: start, to: w - 1 });
      start = null;
    }
  }
  if (start !== null) out.push({ from: start, to: range.max });
  return out;
}

/** Group sorted widths into runs of consecutive integers. */
export function runs(widths: number[]): Array<{ from: number; to: number }> {
  const sorted = [...new Set(widths)].sort((a, b) => a - b);
  const out: Array<{ from: number; to: number }> = [];
  for (const w of sorted) {
    const last = out[out.length - 1];
    if (last && w === last.to + 1) last.to = w;
    else out.push({ from: w, to: w });
  }
  return out;
}
