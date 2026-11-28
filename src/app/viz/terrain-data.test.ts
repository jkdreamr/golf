import { expect, it } from "vitest";
import { terrainTicks, terrainTrend } from "./terrain-data";

const points = (values: number[]) => values.map((value, i) => ({
  id: String(i), timestamp: i, label: "", detail: "", value, recorded: 1
}));

it("smooths scores without extrapolating observations or counting absent results", () => {
  const rows = points([10, 10, 30, 10, 10]);
  const trend = terrainTrend(rows);
  expect(trend[2].count).toBe(5);
  expect(trend[2].value).toBeGreaterThan(10);
  expect(trend[2].value).toBeLessThan(20);
  expect(terrainTrend([{ ...rows[0], recorded: 0 }])).toEqual([{ value: null, count: 0 }]);
  expect(terrainTrend([])).toEqual([]);
});

it("places quiet round ticks only within the plotted range", () => {
  expect(terrainTicks(2.1, 21)).toEqual([5, 10, 15, 20]);
});
