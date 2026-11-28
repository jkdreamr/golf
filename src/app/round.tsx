import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { Course, FairwayResult, HoleRecord, MissDirection, Round, RoundClassification, StatField } from "../domain/types";
import { DEFAULT_TEMPLATES } from "../data/templates";
import { db } from "../data/database";
import { applyHoleChanges, createRound, finishRound as finishRoundRecord, saveHole, updateRoundDetails } from "../data/rounds";
import { getScoreToPar, summarizePerformance } from "../stats/engine";
import { Dialog, InlineNotice, formatDate, formatNumber } from "./common";

type CardEdits = Array<number | null | undefined>;
const tooManyPutts = ({ putts, score }: HoleRecord) => putts !== null && score !== null && putts > score;

export function RoundSetupDialog({ onClose, onStarted }: { onClose: () => void; onStarted: (round: Round, mode: "hole" | "table") => void }) {
  const courses = useLiveQuery(() => db.courses.orderBy("normalizedName").toArray(), []);
  const storedTemplates = useLiveQuery(() => db.templates.orderBy("name").toArray(), []);
  const templates = storedTemplates?.length ? storedTemplates : DEFAULT_TEMPLATES;
  const [courseId, setCourseId] = useState("");
  const [courseName, setCourseName] = useState("");
  const [location, setLocation] = useState("");
  const [teeName, setTeeName] = useState("");
  const [teeId, setTeeId] = useState("");
  const [holeCount, setHoleCount] = useState<9 | 18>(18);
  const [pars, setPars] = useState<CardEdits>([]);
  const [yardages, setYardages] = useState<CardEdits>([]);
  const [classification, setClassification] = useState<RoundClassification>("casual");
  const [tournamentMode, setTournamentMode] = useState(false);
  const [entryMode, setEntryMode] = useState<"hole" | "table">("hole");
  const [playedOn, setPlayedOn] = useState(() => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  });
  const [templateId, setTemplateId] = useState("essential");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const selectedCourse = courses?.find((course) => course.id === courseId);
  const selectedTee = selectedCourse?.tees.find((tee) => tee.id === teeId);

  function resetCardEdits() {
    setPars([]);
    setYardages([]);
  }

  function selectCourse(course: Course | undefined) {
    setCourseId(course?.id ?? "");
    setCourseName(course?.name ?? "");
    setLocation(course?.location ?? "");
    const tee = course?.tees[0];
    setTeeName(tee?.name ?? "");
    setTeeId(tee?.id ?? "");
    resetCardEdits();
  }

  function changeHoleCount(value: 9 | 18) {
    setHoleCount(value);
  }

  function changeTee(value: string) {
    setTeeName(value);
    const matched = selectedCourse?.tees.find((tee) => tee.name === value);
    setTeeId(matched?.id ?? "");
    if (matched) resetCardEdits();
  }

  function updateArray(
    setter: React.Dispatch<React.SetStateAction<CardEdits>>,
    index: number,
    raw: string
  ) {
    const value = raw === "" ? null : Number(raw);
    setter((current) => {
      const edited = current.slice();
      edited[index] = value;
      return edited;
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalidPar = pars.slice(0, holeCount).find((par) => typeof par === "number" && (!Number.isInteger(par) || par < 3 || par > 6));
    if (invalidPar !== undefined) {
      setError("Pars must be whole numbers between 3 and 6. Leave an unknown par blank.");
      return;
    }
    const invalidYardage = yardages.slice(0, holeCount).find((yardage) => typeof yardage === "number" && (!Number.isInteger(yardage) || yardage < 0 || yardage > 900));
    if (invalidYardage !== undefined) {
      setError("Yardages must be whole numbers between 0 and 900, or blank when unknown.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const template = templates.find((candidate) => candidate.id === templateId) ?? DEFAULT_TEMPLATES[0];
      const round = await createRound({
        courseName,
        startedAt: entryMode === "table" ? new Date(`${playedOn}T12:00:00`).toISOString() : undefined,
        location,
        teeName,
        holeCount,
        pars: pars.slice(0, holeCount),
        yardages: yardages.slice(0, holeCount),
        classification,
        tournamentMode,
        templateId: template.id,
        templateName: template.name,
        templateFields: template.fields
      });
      onStarted(round, entryMode);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pin could not save this round. Try again.");
      setSaving(false);
    }
  }

  return (
    <Dialog title="Start a round" onClose={onClose} className="round-setup-dialog">
      <form className="form-stack" onSubmit={submit}>
        {error && <InlineNotice tone="warning">{error}</InlineNotice>}
        <label className="field"><span>Entry Method</span><select value={entryMode} onChange={(event) => {
          const mode = event.target.value === "table" ? "table" : "hole";
          setEntryMode(mode);
          if (mode === "table") setTournamentMode(false);
        }}><option value="hole">Live round (hole by hole)</option><option value="table">Past round (spreadsheet)</option></select></label>
        {entryMode === "table" && <label className="field"><span>Date Played</span><input type="date" required value={playedOn} onChange={(event) => setPlayedOn(event.target.value)} /></label>}
        {courses && courses.length > 0 && (
          <label className="field">
            <span>Use a Saved Course</span>
            <select value={courseId} onChange={(event) => selectCourse(courses.find((course) => course.id === event.target.value))}>
              <option value="">Enter a new course</option>
              {courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}
            </select>
          </label>
        )}
        <div className="form-grid form-grid--two">
          <label className="field">
            <span>Course Name</span>
            <input
              name="courseName"
              autoComplete="off"
              value={courseName}
              required
              maxLength={80}
              onChange={(event) => {
                setCourseName(event.target.value);
                if (courseId && event.target.value !== selectedCourse?.name) setCourseId("");
              }}
              aria-describedby="course-local-note"
            />
          </label>
          <label className="field">
            <span>Location <small>optional</small></span>
            <input name="courseLocation" autoComplete="off" value={location} maxLength={80} onChange={(event) => setLocation(event.target.value)} />
          </label>
        </div>
        <p className="field-note" id="course-local-note">Course Names, tees, and pars stay on this device.</p>

        <div className="form-grid form-grid--two">
          <label className="field">
            <span>Tees <small>optional</small></span>
            {selectedCourse?.tees.length ? (
              <select value={teeId} onChange={(event) => {
                const tee = selectedCourse.tees.find((candidate) => candidate.id === event.target.value);
                setTeeId(tee?.id ?? "");
                setTeeName(tee?.name ?? "");
                resetCardEdits();
              }}>
                <option value="">Add a tee</option>
                {selectedCourse.tees.map((tee) => <option value={tee.id} key={tee.id}>{tee.name || "Unnamed tee"}</option>)}
              </select>
            ) : (
              <input name="teeName" autoComplete="off" value={teeName} maxLength={40} onChange={(event) => changeTee(event.target.value)} />
            )}
          </label>
          <fieldset className="field field--segmented">
            <legend>Holes</legend>
            {[9, 18].map((count) => (
              <button
                key={count}
                type="button"
                className={holeCount === count ? "segment is-selected" : "segment"}
                aria-pressed={holeCount === count}
                onClick={() => changeHoleCount(count as 9 | 18)}
              >
                {count}
              </button>
            ))}
          </fieldset>
        </div>

        {!!selectedCourse?.tees.length && !selectedTee && (
          <label className="field">
            <span>New Tee Name</span>
            <input name="newTeeName" autoComplete="off" value={teeName} maxLength={40} onChange={(event) => changeTee(event.target.value)} />
          </label>
        )}

        <details className="course-details" open>
          <summary>Course Card <span>Pars are optional; unknown values stay blank.</span></summary>
          <div className="course-grid" aria-label="Enter par and yardage for each hole">
            {Array.from({ length: holeCount }, (_, index) => (
              <div className="course-grid__row" key={index + 1}>
                <strong>#{index + 1}</strong>
                <label>
                  <span className="sr-only">Hole {index + 1} par</span>
                  <input type="number" min="3" max="6" inputMode="numeric" aria-label={`Hole ${index + 1} par`} value={(pars[index] === undefined ? selectedTee?.pars[index] : pars[index]) ?? ""} onChange={(event) => updateArray(setPars, index, event.target.value)} />
                </label>
                <label>
                  <span className="sr-only">Hole {index + 1} yardage</span>
                  <input type="number" min="0" max="900" inputMode="numeric" aria-label={`Hole ${index + 1} yardage`} value={(yardages[index] === undefined ? selectedTee?.yardages[index] : yardages[index]) ?? ""} onChange={(event) => updateArray(setYardages, index, event.target.value)} />
                </label>
              </div>
            ))}
          </div>
          <div className="course-grid__legend"><span>Hole</span><span>Par</span><span>Yards</span></div>
        </details>

        <div className="form-grid form-grid--two">
          <label className="field">
            <span>Stat Sheet</span>
            <select name="template" value={templateId} onChange={(event) => setTemplateId(event.target.value)}>
              {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Classify As</span>
            <select name="classification" value={classification} onChange={(event) => setClassification(event.target.value as RoundClassification)}>
              <option value="casual">Casual</option>
              <option value="competitive">Competitive</option>
              <option value="tournament">Tournament</option>
            </select>
          </label>
        </div>
        {entryMode === "hole" && <label className="check-row">
          <input type="checkbox" checked={tournamentMode} onChange={(event) => setTournamentMode(event.target.checked)} />
          <span><strong>Distraction-free tournament mode</strong><small>Hides analysis while recording. This does not imply event approval.</small></span>
        </label>}
        <div className="dialog__actions">
          <button className="button button--quiet" type="button" onClick={onClose}>Cancel</button>
          <button className="button button--primary" type="submit" disabled={saving}>{saving ? "Starting…" : "Start Round"}</button>
        </div>
      </form>
    </Dialog>
  );
}

type ScorecardMetric = "score" | "putts" | "gir" | "fairway" | "penalties" | string;

function scoreRelation(score: number | null, par: number | null): "eagle" | "birdie" | "par" | "bogey" | "double" | "unknown" {
  if (score === null || par === null) return "unknown";
  const diff = score - par;
  if (diff <= -2) return "eagle";
  if (diff === -1) return "birdie";
  if (diff === 0) return "par";
  if (diff === 1) return "bogey";
  return "double";
}

function fieldValue(hole: HoleRecord, metric: ScorecardMetric): string {
  if (metric === "score") return hole.score === null ? "·" : String(hole.score);
  if (metric === "putts") return hole.putts === null ? "·" : String(hole.putts);
  if (metric === "gir") return hole.greenInRegulation === null ? "·" : hole.greenInRegulation ? "✓" : "×";
  if (metric === "fairway") return hole.fairway === null ? "·" : hole.fairway === "hit" ? "✓" : "×";
  if (metric === "penalties") return hole.penalties === null ? "·" : String(hole.penalties);
  const value = hole.customValues[metric];
  if (value === null || value === undefined || value === "") return "·";
  if (typeof value === "boolean") return value ? "✓" : "×";
  return String(value);
}

function scorecardTotal(holes: HoleRecord[], metric: ScorecardMetric): string {
  if (metric === "score" || metric === "putts" || metric === "penalties") {
    const values = holes.map((hole) => metric === "score" ? hole.score : metric === "putts" ? hole.putts : hole.penalties).filter((value): value is number => value !== null);
    return values.length ? String(values.reduce((sum, value) => sum + value, 0)) : "·";
  }
  if (metric === "gir") {
    const recorded = holes.filter((hole) => hole.greenInRegulation !== null);
    return recorded.length ? `${recorded.filter((hole) => hole.greenInRegulation).length}/${recorded.length}` : "·";
  }
  if (metric === "fairway") {
    const recorded = holes.filter((hole) => hole.fairway !== null && (hole.par === 4 || hole.par === 5));
    return recorded.length ? `${recorded.filter((hole) => hole.fairway === "hit").length}/${recorded.length}` : "·";
  }
  const values = holes.map((hole) => hole.customValues[metric]).filter((value) => value !== null && value !== undefined && value !== "");
  return values.length ? String(values.length) : "·";
}

export function LivingScorecard({
  round,
  selectedHole,
  onSelectHole,
  onMetricChange,
  metric,
  compact = false
}: {
  round: Round;
  selectedHole: number;
  onSelectHole: (index: number) => void;
  onMetricChange: (metric: string) => void;
  metric: ScorecardMetric;
  compact?: boolean;
}) {
  const titleId = useId();
  const metrics: Array<{ id: string; label: string }> = [
    { id: "score", label: "Score" },
    { id: "putts", label: "Putts" },
    { id: "gir", label: "GIR" },
    { id: "fairway", label: "Fairways" },
    { id: "penalties", label: "Penalties" },
    ...round.templateFields.map((field) => ({ id: field.id, label: field.label }))
  ];
  const front = round.holes.slice(0, Math.min(9, round.holes.length));
  const back = round.holes.slice(9);
  const visibleHoles = compact ? (selectedHole < 9 ? front : back) : round.holes;
  const output = (hole: HoleRecord) => {
    const value = fieldValue(hole, metric);
    const relation = metric === "score" ? scoreRelation(hole.score, hole.par) : "unknown";
    return (
      <button
        type="button"
        data-hole-index={hole.number - 1}
        className={`scorecard__cell ${metric === "score" && relation !== "unknown" ? `scorecard__cell--${relation}` : ""} ${hole.number - 1 === selectedHole ? "is-current" : ""}`}
        onClick={() => onSelectHole(hole.number - 1)}
        aria-pressed={hole.number - 1 === selectedHole}
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          const index = hole.number - 1 + (event.key === "ArrowLeft" ? -1 : 1);
          if (!round.holes[index]) return;
          event.preventDefault();
          onSelectHole(index);
          const table = event.currentTarget.closest("table");
          requestAnimationFrame(() => table?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus());
        }}
        onPointerEnter={(event) => { if (compact && event.pointerType === "mouse" && event.buttons === 1) onSelectHole(hole.number - 1); }}
        aria-label={`Hole ${hole.number}, ${metrics.find((item) => item.id === metric)?.label ?? "stat"}: ${value === "·" ? "not entered" : value}`}
      >
        <span>{value}</span>
      </button>
    );
  };
  const total = (holes: HoleRecord[], label: string) => (
    <><span className="scorecard__label">{label}</span><strong className="scorecard__total">{scorecardTotal(holes, metric)}</strong></>
  );

  return (
    <section className="scorecard" aria-labelledby={compact ? undefined : titleId} aria-label={compact ? "Interactive Scorecard" : undefined}>
      <div className="section-heading section-heading--tight">
        <div>
          <h2 id={titleId}>{round.courseName || "Untitled course"}</h2>
        </div>
        <div className="scorecard-tabs" role="group" aria-label="Scorecard Statistic">
          {metrics.map((item) => <button key={item.id} type="button" aria-pressed={metric === item.id} onClick={() => onMetricChange(item.id)}>{item.label}</button>)}
        </div>
        {compact && back.length > 0 && <div className="segmented-control" role="group" aria-label="Choose nine">
          <button className={`segment ${selectedHole < 9 ? "is-selected" : ""}`} aria-pressed={selectedHole < 9} onClick={() => onSelectHole(0)}>Front 9</button>
          <button className={`segment ${selectedHole >= 9 ? "is-selected" : ""}`} aria-pressed={selectedHole >= 9} onClick={() => onSelectHole(9)}>Back 9</button>
        </div>}
      </div>
      {compact && back.length > 0 && <dl className="scorecard-totals"><div><dt>Front 9</dt><dd>{scorecardTotal(front, metric)}</dd></div><div><dt>Back 9</dt><dd>{scorecardTotal(back, metric)}</dd></div><div><dt>Total</dt><dd>{scorecardTotal(round.holes, metric)}</dd></div></dl>}
      <div className="scorecard__scroll" role="region" aria-label="Golf Scorecard Table" tabIndex={0}
        onPointerMove={(event) => {
          if (!compact || event.pointerType !== "touch" || event.buttons !== 1) return;
          const cell = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-hole-index]");
          if (cell && event.currentTarget.contains(cell)) onSelectHole(Number(cell.dataset.holeIndex));
        }}>
        <table className="scorecard__table">
          <thead>
            <tr>
              <th scope="col">Hole</th>
              {visibleHoles.map((hole) => <th scope="col" key={hole.number}>{hole.number}</th>)}
              {!compact && round.holeCount === 18 && <th scope="col">Out</th>}
              {!compact && round.holeCount === 18 && <th scope="col">In</th>}
              {(!compact || !back.length) && <th scope="col">Total</th>}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Par</th>
              {visibleHoles.map((hole) => <td key={hole.number}>{hole.par ?? "·"}</td>)}
              {!compact && round.holeCount === 18 && <td>{scorecardTotal(front.map((hole) => ({ ...hole, score: hole.par })), "score")}</td>}
              {!compact && round.holeCount === 18 && <td>{scorecardTotal(back.map((hole) => ({ ...hole, score: hole.par })), "score")}</td>}
              {(!compact || !back.length) && <td>{scorecardTotal(round.holes.map((hole) => ({ ...hole, score: hole.par })), "score")}</td>}
            </tr>
            <tr className="scorecard__active-row">
              <th scope="row">{metrics.find((item) => item.id === metric)?.label ?? "Stat"}</th>
              {visibleHoles.map((hole) => <td key={hole.number}>{output(hole)}</td>)}
              {!compact && round.holeCount === 18 && <td>{total(front, "Out")}</td>}
              {!compact && round.holeCount === 18 && <td>{total(back, "In")}</td>}
              {(!compact || !back.length) && <td>{total(round.holes, "Total")}</td>}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="scorecard__hint">Select a hole to view or edit its details. A dash means the value has not been entered.</p>
    </section>
  );
}

function NumberEntry({
  label,
  value,
  min,
  max,
  onChange,
  quickValue,
  quickLabel,
  error
}: {
  label: string;
  value: number | null;
  min: number;
  max: number;
  onChange: (value: number | null) => void;
  quickValue?: number | null;
  quickLabel?: string;
  error?: string;
}) {
  const errorId = useId();
  return (
    <div className="entry-field">
      <label className="field__label" htmlFor={`entry-${label.toLowerCase().replace(/\W+/g, "-")}`}>{label}</label>
      <div className="number-entry">
        <button type="button" className="stepper-button" aria-label={`Decrease ${label.toLowerCase()}`} disabled={value === null || value <= min} onClick={() => onChange(value === null ? null : Math.max(min, value - 1))}>−</button>
        <input
          id={`entry-${label.toLowerCase().replace(/\W+/g, "-")}`}
          type="number"
          min={min}
          max={max}
          inputMode="numeric"
          value={value ?? ""}
          aria-label={label}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => onChange(event.target.value === "" ? null : Number(event.target.value))}
        />
        <button type="button" className="stepper-button" aria-label={`Increase ${label.toLowerCase()}`} disabled={value === null || value >= max} onClick={() => onChange(value === null ? null : Math.min(max, value + 1))}>+</button>
      </div>
      {error && <small id={errorId} className="form-error">{error}</small>}
      {quickValue !== undefined && quickValue !== null && (
        <button className="quick-set" type="button" onClick={() => onChange(quickValue)}>{quickLabel}</button>
      )}
    </div>
  );
}

function CustomFieldInput({ field, value, onChange }: { field: StatField; value: string | number | boolean | null | undefined; onChange: (value: string | number | boolean | null) => void }) {
  const labelId = `custom-${field.id}`;
  const stored = value ?? null;
  return (
    <label className="field custom-field" htmlFor={labelId}>
      <span>{field.label}{field.unit && <small> · {field.unit}</small>}</span>
      {field.kind === "boolean" ? (
        <select id={labelId} value={stored === null ? "" : stored ? "yes" : "no"} onChange={(event) => onChange(event.target.value === "" ? null : event.target.value === "yes")}>
          <option value="">Not entered</option><option value="yes">Yes</option><option value="no">No</option>
        </select>
      ) : field.kind === "category" ? (
        <select id={labelId} value={typeof stored === "string" ? stored : ""} onChange={(event) => onChange(event.target.value || null)}>
          <option value="">Not entered</option>{field.choices.map((choice) => <option key={choice} value={choice}>{choice}</option>)}
        </select>
      ) : field.kind === "text" ? (
        <input id={labelId} type="text" maxLength={180} value={typeof stored === "string" ? stored : ""} onChange={(event) => onChange(event.target.value || null)} />
      ) : (
        <input
          id={labelId}
          type="number"
          inputMode="decimal"
          min={field.kind === "rating" ? field.min ?? 1 : undefined}
          max={field.kind === "rating" ? field.max ?? 5 : undefined}
          step={field.kind === "rating" ? 1 : "any"}
          value={typeof stored === "number" ? stored : ""}
          onChange={(event) => onChange(event.target.value === "" ? null : Number(event.target.value))}
        />
      )}
    </label>
  );
}

export function RoundRecorder({ initialRound, onDone, onBack, initialMode = "hole" }: { initialRound: Round; onDone: (round: Round) => void; onBack?: () => void; initialMode?: "hole" | "table" }) {
  const [round, setRound] = useState(initialRound);
  const [selectedHole, setSelectedHole] = useState(Math.max(0, initialRound.holes.findIndex((hole) => !hole.played)));
  const [metric, setMetric] = useState<ScorecardMetric>("score");
  const [syncState, setSyncState] = useState("Saved on this Device");
  const [undoState, setUndoState] = useState<{ index: number; hole: HoleRecord } | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [entryMode, setEntryMode] = useState(initialMode);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const hole = round.holes[selectedHole];
  const isTournament = round.tournamentMode && round.status === "in-progress";

  useEffect(() => {
    setRound(initialRound);
  }, [initialRound]);

  useEffect(() => {
    if (!round.tournamentMode) setDetailsOpen(true);
  }, [round.tournamentMode]);

  function save(job: () => Promise<unknown>) {
    setSyncState("Saving…");
    queue.current = queue.current.then(async () => {
      try {
        await job();
        setSyncState("Saved on this Device");
      } catch {
        setSyncState("Could not save · check browser storage");
      }
    });
  }

  function record(changes: Partial<Omit<HoleRecord, "number">>, holeIndex = selectedHole) {
    const before = round.holes[holeIndex];
    setUndoState({ index: holeIndex, hole: before });
    setRound((current) => ({
      ...current,
      holes: current.holes.map((item, index) => index === holeIndex ? applyHoleChanges(item, changes) : item)
    }));
    save(() => saveHole(round.id, holeIndex, changes));
  }

  function undo() {
    if (!undoState) return;
    const { index, hole: previous } = undoState;
    setRound((current) => ({ ...current, holes: current.holes.map((item, itemIndex) => itemIndex === index ? previous : item) }));
    setUndoState(null);
    save(() => saveHole(round.id, index, previous));
  }

  function setClassification(classification: RoundClassification) {
    setRound((current) => ({ ...current, classification }));
    save(() => updateRoundDetails(round.id, { classification }));
  }

  async function finish() {
    await queue.current;
    try {
      const completed = await finishRoundRecord(round.id, "complete");
      setRound(completed);
      onDone(completed);
    } catch {
      setSyncState("Could not finish · check browser storage");
    }
  }

  if (!hole) {
    return <section>
      <h1>{round.courseName || "Round"}</h1>
      <InlineNotice tone="warning">This round has no data for the selected hole.</InlineNotice>
      {onBack && <button type="button" className="text-button" onClick={onBack}>Back to Game</button>}
    </section>;
  }

  const par = hole.par;
  const scoreRelationValue = scoreRelation(hole.score, par);
  const startedLabel = formatDate(round.startedAt, { weekday: "short", month: "short", day: "numeric" });
  const totalScore = round.holes.reduce((sum, item) => sum + (item.played && item.score !== null ? item.score : 0), 0);
  const playedHoles = round.holes.filter((item) => item.played).length;
  const scoreToPar = getScoreToPar(round);
  const scoring = summarizePerformance([round]).scoring;
  const scorecard = <LivingScorecard round={round} selectedHole={selectedHole} onSelectHole={setSelectedHole} onMetricChange={setMetric} metric={metric} />;

  return (
    <div className={`round-recorder ${isTournament ? "round-recorder--tournament" : ""}${round.status === "complete" ? " round-recorder--review" : ""}`}>
      <div className="round-recorder__top">
        <div className="round-recorder__back-row">
          {onBack && <button type="button" className="text-button" onClick={onBack}>Back to Game</button>}
          <div className="round-recorder__sync" role="status" aria-live="polite">{syncState}</div>
        </div>
        <div className="round-recorder__heading">
          <div>
            <h1>{round.courseName}</h1>
            <p className="quiet-copy">{isTournament ? "Tournament mode" : [round.teeName, startedLabel].filter(Boolean).join(", ")}</p>
            {isTournament && <p className="round-recorder__mode-note">No analysis is shown while recording. Pin does not determine event approval.</p>}
          </div>
          {!isTournament && (
            <div className="round-recorder__summary" aria-label="Current round summary">
              <span><strong>{totalScore || "—"}</strong><small>strokes</small></span>
              <span><strong>{scoreToPar === null ? "—" : scoreToPar > 0 ? `+${scoreToPar}` : scoreToPar === 0 ? "E" : scoreToPar}</strong><small>to par</small></span>
            </div>
          )}
        </div>
      </div>

      {round.status === "complete" && scorecard}
      {!isTournament && <div className="segmented-control" aria-label="Round entry mode">
        <button className={`segment ${entryMode === "hole" ? "is-selected" : ""}`} aria-pressed={entryMode === "hole"} onClick={() => setEntryMode("hole")}>Hole by Hole</button>
        <button className={`segment ${entryMode === "table" ? "is-selected" : ""}`} aria-pressed={entryMode === "table"} onClick={() => setEntryMode("table")}>Spreadsheet</button>
      </div>}
      {entryMode === "table" && !isTournament ? <section className="hole-entry">
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Spreadsheet round entry">
          <table className="bulk-table"><thead><tr><th>Hole</th><th>Par</th><th>Strokes</th><th>Putts</th><th>GIR</th><th>Fairway</th><th>Penalties</th></tr></thead>
            <tbody>{round.holes.map((item, index) => <tr key={item.number}>
              <th scope="row">{item.number}</th><td>{item.par ?? "—"}</td>
              {(["score", "putts"] as const).map((field) => <td key={field}><input aria-label={`Hole ${item.number} ${field}`} aria-invalid={field === "putts" && tooManyPutts(item) ? true : undefined} aria-describedby={field === "putts" && tooManyPutts(item) ? `putts-warning-${item.number}` : undefined} type="number" inputMode="numeric" min={field === "score" ? 1 : 0} max={99} value={item[field] ?? ""} onChange={(event) => { const raw = event.target.value; if (!raw || event.target.validity.valid) record({ [field]: raw ? Number(raw) : null }, index); }} />{field === "putts" && tooManyPutts(item) && <small id={`putts-warning-${item.number}`} className="form-error">Putts exceed strokes.</small>}</td>)}
              <td><select aria-label={`Hole ${item.number} GIR`} value={item.greenInRegulation === null ? "" : String(item.greenInRegulation)} onChange={(event) => record({ greenInRegulation: event.target.value === "" ? null : event.target.value === "true", approachMiss: null }, index)}><option value="">Not entered</option><option value="true">Yes</option><option value="false">No</option></select></td>
              <td><select aria-label={`Hole ${item.number} fairway`} disabled={item.par !== 4 && item.par !== 5} value={item.fairway ?? ""} onChange={(event) => record({ fairway: (event.target.value || null) as FairwayResult }, index)}><option value="">Not entered</option><option value="hit">Hit</option><option value="other">Miss</option><option value="left">Left</option><option value="right">Right</option><option value="short">Short</option><option value="long">Long</option></select></td>
              <td><input aria-label={`Hole ${item.number} penalties`} type="number" inputMode="numeric" min={0} max={99} value={item.penalties ?? ""} onChange={(event) => { const raw = event.target.value; if (!raw || event.target.validity.valid) record({ penalties: raw ? Number(raw) : null }, index); }} /></td>
            </tr>)}</tbody>
          </table>
        </div>
        <button type="button" className="button button--quiet" onClick={undo} disabled={!undoState}>Undo Last Change</button>
      </section> : <section className="hole-entry" aria-labelledby="hole-entry-title">
        <div className="hole-entry__nav">
          <button type="button" className="icon-button hole-nav-button" aria-label="Previous Hole" disabled={selectedHole === 0} onClick={() => setSelectedHole((current) => Math.max(0, current - 1))}><svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="m12 5-5 5 5 5" /></svg></button>
          <div className="hole-entry__number">
            <span>Hole {hole.number}</span>
            <strong id="hole-entry-title">{hole.par === null ? "Par not set" : `Par ${hole.par}`}</strong>
            {hole.yardage !== null && <small>{hole.yardage} yd</small>}
          </div>
          <button type="button" className="icon-button hole-nav-button" aria-label="Next Hole" disabled={selectedHole === round.holes.length - 1} onClick={() => setSelectedHole((current) => Math.min(round.holes.length - 1, current + 1))}><svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="m8 5 5 5-5 5" /></svg></button>
        </div>
        <div className="hole-entry__progress" aria-label={`${playedHoles} of ${round.holeCount} holes recorded`}>
          {round.holes.map((item, index) => (
            <button key={item.number} type="button" className={`${item.played ? "is-played" : ""} ${index === selectedHole ? "is-current" : ""}`} data-score={isTournament ? undefined : scoreRelation(item.score, item.par)} aria-current={index === selectedHole ? "step" : undefined} aria-label={`Go to hole ${item.number}${item.played ? ", recorded" : ", not entered"}`} onClick={() => setSelectedHole(index)} />
          ))}
        </div>

        <div className="hole-entry__main">
          <div className={`score-input score-input--${scoreRelationValue}`}>
            <span className="field__label">Strokes</span>
            <div className="number-entry number-entry--score">
              <button type="button" className="stepper-button" aria-label="Decrease strokes" disabled={hole.score === null || hole.score <= 1} onClick={() => record({ score: hole.score === null ? null : Math.max(1, hole.score - 1) })}>−</button>
              <input type="number" min="1" max="20" inputMode="numeric" aria-label="Strokes on this Hole" value={hole.score ?? ""} onChange={(event) => record({ score: event.target.value === "" ? null : Number(event.target.value) })} />
              <button type="button" className="stepper-button" aria-label="Increase strokes" disabled={hole.score === null || hole.score >= 20} onClick={() => record({ score: hole.score === null ? null : Math.min(20, hole.score + 1) })}>+</button>
            </div>
            {par !== null && <div className="stroke-shortcuts" role="group" aria-label="Set strokes relative to par">
              {([[-2, "Eagle"], [-1, "Birdie"], [0, "Par"], [1, "Bogey"], [2, "Double"]] as const).map(([offset, label]) =>
                <button key={label} type="button" className="segment" aria-pressed={hole.score === par + offset} onClick={() => record({ score: par + offset })}><strong>{par + offset}</strong><span>{label}</span></button>)}
            </div>}
          </div>
          <div className="hole-entry__secondary">
            <div className="putt-entry">
              <NumberEntry label="Putts" value={hole.putts} min={0} max={8} error={tooManyPutts(hole) ? "Putts exceed strokes." : undefined} onChange={(value) => record({ putts: value })} />
              <div className="putt-shortcuts" role="group" aria-label="Set putt count">
                {[0, 1, 2, 3].map((count) => <button key={count} type="button" className="segment" aria-label={`Set ${count} putts`} aria-pressed={hole.putts === count} onClick={() => record({ putts: count })}>{count}</button>)}
              </div>
            </div>
          </div>
        </div>

        {!isTournament && (
          <>
            <div className="hole-entry__details">
              {(hole.par === 4 || hole.par === 5) && (
                <div className="entry-field">
                  <span className="field__label">Fairway</span>
                  <div className="segmented-control" role="group" aria-label="Fairway result">
                    <button type="button" aria-pressed={hole.fairway === "hit"} className={hole.fairway === "hit" ? "segment is-selected" : "segment"} onClick={() => record({ fairway: "hit" })}>Hit</button>
                    <button type="button" aria-pressed={hole.fairway !== null && hole.fairway !== "hit"} className={hole.fairway !== null && hole.fairway !== "hit" ? "segment is-selected" : "segment"} onClick={() => record({ fairway: "other" })}>Missed</button>
                    <button type="button" aria-pressed={hole.fairway === null} className={hole.fairway === null ? "segment segment--quiet is-selected" : "segment segment--quiet"} onClick={() => record({ fairway: null })}>Unset</button>
                  </div>
                  {hole.fairway !== null && hole.fairway !== "hit" && (
                    <select aria-label="Fairway miss direction" value={hole.fairway === "other" ? "other" : hole.fairway} onChange={(event) => record({ fairway: event.target.value as FairwayResult })}>
                      <option value="other">Direction not entered</option><option value="left">Left</option><option value="right">Right</option><option value="short">Short</option><option value="long">Long</option>
                    </select>
                  )}
                </div>
              )}
              <div className="entry-field">
                <span className="field__label">Green in Regulation</span>
                <div className="segmented-control" role="group" aria-label="Green in Regulation">
                  <button type="button" aria-pressed={hole.greenInRegulation === true} className={hole.greenInRegulation === true ? "segment is-selected" : "segment"} onClick={() => record({ greenInRegulation: true })}>Yes</button>
                  <button type="button" aria-pressed={hole.greenInRegulation === false} className={hole.greenInRegulation === false ? "segment is-selected" : "segment"} onClick={() => record({ greenInRegulation: false })}>No</button>
                  <button type="button" aria-pressed={hole.greenInRegulation === null} className={hole.greenInRegulation === null ? "segment segment--quiet is-selected" : "segment segment--quiet"} onClick={() => record({ greenInRegulation: null, approachMiss: null })}>Unset</button>
                </div>
              </div>
              {hole.greenInRegulation === false && (
                <label className="field">
                  <span>Approach miss</span>
                  <select aria-label="Approach miss direction" value={hole.approachMiss ?? ""} onChange={(event) => record({ approachMiss: (event.target.value || null) as MissDirection })}>
                    <option value="">Not entered</option><option value="left">Left</option><option value="right">Right</option><option value="short">Short</option><option value="long">Long</option><option value="other">Other</option>
                  </select>
                </label>
              )}
            </div>
            {round.templateFields.length > 0 && (
              <details className="custom-stats" open={detailsOpen} onToggle={(event) => setDetailsOpen(event.currentTarget.open)}>
                <summary>Custom stats <span>{round.templateName}</span></summary>
                <div className="custom-stats__grid">
                  {round.templateFields.map((field) => (
                    <CustomFieldInput key={field.id} field={field} value={hole.customValues[field.id]} onChange={(value) => record({ customValues: { ...hole.customValues, [field.id]: value } })} />
                  ))}
                </div>
              </details>
            )}
            <details className="hole-more">
              <summary>Penalties and Note</summary>
              <NumberEntry label="Penalties" value={hole.penalties} min={0} max={9} onChange={(value) => record({ penalties: value })} />
              <label className="field hole-note-field">
                <span>Hole Note</span>
                <input type="text" maxLength={180} value={hole.note} onChange={(event) => record({ note: event.target.value })} />
              </label>
            </details>
          </>
        )}

        <div className="hole-entry__actions">
          <button type="button" className="button button--quiet" onClick={undo} disabled={!undoState}>Undo Last Change</button>
          <button type="button" className="button button--secondary" onClick={() => setSelectedHole((current) => Math.min(round.holes.length - 1, current + 1))} disabled={selectedHole === round.holes.length - 1}>Next Hole</button>
        </div>
      </section>}

      {round.status !== "complete" && scorecard}

      <section className="round-review">
        <div className="round-review__meta">
          <div>
            <h2>Round Details</h2>
          </div>
          <label className="field round-review__classification">
            <span>Classification</span>
            <select value={round.classification} onChange={(event) => void setClassification(event.target.value as RoundClassification)}>
              <option value="casual">Casual</option><option value="competitive">Competitive</option><option value="tournament">Tournament</option>
            </select>
          </label>
        </div>
        <p className="round-review__saved">{playedHoles} of {round.holeCount} holes recorded</p>
        {round.status === "in-progress" ? (
          <div className="round-review__actions">
            <button type="button" className="button button--primary" onClick={() => void finish()} disabled={playedHoles === 0}>Finish Round</button>
          </div>
        ) : (
          <p className="round-review__saved">Finished {round.completedAt ? formatDate(round.completedAt) : ""}</p>
        )}
        <label className="field round-notes">
          <span>Round Notes</span>
          <textarea
            rows={3}
            maxLength={2000}
            value={round.notes}
            onChange={(event) => {
              const notes = event.target.value;
              setRound((current) => ({ ...current, notes }));
              save(() => updateRoundDetails(round.id, { notes }));
            }}
          />
        </label>
        {!isTournament && <div className="round-review__summary-row"><span>Total entered strokes</span><strong>{totalScore || "—"}</strong><span>Average per scored hole</span><strong>{formatNumber(scoring.average)}</strong></div>}
      </section>
    </div>
  );
}
