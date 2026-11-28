import { useEffect, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from "react";
import { ArrowDown, ArrowDownToLine, Minus, Plus } from "lucide-react";
import type { HoleRecord, Round } from "../../domain/types";
import { DEMO_ROUNDS } from "../../data/demo";
import { applyHoleChanges } from "../../data/rounds";
import { DEFAULT_ROUTINES } from "../../data/templates";
import { getScoreToPar, summarizePerformance } from "../../stats/engine";
import { RoundInstrument } from "../play";
import { ContourMark } from "../ui/icons";
import { RoundSignature } from "../ui/round-signature";
import { LivingScorecard } from "../ui/scorecard";
import aerial from "./assets/aerial.webp";
import aerialMobile from "./assets/aerial-mobile.webp";
import fairway from "./assets/fairway.webp";
import fairwayMobile from "./assets/fairway-mobile.webp";
import heroCourse from "./assets/hero-course.webp";
import heroCourseMobile from "./assets/hero-course-mobile.webp";
import practice from "./assets/practice.webp";
import practiceMobile from "./assets/practice-mobile.webp";
import { ContoursToChartMorph, OrbitalLoop, ScorecardToSignatureMorph } from "./morphs";
import { clamp01, useGlassTilt, useMagnetic, useScrollProgress } from "./motion";
import { relief } from "./relief";
import { LandingTrend } from "./trend";
import "./landing.css";

type Photograph = { src: string; mobile: string; width: number; height: number };
type LandingActions = { onInstall: () => void; onPrint: () => void };
type Demo = {
  round: Round;
  hole: number;
  selectHole: (hole: number) => void;
  record: (patch: Partial<Omit<HoleRecord, "number">>) => void;
};

const photos = {
  hero: { src: heroCourse, mobile: heroCourseMobile, width: 1440, height: 810 },
  scorecard: { src: fairway, mobile: fairwayMobile, width: 2048, height: 1152 },
  trends: { src: aerial, mobile: aerialMobile, width: 2048, height: 1152 },
  practice: { src: practice, mobile: practiceMobile, width: 1200, height: 800 }
};
const creditLinks = [
  ["Jono Redfern", "https://unsplash.com/@jonoredfern", "Unsplash", "https://unsplash.com/license"],
  ["cnewtoncom", "https://www.flickr.com/photos/32145621@N00/8217208805", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0/"],
  ["Plant pests and diseases", "https://www.flickr.com/photos/62295966@N07/25877274892", "CC0", "https://creativecommons.org/publicdomain/zero/1.0/"],
  ["Vidbynäs Golf Club", "https://www.flickr.com/photos/26589866@N03/2494162307", "CC BY 2.0", "https://creativecommons.org/licenses/by/2.0/"]
];
const modelRound = DEMO_ROUNDS.at(-1)!;
const previewRound: Round = { ...modelRound, holeCount: 9, holes: modelRound.holes.slice(0, 9) };
const recent = summarizePerformance(DEMO_ROUNDS.slice(-5)).scrambling;
const drill = DEFAULT_ROUTINES.find(({ id }) => id === "routine-up-and-down")!.drills[0];
const attemptLimit = Number(drill.settings.attempts);
const navChapters = [
  ["chapter-scorecard", "Scorecard"],
  ["chapter-trends", "Trends"],
  ["chapter-practice", "Practice"],
  ["loop", "Loop"]
] as const;

function jumpToSection(event: MouseEvent<HTMLAnchorElement>, id: string) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const target = document.getElementById(id);
  if (!target) return;
  event.preventDefault();
  target.focus({ preventScroll: true });
  target.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
}

function OpenApp() {
  const ref = useMagnetic<HTMLAnchorElement>();
  return <a ref={ref} className="button button--primary yardage-primary" href="#home">Open app</a>;
}

function Actions({ children }: { children?: ReactNode }) {
  return <div className="yardage-actions"><OpenApp />{children}</div>;
}

function CoursePlate({
  photo, sectionRef, eager = false, contours = false
}: {
  photo: Photograph;
  sectionRef: RefObject<HTMLElement | null>;
  eager?: boolean;
  contours?: boolean;
}) {
  const photoRef = useRef<HTMLImageElement>(null);
  const contourRef = useRef<SVGGElement>(null);

  useScrollProgress(sectionRef, (progress) => {
    if (photoRef.current) photoRef.current.style.transform = `translate3d(0, ${((progress - 0.5) * 36).toFixed(1)}px, 0)`;
    if (contourRef.current) {
      const reveal = clamp01((progress - 0.05) / 0.8);
      contourRef.current.style.strokeDashoffset = String(0.92 * (1 - reveal));
    }
  }, { pinned: !eager });

  return (
    <div className="yardage-course" aria-hidden="true">
      <picture>
        <source media="(max-width: 767px)" srcSet={photo.mobile} />
        <img ref={photoRef}
          src={photo.src} alt="" loading={eager ? "eager" : "lazy"}
          width={photo.width} height={photo.height}
          fetchPriority={eager ? "high" : undefined} decoding="async" />
      </picture>
      {contours && (
        <svg className="yardage-contours" viewBox="0 0 840 960" focusable="false">
          <g ref={contourRef} fill="none" stroke="currentColor" strokeDasharray="1" strokeDashoffset=".92">
            {relief.map(({ level, path }, index) => (
              <path key={level} d={path} pathLength="1" vectorEffect="non-scaling-stroke"
                opacity={index % 4 === 0 ? 0.82 : 0.42} strokeWidth={index % 4 === 0 ? 1.35 : 0.8} />
            ))}
          </g>
        </svg>
      )}
    </div>
  );
}

function GlassObject({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useGlassTilt();
  return <div ref={ref} className={`yardage-glass yardage-object ${className ?? ""}`}>{children}</div>;
}

function Hero({ demo, stageRef }: { demo: Demo; stageRef: RefObject<HTMLElement | null> }) {
  return (
    <section className="yardage-hero" ref={stageRef} aria-labelledby="yardage-title">
      <CoursePlate photo={photos.hero} sectionRef={stageRef} eager />
      <div className="yardage-hero__layout yardage-wrap">
        <div className="yardage-intro">
          <h1 id="yardage-title" className="yardage-headline">
            <span className="yardage-line"><span>Track less.</span></span>{" "}
            <span className="yardage-line"><span>Understand more.</span></span>{" "}
            <span className="yardage-line"><span>Play better.</span></span>
          </h1>
          <p className="yardage-kicker">Your golf. Private, free and offline.</p>
          <Actions>
            <a className="yardage-glass yardage-secondary" href="#demo">Try the demo</a>
          </Actions>
        </div>
        <div className="yardage-recorder">
          <GlassObject>
            <section aria-label="Interactive Record preview">
              <div className="yardage-demo-label"><span>Live round</span><span>Sample round</span></div>
              <RoundInstrument preview round={demo.round} index={demo.hole}
                onSelect={demo.selectHole} onRecord={demo.record}
                onNext={() => demo.selectHole((demo.hole + 1) % demo.round.holes.length)} />
            </section>
          </GlassObject>
        </div>
        <a className="yardage-glass yardage-down" href="#chapter-scorecard"
          aria-label="Explore the fieldbook" onClick={(event) => jumpToSection(event, "chapter-scorecard")}>
          <ArrowDown size={20} aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}

function Scene({
  id, kind, title, summary, photograph, children, contours = false
}: {
  id: string;
  kind: string;
  title: ReactNode;
  summary?: string;
  photograph: Photograph;
  children: (ref: RefObject<HTMLElement | null>) => ReactNode;
  contours?: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  useScrollProgress(ref, (progress) => {
    frame.current?.style.setProperty("--scene-progress", progress.toFixed(4));
  }, { pinned: true });

  return (
    <section id={id} ref={ref} className={`yardage-scene yardage-scene--${kind}`} aria-labelledby={`${id}-title`} tabIndex={-1}>
      <div ref={frame} className="yardage-scene__frame">
        <CoursePlate photo={photograph} sectionRef={ref} contours={contours} />
        <div className="yardage-scene__layout yardage-wrap">
          <div className="yardage-scene__lead">
            <h2 className="yardage-scene__heading" id={`${id}-title`}>{title}</h2>
            {summary && <p>{summary}</p>}
          </div>
          {children(ref)}
        </div>
      </div>
    </section>
  );
}

function ScoreAndSignature({ demo, sectionRef }: { demo: Demo; sectionRef: RefObject<HTMLElement | null> }) {
  const [metric, setMetric] = useState("score");
  const hole = demo.round.holes[demo.hole];
  const toPar = getScoreToPar(demo.round);
  const delta = toPar === null ? "–" : toPar === 0 ? "E" : toPar > 0 ? `+${toPar}` : `−${Math.abs(toPar)}`;

  return (
    <GlassObject className="yardage-score">
      <section className="yardage-score__card" aria-label="Interactive scorecard preview">
        <div className="yardage-demo-label"><span>Scorecard</span><span>Sample round</span></div>
        <LivingScorecard round={demo.round} selectedHole={demo.hole} onSelectHole={demo.selectHole}
          metric={metric} onMetricChange={setMetric} compact />
        <div className="yardage-edit" role="group" aria-label="Edit sample score">
          <span>Hole {hole.number} · Strokes</span>
          <button className="button button--secondary" type="button" aria-label="Remove one stroke"
            disabled={(hole.score ?? 1) <= 1} onClick={() => demo.record({ score: (hole.score ?? 2) - 1 })}>
            <Minus size={18} aria-hidden="true" />
          </button>
          <output>{hole.score}</output>
          <button className="button button--secondary" type="button" aria-label="Add one stroke"
            disabled={hole.score === 99} onClick={() => demo.record({ score: (hole.score ?? 0) + 1 })}>
            <Plus size={18} aria-hidden="true" />
          </button>
        </div>
      </section>
      <section className="yardage-signature" aria-label="Round Signature preview">
        <div className="yardage-demo-label"><span>Round Signature</span><strong>{delta}</strong></div>
        <RoundSignature holes={demo.round.holes} roundId={demo.round.id} size={220} />
        <ScorecardToSignatureMorph sectionRef={sectionRef} holes={demo.round.holes} selectedHole={demo.hole} />
      </section>
    </GlassObject>
  );
}

function Trend({ sectionRef }: { sectionRef: RefObject<HTMLElement | null> }) {
  return (
    <GlassObject className="yardage-trend-object">
      <LandingTrend />
      <ContoursToChartMorph sectionRef={sectionRef} />
    </GlassObject>
  );
}

function FocusDemo() {
  const [attempts, setAttempts] = useState<boolean[] | null>(null);
  const focusTarget = useRef<HTMLHeadingElement>(null);
  const saves = attempts?.filter(Boolean).length ?? 0;

  function switchPreview(next: boolean[] | null) {
    setAttempts(next);
    requestAnimationFrame(() => focusTarget.current?.focus({ preventScroll: true }));
  }

  return (
    <div className="yardage-focus-stage" data-session={attempts !== null}>
      <div className="yardage-glass yardage-source" aria-hidden="true">
        <div className="yardage-demo-label"><span>Round review</span><span>Last five sample rounds</span></div>
        <div className="yardage-source__body">
          <strong>{recent.hits}<small> / {recent.recorded}</small></strong>
          <span>Par or better after a missed green</span>
        </div>
      </div>
      <GlassObject className="yardage-focus-object">
        <section className="yardage-focus" aria-label="Interactive Focus preview">
          <div className="yardage-demo-label"><span>{attempts ? "Practice session" : "Practice plan"}</span><span>Sample data</span></div>
          <div className="yardage-focus__body">
            <h3 ref={focusTarget} tabIndex={-1}>Up &amp; down challenge</h3>
            <div className="yardage-attempts" aria-hidden="true">
              {Array.from({ length: attemptLimit }, (_, i) => (
                <span key={i} data-outcome={attempts?.[i] === undefined ? undefined : attempts[i] ? "saved" : "missed"} />
              ))}
            </div>
            {attempts === null ? (
              <>
                <p className="yardage-focus__status">{drill.target} saves in {attemptLimit} attempts</p>
                <button type="button" className="button button--primary yardage-primary" onClick={() => switchPreview([])}>
                  Generate practice session
                </button>
              </>
            ) : (
              <>
                <p role="status" className="yardage-focus__status">
                  {attempts.length === attemptLimit ? "Session complete" : `Attempt ${attempts.length + 1} of ${attemptLimit}`}{" "}
                  · {saves} {saves === 1 ? "save" : "saves"}
                </p>
                <div className="yardage-actions">
                  {attempts.length < attemptLimit && (
                    <>
                      <button type="button" className="button button--primary yardage-primary" onClick={() => setAttempts([...attempts, true])}>Saved par</button>
                      <button type="button" className="button button--secondary" onClick={() => setAttempts([...attempts, false])}>Missed</button>
                    </>
                  )}
                  <button type="button" className="yardage-link" onClick={() => switchPreview(null)}>Reset demo</button>
                </div>
              </>
            )}
          </div>
        </section>
      </GlassObject>
    </div>
  );
}

function LandingNav({ onInstall }: Pick<LandingActions, "onInstall">) {
  const [activeNav, setActiveNav] = useState<string | null>(null);

  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      const active = entries.find((entry) => entry.isIntersecting);
      if (active) setActiveNav(active.target.id);
      else setActiveNav((current) => entries.some((entry) => entry.target.id === current) ? null : current);
    }, { rootMargin: "-44% 0px -55% 0px" });
    navChapters.forEach(([id]) => {
      const section = document.getElementById(id);
      if (section) observer.observe(section);
    });
    return () => observer.disconnect();
  }, []);

  return (
    <header className="yardage-nav">
      <div className="yardage-glass yardage-nav__bar">
        <a className="yardage-brand" href="/" aria-label="Pin landing"><ContourMark size={24} /><span>Pin.</span></a>
        <nav className="yardage-nav__links" aria-label="Landing chapters">
          {navChapters.map(([id, label]) => (
            <a key={id} href={`#${id}`} aria-current={activeNav === id ? "location" : undefined}
              onClick={(event) => jumpToSection(event, id)}>{label}</a>
          ))}
        </nav>
        <div className="yardage-nav__actions">
          <button className="yardage-nav__install" type="button" onClick={onInstall}>
            <ArrowDownToLine size={16} aria-hidden="true" /> Install Pin
          </button>
          {activeNav && <div className="yardage-nav__primary"><OpenApp /></div>}
        </div>
      </div>
    </header>
  );
}

function StickyOpen({ stageRef }: { stageRef: RefObject<HTMLElement | null> }) {
  const [beyondHero, setBeyondHero] = useState(false);
  const [closingInView, setClosingInView] = useState(false);
  useEffect(() => {
    const stage = stageRef.current;
    const closing = document.querySelector(".yardage-loop__close");
    if (!stage || !closing) return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === stage) setBeyondHero(entry.boundingClientRect.bottom <= 0);
        else setClosingInView(entry.isIntersecting);
      }
    });
    observer.observe(stage);
    observer.observe(closing);
    return () => observer.disconnect();
  }, [stageRef]);
  return beyondHero && !closingInView ? <div className="yardage-dock"><OpenApp /></div> : null;
}

export function Landing({ onInstall, onPrint }: LandingActions) {
  const stageRef = useRef<HTMLElement>(null);
  const [round, setRound] = useState(previewRound);
  const [hole, selectHole] = useState(0);
  const demo: Demo = {
    round, hole, selectHole,
    record: (patch) => setRound((current) => ({
      ...current,
      holes: current.holes.map((item, i) => i === hole ? applyHoleChanges(item, patch) : item)
    }))
  };

  return (
    <div className="yardage-page">
      <LandingNav onInstall={onInstall} />
      <main id="main" className="yardage-landing pin-landing" tabIndex={-1}>
        <Hero demo={demo} stageRef={stageRef} />
        <Scene id="chapter-scorecard" kind="score" title="Every round has a shape." summary="Change a score. See the Signature redraw." photograph={photos.scorecard}>
          {(ref) => <ScoreAndSignature demo={demo} sectionRef={ref} />}
        </Scene>
        <Scene id="chapter-trends" kind="trends" title="See your game change." summary="Scrub the five-round trend." photograph={photos.trends} contours>
          {(ref) => <Trend sectionRef={ref} />}
        </Scene>
        <Scene id="chapter-practice" kind="practice" title="Make the next round better." summary="Turn a missed green into one drill." photograph={photos.practice}>
          {() => <FocusDemo />}
        </Scene>
        <Scene id="loop" kind="loop" title="Play the long game." photograph={photos.scorecard} contours>
          {(ref) => <OrbitalLoop sectionRef={ref} onInstall={onInstall} />}
        </Scene>
      </main>
      <footer className="yardage-footer">
        <div className="yardage-wrap yardage-footer__layout">
          <a className="yardage-brand" href="/" aria-label="Pin landing"><ContourMark size={24} /><span>Pin.</span></a>
          <p className="yardage-credits">
            Photography by {creditLinks.map(([name, url, license, terms], i) => (
              <span key={name}>{i > 0 ? ", " : ""}<a href={url}>{name}</a> (<a href={terms}>{license}</a>)</span>
            ))}. Relief via <a href="https://www.usgs.gov/3d-elevation-program">USGS 3DEP</a>.
          </p>
          <button className="yardage-link" type="button" onClick={onPrint}>Print a stat sheet</button>
        </div>
      </footer>
      <StickyOpen stageRef={stageRef} />
    </div>
  );
}
