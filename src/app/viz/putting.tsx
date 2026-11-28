import { useId, useMemo, useState } from "react";
import type { PracticeSession, Round } from "../../domain/types";
import { practiceResults } from "../../stats/explorer";
import { formatPercent } from "../common";
import { monotoneCurve } from "../ui/chart-curve";
import { Segmented } from "../ui/primitives";
import { DataTable, Instrument } from "./instrument";
import { wilson } from "./instrument-data";
import { RollingNumber } from "./motion";
import { coursePuttingBuckets, nearestDistance, type PuttingBucket } from "./putting-data";
import { svgPoint, useScrub } from "./scrub";

const left = 44, right = 394, top = 27, bottom = 240;
const cupY = 133;
const rates = [1, .75, .5, .25, 0];
const rate = ({ hits, recorded }: PuttingBucket) => recorded ? hits / recorded : null;
const interval = ({ hits, recorded }: PuttingBucket) => wilson(hits, recorded)?.map(formatPercent).join("–") ?? "—";
const y = (fraction: number) => bottom - fraction * (bottom - top);

function PuttingSurface({ rows, active, select, course }: {
  rows: PuttingBucket[]; active: number; select: (i: number) => void; course: boolean;
}) {
  const clipId = useId();
  const scrub = useScrub(rows.length, active, select);
  const domain = Math.max(course ? 40 : 20, ...rows.map(({ feet }) => feet ?? 0));
  const step = Math.max(5, Math.ceil(domain / 40) * 5);
  const maxFeet = Math.ceil(domain / step) * step;
  const marks = Array.from({ length: Math.round(maxFeet / step) + 1 }, (_, i) => i * step);
  const x = (feet: number) => left + feet / maxFeet * (right - left);
  const plot = rows.flatMap((row) => {
    const bounds = wilson(row.hits, row.recorded);
    return row.feet !== null && bounds ? [{ ...row, feet: row.feet, bounds, rate: row.hits / row.recorded }] : [];
  });
  const positions = plot.map(({ feet }) => feet);
  const observed = monotoneCurve(plot.map(({ rate }) => rate), positions).path(x, y);
  const upper = monotoneCurve(plot.map(({ bounds }) => bounds[1]), positions).path(x, y);
  const lower = monotoneCurve(plot.map(({ bounds }) => bounds[0]).reverse(), positions.map((feet) => -feet).reverse())
    .path((feet) => x(-feet), y).replace(/^M/, "L");
  const current = rows[active];
  const selected = plot.find(({ key }) => key === current.key);
  const cursor = current.feet === null ? null : x(current.feet);
  const pointer = scrub.surface((event) => {
    const point = svgPoint(event);
    return point ? nearestDistance(rows, (point.x - left) / (right - left) * maxFeet, active) : null;
  });
  return <div className="viz-putting-plot">
    <svg viewBox="0 0 410 284" aria-hidden="true" data-testid="putting-plot" {...pointer}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) pointer.onPointerMove(event);
      }}>
      <defs>
        <clipPath id={clipId}><rect x={left} y={top} width={right - left} height={bottom - top} rx="10" /></clipPath>
      </defs>
      <rect className="viz-putting-green" x={left} y={top} width={right - left} height={bottom - top} rx="10" />
      <g className="viz-putting-arcs" clipPath={`url(#${clipId})`}>
        {marks.slice(1).map((feet) => <circle key={feet} cx={left} cy={cupY} r={x(feet) - left} />)}
      </g>
      <g className="viz-putting-axis">
        <text className="viz-putting-axis-title" x={left} y={top - 11}>Make rate</text>
        {rates.map((fraction) => <g key={fraction}>
          <line x1={left} x2={right} y1={y(fraction)} y2={y(fraction)} />
          <text x={left - 10} y={y(fraction)} dy=".32em" textAnchor="end">{formatPercent(fraction)}</text>
        </g>)}
        {marks.map((feet, i) => <text key={feet} x={x(feet)} y={bottom + 17}
          textAnchor={i === marks.length - 1 ? "end" : "middle"}>{i === marks.length - 1 ? `${feet} ft` : feet}</text>)}
      </g>
      <g className="viz-putting-cup">
        <circle cx={left} cy={cupY} r="6.5" />
        <circle cx={left} cy={cupY} r="2.5" />
      </g>
      {plot.length > 1 && <>
        <path className="viz-putting-band" d={upper + lower + "Z"} />
        <path className="viz-putting-curve" d={observed} pathLength={1} />
      </>}
      {plot.length === 1 && <line className="viz-putting-interval" x1={x(plot[0].feet)} x2={x(plot[0].feet)}
        y1={y(plot[0].bounds[0])} y2={y(plot[0].bounds[1])} />}
      {cursor !== null && <g className="viz-putting-cursor">
        <line x1={cursor} x2={cursor} y1={top} y2={bottom} />
        <path d={`M${cursor - 4} ${bottom + 2}H${cursor + 4}L${cursor} ${bottom + 7}Z`} />
      </g>}
      {selected && <circle className="viz-putting-halo" cx={x(selected.feet)} cy={y(selected.rate)}
        r={Math.min(11, 6.4 + Math.sqrt(selected.recorded) / 4)} />}
      {plot.map((point) => <circle key={point.key} className="viz-putting-point"
        cx={x(point.feet)} cy={y(point.rate)} r={Math.min(7, 2.4 + Math.sqrt(point.recorded) / 4)} />)}
    </svg>
    <label className="viz-range viz-putting-range">
      <span>Distance</span><span aria-hidden="true">{current.shortLabel}</span>
      <input type="range" min={0} max={Math.max(1, rows.length - 1)} value={active} disabled={rows.length < 2}
        aria-valuetext={current.label} onChange={(event) => select(event.currentTarget.valueAsNumber)} />
    </label>
  </div>;
}

export function PuttingProfile({ rounds, sessions }: { rounds: Round[]; sessions: PracticeSession[] }) {
  const [source, setSource] = useState("practice");
  const [selection, setSelection] = useState("");
  const practice = useMemo<PuttingBucket[]>(() => [...practiceResults(sessions).putting]
    .sort(([a], [b]) => a - b).map(([feet, facts]) => ({ ...facts, feet, key: String(feet), label: `${feet} ft`, shortLabel: `${feet} ft` })), [sessions]);
  const course = useMemo(() => coursePuttingBuckets(rounds), [rounds]);
  const onCourse = source === "course";
  const rows = onCourse ? course : practice;
  const found = rows.findIndex(({ key }) => key === selection);
  const halfway = rows.findIndex((row) => row.recorded >= 8 && Math.abs(row.hits / row.recorded - .5) <= .05);
  const anchor = halfway >= 0 ? halfway : rows.findIndex(({ recorded }) => recorded);
  const active = found >= 0 ? found : Math.max(0, anchor);
  const current = rows[active];
  const currentRate = current ? rate(current) : null;
  const select = (index: number) => { if (rows[index]) setSelection(rows[index].key); };
  const lead = rows[anchor];
  const takeaway = halfway >= 0 ? `About half from ${rows[halfway].shortLabel}`
    : lead && !onCourse && lead.recorded >= 12 && lead.hits / lead.recorded >= .9 ? `Reliable at ${lead.label}`
    : lead ? `${formatPercent(rate(lead))} ${onCourse ? lead.label.toLowerCase() : `at ${lead.label}`}`
    : rows.length ? "No outcomes recorded" : onCourse ? "Record first-putt distances" : "Finish a putting ladder";
  const location = (row: PuttingBucket) => row.open && row.feet !== null ? ` · mean ${Math.round(row.feet)} ft` : "";
  return <Instrument title="Putting profile" takeaway={takeaway}>
    <Segmented label="Putting source" value={source} onChange={(value) => { setSource(value); setSelection(""); }}
      options={[{ id: "practice", label: "Practice" }, { id: "course", label: "On course" }]} />
    {current && <>
      <div className="viz-instrument-split viz-putting-layout">
        <PuttingSurface rows={rows} active={active} select={select} course={onCourse} />
        <div className="viz-putting-panel">
          <div className="viz-putting-reading" aria-live="polite">
            <div><strong>{currentRate === null ? "—" : <RollingNumber value={currentRate} format={formatPercent} />}</strong>
              <span>{onCourse ? "Holed in one" : "Made"} · {current.label}{location(current)}</span></div>
            <p>{currentRate !== null && <>{current.hits} of {current.recorded} {onCourse ? "holed" : "made"} · </>}{current.recorded}/{current.eligible} outcomes recorded</p>
            {currentRate !== null && <p>95% interval {interval(current)}{current.threePutts !== undefined
              && ` · ${formatPercent(current.threePutts / current.recorded)} 3+ putts`}</p>}
          </div>
          <ul className="viz-putting-distances" aria-label={onCourse ? "Distance bands" : "Measured distances"}>
            {rows.map((row, index) => <li key={row.key}>
              <button type="button" aria-label={row.label} aria-pressed={index === active} onClick={() => select(index)}>
                <span>{row.shortLabel}</span><span>n {row.recorded}</span><strong>{formatPercent(rate(row))}</strong>
              </button>
            </li>)}
          </ul>
        </div>
      </div>
      <DataTable title="Putting data" columns={["Distance", "Made", "Recorded", "Eligible", "95% interval", ...(onCourse ? ["3+ putts"] : [])]}
        rows={rows.map((row) => ({ key: row.key, cells: [row.label + location(row), row.hits, row.recorded, row.eligible, interval(row),
          ...(onCourse ? [row.threePutts ?? "—"] : [])] }))} />
    </>}
  </Instrument>;
}
