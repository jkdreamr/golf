import { useRef, type MouseEvent, type ReactNode, type Ref } from "react";
import { ContourMark } from "../ui/icons";
import course from "./assets/hero-course.webp";
import courseMobile from "./assets/hero-course-mobile.webp";
import record from "./assets/phone-record.webp";
import sheet from "./assets/phone-record-sheet.webp";
import journal from "./assets/phone-journal.webp";
import rowOne from "./assets/phone-journal-1.webp";
import rowTwo from "./assets/phone-journal-2.webp";
import rowThree from "./assets/phone-journal-3.webp";
import rowFour from "./assets/phone-journal-4.webp";
import trends from "./assets/phone-trends.webp";
import gameTitle from "./assets/phone-game-title.webp";
import gameBody from "./assets/phone-game-body.webp";
import { chapters, useStory } from "./story";
import "./tokens.css";
import "./landing.css";

type LandingActions = { onInstall: () => void; onPrint: () => void };
type Screen = { src: string; alt: string; layers: readonly { src: string; part: string }[] };

const screens = [
  { src: record, alt: "Pin recording a par on the first hole at Juniper Ridge.", layers: [{ src: sheet, part: "sheet" }] },
  { src: journal, alt: "Pin’s journal listing completed rounds.", layers: [rowOne, rowTwo, rowThree, rowFour].map((src, i) => ({ src, part: `row-${i + 1}` })) },
  { src: trends, alt: "Pin’s Game screen showing scores over time.", layers: [{ src: gameBody, part: "game-body" }, { src: gameTitle, part: "game-title" }] }
] satisfies Screen[];

function OpenApp() {
  return <a className="yardage-primary" href="#play">Open app</a>;
}

function Phone({ screen, eager }: { screen: Screen; eager: boolean }) {
  return (
    <div className="yardage-phone-motion" data-product>
      <figure className="yardage-phone">
        <div className="yardage-screen">
          <img className="yardage-screen__image" src={screen.src} alt={screen.alt} width="780" height="1688" decoding="async"
            fetchPriority={eager ? "high" : "low"} />
          {screen.layers.map(({ src, part }) => <img key={part} data-screen-layer={part} src={src} alt="" decoding="async" fetchPriority="low" />)}
        </div>
      </figure>
    </div>
  );
}

function Beat({ index, title, subtitle }: { index: number; title: ReactNode; subtitle?: string }) {
  const { id } = chapters[index];
  const titleId = `${id}-title`;
  const screen = screens[index];
  return (
    <section id={id} className="yardage-beat" data-beat={index} aria-labelledby={titleId}>
      {index === 0 && (
        <picture className="yardage-course" aria-hidden="true">
          <source media="(max-width: 767px)" srcSet={courseMobile} />
          <img src={course} alt="" width="1440" height="810" decoding="async" fetchPriority="high" />
        </picture>
      )}
      <div className="yardage-copy">
        {index === 0 ? <h1 id={titleId} tabIndex={-1}>{title}</h1> : <h2 id={titleId} tabIndex={-1}>{title}</h2>}
        {subtitle && <p>{subtitle}</p>}
        {!screen && <OpenApp />}
      </div>
      {screen && <Phone screen={screen} eager={index === 0} />}
    </section>
  );
}

function LandingNav({ navRef, jump }: { navRef: Ref<HTMLElement>; jump: (index: number, instant: boolean) => void }) {
  function follow(event: MouseEvent<HTMLAnchorElement>, index: number) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    jump(index, event.detail === 0);
  }
  return (
    <header className="yardage-nav" ref={navRef}>
      <div className="yardage-nav__bar">
        <a className="yardage-brand" href="/" data-chapter-link aria-current="page" onClick={(event) => follow(event, 0)}>
          <ContourMark size={20} /><span>Pin.</span>
        </a>
        <nav className="yardage-nav__links" aria-label="Landing chapters">
          {chapters.slice(1).map(({ id, label }, index) => (
            <a key={id} href={`/?chapter=${id}`} data-chapter-link
              onClick={(event) => follow(event, index + 1)}>{label}</a>
          ))}
        </nav>
        <OpenApp />
      </div>
    </header>
  );
}

export function Landing(_actions: LandingActions) {
  const track = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);
  const jump = useStory(track, stage, nav);
  return (
    <div className="yardage-page">
      <LandingNav navRef={nav} jump={jump} />
      <main id="main" className="yardage-landing pin-landing" tabIndex={-1}>
        <div className="yardage-story" ref={track}>
          <div className="yardage-stage" ref={stage}>
            <Beat index={0} title={<><span>Your golf.</span>{" "}<br />In focus.</>} subtitle="A private golf journal." />
            <Beat index={1} title="Read the round." subtitle="Your rounds in one place." />
            <Beat index={2} title="Track your game." subtitle="Follow your scores over time." />
            <Beat index={3} title="Play the long game." />
          </div>
        </div>
      </main>
      <footer className="yardage-footer">
        Photography by <a href="https://unsplash.com/@jonoredfern">Jono Redfern</a>.
      </footer>
    </div>
  );
}
