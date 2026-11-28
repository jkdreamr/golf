import { useMemo, useState } from "react";
import type { PracticeSession, Round } from "../../domain/types";
import { firstPuttResults, practiceResults } from "../../stats/explorer";
import { formatDate, formatPercent } from "../common";
import { routeHref } from "../shell/router";
import { DataTable, Instrument, Selector } from "./instrument";
import { runningOutcomes, sessionRuns, wilson } from "./instrument-data";
import { RollingNumber } from "./motion";
import { svgPoint, useScrub } from "./scrub";

const plotX = (rate: number) => 4 + 92 * rate;
const integer = (value: number) => String(Math.round(value));

function PracticeTrace({ rates, index, select, label, valueText, beats }: {
  rates: (number | null)[]; index: number; select: (index: number) => void;
  label: string; valueText: string; beats?: (boolean | null)[];
}) {
  const scrub = useScrub(rates.length, index, select);
  const x = (i: number) => rates.length < 2 ? 50 : plotX(i / (rates.length - 1));
  const y = (rate: number) => 8 + (1 - rate) * 60;
  let path = "", next = "M";
  rates.forEach((rate, i) => {
    if (rate === null) { next = "M"; return; }
    path += `${next}${x(i)},${y(rate)}`;
    next = "L";
  });
  const width = Math.min(2.6, 60 / rates.length);
  const value = rates[index];
  return <div className="viz-practice-trace" data-rate-axis={beats && true} role="slider" tabIndex={0} aria-label={label} aria-valuemin={0}
    aria-valuemax={rates.length - 1} aria-valuenow={index} aria-valuetext={valueText} onKeyDown={scrub.key}>
    {beats && <div className="viz-practice-rate-axis" aria-hidden="true">{[1, .5, 0].map((rate) =>
      <span key={rate} style={{ top: `${y(rate)}%` }}>{formatPercent(rate)}</span>)}</div>}
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" {...scrub.surface((event) => {
      const point = svgPoint(event);
      return point ? Math.round(Math.max(0, Math.min(1, (point.x - 4) / 92)) * (rates.length - 1)) : null;
    })}>
      <path className="viz-practice-grid" d="M4 8H96M4 38H96M4 68H96" />
      <path className="viz-practice-line" d={path} />
      <path className="viz-practice-cursor" d={`M${x(index)} 4V92`} />
      {beats ? beats.map((made, i) => <g key={i}>
        {made === true && beats[i - 1] === true && <path className="viz-practice-streak" d={`M${x(i - 1)} 86H${x(i)}`} />}
        <rect className="viz-practice-beat" data-outcome={made === true ? "made" : made === false ? "missed" : "unknown"}
          x={x(i) - width / 2} y="83.5" width={width} height="5" rx={width / 2} />
      </g>) : rates.map((rate, i) => <path key={i} className={rate === null ? "viz-practice-grid" : "viz-practice-dot"}
        d={rate === null ? `M${x(i) - 1} 78h2` : `M${x(i)} ${y(rate)}h.001`} />)}
      {value !== null && <path className="viz-practice-dot" data-current="true" d={`M${x(index)} ${y(value)}h.001`} />}
    </svg>
  </div>;
}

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
  return <Instrument title="Practice to course" takeaway={current ? "Makes by distance" : "No comparable outcomes recorded"}>
    <span className="sr-only">No causal comparison</span>
    {current && <>
      <div className="viz-practice-pairs">
        <div className="viz-practice-key"><span>● Practice</span><span>○ On course</span></div>
        {rows.map((row) => {
          const sources = [row.ladder, row.course];
          const [practice, course] = sources.map(rate);
          return <button type="button" key={row.label} aria-pressed={row === current} onClick={() => setSelection(row.label)}
            aria-label={`${row.label}: Practice ${reading(row.ladder)}; On course ${reading(row.course)}`}>
            <span>{row.label}</span>
            <span className="viz-practice-pair-track" aria-hidden="true">
              <svg viewBox="0 0 100 50" preserveAspectRatio="none">
                {[0, .25, .5, .75, 1].map((tick) => <path className="viz-practice-grid" key={tick} d={`M${plotX(tick)} 0V50`} />)}
                {practice !== null && course !== null && <path className="viz-pair-link" d={`M${plotX(practice)} 13L${plotX(course)} 35`} />}
                {sources.map(({ hits, recorded }, i) => {
                  const interval = wilson(hits, recorded);
                  const y = i === 0 ? 13 : 35;
                  return interval && <g key={i}>
                    <path className="viz-pair-interval" d={`M${plotX(interval[0])} ${y}H${plotX(interval[1])}`} />
                    <path className="viz-practice-dot" data-course={i === 1} d={`M${plotX(hits / recorded)} ${y}h.001`} />
                    {i === 1 && <path className="viz-pair-hole" d={`M${plotX(hits / recorded)} ${y}h.001`} />}
                  </g>;
                })}
              </svg>
              {sources.map(({ hits, recorded }, i) => recorded > 0 && <small key={i} data-course={i === 1}
                style={{ left: `${plotX(hits / recorded)}%` }}>n {recorded}</small>)}
            </span>
          </button>;
        })}
        <div className="viz-practice-pair-axis" aria-hidden="true"><div>{[0, .25, .5, .75, 1].map((tick) =>
          <span key={tick} style={{ left: `${plotX(tick)}%` }}>{formatPercent(tick)}</span>)}</div></div>
      </div>
      <p className="viz-legend">{current.label} · Practice {reading(current.ladder)} · On course {reading(current.course)} · 95% Wilson intervals</p>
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
  const beats = attempts.map(({ made }) => made);
  const running = runningOutcomes(beats);
  const reading = running[index];
  const outcome = (value: boolean | null) => value === true ? "Success" : value === false ? "Miss" : "Outcome not recorded";
  return <Instrument title="Practice pulse" takeaway={recorded
    ? <span className="sr-only">{made} of {recorded} recorded outcomes were successes</span>
    : attempts.length ? `${attempts.length} attempts logged without success or miss outcomes` : "No attempts logged yet."}>
    {drills.length > 1 && <Selector label="Drill" value={drillId} onChange={(id) => { setSelection(id); setAttemptIndex(null); }}
      options={drills.map((id, i) => [id, drillName(id) ?? `Drill ${i + 1}`])} />}
    {current && <>
      <div className="viz-instrument-split viz-practice-layout">
        <div>
          <span className="viz-practice-caption">Running make rate</span>
          <PracticeTrace rates={running.map(({ rate }) => rate)} beats={beats} index={index} select={setAttemptIndex}
            label="Select attempt" valueText={`Attempt ${index + 1} of ${attempts.length}: ${outcome(current.made)}`} />
        </div>
        <div className="viz-practice-reading">
          {reading.recorded > 0 ? <><strong><RollingNumber value={reading.made} format={integer} /></strong>
            <span> of <RollingNumber value={reading.recorded} format={integer} /> made</span></> : <span>No recorded outcomes yet</span>}
          <p className="viz-legend">Attempt {index + 1} of {attempts.length} · {outcome(current.made)}{current.target ? ` · ${current.target}` : ""}</p>
          <p className="viz-legend">{recorded}/{attempts.length} outcomes recorded · Best run {best}</p>
        </div>
      </div>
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
  return <Instrument title="Practice consistency" takeaway={row?.recorded
    ? `${row.hits} of ${row.recorded} recorded outcomes were successes on ${formatDate(row.session.startedAt)}`
    : row ? `No outcome recorded on ${formatDate(row.session.startedAt)}` : "Finish a drill with a recorded setup to compare repeat sessions."}>
    {current && <>
      {protocols.length > 1 ? <Selector label="Drill and target" value={current.key} onChange={(key) => { setSelection(key); setActive(null); }}
        options={protocols.map(({ key, label }) => [key, label])} /> : <p className="viz-legend">{current.label}</p>}
      <PracticeTrace rates={rows.map(({ hits, recorded }) => recorded ? hits / recorded : null)} index={index} select={setActive}
        label="Select practice session" valueText={formatDate(row.session.startedAt)} />
      <p className="viz-legend">{row.recorded}/{row.eligible} outcomes recorded · {rows.length} {rows.length === 1 ? "session" : "sessions"} at this drill and target</p>
      {!demo && <a className="viz-source" href={routeHref("journal", { session: row.session.id })}>Open source session</a>}
      <DataTable title="Consistency data" columns={["Session", "Successes", "Recorded", "Eligible"]}
        rows={rows.map(({ session, hits, recorded, eligible }) => ({ key: session.id, cells: [formatDate(session.startedAt), hits, recorded, eligible] }))} />
    </>}
  </Instrument>;
}
