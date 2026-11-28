import { describe, expect, it } from "vitest";
import { monotoneCurve, trendDirection } from "./chart-curve";

describe("monotoneCurve", () => {
  it("hits every recorded reading and does not overshoot between readings", () => {
    const values = [0, 1, 40, 0, 0, -8, -2];
    const curve = monotoneCurve(values);
    for (const [index, value] of values.entries()) {
      expect(curve.valueAt(index)).toBe(value);
      const next = values[index + 1];
      if (next === undefined) continue;
      for (let step = 1; step < 10; step++) {
        const reading = curve.valueAt(index + step / 10);
        expect(reading).toBeGreaterThanOrEqual(Math.min(value, next) - 1e-10);
        expect(reading).toBeLessThanOrEqual(Math.max(value, next) + 1e-10);
      }
    }
  });

  it("keeps sparse samples closer to straight segments than denser samples", () => {
    const sparse = monotoneCurve([0, 10, 0]);
    const dense = monotoneCurve([0, 10, 0, 0, 0, 0, 0, 0]);
    expect(sparse.valueAt(.5)).toBeGreaterThanOrEqual(5);
    expect(sparse.valueAt(.5)).toBeLessThan(dense.valueAt(.5));
  });
});

describe("trendDirection", () => {
  it("reverses semantic direction for metrics where lower is better", () => {
    expect(trendDirection(4, 3, true)).toBe("better");
    expect(trendDirection(4, 3, false)).toBe("worse");
    expect(trendDirection(3, 4, true)).toBe("worse");
    expect(trendDirection(3, 4, false)).toBe("better");
    expect(trendDirection(4, 4, true)).toBeUndefined();
    expect(trendDirection(4, 3)).toBeUndefined();
  });
});
