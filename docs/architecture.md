# Architecture

```
            ┌──────────────┐     ┌───────────────┐
 CLI ──────▶│              │     │ PlaywrightProbe│──▶ Chromium (headless)
            │  runScan()   │────▶│   implements   │      ▲
 MCP ──────▶│  config.ts   │     │     Probe      │      │ static-server.ts serves
 (stdio)    │  scan.ts     │     └───────────────┘      │ local files on 127.0.0.1
            │              │──▶ report.ts (human, JSON)
            └──────────────┘──▶ emit-test.ts (Playwright repro)
```

The CLI (`src/cli.ts`) and the MCP server (`src/mcp-server.ts`) are thin layers over the same
function, `runScan()`. They differ only in how arguments arrive and how the report leaves.

## Measurement

For each panel width and locale, the engine opens one browser context with that locale
(`navigator.language`, `Accept-Language`) and one page. For each width it:

1. Resizes the viewport, waits two animation frames and `wait.settleMs`, scrolls to the left.
2. Finds the control with `getByRole(role, { name })`. Zero matches is recorded, never guessed.
3. Runs `measureControl()` inside the page (`src/probe/in-page.ts`):
   - the control's rectangle, clipped by every ancestor with `overflow` other than `visible`
     and by the document's scrollable extent, giving the visible fraction;
   - whether the label overflows its own box (`scrollWidth > clientWidth`);
   - positioned elements with `pointer-events: none` that cover the control (decorative layers);
   - the viewport width, layout width, `document.documentElement.scrollWidth` and the content
     width of the container.
4. Runs Playwright's trial click (`click({ trial: true })`). It performs every actionability
   check, including "receives events" (hit testing at the click point), without clicking.
   Failures are parsed into a reason: `intercepted` (with the element that took the click),
   `outside-viewport`, `not-visible` or `timeout`.

## Classification

`src/classify.ts` turns raw facts into issues with a severity:

| Issue | Severity | Meaning |
| --- | --- | --- |
| `control-missing` | blocked | No element with that role and name. |
| `not-visible` | blocked | Nothing of the control is visible (clipped away or hidden). |
| `outside-viewport` | blocked | The click point cannot be scrolled into view. |
| `click-intercepted` | blocked | Another element receives the click. |
| `click-failed` | blocked | Another actionability failure. |
| `control-clipped` | visual | Part of the control is clipped, but it still receives the click. |
| `label-clipped` | visual | The text does not fit its box. |
| `page-overflow-x` | visual | The page scrolls sideways. |
| `decorative-overlap` | info | A `pointer-events: none` layer covers the control; the click reaches it. |

A width is `blocked` if any blocked issue exists, `visual` if only visual issues exist, `ok` otherwise.
`info` never changes the status, so a decorative overlay is reported but is not a failure.

## Planning, refinement and intervals

`src/plan.ts` lists the widths: every pixel in `exact` mode, every `step` in `sample` mode
(the last width is always included). With `refine`, `src/scan.ts` rescans every pixel between
two consecutive samples whose status differs, which pins the edges of each band.

Consecutive measured widths with the same non-ok status form an interval. For each interval the
engine measures the pixel before and after when they were not measured yet, so the report can say
whether the edges are exact. It then takes one annotated screenshot of the first failing width
(red outline and a label drawn in the page) and writes a minimal Playwright test with the URL,
locale, viewport and assertions that fail there.

## Why a Probe interface

`Probe` and `ProbeSession` (`src/probe/types.ts`) separate the engine from the browser. The
Playwright probe is the only real one. The tests use `FixtureModelProbe`, which returns the facts
the synthetic page is designed to produce, to test planning, refinement, neighbours, intervals,
reports, the CLI and the MCP tool without Chromium. Real measurements are only tested by
`test/browser/acceptance.test.ts`, the demo and `npm run test:mcp`, which all need Chromium.

## Privacy

Everything runs on the machine: the static server listens on `127.0.0.1` only, nothing is sent
anywhere, and there is no telemetry. Screenshots and repro tests are written to the output folder.
