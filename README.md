# WidthHunt

**Find the exact screen widths, side-panel widths and languages where a critical button stops working.**

[Español](README.es.md) · [Configuration](docs/config.md) · [Architecture](docs/architecture.md) · [Alternatives](docs/alternatives.md) · [Roadmap](ROADMAP.md)

![widthhunt demo in the terminal](docs/demo.gif)

A save button that works at 375, 768 and 1280 px can still vanish between 703 and 710 px, only in
Spanish, only when the side panel is open. Breakpoint screenshots miss bands like that.
WidthHunt sweeps every pixel (or samples and refines), in every language and panel width you
give it, clicks the control the way Playwright does, and tells you where it fails, why, and how
to reproduce it.

- **Functional, not only visual:** a Playwright trial click checks the control still receives the event.
  A cut label is reported as visual; a covered or pushed-out button is blocked.
- **Decorative overlays are not failures:** a layer with `pointer-events: none` is reported as information.
- **Pixel-exact intervals:** every interval is checked against the pixel before and after it.
- **Honest sampling:** sample mode lists every width it did not measure.
- **Something to hand over:** an annotated screenshot and a minimal Playwright test per interval.
- **For people, CI and agents:** a CLI with versioned JSON and exit codes, and an MCP tool, `scan_layout`.
- **Local and private:** runs on your machine, serves local files on `127.0.0.1`, sends nothing anywhere.

## Install

Requires Node.js 22.12 or newer. WidthHunt is not on npm yet; install it from the repository:

```bash
git clone https://github.com/victorbarrera1/widthhunt.git
cd widthhunt
npm ci
npm run build
npx playwright install chromium   # the browser WidthHunt drives
npm install -g .                  # optional: puts widthhunt and widthhunt-mcp on PATH
widthhunt doctor                  # checks that Chromium starts
```

## Use

```bash
widthhunt scan --config examples/header.json --mode exact
```

`examples/header.json` points at `examples/site/header.html`, a synthetic header built to fail on
purpose: a promo layer covers the button at 375–381 px, the Spanish label pushes it out at
703–710 px, a label is clipped at 600–612 px, and a decorative sparkle covers it harmlessly at
540–560 px. `examples/header-fixed.json` scans the corrected version.

The report looks like this (excerpt; this text was produced by the project's test suite with a
simulated probe, because Chromium was not available where this release was built; see
[ENTREGA.md](ENTREGA.md)):

```text
WidthHunt 0.1.0 · exact scan · 360-720px · locales en, es · panels 0px

Blocking intervals (3):
  BLOCKED 375-381px (container 375-381px)  locale en  panel 0px  [exact bounds]
    why: click-intercepted (div.promo)
    neighbours: 374px ok, 382px ok
    same widths in es: blocked at all 7 widths
  ...
  BLOCKED 703-710px (container 703-710px)  locale es  panel 0px  [exact bounds]
    why: not-visible
    neighbours: 702px ok, 711px ok
    same widths in en: ok at all 8 widths
    screenshot: widthhunt-out/screenshots/es-p0-blocked-703-710.png
    repro test: widthhunt-out/repro/es-p0-blocked-703-710.spec.ts

Visual-only intervals (2), the control still works:
  VISUAL  600-612px (container 600-612px)  locale en  panel 0px  [exact bounds]
    why: label-clipped, page-overflow-x
  ...

Not counted as blocking: 42 width(s) where a decorative layer with pointer-events: none covers the control and the click still reaches it.

Verdict: FAIL · 3 interval(s) where the control cannot be used.
```

Plan a scan without a browser (real output):

```text
$ widthhunt plan -c examples/header.json --mode sample
sample plan: 16 widths x 2 locale/panel combination(s) = 32 measurements
widths: 360, 384, 408, 432, 456, 480, 504, 528, 552, 576, 600, 624, 648, 672, 696, 720
not verified unless refined: 361-383, 385-407, 409-431, ..., 697-719
```

Useful options: `--format json` (schema `widthhunt/report@1`), `--locales en,es`,
`--panels 0,240`, `--min/--max/--step`, `--fail-on blocked|visual|never`, `--out <dir>`.
Run `widthhunt --help` for all of them.

### Exit codes

| Code | Meaning |
| --- | --- |
| 0 | No interval matched `--fail-on` |
| 1 | At least one interval matched `--fail-on` (default: blocked) |
| 2 | Usage or configuration error |
| 3 | Environment problem: Chromium missing or page unreachable |
| 4 | Inconclusive: the control was never found |
| 5 | Unexpected internal error |

### Scan your own app

```json
{
  "target": { "url": "http://localhost:5173/editor" },
  "control": { "role": "button", "name": { "en": "Save", "es": "Guardar cambios" } },
  "locales": ["en", "es"],
  "panelWidths": [0, 320],
  "panelBinding": { "cssVar": "--sidebar-width" },
  "widths": { "min": 320, "max": 1440, "step": 16 },
  "mode": "sample"
}
```

All fields are described in [docs/config.md](docs/config.md).

## MCP server

`widthhunt-mcp` is an MCP server over stdio with one tool, `scan_layout`. It takes `configPath`
or an inline `config`, plus optional `mode`, `min`, `max`, `step`, `locales`, `panelWidths`,
`refine`, `outDir` and `includeMeasurements`. It returns the human report as text and the JSON
report as structured content. Logs go to stderr.

Ready-made configurations, at the path each client reads:

| Client | File |
| --- | --- |
| Claude Code | [`examples/clients/claude-code/.mcp.json`](examples/clients/claude-code/.mcp.json) → `<project>/.mcp.json` |
| OpenAI Codex | [`examples/clients/codex/.codex/config.toml`](examples/clients/codex/.codex/config.toml) → `<project>/.codex/config.toml` (trusted projects) or `~/.codex/config.toml` |
| Cursor | [`examples/clients/cursor/.cursor/mcp.json`](examples/clients/cursor/.cursor/mcp.json) → `<project>/.cursor/mcp.json` |
| Google Antigravity | [`examples/clients/antigravity/.agents/mcp_config.json`](examples/clients/antigravity/.agents/mcp_config.json) → `<workspace>/.agents/mcp_config.json` |

For example, Claude Code:

```json
{
  "mcpServers": {
    "widthhunt": { "type": "stdio", "command": "widthhunt-mcp", "args": [] }
  }
}
```

Then ask: *"Use scan_layout with configPath examples/header.json, min 700, max 715, locales en and
es. Which widths block the Save button?"*

The protocol is tested end to end over stdio (`npm run test:mcp`). The four clients themselves have
not been tested yet; see [examples/clients/README.md](examples/clients/README.md) for the status.

## Development

```bash
npm ci
npm run build
npm test              # unit and integration tests, no browser needed
npm run test:browser  # acceptance tests in real Chromium
npm run test:mcp      # MCP client over stdio: initialize, list tools, call scan_layout
npm run demo          # broken page fails where designed, fixed page passes
```

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Limitations

- One control per scan. To check several buttons, run several configs.
- Chromium only in 0.1.0. Firefox and WebKit can render the same page differently.
- Exact mode is capped at 2000 measurements per scan; wide ranges need sample mode, which can miss
  bands narrower than its step (they are listed as not verified).
- Pages behind a sign-in are not supported yet.
- The panel width is applied through a query parameter or a CSS variable; an app has to expose one.

## License

MIT, see [LICENSE](LICENSE).
