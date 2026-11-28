import type { ChartDatum } from "../ui/chart";

export function terrainTrend(points: readonly ChartDatum[]) {
  return points.map((_, index) => {
    let total = 0, weight = 0, count = 0;
    for (let i = Math.max(0, index - 2); i <= Math.min(points.length - 1, index + 2); i++) {
      if (points[i].recorded <= 0) continue;
      const w = Math.exp(-.5 * ((i - index) / 1.25) ** 2);
      total += points[i].value * w;
      weight += w;
      count++;
    }
    return { value: weight ? total / weight : null, count };
  });
}

export function terrainTicks(low: number, high: number) {
  const size = (high - low) / 6;
  const power = 10 ** Math.floor(Math.log10(size));
  const step = ([1, 2, 2.5, 5, 10].find((i) => i * power >= size) ?? 10) * power;
  return Array.from({ length: Math.max(0, Math.floor(high / step) - Math.ceil(low / step) + 1) },
    (_, i) => (Math.ceil(low / step) + i) * step);
}
