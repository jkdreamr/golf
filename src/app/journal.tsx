import { useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { JournalKind, Round } from "../domain/types";
import { db } from "../data/database";
import { createJournalEntry } from "../data/journal";
import { Dialog, EmptyState, formatDate } from "./common";

export function Journal({ rounds, onRound }: { rounds: Round[]; onRound: (round: Round) => void }) {
  const entries = useLiveQuery(() => db.journalEntries.toArray(), []) ?? [];
  const sessions = useLiveQuery(() => db.practiceSessions.toArray(), []) ?? [];
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [showNote, setShowNote] = useState(false);
  const [error, setError] = useState("");
  const items = [
    ...rounds.map((round) => ({
      id: round.id, kind: "round", title: round.courseName, date: round.startedAt,
      body: [round.teeName, round.notes, ...round.holes.map((hole) => hole.note)].filter(Boolean).join(" · "),
      detail: `${round.holes.filter((hole) => hole.played).length} holes · ${round.classification}`,
      open: () => onRound(round)
    })),
    ...sessions.map((session) => ({
      id: session.id, kind: "practice", title: session.routineName, date: session.startedAt,
      body: session.notes, detail: `${session.attempts.length} attempts`, open: undefined
    })),
    ...entries.map((entry) => ({
      id: entry.id, kind: entry.kind, title: entry.title, date: entry.date, body: entry.body,
      detail: entry.tags.join(" · "), open: undefined
    }))
  ].filter((item) => (kind === "all" || item.kind === kind) &&
    `${item.title} ${item.body} ${item.detail}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => b.date.localeCompare(a.date));

  async function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get("title")).trim();
    if (!title) return;
    try {
      await createJournalEntry({ kind: String(form.get("kind")) as JournalKind, date: new Date().toISOString(), title, body: String(form.get("body")) });
      setShowNote(false);
      setError("");
    } catch {
      setError("This entry could not be saved.");
    }
  }

  return <div className="page-content">
    <div className="page-heading page-heading--row"><div><p className="eyebrow">Your history</p><h1>Journal</h1><p>Rounds, practice, and what you learned along the way.</p></div><button className="button button--secondary" onClick={() => setShowNote(true)}>New Entry</button></div>
    <RoundBests rounds={rounds} onRound={onRound} />
    <div className="form-grid form-grid--two journal-filters">
      <label className="field"><span>Search History</span><input type="search" placeholder="Course, routine, or note" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <label className="field"><span>Show</span><select value={kind} onChange={(event) => setKind(event.target.value)}><option value="all">All Activity</option><option value="round">Rounds</option><option value="practice">Practice</option><option value="note">Notes</option><option value="equipment">Equipment</option><option value="lesson">Swing thoughts</option></select></label>
    </div>
    {items.length ? <div className="journal-list">{items.map((item) => <article className="journal-row" key={`${item.kind}:${item.id}`}>
      <div><p className="eyebrow">{item.kind === "lesson" ? "Swing thought" : item.kind} · {formatDate(item.date)}</p><h2>{item.title}</h2>{item.body && <p>{item.body}</p>}<small>{item.detail}</small></div>
      {item.open && <button className="button button--quiet" onClick={item.open}>Open Round</button>}
    </article>)}</div> : <EmptyState title={query || kind !== "all" ? "No matching entries." : "No activity yet."}>Recorded rounds, practice sessions, and notes appear here.</EmptyState>}
    {showNote && <Dialog title="New journal entry" onClose={() => setShowNote(false)}><form className="form-stack" onSubmit={(event) => void saveNote(event)}>
      {error && <p className="form-error" role="alert">{error}</p>}
      <label className="field"><span>Type</span><select name="kind"><option value="note">Note</option><option value="equipment">Equipment change</option><option value="lesson">Swing thought</option></select></label>
      <label className="field"><span>Title</span><input name="title" required maxLength={100} /></label>
      <label className="field"><span>Note</span><textarea name="body" rows={4} maxLength={4000} /></label>
      <div className="dialog__actions"><button className="button button--quiet" type="button" onClick={() => setShowNote(false)}>Cancel</button><button className="button button--primary" type="submit">Save Entry</button></div>
    </form></Dialog>}
  </div>;
}

function RoundBests({ rounds, onRound }: { rounds: Round[]; onRound: (round: Round) => void }) {
  const bestByTee = new Map<string, { round: Round; score: number; count: number }>();
  for (const round of rounds) {
    if (round.status !== "complete" || !round.teeName || round.holes.length !== round.holeCount || round.holes.some((hole) => !hole.played || hole.score === null)) continue;
    const key = JSON.stringify([round.courseName.toLowerCase(), round.teeName.toLowerCase(), round.holeCount, round.holes.map((hole) => [hole.par, hole.yardage])]);
    const score = round.holes.reduce((sum, hole) => sum + (hole.score ?? 0), 0);
    const previous = bestByTee.get(key);
    if (!previous || score < previous.score) bestByTee.set(key, { round, score, count: (previous?.count ?? 0) + 1 });
    else previous.count += 1;
  }
  const bests = [...bestByTee].filter(([, best]) => best.count > 1).slice(0, 4);
  if (!bests.length) return null;
  return <section className="explorer-panel" aria-label="Personal bests"><p className="eyebrow">Personal bests · same tee and length</p>
    {bests.map(([key, { round, score, count }]) => <button className="resume-practice__row" key={key} onClick={() => onRound(round)}>
      <span><strong>{round.courseName} · {round.teeName}</strong><small>{round.holeCount} holes · {count} comparable rounds</small></span><strong>{score} strokes</strong>
    </button>)}
  </section>;
}
