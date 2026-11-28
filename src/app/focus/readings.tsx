import { useState } from "react";
import type { ActiveFocus } from "../../intelligence/focus-store";
import type { GoalEvaluation, GoalPoint, GoalSuggestion } from "../../intelligence/goals";
import { threePuttScenario } from "../../intelligence/scenarios";
import type { Measure } from "../../intelligence/types";
import { formatDate } from "../common";
import { routeHref } from "../shell/router";
import { Chart, type ChartDatum } from "../ui/chart";
import { Icon } from "../ui/icons";
import { List } from "../ui/primitives";

const integer = new Intl.NumberFormat();
const decimal = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const percentage = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 1 });

export function numberOf(value: number): string { return integer.format(value); }

export function reading(value: number | null, unit: string, withUnit = true): string {
  if (value === null) return "Not recorded";
  if (unit === "proportion") return percentage.format(value);
  return decimal.format(value) + (withUnit ? " " + readingUnit(unit) : "");
}

export function readingUnit(unit: string): string {
  return unit.endsWith("per 18 holes") ? "per 18 holes" : unit;
}

function isPractice(goal: GoalEvaluation) {
  return goal.id === "lag-putting" || goal.id === "wedge-distance";
}

function sample(measure: Measure, practice: boolean): string {
  const noun = practice ? "attempt" : "hole";
  if (measure.n === 0 && measure.eligible === 0) return practice ? "No attempts" : "No holes";
  if (measure.n !== measure.eligible) return `${numberOf(measure.n)} of ${numberOf(measure.eligible)} ${noun}s recorded`;
  return `${numberOf(measure.n)} recorded ${noun}${measure.n === 1 ? "" : "s"}`;
}

function suggestionEvidence({ goal }: GoalSuggestion) {
  const { recent } = goal;
  const practice = isPractice(goal);
  const recorded = sample(recent, practice);
  if (goal.id === "three-putts" && recent.value !== null) {
    const count = Math.round(recent.value / 18 * recent.n);
    const label = `${numberOf(count)} three-putt${count === 1 ? "" : "s"}`;
    return recent.n === recent.eligible ? `${label} in your last ${recorded}` : `${label} · ${recorded}`;
  }
  const current = reading(recent.value, recent.unit);
  const baseline = reading(goal.baseline.value, goal.baseline.unit);
  return `${current} recent · ${baseline} baseline · ${recorded}`;
}

export function GoalList({ suggested, selectable, onSelect }: {
  suggested: GoalSuggestion[]; selectable: GoalEvaluation[]; onSelect: (goal: GoalEvaluation) => void;
}) {
  function group(title: string, rows: { goal: GoalEvaluation; detail?: string }[]) {
    if (!rows.length) return null;
    return <section className="focus-goal-section">
      <h2>{title}</h2>
      <List label={title}>{rows.map(({ goal, detail }) =>
        <li key={goal.id}>
          <button type="button" className="pin-row focus-row focus-goal-row" onClick={() => onSelect(goal)}>
            <span className="focus-row-copy"><strong>{goal.title}</strong>{detail && <small>{detail}</small>}</span>
            <Icon name="chevron" size={16} />
          </button>
        </li>
      )}</List>
    </section>;
  }
  return <>{group("Suggested from your records", suggested.map((suggestion) => ({ goal: suggestion.goal, detail: suggestionEvidence(suggestion) })))}
    {group("Choose a goal", selectable.map((goal) => ({ goal, detail: goal.sufficiency.sufficient ? undefined : "Not enough records yet" })))}</>;
}

export function GoalReading({ goal, animate, onAnimationEnd }: { goal: GoalEvaluation; animate: boolean; onAnimationEnd: () => void }) {
  const { recent, baseline } = goal;
  const practice = isPractice(goal);
  const sessions = goal.trend.filter((point) => point.measure.n > 0).length;
  const recentCount = Math.min(practice ? 3 : 5, sessions);
  const period = practice ? "session" : "round";
  return <section aria-label="Focus readings" className={`focus-reading${animate ? " focus-reading--enter" : ""}`} onAnimationEnd={onAnimationEnd}>
    <div className="focus-reading-recent">
      <span className="focus-reading-label">Recent</span>
      <div className={recent.value === null ? "focus-reading-missing" : "focus-reading-value"}>
        <strong>{reading(recent.value, recent.unit, false)}</strong>
        {recent.value !== null && recent.unit !== "proportion" && <span>{readingUnit(recent.unit)}</span>}
      </div>
      <p className="focus-secondary">{recentCount > 0 ? `Last ${recentCount} ${period}${recentCount === 1 ? "" : "s"} · ` : ""}{sample(recent, practice)}</p>
      {!goal.sufficiency.sufficient && recent.value !== null && <p className="focus-secondary">Early read, n = {numberOf(recent.n)}</p>}
    </div>
    <div className="focus-reading-baseline">
      <span className="focus-reading-label">Baseline</span>
      <strong>{reading(baseline.value, baseline.unit)}</strong>
      <p className="focus-secondary">{sample(baseline, practice)}</p>
    </div>
  </section>;
}

export function pointLink(point: GoalPoint): string {
  const evidence = point.measure.evidence[0];
  return evidence?.kind === "practice-attempt"
    ? routeHref("practice", { session: evidence.sessionId ?? point.id })
    : routeHref("journal", { round: evidence?.roundId ?? point.id });
}

export function evidencePoints(goal: GoalEvaluation): GoalPoint[] {
  return goal.trend.filter((point) => point.measure.value !== null);
}

export function FocusTrend({ points, goal, selected, target, onSelect }: {
  points: GoalPoint[]; goal: GoalEvaluation; selected: GoalPoint | undefined; target: number | null; onSelect: (id: string) => void;
}) {
  if (points.length < 3) return null;
  const data: ChartDatum[] = points.map(({ id, date, label, measure }) => ({
    id, timestamp: Date.parse(date), label: formatDate(date, { month: "short", day: "numeric" }), detail: label, value: measure.value!, recorded: measure.n
  }));
  const selectedIndex = points.findIndex((point) => point.id === selected?.id);
  const index = selectedIndex < 0 ? points.length - 1 : selectedIndex;
  return <section className="focus-section focus-trend" aria-label="Trend">
    <div className="focus-section-head"><h2>Trend</h2>{selected && <span className="focus-secondary">
      {formatDate(selected.date, { month: "short", day: "numeric" })} · {reading(selected.measure.value, selected.measure.unit)}
    </span>}</div>
    <Chart points={data} unit={goal.recent.unit === "proportion" ? "percent" : "number"} target={target} activeIndex={Math.min(index, data.length - 1)}
      onActiveIndexChange={() => {}} onInspectPoint={onSelect} lowerIsBetter={goal.direction === "lower"}
      heading="Trend" smooth />
  </section>;
}

export function SourceInspector({ point, onAsk }: { point: GoalPoint | undefined; onAsk: () => void }) {
  const practice = point?.measure.provenance.includes("practice") ?? false;
  return <aside className="focus-inspector" aria-label="Focus source record inspector">
    <h2>Source record</h2>
    {point ? <div className="focus-source">
      <p className="focus-secondary">{formatDate(point.date)}</p>
      <strong>{reading(point.measure.value, point.measure.unit)}</strong>
      <span>{point.label}</span>
      <p className="focus-secondary">{practice ? "Practice attempts" : "Hole records"} · {sample(point.measure, practice)}</p>
      <a href={pointLink(point)} className="focus-link">Open record <Icon name="chevron" size={15} /></a>
    </div> : <p className="focus-secondary">No evidence recorded</p>}
    <AskEntry onAsk={onAsk} />
  </aside>;
}

export function AskEntry({ onAsk }: { onAsk: () => void }) {
  return <button type="button" className="pin-row focus-row focus-ask-entry" title="Ask ChatGPT (A)" aria-keyshortcuts="A" onClick={onAsk}>
    <strong>Ask ChatGPT</strong><Icon name="chevron" size={16} />
  </button>;
}

export function EvidenceList({ points, selected }: { points: GoalPoint[]; selected: GoalPoint | undefined }) {
  const [expanded, setExpanded] = useState(false);
  function item(point: GoalPoint) {
    return <li key={point.id}><a href={pointLink(point)} className="pin-row focus-row focus-source-row" data-selected={point.id === selected?.id || undefined}>
      <span className="focus-row-copy"><strong>{point.label}</strong><small>{formatDate(point.date)}</small></span>
      <span className="focus-source-value">{reading(point.measure.value, point.measure.unit)}</span>
      <Icon name="chevron" size={14} />
    </a></li>;
  }
  const newest = points.slice().reverse();
  return <section className="focus-section">
    <div className="focus-section-head"><h2>Evidence</h2>{points.length > 0 && <span className="focus-secondary">{numberOf(points.length)} records</span>}</div>
    {points.length > 0 ? <List label="Evidence records">{(expanded ? newest : newest.slice(0, 3)).map(item)}</List>
      : <p className="focus-secondary">No evidence recorded</p>}
    {points.length > 3 && <button type="button" className="focus-link" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "Show fewer records" : "Show older records"}</button>}
  </section>;
}

export function Scenario({ active, goal }: { active: ActiveFocus; goal: GoalEvaluation }) {
  if (goal.id !== "three-putts" || goal.recent.value === null) return null;
  const target = active.target ?? Math.max(0, Math.round(goal.recent.value - 1));
  const scenario = threePuttScenario(goal.recent, target);
  if (scenario.strokesPer18 === null) return null;
  return <details className="focus-scenario">
    <summary>
      <span>If you averaged {decimal.format(target)} per 18, you’d save {decimal.format(scenario.strokesPer18)} {scenario.strokesPer18 === 1 ? "stroke" : "strokes"} per 18</span>
      <Icon name="chevron" size={16} />
    </summary>
    <ol>{scenario.arithmetic.map((step) => <li key={step}>{step}</li>)}</ol>
    {scenario.assumptions.map((assumption) => <p key={assumption}>{assumption}</p>)}
  </details>;
}
