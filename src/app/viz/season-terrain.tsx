import { useId, useMemo } from "react";
import type { ComponentProps } from "react";
import { formatNumber, formatPercent } from "../common";
import { Chart } from "../ui/chart";
import type { ChartLandscape } from "../ui/chart";
import "./viz.css";

export type SeasonTerrainProps = Omit<ComponentProps<typeof Chart>, "landscape">;

export function SeasonTerrain(props: SeasonTerrainProps) {
  const id = useId();
  const { points, unit, displayScale = 1, toPar = false } = props;
  const label = (value: number) => unit === "percent" ? formatPercent(value)
    : (toPar && value > 0 ? "+" : "") + formatNumber(value * displayScale, 2);
  const landscape = useMemo(() => ({ path, left, right, top, bottom, y, low, high }: ChartLandscape) => {
    if (points.length < 2) return null;
    const base = path + `L${right},${bottom}H${left}Z`;
    const levels = Array.from({ length: 11 }, (_, i) => y(low + (high - low) * (i + 1) / 12));
    return <g aria-hidden="true">
      <defs><clipPath id={id}><path d={base} /></clipPath></defs>
      <path d={base} className="viz-terrain-surface" />
      <g clipPath={`url(#${id})`}>
        {levels.map((line, i) => <path key={line} d={`M${left} ${line}H${right}`}
          className={i % 3 === 1 ? "viz-terrain-level viz-terrain-level--major" : "viz-terrain-level"} />)}
      </g>
      <path className="viz-terrain-scale" d={`M${left} ${top}V${bottom}H${right}`} />
    </g>;
  }, [id, points.length]);
  if (!points.length) return <p>No recorded rounds.</p>;
  return <div className="viz-terrain">
    <Chart {...props} landscape={landscape} />
    <details className="viz-data viz-terrain-data">
      <summary>Round data</summary>
      <table><caption>{props.basis ?? props.heading ?? "Scoring"}</caption>
        <thead><tr><th scope="col">Date</th><th scope="col">Course</th><th scope="col">Value</th><th scope="col">Recorded</th></tr></thead>
        <tbody>{points.map((point) => <tr key={point.id}><td>{point.label}</td><td>{point.detail}</td>
          <td>{label(point.value)}</td><td>{point.recorded}</td></tr>)}</tbody>
      </table>
    </details>
  </div>;
}
