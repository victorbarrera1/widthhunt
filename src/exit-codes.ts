/** Documented exit codes of the widthhunt CLI. */
export const EXIT = {
  /** Scan finished and nothing matched --fail-on. */
  OK: 0,
  /** Scan finished and found intervals that match --fail-on (blocking by default). */
  ISSUES: 1,
  /** Bad command line or invalid config. */
  USAGE: 2,
  /** Environment problem: Chromium missing, page unreachable. */
  ENVIRONMENT: 3,
  /** The control was never found, so the scan cannot conclude. */
  INCONCLUSIVE: 4,
  /** Unexpected internal error. */
  INTERNAL: 5,
} as const;
