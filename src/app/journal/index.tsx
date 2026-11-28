import { useMemo, useState, type FormEvent } from "react";
import type { JournalEntry, JournalKind, PracticeSession, Round } from "../../domain/types";
import { useJournalEntries, usePracticeSessions } from "../../data/hooks";
import { createJournalEntry } from "../../data/journal";
import { db } from "../../data/database";
import { getScoreToPar, summarizePerformance } from "../../stats/engine";
import { layoutKey, teeKey } from "../../stats/explorer";
import { Dialog, EmptyState, Icon, SignedScore, formatDate } from "../common";
import { hidesUnfinishedTournamentStats } from "../../domain/round-privacy";
import { GolfYear, PerformanceTimeline, RoundSignature } from "../viz";
import { Skeleton } from "../ui/primitives";
import { SampleChart } from "../game";
import { routeHref, useRoute } from "../shell/router";
import "./journal.css";

const kinds = { round: "Rounds", practice: "Practice", lesson: "Lessons", equipment: "Equipment", "swing-thought": "Swing thoughts", goal: "Goals", note: "Notes" } satisfies Record<JournalKind, string>;
const singular = { round: "Round", practice: "Practice", lesson: "Lesson", equipment: "Equipment", "swing-thought": "Swing thought", goal: "Goal", note: "Note" } satisfies Record<JournalKind, string>;

type Item = { id: string; kind: JournalKind; title: string; date: string; body: string; detail: string; round?: Round; session?: PracticeSession; entry?: JournalEntry };

export function Journal({ rounds, onRound }: { rounds: Round[]; onRound: (round: Round) => void }) {
  const entries = useJournalEntries();
  const sessions = usePracticeSessions();
  const route = useRoute();
  const params = new URLSearchParams(location.hash.split("?", 2)[1]);
  const linkedRound = rounds.find((round) => round.id === params.get("annotate") && round.status === "complete");
  const session = sessions?.find((item) => item.id === route.sessionId);
  const linkedEntry = entries?.find((entry) => entry.id === params.get("entry"));
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"entries" | "timeline" | "year">("entries");
  const [kind, setKind] = useState("all");
  const [selected, setSelected] = useState<Item | null>(null);
  const [localComposer, setLocalComposer] = useState(false);
  const [filterMenu, setFilterMenu] = useState(false);
  const [limit, setLimit] = useState(8);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const timeline = useMemo<Item[]>(() => [
    ...rounds.map((round): Item => {
      const privateStats = hidesUnfinishedTournamentStats(round);
      return {
        id: round.id, kind: "round", title: round.courseName, date: round.startedAt,
        body: privateStats ? "" : [round.teeName, round.notes, ...round.holes.map((hole) => hole.note)].filter(Boolean).join(", "),
        detail: privateStats || round.status === "in-progress" ? "In progress" : round.aggregate
          ? `${round.aggregate.holesPlayed} holes · Totals`
          : `${round.holes.filter((hole) => hole.score !== null).length} scored · ${round.classification}`,
        round
      };
    }),
    ...(sessions ?? []).map((session) => ({
      id: session.id, kind: "practice" as const, title: session.routineName, date: session.startedAt,
      body: [session.notes, session.focus, ...session.attempts.map((attempt) => attempt.note)].filter(Boolean).join(" "),
      detail: session.completedAt ? `${session.attempts.length} ${session.attempts.length === 1 ? "attempt" : "attempts"}` : "In progress", session
    })),
    ...(entries ?? []).map((entry) => ({
      id: entry.id, kind: entry.kind, title: entry.title, date: entry.date, body: entry.body,
      detail: [singular[entry.kind], rounds.find((round) => round.id === entry.roundId)?.courseName, sessions?.find((item) => item.id === entry.practiceSessionId)?.routineName, ...entry.tags].filter(Boolean).join(" · "), entry
    }))
  ].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)), [rounds, sessions, entries]);
  const items = timeline.filter((item) => (kind === "all" || item.kind === kind) &&
    `${item.title} ${item.body} ${item.detail} ${item.round?.tags.join(" ") ?? ""}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const months = new Map<string, Item[]>();
  for (const item of items.slice(0, limit)) {
    const month = formatDate(item.date, { month: "long", year: "numeric" });
    const entries = months.get(month) ?? [];
    entries.push(item);
    months.set(month, entries);
  }
  const detail = selected ?? timeline.find((item) => (session && item.session?.id === session.id) || (linkedEntry && item.entry?.id === linkedEntry.id));

  function clearLink() { location.replace(routeHref("journal")); }
  function closeComposer() {
    setError("");
    setLocalComposer(false);
    if (linkedRound) clearLink();
  }
  function closeDetail() { setSelected(null); if (session || linkedEntry) clearLink(); }

  async function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get("title")).trim();
    if (!title || saving) return;
    setSaving(true);
    const input = { kind: String(form.get("kind")) as JournalKind, date: new Date().toISOString(), title, body: String(form.get("body")) };
    try {
      if (linkedRound) {
        await db.journalEntries.add({ ...input, id: crypto.randomUUID(), body: input.body.trim(), roundId: linkedRound.id, practiceSessionId: null, tags: [], createdAt: input.date, updatedAt: input.date });
      } else await createJournalEntry(input);
      closeComposer();
    } catch {
      setError("Could not save the entry. Try again.");
    } finally { setSaving(false); }
  }

  const recent = rounds.filter((round) => round.status === "complete" && summarizePerformance([round]).scoring.recorded > 0)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 5);
  const firstScore = recent.length === 1 ? summarizePerformance(recent).scoring : undefined;
  return <div className="page-content journal-workspace">
    <div className="page-heading journal-heading"><h1>History</h1></div>
    <section className="history-headline" aria-label="Scoring trend">
      {recent.length > 1 ? <SampleChart rounds={recent} /> : <div className="history-headline__reading">
        <h2>Scoring trend</h2>
        {firstScore && <span><strong>{firstScore.total}</strong> strokes · {firstScore.recorded} scored</span>}
      </div>}
      <a className="pin-row" href={routeHref("history", { view: "trends" })}>Trends <Icon name="chevron" size={16} /></a>
    </section>
    <div className="history-timeline-heading"><h2>{view === "year" ? "Golf year" : "Timeline"}</h2><button className="button button--secondary" onClick={() => setLocalComposer(true)}><Icon name="plus" size={17} /> Add note</button></div>
    {view === "timeline" && <PerformanceTimeline events={timeline.map((item) => ({
      key: `${item.kind}:${item.id}`, kind: item.kind, title: item.title, date: item.date,
      open: () => item.round ? onRound(item.round) : setSelected(item)
    }))} />}
    {view === "year" && <GolfYear rounds={rounds} sessions={sessions ?? []} />}
    {view === "entries" && <><div className="pin-journal-filters">
      <label className="pin-search"><Icon name="search" size={17} /><input name="journal-search" autoComplete="off" type="search" aria-label="Search History" placeholder="Search history…" value={query} onChange={(event) => { setQuery(event.target.value); setLimit(8); }} /></label>
      <button className="button button--secondary journal-kind" aria-label={`Entry type: ${kind === "all" ? "All entries" : kinds[kind as JournalKind]}`} onClick={() => setFilterMenu(true)}>{kind === "all" ? "All entries" : kinds[kind as JournalKind]}</button>
    </div>
    {items.length ? <div className="journal-list">{[...months].map(([month, monthEntries]) => <section className="journal-month" key={month}>
      <h2>{month}</h2>
      <div className="journal-entries">{monthEntries.map((item) => <TimelineRow key={`${item.kind}:${item.id}`} item={item} onOpen={() => item.round ? onRound(item.round) : setSelected(item)} />)}</div>
    </section>)}{limit < items.length && <button className="button button--secondary" onClick={() => setLimit((previous) => previous + 40)}>Show older entries</button>}</div> :
      !entries || !sessions ? <Skeleton label="Loading journal" /> :
      <EmptyState title={query || kind !== "all" ? "No matching entries" : "No entries yet"} />}
    </>}
    <details className="pin-group">
      <summary className="pin-row">More</summary>
      <div className="button-row" role="group" aria-label="History views">
        {([["entries", "Entries"], ["timeline", "Activity chart"], ["year", "Golf year"]] as const).map(([id, label]) =>
          <button className="button button--secondary" key={id} aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>)}
      </div>
      {kind === "all" && !query && <RoundBests rounds={rounds} onRound={onRound} />}
      <a className="pin-row" href={routeHref("viz")}>Chart gallery</a>
      <a className="pin-row" href={routeHref("demo")}>View demo</a>
    </details>
    {filterMenu && <Dialog title="Entry type" className="pin-sheet" onClose={() => setFilterMenu(false)}><div className="pin-group">
      {[["all", "All entries"], ...Object.entries(kinds)].map(([value, label]) => <button type="button" key={value} className="pin-row" aria-pressed={kind === value} onClick={() => { setKind(value); setLimit(8); setFilterMenu(false); }}>{label}</button>)}
    </div></Dialog>}
    {detail && <Dialog title={detail.title} className="pin-sheet" onClose={closeDetail}>
      <div className="journal-detail"><small>{formatDate(detail.date)} · {detail.detail}</small>
        {detail.session ? <PracticeRecord session={detail.session} /> : detail.body && <p>{detail.body}</p>}
        {detail.entry?.roundId && <a className="button button--secondary" href={routeHref("journal", { round: detail.entry.roundId })}>Open source round</a>}
        {detail.entry?.practiceSessionId && <a className="button button--secondary" href={routeHref("journal", { session: detail.entry.practiceSessionId })} onClick={() => setSelected(null)}>Open source session</a>}
      </div>
    </Dialog>}
    {(localComposer || linkedRound) && <Dialog title={linkedRound ? "Annotate round" : "New journal entry"} className="pin-sheet" onClose={closeComposer}><form className="form-stack" onSubmit={(event) => void saveNote(event)}>
      {linkedRound && <p className="journal-linked">{linkedRound.courseName} · {formatDate(linkedRound.startedAt)}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <label className="field"><span>Type</span><select name="kind"><option value="note">Note</option><option value="equipment">Equipment</option><option value="lesson">Lesson</option><option value="swing-thought">Swing thought</option><option value="goal">Goal</option></select></label>
      <label className="field"><span>Title</span><input name="title" autoComplete="off" required maxLength={100} /></label>
      <label className="field"><span>Note</span><textarea name="body" rows={4} maxLength={4000} /></label>
      <div className="dialog__actions"><button className="button button--quiet" type="button" onClick={closeComposer}>Cancel</button><button className="button button--primary" type="submit" disabled={saving}>{saving ? "Saving…" : "Save entry"}</button></div>
    </form></Dialog>}
  </div>;
}

function TimelineRow({ item, onOpen }: { item: Item; onOpen: () => void }) {
  const publicStats = item.round && !hidesUnfinishedTournamentStats(item.round);
  const summary = publicStats ? summarizePerformance([item.round!]) : null;
  const score = summary?.scoring.recorded ? summary.scoring.total : null;
  const toPar = publicStats && item.round!.holes.every((hole) => !hole.played || hole.score === null || hole.par !== null) ? getScoreToPar(item.round!) : null;
  return <button type="button" className="journal-activity" onClick={onOpen}>
    <time dateTime={item.date}><strong>{formatDate(item.date, { day: "numeric" })}</strong><span>{formatDate(item.date, { weekday: "short" })}</span></time>
    <span className="journal-activity-text"><strong>{item.title}</strong><small>{item.detail}</small></span>
    {score !== null && <span className="journal-activity-score"><strong>{score}</strong><small>{toPar === null ? "strokes" : <><SignedScore score={toPar} /> to par</>}</small></span>}
    {publicStats && item.round?.status === "complete" && <RoundSignature round={item.round} size={48} decorative />}
    <Icon name="chevron" size={16} />
  </button>;
}

function PracticeRecord({ session }: { session: PracticeSession }) {
  const drillNames = new Map(session.routineSnapshot?.drills.map((drill) => [drill.id, drill.name]));
  return <>
    {session.focus && <p>{session.focus}</p>}
    {session.notes && <p>{session.notes}</p>}
    {!session.completedAt && <a className="button button--primary" href={routeHref("practice", { session: session.id })}>Resume practice</a>}
    {session.attempts.length > 0 && <ol className="journal-attempts">{session.attempts.map((attempt) => <li key={attempt.id}>
      <strong>{attempt.target || drillNames.get(attempt.drillId) || "Attempt"}</strong>
      <span>{[attempt.made === null ? null : attempt.made ? "Success" : "Miss", attempt.score === null ? null : `Score ${attempt.score}`, attempt.value === null ? null : [attempt.value, attempt.unit].filter(Boolean).join(" "), typeof attempt.measurements?.total === "number" ? `${attempt.measurements.total} yd total` : null].filter(Boolean).join(" · ") || "No outcome recorded"}</span>
      {attempt.note && <small>{attempt.note}</small>}
    </li>)}</ol>}
  </>;
}

function RoundBests({ rounds, onRound }: { rounds: Round[]; onRound: (round: Round) => void }) {
  const bestByTee = new Map<string, { round: Round; score: number; count: number }>();
  for (const round of rounds) {
    if (round.status !== "complete" || !teeKey(round)) continue;
    const scoring = summarizePerformance([round]).scoring;
    if (scoring.recorded !== round.holeCount) continue;
    const key = layoutKey(round);
    const score = scoring.total;
    const previous = bestByTee.get(key);
    if (!previous || score < previous.score) bestByTee.set(key, { round, score, count: (previous?.count ?? 0) + 1 });
    else previous.count += 1;
  }
  const bests = [...bestByTee].filter(([, best]) => best.count > 1).slice(0, 4);
  if (!bests.length) return null;
  return <section className="journal-bests" aria-labelledby="journal-bests-title"><h2 id="journal-bests-title">Personal bests</h2><small>Same tee, layout and length</small>
    {bests.map(([key, { round, score, count }]) => <button className="resume-practice__row" key={key} onClick={() => onRound(round)}>
      <span><strong>{round.courseName} · {round.teeName}</strong><small>{round.holeCount} holes · {count} comparable rounds</small></span><strong>{score} strokes</strong>
    </button>)}
  </section>;
}
