import { describe, expect, it } from "vitest";
import { gaps, planWidths, runs } from "../../src/plan.js";

describe("planWidths", () => {
  it("exact mode lists every pixel", () => {
    expect(planWidths({ min: 375, max: 381 }, "exact")).toEqual([375, 376, 377, 378, 379, 380, 381]);
  });
  it("sample mode always includes both ends", () => {
    expect(planWidths({ min: 360, max: 400, step: 16 }, "sample")).toEqual([360, 376, 392, 400]);
  });
  it("sample mode with a step that lands on max does not duplicate it", () => {
    expect(planWidths({ min: 100, max: 120, step: 10 }, "sample")).toEqual([100, 110, 120]);
  });
});

describe("gaps", () => {
  it("returns the widths that were not measured", () => {
    expect(gaps({ min: 360, max: 400 }, [360, 376, 392, 400])).toEqual([
      { from: 361, to: 375 },
      { from: 377, to: 391 },
      { from: 393, to: 399 },
    ]);
  });
  it("ignores measurements outside the range and reports nothing when complete", () => {
    expect(gaps({ min: 1, max: 3 }, [0, 1, 2, 3, 4])).toEqual([]);
  });
});

describe("runs", () => {
  it("groups consecutive widths", () => {
    expect(runs([380, 375, 376, 377, 381, 379, 703])).toEqual([
      { from: 375, to: 377 },
      { from: 379, to: 381 },
      { from: 703, to: 703 },
    ]);
  });
});
