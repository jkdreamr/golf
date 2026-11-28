import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { Course, FairwayResult, HoleRecord, MissDirection, Round, RoundClassification, RoundEntryMode, StatField } from "../domain/types";
import { DEFAULT_TEMPLATES } from "../data/templates";
import { db } from "../data/database";
import { RoundSignature } from "./ui/round-signature";
import { applyHoleChanges, createRound, finishRound as finishRoundRecord, saveHole, updateRoundDetails } from "../data/rounds";
import { getScoreToPar, summarizePerformance } from "../stats/engine";
import { Dialog, Fullscreen, Icon, InlineNotice, ListRow, SignedScore, formatDate } from "./common";

type CardEdits = Array<number | null | undefined>;
const tooManyPutts = ({ putts, score }: HoleRecord) => putts !== null && score !== null && putts > score;

export function RoundSetupDialog({ onClose, onStarted }: { onClose: () => void; onStarted: (round: Round) => void }) {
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
  const [entryMode, setEntryMode] = useState<RoundEntryMode>("hole");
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
        entryMode,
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
      onStarted(round);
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

function scoreRelation(score: number | null, par: number | null): "albatross" | "eagle" | "birdie" | "par" | "bogey" | "double" | "unknown" {
  if (score === null || par === null) return "unknown";
  const diff = score - par;
  if (diff <= -3) return "albatross";
  if (diff === -2) return "eagle";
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
        className={`scorecard__cell ${relation !== "unknown" ? `scorecard__cell--${relation === "albatross" ? "eagle" : relation}` : ""} ${hole.number - 1 === selectedHole ? "is-current" : ""}`}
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
          {metrics.slice(0, 4).map((item) => <button key={item.id} type="button" aria-pressed={metric === item.id} onClick={() => onMetricChange(item.id)}>{item.label}</button>)}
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
    </section>
  );
}

function NumberEntry({
  label,
  value,
  min,
  max,
  onChange
}: {
  label: string;
  value: number | null;
  min: number;
  max: number;
  onChange: (value: number | null) => void;
}) {
  const id = useId();
  return (
    <div className="entry-field">
      <label className="field__label" htmlFor={id}>{label}</label>
      <div className="number-entry">
        <button type="button" className="stepper-button" aria-label={`Decrease ${label.toLowerCase()}`} disabled={value === null || value <= min} onClick={() => onChange(value === null ? null : Math.max(min, value - 1))}>−</button>
        <input
          id={id}
          type="number"
          min={min}
          max={max}
          inputMode="numeric"
          value={value ?? ""}
          aria-label={label}
          onChange={(event) => onChange(event.target.value === "" ? null : Number(event.target.value))}
        />
        <button type="button" className="stepper-button" aria-label={`Increase ${label.toLowerCase()}`} disabled={value === null || value >= max} onClick={() => onChange(value === null ? null : Math.min(max, value + 1))}>+</button>
      </div>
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

export function RoundInstrument({ round, index, onSelect, onRecord, onClose, onMore, onNext, status, preview = false, tournament = false }: {
  round: Round; index: number; onSelect: (index: number) => void;
  onRecord: (change: Partial<Omit<HoleRecord, "number">>) => void;
  onClose?: () => void; onMore?: () => void; onNext: () => void; status?: string;
  preview?: boolean; tournament?: boolean;
}) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const previous = useRef(index);
  const direction = index < previous.current ? "previous" : "next";
  useEffect(() => { previous.current = index; }, [index]);
  const hole = round.holes[index];
  const warning = useId();
  if (!hole) return null;
  const par = hole.par;
  const summary = ["Hole " + hole.number, par === null ? null : "Par " + par, hole.yardage === null ? null : hole.yardage + " yd"].filter(Boolean).join(" · ");
  const fourPlus = hole.putts !== null && hole.putts >= 4;
  function move(offset: number) { onSelect(Math.min(round.holes.length - 1, Math.max(0, index + offset))); }
  return <div className={"pin-instrument" + (preview ? " pin-instrument--preview" : "")}>
    <header className="pin-instrument__header">
      {onClose ? <button className="icon-button" aria-label="Close round" onClick={onClose}><Icon name="close" /></button> : <span aria-hidden="true" />}
      <div><h1>{round.courseName}</h1><p className="pin-hole-label">{summary}</p></div>
      {!tournament && <strong className="pin-instrument__running" aria-label="Running score to par"><SignedScore score={getScoreToPar(round)} /></strong>}
    </header>
    <div className="pin-hole-strip" role="group" aria-label="Holes">
      {round.holes.map((item, i) => <button key={item.number} type="button" aria-current={i === index ? "step" : undefined} aria-label={"Go to hole " + item.number + (item.played ? ", recorded" : ", not entered")} data-recorded={item.played} data-score={tournament ? undefined : scoreRelation(item.score, item.par)} onClick={() => onSelect(i)}><span /></button>)}
    </div>
    <div className="pin-instrument__main"
      onPointerDown={({ clientX, clientY }) => { start.current = { x: clientX, y: clientY }; }}
      onPointerCancel={() => { start.current = null; }}
      onPointerUp={({ clientX, clientY }) => {
        const point = start.current;
        start.current = null;
        if (!point) return;
        const dx = clientX - point.x;
        if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(clientY - point.y) * 1.4) move(dx < 0 ? 1 : -1);
      }}>
      <div className="pin-hole-body" key={index} data-direction={direction}>
        <div className="pin-score-control">
          <button type="button" className="segment" aria-label="Decrease strokes" disabled={hole.score === null || hole.score <= 1} onClick={() => onRecord({ score: (hole.score ?? 2) - 1 })}>−</button>
          {preview ? <div className="pin-stroke-reading"><span>Strokes</span><output aria-label="Strokes on this Hole">{hole.score ?? "–"}</output></div> : <label><span>Strokes</span><input type="number" min={1} max={99} placeholder="–" inputMode="numeric" aria-label="Strokes on this Hole" value={hole.score ?? ""} onChange={(event) => onRecord({ score: event.target.value === "" ? null : Number(event.target.value) })} /></label>}
          <button type="button" className="segment" aria-label="Increase strokes" disabled={hole.score === 99} onClick={() => onRecord({ score: Math.min(99, (hole.score ?? 0) + 1) })}>+</button>
        </div>
        {par !== null && <div className="pin-score-tiles" role="group" aria-label="Stroke shortcuts">
          {([[-2, "Eagle"], [-1, "Birdie"], [0, "Par"], [1, "Bogey"], [2, "Double"]] as const).map(([offset, label]) => <button type="button" className="segment" key={label} aria-pressed={hole.score === par + offset} onClick={() => onRecord({ score: par + offset })}><strong>{par + offset}</strong><small>{label}</small></button>)}
        </div>}
        <div className="pin-instrument__field">
          <span>Putts</span>
          <div className="pin-score-tiles" role="group" aria-label="Putts" aria-describedby={tooManyPutts(hole) ? warning : undefined}>
            {[0, 1, 2, 3].map((putts) => <button type="button" className="segment" key={putts} aria-label={"Set " + putts + " putts"} aria-pressed={hole.putts === putts} onClick={() => onRecord({ putts: hole.putts === putts ? null : putts })}>{putts}</button>)}
            <button type="button" className="segment" aria-pressed={fourPlus} aria-label={fourPlus ? "4+ putts (" + hole.putts + " recorded)" : "4+ putts"} onClick={() => onRecord({ putts: fourPlus ? null : 4 })}>4+</button>
          </div>
          {tooManyPutts(hole) && <small className="form-error" id={warning}>Putts exceed strokes.</small>}
        </div>
        {!tournament && <div className="pin-lie-controls">
          {(par === 4 || par === 5) && <div className="pin-instrument__field"><span>Fairway</span><div className="pin-score-tiles" role="group" aria-label="Fairway result">
            {(["left", "hit", "right"] as const).map((fairway) => <button type="button" className="segment" key={fairway} aria-pressed={hole.fairway === fairway} onClick={() => onRecord({ fairway: hole.fairway === fairway ? null : fairway })}>{fairway[0].toUpperCase() + fairway.slice(1)}</button>)}
          </div></div>}
          <div className="pin-instrument__field"><span>GIR</span><div className="pin-score-tiles" role="group" aria-label="Green in Regulation">
            {[true, false].map((gir) => <button type="button" className="segment" key={String(gir)} aria-pressed={hole.greenInRegulation === gir} onClick={() => onRecord({ greenInRegulation: hole.greenInRegulation === gir ? null : gir, ...(hole.greenInRegulation === gir || gir ? { approachMiss: null } : {}) })}>{gir ? "Yes" : "No"}</button>)}
          </div></div>
        </div>}
      </div>
    </div>
    {status && <span role="status" className={status.startsWith("Could") ? "form-error" : "sr-only"}>{status}</span>}
    <footer className="pin-instrument__footer">
      <button type="button" className="button button--primary" onClick={onNext}>{index < round.holes.length - 1 ? "Next hole" : preview ? "First hole" : round.status === "complete" ? "Done" : "Finish round"}</button>
      {onMore && <button type="button" className="text-button" onClick={onMore}>More</button>}
    </footer>
  </div>;
}

export function RoundRecorder({ initialRound, onDone, onBack }: { initialRound: Round; onDone: (round: Round) => void; onBack: () => void }) {
  const [round, setRound] = useState(initialRound);
  const [selectedHole, setSelectedHole] = useState(Math.max(0, initialRound.holes.findIndex((hole) => !hole.played)));
  const [metric, setMetric] = useState<ScorecardMetric>("score");
  const [syncState, setSyncState] = useState("Saved on this Device");
  const [undoState, setUndoState] = useState<{ index: number; hole: HoleRecord } | null>(null);
  const [mode, setMode] = useState<"review" | RoundEntryMode | "finish">(initialRound.status === "complete" ? "review" : initialRound.entryMode ?? "hole");
  const [sheet, setSheet] = useState("");
  const queue = useRef<Promise<void>>(Promise.resolve());
  const savingFailed = useRef(false);
  const pendingWrites = useRef(0);
  const hole = round.holes[selectedHole];
  const isTournament = round.tournamentMode && round.status === "in-progress";
  const summary = summarizePerformance([round]);

  function save(job: () => Promise<unknown>) {
    if (pendingWrites.current === 0) savingFailed.current = false;
    pendingWrites.current += 1;
    setSyncState("Saving…");
    queue.current = queue.current.then(async () => {
      try {
        await job();
      } catch {
        savingFailed.current = true;
      } finally {
        pendingWrites.current -= 1;
        if (pendingWrites.current === 0) setSyncState(savingFailed.current ? "Could not save" : "Saved on this Device");
      }
    });
  }
  function record(changes: Partial<Omit<HoleRecord, "number">>, holeIndex = selectedHole) {
    const before = round.holes[holeIndex];
    if (!before) return;
    setUndoState({ index: holeIndex, hole: before });
    setRound((current) => ({ ...current, holes: current.holes.map((item, index) => index === holeIndex ? applyHoleChanges(item, changes) : item) }));
    save(() => saveHole(round.id, holeIndex, changes));
  }
  function switchEntryMode(entryMode: RoundEntryMode) {
    setSheet("");
    setMode(entryMode);
    if (round.status === "in-progress") save(() => updateRoundDetails(round.id, { entryMode }));
  }
  function undo() {
    if (!undoState) return;
    const { index, hole: previous } = undoState;
    setRound((current) => ({ ...current, holes: current.holes.map((item, itemIndex) => itemIndex === index ? previous : item) }));
    setUndoState(null);
    save(() => saveHole(round.id, index, previous));
  }
  async function close() {
    await queue.current;
    if (savingFailed.current) {
      savingFailed.current = false;
      setSyncState("Could not save");
      return;
    }
    setSheet("");
    if (round.status === "complete") setMode("review");
    else onBack();
  }
  async function finish() {
    if (!summary.holesPlayed) { setSyncState("Could not finish an empty round"); return; }
    await queue.current;
    if (savingFailed.current) { setSyncState("Could not save"); return; }
    try {
      setRound(await finishRoundRecord(round.id, "complete"));
      setSheet("");
      setMode("finish");
    } catch {
      setSyncState("Could not finish");
    }
  }
  if (!hole) return <section className="page-content">
    <div className="page-heading"><button className="text-button" onClick={onBack}>Back</button><h1>{round.courseName}</h1></div>
    {round.aggregate ? <div className="pin-group"><div className="pin-row"><strong>{round.aggregate.strokes ?? "—"}</strong><span>Strokes · {round.aggregate.holesPlayed} holes</span></div><p className="pin-row">Round totals only</p></div> : <InlineNotice tone="warning">No hole data</InlineNotice>}
  </section>;

  const scorecard = <LivingScorecard round={round} selectedHole={selectedHole} onSelectHole={setSelectedHole} onMetricChange={setMetric} metric={metric} compact />;
  const hero = <div className="pin-review__hero"><strong>{summary.scoring.recorded ? mode === "finish" ? <FinishScore score={summary.scoring.total} /> : summary.scoring.total : "–"}</strong><span><SignedScore score={getScoreToPar(round)} /></span></div>;
  const outcomes = [["Putts", summary.putts.recorded ? summary.putts.total : "–"], ["GIR", summary.greens.recorded ? summary.greens.hits + "/" + summary.greens.recorded : "–"], ["Fairways", summary.fairways.recorded ? summary.fairways.hits + "/" + summary.fairways.recorded : "–"], ["Scrambling", summary.scrambling.recorded ? summary.scrambling.hits + "/" + summary.scrambling.recorded : "–"], ["Penalties", summary.penalties.recorded ? summary.penalties.total : "–"]] as const;
  const birdies = round.holes.filter((item) => item.played && scoreRelation(item.score, item.par) === "birdie").length;
  const eagles = round.holes.filter((item) => item.played && scoreRelation(item.score, item.par) === "eagle").length;
  const albatrosses = round.holes.filter((item) => item.played && scoreRelation(item.score, item.par) === "albatross").length;
  const front = scorecardTotal(round.holes.slice(0, 9), "score");
  const back = round.holeCount === 18 ? scorecardTotal(round.holes.slice(9), "score") : null;

  return <>
    {mode === "hole" && <Fullscreen label="Record round" className="pin-fullscreen--record" onClose={() => void close()}>
      <RoundInstrument round={round} index={selectedHole} onSelect={setSelectedHole} onRecord={record} onClose={() => void close()} onMore={() => setSheet("More")} status={syncState} tournament={isTournament}
        onNext={() => selectedHole < round.holes.length - 1 ? setSelectedHole(selectedHole + 1) : round.status === "complete" ? void close() : void finish()} />
    </Fullscreen>}
    {mode === "table" && <Dialog title="Spreadsheet" className="pin-sheet spreadsheet-dialog" onClose={() => void close()}>
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Spreadsheet round entry">
          <table className="bulk-table"><thead><tr><th>Hole</th><th>Par</th><th>Strokes</th><th>Putts</th>{!isTournament && <><th>GIR</th><th>Fairway</th><th>Penalties</th></>}</tr></thead>
            <tbody>{round.holes.map((item, index) => <tr key={item.number}>
              <th scope="row">{item.number}</th><td>{item.par ?? "—"}</td>
              {(["score", "putts"] as const).map((field) => <td key={field}><input aria-label={`Hole ${item.number} ${field}`} aria-invalid={field === "putts" && tooManyPutts(item) ? true : undefined} aria-describedby={field === "putts" && tooManyPutts(item) ? `putts-warning-${item.number}` : undefined} type="number" inputMode="numeric" min={field === "score" ? 1 : 0} max={99} value={item[field] ?? ""} onChange={(event) => { const raw = event.target.value; if (!raw || event.target.validity.valid) record({ [field]: raw ? Number(raw) : null }, index); }} />{field === "putts" && tooManyPutts(item) && <small id={`putts-warning-${item.number}`} className="form-error">Putts exceed strokes.</small>}</td>)}
              {!isTournament && <>
                <td><select aria-label={`Hole ${item.number} GIR`} value={item.greenInRegulation === null ? "" : String(item.greenInRegulation)} onChange={(event) => record({ greenInRegulation: event.target.value === "" ? null : event.target.value === "true", approachMiss: null }, index)}><option value="">Not entered</option><option value="true">Yes</option><option value="false">No</option></select></td>
                <td><select aria-label={`Hole ${item.number} fairway`} disabled={item.par !== 4 && item.par !== 5} value={item.fairway ?? ""} onChange={(event) => record({ fairway: (event.target.value || null) as FairwayResult }, index)}><option value="">Not entered</option><option value="hit">Hit</option><option value="other">Miss</option><option value="left">Left</option><option value="right">Right</option><option value="short">Short</option><option value="long">Long</option></select></td>
                <td><input aria-label={`Hole ${item.number} penalties`} type="number" inputMode="numeric" min={0} max={99} value={item.penalties ?? ""} onChange={(event) => { const raw = event.target.value; if (!raw || event.target.validity.valid) record({ penalties: raw ? Number(raw) : null }, index); }} /></td>
              </>}
            </tr>)}</tbody>
          </table>
        </div>
        <button type="button" className="button button--quiet" onClick={undo} disabled={!undoState}>Undo Last Change</button>
        <button type="button" className="button button--quiet" onClick={() => switchEntryMode("hole")}>Hole by hole</button>
      {round.status === "in-progress" && <button className="button button--primary" onClick={() => void finish()}>Finish round</button>}
    </Dialog>}
    {mode === "finish" && <Fullscreen label="Round complete" onClose={() => onDone(round)}>
      <div className="page-content pin-review pin-finish">
        <div className="signature-feature"><div><h1>Round complete</h1><p>{round.courseName}</p>{hero}</div><RoundSignature holes={round.holes} roundId={round.id} /></div>
        <p>Front {front}{back !== null && "  ·  Back " + back}</p>{scorecard}
        {(birdies > 0 || eagles > 0 || albatrosses > 0) && <ul className="pin-highlights">{albatrosses > 0 && <li>{albatrosses} {albatrosses === 1 ? "albatross" : "albatrosses"}</li>}{eagles > 0 && <li>{eagles} {eagles === 1 ? "eagle" : "eagles"}</li>}{birdies > 0 && <li>{birdies} {birdies === 1 ? "birdie" : "birdies"}</li>}</ul>}
        <button className="button button--primary" onClick={() => onDone(round)}>Done</button>
      </div>
    </Fullscreen>}
    {mode === "review" && <div className="page-content pin-review">
      <div className="page-heading"><button type="button" className="text-button" onClick={onBack}>Back</button><h1>{round.courseName}</h1><time dateTime={round.startedAt}>{formatDate(round.startedAt)}</time></div>
      {hero}{scorecard}
      <RoundSignature holes={round.holes} roundId={round.id} />
      <button className="text-button pin-scorecard-more" onClick={() => setSheet("Scorecard metrics")}>{metric === "penalties" ? "Penalties" : round.templateFields.find((field) => field.id === metric)?.label ?? "More statistics"}</button>
      <dl className="pin-group pin-review__stats">{outcomes.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      <div className="pin-group">
        <ListRow title="Classification" detail={round.classification} onClick={() => setSheet("Classification")} />
        <ListRow title="Round notes" onClick={() => setSheet("Round notes")} />
        <ListRow title="Edit holes" onClick={() => setSheet("Edit holes")} />
      </div>
    </div>}
    {sheet && <Dialog title={sheet} className="pin-sheet" onClose={() => setSheet("")}>
      {sheet === "Scorecard metrics" && <div className="pin-group">{[{ id: "penalties", label: "Penalties" }, ...round.templateFields].map(({ id, label }) => <ListRow key={id} title={label} onClick={() => { setMetric(id); setSheet(""); }} />)}</div>}
      {sheet === "Edit holes" && <div className="pin-group"><ListRow title="Hole by hole" onClick={() => switchEntryMode("hole")} /><ListRow title="Spreadsheet" onClick={() => switchEntryMode("table")} /></div>}
      {sheet === "Classification" && <div className="segmented-control" role="group" aria-label="Classification">{(["casual", "competitive", "tournament"] as const).map((classification) => <button className="segment" key={classification} aria-pressed={round.classification === classification} onClick={() => { setRound((current) => ({ ...current, classification })); save(() => updateRoundDetails(round.id, { classification })); setSheet(""); }}>{classification[0].toUpperCase() + classification.slice(1)}</button>)}</div>}
      {sheet === "Round notes" && <label className="field"><span>Round notes</span><textarea value={round.notes} rows={4} maxLength={2000} onChange={(event) => { const notes = event.target.value; setRound((current) => ({ ...current, notes })); save(() => updateRoundDetails(round.id, { notes })); }} /></label>}
      {sheet === "More" && <div className="form-stack">
        <ListRow title="Spreadsheet" onClick={() => switchEntryMode("table")} />
        <NumberEntry label="Putts" value={hole.putts} min={0} max={99} onChange={(putts) => record({ putts })} />
        {!isTournament && <>
          <NumberEntry label="Penalties" value={hole.penalties} min={0} max={99} onChange={(penalties) => record({ penalties })} />
          {(hole.par === 4 || hole.par === 5) && <label className="field"><span>Fairway direction</span><select aria-label="Fairway miss direction" value={hole.fairway ?? ""} onChange={(event) => record({ fairway: (event.target.value || null) as FairwayResult })}><option value="">Not entered</option><option value="hit">Hit</option><option value="left">Left</option><option value="right">Right</option><option value="short">Short</option><option value="long">Long</option><option value="other">Other</option></select></label>}
          {hole.greenInRegulation === false && <label className="field"><span>Approach miss</span><select aria-label="Approach miss direction" value={hole.approachMiss ?? ""} onChange={(event) => record({ approachMiss: (event.target.value || null) as MissDirection })}><option value="">Not entered</option><option value="left">Left</option><option value="right">Right</option><option value="short">Short</option><option value="long">Long</option><option value="other">Other</option></select></label>}
          {round.templateFields.map((field) => <CustomFieldInput key={field.id} field={field} value={hole.customValues[field.id]} onChange={(value) => record({ customValues: { ...hole.customValues, [field.id]: value } })} />)}
          <label className="field"><span>Hole note</span><textarea rows={3} maxLength={180} value={hole.note} onChange={(event) => record({ note: event.target.value })} /></label>
        </>}
        <button className="button button--secondary" disabled={!undoState} onClick={() => { undo(); setSheet(""); }}>Undo Last Change</button>
        {round.status !== "complete" && <button className="button button--quiet" disabled={!summary.holesPlayed} onClick={() => void finish()}>Finish round</button>}
      </div>}
    </Dialog>}
  </>;
}

function FinishScore({ score }: { score: number }) {
  const [value, setValue] = useState(score);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / 360);
      setValue(Math.round(score - Math.min(12, score) * (1 - progress) ** 2));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [score]);
  return <span aria-label={String(score)}>{value}</span>;
}
