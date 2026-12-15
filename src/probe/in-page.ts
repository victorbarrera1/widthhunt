/**
 * Functions that run inside the page through Playwright. They must stay self-contained:
 * Playwright serialises them, so they cannot use imports or outer variables.
 */

export interface InPageResult {
  viewportWidth: number;
  layoutWidth: number;
  documentScrollWidth: number;
  containerWidth: number | null;
  rect: { x: number; y: number; width: number; height: number };
  visibleFraction: number;
  cssHidden: boolean;
  labelClipped: boolean;
  decorativeOverlaps: string[];
}

export function measureControl(el: Element, containerSelector: string | null): InPageResult {
  const de = document.documentElement;
  const describe = (n: Element): string => {
    const id = n.id ? `#${n.id}` : "";
    const cls = typeof n.className === "string" && n.className.trim() ? "." + n.className.trim().split(/\s+/).join(".") : "";
    return `${n.tagName.toLowerCase()}${id}${cls}`;
  };
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const cssHidden = cs.display === "none" || cs.visibility === "hidden" || cs.visibility === "collapse" || r.width === 0 || r.height === 0;

  // Visible part: clip by every ancestor whose overflow is not visible, then by the
  // horizontal extent of the document. Vertical position is ignored on purpose: a control
  // below the fold can be scrolled to, a control past the side edge of the document cannot.
  let l = r.left, t = r.top, rt = r.right, b = r.bottom;
  for (let p = el.parentElement; p; p = p.parentElement) {
    const s = getComputedStyle(p);
    const clips = s.overflowX !== "visible" || s.overflowY !== "visible" || /paint|strict|content/.test(s.contain);
    if (clips) {
      const pr = p.getBoundingClientRect();
      const pl = pr.left + p.clientLeft;
      const pt = pr.top + p.clientTop;
      const pR = p === de ? pl + de.clientWidth : pl + p.clientWidth;
      const pB = p === de ? pt + de.scrollHeight : pt + p.clientHeight;
      if (s.overflowX !== "visible") { l = Math.max(l, pl); rt = Math.min(rt, pR); }
      if (s.overflowY !== "visible") { t = Math.max(t, pt); b = Math.min(b, pB); }
      if (/paint|strict|content/.test(s.contain)) { l = Math.max(l, pl); rt = Math.min(rt, pR); t = Math.max(t, pt); b = Math.min(b, pB); }
    }
  }
  const scrollX = window.scrollX;
  l = Math.max(l, -scrollX);
  rt = Math.min(rt, de.scrollWidth - scrollX);
  const area = r.width * r.height;
  const visibleArea = Math.max(0, rt - l) * Math.max(0, b - t);
  const visibleFraction = cssHidden || area === 0 ? 0 : Math.min(1, visibleArea / area);

  const labelClipped = !cssHidden && el.scrollWidth > el.clientWidth + 1;

  // Elements painted over the control that let clicks through (pointer-events: none).
  const decorativeOverlaps: string[] = [];
  if (!cssHidden && visibleFraction > 0) {
    const all = document.body ? document.body.getElementsByTagName("*") : [];
    for (let i = 0; i < all.length; i++) {
      const n = all[i]!;
      if (n === el || n.contains(el) || el.contains(n)) continue;
      const nr = n.getBoundingClientRect();
      if (nr.width === 0 || nr.height === 0) continue;
      if (nr.right <= l || nr.left >= rt || nr.bottom <= t || nr.top >= b) continue;
      const ns = getComputedStyle(n);
      if (ns.pointerEvents !== "none" || ns.visibility !== "visible" || ns.display === "none" || Number(ns.opacity) === 0) continue;
      if (ns.position === "static") continue;
      decorativeOverlaps.push(describe(n));
    }
  }

  let container: Element | null = null;
  if (containerSelector) container = document.querySelector(containerSelector);
  else {
    for (let p = el.parentElement; p; p = p.parentElement) {
      if (getComputedStyle(p).containerType && getComputedStyle(p).containerType !== "normal") { container = p; break; }
    }
  }
  let containerWidth: number | null = null;
  if (container) {
    const s = getComputedStyle(container);
    containerWidth = container.clientWidth - parseFloat(s.paddingLeft || "0") - parseFloat(s.paddingRight || "0");
    containerWidth = Math.round(containerWidth * 100) / 100;
  }

  return {
    viewportWidth: window.innerWidth,
    layoutWidth: de.clientWidth,
    documentScrollWidth: de.scrollWidth,
    containerWidth,
    rect: { x: Math.round(r.left * 100) / 100, y: Math.round(r.top * 100) / 100, width: Math.round(r.width * 100) / 100, height: Math.round(r.height * 100) / 100 },
    visibleFraction: Math.round(visibleFraction * 1000) / 1000,
    cssHidden,
    labelClipped,
    decorativeOverlaps,
  };
}

export function pageWidths(containerSelector: string | null): { viewportWidth: number; layoutWidth: number; documentScrollWidth: number; containerWidth: number | null } {
  const de = document.documentElement;
  let containerWidth: number | null = null;
  const container = containerSelector ? document.querySelector(containerSelector) : null;
  if (container) {
    const s = getComputedStyle(container);
    containerWidth = Math.round((container.clientWidth - parseFloat(s.paddingLeft || "0") - parseFloat(s.paddingRight || "0")) * 100) / 100;
  }
  return { viewportWidth: window.innerWidth, layoutWidth: de.clientWidth, documentScrollWidth: de.scrollWidth, containerWidth };
}

export function drawAnnotation(arg: { rect: { x: number; y: number; width: number; height: number } | null; title: string; lines: string[] }): void {
  const box = document.createElement("div");
  box.setAttribute("data-widthhunt-annotation", "");
  box.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:2147483647;";
  if (arg.rect) {
    const vw = document.documentElement.clientWidth;
    const outline = document.createElement("div");
    const x = Math.min(Math.max(arg.rect.x, 0), vw - 4);
    const w = Math.max(4, Math.min(arg.rect.width, vw - x));
    outline.style.cssText = `position:fixed;left:${x - 3}px;top:${arg.rect.y - 3}px;width:${w + 2}px;height:${arg.rect.height + 2}px;border:3px solid #e0004d;border-radius:4px;`;
    if (arg.rect.x >= vw) outline.style.borderStyle = "dashed";
    box.appendChild(outline);
  }
  const label = document.createElement("div");
  label.style.cssText = "position:fixed;left:8px;bottom:8px;max-width:calc(100% - 16px);background:#e0004d;color:#fff;font:600 12px/1.4 system-ui,sans-serif;padding:6px 8px;border-radius:4px;white-space:pre-wrap;";
  label.textContent = [arg.title, ...arg.lines].join("\n");
  box.appendChild(label);
  document.documentElement.appendChild(box);
}

export function removeAnnotation(): void {
  document.querySelectorAll("[data-widthhunt-annotation]").forEach((n) => n.remove());
}
