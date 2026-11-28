import type { PracticeRoutine, Round } from "../../domain/types";
import { getScoreToPar, summarizePerformance } from "../../stats/engine";
import type { GoalEvaluation } from "../goals";
import { object } from "./schema";

export interface EvidenceLine { id: string; text: string }
export const narrativeSchema = object({ order: { type: "array", items: { type: "string" } } });

function noun(count: number, word: string) { return `${count} ${word}${count === 1 ? "" : "s"}`; }
function add(result: EvidenceLine[], id: string, text: string, show = true) { if (show) result.push({ id, text }); }

export function roundEvidence(round: Round): EvidenceLine[] {
  const facts = summarizePerformance([round]);
  const evidence: EvidenceLine[] = [];
  const paired = round.aggregate ? (round.aggregate.par === null ? 0 : round.aggregate.holesPlayed)
    : round.holes.filter((hole) => hole.played && hole.score !== null && hole.par !== null).length;
  const relative = getScoreToPar(round);
  add(evidence, "lead", `You recorded ${noun(facts.holesPlayed, "hole")}.`, facts.holesPlayed > 0);
  add(evidence, "scoring", `You took ${noun(facts.scoring.total, "stroke")} across ${noun(facts.scoring.recorded, "scored hole")}.`, facts.scoring.recorded > 0);
  if (relative !== null) add(evidence, "relative", `You were ${relative === 0 ? "even par" : `${Math.abs(relative)} ${relative < 0 ? "under" : "over"} par`} across ${noun(paired, "hole")} with both score and par recorded.`);
  addRateLines(facts, evidence);
  return evidence;
}

function addRateLines(facts: ReturnType<typeof summarizePerformance>, evidence: EvidenceLine[]) {
  add(evidence, "fairways", `You hit ${facts.fairways.hits} of ${facts.fairways.recorded} recorded fairways.`, facts.fairways.recorded > 0);
  add(evidence, "greens", `You reached ${facts.greens.hits} of ${facts.greens.recorded} recorded greens in regulation.`, facts.greens.recorded > 0);
  add(evidence, "scrambling", `You saved par or better ${facts.scrambling.hits} times in ${facts.scrambling.recorded} recorded scrambling opportunities.`, facts.scrambling.recorded > 0);
  add(evidence, "putts", `You recorded ${noun(facts.putts.total, "putt")} across ${noun(facts.putts.recorded, "hole")}.`, facts.putts.recorded > 0);
  add(evidence, "penalties", `You recorded ${noun(facts.penalties.total, "penalty stroke")} across ${noun(facts.penalties.recorded, "hole")}.`, facts.penalties.recorded > 0);
}

export interface RecapRange { from: string; through: string; period: "week" | "season" }
export interface RecapStat { id: string; label: string; value: string; detail?: string }
export function recapEvidence(rounds: Round[], practiceCount: number): RecapStat[] {
  const facts = summarizePerformance(rounds);
  const stats: RecapStat[] = [];
  if (rounds.length) stats.push({ id: "rounds", label: "Rounds", value: String(rounds.length), detail: noun(facts.holesPlayed, "hole") });
  if (practiceCount) stats.push({ id: "practice", label: "Practice sessions", value: String(practiceCount) });
  if (facts.scoring.average !== null) stats.push({ id: "average", label: "Strokes per hole", value: facts.scoring.average.toFixed(1), detail: noun(facts.scoring.recorded, "scored hole") });
  for (const [id, label, stat] of [["fairways", "Fairways hit", facts.fairways], ["greens", "Greens in regulation", facts.greens], ["scrambling", "Saves", facts.scrambling]] as const) {
    if (stat.recorded) stats.push({ id, label, value: `${stat.hits}/${stat.recorded}` });
  }
  for (const [id, label, stat] of [["putts", "Putts", facts.putts], ["penalties", "Penalty strokes", facts.penalties]] as const) {
    if (stat.recorded) stats.push({ id, label, value: String(stat.total), detail: noun(stat.recorded, "hole") });
  }
  return stats;
}

export function focusEvidence(focus: GoalEvaluation): EvidenceLine[] {
  const { recent, baseline } = focus;
  const lines: EvidenceLine[] = [{ id: "action", text: focus.nextAction.detail }];
  const reading = (measure: GoalEvaluation["recent"], value: number) => measure.unit === "proportion"
    ? `${Number((value * 100).toFixed(1))}%` : `${Number(value.toFixed(1))} ${measure.unit}`;
  const unit = focus.id === "lag-putting" || focus.id === "wedge-distance" ? "attempts" : "holes";
  if (recent.value !== null) add(lines, "recent", `Recent: ${reading(recent, recent.value)} · ${recent.n} of ${recent.eligible} ${unit}`);
  if (baseline.value !== null) add(lines, "baseline", `Baseline: ${reading(baseline, baseline.value)} · ${baseline.n} of ${baseline.eligible} ${unit}`);
  return lines;
}

const practiceReasons = {
  "putting-ladder": "The putting ladder records makes by distance.",
  "lag-putting": "Measure distance left after the first putt.",
  "up-and-down": "The up-and-down challenge records how often you get down in two.",
  "wedge-matrix": "Wedge calibration pairs recorded distances with a club and swing length.",
  "approach-random": "The approach challenge varies targets and records results against the chosen criteria.",
  "club-gapping": "Club gapping keeps carry and total distance separate.",
  custom: "The custom drill follows the measurements in your saved plan."
};
export function practiceEvidence(plan: PracticeRoutine): EvidenceLine[] {
  const types = [...new Set(plan.drills.map(({ kind }) => kind))];
  return types.filter((kind) => Object.hasOwn(practiceReasons, kind)).map((kind) => ({ id: kind, text: practiceReasons[kind] }));
}
