/// <reference types="vite-plugin-pwa/client" />

import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { useLiveQuery } from "dexie-react-hooks";
import { useRegisterSW } from "virtual:pwa-register/react";
import type { Round } from "./domain/types";
import { db } from "./data/database";
import { DEMO_PRACTICE, DEMO_ROUNDS } from "./data/demo";
import { seedDefaults } from "./data/templates";
import { getScoreToPar, summarizePerformance } from "./stats/engine";
import { PerformanceExplorer, SampleChart } from "./app/analytics";
import { Dialog, EmptyState, PinMark, formatDate } from "./app/common";
import { DataPage, PrintableSheet } from "./app/data";
import { Journal } from "./app/journal";
import { PracticePage } from "./app/practice";
import { LivingScorecard, RoundRecorder, RoundSetupDialog } from "./app/round";
import "./styles/global.css";
import "./styles/app.css";

type Page = "home" | "game" | "journal" | "practice" | "data" | "demo";
type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };

function pageFromHash(): Page {
  const hash = location.hash.slice(1);
  return hash === "game" || hash === "journal" || hash === "practice" || hash === "data" || hash === "demo" ? hash : "home";
}

function DemoScorecard() {
  const [hole, setHole] = useState(0);
  const [metric, setMetric] = useState("score");
  const round = DEMO_ROUNDS[DEMO_ROUNDS.length - 1];
  const selected = round.holes[hole];
  return <section className="hero-instrument" aria-label="Interactive demo scorecard">
    <header className="instrument-bar"><span>Scorecard</span><span>Sample Round</span></header>
    <div className="instrument-heading"><div><h2>{round.courseName}</h2><p>{round.teeName} Tees, {round.holeCount} Holes</p></div><div className="instrument-stat"><strong>{round.holes.reduce((total, item) => total + (item.score ?? 0), 0)}</strong><small>Strokes</small></div></div>
    <LivingScorecard round={round} selectedHole={hole} onSelectHole={setHole} metric={metric} onMetricChange={setMetric} compact />
    <div className="instrument-footer" aria-live="polite"><strong>Hole {selected.number}</strong><span>Par {selected.par ?? "—"}, {selected.score ?? "—"} strokes, {selected.putts ?? "—"} putts</span></div>
  </section>;
}

function SamplePractice() {
  const [results, setResults] = useState<boolean[]>([]);
  return <div className="story-instrument sample-practice">
    <header><strong>Putting Ladder</strong><span>Sample Practice</span></header>
    <p className="sample-distance">{[3, 6, 9, 12][results.length % 4]} <small>ft</small></p>
    <div className="button-row"><button className="attempt-button attempt-button--made" onClick={() => setResults((values) => [...values, true])}>Made</button><button className="attempt-button" onClick={() => setResults((values) => [...values, false])}>Missed</button></div>
    <footer><span role="status">{results.filter(Boolean).length} of {results.length} made</span><button className="text-button" disabled={!results.length} onClick={() => setResults((values) => values.slice(0, -1))}>Undo</button></footer>
  </div>;
}

function Landing({ onPrint, onInstall }: { onPrint: () => void; onInstall: () => void }) {
  const [review, setReview] = useState(false);
  const sample = DEMO_ROUNDS.at(-1)!;
  const summary = summarizePerformance([sample]);
  return <main id="main" className="landing" tabIndex={-1}>
    <section className="hero">
      <div className="hero-copy">
        <p className="eyebrow hero-kicker">A Personal Golf Journal</p>
        <h1>Know your game.</h1>
        <p className="hero-description">Record your rounds. Practice with intent. See what the score alone won't tell you.</p>
        <div className="button-row hero-actions"><a className="button button--primary" href="#game">Start Tracking</a><a className="button button--secondary" href="#demo">Try the Demo</a></div>
        <p className="hero-footnote">No account. Your game stays on this device.</p>
      </div>
      <div className="hero-product">
        {review ? <section className="story-instrument sample-summary" aria-label="Sample Round Summary"><header><strong>Round Summary</strong><span>{sample.courseName}</span></header><dl>
          <div><dt>Strokes</dt><dd>{summary.scoring.total}</dd></div><div><dt>Putts</dt><dd>{summary.putts.total}</dd></div><div><dt>Fairways</dt><dd>{summary.fairways.hits}/{summary.fairways.recorded}</dd></div><div><dt>GIR</dt><dd>{summary.greens.hits}/{summary.greens.recorded}</dd></div>
        </dl></section> : <DemoScorecard />}
        <button className="button button--secondary hero-review" onClick={() => setReview((show) => !show)}>{review ? "Back to Scorecard" : "Review This Round"}</button>
      </div>
    </section>
    <section className="landing-story" aria-label="Review Your Game">
      <div><h2>See how your game changes.</h2><p>Move across the chart to revisit any round and see it against your moving average.</p></div>
      <div className="story-instrument"><header><strong>Strokes per Hole</strong><span>Sample Rounds</span></header><SampleChart rounds={DEMO_ROUNDS} /></div>
    </section>
    <section className="landing-story" aria-label="Practice">
      <div><h2>Make practice count.</h2><p>Log each rep, keep what you learn, and pick up where you left off.</p></div>
      <SamplePractice />
    </section>
    <section className="landing-tools"><div><h2>Paper or pocket.</h2><p>Take a printable sheet to the course or install Pin for offline recording.</p></div><div className="button-row"><button className="button button--secondary" onClick={onPrint}>Make a Stat Sheet</button><button className="button button--primary" onClick={onInstall}>Install Pin</button></div></section>
    <footer className="landing-footer"><span><PinMark size={21} /> Pin</span><small>Private by design. Made for your next round.</small></footer>
  </main>;
}

function App() {
  const [page, setPage] = useState(pageFromHash);
  const [theme, setTheme] = useState<"light" | "dark" | null>(() => localStorage.getItem("pin-theme") === "dark" ? "dark" : localStorage.getItem("pin-theme") === "light" ? "light" : null);
  const [round, setRound] = useState<Round | null>(null);
  const [initialMode, setInitialMode] = useState<"hole" | "table">("hole");
  const [dialog, setDialog] = useState<"record" | "round" | "print" | "install" | null>(null);
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);
  const [storageError, setStorageError] = useState(false);
  const practiceSessions = useLiveQuery(() => page === "game" ? db.practiceSessions.toArray() : [], [page]) ?? [];
  const rounds = useLiveQuery(() => page === "home" || page === "demo" ? [] : db.rounds.orderBy("startedAt").reverse().toArray(), [page]) ?? [];
  const { needRefresh: [needsRefresh], offlineReady: [offlineReady], updateServiceWorker } = useRegisterSW();

  useEffect(() => {
    function route() {
      setPage(pageFromHash());
      setRound(null);
      window.scrollTo({ top: 0, behavior: "instant" });
    }
    function install(event: Event) { event.preventDefault(); setInstallEvent(event as InstallEvent); }
    window.addEventListener("hashchange", route);
    window.addEventListener("beforeinstallprompt", install);
    return () => { window.removeEventListener("hashchange", route); window.removeEventListener("beforeinstallprompt", install); };
  }, []);

  useEffect(() => {
    if (page !== "home" && page !== "demo") void seedDefaults().catch(() => setStorageError(true));
  }, [page]);

  useEffect(() => {
    if (theme) { document.documentElement.dataset.theme = theme; localStorage.setItem("pin-theme", theme); }
  }, [theme]);

  function toggleTheme() {
    const dark = theme === "dark" || (theme === null && matchMedia("(prefers-color-scheme: dark)").matches);
    setTheme(dark ? "light" : "dark");
  }

  async function install() {
    if (!installEvent) { setDialog("install"); return; }
    try { await installEvent.prompt(); await installEvent.userChoice; setInstallEvent(null); }
    catch { setDialog("install"); }
  }

  const onStartRound = () => setDialog("round");
  const onPrint = () => setDialog("print");
  const active = rounds.filter((item) => item.status === "in-progress");
  const complete = rounds.filter((item) => item.status === "complete" && item.holes.some((hole) => hole.played));
  const newest = complete[0];
  const scoreToPar = newest ? getScoreToPar(newest) : null;
  function openRound(item: Round, mode: "hole" | "table" = "hole") {
    setInitialMode(mode);
    setRound(item);
  }

  return <>
    <a className="skip-link" href="#main" onClick={(event) => { event.preventDefault(); document.getElementById("main")?.focus(); }}>Skip to Content</a>
    <div className={page === "home" ? "site-shell" : "site-shell site-shell--app"}>
    <header className="site-header"><div className="site-header__inner">
      <a href="#home" className="brand" aria-label="Pin home"><span className="brand-mark"><PinMark size={24} /></span><span>Pin<span className="brand-period">.</span></span></a>
      {page === "home" ? <nav className="site-nav" aria-label="Explore Pin"><a href="#demo">Demo</a><button className="text-button" onClick={onPrint}>Stat Sheet</button></nav> :
        <nav className="site-nav app-navigation" aria-label="Main navigation">{(["game", "journal", "practice"] as const).map((name) => <a key={name} href={`#${name}`} aria-current={page === name ? "page" : undefined}>{name[0].toUpperCase() + name.slice(1)}</a>)}<button className="button button--primary record-action" onClick={() => setDialog("record")}>Record</button></nav>}
      <div className="header-actions"><button className="icon-button theme-button" type="button" onClick={toggleTheme} aria-label="Toggle light or dark theme"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2m0-14-2 2M5 19l2-2" /></svg></button>
      {page === "home" ? <a className="button button--primary header-cta" href="#game">Open Pin</a> :
        <a className="data-link" href="#data" aria-current={page === "data" ? "page" : undefined}>Data</a>}</div>
    </div></header>
    <div className="site-shell__content">
    {storageError && <p className="page-content form-error" role="alert">Pin could not open local storage. Check your browser settings and reload.</p>}
    {needsRefresh && !round && <aside className="pwa-notice"><span>A new version of Pin is ready.</span><button className="button button--secondary" onClick={() => void updateServiceWorker(true)}>Update & reload</button></aside>}
    {offlineReady && <div className="sr-only" role="status">Pin is ready to open offline.</div>}
    {page === "home" ? <Landing onPrint={onPrint} onInstall={() => void install()} /> : <main className="app-main" id="main" tabIndex={-1}>
      {round ? <RoundRecorder key={round.id} initialRound={round} initialMode={initialMode} onDone={() => setRound(null)} onBack={() => setRound(null)} /> : <>
        {page === "game" && <>
          {(active.length > 0 || newest) && <div className="page-content game-rounds">
            {active.map((item) => <button className="resume-practice__row" key={item.id} onClick={() => openRound(item)}><span><strong>{item.courseName}</strong><small>{item.holes.filter((hole) => hole.played).length} of {item.holeCount} holes entered</small></span><span>Resume Round</span></button>)}
            {newest && <button className="resume-practice__row" onClick={() => openRound(newest)}><span><strong>{newest.courseName}</strong><small>Last completed round · {formatDate(newest.startedAt)}{scoreToPar !== null ? ` · ${scoreToPar === 0 ? "E" : scoreToPar > 0 ? `+${scoreToPar}` : scoreToPar} on holes with par and score` : ""}</small></span><span>Review Scorecard</span></button>}
          </div>}
          <PerformanceExplorer rounds={complete} practiceSessions={practiceSessions} onStartRound={onStartRound} />
        </>}
        {page === "journal" && <Journal rounds={rounds} onRound={openRound} />}
        {page === "practice" && <PracticePage />}
        {page === "data" && <DataPage rounds={rounds} onPrint={onPrint} />}
        {page === "demo" && <><div className="page-content demo-workspace">
          <div className="page-heading"><p className="eyebrow">Pin demo</p><h1>Play with the scorecard.</h1><p>Tap a hole or switch stats. These rounds are samples, separate from your journal.</p><a href="#game" className="button button--secondary">Start with Your Own Data</a></div>
          <DemoScorecard />
        </div><PerformanceExplorer rounds={DEMO_ROUNDS} practiceSessions={DEMO_PRACTICE} isDemo onStartRound={onStartRound} /></>}
      </>}
    </main>}
    {dialog === "record" && <Dialog title="What are you recording?" onClose={() => setDialog(null)}><div className="form-stack"><button className="button button--primary" onClick={onStartRound}>Record a Round</button><a className="button button--secondary" href="#practice" onClick={() => { setDialog(null); setRound(null); }}>Practice Session</a></div></Dialog>}
    {dialog === "round" && <RoundSetupDialog onClose={() => setDialog(null)} onStarted={(item, mode) => { setDialog(null); if (page !== "game") { history.pushState(null, "", "#game"); setPage("game"); } openRound(item, mode); }} />}
    {dialog === "print" && <PrintableSheet onClose={() => setDialog(null)} />}
    {dialog === "install" && <Dialog title="Install Pin" onClose={() => setDialog(null)}><EmptyState title="Add Pin to your device.">In Safari on iPhone, use Share, then Add to Home Screen. On a supported desktop browser, look for Install in the address bar or browser menu. Open Pin once online before taking it offline.</EmptyState></Dialog>}
    </div></div>
  </>;
}

createRoot(document.getElementById("root")!).render(<App />);
