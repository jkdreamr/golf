import { useMemo, useState, type FormEvent } from "react";
import type { DrillKind, PracticeAttempt, PracticeRoutine, PracticeSession } from "../../domain/types";
import { db } from "../../data/database";
import { usePracticeRoutines, usePracticeSessions } from "../../data/hooks";
import { readSessionRoutine } from "../../practice/session";
import { addPracticeAttempt, createRoutine, finishPractice, startPractice, undoPracticeAttempt, updatePracticeNotes } from "../../data/practice";
import { Dialog, EmptyState, Fullscreen, Icon, ListRow, formatDate, formatNumber } from "../common";
import { PracticePulse } from "../viz";
import "./practice-viz.css";

const drillKinds: Array<{ id: DrillKind; label: string; unit: string }> = [
  { id: "putting-ladder", label: "Putting ladder", unit: "ft" },
  { id: "lag-putting", label: "Lag putting", unit: "ft" },
  { id: "up-and-down", label: "Up & down challenge", unit: "attempts" },
  { id: "wedge-matrix", label: "Wedge distance matrix", unit: "yd" },
  { id: "approach-random", label: "Random approach challenge", unit: "yd" },
  { id: "club-gapping", label: "Club gapping", unit: "yd" },
  { id: "custom", label: "Custom", unit: "" }
];

function distancesFrom(routine: PracticeRoutine, fallback: number[]): number[] {
  const raw = routine.drills[0]?.settings.distances;
  if (typeof raw !== "string") return fallback;
  const values = raw.split(",").map(Number).filter((value) => Number.isFinite(value) && value > 0);
  return values.length ? values : fallback;
}

function summarizeSession(session: PracticeSession) {
  const outcomes = session.attempts.filter((attempt) => attempt.made !== null);
  return outcomes.length ? `${outcomes.filter((attempt) => attempt.made).length} / ${outcomes.length} made` : `${session.attempts.length} attempts`;
}

function PersonalRecords({ sessions }: { sessions: PracticeSession[] }) {
  const records = useMemo(() => {
    const grouped = new Map<string, { routine: string; successes: number; recorded: number; sessions: number }>();
    for (const session of sessions) {
      const attempts = session.attempts.filter((attempt) => attempt.made !== null);
      if (!attempts.length) continue;
      const successes = attempts.filter((attempt) => attempt.made).length;
      const current = grouped.get(session.routineId ?? session.routineName);
      const entry = current ?? { routine: session.routineName, successes: 0, recorded: 0, sessions: 0 };
      entry.successes = Math.max(entry.successes, successes);
      entry.recorded = Math.max(entry.recorded, attempts.length);
      entry.sessions += 1;
      grouped.set(session.routineId ?? session.routineName, entry);
    }
    return [...grouped.values()].sort((a, b) => b.successes - a.successes).slice(0, 3);
  }, [sessions]);

  if (!records.length) return null;
  return (
    <section className="practice-records" aria-label="Practice personal records">
      <p className="eyebrow">Your best sessions</p>
      {records.map((record) => <div key={record.routine}><span>{record.routine}</span><strong>{record.successes} <small>made</small></strong><small>{record.sessions} {record.sessions === 1 ? "session" : "sessions"}</small></div>)}
    </section>
  );
}

export function PracticePage({ resumeId, onResumeExit }: { resumeId?: string; onResumeExit?: () => void } = {}) {
  const storedRoutines = usePracticeRoutines();
  const sessions = usePracticeSessions() ?? [];
  const routines = storedRoutines ?? [];
  const [sessionOverride, setActiveSession] = useState<PracticeSession | null>(null);
  const [activeRoutine, setActiveRoutine] = useState<PracticeRoutine | null>(null);
  const [editing, setEditing] = useState<PracticeRoutine | "new" | null>(null);
  const unfinished = sessions.filter((session) => session.completedAt === null);
  const completed = sessions.filter((session) => session.completedAt !== null);
  const [historyId, setHistoryId] = useState("");
  const [sheet, setSheet] = useState("");
  const [sessionDetail, setSessionDetail] = useState<PracticeSession | null>(null);
  const activeSession = sessionOverride ?? unfinished.find((session) => session.id === resumeId);

  async function begin(routine: PracticeRoutine) {
    const session = await startPractice(routine);
    setActiveRoutine(routine);
    setActiveSession(session);
  }

  function resume(session: PracticeSession) {
    const routine = readSessionRoutine(session, routines);
    setActiveRoutine(routine);
    setActiveSession(session);
  }

  if (activeSession) {
    return (
      <PracticeRunner
        session={activeSession}
        routine={activeRoutine ?? readSessionRoutine(activeSession, routines)}
        previous={completed.filter((session) => session.routineId === activeSession.routineId)}
        onSessionChange={setActiveSession}
        onFinish={async () => {
          await finishPractice(activeSession.id);
          setActiveSession(null);
          setActiveRoutine(null);
          onResumeExit?.();
        }}
        onExit={() => { setActiveSession(null); setActiveRoutine(null); onResumeExit?.(); }}
      />
    );
  }

  return (
    <div className="page-content practice-page">
      <div className="page-heading"><h1>Practice</h1></div>
      {unfinished.length > 0 && <div className="pin-group" aria-label="Unfinished practice sessions">{unfinished.map((session) => <ListRow key={session.id} title={session.routineName} detail="In progress" label={"Resume " + session.routineName} onClick={() => resume(session)} />)}</div>}
      <div className="pin-group" aria-label="Practice routines">
        {routines.map((routine) => <ListRow key={routine.id} title={routine.name} detail={routine.drills[0]?.kind === "putting-ladder" ? distancesFrom(routine, [3, 6, 9, 12]).join(", ") + " ft" : routine.drills[0]?.kind === "wedge-matrix" ? distancesFrom(routine, [40, 60, 80, 100]).join(", ") + " yd" : routine.drills[0]?.name} onClick={() => void begin(routine)} />)}
        <ListRow title="New routine" onClick={() => setEditing("new")} />
      </div>
      <div className="pin-group">
        {completed.length > 0 && <><ListRow title="Session history" onClick={() => setSheet("Session history")} /><ListRow title="Personal records" onClick={() => setSheet("Personal records")} /></>}
        <ListRow title="Manage routines" onClick={() => setSheet("Manage routines")} />
      </div>
      {sheet && <Dialog title={sheet} className="pin-sheet" onClose={() => { setSheet(""); setSessionDetail(null); }}>
        {sheet === "Manage routines" ? <div className="pin-group">{routines.filter((routine) => routine.isSystem || !unfinished.some((session) => session.routineId === routine.id)).map((routine) => <ListRow key={routine.id} title={routine.name} detail={routine.isSystem ? "Customize a copy" : "Edit"} onClick={() => { setSheet(""); setEditing(routine); }} />)}</div> : sheet === "Personal records" ? <PersonalRecords sessions={completed} /> : sessionDetail ? <><p>{sessionDetail.notes}</p><ol>{sessionDetail.attempts.map((attempt) => <li key={attempt.id}>{attempt.target || "Attempt"}{attempt.made === null ? "" : attempt.made ? " · made" : " · missed"}{attempt.value === null ? "" : " · " + attempt.value + " " + attempt.unit}{attempt.measurements?.total == null ? "" : " · " + attempt.measurements.total + " yd total"}</li>)}</ol><button className="text-button" onClick={() => setSessionDetail(null)}>Back</button></> : <>
          <label className="field"><span>Routine</span><select value={historyId} onChange={(event) => setHistoryId(event.target.value)}><option value="">All routines</option>{routines.map((routine) => <option key={routine.id} value={routine.id}>{routine.name}</option>)}</select></label>
          <div className="pin-group">{completed.filter((session) => !historyId || session.routineId === historyId).map((session) => <ListRow key={session.id} title={session.routineName} detail={formatDate(session.startedAt) + " · " + summarizeSession(session)} onClick={() => setSessionDetail(session)} />)}</div>
        </>}
      </Dialog>}
      {editing && <CreateRoutineDialog routine={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function CreateRoutineDialog({ routine, onClose }: { routine?: PracticeRoutine; onClose: () => void }) {
  const startingDrill = routine?.drills[0];
  const [name, setName] = useState(routine?.isSystem ? `${routine.name} copy` : routine?.name ?? "");
  const [category, setCategory] = useState(routine?.category ?? "Putting");
  const [kind, setKind] = useState<DrillKind>(startingDrill?.kind ?? "putting-ladder");
  const [description, setDescription] = useState(routine?.description ?? "");
  const [distanceText, setDistanceText] = useState(String(startingDrill?.settings.distances ?? "3,6,9,12"));
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const distances = distanceText.split(",").map((entry) => Number(entry.trim())).filter((value) => Number.isFinite(value) && value > 0);
    if (!name.trim()) { setError("Give your routine a name."); return; }
    if (["putting-ladder", "lag-putting", "wedge-matrix"].includes(kind) && !distances.length) { setError("Add at least one valid distance."); return; }
    const changes = {
      name: name.trim(),
      category: category.trim(),
      description: description.trim(),
      drills: [{
        id: routine && !routine.isSystem && startingDrill?.kind === kind ? startingDrill.id : crypto.randomUUID(),
        name: kind === "club-gapping" ? "Carry & total" : name.trim(),
        kind,
        target: startingDrill?.kind === kind ? startingDrill.target : null,
        unit: drillKinds.find((item) => item.id === kind)?.unit ?? "",
        notes: "",
        settings: { reps: 5, attempts: 10, min: 80, max: 200, ...(startingDrill?.kind === kind ? startingDrill.settings : {}), distances: distances.join(",") }
      }, ...(routine?.drills.slice(1) ?? [])]
    };
    try {
      if (routine && !routine.isSystem) await db.routines.update(routine.id, { ...changes, updatedAt: new Date().toISOString() });
      else await createRoutine(changes);
      onClose();
    } catch {
      setError("The routine could not be saved.");
    }
  }

  return (
    <Dialog title={routine && !routine.isSystem ? "Edit routine" : "Create a routine"} onClose={onClose}>
      <form className="form-stack" onSubmit={(event) => void submit(event)}>
        {error && <p className="form-error" role="alert">{error}</p>}
        <label className="field"><span>Name</span><input name="routineName" value={name} maxLength={60} required onChange={(event) => setName(event.target.value)} /></label>
        <div className="form-grid form-grid--two">
          <label className="field"><span>Category</span><input name="routineCategory" value={category} maxLength={40} onChange={(event) => setCategory(event.target.value)} /></label>
          <label className="field"><span>Drill type</span><select value={kind} onChange={(event) => setKind(event.target.value as DrillKind)}>{drillKinds.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}</select></label>
        </div>
        <label className="field"><span>What is this for?</span><textarea name="routineDescription" rows={2} maxLength={180} value={description} onChange={(event) => setDescription(event.target.value)} /></label>
        {["putting-ladder", "lag-putting", "wedge-matrix"].includes(kind) && <label className="field"><span>Distances <small>comma-separated · {drillKinds.find((item) => item.id === kind)?.unit}</small></span><input name="routineDistances" value={distanceText} onChange={(event) => setDistanceText(event.target.value)} /></label>}
        <div className="dialog__actions"><button className="button button--quiet" type="button" onClick={onClose}>Cancel</button><button className="button button--primary" type="submit">Save Routine</button></div>
      </form>
    </Dialog>
  );
}

function PracticeRunner({
  session,
  routine,
  previous,
  onSessionChange,
  onFinish,
  onExit
}: {
  session: PracticeSession;
  routine: PracticeRoutine | null;
  previous: PracticeSession[];
  onSessionChange: (session: PracticeSession) => void;
  onFinish: () => void;
  onExit: () => void;
}) {
  const firstDrill = routine?.drills[0];
  const attempts = session.attempts;
  const [carry, setCarry] = useState("");
  const [total, setTotal] = useState("");
  const [club, setClub] = useState(() => routine?.drills[0]?.kind === "wedge-matrix" ? "PW" : "Driver");
  function nextTarget() {
    const minimum = Number(firstDrill?.settings.min ?? 80);
    const maximum = Number(firstDrill?.settings.max ?? 200);
    return Math.min(maximum, Math.max(minimum, Math.round((minimum + Math.random() * (maximum - minimum)) / 10) * 10));
  }
  const [randomTarget, setRandomTarget] = useState(nextTarget);
  const [saveError, setSaveError] = useState("");
  const [swing, setSwing] = useState("Half");
  const [notes, setNotes] = useState(session.notes);
  const [noteOpen, setNoteOpen] = useState(false);
  const [clubOpen, setClubOpen] = useState(false);
  const [showResult, setShowResult] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!routine || !firstDrill) {
    return <div className="page-content"><EmptyState title="This practice routine is unavailable." action={<button className="button button--secondary" onClick={onExit}>Back to Practice</button>} /></div>;
  }

  const drill = firstDrill;
  const distances = distancesFrom(routine, [3, 6, 9, 12]);
  const repsPerDistance = Math.max(1, Number(drill.settings.reps ?? 5));
  const currentDistance = distances[Math.floor(attempts.length / repsPerDistance) % distances.length] ?? 0;
  const currentAttemptNumber = attempts.length + 1;
  const clubs = String(drill.settings.clubs ?? (drill.kind === "wedge-matrix" ? "PW,GW,SW,LW" : "Driver,3W,5W,4i,5i,6i,7i,8i,9i,PW,GW,SW,LW")).split(",");
  const attemptGoal = drill.kind === "putting-ladder" ? distances.length * repsPerDistance : drill.kind === "up-and-down" ? 10 : null;
  const finished = showResult || (attemptGoal !== null && attempts.length >= attemptGoal);
  const makeRate = attempts.filter((attempt) => attempt.made !== null).length
    ? attempts.filter((attempt) => attempt.made).length / attempts.filter((attempt) => attempt.made !== null).length
    : null;

  async function logAttempt(input: Omit<PracticeAttempt, "id" | "createdAt" | "drillId">) {
    setSaveError("");
    setBusy(true);
    try {
      const updated = await addPracticeAttempt(session.id, { ...input, drillId: drill.id });
      onSessionChange(updated);
      if (drill.kind === "approach-random") setRandomTarget(nextTarget());
      setCarry("");
      setTotal("");
    } catch {
      setSaveError("This attempt could not be saved.");
    } finally { setBusy(false); }
  }

  async function undoAttempt() {
    setSaveError("");
    setBusy(true);
    try {
      onSessionChange(await undoPracticeAttempt(session.id));
      setShowResult(false);
    } catch {
      setSaveError("This attempt could not be undone.");
    } finally { setBusy(false); }
  }

  function quickResult(label: string, made: boolean, value: number | null, unit: string, target: string) {
    return <button className={made ? "attempt-button attempt-button--made" : "attempt-button attempt-button--miss"} type="button" disabled={busy} onClick={() => void logAttempt({ made, score: null, value, unit, target, measurements: {}, note: "" })}>{label}</button>;
  }

  const dots = drill.kind === "putting-ladder" ? Array.from({ length: Math.min(repsPerDistance, 15) }, (_, i) => attempts.at(attempts.length - attempts.length % repsPerDistance + i)) : attempts.slice(-15);
  const attemptDots = <div className="pin-attempt-dots" aria-label="Attempt results">{dots.map((attempt, i) => <i key={attempt?.id ?? i} data-result={attempt?.made === true ? "made" : attempt?.made === false ? "missed" : attempt ? "logged" : undefined} aria-label={attempt?.made === true ? "Made" : attempt?.made === false ? "Missed" : attempt ? "Recorded" : "Not recorded"} />)}</div>;
  function target(value: number, unit: string, detail?: string) {
    return <div className="practice-target"><strong>{value}<small> {unit}</small></strong>{detail && <span>{detail}</span>}{attemptDots}</div>;
  }

  function renderDrill() {
    if (drill.kind === "putting-ladder") {
      return <div className="practice-focus practice-focus--putting">{target(currentDistance, "ft")}<div className="attempt-actions">{quickResult("Made", true, currentDistance, "ft", `${currentDistance} ft`)}{quickResult("Missed", false, currentDistance, "ft", `${currentDistance} ft`)}</div></div>;
    }
    if (drill.kind === "lag-putting") {
      const distance = distances[attempts.length % distances.length] ?? 20;
      const radius = `${drill.target ?? 3} ft`;
      return <div className="practice-focus practice-focus--putting">{target(distance, "ft", `Target: ${radius} from the cup`)}<div className="attempt-actions">{quickResult(`Inside ${radius}`, true, distance, "ft", `${distance} ft · inside`)}{quickResult("Outside", false, distance, "ft", `${distance} ft · outside`)}</div></div>;
    }
    if (drill.kind === "up-and-down") {
      return <div className="practice-focus practice-focus--shortgame">{target(Math.max(0, 10 - attempts.length), "to go")}<div className="attempt-actions">{quickResult("Made", true, null, "", `Attempt ${currentAttemptNumber}`)}{quickResult("Missed", false, null, "", `Attempt ${currentAttemptNumber}`)}</div></div>;
    }
    if (drill.kind === "wedge-matrix") {
      const distance = distances[attempts.length % distances.length] ?? 60;
      return <div className="practice-focus practice-focus--measure">{target(distance, "yd")}<div className="form-grid form-grid--two"><ListRow title="Club" detail={club} onClick={() => setClubOpen(true)} /><div className="segmented-control" role="group" aria-label="Swing Length">{["Half", "Three-quarter", "Full"].map((length) => <button className="segment" type="button" key={length} aria-pressed={swing === length} onClick={() => setSwing(length)}>{length}</button>)}</div><label className="field"><span>Measured Carry <small>yd</small></span><input type="number" min="0" max="250" inputMode="numeric" value={carry} onChange={(event) => setCarry(event.target.value)} /></label></div><button className="button button--primary" type="button" disabled={!carry || Number(carry) < 0 || Number(carry) > 250} onClick={() => void logAttempt({ made: null, score: null, value: Number(carry), unit: "yd", target: `${distance} yd · ${swing}`, measurements: { target: distance, carry: Number(carry), club, swing }, note: "" })}>Save Carry</button></div>;
    }
    if (drill.kind === "approach-random") {
      return <div className="practice-focus practice-focus--approach">{target(randomTarget, "yd")}<div className="attempt-actions">{quickResult("Made", true, randomTarget, "yd", `${randomTarget} yd`)}{quickResult("Missed", false, randomTarget, "yd", `${randomTarget} yd`)}</div><button className="text-button" type="button" onClick={() => setRandomTarget(nextTarget())}>New Target</button></div>;
    }
    if (drill.kind === "club-gapping") {
      return <div className="practice-focus practice-focus--measure">{attemptDots}<div className="form-grid form-grid--two"><ListRow title="Club" detail={club} onClick={() => setClubOpen(true)} /><label className="field"><span>Carry (yd)</span><input type="number" min="0" max="400" inputMode="numeric" value={carry} onChange={(event) => setCarry(event.target.value)} /></label><label className="field"><span>Total (yd) <small>optional</small></span><input type="number" min="0" max="450" inputMode="numeric" value={total} onChange={(event) => setTotal(event.target.value)} /></label></div><button className="button button--primary" type="button" disabled={!carry} onClick={() => void logAttempt({ made: null, score: null, value: Number(carry), unit: "yd", target: `${club} · carry`, measurements: { club, carry: Number(carry), total: total ? Number(total) : null }, note: "" })}>Save Measurement</button></div>;
    }
    return <div className="practice-focus">{attemptDots}<label className="field"><span>Result Note</span><input value={notes} onChange={(event) => setNotes(event.target.value)} /></label><div className="attempt-actions">{quickResult("Complete", true, null, "", `Attempt ${currentAttemptNumber}`)}{quickResult("Try again", false, null, "", `Attempt ${currentAttemptNumber}`)}</div></div>;
  }

  const priorRates = previous.flatMap((entry) => {
    const outcomes = entry.attempts.filter((attempt) => attempt.made !== null);
    return outcomes.length ? [outcomes.filter((attempt) => attempt.made).length / outcomes.length] : [];
  });
  const best = priorRates.length ? Math.max(...priorRates) : null;
  const subtitle = drill.kind === "putting-ladder" ? "Distance " + (Math.floor(attempts.length / repsPerDistance) % distances.length + 1) + " of " + distances.length : "Attempt " + currentAttemptNumber;
  return <>
    <Fullscreen label={finished ? "Practice complete" : routine.name} className={finished ? "pin-fullscreen--practice practice-completion" : "pin-fullscreen--practice"} onClose={finished ? onFinish : onExit}>
      <div className="pin-drill">
        <header className="pin-instrument__header">
          <button type="button" className="icon-button" aria-label="Close practice" onClick={finished ? onFinish : onExit}><Icon name="close" /></button>
          <div><h1>{routine.name}</h1><p className="pin-hole-label">{finished ? "Session complete" : subtitle}</p></div>
          <button type="button" className="text-button" onClick={() => setNoteOpen(true)}>Note</button>
        </header>
        {finished ? <div className="pin-drill__result">
          <strong>{makeRate === null ? attempts.length : formatNumber(makeRate * 100, 0) + "%"}</strong>
          <span>{makeRate === null ? "Attempts" : "Make rate"}</span>
          {makeRate !== null && best !== null && <small>Previous best {formatNumber(best * 100, 0)}%</small>}
          <PracticePulse session={session} />
          {saveError && <p className="form-error" role="alert">{saveError}</p>}
          <div className="practice-completion-actions">
            <button className="text-button" type="button" disabled={!attempts.length || busy} onClick={() => void undoAttempt()}>Undo last attempt</button>
            <button className="button button--primary" disabled={busy} onClick={onFinish}>Done</button>
          </div>
        </div> : <>
          <div className="pin-drill__content">
            {renderDrill()}
            {saveError && <p className="form-error" role="alert">{saveError}</p>}
            <span role="status" className="sr-only">{attempts.length} attempts</span>
          </div>
          <footer className="pin-drill__footer">
            <button className="text-button" type="button" disabled={!attempts.length || busy} onClick={() => void undoAttempt()}>Undo</button>
            <button className="text-button" type="button" disabled={busy} onClick={() => setShowResult(true)}>Finish Session</button>
          </footer>
        </>}
      </div>
    </Fullscreen>
    {clubOpen && <Dialog title="Club" className="pin-sheet" onClose={() => setClubOpen(false)}><div className="pin-group">{clubs.map((item) => <ListRow key={item} title={item} onClick={() => { setClub(item); setClubOpen(false); }} />)}</div></Dialog>}
    {noteOpen && <Dialog title="Session Note" className="pin-sheet" onClose={() => setNoteOpen(false)}><label className="field"><span>Session Note</span><textarea rows={4} maxLength={1000} value={notes} onChange={(event) => { setNotes(event.target.value); void updatePracticeNotes(session.id, event.target.value); }} /></label></Dialog>}
  </>;
}
