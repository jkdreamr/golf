/// <reference types="vite-plugin-pwa/client" />

import { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { useRegisterSW } from "virtual:pwa-register/react";
import type { Round } from "./domain/types";
import { usePracticeSessions, useRounds } from "./data/hooks";
import { seedDefaults } from "./data/templates";
import { defaultGameFilters } from "./app/game/filters";
import { Dialog, EmptyState, Icon, ListRow } from "./app/common";
import { Journal } from "./app/journal";
import { RoundRecorder, RoundSetupDialog } from "./app/play";
import { Courses } from "./app/play/courses";
import { LivingScorecard } from "./app/ui/scorecard";
import { Skeleton } from "./app/ui/primitives";
import { Home } from "./app/home";
import { isStandalone, routeHref, useRoute } from "./app/shell/router";
import { Workspace } from "./app/shell/workspace";
import "./styles/system.css";

const Landing = lazy(() => import("./app/landing").then(({ Landing }) => ({ default: Landing })));
const PerformanceExplorer = lazy(() => import("./app/game/explorer").then(({ PerformanceExplorer }) => ({ default: PerformanceExplorer })));
const PracticePage = lazy(() => import("./app/practice").then(({ PracticePage }) => ({ default: PracticePage })));
const FocusPage = lazy(() => import("./app/focus").then(({ FocusPage }) => ({ default: FocusPage })));
const DataPage = lazy(() => import("./app/home/settings").then(({ DataPage }) => ({ default: DataPage })));
const PrintableSheet = lazy(() => import("./app/home/settings").then(({ PrintableSheet }) => ({ default: PrintableSheet })));
const InstallGuide = lazy(() => import("./app/home/settings").then(({ InstallGuide }) => ({ default: InstallGuide })));
const VizGallery = lazy(() => import("./app/viz/gallery").then(({ VizGallery }) => ({ default: VizGallery })));
const YardageBook = lazy(() => import("./app/play/yardage-book").then(({ YardageBook }) => ({ default: YardageBook })));

type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };

function DemoScorecard({ round }: { round: Round }) {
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

function App() {
  const route = useRoute();
  const { page } = route;
  const isPersonal = page !== "landing" && page !== "demo" && page !== "viz";
  const [theme, setTheme] = useState<"light" | "dark" | null>(() => localStorage.getItem("pin-theme") === "dark" ? "dark" : localStorage.getItem("pin-theme") === "light" ? "light" : null);
  const [dialog, setDialog] = useState<"record" | "round" | "print" | "install" | "note" | "search" | null>(null);
  const [query, setQuery] = useState("");
  const [inspected, setInspected] = useState<Round>();
  const [gameFilters, setGameFilters] = useState(defaultGameFilters);
  const [demoFilters, setDemoFilters] = useState(defaultGameFilters);
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);
  const [storageError, setStorageError] = useState(false);
  const standalone = isStandalone();
  const loadedPracticeSessions = usePracticeSessions(isPersonal ? "personal" : "none");
  const practiceSessions = loadedPracticeSessions ?? [];
  const loadedRounds = useRounds(isPersonal ? "personal" : "none");
  const rounds = isPersonal ? loadedRounds ?? [] : [];
  const demoRounds = useRounds(page === "demo" ? "demo" : "none") ?? [];
  const demoPractice = usePracticeSessions(page === "demo" ? "demo" : "none") ?? [];
  const round = (page === "demo" ? demoRounds : rounds).find((item) => item.id === route.recordId);
  const demoRound = page === "demo" ? round ?? demoRounds.at(-1) : undefined;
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
    if (page === "demo") void import("./data/demo").then(({ seedDemo }) => seedDemo()).catch(() => setStorageError(true));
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
      const pages = { h: "home", g: "game", p: "practice", j: "journal", f: "focus" } as const;
      if (key === "r") setDialog("record");
      if (key === "h" || key === "g" || key === "p" || key === "j" || key === "f") location.hash = routeHref(pages[key]);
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
      document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute("content", dark ? "#000000" : "#ffffff");
      document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-status-bar-style"]')?.setAttribute("content", dark ? "black-translucent" : "default");
    }
    updateChrome();
    preference.addEventListener("change", updateChrome);
    return () => preference.removeEventListener("change", updateChrome);
  }, [theme]);

  async function install() {
    if (standalone) return;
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
    {!round && page !== "data" && <a className="icon-button pin-mobile-settings" href="#data" aria-label="Settings"><Icon name="settings" /></a>}
    <Suspense fallback={<div className="page-content"><Skeleton label="Loading" /></div>}>
    {round && page !== "demo" ? <RoundRecorder key={round.id} initialRound={round} onDone={closeRound} onBack={closeRound} /> : <>
      {route.recordId && !round && (page === "demo" ? demoRounds.length > 0 : loadedRounds) && <div className="page-content"><EmptyState title="Round not found." action={<button className="button button--secondary" onClick={closeRound}>Back</button>} /></div>}
      {!route.recordId && page === "record" && <div className="page-content"><div className="page-heading"><h1>Record</h1></div><button className="button button--primary" onClick={onStartRound}>Record a Round</button></div>}
      {page === "home" && !route.recordId && <Home rounds={loadedRounds} sessions={loadedPracticeSessions} standalone={standalone} unavailable={storageError} onStart={onStartRound} onRound={openRound} onInstall={() => void install()} />}
      {page === "game" && <PerformanceExplorer rounds={complete} active={active} practiceSessions={practiceSessions} filters={gameFilters} onFiltersChange={setGameFilters} loading={!loadedRounds && !storageError} onStartRound={onStartRound} onRound={openRound} onInspectRound={setInspected} />}
      {page === "focus" && <FocusPage rounds={rounds} sessions={practiceSessions} />}
      {page === "journal" && <Journal rounds={rounds} onRound={openRound} showNote={dialog === "note"} onNoteClose={() => setDialog(null)} />}
      {page === "practice" && <PracticePage key={route.sessionId ?? "practice"} resumeId={route.sessionId} onResumeExit={() => location.replace("#practice")} />}
      {page === "data" && <DataPage rounds={rounds} onPrint={onPrint} theme={theme} onThemeChange={setTheme} onInstall={standalone ? undefined : () => void install()} />}
      {page === "courses" && <Courses onRecord={onStartRound} />}
      {page === "yardage" && <YardageBook key={route.catalogCourseId} courseId={route.catalogCourseId} />}
      {page === "viz" && <VizGallery onInspect={setInspected} />}
      {page === "demo" && <><div className="page-content demo-workspace">
        <div className="page-heading"><h1>Demo Scorecard</h1><p>Sample rounds are separate from your journal.</p><a href="#home" className="button button--secondary">Start with Your Own Data</a></div>
        {demoRound && <DemoScorecard key={demoRound.id} round={demoRound} />}
      </div><PerformanceExplorer rounds={demoRounds} practiceSessions={demoPractice} isDemo filters={demoFilters} onFiltersChange={setDemoFilters} onStartRound={onStartRound} onInspectRound={setInspected} /></>}
    </>}
    </Suspense>
  </main>;

  return <>
    <a className="skip-link" href="#main" onClick={(event) => { event.preventDefault(); document.getElementById("main")?.focus(); }}>Skip to Content</a>
    {storageError && <p className="page-content form-error" role="alert">Storage blocked. Check browser settings and reload.</p>}
    {needsRefresh && !round && <aside className="pwa-notice"><span>Update available.</span><button className="button button--secondary" onClick={() => void updateServiceWorker(true)}>Update & reload</button></aside>}
    {offlineReady && <div className="sr-only" role="status">Ready offline.</div>}
    {page === "landing" ? <Suspense fallback={<main id="main" tabIndex={-1} className="app-main"><Skeleton label="Loading Pin" /></main>}>
      <Landing onPrint={onPrint} onInstall={() => void install()} />
    </Suspense>
      : <Workspace page={page} standalone={standalone} rounds={active} sessions={isPersonal ? practiceSessions : undefined} inspector={round?.status === "complete" ? round : page === "game" || page === "demo" || page === "viz" ? inspected : undefined} onRecord={() => setDialog("record")} onSearch={() => { setQuery(""); setDialog("search"); }}>{main}</Workspace>}
    {dialog === "search" && <Dialog title="Search Pin" onClose={() => setDialog(null)}><label className="field"><span>Find a round or page</span><input type="search" autoFocus value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <div className="pin-group">{["Home", "Game", "Practice", "Focus", "Journal", "Settings"].filter((name) => name.toLowerCase().includes(query.trim().toLowerCase())).map((name) => <ListRow key={name} title={name} onClick={() => { setDialog(null); location.hash = "#" + name.toLowerCase(); }} />)}
      {query.trim() && rounds.filter((item) => item.courseName.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 8).map((item) => <ListRow key={item.id} title={item.courseName} onClick={() => { setDialog(null); location.hash = routeHref("journal", { round: item.id }); }} />)}</div></Dialog>}
    {dialog === "record" && <Dialog title="What are you recording?" onClose={() => setDialog(null)}><div className="form-stack"><button className="button button--primary" onClick={onStartRound}>Record a Round</button><a className="button button--secondary" href="#practice" onClick={() => setDialog(null)}>Practice Session</a><a href="#journal" className="button button--secondary" onClick={() => setDialog("note")}>Journal entry</a></div></Dialog>}
    {dialog === "round" && <RoundSetupDialog onClose={() => setDialog(null)} onStarted={(item) => { setDialog(null); location.hash = routeHref("game", { round: item.id }); }} />}
    <Suspense fallback={null}>
      {dialog === "print" && <PrintableSheet onClose={() => setDialog(null)} />}
      {dialog === "install" && !standalone && <InstallGuide onClose={() => setDialog(null)} />}
    </Suspense>
  </>;
}

createRoot(document.getElementById("root")!).render(<App />);
