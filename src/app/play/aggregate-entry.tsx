import { useRef, useState, type FormEvent } from "react";
import type { Round, RoundClassification } from "../../domain/types";
import { createAggregateRound } from "../../data/rounds";
import { Dialog, InlineNotice } from "../common";
import { Button } from "../ui/primitives";

export function AggregateEntry({ onClose, onSaved, recentCourse, playedOn }: {
  onClose: () => void; onSaved: (round: Round) => void; recentCourse?: string; playedOn: string;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = new FormData(event.currentTarget);
    const number = (name: string) => form.get(name) === "" ? null : Number(form.get(name));
    busy.current = true;
    setSaving(true);
    setError("");
    try {
      onSaved(await createAggregateRound({
        courseName: String(form.get("course")),
        startedAt: new Date(`${form.get("date")}T12:00:00`).toISOString(),
        holeCount: Number(form.get("holes")) as 9 | 18,
        strokes: Number(form.get("strokes")),
        putts: number("putts"), penalties: number("penalties"), par: number("par"),
        classification: form.get("classification") as RoundClassification
      }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the round. Try again.");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  return <Dialog title="Log round totals" onClose={onClose}>
    <form className="form-stack" onSubmit={(event) => void submit(event)}>
      {error && <InlineNotice tone="warning">{error}</InlineNotice>}
      <label className="field"><span>Course name</span><input name="course" required maxLength={80} defaultValue={recentCourse} autoComplete="off" /></label>
      <label className="field"><span>Holes played</span><select name="holes" defaultValue="18"><option value="18">18</option><option value="9">9</option></select></label>
      <div className="shot-fields">
        <label className="field"><span>Total strokes</span><input name="strokes" required type="number" min={9} inputMode="numeric" /></label>
        <label className="field"><span>Total putts <small>optional</small></span><input name="putts" type="number" min={0} inputMode="numeric" /></label>
      </div>
      <details className="course-details">
        <summary>More round details</summary>
        <div className="form-stack">
          <label className="field"><span>Date played</span><input name="date" type="date" defaultValue={playedOn} required /></label>
          <label className="field"><span>Format</span><select name="classification"><option value="casual">Casual</option><option value="competitive">Competitive</option><option value="tournament">Tournament</option></select></label>
          <div className="shot-fields">
            <label className="field"><span>Total par</span><input name="par" type="number" min={1} inputMode="numeric" /></label>
            <label className="field"><span>Total penalties</span><input name="penalties" type="number" min={0} inputMode="numeric" /></label>
          </div>
        </div>
      </details>
      <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save round"}</Button>
    </form>
  </Dialog>;
}
