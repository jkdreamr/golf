import type { Round } from "../../domain/types";
import { summarizePerformance } from "../../stats/engine";
import { formatDate } from "../common";
import { Icon } from "../ui/icons";
import { Button, Skeleton } from "../ui/primitives";
import { routeHref } from "../shell/router";
import "./home.css";

export function Home({ rounds, onStart, onRound }: {
  rounds?: readonly Round[]; onStart: () => void; onRound: (round: Round) => void;
}) {
  const active = rounds?.filter((round) => round.status === "in-progress")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const last = rounds?.filter((round) => round.status === "complete")
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
  const score = last ? summarizePerformance([last]).scoring : undefined;

  return <div className="page-content play-home">
    <div className="play-home__first">
      <header className="page-heading"><h1>Play</h1></header>
      <div className="play-home__action">
        <Button disabled={!rounds} onClick={() => active ? onRound(active) : onStart()}>
          <Icon name={active ? "game" : "plus"} size={19} />{active ? "Resume round" : "Start round"}
        </Button>
        {active && <small>{active.courseName}</small>}
      </div>
      <section className="play-home__last" aria-label="Last round">
        <h2>Last round</h2>
        {!rounds ? <Skeleton label="Loading rounds" /> : last ?
          <button className="pin-row" onClick={() => onRound(last)}>
            <svg className="play-home__ring" viewBox="0 0 100 100" aria-hidden="true">
              <circle cx="50" cy="50" r="40" fill="none" stroke="var(--line-strong)" strokeWidth="12" />
              {!!score?.recorded && <circle cx="50" cy="50" r="40" pathLength="100" fill="none" stroke="var(--accent-strong)"
                strokeWidth="12" strokeLinecap="round" strokeDasharray={`${score.recorded / score.eligible * 100} 100`} transform="rotate(-90 50 50)" />}
            </svg>
            <span className="play-home__score">
              <strong>{score?.recorded ? score.total : "—"}</strong>
              <small>{score?.recorded ? "Strokes" : "Strokes unknown"}</small>
              {!!score?.recorded && <small>{score.recorded} scored of {score.eligible} played</small>}
            </span>
            <span className="pin-row__copy"><strong>{last.courseName}</strong><small>{formatDate(last.startedAt)}</small></span>
            <Icon name="chevron" size={18} />
          </button> : <p>No rounds yet</p>}
      </section>
    </div>
    <details className="play-home__tools pin-group">
      <summary className="pin-row">More</summary>
      {active && <button className="pin-row" onClick={onStart}>Start another round</button>}
      <a className="pin-row" href={routeHref("courses")}>Courses</a>
      <a className="pin-row" href={routeHref("settings", { section: "import" })}>Import</a>
      <a className="pin-row" href={routeHref("demo")}>View demo</a>
    </details>
  </div>;
}
