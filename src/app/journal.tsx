import { useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { JournalKind, Round } from "../domain/types";
import { db } from "../data/database";
import { createJournalEntry } from "../data/journal";
import { getScoreToPar } from "../stats/engine";
import { Dialog, EmptyState, Icon, SignedScore, formatDate } from "./common";
import { hidesUnfinishedTournamentStats } from "./round-privacy";
import { RoundSignature } from "./ui/round-signature";

export function Journal({ rounds, onRound, showNote, onNoteClose }: { rounds: Round[]; onRound: (round: Round) => void; showNote: boolean; onNoteClose: () => void }) {
  const entries = useLiveQuery(() => db.journalEntries.toArray(), []) ?? [];
  const sessions = useLiveQuery(() => db.practiceSessions.toArray(), []) ?? [];
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [selected, setSelected] = useState<{ title: string; body: string; detail: string } | null>(null);
  const [error, setError] = useState("");
  const items = [
    ...rounds.map((round) => {
      const privateStats = hidesUnfinishedTournamentStats(round);
      return {
        id: round.id, kind: "round", title: round.courseName, date: round.startedAt,
        body: privateStats ? "" : [round.teeName, round.notes, ...round.holes.map((hole) => hole.note)].filter(Boolean).join(", "),
        detail: privateStats ? "In progress" : `${round.holeCount} holes · ${round.classification}`,
        score: privateStats ? null : getScoreToPar(round),
        signature: round.status === "complete" ? <RoundSignature holes={round.holes} roundId={round.id} size={48} decorative /> : null,
        open: () => onRound(round)
      };
    }),
    ...sessions.map((session) => ({
      id: session.id, kind: "practice", title: session.routineName, date: session.startedAt,
      body: session.notes, detail: `${session.attempts.length} attempts`, score: null, signature: null, open: undefined
    })),
    ...entries.map((entry) => ({
      id: entry.id, kind: entry.kind, title: entry.title, date: entry.date, body: entry.body,
      detail: entry.tags.join(", "), score: null, signature: null, open: undefined
    }))
  ].filter((item) => (kind === "all" || item.kind === kind) &&
    `${item.title} ${item.body} ${item.detail}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => b.date.localeCompare(a.date));
  const months = new Map<string, typeof items>();
  for (const item of items) {
    const month = formatDate(item.date, { month: "long", year: "numeric" });
    const entries = months.get(month) ?? [];
    entries.push(item);
    months.set(month, entries);
  }

  async function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const title = String(form.get("title")).trim();
    if (!title) return;
    try {
      await createJournalEntry({ kind: String(form.get("kind")) as JournalKind, date: new Date().toISOString(), title, body: String(form.get("body")) });
      onNoteClose();
      setError("");
    } catch {
      setError("This entry could not be saved.");
    }
  }

  return <div className="page-content">
    <div className="page-heading"><h1>Journal</h1></div>
    <div className="pin-journal-filters">
      <label className="pin-search"><Icon name="search" size={17} /><input type="search" aria-label="Search History" placeholder="Search" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <div className="segmented-control" role="group" aria-label="Journal filters">{([["all", "All"], ["round", "Rounds"], ["practice", "Practice"]] as const).map(([id, label]) => <button key={id} className="segment" aria-pressed={kind === id} onClick={() => setKind(id)}>{label}</button>)}</div>
    </div>
    {items.length ? <div className="journal-list">{[...months].map(([month, entries]) => <section className="journal-month" key={month}>
      <h2>{month}</h2>
      <div className="pin-group">{entries.map((item) => <button className="pin-row pin-journal-row" key={`${item.kind}:${item.id}`} onClick={item.open ?? (() => setSelected(item))}>
        {item.signature}
        {item.score !== null && <strong className="journal-score" aria-label={`${item.score} to par`}><SignedScore score={item.score} /></strong>}
        <span className="pin-row__copy"><strong>{item.title}</strong>{item.detail && <small>{item.detail}</small>}</span>
        <time dateTime={item.date}>{formatDate(item.date, { month: "short", day: "numeric" })}</time><Icon name="chevron" size={16} />
      </button>)}</div></section>)}</div> : <EmptyState title={query || kind !== "all" ? "No matching entries." : "No activity yet."} />}
    <RoundBests rounds={rounds} onRound={onRound} />
    {selected && <Dialog title={selected.title} className="pin-sheet" onClose={() => setSelected(null)}><p>{selected.detail}</p>{selected.body && <p>{selected.body}</p>}</Dialog>}
    {showNote && <Dialog title="New journal entry" className="pin-sheet" onClose={onNoteClose}><form className="form-stack" onSubmit={(event) => void saveNote(event)}>
      {error && <p className="form-error" role="alert">{error}</p>}
      <label className="field"><span>Type</span><select name="kind"><option value="note">Note</option><option value="equipment">Equipment</option><option value="lesson">Lesson</option><option value="swing-thought">Swing thought</option><option value="goal">Goal</option></select></label>
      <label className="field"><span>Title</span><input name="title" required maxLength={100} /></label>
      <label className="field"><span>Note</span><textarea name="body" rows={4} maxLength={4000} /></label>
      <div className="dialog__actions"><button className="button button--quiet" type="button" onClick={onNoteClose}>Cancel</button><button className="button button--primary" type="submit">Save Entry</button></div>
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
