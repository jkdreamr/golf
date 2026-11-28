import type { ChartDatum } from "../ui/chart";

export const terrainBandwidthDays = 30;
const sigma = terrainBandwidthDays * 86_400_000;
export const terrainSupportSpan = 6 * sigma;

export function terrainTrend(points: readonly ChartDatum[]) {
  const observations = points.filter(({ recorded, value, timestamp }) =>
    recorded > 0 && Number.isFinite(value) && Number.isFinite(timestamp));
  return points.map(({ timestamp }) => {
    let total = 0, weight = 0, squaredWeight = 0;
    for (const point of observations) {
      const offset = (point.timestamp - timestamp) / sigma;
      if (!(Math.abs(offset) <= 3)) continue;
      const w = Math.exp(-.5 * offset ** 2);
      total += point.value * w;
      weight += w;
      squaredWeight += w * w;
    }
    const effectiveN = squaredWeight ? weight * weight / squaredWeight : 0;
    return { value: effectiveN >= 3 ? total / weight : null, effectiveN };
  });
}

export function terrainTicks(low: number, high: number) {
  const size = (high - low) / 6;
  const power = 10 ** Math.floor(Math.log10(size));
  const step = ([1, 2, 2.5, 5, 10].find((i) => i * power >= size) ?? 10) * power;
  return Array.from({ length: Math.max(0, Math.floor(high / step) - Math.ceil(low / step) + 1) },
    (_, i) => (Math.ceil(low / step) + i) * step);
}
