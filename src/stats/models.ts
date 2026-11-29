/**
 * Guarded personal models. A model is only offered when it has enough data and beats
 * a naive baseline out of sample, holding out whole rounds or sessions at a time.
 */

export type Direction = "increasing" | "decreasing";

export interface BucketSpec { label: string; min: number; max: number | null }

export interface Sample { x: number; y: number; group: string }

export interface BucketFit {
  label: string;
  n: number;
  observed: number | null;
  fitted: number;
}

export interface FittedModel {
  method: "shrunk isotonic";
  pooled: number;
  shrinkage: number;
  buckets: BucketFit[];
  predict(x: number): number;
}

export interface ModelGuard {
  minSamples: number;
  minBuckets: number;
  minPerBucket: number;
  minGroups: number;
}

export const DEFAULT_GUARD: ModelGuard = { minSamples: 40, minBuckets: 3, minPerBucket: 8, minGroups: 5 };

export interface Validation {
  status: "insufficient" | "not-better" | "validated";
  reason: string;
  folds: number;
  n: number;
  groups: number;
  loss: "mean absolute error" | "Brier score";
  modelLoss: number | null;
  baselineLoss: number | null;
}

export interface GuardedModel {
  validation: Validation;
  /** Present only when validation.status is "validated". */
  model: FittedModel | null;
}

export function bucketIndex(buckets: readonly BucketSpec[], x: number): number {
  return buckets.findIndex(({ min, max }, i) => (i === 0 ? x >= min : x > min) && (max === null || x <= max));
}

/** Weighted pool-adjacent-violators. Returns one fitted value per input position. */
export function pava(values: readonly number[], weights: readonly number[], direction: Direction): number[] {
  const sign = direction === "increasing" ? 1 : -1;
  const blocks: { sum: number; weight: number; count: number }[] = [];
  values.forEach((value, i) => {
    blocks.push({ sum: sign * value * weights[i], weight: weights[i], count: 1 });
    while (blocks.length > 1) {
      const right = blocks[blocks.length - 1], left = blocks[blocks.length - 2];
      if (left.sum / left.weight <= right.sum / right.weight) break;
      blocks.splice(-2, 2, { sum: left.sum + right.sum, weight: left.weight + right.weight, count: left.count + right.count });
    }
  });
  return blocks.flatMap(({ sum, weight, count }) => Array<number>(count).fill(sign * sum / weight));
}

/**
 * Bucket means shrunk toward the pooled mean with `shrinkage` pseudo-observations,
 * then made monotone with weighted PAVA. Empty buckets take the neighbouring fit.
 */
export function fitShrunkIsotonic(samples: readonly Sample[], buckets: readonly BucketSpec[], direction: Direction, shrinkage = 4): FittedModel | null {
  if (!samples.length) return null;
  const pooled = samples.reduce((sum, { y }) => sum + y, 0) / samples.length;
  const stats = buckets.map(() => ({ sum: 0, n: 0 }));
  for (const { x, y } of samples) {
    const i = bucketIndex(buckets, x);
    if (i >= 0) { stats[i].sum += y; stats[i].n += 1; }
  }
  const observedIdx = stats.flatMap((s, i) => s.n ? [i] : []);
  const shrunk = observedIdx.map((i) => (stats[i].sum + shrinkage * pooled) / (stats[i].n + shrinkage));
  const fitted = pava(shrunk, observedIdx.map((i) => stats[i].n + shrinkage), direction);
  const byBucket = new Map(observedIdx.map((bucket, j) => [bucket, fitted[j]]));
  const fill = buckets.map((_, i) => {
    if (byBucket.has(i)) return byBucket.get(i)!;
    const before = observedIdx.filter((j) => j < i).at(-1), after = observedIdx.find((j) => j > i);
    return before !== undefined ? byBucket.get(before)! : after !== undefined ? byBucket.get(after)! : pooled;
  });
  return {
    method: "shrunk isotonic", pooled, shrinkage,
    buckets: buckets.map(({ label }, i) => ({ label, n: stats[i].n, observed: stats[i].n ? stats[i].sum / stats[i].n : null, fitted: fill[i] })),
    predict: (x) => { const i = bucketIndex(buckets, x); return i >= 0 ? fill[i] : pooled; }
  };
}

function guardReason(samples: readonly Sample[], buckets: readonly BucketSpec[], guard: ModelGuard): string | null {
  const groups = new Set(samples.map(({ group }) => group)).size;
  const counts = buckets.map(() => 0);
  for (const { x } of samples) { const i = bucketIndex(buckets, x); if (i >= 0) counts[i] += 1; }
  const dense = counts.filter((n) => n >= guard.minPerBucket).length;
  if (samples.length < guard.minSamples) return `${samples.length} of ${guard.minSamples} outcomes needed`;
  if (dense < guard.minBuckets) return `${dense} of ${guard.minBuckets} distance ranges have ${guard.minPerBucket}+ outcomes`;
  if (groups < guard.minGroups) return `${groups} of ${guard.minGroups} separate rounds or sessions needed`;
  return null;
}

/**
 * Grouped K-fold cross-validation. Groups (rounds or sessions) are ordered by first appearance
 * and dealt into folds round-robin so a single round never trains and tests the same fold.
 */
export function validateModel(samples: readonly Sample[], buckets: readonly BucketSpec[], direction: Direction, options: { loss: Validation["loss"]; guard?: ModelGuard; folds?: number; shrinkage?: number }): GuardedModel {
  const guard = options.guard ?? DEFAULT_GUARD;
  const groups = [...new Set(samples.map(({ group }) => group))];
  const base = { n: samples.length, groups: groups.length, loss: options.loss };
  const reason = guardReason(samples, buckets, guard);
  if (reason) return { model: null, validation: { ...base, status: "insufficient", reason, folds: 0, modelLoss: null, baselineLoss: null } };
  const folds = Math.min(options.folds ?? 5, groups.length);
  const foldOf = new Map(groups.map((group, i) => [group, i % folds]));
  const lossOf = (prediction: number, actual: number) => options.loss === "Brier score" ? (prediction - actual) ** 2 : Math.abs(prediction - actual);
  let modelLoss = 0, baselineLoss = 0;
  for (let fold = 0; fold < folds; fold++) {
    const train = samples.filter(({ group }) => foldOf.get(group) !== fold);
    const test = samples.filter(({ group }) => foldOf.get(group) === fold);
    const fit = fitShrunkIsotonic(train, buckets, direction, options.shrinkage);
    const pooled = train.reduce((sum, { y }) => sum + y, 0) / train.length;
    for (const { x, y } of test) {
      modelLoss += lossOf(fit ? fit.predict(x) : pooled, y);
      baselineLoss += lossOf(pooled, y);
    }
  }
  modelLoss /= samples.length;
  baselineLoss /= samples.length;
  const better = modelLoss < baselineLoss;
  return {
    model: better ? fitShrunkIsotonic(samples, buckets, direction, options.shrinkage) : null,
    validation: {
      ...base, folds, modelLoss, baselineLoss,
      status: better ? "validated" : "not-better",
      reason: better ? `Beats your overall average out of sample (${folds}-fold, held out by round)` : "Does not beat your overall average out of sample"
    }
  };
}
