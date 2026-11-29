import { useEffect, useMemo, useRef, useState } from "react";
import type { PracticeAttempt, PracticeRoutine, PracticeSession } from "../../domain/types";
import { addPracticeAttempts, finishPractice, removePracticeAttempt, setPracticeCursor, undoPracticeAttempt, updatePracticeAttempt, updatePracticeNotes } from "../../data/practice";
import { currentSet, nextCursor, sessionPlan, type DrillProgress } from "../../practice/plan";
import { drillTitle } from "../../practice/protocols";
import { comparableResults, type ComparableResult } from "../../practice/results";
import { sessionMinutes } from "../../practice/session";
import { Fullscreen, Icon } from "../common";
import { Sheet } from "../ui/sheet";
import { PracticePulse } from "../viz/practice-charts";
import { RehearsalContext } from "../rehearsal/target";
import { DrillPanel, type AttemptDraft } from "./drills";
import { DrillResult, ProtocolNote } from "./results";
import "./practice.css";

function describeAttempt(attempt: PracticeAttempt): string {
  const m = attempt.measurements ?? {};
  if (typeof m.carry === "number") return `${attempt.target} · ${m.carry} yd${typeof m.total === "number" ? ` / ${m.total} total` : ""}`;
  const outcome = attempt.made === true ? (m.finish === "holed" ? "holed" : m.finish === "inside" ? "inside" : attempt.score === 1 ? "holed out" : attempt.score === 2 ? "up and down" : "made")
    : attempt.made === false ? (typeof m.direction === "string" ? m.direction.replace("-", " ") : "missed") : "recorded";
  return `${attempt.target || "Attempt"} · ${outcome}`;
}

export function RunnerKeys({ onUndo, enabled }: { onUndo: () => void; enabled: boolean }) {
  useEffect(() => {
    if (!enabled) return;
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z" && document.querySelectorAll("dialog[open]").length === 1) {
        event.preventDefault();
        onUndo();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  return null;
}

export function PracticeRunner({ session, routine, sessions, onSessionChange, onDone, onPause, onRepeat }: {
  session: PracticeSession;
  routine: PracticeRoutine;
  sessions: readonly PracticeSession[];
  onSessionChange: (session: PracticeSession) => void;
  onDone: () => void;
  onPause: () => void;
  onRepeat: (routine: PracticeRoutine) => void;
}) {
  const plan = sessionPlan(routine, session);
  const [setKeys, setSetKeys] = useState<Record<string, string>>({});
  const [reviewing, setReviewing] = useState(plan.complete);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [sheet, setSheet] = useState<"log" | "note" | null>(null);
  const previous = useMemo(() => new Map(routine.drills.map((drill) => [drill.id, comparableResults(sessions, drill, session.id)])), [routine, sessions, session.id]);
  const current = plan.current;
  const set = current ? currentSet(current, setKeys[current.drill.id]) : null;
  const finished = reviewing || plan.complete;
  const lastAttempt = session.attempts.at(-1);

  async function run(task: () => Promise<PracticeSession>, failure: string) {
    setError("");
    setBusy(true);
    try {
      const updated = await task();
      onSessionChange(updated);
      return updated;
    } catch {
      setError(failure);
      return null;
    } finally { setBusy(false); }
  }

  async function record(drafts: AttemptDraft[]) {
    if (!current || !drafts.length) return;
    const updated = await run(() => addPracticeAttempts(session.id, drafts), "This attempt could not be saved. Try again.");
    if (!updated) return;
    navigator.vibrate?.(8);
    const next = sessionPlan(routine, updated);
    const drill = next.drills.find((item) => item.drill.id === current.drill.id)!;
    const setNow = drill.sets.find((item) => item.key === set?.key);
    if (setNow?.done) setSetKeys((keys) => ({ ...keys, [current.drill.id]: "" }));
    if (next.complete) { setStatus("Routine complete"); setReviewing(true); return; }
    if (drill.done) {
      const cursor = nextCursor(next, current.drill.id, updated.cursor);
      await run(() => setPracticeCursor(session.id, cursor), "Could not move to the next drill.");
      setStatus(`${drillTitle(current.drill)} complete`);
    } else setStatus(setNow?.done ? `${setNow.label} complete` : "Saved");
  }

  async function undo() {
    if (!lastAttempt || busy) return;
    const updated = await run(() => undoPracticeAttempt(session.id), "The last attempt could not be undone.");
    if (!updated) return;
    setReviewing(false);
    setStatus(`Removed ${describeAttempt(lastAttempt)}`);
    const key = typeof lastAttempt.measurements?.set === "string" ? lastAttempt.measurements.set : "";
    setSetKeys((keys) => ({ ...keys, [lastAttempt.drillId]: key }));
    if (lastAttempt.drillId !== current?.drill.id) {
      await run(() => setPracticeCursor(session.id, { drillId: lastAttempt.drillId, skipped: (updated.cursor?.skipped ?? []).filter((id) => id !== lastAttempt.drillId) }), "Could not return to that drill.");
    }
  }

  async function jump(drillId: string) {
    setReviewing(false);
    await run(() => setPracticeCursor(session.id, { drillId, skipped: (session.cursor?.skipped ?? []).filter((id) => id !== drillId) }), "Could not open that drill.");
  }

  async function skip() {
    if (!current) return;
    const skipped = [...new Set([...(session.cursor?.skipped ?? []), current.drill.id])];
    const next = sessionPlan(routine, { attempts: session.attempts, cursor: { drillId: current.drill.id, skipped } });
    const updated = await run(() => setPracticeCursor(session.id, nextCursor(next, current.drill.id, { drillId: current.drill.id, skipped })), "Could not skip this drill.");
    if (updated && sessionPlan(routine, updated).complete) setReviewing(true);
  }

  async function done(repeat: boolean) {
    const updated = await run(() => finishPractice(session.id), "This session could not be finished.");
    if (!updated) return;
    if (repeat) onRepeat(routine); else onDone();
  }

  const index = current ? plan.drills.indexOf(current) : -1;
  const stage = useRef<HTMLElement>(null);
  useEffect(() => {
    const id = setTimeout(() => { if (!stage.current?.contains(document.activeElement)) stage.current?.focus({ preventScroll: true }); }, 30);
    return () => clearTimeout(id);
  }, []);
  return <Fullscreen label={finished ? "Practice complete" : routine.name} className="ps-runner" onClose={finished ? () => void done(false) : onPause}>
    <RunnerKeys onUndo={() => void undo()} enabled={!busy && sheet === null} />
    <div className="ps-runner__frame" data-finished={finished || undefined}>
      <header className="ps-runner__header">
        <button type="button" className="icon-button" aria-label={finished ? "Close practice" : "Pause practice"} onClick={finished ? () => void done(false) : onPause}><Icon name="close" /></button>
        <div>
          <h1>{routine.name}</h1>
          <p>{finished ? "Session complete" : current ? `${plan.drills.length > 1 ? `Drill ${index + 1} of ${plan.drills.length} · ` : ""}${drillTitle(current.drill)}` : ""}</p>
        </div>
        <button type="button" className="text-button" onClick={() => setSheet("log")} disabled={!session.attempts.length}>Log</button>
      </header>
      {plan.drills.length > 1 && <nav className="ps-strip" aria-label="Drills">
        {plan.drills.map((item, i) => <button type="button" key={item.drill.id} aria-current={!finished && item === current ? "step" : undefined}
          data-state={item.done ? "done" : item.skipped ? "skipped" : undefined} onClick={() => void jump(item.drill.id)}>
          <span>{item.drill.settings.rehearsal ? <>
            <span aria-hidden="true">{drillTitle(item.drill).split(":")[0]}</span>
            <span className="sr-only">{drillTitle(item.drill)}</span>
          </> : `${i + 1}. ${drillTitle(item.drill)}`}<span className="sr-only">, {item.attempts.length} of {item.planned}{item.skipped ? ", skipped" : ""}</span></span>
          <i aria-hidden="true"><b style={{ transform: `scaleX(${Math.min(1, item.attempts.length / Math.max(1, item.planned))})` }} /></i>
        </button>)}
      </nav>}
      {finished ? <Completion session={session} drills={plan.drills} previous={previous} busy={busy}
        onDone={() => void done(false)} onRepeat={() => void done(true)} onUndo={lastAttempt ? () => void undo() : undefined} onNote={() => setSheet("note")} />
        : current && set ? <>
          <main className={current.drill.settings.rehearsal ? "ps-stage ps-rehearsal-stage" : "ps-stage"} key={current.drill.id} ref={stage} tabIndex={-1} aria-label={drillTitle(current.drill)}>
            {current.drill.settings.rehearsal ? <RehearsalContext drill={current.drill} /> : null}
            {current.drill.settings.benchmark ? <p className="ps-muted">{current.drill.settings.conditions}</p> : null}
            <DrillPanel session={session} progress={current} set={set} busy={busy} previous={previous.get(current.drill.id) ?? []}
              onSelectSet={(key) => setSetKeys((keys) => ({ ...keys, [current.drill.id]: key }))} record={(drafts) => void record(drafts)} />
          </main>
          <aside className="ps-side" aria-label="Drill details">
            <h2>{drillTitle(current.drill)}</h2>
            <ProtocolNote progress={current} />
            <DrillResult progress={current} previous={previous.get(current.drill.id) ?? []} showConfig={false} />
            <RecentAttempts attempts={current.attempts} onOpen={() => setSheet("log")} />
          </aside>
        </> : null}
      {error && <p className="form-error ps-error" role="alert">{error}</p>}
      <p className="sr-only" role="status" aria-live="polite">{status}</p>
      {!finished && <footer className="ps-runner__footer">
        <button type="button" className="ps-undo" disabled={!lastAttempt || busy} onClick={() => void undo()} aria-keyshortcuts="Control+Z Meta+Z">
          <span>Undo</span>{lastAttempt && <small>{describeAttempt(lastAttempt)}</small>}
        </button>
        <div>
          {plan.drills.length > 1 && <button type="button" className="text-button" disabled={busy} onClick={() => void skip()}>Skip drill</button>}
          <button type="button" className="button button--quiet" disabled={busy} onClick={() => setReviewing(true)}>Finish</button>
        </div>
      </footer>}
    </div>
    {sheet === "log" && <AttemptLog session={session} routine={routine} onChange={onSessionChange} onClose={() => setSheet(null)} />}
    {sheet === "note" && <NoteSheet session={session} onChange={onSessionChange} onClose={() => setSheet(null)} />}
  </Fullscreen>;
}

function RecentAttempts({ attempts, onOpen }: { attempts: PracticeAttempt[]; onOpen: () => void }) {
  if (!attempts.length) return null;
  return <div className="ps-recent">
    <h3>Recent</h3>
    <ol>{attempts.slice(-6).reverse().map((attempt) => <li key={attempt.id} data-result={attempt.made === true ? "made" : attempt.made === false ? "missed" : "logged"}>{describeAttempt(attempt)}</li>)}</ol>
    <button type="button" className="text-button" onClick={onOpen}>Edit attempts</button>
  </div>;
}

function Completion({ session, drills, previous, busy, onDone, onRepeat, onUndo, onNote }: {
  session: PracticeSession; drills: DrillProgress[]; previous: Map<string, ComparableResult[]>; busy: boolean;
  onDone: () => void; onRepeat: () => void; onUndo?: () => void; onNote: () => void;
}) {
  const minutes = sessionMinutes(session);
  const recorded = drills.reduce((total, item) => total + item.attempts.length, 0);
  const planned = drills.reduce((total, item) => total + item.planned, 0);
  return <main className="ps-complete">
    <div className="ps-complete__hero">
      <svg className="ps-complete__ring" viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="28" pathLength="1" />
        <circle cx="32" cy="32" r="28" pathLength="1" transform="rotate(-90 32 32)" style={{ strokeDasharray: `${Math.min(1, recorded / Math.max(1, planned))} 1` }} />
        {recorded >= planned && <path d="M21 33l7 7 15-16" pathLength="1" />}
      </svg>
      <div><h2>{recorded >= planned ? `${recorded} attempts` : `${recorded} of ${planned}`}</h2>
        <p>{recorded >= planned ? "Routine complete" : "planned attempts"}{minutes ? ` · ${minutes} min` : ""}</p></div>
    </div>
    <div className="ps-complete__results">
      {drills.map((item) => <DrillResult key={item.drill.id} progress={item} previous={previous.get(item.drill.id) ?? []} />)}
      {recorded > 0 && <PracticePulse session={session} />}
    </div>
    <div className="ps-complete__actions">
      <div className="ps-complete__buttons">
        <button type="button" className="button button--quiet" disabled={busy} onClick={onRepeat}>Repeat</button>
        <button type="button" className="button button--primary" disabled={busy} onClick={onDone}>Done</button>
      </div>
      <div>
        {onUndo ? <button type="button" className="text-button" disabled={busy} onClick={onUndo}>Undo last attempt</button> : <span />}
        <button type="button" className="text-button" onClick={onNote}>{session.notes ? "Edit note" : "Add note"}</button>
      </div>
    </div>
  </main>;
}

function NoteSheet({ session, onChange, onClose }: { session: PracticeSession; onChange: (session: PracticeSession) => void; onClose: () => void }) {
  const [notes, setNotes] = useState(session.notes);
  return <Sheet title="Session note" className="pin-sheet ps-sheet" onClose={onClose}>
    <label className="field"><span>Note</span><textarea rows={4} maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)}
      onBlur={() => void updatePracticeNotes(session.id, notes).then(onChange)} /></label>
    <button type="button" className="button button--primary ps-wide" onClick={() => void updatePracticeNotes(session.id, notes).then((updated) => { onChange(updated); onClose(); })}>Save note</button>
  </Sheet>;
}

export function AttemptLog({ session, routine, onChange, onClose }: { session: PracticeSession; routine: PracticeRoutine | null; onChange: (session: PracticeSession) => void; onClose: () => void }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState("");
  const groups = (routine?.drills ?? []).map((drill) => ({ id: drill.id, title: drillTitle(drill), attempts: session.attempts.filter((attempt) => attempt.drillId === drill.id) }));
  const known = new Set(groups.map((group) => group.id));
  const other = session.attempts.filter((attempt) => !known.has(attempt.drillId));
  if (other.length) groups.push({ id: "other", title: "Other attempts", attempts: other });
  async function apply(task: Promise<PracticeSession>) {
    setError("");
    try { onChange(await task); setEditing(null); } catch { setError("That change could not be saved."); }
  }
  return <Sheet title="Attempts" className="pin-sheet ps-sheet ps-log" onClose={onClose}>
    {error && <p className="form-error" role="alert">{error}</p>}
    {groups.filter((group) => group.attempts.length).map((group) => <section key={group.id}>
      <h3>{group.title}</h3>
      <ol className="pin-group">{group.attempts.map((attempt, i) => <li key={attempt.id}>
        {editing === attempt.id ? <AttemptEditor attempt={attempt} onSave={(patch) => void apply(updatePracticeAttempt(session.id, attempt.id, patch))}
          onDelete={() => void apply(removePracticeAttempt(session.id, attempt.id))} onCancel={() => setEditing(null)} />
          : <button type="button" className="pin-row" onClick={() => setEditing(attempt.id)}>
            <span className="ps-log__n"><span className="sr-only">Edit attempt </span>{i + 1}</span><span className="pin-row__copy">{describeAttempt(attempt)}</span>
            <i className="ps-log__mark" data-result={attempt.made === true ? "made" : attempt.made === false ? "missed" : "logged"} aria-hidden="true" />
          </button>}
      </li>)}</ol>
    </section>)}
    {!session.attempts.length && <p className="ps-muted">No attempts yet</p>}
  </Sheet>;
}

function AttemptEditor({ attempt, onSave, onDelete, onCancel }: { attempt: PracticeAttempt; onSave: (patch: Partial<PracticeAttempt>) => void; onDelete: () => void; onCancel: () => void }) {
  const measured = typeof attempt.measurements?.carry === "number";
  const [made, setMade] = useState(attempt.made);
  const [carry, setCarry] = useState(String(attempt.measurements?.carry ?? ""));
  const [total, setTotal] = useState(attempt.measurements?.total == null ? "" : String(attempt.measurements.total));
  const [confirm, setConfirm] = useState(false);
  const carryN = Number(carry), totalN = total === "" ? null : Number(total);
  const valid = !measured || (carry !== "" && carryN > 0 && carryN <= 400 && (totalN === null || totalN >= carryN));
  return <div className="ps-edit">
    {measured ? <div className="ps-edit__fields">
      <label className="field"><span>Carry <small>yd</small></span><input inputMode="numeric" type="number" min={1} max={400} value={carry} onChange={(e) => setCarry(e.target.value)} /></label>
      {attempt.measurements?.total !== undefined && <label className="field"><span>Total <small>yd</small></span><input inputMode="numeric" type="number" min={1} max={450} value={total} onChange={(e) => setTotal(e.target.value)} /></label>}
    </div> : <div className="segmented-control" role="group" aria-label="Result">
      <button type="button" className="segment" aria-pressed={made === true} onClick={() => setMade(true)}>Made</button>
      <button type="button" className="segment" aria-pressed={made === false} onClick={() => setMade(false)}>Missed</button>
    </div>}
    <div className="ps-edit__actions">
      <button type="button" className="text-button ps-danger" onClick={() => confirm ? onDelete() : setConfirm(true)}>{confirm ? "Confirm delete" : "Delete"}</button>
      <span />
      <button type="button" className="text-button" onClick={onCancel}>Cancel</button>
      <button type="button" className="button button--primary" disabled={!valid} onClick={() => onSave(measured
        ? { value: carryN, measurements: { ...attempt.measurements, carry: carryN, ...(attempt.measurements?.total !== undefined ? { total: totalN } : {}) } }
        : { made, measurements: made ? { ...attempt.measurements, direction: null } : attempt.measurements })}>Save</button>
    </div>
  </div>;
}
