import { expect, it } from "vitest";
import { terrainTicks, terrainTrend } from "./terrain-data";

const points = (days: number[], values: number[]) => days.map((day, i) => ({
  id: String(i), timestamp: day * 86_400_000, label: "", detail: "", value: values[i], recorded: 1
}));

it("weights measured scores by date and reports their effective sample size", () => {
  const rows = points([-400, -30, 0, 0, 0, 30], [1000, 30, 10, 10, 10, 30]);
  const trend = terrainTrend(rows);
  const half = Math.exp(-.5);
  expect(trend[2].value).toBeCloseTo((30 + 60 * half) / (3 + 2 * half));
  expect(trend[2].effectiveN).toBeCloseTo((3 + 2 * half) ** 2 / (3 + 2 * half ** 2));
  expect(trend[0]).toEqual({ value: null, effectiveN: 1 });
});

it("suppresses the trend below three effective observations and excludes unknown results", () => {
  const rows = points([-60, 0, 60], [5, 10, 15]);
  const mid = terrainTrend(rows)[1];
  expect(mid.effectiveN).toBeLessThan(3);
  expect(mid.value).toBeNull();
  expect(terrainTrend([{ ...rows[0], recorded: 0 }])).toEqual([{ value: null, effectiveN: 0 }]);
  expect(terrainTrend([{ ...rows[0], timestamp: NaN }])).toEqual([{ value: null, effectiveN: 0 }]);
  expect(terrainTrend(points([0, 0, 0], [5, 10, 15]))[1]).toEqual({ value: 10, effectiveN: 3 });
  expect(terrainTrend([])).toEqual([]);
});

it("places quiet round ticks only within the plotted range", () => {
  expect(terrainTicks(2.1, 21)).toEqual([5, 10, 15, 20]);
});
