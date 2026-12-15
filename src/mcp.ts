#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./mcp-server.js";
import { VERSION } from "./version.js";

// stdout belongs to the MCP protocol; every log line goes to stderr.
async function start(): Promise<void> {
  const server = createServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write(`widthhunt-mcp ${VERSION} ready on stdio\n`);
  const shutdown = () => {
    void server.close().finally(() => process.exit(0));
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

start().catch((err) => {
  process.stderr.write(`widthhunt-mcp: ${(err as Error).stack ?? String(err)}\n`);
  process.exit(1);
});
