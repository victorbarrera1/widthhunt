# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-12-15

### Added
- `widthhunt scan`: sweep viewport widths in exact (every pixel) or sample mode, per locale and side panel width, in headless Chromium through Playwright.
- Functional checks with a Playwright trial click (covered, outside the viewport, not visible) kept apart from visual problems (clipped control, clipped label, horizontal page overflow).
- Decorative layers with `pointer-events: none` reported as information, not as blocks.
- Refinement between samples of different status, neighbour pixel checks and `exactBounds` per interval.
- Declared coverage: widths not measured in sample mode are listed in the report.
- Annotated screenshot and a minimal Playwright repro test for the first failing width of each interval.
- Human report and versioned JSON report (`widthhunt/report@1`), documented exit codes.
- `widthhunt plan` and `widthhunt doctor`.
- MCP server over stdio (`widthhunt-mcp`) with the `scan_layout` tool.
- Synthetic example page with designed failure bands, fixed variant and panel example.
- Client configurations for Claude Code, OpenAI Codex, Cursor and Google Antigravity.
- Unit, integration, browser acceptance and MCP stdio tests; demo script; CI workflow.
