/// <reference types="vite-plugin-pwa/client" />

import { lazy, Suspense, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { useRegisterSW } from "virtual:pwa-register/react";
import type { Round } from "./domain/types";
import { usePracticeSessions, useRounds } from "./data/hooks";
import { seedDefaults } from "./data/templates";
import { getVerifiedScorecard } from "./data/course-catalog";
import { defaultGameFilters } from "./app/game/filters";
import { ScoringTrendCard } from "./app/game";
import { GameHeader, GameOverview, gameSection, gameView, type GameSection } from "./app/game/sections";
import { Dialog, EmptyState, Icon } from "./app/common";
import { Journal } from "./app/journal";
import { RoundRecorder, RoundSetupDialog } from "./app/play";
import { Courses } from "./app/play/courses";
import { LivingScorecard } from "./app/ui/scorecard";
import { Skeleton } from "./app/ui/primitives";
import { Home } from "./app/home";
import { isStandalone, routeHref, useRoute } from "./app/shell/router";
import { requestServiceWorkerUpdate } from "./app/shell/service-worker-update";
import { primaryDestinations, primaryHref, Workspace } from "./app/shell/workspace";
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
const RehearsalPage = lazy(() => import("./app/rehearsal").then(({ RehearsalPage }) => ({ default: RehearsalPage })));
const RehearsalEntry = lazy(() => import("./app/rehearsal").then(({ RehearsalEntry }) => ({ default: RehearsalEntry })));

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
  const [dialog, setDialog] = useState<"round" | "print" | "install" | "search" | null>(null);
  const [query, setQuery] = useState("");
  const [inspected, setInspected] = useState<Round>();
  const [gameFilters, setGameFilters] = useState(defaultGameFilters);
  const [demoFilters, setDemoFilters] = useState<typeof defaultGameFilters>({ ...defaultGameFilters, range: "5r" });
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
  const { needRefresh: [needsRefresh, setNeedsRefresh], offlineReady: [offlineReady] } = useRegisterSW({ onNeedReload: () => {} });
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState(false);

  async function updateAndReload() {
    setUpdating(true);
    setUpdateError(false);
    try {
      if (!await requestServiceWorkerUpdate(navigator.serviceWorker, () => location.reload())) setNeedsRefresh(false);
    } catch {
      setUpdateError(true);
    } finally {
      setUpdating(false);
    }
  }

  useEffect(() => {
    function install(event: Event) { event.preventDefault(); setInstallEvent(event as InstallEvent); }
    window.addEventListener("beforeinstallprompt", install);
    return () => window.removeEventListener("beforeinstallprompt", install);
  }, []);

  useEffect(() => {
    if (!isPersonal) return;
    void seedDefaults().catch(() => setStorageError(true));
    void import("./intelligence/ai/storage").then(({ aiDb }) => aiDb.open()).catch(() => {});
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
      const pages = { h: "play", p: "practice", j: "history", f: "focus" } as const;
      if (key === "r" && isPersonal) setDialog("round");
      if (key === "g") location.hash = primaryHref("history");
      if (key === "h" || key === "p" || key === "j" || key === "f") location.hash = routeHref(pages[key]);
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [page, isPersonal]);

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
  const complete = rounds.filter((item) => item.status === "complete" && (item.aggregate || item.holes.some((hole) => hole.played)));
  function openRound(item: Round) {
    location.hash = routeHref(item.status === "in-progress" ? "record" : "history", { round: item.id });
  }
  function closeRound() { location.replace(routeHref(page === "record" ? "play" : page, route.view ? { view: route.view } : undefined)); }
  const section = gameSection(route.view);
  const showGame = page === "history" && !route.recordId;
  function selectGameSection(next: GameSection) {
    if (section === next) return;
    const view = gameView(next);
    location.hash = routeHref("history", view ? { view } : undefined);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  const main = <main className="app-main" id="main" tabIndex={-1}>
    {!round && page !== "settings" && <a className="icon-button pin-mobile-settings" href="#settings" aria-label="Settings"><Icon name="settings" /></a>}
    {showGame && <GameHeader section={section} onSelect={selectGameSection} />}
    <Suspense fallback={<div className="page-content"><Skeleton label="Loading" /></div>}>
    {round && page !== "demo" ? <RoundRecorder key={`${page}:${round.id}`} initialRound={round} onDone={(item) => location.replace(routeHref("history", { round: item.id }))} onBack={closeRound} /> : <>
      {route.recordId && !round && (page === "demo" ? demoRounds.length > 0 : loadedRounds) && <div className="page-content"><EmptyState title="Round not found." action={<button className="button button--secondary" onClick={closeRound}>Back</button>} /></div>}
      {!route.recordId && (page === "play" || page === "record") && <Home rounds={loadedRounds} onStart={onStartRound} onRound={openRound} />}
      {showGame && (section === "Overview" ? <GameOverview>
        {!loadedRounds && !storageError ? <Skeleton label="Loading game" /> : complete.length ?
          <ScoringTrendCard rounds={complete} href={routeHref("history", { view: "trends" })} /> :
          <EmptyState title="No rounds yet" action={<button className="button button--primary" onClick={onStartRound}>Start round</button>} />}
        </GameOverview> : section === "History" ? <Journal rounds={rounds} onRound={openRound} /> :
        <PerformanceExplorer gameSection={section} rounds={complete} practiceSessions={practiceSessions} filters={gameFilters} onFiltersChange={setGameFilters} loading={!loadedRounds && !storageError} onStartRound={onStartRound} onRound={openRound} onInspectRound={setInspected} />)}
      {page === "practice" && (route.view === "focus" ? <FocusPage rounds={rounds} sessions={practiceSessions} /> :
        <PracticePage key={route.sessionId ?? "practice"} rounds={rounds} planningReady={Boolean(loadedRounds)} resumeId={route.sessionId} onResumeExit={() => location.replace("#practice")} />)}
      {page === "settings" && <DataPage rounds={rounds} onPrint={onPrint} theme={theme} onThemeChange={setTheme} onInstall={standalone ? undefined : () => void install()} />}
      {page === "courses" && <><Courses onRecord={onStartRound} /><RehearsalEntry /></>}
      {page === "yardage" && (route.view === "rehearsal" ? <RehearsalPage key={route.catalogCourseId} courseId={route.catalogCourseId} rounds={loadedRounds} loadVerifiedScorecard={getVerifiedScorecard} /> :
        <>{route.catalogCourseId && <RehearsalEntry courseId={route.catalogCourseId} />}<YardageBook key={route.catalogCourseId} courseId={route.catalogCourseId} /></>)}
      {page === "viz" && <VizGallery onInspect={setInspected} />}
      {page === "demo" && (route.view === "trends" ?
        <PerformanceExplorer rounds={demoRounds} practiceSessions={demoPractice} isDemo filters={demoFilters} onFiltersChange={setDemoFilters} onStartRound={onStartRound} onInspectRound={setInspected} /> :
        <div className="page-content demo-workspace">
          <div className="page-heading"><h1>Demo</h1></div>
          <ScoringTrendCard rounds={demoRounds} href={routeHref("demo", { view: "trends" })} />
          <div className="pin-group">
            <a href="#play" className="pin-row">Play a round</a>
          </div>
          {demoRound && <details open={round ? true : undefined}><summary className="pin-row">Sample scorecard</summary><DemoScorecard key={demoRound.id} round={demoRound} /></details>}
        </div>)}
    </>}
    </Suspense>
  </main>;

  return <>
    <a className="skip-link" href="#main" onClick={(event) => { event.preventDefault(); document.getElementById("main")?.focus(); }}>Skip to Content</a>
    {storageError && <p className="page-content form-error" role="alert">Storage blocked. Check browser settings and reload.</p>}
    {needsRefresh && !round && <aside className="pwa-notice"><span role="status">{updateError ? "Could not update. Try again." : "Update available."}</span><button className="button button--secondary" disabled={updating} onClick={() => void updateAndReload()}>Update & reload</button></aside>}
    {offlineReady && <div className="sr-only" role="status">Ready offline.</div>}
    {page === "landing" ? <Suspense fallback={<main id="main" tabIndex={-1} className="app-main"><Skeleton label="Loading Pin" /></main>}>
      <Landing onPrint={onPrint} onInstall={() => void install()} />
    </Suspense>
      : <Workspace route={route} standalone={standalone} inspector={page === "viz" ? inspected : undefined}>{main}</Workspace>}
    {dialog === "search" && <Dialog title="Search Pin" onClose={() => setDialog(null)}><label className="field"><span>Find a round or page</span><input name="search" type="search" autoFocus value={query} onChange={(event) => setQuery(event.target.value)} /></label>
      <div className="pin-group">{[...primaryDestinations, { id: "settings", name: "Settings" } as const].filter(({ name }) => name.toLowerCase().includes(query.trim().toLowerCase())).map(({ id, name }) => <a key={id} className="pin-row" href={primaryHref(id)} onClick={() => setDialog(null)}>{name}</a>)}
      {query.trim() && rounds.filter((item) => item.courseName.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 8).map((item) => <a key={item.id} className="pin-row" href={routeHref("journal", { round: item.id })} onClick={() => setDialog(null)}>{item.courseName}</a>)}</div></Dialog>}
    {dialog === "round" && <RoundSetupDialog onClose={() => setDialog(null)} onStarted={(item) => { setDialog(null); openRound(item); }} />}
    <Suspense fallback={null}>
      {dialog === "print" && <PrintableSheet onClose={() => setDialog(null)} />}
      {dialog === "install" && !standalone && <InstallGuide onClose={() => setDialog(null)} />}
    </Suspense>
  </>;
}

createRoot(document.getElementById("root")!).render(<App />);
