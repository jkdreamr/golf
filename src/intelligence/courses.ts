import type { Round } from "../domain/types";
import { getScoreToPar } from "../stats/engine";
import { playedHoles, roundFacts, type RoundFact } from "./facts";
import { threePuttOutcome } from "./putting";
import { finiteNumber, measure, nonnegativeNumber, outcome, type EvidenceSample, type Measure, type Sufficiency } from "./types";

export interface CourseTendency extends EvidenceSample {
  courseKey: string;
  courseName: string;
  holeCount: Round["holeCount"];
  scoreToPar: Measure;
  puttsPerHole: Measure;
  threePuttRate: Measure;
  tendency: Sufficiency;
}

export function courseTendencies(rounds: readonly Round[]): CourseTendency[] {
  const records = new Map(rounds.map((round) => [round.id, round]));
  const groups = new Map<string, RoundFact[]>();
  for (const fact of roundFacts(rounds)) {
    if (!fact.courseKey) continue;
    const key = JSON.stringify([fact.courseKey, fact.holeCount]);
    const group = groups.get(key) ?? [];
    if (!groups.has(key)) groups.set(key, group);
    group.push(fact);
  }
  return [...groups.values()].map((group) => {
    const { courseKey, courseName, holeCount } = group[group.length - 1];
    const comparability = `${courseKey} · ${holeCount}-hole rounds · all recorded tees`;
    const { value: _, ...sample } = measure(group.map((fact) => outcome(1, fact.evidence, fact.provenance)), "rounds", comparability);
    const scoreToPar = measure(group.map((fact) => {
      const completeScores = fact.provenance === "aggregate-round"
        ? fact.aggregate.holesPlayed === holeCount
        : fact.holes.length === holeCount && fact.holes.every((hole) => hole.score !== null && hole.par !== null);
      return outcome(completeScores ? finiteNumber(getScoreToPar(records.get(fact.evidence.id)!)) : null, fact.evidence, fact.provenance);
    }), "strokes to par", `${comparability} · full score and par required`);
    const puttsPerHole = measure(group.flatMap((fact) => {
      if (fact.provenance === "hole-record") return fact.holes.map((hole) => outcome(hole.putts, hole.evidence, fact.provenance));
      const putts = nonnegativeNumber(fact.aggregate.putts);
      const eligible = fact.aggregate.holesPlayed;
      return [{ eligible, total: eligible ? putts ?? 0 : 0, n: putts === null ? 0 : eligible, evidence: fact.evidence, provenance: fact.provenance }];
    }), "putts per hole", `${comparability} · recorded putts divided by covered holes`);
    const threePuttRate = measure(playedHoles(group).map((hole) => outcome(threePuttOutcome(hole), hole.evidence, "hole-record")),
      "proportion", `${comparability} · three-putts per recorded hole; hole records only`);
    const observed = scoreToPar.n;
    return {
      ...sample, courseKey: courseKey!, courseName, holeCount, scoreToPar, puttsPerHole, threePuttRate,
      tendency: { sufficient: observed >= 3, required: 3, observed, reason: `${observed} rounds with a complete score-to-par record; at least 3 needed for a tendency` }
    };
  });
}
