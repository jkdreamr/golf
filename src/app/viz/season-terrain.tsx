import { useMemo, type ComponentProps } from "react";
import { formatDate, formatNumber, formatPercent } from "../common";
import { weightedAverage, type Chart } from "../ui/chart";
import { datePositions } from "../ui/chart-curve";
import { RollingNumber } from "./motion";
import { puttingCurve } from "./putting-data";
import { svgPoint, useScrub } from "./scrub";
import { terrainBandwidthDays, terrainSupportSpan, terrainTicks, terrainTrend } from "./terrain-data";
import { VizData } from "./viz-data";
import "./viz.css";

export type SeasonTerrainProps = Omit<ComponentProps<typeof Chart>, "landscape">;

export function SeasonTerrain(props: SeasonTerrainProps) {
  const { points, unit, displayScale = 1, toPar = false, activeIndex, aggregate, onOpenPoint,
    heading = "Scoring", basis, averageBasis, comparison, precision, showAverage, target, onActiveIndexChange, onInspectPoint } = props;
  const ordered = useMemo(() => points.map((point, index) => ({ point, index })).sort((a, b) =>
    (Number.isFinite(a.point.timestamp) ? a.point.timestamp : Infinity) - (Number.isFinite(b.point.timestamp) ? b.point.timestamp : Infinity)), [points]);
  const rows = useMemo(() => ordered.map(({ point }) => point), [ordered]);
  const trend = useMemo(() => terrainTrend(rows), [rows]);
  const index = Math.max(0, ordered.findIndex((row) => row.index === activeIndex));
  const active = rows[index];
  const scrub = useScrub(rows.length, index, (i) => {
    const row = ordered[i];
    if (!row || row.index === activeIndex) return;
    onActiveIndexChange(row.index);
    onInspectPoint?.(row.point.id);
  });
  const average = weightedAverage(points);
  const singleRound = rows.length === 1;
  const value = aggregate === undefined ? active?.value : aggregate;
  const readingBasis = aggregate === undefined ? basis : averageBasis ?? basis;
  const label = (value: number, digits = 2) => {
    const scaled = value * displayScale;
    const formatted = unit === "percent" ? formatPercent(scaled) : formatNumber(scaled, digits);
    return (toPar && scaled > 0 ? "+" : "") + formatted;
  };
  if (!points.length) return <p>No recorded rounds.</p>;
  const dates = rows.map(({ timestamp }) => timestamp);
  const hasDates = dates.every((date) => Number.isFinite(date));
  const positions = datePositions(hasDates ? dates : rows.map((_, i) => i));
  const axisValues = [...rows.map(({ value }) => value), ...(target === null ? [] : [target])].map((value) => value * displayScale);
  const min = Math.min(...axisValues), max = Math.max(...axisValues);
  const pad = Math.max((max - min) * .08, min === max ? (unit === "percent" ? .05 : 1) : 0);
  const low = min - pad, high = max + pad;
  const x = (i: number) => 3 + positions[i] * 94;
  const y = (scaled: number) => 4 + 90 * (high - scaled) / (high - low);
  const segments: [number, number][][] = [];
  trend.forEach(({ value }, i) => {
    if (value === null) return;
    if (!i || trend[i - 1].value === null || dates[i] - dates[i - 1] > terrainSupportSpan) segments.push([]);
    segments.at(-1)!.push([x(i), y(value * displayScale)]);
  });
  const months: { x: number; date: string; showYear: boolean }[] = [];
  const first = new Date(dates[0]), last = new Date(dates.at(-1)!);
  const count = (last.getUTCFullYear() - first.getUTCFullYear()) * 12 + last.getUTCMonth() - first.getUTCMonth();
  if (hasDates && count > 0) {
    const step = [1, 2, 3, 6, 12].find((step) => count / step <= 5) ?? Math.ceil(count / 60) * 12;
    let year: number | undefined;
    for (let month = 1; month <= count; month += step) {
      const time = Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + month, 1);
      const offset = (time - dates[0]) / (dates.at(-1)! - dates[0]);
      const date = new Date(time), currentYear = date.getUTCFullYear();
      if (offset <= 1) months.push({ x: 3 + offset * 94, date: date.toISOString(), showYear: currentYear !== year });
      year = currentYear;
    }
  }
  const axisLabel = (tick: number) => unit === "percent" ? formatPercent(tick) : label(tick / displayScale, Number.isInteger(tick) ? 0 : 1);
  return <div className="viz-terrain" data-single-round={singleRound || undefined}>
    <div className="viz-terrain-layout">
      <div className="viz-terrain-plot">
        <div className="viz-terrain-axes" aria-hidden="true">
          {terrainTicks(low, high).map((tick) => <span key={tick} style={{ top: `${y(tick)}%` }}>{axisLabel(tick)}</span>)}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" {...(!singleRound && scrub.surface((event) => {
            const p = svgPoint(event);
            return p ? positions.reduce((best, _, i) => Math.abs(x(i) - p.x) < Math.abs(x(best) - p.x) ? i : best, index) : null;
          }))}>
            {terrainTicks(low, high).map((tick) => <path key={tick} className="viz-terrain-level" d={`M0 ${y(tick)}H100`} />)}
            {months.map(({ x, date }) => <path key={date} className="viz-terrain-level" d={`M${x} 94v3`} />)}
            {target !== null && <path className="chart-target" d={`M0 ${y(target * displayScale)}H100`} />}
            {segments.filter((segment) => segment.length > 1).map((segment) => {
              const ridge = puttingCurve(segment);
              return <g key={segment[0][0]}>
                <path className="viz-terrain-surface" d={ridge + `L${segment.at(-1)![0]},94H${segment[0][0]}Z`} />
                <path className="viz-terrain-ridge" pathLength="1" d={ridge} />
              </g>;
            })}
            {rows.map((point, i) => <path key={point.id} className="viz-terrain-point" d={`M${x(i)},${y(point.value * displayScale)}h.001`} />)}
            {!singleRound && <path className="viz-terrain-cursor"
              d={`M${x(index)},4V94M0,${y(active.value * displayScale)}H${x(index)}`} />}
            <path className="viz-terrain-point" data-current="true" d={`M${x(index)},${y(active.value * displayScale)}h.001`} />
          </svg>
        </div>
        {months.length > 0 && <div className="viz-terrain-dates" aria-hidden="true">{months.map(({ x, date, showYear }) =>
          <span key={date} style={{ left: `${x}%` }}>{formatDate(date, { month: "short", year: showYear ? "2-digit" : undefined, timeZone: "UTC" })}</span>)}</div>}
        <input {...scrub.range("Select Round on Chart", `${active.label}: ${label(active.value)}${basis ? ` ${basis.toLowerCase()}` : ""}`)}
          {...(singleRound && { disabled: true, className: "sr-only" })} />
      </div>
      <aside className="viz-terrain-panel" aria-label="Terrain detail">
        <h2>{heading}</h2>
        <div aria-live="polite" className="viz-terrain-reading">
          <strong>{value == null ? "—" : <RollingNumber value={value} format={(value) =>
            toPar && value === 0 ? "E" : label(value, aggregate === undefined ? 2 : precision)} />}</strong>
          {readingBasis && <p>{readingBasis}</p>}
          <p>{active.detail} · {active.label}</p>
        </div>
        <dl>
          <div><dt title="Gaussian bandwidth and effective sample size">Trend · {terrainBandwidthDays}-day{trend[index].value !== null && ` · n ${formatNumber(trend[index].effectiveN, 1)}`}</dt>
            <dd>{trend[index].value === null ? "—" : label(trend[index].value)}</dd></div>
          <div><dt>Season average</dt><dd>{average === null ? "—" : label(average)}</dd></div>
          <div><dt>Recorded rounds</dt><dd>{points.length}</dd></div>
        </dl>
        {aggregate !== undefined && comparison}
        {aggregate === undefined && active && onOpenPoint && <button className="text-button" type="button"
          onClick={() => onOpenPoint(active.id)}>Open source round</button>}
      </aside>
    </div>
    <VizData label="Round data">
      <table><caption>{basis ?? heading}</caption>
        <thead><tr><th scope="col">Date</th><th scope="col">Course</th><th scope="col">Value</th><th scope="col">Recorded</th>
          {showAverage && <th scope="col">3-round weighted average</th>}</tr></thead>
        <tbody>{rows.map((point, i) => {
          const rolling = showAverage ? weightedAverage(rows.slice(Math.max(0, i - 2), i + 1)) : null;
          return <tr key={point.id}><td>{point.label}</td><td>{point.detail}</td>
            <td>{label(point.value)}</td><td>{point.recorded}</td>{showAverage && <td>{rolling === null ? "—" : label(rolling)}</td>}</tr>;
        })}</tbody>
      </table>
    </VizData>
  </div>;
}
