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

  it("keeps dense, irregularly spaced peaks and plateaus within the recorded values", () => {
    const values = [0, 12, 25, 26, 26, -8, 5, -1, 2];
    const positions = [0, 1, 2, 102, 104, 104, 121, 122, 470];
    const curve = monotoneCurve(values, positions);
    expect(curve.path(x => x, y => y).split("C")[3]).toMatch(/ 102,26$/);
    for (const [index, value] of values.entries()) {
      expect(curve.valueAt(index)).toBe(value);
      const next = values[index + 1];
      if (next === undefined) continue;
      let prior = value;
      for (let step = 1; step <= 100; step++) {
        const reading = curve.valueAt(index + step / 100);
        expect(reading).toBeGreaterThanOrEqual(Math.min(value, next) - 1e-10);
        expect(reading).toBeLessThanOrEqual(Math.max(value, next) + 1e-10);
        expect((reading - prior) * Math.sign(next - value)).toBeGreaterThanOrEqual(-1e-10);
        prior = reading;
      }
    }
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
