import type { EvidenceSample, Measure } from "./types";

export interface ThreePuttScenario extends EvidenceSample {
  strokesPer18: number | null;
  arithmetic: string[];
  assumptions: string[];
}

export function threePuttScenario(current: Measure, targetPer18: number): ThreePuttScenario {
  const { value, unit, ...sample } = current;
  const assumptions = [
    "Each three-putt avoided saves exactly one stroke.",
    "Other scoring stays the same. This is hypothetical, not a forecast or strokes gained."
  ];
  const per18 = unit === "proportion" && value !== null ? value * 18 : value;
  const unavailable = (reason: string) => ({ ...sample, strokesPer18: null, arithmetic: [reason], assumptions });
  if (!Number.isFinite(targetPer18) || targetPer18 < 0 || targetPer18 > 18) return unavailable("Enter a target between 0 and 18 three-putts per 18 holes.");
  if (unit !== "proportion" && unit !== "three-putts per 18 holes") return unavailable("Use a recorded three-putt measure.");
  if (!current.n || per18 === null || !Number.isFinite(per18) || per18 < 0 || per18 > 18) return unavailable("No usable on-course three-putt rate to compare.");
  const avoided = Math.max(0, per18 - targetPer18);
  const format = (number: number) => String(Number(number.toFixed(2)));
  const arithmetic = [
    ...(unit === "proportion" ? [`${format(per18 / 18 * 100)}% of recorded holes × 18 = ${format(per18)} three-putts per 18 holes`] : []),
    avoided > 0
      ? `${format(per18)} current − ${format(targetPer18)} target = ${format(avoided)} fewer three-putts per 18 holes`
      : "The target is not lower than the current rate; no savings assumed.",
    `${format(avoided)} fewer three-putts × 1 stroke = ${format(avoided)} strokes saved per 18 holes`
  ];
  return { ...sample, strokesPer18: avoided, arithmetic, assumptions };
}
