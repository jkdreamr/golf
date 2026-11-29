/** Interval helpers shared by the progressive stats engine. All intervals are 95 %. */

export const Z95 = 1.959963984540054;

export interface Interval { low: number; high: number }

/** Sample-size state shown next to every estimate. */
export type SampleState = "none" | "early" | "usable";

export interface RateEstimate {
  hits: number;
  n: number;
  rate: number | null;
  interval: Interval | null;
  sample: SampleState;
}

export interface MeanEstimate {
  n: number;
  mean: number | null;
  sd: number | null;
  interval: Interval | null;
  sample: SampleState;
}

export function sampleState(n: number, usableAt: number): SampleState {
  return n <= 0 ? "none" : n < usableAt ? "early" : "usable";
}

/** Wilson score interval for a binomial proportion. Well behaved at 0 %, 100 % and small n. */
export function wilson(hits: number, n: number, z = Z95): Interval | null {
  if (!Number.isFinite(hits) || !Number.isFinite(n) || n <= 0 || hits < 0 || hits > n) return null;
  const p = hits / n;
  const z2 = z * z;
  const denominator = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denominator;
  const half = (z / denominator) * Math.sqrt(p * (1 - p) / n + z2 / (4 * n * n));
  return { low: Math.max(0, center - half), high: Math.min(1, center + half) };
}

export function rateEstimate(hits: number, n: number, usableAt: number): RateEstimate {
  return { hits, n, rate: n > 0 ? hits / n : null, interval: wilson(hits, n), sample: sampleState(n, usableAt) };
}

/** Two-sided 97.5 % Student t quantiles for df 1–30; normal beyond. */
const T975 = [12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145, 2.131,
  2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074, 2.069, 2.064, 2.06, 2.056, 2.052, 2.048, 2.045, 2.042];

export function tQuantile975(df: number): number {
  return df < 1 ? Number.NaN : df <= 30 ? T975[Math.floor(df) - 1] : Z95;
}

export function mean(values: readonly number[]): number | null {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

/** Sample standard deviation (n − 1). */
export function sampleSd(values: readonly number[]): number | null {
  const m = mean(values);
  if (m === null || values.length < 2) return null;
  return Math.sqrt(values.reduce((sum, value) => sum + (value - m) ** 2, 0) / (values.length - 1));
}

/** Mean with a Student-t interval. Needs at least two values for an interval. */
export function meanEstimate(values: readonly number[], usableAt: number, scale = 1): MeanEstimate {
  const n = values.length;
  const m = mean(values);
  const sd = sampleSd(values);
  const half = sd === null ? null : tQuantile975(n - 1) * sd / Math.sqrt(n);
  return {
    n,
    mean: m === null ? null : m * scale,
    sd: sd === null ? null : sd * scale,
    interval: m === null || half === null ? null : { low: (m - half) * scale, high: (m + half) * scale },
    sample: sampleState(n, usableAt)
  };
}

/** Welch difference of means (a − b) with a normal-approximation interval. */
export function meanDifference(a: readonly number[], b: readonly number[], scale = 1): { difference: number | null; interval: Interval | null } {
  const ma = mean(a), mb = mean(b), sa = sampleSd(a), sb = sampleSd(b);
  if (ma === null || mb === null) return { difference: null, interval: null };
  const difference = (ma - mb) * scale;
  if (sa === null || sb === null) return { difference, interval: null };
  const se = Math.sqrt(sa * sa / a.length + sb * sb / b.length) * scale;
  const df = se === 0 ? a.length + b.length - 2 : welchDf(sa, a.length, sb, b.length);
  const half = tQuantile975(Math.max(1, Math.floor(df))) * se;
  return { difference, interval: { low: difference - half, high: difference + half } };
}

function welchDf(sa: number, na: number, sb: number, nb: number): number {
  const va = sa * sa / na, vb = sb * sb / nb;
  return (va + vb) ** 2 / (va * va / (na - 1) + vb * vb / (nb - 1));
}

/** Newcombe (Wilson hybrid) interval for a difference of two proportions (a − b). */
export function rateDifference(hitsA: number, nA: number, hitsB: number, nB: number): { difference: number | null; interval: Interval | null } {
  const a = wilson(hitsA, nA), b = wilson(hitsB, nB);
  if (!a || !b) return { difference: null, interval: null };
  const pa = hitsA / nA, pb = hitsB / nB, difference = pa - pb;
  return {
    difference,
    interval: {
      low: difference - Math.sqrt((pa - a.low) ** 2 + (b.high - pb) ** 2),
      high: difference + Math.sqrt((a.high - pa) ** 2 + (pb - b.low) ** 2)
    }
  };
}

/** Linear-interpolated quantile of an already sorted array (type 7, matches spreadsheets). */
export function quantile(sorted: readonly number[], percentile: number): number | null {
  if (!sorted.length) return null;
  const index = (sorted.length - 1) * percentile;
  const lower = Math.floor(index);
  return sorted[lower] + (sorted[Math.ceil(index)] - sorted[lower]) * (index - lower);
}
