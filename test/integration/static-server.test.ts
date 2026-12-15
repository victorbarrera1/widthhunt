import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { serveDirectory, type StaticServer } from "../../src/static-server.js";

const site = path.resolve(import.meta.dirname, "../../examples/site");
let server: StaticServer;
beforeAll(async () => {
  server = await serveDirectory(site);
});
afterAll(async () => {
  await server.close();
});

describe("static server", () => {
  it("serves the fixture on a dynamic loopback port", async () => {
    expect(server.origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    const res = await fetch(`${server.origin}/header.html?variant=broken`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    const body = await res.text();
    expect(body).toContain("Guardar cambios");
    expect(body).toContain("@container hdr (min-width: 703px) and (max-width: 710px)");
  });
  it("answers 404 for a missing file and refuses paths outside the folder", async () => {
    expect((await fetch(`${server.origin}/nope.html`)).status).toBe(404);
    // "/%2e%2e/" is normalised by the URL parser before it reaches the server; an encoded slash is not.
    expect((await fetch(`${server.origin}/%2e%2e/header.json`)).status).toBe(404);
    expect((await fetch(`${server.origin}/..%2fheader.json`)).status).toBe(403);
  });
  it("refuses writes", async () => {
    expect((await fetch(`${server.origin}/header.html`, { method: "POST" })).status).toBe(405);
  });
});
