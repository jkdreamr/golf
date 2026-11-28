import type { HoleRecord, Round } from "../domain/types";

export interface RateSummary {
  hits: number;
  recorded: number;
  eligible: number;
  percentage: number | null;
}

export interface NumberSummary {
  total: number;
  recorded: number;
  eligible: number;
  average: number | null;
}

export interface PerformanceSummary {
  rounds: number;
  completedRounds: number;
  holesPlayed: number;
  scoring: NumberSummary;
  fairways: RateSummary;
  greens: RateSummary;
  scrambling: RateSummary;
  putts: NumberSummary;
  penalties: NumberSummary;
}

function isNumber(value: number | null): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function getPlayedHoles(rounds: Round[]): HoleRecord[] {
  return rounds.flatMap((round) => round.holes.filter((hole) => hole.played));
}

function rate(hits: number, recorded: number, eligible: number): RateSummary {
  return {
    hits,
    recorded,
    eligible,
    percentage: recorded > 0 ? hits / recorded : null
  };
}

function numeric(values: Array<number | null>, eligible: number): NumberSummary {
  const recordedValues = values.filter(isNumber);
  const total = recordedValues.reduce((sum, value) => sum + value, 0);
  return {
    total,
    recorded: recordedValues.length,
    eligible,
    average: recordedValues.length > 0 ? total / recordedValues.length : null
  };
}

export function summarizePerformance(rounds: Round[]): PerformanceSummary {
  const holes = getPlayedHoles(rounds);
  const fairwayEligible = holes.filter((hole) => hole.par === 4 || hole.par === 5);
  const fairwayRecorded = fairwayEligible.filter((hole) => hole.fairway !== null);
  const fairwayHits = fairwayRecorded.filter((hole) => hole.fairway === "hit").length;

  const greensRecorded = holes.filter((hole) => hole.greenInRegulation !== null);
  const greensHit = greensRecorded.filter((hole) => hole.greenInRegulation === true).length;

  const missedGreens = holes.filter((hole) => hole.greenInRegulation === false);
  const scrambleOutcomes = missedGreens.filter((hole) => isNumber(hole.score) && isNumber(hole.par));
  const scrambleSaves = scrambleOutcomes.filter((hole) => (hole.score as number) <= (hole.par as number)).length;

  const scoredHoles = holes.filter((hole) => isNumber(hole.score));
  const puttHoles = holes.filter((hole) => isNumber(hole.putts));
  const penaltyHoles = holes.filter((hole) => isNumber(hole.penalties));
  const scoring = numeric(scoredHoles.map((hole) => hole.score), holes.length);
  const putts = numeric(puttHoles.map((hole) => hole.putts), holes.length);
  const penalties = numeric(penaltyHoles.map((hole) => hole.penalties), holes.length);
  const facts = rounds.flatMap((round) => round.aggregate ? [round.aggregate] : []);
  function withTotals(summary: NumberSummary, metric: "strokes" | "putts" | "penalties"): NumberSummary {
    let { total, recorded, eligible } = summary;
    for (const fact of facts) {
      eligible += fact.holesPlayed;
      if (fact[metric] !== null) { total += fact[metric]; recorded += fact.holesPlayed; }
    }
    return { total, recorded, eligible, average: recorded ? total / recorded : null };
  }
  const fairwayTallies = facts.flatMap((fact) => fact.fairways ? [fact.fairways] : []);
  const greenTallies = facts.flatMap((fact) => fact.greens ? [fact.greens] : []);
  const fairwayCount = fairwayTallies.reduce((total, tally) => total + tally.recorded, 0);
  const greenCount = greenTallies.reduce((total, tally) => total + tally.recorded, 0);
  const aggregateMissedGreens = greenTallies.reduce((total, tally) => total + tally.recorded - tally.hits, 0);
  const holesPlayed = holes.length + facts.reduce((total, fact) => total + fact.holesPlayed, 0);

  return {
    rounds: rounds.length,
    completedRounds: rounds.filter((round) => round.status === "complete").length,
    holesPlayed,
    scoring: withTotals(scoring, "strokes"),
    fairways: rate(fairwayTallies.reduce((total, tally) => total + tally.hits, fairwayHits), fairwayRecorded.length + fairwayCount, fairwayEligible.length + fairwayCount),
    greens: rate(greenTallies.reduce((total, tally) => total + tally.hits, greensHit), greensRecorded.length + greenCount, holesPlayed),
    scrambling: rate(scrambleSaves, scrambleOutcomes.length, missedGreens.length + aggregateMissedGreens),
    putts: withTotals(putts, "putts"),
    penalties: withTotals(penalties, "penalties")
  };
}

export function getScoreToPar(round: Round): number | null {
  if (round.aggregate) {
    const { strokes, par } = round.aggregate;
    return strokes === null || par === null ? null : strokes - par;
  }
  const scored = round.holes.filter((hole) => hole.played && isNumber(hole.score) && isNumber(hole.par));
  if (scored.length === 0) return null;
  return scored.reduce((total, hole) => total + (hole.score as number) - (hole.par as number), 0);
}
