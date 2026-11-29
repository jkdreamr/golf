import type { PracticeSession, Round } from "../domain/types";
import { playedHoles, roundFacts, type HoleFact, type RoundFact } from "./facts";
import type { FocusState } from "./focus-store";
import { evaluateGoal, GOALS, suggestGoals, type GoalEvaluation } from "./goals";
import { threePuttOutcome } from "./putting";
import { measure, nonnegativeNumber, outcome, type Measure } from "./types";

export const ASK_QUESTIONS = {
  "break-80": "Why am I struggling to break 80?",
  "practice-30": "What should I practice for 30 minutes?",
  wedges: "How have my wedges improved?",
  track: "Which statistics should I start tracking?",
  season: "Summarize my season for my coach."
} as const;

export type AskQuestionId = keyof typeof ASK_QUESTIONS;

interface AskResult {
  metric: string;
  value: number | null;
  unit: string;
  n: number;
  eligible: number;
  window: string;
}

export interface AskContext {
  app: "Pin";
  version: 1;
  question: (typeof ASK_QUESTIONS)[AskQuestionId];
  generatedAt: string;
  definitions: string[];
  focus?: { title: string; target: number | null; unit: string };
  results: AskResult[];
  limits: string[];
}

export function isTournamentRecording(rounds: readonly Round[]): boolean {
  return rounds.some(({ status, tournamentMode, classification }) =>
    status === "in-progress" && (tournamentMode || classification === "tournament"));
}

function add(ctx: AskContext, metric: string, { value, unit, n, eligible }: Measure, window: string) {
  ctx.results.push({ metric, value: value === null ? null : Number(value.toFixed(4)), unit, n, eligible, window });
}

function addGoal(ctx: AskContext, goal: GoalEvaluation) {
  const practice = goal.id === "lag-putting" || goal.id === "wedge-distance";
  const window = practice ? "Last 3 comparable practice sessions with outcomes" : "Last 5 comparable rounds with outcomes";
  const definitions = {
    "three-putts": "Three-putts per 18 = holes with 3+ putts ÷ holes with recorded putts × 18.",
    penalties: "Penalties per 18 = recorded penalty strokes ÷ holes with recorded penalties × 18.",
    fairways: "Fairways = hits ÷ recorded outcomes on played par 4s and par 5s.",
    greens: "Greens in regulation = hits ÷ recorded GIR outcomes on played holes.",
    scrambling: "Scrambling = pars or better ÷ known scoring outcomes after missed GIR.",
    "lag-putting": "Lag-putt leave = mean measured distance left from a matching starting distance.",
    "wedge-distance": "Wedge carry error = mean absolute difference between measured carry and target at matched settings."
  };
  ctx.definitions.push(definitions[goal.id]);
  add(ctx, goal.title, goal.baseline, "Older comparable records");
  add(ctx, goal.title, goal.recent, window);
  if (!goal.sufficiency.sufficient) ctx.limits.push(goal.sufficiency.reason);
}

function fullGross(round: RoundFact): number | null {
  if (round.provenance === "aggregate-round") {
    return round.aggregate.holesPlayed === round.holeCount ? nonnegativeNumber(round.aggregate.strokes) : null;
  }
  if (round.holes.length !== round.holeCount || round.holes.some((hole) => hole.score === null)) return null;
  return round.holes.reduce((sum, hole) => sum + (hole.score ?? 0), 0);
}

function scores(facts: RoundFact[], holeCount: Round["holeCount"], below?: number) {
  const observations = facts.filter((fact) => fact.holeCount === holeCount).map((fact) => {
    const score = fullGross(fact);
    return outcome(score === null || below === undefined ? score : Number(score < below), fact.evidence, fact.provenance);
  });
  return measure(observations, below === undefined ? "gross strokes" : "proportion", "Full comparable rounds only");
}

function holeMetric(holes: HoleFact[], getValue: (hole: HoleFact) => number | null, unit: string) {
  return measure(holes.map((hole) => outcome(getValue(hole), hole.evidence, "hole-record")), unit, "Played hole records only");
}

function addRoundMetrics(ctx: AskContext, records: RoundFact[], window: string) {
  const holes = playedHoles(records);
  add(ctx, "Putts per hole", holeMetric(holes, (hole) => hole.putts, "putts per hole"), window);
  add(ctx, "Penalties per hole", holeMetric(holes, (hole) => hole.penalties, "penalty strokes per hole"), window);
  ctx.definitions.push("Putts and penalties per hole divide entered counts by holes with that field recorded.");
  if (holes.some((hole) => hole.putts === null || hole.penalties === null) || !holes.length) {
    ctx.limits.push("Missing putts and penalties are not treated as zero; these metrics use hole records only.");
  }
}

export function buildAskContext(
  questionId: AskQuestionId,
  rounds: readonly Round[],
  sessions: readonly PracticeSession[],
  focus: FocusState | null | undefined,
  now: Date | string
): AskContext {
  if (isTournamentRecording(rounds)) throw new Error("Ask Pin is unavailable during tournament recording.");
  const date = typeof now === "string" ? new Date(now) : now;
  const generatedAt = date.toISOString();
  const asOf = date.getTime();
  const eligibleRounds = rounds.filter((round) => Date.parse(round.startedAt) <= asOf
    && (round.completedAt === null || Date.parse(round.completedAt) <= asOf));
  const facts = roundFacts(eligibleRounds);
  const ctx: AskContext = {
    app: "Pin", version: 1, question: ASK_QUESTIONS[questionId], generatedAt, definitions: [], results: [], limits: []
  };

  switch (questionId) {
    case "break-80": {
      const window = "Recorded 18-hole history";
      const gross = scores(facts, 18);
      ctx.definitions.push("Gross score is total recorded strokes. Breaking 80 means fewer than 80 strokes over 18 holes.");
      add(ctx, "Average 18-hole gross score", gross, window);
      add(ctx, "Share of rounds under 80", scores(facts, 18, 80), window);
      addRoundMetrics(ctx, facts.filter((fact) => fact.holeCount === 18 && fullGross(fact) !== null), "Fully scored 18-hole rounds · hole records");
      if (gross.n < gross.eligible || gross.n === 0) ctx.limits.push("Partial and 9-hole scores cannot establish an 18-hole score.");
      ctx.limits.push("Recorded counts do not establish why a score occurred.");
      break;
    }
    case "practice-30": {
      const active = focus?.active;
      const goal = active ? evaluateGoal(active.goalId, eligibleRounds, sessions, date)
        : suggestGoals(eligibleRounds, sessions, date).suggested[0]?.goal;
      if (active) ctx.focus = { title: GOALS[active.goalId].title, target: active.target, unit: GOALS[active.goalId].unit };
      if (goal) addGoal(ctx, goal);
      else ctx.limits.push("No focus is selected and no goal has a sufficient worsening comparison; do not assign a weakness.");
      break;
    }
    case "wedges": {
      addGoal(ctx, evaluateGoal("wedge-distance", eligibleRounds, sessions, date));
      ctx.limits.push("Carry error is not total distance or on-course performance.");
      break;
    }
    case "track": {
      const window = "Completed rounds · played hole records only";
      const holes = playedHoles(facts);
      const firstPutts = holes.filter((hole) => hole.firstPuttFeet !== null || (hole.putts !== null && hole.putts > 0));
      const fraction = (recorded: boolean) => Number(recorded);
      add(ctx, "First putt distance coverage", holeMetric(firstPutts, (hole) => fraction(hole.firstPuttFeet !== null), "proportion"), window);
      add(ctx, "Putts coverage", holeMetric(holes, (hole) => fraction(hole.putts !== null), "proportion"), window);
      add(ctx, "Penalty count coverage", holeMetric(holes, (hole) => fraction(hole.penalties !== null), "proportion"), window);
      add(ctx, "Three-putt rate", holeMetric(holes, threePuttOutcome, "proportion"), window);
      ctx.definitions.push("Coverage is the share of eligible holes with the field entered. First putt distance requires a known putting opportunity. Three-putt rate divides three-putts by holes with recorded putts.");
      if (!holes.length) ctx.limits.push("No played hole records exist to establish what is missing.");
      ctx.limits.push("Missing tracking is not evidence of a weakness.");
      break;
    }
    case "season": {
      const year = date.getUTCFullYear();
      const season = facts.filter((fact) => new Date(fact.evidence.date).getUTCFullYear() === year);
      const window = `${year} year to date (UTC)`;
      ctx.definitions.push("Gross score sums strokes from fully scored rounds; 9 and 18 holes are never mixed.");
      for (const length of [9, 18] as const) {
        const gross = scores(season, length);
        add(ctx, `Average ${length}-hole gross score`, gross, window);
        if (!gross.n) ctx.limits.push(`No full ${length}-hole scores recorded this year.`);
        addRoundMetrics(ctx, season.filter((fact) => fact.holeCount === length), `${window} · ${length}-hole records`);
      }
      ctx.limits.push("Season means the current calendar year, not a competition season.");
      break;
    }
  }

  ctx.definitions = [...new Set(ctx.definitions)];
  ctx.limits = [...new Set(ctx.limits)];
  return ctx;
}

export function formatAskPrompt(ctx: AskContext): string {
  return "Use only these results. Flag missing data. No strokes gained or handicap claims. Reply in two short sentences at most. No comma lists.\n" + JSON.stringify(ctx);
}

export const CHATGPT_BASE_URL = "https://chatgpt.com/";
export const MAX_CHATGPT_URL_LENGTH = 3800;

export interface ChatGptHandoff {
  context: AskContext;
  prompt: string;
  url: string;
  prefilled: boolean;
}

export function buildChatGptUrl(prompt: string): { url: string; prefilled: boolean } {
  const candidate = `${CHATGPT_BASE_URL}?q=${encodeURIComponent(prompt)}`;
  if (candidate.length <= MAX_CHATGPT_URL_LENGTH) return { url: candidate, prefilled: true };
  return { url: CHATGPT_BASE_URL, prefilled: false };
}

export function buildChatGptHandoff(
  questionId: AskQuestionId,
  rounds: readonly Round[],
  sessions: readonly PracticeSession[],
  focus: FocusState | null | undefined,
  now: Date | string
): ChatGptHandoff {
  const context = buildAskContext(questionId, rounds, sessions, focus, now);
  const prompt = formatAskPrompt(context);
  const { url, prefilled } = buildChatGptUrl(prompt);
  return { context, prompt, url, prefilled };
}
