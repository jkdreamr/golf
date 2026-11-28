import { useMemo, useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { DrillKind, PracticeAttempt, PracticeRoutine, PracticeSession } from "../domain/types";
import { db } from "../data/database";
import { addPracticeAttempt, createRoutine, finishPractice, startPractice, undoPracticeAttempt, updatePracticeNotes } from "../data/practice";
import { Dialog, EmptyState, formatDate, formatNumber } from "./common";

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

export function PracticePage() {
  const storedRoutines = useLiveQuery(() => db.routines.orderBy("name").toArray(), []);
  const sessions = useLiveQuery(() => db.practiceSessions.orderBy("startedAt").reverse().toArray(), []) ?? [];
  const routines = storedRoutines ?? [];
  const [activeSession, setActiveSession] = useState<PracticeSession | null>(null);
  const [activeRoutine, setActiveRoutine] = useState<PracticeRoutine | null>(null);
  const [editing, setEditing] = useState<PracticeRoutine | "new" | null>(null);
  const unfinished = sessions.filter((session) => session.completedAt === null);
  const completed = sessions.filter((session) => session.completedAt !== null);
  const [historyId, setHistoryId] = useState("");

  async function begin(routine: PracticeRoutine) {
    const session = await startPractice(routine);
    setActiveRoutine(routine);
    setActiveSession(session);
  }

  function resume(session: PracticeSession) {
    const routine = routines.find((item) => item.id === session.routineId) ?? null;
    setActiveRoutine(routine);
    setActiveSession(session);
  }

  if (activeSession) {
    return (
      <PracticeRunner
        session={activeSession}
        routine={activeRoutine}
        previous={completed.find((session) => session.routineId === activeSession.routineId)}
        onSessionChange={setActiveSession}
        onFinish={async () => {
          await finishPractice(activeSession.id);
          setActiveSession(null);
          setActiveRoutine(null);
        }}
        onExit={() => { setActiveSession(null); setActiveRoutine(null); }}
      />
    );
  }

  return (
    <div className="page-content practice-page">
      <div className="page-heading page-heading--row">
        <div><p className="eyebrow">Practice instrument</p><h1>Practice with a purpose.</h1><p>Reusable routines. Fast attempts. Your history, on this device.</p></div>
        <button className="button button--secondary" type="button" onClick={() => setEditing("new")}>Create Routine</button>
      </div>
      {unfinished.length > 0 && (
        <section className="resume-practice" aria-label="Unfinished practice sessions">
          <p className="eyebrow">In progress</p>
          {unfinished.map((session) => <button className="resume-practice__row" key={session.id} onClick={() => resume(session)}>
            <span><strong>{session.routineName}</strong><small>{session.attempts.length} {session.attempts.length === 1 ? "attempt" : "attempts"} · started {formatDate(session.startedAt)}</small></span><span>Resume</span>
          </button>)}
        </section>
      )}
      <div className="section-heading"><div><p className="eyebrow">Six ways to work</p><h2>Choose a routine.</h2></div></div>
      {routines.length > 0 ? (
        <section className="practice-routine-list">
          {routines.map((routine) => <RoutineRow key={routine.id} routine={routine} onStart={() => void begin(routine)} onEdit={unfinished.some((session) => session.routineId === routine.id) && !routine.isSystem ? undefined : () => setEditing(routine)} />)}
        </section>
      ) : (
        <EmptyState title="Your routines are being prepared." />
      )}
      <PersonalRecords sessions={completed} />
      {completed.length > 0 && (
        <section className="journal-list">
          <div className="section-heading page-heading--row"><div><p className="eyebrow">Practice history</p><h2>Keep the thread.</h2></div><label className="field"><span>Routine</span><select value={historyId} onChange={(event) => setHistoryId(event.target.value)}><option value="">All routines</option>{routines.map((routine) => <option key={routine.id} value={routine.id}>{routine.name}</option>)}</select></label></div>
          {completed.filter((session) => !historyId || session.routineId === historyId).map((session) => <details className="practice-history" key={session.id}>
            <summary><strong>{session.routineName}</strong> · {formatDate(session.startedAt)} · {summarizeSession(session)}</summary>
            {session.notes && <p>{session.notes}</p>}
            <ol>{session.attempts.map((attempt) => <li key={attempt.id}>{attempt.target || "Attempt"}{attempt.made === null ? "" : attempt.made ? " · made" : " · missed"}{attempt.value === null ? "" : ` · ${attempt.value} ${attempt.unit}`}{attempt.measurements?.total == null ? "" : ` · ${attempt.measurements.total} yd total`}</li>)}</ol>
          </details>)}
        </section>
      )}
      {editing && <CreateRoutineDialog routine={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function RoutineRow({ routine, onStart, onEdit }: { routine: PracticeRoutine; onStart: () => void; onEdit?: () => void }) {
  return (
    <div className="routine-row">
      <div className="routine-row__mark" aria-hidden="true">{routine.category === "Putting" ? "P" : routine.category === "Wedges" ? "W" : routine.category === "Approach" ? "A" : routine.category === "Bag" ? "B" : "S"}</div>
      <div className="routine-row__content"><p className="eyebrow">{routine.category}</p><h3>{routine.name}</h3><p>{routine.description}</p></div>
      <div className="routine-row__drills">{routine.drills.map((drill) => <span key={drill.id}>{drill.name}</span>)}</div>
      <div className="button-row">{onEdit && <button className="text-button" type="button" onClick={onEdit}>{routine.isSystem ? "Customize" : "Edit"}</button>}<button className="button button--quiet" type="button" onClick={onStart}>Start</button></div>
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
      }]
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
  previous?: PracticeSession;
  onSessionChange: (session: PracticeSession) => void;
  onFinish: () => void;
  onExit: () => void;
}) {
  const firstDrill = routine?.drills[0];
  const attempts = session.attempts;
  const [carry, setCarry] = useState("");
  const [total, setTotal] = useState("");
  const [club, setClub] = useState("Driver");
  function nextTarget() {
    const minimum = Number(firstDrill?.settings.min ?? 80);
    const maximum = Number(firstDrill?.settings.max ?? 200);
    return Math.min(maximum, Math.max(minimum, Math.round((minimum + Math.random() * (maximum - minimum)) / 10) * 10));
  }
  const [randomTarget, setRandomTarget] = useState(nextTarget);
  const [saveError, setSaveError] = useState("");
  const [swing, setSwing] = useState("Half");
  const [notes, setNotes] = useState(session.notes);

  if (!routine || !firstDrill) {
    return <div className="page-content"><EmptyState title="This practice routine is unavailable." action={<button className="button button--secondary" onClick={onExit}>Back to Practice</button>} /></div>;
  }

  const drill = firstDrill;
  const distances = distancesFrom(routine, [3, 6, 9, 12]);
  const repsPerDistance = Math.max(1, Number(drill.settings.reps ?? 5));
  const currentDistance = distances[Math.floor(attempts.length / repsPerDistance) % distances.length] ?? 0;
  const currentAttemptNumber = attempts.length + 1;
  const makeRate = attempts.filter((attempt) => attempt.made !== null).length
    ? attempts.filter((attempt) => attempt.made).length / attempts.filter((attempt) => attempt.made !== null).length
    : null;

  async function logAttempt(input: Omit<PracticeAttempt, "id" | "createdAt" | "drillId">) {
    setSaveError("");
    try {
      onSessionChange(await addPracticeAttempt(session.id, { ...input, drillId: drill.id }));
      if (drill.kind === "approach-random") setRandomTarget(nextTarget());
      setCarry("");
      setTotal("");
    } catch {
      setSaveError("This attempt could not be saved. Check browser storage and try again.");
    }
  }

  function quickResult(label: string, made: boolean, value: number | null, unit: string, target: string) {
    return <button className={made ? "attempt-button attempt-button--made" : "attempt-button attempt-button--miss"} type="button" onClick={() => void logAttempt({ made, score: null, value, unit, target, measurements: {}, note: "" })}>{label}</button>;
  }

  function renderDrill() {
    if (drill.kind === "putting-ladder") {
      return <div className="practice-focus practice-focus--putting"><p className="eyebrow">Distance {Math.floor(attempts.length / repsPerDistance) % distances.length + 1} of {distances.length}</p><strong>{currentDistance}<small> ft</small></strong><p>Record {repsPerDistance} putts at each distance.</p><div className="attempt-actions">{quickResult("Made", true, currentDistance, "ft", `${currentDistance} ft`)}{quickResult("Missed", false, currentDistance, "ft", `${currentDistance} ft`)}</div></div>;
    }
    if (drill.kind === "lag-putting") {
      const distance = distances[attempts.length % distances.length] ?? 20;
      return <div className="practice-focus practice-focus--putting"><p className="eyebrow">Lag putt · attempt {currentAttemptNumber}</p><strong>{distance}<small> ft</small></strong><p>Leave it within {drill.target ?? 3} feet.</p><div className="attempt-actions">{quickResult("Inside the Circle", true, distance, "ft", `${distance} ft · inside`)}{quickResult("Outside", false, distance, "ft", `${distance} ft · outside`)}</div></div>;
    }
    if (drill.kind === "up-and-down") {
      return <div className="practice-focus practice-focus--shortgame"><p className="eyebrow">Up & down · attempt {currentAttemptNumber}</p><strong>{Math.max(0, 10 - attempts.length)}<small> to go</small></strong><p>Hole out in two from around the green.</p><div className="attempt-actions">{quickResult("Saved", true, null, "", `Attempt ${currentAttemptNumber}`)}{quickResult("Not saved", false, null, "", `Attempt ${currentAttemptNumber}`)}</div></div>;
    }
    if (drill.kind === "wedge-matrix") {
      const distance = distances[attempts.length % distances.length] ?? 60;
      return <div className="practice-focus practice-focus--measure"><p className="eyebrow">Wedge matrix · target</p><strong>{distance}<small> yd</small></strong><div className="form-grid form-grid--two"><label className="field"><span>Swing Length</span><select value={swing} onChange={(event) => setSwing(event.target.value)}><option>Half</option><option>Three-quarter</option><option>Full</option></select></label><label className="field"><span>Measured Carry <small>yd</small></span><input type="number" min="0" max="250" inputMode="numeric" value={carry} onChange={(event) => setCarry(event.target.value)} /></label></div><button className="button button--primary" type="button" disabled={!carry || Number(carry) < 0 || Number(carry) > 250} onClick={() => void logAttempt({ made: null, score: null, value: Number(carry), unit: "yd", target: `${distance} yd · ${swing}`, measurements: { target: distance, carry: Number(carry), swing }, note: "" })}>Save Carry</button></div>;
    }
    if (drill.kind === "approach-random") {
      return <div className="practice-focus practice-focus--approach"><p className="eyebrow">Fresh target · attempt {currentAttemptNumber}</p><strong>{randomTarget}<small> yd</small></strong><p>Choose a club, hit the target, then record the result.</p><div className="attempt-actions">{quickResult("On the Green", true, randomTarget, "yd", `${randomTarget} yd`)}{quickResult("Missed", false, randomTarget, "yd", `${randomTarget} yd`)}</div><button className="text-button" type="button" onClick={() => setRandomTarget(nextTarget())}>New Target</button></div>;
    }
    if (drill.kind === "club-gapping") {
      const clubs = String(drill.settings.clubs ?? "Driver,3W,5W,4i,5i,6i,7i,8i,9i,PW,GW,SW,LW").split(",");
      return <div className="practice-focus practice-focus--measure"><p className="eyebrow">Club gapping · measured by you</p><div className="form-grid form-grid--two"><label className="field"><span>Club</span><select value={club} onChange={(event) => setClub(event.target.value)}>{clubs.map((item) => <option key={item}>{item}</option>)}</select></label><label className="field"><span>Carry · yd</span><input type="number" min="0" max="400" inputMode="numeric" value={carry} onChange={(event) => setCarry(event.target.value)} /></label><label className="field"><span>Total · yd <small>optional</small></span><input type="number" min="0" max="450" inputMode="numeric" value={total} onChange={(event) => setTotal(event.target.value)} /></label></div><button className="button button--primary" type="button" disabled={!carry} onClick={() => void logAttempt({ made: null, score: null, value: Number(carry), unit: "yd", target: `${club} · carry`, measurements: { club, carry: Number(carry), total: total ? Number(total) : null }, note: "" })}>Save Measurement</button></div>;
    }
    return <div className="practice-focus"><p className="eyebrow">{drill.name}</p><label className="field"><span>Result Note</span><input value={notes} onChange={(event) => setNotes(event.target.value)} /></label><div className="attempt-actions">{quickResult("Complete", true, null, "", `Attempt ${currentAttemptNumber}`)}{quickResult("Try again", false, null, "", `Attempt ${currentAttemptNumber}`)}</div></div>;
  }

  return (
    <div className="page-content practice-runner">
      <div className="practice-runner__top"><button type="button" className="text-button" onClick={onExit}>Back to Practice</button><span role="status">Saved on this device</span></div>
      <div className="page-heading"><p className="eyebrow">{routine.category} · {formatDate(session.startedAt, { month: "short", day: "numeric" })}</p><h1>{routine.name}</h1><p>{routine.description}</p></div>
      <div className="practice-runner__grid">
        <section className="practice-instrument" aria-label={`${routine.name} controls`}>
          {renderDrill()}
          {saveError && <p className="form-error" role="alert">{saveError}</p>}
          <div className="practice-runner__controls">
            <button className="button button--quiet" type="button" disabled={attempts.length === 0} onClick={async () => onSessionChange(await undoPracticeAttempt(session.id))}>Undo Last</button>
            <button className="button button--primary" type="button" onClick={onFinish}>Finish Session</button>
          </div>
        </section>
        <aside className="practice-runner__log">
          {previous && <p className="quiet-copy">Last session · {formatDate(previous.startedAt)} · {summarizeSession(previous)}</p>}
          <div className="practice-runner__progress"><span>Attempts</span><strong>{attempts.length}</strong></div>
          {makeRate !== null && <div className="practice-runner__progress"><span>Make rate</span><strong>{formatNumber(makeRate * 100, 0)}%</strong></div>}
          <div className="attempt-log">
            <p className="eyebrow">This session</p>
            {attempts.length === 0 ? <p className="quiet-copy">Your first result will appear here.</p> : attempts.slice(-12).reverse().map((attempt) => <div className="attempt-log__row" key={attempt.id}><span className={attempt.made === true ? "attempt-log__status is-made" : attempt.made === false ? "attempt-log__status is-missed" : "attempt-log__status"}>{attempt.made === true ? "✓" : attempt.made === false ? "×" : "·"}</span><span>{attempt.target}</span><strong>{attempt.value === null ? "" : `${formatNumber(attempt.value, 0)} ${attempt.unit}`}</strong></div>)}
          </div>
          <label className="field practice-notes"><span>Session Note</span><textarea rows={3} maxLength={1000} value={notes} onChange={(event) => { setNotes(event.target.value); void updatePracticeNotes(session.id, event.target.value); }} /></label>
        </aside>
      </div>
    </div>
  );
}
