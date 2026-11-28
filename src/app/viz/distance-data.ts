import { percentiles } from "./instrument-data";

type Band = NonNullable<ReturnType<typeof percentiles>>;

export function carryDensity(values: readonly number[], band: Band) {
  if (values.length < 5) return [];
  const n = values.length;
  const mean = values.reduce((sum, value) => sum + value, 0) / n;
  const deviation = Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (n - 1));
  const robustSpread = (band.p75 - band.p25) / 1.34;
  const bandwidth = .9 * (robustSpread > 0 ? Math.min(deviation, robustSpread) : deviation) * n ** -.2;
  if (!(bandwidth > 0)) return [];
  const start = Math.min(...values) - 3 * bandwidth;
  const end = Math.max(...values) + 3 * bandwidth;
  return Array.from({ length: 97 }, (_, i) => {
    const carry = start + (end - start) * i / 96;
    const density = values.reduce((sum, value) => sum + Math.exp(-.5 * ((carry - value) / bandwidth) ** 2), 0)
      / (n * bandwidth * Math.sqrt(2 * Math.PI));
    return { carry, density };
  });
}

export function carryGap(longer: Band, shorter: Band) {
  const low = Math.max(longer.p25, shorter.p25);
  const high = Math.min(longer.p75, shorter.p75);
  return { yards: longer.median - shorter.median, overlap: high > low ? { low, high } : null };
}

export function yardScale(values: readonly number[], targetTicks: number, tight = false) {
  let low = Math.max(0, Math.min(...values));
  let high = Math.max(...values);
  if (!Number.isFinite(high)) return { x: (_value: number) => 50, ticks: [] };
  if (tight) {
    const pad = high === low ? 1 : (high - low) * .05;
    low = Math.max(0, Math.floor((low - pad) / 10) * 10);
    high = Math.ceil((high + pad) / 10) * 10;
  } else if (high - low < 10) { low = Math.max(0, low - 5); high += 5; }
  const raw = (high - low) / targetTicks;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5, 10].find((factor) => factor * power >= raw) ?? 10) * power;
  const start = tight ? low : Math.floor(low / step) * step, end = tight ? high : Math.ceil(high / step) * step;
  const ticks = Array.from({ length: Math.floor((end - start) / step) + 1 }, (_, i) => start + i * step);
  if (ticks.at(-1) !== end) {
    if (end - ticks.at(-1)! < step * .55 && ticks.length > 1) ticks.pop();
    ticks.push(end);
  }
  return {
    x: (value: number) => 3 + 94 * (value - start) / (end - start),
    ticks
  };
}
