import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { PracticeRoutine, PracticeSession, Round } from "../../domain/types";
import { db } from "../../data/database";
import { usePracticeRoutines, usePracticeSessions, usePreferences } from "../../data/hooks";
import { finishPractice, startPractice } from "../../data/practice";
import { updatePreferences } from "../../data/preferences";
import { suggestGoals } from "../../intelligence/goals";
import { isTournamentRecording } from "../../intelligence/ask-pin";
import { startFocusPractice } from "../../intelligence/practice-bridge";
import { sessionPlan } from "../../practice/plan";
import { describeConfig, drillTitle, PROTOCOLS, readConfig } from "../../practice/protocols";
import { bestRate, comparableResults, personalBests, rateValue, sessionHeadline } from "../../practice/results";
import { canResume, sessionMinutes, sessionRoutine } from "../../practice/session";
import { EmptyState, formatDate, Icon } from "../common";
import { Skeleton } from "../ui/primitives";
import { routeHref } from "../shell/router";
import { useFocusState } from "../focus/use-focus-state";
import { RoutineEditor } from "./editor";
import { DrillResult } from "./results";
import { AttemptLog, PracticeRunner } from "./runner";
import "./practice.css";

type Selection = { kind: "routine"; id: string } | { kind: "session"; id: string } | null;

function useWide(ref: React.RefObject<HTMLElement | null>, min = 760) {
  const [wide, setWide] = useState(false);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setWide(element.clientWidth >= min);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, min]);
  return wide;
}

const shortDate = (date: string) => formatDate(date, { month: "short", day: "numeric" });

function routineSummary(routine: PracticeRoutine): string {
  return `${routine.category} · ${routine.drills.length} ${routine.drills.length === 1 ? "drill" : "drills"}`;
}

export function PracticePage({ rounds, resumeId, onResumeExit }: { rounds: readonly Round[]; resumeId?: string; onResumeExit?: () => void }) {
  const storedRoutines = usePracticeRoutines();
  const storedSessions = usePracticeSessions();
  const preferences = usePreferences();
  const focus = useFocusState();
  const routines = useMemo(() => storedRoutines ?? [], [storedRoutines]);
  const sessions = useMemo(() => storedSessions ?? [], [storedSessions]);
  const favorites = useMemo(() => preferences?.favoriteRoutineIds ?? [], [preferences]);
  const [running, setRunning] = useState<PracticeSession | null>(null);
  const [selection, setSelection] = useState<Selection>(null);
  const [editor, setEditor] = useState<{ routine?: PracticeRoutine } | null>(null);
  const [error, setError] = useState("");
  const [showAll, setShowAll] = useState(false);
  const starting = useRef(false);
  const root = useRef<HTMLDivElement>(null);
  const wide = useWide(root);
  const handled = useRef(false);

  useEffect(() => {
    if (handled.current || !resumeId || !storedSessions) return;
    handled.current = true;
    const session = storedSessions.find((item) => item.id === resumeId);
    if (session && canResume(session)) setRunning(session);
    else if (session) setSelection({ kind: "session", id: session.id });
  }, [resumeId, storedSessions]);

  useEffect(() => {
    function onPop(event: PopStateEvent) { if (!(event.state as { practice?: unknown } | null)?.practice) setSelection(null); }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const lastUsed = useMemo(() => {
    const map = new Map<string, PracticeSession>();
    for (const session of sessions) if (session.routineId && !map.has(session.routineId)) map.set(session.routineId, session);
    return map;
  }, [sessions]);
  const ordered = useMemo(() => [...routines].sort((a, b) => {
    const fa = favorites.includes(a.id) ? 0 : 1, fb = favorites.includes(b.id) ? 0 : 1;
    if (fa !== fb) return fa - fb;
    const la = lastUsed.get(a.id)?.startedAt ?? "", lb = lastUsed.get(b.id)?.startedAt ?? "";
    return lb.localeCompare(la) || a.name.localeCompare(b.name);
  }), [routines, favorites, lastUsed]);
  const unfinished = sessions.filter((session) => session.completedAt === null);
  const completed = sessions.filter((session) => session.completedAt !== null);
  const bests = useMemo(() => personalBests(completed, drillTitle, (drill) => describeConfig(readConfig(drill))), [completed]);

  const active = selection;
  const selectedRoutine = active?.kind === "routine" ? routines.find((item) => item.id === active.id) : undefined;
  const selectedSession = active?.kind === "session" ? sessions.find((item) => item.id === active.id) : undefined;
  const goals = useMemo(() => focus && !isTournamentRecording(rounds) ? suggestGoals(rounds, sessions, new Date()) : null, [focus, rounds, sessions]);
  const suggested = goals?.suggested.filter(({ goal }) => !focus?.dismissedSuggestions.includes(goal.id));
  const focusGoal = focus?.active ? [...(goals?.suggested.map(({ goal }) => goal) ?? []), ...(goals?.selectable ?? [])].find((goal) => goal.id === focus.active?.goalId) : suggested?.[0]?.goal;
  const recommendation = ordered.find((routine) => favorites.includes(routine.id)) ?? ordered.find((routine) => routine.id === "routine-putting-ladder") ?? ordered[0];
  const resumable = [...unfinished].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).find(canResume);

  function select(next: Selection) {
    if (!wide && next && !selection) history.pushState({ practice: true }, "");
    setSelection(next);
  }
  function back() { if ((history.state as { practice?: unknown } | null)?.practice) history.back(); else setSelection(null); }

  async function begin(routine: PracticeRoutine) {
    if (starting.current) return;
    starting.current = true;
    setError("");
    try { setRunning(await startPractice(routine)); }
    catch { setError("Practice could not start. Check storage and try again."); }
    finally { starting.current = false; }
  }
  async function beginFocus() {
    if (!focusGoal || starting.current) return;
    starting.current = true;
    setError("");
    try {
      const id = await startFocusPractice({ ...focusGoal.practiceRequest, focusTitle: focusGoal.title });
      location.hash = routeHref("practice", { session: id });
    } catch { setError("Practice could not start."); }
    finally { starting.current = false; }
  }
  async function toggleFavorite(id: string) {
    await updatePreferences({ favoriteRoutineIds: favorites.includes(id) ? favorites.filter((item) => item !== id) : [id, ...favorites] });
  }
  async function finishLogged(session: PracticeSession) {
    try { await finishPractice(session.id); } catch { setError("That session could not be finished."); }
  }

  if (running) {
    const routine = sessionRoutine(running);
    if (routine) return <PracticeRunner key={running.id} session={running} routine={routine} sessions={sessions} onSessionChange={setRunning}
      onPause={() => { setRunning(null); onResumeExit?.(); }}
      onDone={() => { const id = running.id; setRunning(null); onResumeExit?.(); select({ kind: "session", id }); }}
      onRepeat={(snapshot) => void begin(snapshot)} />;
  }

  const loading = !storedRoutines || !storedSessions;
  const list = <div className="ps-list">
    <section className="ps-recommended" aria-label={resumable ? "In progress" : "Recommended practice"}>
      <h2>{resumable ? "In progress" : "Next session"}</h2>
      {(resumable || focusGoal || recommendation) && <div className="ps-workout pin-group">
        <svg className="ps-workout__art" viewBox="0 0 420 144" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <path d="M-10 99Q100 45 216 96T430 75V154H-10Z" fill="var(--surface-muted)" />
          <path d="M-10 120Q130 68 244 117T430 96V154H-10Z" fill="var(--line-strong)" />
          <ellipse cx="266" cy="112" rx="112" ry="24" fill="var(--surface-raised)" />
          <ellipse cx="267" cy="109" rx="58" ry="13" fill="none" stroke="var(--line-strong)" />
          <path d="M267 109V31L306 46l-39 15" fill="var(--accent-strong)" stroke="var(--accent-strong)" strokeWidth="3" strokeLinejoin="round" />
          <circle cx="212" cy="118" r="3" fill="var(--accent-strong)" />
        </svg>
        <strong className="ps-workout__title">{resumable?.routineName ?? focusGoal?.title ?? recommendation?.name}</strong>
        <button type="button" className="button button--primary" onClick={() => resumable ? setRunning(resumable) : focusGoal ? void beginFocus() : recommendation && void begin(recommendation)}>{resumable ? "Resume practice" : "Start practice"}</button>
      </div>}
      <a className="text-button" href={routeHref("practice", { view: "focus" })}>{focus?.active ? "Practice goal" : "Set goal"}</a>
    </section>
    {unfinished.some((session) => session !== resumable) && <section aria-labelledby="ps-active">
      <h2 id="ps-active">In progress</h2>
      <div className="pin-group">{unfinished.filter((session) => session !== resumable).map((session) => {
        const routine = sessionRoutine(session);
        const plan = routine ? sessionPlan(routine, session) : null;
        return canResume(session) ? <button key={session.id} type="button" className="pin-row ps-resume" onClick={() => setRunning(session)}>
          <span className="pin-row__copy"><strong>{session.routineName}</strong><small>{plan ? `${plan.recorded} of ${plan.planned} attempts · started ${shortDate(session.startedAt)}` : ""}</small></span>
          <span className="ps-resume__go">Resume</span>
        </button> : <div key={session.id} className="pin-row">
          <span className="pin-row__copy"><strong>{session.routineName}</strong><small>{session.attempts.length} attempts · recorded before routine snapshots</small></span>
          <button type="button" className="button button--quiet" onClick={() => void finishLogged(session)}>Finish as logged</button>
        </div>;
      })}</div>
    </section>}
    <section aria-labelledby="ps-routines">
      <div className="ps-section-head"><h2 id="ps-routines">Drill library</h2><button type="button" className="text-button" onClick={() => setEditor({})}><Icon name="plus" size={16} /> New routine</button></div>
      {loading ? <Skeleton label="Loading routines" /> : <div className="pin-group" role="list">{ordered.map((routine) => {
        const last = lastUsed.get(routine.id);
        return <div role="listitem" key={routine.id} className="ps-routine" data-selected={wide && selectedRoutine?.id === routine.id || undefined}>
          <button type="button" className="pin-row" onClick={() => select({ kind: "routine", id: routine.id })}>
            <span className="pin-row__copy"><strong>{routine.name}</strong><small>{routineSummary(routine)}</small></span>
            {last && <small className="ps-when">{shortDate(last.startedAt)}</small>}
          </button>
        </div>;
      })}</div>}
    </section>
    {(bests.length > 0 || completed.length > 0) && <details className="ps-more"><summary className="pin-row">More</summary>
    {bests.length > 0 && <section aria-labelledby="ps-bests">
      <h2 id="ps-bests">Personal bests</h2>
      <div className="pin-group">{bests.slice(0, 6).map((best) => <button key={best.key} type="button" className="pin-row" onClick={() => select({ kind: "session", id: best.result.session.id })}>
        <span className="pin-row__copy"><strong>{best.label}</strong><small>{best.detail}</small></span>
        <span className="ps-figure"><strong>{best.result.summary.rate!.hits} of {best.result.summary.rate!.recorded}</strong><small>{shortDate(best.result.session.startedAt)}</small></span>
      </button>)}</div>
    </section>}
    {completed.length > 0 && <section aria-labelledby="ps-history">
      <h2 id="ps-history">History</h2>
      <div className="pin-group">{(showAll ? completed : completed.slice(0, 6)).map((session) => <button key={session.id} type="button" className="pin-row" data-selected={wide && selectedSession?.id === session.id || undefined} onClick={() => select({ kind: "session", id: session.id })}>
        <span className="pin-row__copy"><strong>{session.routineName}</strong><small>{sessionHeadline(session)}</small></span>
        <small className="ps-when">{shortDate(session.startedAt)}</small>
      </button>)}</div>
      {completed.length > 6 && <button type="button" className="text-button" onClick={() => setShowAll(!showAll)}>{showAll ? "Show fewer" : `Show all ${completed.length}`}</button>}
    </section>}
    </details>}
  </div>;

  const detail = selectedRoutine ? <RoutineDetail routine={selectedRoutine} sessions={sessions} favorite={favorites.includes(selectedRoutine.id)} onBack={wide ? undefined : back}
    onStart={() => void begin(selectedRoutine)} onFavorite={() => void toggleFavorite(selectedRoutine.id)} onEdit={() => setEditor({ routine: selectedRoutine })}
    onDuplicate={() => setEditor({ routine: { ...selectedRoutine, isSystem: true, name: selectedRoutine.name } })}
    onDelete={async () => { await db.routines.delete(selectedRoutine.id); if (favorites.includes(selectedRoutine.id)) await toggleFavorite(selectedRoutine.id); setSelection(null); }}
    onSession={(id) => setSelection({ kind: "session", id })} />
    : selectedSession ? <SessionDetail session={selectedSession} sessions={sessions} onBack={back}
      onResume={canResume(selectedSession) ? () => setRunning(selectedSession) : undefined}
      onRepeat={sessionRoutine(selectedSession) ? () => void begin(sessionRoutine(selectedSession)!) : undefined} /> : null;

  return <div ref={root} className="page-content ps-library" data-wide={wide || undefined} data-detail={!wide && detail ? "" : undefined}>
    {(wide || !detail) && <header className="page-heading"><h1>Practice</h1></header>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {!loading && !routines.length && !sessions.length ? <EmptyState title="No routines yet" action={<button type="button" className="button button--primary" onClick={() => setEditor({})}>New routine</button>} />
      : wide && detail ? <div className="ps-columns">{list}<div className="ps-inspector" aria-label="Practice details" role="region">{detail}</div></div>
        : detail ?? list}
    {editor && <RoutineEditor routine={editor.routine} onClose={() => setEditor(null)} onSaved={(routine) => { setEditor(null); setSelection({ kind: "routine", id: routine.id }); }} />}
  </div>;
}

function DetailHeader({ title, meta, onBack, children }: { title: string; meta: string; onBack?: () => void; children?: React.ReactNode }) {
  return <header className="ps-detail__header">
    {onBack && <button type="button" className="text-button ps-back" onClick={onBack}><Icon name="chevron" size={16} /> Practice</button>}
    <div className="ps-detail__title"><div><h2>{title}</h2><p>{meta}</p></div>{children}</div>
  </header>;
}

function RoutineDetail({ routine, sessions, favorite, onBack, onStart, onFavorite, onEdit, onDuplicate, onDelete, onSession }: {
  routine: PracticeRoutine; sessions: readonly PracticeSession[]; favorite: boolean; onBack?: () => void; onStart: () => void; onFavorite: () => void;
  onEdit: () => void; onDuplicate: () => void; onDelete: () => Promise<void>; onSession: (id: string) => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const history = sessions.filter((session) => session.routineId === routine.id && session.completedAt !== null);
  const last = history[0];
  return <article className="ps-detail" aria-label={routine.name}>
    <DetailHeader title={routine.name} onBack={onBack}
      meta={`${routine.drills.length} ${routine.drills.length === 1 ? "drill" : "drills"}${last ? ` · last practiced ${shortDate(last.startedAt)}` : ""}`}>
      <button type="button" className="icon-button ps-star" aria-pressed={favorite} aria-label={favorite ? "Remove from favorites" : "Add to favorites"} onClick={onFavorite}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9Z" /></svg>
      </button>
    </DetailHeader>
    <div className="ps-start"><button type="button" className="button button--primary" onClick={onStart}>{last ? "Start again" : "Start"}</button></div>
    <ol className="ps-drills">{routine.drills.map((drill, i) => {
      const previous = comparableResults(sessions, drill);
      const best = bestRate(previous);
      const lastRate = previous[0]?.summary.rate;
      return <li key={drill.id}>
        <span className="ps-drills__n">{i + 1}</span>
        <div>
          <h3>{drillTitle(drill)}</h3>
          <p>{describeConfig(readConfig(drill))}</p>
          <p className="ps-drills__measure">{PROTOCOLS[drill.kind].measures}</p>
          {(lastRate || best) && <p className="ps-drills__history">
            {lastRate && lastRate.recorded > 0 && <span>Last {lastRate.hits} of {lastRate.recorded}</span>}
            {best?.summary.rate && <span>Best {Math.round(rateValue(best.summary.rate)! * 100)}%</span>}
          </p>}
          {!lastRate && previous[0] && <p className="ps-drills__history"><span>{previous[0].summary.recorded} shots last time</span></p>}
        </div>
      </li>;
    })}</ol>
    {history.length > 0 && <section aria-label="Recent sessions">
      <h3 className="ps-subhead">Recent sessions</h3>
      <div className="pin-group">{history.slice(0, 5).map((session) => <button key={session.id} type="button" className="pin-row" onClick={() => onSession(session.id)}>
        <span className="pin-row__copy"><strong>{formatDate(session.startedAt)}</strong><small>{sessionHeadline(session)}</small></span><Icon name="chevron" size={16} />
      </button>)}</div>
    </section>}
    <div className="ps-detail__actions">
      {routine.isSystem ? <button type="button" className="text-button" onClick={onEdit}>Customize a copy</button> : <>
        <button type="button" className="text-button" onClick={onEdit}>Edit</button>
        <button type="button" className="text-button" onClick={onDuplicate}>Duplicate</button>
        <button type="button" className="text-button ps-danger" onClick={() => confirm ? void onDelete() : setConfirm(true)}>{confirm ? "Confirm delete" : "Delete"}</button>
      </>}
    </div>
  </article>;
}

function SessionDetail({ session, sessions, onBack, onResume, onRepeat }: { session: PracticeSession; sessions: readonly PracticeSession[]; onBack?: () => void; onResume?: () => void; onRepeat?: () => void }) {
  const [log, setLog] = useState(false);
  const [current, setCurrent] = useState(session);
  useEffect(() => setCurrent(session), [session]);
  const routine = sessionRoutine(current);
  const plan = routine ? sessionPlan(routine, current) : null;
  const minutes = sessionMinutes(current);
  return <article className="ps-detail" aria-label={`${current.routineName}, ${formatDate(current.startedAt)}`}>
    <DetailHeader title={current.routineName} onBack={onBack} meta={`${formatDate(current.startedAt)}${minutes ? ` · ${minutes} min` : ""}${current.completedAt ? "" : " · in progress"}`} />
    {(onResume || onRepeat) && <div className="ps-start">
      {onResume ? <button type="button" className="button button--primary" onClick={onResume}>Resume</button>
        : onRepeat && <button type="button" className="button button--primary" onClick={onRepeat}>Repeat this session</button>}
    </div>}
    {current.routineSnapshotSource !== "recorded" && <p className="ps-muted">Older session · no routine comparison.</p>}
    {plan ? plan.drills.map((item) => <DrillResult key={item.drill.id} progress={item} previous={comparableResults(sessions, item.drill, current.id).filter((result) => result.session.startedAt < current.startedAt)} />)
      : <p>{sessionHeadline(current)}</p>}
    {current.notes && <blockquote className="ps-note">{current.notes}</blockquote>}
    {current.attempts.length > 0 && <div className="ps-detail__actions"><button type="button" className="text-button" onClick={() => setLog(true)}>Edit {current.attempts.length} attempts</button></div>}
    {log && <AttemptLog session={current} routine={routine} onChange={setCurrent} onClose={() => setLog(false)} />}
  </article>;
}
