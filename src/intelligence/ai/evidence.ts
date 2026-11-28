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
export function recapEvidence(rounds: Round[], practiceCount: number): EvidenceLine[] {
  const facts = summarizePerformance(rounds);
  const evidence: EvidenceLine[] = [];
  add(evidence, "rounds", `You completed ${noun(rounds.length, "round")} and recorded ${noun(facts.holesPlayed, "hole")}.`, rounds.length > 0);
  add(evidence, "practice", `You logged ${noun(practiceCount, "practice session")}.`, practiceCount > 0);
  if (facts.scoring.average !== null) add(evidence, "average", `You averaged ${facts.scoring.average.toFixed(1)} strokes per hole across ${noun(facts.scoring.recorded, "scored hole")}.`);
  addRateLines(facts, evidence);
  return evidence;
}

export function focusEvidence(focus: GoalEvaluation): EvidenceLine[] {
  const { recent, sufficiency, baseline } = focus;
  const lines: EvidenceLine[] = [{ id: "action", text: focus.nextAction.detail }];
  add(lines, "sample", `${sufficiency.reason}.`, Boolean(sufficiency.reason));
  const reading = (measure: GoalEvaluation["recent"], value: number) => measure.unit === "proportion"
    ? `${Number((value * 100).toFixed(1))}%` : `${Number(value.toFixed(1))} ${measure.unit}`;
  if (recent.value !== null) add(lines, "recent", `Your recent reading was ${reading(recent, recent.value)}, using ${recent.n} of ${recent.eligible} eligible observations.`);
  if (baseline.value !== null) add(lines, "baseline", `Your baseline was ${reading(baseline, baseline.value)}, using ${baseline.n} of ${baseline.eligible} eligible observations.`);
  return lines;
}

const practiceReasons = {
  "putting-ladder": "The putting ladder records makes by distance.",
  "lag-putting": "Lag putting records how close your first putt finishes to the hole.",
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

export function renderNarrative(lines: EvidenceLine[], order: string[]) {
  const byId = new Map(lines.map((line) => [line.id, line.text]));
  return order.flatMap((id) => byId.get(id) ?? []).join(" ");
}
