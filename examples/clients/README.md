# MCP client configurations

Each folder holds the file that the client reads, at the path where the client expects it.
Copy the hidden file or folder into the root of the project you want to scan.

| Client | File to copy | Format checked against (2026-12-15) |
| --- | --- | --- |
| Claude Code | `claude-code/.mcp.json` → `<project>/.mcp.json` | [code.claude.com/docs/en/mcp](https://code.claude.com/docs/en/mcp) |
| OpenAI Codex | `codex/.codex/config.toml` → `<project>/.codex/config.toml` (trusted projects) or `~/.codex/config.toml` | [Codex MCP docs](https://learn.chatgpt.com/docs/extend/mcp.md?surface=cli) |
| Cursor | `cursor/.cursor/mcp.json` → `<project>/.cursor/mcp.json` | Cursor's docs page redirected elsewhere when fetched; format taken from the `mcpServers` layout Cursor has used since 2025 and not re-read today |
| Google Antigravity | `antigravity/.agents/mcp_config.json` → `<workspace>/.agents/mcp_config.json` | [antigravity.google/docs/mcp](https://antigravity.google/docs/mcp?tab=cli) |

All four start the same command, `widthhunt-mcp`, which exists once WidthHunt is installed:

```bash
git clone https://github.com/victorbarrera1/widthhunt.git
cd widthhunt
npm ci && npm run build
npm install -g .              # puts widthhunt and widthhunt-mcp on PATH
npx playwright install chromium
```

If you prefer not to install globally, replace `"command": "widthhunt-mcp"` with
`"command": "node"` and `"args": ["/absolute/path/to/widthhunt/dist/mcp.js"]`.

The server resolves `configPath` against the directory it was started in. Clients usually start it
in the project root; pass an absolute path when in doubt.

## Example prompt

> Use the widthhunt scan_layout tool with configPath examples/header.json, min 700, max 715,
> locales en and es. Which widths block the Save button, and in which language?

## Verification status

A client counts as verified only when the client itself was run, listed the tool and called it.
The protocol test (`npm run test:mcp`) proves the server speaks MCP over stdio; it does not prove
any client works.

| Client | Version | System | Tool listed | Call result | Evidence | Status |
| --- | --- | --- | --- | --- | --- | --- |
| Claude Code | not run | — | — | — | — | pending |
| OpenAI Codex | not run | — | — | — | — | pending |
| Cursor | not run | — | — | — | — | pending |
| Google Antigravity | not run | — | — | — | — | pending |

None of the four clients is available in the build environment, so all four are pending.
To verify one, follow the steps above, run the example prompt, and add a row with the client
version, operating system, a screenshot or log of the tool list and of the call result.
