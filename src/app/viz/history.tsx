import { useMemo, useRef, useState } from "react";
import type { JournalEntry, PracticeSession, Round } from "../../domain/types";
import { formatDate } from "../common";
import { Button, Segmented } from "../ui/primitives";
import { saveYearCard, YearDial, type YearHighlight } from "./golf-year-art";
import { golfYears, months, yearHighlights, type YearRecord } from "./golf-year-data";
import { DataTable, Instrument, Selector } from "./instrument";
import { RollingNumber } from "./motion";
import { activityNames, dateEvents, day, eventLane, eventScore, eventType, fitWindow, nearestEvent, recentRoundAverage, scoreText, windowSpan, type DatedEvent, type TimelineEvent } from "./timeline-data";
import { TimelineOverview, TimelinePlot, useInstrumentWidth } from "./timeline-plot";

export type { TimelineEvent } from "./timeline-data";

const readableDate = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });
const eventLabel = (event: DatedEvent) => {
  const type = eventType(event);
  if (type === "round") return "Round";
  if (type === "lesson") return "Lesson";
  if (type === "note") return "Note";
  if (type === "goal") return "Goal";
  if (type === "swing-thought") return "Swing thought";
  return activityNames[type];
};

export function PerformanceTimeline({ events }: { events: readonly TimelineEvent[] }) {
  const all = useMemo(() => dateEvents(events), [events]);
  return all.length ? <TimelineHistory all={all} /> :
    <Instrument title="Performance timeline" takeaway="No recorded activity yet" />;
}

function TimelineHistory({ all }: { all: DatedEvent[] }) {
  const [selection, setSelection] = useState("");
  const [kind, setKind] = useState("all");
  const [pan, setPan] = useState<number | null>(null);
  const [zoom, setZoom] = useState<number | null>(null);
  const { ref, width, wide } = useInstrumentWidth();
  const scrubInput = useRef<HTMLInputElement>(null);
  const last = all[all.length - 1].time;
  const history = { start: all[0].time, end: Math.max(last, all[0].time + day) };
  const rows = kind === "all" ? all : all.filter((event) => kind === "journal" ? eventLane(event) === kind : eventType(event) === kind);
  const filters = Object.entries(activityNames).filter(([type]) =>
    all.some((event) => type === "journal" ? eventLane(event) === "journal" : eventType(event) === type));
  const span = zoom ?? windowSpan(history.end, wide ? 12 : 6);
  const view = fitWindow(history, span, pan ?? ((rows.at(-1)?.time ?? last) - span));
  const visible = rows.filter(({ time }) => time >= view.start && time <= view.end);
  const selected = visible.find(({ key }) => key === selection) ?? visible.at(-1);
  const index = selected ? rows.indexOf(selected) : -1;
  const tableCenter = index >= 0 ? index : rows.indexOf(nearestEvent(rows, (view.start + view.end) / 2)!);
  const offset = Math.max(0, Math.min(rows.length - 30, tableCenter - 15));
  const table = rows.slice(offset, offset + 30);
  const score = selected ? eventScore(selected) : null;
  const average = wide && selected ? recentRoundAverage(all, selected) : null;
  const nearestIndex = selected ? index : rows.indexOf(nearestEvent(rows, view.end)!);
  function select(i: number) {
    const event = rows[i];
    if (!event) return;
    setSelection(event.key);
    if (event.time < view.start) setPan(event.time);
    else if (event.time > view.end) setPan(event.time - (view.end - view.start));
  }
  return <Instrument title="Performance timeline" takeaway={`${rows.length} recorded ${rows.length === 1 ? "activity" : "activities"}`}>
    <div className="viz-instrument-split viz-timeline-layout">
      <div className="viz-timeline-canvas" ref={ref}>
        <div className="viz-timeline-toolbar">
          <div className="viz-timeline-reading" aria-live="polite">
            <strong>{selected ? readableDate.format(selected.time) : "No activity in view"}</strong>
            {selected && <span>{score === null ? selected.kind === "round" ? "Score to par not recorded" : eventLabel(selected) :
              <><b><RollingNumber value={score} format={(value) => scoreText(Math.round(value))} /></b> to par</>}</span>}
          </div>
          <select className="viz-timeline-filter" aria-label="Activity type" value={kind}
            onChange={(event) => { setKind(event.currentTarget.value); setSelection(""); setPan(null); }}>
            <option value="all">All activity</option>
            {filters.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
        <div className="viz-timeline-surface">
          {rows.length > 0 && <input ref={scrubInput} type="range" className="sr-only" min="0" max={Math.max(1, rows.length - 1)} value={Math.max(0, nearestIndex)}
            aria-label="Select activity" aria-valuetext={selected ? `${readableDate.format(selected.time)}: ${selected.title}` : "No activity in view"}
            onChange={(event) => select(event.currentTarget.valueAsNumber)}
            onKeyDown={(event) => {
              if (event.key === "Enter") { event.preventDefault(); selected?.open(); }
            }} />}
          <TimelinePlot rows={rows} visible={visible} selected={selected} view={view} width={width} select={select}
            focusScrubber={() => scrubInput.current?.focus({ preventScroll: true })} />
        </div>
        <TimelineOverview rows={all} history={history} view={view} width={width}
          move={(start) => { setPan(start); setSelection(""); }}
          resize={(next) => { setZoom(next.end - next.start); setPan(next.start); }} />
      </div>
      {selected && <div className="viz-timeline-panel">
        <div>
          <span>{eventLabel(selected)}</span>
          <h3>{selected.title}</h3>
          <p>{readableDate.format(selected.time)}{score !== null && ` · ${scoreText(score)} to par`}</p>
          {average && <p className="viz-timeline-average">Rolling avg {scoreText(Number(average.mean.toFixed(1)))} · last {average.count} {average.count === 1 ? "round" : "rounds"}</p>}
        </div>
        <Button tone="secondary" aria-label="Open source record" onClick={selected.open}>Open</Button>
      </div>}
    </div>
    <DataTable title={table.length < rows.length ? "Activity data near selection" : "Activity data"} columns={["Activity", "Type", "Date"]}
      rows={table.map((event) => ({ key: event.key, cells: [<button className="text-button" type="button" onClick={event.open}>{event.title}</button>,
        eventLabel(event), readableDate.format(event.time)] }))} />
  </Instrument>;
}

const noEntries: readonly JournalEntry[] = [];
const shortDate = { month: "short", day: "numeric" } as const;
const countText = (value: number) => String(Math.round(value));
const yearDate = (date: string) => formatDate(/^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T00:00:00` : date, shortDate);
const describeRecord = (item: YearRecord) => item.kind === "round"
  ? item.score === null ? "Round" : `${item.score} strokes`
  : item.kind === "practice" ? "Practice" : item.kind === "lesson" ? "Lesson" : "Equipment";

export function GolfYear({ rounds, sessions, entries = noEntries }: { rounds: Round[]; sessions: PracticeSession[]; entries?: readonly JournalEntry[] }) {
  const [selection, setSelection] = useState("");
  const [month, setMonth] = useState<number | null>(null);
  const [reveal, setReveal] = useState(true);
  const [error, setError] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  const history = useMemo(() => golfYears(rounds, sessions, entries), [rounds, sessions, entries]);
  const years = [...history.keys()].sort((a, b) => b - a);
  const year = years.includes(Number(selection)) ? Number(selection) : years[0];
  const rows = history.get(year);
  if (!rows) return <Instrument title="Golf year" takeaway="No completed activity yet" />;

  const totals = rows.reduce((total, row) => ({ rounds: total.rounds + row.rounds, practice: total.practice + row.practice }), { rounds: 0, practice: 0 });
  const current = month === null ? null : rows[month];
  const counts = current ?? totals;
  const { best, busiest, longest } = yearHighlights(rows);
  const highlights: YearHighlight[] = [
    ...(best ? [{ label: "Best round", value: `${best.score} · ${best.title} · ${yearDate(best.date)}` }] : []),
    ...(busiest >= 0 ? [{ label: "Busiest month", value: `${months[busiest]} · ${rows[busiest].records.length} activities` }] : []),
    ...(longest ? [{ label: "Practice streak", value: `${longest} ${longest === 1 ? "week" : "weeks"}` }] : [])
  ];
  const chooseYear = (value: string) => { setSelection(value); setMonth(null); setReveal(false); };
  const yearOptions = years.map((value) => ({ id: String(value), label: String(value) }));
  async function save() {
    if (!svg.current) return;
    setError(false);
    try { await saveYearCard(svg.current, year, totals, highlights); }
    catch { setError(true); }
  }
  return <Instrument title="Golf year" takeaway={busiest >= 0 ? `${months[busiest]} was busiest` : "Activity by month"}>
    <div className="viz-year-controls">
      {years.length <= 4 ? <div className="viz-compact-segments"><Segmented label="Year" value={String(year)} options={yearOptions} onChange={chooseYear} /></div>
        : <Selector label="Year" value={String(year)} options={yearOptions.map(({ id, label }) => [id, label])} onChange={chooseYear} />}
      <Button tone="secondary" onClick={() => { void save(); }}>Save year PNG</Button>
    </div>
    {error && <p role="status">Could not save the image. Try again.</p>}
    <div className="viz-year">
      <div className="viz-year-visual">
        <YearDial svgRef={svg} year={year} rows={rows} month={month} reveal={reveal} select={(i) => setMonth(month === i ? null : i)} />
        <div className="viz-year-center" aria-hidden="true">
          <span>{month === null ? "Whole year" : months[month]}</span>
          <strong>{year}</strong>
          <div><b><RollingNumber value={counts.rounds} format={countText} /></b> rounds <i>·</i> <b><RollingNumber value={counts.practice} format={countText} /></b> sessions</div>
        </div>
        <p className="sr-only" aria-live="polite">{month === null ? year : months[month]}: {counts.rounds} {counts.rounds === 1 ? "round" : "rounds"} and {counts.practice} practice {counts.practice === 1 ? "session" : "sessions"}</p>
      </div>
      <div className="viz-year-panel">
        <div>
          <h3>Highlights</h3>
          <dl className="viz-year-highlights">{highlights.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        </div>
        {current && month !== null && <div className="viz-year-detail">
          <div><h3>{months[month]}</h3><Button tone="quiet" onClick={() => setMonth(null)}>Whole year</Button></div>
          <p>{current.holes} scored holes</p>
          {current.records.length ? <ul>{[...current.records].sort((a, b) => a.day - b.day).map((item) =>
            <li key={`${item.kind}-${item.id}`}><span>{item.title}</span><small>{yearDate(item.date)} · {describeRecord(item)}</small></li>)}</ul>
            : <p>No recorded activity</p>}
        </div>}
        <ul className="viz-year-key" aria-label="Plot key">
          <li><i data-mark="round" /> Rounds</li><li><i data-mark="practice" /> Practice</li><li><i data-mark="event" /> Lessons &amp; equipment</li>
        </ul>
      </div>
    </div>
    <DataTable title="Year data" columns={["Month", "Rounds", "Practice sessions", "Scored holes"]}
      rows={rows.map((row, i) => ({ key: months[i], cells: [months[i], row.rounds, row.practice, row.holes] }))} />
  </Instrument>;
}
