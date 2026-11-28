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
    nextAction: { title: "Practice lag putting", detail: "Roll putts from 20, 30 and 40 feet. Aim to leave each putt within 3 feet." },
    drillKinds: ["lag-putting", "putting-ladder"]
  },
  penalties: {
    title: "Fewer penalties", direction: "lower", unit: "penalties per 18 holes",
    nextAction: { title: "Pick a safer target", detail: "On the next tee shot with trouble on one side, pick an aiming point that gives that side more room." },
    drillKinds: []
  },
  fairways: {
    title: "Hit more fairways", direction: "higher", unit: "proportion",
    nextAction: { title: "Calibrate a tee club", detail: "Record measured carry for a club you trust off the tee." },
    drillKinds: ["club-gapping"]
  },
  greens: {
    title: "Hit more greens", direction: "higher", unit: "proportion",
    nextAction: { title: "Practice changing targets", detail: "Alternate approach distances instead of hitting several shots to the same target." },
    drillKinds: ["approach-random"]
  },
  scrambling: {
    title: "Save more pars", direction: "higher", unit: "proportion",
    nextAction: { title: "Try an up-and-down challenge", detail: "Start from different lies around the green and finish each ball before moving on." },
    drillKinds: ["up-and-down"]
  },
  "lag-putting": {
    title: "Leave shorter second putts", direction: "lower", unit: "ft",
    nextAction: { title: "Measure your lag-putt leaves", detail: "Repeat the same starting distance and note how far each first putt finishes from the cup." },
    drillKinds: ["lag-putting"]
  },
  "wedge-distance": {
    title: "Dial in wedge distance", direction: "lower", unit: "yd",
    nextAction: { title: "Calibrate one wedge swing", detail: "Repeat one swing length at a fixed target and record the carry, not total distance." },
    drillKinds: ["wedge-matrix"]
  }
} as const satisfies Record<GoalId, GoalDefinition>;

type PracticeGoal = "lag-putting" | "wedge-distance";
type RoundGoal = Exclude<GoalId, PracticeGoal>;

export interface PracticeRequest {
  goalId: GoalId;
  minutes: 30;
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

function roundCohort(id: RoundGoal, rounds: RoundFact[], now: number): Cohort {
  const entries = rounds.flatMap((round) => {
    if (round.provenance !== "hole-record" || Date.parse(round.evidence.date) > now) return [];
    return [{ round, observations: roundObservations(id, round) }];
  });
  const length = entries.filter(({ observations }) => observations.some(({ n }) => n > 0)).at(-1)?.round.holeCount ?? entries.at(-1)?.round.holeCount;
  const comparability = `${GOALS[id].title} · ${length ? `${length}-hole rounds` : "no matching round length"} · hole records${id === "three-putts" || id === "penalties" ? " × 18" : ""}`;
  const groups = entries.filter(({ round }) => round.holeCount === length).map(({ round, observations }) => ({
    ...round.evidence, observations
  }));
  return { comparability, groups };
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

function evaluate(id: GoalId, rounds: RoundFact[], practice: PracticeFacts, now: number): GoalEvaluation {
  const { title, direction, unit, nextAction, drillKinds } = GOALS[id];
  const inPractice = id === "lag-putting" || id === "wedge-distance";
  const { comparability, groups } = inPractice ? practiceCohort(id, practice, now) : roundCohort(id, rounds, now);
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
    practiceRequest: { goalId: id, minutes: 30, drillKinds: [...drillKinds] }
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
