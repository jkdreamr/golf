import { useEffect } from "react";
import type { Round } from "../../domain/types";
import { summarizePerformance } from "../../stats/engine";
import { Icon } from "../ui/icons";
import { Button, Skeleton } from "../ui/primitives";
import { routeHref } from "../shell/router";
import { RecorderCourse, useRecorderPack } from "../play/recorder-course";
import { flushAllPendingWrites } from "../play/round-plan";
import "./home.css";

export function Home({ rounds, onStart, onRound }: {
  rounds?: readonly Round[]; onStart: () => void; onRound: (round: Round) => void;
}) {
  useEffect(() => { void flushAllPendingWrites(); }, []);
  const active = rounds?.filter((round) => round.status === "in-progress")
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const last = rounds?.filter((round) => round.status === "complete")
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
  const score = last ? summarizePerformance([last]).scoring : undefined;
  const course = active ?? last;
  const firstHole = course?.holes.find(({ number }) => number === 1) ?? { number: 1, par: null, yardage: null };
  const map = useRecorderPack(course?.catalogCourseId)?.holes.find(({ number }) => number === 1);

  return <div className="page-content play-home">
    <div className="play-home__first">
      <header className="play-home__heading">
        <h1>Play</h1>
        <h2>{course?.courseName ?? "Your next round"}</h2>
        {course && <p>{[course.teeName, `${course.holeCount} holes`].filter(Boolean).join(" · ")}</p>}
      </header>
      <RecorderCourse hole={{ number: 1, par: firstHole.par, yardage: firstHole.yardage }} map={map} />
      <div className="play-home__action">
        <Button disabled={!rounds} onClick={() => active ? onRound(active) : onStart()}>
          <Icon name={active ? "game" : "plus"} size={19} />{active ? "Resume round" : "Start round"}
        </Button>
        <section className="play-home__last" aria-label="Last round">
          <h2>Last round</h2>
          {!rounds ? <Skeleton label="Loading rounds" /> : last ?
            <button type="button" onClick={() => onRound(last)}>
              <span>{last.courseName}</span><span> · </span>
              {score?.recorded ? <>
                <span>{score.total}</span> <span>Strokes</span>
                {score.recorded < last.holeCount && <span> ({score.recorded} scored)</span>}
              </> : <span>Strokes unknown</span>}
            </button> : <p>No rounds yet</p>}
        </section>
      </div>
    </div>
    <details className="play-home__tools">
      <summary className="pin-row"><span>More</span><Icon name="chevron" size={16} /></summary>
      <div className="pin-group">
        {active && <button className="pin-row" onClick={onStart}>Start another round</button>}
        <a className="pin-row" href={routeHref("courses")}>Courses</a>
        <a className="pin-row" href={routeHref("settings", { section: "import" })}>Import</a>
        <a className="pin-row" href={routeHref("demo")}>View demo</a>
      </div>
    </details>
  </div>;
}
