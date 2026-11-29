import type { PracticeDrill } from "../../domain/types";
import type { DrillProgress } from "../../practice/plan";
import { describeConfig, drillTitle, PROTOCOLS, shortSwing } from "../../practice/protocols";
import { bestRate, clubGaps, isNewBest, rateValue, summarizeDrill, type ComparableResult, type Rate } from "../../practice/results";
import { formatDate } from "../common";
import { RehearsalSource } from "../rehearsal/target";

const pct = (rate: Rate | null) => {
  const value = rateValue(rate);
  return value === null ? "—" : `${Math.round(value * 100)}%`;
};
const yd = (n: number | null) => n === null ? "—" : String(Math.round(n));

function missLine(misses: Record<string, number>): string | null {
  const axes: Record<string, number> = {};
  for (const [direction, count] of Object.entries(misses)) for (const part of direction.split("-")) axes[part] = (axes[part] ?? 0) + count;
  const order = ["short", "long", "left", "right"].filter((key) => axes[key]);
  return order.length ? order.map((key) => `${key[0].toUpperCase() + key.slice(1)} ${axes[key]}`).join(" · ") : null;
}

export function RateHeadline({ rate, unit }: { rate: Rate; unit: string }) {
  return <p className="ps-headline"><strong>{rate.hits}<span> of {rate.recorded}</span></strong><small>{unit} · {pct(rate)}</small></p>;
}

const verbs: Partial<Record<PracticeDrill["kind"], string>> = { "putting-ladder": "holed", "lag-putting": "inside the circle", "up-and-down": "saved", "approach-random": "hit", custom: "completed" };

export function DrillResult({ progress, previous, showConfig = true }: { progress: DrillProgress; previous: ComparableResult[]; showConfig?: boolean }) {
  const summary = summarizeDrill(progress);
  const last = previous[0];
  const best = bestRate(previous);
  const fresh = isNewBest(summary, previous);
  const delta = summary.rate && last?.summary.rate && rateValue(summary.rate) !== null && rateValue(last.summary.rate) !== null
    ? Math.round((rateValue(summary.rate)! - rateValue(last.summary.rate)!) * 100) : null;
  const misses = missLine(summary.misses);
  return <section className="ps-result" aria-label={drillTitle(progress.drill)}>
    <header>
      <h3>{drillTitle(progress.drill)}</h3>
      {showConfig && <p>{describeConfig(progress.config)}</p>}
      {showConfig && progress.drill.settings.benchmark ? <p>{progress.drill.settings.conditions}. Repeat with the same setup.</p> : null}
      {showConfig && progress.drill.settings.rehearsal ? <>
        <p>{progress.drill.settings.rehearsalGeneric ? "Generic Range Targets" : `Modeled Target. ${progress.drill.settings.rehearsalDetail}`}</p>
        <RehearsalSource drill={progress.drill} />
      </> : null}
    </header>
    {summary.recorded === 0 ? <p className="ps-muted">No attempts recorded</p> : summary.rate ? <>
      <RateHeadline rate={summary.rate} unit={verbs[progress.drill.kind] ?? "made"} />
      {fresh && <p className="ps-best">Best result for this protocol</p>}
      {!summary.complete && <p className="ps-muted">{summary.recorded} of {summary.planned} planned attempts recorded</p>}
      {last?.summary.rate && <p className="ps-compare">Last time {last.summary.rate.hits} of {last.summary.rate.recorded}
        {delta !== null && <span data-trend={delta > 0 ? "up" : delta < 0 ? "down" : "flat"}>{delta > 0 ? `+${delta}` : delta < 0 ? `−${Math.abs(delta)}` : "±0"} pts</span>}
        <small> · {formatDate(last.session.startedAt, { month: "short", day: "numeric" })}</small></p>}
      {best && !fresh && best !== last && best.summary.rate && <p className="ps-muted">Best {best.summary.rate.hits} of {best.summary.rate.recorded} · {formatDate(best.session.startedAt, { month: "short", day: "numeric", year: "numeric" })}</p>}
      {summary.rows.length > 1 && <ul className="ps-bars">{summary.rows.map((row) => <li key={row.key}>
        <span>{row.label}</span>
        <i aria-hidden="true"><b style={{ transform: `scaleX(${rateValue(row.rate) ?? 0})` }} /></i>
        <strong>{row.rate.recorded ? `${row.rate.hits}/${row.rate.recorded}` : "—"}</strong>
      </li>)}</ul>}
      {misses && <p className="ps-muted">Misses: {misses}</p>}
    </> : progress.drill.kind === "wedge-matrix" ? <WedgeTable progress={progress} previous={last} /> : <GappingTable progress={progress} previous={last} />}
  </section>;
}

function WedgeTable({ progress, previous }: { progress: DrillProgress; previous?: ComparableResult }) {
  if (progress.config.kind !== "wedge-matrix") return null;
  const { clubs, swings } = progress.config;
  const cells = summarizeDrill(progress).cells;
  return <table className="ps-table">
    <caption className="sr-only">Average carry in yards, with the shortest and longest carry</caption>
    <thead><tr><th scope="col">Club</th>{swings.map((swing) => <th scope="col" key={swing} aria-label={swing}>{shortSwing(swing)}</th>)}</tr></thead>
    <tbody>{clubs.map((club) => <tr key={club}><th scope="row">{club}</th>{swings.map((swing) => {
      const cell = cells.find((item) => item.key === `${club}|${swing}`);
      const before = previous?.summary.cells.find((item) => item.key === `${club}|${swing}`);
      return <td key={swing}>{cell?.n ? <><strong>{yd(cell.mean)}</strong><small>{cell.n > 1 ? `${yd(cell.low)}–${yd(cell.high)}` : "1 shot"}</small>
        {before?.n ? <small>was {yd(before.mean)}</small> : null}</> : <span className="ps-muted">No shots</span>}</td>;
    })}</tr>)}</tbody>
  </table>;
}

function GappingTable({ progress, previous }: { progress: DrillProgress; previous?: ComparableResult }) {
  const cells = summarizeDrill(progress).cells;
  const gaps = clubGaps(cells);
  const recorded = cells.filter((cell) => cell.n);
  if (!recorded.length) return <p className="ps-muted">No carries recorded</p>;
  return <table className="ps-table">
    <caption className="sr-only">Median carry and total in yards, and the carry gap to the next club</caption>
    <thead><tr><th scope="col">Club</th><th scope="col">Carry</th><th scope="col">Total</th><th scope="col">Gap</th></tr></thead>
    <tbody>{recorded.map((cell) => {
      const gap = gaps.find((item) => item.from === cell.label);
      const before = previous?.summary.cells.find((item) => item.key === cell.key);
      return <tr key={cell.key}><th scope="row">{cell.label}</th>
        <td><strong>{yd(cell.mean)}</strong>{before?.n ? <small>was {yd(before.mean)}</small> : null}</td>
        <td>{yd(cell.total)}</td>
        <td>{gap ? yd(gap.gap) : ""}</td></tr>;
    })}</tbody>
  </table>;
}

export function ProtocolNote({ progress }: { progress: DrillProgress }) {
  const protocol = PROTOCOLS[progress.drill.kind];
  return <dl className="ps-protocol">
    <div><dt>Measures</dt><dd>{protocol.measures}</dd></div>
    <div><dt>Success</dt><dd>{protocol.success(progress.config)}</dd></div>
  </dl>;
}
