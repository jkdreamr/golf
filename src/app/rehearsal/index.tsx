import { useEffect, useMemo, useState } from "react";
import { getCatalog, getCoursePack, type CatalogCourse, type CoursePack } from "../../data/course-catalog";
import { useCourses, usePracticeSessions } from "../../data/hooks";
import { startPractice } from "../../data/practice";
import type { PracticeRoutine, PracticeSession, Round } from "../../domain/types";
import { isTournamentRecording } from "../../intelligence/ask-pin";
import { catalogTees, courseTargets, measuredClubs, rehearsalFocus, type RehearsalFocus, type RehearsalScorecard, type RehearsalTee } from "../../intelligence/scenarios";
import { PRACTICE_TIMES } from "../../practice/compiler";
import { sessionRoutine } from "../../practice/session";
import { useFocusState } from "../focus/use-focus-state";
import { RecorderCourse } from "../play/recorder-course";
import { PracticeRunner } from "../practice/runner";
import { routeHref } from "../shell/router";
import { makeRehearsal } from "./routine";
import "./rehearsal.css";

const focuses: Record<RehearsalFocus, string> = { greens: "Approaches", fairways: "Tee Shots", "wedge-distance": "Wedges", scrambling: "Missed Greens" };
const rehearsalHref = (course?: string) => routeHref("yardage", { view: "rehearsal", ...(course ? { course } : {}) });

export function RehearsalEntry({ courseId }: { courseId?: string }) {
  return <div className={courseId ? "page-content rehearsal-entry rehearsal-entry--course" : "page-content rehearsal-entry"}>
    <a className="button button--secondary" href={rehearsalHref(courseId)}>Course Rehearsal</a>
  </div>;
}

export function RehearsalPage({ courseId, rounds, loadVerifiedScorecard }: {
  courseId?: string; rounds: readonly Round[] | undefined;
  loadVerifiedScorecard?: (course: CatalogCourse) => Promise<RehearsalScorecard | undefined>;
}) {
  const courses = useCourses();
  const sessions = usePracticeSessions();
  const activeFocus = useFocusState();
  const [catalog, setCatalog] = useState<CatalogCourse[]>();
  const [course, setCourse] = useState(() => courseId ? `catalog:${courseId}` : "");
  const [pack, setPack] = useState<CoursePack>();
  const [packPending, setPackPending] = useState(false);
  const [verified, setVerified] = useState<{ id: string; scorecard?: RehearsalScorecard }>();
  const [time, setTime] = useState(30);
  const [teeId, setTeeId] = useState("");
  const [club, setClub] = useState("");
  const [focusChoice, setFocusChoice] = useState<RehearsalFocus>();
  const [preview, setPreview] = useState<number | null>(null);
  const [running, setRunning] = useState<PracticeSession | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const publicCourse = catalog?.find(({ id }) => course === `catalog:${id}`);
  const localCourse = courses?.find(({ id }) => course === `local:${id}`);
  const catalogId = publicCourse?.id;
  const courseName = publicCourse?.name ?? localCourse?.name;
  const focus = focusChoice ?? rehearsalFocus(activeFocus?.active?.goalId);
  const courseRounds = useMemo(() => rounds?.filter((round) => catalogId ? round.catalogCourseId === catalogId
    : localCourse ? round.courseId === localCourse.id : false) ?? [], [rounds, localCourse, catalogId]);
  const tees: RehearsalTee[] = localCourse?.tees.length ? localCourse.tees.map((tee) => ({ ...tee, source: "Saved Tee" }))
    : catalogTees(verified?.id === catalogId ? verified?.scorecard : undefined, courseRounds);
  const tee = tees.find(({ id }) => id === teeId);
  const clubs = useMemo(() => measuredClubs(sessions ?? []), [sessions]);
  const maps = pack?.id === catalogId ? pack?.holes ?? [] : [];
  const targets = courseTargets({ maps, tee, history: courseRounds, sessions: sessions ?? [], teeClub: club, focus, limit: Math.min(3, Math.floor(time / 5)) });
  const selected = targets.find(({ hole }) => hole === preview) ?? targets[0];
  const map = maps.find(({ number }) => selected.hole === number) ?? (selected.type === "Generic" ? maps[0] : undefined);
  const previewHole = map ? { number: map.number, par: map.par, yardage: map.length }
    : selected.hole === null ? null : { number: selected.hole, par: selected.par, yardage: selected.length };
  const home = catalogId && publicCourse?.mapped ? routeHref("yardage", { course: catalogId }) : routeHref("courses");
  const paused = !rounds || isTournamentRecording(rounds);

  useEffect(() => {
    let live = true;
    void getCatalog().then((list) => { if (live) setCatalog(list); }, () => { if (live) setCatalog([]); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (!catalogId || !publicCourse?.mapped) { setPackPending(false); return; }
    let live = true;
    setPackPending(true);
    void getCoursePack(catalogId).then(({ pack: loaded }) => { if (live) setPack(loaded); }, () => {}).finally(() => { if (live) setPackPending(false); });
    return () => { live = false; };
  }, [catalogId, publicCourse?.mapped]);

  useEffect(() => {
    if (!publicCourse || !loadVerifiedScorecard) return;
    let live = true;
    void loadVerifiedScorecard(publicCourse).then((scorecard) => {
      if (live) setVerified({ id: publicCourse.id, scorecard });
    }, () => { if (live) setVerified({ id: publicCourse.id }); });
    return () => { live = false; };
  }, [publicCourse, loadVerifiedScorecard]);

  async function begin(repeat?: PracticeRoutine) {
    if (busy || paused || !courseName || !sessions) return;
    setBusy(true);
    setError("");
    try {
      const routine = repeat ?? makeRehearsal({ courseId: catalogId, localCourseId: localCourse?.id, courseName, teeId: tee?.id, teeName: tee?.name,
        targets, minutes: time, now: new Date() });
      setRunning(await startPractice(routine, focuses[focus]));
    } catch { setError("Could Not Start Rehearsal. Try Again."); }
    finally { setBusy(false); }
  }

  const routine = running && sessionRoutine(running);
  if (routine && running && !paused) return <PracticeRunner key={running.id} session={running} routine={routine} sessions={sessions ?? []}
    onSessionChange={setRunning} onPause={() => { location.hash = routeHref("practice"); }}
    onDone={() => { location.hash = routeHref("practice", { session: running.id }); }} onRepeat={(snapshot) => void begin(snapshot)} />;

  const coursePicker = <label>Course<select name="course" aria-label="Course" value={course} onChange={(e) => { setCourse(e.target.value); setTeeId(""); setPreview(null); }}>
    <option value="">{catalog ? "Choose a Course" : "Loading Courses…"}</option>
    {(catalog ?? []).map(({ id, name }) => <option key={id} value={`catalog:${id}`}>{name}</option>)}
    {(courses ?? []).map(({ id, name }) => <option key={id} value={`local:${id}`}>{name} (Saved)</option>)}
  </select></label>;
  return <div className="page-content rehearsal">
    <a className="text-button rehearsal-back" href={home}>{catalogId && publicCourse?.mapped ? "Yardage Book" : "Courses"}</a>
    <header className="page-heading"><h1>Course Rehearsal</h1>{courseName && <p>{courseName}</p>}</header>
    {!rounds ? <p role="status">Loading Rehearsal…</p> : paused ? <p>Rehearsal is paused in Tournament Mode.</p> : <form className="rehearsal-layout" onSubmit={(event) => { event.preventDefault(); void begin(); }}>
      {courseName && previewHole && <figure className="rehearsal-art terrain-palette">
        <RecorderCourse hole={previewHole} map={map} />
        <figcaption>{map ? <a href={pack?.source}>Hole {map.number} Map Source</a> : "Illustrated hole"}</figcaption>
      </figure>}
      <div className="rehearsal-main">
        {!courseName && coursePicker}
        {courseName && <>
          {packPending || !sessions ? <p role="status">Finding Targets…</p> : selected.type === "Generic" ? <p>No usable hole distances for this setup. Start a generic range session.</p> : <>
            <ul className="rehearsal-targets" aria-label="Modeled Targets">
              {targets.map((target) => <li key={target.hole}>
                <button type="button" aria-pressed={selected === target} onClick={() => setPreview(target.hole)}>
                  <span>Hole {target.hole}<small>{target.type}</small></span><strong>{target.yards} yd</strong>
                </button>
              </li>)}
            </ul>
            <p><strong>Modeled Target.</strong> {selected.source}: {selected.length} yd.{selected.assumedTeeClub ? ` Assumes ${selected.assumedTeeClub} at ${selected.recordedCarry} yd carry (${selected.carrySamples} recorded).` : ""}</p>
            {selected.recordId && <p><a href={routeHref("history", { round: selected.recordId })}>Recorded History</a>: {selected.misses} {selected.misses === 1 ? "miss" : "misses"} in {selected.opportunities} observed {selected.opportunities === 1 ? "outcome" : "outcomes"}.</p>}
            {!tee && tees.length === 0 && <p>No verified tee distances available.</p>}
          </>}
          <details className="rehearsal-settings">
            <summary>{time} min · {focuses[focus]}{tee ? ` · ${tee.name}` : ""}</summary>
            {coursePicker}
            <div className="rehearsal-fields">
            <label>Range Time<select name="rangeTime" aria-label="Range Time" value={time} onChange={(e) => setTime(Number(e.target.value))}>
              {PRACTICE_TIMES.map((minutes) => <option key={minutes} value={minutes}>{minutes} min</option>)}
            </select></label>
            <label>Focus<select name="focus" aria-label="Focus" value={focus} onChange={(e) => { setFocusChoice(e.target.value as RehearsalFocus); setPreview(null); }}>
              {Object.entries(focuses).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
            </select></label>
          </div>
          {(tees.length > 0 || clubs.length > 0) && <div className="rehearsal-fields">
            {tees.length > 0 && <label>Tee<select name="tee" aria-label="Tee" value={teeId} onChange={(e) => { setTeeId(e.target.value); setPreview(null); }}>
              <option value="">No Tee Selected</option>
              {tees.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select></label>}
            {clubs.length > 0 && <label>Tee Club<select name="teeClub" aria-label="Tee Club" value={club} onChange={(e) => { setClub(e.target.value); setPreview(null); }}>
              <option value="">None</option>
              {clubs.map(({ club }) => <option key={club} value={club!}>{club}</option>)}
            </select></label>}
          </div>}
          </details>
        </>}
      </div>
      {courseName && <div className="rehearsal-start">
        <button type="submit" className="button button--primary" disabled={busy || packPending || !sessions}>Start Rehearsal</button>
        {error && <p role="alert" className="form-error">{error}</p>}
      </div>}
    </form>}
  </div>;
}
