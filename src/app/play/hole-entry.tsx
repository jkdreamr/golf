import { useEffect, useRef, useState } from "react";
import type { HoleRecord, Round } from "../../domain/types";
import { Icon, SignedScore } from "../common";
import { Button } from "../ui/primitives";
import { scoreRelation } from "../ui/scorecard";
import { getScoreToPar } from "../../stats/engine";
import { RecorderCourse, useRecorderPack } from "./recorder-course";

export type HolePatch = Partial<Omit<HoleRecord, "number">>;
export const tooManyPutts = ({ putts, score }: HoleRecord) => putts !== null && score !== null && putts > score;
export function seededStrokes({ fairway, greenInRegulation, par, putts }: HoleRecord) {
  const entered = fairway !== null || putts !== null || greenInRegulation !== null;
  if (!entered) return null;
  const base = par !== null && greenInRegulation !== null ? par - (greenInRegulation ? 2 : 1) : 1;
  return Math.min(99, Math.max(1, base + (putts ?? 0)));
}

export function HoleEntry({ round, order, index, tournament, status, canUndo, blocked, onRetry, onRecord, onSelect, onBack, onNext, onMore, onUndo }: {
  round: Round; order: number[]; index: number; tournament: boolean; status: string; canUndo: boolean; blocked: boolean;
  onRetry: () => void; onRecord: (changes: HolePatch) => void; onSelect: (index: number) => void;
  onBack: () => void; onNext: () => void; onMore: () => void; onUndo: () => void;
}) {
  const gesture = useRef<{ x: number; y: number } | null>(null);
  const swallowClick = useRef(false);
  const strip = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [complete, setComplete] = useState<number>();
  const [flight, setFlight] = useState<number>();
  const [editingScore, setEditingScore] = useState(false);
  const pack = useRecorderPack(round.catalogCourseId);
  const hole = round.holes[index];
  const map = pack?.holes.find((item) => item.number === hole.number);
  const score = hole.score ?? (!tournament && round.status === "in-progress" ? seededStrokes(hole) : null);
  const finished = complete === index && score !== null;
  const result = finished ? (tournament || hole.par === null ? String(score) : score === hole.par ? "E" : score > hole.par ? `+${score - hole.par}` : `−${hole.par - score}`) : null;
  const position = order.indexOf(index);
  const recorded = order.filter((i) => round.holes[i].played).length;
  const next = order[position + 1];
  const previous = order[position - 1];
  const running = tournament ? null : getScoreToPar(round);
  const roundMetadata = [round.teeName, tournament ? "Tournament mode" : null].filter(Boolean).join(" · ");
  const metadata = [hole.par === null ? "Par unknown" : `Par ${hole.par}`, hole.yardage === null ? null : `${hole.yardage} yd`].filter(Boolean).join(" · ");
  useEffect(() => {
    const element = strip.current;
    if (!element || element.scrollWidth <= element.clientWidth) return;
    const current = element.querySelector('[aria-current="step"]');
    if (current) {
      const scroll = element.getBoundingClientRect();
      const child = current.getBoundingClientRect();
      if (child.left < scroll.left || child.right > scroll.right) {
        element.scrollLeft += child.left - scroll.left - (scroll.width - child.width) / 2;
      }
    }
  }, [index]);
  useEffect(() => {
    if (flight === index) heading.current?.focus({ preventScroll: true });
  }, [flight, index]);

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
    onUndo();
  }

  const invalidPutts = tooManyPutts({ ...hole, score });
  const finishAllowed = round.status === "in-progress" && score !== null;
  const primary = finished || !finishAllowed ? next !== undefined ? "Next hole" : round.status === "complete" ? "Done" : "Finish round" : "Finish hole";
  return <div className="play-recorder" data-hole-complete={finished || undefined}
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
      <span className="play-recorder__progress">{recorded}<span> / {order.length}</span></span>
    </header>
    <div className="play-recorder__main" key={index}
      onPointerDown={(event) => {
        swallowClick.current = false;
        if (event.pointerType !== "mouse" && !(event.target as HTMLElement).closest("input, select, textarea")) gesture.current = { x: event.clientX, y: event.clientY };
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
        <div><h2 className="pin-hole-label" tabIndex={-1} ref={heading}>Hole {hole.number}</h2><p>{metadata}</p></div>
        {previous !== undefined && <button type="button" className="icon-button play-recorder__previous" aria-label="Previous hole" onClick={() => move(-1)}><Icon name="chevron" size={19} /></button>}
      </div>
      <RecorderCourse hole={hole} map={map} result={result} tournament={tournament} flying={flight === index} onEdit={onRecord}/>
      <div className="play-recorder__fields">
        {finished ? <p className="play-recorder__receipt" role="status"><strong>Hole complete</strong><span>{score} {score === 1 ? "stroke" : "strokes"}</span></p> : <>
          <div className="play-recorder__reading"><label><input type="number" min={1} max={99} inputMode="numeric" placeholder={score === null ? "–" : String(score)} aria-label="Strokes on this Hole" value={hole.score ?? (editingScore ? "" : score ?? "")}
            onFocus={() => setEditingScore(true)} onBlur={() => setEditingScore(false)} onChange={(event) => {
            if (event.target.validity.valid) onRecord({ score: event.target.value === "" ? null : Number(event.target.value) });
          }} /><span>Strokes</span></label><div className="play-recorder__stepper">
            <button type="button" aria-label="Decrease strokes" disabled={score === null || score <= 1} onClick={() => onRecord({ score: (score ?? 2) - 1 })}>−</button>
            <button type="button" aria-label="Increase strokes" disabled={score === 99} onClick={() => onRecord({ score: (score ?? 0) + 1 })}>+</button>
          </div></div>
          <div className="play-recorder__putts" role="group" aria-label="Putts">
            {hole.putts !== null && <button type="button" className="icon-button" aria-label="Remove a putt" disabled={hole.putts === 0} onClick={() => onRecord({ putts: Math.max(0, (hole.putts ?? 0) - 1) })}>−</button>}
            {hole.putts !== null && <output aria-label="Recorded putts">{hole.putts}</output>}
            <Button tone="quiet" aria-label="+1 Putt" disabled={hole.putts === 99} onClick={() => onRecord({ putts: (hole.putts ?? 0) + 1 })}>+1 Putt</Button>
          </div>
        </>}
        {invalidPutts && <span className="form-error play-recorder__putt-error" role="status">Putts exceed strokes</span>}
      </div>
    </div>
    <aside className="play-recorder__inspector" aria-label="Round progress">
      <div className="play-recorder__inspector-header">
        <h2>Scorecard</h2>
        {running !== null && <strong aria-label="Running score to par"><SignedScore score={running} /></strong>}
      </div>
    <div className="play-recorder__holes" ref={strip} role="group" aria-label="Holes">
        {order.map((i) => {
          const item = round.holes[i];
          const relation = tournament ? "unknown" : scoreRelation(item.score, item.par);
          return <button type="button" key={i} aria-current={i === index ? "step" : undefined}
            aria-label={`Go to hole ${item.number}, ${item.played ? "recorded" : "not entered"}`}
            data-recorded={item.played} data-relation={relation} onClick={() => select(i)}>
            <span>{item.number}</span><b>{tournament ? item.played ? "✓" : "·" : item.score ?? (item.played ? "✓" : "·")}</b>
          </button>;
        })}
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
    <footer className="play-recorder__footer">
      <Button tone="quiet" onClick={() => { setComplete(undefined); onMore(); }}>More</Button>
      <Button tone="quiet" onClick={undo} disabled={!canUndo}>Undo</Button>
      <Button onClick={advance} disabled={blocked || (!finished && finishAllowed && invalidPutts) || (next === undefined && round.status !== "complete" && !recorded)}>{primary}</Button>
    </footer>
  </div>;
}
