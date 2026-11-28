import { useMemo, useState } from "react";
import type { PracticeSession, Round } from "../../domain/types";
import { firstPuttResults, practiceResults } from "../../stats/explorer";
import { formatPercent } from "../common";
import { Segmented } from "../ui/primitives";
import { DataTable, Instrument, Selector } from "./instrument";
import { wilson } from "./instrument-data";

type Bucket = { key: string; label: string; hits: number; recorded: number; eligible: number; feet: number };
const courseLabel = (min: number, max: number) => max === Infinity ? `Over ${min} ft` : min ? `Over ${min} to ${max} ft` : `Up to ${max} ft`;

export function PuttingProfile({ rounds, sessions }: { rounds: Round[]; sessions: PracticeSession[] }) {
  const [source, setSource] = useState("practice");
  const [selection, setSelection] = useState("");
  const practice = useMemo<Bucket[]>(() => [...practiceResults(sessions).putting]
    .sort(([a], [b]) => a - b).map(([feet, facts]) => ({ ...facts, feet, key: String(feet), label: `${feet} ft` })), [sessions]);
  const course = useMemo<Bucket[]>(() => firstPuttResults(rounds).filter((row) => row.eligible)
    .map(({ min, max, ...facts }, i) => ({ ...facts, key: String(i), label: courseLabel(min, max), feet: i })), [rounds]);
  const rows = source === "practice" ? practice : course;
  const current = rows.find(({ key }) => key === selection) ?? rows.find(({ recorded }) => recorded) ?? rows[0];
  const min = rows[0]?.feet ?? 0;
  const span = (rows.at(-1)?.feet ?? 0) - min;
  const x = (feet: number) => span ? 35 + (feet - min) / span * 315 : 192;
  const y = (rate: number) => 150 - rate * 132;
  const plotted = rows.flatMap((row) => {
    const interval = wilson(row.hits, row.recorded);
    return interval ? [{ ...row, x: x(row.feet), y: y(row.hits / row.recorded), interval }] : [];
  });
  const points = (list: typeof plotted, coord: (point: typeof plotted[number]) => number) => list.map((point) => `${point.x},${coord(point)}`).join(" ");
  const interval = (hits: number, n: number) => wilson(hits, n)?.map(formatPercent).join("–") ?? "—";
  return <Instrument title="Putting profile" takeaway={current?.recorded
    ? `${formatPercent(current.hits / current.recorded)} ${source === "practice" ? "made" : "holed in one"} · ${current.hits} of ${current.recorded} ${source === "practice" ? "at " : "from "}${current.label.toLowerCase()}`
    : current ? "No outcome recorded for this distance." : source === "practice" ? "Finish a putting ladder to see make rates." : "Record a numeric First putt distance in feet and a putt count."}>
    <Segmented label="Putting source" value={source} onChange={(value) => { setSource(value); setSelection(""); }}
      options={[{ id: "practice", label: "Practice" }, { id: "course", label: "On course" }]} />
    {current && <>
      <div className="viz-plot">
        <svg viewBox="0 0 370 171" aria-hidden="true">
          {[0, .5, 1].map((rate) => <g key={rate}><line x1="34" x2="352" y1={y(rate)} y2={y(rate)} /><text x="30" y={y(rate) + 3} textAnchor="end">{rate * 100}%</text></g>)}
          <line className="viz-guide" x1={x(current.feet)} x2={x(current.feet)} y1="12" y2="153" />
          {plotted.length > 1 && <>
            <polygon className="viz-band" points={points(plotted, ({ interval }) => y(interval[1])) + " " + points([...plotted].reverse(), ({ interval }) => y(interval[0]))} />
            <polyline className="viz-trace" points={points(plotted, (point) => point.y)} />
          </>}
          {plotted.map((point) => <g key={point.key}>
            <line className="viz-whisker" x1={point.x} x2={point.x} y1={y(point.interval[0])} y2={y(point.interval[1])} />
            <circle className="viz-dot" data-current={point.key === current.key} cx={point.x} cy={point.y} r="4" />
          </g>)}
          <text x="35" y="167">{rows[0].label}</text>
          {rows.length > 1 && <text x="350" y="167" textAnchor="end">{rows.at(-1)?.label}</text>}
        </svg>
      </div>
      <Selector label="Distance" options={rows.map(({ key, label }) => [key, label])} value={current.key} onChange={setSelection} />
      <p className="viz-legend">{current.recorded}/{current.eligible} outcomes recorded · 95% interval: {interval(current.hits, current.recorded)}. Line connects observations, not predictions.</p>
      <DataTable title="Putting data" columns={["Distance", "Made", "Recorded", "Eligible", "95% interval"]}
        rows={rows.map((row) => ({ key: row.key, cells: [row.label, row.hits, row.recorded, row.eligible, interval(row.hits, row.recorded)] }))} />
    </>}
  </Instrument>;
}
