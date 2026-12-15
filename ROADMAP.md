# Roadmap

## 0.1.0 (this release)
- Exact and sample sweeps over viewport width, side panel width and locale.
- Functional (trial click) versus visual (clipping, overflow) classification.
- Interval grouping, neighbour checks, annotated screenshots, Playwright repro tests.
- CLI with versioned JSON, MCP server with `scan_layout`.

## Next
- Verify the four MCP clients (Claude Code, Codex, Cursor, Antigravity) and record the evidence.
- Several controls per scan, with one report.
- Height as a fourth dimension (for controls pushed below the fold).
- Binary search between samples as an alternative to refining every pixel.
- Scan pages that need sign-in by reusing a Playwright storage state file.
- RTL locales and font fallbacks (for example, a font that fails to load).
- Firefox and WebKit probes through Playwright.
- A GitHub Action wrapper that comments the failing intervals on a pull request.
