import { useEffect, useRef, useState, type ReactNode } from "react";
import type { HoleRecord, Round } from "../../domain/types";
import { Icon, SignedScore } from "../common";
import { Button, Tile } from "../ui/primitives";
import { scoreRelation } from "../ui/scorecard";
import { getScoreToPar } from "../../stats/engine";

export type HolePatch = Partial<Omit<HoleRecord, "number">>;
export const tooManyPutts = ({ putts, score }: HoleRecord) => putts !== null && score !== null && putts > score;
const scores = [1, 2, 3, 4, 5, 6, 7, 8, 9];

function ExactPutts({ value, onChange }: { value: number | null; onChange: (value: number | null) => void }) {
  const [focused, setFocused] = useState(false);
  return <label className="play-recorder__putt-other">
    <input type="number" inputMode="numeric" min={0} max={99} aria-label="Exact putts" placeholder="4+"
      value={value !== null && (value >= 4 || focused) ? value : ""}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      onChange={(event) => {
        if (event.target.validity.valid) onChange(event.target.value === "" ? null : Number(event.target.value));
      }} />
  </label>;
}

export function HoleEntry({ round, order, index, tournament, status, canUndo, blocked, onRetry, onRecord, onSelect, onBack, onNext, onMore, onUndo, children }: {
  round: Round; order: number[]; index: number; tournament: boolean; status: string; canUndo: boolean; blocked: boolean;
  onRetry: () => void; onRecord: (changes: HolePatch) => void; onSelect: (index: number) => void;
  onBack: () => void; onNext: () => void; onMore: () => void; onUndo: () => void; children?: ReactNode;
}) {
  const gesture = useRef<{ x: number; y: number } | null>(null);
  const swallowClick = useRef(false);
  const strip = useRef<HTMLDivElement>(null);
  const hole = round.holes[index];
  const position = order.indexOf(index);
  const recorded = order.filter((i) => round.holes[i].played).length;
  const next = order[position + 1];
  const previous = order[position - 1];
  const running = tournament ? null : getScoreToPar(round);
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

  function move(by: number) {
    const destination = order[position + by];
    if (destination !== undefined) onSelect(destination);
  }

  return <div className="play-recorder"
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
      <div><h1>{round.courseName}</h1><p>{[round.teeName, tournament ? "Tournament mode" : null].filter(Boolean).join(" · ") || "Round in progress"}</p></div>
      <span className="play-recorder__progress">{recorded}<span> / {order.length}</span></span>
    </header>
    <div className="play-recorder__main pin-instrument__main" key={index}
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
        <div><h2 className="pin-hole-label">Hole {hole.number}</h2><p>{metadata}</p></div>
        <div className="play-recorder__hole-nav">
          <button type="button" className="icon-button play-recorder__previous" aria-label="Previous hole" disabled={previous === undefined} onClick={() => move(-1)}><Icon name="chevron" size={19} /></button>
          <button type="button" className="icon-button" aria-label="Go to next hole" disabled={next === undefined} onClick={() => move(1)}><Icon name="chevron" size={19} /></button>
        </div>
      </div>
      <div className="play-recorder__fields">
        <div className="play-recorder__stroke">
          <div className="play-recorder__reading"><label><span>Strokes</span><input type="number" min={1} max={99} inputMode="numeric" placeholder="–" aria-label="Strokes on this Hole" value={hole.score ?? ""} onChange={(event) => {
            if (event.target.validity.valid) onRecord({ score: event.target.value === "" ? null : Number(event.target.value) });
          }} /></label><div className="play-recorder__stepper">
            <button type="button" aria-label="Decrease strokes" disabled={hole.score === null || hole.score <= 1} onClick={() => onRecord({ score: (hole.score ?? 2) - 1 })}>−</button>
            <button type="button" aria-label="Increase strokes" disabled={hole.score === 99} onClick={() => onRecord({ score: (hole.score ?? 0) + 1 })}>+</button>
          </div></div>
          <div className="play-recorder__pad" role="group" aria-label="Stroke shortcuts">
            {scores.map((score) => <Tile key={score} selected={hole.score === score} aria-label={`Set ${score} ${score === 1 ? "stroke" : "strokes"}`} onClick={() => onRecord({ score })}>{score}</Tile>)}
          </div>
        </div>
        <div className="play-recorder__putts">
          <div className="play-recorder__field-heading"><strong>Putts</strong>{tooManyPutts(hole) && <span className="form-error" role="status">Putts exceed strokes</span>}</div>
          <div className="play-recorder__putt-pad" role="group" aria-label="Putts">
            {[0, 1, 2, 3].map((putts) => <Tile key={putts} aria-label={`Set ${putts} putts`} selected={hole.putts === putts} onClick={() => onRecord({ putts: hole.putts === putts ? null : putts })}>{putts}</Tile>)}
            <ExactPutts value={hole.putts} onChange={(putts) => onRecord({ putts })} />
          </div>
        </div>
        {!tournament && <div className="play-recorder__stats">
          {(hole.par === 4 || hole.par === 5) && <div className="play-recorder__field"><strong>Fairway</strong><div className="play-recorder__choices" role="group" aria-label="Fairway result">
            {(["left", "hit", "right"] as const).map((value) => <Tile key={value} selected={hole.fairway === value} onClick={() => onRecord({ fairway: hole.fairway === value ? null : value })}>{value[0].toUpperCase() + value.slice(1)}</Tile>)}
          </div></div>}
          <div className="play-recorder__field"><strong>Green in regulation</strong><div className="play-recorder__choices" role="group" aria-label="Green in Regulation">
            {[true, false].map((value) => <Tile key={String(value)} selected={hole.greenInRegulation === value} onClick={() => onRecord({ greenInRegulation: hole.greenInRegulation === value ? null : value, approachMiss: null })}>{value ? "Yes" : "No"}</Tile>)}
          </div></div>
          {children}
        </div>}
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
            data-recorded={item.played} data-relation={relation} onClick={() => onSelect(i)}>
            <span>{item.number}</span><b>{tournament ? item.played ? "✓" : "·" : item.score ?? (item.played ? "✓" : "·")}</b>
          </button>;
        })}
    </div>
    {!tournament && <table className="play-recorder__live-card" aria-label="Live scorecard">
      <thead><tr><th scope="col">Hole</th><th scope="col">Par</th><th scope="col">Strokes</th><th scope="col">Putts</th><th scope="col">GIR</th></tr></thead>
      <tbody>{order.map((i) => {
        const item = round.holes[i];
        return <tr key={i} data-current={i === index || undefined}>
          <th scope="row">{item.number}</th><td>{item.par ?? "—"}</td><td>{item.score ?? "—"}</td><td>{item.putts ?? "—"}</td><td>{item.greenInRegulation === null ? "—" : item.greenInRegulation ? "Yes" : "No"}</td>
        </tr>;
      })}</tbody>
    </table>}
    </aside>
    <div className={blocked ? "play-recorder__error" : "sr-only"}><span role="status">{status}</span>
      {blocked && <Button tone="quiet" onClick={onRetry}>Retry save</Button>}
    </div>
    <footer className="play-recorder__footer">
      <Button tone="quiet" onClick={onMore}>More</Button>
      <Button tone="quiet" onClick={onUndo} disabled={!canUndo}>Undo</Button>
      <Button onClick={onNext} disabled={blocked || (next === undefined && round.status !== "complete" && !recorded)}>{next !== undefined ? "Next hole" : round.status === "complete" ? "Done" : "Finish round"}</Button>
    </footer>
  </div>;
}
