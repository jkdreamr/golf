import { useRef, useState } from "react";
import type { PracticeRoutine, PracticeSession, Round } from "../../domain/types";
import { useJournalEntries, usePracticeRoutines, usePreferences } from "../../data/hooks";
import { startPractice } from "../../data/practice";
import { summarizePerformance } from "../../stats/engine";
import { Dialog, formatDate } from "../common";
import { Button, Skeleton } from "../ui/primitives";
import { ContourMark, Icon } from "../ui/icons";
import { routeHref } from "../shell/router";
import { getActiveSessions } from "../shell/workspace";
import { SampleChart } from "../game";
import { SignatureArtwork } from "../play/signature";
import "./home.css";

const shortDate = { month: "short", day: "numeric" } as const;
const importHref = routeHref("data", { section: "import" });

function StartHome({ standalone, onStart, onInstall }: { standalone: boolean; onStart: () => void; onInstall: () => void }) {
  return <div className="home-start">
    <section className="home-intro" aria-label="Start your golf journal">
      <div className="home-intro__mark"><ContourMark size={294} /></div>
      <div className="home-intro__copy">
        <h2>Your game,<br />on the record.</h2>
        <p>Rounds, practice and notes.<br />All yours, on this device.</p>
      </div>
      <div className="home-intro__actions">
        <Button onClick={onStart}><Icon name="plus" size={18} /> Record a round</Button>
        <a className="button button--secondary" href="#practice"><Icon name="practice" size={18} /> Start a practice test</a>
      </div>
    </section>
    <section className="home-section home-migration">
      <h2>More ways to start</h2>
      <a className="home-row" href={importHref}>
        <Icon name="journal" size={20} /><span><strong>Import a spreadsheet</strong><small>CSV or Excel · preview before saving</small></span><Icon name="chevron" size={17} />
      </a>
      <a className="home-row" href="#demo">
        <Icon name="game" size={20} /><span><strong>Explore the demo</strong><small>Try a scorecard and see how Game works</small></span><Icon name="chevron" size={17} />
      </a>
      <a className="home-row" href="#focus">
        <Icon name="practice" size={20} /><span><strong>Choose a focus</strong><small>Pick one thing to work on</small></span><Icon name="chevron" size={17} />
      </a>
      {!standalone && <button type="button" className="home-row home-install-link" onClick={onInstall}>
        <ContourMark size={20} /><span><strong>Install Pin</strong><small>Open it from your home screen</small></span><Icon name="chevron" size={17} />
      </button>}
    </section>
  </div>;
}

function RecentRound({ round, onRound }: { round: Round; onRound: (round: Round) => void }) {
  const { scoring, holesPlayed } = summarizePerformance([round]);
  return <section className="home-reading" aria-labelledby="home-reading-label">
    <h2 id="home-reading-label">Last round</h2>
    <div className="home-reading__signature"><SignatureArtwork round={round} size={48} decorative /></div>
    <div className="home-reading__body">
      <div>
        <h3>{round.courseName}</h3>
        <p><time dateTime={round.startedAt}>{formatDate(round.startedAt, shortDate)}</time>{round.teeName && <> · {round.teeName} tees</>}</p>
      </div>
      {scoring.recorded > 0 && <div className="home-reading__number"><strong>{scoring.total}</strong><span>{scoring.recorded === holesPlayed && holesPlayed === round.holeCount ? "Strokes" : "Recorded strokes"}</span></div>}
    </div>
    <footer className="home-reading__footer">
      {holesPlayed > 0 && <span>{scoring.recorded === holesPlayed ? `${holesPlayed} ${holesPlayed === 1 ? "hole" : "holes"} played` : `${scoring.recorded} of ${holesPlayed} played holes scored`}</span>}
      <Button tone="quiet" onClick={() => onRound(round)}>{round.aggregate ? "Round details" : "View scorecard"} <Icon name="chevron" size={16} /></Button>
    </footer>
  </section>;
}

function RecentPractice({ session }: { session: PracticeSession }) {
  const attempts = session.attempts.length;
  const date = session.completedAt ?? session.startedAt;
  return <section className="home-reading" aria-labelledby="home-reading-label">
    <h2 id="home-reading-label">Last practice</h2>
    <div className="home-reading__body">
      <div><h3>{session.routineName}</h3><p><time dateTime={date}>{formatDate(date, shortDate)}</time></p></div>
      {attempts > 0 && <div className="home-reading__number"><strong>{attempts}</strong><span>Recorded {attempts === 1 ? "attempt" : "attempts"}</span></div>}
    </div>
    <footer className="home-reading__footer"><a className="button button--quiet" href="#journal">View journal <Icon name="chevron" size={16} /></a></footer>
  </section>;
}

export function Home({ rounds, sessions, standalone, unavailable, onStart, onRound, onInstall }: {
  rounds?: readonly Round[]; sessions?: readonly PracticeSession[]; standalone: boolean; unavailable: boolean;
  onStart: () => void; onRound: (round: Round) => void; onInstall: () => void;
}) {
  const entries = useJournalEntries();
  const routines = usePracticeRoutines();
  const preferences = usePreferences();
  const working = useRef(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const [welcomed, setWelcomed] = useState(() => {
    try { return localStorage.getItem("pin-onboarded") === "yes"; } catch { return false; }
  });
  const activities = rounds && sessions && entries && [
    ...rounds.filter((round) => round.status === "complete").map((round) => ({ type: "round" as const, record: round, date: round.startedAt })),
    ...sessions.filter((session) => session.completedAt !== null).map((session) => ({ type: "practice" as const, record: session, date: session.completedAt ?? session.startedAt })),
    ...entries.filter((entry) => entry.kind !== "round" && entry.kind !== "practice").map((entry) => ({ type: "entry" as const, record: entry, date: entry.date }))
  ].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  const lastRound = activities?.find((activity) => activity.type === "round")?.record;
  const lastPractice = activities?.find((activity) => activity.type === "practice")?.record;
  const recent = activities?.filter(({ record }) => record !== (lastRound ?? lastPractice)).slice(0, 4) ?? [];
  const activeSessions = getActiveSessions(rounds ?? [], sessions ?? []);
  const favoriteIds = preferences?.favoriteRoutineIds ?? [];
  const favorites = favoriteIds.flatMap((id) => routines?.find((routine) => routine.id === id) ?? []);
  const currentFocus = sessions?.filter((session) => session.focus?.trim()).sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0];
  const journalFocus = entries?.find((entry) => entry.kind === "goal" || entry.kind === "swing-thought" || entry.kind === "lesson" || entry.kind === "note");
  const focus = currentFocus?.focus?.trim() && (!journalFocus || Date.parse(currentFocus.updatedAt) >= Date.parse(journalFocus.date))
    ? { title: currentFocus.focus, body: currentFocus.notes, href: currentFocus.completedAt === null ? routeHref("practice", { session: currentFocus.id }) : "#journal" }
    : journalFocus && { title: journalFocus.title, body: journalFocus.body, href: "#journal" };
  const ready = rounds !== undefined && sessions !== undefined && entries !== undefined && preferences !== undefined;
  const hasRecords = Boolean(rounds?.length || sessions?.length || entries?.length || favoriteIds.length);

  function finishWelcome() {
    try { localStorage.setItem("pin-onboarded", "yes"); } catch { /* Session dismissal still works. */ }
    setWelcomed(true);
  }

  async function openFavorite(routine: PracticeRoutine) {
    if (working.current) return;
    working.current = true;
    setError("");
    setStarting(true);
    try {
      const active = sessions?.filter((session) => session.completedAt === null && session.routineId === routine.id)
        .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0];
      const session = active ?? await startPractice(routine);
      location.hash = routeHref("practice", { session: session.id });
    } catch {
      setError("Could not start this routine. Try again.");
    } finally {
      working.current = false;
      setStarting(false);
    }
  }

  return <div className="page-content home-book">
    <header className="page-heading home-heading"><h1>Home</h1></header>
    {unavailable ? <section className="home-section"><h2>Home is unavailable</h2><Button tone="secondary" onClick={() => location.reload()}>Reload Pin</Button></section>
      : !ready ? <div className="home-loading"><Skeleton label="Loading your golf journal" /></div>
      : !hasRecords ? <StartHome standalone={standalone} onStart={onStart} onInstall={onInstall} />
      : <div className="home-personal">
        <div className="home-primary">
          {lastRound ? <RecentRound round={lastRound} onRound={onRound} /> : lastPractice ? <RecentPractice session={lastPractice} /> : null}
          {lastRound && rounds && rounds.filter((round) => round.status === "complete").length > 1 && <section className="home-section home-trend">
            <header><h2>Recent scoring</h2><a href="#game" className="text-button">Explore Game <Icon name="chevron" size={16} /></a></header>
            <SampleChart rounds={rounds.filter((round) => round.status === "complete").slice(0, 10)} />
          </section>}
          {activeSessions.length > 0 && <section className="home-section">
            <h2>In progress</h2>
            {activeSessions.map((session) => <a className="home-row" key={session.href} href={session.href}><Icon name={session.kind === "round" ? "game" : "practice"} size={20} /><span><strong>{session.title}</strong><small>{session.kind === "round" ? "Round" : "Practice"} in progress</small></span><Icon name="chevron" size={17} /></a>)}
          </section>}
          {recent.length > 0 && <section className="home-section">
            <h2>Recent activity</h2>
            <ul>{recent.map(({ record, type, date }) => <li key={`${type}:${record.id}`}>
              {type === "round" ? <button type="button" className="home-row" onClick={() => onRound(record)}><Icon name="game" size={20} /><span><strong>{record.courseName}</strong><small>Round</small></span><time dateTime={date}>{formatDate(date, shortDate)}</time><Icon name="chevron" size={17} /></button>
                : <a className="home-row" href="#journal"><Icon name={type === "practice" ? "practice" : "journal"} size={20} /><span><strong>{type === "practice" ? record.routineName : record.title}</strong><small>{type === "practice" ? "Practice" : "Journal entry"}</small></span><time dateTime={date}>{formatDate(date, shortDate)}</time><Icon name="chevron" size={17} /></a>}
            </li>)}</ul>
          </section>}
        </div>
        <div className="home-secondary">
          <section className="home-section home-quick">
            <h2>Up next</h2>
            {lastPractice && !lastRound ? <>
              <a className="button button--primary" href="#practice"><Icon name="practice" size={18} /> Start a practice test</a>
              <Button tone="secondary" onClick={onStart}><Icon name="plus" size={18} /> Record a round</Button>
            </> : <>
              <Button onClick={onStart}><Icon name="plus" size={18} /> Record a round</Button>
              <a className="button button--secondary" href="#practice"><Icon name="practice" size={18} /> Start a practice test</a>
            </>}
          </section>
          {lastPractice && lastRound && <RecentPractice session={lastPractice} />}
          <section className={`home-section home-focus${focus ? "" : " home-focus--empty"}`}>
            <h2>Current focus</h2>
            {focus ? <a className="home-row" href={focus.href}><span><strong>{focus.title}</strong>{focus.body && <small>{focus.body}</small>}</span><Icon name="chevron" size={17} /></a>
              : <a className="home-row" href="#focus"><span><strong>Choose a focus</strong><small>Pick one thing to work on.</small></span><Icon name="chevron" size={17} /></a>}
            {focus && <a className="text-button" href="#focus">Open Focus</a>}
          </section>
          {favorites.length > 0 && <section className="home-section">
            <h2>Favorite routines</h2>
            {favorites.map((routine) => <button type="button" key={routine.id} disabled={starting} className="home-row" onClick={() => void openFavorite(routine)}><Icon name="practice" size={20} /><span><strong>{routine.name}</strong>{routine.category && <small>{routine.category}</small>}</span><Icon name="chevron" size={17} /></button>)}
            {error && <p className="form-error" role="alert">{error}</p>}
          </section>}
        </div>
      </div>}
    {standalone && ready && !unavailable && !hasRecords && !welcomed && <Dialog title="Welcome to Pin" className="pin-sheet" onClose={finishWelcome}>
      <div className="home-welcome__brand"><ContourMark size={44} /><p>Your golf journal works offline. Rounds and practice stay on this device.</p></div>
      <div className="home-welcome__actions">
        <Button onClick={() => { finishWelcome(); onStart(); }}>Record a round</Button>
        <a className="button button--secondary" href="#practice" onClick={finishWelcome}>Start a practice test</a>
        <Button tone="quiet" onClick={finishWelcome}>Get started</Button>
      </div>
    </Dialog>}
  </div>;
}
