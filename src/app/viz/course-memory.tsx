import { useState } from "react";
import { formatNumber } from "../common";
import type { CourseMemoryLayout } from "./data";
import { svgPoint, useScrub } from "./scrub";
import { VizData } from "./viz-data";
import "./viz.css";

export interface CourseMemoryProps {
  layout: CourseMemoryLayout;
}

const reading = (value: number | null, relative: boolean) =>
  value === null ? "Not recorded" : (relative && value > 0 ? "+" : "") + formatNumber(value, 2);

export function CourseMemory({ layout }: CourseMemoryProps) {
  const [holeNumber, setHoleNumber] = useState<number | null>(null);
  const { holes, record, usePar, roundCount } = layout;
  const lead = holes.reduce<(typeof holes)[number] | undefined>((best, hole) =>
    hole.value !== null && (best?.value == null || hole.value > best.value) ? hole : best, undefined);
  const current = holes.find((hole) => hole.holeNumber === holeNumber) ?? lead ?? holes[0];
  const selected = Math.max(0, holes.indexOf(current));
  const scrub = useScrub(holes.length, selected, (i) => setHoleNumber(holes[i].holeNumber));
  const maximum = holes.reduce((highest, { value }) => Math.max(highest, Math.abs(value ?? 0)), 1);
  const metric = usePar ? "Average to par" : "Average strokes";
  const sequences = holes.map(({ recorded }) => [...recorded].sort((a, b) =>
    Date.parse(a.round.startedAt) - Date.parse(b.round.startedAt)).slice(-12));
  return <div className="viz-memory" data-to-par={usePar || undefined}>
    <div className="viz-memory__heading">
      <p>{record.courseName} · {record.teeName} tees</p>
      <div className="viz-memory__reading" aria-live="polite">
        {current && <><strong>{reading(current.value, usePar)}</strong><span>Hole {current.holeNumber} · {metric}<br />{current.recorded.length}/{current.eligible} visits recorded</span></>}
      </div>
    </div>
    {current && <div className="viz-memory__control" tabIndex={0} role="slider" aria-label="Select course hole"
      aria-valuemin={1} aria-valuemax={holes.length} aria-valuenow={selected + 1}
      aria-valuetext={`Hole ${current.holeNumber}: ${reading(current.value, usePar)}; ${current.recorded.length} of ${current.eligible} visits recorded`}
      onKeyDown={scrub.key}>
      {[holes.slice(0, 9), holes.slice(9)].filter((row) => row.length).map((row, rowIndex) =>
        <div className="viz-memory__nine" key={row[0].holeNumber}>
          <span className="viz-memory__nine-name">{rowIndex === 0 ? "Out" : "In"}</span>
          <svg viewBox="0 0 216 102" preserveAspectRatio="none" aria-hidden="true"
            {...scrub.surface((event) => {
              const p = svgPoint(event);
              return p ? rowIndex * 9 + Math.min(row.length - 1, Math.max(0, Math.floor(p.x / 24))) : null;
            })}>
            <path d="M0 33H216" className="viz-memory__zero" />
            {row.map((hole, i) => {
              const value = hole.value;
              const length = value === null ? 0 : Math.abs(value) / maximum * 27;
              const below = value !== null && value < 0;
              return <g key={hole.holeNumber} transform={`translate(${i * 24} 0)`}>
                {hole === current && <rect width="24" height="102" className="viz-memory__selected" />}
                {value === null ? <path d="M7 31l10 4m-10 0 10-4" className="viz-memory__unknown" />
                  : value === 0 ? <rect x="7" y="32" width="10" height="2" className="viz-memory__even" />
                    : <rect x="3" y={below ? 33 : 33 - length} width="18" height={length}
                      className={below ? "viz-memory__under" : "viz-memory__over"} />}
                {usePar && sequences[rowIndex * 9 + i].map(({ round, hole: visit }, j) => {
                  const result = visit.score! - visit.par!;
                  const cx = 5 + j % 4 * 4.6;
                  const cy = 72 + Math.floor(j / 4) * 8;
                  return result === 0
                    ? <path key={round.id} d={`M${cx - 1.5} ${cy}h3`} className="viz-memory__visit-even" />
                    : <circle key={round.id} cx={cx} cy={cy} r="1.4"
                      className={result > 0 ? "viz-memory__visit-over" : "viz-memory__visit-under"} />;
                })}
              </g>;
            })}
          </svg>
          <div className="viz-memory__numbers" aria-hidden="true">{row.map((hole) =>
            <span key={hole.holeNumber} data-selected={hole === current || undefined}>{hole.holeNumber}</span>
          )}</div>
        </div>)}
    </div>}
    <p className="viz-legend">{roundCount} rounds · {usePar ? "Over par above the line; under par below" : "Bar height shows strokes"} · × Not recorded</p>
    {usePar && <p className="viz-legend">Last 12 scored visits: ● Over par · ○ Under par · – Even</p>}
    <VizData label="Hole data">
      <table><caption>{metric} · {roundCount} rounds</caption>
        <thead><tr><th scope="col">Hole</th><th scope="col">Average</th><th scope="col">Recorded visits</th></tr></thead>
        <tbody>{holes.map((hole) => <tr key={hole.holeNumber}><th scope="row">{hole.holeNumber}</th>
          <td>{reading(hole.value, usePar)}</td><td>{hole.recorded.length}/{hole.eligible}</td></tr>)}</tbody>
      </table>
    </VizData>
  </div>;
}
