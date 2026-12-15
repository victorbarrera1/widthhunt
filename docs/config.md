# Configuration

A scan is described by one JSON file. `examples/header.json` is a complete example.
Paths in the file are resolved against the folder that holds the file.

```json
{
  "target": { "file": "site/header.html", "query": { "variant": "broken" } },
  "control": { "role": "button", "name": { "en": "Save", "es": "Guardar cambios" } },
  "locales": ["en", "es"],
  "localeBinding": { "query": "lang" },
  "panelWidths": [0],
  "panelBinding": { "query": "panel" },
  "widths": { "min": 360, "max": 720, "step": 24 },
  "height": 480,
  "container": ".header",
  "wait": { "fonts": true, "selector": "body[data-ready=\"1\"]" },
  "mode": "exact",
  "refine": true,
  "clickTimeoutMs": 400
}
```

| Field | Required | Default | Meaning |
| --- | --- | --- | --- |
| `target.url` | one of url/file | | Page to open, for example `http://localhost:5173/settings`. |
| `target.file` | one of url/file | | Local HTML file. WidthHunt serves its folder on `127.0.0.1` with a random port, read-only. |
| `target.query` | no | | Extra query parameters added to the URL. |
| `control.role` | yes | | ARIA role of the critical control, as Playwright's `getByRole` understands it. |
| `control.name` | yes | | Accessible name. A string for every locale, or an object with one name per locale. |
| `control.exact` | no | `true` | Match the accessible name exactly. |
| `locales` | no | `["en"]` | BCP 47 codes. Each locale sets the browser locale and `Accept-Language`. |
| `localeBinding.query` | no | | Also pass the locale as this query parameter, for apps that read it from the URL. |
| `panelWidths` | no | `[0]` | Side panel widths in CSS pixels. Each one is a separate scan. |
| `panelBinding` | when a panel > 0 | | `{ "query": "panel" }` adds `?panel=<px>`, `{ "cssVar": "--panel-width", "selector": ":root" }` sets a CSS variable. |
| `widths.min`, `widths.max` | yes | | Viewport width range, inclusive. |
| `widths.step` | no | `16` | Step between samples in `sample` mode. |
| `height` | no | `720` | Viewport height. |
| `container` | no | nearest container-query ancestor | CSS selector whose content width is recorded as the "available container width". |
| `wait.fonts` | no | `true` | Wait for `document.fonts.ready` before measuring. |
| `wait.selector` | no | | Wait until this selector is attached, for content that loads after the first paint. |
| `wait.settleMs` | no | `0` | Extra wait after each resize, for transitions. |
| `mode` | no | `sample` | `exact` measures every pixel; `sample` measures every `step` pixels. |
| `refine` | no | `true` | In `sample` mode, rescan every pixel between two samples whose status differs. |
| `clickTimeoutMs` | no | `400` | Timeout of the trial click that checks the control receives events. |

## Limits

Exact mode refuses more than 2000 measurements per scan (widths × locales × panels).
Narrow the range or use `sample` mode with `refine`.

## What sample mode does not see

Sample mode only knows the widths it measured. Every other width is listed under
`coverage.unverified` in the JSON report and under "Not verified" in the human report. A band
narrower than the step can fall entirely between two samples and be missed. With `refine`,
the pixels between two samples of different status are measured, so the edges of every band
that touches a sample are exact, but pixels inside a band between two failing samples are
still not measured; each interval reports them as `unmeasuredInside`.

## Report schema

`--format json` prints a `widthhunt/report@1` object:

- `verdict`: `pass`, `fail` or `inconclusive`, with `verdictReason`.
- `environment`: browser and version, Node version, platform.
- `coverage.measured` and `coverage.unverified`: which widths were and were not measured, per locale and panel.
- `intervals[]`: `locale`, `panelWidth`, `severity` (`blocked` or `visual`), `fromWidth`, `toWidth`,
  `containerFrom`, `containerTo`, `measuredWidths`, `exactBounds`, `unmeasuredInside`, `issueKinds`,
  `firstFailure` (width, issues, screenshot, reproTest), `neighbours` (the pixel before and after),
  `otherLocales` (status of the other languages at the same widths).
- `measurements[]`: every measurement, with viewport width, layout width, container width, status and issues.

The schema name changes when a field changes meaning or is removed. New optional fields may be added
within `@1`.
