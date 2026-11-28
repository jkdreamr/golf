import { useMemo, useState } from "react";
import type { PracticeSession, Round } from "../../domain/types";
import { firstPuttResults, practiceResults } from "../../stats/explorer";
import { formatDate, formatPercent } from "../common";
import { routeHref } from "../shell/router";
import { DataTable, Instrument, Selector } from "./instrument";
import { sessionRuns } from "./instrument-data";

export function PracticeToCourse({ rounds, sessions }: { rounds: Round[]; sessions: PracticeSession[] }) {
  const [selection, setSelection] = useState("");
  const rows = useMemo(() => {
    const practice = [...practiceResults(sessions).putting];
    return firstPuttResults(rounds).map((course) => {
      const ladder = practice.filter(([distance]) => distance > course.min && distance <= course.max)
        .reduce((result, [, counts]) => ({
          hits: result.hits + counts.hits, recorded: result.recorded + counts.recorded, eligible: result.eligible + counts.eligible
        }), { hits: 0, recorded: 0, eligible: 0 });
      const label = course.max === Infinity ? `Over ${course.min} ft` : course.min ? `Over ${course.min} to ${course.max} ft` : `Up to ${course.max} ft`;
      return { label, ladder, course };
    }).filter(({ course, ladder }) => course.eligible || ladder.eligible);
  }, [rounds, sessions]);
  const current = rows.find(({ label }) => label === selection) ?? rows.find(({ course, ladder }) => course.recorded && ladder.recorded) ?? rows[0];
  const rate = (row: { hits: number; recorded: number }) => row.recorded ? row.hits / row.recorded : null;
  const reading = (row: { hits: number; recorded: number }) => row.recorded ? `${row.hits}/${row.recorded} · ${formatPercent(rate(row))}` : "Not recorded";
  return <Instrument title="Practice to course" takeaway={current?.course.recorded && current.ladder.recorded
    ? `${formatPercent(rate(current.ladder))} made in practice, ${formatPercent(rate(current.course))} holed in one on course · ${current.label.toLowerCase()}`
    : "Compare practice makes and course one-putts when both are recorded at similar distances."}>
    {current && <>
      <Selector label="Distance range" value={current.label} onChange={setSelection} options={rows.map(({ label }) => [label, label])} />
      <div className="viz-pair">
        {([["Practice", current.ladder], ["On course", current.course]] as const).map(([label, row]) => <div key={label}>
          <span>{label}</span><div>{row.recorded ? <meter aria-label={label} min={0} max={1} value={rate(row)!} /> : "—"}</div><strong>{reading(row)}</strong>
        </div>)}
      </div>
      <p className="viz-legend">Distance mix and playing conditions can differ. This comparison does not show that practice caused a change.</p>
      <DataTable title="Practice and course data" columns={["Distance", "Practice makes", "Practice recorded / eligible", "Course one-putts", "Course recorded / eligible"]}
        rows={rows.map(({ label, ladder, course }) => ({ key: label, cells: [label, ladder.hits, `${ladder.recorded}/${ladder.eligible}`, course.hits, `${course.recorded}/${course.eligible}`] }))} />
    </>}
  </Instrument>;
}

export function PracticePulse({ session }: { session: PracticeSession }) {
  const [selection, setSelection] = useState("");
  const [attemptIndex, setAttemptIndex] = useState<number | null>(null);
  const drills = [...new Set(session.attempts.map(({ drillId }) => drillId))];
  const drillId = drills.includes(selection) ? selection : drills[0];
  const drillName = (id: string) => session.routineSnapshotSource === "recorded" ? session.routineSnapshot?.drills.find((drill) => drill.id === id)?.name : undefined;
  const { attempts, made, recorded, best } = sessionRuns(session, drillId);
  const index = Math.min(attemptIndex ?? attempts.length - 1, attempts.length - 1);
  const current = attempts[index];
  const offset = Math.max(0, Math.min(index - 5, attempts.length - 10));
  const outcome = (value: boolean | null) => value === true ? "Success" : value === false ? "Miss" : "Outcome not recorded";
  return <Instrument title="Practice pulse" takeaway={recorded
    ? `${made} of ${recorded} recorded outcomes were successes · longest run: ${best}`
    : attempts.length ? `${attempts.length} attempts logged without success or miss outcomes` : "No attempts logged yet."}>
    {drills.length > 1 && <Selector label="Drill" value={drillId} onChange={(id) => { setSelection(id); setAttemptIndex(null); }}
      options={drills.map((id, i) => [id, drillName(id) ?? `Drill ${i + 1}`])} />}
    {current && <>
      <div className="viz-pulse" aria-hidden="true">{attempts.slice(offset, offset + 10).map(({ id, made }, i) =>
        <span key={id} data-outcome={made === true ? "success" : made === false ? "miss" : "unknown"} data-current={i + offset === index}>
          {made === true ? "✓" : made === false ? "×" : "·"}
        </span>)}</div>
      {attempts.length > 1 && <label className="viz-range"><span>Attempt {index + 1} of {attempts.length}</span>
        <input type="range" min="0" max={attempts.length - 1} value={index} onChange={(event) => setAttemptIndex(Number(event.target.value))}
          aria-label="Select attempt" aria-valuetext={`Attempt ${index + 1} of ${attempts.length}: ${outcome(current.made)}`} />
      </label>}
      <p className="viz-legend">{outcome(current.made)}{current.target ? ` · ${current.target}` : ""} · {recorded}/{attempts.length} outcomes recorded</p>
      <DataTable title="Attempt data" columns={["Attempt", "Target", "Outcome"]}
        rows={attempts.map((attempt, i) => ({ key: attempt.id, cells: [i + 1, attempt.target || "—", outcome(attempt.made)] }))} />
    </>}
  </Instrument>;
}

export function PracticeConsistency({ sessions, demo }: { sessions: PracticeSession[]; demo?: boolean }) {
  const [selection, setSelection] = useState("");
  const [active, setActive] = useState<number | null>(null);
  const protocols = useMemo(() => [...practiceResults(sessions).protocols]
    .map(([key, protocol]) => ({ key, label: protocol.label, rows: [...protocol.rows].sort((a, b) => Date.parse(a.session.startedAt) - Date.parse(b.session.startedAt)) }))
    .sort((a, b) => b.rows.length - a.rows.length), [sessions]);
  const current = protocols.find(({ key }) => key === selection) ?? protocols[0];
  const rows = current?.rows ?? [];
  const index = Math.min(active ?? rows.length - 1, rows.length - 1);
  const row = rows[index];
  const start = Math.max(0, Math.min(index - 5, rows.length - 12));
  return <Instrument title="Practice consistency" takeaway={row?.recorded
    ? `${row.hits} of ${row.recorded} recorded outcomes were successes on ${formatDate(row.session.startedAt)}`
    : row ? `No outcome recorded on ${formatDate(row.session.startedAt)}` : "Finish a drill with a recorded setup to compare repeat sessions."}>
    {current && <>
      <Selector label="Drill and target" value={current.key} onChange={(key) => { setSelection(key); setActive(null); }}
        options={protocols.map(({ key, label }) => [key, label])} />
      <div className="viz-session-bars" aria-hidden="true">
        {rows.slice(start, start + 12).map(({ session, recorded, hits }, i) => <div key={session.id} data-current={i + start === index}>
          {recorded ? <span style={{ height: `${100 * hits / recorded}%` }} /> : <span className="viz-unrecorded">—</span>}
        </div>)}
      </div>
      {rows.length > 1 && <label className="viz-range"><span>Session {index + 1} of {rows.length}</span>
        <input aria-label="Select practice session" type="range" min="0" max={rows.length - 1} value={index}
          aria-valuetext={formatDate(row.session.startedAt)} onChange={(event) => setActive(Number(event.target.value))} />
      </label>}
      <p className="viz-legend">{row.recorded}/{row.eligible} outcomes recorded · {rows.length} {rows.length === 1 ? "session" : "sessions"} at this drill and target</p>
      {!demo && <a className="viz-source" href={routeHref("journal", { session: row.session.id })}>Open source session</a>}
      <DataTable title="Consistency data" columns={["Session", "Successes", "Recorded", "Eligible"]}
        rows={rows.map(({ session, hits, recorded, eligible }) => ({ key: session.id, cells: [formatDate(session.startedAt), hits, recorded, eligible] }))} />
    </>}
  </Instrument>;
}
