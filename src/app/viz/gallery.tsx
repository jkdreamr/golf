import { useLayoutEffect, useRef, useState } from "react";
import { DEMO_JOURNAL, DEMO_ROUNDS } from "../../data/demo";
import { holePatterns } from "../../stats/explorer";
import type { JournalEntry, Round } from "../../domain/types";
import { Dialog, formatDate } from "../common";
import { weightedAverage } from "../ui/chart";
import { CourseMemory } from "./course-memory";
import { scoringTerrain } from "./data";
import { RoundSignature } from "./round-signature";
import { roundFacts } from "./golf-year-data";
import { SeasonTerrain } from "./season-terrain";
import { DistanceAtlas, GolfYear, MissCompass, PerformanceTimeline, PracticePulse, PracticeToCourse, PuttingProfile, WedgeMatrix } from "./index";
import { chartRoundSamples, chartSamples } from "./instrument-fixtures";

const charts = ["Season terrain", "Round signature", "Course memory", "Putting profile", "Miss compass", "Distance atlas",
  "Wedge matrix", "Practice pulse", "Practice to course", "Performance timeline", "Golf year"] as const;
type ChartName = (typeof charts)[number];
const { points, toPar } = scoringTerrain(DEMO_ROUNDS, (date) => formatDate(date, { month: "short", day: "numeric" }));
const layouts = holePatterns(DEMO_ROUNDS).sort((a, b) => b.roundCount - a.roundCount);

export function VizGallery({ onInspect }: { onInspect: (round: Round | undefined) => void }) {
  const [chart, setChart] = useState<ChartName>(charts[0]);
  const chartIndex = useRef<HTMLElement>(null);
  const [index, setIndex] = useState<number | null>(null);
  const [roundId, setRoundId] = useState<string | null>(null);
  const [layoutIndex, setLayoutIndex] = useState(0);
  const [practiceSample, setPracticeSample] = useState(chartSamples[0]);
  const [journalSample, setJournalSample] = useState<JournalEntry | null>(null);
  const round = DEMO_ROUNDS.find(({ id }) => id === roundId) ?? DEMO_ROUNDS.at(-1)!;
  useLayoutEffect(() => {
    const list = chartIndex.current;
    const active = list?.querySelector("button[aria-pressed=true]");
    if (!list || !active || list.scrollWidth <= list.clientWidth) return;
    const bounds = list.getBoundingClientRect(), mark = active.getBoundingClientRect();
    if (mark.left < bounds.left) list.scrollLeft += mark.left - bounds.left;
    else if (mark.right > bounds.right) list.scrollLeft += mark.right - bounds.right;
  }, [chart]);
  return <div className="page-content viz-gallery">
    <header className="page-heading viz-gallery__heading">
      <h1>Yardage book</h1>
      <p>Sample charts</p>
    </header>
    <div className="viz-gallery__layout">
    <nav ref={chartIndex} className="viz-gallery__nav" aria-label="Choose visualization">
      {charts.map((name) => <button key={name} type="button" aria-pressed={chart === name}
        onClick={() => { setChart(name); onInspect(name === "Season terrain" || name === "Round signature" ? round : undefined); }}>{name}</button>)}
    </nav>
    <div className="viz-gallery__canvas">
    {chart === "Putting profile" && <PuttingProfile rounds={chartRoundSamples} sessions={chartSamples} />}
    {chart === "Miss compass" && <MissCompass rounds={chartRoundSamples} demo />}
    {chart === "Distance atlas" && <DistanceAtlas sessions={chartSamples} />}
    {chart === "Wedge matrix" && <WedgeMatrix sessions={chartSamples} />}
    {chart === "Practice pulse" && <PracticePulse key={practiceSample.id} session={practiceSample} />}
    {chart === "Practice to course" && <PracticeToCourse rounds={chartRoundSamples} sessions={chartSamples} />}
    {chart === "Performance timeline" && <PerformanceTimeline events={[
      ...DEMO_ROUNDS.map((round) => ({ key: round.id, kind: "round" as const, date: round.startedAt, title: round.courseName, scoreToPar: roundFacts(round).toPar, open: () => {
        setRoundId(round.id); onInspect(round); setChart("Round signature");
      } })),
      ...chartSamples.map((session) => ({ key: session.id, kind: "practice" as const, date: session.startedAt, title: session.routineName, open: () => {
        setPracticeSample(session); setChart("Practice pulse");
      } })),
      ...DEMO_JOURNAL.flatMap((entry) => entry.kind === "round" || entry.kind === "practice" ? [] : [{
        key: entry.id, kind: "journal" as const, journalKind: entry.kind, date: entry.date, title: entry.title, open: () => setJournalSample(entry)
      }])
    ]} />}
    {journalSample && <Dialog title={journalSample.title} onClose={() => setJournalSample(null)}>
      <p>{journalSample.body}</p>
    </Dialog>}
    {chart === "Golf year" && <GolfYear rounds={chartRoundSamples} sessions={chartSamples} entries={DEMO_JOURNAL} />}
    {chart === "Season terrain" && <section className="viz-gallery__plate" aria-label="Season terrain">
      <SeasonTerrain points={points} unit="number" target={null} heading="Scoring across the season"
        basis={toPar ? "To par per 18" : "Strokes per 18"} toPar={toPar} displayScale={18} lowerIsBetter showAverage
        aggregate={index === null ? weightedAverage(points) : undefined} activeIndex={index ?? points.length - 1}
        onActiveIndexChange={setIndex} onInspectPoint={(id) => {
          setRoundId(id);
          onInspect(DEMO_ROUNDS.find((item) => item.id === id));
        }} />
      <button className="text-button" type="button" onClick={() => { setChart("Round signature"); onInspect(round); }}>See round signature</button>
    </section>}
    {chart === "Round signature" && <section className="viz-gallery__plate viz-gallery__plate--signature" aria-label="Round signature">
      <header>
        <h2>{round.courseName}</h2>
        <p>{formatDate(round.startedAt)} · {round.teeName} tees</p>
      </header>
      <RoundSignature key={round.id} round={round} size={600} />
    </section>}
    {chart === "Course memory" && <section className="viz-gallery__plate" aria-label="Course memory">
      <header className="viz-gallery__course-heading">
        <h2>Strokes by hole</h2>
        <label className="viz-gallery__course">Course layout
          <select value={layoutIndex} onChange={(event) => setLayoutIndex(Number(event.target.value))}>
            {layouts.map(({ key, record, roundCount }, i) => <option key={key} value={i}>
              {record.courseName} · {record.teeName} · {roundCount} rounds
            </option>)}
          </select>
        </label>
      </header>
      <CourseMemory key={layouts[layoutIndex].key} layout={layouts[layoutIndex]} />
    </section>}
    </div>
    </div>
  </div>;
}
