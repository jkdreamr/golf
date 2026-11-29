import { useMemo, useState, type KeyboardEvent } from "react";
import type { MissDirection, Round } from "../../domain/types";
import { approachEvidence } from "../../stats/explorer";
import { formatDate, formatPercent } from "../common";
import { routeHref } from "../shell/router";
import { DataTable, Instrument } from "./instrument";
import { RollingNumber } from "./motion";
import { svgPoint, useScrub } from "./scrub";

const capitalize = (value: string) => value[0].toUpperCase() + value.slice(1);
type Direction = NonNullable<MissDirection>;
const directions = ["long", "right", "short", "left", "other"] as const;
const center = 204;
const outer = 166;
const pinRadius = 10;
const innerGap = 2;
const halfAngle = Math.PI / 5.5;
const angles = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];
const scaleMarks = [.1, .25, .5, 1];

function polar(radius: number, angle: number) {
  return [center + radius * Math.cos(angle), center + radius * Math.sin(angle)];
}

function wedge(radius: number, angle: number, inner = 0) {
  const start = polar(radius, angle - halfAngle);
  const end = polar(radius, angle + halfAngle);
  const base = polar(inner, angle - halfAngle);
  const heel = polar(inner, angle + halfAngle);
  return `M${base.join(" ")}L${start.join(" ")}A${radius} ${radius} 0 0 1 ${end.join(" ")}L${heel.join(" ")}A${inner} ${inner} 0 0 0 ${base.join(" ")}Z`;
}

function disc(radius: number) {
  return `M${center - radius} ${center}a${radius} ${radius} 0 1 0 ${radius * 2} 0a${radius} ${radius} 0 1 0 ${-radius * 2} 0Z`;
}

function activate(event: KeyboardEvent<SVGPathElement>, select: () => void) {
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  select();
}

export function MissCompass({ rounds, demo }: { rounds: Round[]; demo?: boolean }) {
  const [direction, setDirection] = useState<Direction>();
  const { eligible, outcomes, bins } = useMemo(() => approachEvidence(rounds), [rounds]);
  const ranked = [...bins].sort((a, b) => b.matches.length - a.matches.length);
  const current = bins.find((bin) => bin.direction === direction) ?? ranked[0];
  const byRound = new Map<string, { round: Round; count: number }>();
  for (const { round } of current.matches) {
    const item = byRound.get(round.id);
    if (item) item.count++;
    else byRound.set(round.id, { round, count: 1 });
  }
  const points = [...byRound.values()].sort((a, b) => b.round.startedAt.localeCompare(a.round.startedAt));
  const total = outcomes.length;
  const share = (count: number) => total ? count / total : 0;
  const otherShare = share(bins.find((bin) => bin.direction === "other")!.matches.length);
  const ringRadius = Math.sqrt(pinRadius ** 2 + outer ** 2 * otherShare * halfAngle / Math.PI);
  const wedgeBase = ringRadius + innerGap;
  const countLabel = (count: number) => `${count} ${count === 1 ? "miss" : "misses"}`;
  const sourceLink = (round: Round) => routeHref(demo ? "demo" : "game", { round: round.id });
  const scrub = useScrub(directions.length, directions.indexOf(current.direction), (i) => setDirection(directions[i]));
  return <Instrument title="Miss compass">
    <div className="viz-instrument-split viz-compass-layout">
      <div className="viz-compass-plot" role="group" aria-label="Approach miss direction">
        <svg viewBox="0 12 408 384" aria-hidden={total ? undefined : true}
          {...(total ? scrub.surface((event) => {
            const point = svgPoint(event);
            if (!point) return null;
            const x = point.x - center, y = point.y - center;
            if (Math.hypot(x, y) <= 36) return 4;
            const angle = Math.atan2(y, x);
            return (Math.round(angle / (Math.PI / 2)) + 5) % 4;
          }) : {})}>
          <g className="viz-compass-grid" aria-hidden="true">
            <path d="M38 204H370M204 38V370" />
            {scaleMarks.map((ratio) => <circle key={ratio} cx={center} cy={center} r={outer * Math.sqrt(ratio)} />)}
            {[.25, .5].map((ratio) => {
              const [x, y] = polar(outer * Math.sqrt(ratio), -Math.PI * .75);
              return <text key={ratio} x={x} y={y} textAnchor="middle" dominantBaseline="central">{formatPercent(ratio)}</text>;
            })}
          </g>
          {total > 0 && directions.map((item, i) => {
            const count = bins.find((bin) => bin.direction === item)!.matches.length;
            const ratio = share(count);
            const middle = item === "other";
            const radius = middle ? ringRadius : Math.sqrt(wedgeBase ** 2 + outer ** 2 * ratio);
            const angle = angles[i];
            const offset = Math.max(radius, 50) + 15;
            const [tipX, tipY] = middle ? [center + 65, center + 66] : polar(offset, angle);
            const x = Math.min(375, Math.max(33, tipX));
            const y = Math.min(376, tipY);
            const [leaderX, leaderY] = polar(Math.max(14, radius + 2), Math.PI / 4);
            const selected = item === current.direction;
            const select = () => setDirection(item);
            const anchor = middle ? "start" : item === "right" ? x > 356 ? "end" : "start"
              : item === "left" ? x < 52 ? "start" : "end" : "middle";
            return <g key={item} className="viz-compass-sector" data-selected={selected} data-middle={middle || undefined} onClick={select}>
              <path className="viz-compass-wedge" d={middle ? disc(radius) : wedge(radius, angle, wedgeBase)} aria-hidden="true" />
              {middle && <path className="viz-compass-leader" aria-hidden="true" d={`M${leaderX} ${leaderY}L${x - 8} ${y - 4}`} />}
              <text aria-hidden="true" className="viz-compass-tip" x={x} y={y} textAnchor={anchor}>
                <tspan x={x} dy={item === "long" ? -12 : 0}>{formatPercent(ratio)}</tspan>
                <tspan x={x} dy="14">{capitalize(item)}</tspan>
              </text>
              <path className="viz-compass-hit" d={middle ? disc(36) : wedge(outer + 22, angle, 36)}
                role="button" tabIndex={0} aria-pressed={selected} onKeyDown={(event) => activate(event, select)}
                aria-label={`${capitalize(item)}, ${countLabel(count)}, ${formatPercent(ratio)}`} />
            </g>;
          })}
          <g className="viz-compass-pin" aria-hidden="true" transform={`translate(${center} ${center})`}>
            <circle r={pinRadius} />
            <path d="M-3 5V-6L5-3L-3 0" />
          </g>
        </svg>
      </div>
      <div className="viz-compass-panel">
        {!total && <p>No directions recorded</p>}
        {total > 0 && <div className="viz-compass-reading" aria-live="polite">
          <strong><RollingNumber value={share(current.matches.length)} format={formatPercent} /></strong>
          <p>{capitalize(current.direction)} · {current.matches.length} of {total} misses</p>
        </div>}
        <p className="viz-compass-coverage">{total} of {eligible} misses with direction</p>
        {points.length > 0 && <div className="viz-compass-sources">
          <h3>Recent rounds</h3>
          <ul>{points.slice(0, 3).map(({ round, count }) => <li key={round.id}>
            <a href={sourceLink(round)}><span>{round.courseName}<small>{formatDate(round.startedAt)}</small></span><span>{countLabel(count)}</span></a>
          </li>)}</ul>
        </div>}
      </div>
    </div>
    {total > 0 && <>
      {points.length > 0 && <DataTable title="Source rounds" columns={["Round", "Date", "Misses"]}
        rows={points.map(({ round, count }) => ({ key: round.id, cells: [<a href={sourceLink(round)}>{round.courseName}</a>, formatDate(round.startedAt), count] }))} />}
      <DataTable title="Approach data" columns={["Direction", "Count", "Share"]}
        rows={bins.map(({ direction, matches }) => ({ key: direction, cells: [capitalize(direction), matches.length, formatPercent(share(matches.length))] }))} />
    </>}
  </Instrument>;
}
