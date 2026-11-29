/**
 * Progressive performance profile: every section works from whatever the golfer recorded
 * (score only, standard stats, or detailed measurements) and reports its own denominator,
 * 95 % interval and sample state. Nothing is inferred for unrecorded values.
 */
import type { PracticeSession, Round } from "../domain/types";
import { playedHoles, practiceFacts, roundFacts, type HoleFact, type RoundFact } from "../intelligence/facts";
import { carryDistributions, type CarryDistribution } from "../intelligence/clubs";
import { DISTANCE_BUCKETS } from "../intelligence/putting";
import { validateModel, type BucketSpec, type GuardedModel, type Sample } from "./models";
import { meanDifference, meanEstimate, quantile, rateDifference, rateEstimate, type Interval, type MeanEstimate, type RateEstimate } from "./uncertainty";

export type DataTier = "none" | "score-only" | "standard" | "detailed";

/** Sample sizes at which an estimate is labelled usable rather than early. */
export const USABLE = { holes: 36, rounds: 5, bucket: 8, shots: 10 } as const;

export const APPROACH_BUCKETS: readonly BucketSpec[] = [
  { label: "Up to 75 yd", min: 0, max: 75 },
  { label: "76–100 yd", min: 75, max: 100 },
  { label: "101–125 yd", min: 100, max: 125 },
  { label: "126–150 yd", min: 125, max: 150 },
  { label: "151–175 yd", min: 150, max: 175 },
  { label: "176–200 yd", min: 175, max: 200 },
  { label: "Over 200 yd", min: 200, max: null }
];

export const PUTT_BUCKETS: readonly BucketSpec[] = DISTANCE_BUCKETS.map(({ label, minFeet, maxFeet }) => ({ label, min: minFeet, max: maxFeet }));

export interface Labelled<T> { label: string; value: T }

export interface ScoringProfile {
  /** Score to par per round, scaled to 18 holes; rounds need 9+ scored holes. */
  per18: MeanEstimate;
  byPar: Labelled<MeanEstimate>[];
}

export interface DrivingProfile {
  fairways: RateEstimate;
  misses: Labelled<number>[];
  penaltiesPer18: MeanEstimate;
  penaltyHoles: RateEstimate;
  penaltyTypes: Labelled<number>[];
}

export interface ApproachSplit { label: string; greens: RateEstimate; scoreToPar: MeanEstimate }

export interface ApproachProfile {
  greens: RateEstimate;
  misses: Labelled<number>[];
  byDistance: ApproachSplit[];
  byLie: ApproachSplit[];
  /** Holes with a recorded approach distance out of holes played. */
  distanceCoverage: { recorded: number; eligible: number };
}

export interface ShortGameProfile {
  scrambling: RateEstimate;
  byMiss: Labelled<RateEstimate>[];
}

export interface PuttingSummary {
  per18: MeanEstimate;
  perGreenHit: MeanEstimate;
  onePutts: RateEstimate;
  threePutts: RateEstimate;
  makeByDistance: Labelled<RateEstimate>[];
  expectedByDistance: Labelled<MeanEstimate>[];
  expectedModel: GuardedModel;
  makeModel: GuardedModel;
}

export interface ClubProfile extends CarryDistribution {
  meanInterval: Interval | null;
  iqr: number | null;
  sample: MeanEstimate["sample"];
  totalDistance: ClubTotalDistance | null;
}

export interface ClubTotalDistance extends MeanEstimate {
  unit: "yd";
  median: number;
  iqr: number | null;
  p10: number | null;
  p90: number | null;
  range: { min: number; max: number } | null;
}

export interface WedgeCalibration {
  targetYards: number;
  swing: string | null;
  club: string | null;
  /** Mean carry minus target: positive means long. */
  bias: MeanEstimate;
  meanAbsoluteError: number | null;
  withinFive: RateEstimate;
}

export interface GroupSummary { rounds: number; scoreToPar: MeanEstimate; greens: RateEstimate; puttsPer18: MeanEstimate }

export interface CompetitiveComparison {
  label: "Personal comparison";
  casual: GroupSummary;
  competitive: GroupSummary;
  scoreDifference: ReturnType<typeof meanDifference>;
  greensDifference: ReturnType<typeof rateDifference>;
  puttsDifference: ReturnType<typeof meanDifference>;
  comparable: boolean;
}

export interface PerformanceProfile {
  tier: DataTier;
  rounds: { total: number; holeRecord: number; aggregate: number };
  scoring: ScoringProfile;
  driving: DrivingProfile;
  approach: ApproachProfile;
  shortGame: ShortGameProfile;
  putting: PuttingSummary;
  clubs: ClubProfile[];
  wedges: WedgeCalibration[];
  competitive: CompetitiveComparison;
}

const MISSES = ["left", "right", "short", "long", "other"] as const;

function tally<T extends string>(values: readonly (T | null)[], order: readonly T[] = []): Labelled<number>[] {
  const counts = new Map<T, number>(order.map((key) => [key, 0]));
  for (const value of values) if (value !== null) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].map(([label, value]) => ({ label, value }));
}

function scored(hole: HoleFact): hole is HoleFact & { score: number; par: number } {
  return hole.score !== null && hole.par !== null;
}

/** Score to par scaled to 18 holes, or null when fewer than 9 holes have score and par. */
export function roundScorePer18(fact: RoundFact): number | null {
  if (fact.provenance === "aggregate-round") {
    const { strokes, par, holesPlayed } = fact.aggregate;
    return strokes !== null && par !== null && holesPlayed >= 9 ? (strokes - par) * 18 / holesPlayed : null;
  }
  const holes = fact.holes.filter(scored);
  return holes.length >= 9 ? holes.reduce((sum, { score, par }) => sum + score - par, 0) * 18 / holes.length : null;
}

/** Putts scaled to 18 holes, only when every played hole has putts recorded. */
export function roundPuttsPer18(fact: RoundFact): number | null {
  if (fact.provenance === "aggregate-round") {
    const { putts, holesPlayed } = fact.aggregate;
    return putts !== null && holesPlayed >= 9 ? putts * 18 / holesPlayed : null;
  }
  return fact.holes.length >= 9 && fact.holes.every(({ putts }) => putts !== null)
    ? fact.holes.reduce((sum, { putts }) => sum + putts!, 0) * 18 / fact.holes.length : null;
}

function greensRate(facts: readonly RoundFact[]): RateEstimate {
  let hits = 0, n = 0;
  for (const fact of facts) {
    if (fact.provenance === "aggregate-round") { hits += fact.aggregate.greens?.hits ?? 0; n += fact.aggregate.greens?.recorded ?? 0; continue; }
    for (const { gir } of fact.holes) if (gir !== null) { n += 1; hits += gir ? 1 : 0; }
  }
  return rateEstimate(hits, n, USABLE.holes);
}

function fairwaysRate(facts: readonly RoundFact[]): RateEstimate {
  let hits = 0, n = 0;
  for (const fact of facts) {
    if (fact.provenance === "aggregate-round") { hits += fact.aggregate.fairways?.hits ?? 0; n += fact.aggregate.fairways?.recorded ?? 0; continue; }
    for (const { fairway, par } of fact.holes) if (fairway !== null && par !== 3) { n += 1; hits += fairway === "hit" ? 1 : 0; }
  }
  return rateEstimate(hits, n, USABLE.holes);
}

function split(label: string, holes: readonly HoleFact[]): ApproachSplit {
  const gir = holes.filter(({ gir }) => gir !== null);
  return {
    label,
    greens: rateEstimate(gir.filter(({ gir }) => gir).length, gir.length, USABLE.bucket),
    scoreToPar: meanEstimate(holes.filter(scored).map(({ score, par }) => score - par), USABLE.bucket)
  };
}

function roundGroup() {
  return (hole: HoleFact) => hole.evidence.roundId ?? hole.evidence.id;
}

function dataTier(facts: readonly RoundFact[], holes: readonly HoleFact[]): DataTier {
  if (!facts.length) return "none";
  if (holes.some((h) => h.firstPuttFeet !== null || h.approachYards !== null || h.approachLie !== null || h.penaltyType !== null)) return "detailed";
  const standard = holes.some((h) => h.putts !== null || h.fairway !== null || h.gir !== null || h.penalties !== null)
    || facts.some((f) => f.provenance === "aggregate-round" && (f.aggregate.putts !== null || f.aggregate.penalties !== null || f.aggregate.greens || f.aggregate.fairways));
  return standard ? "standard" : "score-only";
}

function groupSummary(facts: readonly RoundFact[]): GroupSummary {
  return {
    rounds: facts.length,
    scoreToPar: meanEstimate(facts.map(roundScorePer18).filter((v): v is number => v !== null), USABLE.rounds),
    greens: greensRate(facts),
    puttsPer18: meanEstimate(facts.map(roundPuttsPer18).filter((v): v is number => v !== null), USABLE.rounds)
  };
}

export function clubProfiles(sessions: readonly PracticeSession[]): ClubProfile[] {
  const measurements = practiceFacts(sessions).carries.filter(({ drillKind, snapshotSource }) => drillKind === "club-gapping" && snapshotSource !== "legacy-inferred");
  const valuesOf = (values: (number | null)[]) => values.filter((value): value is number => value !== null).sort((a, b) => a - b);
  const iqrOf = (values: number[]) => values.length >= 5 ? quantile(values, 0.75)! - quantile(values, 0.25)! : null;
  return carryDistributions(sessions).filter(({ kind }) => kind === "club-gapping").map((distribution) => {
    const matching = measurements.filter(({ club, targetYards, swing }) => club?.toLowerCase() === distribution.club?.toLowerCase()
      && targetYards === distribution.targetYards && swing?.toLowerCase() === distribution.swing?.toLowerCase());
    const carry = valuesOf(matching.map(({ carryYards }) => carryYards));
    const totals = valuesOf(matching.map(({ totalYards }) => totalYards));
    const estimate = meanEstimate(carry, USABLE.shots);
    const hasQuantiles = totals.length >= 5;
    const totalDistance: ClubTotalDistance | null = totals.length ? {
      ...meanEstimate(totals, USABLE.shots), unit: "yd", median: quantile(totals, 0.5)!, iqr: iqrOf(totals),
      p10: hasQuantiles ? quantile(totals, 0.1) : null, p90: hasQuantiles ? quantile(totals, 0.9) : null,
      range: hasQuantiles ? { min: totals[0], max: totals[totals.length - 1] } : null
    } : null;
    return { ...distribution, meanInterval: estimate.interval, iqr: iqrOf(carry), sample: estimate.sample, totalDistance };
  });
}

export function wedgeCalibration(sessions: readonly PracticeSession[]): WedgeCalibration[] {
  const groups = new Map<string, { targetYards: number; swing: string | null; club: string | null; errors: number[] }>();
  for (const fact of practiceFacts(sessions).carries) {
    if (fact.drillKind !== "wedge-matrix" || fact.targetYards === null || fact.carryYards === null || fact.snapshotSource === "legacy-inferred") continue;
    const key = JSON.stringify([fact.targetYards, fact.swing?.toLowerCase() ?? null, fact.club?.toLowerCase() ?? null]);
    const group = groups.get(key) ?? { targetYards: fact.targetYards, swing: fact.swing, club: fact.club, errors: [] };
    groups.set(key, group);
    group.errors.push(fact.carryYards - fact.targetYards);
  }
  return [...groups.values()].sort((a, b) => a.targetYards - b.targetYards || String(a.swing).localeCompare(String(b.swing))).map(({ errors, ...rest }) => ({
    ...rest,
    bias: meanEstimate(errors, USABLE.shots),
    meanAbsoluteError: errors.length ? errors.reduce((sum, e) => sum + Math.abs(e), 0) / errors.length : null,
    withinFive: rateEstimate(errors.filter((e) => Math.abs(e) <= 5).length, errors.length, USABLE.shots)
  }));
}

export function performanceProfile(rounds: readonly Round[], sessions: readonly PracticeSession[] = []): PerformanceProfile {
  const facts = roundFacts(rounds);
  const holes = playedHoles(facts);
  const group = roundGroup();
  const scoredHoles = holes.filter(scored);
  const penaltyHoles = holes.filter(({ penalties }) => penalties !== null);
  const missedGreens = holes.filter((hole) => hole.gir === false && scored(hole)) as (HoleFact & { score: number; par: number })[];
  const putted = holes.filter(({ putts }) => putts !== null);
  const firstPutts = holes.filter((h) => h.firstPuttFeet !== null && h.putts !== null && h.putts > 0);
  const puttSamples: Sample[] = firstPutts.map((h) => ({ x: h.firstPuttFeet!, y: h.putts!, group: group(h) }));
  const makeSamples: Sample[] = puttSamples.map((s) => ({ ...s, y: s.y === 1 ? 1 : 0 }));
  const inBucket = (spec: BucketSpec, i: number, x: number) => (i === 0 ? x >= spec.min : x > spec.min) && (spec.max === null || x <= spec.max);
  const withApproach = holes.filter(({ approachYards }) => approachYards !== null);
  const lies = [...new Set(holes.flatMap(({ approachLie }) => approachLie ? [approachLie] : []))].sort();
  const casual = facts.filter(({ classification }) => classification === "casual");
  const competitive = facts.filter(({ classification }) => classification !== "casual");
  const casualSummary = groupSummary(casual), competitiveSummary = groupSummary(competitive);
  const values = (list: readonly RoundFact[], fn: (fact: RoundFact) => number | null) => list.map(fn).filter((v): v is number => v !== null);
  const greenHits = (list: readonly RoundFact[]) => greensRate(list);
  return {
    tier: dataTier(facts, holes),
    rounds: { total: facts.length, holeRecord: facts.filter(({ provenance }) => provenance === "hole-record").length, aggregate: facts.filter(({ provenance }) => provenance === "aggregate-round").length },
    scoring: {
      per18: meanEstimate(values(facts, roundScorePer18), USABLE.rounds),
      byPar: [3, 4, 5].map((par) => ({ label: `Par ${par}`, value: meanEstimate(scoredHoles.filter((h) => h.par === par).map(({ score }) => score - par), USABLE.holes / 2) }))
    },
    driving: {
      fairways: fairwaysRate(facts),
      misses: tally(holes.filter(({ par }) => par !== 3).map(({ fairway }) => fairway === "hit" ? null : fairway), MISSES),
      penaltiesPer18: meanEstimate(penaltyHoles.map(({ penalties }) => penalties!), USABLE.holes, 18),
      penaltyHoles: rateEstimate(penaltyHoles.filter(({ penalties }) => penalties! > 0).length, penaltyHoles.length, USABLE.holes),
      penaltyTypes: tally(holes.filter(({ penalties }) => penalties !== null && penalties > 0).map(({ penaltyType }) => penaltyType))
    },
    approach: {
      greens: greensRate(facts),
      misses: tally(holes.filter(({ gir }) => gir === false).map(({ approachMiss }) => approachMiss), MISSES),
      byDistance: APPROACH_BUCKETS.map((spec, i) => split(spec.label, withApproach.filter(({ approachYards }) => inBucket(spec, i, approachYards!)))),
      byLie: lies.map((lie) => split(lie, holes.filter(({ approachLie }) => approachLie === lie))),
      distanceCoverage: { recorded: withApproach.length, eligible: holes.length }
    },
    shortGame: {
      scrambling: rateEstimate(missedGreens.filter(({ score, par }) => score <= par).length, missedGreens.length, USABLE.holes / 2),
      byMiss: MISSES.map((miss) => {
        const list = missedGreens.filter(({ approachMiss }) => approachMiss === miss);
        return { label: miss, value: rateEstimate(list.filter(({ score, par }) => score <= par).length, list.length, USABLE.bucket) };
      })
    },
    putting: {
      per18: meanEstimate(values(facts, roundPuttsPer18), USABLE.rounds),
      perGreenHit: meanEstimate(putted.filter(({ gir }) => gir === true).map(({ putts }) => putts!), USABLE.holes / 2),
      onePutts: rateEstimate(putted.filter(({ putts }) => putts === 1).length, putted.length, USABLE.holes),
      threePutts: rateEstimate(putted.filter(({ putts }) => putts! >= 3).length, putted.length, USABLE.holes),
      makeByDistance: PUTT_BUCKETS.map((spec, i) => {
        const list = makeSamples.filter(({ x }) => inBucket(spec, i, x));
        return { label: spec.label, value: rateEstimate(list.filter(({ y }) => y === 1).length, list.length, USABLE.bucket) };
      }),
      expectedByDistance: PUTT_BUCKETS.map((spec, i) => ({ label: spec.label, value: meanEstimate(puttSamples.filter(({ x }) => inBucket(spec, i, x)).map(({ y }) => y), USABLE.bucket) })),
      expectedModel: validateModel(puttSamples, PUTT_BUCKETS, "increasing", { loss: "mean absolute error" }),
      makeModel: validateModel(makeSamples, PUTT_BUCKETS, "decreasing", { loss: "Brier score" })
    },
    clubs: clubProfiles(sessions),
    wedges: wedgeCalibration(sessions),
    competitive: {
      label: "Personal comparison",
      casual: casualSummary,
      competitive: competitiveSummary,
      scoreDifference: meanDifference(values(competitive, roundScorePer18), values(casual, roundScorePer18)),
      greensDifference: (() => { const a = greenHits(competitive), b = greenHits(casual); return rateDifference(a.hits, a.n, b.hits, b.n); })(),
      puttsDifference: meanDifference(values(competitive, roundPuttsPer18), values(casual, roundPuttsPer18)),
      comparable: casualSummary.scoreToPar.n >= 3 && competitiveSummary.scoreToPar.n >= 3
    }
  };
}
