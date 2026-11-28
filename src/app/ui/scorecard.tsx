import { useId } from "react";
import type { HoleRecord, Round } from "../../domain/types";

export type ScorecardMetric = "score" | "putts" | "gir" | "fairway" | "penalties" | string;

export function scoreRelation(score: number | null, par: number | null): "albatross" | "eagle" | "birdie" | "par" | "bogey" | "double" | "unknown" {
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

export function scorecardTotal(holes: HoleRecord[], metric: ScorecardMetric): string {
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
