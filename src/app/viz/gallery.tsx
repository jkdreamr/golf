import { useState } from "react";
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
import { Selector } from "./instrument";

const styles = ["Season terrain", "Round signature", "Course memory"] as const;
const { points, toPar } = scoringTerrain(DEMO_ROUNDS, (date) => formatDate(date, { month: "short", day: "numeric" }));
const layouts = holePatterns(DEMO_ROUNDS).sort((a, b) => b.roundCount - a.roundCount);
const instruments = ["Putting profile", "Miss compass", "Distance atlas", "Wedge matrix", "Practice pulse", "Practice to course", "Performance timeline", "Golf year"] as const;

export function VizGallery({ onInspect }: { onInspect: (round: Round | undefined) => void }) {
  const [style, setStyle] = useState<(typeof styles)[number]>(styles[0]);
  const [index, setIndex] = useState<number | null>(null);
  const [roundId, setRoundId] = useState<string | null>(null);
  const [layoutIndex, setLayoutIndex] = useState(0);
  const [instrument, setInstrument] = useState("");
  const [practiceSample, setPracticeSample] = useState(chartSamples[0]);
  const [journalSample, setJournalSample] = useState<JournalEntry | null>(null);
  const round = DEMO_ROUNDS.find(({ id }) => id === roundId) ?? DEMO_ROUNDS.at(-1)!;
  return <div className="page-content viz-gallery">
    <header className="page-heading viz-gallery__heading">
      <h1>Yardage book</h1>
      <p>Sample charts</p>
    </header>
    <nav className="viz-gallery__nav" aria-label="Choose visualization">
      {styles.map((name) => <button key={name} type="button" aria-pressed={!instrument && style === name}
        onClick={() => { setStyle(name); setInstrument(""); onInspect(name === "Course memory" ? undefined : round); }}>{name}</button>)}
    </nav>
    <Selector label="More instruments" value={instrument} options={[["", "Choose a chart"], ...instruments.map((name): [string, string] => [name, name])]}
      onChange={(value) => { setInstrument(value); onInspect(undefined); }} />
    {instrument === "Putting profile" && <PuttingProfile rounds={chartRoundSamples} sessions={chartSamples} />}
    {instrument === "Miss compass" && <MissCompass rounds={chartRoundSamples} demo />}
    {instrument === "Distance atlas" && <DistanceAtlas sessions={chartSamples} />}
    {instrument === "Wedge matrix" && <WedgeMatrix sessions={chartSamples} />}
    {instrument === "Practice pulse" && <PracticePulse key={practiceSample.id} session={practiceSample} />}
    {instrument === "Practice to course" && <PracticeToCourse rounds={chartRoundSamples} sessions={chartSamples} />}
    {instrument === "Performance timeline" && <PerformanceTimeline events={[
      ...DEMO_ROUNDS.map((round) => ({ key: round.id, kind: "round" as const, date: round.startedAt, title: round.courseName, scoreToPar: roundFacts(round).toPar, open: () => {
        setRoundId(round.id); onInspect(round); setInstrument(""); setStyle("Round signature");
      } })),
      ...chartSamples.map((session) => ({ key: session.id, kind: "practice" as const, date: session.startedAt, title: session.routineName, open: () => {
        setPracticeSample(session); setInstrument("Practice pulse");
      } })),
      ...DEMO_JOURNAL.flatMap((entry) => entry.kind === "round" || entry.kind === "practice" ? [] : [{
        key: entry.id, kind: "journal" as const, journalKind: entry.kind, date: entry.date, title: entry.title, open: () => setJournalSample(entry)
      }])
    ]} />}
    {journalSample && <Dialog title={journalSample.title} onClose={() => setJournalSample(null)}>
      <p>{journalSample.body}</p>
    </Dialog>}
    {instrument === "Golf year" && <GolfYear rounds={chartRoundSamples} sessions={chartSamples} entries={DEMO_JOURNAL} />}
    {!instrument && style === "Season terrain" && <section className="viz-gallery__plate" aria-label="Season terrain">
      <SeasonTerrain points={points} unit="number" target={null} heading="Scoring across the season"
        basis={toPar ? "To par per 18" : "Strokes per 18"} toPar={toPar} displayScale={18} lowerIsBetter showAverage
        aggregate={index === null ? weightedAverage(points) : undefined} activeIndex={index ?? points.length - 1}
        onActiveIndexChange={setIndex} onInspectPoint={(id) => {
          setRoundId(id);
          onInspect(DEMO_ROUNDS.find((item) => item.id === id));
        }} />
      <p className="viz-legend">Ridge: rounds · Dashes: 3-round weighted average</p>
      <button className="text-button" type="button" onClick={() => { setStyle("Round signature"); onInspect(round); }}>See round signature</button>
    </section>}
    {!instrument && style === "Round signature" && <section className="viz-gallery__plate viz-gallery__plate--signature" aria-label="Round signature">
      <header>
        <h2>{round.courseName}</h2>
        <p>{formatDate(round.startedAt)} · {round.teeName} tees</p>
      </header>
      <RoundSignature key={round.id} round={round} size={600} />
    </section>}
    {!instrument && style === "Course memory" && <section className="viz-gallery__plate" aria-label="Course memory">
      <header>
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
  </div>;
}
