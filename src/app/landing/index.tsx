import { useEffect, useRef, useState, useSyncExternalStore, type RefObject, type ReactNode } from "react";
import { ArrowDown, ArrowDownToLine, ArrowRight, ArrowUpRight, Flag, Minus, Plus } from "lucide-react";
import type { HoleRecord, Round } from "../../domain/types";
import { DEMO_ROUNDS } from "../../data/demo";
import { applyHoleChanges } from "../../data/rounds";
import { DEFAULT_ROUTINES } from "../../data/templates";
import { getScoreToPar, summarizePerformance } from "../../stats/engine";
import { SampleChart } from "../game";
import { RoundInstrument } from "../play";
import { ContourMark } from "../ui/icons";
import { RoundSignature } from "../ui/round-signature";
import { LivingScorecard } from "../ui/scorecard";
import { relief } from "./relief";
import "./landing.css";

const wide = "(min-width: 1024px)";
const exemplar = DEMO_ROUNDS.at(-1)!;
const previewRound: Round = {
  ...exemplar,
  holeCount: 9,
  holes: exemplar.holes.slice(0, 9)
};

function subscribeToLayout(callback: () => void) {
  const query = matchMedia(wide);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

function CourseRelief() {
  return <div className="yardage-relief" aria-hidden="true">
    <svg viewBox="0 0 840 960" preserveAspectRatio="xMidYMid slice" focusable="false">
      <g fill="none" stroke="currentColor" strokeLinecap="round">
        {relief.map(({ level, path }, i) => <path key={level} d={path} opacity={i % 4 === 0 ? .72 : .34} strokeWidth={i % 4 === 0 ? 1.6 : 1} />)}
      </g>
    </svg>
  </div>;
}

type LandingActions = { onInstall: () => void; onPrint: () => void };
type Demo = {
  round: Round;
  hole: number;
  selectHole: (hole: number) => void;
  record: (patch: Partial<Omit<HoleRecord, "number">>) => void;
};

function ActionLinks({ onInstall, demo = false }: Pick<LandingActions, "onInstall"> & { demo?: boolean }) {
  return <div className="yardage-actions">
    <a className="button button--primary" href="#home">Open app <ArrowRight size={17} aria-hidden="true" /></a>
    {demo ? <a className="yardage-link" href="#demo">Try the demo <ArrowUpRight size={16} aria-hidden="true" /></a>
      : <button className="yardage-link" type="button" onClick={onInstall}><ArrowDownToLine size={16} aria-hidden="true" /> Install Pin</button>}
  </div>;
}

function Headline() {
  return <h1 className="yardage-headline">Track less.<br />Understand more.<br /><span>Play better.</span></h1>;
}

function Recorder({ demo }: { demo: Demo }) {
  return <section className="yardage-recorder" aria-label="Interactive Record preview">
    <div className="yardage-demo-label"><span>Record</span><span>Live demo</span></div>
    <RoundInstrument preview round={demo.round} index={demo.hole} onSelect={demo.selectHole} onRecord={demo.record}
      onNext={() => demo.selectHole((demo.hole + 1) % demo.round.holes.length)} />
  </section>;
}

function Trend() {
  return <section className="yardage-trend" aria-label="Interactive Game preview">
    <div className="yardage-demo-label"><span>Scoring trend</span><span>{DEMO_ROUNDS.length} sample rounds</span></div>
    <SampleChart rounds={DEMO_ROUNDS} />
  </section>;
}

function ScoreAndSignature({ demo }: { demo: Demo }) {
  const [metric, setMetric] = useState("score");
  const toPar = getScoreToPar(demo.round);
  return <div className="yardage-proof">
    <section className="yardage-card" aria-label="Interactive scorecard preview">
      <div className="yardage-edit" role="group" aria-label="Edit sample score">
        <div><span>Hole {demo.round.holes[demo.hole].number} · Strokes</span><output>{demo.round.holes[demo.hole].score}</output></div>
        <button className="button button--secondary" type="button" aria-label="Remove one stroke"
          disabled={(demo.round.holes[demo.hole].score ?? 1) <= 1} onClick={() => demo.record({ score: (demo.round.holes[demo.hole].score ?? 2) - 1 })}><Minus size={18} aria-hidden="true" /></button>
        <button className="button button--secondary" type="button" aria-label="Add one stroke"
          disabled={demo.round.holes[demo.hole].score === 99} onClick={() => demo.record({ score: (demo.round.holes[demo.hole].score ?? 0) + 1 })}><Plus size={18} aria-hidden="true" /></button>
      </div>
      <LivingScorecard round={demo.round} selectedHole={demo.hole} onSelectHole={demo.selectHole} metric={metric} onMetricChange={setMetric} compact />
    </section>
    <section className="yardage-signature" aria-label="Round Signature preview">
      <div className="yardage-demo-label"><span>Round Signature</span><span aria-live="polite">{toPar === null ? "–" : toPar === 0 ? "E" : toPar > 0 ? "+" + toPar : "−" + Math.abs(toPar)}</span></div>
      <RoundSignature holes={demo.round.holes} roundId={demo.round.id} size={400} />
    </section>
  </div>;
}

const steps = [
  ["Play", "Take Pin out on the course."],
  ["Record", "Log what matters, even with no signal."],
  ["Understand", "See what changed, round by round."],
  ["Practice", "Work on one thing at a time."],
  ["Improve", "See if it shows up in your next round."]
] as const;

function Closing({ actions, desktop }: { actions: LandingActions; desktop: boolean }) {
  return <section className="yardage-closing" aria-labelledby="yardage-loop">
    <header>
      <p className="yardage-note">The Pin loop</p>
      <h2 id="yardage-loop">Give the next round<br className="yardage-desktop-break" /> a head start.</h2>
    </header>
    <ol className="yardage-loop">
      {steps.map(([label, detail]) => <li key={label}><strong>{label}</strong>{desktop && <span>{detail}</span>}</li>)}
    </ol>
    <div className="yardage-closing__bottom">
      <div>
        <p><strong>Local, private, offline, and free.</strong> Your rounds stay on this device. No account required.</p>
        <p><strong>Optional AI, off by default.</strong> If AI is added, it won’t be required. The core app works offline without it.</p>
      </div>
      <ActionLinks onInstall={actions.onInstall} />
    </div>
  </section>;
}

function useSceneMotion(hero: RefObject<HTMLElement | null>, fieldbook: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const stage = hero.current;
    const chapters = [...(fieldbook.current?.querySelectorAll<HTMLElement>(".yardage-chapter") ?? [])];
    if (!stage) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const pointer = matchMedia("(hover: hover) and (pointer: fine)");
    const clamp = (n: number) => Math.max(0, Math.min(1, n));
    let frame = 0;
    let x = 0;
    let y = 0;
    function update() {
      frame = 0;
      if (!stage || reduced.matches) return;
      const height = innerHeight;
      const scroll = clamp(-stage.getBoundingClientRect().top / height);
      const progress = chapters.map((chapter) => clamp((height * .84 - chapter.getBoundingClientRect().top) / (height * .68)));
      stage.style.setProperty("--relief-x", x + "px");
      stage.style.setProperty("--relief-y", (y - scroll * 38) + "px");
      progress.forEach((value, i) => chapters[i].style.setProperty("--chapter-offset", ((1 - value) * 28) + "px"));
    }
    function schedule() { if (!frame && !reduced.matches) frame = requestAnimationFrame(update); }
    function onPointer(event: PointerEvent) {
      if (!pointer.matches || event.pointerType !== "mouse" || !stage) return;
      const rect = stage.getBoundingClientRect();
      x = (clamp((event.clientX - rect.left) / rect.width) - .5) * 34;
      y = (clamp((event.clientY - rect.top) / rect.height) - .5) * 24;
      schedule();
    }
    function resetPointer() { x = y = 0; schedule(); }
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    reduced.addEventListener("change", schedule);
    stage.addEventListener("pointermove", onPointer, { passive: true });
    stage.addEventListener("pointerleave", resetPointer);
    schedule();
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      reduced.removeEventListener("change", schedule);
      stage.removeEventListener("pointermove", onPointer);
      stage.removeEventListener("pointerleave", resetPointer);
      cancelAnimationFrame(frame);
    };
  }, [hero, fieldbook]);
}

function Hero({ demo, actions, desktop, stage }: { demo: Demo; actions: LandingActions; desktop: boolean; stage: RefObject<HTMLElement | null> }) {
  return <section className={desktop ? "yardage-hero yardage-hero--desktop" : "yardage-hero yardage-hero--mobile"} ref={stage}>
    <CourseRelief />
    <div className="yardage-wrap yardage-hero__layout">
      <div className="yardage-intro">
        <p className="yardage-note">A personal golf journal</p>
        <Headline />
        <p className="yardage-deck">{desktop ? "Record holes without a signal. Find the shots worth practicing when you get home." : "Record a hole offline. See what to practice next."}</p>
        <ActionLinks onInstall={actions.onInstall} demo={desktop} />
        {desktop && <a href="#fieldbook" className="yardage-down" onClick={showFieldbook}><ArrowDown size={17} aria-hidden="true" /> Explore the fieldbook</a>}
      </div>
      <div className="yardage-product">
        {desktop && <div className="yardage-window" inert aria-hidden="true">
          <div className="yardage-window__bar"><span className="yardage-window__dots" /><span>Game / Round review</span></div>
          <div className="yardage-window__content">
            <div className="yardage-window__signature"><span>Round Signature</span><RoundSignature holes={demo.round.holes} roundId={demo.round.id} size={184} decorative /></div>
            <SampleChart rounds={DEMO_ROUNDS} />
          </div>
        </div>}
        <Recorder demo={demo} />
      </div>
      <p className="yardage-map-credit"><Flag size={13} aria-hidden="true" /> Pebble Beach · No. 7 relief <span> / USGS 3DEP</span></p>
    </div>
  </section>;
}

const recent = summarizePerformance(DEMO_ROUNDS.slice(-5));
const shortGameRoutine = DEFAULT_ROUTINES.find(({ id }) => id === "routine-up-and-down")!;
const drill = shortGameRoutine.drills[0];
const attemptLimit = Number(drill.settings.attempts);

function FocusDemo() {
  const [attempts, setAttempts] = useState<boolean[] | null>(null);
  const focusTarget = useRef<HTMLHeadingElement>(null);
  const saves = attempts?.filter(Boolean).length ?? 0;
  function switchPreview(next: boolean[] | null) {
    setAttempts(next);
    requestAnimationFrame(() => focusTarget.current?.focus());
  }
  return <section className="yardage-focus" aria-label="Interactive Focus preview">
    <div className="yardage-demo-label"><span>{attempts ? "Practice session" : "Focus"}</span><span>Sample data</span></div>
    <div className="yardage-focus__body">
      {attempts === null ? <>
        <span className="yardage-focus__reading">{recent.scrambling.hits}<small> / {recent.scrambling.recorded}</small></span>
        <h3 ref={focusTarget} tabIndex={-1}>Par or better after a missed green</h3>
        <p>In your last five sample rounds. Practice turning a missed green into a par.</p>
        <button type="button" className="button button--primary" onClick={() => switchPreview([])}>Generate practice session <ArrowRight size={16} aria-hidden="true" /></button>
      </> : <>
        <span className="yardage-focus__reading">{saves}<small> / {drill.target} saves</small></span>
        <h3 ref={focusTarget} tabIndex={-1}>{shortGameRoutine.name}</h3>
        <p>Chip or pitch, then try to hole the first putt.</p>
        <div className="yardage-attempts" aria-hidden="true">
          {Array.from({ length: attemptLimit }, (_, i) => <span key={i} data-outcome={attempts[i] === undefined ? undefined : attempts[i] ? "saved" : "missed"} />)}
        </div>
        <span role="status" className="yardage-focus__status">{attempts.length === attemptLimit ? "Session complete" : `Attempt ${attempts.length + 1} of ${attemptLimit}`} · {saves} {saves === 1 ? "save" : "saves"}</span>
        <div className="yardage-actions">
          {attempts.length < attemptLimit && <>
            <button className="button button--primary" type="button" onClick={() => setAttempts([...attempts, true])}>Saved par</button>
            <button className="button button--secondary" type="button" onClick={() => setAttempts([...attempts, false])}>Missed</button>
          </>}
          <button className="yardage-link" type="button" onClick={() => switchPreview(null)}>Reset demo</button>
        </div>
      </>}
    </div>
  </section>;
}

function Chapter({ number, title, detail, children }: { number: string; title: string; detail: string; children: ReactNode }) {
  return <section className="yardage-chapter" aria-labelledby={"yardage-" + number}>
    <header className="yardage-story-heading"><p className="yardage-note">{number}</p><h2 id={"yardage-" + number}>{title}</h2><p>{detail}</p></header>
    <div className="yardage-chapter__demo">{children}</div>
  </section>;
}

function StickyOpen({ stage }: { stage: RefObject<HTMLElement | null> }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!stage.current) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.boundingClientRect.bottom <= 0));
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, [stage]);
  return visible ? <div className="yardage-dock"><a className="button button--primary" href="#home">Open app <ArrowRight size={17} aria-hidden="true" /></a></div> : null;
}

function showFieldbook(event: React.MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  const chapter = document.getElementById("fieldbook");
  chapter?.focus({ preventScroll: true });
  chapter?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
}

export function Landing(actions: LandingActions) {
  const desktop = useSyncExternalStore(subscribeToLayout, () => matchMedia(wide).matches);
  const stage = useRef<HTMLElement>(null);
  const chapters = useRef<HTMLDivElement>(null);
  useSceneMotion(stage, chapters);
  const [round, setRound] = useState(previewRound);
  const [hole, selectHole] = useState(0);
  const demo = {
    round, hole, selectHole,
    record: (patch: Partial<Omit<HoleRecord, "number">>) => setRound((current) => ({
      ...current, holes: current.holes.map((item, i) => i === hole ? applyHoleChanges(item, patch) : item)
    }))
  };
  return <>
    <header className="yardage-nav">
      <div className="yardage-wrap">
        <a className="yardage-brand" href="/" aria-label="Pin landing"><ContourMark size={25} /> <span>Pin.</span></a>
        {desktop && <span className="yardage-nav__name">The golf fieldbook</span>}
        {desktop && <button className="yardage-link" type="button" onClick={actions.onInstall}><ArrowDownToLine size={15} aria-hidden="true" /> Install Pin</button>}
      </div>
    </header>
    <main id="main" className="yardage-landing pin-landing" tabIndex={-1}>
      <Hero desktop={desktop} demo={demo} actions={actions} stage={stage} />
      <div className="yardage-wrap" id="fieldbook" ref={chapters} tabIndex={-1}>
        <Chapter number="01" title={desktop ? "Write the round." : "Make it yours."} detail="Add a stroke to the sample scorecard and watch the Round Signature change. Nothing here is saved.">
          <ScoreAndSignature demo={demo} />
        </Chapter>
        <Chapter number="02" title={desktop ? "Read the trend." : "Find the trend."} detail="Scrub across 40 rounds. Each point takes you back to the score and the day it happened.">
          <Trend />
        </Chapter>
        <Chapter number="03" title={desktop ? "Give practice a purpose." : "Pick a focus."} detail="Turn one pattern into a drill you can take to the practice green. Try it here with the sample rounds.">
          <FocusDemo />
        </Chapter>
        {!desktop && <a className="yardage-link" href="#demo">Try the demo <ArrowUpRight size={16} aria-hidden="true" /></a>}
        <Closing actions={actions} desktop={desktop} />
      </div>
    </main>
    <footer className="yardage-footer">
      <div className="yardage-wrap">
        <a className="yardage-brand" href="/" aria-label="Pin landing"><ContourMark size={23} /> <span>Pin.</span></a>
        <button className="yardage-link" type="button" onClick={actions.onPrint}>Print a stat sheet <ArrowUpRight size={16} aria-hidden="true" /></button>
      </div>
    </footer>
    {!desktop && <StickyOpen stage={stage} />}
  </>;
}
