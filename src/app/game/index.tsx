import { useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { PracticeSession, Round } from "../../domain/types";
import { getScoreToPar, summarizePerformance } from "../../stats/engine";
import { hidesUnfinishedTournamentStats } from "../../domain/round-privacy";
import { db } from "../../data/database";
import { startPractice } from "../../data/practice";
import { Dialog, EmptyState, ListRow, SignedScore, formatDate, formatNumber, formatPercent } from "../common";
import { Chart, weightedAverage } from "../ui/chart";
import { DistanceAtlas, MissCompass, PeriodComparison, PracticeConsistency, PracticeToCourse, PuttingProfile, SeasonTerrain, WedgeMatrix } from "../viz";
import { Skeleton } from "../ui/primitives";
import { datePositions, trendDirection } from "../ui/chart-curve";
import { courseKey, teeKey } from "../../stats/explorer";
import { routeHref } from "../shell/router";
import { GameEvidence } from "./evidence";
import { Disclosure } from "./disclosure";
import { useRangeMorph } from "./range-morph";
import "./game.css";

type MetricId = "scoring" | "fir" | "gir" | "scrambling" | "putts" | "penalties" | string;
type RangeId = "5r" | "20r" | "1y" | "all";
const defaultFilters = { course: "", tee: "", classification: "", length: "", from: "", through: "" };
export type GameFilters = typeof defaultFilters & { metric: MetricId; range: RangeId };
export const defaultGameFilters: GameFilters = { ...defaultFilters, metric: "scoring", range: "all" };
const yearInMs = 365 * 24 * 60 * 60 * 1000;
const gameSections = ["Scoring", "Putting", "Approach", "Distances", "Practice"] as const;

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
  loading = false,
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
  loading?: boolean;
  filters: GameFilters;
  onFiltersChange: (filters: GameFilters) => void;
  onStartRound: () => void;
  onRound?: (round: Round) => void;
  onInspectRound?: (round: Round | undefined) => void;
  active?: Round[];
}) {
  const options = metricOptions(rounds);
  const { metric, range, ...dimensions } = filters;
  const storedGoal = useLiveQuery(() => isDemo ? undefined : db.settings.get(`goal:${metric}`), [metric, isDemo]);
  const [goalInput, setGoalInput] = useState("");
  const [section, setSection] = useState<(typeof gameSections)[number]>("Scoring");
  const [terrain, setTerrain] = useState(false);
  const Trend = terrain ? SeasonTerrain : Chart;
  const [showAverage, setShowAverage] = useState(false);
  const [selectedRound, setSelectedRound] = useState<Round>();
  const [saveError, setSaveError] = useState("");
  const openingPractice = useRef(false);
  const practiceFocus = useLiveQuery(() => isDemo ? undefined : db.settings.get("practice-focus"), [isDemo]);
  const annotations = useLiveQuery(() => isDemo ? [] : db.journalEntries.filter((entry) => entry.roundId !== null).toArray(), [isDemo]);
  const unit = options.find((option) => option.id === metric)?.unit ?? "number";
  const goal = typeof storedGoal?.value === "number" ? storedGoal.value : null;
  const courses = [...new Map(rounds.map((round) => [courseKey(round), round.courseName]))].sort((a, b) => a[1].localeCompare(b[1]));
  const tees = [...new Map(rounds.filter((round) => !filters.course || courseKey(round) === filters.course).map((round) => [teeKey(round), round.teeName])).entries()].filter(([key]) => key).sort((a, b) => a[1].localeCompare(b[1]));
  const ordered = useMemo(() => rounds.filter((round) => {
    const date = round.startedAt.slice(0, 10);
    const length = round.aggregate?.holesPlayed ?? round.holes.filter((hole) => hole.played).length;
    return (!filters.course || courseKey(round) === filters.course) &&
      (!filters.tee || (filters.tee === "__unknown" ? !teeKey(round) : teeKey(round) === filters.tee)) &&
      (!filters.classification || round.classification === filters.classification) &&
      (!filters.length || (filters.length === "partial" ? length < round.holeCount : round.holeCount === Number(filters.length) && length === round.holeCount)) &&
      (!filters.from || date >= filters.from) && (!filters.through || date <= filters.through);
  }).sort(byRoundDate), [rounds, filters]);
  const now = filters.through ? Date.parse(`${filters.through}T23:59:59Z`) : isDemo ? new Date(ordered.at(-1)?.startedAt ?? 0).getTime() : Date.now();
  const cutoff = now - yearInMs;
  const inPeriod = (start: number, end: number) => ordered.filter((round) => {
    const date = new Date(round.startedAt).getTime();
    return date >= start && date < end;
  });
  const windowSize = range === "20r" ? 20 : 5;
  const ranged = useMemo(() => range === "all" ? ordered : range === "1y" ? ordered.filter((round) => Date.parse(round.startedAt) >= cutoff) : ordered.slice(-windowSize), [range, ordered, cutoff, windowSize]);
  const toPar = metric === "scoring" && goal === null && scoringToPar(ordered);
  const pointsFor = (items: Round[]) => items.map((round) => ({ round, ...(metric === "scoring" ? scoringPoint(round, toPar) : valueForRound(round, metric)) })).filter((point): point is ChartPoint => point.value !== null);
  const chartPoints = pointsFor(ranged);
  const workingView = metric + JSON.stringify(dimensions);
  const morph = useRangeMorph(range, `${workingView}:${chartPoints.length}:${goal}`);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  function inspectPoint(id: string) {
    const record = chartPoints.find((point) => point.round.id === id)?.round;
    setSelectedRound(record);
    onInspectRound?.(record);
  }
  function selectFromPointer(event: React.PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    const svg = (event.target as Element).closest<SVGSVGElement>(".performance-chart");
    const matrix = svg?.getScreenCTM();
    if (!matrix || !chartPoints.length) return;
    const x = (new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()).x - 22) / 756;
    const positions = datePositions(chartPoints.map(({ round }) => Date.parse(round.startedAt)));
    let closest = 0;
    for (let index = 1; index < positions.length; index++) if (Math.abs(positions[index] - x) < Math.abs(positions[closest] - x)) closest = index;
    inspectPoint(chartPoints[closest].round.id);
  }
  const [sheet, setSheet] = useState("");
  const safeIndex = Math.min(activeIndex ?? chartPoints.length - 1, Math.max(0, chartPoints.length - 1));
  const summary = summarizePerformance(ranged);
  function resetSelection() { setActiveIndex(null); setSelectedRound(undefined); onInspectRound?.(undefined); }
  function changeMetric(next: string) { onFiltersChange({ ...filters, metric: next }); resetSelection(); setGoalInput(""); setSheet(""); setSaveError(""); }
  function changeFilter(key: keyof typeof defaultFilters, value: string) {
    onFiltersChange({ ...filters, ...(key === "course" ? { tee: "" } : {}), [key]: value });
    resetSelection();
  }
  const previous = range === "1y" ? inPeriod(cutoff - yearInMs, cutoff) : ordered.length >= 2 * windowSize ? ordered.slice(-2 * windowSize, -windowSize) : [];
  const recentPoints = range === "all" ? pointsFor(ordered.slice(-windowSize)) : chartPoints;
  const previousPoints = pointsFor(previous);
  const recentAverage = weightedAverage(recentPoints);
  const previousAverage = weightedAverage(previousPoints);
  const scale = metric === "scoring" ? 18 : 1;
  function period(average: number, entries: ChartPoint[]) {
    return {
      value: average, reading: unit === "percent" ? formatPercent(average) : formatNumber(average * scale, 2),
      date: `${formatDate(entries[0].round.startedAt, dates)} – ${formatDate(entries.at(-1)!.round.startedAt, dates)}`,
      rounds: entries.length, recorded: entries.reduce((sum, point) => sum + point.recorded, 0)
    };
  }
  const delta = recentAverage === null || previousAverage === null ? null : (recentAverage - previousAverage) * (unit === "percent" ? 100 : scale);
  const lowerIsBetter = ["scoring", "putts", "penalties"].includes(metric);
  const higherIsBetter = ["fir", "gir", "scrambling"].includes(metric);
  const deltaReading = delta === null ? null : <small className="pin-delta" data-direction={delta === 0 || !(lowerIsBetter || higherIsBetter) ? undefined : lowerIsBetter === (delta < 0) ? "better" : "worse"}>{range === "all" && "Last 5: "}{delta < 0 ? "−" : delta > 0 ? "+" : ""}{Math.abs(delta).toFixed(1)}{unit === "percent" ? " pp" : ""} vs previous {range === "1y" ? "year" : windowSize}</small>;
  const recentRound = ordered.at(-1);
  const title = options.find((option) => option.id === metric)?.label ?? "Scoring";
  const filteredSessions = practiceSessions.filter((session) => (!filters.from || session.startedAt.slice(0, 10) >= filters.from) &&
    (!filters.through || session.startedAt.slice(0, 10) <= filters.through));
  const focus = typeof practiceFocus?.value === "string" ? practiceFocus.value : null;
  const source = selectedRound ?? chartPoints.at(-1)?.round;
  const activeFilters = Object.values(dimensions).filter(Boolean).length;
  const sourceNotes = source ? annotations?.filter((entry) => entry.roundId === source.id) ?? [] : [];
  const dates = { month: "short", day: "numeric" } as const;
  const point = activeIndex === null ? null : chartPoints[safeIndex];
  const pointSummary = point ? summarizePerformance([point.round]) : summary;
  const coverage = ({ scoring: pointSummary.scoring, fir: pointSummary.fairways, gir: pointSummary.greens, scrambling: pointSummary.scrambling, putts: pointSummary.putts, penalties: pointSummary.penalties } as Record<string, typeof summary.scoring | typeof summary.fairways>)[metric];

  async function saveGoal() {
    const raw = Number(goalInput);
    if (!goalInput || !Number.isFinite(raw) || (unit === "percent" && (raw < 0 || raw > 100))) return;
    const value = unit === "percent" ? raw / 100 : raw;
    try {
      await db.settings.put({ key: `goal:${metric}`, value, updatedAt: new Date().toISOString() });
      setGoalInput("");
      setSheet("");
      setSaveError("");
    } catch { setSaveError("Could not save the target. Try again."); }
  }

  async function setFocus(value: string) {
    try {
      await db.settings.put({ key: "practice-focus", value, updatedAt: new Date().toISOString() });
      setSaveError("");
    } catch { setSaveError("Could not save the practice focus. Try again."); }
  }
  async function trainFocus() {
    if (!focus || isDemo || openingPractice.current) return;
    openingPractice.current = true;
    try {
      const routines = await db.routines.toArray();
      const routine = routines.find((item) => item.isSystem && item.drills.some((drill) => drill.kind === "approach-random"));
      if (!routine) { location.hash = routeHref("practice"); return; }
      const existing = practiceSessions.find((item) => item.routineId === routine.id && !item.completedAt);
      const record = existing ?? await startPractice(routine, focus);
      location.hash = routeHref("practice", { session: record.id });
    } catch { setSaveError("Could not open practice. Try again."); }
    finally { openingPractice.current = false; }
  }

  return <div className="page-content pin-game">
    <div className="page-heading"><h1>{isDemo ? "Game Trends" : "Game"}</h1></div>
    <nav className="game-sections" aria-label="Game sections">
      {gameSections.map((name) => <button type="button" key={name} aria-pressed={section === name}
        onClick={() => setSection(name)}>{name}</button>)}
    </nav>
    {rounds.length > 0 && <Disclosure className="game-filters" label={`Filters${activeFilters ? ` · ${activeFilters}` : ""}`}>
      <div className="game-filter-fields">
        <label className="field"><span>Course</span><select value={filters.course} onChange={(event) => changeFilter("course", event.target.value)}><option value="">All courses</option>{courses.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
        <label className="field"><span>Tee</span><select value={filters.tee} onChange={(event) => changeFilter("tee", event.target.value)}><option value="">All tees</option>{tees.map(([key, name]) => <option key={key} value={key}>{name}</option>)}<option value="__unknown">Unspecified</option></select></label>
        <label className="field"><span>Round type</span><select value={filters.classification} onChange={(event) => changeFilter("classification", event.target.value)}><option value="">All round types</option><option value="casual">Casual</option><option value="competitive">Competitive</option><option value="tournament">Tournament</option></select></label>
        <label className="field"><span>Round length</span><select value={filters.length} onChange={(event) => changeFilter("length", event.target.value)}><option value="">All lengths</option><option value="9">9 holes played</option><option value="18">18 holes played</option><option value="partial">Partial</option></select></label>
        <label className="field"><span>From</span><input type="date" value={filters.from} max={filters.through || undefined} onChange={(event) => changeFilter("from", event.target.value)} /></label>
        <label className="field"><span>Through</span><input type="date" value={filters.through} min={filters.from || undefined} onChange={(event) => changeFilter("through", event.target.value)} /></label>
        {activeFilters > 0 && <button className="text-button" onClick={() => { onFiltersChange({ ...filters, ...defaultFilters }); resetSelection(); }}>Clear filters</button>}
      </div>
    </Disclosure>}
    {loading ? <Skeleton label="Loading game" /> : section === "Putting" ? <PuttingProfile rounds={ranged} sessions={filteredSessions} />
      : section === "Approach" ? <MissCompass rounds={ranged} demo={isDemo} />
      : section === "Distances" ? <><DistanceAtlas sessions={filteredSessions} /><WedgeMatrix sessions={filteredSessions} /></>
      : section === "Practice" ? <><PracticeConsistency sessions={filteredSessions} demo={isDemo} /><PracticeToCourse rounds={ranged} sessions={filteredSessions} /></>
      : rounds.length === 0 ? <EmptyState title={practiceSessions.length ? "No rounds recorded" : "Your first round starts here"} action={<div className="game-start-actions"><button className="button button--primary" onClick={onStartRound}>Record a Round</button>{!isDemo && <a className="button button--secondary" href={routeHref("demo")}>Explore sample rounds</a>}</div>} /> : <>
    <section className="pin-analytics">
      <div className="pin-trend" data-direction={trendDirection(chartPoints[0]?.value, chartPoints.at(-1)?.value, higherIsBetter || lowerIsBetter ? lowerIsBetter : undefined)}>
        <div ref={morph.root} onPointerDownCapture={morph.interrupt} onKeyDownCapture={morph.interrupt} onPointerUp={selectFromPointer}>
          {chartPoints.length ? <Trend key={workingView + range} points={chartPoints.map(chartDatum)} unit={unit} target={goal} displayScale={scale} heading={title} toPar={toPar} lowerIsBetter={higherIsBetter || lowerIsBetter ? lowerIsBetter : undefined} showAverage={showAverage} aggregate={activeIndex === null ? weightedAverage(chartPoints) : undefined} basis={metric === "scoring" ? toPar ? "To par per 18" : "Strokes per 18" : undefined} comparison={deltaReading} activeIndex={Math.max(0, safeIndex)} onActiveIndexChange={setActiveIndex} onInspectPoint={inspectPoint} /> : <div className="pin-chart-empty"><h2>{title}</h2><p>{ranged.length ? "No recorded outcomes." : "No rounds match this view."}</p></div>}
        </div>
        {chartPoints.length > 1 && <div className="game-chart-dates"><time dateTime={chartPoints[0].round.startedAt}>{formatDate(chartPoints[0].round.startedAt, dates)}</time><time dateTime={chartPoints.at(-1)!.round.startedAt}>{formatDate(chartPoints.at(-1)!.round.startedAt, dates)}</time></div>}
        <div className="range-select" role="group" aria-label="Chart time range">{([["5r", "5R"], ["20r", "20R"], ["1y", "1Y"], ["all", "All"]] as const).map(([id, label]) => <button type="button" aria-pressed={range === id} key={id} onClick={() => { onFiltersChange({ ...filters, range: id }); resetSelection(); }}>{label}</button>)}</div>
        {chartPoints.length > 0 && <button className="text-button game-chart-option" type="button" aria-pressed={terrain} onClick={() => setTerrain(!terrain)}>Season terrain</button>}
        <div className="game-coverage"><span>{coverage ? `${"hits" in coverage ? `${coverage.hits} / ${coverage.recorded} successes · ` : ""}${coverage.recorded} / ${coverage.eligible} ${metric === "fir" ? "known opportunities" : "eligible holes"} recorded` : `${point?.recorded ?? chartPoints.reduce((sum, item) => sum + item.recorded, 0)} values recorded`}</span></div>
        {goal !== null && <small className="game-coverage">Target · {unit === "percent" ? formatPercent(goal) : formatNumber(goal * scale, 2)}{metric === "scoring" ? " strokes per 18" : ""}</small>}
        {source && <div className="game-coverage game-source-actions">
          <a href={routeHref(isDemo ? "demo" : "game", { round: source.id })}>{selectedRound ? "Open source round" : "Open latest chart round"}</a>
          {!isDemo && <a href={routeHref("journal", { annotate: source.id })}>Annotate round</a>}
        </div>}
        {sourceNotes.length > 0 && <div className="game-coverage">{sourceNotes.map((entry) => <a key={entry.id} href={routeHref("journal", { entry: entry.id })}>{entry.title}</a>)}</div>}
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
          {metric !== "scoring" && <ListRow title="Scoring" onClick={() => changeMetric("scoring")} />}
        </div>
        {previousAverage !== null && recentAverage !== null && <Disclosure label="Compared periods" className="game-comparison">
          <PeriodComparison difference={delta!} unit={unit === "percent" ? "percentage points" : metric === "scoring" ? "strokes per 18" : title.toLowerCase()}
            earlier={period(previousAverage, previousPoints)} later={period(recentAverage, recentPoints)} />
        </Disclosure>}
      </div>
    </section>
    </>}
    {active.length > 0 && onRound && <div className="pin-group">{active.map((round) => <ListRow key={round.id} title={round.courseName} detail={hidesUnfinishedTournamentStats(round) ? "In progress" : round.holes.filter((hole) => hole.played).length + " of " + round.holeCount + " holes entered"} label={"Resume Round: " + round.courseName} onClick={() => onRound(round)} />)}</div>}
    {section === "Scoring" && (rounds.length > 0 || practiceSessions.length > 0) && <Disclosure label="Detailed breakdowns">
      <GameEvidence rounds={ranged} sessions={filteredSessions} onRound={onRound} isDemo={isDemo} focus={focus} onFocus={(value) => void setFocus(value)} onStartFocus={() => void trainFocus()} />
    </Disclosure>}
    {saveError && !sheet && <p role="alert" className="form-error">{saveError}</p>}
    {sheet && <Dialog title={sheet} className="pin-sheet" onClose={() => setSheet("")}>
      {sheet === "More metrics" && <div className="pin-group">{options.map(({ id, label }) => <ListRow key={id} title={label} onClick={() => changeMetric(id)} />)}<label className="pin-row"><input type="checkbox" checked={showAverage} onChange={(event) => setShowAverage(event.target.checked)} /> Moving average</label>{!isDemo && <ListRow title="Target" detail={title} onClick={() => setSheet("Target")} />}</div>}
      {sheet === "Target" && <div className="form-stack">
        {saveError && <p role="alert" className="form-error">{saveError}</p>}
        <label className="field"><span>Your Target <small>{unit === "percent" ? "%" : "per recorded hole"}</small></span><input type="number" min={unit === "percent" ? 0 : undefined} max={unit === "percent" ? 100 : undefined} step={unit === "percent" ? 1 : "any"} value={goalInput || (goal === null ? "" : unit === "percent" ? String(Math.round(goal * 100)) : String(goal))} onChange={(event) => setGoalInput(event.target.value)} /></label>
        <button className="button button--primary" disabled={!goalInput} onClick={() => void saveGoal()}>Save Target</button>
        {goal !== null && <button className="text-button" onClick={() => void db.settings.delete("goal:" + metric)}>Clear</button>}
      </div>}
    </Dialog>}
  </div>;
}

function MetricSummary({ label, value, detail, onClick, active }: { label: string; value: string; detail: string; onClick: () => void; active: boolean }) {
  return <button type="button" className="metric-summary" onClick={onClick} aria-pressed={active}><span>{label}</span><strong>{value}</strong><small>{detail}</small></button>;
}
