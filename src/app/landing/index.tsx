import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowDown, ArrowDownToLine, ArrowRight, ArrowUpRight } from "lucide-react";
import type { HoleRecord, Round } from "../../domain/types";
import { DEMO_ROUNDS } from "../../data/demo";
import { applyHoleChanges } from "../../data/rounds";
import { getScoreToPar } from "../../stats/engine";
import { SampleChart } from "../game";
import { RoundInstrument } from "../play";
import { ContourMark } from "../ui/icons";
import { RoundSignature } from "../ui/round-signature";
import { LivingScorecard } from "../ui/scorecard";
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

const contourField = Array.from({ length: 21 }, (_, line) => {
  const radius = 22 + line * 17;
  const points = Array.from({ length: 100 }, (_, i) => {
    const angle = i / 100 * Math.PI * 2;
    const drift = 1 + .15 * Math.sin(3 * angle + line * .10) + .1 * Math.cos(2 * angle - .7) + .065 * Math.sin(5 * angle);
    return [
      (336 + radius * Math.cos(angle) * drift + line * 2.5).toFixed(1),
      (284 + radius * Math.sin(angle) * drift * .82 - line * 1.7).toFixed(1)
    ].join(",");
  });
  return "M" + points.join("L") + "Z";
});

function CoursePlate() {
  return <div className="yardage-plate" aria-hidden="true">
    <svg viewBox="0 0 640 540" preserveAspectRatio="xMidYMid slice" focusable="false">
      <defs>
        <pattern id="yardage-grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M 40 0 L 0 0 0 40" fill="none" stroke="currentColor" opacity=".22" />
        </pattern>
      </defs>
      <rect width="640" height="540" fill="url(#yardage-grid)" />
      <g fill="none" stroke="currentColor">
        {contourField.map((path, i) => <path key={path} d={path} opacity={i % 4 === 0 ? .79 : .38} strokeWidth={i % 4 === 0 ? 1.3 : .75} />)}
        <path d="M111 443 Q157 341 333 283" strokeDasharray="3 6" strokeWidth="1.3" />
        <circle cx="111" cy="443" r="5" />
        <circle cx="333" cy="283" r="5" />
        <path d="M524 73v36m-18-18h36m-18-18 5 10m-5-10-5 10" />
      </g>
    </svg>
    <span className="yardage-plate__edition">Pin fieldbook <span>01</span></span>
    <span className="yardage-plate__legend">The shape of a round</span>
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
  return <h1 className="yardage-headline">Track less.<br />Understand more.<br /><em>Play better.</em></h1>;
}

function Recorder({ demo }: { demo: Demo }) {
  return <section className="yardage-recorder" aria-label="Interactive Record preview">
    <div className="yardage-demo-label"><span>Record</span><span>Sample round</span></div>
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
        <p><strong>Optional AI, planned.</strong> We’re exploring short practice suggestions, with Gemini as the proposed default where free access is available. No chatbot. The core app works offline without AI.</p>
      </div>
      <ActionLinks onInstall={actions.onInstall} />
    </div>
  </section>;
}

function DesktopLanding({ demo, actions }: { demo: Demo; actions: LandingActions }) {
  const chapter = useRef<HTMLElement>(null);
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    if (!chapter.current || !("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setRevealed(true);
      observer.disconnect();
    }, { threshold: .22 });
    observer.observe(chapter.current);
    return () => observer.disconnect();
  }, []);
  return <>
    <section className="yardage-desktop-hero">
      <div className="yardage-intro">
        <p className="yardage-note">A personal golf journal</p>
        <Headline />
        <p className="yardage-deck">Enter holes on the course. Find the shots worth practicing when you get home.</p>
        <ActionLinks onInstall={actions.onInstall} demo />
      </div>
      <CoursePlate />
      <a href="#fieldbook" className="yardage-down" onClick={showFieldbook}><ArrowDown size={17} aria-hidden="true" /> Explore the fieldbook</a>
    </section>
    <section id="fieldbook" className="yardage-desktop-demo" tabIndex={-1}>
      <div className="yardage-story-heading">
        <p className="yardage-note">01 / On the course</p>
        <h2>Keep the round moving.</h2>
        <p>Pick a hole. Change a score. Same recorder you’ll use on the course; nothing here is saved.</p>
      </div>
      <Recorder demo={demo} />
      <section className="yardage-reveal" ref={chapter} data-revealed={revealed || undefined} aria-labelledby="yardage-review">
        <div className="yardage-story-heading">
          <p className="yardage-note">02 / In the book</p>
          <h2 id="yardage-review">No two rounds look alike.</h2>
          <p>The scorecard tells you what happened. Its contour print changes with the scores and stats you enter.</p>
        </div>
        <ScoreAndSignature demo={demo} />
      </section>
    </section>
    <section className="yardage-desktop-trends" aria-labelledby="yardage-trends">
      <div className="yardage-story-heading">
        <p className="yardage-note">03 / Across rounds</p>
        <h2 id="yardage-trends">Find your pattern.</h2>
        <p>Scrub the chart to compare individual rounds. Let the trend, not just the last score, guide practice.</p>
      </div>
      <Trend />
    </section>
    <Closing actions={actions} desktop />
  </>;
}

function MobileLanding({ demo, actions }: { demo: Demo; actions: LandingActions }) {
  return <>
    <section className="yardage-mobile-hero">
      <p className="yardage-note">A golf journal for your pocket</p>
      <Headline />
      <p className="yardage-deck">Record a hole without a signal. See what to practice next.</p>
      <ActionLinks onInstall={actions.onInstall} />
      <CoursePlate />
    </section>
    <section className="yardage-mobile-demo" aria-labelledby="yardage-pocket">
      <header className="yardage-story-heading">
        <h2 id="yardage-pocket">Try a hole.</h2>
        <p>Tap a score in this sample round. Nothing is saved.</p>
      </header>
      <Recorder demo={demo} />
      <ScoreAndSignature demo={demo} />
    </section>
    <section className="yardage-mobile-trends" aria-labelledby="yardage-trends">
      <header className="yardage-story-heading"><h2 id="yardage-trends">See it over time.</h2><p>Drag across the chart to read a round.</p></header>
      <Trend />
      <a className="yardage-link" href="#demo">Try the demo <ArrowUpRight size={16} aria-hidden="true" /></a>
    </section>
    <Closing actions={actions} desktop={false} />
  </>;
}

function showFieldbook(event: React.MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  const chapter = document.getElementById("fieldbook");
  chapter?.focus({ preventScroll: true });
  chapter?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
}

export function Landing(actions: LandingActions) {
  const desktop = useSyncExternalStore(subscribeToLayout, () => matchMedia(wide).matches);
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
      <div className="yardage-wrap">
        {desktop ? <DesktopLanding demo={demo} actions={actions} /> : <MobileLanding demo={demo} actions={actions} />}
      </div>
    </main>
    <footer className="yardage-footer">
      <div className="yardage-wrap">
        <a className="yardage-brand" href="/" aria-label="Pin landing"><ContourMark size={23} /> <span>Pin.</span></a>
        <button className="yardage-link" type="button" onClick={actions.onPrint}>Print a stat sheet <ArrowUpRight size={16} aria-hidden="true" /></button>
      </div>
    </footer>
  </>;
}
