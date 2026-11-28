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
            <span className="pin-row__copy"><strong>{last.courseName}</strong><small>{formatDate(last.startedAt)}{score?.recorded ? ` · ${score.recorded} scored` : ""}</small></span>
            {score && score.recorded > 0 && <span className="play-home__score"><strong>{score.total}</strong><small>Strokes</small></span>}
            <Icon name="chevron" size={18} />
          </button> : <div className="pin-row"><span>No rounds yet</span></div>}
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
