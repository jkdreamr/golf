import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import type { HoleRecord, Round } from "../../domain/types";
import { DEMO_ROUNDS } from "../../data/demo";
import { applyHoleChanges } from "../../data/rounds";
import { DEFAULT_ROUTINES } from "../../data/templates";
import { getScoreToPar, summarizePerformance } from "../../stats/engine";
import { RoundInstrument } from "../play";
import { ContourMark } from "../ui/icons";
import { contourFingerprint } from "../ui/round-signature";
import { LivingScorecard } from "../ui/scorecard";
import heroCourse from "./assets/hero-course.webp";
import heroCourseMobile from "./assets/hero-course-mobile.webp";
import { useGlassTilt, useMagnetic } from "./motion";
import { relief } from "./relief";
import { chapters, useStory } from "./story";
import { LandingTrend } from "./trend";
import "./landing.css";

type LandingActions = { onInstall: () => void; onPrint: () => void };
type Demo = {
  round: Round;
  hole: number;
  selectHole: (hole: number) => void;
  record: (patch: Partial<Omit<HoleRecord, "number">>) => void;
};

const modelRound = DEMO_ROUNDS.at(-1)!;
const previewRound: Round = { ...modelRound, holeCount: 9, holes: modelRound.holes.slice(0, 9) };
const recent = summarizePerformance(DEMO_ROUNDS.slice(-5)).scrambling;
const drill = DEFAULT_ROUTINES.find(({ id }) => id === "routine-up-and-down")!.drills[0];
const attemptLimit = Number(drill.settings.attempts);

function OpenApp() {
  const ref = useMagnetic<HTMLAnchorElement>();
  return <a ref={ref} className="button button--primary yardage-primary" href="#home">Open app</a>;
}

function CourseCamera() {
  return (
    <div className="yardage-course" aria-hidden="true">
      <picture>
        <source media="(max-width: 767px)" srcSet={heroCourseMobile} />
        <img data-camera src={heroCourse} alt="" width="1440" height="810" fetchPriority="high" decoding="async" />
      </picture>
      <svg className="yardage-relief" data-relief viewBox="0 0 840 960" focusable="false">
        <g fill="none" stroke="currentColor">
          {relief.map(({ level, path }, index) => (
            <path key={level} d={path} vectorEffect="non-scaling-stroke"
              opacity={index % 4 === 0 ? .62 : .3} strokeWidth={index % 4 === 0 ? 1.2 : .75} />
          ))}
        </g>
      </svg>
    </div>
  );
}

function Beat({ index, title, subtitle, actions, children }: {
  index: number;
  title: ReactNode;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const { id } = chapters[index];
  const titleId = `${id}-title`;
  return (
    <section id={id} className="yardage-beat yardage-grid" data-beat={index} aria-labelledby={titleId}>
      <div className="yardage-copy">
        {index === 0 ? <h1 id={titleId} tabIndex={-1}>{title}</h1> : <h2 id={titleId} tabIndex={-1}>{title}</h2>}
        {subtitle && <p>{subtitle}</p>}
        {actions && <div className="yardage-actions">{actions}</div>}
      </div>
      <div className="yardage-product"><div data-product className="yardage-product__face">{children}</div></div>
    </section>
  );
}

function Recorder({ demo }: { demo: Demo }) {
  return (
    <section className="yardage-recorder" aria-label="Interactive Record preview">
      <div className="yardage-demo-label"><span>Live round</span><span>Sample round</span></div>
      <RoundInstrument preview round={demo.round} index={demo.hole}
        onSelect={demo.selectHole} onRecord={demo.record}
        onNext={() => demo.selectHole((demo.hole + 1) % demo.round.holes.length)} />
    </section>
  );
}

function Scorecard({ demo }: { demo: Demo }) {
  const [metric, setMetric] = useState("score");
  const hole = demo.round.holes[demo.hole];
  return (
    <section className="yardage-score" aria-label="Interactive scorecard preview">
      <div className="yardage-demo-label"><span>Scorecard</span><span>Sample round</span></div>
      <LivingScorecard round={demo.round} selectedHole={demo.hole} onSelectHole={demo.selectHole}
        metric={metric} onMetricChange={setMetric} compact />
      <div className="yardage-edit" role="group" aria-label="Edit sample score">
        <span>Hole {hole.number} · Strokes</span>
        <button className="button button--secondary" type="button" aria-label="Remove one stroke"
          disabled={(hole.score ?? 1) <= 1} onClick={() => demo.record({ score: (hole.score ?? 2) - 1 })}>
          <Minus size={18} aria-hidden="true" />
        </button>
        <output aria-live="off">{hole.score}</output>
        <button className="button button--secondary" type="button" aria-label="Add one stroke"
          disabled={hole.score === 99} onClick={() => demo.record({ score: (hole.score ?? 0) + 1 })}>
          <Plus size={18} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}

function Signature({ round }: { round: Round }) {
  const score = getScoreToPar(round);
  const delta = score === null ? "–" : score === 0 ? "E" : score > 0 ? `+${score}` : `−${Math.abs(score)}`;
  const paths = contourFingerprint(round.holes, round.id);
  return (
    <section className="yardage-signature" aria-label="Round Signature preview">
      <div className="yardage-demo-label"><span>Round Signature</span><span>Sample round</span></div>
      <svg viewBox="0 0 128 128" role="img" aria-label="Contours derived from this round" data-draw>
        {paths.map((path, i) => (
          <path key={i} d={path} pathLength="1" fill="none" stroke="currentColor"
            strokeWidth={i % 3 === 0 ? .8 : .46} opacity={i % 3 === 0 ? 1 : .65} />
        ))}
      </svg>
      <div className="yardage-signature__reading"><strong key={delta}>{delta}</strong><span>To par</span></div>
    </section>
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
    <section className="yardage-focus" aria-label="Interactive Focus preview">
      <div className="yardage-demo-label"><span>{attempts ? "Practice session" : "Practice plan"}</span><span>Sample data</span></div>
      <h3 ref={focusTarget} tabIndex={-1}>Up &amp; down challenge</h3>
      <div className="yardage-attempts" aria-hidden="true">
        {Array.from({ length: attemptLimit }, (_, i) => (
          <span key={i} data-outcome={attempts?.[i] === undefined ? undefined : attempts[i] ? "saved" : "missed"} />
        ))}
      </div>
      {attempts === null ? (
        <>
          <p className="yardage-source">Saved par on {recent.hits} of {recent.recorded} missed greens</p>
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
                <button type="button" className="button yardage-secondary" onClick={() => setAttempts([...attempts, false])}>Missed</button>
              </>
            )}
            <button type="button" className="yardage-link" onClick={() => switchPreview(null)}>Reset demo</button>
          </div>
        </>
      )}
    </section>
  );
}

function LandingNav({ onInstall, active, jump }: Pick<LandingActions, "onInstall"> & {
  active: number;
  jump: (index: number) => void;
}) {
  function follow(event: MouseEvent<HTMLAnchorElement>, index: number) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    jump(index);
  }
  return (
    <header className="yardage-nav">
      <div className="yardage-glass yardage-nav__bar">
        <a className="yardage-brand" href="/" aria-current={active === 0 ? "page" : undefined} onClick={(event) => follow(event, 0)}>
          <ContourMark size={23} /><span>Pin.</span>
        </a>
        <nav className="yardage-nav__links" aria-label="Landing chapters">
          {chapters.slice(1).map(({ id, label }, index) => (
            <a key={id} href={`/?chapter=${id}`} aria-current={active === index + 1 ? "location" : undefined}
              onClick={(event) => follow(event, index + 1)}>{label}</a>
          ))}
        </nav>
        <div className="yardage-nav__actions">
          <button className="yardage-link" type="button" onClick={onInstall}>Install Pin</button>
          {active > 0 && active < chapters.length - 1 && <OpenApp />}
        </div>
      </div>
    </header>
  );
}

export function Landing({ onInstall, onPrint }: LandingActions) {
  const track = useRef<HTMLDivElement>(null);
  const stage = useGlassTilt();
  const { active, jump } = useStory(track, stage);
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
      <LandingNav onInstall={onInstall} active={active} jump={jump} />
      <main id="main" className="yardage-landing pin-landing" tabIndex={-1}>
        <div className="yardage-story" ref={track}>
          <div className="yardage-stage" ref={stage}>
            <CourseCamera />
            <div className="yardage-shell yardage-grid" aria-hidden="true">
              <div className="yardage-shell__pose"><div className="yardage-glass yardage-shell__glass" /></div>
            </div>
            <Beat index={0} title={<>Track less.{" "}<br />Understand more.{" "}<br />Play better.</>}
              subtitle="Your golf. Yours alone." actions={<><OpenApp /><a className="yardage-glass yardage-secondary" href="#demo">Try the demo</a></>}>
              <Recorder demo={demo} />
            </Beat>
            <Beat index={1} title="Take the round in." subtitle="Tap a hole to edit your score."><Scorecard demo={demo} /></Beat>
            <Beat index={2} title="Every round has a shape." subtitle="Your score becomes a Round Signature."><Signature round={round} /></Beat>
            <Beat index={3} title="See your game change." subtitle="Scrub the five-round trend."><LandingTrend /></Beat>
            <Beat index={4} title="Give practice a purpose." subtitle="Turn a missed green into one drill."><FocusDemo /></Beat>
            <Beat index={5} title="Play the long game." subtitle="Your next round starts here.">
              <div className="yardage-close">
                <ContourMark size={56} />
                <strong>Pin.</strong>
                <OpenApp />
              </div>
            </Beat>
          </div>
        </div>
      </main>
      <footer className="yardage-footer">
        <a className="yardage-brand" href="/"><ContourMark size={23} /><span>Pin.</span></a>
        <p className="yardage-credits">Photography by <a href="https://unsplash.com/@jonoredfern">Jono Redfern</a>. Relief via <a href="https://www.usgs.gov/3d-elevation-program">USGS 3DEP</a>.</p>
        <button className="yardage-link" type="button" onClick={onPrint}>Print a stat sheet</button>
      </footer>
    </div>
  );
}
