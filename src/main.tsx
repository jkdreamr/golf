/// <reference types="vite-plugin-pwa/client" />

import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { useRegisterSW } from "virtual:pwa-register/react";
import type { Round } from "./domain/types";
import { usePracticeSessions, useRounds } from "./data/hooks";
import { DEMO_ROUNDS, seedDemo } from "./data/demo";
import { seedDefaults } from "./data/templates";
import { applyHoleChanges } from "./data/rounds";
import { defaultGameFilters, PerformanceExplorer, SampleChart } from "./app/game";
import { Dialog, EmptyState, Icon, ListRow, PinMark } from "./app/common";
import { DataPage, PrintableSheet } from "./app/home/settings";
import { Journal } from "./app/journal";
import { PracticePage } from "./app/practice";
import { RoundInstrument, RoundRecorder, RoundSetupDialog } from "./app/play";
import { Courses } from "./app/play/courses";
import { LivingScorecard } from "./app/ui/scorecard";
import { Home } from "./app/home";
import { isStandalone, routeHref, useRoute } from "./app/shell/router";
import { Workspace } from "./app/shell/workspace";
import "./styles/system.css";

type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };

function latestUpdated<T extends { updatedAt: string }>(items: T[]) {
  return items.reduce<T | undefined>((latest, item) =>
    !latest || Date.parse(item.updatedAt) > Date.parse(latest.updatedAt) ? item : latest, undefined);
}

function DemoScorecard({ round = DEMO_ROUNDS.at(-1)! }: { round?: Round }) {
  const [hole, setHole] = useState(0);
  const [metric, setMetric] = useState("score");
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
  return <main id="main" className="landing pin-landing" tabIndex={-1}>
    <section className="pin-landing__hero">
      <h1>Your golf journal.</h1>
      <p>Record rounds on the course, build a practice habit, and see how your game changes.</p>
      <div className="button-row"><a className="button button--primary" href="#home">Open Pin</a><a className="button button--secondary" href="#demo">Try the demo</a></div>
    </section>
    <div className="pin-landing__previews">
      <section className="pin-landing__phone" aria-label="Interactive Record preview">
        <RoundInstrument round={round} index={index} onSelect={setIndex} onNext={() => setIndex((index + 1) % round.holes.length)} onRecord={(change) => setRound((current) => ({ ...current, holes: current.holes.map((hole, i) => i === index ? applyHoleChanges(hole, change) : hole) }))} preview />
      </section>
      <section className="pin-landing__chart" aria-label="Interactive Game preview"><h2>Game</h2><SampleChart rounds={DEMO_ROUNDS} /></section>
    </div>
    <footer className="landing-footer"><span><PinMark size={21} /> Pin</span><button className="text-button" onClick={onPrint}>Print a stat sheet</button></footer>
  </main>;
}

function App() {
  const route = useRoute();
  const { page } = route;
  const isPersonal = page !== "landing" && page !== "demo";
  const [theme, setTheme] = useState<"light" | "dark" | null>(() => localStorage.getItem("pin-theme") === "dark" ? "dark" : localStorage.getItem("pin-theme") === "light" ? "light" : null);
  const [dialog, setDialog] = useState<"record" | "round" | "print" | "install" | "note" | "search" | null>(null);
  const [query, setQuery] = useState("");
  const [inspected, setInspected] = useState<Round>();
  const [gameFilters, setGameFilters] = useState(defaultGameFilters);
  const [demoFilters, setDemoFilters] = useState(defaultGameFilters);
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);
  const [storageError, setStorageError] = useState(false);
  const [onboarding, setOnboarding] = useState(() => isStandalone() && localStorage.getItem("pin-onboarded") !== "yes");
  const practiceSessions = usePracticeSessions(isPersonal ? "personal" : "none") ?? [];
  const loadedRounds = useRounds(isPersonal ? "personal" : "none");
  const rounds = isPersonal ? loadedRounds ?? [] : [];
  const demoRounds = useRounds(page === "demo" ? "demo" : "none") ?? [];
  const demoPractice = usePracticeSessions(page === "demo" ? "demo" : "none") ?? [];
  const round = (page === "demo" ? demoRounds : rounds).find((item) => item.id === route.recordId);
  const { needRefresh: [needsRefresh], offlineReady: [offlineReady], updateServiceWorker } = useRegisterSW();

  useEffect(() => {
    function install(event: Event) { event.preventDefault(); setInstallEvent(event as InstallEvent); }
    window.addEventListener("beforeinstallprompt", install);
    return () => window.removeEventListener("beforeinstallprompt", install);
  }, []);

  useEffect(() => {
    if (isPersonal) void seedDefaults().catch(() => setStorageError(true));
  }, [isPersonal]);
  useEffect(() => {
    if (page === "demo") void seedDemo().catch(() => setStorageError(true));
  }, [page]);

  useEffect(() => {
    setInspected(undefined);
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [page]);

  useEffect(() => {
    if (page === "landing") return;
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || document.querySelector("dialog[open]")) return;
      const key = event.key.toLowerCase();
      if ((event.metaKey || event.ctrlKey) && key === "k") {
        event.preventDefault();
        setQuery("");
        setDialog("search");
        return;
      }
      if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || (event.target instanceof HTMLElement && event.target.closest("input, textarea, select, [contenteditable]"))) return;
      const pages = { h: "home", g: "game", p: "practice", j: "journal" } as const;
      if (key === "r") setDialog("record");
      if (key === "h" || key === "g" || key === "p" || key === "j") location.hash = routeHref(pages[key]);
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [page]);

  useEffect(() => {
    if (theme) { document.documentElement.dataset.theme = theme; localStorage.setItem("pin-theme", theme); }
    else { delete document.documentElement.dataset.theme; localStorage.removeItem("pin-theme"); }
    const preference = matchMedia("(prefers-color-scheme: dark)");
    function updateChrome() {
      const dark = theme === "dark" || (theme === null && preference.matches);
      document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute("content", dark ? "#121316" : "#f8f8f5");
      document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-status-bar-style"]')?.setAttribute("content", dark ? "black-translucent" : "default");
    }
    updateChrome();
    preference.addEventListener("change", updateChrome);
    return () => preference.removeEventListener("change", updateChrome);
  }, [theme]);

  async function install() {
    if (!installEvent) { setDialog("install"); return; }
    try { await installEvent.prompt(); await installEvent.userChoice; setInstallEvent(null); }
    catch { setDialog("install"); }
  }

  const onStartRound = () => setDialog("round");
  const onPrint = () => setDialog("print");
  const active = rounds.filter((item) => item.status === "in-progress");
  const complete = rounds.filter((item) => item.status === "complete" && (item.aggregate || item.holes.some((hole) => hole.played)));
  function openRound(item: Round) {
    location.hash = routeHref(page === "record" || page === "landing" ? "game" : page, { round: item.id });
  }
  function closeRound() { location.replace(routeHref(page === "record" ? "game" : page)); }

  const main = <main className="app-main" id="main" tabIndex={-1}>
    {(!round || round.status === "complete") && page !== "data" && <a className="icon-button pin-mobile-settings" href="#data" aria-label="Settings"><Icon name="settings" /></a>}
    {round && page !== "demo" ? <RoundRecorder key={round.id} initialRound={round} onDone={closeRound} onBack={closeRound} /> : <>
      {route.recordId && !round && (page === "demo" ? demoRounds.length > 0 : loadedRounds) && <div className="page-content"><EmptyState title="Round not found." action={<button className="button button--secondary" onClick={closeRound}>Back</button>} /></div>}
      {!route.recordId && page === "record" && <div className="page-content"><div className="page-heading"><h1>Record</h1></div><button className="button button--primary" onClick={onStartRound}>Record a Round</button></div>}
      {page === "home" && <Home rounds={rounds} sessions={practiceSessions} onStart={onStartRound} onRound={openRound} />}
      {page === "game" && <PerformanceExplorer rounds={complete} active={active} practiceSessions={practiceSessions} filters={gameFilters} onFiltersChange={setGameFilters} onStartRound={onStartRound} onRound={openRound} onInspectRound={setInspected} />}
      {page === "journal" && <Journal rounds={rounds} onRound={openRound} showNote={dialog === "note"} onNoteClose={() => setDialog(null)} />}
      {page === "practice" && <PracticePage key={route.sessionId ?? "practice"} resumeId={route.sessionId} onResumeExit={() => location.replace("#practice")} />}
      {page === "data" && <DataPage rounds={rounds} onPrint={onPrint} theme={theme} onThemeChange={setTheme} onInstall={() => void install()} />}
      {page === "courses" && <Courses onRecord={onStartRound} />}
      {page === "demo" && <><div className="page-content demo-workspace">
        <div className="page-heading"><h1>Demo Scorecard</h1><p>Sample rounds are separate from your journal.</p><a href="#home" className="button button--secondary">Start with Your Own Data</a></div>
        <DemoScorecard key={round?.id ?? "default"} round={round} />
      </div><PerformanceExplorer rounds={demoRounds} practiceSessions={demoPractice} isDemo filters={demoFilters} onFiltersChange={setDemoFilters} onStartRound={onStartRound} onInspectRound={setInspected} /></>}
    </>}
  </main>;

  return <>
    <a className="skip-link" href="#main" onClick={(event) => { event.preventDefault(); document.getElementById("main")?.focus(); }}>Skip to Content</a>
    {storageError && <p className="page-content form-error" role="alert">Pin could not open local storage. Check your browser settings and reload.</p>}
    {needsRefresh && !round && <aside className="pwa-notice"><span>A new version of Pin is ready.</span><button className="button button--secondary" onClick={() => void updateServiceWorker(true)}>Update & reload</button></aside>}
    {offlineReady && <div className="sr-only" role="status">Pin is ready to open offline.</div>}
    {page === "landing" ? <><header className="site-header"><div className="site-header__inner"><a href="/" className="brand" aria-label="Pin landing"><span className="brand-mark"><PinMark size={24} /></span><span>Pin<span className="brand-period">.</span></span></a></div></header><Landing onPrint={onPrint} /></>
      : <Workspace page={page} standalone={isStandalone()} round={latestUpdated(active)} practice={isPersonal ? latestUpdated(practiceSessions.filter((item) => !item.completedAt)) : undefined} inspector={round?.status === "complete" ? round : inspected} onRecord={() => setDialog("record")} onSearch={() => { setQuery(""); setDialog("search"); }}>{main}</Workspace>}
    {onboarding && page === "home" && <Dialog title="Welcome to Pin" onClose={() => { localStorage.setItem("pin-onboarded", "yes"); setOnboarding(false); }}><EmptyState title="Keep your game.">Record rounds and practice offline. Your records stay on this device.</EmptyState><button className="button button--primary" onClick={() => { localStorage.setItem("pin-onboarded", "yes"); setOnboarding(false); }}>Get started</button></Dialog>}
    {dialog === "search" && <Dialog title="Search Pin" onClose={() => setDialog(null)}><label className="field"><span>Find a round or page</span><input type="search" autoFocus value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <div className="pin-group">{["Home", "Game", "Practice", "Journal", "Settings"].filter((name) => name.toLowerCase().includes(query.trim().toLowerCase())).map((name) => <ListRow key={name} title={name} onClick={() => { setDialog(null); location.hash = "#" + name.toLowerCase(); }} />)}
      {query.trim() && rounds.filter((item) => item.courseName.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 8).map((item) => <ListRow key={item.id} title={item.courseName} onClick={() => { setDialog(null); location.hash = routeHref("journal", { round: item.id }); }} />)}</div></Dialog>}
    {dialog === "record" && <Dialog title="What are you recording?" onClose={() => setDialog(null)}><div className="form-stack"><button className="button button--primary" onClick={onStartRound}>Record a Round</button><a className="button button--secondary" href="#practice" onClick={() => setDialog(null)}>Practice Session</a><a href="#journal" className="button button--secondary" onClick={() => setDialog("note")}>Journal entry</a></div></Dialog>}
    {dialog === "round" && <RoundSetupDialog onClose={() => setDialog(null)} onStarted={(item) => { setDialog(null); location.hash = routeHref("game", { round: item.id }); }} />}
    {dialog === "print" && <PrintableSheet onClose={() => setDialog(null)} />}
    {dialog === "install" && <Dialog title="Install Pin" onClose={() => setDialog(null)}><EmptyState title="Add Pin to your device.">In Safari on iPhone, use Share, then Add to Home Screen. On a supported desktop browser, look for Install in the address bar or browser menu. Open Pin once online before taking it offline.</EmptyState></Dialog>}
  </>;
}

createRoot(document.getElementById("root")!).render(<App />);
