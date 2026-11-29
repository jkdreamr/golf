import { useState, type FormEvent } from "react";
import type { Facility, FocusRecommendation, PracticeContext } from "../../intelligence/goals";
import { Button } from "../ui/primitives";

const PLACES: Record<Facility, string> = { "putting-green": "Putting green", "short-game": "Short-game area", range: "Range", course: "On course" };

function stepLine({ next }: FocusRecommendation) {
  return next.facility === "course" ? "Next round" : `${next.minutes} min · ${PLACES[next.facility].toLowerCase()}`;
}

/** The single recommendation shown first: what, why, evidence and one next step. */
export function Recommendation({ recommendation, busy, onStart, onDismiss, onChoose, onPractice }: {
  recommendation: FocusRecommendation; busy: boolean;
  onStart: () => void; onDismiss: () => void; onChoose: () => void; onPractice: () => void;
}) {
  const { what, why, evidence, next } = recommendation;
  return <section className="focus-recommendation" aria-labelledby="focus-recommendation-title">
    <h2 id="focus-recommendation-title">{what}</h2>
    <p className="focus-why">{why}</p>
    <ul className="focus-evidence-lines" aria-label="Evidence">
      {evidence.map((line) => <li key={line}>{line}</li>)}
    </ul>
    <div className="focus-next-row focus-recommendation-next">
      <div><strong>{next.title}</strong><p className="focus-secondary">{next.detail}</p></div>
      <button type="button" className="text-button focus-step-time" onClick={onPractice} aria-label={`Practice time: ${stepLine(recommendation)}. Change`}>{stepLine(recommendation)}</button>
    </div>
    <div className="focus-recommendation-actions">
      <Button disabled={busy} onClick={onStart}>Start focus</Button>
      <Button tone="quiet" disabled={busy} onClick={onDismiss}>Not now</Button>
      <Button tone="quiet" disabled={busy} onClick={onChoose}>Choose another</Button>
    </div>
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
      {(Object.keys(PLACES) as Facility[]).filter((f) => f !== "course").map((facility) => <label key={facility} className="focus-place">
        <input type="checkbox" checked={facilities.includes(facility)} onChange={() => toggle(facility)} />{PLACES[facility]}
      </label>)}
    </fieldset>
    <Button type="submit" disabled={busy}>Save</Button>
  </form>;
}
