import { useMemo } from "react";
import type { PracticeSession, Round } from "../../domain/types";
import { performanceProfile } from "../../stats/profile";
import type { MeanEstimate, RateEstimate } from "../../stats/uncertainty";
import { formatNumber, formatPercent } from "../common";

function Estimate({ label, estimate, unit }: { label: string; estimate: MeanEstimate | RateEstimate; unit: string }) {
  const value = "rate" in estimate ? estimate.rate : estimate.mean;
  if (value === null) return null;
  const format = "rate" in estimate ? formatPercent : formatNumber;
  return <div className="pin-row">
    <dt>{label}</dt><dd>{format(value)} · {estimate.n} {estimate.n === 1 ? unit.slice(0, -1) : unit}
      {estimate.sample === "early" && " · Early sample"}
      {estimate.interval && <small className="pin-row__copy">95% interval: {format(estimate.interval.low)} to {format(estimate.interval.high)}</small>}
    </dd>
  </div>;
}

export function PersonalProfile({ rounds, sessions }: { rounds: Round[]; sessions: PracticeSession[] }) {
  const profile = useMemo(() => performanceProfile(rounds, sessions), [rounds, sessions]);
  if (profile.tier === "none") return <p>No rounds with recorded scores in this view.</p>;
  const { scoring, driving, approach, shortGame, putting } = profile;
  return <section aria-label="Personal performance profile">
    {scoring.per18.n === 0 && <p>Scoring per 18 needs at least nine holes with a score and par in one round.</p>}
    <dl className="pin-group">
      <Estimate label="Score to par per 18" estimate={scoring.per18} unit="rounds" />
      <Estimate label="Fairways hit" estimate={driving.fairways} unit="fairway results" />
      <Estimate label="Greens in regulation" estimate={approach.greens} unit="green results" />
      <Estimate label="Scrambling" estimate={shortGame.scrambling} unit="scrambling results" />
      <Estimate label="Putts per 18" estimate={putting.per18} unit="rounds" />
    </dl>
    {putting.expectedByDistance.some(({ value }) => value.n > 0) && <>
      <h3>Recorded putts by first-putt distance</h3>
      <dl className="pin-group">{putting.expectedByDistance.map(({ label, value }) =>
        <Estimate key={label} label={label} estimate={value} unit="holes" />)}</dl>
    </>}
  </section>;
}
