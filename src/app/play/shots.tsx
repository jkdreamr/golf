import { useState, type FormEvent } from "react";
import type { HoleRecord, RecordedShot } from "../../domain/types";
import { Button } from "../ui/primitives";

const emptyShot = (): RecordedShot => ({
  id: crypto.randomUUID(), club: "", type: "", startYards: null, finishYards: null, startLie: "", finishLie: "", penalties: null, note: ""
});

function validShots(shots: HoleRecord["shots"]): RecordedShot[] {
  if (!Array.isArray(shots)) return [];
  return shots.filter((shot): shot is RecordedShot =>
    typeof shot === "object" && shot !== null && typeof shot.id === "string");
}

export function shotMismatches(hole: Pick<HoleRecord, "score" | "putts" | "penalties" | "shots">): string[] {
  const shots = validShots(hole.shots);
  if (!shots.length) return [];
  const penalties = shots.reduce((sum, shot) => sum + (shot.penalties ?? 0), 0);
  const putts = shots.filter((shot) => shot.type === "Putt").length;
  const allTypes = shots.every((shot) => shot.type !== "");
  const allPenalties = shots.every((shot) => shot.penalties !== null);
  const mismatch = (label: string, total: number | null, logged: number, exact: boolean) =>
    total !== null && (logged > total || exact && logged !== total)
      ? `${label}: hole ${total}, shots ${exact ? "" : "at least "}${logged}.`
      : null;
  return [
    mismatch("Strokes", hole.score, shots.length + penalties, allPenalties),
    mismatch("Putts", hole.putts, putts, allTypes),
    mismatch("Penalties", hole.penalties, penalties, allPenalties)
  ].filter((message): message is string => message !== null);
}

export function ShotWarnings({ hole }: { hole: HoleRecord }) {
  const mismatches = shotMismatches(hole);
  return mismatches.length > 0 && <div className="shot-warnings" role="status">
    <strong>Hole and shot totals differ</strong>
    <ul>{mismatches.map((message) => <li key={message}>{message}</li>)}</ul>
  </div>;
}

export function ShotEditor({ hole, tournament, onChange }: { hole: HoleRecord; tournament: boolean; onChange: (shots: RecordedShot[]) => void }) {
  const shots = validShots(hole.shots);
  const [editor, setEditor] = useState<{ shot: RecordedShot; index: number; existing: boolean }>();
  function move(index: number, offset: number) {
    const next = shots.slice();
    const [shot] = next.splice(index, 1);
    next.splice(index + offset, 0, shot);
    onChange(next);
  }
  if (editor) {
    const { shot, index, existing } = editor;
    function update<K extends keyof RecordedShot>(key: K, value: RecordedShot[K]) {
      setEditor((current) => current && { ...current, shot: { ...current.shot, [key]: value } });
    }
    function submit(event: FormEvent<HTMLFormElement>) {
      event.preventDefault();
      const next = shots.slice();
      next.splice(index, existing ? 1 : 0, shot);
      onChange(next);
      setEditor(undefined);
    }
    return <form className="form-stack" onSubmit={submit} onInvalidCapture={(event) => {
      const more = (event.target as HTMLElement).closest("details");
      if (more) more.open = true;
    }}>
      <h3>{existing ? "Edit" : "Add"} shot {index + 1}</h3>
      <label className="field"><span>Club</span><input name="club" value={shot.club} maxLength={40} onChange={(event) => update("club", event.target.value)} /></label>
      <label className="field"><span>Result</span><input name="finishLie" value={shot.finishLie} maxLength={40} placeholder="e.g. Fairway or holed" onChange={(event) => update("finishLie", event.target.value)} /></label>
      <details className="shot-details">
        <summary>More</summary>
        <div className="form-stack">
      <label className="field"><span>Shot type</span><select name="type" value={shot.type} onChange={(event) => update("type", event.target.value)}>
        <option value="">Not entered</option>
        {["Tee shot", "Approach", "Chip", "Pitch", "Putt", "Recovery", "Other"].map((type) => <option key={type}>{type}</option>)}
      </select></label>
      <div className="shot-fields">
        {(["start", "finish"] as const).map((end) => <div className="form-stack" key={end}>
          <label className="field"><span>{end === "start" ? "Start" : "Finish"} distance to hole (yd)</span>
            <input name={`${end}Yards`} type="number" min="0" step="any" inputMode="decimal" value={shot[`${end}Yards`] ?? ""} onChange={(event) => update(`${end}Yards`, event.target.value ? event.target.valueAsNumber : null)} />
          </label>
          {end === "start" && <label className="field"><span>Start lie</span><input name="startLie" value={shot.startLie} maxLength={40} onChange={(event) => update("startLie", event.target.value)} /></label>}
        </div>)}
      </div>
      <label className="field"><span>Penalty strokes</span><input name="penalties" type="number" min="0" max="99" inputMode="numeric" value={shot.penalties ?? ""} onChange={(event) => update("penalties", event.target.value ? event.target.valueAsNumber : null)} /></label>
      <label className="field"><span>Shot note</span><textarea name="note" rows={2} maxLength={180} value={shot.note} onChange={(event) => update("note", event.target.value)} /></label>
        </div>
      </details>
      <Button type="submit">Save shot</Button>
      <Button tone="quiet" onClick={() => setEditor(undefined)}>Cancel</Button>
    </form>;
  }
  return <div className="form-stack">
    {!tournament && <ShotWarnings hole={hole} />}
    {shots.length > 0 && <ol className="shot-list">
      {shots.map((shot, index) => <li key={shot.id}>
        <button type="button" className="pin-row" onClick={() => setEditor({ shot, index, existing: true })}>
          Shot {index + 1}{shot.club || shot.type ? ` · ${shot.club || shot.type}` : ""} <span>Edit</span>
        </button>
        <div className="shot-actions">
          <Button tone="quiet" disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Move shot ${index + 1} up`}>Up</Button>
          <Button tone="quiet" disabled={index === shots.length - 1} onClick={() => move(index, 1)} aria-label={`Move shot ${index + 1} down`}>Down</Button>
          <Button tone="quiet" onClick={() => setEditor({ shot: emptyShot(), index, existing: false })} aria-label={`Insert before shot ${index + 1}`}>Insert</Button>
          <Button tone="quiet" onClick={() => onChange(shots.filter((_, position) => position !== index))} aria-label={`Delete shot ${index + 1}`}>Delete</Button>
        </div>
      </li>)}
    </ol>}
    <Button onClick={() => setEditor({ shot: emptyShot(), index: shots.length, existing: false })}>Add shot</Button>
  </div>;
}
