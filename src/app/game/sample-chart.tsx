import type { Round } from "../../domain/types";
import { Icon, formatNumber } from "../common";
import { weightedAverage } from "../ui/chart";
import { byRoundDate, scoringPoint, scoringToPar } from "./chart-data";

export function ScoringTrendCard({ rounds, href }: { rounds: Round[]; href: string }) {
  const recent = rounds.filter((round) => round.status === "complete" && scoringPoint(round, false).recorded > 0)
    .sort(byRoundDate).slice(-5);
  const toPar = scoringToPar(recent);
  const points = recent.flatMap((round) => {
    const { value, recorded } = scoringPoint(round, toPar);
    return value === null ? [] : [{ value, recorded }];
  });
  const average = weightedAverage(points);
  const values = points.map(({ value }) => value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const sparkline = values.length > 1 ? values.map((value, index) => [
    4 + (index / (values.length - 1)) * 124,
    high === low ? 28 : 48 - ((value - low) / (high - low)) * 40
  ].join(",")).join(" ") : null;
  const single = recent.length === 1 ? scoringPoint(recent[0], false) : null;
  const onParBasis = !single && toPar;
  const score = single?.value != null ? formatNumber(single.value * single.recorded, 0)
    : average === null ? null : formatNumber(average * 18);
  const basis = single ? `Strokes · ${single.recorded} scored` : onParBasis ? "To par per 18" : "Strokes per 18";

  return <a className="history-headline" href={href}>
    <div className="history-headline__reading">
      <h2>Scoring trend</h2>
      <div>{score === null ? <small>No scored rounds</small> : <>
        <strong>{onParBasis && average !== null && average > 0 ? "+" : ""}{score}</strong>
        <small>{basis}</small>
      </>}</div>
    </div>
    {sparkline && <svg className="history-headline__sparkline" viewBox="0 0 132 56" role="img" aria-label="Recent scoring history">
      <polyline points={sparkline} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>}
    <Icon name="chevron" size={16} />
  </a>;
}
