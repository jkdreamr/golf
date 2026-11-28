import { useMemo, useState } from "react";
import type { Round } from "../../domain/types";
import { approachEvidence } from "../../stats/explorer";
import { formatDate, formatPercent } from "../common";
import { routeHref } from "../shell/router";
import { DataTable, Instrument } from "./instrument";

const capitalize = (value: string) => value[0].toUpperCase() + value.slice(1);

export function MissCompass({ rounds, demo }: { rounds: Round[]; demo?: boolean }) {
  const [direction, setDirection] = useState("");
  const { eligible, outcomes, bins } = useMemo(() => approachEvidence(rounds), [rounds]);
  const ranked = [...bins].sort((a, b) => b.matches.length - a.matches.length);
  const current = bins.find((bin) => bin.direction === direction) ?? ranked[0];
  const byRound = new Map<string, { round: Round; count: number }>();
  for (const { round } of current.matches) {
    const item = byRound.get(round.id);
    if (item) item.count++;
    else byRound.set(round.id, { round, count: 1 });
  }
  const points = [...byRound.values()].reverse();
  return <Instrument title="Miss compass" takeaway={outcomes.length
    ? ranked[0].matches.length === ranked[1].matches.length ? "Two or more directions are tied for most common."
      : `${ranked[0].matches.length} of ${outcomes.length} recorded misses: ${ranked[0].direction}`
    : "Record an approach miss direction to see how you miss."}>
    {eligible > 0 && <p className="viz-legend">{outcomes.length}/{eligible} known misses have a direction. No shot locations are recorded.</p>}
    {outcomes.length > 0 && <>
      <div className="viz-compass" role="group" aria-label="Approach miss direction">
        {bins.map(({ direction, matches }) => <button key={direction} data-direction={direction} type="button"
          aria-pressed={current.direction === direction} onClick={() => setDirection(direction)}>
          <span>{capitalize(direction)}</span><strong>{matches.length}</strong>
          <span className="viz-compass-bar" aria-hidden="true"><i style={{ width: `${matches.length / outcomes.length * 100}%` }} /></span>
        </button>)}
      </div>
      <p className="viz-readout">{capitalize(current.direction)} · {formatPercent(current.matches.length / outcomes.length)} of recorded directions</p>
      {points.length > 0 && <DataTable title="Source rounds" columns={["Round", "Date", "Misses"]}
        rows={points.map(({ round, count }) => ({ key: round.id, cells: [<a href={routeHref(demo ? "demo" : "game", { round: round.id })}>{round.courseName}</a>, formatDate(round.startedAt), count] }))} />}
      <DataTable title="Approach data" columns={["Direction", "Count", "Share"]}
        rows={bins.map(({ direction, matches }) => ({ key: direction, cells: [capitalize(direction), matches.length, formatPercent(matches.length / outcomes.length)] }))} />
    </>}
  </Instrument>;
}
