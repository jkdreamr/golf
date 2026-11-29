import type { DrillKind, PracticeSession, Round } from "../domain/types";
import { practiceFacts, roundFacts, type HoleFact, type PracticeFacts, type RoundFact } from "./facts";
import { threePuttOutcome } from "./putting";
import { compareRecords, measure, outcome, type EvidenceRef, type Measure, type Observation, type Sufficiency } from "./types";

export type GoalId = "three-putts" | "penalties" | "fairways" | "greens" | "scrambling" | "lag-putting" | "wedge-distance";

interface GoalDefinition {
  title: string;
  direction: "lower" | "higher";
  unit: string;
  nextAction: { title: string; detail: string };
  drillKinds: readonly DrillKind[];
}

export const GOALS = {
  "three-putts": {
    title: "Fewer three-putts", direction: "lower", unit: "three-putts per 18 holes",
    nextAction: { title: "Practice lag putting", detail: "20 · 30 · 40 ft — finish inside 3 ft" },
    drillKinds: ["lag-putting", "putting-ladder"]
  },
  penalties: {
    title: "Fewer penalties", direction: "lower", unit: "penalties per 18 holes",
    nextAction: { title: "Pick safer targets", detail: "Aim away from trouble off the tee." },
    drillKinds: []
  },
  fairways: {
    title: "Hit more fairways", direction: "higher", unit: "proportion",
    nextAction: { title: "Calibrate tee shots", detail: "Measure carry with your usual tee club." },
    drillKinds: ["club-gapping"]
  },
  greens: {
    title: "Hit more greens", direction: "higher", unit: "proportion",
    nextAction: { title: "Vary approach targets", detail: "Change distance after each shot." },
    drillKinds: ["approach-random"]
  },
  scrambling: {
    title: "Save more pars", direction: "higher", unit: "proportion",
    nextAction: { title: "Practice scrambling", detail: "Vary your lie. Hole out each ball." },
    drillKinds: ["up-and-down"]
  },
  "lag-putting": {
    title: "Leave shorter second putts", direction: "lower", unit: "ft",
    nextAction: { title: "Measure lag putts", detail: "Same start · measure distance left." },
    drillKinds: ["lag-putting"]
  },
  "wedge-distance": {
    title: "Dial in wedge distance", direction: "lower", unit: "yd",
    nextAction: { title: "Calibrate a wedge", detail: "One swing length · record carry." },
    drillKinds: ["wedge-matrix"]
  }
} as const satisfies Record<GoalId, GoalDefinition>;

type PracticeGoal = "lag-putting" | "wedge-distance";
type RoundGoal = Exclude<GoalId, PracticeGoal>;

export interface PracticeRequest {
  goalId: GoalId;
  minutes: number;
  drillKinds: DrillKind[];
}

export interface GoalPoint {
  id: string;
  date: string;
  label: string;
  measure: Measure;
}

export interface GoalEvaluation {
  id: GoalId;
  title: string;
  direction: GoalDefinition["direction"];
  baseline: Measure;
  recent: Measure;
  trend: GoalPoint[];
  sufficiency: Sufficiency;
  nextAction: GoalDefinition["nextAction"];
  practiceRequest: PracticeRequest;
}

export interface GoalSuggestion {
  goal: GoalEvaluation;
  priority: number;
  reason: string;
  n: number;
  evidence: EvidenceRef[];
}

export interface GoalSuggestions {
  suggested: GoalSuggestion[];
  selectable: GoalEvaluation[];
}

interface Group {
  id: string;
  date: string;
  label: string;
  observations: Observation[];
}

interface Cohort {
  comparability: string;
  groups: Group[];
}

function roundObservations(id: RoundGoal, fact: Extract<RoundFact, { provenance: "hole-record" }>): Observation[] {
  function value(hole: HoleFact): number | null | undefined {
    switch (id) {
      case "three-putts": return threePuttOutcome(hole);
      case "penalties": return hole.penalties;
      case "fairways": return hole.par !== 4 && hole.par !== 5 ? undefined : hole.fairway === null ? null : Number(hole.fairway === "hit");
      case "greens": return hole.gir === null ? null : Number(hole.gir);
      case "scrambling": return hole.gir !== false ? undefined : hole.score === null || hole.par === null ? null : Number(hole.score <= hole.par);
    }
  }
  return fact.holes.flatMap((hole) => {
    const observed = value(hole);
    return observed === undefined ? [] : [outcome(observed, hole.evidence, "hole-record")];
  });
}

function roundCohort(id: RoundGoal, rounds: RoundFact[], now: number, requireCoverage = false) {
  const entries = rounds.flatMap((round) => {
    if (round.provenance !== "hole-record" || Date.parse(round.evidence.date) > now) return [];
    return [{ round, observations: roundObservations(id, round) }];
  });
  const minimum = requireCoverage ? (id === "scrambling" ? 3 : id === "fairways" ? 5 : 9) : 1;
  const eligible = entries.filter(({ observations }) => observations.reduce((sum, { n }) => sum + n, 0) >= minimum);
  const length = eligible.at(-1)?.round.holeCount ?? entries.at(-1)?.round.holeCount;
  const comparability = `${GOALS[id].title} · ${length ? `${length}-hole rounds` : "no matching round length"} · hole records${id === "three-putts" || id === "penalties" ? " × 18" : ""}`;
  const matching = (requireCoverage ? eligible : entries).filter(({ round }) => round.holeCount === length);
  const groups = matching.map(({ round, observations }) => ({
    ...round.evidence, observations
  }));
  return { comparability, groups, rounds: matching.map(({ round }) => round) };
}

function practiceCohort(id: PracticeGoal, facts: PracticeFacts, now: number): Cohort {
  const cohorts = new Map<string, Map<string, Group>>();
  function add(comparability: string, attempt: { sessionId: string; sessionDate: string; evidence: EvidenceRef }, value: number | null) {
    const { sessionDate, sessionId, evidence } = attempt;
    if (Date.parse(sessionDate) > now || Date.parse(evidence.date) > now) return;
    const sessions = cohorts.get(comparability) ?? new Map<string, Group>();
    if (!cohorts.has(comparability)) cohorts.set(comparability, sessions);
    const group = sessions.get(sessionId) ?? { id: sessionId, date: sessionDate, label: GOALS[id].title, observations: [] };
    if (!sessions.has(sessionId)) sessions.set(sessionId, group);
    group.observations.push(outcome(value, evidence, "practice"));
  }
  if (id === "lag-putting") {
    for (const attempt of facts.putting) {
      if (attempt.drillKind !== "lag-putting" || attempt.distanceFeet === null || attempt.snapshotSource === "legacy-inferred") continue;
      add(`Mean leave from ${attempt.distanceFeet} ft · measured lag putts`, attempt, attempt.leaveFeet);
    }
  } else {
    for (const attempt of facts.carries) {
      if (attempt.drillKind !== "wedge-matrix" || attempt.targetYards === null || !attempt.swing || attempt.snapshotSource === "legacy-inferred") continue;
      const club = attempt.club ? ` · ${attempt.club.toLowerCase()}` : "";
      add(`Mean absolute carry error · ${attempt.targetYards} yd target · ${attempt.swing.toLowerCase()}${club}`,
        attempt, attempt.carryYards === null ? null : Math.abs(attempt.carryYards - attempt.targetYards));
    }
  }
  const observed = (groups: Group[]) => groups.reduce((sum, group) => sum + group.observations.reduce((n, item) => n + item.n, 0), 0);
  const candidates = [...cohorts].map(([comparability, sessions]) => {
    const groups = [...sessions.values()].sort(compareRecords);
    const usable = groups.filter(({ observations }) => observations.some(({ n }) => n > 0));
    const recent = usable.slice(-3);
    const past = usable.slice(0, -3);
    return { comparability, groups, n: observed(groups), paired: Math.min(observed(recent), observed(past)), last: usable.at(-1) ?? groups.at(-1)! };
  });
  candidates.sort((a, b) => {
    const ready = (cohort: typeof a) => Number(cohort.n >= 30 && cohort.paired >= 10);
    return ready(b) - ready(a) || b.paired - a.paired || b.n - a.n || compareRecords(b.last, a.last);
  });
  return candidates[0] ?? { comparability: `${GOALS[id].title} · no matching practice observations`, groups: [] };
}

function evaluate(id: GoalId, rounds: RoundFact[], practice: PracticeFacts, now: number, cohort?: Cohort, context = DEFAULT_PRACTICE_CONTEXT): GoalEvaluation {
  const { title, direction, unit, nextAction, drillKinds } = GOALS[id];
  const inPractice = id === "lag-putting" || id === "wedge-distance";
  const { comparability, groups } = cohort ?? (inPractice ? practiceCohort(id, practice, now) : roundCohort(id, rounds, now));
  const windowSize = inPractice ? 3 : 5;
  const recentGroups = groups.filter(({ observations }) => observations.some(({ n }) => n > 0)).slice(-windowSize);
  const cutoff = recentGroups[0];
  const baselineGroups = cutoff ? groups.filter((group) => compareRecords(group, cutoff) < 0) : [];
  const summarise = (records: Group[]) => {
    const result = measure(records.flatMap(({ observations }) => observations), unit, comparability);
    const factor = id === "three-putts" || id === "penalties" ? 18 : 1;
    return { ...result, value: result.value === null ? null : result.value * factor };
  };
  const baseline = summarise(baselineGroups);
  const recent = summarise(cutoff ? groups.filter((group) => compareRecords(group, cutoff) >= 0) : groups);
  const observed = baseline.n + recent.n;
  const required = inPractice ? 30 : 36;
  const minimumPerPeriod = inPractice ? 10 : 18;
  const sufficient = observed >= required && baseline.n >= minimumPerPeriod && recent.n >= minimumPerPeriod;
  const count = inPractice ? "attempts" : "hole outcomes";
  const sufficiency = {
    sufficient, observed, required,
    reason: sufficient ? `${baseline.n} baseline and ${recent.n} recent comparable ${count}`
      : `Needs ${required} comparable ${count}, with at least ${minimumPerPeriod} in each period (${baseline.n} baseline, ${recent.n} recent)`
  };
  return {
    id, title, direction, baseline, recent, sufficiency, nextAction,
    trend: groups.map(({ id, date, label, observations }) => ({ id, date, label, measure: summarise([{ id, date, label, observations }]) })),
    practiceRequest: { goalId: id, minutes: context.minutes, drillKinds: (fitsPracticeContext(id, context) ? [...drillKinds] : []) }
  };
}

export function evaluateGoal(id: GoalId, rounds: readonly Round[], sessions: readonly PracticeSession[], now: Date | string): GoalEvaluation {
  const time = typeof now === "string" ? Date.parse(now) : now.getTime();
  return evaluate(id, roundFacts(rounds), practiceFacts(sessions), time);
}

export function suggestGoals(rounds: readonly Round[], sessions: readonly PracticeSession[], now: Date | string): GoalSuggestions {
  const time = typeof now === "string" ? Date.parse(now) : now.getTime();
  const roundRecords = roundFacts(rounds);
  const practiceRecords = practiceFacts(sessions);
  const suggested: GoalSuggestion[] = [];
  const selectable: GoalEvaluation[] = [];
  for (const id of Object.keys(GOALS) as GoalId[]) {
    const goal = evaluate(id, roundRecords, practiceRecords, time);
    const { baseline, recent, direction, sufficiency } = goal;
    const previous = baseline.value;
    const current = recent.value;
    const gap = previous === null || current === null ? 0 : direction === "lower" ? current - previous : previous - current;
    if (!sufficiency.sufficient || previous === null || current === null || gap <= 0) {
      selectable.push(goal);
      continue;
    }
    // Rank deteriorations against the golfer’s own baseline, scaled by the sum so a zero baseline is valid.
    const priority = gap / (Math.abs(previous) + Math.abs(current));
    suggested.push({
      goal, priority, n: baseline.n + recent.n, evidence: [...baseline.evidence, ...recent.evidence],
      reason: `${goal.title}: recent performance is ${current > previous ? "higher" : "lower"} than your baseline across ${baseline.n + recent.n} comparable outcomes.`
    });
  }
  return { suggested: suggested.sort((a, b) => b.priority - a.priority), selectable };
}

/* ── Focus prioritisation ─────────────────────────────────────────────────────────────── */

export type Facility = "putting-green" | "short-game" | "range" | "course";

export interface PracticeContext {
  minutes: number;
  facilities: Facility[];
}

export const DEFAULT_PRACTICE_CONTEXT: PracticeContext = { minutes: 30, facilities: ["putting-green", "short-game", "range", "course"] };

export const FACILITY_LABEL: Record<Facility, string> = { "putting-green": "Putting green", "short-game": "Short-game area", range: "Range", course: "On course" };

/** Design weights, documented in docs/v4/STATISTICS.md. They order candidates; they are not validated effects. */
const TRAINABILITY: Record<GoalId, number> = {
  "three-putts": 1, penalties: 1, scrambling: 1, "lag-putting": 1, "wedge-distance": 1, greens: 0.8, fairways: 0.8
};

const STEP: Record<GoalId, { minutes: number; facility: Facility }> = {
  "three-putts": { minutes: 20, facility: "putting-green" },
  "lag-putting": { minutes: 20, facility: "putting-green" },
  scrambling: { minutes: 30, facility: "short-game" },
  greens: { minutes: 30, facility: "range" },
  fairways: { minutes: 30, facility: "range" },
  "wedge-distance": { minutes: 30, facility: "range" },
  penalties: { minutes: 0, facility: "course" }
};

function fitsPracticeContext(id: GoalId, context: PracticeContext): boolean {
  const { minutes, facility } = STEP[id];
  return facility === "course" || (context.facilities.includes(facility) && context.minutes >= Math.min(minutes, 15));
}

export function focusNextStep(id: GoalId, context: PracticeContext) {
  return { ...GOALS[id].nextAction, minutes: STEP[id].facility === "course" ? 0 : context.minutes, facility: STEP[id].facility, available: fitsPracticeContext(id, context) };
}

/** Pseudo-holes for confidence shrinkage: weight = n / (n + PRIOR_HOLES). */
export const PRIOR_HOLES = 36;

export type ScoringRelation = "direct" | "association" | "unknown" | "practice";

export interface FocusFactors {
  /** Opportunities per 18 holes (holes, par-4/5 tee shots, missed greens) or attempts per session. */
  frequencyPer18: number | null;
  current: number | null;
  reference: number | null;
  referenceSource: "target" | "better-rounds" | "none";
  gap: number | null;
  relation: ScoringRelation;
  /** Estimated strokes per 18 between current and reference, before confidence weighting. */
  strokesPer18: number | null;
  confidence: number;
  interval: { low: number; high: number } | null;
  trend: "worse" | "better" | "steady" | "unknown";
  trainability: number;
  fitsPractice: boolean;
}

export interface FocusRecommendation {
  goal: GoalEvaluation;
  priority: number;
  factors: FocusFactors;
  what: string;
  why: string;
  evidence: string[];
  next: ReturnType<typeof focusNextStep>;
}

export interface FocusPlan {
  recommendations: FocusRecommendation[];
  selectable: GoalEvaluation[];
}

function quantileOf(values: number[], p: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = (sorted.length - 1) * p;
  const lower = Math.floor(index);
  return sorted[lower] + (sorted[Math.ceil(index)] - sorted[lower]) * (index - lower);
}

function formatValue(id: GoalId, value: number): string {
  const unit = GOALS[id].unit;
  if (unit === "proportion") return `${Math.round(value * 100)}%`;
  if (unit === "ft" || unit === "yd") return `${value.toFixed(1)} ${unit}`;
  return `${value.toFixed(1)} per 18`;
}

function wilsonInterval(hits: number, n: number): { low: number; high: number } | null {
  if (n <= 0) return null;
  const z = 1.959963984540054, p = hits / n, d = 1 + z * z / n;
  const c = (p + z * z / (2 * n)) / d, h = (z / d) * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return { low: Math.max(0, c - h), high: Math.min(1, c + h) };
}

interface RoundGoalStats {
  perRound: number[];
  frequencyPer18: number | null;
  /** Mean score-to-par when the outcome failed minus when it succeeded (holes with both recorded). */
  scoreGap: number | null;
}

function roundGoalStats(id: RoundGoal, cohort: ReturnType<typeof roundCohort>): RoundGoalStats {
  const scale = id === "three-putts" || id === "penalties" ? 18 : 1;
  const perRound = cohort.groups.map(({ observations }) => {
    const value = measure(observations, "", cohort.comparability).value!;
    return value * scale;
  });
  const holes = cohort.rounds.flatMap(({ holes }) => holes);
  const opportunities = holes.filter((hole) => id === "fairways" ? hole.par === 4 || hole.par === 5 : id === "scrambling" ? hole.gir === false : true);
  const frequencyPer18 = holes.length ? opportunities.length / holes.length * 18 : null;
  let scoreGap: number | null = null;
  if (id === "greens" || id === "fairways") {
    const scored = holes.filter((hole) => hole.score !== null && hole.par !== null && (id === "greens" ? hole.gir !== null : (hole.par === 4 || hole.par === 5) && hole.fairway !== null));
    const success = scored.filter((hole) => id === "greens" ? hole.gir : hole.fairway === "hit");
    const failure = scored.filter((hole) => !success.includes(hole));
    const avg = (list: HoleFact[]) => list.reduce((sum, hole) => sum + hole.score! - hole.par!, 0) / list.length;
    if (success.length >= 10 && failure.length >= 10) scoreGap = avg(failure) - avg(success);
  }
  return { perRound, frequencyPer18, scoreGap };
}

/**
 * Rank goals by estimated strokes at stake against the golfer's own reference, weighted by
 * confidence, trend, trainability and whether the next step fits today's practice time.
 * Only sufficient goals with a positive gap become recommendations; everything else stays selectable.
 */
export function recommendFocus(
  rounds: readonly Round[],
  sessions: readonly PracticeSession[],
  now: Date | string,
  options: { targets?: Partial<Record<GoalId, number | null>>; practice?: PracticeContext; dismissed?: readonly GoalId[] } = {}
): FocusPlan {
  const time = typeof now === "string" ? Date.parse(now) : now.getTime();
  const roundRecords = roundFacts(rounds);
  const practiceRecords = practiceFacts(sessions);
  const practice = options.practice ?? DEFAULT_PRACTICE_CONTEXT;
  const recommendations: FocusRecommendation[] = [];
  const selectable: GoalEvaluation[] = [];
  for (const id of Object.keys(GOALS) as GoalId[]) {
    const inPractice = id === "lag-putting" || id === "wedge-distance";
    const cohort = inPractice ? undefined : roundCohort(id, roundRecords, time, true);
    const goal = evaluate(id, roundRecords, practiceRecords, time, cohort, practice);
    const { direction, recent, baseline, sufficiency } = goal;
    const stats = cohort ? roundGoalStats(id as RoundGoal, cohort) : null;
    const current = recent.value;
    const target = options.targets?.[id] ?? null;
    const better = stats && stats.perRound.length >= 5 ? quantileOf(stats.perRound, direction === "lower" ? 0.25 : 0.75) : inPractice ? baseline.value : null;
    const reference = target ?? better;
    const referenceSource: FocusFactors["referenceSource"] = target !== null ? "target" : reference !== null ? "better-rounds" : "none";
    const gap = current === null || reference === null ? null : direction === "lower" ? current - reference : reference - current;
    const unitScale = id === "three-putts" || id === "penalties" ? 18 : 1;
    const rateHits = Math.round((current ?? 0) / unitScale * recent.n);
    const bounds = GOALS[id].unit === "proportion" || id === "three-putts" ? wilsonInterval(rateHits, recent.n) : null;
    const interval = bounds && { low: bounds.low * unitScale, high: bounds.high * unitScale };
    let relation: ScoringRelation = inPractice ? "practice" : "direct";
    let strokesPer18: number | null = null;
    if (gap !== null && gap > 0 && stats) {
      if (id === "three-putts" || id === "penalties") strokesPer18 = gap;
      else if (id === "scrambling") strokesPer18 = stats.frequencyPer18 === null ? null : gap * stats.frequencyPer18;
      else if (stats.scoreGap !== null && stats.scoreGap > 0 && stats.frequencyPer18 !== null) { relation = "association"; strokesPer18 = gap * stats.frequencyPer18 * stats.scoreGap; }
      else relation = "unknown";
    }
    const confidence = recent.n / (recent.n + PRIOR_HOLES);
    const delta = baseline.value === null || current === null ? null : direction === "lower" ? current - baseline.value : baseline.value - current;
    const trend: FocusFactors["trend"] = delta === null || !sufficiency.sufficient ? "unknown" : Math.abs(delta) < 1e-9 ? "steady" : delta > 0 ? "worse" : "better";
    const next = focusNextStep(id, practice);
    const fitsPractice = next.available;
    const factors: FocusFactors = {
      frequencyPer18: stats?.frequencyPer18 ?? null, current, reference, referenceSource, gap, relation, strokesPer18,
      confidence, interval, trend, trainability: TRAINABILITY[id], fitsPractice
    };
    const eligible = sufficiency.sufficient && gap !== null && gap > 0 && (inPractice || strokesPer18 !== null);
    if (!eligible) { selectable.push(goal); continue; }
    const trendWeight = trend === "worse" ? 1.2 : trend === "better" ? 0.8 : 1;
    // Practice-only goals have no scoring link, so they rank behind any on-course estimate.
    const value = strokesPer18 ?? 0.1 * Math.min(1, gap! / Math.max(Math.abs(reference!), 1));
    const priority = value * confidence * trendWeight * TRAINABILITY[id] * (fitsPractice ? 1 : 0.6);
    const title = goal.title;
    const referenceLabel = referenceSource === "target" ? "your target" : inPractice ? "earlier sessions" : "your better rounds";
    const why = strokesPer18 === null
      ? `Recent practice is ${formatValue(id, gap!)} off ${referenceLabel}.`
      : relation === "association"
        ? `The gap to ${referenceLabel} corresponds to ${strokesPer18.toFixed(1)} strokes per 18. An association, not a measured cause.`
        : id === "scrambling" ? `At one stroke per extra save, closing this gap would save ${strokesPer18.toFixed(1)} per 18.`
          : `Gap to ${referenceLabel}: ${strokesPer18.toFixed(1)} strokes per 18.`;
    const intervalLabel = interval && (unitScale === 18
      ? `${interval.low.toFixed(1)}–${interval.high.toFixed(1)} per 18`
      : `${formatValue(id, interval.low)}–${formatValue(id, interval.high)}`);
    const evidence = [
      `Recent ${formatValue(id, current!)} · ${recent.n} ${inPractice ? "attempts" : "holes"}`,
      ...(intervalLabel ? [`95% interval: ${intervalLabel}`] : []),
      `${referenceSource === "target" ? "Target" : inPractice ? "Earlier sessions" : "Your better rounds"} ${formatValue(id, reference!)}`,
      ...(trend === "worse" ? ["Worse than your earlier records"] : trend === "better" ? ["Improving on your earlier records"] : [])
    ];
    recommendations.push({
      goal, priority, factors, what: title, why, evidence,
      next
    });
  }
  const dismissed = new Set(options.dismissed ?? []);
  recommendations.sort((a, b) => Number(dismissed.has(a.goal.id)) - Number(dismissed.has(b.goal.id)) || b.priority - a.priority);
  return { recommendations, selectable };
}
