import { useState } from "react";
import { Share } from "lucide-react";
import type { HoleRecord, Round } from "../../domain/types";
import { getScoreToPar, summarizePerformance } from "../../stats/engine";
import { Icon, SignedScore, formatDate } from "../common";
import { Button, Segmented } from "../ui/primitives";
import { scoreRelation } from "../ui/scorecard";
import { RoundSignature } from "../viz";
import { RoundReceipt } from "../viz/round-signature";
import { RecorderCourse, useRecorderPack } from "./recorder-course";

const metrics = [
  { id: "score", label: "Score" }, { id: "putts", label: "Putts" }, { id: "gir", label: "GIR" },
  { id: "fairway", label: "Fairways" }, { id: "penalties", label: "Penalties" }
];
const missing = "—";

function measurement(hole: HoleRecord, metric: string) {
  if (!hole.played) return null;
  if (metric === "score" || metric === "putts" || metric === "penalties") return hole[metric];
  if (metric === "gir") return hole.greenInRegulation;
  if (metric === "fairway") return hole.par === 4 || hole.par === 5 ? hole.fairway : null;
  return hole.customValues[metric.slice(7)] ?? null;
}

function displayMeasurement(value: ReturnType<typeof measurement>, metric: string): string {
  if (value === null || value === "") return missing;
  if (typeof value === "boolean") return value ? "✓" : "×";
  if (metric === "fairway") return value === "hit" ? "✓" : "×";
  return String(value);
}

function totals(holes: HoleRecord[], metric: string): string {
  const values = holes.map((hole) => measurement(hole, metric)).filter((value) => value !== null && value !== "");
  if (!values.length) return missing;
  if (metric === "score" || metric === "putts" || metric === "penalties") return String(values.reduce<number>((sum, value) => sum + Number(value), 0));
  if (metric === "fairway" || typeof values[0] === "boolean") return `${values.filter((value) => value === true || value === "hit").length}/${values.length}`;
  return `${values.length} entered`;
}

function sourceFacts(hole: HoleRecord, round: Round) {
  return [
    { label: "Strokes", value: hole.score },
    { label: "Putts", value: hole.putts },
    { label: "Penalties", value: hole.penalties },
    { label: "Fairway", value: hole.fairway },
    { label: "Green in regulation", value: hole.greenInRegulation },
    { label: "Approach miss", value: hole.approachMiss },
    ...round.templateFields.map((field) => ({
      label: field.label, value: hole.customValues[field.id] !== null && hole.customValues[field.id] !== undefined && field.unit
        ? `${hole.customValues[field.id]} ${field.unit}` : hole.customValues[field.id]
    }))
  ].filter(({ value }) => value !== null && value !== undefined && value !== "");
}

export function RoundReview({ round, selected, onSelect, complete, onBack, onEdit, onNotes, onClassify, onShots }: {
  round: Round; selected: number; onSelect: (index: number) => void; complete: boolean;
  onBack: () => void; onEdit: () => void; onNotes: () => void; onClassify: () => void;
  onShots: () => void;
}) {
  const front = round.holes.slice(0, 9);
  const back = round.holes.slice(9);
  const hole = round.holes[selected];
  const sceneHole = hole.played ? hole : round.holes.findLast((item) => item.played) ?? hole;
  const terrainMap = useRecorderPack(complete ? round.catalogCourseId : undefined)?.holes.find((item) => item.number === sceneHole.number);
  const sections = [
    { id: "front", label: "Front nine", short: "Out", holes: front, offset: 0 },
    { id: "back", label: "Back nine", short: "In", holes: back, offset: 9 }
  ].filter((nine) => nine.holes.length);
  const [metricId, setMetric] = useState("score");
  const [receiptOpen, setReceiptOpen] = useState(false);
  const allMetrics = [...metrics, ...round.templateFields.map((field) => ({ id: "custom:" + field.id, label: field.label }))];
  const label = allMetrics.find((metric) => metric.id === metricId)?.label ?? "Score";
  const summary = summarizePerformance([round]);
  const paired = round.holes.filter((item) => item.played && item.score !== null && item.par !== null).length;
  const relative = getScoreToPar(round);
  const exceptional = [
    { relation: "albatross", label: "albatross", plural: "albatrosses" },
    { relation: "eagle", label: "eagle", plural: "eagles" },
    { relation: "birdie", label: "birdie", plural: "birdies" }
  ].flatMap(({ relation, label: singular, plural }) => {
    const count = round.holes.filter((item) => item.played && scoreRelation(item.score, item.par) === relation).length;
    return count ? [`${count} ${count === 1 ? singular : plural}`] : [];
  });
  const facts = sourceFacts(hole, round);
  const currentNine = selected < 9 ? "front" : "back";

  function selectNine(key: string) {
    const nine = sections.find((item) => item.id === key);
    if (nine) onSelect(nine.offset + Math.max(0, nine.holes.findIndex((item) => item.played)));
  }

  const holeDetails = <aside className="play-review__inspector" aria-label="Selected hole">
    <div><h2>Hole {hole.number}</h2><p>{[hole.par === null ? "Par unknown" : `Par ${hole.par}`, hole.yardage === null ? null : `${hole.yardage} yd`].filter(Boolean).join(" · ")}</p></div>
    {facts.length > 0 ? <dl>{facts.map(({ label, value }, index) => <div key={index}><dt>{label}</dt><dd>{typeof value === "boolean" ? value ? "Yes" : "No" : value}</dd></div>)}</dl>
      : <p>{hole.played ? "No measurements entered" : "Not entered"}</p>}
    {!complete && <Button tone="secondary" onClick={onShots}>Shots{hole.shots?.length ? ` (${hole.shots.length})` : ""}</Button>}
  </aside>;

  return <article className={`play-review ${complete ? "play-review--completion" : ""}`}>
    {complete ? <header className="play-summary__heading" tabIndex={-1}>
      <div className="play-summary__actions"><p>Round complete</p>
        <button type="button" className="icon-button" aria-label="Share round receipt" onClick={() => setReceiptOpen(true)}><Share size={20} aria-hidden="true" /></button>
      </div>
      <h1>{summary.scoring.recorded ? `${summary.scoring.total} Strokes` : "Strokes unknown"}</h1>
      <p>{round.courseName}{relative !== null && <> · <SignedScore score={relative} /> to par{paired < summary.scoring.recorded ? ` across ${paired} ${paired === 1 ? "hole" : "holes"}` : ""}</>}</p>
      <p className="play-summary__scope">{summary.holesPlayed} {summary.holesPlayed === 1 ? "hole" : "holes"} played</p>
      {exceptional.length > 0 && <p className="play-review__highlights">{exceptional.map((entry) => <span key={entry}>{entry}</span>)}</p>}
    </header> : <header className="play-review__header">
      <div><Button tone="quiet" className="play-review__back" onClick={onBack}><Icon name="chevron" size={17} />Back</Button>
        <h1>{round.courseName}</h1>
        <p>{round.teeName && `${round.teeName} · `}<time dateTime={round.startedAt}>{formatDate(round.startedAt)}</time></p>
      </div>
      {round.status === "complete" && <button type="button" className="icon-button" aria-label="Share round receipt" onClick={() => setReceiptOpen(true)}><Share size={20} aria-hidden="true" /></button>}
    </header>}
    {complete ? <div className="play-summary__terrain"><RecorderCourse hole={{ number: sceneHole.number, par: sceneHole.par, yardage: sceneHole.yardage }} map={terrainMap} /></div> : <div className="play-review__overview">
      <section className="play-review__score" aria-label="Round summary">
        <div className="play-review__result"><strong>{summary.scoring.recorded ? summary.scoring.total : missing}</strong>
          <div><b>{summary.scoring.recorded ? "Strokes" : "Strokes unknown"}</b>
            <span>{summary.holesPlayed} {summary.holesPlayed === 1 ? "hole" : "holes"} played</span></div>
        </div>
        {relative !== null && <div className="play-review__relative"><strong><SignedScore score={relative} /></strong><span>To par{paired < summary.scoring.recorded ? ` across ${paired} ${paired === 1 ? "hole" : "holes"}` : ""}</span></div>}
        {exceptional.length > 0 && <p className="play-review__highlights">{exceptional.map((entry) => <span key={entry}>{entry}</span>)}</p>}
      </section>
    </div>}
    <div className="play-review__body">
      <section className="play-card" aria-label="Living scorecard">
        <h2 className="play-card__heading">Scorecard</h2>
        {!complete && <div className="play-card__nines">
          {sections.length > 1 && <Segmented label="Choose nine" options={sections.map(({ id, label }) => ({ id, label }))} value={currentNine} onChange={selectNine} />}
        </div>}
        {sections.map((nine) => <div className="play-card__nine" key={nine.id} data-visible={nine.id === currentNine}>
          <h3>{nine.label}</h3>
          <div className="play-card__grid" role="group" aria-label={nine.label}>
            {nine.holes.map((item, offset) => {
              const index = nine.offset + offset;
              const value = measurement(item, metricId);
              const shown = displayMeasurement(value, metricId);
              const relation = metricId === "score" && item.played ? scoreRelation(item.score, item.par) : "unknown";
              const cell = `play-card__cell scorecard__cell--${relation === "albatross" ? "eagle" : relation}`;
              if (complete) return <span key={item.number} className={cell}><small>{item.number}</small><span title={shown}>{shown}</span></span>;
              return <button type="button" key={item.number} className={cell}
                aria-label={`Hole ${item.number}, ${label}: ${value === null || value === "" ? "not entered" : typeof value === "boolean" ? value ? "yes" : "no" : value}`}
                aria-pressed={index === selected} data-card-index={index} onClick={() => onSelect(index)}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                  const next = index + (event.key === "ArrowLeft" ? -1 : 1);
                  if (!round.holes[next]) return;
                  const card = event.currentTarget.closest(".play-card");
                  event.preventDefault();
                  onSelect(next);
                  requestAnimationFrame(() => card?.querySelector<HTMLButtonElement>(`[data-card-index="${next}"]`)?.focus());
                }}>
                <small>{item.number}</small><span title={shown}>{shown}</span>
              </button>;
            })}
          </div>
        </div>)}
        {!complete && <dl className="play-card__totals">
          {sections.length > 1 && sections.map((nine) => <div key={nine.id}><dt>{nine.short}</dt><dd>{totals(nine.holes, metricId)}</dd></div>)}
          <div><dt>{label === "Score" ? "Strokes" : label}</dt><dd>{totals(round.holes, metricId)}</dd></div>
        </dl>}
      </section>
      {complete ? <dl className="play-summary__metrics">
        <div><dt>Putts</dt><dd>{summary.putts.recorded ? summary.putts.total : missing}
          {summary.putts.recorded > 0 && summary.putts.recorded < summary.holesPlayed &&
            <small>{summary.putts.recorded} {summary.putts.recorded === 1 ? "hole" : "holes"}</small>}</dd></div>
        <div><dt>Fairways</dt><dd>{summary.fairways.recorded ? summary.fairways.hits : missing}
          {summary.fairways.recorded > 0 && <small>/ {summary.fairways.recorded}</small>}</dd></div>
        <div><dt>Greens</dt><dd>{summary.greens.recorded ? summary.greens.hits : missing}
          {summary.greens.recorded > 0 && <small>/ {summary.greens.recorded}</small>}</dd></div>
      </dl> : holeDetails}
    </div>
    <details className="pin-group play-review__more">
      <summary className="pin-row"><span>More</span><Icon name="chevron" size={16} /></summary>
      <label className="pin-row"><span>Scorecard metric</span><select value={metricId} onChange={(event) => setMetric(event.target.value)}>
        {allMetrics.map((metric) => <option key={metric.id} value={metric.id}>{metric.label}</option>)}
      </select></label>
      {hole.note && <p className="pin-row">{hole.note}</p>}
      {complete && <>
        <label className="field play-review__hole-picker"><span>Hole details</span><select value={selected} onChange={(event) => onSelect(Number(event.target.value))}>
          {round.holes.map((item, index) => <option key={item.number} value={index}>Hole {item.number}</option>)}
        </select></label>
        {holeDetails}<p className="pin-row">{round.teeName && `${round.teeName} · `}<time dateTime={round.startedAt}>{formatDate(round.startedAt)}</time></p>
      </>}
      {!complete && <>
        <button type="button" className="pin-row" onClick={onEdit}>Edit holes</button>
        <button type="button" className="pin-row" onClick={onNotes}>Round notes</button>
        <button type="button" className="pin-row" onClick={onClassify}>{round.classification[0].toUpperCase() + round.classification.slice(1)}</button>
      </>}
      <details>
        <summary className="pin-row">Round signature</summary>
        <RoundSignature round={round} selected={selected} onSelect={onSelect} />
      </details>
    </details>
    {complete && <footer className="play-summary__footer"><Button onClick={onBack}>Done</Button></footer>}
    {receiptOpen && <RoundReceipt round={round} onClose={() => setReceiptOpen(false)} />}
  </article>;
}
