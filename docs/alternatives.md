# Alternatives and what WidthHunt adds

Research done on 2026-12-15 by reading each project's README or documentation. Features listed
are what those pages say; none of these tools was run side by side with WidthHunt.

| Tool | What it does well | What it does not do for this problem |
| --- | --- | --- |
| Refract (CLI, MCP server and library, MIT) | Checks overflow, clipped content and tap target size at a few preset viewports (mobile, tablet, desktop). | Fixed viewports, no sweep between them; no check that the click reaches the control; RTL is its only i18n check. |
| Layout Inspector MCP (Python, Playwright, MIT) | Lets an agent read element boxes, overlaps (`getBoundingClientRect`) and occlusion (`elementFromPoint`) at a viewport chosen per call. | One viewport per call, no sweep; no language dimension; MCP only, no CLI for CI. |
| [mcp-web-inspector](https://github.com/antonzherdev/mcp-web-inspector) | Visibility and layout inspection tools for agents. | Inspects the current page; does not search for the widths where something breaks. |
| [rlint](https://github.com/yail259/rlint) | Lints responsive layouts for overflow across widths. | Visual overflow only; does not separate a cut label from a control that can no longer be clicked. |
| [responsive-overflow-tests](https://github.com/CyberPunkCodes/responsive-overflow-tests) | Playwright tests that fail on horizontal overflow at a list of widths. | A fixed width list; no click check, no locale or side panel dimension. |
| [agnt responsive audit](https://standardbeagle.github.io/agnt/guides/responsive-design-testing-ai) | Responsive audits driven from an AI coding agent. | Breakpoint-oriented; no pixel-level band search with neighbour checks. |
| ReDeCheck (research tool, Walsh et al., 2017) | Detects responsive layout failures between breakpoints by comparing layout graphs. | Java research prototype; reports layout changes, not whether a control still works. |

The problem that motivated WidthHunt is the kind reported in t3code issue 24113: a button that
works at every common width and fails in a band a few pixels wide, often only in one language,
often only with a side panel open.

## What WidthHunt adds

1. **Three dimensions at once:** viewport width, side panel width and language, so a band that
   only exists for "Guardar cambios" with the panel open is found.
2. **Functional versus visual:** a real Playwright trial click checks that the control receives the
   event. A cut-off label is reported as visual; a control covered by another element is blocked.
3. **Decorative layers are not failures:** an overlay with `pointer-events: none` is reported as
   information, because the click still reaches the control.
4. **Pixel-exact edges:** exact mode measures every pixel; every interval is checked against the
   pixel before and after it.
5. **Honest sampling:** sample mode lists every width it did not measure, instead of implying the
   page passed there.
6. **Something to hand to a developer:** an annotated screenshot and a minimal Playwright test for
   the first failing width of each interval.
7. **Same engine for people, CI and agents:** CLI with versioned JSON and exit codes, and an MCP
   tool, `scan_layout`, for Claude Code, Codex, Cursor and Antigravity.

## Where the others are a better fit

- To check a whole page for many kinds of layout problems at a few standard devices, Refract covers
  more checks than WidthHunt, which follows one control at a time.
- For an agent exploring a page interactively, an inspector MCP is more flexible than a scan.
