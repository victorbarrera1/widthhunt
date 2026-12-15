# Contributing to WidthHunt

Thanks for helping. Issues and pull requests are welcome in English or Spanish.

## Set up

```bash
npm ci
npm run build
npx playwright install chromium
npm test && npm run test:browser && npm run test:mcp && npm run demo
```

`npm test` needs no browser and runs in about a second. The other three need Chromium.

## Branches and commits

- Branch from `develop` as `feature/<topic>`, `fix/<topic>` or `docs/<topic>`.
- One topic per commit: code, its tests, docs and formatting go in separate commits.
- Message format: `type(scope): description`, with `feat`, `fix`, `docs`, `test`, `chore`, `refactor`, `ci`.
- Open the pull request against `develop`. `main` only receives release merges.

## Where things live

| Path | What |
| --- | --- |
| `src/scan.ts` | Planning, refinement, neighbours, intervals |
| `src/classify.ts` | Raw facts to issues and severities |
| `src/probe/` | The browser side: Playwright probe and code that runs inside the page |
| `src/cli.ts`, `src/mcp-server.ts` | The two front ends |
| `examples/site/header.html` | The synthetic page with designed failure bands |
| `test/helpers/fixture-model.ts` | A simulated probe that mirrors those bands |
| `test/browser/` | The same expectations against real Chromium |

If you change a band in `header.html`, change `fixture-model.ts`, the browser tests and the demo
expectations in the same pull request.

## Rules for results

Do not mark something as working unless a test or a recorded run shows it. When a client or
browser could not be tested, say "pending" and why.

## A good first task

Add a `--json-lines` option to `widthhunt scan` that prints one JSON object per measurement while
the scan runs, so long scans show progress in CI. Touch `src/cli.ts` and `src/scan.ts` (the `log`
option already reports each locale and panel), and add a test in `test/integration/cli.test.ts`
using `FixtureModelProbe`.
