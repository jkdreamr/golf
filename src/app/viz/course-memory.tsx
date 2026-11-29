import { lazy, Suspense, useEffect, useMemo, useState, type CSSProperties } from "react";
import { getCoursePack, osmCopyright, type CoursePack } from "../../data/course-catalog";
import { formatDate, formatNumber } from "../common";
import { routeHref } from "../shell/router";
import { memoryGlyph, memoryScale, memoryVisits } from "./course-memory-data";
import type { CourseMemoryLayout } from "./data";
import { RollingNumber } from "./motion";
import { svgPoint, useScrub } from "./scrub";
import { VizData } from "./viz-data";
import "./viz.css";

export interface CourseMemoryProps {
  layout: CourseMemoryLayout;
}

const reading = (value: number | null, relative: boolean, precision = 2) =>
  value === null ? "Not recorded" : (relative && value > 0 ? "+" : "") + formatNumber(value, precision);

const HoleDiagram = lazy(() => import("./memory-hole-diagram"));

function MemoryDiorama({ id, hole, value }: { id: string; hole: number; value: string }) {
  const [opened, setOpened] = useState(false);
  const [pack, setPack] = useState<CoursePack>();
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    if (!opened) return;
    let current = true;
    void getCoursePack(id).then(({ pack }) => { if (current) setPack(pack); }, () => { if (current) setUnavailable(true); });
    return () => { current = false; };
  }, [id, opened]);
  const geometry = pack?.holes.find(({ number }) => number === hole);
  return <details className="viz-memory-map" onToggle={(event) => { if (event.currentTarget.open) setOpened(true); }}>
    <summary>Hole Diorama</summary>
    {opened && (geometry ? <figure>
      <div className="viz-memory-map__art">
        <Suspense fallback={<p>Loading Hole Diorama…</p>}><HoleDiagram key={hole} hole={geometry} /></Suspense>
        <figcaption>Hole {hole} · {value}</figcaption>
      </div>
      <a href={osmCopyright}>© OpenStreetMap Contributors</a>
    </figure> : <p>{pack || unavailable ? "No mapped geometry for this hole." : "Loading Hole Diorama…"}</p>)}
  </details>;
}

export function CourseMemory({ layout }: CourseMemoryProps) {
  const [holeNumber, setHoleNumber] = useState<number | null>(null);
  const { holes, record, usePar, roundCount } = layout;
  const lead = holes.reduce<(typeof holes)[number] | undefined>((best, hole) =>
    hole.value !== null && (best?.value == null || hole.value > best.value) ? hole : best, undefined);
  const current = holes.find((hole) => hole.holeNumber === holeNumber) ?? lead ?? holes[0];
  const selected = Math.max(0, holes.indexOf(current));
  const scrub = useScrub(holes.length, selected, (i) => setHoleNumber(holes[i].holeNumber));
  const { y, seam } = memoryScale(holes.map(({ value }) => value));
  const metric = usePar ? "Average to par" : "Average strokes";
  const sequences = useMemo(() => holes.map(({ recorded }) => memoryVisits(recorded, usePar)), [holes, usePar]);
  const longest = record.holes.reduce((max, { yardage }) => yardage !== null && Number.isFinite(yardage) ? Math.max(max, yardage) : max, 0);
  const layoutHoles = new Map(record.holes.map((hole) => [hole.number, hole]));
  const currentHole = current && layoutHoles.get(current.holeNumber);
  const visits = sequences[selected];
  return <div className="viz-memory">
    <p className="viz-memory__name">{record.courseName} · {record.teeName} tees</p>
    <div className="viz-memory__layout">
    {current && <div className="viz-memory__control">
      {[holes.slice(0, 9), holes.slice(9)].filter((row) => row.length).map((row, rowIndex) =>
        <div className="viz-memory__nine" key={row[0].holeNumber}>
          <div className="viz-memory__nine-name"><span>{rowIndex === 0 ? "Front nine" : "Back nine"}</span>
            <span>{usePar ? "Par seam" : "Zero strokes"}</span></div>
          <svg viewBox="0 0 216 102" preserveAspectRatio="none" aria-hidden="true"
            {...scrub.surface((event) => {
              const p = svgPoint(event);
              return p ? rowIndex * 9 + Math.min(row.length - 1, Math.max(0, Math.floor(p.x / 24))) : null;
            })}>
            <path d={`M0 ${seam}H${row.length * 24}`} className="viz-memory__zero" />
            {row.map((hole, i) => {
              const { value, holeNumber } = hole;
              const shape = layoutHoles.get(holeNumber);
              const glyph = memoryGlyph(shape?.par ?? null, shape?.yardage ?? null, longest);
              const height = y(value ?? 0);
              const index = rowIndex * 9 + i;
              return <g key={hole.holeNumber} transform={`translate(${i * 24} 0)`}>
                {hole === current && <rect width="24" height="102" rx="2" className="viz-memory__selected" />}
                <rect className="viz-memory__glyph" data-unknown={!glyph.knownPar} x={12 - glyph.width / 2} y="8" width={glyph.width} height="5" rx="2.5" />
                {value === null ? <path d={`M9 ${seam}h6`} className="viz-memory__unknown" /> :
                  <g className="viz-memory__mark" style={{ "--memory-delay": `${index * 24}ms`, "--memory-seam": `${seam}px` } as CSSProperties}>
                    <path className="viz-memory__stem" d={`M12 ${seam}V${height}`} />
                    <path className="viz-memory__dot" d={`M12 ${height}h.001`} />
                  </g>}
                {sequences[index].recent.map(({ round, value: visit }, j) => {
                  const cx = 5 + j % 4 * 4.6, cy = 86 + Math.floor(j / 4) * 6;
                  return <path key={round.id} d={`M${cx} ${cy}h.001`} className="viz-memory__visit"
                    data-result={usePar ? Math.sign(visit) : 0} />;
                })}
              </g>;
            })}
          </svg>
          <div className="viz-memory__numbers" aria-hidden="true">{row.map((hole) =>
            <span key={hole.holeNumber} data-selected={hole === current || undefined}>{hole.holeNumber}</span>
          )}</div>
        </div>)}
      <input {...scrub.range("Select course hole", `Hole ${current.holeNumber}: ${reading(current.value, usePar)}; ${current.recorded.length} of ${current.eligible} visits recorded`, 1)} />
    </div>}
    {current && visits && <aside className="viz-memory__panel" aria-label="Selected hole">
      <div className="viz-memory__reading" aria-live="polite">
        <h3>Hole {current.holeNumber} · {metric}</h3>
        <strong data-score={usePar && current.value !== null ? Math.sign(current.value) : 0}>
          {current.value === null ? reading(null, usePar) : <RollingNumber value={current.value} format={(value) => reading(value, usePar)} />}
        </strong>
        <p>{current.recorded.length} of {current.eligible} visits recorded</p>
        {currentHole && (currentHole.par !== null || currentHole.yardage !== null) && <p>{[currentHole.par !== null && `Par ${currentHole.par}`,
          currentHole.yardage !== null && `${currentHole.yardage} yd`].filter(Boolean).join(" · ")}</p>}
      </div>
      {visits.best !== null && <dl className="viz-memory__extremes">
        <div><dt>Best</dt><dd>{reading(visits.best, usePar, 0)}</dd></div>
        <div><dt>Worst</dt><dd>{reading(visits.worst, usePar, 0)}</dd></div>
      </dl>}
      {visits.recent.length > 0 && <div className="viz-memory__recent"><h4>Recent visits</h4>
        <ol>{visits.recent.slice(0, 5).map(({ round, value }) => <li key={round.id}>
          <a href={routeHref("history", { round: round.id })}><time dateTime={round.startedAt}>{formatDate(round.startedAt)}</time></a>
          <span>{reading(value, usePar, 0)}</span>
        </li>)}</ol>
      </div>}
    </aside>}
    </div>
    {current && record.catalogCourseId && record.catalogLayout &&
      <MemoryDiorama key={record.catalogCourseId} id={record.catalogCourseId} hole={current.holeNumber}
        value={`${reading(current.value, usePar)} · ${metric} · ${current.recorded.length} Recorded`} />}
    <VizData label="Hole data">
      <table><caption>{metric} · {roundCount} rounds</caption>
        <thead><tr><th scope="col">Hole</th><th scope="col">Average</th><th scope="col">Recorded visits</th></tr></thead>
        <tbody>{holes.map((hole) => <tr key={hole.holeNumber}><th scope="row">{hole.holeNumber}</th>
          <td>{reading(hole.value, usePar)}</td><td>{hole.recorded.length}/{hole.eligible}</td></tr>)}</tbody>
      </table>
    </VizData>
  </div>;
}
