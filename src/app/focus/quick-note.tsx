import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Round } from "../../domain/types";
import { applyNoteDraft, type NoteDraft, useIntelligence } from "../../intelligence/ai";
import { directions, emptyHole, fairways, maxNoteLength, noteKinds, type HoleDraft } from "../../intelligence/ai/note";
import { Button } from "../ui/primitives";
import { Sheet } from "../ui/sheet";
import "./intelligence.css";

const titles = { note: "Note", lesson: "Lesson", equipment: "Equipment", "swing-thought": "Swing thought", goal: "Goal" };
type SpeechEvent = { results: ArrayLike<ArrayLike<{ transcript: string }>> };
interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: ((event: SpeechEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

function useDictation(append: (text: string) => void, onError: (message: string) => void) {
  const [listening, setListening] = useState(false);
  const current = useRef<Recognition | null>(null);
  const browser = window as Window & { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  const Recognizer = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  function toggle() {
    if (current.current) { current.current.stop(); return; }
    if (!Recognizer) return;
    const recording = new Recognizer();
    recording.lang = navigator.language;
    recording.interimResults = false;
    recording.onresult = (event) => append(Array.from(event.results, (result) => result[0].transcript).join(" "));
    recording.onerror = (event) => {
      if (event.error !== "aborted") onError("Dictation is unavailable. You can type your note.");
    };
    recording.onend = () => { current.current = null; setListening(false); };
    current.current = recording;
    try { recording.start(); setListening(true); }
    catch { current.current = null; onError("Dictation is unavailable. You can type your note."); }
  }
  useEffect(() => () => {
    const recording = current.current;
    if (!recording) return;
    recording.onend = recording.onresult = recording.onerror = null;
    recording.abort();
  }, []);
  return { listening, available: Boolean(Recognizer), toggle };
}

function HoleEditor({ stat, choices, onChange, onRemove }: {
  stat: HoleDraft; choices: number[]; onChange: (next: HoleDraft) => void; onRemove: () => void;
}) {
  const extra = [
    stat.penalties === null ? null : `${stat.penalties} ${stat.penalties === 1 ? "penalty" : "penalties"}`,
    stat.fairway === null ? null : stat.fairway === "hit" ? "Fairway hit" : `Fairway ${stat.fairway}`,
    stat.greenInRegulation === null ? null : stat.greenInRegulation ? "GIR" : "No GIR",
    stat.approachMiss === null ? null : `Approach ${stat.approachMiss}`
  ].filter(Boolean);
  const numberInput = (field: "score" | "putts" | "penalties", label: string) =>
    <label key={field} className="field"><span>{label}</span>
      <input type="number" inputMode="numeric" min={field === "score" ? 1 : 0} max={99} value={stat[field] ?? ""}
        onChange={(event) => onChange({ ...stat, [field]: event.currentTarget.value === "" ? null : event.currentTarget.valueAsNumber })} />
    </label>;
  const options = (list: readonly string[]) => list.map((option) => <option key={option} value={option}>{option[0].toUpperCase() + option.slice(1)}</option>);
  return <fieldset className="intelligence-hole">
    <legend className="sr-only">Hole {stat.hole}</legend>
    <div className="intelligence-hole-grid">
      <label className="field"><span>Hole</span>
        <select value={stat.hole} onChange={(event) => onChange({ ...stat, hole: Number(event.currentTarget.value) })}>
          {!choices.includes(stat.hole) && <option value={stat.hole}>{stat.hole} (outside round)</option>}
          {choices.map((hole) => <option key={hole} value={hole}>{hole}</option>)}
        </select>
      </label>
      {numberInput("score", "Score")}
      {numberInput("putts", "Putts")}
    </div>
    <details className="intelligence-hole-details">
      <summary>Other stats{extra.length > 0 && <span>{extra.join(" · ")}</span>}</summary>
      <div className="intelligence-hole-grid intelligence-extra-grid">
      {numberInput("penalties", "Penalties")}
      <label className="field"><span>Fairway</span>
        <select value={stat.fairway ?? ""} onChange={(event) => onChange({ ...stat, fairway: (event.currentTarget.value || null) as HoleDraft["fairway"] })}>
          <option value="">Unknown</option>{options(fairways)}
        </select>
      </label>
      <label className="field"><span>Green in regulation</span>
        <select value={stat.greenInRegulation === null ? "" : String(stat.greenInRegulation)} onChange={(event) => {
          const value = event.currentTarget.value;
          onChange({ ...stat, greenInRegulation: value ? value === "true" : null, approachMiss: value === "true" ? null : stat.approachMiss });
        }}><option value="">Unknown</option><option value="true">Yes</option><option value="false">No</option></select>
      </label>
      <label className="field"><span>Approach miss</span>
        <select disabled={stat.greenInRegulation === true} value={stat.approachMiss ?? ""}
          onChange={(event) => onChange({ ...stat, approachMiss: (event.currentTarget.value || null) as HoleDraft["approachMiss"] })}>
          <option value="">Unknown</option>{options(directions)}
        </select>
      </label>
      </div>
    </details>
    <Button tone="quiet" className="intelligence-remove-hole" onClick={onRemove}>Remove hole {stat.hole}</Button>
  </fieldset>;
}

export function QuickNote({ rounds, onClose, onSaved }: { rounds: readonly Round[]; onClose: () => void; onSaved: () => void }) {
  const { ai, enabled, paused } = useIntelligence();
  const openRounds = rounds.filter((round) => round.status === "in-progress" && !round.aggregate);
  const [roundId, setRoundId] = useState(openRounds.length === 1 ? openRounds[0].id : "");
  const [text, setText] = useState("");
  const [cloud, setCloud] = useState(false);
  const [draft, setDraft] = useState<NoteDraft>();
  const [includeJournal, setIncludeJournal] = useState(true);
  const [localDraft, setLocalDraft] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const review = useRef<HTMLHeadingElement>(null);
  const saving = useRef(false);
  const [draftId] = useState(() => crypto.randomUUID());
  const speech = useDictation((result) => setText((value) => `${value} ${result}`.trimStart().slice(0, maxNoteLength)), setError);
  const availableHoles = openRounds.find(({ id }) => id === roundId)?.holes.map(({ number }) => number) ?? [];
  const nextHole = availableHoles.find((hole) => !draft?.holes.some((stat) => stat.hole === hole));

  useEffect(() => { if (draft) review.current?.focus(); }, [Boolean(draft)]);

  async function prepare(event: FormEvent) {
    event.preventDefault();
    if (busy || paused) return;
    setBusy(true); setError("");
    try {
      const result = await ai.parseNote(text, { allowCloudText: enabled && cloud });
      if (result.value) {
        setLocalDraft(cloud && result.source === "local");
        setDraft(result.value);
      }
      else setError("Quick note is unavailable. Keep your text and try again.");
    } catch { setError("Pin could not prepare the draft."); }
    finally { setBusy(false); }
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving.current || !draft || paused) return;
    saving.current = true;
    setBusy(true); setError("");
    try {
      await applyNoteDraft({ id: draftId, roundId: roundId || null, draft: { ...draft, journal: includeJournal ? draft.journal : null } });
      onSaved();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pin could not save the draft.");
    } finally { saving.current = false; setBusy(false); }
  }

  return <Sheet title="Quick note" className="pin-sheet intelligence-sheet" onClose={onClose}>
    <form className="intelligence-note" onSubmit={(event) => void (draft ? save(event) : prepare(event))}>
      {!draft ? <>
        <label className="field"><span>Note</span><textarea rows={4} required value={text} maxLength={maxNoteLength}
          placeholder="Hole 3, scored 5 and took two putts."
          onChange={(event) => setText(event.currentTarget.value)} /></label>
        {speech.available && <div className="intelligence-dictation">
          <Button tone="quiet" aria-pressed={speech.listening} onClick={speech.toggle}>{speech.listening ? "Stop dictation" : "Dictate"}</Button>
          <span className="intelligence-secondary">Your browser handles voice recognition.</span>
        </div>}
        {enabled && <label className="intelligence-check"><input type="checkbox" checked={cloud} onChange={(event) => setCloud(event.currentTarget.checked)} />
          Allow cloud parsing for this note
        </label>}
      </> : <>
        <h3 ref={review} tabIndex={-1}>Review draft</h3>
        {localDraft && <p className="intelligence-secondary" role="status">Cloud unavailable. Draft prepared on this device.</p>}
        {(openRounds.length > 0 || draft.holes.length > 0) && <label className="field"><span>Apply hole stats to</span>
          <select value={roundId} onChange={(event) => setRoundId(event.currentTarget.value)}>
            <option value="">No round</option>
            {openRounds.map((round) => <option key={round.id} value={round.id}>{round.courseName}</option>)}
          </select>
        </label>}
        {draft.holes.map((stat, index) => <HoleEditor key={index} stat={stat}
          choices={(availableHoles.length ? availableHoles : Array.from({ length: 18 }, (_, offset) => offset + 1))
            .filter((hole) => !draft.holes.some((other, i) => i !== index && other.hole === hole))}
          onChange={(next) => setDraft({ ...draft, holes: draft.holes.map((other, i) => i === index ? next : other) })}
          onRemove={() => setDraft({ ...draft, holes: draft.holes.filter((_, i) => i !== index) })} />)}
        {nextHole && <Button tone="quiet" className="intelligence-add-hole" onClick={() => setDraft({ ...draft, holes: [...draft.holes, emptyHole(nextHole)] })}>Add hole</Button>}
        <label className="intelligence-check"><input type="checkbox" checked={includeJournal} onChange={(event) => setIncludeJournal(event.currentTarget.checked)} />Save to Journal</label>
        {includeJournal && draft.journal && <>
          <div className="intelligence-journal-fields">
            <label className="field"><span>Title</span><input value={draft.journal.title} maxLength={120}
              onChange={(event) => { if (draft.journal) setDraft({ ...draft, journal: { ...draft.journal, title: event.currentTarget.value } }); }} /></label>
            <label className="field"><span>Type</span><select value={draft.journal.kind} onChange={(event) => {
              if (draft.journal) setDraft({ ...draft, journal: { ...draft.journal, kind: event.currentTarget.value as keyof typeof titles } });
            }}>{noteKinds.map((option) => <option key={option} value={option}>{titles[option]}</option>)}</select></label>
          </div>
          <label className="field"><span>Journal note</span><textarea rows={3} value={draft.journal.body} required maxLength={maxNoteLength}
            onChange={(event) => { if (draft.journal) setDraft({ ...draft, journal: { ...draft.journal, body: event.currentTarget.value } }); }} /></label>
        </>}
      </>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="intelligence-note-actions">
        {draft && <Button tone="quiet" disabled={busy} onClick={() => { setError(""); setDraft(undefined); }}>Back to note</Button>}
        <Button type="submit" disabled={busy || paused || speech.listening || (!draft && !text.trim())}>
          {draft ? busy ? "Saving…" : "Confirm and save" : busy ? "Preparing…" : "Prepare draft"}
        </Button>
      </div>
    </form>
  </Sheet>;
}
