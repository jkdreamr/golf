import type { PracticeSession, Round } from "../domain/types";
import { playedHoles, practiceFacts, roundFacts, type HoleFact } from "./facts";
import { measure, outcome, type EvidenceRef, type EvidenceSample, type Measure, type Sufficiency } from "./types";

export const DISTANCE_BUCKETS = [
  { minFeet: 0, maxFeet: 3, label: "0–3 ft" },
  { minFeet: 3, maxFeet: 6, label: "Over 3–6 ft" },
  { minFeet: 6, maxFeet: 10, label: "Over 6–10 ft" },
  { minFeet: 10, maxFeet: 15, label: "Over 10–15 ft" },
  { minFeet: 15, maxFeet: 20, label: "Over 15–20 ft" },
  { minFeet: 20, maxFeet: 30, label: "Over 20–30 ft" },
  { minFeet: 30, maxFeet: null, label: "Over 30 ft" }
] as const;

export interface PuttingBucket extends Measure {
  minFeet: number;
  maxFeet: number | null;
  label: string;
  makes: number;
}

export interface PuttingModel extends EvidenceSample {
  method: "weighted isotonic";
  unit: "probability";
  points: PuttingBucket[];
}

export interface PuttingProfile extends EvidenceSample {
  source: "practice" | "course";
  buckets: PuttingBucket[];
  model: PuttingModel | null;
  sufficiency: Sufficiency;
}

interface Attempt {
  distance: number;
  made: boolean | null;
  evidence: EvidenceRef;
}

function fitMonotonic(buckets: PuttingBucket[]): PuttingBucket[] {
  const blocks: { first: number; last: number; makes: number; n: number }[] = [];
  const observed = buckets.filter((bucket) => bucket.n > 0);
  for (const [i, { makes, n }] of observed.entries()) {
    blocks.push({ first: i, last: i, makes, n });
    while (blocks.length > 1) {
      const right = blocks[blocks.length - 1];
      const left = blocks[blocks.length - 2];
      if (left.makes / left.n >= right.makes / right.n) break;
      blocks.splice(-2, 2, { first: left.first, last: right.last, makes: left.makes + right.makes, n: left.n + right.n });
    }
  }
  return blocks.flatMap(({ first, last, makes, n }) => {
    const pooled = observed.slice(first, last + 1);
    const sample = pooled.flatMap(({ evidence }) => evidence);
    const eligible = pooled.reduce((sum, bucket) => sum + bucket.eligible, 0);
    return pooled.map((bucket) => ({ ...bucket, value: makes / n, makes, n, eligible, evidence: sample }));
  });
}

function profile(source: PuttingProfile["source"], attempts: Attempt[]): PuttingProfile {
  const provenance = source === "practice" ? "practice" : "hole-record";
  const observed = (entries: Attempt[], comparability: string) =>
    measure(entries.map(({ made, evidence }) => outcome(made === null ? null : Number(made), evidence, provenance)), "probability", comparability);
  const comparability = source === "practice" ? "Putting ladder makes by starting distance" : "On-course one-putts by first-putt distance";
  const { value: _, unit: _unit, ...sample } = observed(attempts, comparability);
  const buckets = DISTANCE_BUCKETS.map((bucket, i): PuttingBucket => {
    const entries = attempts.filter(({ distance }) => (i === 0 || distance > bucket.minFeet) && (bucket.maxFeet === null || distance <= bucket.maxFeet));
    return { ...bucket, ...observed(entries, `${comparability} · ${bucket.label}`), makes: entries.filter(({ made }) => made === true).length };
  });
  const sufficientlySampledBuckets = buckets.filter(({ n }) => n >= 8).length;
  const sufficient = sample.n >= 40 && sufficientlySampledBuckets >= 3;
  const sufficiency = {
    sufficient, required: 40, observed: sample.n,
    reason: sufficient
      ? `${sample.n} recorded outcomes across ${sufficientlySampledBuckets} buckets with at least 8 each`
      : `Needs 40 recorded outcomes and at least 8 outcomes in each of 3 distance buckets (${sample.n} outcomes, ${sufficientlySampledBuckets} qualifying buckets)`
  };
  return {
    ...sample, source, buckets, sufficiency,
    model: sufficient ? { ...sample, unit: "probability", method: "weighted isotonic", points: fitMonotonic(buckets) } : null
  };
}

export function puttingProfiles(rounds: readonly Round[], sessions: readonly PracticeSession[]): { course: PuttingProfile; practice: PuttingProfile } {
  const course = playedHoles(roundFacts(rounds)).flatMap(({ firstPuttFeet, putts, evidence }) =>
    firstPuttFeet === null || putts === 0 ? [] : [{ distance: firstPuttFeet, made: putts === null ? null : putts === 1, evidence }]
  );
  const practice = practiceFacts(sessions).putting.flatMap(({ drillKind, distanceFeet, made, evidence, snapshotSource }) =>
    drillKind !== "putting-ladder" || distanceFeet === null || snapshotSource === "legacy-inferred" ? [] : [{ distance: distanceFeet, made, evidence }]
  );
  return { course: profile("course", course), practice: profile("practice", practice) };
}

export function threePuttOutcome({ putts }: HoleFact): number | null {
  return putts === null ? null : Number(putts >= 3);
}

export function threePuttRate(rounds: readonly Round[]): { rate: Measure; per18: Measure } {
  const holes = playedHoles(roundFacts(rounds));
  const rate = measure(holes.map((hole) => outcome(threePuttOutcome(hole), hole.evidence, "hole-record")), "proportion", "Three-putts per recorded hole; hole records only");
  return {
    rate,
    per18: {
      ...rate, value: rate.value === null ? null : 18 * rate.value,
      unit: "three-putts per 18 holes", comparability: "Three-putts per recorded hole × 18; hole records only"
    }
  };
}
