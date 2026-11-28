import type { Round } from "../../domain/types";
import { getScoreToPar, summarizePerformance } from "../../stats/engine";
import { formatDate } from "../common";
import type { MetricId } from "./filters";

export interface ChartPoint {
  round: Round;
  value: number;
  recorded: number;
}

export function valueForRound(round: Round, metric: MetricId): { value: number | null; recorded: number } {
  const summary = summarizePerformance([round]);
  const stat = ({ scoring: summary.scoring, fir: summary.fairways, gir: summary.greens, scrambling: summary.scrambling, putts: summary.putts, penalties: summary.penalties } as Record<string, typeof summary.scoring | typeof summary.fairways>)[metric];
  if (stat) return { value: "average" in stat ? stat.average : stat.percentage, recorded: stat.recorded };
  const values = round.holes
    .flatMap((hole) => {
      const value = hole.customValues[metric];
      return hole.played && (typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value))) ? [Number(value)] : [];
    });
  return { value: values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null, recorded: values.length };
}

export function scoringToPar(rounds: Round[]) {
  const scored = rounds.flatMap((round) => round.holes.filter((hole) => hole.played && hole.score !== null));
  const aggregates = rounds.flatMap((round) => round.aggregate && round.aggregate.strokes !== null ? [round.aggregate] : []);
  return scored.length + aggregates.length > 0 && scored.every((hole) => hole.par !== null) && aggregates.every((fact) => fact.par !== null);
}

export function scoringPoint(round: Round, toPar: boolean) {
  const stat = valueForRound(round, "scoring");
  if (!toPar) return stat;
  const total = getScoreToPar(round);
  return { value: total === null ? null : total / stat.recorded, recorded: stat.recorded };
}

export function chartDatum(point: ChartPoint) {
  return { id: point.round.id, timestamp: Date.parse(point.round.startedAt), label: formatDate(point.round.startedAt, { month: "short", day: "numeric" }), detail: point.round.courseName, value: point.value, recorded: point.recorded };
}

export function byRoundDate(a: Round, b: Round) {
  return Date.parse(a.startedAt) - Date.parse(b.startedAt);
}
