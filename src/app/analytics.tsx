import { useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { PracticeSession, Round } from "../domain/types";
import { summarizePerformance } from "../stats/engine";
import { db } from "../data/database";
import { EmptyState, formatDate, formatNumber, formatPercent } from "./common";

type MetricId = "scoring" | "fir" | "gir" | "scrambling" | "putts" | "penalties" | string;
type RangeId = "6m" | "1y" | "all";

interface MetricOption {
  id: MetricId;
  label: string;
  unit: "number" | "percent";
}

interface ChartPoint {
  round: Round;
  value: number;
  recorded: number;
}

function metricOptions(rounds: Round[]): MetricOption[] {
  const custom = new Map<string, string>();
  for (const round of rounds) for (const field of round.templateFields) {
    if (field.kind === "number" || field.kind === "rating" || field.kind === "boolean") {
      custom.set(field.id, field.kind === "number" && field.unit ? `${field.label} (${field.unit})` : field.label);
    }
  }
  return [
    { id: "scoring", label: "Strokes / hole", unit: "number" },
    { id: "fir", label: "Fairways hit", unit: "percent" },
    { id: "gir", label: "Greens in regulation", unit: "percent" },
    { id: "scrambling", label: "Scrambling", unit: "percent" },
    { id: "putts", label: "Putts / hole", unit: "number" },
    { id: "penalties", label: "Penalties / hole", unit: "number" },
    ...[...custom].map(([id, label]) => ({ id, label, unit: rounds.some((round) => round.templateFields.some((field) => field.id === id && field.kind === "boolean")) ? "percent" as const : "number" as const }))
  ];
}

function valueForRound(round: Round, metric: MetricId): { value: number | null; recorded: number } {
  const summary = summarizePerformance([round]);
  const stat = ({ scoring: summary.scoring, fir: summary.fairways, gir: summary.greens, scrambling: summary.scrambling, putts: summary.putts, penalties: summary.penalties } as Record<string, typeof summary.scoring | typeof summary.fairways>)[metric];
  if (stat) return { value: "average" in stat ? stat.average : stat.percentage, recorded: stat.recorded };
  const values = round.holes
    .flatMap((hole) => {
      const value = hole.customValues[metric];
      return hole.played && (typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value))) ? [Number(value)] : [];
    });
  return { value: values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null, recorded: values.length };
}

function weightedAverage(points: ChartPoint[]) {
  const count = points.reduce((sum, item) => sum + item.recorded, 0);
  return count ? points.reduce((sum, item) => sum + item.value * item.recorded, 0) / count : null;
}

function displayMetric(value: number | null, unit: MetricOption["unit"]): string {
  if (value === null) return "—";
  return unit === "percent" ? formatPercent(value) : formatNumber(value, 2);
}

function pointDate(point: ChartPoint): string {
  return formatDate(point.round.startedAt, { month: "short", day: "numeric" });
}

function Graph({
  points,
  unit,
  target,
  activeIndex,
  onActiveIndexChange
}: {
  points: ChartPoint[];
  unit: MetricOption["unit"];
  target: number | null;
  activeIndex: number;
  onActiveIndexChange: (index: number) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const width = 800;
  const height = 280;
  const padding = { left: 22, right: 22, top: 28, bottom: 34 };
  const values = points.map((point) => point.value);
  const minValue = Math.min(...values, ...(target === null ? [] : [target]));
  const maxValue = Math.max(...values, ...(target === null ? [] : [target]));
  const spread = Math.max(maxValue - minValue, unit === "percent" ? 0.08 : 0.8);
  const low = unit === "percent" ? Math.max(0, minValue - spread * 0.18) : minValue - spread * 0.18;
  const high = maxValue + spread * 0.18;
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const x = (index: number) => padding.left + (points.length === 1 ? plotWidth / 2 : (index / (points.length - 1)) * plotWidth);
  const y = (value: number) => padding.top + ((high - value) / (high - low || 1)) * plotHeight;
  const path = points.map((point, index) => `${index === 0 ? "M" : "L"}${x(index).toFixed(1)},${y(point.value).toFixed(1)}`).join(" ");
  const averagePath = points.map((_, index) => {
    const start = Math.max(0, index - 2);
    const window = points.slice(start, index + 1);
    const average = weightedAverage(window) ?? points[index].value;
    return `${index === 0 ? "M" : "L"}${x(index).toFixed(1)},${y(average).toFixed(1)}`;
  }).join(" ");
  const active = points[activeIndex];

  function scrub(event: React.PointerEvent<SVGSVGElement>) {
    const svg = svgRef.current;
    if (!svg) return;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const svgX = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()).x;
    const relativeX = Math.min(1, Math.max(0, (svgX - padding.left) / plotWidth));
    onActiveIndexChange(Math.round(relativeX * (points.length - 1)));
  }

  return (
    <div className="chart-wrap">
      <div className="chart__reading" aria-live="polite">
        <strong>{displayMetric(active?.value ?? null, unit)}</strong>
        <span>{active ? `Single Round: ${pointDate(active)} · ${active.round.courseName}` : "Select a round"}</span>
      </div>
      <div className="chart-control" tabIndex={0} role="slider" aria-label="Select Round on Chart"
        aria-valuemin={0} aria-valuemax={points.length - 1} aria-valuenow={activeIndex}
        aria-valuetext={active ? `${pointDate(active)}: ${displayMetric(active.value, unit)}` : undefined}
        onKeyDown={(event) => {
          const index = event.key === "Home" ? 0 : event.key === "End" ? points.length - 1 :
            event.key === "ArrowLeft" || event.key === "ArrowDown" ? activeIndex - 1 :
            event.key === "ArrowRight" || event.key === "ArrowUp" ? activeIndex + 1 : null;
          if (index === null) return;
          event.preventDefault();
          onActiveIndexChange(Math.max(0, Math.min(points.length - 1, index)));
        }}>
      <svg
        ref={svgRef}
        className="performance-chart"
        viewBox={`0 0 ${width} ${height}`}
        aria-hidden="true"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          scrub(event);
        }}
        onPointerMove={(event) => { if (event.pointerType === "mouse" || event.buttons > 0 || event.pointerType === "touch") scrub(event); }}
        onPointerUp={(event) => { if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}
      >
        <line x1={padding.left} x2={width - padding.right} y1={padding.top + plotHeight / 2} y2={padding.top + plotHeight / 2} className="chart-gridline" />
        {target !== null && <line x1={padding.left} x2={width - padding.right} y1={y(target)} y2={y(target)} className="chart-target" />}
        <path d={averagePath} className="chart-average" />
        <path d={path} className="chart-line" />
        {active && <line x1={x(activeIndex)} x2={x(activeIndex)} y1={padding.top} y2={height - padding.bottom} className="chart-crosshair" />}
        {points.map((point, index) => (
          <circle
            key={point.round.id}
            cx={x(index)}
            cy={y(point.value)}
            r={index === activeIndex ? 6 : 3.5}
            className={index === activeIndex ? "chart-point chart-point--active" : "chart-point"}
          />
        ))}
      </svg>
      <div className="chart-dates" aria-hidden="true"><span>{pointDate(points[0])}</span>{points.length > 1 && <span>{pointDate(points[points.length - 1])}</span>}</div>
      </div>
      <div className="chart-legend"><span><i className="chart-legend__line" /> Round</span><span><i className="chart-legend__line chart-legend__line--average" /> 3-round average</span>{target !== null && <span><i className="chart-legend__line chart-legend__line--target" /> Goal</span>}</div>
    </div>
  );
}

export function SampleChart({ rounds }: { rounds: Round[] }) {
  const [index, setIndex] = useState(rounds.length - 1);
  const points = rounds.map((round) => ({ round, ...valueForRound(round, "scoring") }))
    .filter((point): point is ChartPoint => point.value !== null);
  return <Graph points={points} unit="number" target={null} activeIndex={Math.min(index, points.length - 1)} onActiveIndexChange={setIndex} />;
}

export function PerformanceExplorer({
  rounds,
  practiceSessions = [],
  isDemo = false,
  onStartRound
}: {
  rounds: Round[];
  practiceSessions?: PracticeSession[];
  isDemo?: boolean;
  onStartRound: () => void;
}) {
  const options = metricOptions(rounds);
  const [metric, setMetric] = useState<MetricId>("scoring");
  const [range, setRange] = useState<RangeId>("all");
  const storedGoal = useLiveQuery(() => isDemo ? undefined : db.settings.get(`goal:${metric}`), [metric, isDemo]);
  const [goalInput, setGoalInput] = useState("");
  const unit = options.find((option) => option.id === metric)?.unit ?? "number";
  const goal = typeof storedGoal?.value === "number" ? storedGoal.value : null;
  const now = isDemo ? new Date(rounds.at(-1)?.startedAt ?? 0).getTime() : Date.now();
  const cutoff = range === "6m" ? now - 183 * 24 * 60 * 60 * 1000 : range === "1y" ? now - 365 * 24 * 60 * 60 * 1000 : 0;
  const chartPoints = useMemo(() => rounds
    .filter((round) => new Date(round.startedAt).getTime() >= cutoff)
    .map((round) => ({ round, ...valueForRound(round, metric) }))
    .filter((point): point is ChartPoint => point.value !== null)
    .sort((a, b) => a.round.startedAt.localeCompare(b.round.startedAt)), [rounds, metric, cutoff]);
  const [activeIndex, setActiveIndex] = useState(0);
  const safeIndex = Math.min(activeIndex, Math.max(0, chartPoints.length - 1));
  const summary = summarizePerformance(rounds.filter((round) => new Date(round.startedAt).getTime() >= cutoff));
  function changeMetric(next: string) {
    setMetric(next);
    setActiveIndex(0);
    setGoalInput("");
  }
  const recent = chartPoints.slice(-3);
  const previous = chartPoints.slice(-6, -3);
  const recentAverage = weightedAverage(recent);
  const previousAverage = weightedAverage(previous);
  const additionalMetrics = options.filter((option) => !["scoring", "fir", "gir", "scrambling"].includes(option.id));
  const missCounts = ["left", "right", "short", "long", "other"].map((direction) => ({
    direction,
    count: rounds.flatMap((round) => round.holes).filter((hole) => hole.played && hole.greenInRegulation !== true && hole.approachMiss === direction).length
  }));
  const courseRows = useMemo(() => {
    const grouped = new Map<string, Round[]>();
    for (const round of rounds) {
      if (!round.teeName.trim()) continue;
      const key = JSON.stringify([round.courseName.trim().toLocaleLowerCase(), round.teeName.trim().toLocaleLowerCase()]);
      grouped.set(key, [...(grouped.get(key) ?? []), round]);
    }
    return [...grouped.entries()].map(([key, items]) => ({
      key,
      course: items[0].courseName,
      tee: items[0].teeName,
      rounds: items.length,
      summary: summarizePerformance(items)
    })).sort((a, b) => b.rounds - a.rounds);
  }, [rounds]);
  const practiceDistances = practiceSessions.flatMap((session) => session.attempts
    .flatMap((attempt) => typeof attempt.measurements?.club === "string" && typeof attempt.measurements.carry === "number"
      ? [{ value: attempt.measurements.carry, target: attempt.measurements.club, date: attempt.createdAt }] : []))
    .sort((a, b) => a.date.localeCompare(b.date));

  async function saveGoal() {
    const raw = Number(goalInput);
    if (!goalInput || !Number.isFinite(raw) || (unit === "percent" && (raw < 0 || raw > 100))) return;
    const value = unit === "percent" ? raw / 100 : raw;
    await db.settings.put({ key: `goal:${metric}`, value, updatedAt: new Date().toISOString() });
    setGoalInput("");
  }

  if (rounds.length === 0) {
    return (
      <div className="page-content">
        <div className="page-heading"><p className="eyebrow">Performance explorer</p><h1>Find the shape of your game.</h1><p>Every number comes from a round you recorded. No guesses, no borrowed benchmarks.</p></div>
        <EmptyState title="Your first chart starts with a round." action={<button className="button button--primary" onClick={onStartRound}>Record a Round</button>}>Pin will show trends once you have real entries. Missing stats will stay missing—not be counted as misses.</EmptyState>
      </div>
    );
  }

  return (
    <div className={`page-content explorer ${isDemo ? "is-demo" : ""}`}>
      <div className="page-heading page-heading--row">
        <div><p className="eyebrow">Performance Explorer</p><h1>See the work, not a guess.</h1><p>Weighted from entered outcomes. Missing holes remain visible.</p></div>
        {isDemo && <span className="demo-badge">Sample Data</span>}
      </div>
      <p className="eyebrow period-label">{range === "all" ? "All Rounds" : range === "6m" ? "Last 6 Months" : "Last 12 Months"}</p>
      <section className="performance-summary" aria-label="Summary statistics">
        <MetricSummary onClick={() => changeMetric("scoring")} active={metric === "scoring"} label="Scoring" value={formatNumber(summary.scoring.average, 2)} detail={`${summary.scoring.recorded} holes recorded`} />
        <MetricSummary onClick={() => changeMetric("fir")} active={metric === "fir"} label="Fairways" value={formatPercent(summary.fairways.percentage)} detail={`${summary.fairways.recorded} / ${summary.fairways.eligible} opportunities recorded`} />
        <MetricSummary onClick={() => changeMetric("gir")} active={metric === "gir"} label="GIR" value={formatPercent(summary.greens.percentage)} detail={`${summary.greens.recorded} / ${summary.greens.eligible} holes recorded`} />
        <MetricSummary onClick={() => changeMetric("scrambling")} active={metric === "scrambling"} label="Scrambling" value={formatPercent(summary.scrambling.percentage)} detail={`${summary.scrambling.recorded} / ${summary.scrambling.eligible} missed greens recorded`} />
      </section>

      <section className="explorer-panel" aria-labelledby="explorer-chart-title">
        <div className="explorer-panel__header">
          <div><p className="eyebrow">Round history</p><h2 id="explorer-chart-title">{options.find((option) => option.id === metric)?.label}</h2></div>
          <div className="range-select" aria-label="Chart time range">
            {([{ id: "6m", label: "6M" }, { id: "1y", label: "1Y" }, { id: "all", label: "All" }] as const).map((item) => (
              <button key={item.id} type="button" className={range === item.id ? "is-active" : ""} aria-pressed={range === item.id} onClick={() => setRange(item.id)}>{item.label}</button>
            ))}
          </div>
        </div>
        <details className="chart-metrics">
          <summary>More Metrics</summary>
          <div className="range-select" role="group" aria-label="More Chart Metrics">
            {additionalMetrics.map((option) => <button key={option.id} type="button" aria-pressed={metric === option.id} className={metric === option.id ? "is-active" : ""} onClick={() => changeMetric(option.id)}>{option.label}</button>)}
          </div>
        </details>
        {chartPoints.length > 0 ? (
          <Graph points={chartPoints} unit={unit} target={goal} activeIndex={safeIndex} onActiveIndexChange={setActiveIndex} />
        ) : (
          <p className="chart-empty">No recorded outcomes for this metric in this range.</p>
        )}
        {recentAverage !== null && previousAverage !== null && (
          <p className="comparison-note">Recent {recent.length} rounds: <strong>{displayMetric(recentAverage, unit)}</strong> · previous {previous.length}: <strong>{displayMetric(previousAverage, unit)}</strong>. A comparison, not a prediction.</p>
        )}
        {!isDemo && <div className="goal-row">
          <label className="field" htmlFor="goal-input"><span>Your Target <small>{unit === "percent" ? "%" : "per recorded hole"}</small></span><input id="goal-input" type="number" min={unit === "percent" ? 0 : undefined} max={unit === "percent" ? 100 : undefined} step={unit === "percent" ? 1 : "any"} value={goalInput || (goal === null ? "" : unit === "percent" ? String(Math.round(goal * 100)) : String(goal))} onChange={(event) => setGoalInput(event.target.value)} /></label>
          <button className="button button--quiet" type="button" onClick={() => void saveGoal()} disabled={!goalInput}>Save Target</button>
          {goal !== null && <button className="text-button" type="button" onClick={() => void db.settings.delete(`goal:${metric}`)}>Clear</button>}
        </div>}
      </section>

      <div className="analysis-grid">
        <section className="explorer-panel">
          <div className="explorer-panel__header"><div><p className="eyebrow">Same course</p><h2>Compare like with like.</h2></div></div>
          {courseRows.length ? (
            <div className="course-comparison">
              {courseRows.map((row) => <div className="course-comparison__row" key={row.key}>
                <span>{row.course} · {row.tee}</span><strong>{formatNumber(row.summary.scoring.average, 2)} <small>strokes / hole</small></strong><small>{row.rounds} {row.rounds === 1 ? "round" : "rounds"} · {row.summary.scoring.recorded} holes with scores</small>
              </div>)}
            </div>
          ) : <p className="quiet-copy">No same-course comparisons yet.</p>}
        </section>
        <section className="explorer-panel">
          <div className="explorer-panel__header"><div><p className="eyebrow">Approach misses</p><h2>Where the miss lands.</h2></div></div>
          {missCounts.reduce((sum, item) => sum + item.count, 0) > 0 ? (
            <div className="miss-map" aria-label="Approach misses recorded by direction">
              <div className="miss-map__diagram">
                <span className="miss-map__target">Green</span>
                {missCounts.filter(({ direction }) => direction !== "other").map(({ direction, count }) =>
                  <span className={`miss-map__${direction}`} key={direction}><strong>{count}</strong> <small>{direction}</small></span>)}
              </div>
              <p className="field-note">Other: {missCounts.find((item) => item.direction === "other")?.count}</p>
              <p className="field-note">Counts are entered approach misses only.</p>
            </div>
          ) : <p className="quiet-copy">Record a miss direction to see it here.</p>}
        </section>
      </div>

      <section className="explorer-panel distance-panel">
        <div className="explorer-panel__header"><div><p className="eyebrow">Club distances</p><h2>Measured by you.</h2></div></div>
        {practiceDistances.length ? (
          <div className="distance-list">{practiceDistances.slice(-10).reverse().map((distance, index) => <div key={`${distance.date}-${index}`}><span>{distance.target || "Distance"}</span><strong>{formatNumber(distance.value, 0)} yd</strong><small>{formatDate(distance.date)}</small></div>)}</div>
        ) : <p className="quiet-copy">Club gaps appear after you record distances in a Club gapping practice session. Pin never estimates carry.</p>}
      </section>
    </div>
  );
}

function MetricSummary({ label, value, detail, onClick, active }: { label: string; value: string; detail: string; onClick: () => void; active: boolean }) {
  return <button type="button" className="metric-summary" onClick={onClick} aria-pressed={active}><span>{label}</span><strong>{value}</strong><small>{detail}</small></button>;
}
