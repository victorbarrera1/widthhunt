import { describe, expect, it } from "vitest";
import { classify, parseClickError } from "../../src/classify.js";
import type { RawMeasurement } from "../../src/types.js";

const healthy = (): RawMeasurement => ({
  viewportWidth: 500,
  layoutWidth: 500,
  containerWidth: 500,
  documentScrollWidth: 500,
  controlCount: 1,
  control: { rect: { x: 400, y: 10, width: 50, height: 30 }, visibleFraction: 1, cssHidden: false, labelClipped: false, decorativeOverlaps: [] },
  click: { attempted: true, ok: true },
});

describe("classify", () => {
  it("a healthy control is ok", () => {
    expect(classify(healthy())).toEqual({ status: "ok", issues: [] });
  });

  it("a missing control is blocked", () => {
    const r = classify({ ...healthy(), controlCount: 0, control: undefined, click: { attempted: false, ok: false } });
    expect(r.status).toBe("blocked");
    expect(r.issues.map((i) => i.kind)).toEqual(["control-missing"]);
  });

  it("an intercepted click is blocked and names the element", () => {
    const raw = healthy();
    raw.click = { attempted: true, ok: false, reason: "intercepted", interceptedBy: "div.promo" };
    const r = classify(raw);
    expect(r.status).toBe("blocked");
    expect(r.issues[0]).toMatchObject({ kind: "click-intercepted", element: "div.promo" });
  });

  it("a decorative overlay that lets the click through is info, not a block", () => {
    const raw = healthy();
    raw.control!.decorativeOverlaps = ["div.sparkle"];
    const r = classify(raw);
    expect(r.status).toBe("ok");
    expect(r.issues).toEqual([expect.objectContaining({ kind: "decorative-overlap", severity: "info" })]);
  });

  it("a clipped label and sideways scroll are visual only", () => {
    const raw = healthy();
    raw.control!.labelClipped = true;
    raw.documentScrollWidth = 524;
    const r = classify(raw);
    expect(r.status).toBe("visual");
    expect(r.issues.map((i) => i.kind).sort()).toEqual(["label-clipped", "page-overflow-x"]);
  });

  it("one pixel of overflow is tolerated", () => {
    const raw = healthy();
    raw.documentScrollWidth = 501;
    expect(classify(raw).status).toBe("ok");
  });

  it("a partly cut control that still takes the click is visual", () => {
    const raw = healthy();
    raw.control!.visibleFraction = 0.6;
    const r = classify(raw);
    expect(r.status).toBe("visual");
    expect(r.issues[0]!.detail).toContain("60%");
  });

  it("a control cut off entirely is blocked once, even if the click also fails", () => {
    const raw = healthy();
    raw.control!.visibleFraction = 0;
    raw.click = { attempted: true, ok: false, reason: "outside-viewport" };
    const r = classify(raw);
    expect(r.status).toBe("blocked");
    expect(r.issues.map((i) => i.kind)).toEqual(["not-visible"]);
  });

  it("an outside-viewport click on a visible control is blocked", () => {
    const raw = healthy();
    raw.click = { attempted: true, ok: false, reason: "outside-viewport" };
    expect(classify(raw).issues.map((i) => i.kind)).toEqual(["outside-viewport"]);
  });
});

describe("parseClickError", () => {
  it("reads the intercepting element from a Playwright call log", () => {
    const msg = [
      "locator.click: Timeout 400ms exceeded.",
      "Call log:",
      '  - waiting for getByRole(\'button\', { name: \'Save\', exact: true })',
      '    - locator resolved to <button type="button" class="save" data-i18n="save">Save</button>',
      "  - attempting click action",
      "    - waiting for element to be visible, enabled and stable",
      "    - element is visible, enabled and stable",
      "    - scrolling into view if needed",
      "    - done scrolling",
      '    - <div class="promo" data-i18n="promo">Try the new editor today, it is free for 30 days</div> intercepts pointer events',
      "  - retrying click action",
    ].join("\n");
    expect(parseClickError(msg)).toEqual({ reason: "intercepted", interceptedBy: "div.promo" });
  });

  it("recognises an element outside the viewport", () => {
    expect(parseClickError("locator.click: Timeout 400ms exceeded.\n  - element is outside of the viewport").reason).toBe("outside-viewport");
  });

  it("recognises an invisible element", () => {
    expect(parseClickError("locator.click: Timeout 400ms exceeded.\n    - element is not visible").reason).toBe("not-visible");
  });

  it("falls back to timeout and other", () => {
    expect(parseClickError("locator.click: Timeout 400ms exceeded.").reason).toBe("timeout");
    expect(parseClickError("Target closed").reason).toBe("other");
  });

  it("keeps ids and every class", () => {
    expect(parseClickError('<section id="cookie" class="banner  top">x</section> intercepts pointer events').interceptedBy).toBe("section#cookie.banner.top");
  });
});
