/// <reference types="vite-plugin-pwa/client" />

import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { useLiveQuery } from "dexie-react-hooks";
import { useRegisterSW } from "virtual:pwa-register/react";
import type { Round } from "./domain/types";
import { db } from "./data/database";
import { DEMO_PRACTICE, DEMO_ROUNDS } from "./data/demo";
import { seedDefaults } from "./data/templates";
import { applyHoleChanges } from "./data/rounds";
import { PerformanceExplorer, SampleChart } from "./app/analytics";
import { Dialog, EmptyState, Icon, PinMark } from "./app/common";
import { DataPage, PrintableSheet } from "./app/data";
import { Journal } from "./app/journal";
import { PracticePage } from "./app/practice";
import { LivingScorecard, RoundInstrument, RoundRecorder, RoundSetupDialog } from "./app/round";
import "./styles/global.css";
import "./styles/app.css";
import "./styles/v3.css";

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

function Landing({ onPrint }: { onPrint: () => void }) {
  const [round, setRound] = useState(() => ({ ...DEMO_ROUNDS.at(-1)!, holes: DEMO_ROUNDS.at(-1)!.holes.slice(0, 9) }));
  const [index, setIndex] = useState(0);
  return <main id="main" className="landing v3-landing" tabIndex={-1}>
    <section className="v3-landing__hero">
      <h1>Your golf journal.</h1>
      <p>Record rounds on the course, build a practice habit, and see how your game changes.</p>
      <div className="button-row"><a className="button button--primary" href="#game">Open Pin</a><button className="button button--secondary" onClick={onPrint}>Print a stat sheet</button></div>
    </section>
    <div className="v3-landing__previews">
      <section className="v3-landing__phone" aria-label="Interactive Record preview">
        <RoundInstrument round={round} index={index} onSelect={setIndex} onNext={() => setIndex((index + 1) % round.holes.length)} onRecord={(change) => setRound((current) => ({ ...current, holes: current.holes.map((hole, i) => i === index ? applyHoleChanges(hole, change) : hole) }))} preview />
      </section>
      <section className="v3-landing__chart" aria-label="Interactive Game preview"><h2>Game</h2><SampleChart rounds={DEMO_ROUNDS} /></section>
    </div>
    <ul className="v3-landing__facts"><li>Works offline.</li><li>Your data stays on this device.</li><li>Free.</li></ul>
    <footer className="landing-footer"><span><PinMark size={21} /> Pin</span></footer>
  </main>;
}

function App() {
  const [page, setPage] = useState(pageFromHash);
  const [theme, setTheme] = useState<"light" | "dark" | null>(() => localStorage.getItem("pin-theme") === "dark" ? "dark" : localStorage.getItem("pin-theme") === "light" ? "light" : null);
  const [round, setRound] = useState<Round | null>(null);
  const [initialMode, setInitialMode] = useState<"hole" | "table">("hole");
  const [dialog, setDialog] = useState<"record" | "round" | "print" | "install" | "note" | null>(null);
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
    else { delete document.documentElement.dataset.theme; localStorage.removeItem("pin-theme"); }
  }, [theme]);

  async function install() {
    if (!installEvent) { setDialog("install"); return; }
    try { await installEvent.prompt(); await installEvent.userChoice; setInstallEvent(null); }
    catch { setDialog("install"); }
  }

  const onStartRound = () => setDialog("round");
  const onPrint = () => setDialog("print");
  const active = rounds.filter((item) => item.status === "in-progress");
  const complete = rounds.filter((item) => item.status === "complete" && item.holes.some((hole) => hole.played));
  function openRound(item: Round, mode: "hole" | "table" = "hole") {
    setInitialMode(mode);
    setRound(item);
  }

  return <>
    <a className="skip-link" href="#main" onClick={(event) => { event.preventDefault(); document.getElementById("main")?.focus(); }}>Skip to Content</a>
    <div className={page === "home" ? "site-shell" : "site-shell site-shell--app v3-app"}>
    <header className="site-header"><div className="site-header__inner">
      <a href="#home" className="brand" aria-label="Pin home"><span className="brand-mark"><PinMark size={24} /></span><span>Pin<span className="brand-period">.</span></span></a>
      {page === "home" ? <a className="button button--primary header-cta" href="#game">Open Pin</a> : <>
        <nav className="site-nav app-navigation" aria-label="Main navigation">{(["game", "journal", "practice"] as const).map((name) => <a key={name} href={`#${name}`} aria-current={page === name ? "page" : undefined}><Icon name={name} /><span>{name[0].toUpperCase() + name.slice(1)}</span></a>)}<button className="button button--primary record-action" aria-label="Record" onClick={() => setDialog("record")}><Icon name="plus" /><span>Record</span></button></nav>
        <a className="data-link v3-desktop-settings" href="#data" aria-current={page === "data" ? "page" : undefined}><Icon name="settings" size={18} /> Settings</a>
      </>}
    </div></header>
    <div className="site-shell__content">
    {storageError && <p className="page-content form-error" role="alert">Pin could not open local storage. Check your browser settings and reload.</p>}
    {needsRefresh && !round && <aside className="pwa-notice"><span>A new version of Pin is ready.</span><button className="button button--secondary" onClick={() => void updateServiceWorker(true)}>Update & reload</button></aside>}
    {offlineReady && <div className="sr-only" role="status">Pin is ready to open offline.</div>}
    {page === "home" ? <Landing onPrint={onPrint} /> : <main className="app-main" id="main" tabIndex={-1}>
      {(!round || round.status === "complete") && page !== "data" && <a className="icon-button v3-mobile-settings" href="#data" aria-label="Settings"><Icon name="settings" /></a>}
      {round ? <RoundRecorder key={round.id} initialRound={round} initialMode={initialMode} onDone={() => setRound(null)} onBack={() => setRound(null)} /> : <>
        {page === "game" && <PerformanceExplorer rounds={complete} active={active} practiceSessions={practiceSessions} onStartRound={onStartRound} onRound={openRound} />}
        {page === "journal" && <Journal rounds={rounds} onRound={openRound} showNote={dialog === "note"} onNoteClose={() => setDialog(null)} />}
        {page === "practice" && <PracticePage />}
        {page === "data" && <DataPage rounds={rounds} onPrint={onPrint} theme={theme} onThemeChange={setTheme} onInstall={() => void install()} />}
        {page === "demo" && <><div className="page-content demo-workspace">
          <div className="page-heading"><h1>Demo Scorecard</h1><p>Sample rounds are separate from your journal.</p><a href="#game" className="button button--secondary">Start with Your Own Data</a></div>
          <DemoScorecard />
        </div><PerformanceExplorer rounds={DEMO_ROUNDS} practiceSessions={DEMO_PRACTICE} isDemo onStartRound={onStartRound} /></>}
      </>}
    </main>}
    {dialog === "record" && <Dialog title="What are you recording?" onClose={() => setDialog(null)}><div className="form-stack"><button className="button button--primary" onClick={onStartRound}>Record a Round</button><a className="button button--secondary" href="#practice" onClick={() => { setDialog(null); setRound(null); }}>Practice Session</a><a href="#journal" className="button button--secondary" onClick={() => setDialog("note")}>Journal entry</a></div></Dialog>}
    {dialog === "round" && <RoundSetupDialog onClose={() => setDialog(null)} onStarted={(item, mode) => { setDialog(null); if (page !== "game") { history.pushState(null, "", "#game"); setPage("game"); } openRound(item, mode); }} />}
    {dialog === "print" && <PrintableSheet onClose={() => setDialog(null)} />}
    {dialog === "install" && <Dialog title="Install Pin" onClose={() => setDialog(null)}><EmptyState title="Add Pin to your device.">In Safari on iPhone, use Share, then Add to Home Screen. On a supported desktop browser, look for Install in the address bar or browser menu. Open Pin once online before taking it offline.</EmptyState></Dialog>}
    </div></div>
  </>;
}

createRoot(document.getElementById("root")!).render(<App />);
