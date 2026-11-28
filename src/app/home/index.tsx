import type { PracticeSession, Round } from "../../domain/types";
import { hidesUnfinishedTournamentStats } from "../round-privacy";
import { formatDate, ListRow } from "../common";
import { Button, EmptyState, InsetGroup } from "../ui/primitives";
import { routeHref } from "../shell/router";

export function Home({ rounds, sessions, onStart, onRound }: {
  rounds: readonly Round[]; sessions: readonly PracticeSession[]; onStart: () => void; onRound: (round: Round) => void;
}) {
  const active = rounds.find((round) => round.status === "in-progress");
  const completed = rounds.find((round) => round.status === "complete");
  const practice = sessions.find((session) => session.completedAt === null);
  return <div className="page-content home-workspace">
    <header className="page-heading"><h1>Home</h1></header>
    {!active && !completed && !practice ? <EmptyState title="Keep your game." action={<Button onClick={onStart}>Record a round</Button>}>Start a round or try a practice routine.</EmptyState> : <>
      <div className="button-row"><Button onClick={onStart}>Record a round</Button><a className="button button--secondary" href="#practice">Practice</a></div>
      <InsetGroup label="Recent activity">
        {active && <ListRow title={active.courseName} detail={hidesUnfinishedTournamentStats(active) ? "In progress" : "Round in progress"} onClick={() => onRound(active)} />}
        {practice && <ListRow title={practice.routineName} detail="Practice in progress" onClick={() => { location.hash = routeHref("practice", { session: practice.id }); }} />}
        {completed && <ListRow title={completed.courseName} detail={formatDate(completed.startedAt)} onClick={() => onRound(completed)} />}
      </InsetGroup>
    </>}
  </div>;
}
