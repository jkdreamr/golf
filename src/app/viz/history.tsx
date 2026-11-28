import { useMemo, useState } from "react";
import type { JournalKind, PracticeSession, Round } from "../../domain/types";
import { summarizePerformance } from "../../stats/engine";
import { formatDate } from "../common";
import { Button } from "../ui/primitives";
import { DataTable, Instrument, Selector } from "./instrument";
import { localYear } from "./instrument-data";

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

const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const shortMonth = months.map((month) => month.slice(0, 3));
const sweep = Math.PI / 6;
const center = 180;
const polar = (angle: number, radius: number) => [center + Math.sin(angle) * radius, center - Math.cos(angle) * radius] as const;
const monthIndex = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) ? Number(date.slice(5, 7)) - 1 : new Date(date).getMonth();
const scaled = (count: number, max: number) => max && count ? 15 + 57 * count / max : 0;
type Monthly = { rounds: number; practice: number; holes: number };

function rings(row: Monthly, index: number, max: number) {
  const a = index * sweep;
  return {
    label: polar(a, 157),
    baseline: [polar(a - .205, 77), polar(a + .205, 77)] as const,
    round: [polar(a - .09, 82), polar(a - .09, 82 + scaled(row.rounds, max))] as const,
    practice: [polar(a + .09, 82), polar(a + .09, 82 + scaled(row.practice, max))] as const
  };
}

function yearArt(pen: CanvasRenderingContext2D, rows: Monthly[], year: number, max: number, theme: CSSStyleDeclaration) {
  const token = (name: string) => theme.getPropertyValue(name).trim();
  pen.fillStyle = token("--surface"); pen.fillRect(0, 0, 1080, 1080);
  pen.fillStyle = token("--ink"); pen.font = "600 41px system-ui"; pen.fillText("Pin · Golf year", 74, 107);
  pen.save(); pen.translate(158, 130); pen.scale(764 / 360, 764 / 360);
  function line(points: readonly [readonly [number, number], readonly [number, number]], color: string, width: number, dashed = false) {
    pen.strokeStyle = token(color); pen.lineWidth = width; pen.setLineDash(dashed ? [3, 3] : []); pen.beginPath();
    pen.moveTo(...points[0]); pen.lineTo(...points[1]); pen.stroke();
  }
  rows.forEach((row, i) => {
    const mark = rings(row, i, max);
    line(mark.baseline, "--line-strong", 1);
    if (row.rounds) line(mark.round, "--ink", 4);
    if (row.practice) line(mark.practice, "--ink-secondary", 2, true);
    pen.fillStyle = token("--ink-secondary"); pen.font = "11px system-ui"; pen.textAlign = "center"; pen.textBaseline = "middle";
    pen.fillText(shortMonth[i], ...mark.label);
  });
  pen.fillStyle = token("--ink"); pen.font = "650 41px system-ui"; pen.fillText(String(year), center, center);
  pen.restore();
  pen.fillStyle = token("--ink"); pen.font = "600 34px system-ui";
  pen.fillText(`${rows.reduce((n, row) => n + row.rounds, 0)} rounds · ${rows.reduce((n, row) => n + row.practice, 0)} practice sessions`, 74, 951);
  pen.fillStyle = token("--ink-secondary"); pen.font = "25px system-ui";
  pen.fillText("Solid: rounds   ·   Dashed: practice", 74, 1007);
}

export function GolfYear({ rounds, sessions }: { rounds: Round[]; sessions: PracticeSession[] }) {
  const [selection, setSelection] = useState("");
  const [month, setMonth] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const history = useMemo(() => {
    const history = new Map<number, Monthly[]>();
    function group(date: string) {
      const year = localYear(date);
      if (!Number.isFinite(year)) return;
      if (!history.has(year)) history.set(year, months.map(() => ({ rounds: 0, practice: 0, holes: 0 })));
      return history.get(year)?.[monthIndex(date)];
    }
    for (const round of rounds) {
      if (round.status !== "complete") continue;
      const row = group(round.startedAt);
      if (row) { row.rounds++; row.holes += summarizePerformance([round]).scoring.recorded; }
    }
    for (const session of sessions) {
      if (!session.completedAt) continue;
      const row = group(session.startedAt);
      if (row) row.practice++;
    }
    return history;
  }, [rounds, sessions]);
  const years = [...history.keys()].sort((a, b) => b - a);
  const year = years.includes(Number(selection)) ? Number(selection) : years[0];
  const rows = history.get(year);
  const max = Math.max(0, ...(rows ?? []).flatMap(({ rounds, practice }) => [rounds, practice]));
  const totals = rows?.reduce((total, row) => ({ rounds: total.rounds + row.rounds, practice: total.practice + row.practice }), { rounds: 0, practice: 0 });
  const current = month === null ? null : rows?.[month];
  async function savePng() {
    if (!rows) return;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1080;
    const pen = canvas.getContext("2d");
    if (!pen) throw new Error("Canvas unavailable");
    yearArt(pen, rows, year, max, getComputedStyle(document.documentElement));
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("PNG unavailable")), "image/png"));
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = `pin-golf-year-${year}.png`; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
  return <Instrument title="Golf year" takeaway={totals ? `${year}: ${totals.rounds} ${totals.rounds === 1 ? "round" : "rounds"} and ${totals.practice} practice ${totals.practice === 1 ? "session" : "sessions"} completed`
    : "Finish a round or practice session to start your annual recap."}>
    {rows && <>
      <div className="viz-year">
        <svg viewBox="0 0 360 360" role="img" aria-label={`Monthly golf activity in ${year}. Solid marks are rounds; dashed marks are practice.`}>
          <circle className="viz-year-ring" cx={center} cy={center} r="72" />
          {rows.map((row, i) => {
            const mark = rings(row, i, max);
            const path = (points: typeof mark.round) => `M${points[0].join(" ")} L${points[1].join(" ")}`;
            return <g key={i} data-current={month === i}>
              <path className="viz-year-baseline" d={path(mark.baseline)} />
              {row.rounds > 0 && <path className="viz-year-round" d={path(mark.round)} />}
              {row.practice > 0 && <path className="viz-year-practice" d={path(mark.practice)} />}
              <text x={mark.label[0]} y={mark.label[1]} textAnchor="middle" dominantBaseline="central">{shortMonth[i]}</text>
            </g>;
          })}
          <text className="viz-year-number" x={center} y={center} textAnchor="middle" dominantBaseline="central">{year}</text>
        </svg>
        <div>
          <Selector label="Year" options={years.map((value) => [String(value), String(value)])} value={String(year)} onChange={(value) => { setSelection(value); setMonth(null); }} />
          <Selector label="Month" value={month === null ? "" : String(month)} onChange={(value) => setMonth(value === "" ? null : Number(value))}
            options={[["", "Whole year"], ...months.map((label, i): [string, string] => [String(i), label])]} />
          {current && <p className="viz-readout">{current.rounds} rounds · {current.practice} practice sessions · {current.holes} scored holes</p>}
          <p className="viz-legend">Solid: rounds · Dashed: practice. Empty months have no completed activity logged.</p>
          <Button tone="secondary" onClick={() => { setError(false); void savePng().catch(() => setError(true)); }}>Save year PNG</Button>
          {error && <p role="status">Could not save the image. Try again.</p>}
        </div>
      </div>
      <DataTable title="Year data" columns={["Month", "Rounds", "Practice sessions", "Scored holes"]}
        rows={rows.map((row, i) => ({ key: months[i], cells: [months[i], row.rounds, row.practice, row.holes] }))} />
    </>}
  </Instrument>;
}
