/** Public data model shared by the engine, the CLI and the MCP server. */

export type ScanMode = "exact" | "sample";

/** How a locale or a side panel width reaches the page under test. */
export interface QueryParamBinding {
  query: string;
}
export interface CssVarBinding {
  cssVar: string;
  /** Element that receives the CSS variable. Defaults to `:root`. */
  selector?: string;
}
export type PanelBinding = QueryParamBinding | CssVarBinding;

export interface ControlSpec {
  /** ARIA role, for example `button` or `link`. */
  role: string;
  /** Accessible name. A string applies to every locale; an object maps locale -> name. */
  name: string | Record<string, string>;
  /** Exact name match. Defaults to true. */
  exact?: boolean;
}

export interface WaitSpec {
  /** Wait for `document.fonts.ready`. Defaults to true. */
  fonts?: boolean;
  /** CSS selector that must exist before measuring. */
  selector?: string;
  /** Extra settle time after each resize, in milliseconds. Defaults to 0. */
  settleMs?: number;
}

export interface WidthRange {
  min: number;
  max: number;
  /** Step used by sample mode. Ignored by exact mode. */
  step?: number;
}

export interface TargetSpec {
  /** Full URL of a running page (http, https or file). */
  url?: string;
  /** Local HTML file, served by WidthHunt on a dynamic loopback port. Relative to the config file. */
  file?: string;
  /** Extra query parameters appended to the page address. */
  query?: Record<string, string>;
}

export interface ScanConfig {
  target: TargetSpec;
  control: ControlSpec;
  /** BCP 47 locale codes, for example `en` or `es`. The browser context uses each one. */
  locales: string[];
  /** Optional way to tell the page which locale to render, in addition to the browser locale. */
  localeBinding?: QueryParamBinding;
  /** Side panel widths in CSS pixels. Defaults to [0]. */
  panelWidths: number[];
  panelBinding?: PanelBinding;
  widths: WidthRange;
  /** Viewport height. Defaults to 720. */
  height: number;
  /** Selector of the element whose width is the "available width". Defaults to the parent of the control. */
  container?: string;
  wait: WaitSpec;
  mode: ScanMode;
  /** In sample mode, rescan every pixel between two samples whose status differs. Defaults to true. */
  refine: boolean;
  /** Timeout of each Playwright trial click, in milliseconds. Defaults to 400. */
  clickTimeoutMs: number;
}

export type IssueKind =
  // functional: the user cannot use the control
  | "control-missing"
  | "not-visible"
  | "outside-viewport"
  | "click-intercepted"
  | "click-failed"
  // visual: the control still works
  | "page-overflow-x"
  | "control-clipped"
  | "label-clipped"
  // informational
  | "decorative-overlap";

export type Severity = "blocked" | "visual" | "info";

export interface Issue {
  kind: IssueKind;
  severity: Severity;
  detail: string;
  /** Short description of the element involved, for example `div.promo`. */
  element?: string;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Raw facts collected for one width. Produced by a probe, interpreted by `classify`. */
export interface RawMeasurement {
  viewportWidth: number;
  /** `document.documentElement.clientWidth`, i.e. without a vertical scrollbar. */
  layoutWidth: number;
  containerWidth: number | null;
  documentScrollWidth: number;
  controlCount: number;
  control?: {
    rect: Rect;
    /** Part of the control not cut by clipping ancestors or the viewport, as a fraction of its area. */
    visibleFraction: number;
    /** CSS-hidden (display none, visibility hidden, zero size). */
    cssHidden: boolean;
    labelClipped: boolean;
    /** Elements with pointer-events: none painted over the control. */
    decorativeOverlaps: string[];
  };
  click: {
    attempted: boolean;
    ok: boolean;
    /** Playwright reason when the trial click failed. */
    reason?: "intercepted" | "outside-viewport" | "not-visible" | "timeout" | "other";
    interceptedBy?: string;
    message?: string;
  };
}

export type Status = "ok" | "visual" | "blocked";

export interface Measurement {
  locale: string;
  panelWidth: number;
  viewportWidth: number;
  layoutWidth: number;
  containerWidth: number | null;
  status: Status;
  issues: Issue[];
  /** Why the width was measured: the plan, an extra neighbour check or a refinement. */
  origin: "plan" | "neighbour" | "refine";
}

export interface NeighbourCheck {
  width: number;
  status: Status | "not-measured";
}

export interface Interval {
  id: string;
  locale: string;
  panelWidth: number;
  severity: "blocked" | "visual";
  fromWidth: number;
  toWidth: number;
  containerFrom: number | null;
  containerTo: number | null;
  /** Widths inside the interval that were actually measured. */
  measuredWidths: number[];
  /** True when both edge neighbours were measured and do not share this severity, so the edges are known to the pixel. */
  exactBounds: boolean;
  /** Pixels between fromWidth and toWidth that were not measured (sample mode); their status is assumed, not observed. */
  unmeasuredInside: number;
  issueKinds: IssueKind[];
  firstFailure: {
    width: number;
    issues: Issue[];
    screenshot?: string;
    reproTest?: string;
  };
  neighbours: { before: NeighbourCheck; after: NeighbourCheck };
  /** Status of the other locales at the same widths and panel width. */
  otherLocales: Record<string, { statuses: Status[]; summary: string }>;
}

export interface UnverifiedRange {
  locale: string;
  panelWidth: number;
  from: number;
  to: number;
}

export interface ScanReport {
  schema: "widthhunt/report@1";
  tool: { name: "widthhunt"; version: string };
  startedAt: string;
  durationMs: number;
  verdict: "pass" | "fail" | "inconclusive";
  verdictReason: string;
  config: {
    target: string;
    control: ControlSpec;
    mode: ScanMode;
    refine: boolean;
    widths: WidthRange;
    height: number;
    locales: string[];
    panelWidths: number[];
    container: string | null;
  };
  environment: { browser: string; browserVersion: string; platform: string; node: string };
  coverage: {
    measuredCount: number;
    /** Widths actually measured, grouped by locale and panel width. */
    measured: Array<{ locale: string; panelWidth: number; widths: number[] }>;
    /** Widths inside the requested range that were not measured (sample mode). */
    unverified: UnverifiedRange[];
  };
  summary: { blockedIntervals: number; visualIntervals: number; decorativeOverlapWidths: number };
  intervals: Interval[];
  measurements: Measurement[];
}
