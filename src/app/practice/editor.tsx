import { useState, type FormEvent } from "react";
import type { DrillKind, PracticeDrill, PracticeRoutine } from "../../domain/types";
import { db } from "../../data/database";
import { createRoutine } from "../../data/practice";
import { withPracticeEstimate } from "../../practice/compiler";
import { BAG, defaultDrill, describeConfig, drillTitle, LIES, PROTOCOLS, readConfig, writeConfig, type DrillConfig } from "../../practice/protocols";
import { Icon } from "../common";
import { Sheet } from "../ui/sheet";
import { Stepper } from "./drills";

const KINDS: DrillKind[] = ["putting-ladder", "lag-putting", "up-and-down", "wedge-matrix", "approach-random", "club-gapping", "custom"];
const SWING_CHOICES = ["Quarter", "Half", "Three-quarter", "Full"];
const LIE_CHOICES = [...LIES, "Fairway", "Tight lie"];

function categoryFor(drills: PracticeDrill[]): string {
  const kinds = new Set(drills.map((drill) => drill.kind));
  if (kinds.size > 1) return "Mixed";
  const kind = drills[0]?.kind;
  return kind === "putting-ladder" || kind === "lag-putting" ? "Putting" : kind === "up-and-down" ? "Short game" : kind === "wedge-matrix" ? "Wedges" : kind === "approach-random" ? "Approach" : kind === "club-gapping" ? "Bag" : "Custom";
}

export function RoutineEditor({ routine, draft = false, onClose, onSaved }: { routine?: PracticeRoutine; draft?: boolean; onClose: () => void; onSaved: (routine: PracticeRoutine) => void }) {
  const copy = !routine || routine.isSystem;
  const [name, setName] = useState(routine ? routine.isSystem ? `My ${routine.name.toLowerCase()}` : routine.name : "");
  const [drills, setDrills] = useState<PracticeDrill[]>(() => routine ? structuredClone(routine.drills) : []);
  const [open, setOpen] = useState<string | "add" | null>(routine ? null : "add");
  const [error, setError] = useState("");
  const editing = drills.find((drill) => drill.id === open);

  function move(index: number, by: number) {
    setDrills((items) => { const next = [...items]; const [item] = next.splice(index, 1); next.splice(index + by, 0, item); return next; });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) { setError("Name the routine."); return; }
    if (!drills.length) { setError("Add at least one drill."); return; }
    const changes = { name: name.trim().slice(0, 60), category: categoryFor(drills), description: routine?.isSystem ? "" : routine?.description ?? "", drills: drills.map((drill) => ({ ...drill, name: drill.kind === "custom" ? drill.name : drillTitle(drill) })) };
    try {
      if (draft && routine) {
        onSaved({ ...routine, ...changes, category: routine.category,
          drills: changes.drills.map((drill) => withPracticeEstimate({ ...drill, settings: { ...drill.settings, compiled: true } })) });
      } else if (!copy && routine) {
        const updated = { ...routine, ...changes, updatedAt: new Date().toISOString() };
        await db.routines.put(updated);
        onSaved(updated);
      } else onSaved(await createRoutine(changes));
    } catch { setError("The routine could not be saved. Try again."); }
  }

  if (open === "add") return <Sheet title="Add a drill" className="pin-sheet ps-sheet" onClose={() => drills.length ? setOpen(null) : onClose()}>
    <div className="pin-group">{KINDS.map((kind) => <button type="button" key={kind} className="pin-row" onClick={() => {
      const drill = defaultDrill(kind);
      setDrills((items) => [...items, drill]);
      setOpen(null);
    }}><span className="pin-row__copy"><strong>{PROTOCOLS[kind].label}</strong></span><Icon name="plus" size={18} /></button>)}</div>
  </Sheet>;

  if (editing) return <Sheet title={drillTitle(editing)} className="pin-sheet ps-sheet" onClose={() => setOpen(null)}>
    <DrillSettings drill={editing} onChange={(drill) => setDrills((items) => items.map((item) => item.id === drill.id ? drill : item))} />
    <div className="ps-settings__order">
      <span>
        <button type="button" className="text-button" disabled={drills.indexOf(editing) === 0} onClick={() => move(drills.indexOf(editing), -1)}>Move earlier</button>
        <button type="button" className="text-button" disabled={drills.indexOf(editing) === drills.length - 1} onClick={() => move(drills.indexOf(editing), 1)}>Move later</button>
      </span>
      <button type="button" className="text-button ps-danger" onClick={() => { setDrills((items) => items.filter((item) => item.id !== editing.id)); setOpen(null); }}>Remove drill</button>
    </div>
    <button type="button" className="button button--primary ps-wide" onClick={() => setOpen(null)}>Done</button>
  </Sheet>;

  return <Sheet title={draft ? "Edit Plan" : copy ? "New routine" : "Edit routine"} className="pin-sheet ps-sheet" onClose={onClose}>
    <form className="ps-editor" onSubmit={(event) => void submit(event)}>
      <label className="field"><span>Name</span><input name="routineName" value={name} maxLength={60} autoComplete="off" onChange={(event) => setName(event.target.value)} /></label>
      <div className="ps-editor__drills">
        <h3>Drills</h3>
        {drills.length > 0 && <ol className="pin-group">{drills.map((drill, index) => <li key={drill.id} className="ps-editor__drill">
          <button type="button" className="pin-row" onClick={() => setOpen(drill.id)}>
            <span className="pin-row__copy"><strong>{index + 1}. {drillTitle(drill)}</strong><small>{describeConfig(readConfig(drill))}</small></span><Icon name="chevron" size={16} />
          </button>
        </li>)}</ol>}
        <button type="button" className="button button--quiet ps-wide" onClick={() => setOpen("add")}><Icon name="plus" size={18} />Add drill</button>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="dialog__actions ps-editor__actions"><button type="button" className="button button--quiet" onClick={onClose}>Cancel</button><button type="submit" className="button button--primary">{draft ? "Use Plan" : "Save routine"}</button></div>
    </form>
  </Sheet>;
}

function Choices({ label, options, selected, onChange }: { label: string; options: readonly string[]; selected: string[]; onChange: (values: string[]) => void }) {
  return <details className="pin-group">
    <summary className="pin-row">{label}<Icon name="chevron" size={16} /></summary>
    {options.map((option) => <label key={option} className="pin-row">{option}
      <input type="checkbox" checked={selected.includes(option)} disabled={selected.length === 1 && selected.includes(option)}
        onChange={(event) => onChange(event.target.checked ? options.filter((item) => item === option || selected.includes(item)) : selected.filter((item) => item !== option))} />
    </label>)}
  </details>;
}

function Distances({ label, values, unit, onChange }: { label: string; values: number[]; unit: string; onChange: (values: number[]) => void }) {
  const [draft, setDraft] = useState("");
  const add = () => {
    const n = Math.round(Number(draft));
    if (n > 0 && n <= 300 && !values.includes(n)) onChange([...values, n].sort((a, b) => a - b));
    setDraft("");
  };
  return <fieldset className="ps-options"><legend>{label}</legend><div className="pin-group">
    {values.map((value) => <button key={value} type="button" className="pin-row" aria-label={`Remove ${value} ${unit}`} disabled={values.length === 1}
      onClick={() => onChange(values.filter((item) => item !== value))}>{value} {unit} <Icon name="close" size={14} /></button>)}
    <div className="pin-row ps-add"><input aria-label={`Add distance in ${unit}`} inputMode="numeric" type="number" min={1} max={300} value={draft} placeholder="Add"
      onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); add(); } }} />
      <button type="button" className="icon-button" aria-label="Add distance" disabled={!draft} onClick={add}><Icon name="plus" size={18} /></button></div>
  </div></fieldset>;
}

export function DrillSettings({ drill, onChange }: { drill: PracticeDrill; onChange: (drill: PracticeDrill) => void }) {
  const config = readConfig(drill);
  const update = (next: DrillConfig) => onChange({ ...drill, ...writeConfig(next) });
  return <div className="ps-settings">
    {config.kind === "putting-ladder" && <>
      <Distances label="Distances" unit="ft" values={config.distances} onChange={(distances) => update({ ...config, distances })} />
      <Stepper label="Putts per distance" value={config.reps} min={1} max={20} onChange={(reps) => update({ ...config, reps, goal: Math.min(config.goal, reps) })} />
      <Stepper label="Goal per distance" value={config.goal} min={1} max={config.reps} onChange={(goal) => update({ ...config, goal })} />
    </>}
    {config.kind === "lag-putting" && <>
      <Distances label="Distances" unit="ft" values={config.distances} onChange={(distances) => update({ ...config, distances })} />
      <Stepper label="Putts per distance" value={config.reps} min={1} max={20} onChange={(reps) => update({ ...config, reps })} />
      <Stepper label="Circle radius" unit="ft" value={config.radius} min={1} max={10} onChange={(radius) => update({ ...config, radius })} />
    </>}
    {config.kind === "up-and-down" && <>
      <Stepper label="Attempts" value={config.attempts} min={1} max={50} onChange={(attempts) => update({ ...config, attempts, goal: Math.min(config.goal, attempts) })} />
      <Stepper label="Goal" value={config.goal} min={1} max={config.attempts} onChange={(goal) => update({ ...config, goal })} />
      <Choices label="Lies" options={LIE_CHOICES} selected={config.lies} onChange={(lies) => update({ ...config, lies })} />
    </>}
    {config.kind === "wedge-matrix" && <>
      <Choices label="Clubs" options={BAG} selected={config.clubs} onChange={(clubs) => update({ ...config, clubs })} />
      <Choices label="Swing lengths" options={[...new Set([...SWING_CHOICES, ...config.swings])]} selected={config.swings} onChange={(swings) => update({ ...config, swings })} />
      <Stepper label="Shots per cell" value={config.reps} min={1} max={10} onChange={(reps) => update({ ...config, reps })} />
    </>}
    {config.kind === "approach-random" && <>
      <Stepper label="Shortest target" unit="yd" value={config.min} min={10} max={config.max} step={5} onChange={(min) => update({ ...config, min })} />
      <Stepper label="Longest target" unit="yd" value={config.max} min={config.min} max={300} step={5} onChange={(max) => update({ ...config, max })} />
      <Stepper label="Round targets to" unit="yd" value={config.step} min={1} max={25} onChange={(step) => update({ ...config, step })} />
      <Stepper label="Shots" value={config.attempts} min={1} max={50} onChange={(attempts) => update({ ...config, attempts })} />
      <div className="segmented-control" role="group" aria-label="Success">
        <button type="button" className="segment" aria-pressed={config.criterion === "green"} onClick={() => update({ ...config, criterion: "green" })}>On the green</button>
        <button type="button" className="segment" aria-pressed={config.criterion === "radius"} onClick={() => update({ ...config, criterion: "radius" })}>Inside a radius</button>
      </div>
      {config.criterion === "radius" && <Stepper label="Radius" unit="ft" value={config.radius} min={3} max={100} onChange={(radius) => update({ ...config, radius })} />}
    </>}
    {config.kind === "club-gapping" && <>
      <Choices label="Clubs" options={BAG} selected={config.clubs} onChange={(clubs) => update({ ...config, clubs })} />
      <Stepper label="Shots per club" value={config.shots} min={1} max={10} onChange={(shots) => update({ ...config, shots })} />
    </>}
    {config.kind === "custom" && <>
      <label className="field"><span>Drill name</span><input value={drill.name} maxLength={40} autoComplete="off" onChange={(event) => onChange({ ...drill, name: event.target.value })} /></label>
      <Stepper label="Attempts" value={config.attempts} min={1} max={100} onChange={(attempts) => update({ ...config, attempts })} />
    </>}
  </div>;
}
