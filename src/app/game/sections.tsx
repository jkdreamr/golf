import type { ReactNode } from "react";
import "./game.css";

export const analyticsSections = ["Scoring", "Putting", "Approach", "Distances", "Practice"] as const;
export type AnalyticsSection = (typeof analyticsSections)[number];
const sections = ["Overview", ...analyticsSections, "History"] as const;
export type GameSection = (typeof sections)[number];

export function gameSection(view?: string): GameSection {
  if (view === "game") return "Overview";
  if (view === "trends") return "Scoring";
  return analyticsSections.find((section) => section.toLowerCase() === view) ?? "History";
}

export function gameView(section: GameSection) {
  if (section === "Overview") return "game";
  if (section === "Scoring") return "trends";
  return section === "History" ? undefined : section.toLowerCase();
}

export function SectionSwitcher<T extends GameSection>({ options, section, onSelect }: {
  options: readonly T[]; section: T; onSelect: (section: T) => void;
}) {
  return <nav className="game-sections" aria-label="Game sections">
    {options.map((option) => <button type="button" key={option} aria-pressed={section === option}
      onClick={() => onSelect(option)}>{option}</button>)}
  </nav>;
}

export function GameHeader({ section, onSelect }: { section: GameSection; onSelect: (section: GameSection) => void }) {
  return <header className="page-content game-heading">
    <div className="page-heading"><h1>Game</h1></div>
    <SectionSwitcher options={sections} section={section} onSelect={onSelect} />
  </header>;
}

export function GameOverview({ children }: { children: ReactNode }) {
  return <section className="page-content pin-game game-overview" aria-label="Game overview">{children}</section>;
}
