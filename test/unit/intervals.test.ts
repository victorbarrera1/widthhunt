import { describe, expect, it } from "vitest";
import { buildIntervals } from "../../src/scan.js";
import type { Measurement, Status } from "../../src/types.js";

const m = (locale: string, width: number, status: Status): Measurement => ({
  locale,
  panelWidth: 0,
  viewportWidth: width,
  layoutWidth: width,
  containerWidth: width,
  status,
  origin: "plan",
  issues: status === "ok" ? [] : [{ kind: status === "blocked" ? "click-intercepted" : "label-clipped", severity: status, detail: "x" }],
});

describe("buildIntervals", () => {
  it("groups consecutive failing widths and checks both neighbours", () => {
    const ms = [m("es", 374, "ok"), ...[375, 376, 377].map((w) => m("es", w, "blocked")), m("es", 378, "ok")];
    const [iv] = buildIntervals(ms);
    expect(iv).toMatchObject({ fromWidth: 375, toWidth: 377, severity: "blocked", exactBounds: true, issueKinds: ["click-intercepted"] });
    expect(iv!.neighbours).toEqual({ before: { width: 374, status: "ok" }, after: { width: 378, status: "ok" } });
  });

  it("does not claim exact bounds when a neighbour was not measured", () => {
    const [iv] = buildIntervals([m("es", 375, "blocked"), m("es", 376, "blocked"), m("es", 377, "ok")]);
    expect(iv!.exactBounds).toBe(false);
    expect(iv!.neighbours.before.status).toBe("not-measured");
  });

  it("groups sampled points that are adjacent in the measured order but marks the gap", () => {
    const [iv] = buildIntervals([m("en", 360, "ok"), m("en", 384, "visual"), m("en", 408, "visual"), m("en", 432, "ok")]);
    expect(iv).toMatchObject({ fromWidth: 384, toWidth: 408, measuredWidths: [384, 408], exactBounds: false, severity: "visual" });
  });

  it("splits blocked and visual runs", () => {
    const ivs = buildIntervals([m("en", 1, "ok"), m("en", 2, "blocked"), m("en", 3, "visual"), m("en", 4, "ok")].map((x) => ({ ...x, viewportWidth: x.viewportWidth + 400 })));
    expect(ivs.map((i) => `${i.severity}:${i.fromWidth}-${i.toWidth}`)).toEqual(["blocked:402-402", "visual:403-403"]);
  });

  it("compares the same widths in the other locales", () => {
    const ms = [
      ...[703, 704].map((w) => m("es", w, "blocked")),
      ...[703, 704].map((w) => m("en", w, "ok")),
    ];
    const ivs = buildIntervals(ms);
    expect(ivs).toHaveLength(1);
    expect(ivs[0]!.otherLocales.en).toEqual({ statuses: ["ok", "ok"], summary: "ok at all 2 widths" });
  });
});
