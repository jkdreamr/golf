import { useState, type FormEvent } from "react";
import { FACILITY_LABEL, type Facility, type FocusRecommendation, type PracticeContext } from "../../intelligence/goals";
import { Button } from "../ui/primitives";
import { reading, readingUnit } from "./readings";

function stepLine({ next }: FocusRecommendation) {
  const place = FACILITY_LABEL[next.facility].toLowerCase();
  return !next.available ? `Needs: ${place}` : next.facility === "course" ? "Next round" : `${next.minutes} min · ${place}`;
}

/** The single recommendation shown first: what, why, evidence and one next step. */
export function Recommendation({ recommendation, busy, onStart, onDismiss, onChoose, onPractice }: {
  recommendation: FocusRecommendation; busy: boolean;
  onStart: () => void; onDismiss: () => void; onChoose: () => void; onPractice: () => void;
}) {
  const { what, why, evidence, next, goal } = recommendation;
  const { value, unit } = goal.recent;
  return <section className="focus-recommendation" aria-labelledby="focus-recommendation-title">
    <h2 id="focus-recommendation-title" tabIndex={-1}>{what}</h2>
    {value !== null && <p className="focus-hero-reading">
      <strong>{reading(value, unit, false)}</strong>{unit !== "proportion" && <span>{readingUnit(unit)}</span>}
    </p>}
    <p className="focus-why">{why}</p>
    <div className="focus-recommendation-actions">
      <Button disabled={busy} onClick={onStart}>Start focus</Button>
    </div>
    <details className="focus-hero-evidence">
      <summary>Evidence and options</summary>
      <ul className="focus-evidence-lines" aria-label="Evidence">
        {evidence.map((line) => <li key={line}>{line}</li>)}
      </ul>
      <div className="focus-next-row focus-recommendation-next">
        <div><strong>{next.title}</strong><p className="focus-secondary">{next.detail}</p><p className="focus-secondary">{stepLine(recommendation)}</p></div>
        <button type="button" className="text-button focus-step-time" onClick={onPractice}>Edit practice</button>
      </div>
      <div className="focus-recommendation-actions">
        <Button tone="quiet" disabled={busy} onClick={onDismiss}>Not now</Button>
        <Button tone="quiet" disabled={busy} onClick={onChoose}>Choose another</Button>
      </div>
    </details>
  </section>;
}

export function OwnFocusForm({ busy, onSubmit }: { busy: boolean; onSubmit: (title: string, note: string) => void }) {
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (title.trim()) onSubmit(title, note);
  }
  return <form className="focus-target-form" onSubmit={submit}>
    <label className="field"><span>Your focus</span>
      <input type="text" maxLength={80} required value={title} placeholder="Commit to every putt" onChange={(event) => setTitle(event.target.value)} />
    </label>
    <label className="field"><span>Note <small className="focus-secondary">(optional)</small></span>
      <textarea rows={2} maxLength={280} value={note} onChange={(event) => setNote(event.target.value)} />
    </label>
    <Button type="submit" disabled={busy || !title.trim()}>Set focus</Button>
  </form>;
}

const MINUTES = [15, 30, 60] as const;

export function PracticeContextForm({ value, busy, onSubmit }: { value: PracticeContext; busy: boolean; onSubmit: (value: PracticeContext) => void }) {
  const [minutes, setMinutes] = useState(value.minutes);
  const [facilities, setFacilities] = useState(value.facilities);
  const toggle = (facility: Facility) => setFacilities((current) => current.includes(facility) ? current.filter((f) => f !== facility) : [...current, facility]);
  return <form className="focus-target-form" onSubmit={(event) => { event.preventDefault(); onSubmit({ minutes, facilities }); }}>
    <div className="field"><span id="focus-minutes">Time</span>
      <div className="segmented-control" role="group" aria-labelledby="focus-minutes">
        {MINUTES.map((option) => <button type="button" key={option} className="segment" aria-pressed={minutes === option} onClick={() => setMinutes(option)}>{option} min</button>)}
      </div>
    </div>
    <fieldset className="focus-places"><legend>Places</legend>
      {(Object.keys(FACILITY_LABEL) as Facility[]).filter((f) => f !== "course").map((facility) => <label key={facility} className="focus-place">
        <input type="checkbox" checked={facilities.includes(facility)} onChange={() => toggle(facility)} />{FACILITY_LABEL[facility]}
      </label>)}
    </fieldset>
    <Button type="submit" disabled={busy}>Save</Button>
  </form>;
}
