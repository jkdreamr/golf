import type { HoleRecord, Round } from "../../domain/types";
import { getScoreToPar, summarizePerformance } from "../../stats/engine";
import { holePatterns } from "../../stats/explorer";

export function signatureFacts(hole: HoleRecord) {
  const { played, score, par, putts, greenInRegulation, approachMiss } = hole;
  return {
    score: played ? score : null,
    par: played ? par : null,
    relative: played && score !== null && par !== null ? score - par : null,
    putts: played ? putts : null,
    miss: played && greenInRegulation !== true ? approachMiss : null
  };
}

export type CourseMemoryLayout = ReturnType<typeof holePatterns>[number];

export function scoringTerrain(rounds: readonly Round[], label: (date: string) => string) {
  const complete = rounds.filter(({ status }) => status === "complete");
  const scored = complete.flatMap(({ holes }) => holes.filter(({ played, score }) => played && score !== null));
  const totals = complete.flatMap(({ aggregate }) => aggregate && aggregate.strokes !== null ? [aggregate] : []);
  const toPar = scored.length + totals.length > 0 && scored.every(({ par }) => par !== null) && totals.every(({ par }) => par !== null);
  const points = [...complete].sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt)).flatMap((round) => {
    const { scoring } = summarizePerformance([round]);
    if (scoring.average === null || !scoring.recorded) return [];
    const total = toPar ? getScoreToPar(round) : scoring.total;
    if (total === null) return [];
    return [{ id: round.id, timestamp: Date.parse(round.startedAt), label: label(round.startedAt),
      detail: round.courseName, value: total / scoring.recorded, recorded: scoring.recorded }];
  });
  return { points, toPar };
}
