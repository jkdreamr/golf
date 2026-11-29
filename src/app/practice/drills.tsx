import { useEffect, useState } from "react";
import type { PracticeAttempt, PracticeSession } from "../../domain/types";
import { approachTarget, upAndDownLie, type DrillProgress, type SetProgress } from "../../practice/plan";
import { PROTOCOLS, shortSwing } from "../../practice/protocols";
import { rateValue, summarizeDrill, type ComparableResult } from "../../practice/results";
import { Sheet } from "../ui/sheet";

export type AttemptDraft = Omit<PracticeAttempt, "id" | "createdAt">;

export interface PanelProps {
  session: PracticeSession;
  progress: DrillProgress;
  set: SetProgress;
  busy: boolean;
  previous: ComparableResult[];
  onSelectSet: (key: string) => void;
  record: (drafts: AttemptDraft[]) => void;
}

const fmt = (n: number | null) => n === null ? "—" : String(Math.round(n));

function draft(progress: DrillProgress, set: SetProgress, made: boolean | null, extra: Partial<AttemptDraft> & { measurements?: AttemptDraft["measurements"] } = {}): AttemptDraft {
  return {
    drillId: progress.drill.id, made, score: null, value: set.distance ?? null, unit: set.distance === undefined ? "" : "ft",
    target: set.label, note: "", ...extra, measurements: { set: set.key, ...(extra.measurements ?? {}) }
  };
}

function shouldKeepKey(event: KeyboardEvent) {
  const target = event.target;
  if ((event.key === "Enter" || event.key === " ") && target instanceof Element && target.closest("button, a, summary, [role=button]")) return true;
  return event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey
    || (target instanceof Element && !!target.closest("input, textarea, select, [contenteditable]"))
    || document.querySelectorAll("dialog[open]").length > 1;
}

function useKeys(map: Record<string, () => void>, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    function onKey(event: KeyboardEvent) {
      if (event.repeat || shouldKeepKey(event)) return;
      const action = map[event.key.toLowerCase()];
      if (action) { event.preventDefault(); action(); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
}

export function RepDots({ set, label }: { set: SetProgress; label?: string }) {
  return <ol className="ps-dots" aria-label={label ?? `${set.label}: ${set.attempts.length} of ${set.reps} recorded`}>
    {Array.from({ length: Math.max(set.reps, set.attempts.length) }, (_, i) => {
      const attempt = set.attempts[i];
      return <li key={attempt?.id ?? i} data-result={attempt ? attempt.made === true ? "made" : attempt.made === false ? "missed" : "logged" : undefined} />;
    })}
  </ol>;
}

function SetRail({ progress, set, onSelectSet, value }: { progress: DrillProgress; set: SetProgress; onSelectSet: (key: string) => void; value: (item: SetProgress) => string }) {
  if (progress.sets.length < 2) return null;
  return <div className="ps-rail" role="group" aria-label="Sets">
    {progress.sets.map((item) => <button key={item.key} type="button" className="ps-rail__step" aria-pressed={item.key === set.key} data-done={item.done || undefined}
      onClick={() => onSelectSet(item.key)}><span>{item.label}</span><small>{value(item)}</small></button>)}
  </div>;
}

const madeOf = (item: SetProgress) => item.attempts.length ? `${item.attempts.filter((a) => a.made).length}/${item.attempts.length}` : `0/${item.reps}`;

function previousForSet(previous: ComparableResult[], key: string) {
  const last = previous[0];
  if (!last) return null;
  const row = last.summary.rows.find((item) => item.key === key);
  return row && row.rate.recorded ? `Last time ${row.rate.hits} of ${row.rate.recorded}` : null;
}

function BatchSheet({ set, label, onSave, onClose }: { set: SetProgress; label: string; onSave: (hits: number, count: number) => void; onClose: () => void }) {
  const remaining = Math.max(1, set.reps - set.attempts.length);
  const [count, setCount] = useState(remaining);
  const [hits, setHits] = useState<number | null>(null);
  return <Sheet title={`Enter ${set.label} as a set`} className="pin-sheet ps-sheet" onClose={onClose}>
    <div className="ps-batch">
      <Stepper label="Attempts" value={count} min={1} max={20} onChange={(value) => { setCount(value); if (hits !== null && hits > value) setHits(value); }} />
      <div className="ps-field-label" id="ps-batch-hits">{label}</div>
      <div className="ps-numbers" role="group" aria-labelledby="ps-batch-hits">
        {Array.from({ length: count + 1 }, (_, n) => <button key={n} type="button" className="segment" aria-pressed={hits === n} onClick={() => setHits(n)}>{n}</button>)}
      </div>
      <button className="button button--primary ps-wide" type="button" disabled={hits === null} onClick={() => hits !== null && onSave(hits, count)}>Save {count} {count === 1 ? "attempt" : "attempts"}</button>
    </div>
  </Sheet>;
}

export function Stepper({ label, value, min, max, step = 1, unit, onChange }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (value: number) => void }) {
  return <div className="ps-stepper" role="group" aria-label={label}>
    <span>{label}</span>
    <button type="button" className="icon-button" aria-label={`Decrease ${label.toLowerCase()}`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>−</button>
    <output aria-live="polite">{value}{unit ? <small> {unit}</small> : null}</output>
    <button type="button" className="icon-button" aria-label={`Increase ${label.toLowerCase()}`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>+</button>
  </div>;
}

function Target({ value, unit, detail }: { value: string | number; unit?: string; detail?: string | null }) {
  return <div className="ps-target"><strong>{value}{unit && <small> {unit}</small>}</strong>{detail && <span>{detail}</span>}</div>;
}

function Outcome({ label, tone, onClick, disabled, keys, className = "" }: { label: string; tone: "made" | "missed" | "neutral"; onClick: () => void; disabled: boolean; keys?: string; className?: string }) {
  return <button type="button" className={`ps-outcome ps-outcome--${tone} ${className}`} disabled={disabled} aria-keyshortcuts={keys} onClick={onClick}>{label}</button>;
}

function PuttingLadder({ progress, set, busy, previous, onSelectSet, record }: PanelProps) {
  const config = progress.config.kind === "putting-ladder" ? progress.config : null;
  const [batch, setBatch] = useState(false);
  const made = () => record([draft(progress, set, true)]);
  const missed = () => record([draft(progress, set, false)]);
  useKeys({ m: made, arrowright: made, x: missed, arrowleft: missed }, !busy && !batch);
  if (!config) return null;
  const holed = set.attempts.filter((a) => a.made).length;
  return <div className="ps-panel">
    <SetRail progress={progress} set={set} onSelectSet={onSelectSet} value={madeOf} />
    <div className="ps-focus">
      <Target value={set.distance ?? ""} unit="ft" detail={set.attempts.length ? `${holed} of ${set.attempts.length} holed · goal ${config.goal}` : `Goal ${config.goal} of ${config.reps}`} />
      <RepDots set={set} />
      {previousForSet(previous, set.key) && <p className="ps-previous">{previousForSet(previous, set.key)}</p>}
    </div>
    <div className="ps-outcomes ps-outcomes--two">
      <Outcome label="Missed" tone="missed" keys="X" disabled={busy} onClick={missed} />
      <Outcome label="Made" tone="made" keys="M" disabled={busy} onClick={made} />
    </div>
    <button type="button" className="text-button ps-batch-link" onClick={() => setBatch(true)}>Enter set</button>
    {batch && <BatchSheet set={set} label="How many holed?" onClose={() => setBatch(false)} onSave={(hits, count) => {
      setBatch(false);
      record(Array.from({ length: count }, (_, i) => draft(progress, set, i < hits)));
    }} />}
  </div>;
}

function LagPutting({ progress, set, busy, previous, onSelectSet, record }: PanelProps) {
  const config = progress.config.kind === "lag-putting" ? progress.config : null;
  const [batch, setBatch] = useState(false);
  const log = (made: boolean, measurements: AttemptDraft["measurements"]) => record([draft(progress, set, made, { measurements })]);
  useKeys({ i: () => log(true, { finish: "inside" }), h: () => log(true, { finish: "holed" }), s: () => log(false, { direction: "short" }), l: () => log(false, { direction: "long" }) }, !busy && !batch);
  if (!config) return null;
  const inside = set.attempts.filter((a) => a.made).length;
  return <div className="ps-panel">
    <SetRail progress={progress} set={set} onSelectSet={onSelectSet} value={madeOf} />
    <div className="ps-focus">
      <Target value={set.distance ?? ""} unit="ft" detail={set.attempts.length ? `${inside} of ${set.attempts.length} inside ${config.radius} ft` : `Holed or inside ${config.radius} ft`} />
      <RepDots set={set} />
      {previousForSet(previous, set.key) && <p className="ps-previous">{previousForSet(previous, set.key)}</p>}
    </div>
    <div className="ps-outcomes ps-outcomes--grid">
      <Outcome label="Short" tone="missed" keys="S" disabled={busy} onClick={() => log(false, { direction: "short" })} />
      <Outcome label="Long" tone="missed" keys="L" disabled={busy} onClick={() => log(false, { direction: "long" })} />
      <Outcome label={`Inside ${config.radius} ft`} tone="made" keys="I" disabled={busy} onClick={() => log(true, { finish: "inside" })} />
      <Outcome label="Holed" tone="made" keys="H" disabled={busy} onClick={() => log(true, { finish: "holed" })} />
    </div>
    <button type="button" className="text-button ps-batch-link" onClick={() => setBatch(true)}>Enter set</button>
    {batch && <BatchSheet set={set} label={`How many inside ${config.radius} ft?`} onClose={() => setBatch(false)} onSave={(hits, count) => {
      setBatch(false);
      record(Array.from({ length: count }, (_, i) => draft(progress, set, i < hits, { measurements: i < hits ? { finish: "inside" } : {} })));
    }} />}
  </div>;
}

function UpAndDown({ progress, set, busy, previous, record }: PanelProps) {
  const config = progress.config.kind === "up-and-down" ? progress.config : null;
  const n = progress.attempts.length;
  const lie = config ? upAndDownLie(config.lies, n) : "";
  const log = (made: boolean, strokes: number | null) => record([draft(progress, set, made, { score: strokes, target: lie ? `${lie} · attempt ${n + 1}` : `Attempt ${n + 1}`, measurements: { lie, strokes } })]);
  useKeys({ "1": () => log(true, 1), "2": () => log(true, 2), "3": () => log(false, null), x: () => log(false, null) }, !busy);
  if (!config) return null;
  const saves = progress.attempts.filter((a) => a.made).length;
  const last = previous[0]?.summary.rate;
  return <div className="ps-panel">
    <div className="ps-focus">
      <p className="ps-kicker">Attempt {Math.min(n + 1, config.attempts)} of {config.attempts}</p>
      <Target value={lie || "Any lie"} detail={`${saves} saved · goal ${config.goal}`} />
      <RepDots set={set} label={`${saves} saves from ${n} attempts`} />
      {last && last.recorded > 0 && <p className="ps-previous">Last time {last.hits} of {last.recorded}</p>}
    </div>
    <div className="ps-outcomes ps-outcomes--three">
      <Outcome label="Not saved" tone="missed" keys="3" disabled={busy} onClick={() => log(false, null)} />
      <Outcome label="Up and down" tone="made" keys="2" disabled={busy} onClick={() => log(true, 2)} />
      <Outcome label="Holed out" tone="made" keys="1" disabled={busy} onClick={() => log(true, 1)} />
    </div>
  </div>;
}

export function Keypad({ value, onChange, onSubmit, submitLabel, disabled }: { value: string; onChange: (value: string) => void; onSubmit: () => void; submitLabel: string; disabled: boolean }) {
  const press = (digit: string) => onChange((value + digit).replace(/^0+(?=\d)/, "").slice(0, 3));
  useKeys({
    ...Object.fromEntries("0123456789".split("").map((d) => [d, () => press(d)])),
    backspace: () => onChange(value.slice(0, -1)),
    enter: () => { if (!disabled) onSubmit(); }
  });
  return <div className="ps-keypad" role="group" aria-label="Number pad">
    {"123456789".split("").map((d) => <button key={d} type="button" onClick={() => press(d)}>{d}</button>)}
    <button type="button" aria-label="Delete digit" onClick={() => onChange(value.slice(0, -1))}>⌫</button>
    <button type="button" onClick={() => press("0")}>0</button>
    <button type="button" className="ps-keypad__go" disabled={disabled} onClick={onSubmit}>{submitLabel}</button>
  </div>;
}

function WedgeMatrix({ progress, set, busy, previous, onSelectSet, record }: PanelProps) {
  const config = progress.config.kind === "wedge-matrix" ? progress.config : null;
  const [carry, setCarry] = useState("");
  if (!config) return null;
  const summary = summarizeDrill(progress);
  const last = previous[0]?.summary.cells;
  const cellFor = (key: string) => summary.cells.find((c) => c.key === key);
  const value = Number(carry);
  const valid = carry !== "" && value > 0 && value <= 250;
  const save = () => {
    if (!valid || busy) return;
    record([draft(progress, set, null, { value, unit: "yd", target: set.label, measurements: { club: set.club ?? "", swing: set.swing ?? "", carry: value } })]);
    setCarry("");
  };
  const lastCell = last?.find((c) => c.key === set.key);
  return <div className="ps-panel ps-panel--measure">
    <table className="ps-matrix">
      <caption className="sr-only">Average carry by club and swing length, yards</caption>
      <thead><tr><th scope="col"><span className="sr-only">Club</span></th>{config.swings.map((swing) => <th scope="col" key={swing} aria-label={swing}>{shortSwing(swing)}</th>)}</tr></thead>
      <tbody>{config.clubs.map((club) => <tr key={club}><th scope="row">{club}</th>{config.swings.map((swing) => {
        const key = `${club}|${swing}`;
        const item = cellFor(key);
        const setItem = progress.sets.find((s) => s.key === key)!;
        return <td key={key}><button type="button" aria-pressed={set.key === key} data-done={setItem.done || undefined} onClick={() => onSelectSet(key)}>
          <span className="sr-only">{club} {swing}, average </span><strong>{fmt(item?.mean ?? null)}</strong><span className="sr-only"> yards, shots </span><small>{setItem.attempts.length}/{setItem.reps}</small>
        </button></td>;
      })}</tr>)}</tbody>
    </table>
    <div className="ps-entry">
      <div className="ps-readout" aria-live="polite"><span>{set.club} · {set.swing}</span><strong>{carry || "—"}<small> yd carry</small></strong>
        {lastCell?.n ? <small className="ps-previous">Last time {fmt(lastCell.mean)} avg</small> : null}</div>
      <Keypad value={carry} onChange={setCarry} onSubmit={save} submitLabel="Save" disabled={!valid || busy} />
    </div>
  </div>;
}

const directions = [
  ["long-left", "Long left"], ["long", "Long"], ["long-right", "Long right"],
  ["left", "Left"], ["hit", "Hit"], ["right", "Right"],
  ["short-left", "Short left"], ["short", "Short"], ["short-right", "Short right"]
] as const;

function ApproachChallenge({ session, progress, set, busy, record }: PanelProps) {
  const config = progress.config.kind === "approach-random" ? progress.config : null;
  const n = progress.attempts.length;
  const target = config ? approachTarget(session.id, progress.drill.id, n, config) : 0;
  const log = (direction: string) => record([draft(progress, set, direction === "hit", {
    value: progress.drill.settings.rehearsal ? null : target, unit: "yd", target: `${target} yd`, measurements: { target, direction: direction === "hit" ? null : direction, criterion: config?.criterion ?? null, radius: config?.criterion === "radius" ? config.radius : null }
  })]);
  useKeys({ enter: () => log("hit"), h: () => log("hit"), arrowup: () => log("long"), arrowdown: () => log("short"), arrowleft: () => log("left"), arrowright: () => log("right") }, !busy);
  if (!config) return null;
  const hits = progress.attempts.filter((a) => a.made).length;
  return <div className="ps-panel">
    <div className="ps-focus">
      <p className="ps-kicker">Shot {Math.min(n + 1, config.attempts)} of {config.attempts}</p>
      <Target value={target} unit="yd" detail={n ? `${PROTOCOLS["approach-random"].success(config)} · ${hits} of ${n}` : PROTOCOLS["approach-random"].success(config)} />
      <RepDots set={set} label={`${hits} hits from ${n} shots`} />
    </div>
    <div className="ps-compass" role="group" aria-label="Where did it finish?">
      {directions.map(([id, label]) => <button key={id} type="button" className={id === "hit" ? "ps-compass__hit" : undefined} data-dir={id} disabled={busy} onClick={() => log(id)}
        aria-keyshortcuts={({ hit: "Enter H", long: "ArrowUp", short: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" } as Record<string, string>)[id]}>{label}</button>)}
    </div>
  </div>;
}

function ClubGapping({ progress, set, busy, previous, onSelectSet, record }: PanelProps) {
  const config = progress.config.kind === "club-gapping" ? progress.config : null;
  const [field, setField] = useState<"carry" | "total">("carry");
  const [carry, setCarry] = useState("");
  const [total, setTotal] = useState("");
  if (!config) return null;
  const summary = summarizeDrill(progress);
  const carryValue = Number(carry), totalValue = total === "" ? null : Number(total);
  const valid = carry !== "" && carryValue > 0 && carryValue <= 400 && (totalValue === null || (totalValue >= carryValue && totalValue <= 450));
  const save = () => {
    if (!valid || busy) return;
    record([draft(progress, set, null, { value: carryValue, unit: "yd", target: `${set.club} · carry`, measurements: { club: set.club ?? "", carry: carryValue, total: totalValue } })]);
    setCarry(""); setTotal(""); setField("carry");
  };
  const cellNow = summary.cells.find((c) => c.key === set.key);
  const lastCell = previous[0]?.summary.cells.find((c) => c.key === set.key);
  return <div className="ps-panel ps-panel--measure">
    <SetRail progress={progress} set={set} onSelectSet={onSelectSet} value={(item) => {
      const c = summary.cells.find((x) => x.key === item.key);
      return c?.n ? `${fmt(c.mean)}` : `0/${item.reps}`;
    }} />
    <div className="ps-entry">
      <div className="ps-pair" role="group" aria-label={`${set.club} measurement`}>
        <button type="button" aria-pressed={field === "carry"} onClick={() => setField("carry")}><span>Carry</span><strong>{carry || "—"}<small> yd</small></strong></button>
        <button type="button" aria-pressed={field === "total"} onClick={() => setField("total")}><span>Total</span><strong>{total || "—"}<small> yd</small></strong></button>
      </div>
      <p className="ps-previous" aria-live="polite">{set.club} · shot {Math.min(set.attempts.length + 1, set.reps)} of {set.reps}
        {cellNow?.n ? ` · median ${fmt(cellNow.mean)}` : ""}{lastCell?.n ? ` · last time ${fmt(lastCell.mean)}` : ""}</p>
      {totalValue !== null && carry !== "" && totalValue < carryValue && <p className="form-error" role="alert">Total can't be shorter than carry.</p>}
      <Keypad value={field === "carry" ? carry : total} onChange={field === "carry" ? setCarry : setTotal}
        onSubmit={() => field === "carry" && carry && total === "" ? setField("total") : save()}
        submitLabel={field === "carry" && total === "" ? "Next" : "Save"} disabled={field === "carry" ? !carry || busy : !valid || busy} />
      {field === "total" && total === "" && <button type="button" className="text-button" disabled={!valid || busy} onClick={save}>Save without total</button>}
    </div>
  </div>;
}

function Custom({ progress, set, busy, record }: PanelProps) {
  const done = () => record([draft(progress, set, true)]);
  const miss = () => record([draft(progress, set, false)]);
  useKeys({ m: done, x: miss }, !busy);
  const hits = progress.attempts.filter((a) => a.made).length;
  return <div className="ps-panel">
    <div className="ps-focus">
      <p className="ps-kicker">Attempt {Math.min(progress.attempts.length + 1, set.reps)} of {set.reps}</p>
      <Target value={hits} detail={`completed of ${progress.attempts.length}`} />
      <RepDots set={set} />
    </div>
    <div className="ps-outcomes ps-outcomes--two">
      <Outcome label="Missed" tone="missed" keys="X" disabled={busy} onClick={miss} />
      <Outcome label="Completed" tone="made" keys="M" disabled={busy} onClick={done} />
    </div>
  </div>;
}

export function DrillPanel(props: PanelProps) {
  switch (props.progress.drill.kind) {
    case "putting-ladder": return <PuttingLadder {...props} />;
    case "lag-putting": return <LagPutting {...props} />;
    case "up-and-down": return <UpAndDown {...props} />;
    case "wedge-matrix": return <WedgeMatrix {...props} />;
    case "approach-random": return <ApproachChallenge {...props} />;
    case "club-gapping": return <ClubGapping {...props} />;
    default: return <Custom {...props} />;
  }
}

export { rateValue };
