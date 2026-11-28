import { describe, expect, it } from "vitest";
import { carryDensity, carryGap, yardScale } from "./distance-data";
import { percentiles } from "./instrument-data";

describe("Carry distributions", () => {
  it("estimates a symmetric density for symmetric recorded shots", () => {
    const shots = [145, 148, 150, 152, 155];
    const points = carryDensity(shots, percentiles(shots)!);
    expect(points[48].carry).toBeCloseTo(150);
    expect(points[48].density).toBeGreaterThan(points[0].density);
    expect(points[0].density).toBeCloseTo(points.at(-1)!.density);
  });

  it("does not invent density for small or constant samples, or ticks for no data", () => {
    for (const shots of [[150], [150, 150, 150, 150, 150]]) {
      expect(carryDensity(shots, percentiles(shots)!)).toEqual([]);
    }
    expect(yardScale([], 4).ticks).toEqual([]);
    const scale = yardScale([150], 4);
    expect(scale.x(150)).toBeGreaterThan(scale.x(145));
    expect(yardScale([57, 253], 5, true).ticks.filter((_, i, ticks) => i === 0 || i === ticks.length - 1)).toEqual([40, 270]);
    expect(yardScale([19.2, 19.8], 5, true).ticks.at(-1)).toBe(20);
  });

  it("reports only positive middle-half overlap and preserves the median gap", () => {
    const shorter = percentiles([90, 95, 100, 105, 110])!;
    expect(carryGap(percentiles([97, 102, 107, 112, 117])!, shorter)).toEqual({ yards: 7, overlap: { low: 102, high: 105 } });
    expect(carryGap(percentiles([100, 105, 110, 115, 120])!, shorter)).toEqual({ yards: 10, overlap: null });
  });
});
