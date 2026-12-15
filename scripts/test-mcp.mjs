#!/usr/bin/env node
// End-to-end MCP check over stdio: start dist/mcp.js as a real client would, initialise,
// list tools and call scan_layout on the demo page.
// Exit 0: protocol and scan both passed. Exit 1: something was wrong.
// Exit 3: the protocol steps passed but Chromium is missing, so the scan could not run.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const say = (s) => process.stdout.write(`${s}\n`);
const fail = (s) => {
  say(`FAIL ${s}`);
  process.exitCode = 1;
};

const transport = new StdioClientTransport({ command: process.execPath, args: [path.join(root, "dist", "mcp.js")], cwd: root, stderr: "pipe" });
let serverLog = "";
transport.stderr?.on("data", (d) => (serverLog += d));
const client = new Client({ name: "widthhunt-test-mcp", version: "0.0.0" });

try {
  await client.connect(transport);
  const info = client.getServerVersion();
  say(`ok   initialize: ${info?.name} ${info?.version}`);
  const { tools } = await client.listTools();
  if (!tools.some((t) => t.name === "scan_layout")) fail(`tools/list has no scan_layout (${tools.map((t) => t.name).join(", ")})`);
  else say(`ok   tools/list: ${tools.map((t) => t.name).join(", ")}`);

  const res = await client.callTool({
    name: "scan_layout",
    arguments: { configPath: "examples/header.json", mode: "exact", min: 700, max: 715, locales: ["en", "es"], outDir: "widthhunt-out/mcp" },
  });
  const text = res.content?.[0]?.text ?? "";
  if (res.isError && text.startsWith("browser unavailable")) {
    say(`ok   tools/call answered with a tool error, as designed when Chromium is missing`);
    say(`SKIP scan not verified: ${text.split("\n")[0]}`);
    process.exitCode = 3;
  } else if (res.isError) {
    fail(`tools/call returned an error: ${text}`);
  } else {
    const report = res.structuredContent;
    const blocked = report.intervals.filter((i) => i.severity === "blocked").map((i) => `${i.locale}:${i.fromWidth}-${i.toWidth}`);
    if (JSON.stringify(blocked) !== JSON.stringify(["es:703-710"])) fail(`unexpected blocked intervals: ${blocked.join(", ") || "none"}`);
    else say(`ok   tools/call scan_layout: es 703-710 blocked, English passes at the same widths (${report.coverage.measuredCount} widths measured)`);
  }
} catch (err) {
  fail(`${err?.message ?? err}\n${serverLog}`);
} finally {
  await client.close().catch(() => {});
}
if (!serverLog.includes("ready on stdio")) fail("server did not log its start to stderr");
