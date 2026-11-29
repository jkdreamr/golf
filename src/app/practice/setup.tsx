import { useState } from "react";
import type { PracticeRoutine, PracticeSession } from "../../domain/types";
import { readPracticeSetup, savePracticeSetup, type PracticeSetup } from "../../data/practice";
import { benchmarkConditions, benchmarkKinds, buildBenchmark, compilePractice, FACILITIES, PRACTICE_TIMES, type Facility, type PracticeInput } from "../../practice/compiler";
import { BAG, describeConfig, drillTitle, PROTOCOLS, readConfig } from "../../practice/protocols";
import { routeHref } from "../shell/router";
import { Sheet } from "../ui/sheet";
import { Segmented } from "../ui/primitives";
import { RoutineEditor } from "./editor";
import "./setup.css";

export function TrainingPlan({ routine }: { routine: PracticeRoutine }) {
  return <ol className="training-plan">
    {routine.drills.map((drill) => {
      const config = readConfig(drill);
      return <li key={drill.id}>
        <strong>{drillTitle(drill)}</strong>
        {drill.settings.plannedMinutes ? <span>~{drill.settings.plannedMinutes} min</span> : null}
        <small>{describeConfig(config)}. {PROTOCOLS[drill.kind].success(config)}.</small>
      </li>;
    })}
  </ol>;
}

export function PracticePlanner({ filters, sessions, goal, hasActiveGoal, needs, onStart }: {
  filters: Parameters<typeof readPracticeSetup>[0];
  sessions: readonly PracticeSession[];
  goal?: PracticeInput["goal"];
  hasActiveGoal: boolean;
  needs?: PracticeInput["needs"];
  onStart: (routine: PracticeRoutine, focus: string | null) => Promise<void>;
}) {
  const [setup, setSetup] = useState(() => readPracticeSetup(filters));
  const [now] = useState(() => new Date());
  const [draft, setDraft] = useState<PracticeRoutine | null>(null);
  const [panel, setPanel] = useState<"edit" | "benchmark" | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const planned = draft ?? compilePractice({ ...setup, sessions, goal, needs, now });
  const drillMinutes = planned.drills.reduce((sum, drill) => sum + (Number(drill.settings.plannedMinutes) || 0), 0);

  function change(patch: Partial<PracticeSetup>) {
    const next = { ...setup, ...patch };
    setSetup(next);
    setDraft(null);
    setError("");
    void savePracticeSetup(next).catch(() => setError("Could Not Remember These Settings."));
  }

  async function begin(routine: PracticeRoutine) {
    setSaving(true);
    setError("");
    try {
      await onStart(routine, routine.category === "Focus" ? goal?.title ?? null : null);
    } catch {
      setError("Could Not Start Practice. Try Again.");
    } finally {
      setSaving(false);
    }
  }

  return <section className="training-setup" aria-label="Recommended practice">
    <form onSubmit={(event) => { event.preventDefault(); void begin(planned); }}>
      <div className="training-fields training-options">
        <div className="training-time">
          <span>Time <small>(min)</small></span>
          <Segmented label="Practice time in minutes" options={PRACTICE_TIMES.map((minutes) => ({ id: String(minutes), label: String(minutes) }))}
            value={String(setup.minutes)} onChange={(minutes) => change({ minutes: Number(minutes) })} />
        </div>
        <label className="training-facility"><span>Facility</span>
          <select name="practiceFacility" value={setup.facility} onChange={(event) => change({ facility: event.target.value as Facility })}>
            {Object.entries(FACILITIES).map(([facility, label]) => <option key={facility} value={facility}>{label}</option>)}
          </select>
        </label>
      </div>
      <div className="training-session">
        <h2>{planned.name}</h2>
        {drillMinutes > 0 && drillMinutes !== setup.minutes && <p className="training-budget">{drillMinutes} of {setup.minutes} min in drills</p>}
        <ol className="training-timeline" aria-label="Session timeline">
          {planned.drills.map((drill) => <li key={drill.id} style={{ flexGrow: Number(drill.settings.plannedMinutes) || 1 }}>
            <span>{drillTitle(drill)}</span>
            {drill.settings.plannedMinutes ? <strong>{drill.settings.plannedMinutes}<small> min</small></strong> : null}
          </li>)}
        </ol>
      </div>
      <button type="submit" disabled={saving} className="button button--primary">Start practice</button>
      <details>
        <summary>Session settings</summary>
        <TrainingPlan routine={planned} />
        <button type="button" className="text-button" onClick={() => setPanel("edit")}>Edit Plan</button>
        {(setup.facility === "range" || setup.facility === "full") && <>
          <label className="training-check"><input type="checkbox" name="measureCarry" checked={setup.measureCarry} onChange={(e) => change({ measureCarry: e.target.checked })} /> I Can Measure Carry</label>
          {setup.measureCarry && <ClubChecks clubs={setup.clubs} onChange={(clubs) => change({ clubs })} />}
        </>}
      </details>
    </form>
    <div className="training-links">
      <button type="button" className="text-button" onClick={() => setPanel("benchmark")}>Benchmarks</button>
      <a className="text-button" href={routeHref("yardage", { view: "rehearsal" })}>Course Rehearsal</a>
      <a className="text-button" href={routeHref("practice", { view: "focus" })}>{hasActiveGoal ? "Practice Goal" : "Set Goal"}</a>
    </div>
    {panel !== "benchmark" && error && <p role="alert" className="form-error">{error}</p>}
    {panel === "edit" && <RoutineEditor draft routine={planned} onClose={() => setPanel(null)} onSaved={(routine) => { setDraft(routine); setPanel(null); }} />}
    {panel === "benchmark" && <BenchmarkSetup clubs={setup.clubs} saving={saving} error={error} onStart={(r) => void begin(r)} onClose={() => setPanel(null)} />}
  </section>;
}

function ClubChecks({ clubs, onChange }: { clubs: string[]; onChange: (next: string[]) => void }) {
  return <fieldset className="training-clubs">
    <legend>Clubs Available</legend>
    {BAG.map((club) => <label key={club} className="training-check"><input type="checkbox" name="club" value={club}
      checked={clubs.includes(club)} onChange={(e) => onChange(BAG.filter((item) => item === club ? e.target.checked : clubs.includes(item)))} /> {club}</label>)}
  </fieldset>;
}

function BenchmarkSetup({ clubs: remembered, saving, error, onStart, onClose }: {
  clubs: string[]; saving: boolean; error: string; onStart: (routine: PracticeRoutine) => void; onClose: () => void;
}) {
  const [kind, setKind] = useState<(typeof benchmarkKinds)[number]>("putting-ladder");
  const [surface, setSurface] = useState("");
  const [clubs, setClubs] = useState(remembered);
  const [name, setName] = useState("");
  const [now] = useState(() => new Date());
  const surfaces = benchmarkConditions[kind];
  const condition = surfaces.includes(surface) ? surface : surfaces[0];
  const benchmark = buildBenchmark(kind, condition, now, clubs, name);
  return <Sheet title="Benchmarks" className="pin-sheet ps-sheet training-benchmark-sheet" onClose={onClose}>
    <form className="training-benchmark" onSubmit={(e) => { e.preventDefault(); if (benchmark) onStart(benchmark); }}>
      <div className="training-fields">
        <label>Protocol<select name="protocol" aria-label="Protocol" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
          {benchmarkKinds.map((key) => <option key={key} value={key}>{PROTOCOLS[key].label}</option>)}
        </select></label>
        <label>Surface<select name="surface" aria-label="Surface" value={condition} onChange={(e) => setSurface(e.target.value)}>
          {surfaces.map((item) => <option key={item}>{item}</option>)}
        </select></label>
      </div>
      <label>Setup Name<input name="setupName" autoComplete="off" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} required /></label>
      <p>Use the same venue, ball, and measuring method on repeats.</p>
      {(kind === "wedge-matrix" || kind === "club-gapping") && <><p>Requires a way to measure carry.</p><ClubChecks clubs={clubs} onChange={setClubs} /></>}
      {benchmark && <TrainingPlan routine={benchmark} />}
      {error && <p role="alert" className="form-error">{error}</p>}
      <button type="submit" className="button button--primary" disabled={saving || !benchmark}>Start Benchmark</button>
    </form>
  </Sheet>;
}
