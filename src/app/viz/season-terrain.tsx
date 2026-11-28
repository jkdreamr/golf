import type { ComponentProps } from "react";
import { formatDate, formatNumber, formatPercent } from "../common";
import { Chart, weightedAverage } from "../ui/chart";
import type { ChartLandscape } from "../ui/chart";
import { RollingNumber } from "./motion";
import { VizData } from "./viz-data";
import "./viz.css";

export type SeasonTerrainProps = Omit<ComponentProps<typeof Chart>, "landscape">;

function terrain({ path, left, right, bottom, y, low, high }: ChartLandscape) {
  return <g aria-hidden="true">
    {[.25, .5, .75].map((fraction) => {
      const level = y(low + (high - low) * fraction);
      return <path key={fraction} className="viz-terrain-level" d={`M${left} ${level}H${right}`} />;
    })}
    <path d={path + `L${right},${bottom}H${left}Z`} className="viz-terrain-surface" />
  </g>;
}

export function SeasonTerrain(props: SeasonTerrainProps) {
  const { points, unit, displayScale = 1, toPar = false, activeIndex, aggregate, onOpenPoint,
    heading = "Scoring", basis, averageBasis, comparison, precision } = props;
  const active = points[activeIndex];
  const average = weightedAverage(points);
  const value = aggregate === undefined ? active?.value : aggregate;
  const readingBasis = aggregate === undefined ? basis : averageBasis ?? basis;
  const label = (value: number, digits = 2) => {
    const scaled = value * displayScale;
    const formatted = unit === "percent" ? formatPercent(scaled) : formatNumber(scaled, digits);
    return (toPar && scaled > 0 ? "+" : "") + formatted;
  };
  if (!points.length) return <p>No recorded rounds.</p>;
  return <div className="viz-terrain">
    <div className="viz-terrain-layout">
      <div className="viz-terrain-plot">
        <Chart {...props} onOpenPoint={undefined} comparison={undefined} landscape={points.length > 1 ? terrain : undefined} />
        {points.length > 1 && <div className="viz-terrain-dates">
          {[points[0], points.at(-1)!].map(({ id, timestamp, label }) => {
            const date = new Date(timestamp);
            return <span key={id}>{Number.isNaN(date.getTime()) ? label : formatDate(date.toISOString(), { month: "short", year: "numeric" })}</span>;
          })}
        </div>}
      </div>
      <aside className="viz-terrain-panel" aria-label="Terrain detail">
        <h2>{heading}</h2>
        <div aria-live="polite" className="viz-terrain-reading">
          <strong>{value == null ? "—" : <RollingNumber value={value} format={(value) =>
            toPar && value === 0 ? "E" : label(value, aggregate === undefined ? 2 : precision)} />}</strong>
          {readingBasis && <p>{readingBasis}</p>}
          {active && <p>{active.detail} · {active.label}</p>}
        </div>
        <dl>
          <div><dt>Season average</dt><dd>{average === null ? "—" : label(average)}</dd></div>
          <div><dt>Recorded rounds</dt><dd>{points.length}</dd></div>
        </dl>
        {aggregate !== undefined && comparison}
        {aggregate === undefined && active && onOpenPoint && <button className="text-button" type="button"
          onClick={() => onOpenPoint(active.id)}>Open source round</button>}
      </aside>
    </div>
    <VizData label="Round data">
      <table><caption>{props.basis ?? props.heading ?? "Scoring"}</caption>
        <thead><tr><th scope="col">Date</th><th scope="col">Course</th><th scope="col">Value</th><th scope="col">Recorded</th></tr></thead>
        <tbody>{points.map((point) => <tr key={point.id}><td>{point.label}</td><td>{point.detail}</td>
          <td>{label(point.value)}</td><td>{point.recorded}</td></tr>)}</tbody>
      </table>
    </VizData>
  </div>;
}
