import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject
} from "react";
import { ArrowDown, ArrowDownToLine, ArrowRight, ArrowUpRight, Minus, Plus } from "lucide-react";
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
import heroCourseDesktop from "./assets/hero-course.webp";
import heroCourseMobile from "./assets/hero-course-mobile.webp";
import {
  ContoursToChartMorph,
  FocusBridgeMorph,
  InteractiveRelief,
  OrbitalLoop,
  ScorecardToSignatureMorph
} from "./morphs";
import {
  clamp01,
  useCursorSpotlight,
  useInViewOnce,
  useMagnetic,
  useNumberRoll,
  useReducedMotion,
  useScrollProgress
} from "./motion";
import "./landing.css";

const wide = "(min-width: 1024px)";
const exemplar = DEMO_ROUNDS.at(-1)!;
const previewRound: Round = {
  ...exemplar,
  holeCount: 9,
  holes: exemplar.holes.slice(0, 9)
};

const recent = summarizePerformance(DEMO_ROUNDS.slice(-5));
const shortGameRoutine = DEFAULT_ROUTINES.find(({ id }) => id === "routine-up-and-down")!;
const drill = shortGameRoutine.drills[0];
const attemptLimit = Number(drill.settings.attempts);

function subscribeToLayout(callback: () => void) {
  const query = matchMedia(wide);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

type LandingActions = { onInstall: () => void; onPrint: () => void };
type Demo = {
  round: Round;
  hole: number;
  selectHole: (hole: number) => void;
  record: (patch: Partial<Omit<HoleRecord, "number">>) => void;
};

function MagneticOpenLink({ className = "button button--primary", label = "Open app" }: { className?: string; label?: string }) {
  const ref = useMagnetic<HTMLAnchorElement>(0.24, 9);
  return (
    <a ref={ref} className={`${className} yardage-magnetic`} href="#home">
      <span>{label}</span>
      <ArrowRight size={17} aria-hidden="true" />
    </a>
  );
}

function ActionLinks({ onInstall, demo = false }: Pick<LandingActions, "onInstall"> & { demo?: boolean }) {
  return (
    <div className="yardage-actions">
      <MagneticOpenLink />
      {demo ? (
        <a className="yardage-link" href="#demo">
          Try the demo <ArrowUpRight size={16} aria-hidden="true" />
        </a>
      ) : (
        <button className="yardage-link" type="button" onClick={onInstall}>
          <ArrowDownToLine size={16} aria-hidden="true" /> Install Pin
        </button>
      )}
    </div>
  );
}

function Headline({ entered }: { entered: boolean }) {
  return (
    <h1 className={entered ? "yardage-headline yardage-headline--entered" : "yardage-headline"}>
      <span className="yardage-line">
        <span>Track less.</span>
      </span>
      <br />
      <span className="yardage-line">
        <span>Understand more.</span>
      </span>
      <br />
      <span className="yardage-line yardage-line--accent">
        <span>Play better.</span>
      </span>
    </h1>
  );
}

function Recorder({ demo }: { demo: Demo }) {
  return (
    <section className="yardage-recorder" aria-label="Interactive Record preview">
      <div className="yardage-demo-label">
        <span>Record</span>
        <span>Live demo</span>
      </div>
      <RoundInstrument
        preview
        round={demo.round}
        index={demo.hole}
        onSelect={demo.selectHole}
        onRecord={demo.record}
        onNext={() => demo.selectHole((demo.hole + 1) % demo.round.holes.length)}
      />
    </section>
  );
}

function SpotlightCard({ className, children }: { className: string; children: ReactNode }) {
  const cardRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);
  useCursorSpotlight(cardRef, glowRef);
  return (
    <div ref={cardRef} className={`${className} yardage-spotlight-host`}>
      <div ref={glowRef} className="yardage-spotlight" aria-hidden="true" />
      {children}
    </div>
  );
}

function ScoreAndSignature({ demo, sectionRef }: { demo: Demo; sectionRef: RefObject<HTMLElement | null> }) {
  const [metric, setMetric] = useState("score");
  const toPar = getScoreToPar(demo.round);
  const formattedToPar =
    toPar === null ? "–" : toPar === 0 ? "E" : toPar > 0 ? `+${toPar}` : `−${Math.abs(toPar)}`;

  return (
    <div className="yardage-stage-stack">
      <ScorecardToSignatureMorph sectionRef={sectionRef} holes={demo.round.holes} selectedHole={demo.hole} />
      <SpotlightCard className="yardage-proof">
        <section className="yardage-card" aria-label="Interactive scorecard preview">
          <div className="yardage-edit" role="group" aria-label="Edit sample score">
            <div>
              <span>Hole {demo.round.holes[demo.hole].number} · Strokes</span>
              <output>{demo.round.holes[demo.hole].score}</output>
            </div>
            <button
              className="button button--secondary yardage-tactile"
              type="button"
              aria-label="Remove one stroke"
              disabled={(demo.round.holes[demo.hole].score ?? 1) <= 1}
              onClick={() => demo.record({ score: (demo.round.holes[demo.hole].score ?? 2) - 1 })}
            >
              <Minus size={18} aria-hidden="true" />
            </button>
            <button
              className="button button--secondary yardage-tactile"
              type="button"
              aria-label="Add one stroke"
              disabled={demo.round.holes[demo.hole].score === 99}
              onClick={() => demo.record({ score: (demo.round.holes[demo.hole].score ?? 0) + 1 })}
            >
              <Plus size={18} aria-hidden="true" />
            </button>
          </div>
          <LivingScorecard
            round={demo.round}
            selectedHole={demo.hole}
            onSelectHole={demo.selectHole}
            metric={metric}
            onMetricChange={setMetric}
            compact
          />
        </section>
        <section className="yardage-signature" aria-label="Round Signature preview">
          <div className="yardage-demo-label">
            <span>Round Signature</span>
            <span className="yardage-signature__delta" aria-live="polite">
              {formattedToPar}
            </span>
          </div>
          <RoundSignature holes={demo.round.holes} roundId={demo.round.id} size={400} />
        </section>
      </SpotlightCard>
    </div>
  );
}

function Trend({ sectionRef }: { sectionRef: RefObject<HTMLElement | null> }) {
  const visible = useInViewOnce(sectionRef, 0.2);
  const rolledCount = useNumberRoll(DEMO_ROUNDS.length, visible, 720);
  const bestToPar = useMemo(() => {
    const scores = DEMO_ROUNDS.map((r) => getScoreToPar(r)).filter((v): v is number => v !== null);
    return scores.length ? Math.min(...scores) : 0;
  }, []);

  return (
    <div className="yardage-stage-stack">
      <ContoursToChartMorph sectionRef={sectionRef} rounds={DEMO_ROUNDS} />
      <SpotlightCard className="yardage-trend-shell">
        <section className="yardage-trend" aria-label="Interactive Game preview">
          <div className="yardage-demo-label">
            <span>Scoring trend</span>
            <span>{rolledCount} sample rounds · Best {bestToPar <= 0 ? (bestToPar === 0 ? "E" : `−${Math.abs(bestToPar)}`) : `+${bestToPar}`}</span>
          </div>
          <SampleChart rounds={DEMO_ROUNDS} />
        </section>
      </SpotlightCard>
    </div>
  );
}

function FocusDemo({ sectionRef }: { sectionRef: RefObject<HTMLElement | null> }) {
  const [attempts, setAttempts] = useState<boolean[] | null>(null);
  const focusTarget = useRef<HTMLHeadingElement>(null);
  const visible = useInViewOnce(sectionRef, 0.2);
  const rolledHits = useNumberRoll(recent.scrambling.hits, visible, 620);
  const saves = attempts?.filter(Boolean).length ?? 0;

  function switchPreview(next: boolean[] | null) {
    setAttempts(next);
    requestAnimationFrame(() => focusTarget.current?.focus());
  }

  return (
    <div className="yardage-stage-stack">
      <FocusBridgeMorph sectionRef={sectionRef} active={attempts !== null} />
      <SpotlightCard className="yardage-focus-shell">
        <section className="yardage-focus" aria-label="Interactive Focus preview">
          <div className="yardage-demo-label">
            <span>{attempts ? "Practice session" : "Focus"}</span>
            <span>Sample data</span>
          </div>
          <div className="yardage-focus__body">
            {attempts === null ? (
              <>
                <span className="yardage-focus__reading">
                  {rolledHits}
                  <small> / {recent.scrambling.recorded}</small>
                </span>
                <h3 ref={focusTarget} tabIndex={-1}>
                  Par or better after a missed green
                </h3>
                <p>In your last five sample rounds. Practice turning a missed green into a par.</p>
                <button
                  type="button"
                  className="button button--primary yardage-tactile"
                  onClick={() => switchPreview([])}
                >
                  Generate practice session <ArrowRight size={16} aria-hidden="true" />
                </button>
              </>
            ) : (
              <>
                <span className="yardage-focus__reading">
                  {saves}
                  <small> / {drill.target} saves</small>
                </span>
                <h3 ref={focusTarget} tabIndex={-1}>
                  {shortGameRoutine.name}
                </h3>
                <p>Chip or pitch, then try to hole the first putt.</p>
                <div className="yardage-attempts" aria-hidden="true">
                  {Array.from({ length: attemptLimit }, (_, i) => (
                    <span
                      key={i}
                      data-outcome={
                        attempts[i] === undefined ? undefined : attempts[i] ? "saved" : "missed"
                      }
                    />
                  ))}
                </div>
                <span role="status" className="yardage-focus__status">
                  {attempts.length === attemptLimit
                    ? "Session complete"
                    : `Attempt ${attempts.length + 1} of ${attemptLimit}`}{" "}
                  · {saves} {saves === 1 ? "save" : "saves"}
                </span>
                <div className="yardage-actions">
                  {attempts.length < attemptLimit && (
                    <>
                      <button
                        className="button button--primary yardage-tactile"
                        type="button"
                        onClick={() => setAttempts([...attempts, true])}
                      >
                        Saved par
                      </button>
                      <button
                        className="button button--secondary yardage-tactile"
                        type="button"
                        onClick={() => setAttempts([...attempts, false])}
                      >
                        Missed
                      </button>
                    </>
                  )}
                  <button className="yardage-link" type="button" onClick={() => switchPreview(null)}>
                    Reset demo
                  </button>
                </div>
              </>
            )}
          </div>
        </section>
      </SpotlightCard>
    </div>
  );
}

function Hero({
  demo,
  actions,
  desktop,
  stageRef
}: {
  demo: Demo;
  actions: LandingActions;
  desktop: boolean;
  stageRef: RefObject<HTMLElement | null>;
}) {
  const [entered, setEntered] = useState(false);
  const windowRef = useRef<HTMLDivElement>(null);
  const phoneRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) {
      setEntered(true);
      return;
    }
    const id = requestAnimationFrame(() => setEntered(true));
    return () => cancelAnimationFrame(id);
  }, [reduced]);

  // Scrub perspective objects into flat live UI as the user scrolls through the hero
  useEffect(() => {
    const stage = stageRef.current;
    const win = windowRef.current;
    const phone = phoneRef.current;
    if (!stage || !desktop) return;

    if (reduced) {
      if (win) win.style.transform = "perspective(1600px) rotateY(-4deg) rotateX(1.5deg)";
      if (phone) phone.style.transform = "none";
      return;
    }

    let raf = 0;
    function update() {
      raf = 0;
      if (!stage) return;
      const vh = window.innerHeight || 1;
      const p = clamp01(-stage.getBoundingClientRect().top / (vh * 0.65));
      const ease = 1 - Math.pow(1 - p, 2);
      if (win) {
        const rotY = -10 * (1 - ease);
        const rotX = 4 * (1 - ease);
        const shiftX = -16 * ease;
        const shiftY = -14 * ease;
        win.style.transform = `perspective(1600px) translate3d(${shiftX.toFixed(1)}px, ${shiftY.toFixed(1)}px, 0) rotateY(${rotY.toFixed(2)}deg) rotateX(${rotX.toFixed(2)}deg)`;
      }
      if (phone) {
        const rotY = 5 * (1 - ease);
        const shiftY = -22 * ease;
        phone.style.transform = `perspective(1400px) translate3d(0, ${shiftY.toFixed(1)}px, 0) rotateY(${rotY.toFixed(2)}deg)`;
      }
    }

    function schedule() {
      if (!raf) raf = requestAnimationFrame(update);
    }

    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    update();

    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(raf);
    };
  }, [stageRef, desktop, reduced]);

  return (
    <section
      className={desktop ? "yardage-hero yardage-hero--desktop" : "yardage-hero yardage-hero--mobile"}
      ref={stageRef}
    >
      <InteractiveRelief
        stageRef={stageRef}
        photoSrc={heroCourseDesktop}
        photoMobileSrc={heroCourseMobile}
        desktop={desktop}
      />
      <div className="yardage-wrap yardage-hero__layout">
        <div className="yardage-intro">
          <p className="yardage-note">A personal golf journal</p>
          <Headline entered={entered} />
          <p className="yardage-deck">
            {desktop
              ? "Record holes without a signal. Find the shots worth practicing when you get home."
              : "Record a hole offline. See what to practice next."}
          </p>
          <ActionLinks onInstall={actions.onInstall} demo={desktop} />
          {desktop && (
            <a href="#fieldbook" className="yardage-down" onClick={showFieldbook}>
              <ArrowDown size={17} aria-hidden="true" /> Explore the fieldbook
            </a>
          )}
        </div>
        <div className="yardage-product">
          {desktop && (
            <div ref={windowRef} className="yardage-window" inert aria-hidden="true">
              <div className="yardage-window__bar">
                <span className="yardage-window__dots" />
                <span>Game / Round review</span>
              </div>
              <div className="yardage-window__content">
                <div className="yardage-window__signature">
                  <span>Round Signature</span>
                  <RoundSignature holes={demo.round.holes} roundId={demo.round.id} size={184} decorative />
                </div>
                <SampleChart rounds={DEMO_ROUNDS} />
              </div>
            </div>
          )}
          <div ref={phoneRef} className="yardage-phone-stage">
            <Recorder demo={demo} />
          </div>
        </div>
      </div>
    </section>
  );
}

function Chapter({
  id,
  number,
  title,
  detail,
  reverse = false,
  children
}: {
  id: string;
  number: string;
  title: string;
  detail: string;
  reverse?: boolean;
  children: (ref: RefObject<HTMLElement | null>) => ReactNode;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const demoRef = useRef<HTMLDivElement>(null);
  const visible = useInViewOnce(sectionRef, 0.14);

  useScrollProgress(sectionRef, (progress) => {
    const el = demoRef.current;
    if (!el) return;
    const offset = (1 - clamp01(progress * 1.4)) * 22;
    el.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
  });

  return (
    <section
      id={id}
      ref={sectionRef}
      className={`yardage-chapter${reverse ? " yardage-chapter--reverse" : ""}${visible ? " yardage-chapter--visible" : ""}`}
      aria-labelledby={`yardage-${number}`}
    >
      <header className="yardage-story-heading">
        <p className="yardage-note">{number}</p>
        <h2 id={`yardage-${number}`}>{title}</h2>
        <p>{detail}</p>
      </header>
      <div ref={demoRef} className="yardage-chapter__demo">
        {children(sectionRef)}
      </div>
    </section>
  );
}

function Closing({ actions, desktop }: { actions: LandingActions; desktop: boolean }) {
  const closingRef = useRef<HTMLElement>(null);
  const visible = useInViewOnce(closingRef, 0.15);

  return (
    <section
      id="loop"
      ref={closingRef}
      className={visible ? "yardage-closing yardage-closing--visible" : "yardage-closing"}
      aria-labelledby="yardage-loop"
    >
      <header>
        <p className="yardage-note">The Pin loop</p>
        <h2 id="yardage-loop">
          Give the next round
          <br className="yardage-desktop-break" /> a head start.
        </h2>
      </header>
      <OrbitalLoop desktop={desktop} />
      <div className="yardage-closing__bottom">
        <div>
          <p>
            <strong>Local, private, offline, and free.</strong> Your rounds stay on this device. No account required.
          </p>
          <p>
            <strong>Optional AI, off by default.</strong> If AI is added, it won’t be required. The core app works offline without it.
          </p>
        </div>
        <ActionLinks onInstall={actions.onInstall} />
      </div>
    </section>
  );
}

function StickyOpen({ stageRef }: { stageRef: RefObject<HTMLElement | null> }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.boundingClientRect.bottom <= 0));
    observer.observe(el);
    return () => observer.disconnect();
  }, [stageRef]);

  return visible ? (
    <div className="yardage-dock">
      <a className="button button--primary yardage-tactile" href="#home">
        Open app <ArrowRight size={17} aria-hidden="true" />
      </a>
    </div>
  ) : null;
}

function showFieldbook(event: React.MouseEvent<HTMLAnchorElement>) {
  event.preventDefault();
  const chapter = document.getElementById("fieldbook");
  chapter?.focus({ preventScroll: true });
  chapter?.scrollIntoView({
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
  });
}

function jumpToSection(event: React.MouseEvent<HTMLAnchorElement>, targetId: string) {
  event.preventDefault();
  const target = document.getElementById(targetId);
  target?.scrollIntoView({
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
  });
}

const navChapters = [
  ["chapter-scorecard", "Scorecard"],
  ["chapter-trends", "Trends"],
  ["chapter-practice", "Practice"],
  ["loop", "Loop"]
] as const;

export function Landing(actions: LandingActions) {
  const desktop = useSyncExternalStore(subscribeToLayout, () => matchMedia(wide).matches);
  const stageRef = useRef<HTMLElement>(null);
  const [scrolledPastHero, setScrolledPastHero] = useState(false);
  const [activeNav, setActiveNav] = useState<string>("chapter-scorecard");
  const [round, setRound] = useState(previewRound);
  const [hole, selectHole] = useState(0);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => setScrolledPastHero(entry.boundingClientRect.bottom <= 68),
      { threshold: [0, 0.05] }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!desktop) return;
    const ids = navChapters.map(([id]) => id);
    const elements = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    if (!elements.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveNav(entry.target.id);
          }
        }
      },
      { rootMargin: "-35% 0px -45% 0px", threshold: 0.01 }
    );
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [desktop]);

  const demo: Demo = {
    round,
    hole,
    selectHole,
    record: (patch) =>
      setRound((current) => ({
        ...current,
        holes: current.holes.map((item, i) => (i === hole ? applyHoleChanges(item, patch) : item))
      }))
  };

  return (
    <>
      <header className={scrolledPastHero ? "yardage-nav yardage-nav--scrolled" : "yardage-nav"}>
        <div className="yardage-wrap">
          <a className="yardage-brand" href="/" aria-label="Pin landing">
            <ContourMark size={25} /> <span>Pin.</span>
          </a>
          {desktop && (
            <nav className="yardage-nav__links" aria-label="Landing chapters">
              {navChapters.map(([id, label]) => (
                <a
                  key={id}
                  href={`#${id}`}
                  className={activeNav === id && scrolledPastHero ? "yardage-nav__link yardage-nav__link--active" : "yardage-nav__link"}
                  onClick={(e) => jumpToSection(e, id)}
                >
                  {label}
                </a>
              ))}
            </nav>
          )}
          <div className="yardage-nav__actions">
            {desktop && (
              <button className="yardage-link" type="button" onClick={actions.onInstall}>
                <ArrowDownToLine size={15} aria-hidden="true" /> Install Pin
              </button>
            )}
            {desktop && scrolledPastHero && (
              <a className="button button--primary yardage-nav__cta" href="#home">
                Open app <ArrowRight size={15} aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      </header>

      <main id="main" className="yardage-landing pin-landing" tabIndex={-1}>
        <Hero desktop={desktop} demo={demo} actions={actions} stageRef={stageRef} />
        <div className="yardage-wrap" id="fieldbook" tabIndex={-1}>
          <Chapter
            id="chapter-scorecard"
            number="01"
            title={desktop ? "Write the round." : "Make it yours."}
            detail="Add a stroke to the sample scorecard and watch the Round Signature change. Nothing here is saved."
          >
            {(ref) => <ScoreAndSignature demo={demo} sectionRef={ref} />}
          </Chapter>

          <Chapter
            id="chapter-trends"
            number="02"
            title={desktop ? "Read the trend." : "Find the trend."}
            detail="Scrub across 40 rounds. Each point takes you back to the score and the day it happened."
            reverse
          >
            {(ref) => <Trend sectionRef={ref} />}
          </Chapter>

          <Chapter
            id="chapter-practice"
            number="03"
            title={desktop ? "Give practice a purpose." : "Pick a focus."}
            detail="Turn one pattern into a drill you can take to the practice green. Try it here with the sample rounds."
          >
            {(ref) => <FocusDemo sectionRef={ref} />}
          </Chapter>

          {!desktop && (
            <div className="yardage-mobile-demo-cta">
              <a className="yardage-link" href="#demo">
                Try the demo <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            </div>
          )}

          <Closing actions={actions} desktop={desktop} />
        </div>
      </main>

      <footer className="yardage-footer">
        <div className="yardage-wrap">
          <div className="yardage-footer__brand">
            <a className="yardage-brand" href="/" aria-label="Pin landing">
              <ContourMark size={23} /> <span>Pin.</span>
            </a>
            <p className="yardage-credits">Photo by Jono Redfern on Unsplash · Relief via USGS 3DEP</p>
          </div>
          <button className="yardage-link" type="button" onClick={actions.onPrint}>
            Print a stat sheet <ArrowUpRight size={16} aria-hidden="true" />
          </button>
        </div>
      </footer>

      {!desktop && <StickyOpen stageRef={stageRef} />}
    </>
  );
}
