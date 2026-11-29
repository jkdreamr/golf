import { useEffect, useRef, useState, type ReactNode } from "react";
import { Ellipsis, Undo2 } from "lucide-react";
import type { HoleRecord, RecordingStyle, Round } from "../../domain/types";
import { Icon, SignedScore } from "../common";
import { Button } from "../ui/primitives";
import { getScoreToPar } from "../../stats/engine";
import { RecorderCourse, useRecorderPack } from "./recorder-course";
import { ShotWarnings } from "./shots";

export type HolePatch = Partial<Omit<HoleRecord, "number">>;
export const tooManyPutts = ({ putts, score }: HoleRecord) => putts !== null && score !== null && putts > score;
export function seededStrokes({ fairway, greenInRegulation, par, putts }: HoleRecord) {
  const entered = fairway !== null || putts !== null || greenInRegulation !== null;
  if (!entered) return null;
  const base = par !== null && greenInRegulation !== null ? par - (greenInRegulation ? 2 : 1) : 1;
  return Math.min(99, Math.max(1, base + (putts ?? 0)));
}

const scoreNames: Record<number, string> = {
  [-3]: "Albatross", [-2]: "Eagle", [-1]: "Birdie", 0: "Par", 1: "Bogey", 2: "Double Bogey", 3: "Triple Bogey",
};

function PocketScore({ score, par, blocked, onScore }: { score: number | null; par: number | null; blocked: boolean; onScore: (value: number) => void }) {
  const [draft, setDraft] = useState<number>();
  const value = draft ?? Math.max(1, Math.min(15, score ?? par ?? 4));
  return <div className="pocket-score" role="group" aria-label="Strokes">
    <button type="button" className="pocket-score__reading" aria-label={`Record ${value} ${value === 1 ? "stroke" : "strokes"}`}
      disabled={blocked} onClick={() => { setDraft(undefined); onScore(value); }}>
      <strong>{value}</strong><span>{score === value ? "Recorded" : "Tap to score"}</span>
    </button>
    <div className="play-recorder__stepper">
      <button type="button" aria-label="Decrease strokes" disabled={blocked || value <= 1} onClick={() => setDraft(value - 1)}>−</button>
      <button type="button" aria-label="Increase strokes" disabled={blocked || value >= 15} onClick={() => setDraft(value + 1)}>+</button>
    </div>
  </div>;
}

export function HoleEntry({ round, order, index, tournament, status, canUndo, blocked, style, preferredFields, onPocketScore, onShots, onRetry, onRecord, onSelect, onBack, onNext, onMore, onUndo }: {
  round: Round; order: number[]; index: number; tournament: boolean; status: string; canUndo: boolean; blocked: boolean;
  onRetry: () => void; onRecord: (changes: HolePatch) => void; onSelect: (index: number) => void;
  onBack: () => void; onNext: () => void; onMore: () => void; onUndo: () => void;
  style: RecordingStyle; preferredFields: ReactNode[]; onPocketScore: (score: number) => void;
  onShots: () => void;
}) {
  const gesture = useRef<{ x: number; y: number } | null>(null);
  const swallowClick = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const puttControl = useRef<HTMLButtonElement>(null);
  const holeStrip = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef(false);
  const [complete, setComplete] = useState<number>();
  const [flight, setFlight] = useState<number>();
  const [editingScore, setEditingScore] = useState(false);
  const pack = useRecorderPack(round.catalogCourseId);
  const hole = round.holes[index];
  const pocket = style === "pocket";
  const puttLabel = hole.putts === null ? "1 Putt" : `${hole.putts} ${hole.putts === 1 ? "Putt" : "Putts"}`;
  const map = pack?.holes.find((item) => item.number === hole.number);
  const score = hole.score ?? (!pocket && !tournament && round.status === "in-progress" ? seededStrokes(hole) : null);
  const suggestedScore = hole.score === null && score !== null;
  const finished = complete === index && score !== null;
  const result = finished ? score : null;
  const delta = finished && !tournament && hole.par !== null ? score - hole.par : null;
  const resultName = delta === null ? `Hole ${hole.number}` : scoreNames[delta] ?? `${delta > 0 ? "+" : "−"}${Math.abs(delta)} to Par`;
  const position = order.indexOf(index);
  const recorded = order.filter((i) => round.holes[i].played).length;
  const next = order[position + 1];
  const previous = order[position - 1];
  const running = tournament ? null : getScoreToPar(round);
  const roundMetadata = [round.teeName, tournament ? "Tournament mode" : null, pocket ? "Pocket" : style === "detailed" ? "Detailed" : null].filter(Boolean).join(" · ");
  const metadata = [hole.par === null ? "Par unknown" : `Par ${hole.par}`, hole.yardage === null ? null : `${hole.yardage} yd`].filter(Boolean).join(" · ");
  useEffect(() => {
    if (flight === index || restoreFocus.current) {
      restoreFocus.current = false;
      heading.current?.focus({ preventScroll: true });
    }
  }, [flight, index, canUndo]);
  useEffect(() => {
    const strip = holeStrip.current;
    const current = strip?.querySelector<HTMLElement>("[aria-current=step]");
    if (strip && current) strip.scrollLeft = current.offsetLeft - (strip.clientWidth - current.offsetWidth) / 2;
  }, [index]);

  function select(destination: number) {
    if (destination === index) return;
    setComplete(undefined);
    setFlight(undefined);
    setEditingScore(false);
    onSelect(destination);
  }

  function move(by: number) {
    const destination = order[position + by];
    if (destination !== undefined) select(destination);
  }

  function advance() {
    if (!finished && round.status === "in-progress" && score !== null && !tooManyPutts({ ...hole, score })) {
      if (hole.score === null) onRecord({ score });
      setComplete(index);
      return;
    }
    if (finished && next !== undefined) setFlight(next);
    setComplete(undefined);
    setEditingScore(false);
    onNext();
  }

  function undo() {
    setComplete(undefined);
    setFlight(undefined);
    restoreFocus.current = true;
    onUndo();
    heading.current?.focus({ preventScroll: true });
  }

  const invalidPutts = tooManyPutts({ ...hole, score });
  const finishAllowed = round.status === "in-progress" && score !== null;
  const skipping = !finished && score === null && next !== undefined && round.status === "in-progress";
  const primary = skipping ? "Skip hole" : finished || !finishAllowed ? next !== undefined ? "Next hole" : round.status === "complete" ? "Done" : "Finish round" : "Finish hole";
  return <div className="play-recorder" data-hole-complete={finished || undefined} data-style={style}
    onKeyDown={(event) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey
        || (event.target as HTMLElement).closest("input, textarea, select, [contenteditable]")) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        move(event.key === "ArrowLeft" ? -1 : 1);
      }
    }}>
    <header className="play-recorder__bar">
      <button type="button" className="icon-button" aria-label="Close round" onClick={onBack}><Icon name="close" size={20} /></button>
      <div><h1>{round.courseName}</h1>{roundMetadata && <p>{roundMetadata}</p>}</div>
      <div className="play-recorder__tools">
        <button type="button" className="play-recorder__tool" aria-label="Undo" onClick={undo} disabled={!canUndo}><Undo2 size={20} aria-hidden="true" /></button>
        <button type="button" className="play-recorder__tool" aria-label="More" onClick={() => { setComplete(undefined); onMore(); }}><Ellipsis size={20} aria-hidden="true" /></button>
      </div>
    </header>
    <div className="play-recorder__main" key={index}
      onPointerDown={(event) => {
        swallowClick.current = false;
        if (event.pointerType !== "mouse" && !(event.target as HTMLElement).closest("input, select, textarea, .play-recorder__holes")) gesture.current = { x: event.clientX, y: event.clientY };
      }}
      onPointerCancel={() => { gesture.current = null; }}
      onPointerUp={(event) => {
        const start = gesture.current;
        gesture.current = null;
        if (!start) return;
        const distance = event.clientX - start.x;
        if (Math.abs(distance) < 48 || Math.abs(distance) < Math.abs(event.clientY - start.y) * 1.4) return;
        swallowClick.current = true;
        move(distance < 0 ? 1 : -1);
      }}
      onClickCapture={(event) => {
        if (!swallowClick.current) return;
        swallowClick.current = false;
        event.preventDefault();
        event.stopPropagation();
      }}>
      <div className="play-recorder__hole">
        <div className="play-recorder__heading">
          <h2 className="pin-hole-label" tabIndex={-1} ref={heading}>{finished ? resultName : `Hole ${hole.number}`}</h2>
          {finished && <p className="play-recorder__complete-label">Hole {hole.number} complete</p>}
          <p>{metadata}</p>
        </div>
        {previous !== undefined && <button type="button" className="icon-button play-recorder__previous" aria-label="Previous hole" onClick={() => move(-1)}><Icon name="chevron" size={19} /></button>}
      </div>
      <RecorderCourse hole={hole} map={map} result={result} tournament={tournament} flying={flight === index}
        onEdit={pocket ? undefined : onRecord} onRemoveLastPutt={() => puttControl.current?.focus({ preventScroll: true })}/>
      <div className="play-recorder__holes" role="group" aria-label="Holes" ref={holeStrip}>
        {order.map((i) => {
          const item = round.holes[i];
          return <button type="button" key={i} aria-current={i === index ? "step" : undefined}
            aria-label={`Go to hole ${item.number}, ${item.played ? "recorded" : "not entered"}`}
            data-recorded={item.played} onClick={() => select(i)} />;
        })}
      </div>
      <div className="play-recorder__fields">
        {pocket ? <PocketScore score={hole.score} par={hole.par} blocked={blocked} onScore={(value) => {
          if (next !== undefined) setFlight(next);
          onPocketScore(value);
        }} /> : finished ? <p className="play-recorder__receipt" role="status">
          <span className="sr-only">Hole complete{delta !== null ? `: ${resultName}` : ""}. </span>
          <strong>{score} {score === 1 ? "Stroke" : "Strokes"}</strong>
          {hole.putts !== null && <span>{hole.putts} {hole.putts === 1 ? "Putt" : "Putts"}</span>}
        </p> : <>
          <div className="play-recorder__reading"><label><input type="number" min={1} max={99} inputMode="numeric" placeholder={score === null ? "–" : String(score)} aria-label="Strokes on this Hole" value={hole.score ?? (editingScore ? "" : score ?? "")}
            data-double-digit={score !== null && score >= 10 || undefined}
            data-suggested={suggestedScore || undefined}
            onFocus={() => setEditingScore(true)} onBlur={() => setEditingScore(false)} onChange={(event) => {
            if (event.target.validity.valid) onRecord({ score: event.target.value === "" ? null : Number(event.target.value) });
          }} /><span>{suggestedScore ? "Suggested" : "Strokes"}</span></label><div className="play-recorder__stepper">
            <button type="button" aria-label="Decrease strokes" disabled={score === null || score <= 1} onClick={() => onRecord({ score: (score ?? 2) - 1 })}>−</button>
            <button type="button" aria-label="Increase strokes" disabled={score === 99} onClick={() => onRecord({ score: (score ?? 0) + 1 })}>+</button>
          </div></div>
          <button type="button" className="button play-recorder__putts" ref={puttControl}
            data-recorded={hole.putts !== null || undefined}
            aria-label={hole.putts === null ? "Add a putt" : `${puttLabel}, add a putt`} disabled={hole.putts === 99}
            onClick={() => onRecord({ putts: (hole.putts ?? 0) + 1 })}><span aria-hidden="true">+</span> {puttLabel}</button>
        </>}
        {invalidPutts && <span className="form-error play-recorder__putt-error" role="status">Putts exceed strokes</span>}
        {!pocket && !finished && (preferredFields.length > 0 || style === "detailed") && <div className="play-recorder__preferred">
          {style === "detailed" && <>
            <Button tone="secondary" onClick={onShots}>Shots{hole.shots?.length ? ` (${hole.shots.length})` : ""}</Button>
            {!tournament && <ShotWarnings hole={hole} />}
          </>}
          {preferredFields}
        </div>}
      </div>
    </div>
    <aside className="play-recorder__inspector" aria-label="Round progress">
      <div className="play-recorder__inspector-header">
        <h2>Scorecard</h2>
        {running !== null && <strong aria-label="Running score to par"><SignedScore score={running} /></strong>}
      </div>
    {!tournament && <details className="play-recorder__live-card">
      <summary>Live scorecard</summary>
      <div><table aria-label="Live scorecard">
      <thead><tr><th scope="col">Hole</th><th scope="col">Par</th><th scope="col">Strokes</th><th scope="col">Putts</th><th scope="col">GIR</th></tr></thead>
      <tbody>{order.map((i) => {
        const item = round.holes[i];
        return <tr key={i} data-current={i === index || undefined}>
          <th scope="row">{item.number}</th><td>{item.par ?? "—"}</td><td>{item.score ?? "—"}</td><td>{item.putts ?? "—"}</td><td>{item.greenInRegulation === null ? "—" : item.greenInRegulation ? "Yes" : "No"}</td>
        </tr>;
      })}</tbody>
      </table></div>
    </details>}
    </aside>
    <div className={blocked ? "play-recorder__error" : "sr-only"}><span role="status">{status}</span>
      {blocked && <Button tone="quiet" onClick={onRetry}>Retry save</Button>}
    </div>
    {(!pocket || next === undefined) && <footer className="play-recorder__footer">
      {pocket ? <Button onClick={onNext} disabled={blocked || !recorded || invalidPutts}>Finish round</Button> :
      <Button tone={skipping ? "secondary" : "primary"} onClick={advance} disabled={blocked || (!finished && finishAllowed && invalidPutts) || (next === undefined && round.status !== "complete" && !recorded)}>{primary}</Button>
      }
    </footer>}
  </div>;
}
