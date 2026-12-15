import os from "node:os";
import path from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createServer } from "../../src/mcp-server.js";
import { FixtureModelProbe } from "../helpers/fixture-model.js";

const root = path.resolve(import.meta.dirname, "../..");
let client: Client;
let out: string;
const logs: string[] = [];

beforeAll(async () => {
  out = await mkdtemp(path.join(os.tmpdir(), "widthhunt-mcp-"));
  const server = createServer({ probeFactory: () => new FixtureModelProbe(), cwd: root, log: (m) => logs.push(m) });
  const [a, b] = InMemoryTransport.createLinkedPair();
  await server.connect(a);
  client = new Client({ name: "widthhunt-test", version: "0.0.0" });
  await client.connect(b);
});
afterAll(async () => {
  await client.close();
  await rm(out, { recursive: true, force: true });
});

describe("mcp server (in memory, simulated probe)", () => {
  it("lists scan_layout with its input schema", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name)).toEqual(["scan_layout"]);
    const props = Object.keys((tools[0]!.inputSchema as { properties: Record<string, unknown> }).properties);
    expect(props).toEqual(expect.arrayContaining(["configPath", "config", "mode", "min", "max", "locales", "panelWidths"]));
  });

  it("scans the demo config and returns structured content", async () => {
    const res = await client.callTool({ name: "scan_layout", arguments: { configPath: "examples/header.json", min: 700, max: 715, outDir: out } });
    expect(res.isError).toBeFalsy();
    const report = res.structuredContent as { schema: string; intervals: Array<{ id: string }>; measurements: unknown[] };
    expect(report.schema).toBe("widthhunt/report@1");
    expect(report.intervals.map((i) => i.id)).toEqual(["es-p0-blocked-703-710"]);
    expect(report.measurements).toEqual([]);
    expect((res.content as Array<{ text: string }>)[0]!.text).toContain("BLOCKED 703-710px");
  });

  it("accepts an inline config", async () => {
    const res = await client.callTool({
      name: "scan_layout",
      arguments: {
        config: { target: { file: "examples/site/header.html" }, control: { role: "button", name: "Save" }, widths: { min: 374, max: 382 }, mode: "exact" },
        outDir: out,
        includeMeasurements: true,
      },
    });
    const report = res.structuredContent as { intervals: Array<{ id: string }>; measurements: unknown[] };
    expect(report.intervals.map((i) => i.id)).toEqual(["en-p0-blocked-375-381"]);
    expect(report.measurements.length).toBe(9);
  });

  it("returns a tool error for invalid input instead of crashing", async () => {
    const both = await client.callTool({ name: "scan_layout", arguments: { configPath: "a", config: {} } });
    expect(both.isError).toBe(true);
    const bad = await client.callTool({ name: "scan_layout", arguments: { config: { target: {} } } });
    expect(bad.isError).toBe(true);
    expect((bad.content as Array<{ text: string }>)[0]!.text).toContain("config error");
    const wrongType = await client.callTool({ name: "scan_layout", arguments: { min: "wide" } });
    expect(wrongType.isError).toBe(true);
    expect(logs.some((l) => l.startsWith("config error"))).toBe(true);
  });
});
