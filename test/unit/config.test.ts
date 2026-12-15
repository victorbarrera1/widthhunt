import path from "node:path";
import { describe, expect, it } from "vitest";
import { applyOverrides, ConfigError, controlNameFor, parseConfig } from "../../src/config.js";
import { baseConfig } from "../helpers/fixture-model.js";

describe("parseConfig", () => {
  it("fills defaults and resolves the target file against the config folder", () => {
    const c = parseConfig({ target: { file: "page.html" }, control: { role: "button", name: "Save" }, widths: { min: 320, max: 400 } }, "/tmp/project");
    expect(c.target.file).toBe(path.resolve("/tmp/project/page.html"));
    expect(c).toMatchObject({ locales: ["en"], panelWidths: [0], height: 720, mode: "sample", refine: true, clickTimeoutMs: 400, widths: { step: 16 } });
    expect(c.wait).toEqual({ fonts: true, settleMs: 0 });
  });

  it("accepts the demo config", () => {
    const c = parseConfig(baseConfig, "/x");
    expect(controlNameFor(c, "es")).toBe("Guardar cambios");
    expect(controlNameFor(c, "en")).toBe("Save");
  });

  it("lists every problem in one error", () => {
    expect(() => parseConfig({ target: {}, control: { role: "" }, widths: { min: 500, max: 400 }, extra: 1 })).toThrowError(ConfigError);
    try {
      parseConfig({ target: {}, control: { role: "" }, widths: { min: 500, max: 400 } });
    } catch (err) {
      const msg = (err as Error).message;
      expect(msg).toContain("target");
      expect(msg).toContain("control");
    }
  });

  it("requires a name for every locale", () => {
    expect(() => parseConfig({ ...baseConfig, locales: ["en", "es", "pt"] })).toThrowError(/no accessible name for locale\(s\) pt/);
  });

  it("requires a panel binding when a panel width is set", () => {
    const { panelBinding: _drop, ...rest } = baseConfig;
    expect(() => parseConfig({ ...rest, panelWidths: [0, 240] })).toThrowError(/panelBinding/);
  });

  it("refuses an exact scan that is too large", () => {
    expect(() => parseConfig({ ...baseConfig, widths: { min: 320, max: 1920 }, mode: "exact" })).toThrowError(/exact mode would measure/);
  });

  it("refuses widths that are not whole pixels and bad locales", () => {
    expect(() => parseConfig({ ...baseConfig, widths: { min: 360.5, max: 720 } })).toThrowError(ConfigError);
    expect(() => parseConfig({ ...baseConfig, locales: ["en us"] })).toThrowError(/BCP 47/);
  });

  it("needs exactly one of url or file", () => {
    expect(() => parseConfig({ ...baseConfig, target: { url: "http://127.0.0.1:3000/", file: "a.html" } })).toThrowError(/exactly one of url or file/);
  });
});

describe("applyOverrides", () => {
  it("overrides without touching the original", () => {
    const out = applyOverrides(baseConfig, { mode: "sample", min: 700, max: 715, locales: ["es"], panelWidths: [0, 240], refine: false }) as typeof baseConfig & { refine: boolean };
    expect(out.widths).toMatchObject({ min: 700, max: 715, step: 24 });
    expect(out).toMatchObject({ mode: "sample", locales: ["es"], panelWidths: [0, 240], refine: false });
    expect(baseConfig.widths.min).toBe(360);
  });
});
