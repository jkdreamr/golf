import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { DEMO_ROUNDS } from "../../data/demo";
import { getScoreToPar } from "../../stats/engine";
import { datePositions, monotoneCurve, trendDirection } from "../ui/chart-curve";

const rounds = DEMO_ROUNDS
  .filter((round) => round.holeCount === 18 && round.holes.every((hole) => hole.played && hole.par !== null && hole.score !== null))
  .flatMap((round) => {
    const score = getScoreToPar(round);
    return score === null ? [] : [{ round, score, time: Date.parse(round.startedAt) }];
  })
  .sort((a, b) => a.time - b.time);

const scores = rounds.map(({ score }) => score);
const positions = datePositions(rounds.map(({ time }) => time));
const date = new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" });
const dateLabel = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const average = scores.slice(4).map((_, index) => {
  const window = scores.slice(index, index + 5);
  return window.reduce((sum, score) => sum + score, 0) / window.length;
});
const latestAverage = average.at(-1)!;
const low = Math.min(...scores) - 2;
const high = Math.max(...scores) + 2;
const x = (position: number) => 12 + 576 * position;
const y = (score: number) => 12 + 188 * (high - score) / (high - low);
const trendPositions = positions.slice(4);
const path = monotoneCurve(average, trendPositions).path(x, y);
const direction = trendDirection(average[0], latestAverage, true);
export const scoringTrend = { average, positions: trendPositions, x, y };

function toPar(value: number) {
  const score = Number(value.toFixed(1));
  if (score === 0) return "E";
  return score > 0 ? `+${score}` : `−${Math.abs(score)}`;
}

export function LandingTrend() {
  const [index, setIndex] = useState<number | null>(null);
  const active = index === null ? null : rounds[index];
  const last = rounds.length - 1;

  function scrub(event: PointerEvent<SVGSVGElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const position = ((event.clientX - left) * 600 / width - 12) / 576;
    const closest = positions.reduce((best, point, current) =>
      Math.abs(point - position) < Math.abs(positions[best] - position) ? current : best, 0);
    setIndex(closest);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const current = index ?? last;
    const next = {
      ArrowLeft: current - 1,
      ArrowDown: current - 1,
      ArrowRight: current + 1,
      ArrowUp: current + 1,
      Home: 0,
      End: last
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setIndex(Math.max(0, Math.min(last, next)));
  }

  return (
    <section className="yardage-trend" aria-label="Interactive Game preview">
      <div className="yardage-demo-label">
        <span>Scoring trend</span>
        <span>{rounds.length} sample rounds</span>
      </div>
      <div className="yardage-trend__reading">
        <strong key={active?.score ?? latestAverage}>{toPar(active?.score ?? latestAverage)}</strong>
        <div>
          <span>{active?.round.courseName ?? "Five-round average"}</span>
          <span>{active ? dateLabel.format(active.time) : "To par per 18"}</span>
        </div>
      </div>
      <div
        className="yardage-trend__scrub"
        role="slider"
        aria-label="Select sample round"
        aria-valuemin={1}
        aria-valuemax={rounds.length}
        aria-valuenow={(index ?? last) + 1}
        aria-valuetext={`${dateLabel.format((active ?? rounds[last]).time)}, ${toPar((active ?? rounds[last]).score)} to par`}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onBlur={() => setIndex(null)}
      >
        <svg
          viewBox="0 0 600 212"
          preserveAspectRatio="none"
          aria-hidden="true"
          data-draw
          onPointerDown={scrub}
          onPointerMove={(event) => { if (event.pointerType === "mouse" || event.buttons === 1) scrub(event); }}
          onPointerLeave={(event) => { if (event.pointerType === "mouse") setIndex(null); }}
        >
          {[0.2, 0.5, 0.8].map((fraction) => (
            <line key={fraction} className="yardage-trend__rule" x1="12" x2="588" y1={212 * fraction} y2={212 * fraction} />
          ))}
          {scores.map((score, i) => (
            <circle key={rounds[i].round.id} className="yardage-trend__point" cx={x(positions[i])} cy={y(score)} r="2.6" />
          ))}
          <path className="chart-line" data-direction={direction} d={path} pathLength="1" vectorEffect="non-scaling-stroke" />
          {index !== null && (
            <g className="yardage-trend__cursor">
              <line x1={x(positions[index])} x2={x(positions[index])} y1="12" y2="200" />
              <circle cx={x(positions[index])} cy={y(scores[index])} r="5" />
            </g>
          )}
        </svg>
      </div>
      <div className="yardage-trend__axis" aria-hidden="true">
        <span>{date.format(rounds[0].time)}</span><span>{date.format(rounds[last].time)}</span>
      </div>
    </section>
  );
}
