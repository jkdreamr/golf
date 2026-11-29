import { useId, useRef, useState, type FormEvent } from "react";
import type { Round, RoundClassification } from "../../domain/types";
import { createAggregateRound } from "../../data/rounds";
import { Dialog, InlineNotice } from "../common";
import { Button } from "../ui/primitives";

type AggregateField = "course" | "date" | "strokes" | "putts" | "par" | "penalties";

export function AggregateEntry({ onClose, onSaved, recentCourse, playedOn }: {
  onClose: () => void; onSaved: (round: Round) => void; recentCourse?: string; playedOn: string;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ field?: AggregateField; message: string } | null>(null);
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const errorId = useId();
  const busy = useRef(false);

  function fail(formEl: HTMLFormElement, field: AggregateField, message: string) {
    setError({ field, message });
    if (field === "date" || field === "par" || field === "penalties") {
      if (detailsRef.current) detailsRef.current.open = true;
    }
    const control = formEl.elements.namedItem(field);
    if (control instanceof HTMLElement) control.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    const number = (name: string) => form.get(name) === "" ? null : Number(form.get(name));
    const courseName = String(form.get("course")).trim();
    const dateValue = String(form.get("date"));
    const startedAt = new Date(`${dateValue}T12:00:00`).toISOString();
    const holeCount = Number(form.get("holes")) as 9 | 18;
    const strokes = Number(form.get("strokes"));
    const putts = number("putts");
    const penalties = number("penalties");
    const par = number("par");

    if (!courseName) return fail(formEl, "course", "Enter a course name.");
    if (!Number.isFinite(Date.parse(startedAt))) return fail(formEl, "date", "Enter a valid date.");
    if (!Number.isInteger(strokes) || strokes < holeCount) return fail(formEl, "strokes", `Total strokes must be at least ${holeCount}.`);
    if (putts !== null && (!Number.isInteger(putts) || putts < 0 || putts > strokes)) return fail(formEl, "putts", `Total putts must be between 0 and ${strokes}.`);
    if (penalties !== null && (!Number.isInteger(penalties) || penalties < 0 || penalties > strokes)) return fail(formEl, "penalties", `Total penalties must be between 0 and ${strokes}.`);
    if ((putts ?? 0) + (penalties ?? 0) > strokes) return fail(formEl, putts !== null ? "putts" : "penalties", "Putts and penalties cannot exceed total strokes.");
    if (par !== null && (!Number.isInteger(par) || par < 1)) return fail(formEl, "par", "Total par must be at least 1.");

    busy.current = true;
    setSaving(true);
    setError(null);
    try {
      onSaved(await createAggregateRound({
        courseName, startedAt, holeCount, strokes, putts, penalties, par,
        classification: form.get("classification") as RoundClassification
      }));
    } catch (cause) {
      setError({ message: cause instanceof Error ? cause.message : "Could not save the round. Try again." });
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  const invalid = (field: AggregateField) => error?.field === field ? { "aria-invalid": true as const, "aria-describedby": errorId } : {};

  return <Dialog title="Log round totals" onClose={onClose}>
    <form className="form-stack" onSubmit={(event) => void submit(event)}>
      {error && <div id={errorId}><InlineNotice tone="warning">{error.message}</InlineNotice></div>}
      <label className="field"><span>Course name</span><input name="course" required maxLength={80} defaultValue={recentCourse} autoComplete="off" {...invalid("course")} /></label>
      <label className="field"><span>Holes played</span><select name="holes" defaultValue="18"><option value="18">18</option><option value="9">9</option></select></label>
      <div className="shot-fields">
        <label className="field"><span>Total strokes</span><input name="strokes" required type="number" min={9} inputMode="numeric" {...invalid("strokes")} /></label>
        <label className="field"><span>Total putts <small>optional</small></span><input name="putts" type="number" min={0} inputMode="numeric" {...invalid("putts")} /></label>
      </div>
      <details className="course-details" ref={detailsRef}>
        <summary>More round details</summary>
        <div className="form-stack">
          <label className="field"><span>Date played</span><input name="date" type="date" defaultValue={playedOn} required {...invalid("date")} /></label>
          <label className="field"><span>Format</span><select name="classification"><option value="casual">Casual</option><option value="competitive">Competitive</option><option value="tournament">Tournament</option></select></label>
          <div className="shot-fields">
            <label className="field"><span>Total par</span><input name="par" type="number" min={1} inputMode="numeric" {...invalid("par")} /></label>
            <label className="field"><span>Total penalties</span><input name="penalties" type="number" min={0} inputMode="numeric" {...invalid("penalties")} /></label>
          </div>
        </div>
      </details>
      <Button type="submit" disabled={saving}>{saving ? "Saving…" : "Save round"}</Button>
    </form>
  </Dialog>;
}
