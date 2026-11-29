import { lazy, Suspense, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { Course, FairwayResult, HoleRecord, MissDirection, RecordingStyle, Round, RoundClassification, RoundEntryMode, StatField } from "../../domain/types";
import { DEFAULT_TEMPLATES } from "../../data/templates";
import { db } from "../../data/database";
import { useCourses } from "../../data/hooks";
import { getPreferences, updatePreferences } from "../../data/preferences";
import { scoreRelation } from "../ui/scorecard";
import { applyHoleChanges, createRound, finishRound as finishRoundRecord, saveHole, updateRoundDetails } from "../../data/rounds";
import { getScoreToPar } from "../../stats/engine";
import { Dialog, Fullscreen, Icon, InlineNotice, ListRow, SignedScore } from "../common";
import { Button, Tile } from "../ui/primitives";
import { applyPendingWrites, clearPendingCursor, clearPendingWrites, flushPendingWrites, holeOrder, readPendingCursor, readPendingWrites, readPlan, rememberPendingWrite, type Layout, type RoundPlan } from "./round-plan";
import { HoleEntry, tooManyPutts, type HolePatch } from "./hole-entry";
import { Spreadsheet } from "./spreadsheet";
import { RoundReview } from "./round-review";
import { ShotEditor } from "./shots";
import { AggregateEntry } from "./aggregate-entry";
import { RoundSignature } from "../viz";
import { useRecorderFields } from "../focus/use-recorder-fields";
import type { ConfirmedCourse } from "./catalog-picker";
import "./play.css";

type CardEdits = Array<number | null | undefined>;
type HoleChange = { index: number; changes: HolePatch };
const CatalogPicker = lazy(() => import("./catalog-picker").then(({ CatalogPicker }) => ({ default: CatalogPicker })));
const recordingStyles: [RecordingStyle, string][] = [["pocket", "Pocket"], ["standard", "Standard"], ["detailed", "Detailed"]];

export function RoundSetupDialog({ onClose, onStarted }: { onClose: () => void; onStarted: (round: Round) => void }) {
  const courses = useCourses();
  const storedTemplates = useLiveQuery(() => db.templates.orderBy("name").toArray(), []);
  const recent = useLiveQuery(() => db.rounds.orderBy("startedAt").reverse().filter((round) => !!(round.courseId || round.catalogCourseId) && !round.tournamentMode).limit(30).toArray(), []);
  const templates = storedTemplates?.length ? storedTemplates : DEFAULT_TEMPLATES;
  const [courseId, setCourseId] = useState("");
  const [catalogCourseId, setCatalogCourseId] = useState("");
  const [searchCatalog, setSearchCatalog] = useState(false);
  const [enterTotals, setEnterTotals] = useState(false);
  const [courseName, setCourseName] = useState("");
  const [location, setLocation] = useState("");
  const [teeName, setTeeName] = useState("");
  const [teeId, setTeeId] = useState("");
  const [holeCount, setHoleCount] = useState<9 | 18>(18);
  const [layout, setLayout] = useState<Layout>("full");
  const [start, setStart] = useState(0);
  const [partialCount, setPartialCount] = useState(6);
  const [pars, setPars] = useState<CardEdits>([]);
  const [yardages, setYardages] = useState<CardEdits>([]);
  const [classification, setClassification] = useState<RoundClassification>("casual");
  const [tournamentMode, setTournamentMode] = useState(false);
  const [entryMode, setEntryMode] = useState<RoundEntryMode>("hole");
  const [recordingStyle, setRecordingStyle] = useState<RecordingStyle>("standard");
  const [playedOn, setPlayedOn] = useState(() => {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  });
  const [templateId, setTemplateId] = useState("essential");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const selectedCourse = courses?.find((course) => course.id === courseId);
  const selectedTee = selectedCourse?.tees.find((tee) => tee.id === teeId);
  const recentKey = (round: Round) => round.catalogCourseId ? `catalog:${round.catalogCourseId}` : `local:${round.courseId}`;
  const recentCourses = (recent ?? []).filter((round, index, list) => list.findIndex((item) => recentKey(item) === recentKey(round)) === index).slice(0, 3);

  function resetCardEdits() {
    setPars([]);
    setYardages([]);
  }

  function selectCourse(course: Course | undefined) {
    setCatalogCourseId("");
    setSearchCatalog(false);
    setCourseId(course?.id ?? "");
    setCourseName(course?.name ?? "");
    setLocation(course?.location ?? "");
    const tee = course?.tees[0];
    setTeeName(tee?.name ?? "");
    setTeeId(tee?.id ?? "");
    resetCardEdits();
  }

  function confirmCatalog({ course, layout, tee, pars, yardages }: ConfirmedCourse) {
    setCatalogCourseId(course.id);
    setCourseId("");
    setCourseName(course.name);
    setLocation(course.location);
    setTeeId("");
    setTeeName(tee);
    changeLayout(layout);
    setPars(pars);
    setYardages(yardages ?? []);
    setSearchCatalog(false);
  }

  function changeLayout(value: Layout) {
    setLayout(value);
    setHoleCount(value === "front" ? 9 : 18);
    setStart(value === "back" ? 9 : 0);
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
    if (searchCatalog) return;
    const invalidPar = pars.slice(0, holeCount).find((par) => typeof par === "number" && (!Number.isInteger(par) || par < 3 || par > 6));
    if (invalidPar !== undefined) {
      setError("Par: whole numbers 3–6 or blank.");
      return;
    }
    const invalidYardage = yardages.slice(0, holeCount).find((yardage) => typeof yardage === "number" && (!Number.isInteger(yardage) || yardage < 0 || yardage > 900));
    if (invalidYardage !== undefined) {
      setError("Yards: whole numbers 0–900 or blank.");
      return;
    }

    const template = templates.find((candidate) => candidate.id === templateId) ?? DEFAULT_TEMPLATES[0];
    await begin({
        courseName,
        catalogCourseId: catalogCourseId || undefined,
        catalogLayout: catalogCourseId && layout !== "partial" ? layout : undefined,
        entryMode,
        recordingStyle,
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
    }, { layout, start, limit: layout === "partial" ? partialCount : undefined });
  }

  async function begin(input: Parameters<typeof createRound>[0], plan: Omit<RoundPlan, "cursor">) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError("");
    try {
      const round = await createRound({ ...input, recordingPlan: { ...plan, cursor: plan.start } });
      if (round.courseId) {
        const id = round.courseId;
        void getPreferences().then(({ recentCourseIds }) => updatePreferences({
          recentCourseIds: [id, ...recentCourseIds.filter((course) => course !== id)].slice(0, 12)
        })).catch(() => undefined);
      }
      onStarted(round);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Pin could not save this round. Try again.");
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }

  function quickStart(course: Course | undefined, previous?: Round) {
    if (!course && !previous) return;
    const plan = previous ? readPlan(previous) : null;
    const tee = previous ? course?.tees.find((candidate) => candidate.id === previous.teeId) : course?.tees[0];
    const template = DEFAULT_TEMPLATES[0];
    const count = previous?.holeCount ?? (tee?.pars.length === 9 ? 9 : 18);
    void begin({
      courseName: previous?.courseName ?? course?.name ?? "", location: course?.location, teeName: previous?.teeName ?? tee?.name,
      catalogCourseId: previous?.catalogCourseId, catalogLayout: previous?.catalogLayout, holeCount: count,
      pars: previous?.catalogCourseId ? previous.holes.map(({ par }) => par) : undefined,
      yardages: previous?.catalogCourseId ? previous.holes.map(({ yardage }) => yardage) : undefined,
      classification: previous?.classification, recordingStyle: previous?.recordingStyle,
      templateId: previous?.templateId ?? template.id, templateName: previous?.templateName ?? template.name,
      templateFields: previous?.templateFields ?? template.fields
    }, {
      layout: plan?.layout ?? (count === 9 ? "front" : "full"), start: plan?.start ?? 0, limit: plan?.limit
    });
  }

  if (enterTotals) return <AggregateEntry onClose={() => setEnterTotals(false)} onSaved={onStarted}
    playedOn={playedOn} recentCourse={courseName || recentCourses[0]?.courseName} />;
  const saved = courses?.filter((course) => !recentCourses.some((item) => item.courseId === course.id)) ?? [];
  return (
    <Dialog title="Start a round" onClose={onClose} className="round-setup-dialog play-setup">
      <form className="play-setup__form" onSubmit={(event) => void submit(event)}>
        {error && <InlineNotice tone="warning">{error}</InlineNotice>}
        {!searchCatalog && recentCourses.length > 0 && <section className="play-setup__recents" aria-label="Recent courses">
          <h3>Recent courses</h3>
          {recentCourses.map((round) => <button type="button" className="pin-row" disabled={saving} key={recentKey(round)}
            aria-label={`Quick start ${round.courseName}`} onClick={() => quickStart(courses?.find(({ id }) => id === round.courseId), round)}>
            {round.status === "complete" && <RoundSignature round={round} size={48} />}
            <span className="pin-row__copy"><strong>{round.courseName}</strong><small>{[round.teeName, readPlan(round).layout === "back" ? "Back nine" : `${holeOrder(round.holes.length, readPlan(round)).length} holes`, round.classification[0].toUpperCase() + round.classification.slice(1)].filter(Boolean).join(" · ")}</small></span>
            <Icon name="chevron" size={18} />
          </button>)}
        </section>}
        {searchCatalog ? <Suspense fallback={<p role="status">Loading courses…</p>}>
          <CatalogPicker onConfirm={confirmCatalog} onCancel={() => setSearchCatalog(false)} />
        </Suspense> : <>
        <div className="play-setup__main">
          <button type="button" className="button button--secondary" onClick={() => setSearchCatalog(true)}>Find a course</button>
        {courses && courses.length > 0 && (
          <label className="field">
            <span>Use a saved course</span>
            <select aria-label="Use a Saved Course" value={courseId} onChange={(event) => selectCourse(courses.find((course) => course.id === event.target.value))}>
              <option value="">Enter a new course</option>
              {courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}
            </select>
          </label>
        )}
          <label className="field">
            <span>Course name</span>
            <input
              name="courseName"
              aria-label="Course Name"
              autoComplete="off"
              value={courseName}
              required
              maxLength={80}
              onChange={(event) => {
                setCourseName(event.target.value);
                if (courseId && event.target.value !== selectedCourse?.name) setCourseId("");
                if (catalogCourseId) {
                  setCatalogCourseId("");
                  resetCardEdits();
                }
              }}
            />
          </label>
          {catalogCourseId && <p>{layout === "back" ? "Back nine" : layout === "front" ? "9 holes" : "18 holes"} · {teeName || "Unknown tee"}</p>}
          {entryMode === "hole" && <label className="field"><span>Recording style</span><select value={recordingStyle} onChange={(event) => setRecordingStyle(event.target.value as RecordingStyle)}>
            {recordingStyles.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
          </select></label>}
          <Button className="play-setup__start" type="submit" aria-label="Start Round" disabled={saving}>{saving ? "Starting…" : "Start round"}</Button>
          <Button tone="quiet" disabled={saving} onClick={() => setEnterTotals(true)}>Log round totals</Button>
        </div>
        <details className="play-setup__options">
        <summary>Round options</summary>
          {!catalogCourseId && <fieldset className="play-setup__holes">
            <legend>Holes</legend>
            <div>{([["full", "18", "18"], ["front", "9", "9"], ["back", "Back nine", "Back nine"], ["partial", "Partial", "Partial"]] as const).map(([id, label, accessible]) =>
              <Tile key={id} selected={layout === id} aria-label={accessible} onClick={() => changeLayout(id)}>{label}</Tile>)}</div>
          </fieldset>}
          <div className="play-setup__entry">
            <label className="field"><span>Starting hole</span><select value={start} onChange={(event) => setStart(Number(event.target.value))}>
              {holeOrder(holeCount, { layout, start: 0 }).map((hole) => <option key={hole} value={hole}>{hole + 1}</option>)}
            </select></label>
            <label className="field"><span>Entry method</span><select value={entryMode} onChange={(event) => setEntryMode(event.target.value as RoundEntryMode)}><option value="hole">Live round</option><option value="table">Past round</option></select></label>
          </div>
          {layout === "partial" && <label className="field"><span>Holes to play</span>
            <select value={partialCount} onChange={(event) => setPartialCount(Number(event.target.value))}>
              {Array.from({ length: holeCount - 1 }, (_, index) => <option key={index + 1}>{index + 1}</option>)}
            </select>
          </label>}
          {entryMode === "table" && <label className="field"><span>Date played</span><input type="date" required value={playedOn} onChange={(event) => setPlayedOn(event.target.value)} /></label>}
        <div className="play-setup__entry">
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
              <input name="teeName" autoComplete="off" value={teeName} maxLength={40} readOnly={!!catalogCourseId} onChange={(event) => changeTee(event.target.value)} />
            )}
          </label>
          <label className="field"><span>Location</span><input name="courseLocation" autoComplete="off" value={location} maxLength={80} onChange={(event) => setLocation(event.target.value)} /></label>
        </div>

        {!!selectedCourse?.tees.length && !selectedTee && (
          <label className="field">
            <span>New Tee Name</span>
            <input name="newTeeName" autoComplete="off" value={teeName} maxLength={40} onChange={(event) => changeTee(event.target.value)} />
          </label>
        )}

        <div className="play-setup__entry">
          <label className="field">
            <span>Stat sheet</span>
            <select name="template" aria-label="Stat Sheet" value={templateId} onChange={(event) => setTemplateId(event.target.value)}>
              {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Classify as</span>
            <select name="classification" aria-label="Classify As" value={classification} onChange={(event) => setClassification(event.target.value as RoundClassification)}>
              <option value="casual">Casual</option>
              <option value="competitive">Competitive</option>
              <option value="tournament">Tournament</option>
            </select>
          </label>
        </div>
        <label className="check-row play-setup__tournament">
          <input type="checkbox" aria-label="Distraction-free tournament mode" checked={tournamentMode} onChange={(event) => setTournamentMode(event.target.checked)} />
          <span><strong>Tournament mode</strong></span>
        </label>
        <details className="course-details play-setup__card">
          <summary>Course card</summary>
          <div className="play-setup__course-legend"><span>Hole</span><span>Par</span><span>Yards</span></div>
          <div className="play-setup__course-grid" aria-label="Enter par and yardage for each hole">
            {holeOrder(holeCount, { layout, start: layout === "partial" ? start : 0, limit: partialCount }).map((index) => (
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
        </details>
        {saved.length > 0 && <details className="course-details"><summary>Saved course shortcuts</summary>
          {saved.map((course) => <ListRow key={course.id} title={course.name} label={`Quick start ${course.name}`} onClick={() => quickStart(course)} />)}
        </details>}
        </details>
        </>}
      </form>
    </Dialog>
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
  const labelId = useId();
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
  const [round, setRound] = useState(() => applyPendingWrites(initialRound));
  const [plan] = useState(() => readPlan(initialRound));
  const [selectedHole, setSelectedHole] = useState(plan.cursor);
  const [syncState, setSyncState] = useState("Saved on this Device");
  const [advancing, setAdvancing] = useState(false);
  const [undoState, setUndoState] = useState<{ changes: HoleChange[]; cursor?: number } | null>(null);
  const [mode, setMode] = useState<"review" | RoundEntryMode | "finish">(initialRound.status === "complete" ? "review" : initialRound.entryMode ?? "hole");
  const [sheet, setSheet] = useState("");
  const [style, setStyle] = useState<RecordingStyle>(initialRound.recordingStyle ?? "standard");
  const preferences = useLiveQuery(getPreferences, []);
  const [fieldEdits, setFieldEdits] = useState<Record<string, boolean>>({});
  const queue = useRef<(() => Promise<unknown>)[]>([]);
  const writeInFlight = useRef<Promise<void> | null>(null);
  const finishing = useRef(false);
  const latest = useRef(round);
  const order = round.status === "complete" ? round.holes.map((_, index) => index) : holeOrder(round.holes.length, plan);
  const hole = round.holes[selectedHole];
  const isTournament = round.tournamentMode && round.status === "in-progress";
  const recorderFields = useRecorderFields(round);
  const recorded = round.holes.some((item) => item.played);
  const blocked = syncState === "Could not save";

  useEffect(() => {
    if (initialRound.status !== "in-progress") return;
    const hasWrites = readPendingWrites(initialRound.id).length > 0;
    const pending = readPendingCursor(initialRound.id);
    if (hasWrites || (pending && pending.cursor === plan.cursor)) {
      save(async () => {
        if (hasWrites) await flushPendingWrites(initialRound.id, plan);
        if (pending && pending.cursor === plan.cursor) {
          await updateRoundDetails(initialRound.id, { recordingPlan: plan });
          clearPendingCursor(initialRound.id, pending);
        }
      });
    }
  }, [initialRound.id, initialRound.status, plan]);

  function selectHole(index: number) {
    setSelectedHole(index);
    if (round.status !== "in-progress") return;
    const pending = rememberPendingWrite(round.id, [], index);
    save(async () => {
      await updateRoundDetails(round.id, { recordingPlan: { ...plan, cursor: index } });
      clearPendingWrites(round.id, [pending.token]);
    });
  }
  function drain() {
    if (writeInFlight.current) return writeInFlight.current;
    if (!queue.current.length) return Promise.resolve();
    setSyncState("Saving…");
    writeInFlight.current = (async () => {
      try {
        while (queue.current.length) {
          await queue.current[0]();
          queue.current.shift();
        }
        setSyncState("Saved on this Device");
      } catch {
        setSyncState("Could not save");
      } finally {
        writeInFlight.current = null;
      }
    })();
    return writeInFlight.current;
  }
  function save(job: () => Promise<unknown>) {
    queue.current.push(job);
    void drain();
  }
  function apply(changes: HoleChange[], capture = true, cursor?: number, deferAdvance = false) {
    if (!changes.length || finishing.current) return;
    const holes = latest.current.holes.slice();
    const inverse: HoleChange[] = [];
    const updates = changes.map(({ index, changes: patch }) => {
      const before = holes[index];
      const after = applyHoleChanges(before, patch);
      const previous: HolePatch = { played: before.played };
      for (const key of Object.keys(patch) as (keyof HolePatch)[]) Object.assign(previous, { [key]: before[key] });
      if ("greenInRegulation" in patch) previous.approachMiss = before.approachMiss;
      inverse.push({ index, changes: previous });
      holes[index] = after;
      return { index, patch };
    });
    if (capture) setUndoState({ changes: inverse, cursor: cursor === undefined ? undefined : changes[0].index });
    latest.current = { ...latest.current, holes };
    setRound((current) => ({ ...current, holes }));
    const pending = round.status === "in-progress" ? rememberPendingWrite(round.id, updates, cursor) : null;
    if (cursor !== undefined && !deferAdvance) setSelectedHole(cursor);
    if (deferAdvance) setAdvancing(true);
    save(async () => {
      try {
        await db.transaction("rw", db.rounds, async () => {
          for (const { index, patch } of updates) await saveHole(round.id, index, patch);
          if (cursor !== undefined) await updateRoundDetails(round.id, { recordingPlan: { ...plan, cursor } });
        });
        if (pending) clearPendingWrites(round.id, [pending.token]);
        if (deferAdvance && cursor !== undefined) setSelectedHole(cursor);
      } finally {
        if (deferAdvance) setAdvancing(false);
      }
    });
  }
  function pocketScore(score: number) {
    if (blocked || advancing || !Number.isInteger(score) || score < 1 || score > 15) return;
    const next = order[order.indexOf(selectedHole) + 1];
    apply([{ index: selectedHole, changes: { score } }], true, next ?? selectedHole, true);
  }
  function record(changes: HolePatch, holeIndex = selectedHole) {
    apply([{ index: holeIndex, changes }]);
  }
  function switchEntryMode(entryMode: RoundEntryMode) {
    setSheet("");
    setMode(entryMode);
    if (round.status === "in-progress") save(() => updateRoundDetails(round.id, { entryMode }));
  }
  function undo() {
    if (!undoState) return;
    apply(undoState.changes, false, undoState.cursor);
    setUndoState(null);
  }
  async function close() {
    await drain();
    if (queue.current.length) return;
    setSheet("");
    if (round.status === "complete") setMode("review");
    else onBack();
  }
  async function finish() {
    if (!recorded || finishing.current) return;
    finishing.current = true;
    try {
      await drain();
      if (queue.current.length) return;
      setRound(await finishRoundRecord(round.id, "complete"));
      setSheet("");
      setMode("finish");
    } catch {
      setSyncState("Could not finish");
    } finally {
      finishing.current = false;
    }
  }
  if (!hole) return <article className="page-content play-review">
    <header className="play-review__header"><div>
      <Button tone="quiet" className="play-review__back" onClick={onBack}><Icon name="chevron" size={17} />Back</Button>
      <h1>{round.courseName}</h1>
    </div></header>
    {round.aggregate ? <section aria-label="Round totals">
      <div className="play-review__result"><strong>{round.aggregate.strokes ?? "—"}</strong>
        <div><b>Strokes</b><span>Round totals only · {round.aggregate.holesPlayed} holes</span></div>
      </div>
      <dl className="play-summary__metrics">
        {round.aggregate.putts !== null && <div><dt>Putts</dt><dd>{round.aggregate.putts}</dd></div>}
        {round.aggregate.penalties !== null && <div><dt>Penalties</dt><dd>{round.aggregate.penalties}</dd></div>}
        {round.aggregate.par !== null && <div><dt>Par</dt><dd>{round.aggregate.par}</dd></div>}
      </dl>
    </section> : <InlineNotice tone="warning">No hole data</InlineNotice>}
  </article>;

  const pinned = (id: string) => fieldEdits[id] ?? (preferences?.filters[`recording.field.${id}`] === true);
  function pinField(id: string, visible: boolean) {
    setFieldEdits((current) => ({ ...current, [id]: visible }));
    save(() => db.transaction("rw", db.preferences, async () => {
      const { filters } = await getPreferences();
      await updatePreferences({ filters: { ...filters, [`recording.field.${id}`]: visible } });
    }));
  }
  const preferredFields = isTournament ? [] : [
    { id: "penalties", label: "Penalties", node: <NumberEntry key="penalties" label="Penalties" value={hole.penalties} min={0} max={99} onChange={(penalties) => record({ penalties })} /> },
    { id: "fairway", label: "Fairway direction", node: (hole.par === 4 || hole.par === 5) && <label key="fairway" className="field"><span>Fairway direction</span><select aria-label="Fairway miss direction" value={hole.fairway ?? ""} onChange={(event) => record({ fairway: (event.target.value || null) as FairwayResult })}><option value="">Not entered</option><option value="hit">Hit</option><option value="left">Left</option><option value="right">Right</option><option value="short">Short</option><option value="long">Long</option><option value="other">Other</option></select></label> },
    { id: "green", label: "Green in regulation", node: <div key="green" className="field"><span>Green in regulation</span><div className="segmented-control" role="group" aria-label="Green in Regulation">
      {[true, false].map((value) => <Tile key={String(value)} selected={hole.greenInRegulation === value} onClick={() => record({ greenInRegulation: hole.greenInRegulation === value ? null : value, approachMiss: null })}>{value ? "Yes" : "No"}</Tile>)}
    </div></div> },
    { id: "approach", label: "Approach miss", node: hole.greenInRegulation === false && <label key="approach" className="field"><span>Approach miss</span><select aria-label="Approach miss direction" value={hole.approachMiss ?? ""} onChange={(event) => record({ approachMiss: (event.target.value || null) as MissDirection })}><option value="">Not entered</option><option value="left">Left</option><option value="right">Right</option><option value="short">Short</option><option value="long">Long</option><option value="other">Other</option></select></label> },
    ...recorderFields.map(({ field }) => ({ id: `custom.${field.id}`, label: field.label, node: <CustomFieldInput key={field.id} field={field} value={hole.customValues[field.id]} onChange={(value) => record({ customValues: { ...hole.customValues, [field.id]: value } })} /> }))
  ];

  function done() { setMode("review"); onDone(round); }
  const review = (complete: boolean) => <RoundReview round={round} selected={selectedHole} onSelect={selectHole} complete={complete}
    onBack={complete ? done : onBack} onEdit={() => setSheet("Edit holes")} onNotes={() => setSheet("Round notes")} onClassify={() => setSheet("Classification")}
    onShots={() => setSheet("Shots")} />;

  return <>
    {mode === "hole" && <Fullscreen label="Record round" className="play-record-dialog" onClose={() => void close()}>
      <HoleEntry round={round} order={order} index={selectedHole} onSelect={selectHole} onRecord={record} onBack={() => void close()} onMore={() => setSheet("More")}
        style={round.status === "complete" && style === "pocket" ? "standard" : style} onPocketScore={pocketScore}
        preferredFields={preferredFields.filter(({ id, node }) => node && pinned(id)).map(({ node }) => node)}
        onShots={() => setSheet("Shots")}
        status={syncState} tournament={isTournament} blocked={blocked} onRetry={() => void drain()} canUndo={!!undoState} onUndo={undo}
        onNext={() => {
          const next = order[order.indexOf(selectedHole) + 1];
          if (next !== undefined) selectHole(next);
          else if (round.status === "complete") void close();
          else void finish();
        }} />
    </Fullscreen>}
    {mode === "table" && <Spreadsheet round={round} order={order} selected={selectedHole} tournament={isTournament} status={syncState} canUndo={!!undoState} blocked={blocked}
      onRecord={record} onSelect={selectHole} onBatch={apply} onRetry={() => void drain()} onClose={() => void close()} onHoleMode={() => switchEntryMode("hole")}
      onUndo={undo} onFinish={round.status === "in-progress" ? () => void finish() : undefined} />}
    {mode === "finish" && <Fullscreen label="Round complete" className="play-summary-dialog" onClose={done}>{review(true)}</Fullscreen>}
    {mode === "review" && review(false)}
    {sheet && <Dialog title={sheet} className="pin-sheet" onClose={() => setSheet("")}>
      {sheet === "Shots" && <ShotEditor key={hole.number} hole={hole} tournament={isTournament} onChange={(shots) => record({ shots })} />}
      {sheet === "Edit holes" && <div className="pin-group"><ListRow title="Hole by hole" onClick={() => switchEntryMode("hole")} /><ListRow title="Spreadsheet" onClick={() => switchEntryMode("table")} /></div>}
      {sheet === "Classification" && <div className="segmented-control" role="group" aria-label="Classification">{(["casual", "competitive", "tournament"] as const).map((classification) => <button className="segment" key={classification} aria-pressed={round.classification === classification} onClick={() => { setRound((current) => ({ ...current, classification })); save(() => updateRoundDetails(round.id, { classification })); setSheet(""); }}>{classification[0].toUpperCase() + classification.slice(1)}</button>)}</div>}
      {sheet === "Round notes" && <label className="field"><span>Round notes</span><textarea value={round.notes} rows={4} maxLength={2000} onChange={(event) => { const notes = event.target.value; setRound((current) => ({ ...current, notes })); save(() => updateRoundDetails(round.id, { notes })); }} /></label>}
      {sheet === "More" && <div className="form-stack">
        {syncState.startsWith("Could") && <InlineNotice tone="warning">{syncState}{blocked && <Button tone="quiet" onClick={() => void drain()}>Retry save</Button>}</InlineNotice>}
        <ListRow title="Spreadsheet" onClick={() => switchEntryMode("table")} />
        <ListRow title="Shots" onClick={() => setSheet("Shots")} />
        <label className="field"><span>Recording style</span><select value={style} onChange={(event) => {
          const recordingStyle = event.target.value as RecordingStyle;
          setStyle(recordingStyle);
          save(() => updateRoundDetails(round.id, { recordingStyle }));
          setSheet("");
        }}>{recordingStyles.map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
        <NumberEntry label="Putts" value={hole.putts} min={0} max={99} onChange={(putts) => record({ putts })} />
        {!isTournament && <>
          {preferredFields.map(({ node }) => node)}
          <details className="course-details"><summary>Show fields on recorder</summary>
            {preferredFields.map(({ id, label }) => <label className="pin-row" key={id}><span>{label}</span>
              <input type="checkbox" aria-label={`Show ${label} on recorder`} checked={pinned(id)} onChange={(event) => pinField(id, event.target.checked)} />
            </label>)}
          </details>
          <label className="field"><span>Hole note</span><textarea rows={3} maxLength={180} value={hole.note} onChange={(event) => record({ note: event.target.value })} /></label>
        </>}
        <button className="button button--secondary" disabled={!undoState} onClick={() => { undo(); setSheet(""); }}>Undo Last Change</button>
        {round.status !== "complete" && <button className="button button--quiet" disabled={!recorded || blocked} onClick={() => void finish()}>Finish round</button>}
      </div>}
    </Dialog>}
  </>;
}
