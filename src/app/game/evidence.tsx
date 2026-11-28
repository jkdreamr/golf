import { useMemo, useState, type ReactNode } from "react";
import type { PracticeSession, Round } from "../../domain/types";
import { approachEvidence, courseComparisons, firstPuttResults, holePatterns, measurementRange, practiceResults, recentApproachObservation } from "../../stats/explorer";
import { formatDate, formatNumber, formatPercent } from "../common";
import { routeHref } from "../shell/router";
import { Icon } from "../ui/icons";
import { Disclosure } from "./disclosure";

type OpenRound = (round: Round) => void;

function RoundSources({ rounds, open }: { rounds: Round[]; open?: OpenRound }) {
  if (!rounds.length) return null;
  const records = [...new Map(rounds.map((round) => [round.id, round])).values()].reverse();
  return <Disclosure className="game-sources" label={`Source rounds · ${records.length}`}>
    {records.map((round) => open ? <button key={round.id} className="text-button" onClick={() => open(round)}>{round.courseName} · {formatDate(round.startedAt)}</button>
      : <a key={round.id} href={routeHref("demo", { round: round.id })}>{round.courseName} · {formatDate(round.startedAt)}</a>)}
  </Disclosure>;
}

function PracticeSources({ sessions, isDemo }: { sessions: Set<PracticeSession>; isDemo: boolean }) {
  if (!sessions.size || isDemo) return null;
  return <Disclosure className="game-sources" label={`Source sessions · ${sessions.size}`}>
    {[...sessions].reverse().map((session) => <a key={session.id} href={routeHref("journal", { session: session.id })}>{session.routineName} · {formatDate(session.startedAt)}</a>)}
  </Disclosure>;
}

function Reading({ name, value, detail, fraction, children }: { name: string; value: string; detail: string; fraction?: number; children?: ReactNode }) {
  return <div className="game-reading">
    <div className="game-reading-line"><div><strong>{name}</strong><small>{detail}</small></div><strong className="game-reading-value">{value}</strong></div>
    {fraction !== undefined && <progress aria-hidden="true" max={1} value={fraction} />}
    {children}
  </div>;
}

function Exhibit({ id, title, detail, empty, children }: { id: string; title: string; detail: string; empty?: string; children?: ReactNode }) {
  return <section className="game-exhibit" aria-labelledby={id}>
    <header><h3 id={id}>{title}</h3><small>{detail}</small></header>
    {empty ? <p className="game-no-data">{empty}</p> : children}
  </section>;
}

export function GameEvidence({ rounds, sessions, onRound, isDemo, focus, onFocus, onStartFocus }: {
  rounds: Round[]; sessions: PracticeSession[]; onRound?: OpenRound; isDemo: boolean; focus: string | null; onFocus: (value: string) => void; onStartFocus: () => void;
}) {
  const [selectedTab, setTab] = useState<"round" | "practice">();
  const tab = selectedTab ?? (rounds.length || !sessions.length ? "round" : "practice");
  const [layout, setLayout] = useState("");
  const [protocol, setProtocol] = useState("");
  const [course, setCourse] = useState("");
  const misses = useMemo(() => approachEvidence(rounds), [rounds]);
  const observation = useMemo(() => recentApproachObservation(rounds), [rounds]);
  const patterns = useMemo(() => holePatterns(rounds), [rounds]);
  const comparisons = useMemo(() => courseComparisons(rounds), [rounds]);
  const firstPutts = useMemo(() => firstPuttResults(rounds), [rounds]);
  const practice = useMemo(() => practiceResults(sessions), [sessions]);
  const selectedLayout = patterns.find(({ key }) => key === layout) ?? patterns[0];
  const selectedCourse = comparisons.find(({ key }) => key === course) ?? comparisons[0];
  const comparablePractice = [...practice.protocols].filter(([, { rows }]) => rows.filter(({ recorded }) => recorded > 0).length > 1);
  const selectedProtocol = comparablePractice.find(([key]) => key === protocol) ?? comparablePractice[0];
  const clubs = [...practice.distances.values()].filter(({ values }) => values.length);
  const practicePutts = [...practice.putting.entries()].sort(([a], [b]) => a - b);
  const wedgeCells = [...practice.wedges.values()];
  const wedgeClubs = [...new Set(wedgeCells.map(({ club }) => club))];
  const swings = [...new Set(wedgeCells.map(({ swing }) => swing))];
  return <section className="game-evidence" aria-labelledby="game-breakdowns">
    <div className="game-section-heading"><h2 id="game-breakdowns">Breakdowns</h2><div className="segmented-control" role="group" aria-label="Breakdown source">
      <button className="segment" aria-pressed={tab === "round"} onClick={() => setTab("round")}>On course</button>
      <button className="segment" aria-pressed={tab === "practice"} onClick={() => setTab("practice")}>Practice</button>
    </div></div>
    {tab === "round" ? <>
      {observation && <section className="game-observation" aria-labelledby="game-observation-title">
        <Icon name="practice" size={21} /><div><h3 id="game-observation-title">{observation.matches.length} of your last {observation.recent.length} recorded approach misses finished {observation.direction === "other" ? "in another direction" : observation.direction}.</h3>
          <RoundSources rounds={observation.matches.map(({ round }) => round)} open={onRound} />
          {!isDemo && <button type="button" className="text-button" disabled={focus === observation.focus} onClick={() => onFocus(observation.focus)}>{focus === observation.focus ? "Practice focus set" : "Set as practice focus"}</button>}
          {focus === observation.focus && <button type="button" className="text-button" onClick={onStartFocus}>Train this focus</button>}
        </div>
      </section>}
      <Exhibit id="game-misses" title="Where approaches miss" detail={`${misses.outcomes.length} of ${misses.eligible} known misses have a direction`} empty={!misses.outcomes.length ? "No approach directions recorded." : undefined}>
        {misses.bins.map(({ direction, matches }) => <Reading key={direction} name={direction[0].toUpperCase() + direction.slice(1)} value={`${matches.length}`} detail={`${matches.length} / ${misses.outcomes.length} recorded directions`} fraction={matches.length / misses.outcomes.length}>
          <RoundSources rounds={matches.map(({ round }) => round)} open={onRound} /></Reading>)}
      </Exhibit>
      <Exhibit id="game-holes" title="Where strokes add up" detail={selectedLayout ? `${selectedLayout.roundCount} comparable rounds · ${selectedLayout.usePar ? "strokes to par" : "gross strokes"}` : "Same layout, tee and length"} empty={!selectedLayout ? "Record the same layout twice to compare holes." : undefined}>
        {selectedLayout && <><Disclosure label={`${selectedLayout.record.courseName} · ${selectedLayout.record.teeName} · ${selectedLayout.record.holeCount} holes`}><label className="field"><span>Layout</span><select value={selectedLayout.key} onChange={(event) => setLayout(event.target.value)}>{patterns.map(({ key, record }) => <option key={key} value={key}>{record.courseName} · {record.teeName} · {record.holeCount} holes</option>)}</select></label></Disclosure>
          <div className="game-hole-grid">{selectedLayout.holes.map(({ holeNumber, recorded, eligible, value }) => <div key={holeNumber} className="game-hole"><span>Hole {holeNumber}</span><strong>{value !== null && selectedLayout.usePar && value > 0 ? "+" : ""}{formatNumber(value, 1)}</strong><small>{recorded.length} / {eligible} recorded</small><RoundSources rounds={recorded.map(({ round }) => round)} open={onRound} /></div>)}</div></>}
      </Exhibit>
      <Exhibit id="game-courses" title="How you score on the same tee" detail="Gross strokes per scored hole" empty={!selectedCourse ? "No scores with a named tee recorded." : undefined}>
        {selectedCourse && <><Disclosure label={`${selectedCourse.records[0].courseName} · ${selectedCourse.records[0].teeName} · ${selectedCourse.records[0].holeCount} holes`}><label className="field"><span>Course and tee</span><select value={selectedCourse.key} onChange={(event) => setCourse(event.target.value)}>{comparisons.map(({ key, records: [round] }) => <option key={key} value={key}>{round.courseName} · {round.teeName} · {round.holeCount} holes</option>)}</select></label></Disclosure>
          <Reading name="Scoring average" value={formatNumber(selectedCourse.summary.scoring.average, 2)} detail={`${selectedCourse.summary.rounds} rounds · ${selectedCourse.summary.scoring.recorded} / ${selectedCourse.summary.scoring.eligible} holes with scores`}><RoundSources rounds={selectedCourse.records} open={onRound} /></Reading></>}
      </Exhibit>
      <Exhibit id="game-first-putts" title="First putts by distance" detail="One-putt rate · feet" empty={!firstPutts.some(({ eligible }) => eligible) ? "No first-putt distances recorded. Use a numeric “First putt distance” stat in feet." : undefined}>
        {firstPutts.filter(({ eligible }) => eligible).map(({ min, max, hits, eligible, recorded, rounds: sources }) => <Reading key={max} name={max === Infinity ? `Over ${min} ft` : min ? `Over ${min} to ${max} ft` : `Up to ${max} ft`} value={formatPercent(recorded ? hits / recorded : null)} detail={`${hits} / ${recorded} one-putts · ${recorded} / ${eligible} recorded`} fraction={recorded ? hits / recorded : undefined}><RoundSources rounds={[...sources]} open={onRound} /></Reading>)}
      </Exhibit>
    </> : <>
      <Exhibit id="game-practice-putts" title="Practice putting by distance" detail="Putting ladder · make rate" empty={!practicePutts.length ? "No distances recorded in completed putting ladders." : undefined}>
        {practicePutts.map(([distance, result]) => <Reading key={distance} name={`${distance} ft`} value={formatPercent(result.recorded ? result.hits / result.recorded : null)} detail={`${result.hits} / ${result.recorded} made · ${result.recorded} / ${result.eligible} recorded`} fraction={result.recorded ? result.hits / result.recorded : undefined}><PracticeSources sessions={result.sessions} isDemo={isDemo} /></Reading>)}
      </Exhibit>
      <Exhibit id="game-clubs" title="How far each club goes" detail="Median and measured range · yards" empty={!clubs.length ? "No club carry or total distances recorded." : undefined}>
        {clubs.map(({ label, values, eligible, sessions: sources }) => { const range = measurementRange(values)!; return <Reading key={label} name={label} value={`${formatNumber(range.median, 0)} yd`} detail={`${formatNumber(range.min, 0)}–${formatNumber(range.max, 0)} yd · ${values.length} / ${eligible} recorded`}><PracticeSources sessions={sources} isDemo={isDemo} /></Reading>; })}
      </Exhibit>
      <Exhibit id="game-wedges" title="Wedge carry matrix" detail={`Median carry · yards${practice.unlabelledWedges ? ` · ${practice.unlabelledWedges} measurements without a club` : ""}`} empty={!wedgeCells.length ? "No wedge carries with both club and swing length recorded." : undefined}>
        <div className="game-table"><table><thead><tr><th scope="col">Club</th>{swings.map((swing) => <th scope="col" key={swing}>{swing}</th>)}</tr></thead><tbody>{wedgeClubs.map((club) => <tr key={club}><th scope="row">{club}</th>{swings.map((swing) => { const cell = wedgeCells.find((item) => item.club === club && item.swing === swing); return <td key={swing}>{formatNumber(cell ? measurementRange(cell.values)?.median ?? null : null, 0)}{cell && <><small>{cell.values.length} / {cell.eligible} recorded</small><PracticeSources sessions={cell.sessions} isDemo={isDemo} /></>}</td>; })}</tr>)}</tbody></table></div>
      </Exhibit>
      <Exhibit id="game-consistency" title="Practice consistency" detail="Recorded results in comparable sessions" empty={!selectedProtocol ? "Repeat a drill with the same target to compare results." : undefined}>
        {selectedProtocol && <><Disclosure label={selectedProtocol[1].label}><label className="field"><span>Drill and target</span><select value={selectedProtocol[0]} onChange={(event) => setProtocol(event.target.value)}>{comparablePractice.map(([key, { label }]) => <option key={key} value={key}>{label}</option>)}</select></label></Disclosure>
          {[...selectedProtocol[1].rows].reverse().map(({ session, hits, recorded, eligible }) => <Reading key={session.id} name={formatDate(session.startedAt)} value={formatPercent(recorded ? hits / recorded : null)} detail={`${hits} / ${recorded} successful · ${recorded} / ${eligible} recorded`} fraction={recorded ? hits / recorded : undefined}><PracticeSources sessions={new Set([session])} isDemo={isDemo} /></Reading>)}</>}
      </Exhibit>
    </>}
  </section>;
}
