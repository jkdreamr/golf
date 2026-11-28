import { useMemo, useRef, useState } from "react";
import type { JournalEntry, JournalKind, PracticeSession, Round } from "../../domain/types";
import { formatDate } from "../common";
import { Button, Segmented } from "../ui/primitives";
import { saveYearCard, YearDial, type YearHighlight } from "./golf-year-art";
import { golfYears, months, yearHighlights, type YearRecord } from "./golf-year-data";
import { DataTable, Instrument, Selector } from "./instrument";
import { RollingNumber } from "./motion";

export interface TimelineEvent {
  key: string;
  kind: JournalKind;
  title: string;
  date: string;
  open: () => void;
}

const lanes = [
  ["round", "Rounds", "R"], ["practice", "Practice", "P"], ["lesson", "Lessons", "L"],
  ["equipment", "Equipment", "E"], ["goal", "Goals", "G"], ["note", "Notes", "N"], ["swing-thought", "Swing thoughts", "S"]
] as const;

export function PerformanceTimeline({ events }: { events: TimelineEvent[] }) {
  const [selection, setSelection] = useState("");
  const [kind, setKind] = useState("all");
  const rows = useMemo(() => events.filter((event) => Number.isFinite(Date.parse(event.date)) && (kind === "all" || kind === event.kind))
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date)), [events, kind]);
  const index = rows.findIndex(({ key }) => key === selection);
  const selected = rows[index < 0 ? rows.length - 1 : index];
  const offset = Math.max(0, Math.min(rows.length - 30, (index < 0 ? rows.length - 1 : index) - 15));
  const visible = rows.slice(offset, offset + 30);
  const visibleLanes = lanes.filter(([kind]) => visible.some((event) => event.kind === kind));
  const laneName = (kind: JournalKind) => lanes.find(([id]) => id === kind)?.[1] ?? kind;
  const first = Date.parse(visible[0]?.date);
  const duration = Date.parse(visible.at(-1)?.date ?? "") - first;
  const x = (date: string) => duration ? 28 + (Date.parse(date) - first) / duration * 312 : 184;
  return <Instrument title="Performance timeline" takeaway={selected
    ? `${rows.length} ${rows.length === 1 ? "activity" : "activities"} · ${formatDate(rows[0].date)} to ${formatDate(rows.at(-1)!.date)}`
    : "Log a round, practice or journal entry to start your timeline."}>
    {events.length > 0 && <Selector label="Activity type" value={kind} onChange={(value) => { setKind(value); setSelection(""); }}
      options={[["all", "All activity"], ...lanes.filter(([kind]) => events.some((event) => event.kind === kind)).map(([id, label]): [string, string] => [id, label])]} />}
    {selected && <>
      <div className="viz-plot viz-plot--timeline">
        <svg viewBox={`0 0 360 ${visibleLanes.length * 25 + 14}`} aria-hidden="true">
          <line className="viz-guide" x1={x(selected.date)} x2={x(selected.date)} y1="4" y2={visibleLanes.length * 25 + 5} />
          {visibleLanes.map(([kind, , symbol], i) => <g key={kind}>
            <text x="5" y={18 + i * 25}>{symbol}</text>
            <line x1="24" x2="344" y1={14 + i * 25} y2={14 + i * 25} />
            {visible.filter((event) => event.kind === kind && event.key !== selected.key).map((event) =>
              <circle className="viz-dot" key={event.key} cx={x(event.date)} cy={14 + i * 25} r="3" />)}
            {selected.kind === kind && <circle className="viz-dot" data-current="true" cx={x(selected.date)} cy={14 + i * 25} r="5" />}
          </g>)}
        </svg>
      </div>
      <p className="viz-legend">{visibleLanes.map(([, label, symbol]) => `${symbol}: ${label}`).join(" · ")}</p>
      {rows.length > 1 && <label className="viz-range"><span>Activity {(index < 0 ? rows.length - 1 : index) + 1} of {rows.length}</span>
        <input type="range" min="0" max={rows.length - 1} value={index < 0 ? rows.length - 1 : index} aria-label="Select activity"
          aria-valuetext={`${formatDate(selected.date)}: ${selected.title}`} onChange={(event) => setSelection(rows[Number(event.target.value)].key)} />
      </label>}
      <div className="viz-record"><div><strong>{selected.title}</strong><small>{formatDate(selected.date)} · {laneName(selected.kind)}</small></div>
        <Button tone="secondary" onClick={selected.open}>Open source record</Button></div>
      <DataTable title={visible.length < rows.length ? "Activity data near selection" : "Activity data"} columns={["Activity", "Type", "Date"]}
        rows={visible.map((event) => ({ key: event.key, cells: [<button className="text-button" type="button" onClick={event.open}>{event.title}</button>, laneName(event.kind), formatDate(event.date)] }))} />
    </>}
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
        <dl className="viz-year-scale"><dt>Score to par · outside in</dt><dd>Under par · 0–3 · +4–9 · +10–17 · +18 and up · Unknown</dd></dl>
      </div>
    </div>
    <DataTable title="Year data" columns={["Month", "Rounds", "Practice sessions", "Scored holes"]}
      rows={rows.map((row, i) => ({ key: months[i], cells: [months[i], row.rounds, row.practice, row.holes] }))} />
  </Instrument>;
}
