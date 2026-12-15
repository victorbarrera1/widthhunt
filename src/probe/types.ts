import type { RawMeasurement } from "../types.js";

export interface SessionOptions {
  /** Address of the page, already carrying the target query parameters. */
  url: string;
  locale: string;
  panelWidth: number;
  /** Accessible name of the control for this locale. */
  controlName: string;
}

export interface Annotation {
  title: string;
  lines: string[];
}

/** One loaded page for one locale and one panel width, resized width after width. */
export interface ProbeSession {
  measure(width: number): Promise<RawMeasurement>;
  screenshot(width: number, file: string, note: Annotation): Promise<void>;
  close(): Promise<void>;
}

export interface Probe {
  start(): Promise<{ browser: string; browserVersion: string }>;
  open(opts: SessionOptions): Promise<ProbeSession>;
  stop(): Promise<void>;
}

/** Raised when the browser cannot start, for example because Chromium is not installed. */
export class BrowserUnavailableError extends Error {
  override name = "BrowserUnavailableError";
}

/** Raised when the page cannot be opened or never becomes ready. */
export class TargetError extends Error {
  override name = "TargetError";
}
