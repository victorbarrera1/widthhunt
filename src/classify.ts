import type { Issue, RawMeasurement, Status } from "./types.js";

/** Pixels of horizontal overflow tolerated before reporting page-overflow-x. */
export const OVERFLOW_TOLERANCE_PX = 1;

/**
 * Turn raw facts into issues. Functional issues (the user cannot use the control)
 * are kept apart from visual ones (it looks wrong but still works).
 */
export function classify(raw: RawMeasurement): { status: Status; issues: Issue[] } {
  const issues: Issue[] = [];

  if (raw.controlCount === 0 || !raw.control) {
    issues.push({ kind: "control-missing", severity: "blocked", detail: "No element matches the control role and accessible name." });
  } else {
    const c = raw.control;
    if (c.cssHidden) {
      issues.push({ kind: "not-visible", severity: "blocked", detail: "The control is hidden by CSS or has no size." });
    } else if (c.visibleFraction <= 0) {
      issues.push({ kind: "not-visible", severity: "blocked", detail: "The control is entirely cut off by a clipping ancestor or the viewport edge." });
    } else if (c.visibleFraction < 0.999) {
      issues.push({
        kind: "control-clipped",
        severity: "visual",
        detail: `Only ${Math.round(c.visibleFraction * 100)}% of the control is visible.`,
      });
    }
    if (c.labelClipped) {
      issues.push({ kind: "label-clipped", severity: "visual", detail: "The control's label is wider than the control and is cut." });
    }
    for (const el of c.decorativeOverlaps) {
      issues.push({ kind: "decorative-overlap", severity: "info", detail: "An element with pointer-events: none is painted over the control; clicks pass through it.", element: el });
    }
  }

  if (raw.click.attempted && !raw.click.ok) {
    const alreadyNotVisible = issues.some((i) => i.kind === "not-visible" || i.kind === "control-missing");
    switch (raw.click.reason) {
      case "intercepted":
        issues.push({
          kind: "click-intercepted",
          severity: "blocked",
          detail: `Another element receives the click${raw.click.interceptedBy ? `: ${raw.click.interceptedBy}` : ""}.`,
          ...(raw.click.interceptedBy ? { element: raw.click.interceptedBy } : {}),
        });
        break;
      case "outside-viewport":
        if (!alreadyNotVisible) issues.push({ kind: "outside-viewport", severity: "blocked", detail: "Playwright reports the control outside the viewport." });
        break;
      case "not-visible":
        if (!alreadyNotVisible) issues.push({ kind: "not-visible", severity: "blocked", detail: "Playwright reports the control as not visible." });
        break;
      default:
        if (!alreadyNotVisible) {
          issues.push({ kind: "click-failed", severity: "blocked", detail: `The trial click did not succeed${raw.click.message ? `: ${raw.click.message}` : "."}` });
        }
    }
  }

  if (raw.documentScrollWidth > raw.layoutWidth + OVERFLOW_TOLERANCE_PX) {
    issues.push({
      kind: "page-overflow-x",
      severity: "visual",
      detail: `The page is ${raw.documentScrollWidth - raw.layoutWidth}px wider than the viewport and scrolls sideways.`,
    });
  }

  const status: Status = issues.some((i) => i.severity === "blocked") ? "blocked" : issues.some((i) => i.severity === "visual") ? "visual" : "ok";
  return { status, issues };
}

/** Map a Playwright actionability error message to a reason and, when present, the intercepting element. */
export function parseClickError(message: string): { reason: NonNullable<RawMeasurement["click"]["reason"]>; interceptedBy?: string } {
  const text = message.replace(/\u001b\[[0-9;]*m/g, "");
  const m = /<([^>]+)>[^\n]*?\bintercepts pointer events/.exec(text) ?? /([^\n]+?)\s+intercepts pointer events/.exec(text);
  if (m) {
    const desc = m[1]!.trim().replace(/^-\s*/, "");
    return { reason: "intercepted", interceptedBy: summariseTag(desc) };
  }
  if (/outside of the viewport/i.test(text)) return { reason: "outside-viewport" };
  if (/element is not visible|not visible/i.test(text)) return { reason: "not-visible" };
  if (/Timeout \d+ms exceeded/i.test(text)) return { reason: "timeout" };
  return { reason: "other" };
}

/** `div class="promo" data-i18n="promo"` -> `div.promo` */
function summariseTag(desc: string): string {
  const tag = /^([a-z][\w-]*)/i.exec(desc)?.[1]?.toLowerCase();
  if (!tag) return desc.slice(0, 80);
  const id = /\bid="([^"]+)"/.exec(desc)?.[1];
  const cls = /\bclass="([^"]+)"/.exec(desc)?.[1];
  return `${tag}${id ? `#${id}` : ""}${cls ? "." + cls.trim().split(/\s+/).join(".") : ""}`;
}
