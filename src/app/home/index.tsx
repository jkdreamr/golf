import type { PracticeSession, Round } from "../../domain/types";
import { hidesUnfinishedTournamentStats } from "../../domain/round-privacy";
import { formatDate, ListRow } from "../common";
import { Button, EmptyState, InsetGroup, Stat } from "../ui/primitives";
import { Icon } from "../ui/icons";
import { routeHref } from "../shell/router";

export function Home({ rounds, sessions, onStart, onRound }: {
  rounds: readonly Round[]; sessions: readonly PracticeSession[]; onStart: () => void; onRound: (round: Round) => void;
}) {
  const active = rounds.find((round) => round.status === "in-progress");
  const completed = rounds.filter((round) => round.status === "complete");
  const finishedSessions = sessions.filter((session) => session.completedAt !== null);
  const practice = sessions.find((session) => session.completedAt === null);
  return <div className="page-content home-workspace">
    <header className="page-heading"><h1>Home</h1></header>
    {!active && !completed.length && !practice && !finishedSessions.length ? <EmptyState title="Keep your game." action={<Button onClick={onStart}>Record a round</Button>}>Start a round or try a practice routine.</EmptyState> : <>
      <div className="button-row"><Button onClick={onStart}>Record a round</Button><a className="button button--secondary" href="#practice">Practice</a></div>
      <div className="home-overview">
        {(active || practice || completed.length > 0 || finishedSessions.length > 0) && <section aria-label="Recent activity"><h2>Recent activity</h2><InsetGroup>
          {active && <ListRow title={active.courseName} detail={hidesUnfinishedTournamentStats(active) ? "In progress" : "Round in progress"} onClick={() => onRound(active)} />}
          {practice && <ListRow title={practice.routineName} detail="Practice in progress" onClick={() => { location.hash = routeHref("practice", { session: practice.id }); }} />}
          {completed.slice(0, 3).map((round) => <ListRow key={round.id} title={round.courseName} detail={formatDate(round.startedAt)} onClick={() => onRound(round)} />)}
          {finishedSessions.slice(0, 2).map((session) => <a key={session.id} className="pin-row" href="#practice"><span className="pin-row__copy"><strong>{session.routineName}</strong><small>{formatDate(session.startedAt)}</small></span><Icon name="chevron" size={16} /></a>)}
          <a href="#journal" className="pin-row"><span className="pin-row__copy">Open journal</span><Icon name="chevron" size={16} /></a>
        </InsetGroup></section>}
        <section aria-label="Your records"><h2>Your records</h2><InsetGroup>
          <Stat label="Completed rounds" value={completed.length} />
          <Stat label="Completed practice sessions" value={finishedSessions.length} />
          <a href="#game" className="pin-row"><span className="pin-row__copy">Open game</span><Icon name="chevron" size={16} /></a>
        </InsetGroup></section>
      </div>
    </>}
  </div>;
}
