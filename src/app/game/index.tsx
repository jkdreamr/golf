import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { PracticeSession, Round } from "../../domain/types";
import { getScoreToPar, summarizePerformance } from "../../stats/engine";
import { hidesUnfinishedTournamentStats } from "../../domain/round-privacy";
import { db } from "../../data/database";
import { Dialog, EmptyState, ListRow, SignedScore, formatDate, formatNumber, formatPercent } from "../common";
import { Chart, weightedAverage } from "../ui/chart";
import { trendDirection } from "../ui/chart-curve";

type MetricId = "scoring" | "fir" | "gir" | "scrambling" | "putts" | "penalties" | string;
type RangeId = "5r" | "20r" | "1y" | "all";
export type GameFilters = { metric: MetricId; range: RangeId };
export const defaultGameFilters: GameFilters = { metric: "scoring", range: "all" };
const yearInMs = 365 * 24 * 60 * 60 * 1000;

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
    { id: "scoring", label: "Scoring", unit: "number" },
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

function scoringToPar(rounds: Round[]) {
  const scored = rounds.flatMap((round) => round.holes.filter((hole) => hole.played && hole.score !== null));
  const aggregates = rounds.flatMap((round) => round.aggregate && round.aggregate.strokes !== null ? [round.aggregate] : []);
  return scored.length + aggregates.length > 0 && scored.every((hole) => hole.par !== null) && aggregates.every((fact) => fact.par !== null);
}

function scoringPoint(round: Round, toPar: boolean) {
  const stat = valueForRound(round, "scoring");
  if (!toPar) return stat;
  const total = getScoreToPar(round);
  return { value: total === null ? null : total / stat.recorded, recorded: stat.recorded };
}

function chartDatum(point: ChartPoint) {
  return { id: point.round.id, timestamp: Date.parse(point.round.startedAt), label: formatDate(point.round.startedAt, { month: "short", day: "numeric" }), detail: point.round.courseName, value: point.value, recorded: point.recorded };
}

function byRoundDate(a: Round, b: Round) {
  return Date.parse(a.startedAt) - Date.parse(b.startedAt);
}

export function SampleChart({ rounds }: { rounds: Round[] }) {
  const [index, setIndex] = useState<number | null>(null);
  const toPar = scoringToPar(rounds);
  const points = [...rounds].sort(byRoundDate).map((round) => ({ round, ...scoringPoint(round, toPar) }))
    .filter((point): point is ChartPoint => point.value !== null);
  return <Chart points={points.map(chartDatum)} unit="number" target={null} displayScale={18} toPar={toPar} lowerIsBetter aggregate={index === null ? weightedAverage(points) : undefined} basis={toPar ? "To par per 18" : "Strokes per 18"} activeIndex={Math.min(index ?? points.length - 1, points.length - 1)} onActiveIndexChange={setIndex} />;
}

export function PerformanceExplorer({
  rounds,
  practiceSessions = [],
  isDemo = false,
  filters,
  onFiltersChange,
  onStartRound,
  onRound,
  onInspectRound,
  active = []
}: {
  rounds: Round[];
  practiceSessions?: PracticeSession[];
  isDemo?: boolean;
  filters: GameFilters;
  onFiltersChange: (filters: GameFilters) => void;
  onStartRound: () => void;
  onRound?: (round: Round) => void;
  onInspectRound?: (round: Round | undefined) => void;
  active?: Round[];
}) {
  const options = metricOptions(rounds);
  const { metric, range } = filters;
  const storedGoal = useLiveQuery(() => isDemo ? undefined : db.settings.get(`goal:${metric}`), [metric, isDemo]);
  const [goalInput, setGoalInput] = useState("");
  const [showAverage, setShowAverage] = useState(false);
  const unit = options.find((option) => option.id === metric)?.unit ?? "number";
  const goal = typeof storedGoal?.value === "number" ? storedGoal.value : null;
  const ordered = [...rounds].sort(byRoundDate);
  const now = isDemo ? new Date(ordered.at(-1)?.startedAt ?? 0).getTime() : Date.now();
  const cutoff = now - yearInMs;
  const inPeriod = (start: number, end: number) => ordered.filter((round) => {
    const date = new Date(round.startedAt).getTime();
    return date >= start && date < end;
  });
  const windowSize = range === "20r" ? 20 : 5;
  const ranged = range === "all" ? ordered : range === "1y" ? inPeriod(cutoff, Infinity) : ordered.slice(-windowSize);
  const toPar = metric === "scoring" && goal === null && scoringToPar(ordered);
  const pointsFor = (items: Round[]) => items.map((round) => ({ round, ...(metric === "scoring" ? scoringPoint(round, toPar) : valueForRound(round, metric)) })).filter((point): point is ChartPoint => point.value !== null);
  const chartPoints = pointsFor(ranged);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const inspectPoint = (id: string) => onInspectRound?.(chartPoints.find((point) => point.round.id === id)?.round);
  const [sheet, setSheet] = useState("");
  const safeIndex = Math.min(activeIndex ?? chartPoints.length - 1, Math.max(0, chartPoints.length - 1));
  const summary = summarizePerformance(ranged);
  function changeMetric(next: string) { onFiltersChange({ metric: next, range }); setActiveIndex(null); onInspectRound?.(undefined); setGoalInput(""); setSheet(""); }
  const previous = range === "1y" ? inPeriod(cutoff - yearInMs, cutoff) : ordered.length >= 2 * windowSize ? ordered.slice(-2 * windowSize, -windowSize) : [];
  const recentAverage = weightedAverage(range === "all" ? pointsFor(ordered.slice(-windowSize)) : chartPoints);
  const previousAverage = weightedAverage(pointsFor(previous));
  const scale = metric === "scoring" ? 18 : 1;
  const delta = recentAverage === null || previousAverage === null ? null : (recentAverage - previousAverage) * (unit === "percent" ? 100 : scale);
  const lowerIsBetter = ["scoring", "putts", "penalties"].includes(metric);
  const higherIsBetter = ["fir", "gir", "scrambling"].includes(metric);
  const deltaReading = delta === null ? null : <small className="pin-delta" data-direction={delta === 0 || !(lowerIsBetter || higherIsBetter) ? undefined : lowerIsBetter === (delta < 0) ? "better" : "worse"}>{range === "all" && "Last 5: "}{delta < 0 ? "−" : delta > 0 ? "+" : ""}{Math.abs(delta).toFixed(1)}{unit === "percent" ? " pp" : ""} vs previous {range === "1y" ? "year" : windowSize}</small>;
  const recentRound = ordered.at(-1);
  const title = options.find((option) => option.id === metric)?.label ?? "Scoring";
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
    })).filter((row) => row.summary.scoring.recorded > 0).sort((a, b) => b.rounds - a.rounds);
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

  return <div className="page-content pin-game">
    <div className="page-heading"><h1>{isDemo ? "Game Trends" : "Game"}</h1></div>
    {rounds.length === 0 ? <EmptyState title="Your first round starts here" action={<button className="button button--primary" onClick={onStartRound}>Record a Round</button>} /> : <>
    <section className="pin-analytics">
      <div className="pin-trend" data-direction={trendDirection(chartPoints[0]?.value, chartPoints.at(-1)?.value, higherIsBetter || lowerIsBetter ? lowerIsBetter : undefined)}>
        {chartPoints.length ? <Chart key={metric + range} points={chartPoints.map(chartDatum)} unit={unit} target={goal} displayScale={scale} heading={title} toPar={toPar} lowerIsBetter={higherIsBetter || lowerIsBetter ? lowerIsBetter : undefined} showAverage={showAverage} aggregate={activeIndex === null ? weightedAverage(chartPoints) : undefined} basis={metric === "scoring" ? toPar ? "To par per 18" : "Strokes per 18" : undefined} comparison={deltaReading} activeIndex={Math.max(0, safeIndex)} onActiveIndexChange={setActiveIndex} onInspectPoint={inspectPoint} /> : <div className="pin-chart-empty"><h2>{title}</h2><p>No recorded outcomes.</p></div>}
        <div className="range-select" role="group" aria-label="Chart time range">{([["5r", "5R"], ["20r", "20R"], ["1y", "1Y"], ["all", "All"]] as const).map(([id, label]) => <button type="button" aria-pressed={range === id} key={id} onClick={() => { onFiltersChange({ metric, range: id }); setActiveIndex(null); onInspectRound?.(undefined); }}>{label}</button>)}</div>
      </div>
      <div className="pin-game-side">
        <div className="performance-summary" aria-label="Summary statistics">
          <MetricSummary onClick={() => changeMetric("fir")} active={metric === "fir"} label="Fairways" value={formatPercent(summary.fairways.percentage)} detail={summary.fairways.hits + "/" + summary.fairways.recorded} />
          <MetricSummary onClick={() => changeMetric("gir")} active={metric === "gir"} label="GIR" value={formatPercent(summary.greens.percentage)} detail={summary.greens.hits + "/" + summary.greens.recorded} />
          <MetricSummary onClick={() => changeMetric("putts")} active={metric === "putts"} label="Putts" value={formatNumber(summary.putts.average, 2)} detail={summary.putts.total + "/" + summary.putts.recorded} />
          <MetricSummary onClick={() => changeMetric("scrambling")} active={metric === "scrambling"} label="Scrambling" value={formatPercent(summary.scrambling.percentage)} detail={summary.scrambling.hits + "/" + summary.scrambling.recorded} />
        </div>
        <div className="pin-group">
          {recentRound && onRound && <ListRow title={recentRound.courseName} detail={"Last round · " + formatDate(recentRound.startedAt)} value={<strong><SignedScore score={getScoreToPar(recentRound)} /></strong>} onClick={() => onRound(recentRound)} />}
          <ListRow title="More metrics" onClick={() => setSheet("More metrics")} />
          {missCounts.some(({ count }) => count > 0) && <ListRow title="Approach misses" onClick={() => setSheet("Approach misses")} />}
          {courseRows.length > 0 && <ListRow title="Course comparisons" onClick={() => setSheet("Course comparisons")} />}
          {practiceDistances.length > 0 && <ListRow title="Club distances" onClick={() => setSheet("Club distances")} />}
        </div>
      </div>
    </section>
    </>}
    {active.length > 0 && onRound && <div className="pin-group">{active.map((round) => <ListRow key={round.id} title={round.courseName} detail={hidesUnfinishedTournamentStats(round) ? "In progress" : round.holes.filter((hole) => hole.played).length + " of " + round.holeCount + " holes entered"} label={"Resume Round: " + round.courseName} onClick={() => onRound(round)} />)}</div>}
    {sheet && <Dialog title={sheet} className="pin-sheet" onClose={() => setSheet("")}>
      {sheet === "More metrics" && <div className="pin-group">{options.map(({ id, label }) => <ListRow key={id} title={label} onClick={() => changeMetric(id)} />)}<label className="pin-row"><input type="checkbox" checked={showAverage} onChange={(event) => setShowAverage(event.target.checked)} /> Moving average</label>{!isDemo && <ListRow title="Target" detail={title} onClick={() => setSheet("Target")} />}</div>}
      {sheet === "Target" && <div className="form-stack">
        <label className="field"><span>Your Target <small>{unit === "percent" ? "%" : "per recorded hole"}</small></span><input type="number" min={unit === "percent" ? 0 : undefined} max={unit === "percent" ? 100 : undefined} step={unit === "percent" ? 1 : "any"} value={goalInput || (goal === null ? "" : unit === "percent" ? String(Math.round(goal * 100)) : String(goal))} onChange={(event) => setGoalInput(event.target.value)} /></label>
        <button className="button button--primary" disabled={!goalInput} onClick={() => void saveGoal()}>Save Target</button>
        {goal !== null && <button className="text-button" onClick={() => void db.settings.delete("goal:" + metric)}>Clear</button>}
      </div>}
      {sheet === "Approach misses" && <div className="miss-map" aria-label="Approach misses recorded by direction"><div className="miss-map__diagram"><span className="miss-map__target">Green</span>{missCounts.filter(({ direction }) => direction !== "other").map(({ direction, count }) => <span className={"miss-map__" + direction} key={direction}><strong>{count}</strong> <small>{direction}</small></span>)}</div><p>Other: {missCounts.find(({ direction }) => direction === "other")?.count}</p></div>}
      {sheet === "Course comparisons" && <div className="course-comparison">{courseRows.map((row) => <div className="course-comparison__row" key={row.key}><span>{row.course} · {row.tee}</span><strong>{formatNumber(row.summary.scoring.average, 2)} <small>strokes / hole</small></strong><small>{row.rounds} rounds · {row.summary.scoring.recorded} holes with scores</small></div>)}</div>}
      {sheet === "Club distances" && <div className="distance-list">{practiceDistances.slice(-10).reverse().map((distance, index) => <div key={distance.date + index}><span>{distance.target}</span><strong>{formatNumber(distance.value, 0)} yd</strong><small>{formatDate(distance.date)}</small></div>)}</div>}
    </Dialog>}
  </div>;
}

function MetricSummary({ label, value, detail, onClick, active }: { label: string; value: string; detail: string; onClick: () => void; active: boolean }) {
  return <button type="button" className="metric-summary" onClick={onClick} aria-pressed={active}><span>{label}</span><strong>{value}</strong><small>{detail}</small></button>;
}
