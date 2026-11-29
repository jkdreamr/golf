import type { AggregateRoundFacts, DrillKind, FairwayResult, HoleRecord, PracticeSession, Round } from "../domain/types";
import { compareRecords, finiteNumber, nonnegativeNumber, type EvidenceRef } from "./types";

export const FIRST_PUTT_DISTANCE = "first-putt-distance";
export const APPROACH_DISTANCE = "approach-distance";
export const APPROACH_LIE = "approach-lie";
export const PENALTY_TYPE = "penalty-type";

export interface HoleFact {
  evidence: EvidenceRef;
  score: number | null;
  par: number | null;
  putts: number | null;
  penalties: number | null;
  fairway: FairwayResult;
  gir: boolean | null;
  firstPuttFeet: number | null;
  approachMiss: HoleRecord["approachMiss"];
  approachYards: number | null;
  approachLie: string | null;
  penaltyType: string | null;
}

interface RoundContext {
  evidence: EvidenceRef;
  courseKey: string | null;
  courseName: string;
  holeCount: Round["holeCount"];
  teeId: Round["teeId"];
  teeName: Round["teeName"];
  tournamentMode: boolean;
  classification: Round["classification"];
}

export type RoundFact = RoundContext & (
  | { provenance: "hole-record"; holes: HoleFact[] }
  | { provenance: "aggregate-round"; aggregate: AggregateRoundFacts }
);

export function roundFacts(rounds: readonly Round[]): RoundFact[] {
  return rounds.flatMap<RoundFact>((round) => {
    if (round.status !== "complete" || (!round.aggregate && !round.holes.some(({ played }) => played))) return [];
    const courseName = round.courseName.trim();
    const courseKey = round.courseId ? `id:${round.courseId}` : courseName ? `name:${courseName.toLowerCase().replace(/\s+/g, " ")}` : null;
    const evidence: EvidenceRef = { kind: "round", id: round.id, date: round.startedAt, label: courseName || "Round" };
    const context: RoundContext = {
      evidence, courseKey, courseName, holeCount: round.holeCount, teeId: round.teeId,
      teeName: round.teeName, tournamentMode: round.tournamentMode, classification: round.classification
    };
    if (round.aggregate) return [{ ...context, provenance: "aggregate-round", aggregate: round.aggregate }];
    const distanceField = round.templateFields.find(({ id }) => id === FIRST_PUTT_DISTANCE);
    const distanceInFeet = !distanceField?.unit || isFeet(distanceField.unit);
    const approachField = round.templateFields.find(({ id }) => id === APPROACH_DISTANCE);
    const approachInYards = !approachField?.unit || isYards(approachField.unit);
    return [{
      ...context,
      provenance: "hole-record",
      holes: round.holes.filter(({ played }) => played).map((hole) => ({
        evidence: { ...evidence, kind: "hole", roundId: round.id, holeNumber: hole.number, label: `${evidence.label} · Hole ${hole.number}` },
        score: finiteNumber(hole.score), par: finiteNumber(hole.par), putts: nonnegativeNumber(hole.putts),
        penalties: nonnegativeNumber(hole.penalties), fairway: hole.fairway ?? null,
        gir: typeof hole.greenInRegulation === "boolean" ? hole.greenInRegulation : null,
        firstPuttFeet: distanceInFeet ? nonnegativeNumber(hole.customValues[FIRST_PUTT_DISTANCE]) : null,
        approachMiss: hole.approachMiss ?? null,
        approachYards: approachInYards ? nonnegativeNumber(hole.customValues[APPROACH_DISTANCE]) : null,
        approachLie: textValue(hole.customValues[APPROACH_LIE]),
        penaltyType: textValue(hole.customValues[PENALTY_TYPE])
      }))
    }];
  }).sort((a, b) => compareRecords(a.evidence, b.evidence));
}

export function playedHoles(facts: readonly RoundFact[]): HoleFact[] {
  return facts.flatMap((round) => round.provenance === "hole-record" ? round.holes : []);
}

interface PracticeContext {
  evidence: EvidenceRef;
  sessionId: string;
  sessionDate: string;
  drillKind: DrillKind;
  snapshotSource: PracticeSession["routineSnapshotSource"];
}

export interface PuttingFact extends PracticeContext {
  drillKind: "putting-ladder" | "lag-putting";
  distanceFeet: number | null;
  made: boolean | null;
  leaveFeet: number | null;
}

export interface CarryFact extends PracticeContext {
  drillKind: "club-gapping" | "wedge-matrix";
  carryYards: number | null;
  totalYards: number | null;
  club: string | null;
  targetYards: number | null;
  swing: string | null;
}

export interface PracticeFacts {
  putting: PuttingFact[];
  carries: CarryFact[];
}

function isFeet(unit: string): boolean {
  return /^(ft|foot|feet)$/i.test(unit.trim());
}

function isYards(unit: string): boolean {
  return /^(yd|yards?)$/i.test(unit.trim());
}

function textValue(value: unknown): string | null {
  return typeof value === "string" ? value.trim() || null : null;
}

export function practiceFacts(sessions: readonly PracticeSession[]): PracticeFacts {
  const putting: PuttingFact[] = [];
  const carries: CarryFact[] = [];
  for (const session of sessions) {
    if (!session.routineSnapshot || session.routineSnapshotSource === "unavailable") continue;
    const drills = new Map(session.routineSnapshot.drills.map((drill) => [drill.id, drill]));
    for (const attempt of session.attempts) {
      const drill = drills.get(attempt.drillId);
      if (!drill) continue;
      const context: PracticeContext = {
        evidence: { kind: "practice-attempt", id: attempt.id, sessionId: session.id, date: attempt.createdAt, label: attempt.target || drill.name },
        sessionId: session.id, sessionDate: session.startedAt, drillKind: drill.kind, snapshotSource: session.routineSnapshotSource
      };
      const measurements = attempt.measurements;
      if (drill.kind === "putting-ladder" || drill.kind === "lag-putting") {
        const target = /^\s*(\d+(?:\.\d+)?)\s*ft(?:\s*·|\s*$)/i.exec(attempt.target);
        const feet = isFeet(attempt.unit);
        putting.push({
          ...context,
          drillKind: drill.kind,
          distanceFeet: feet ? nonnegativeNumber(measurements?.distance ?? attempt.value) ?? (target ? Number(target[1]) : null) : null,
          made: drill.kind === "putting-ladder" && typeof attempt.made === "boolean" ? attempt.made : null,
          leaveFeet: feet && drill.kind === "lag-putting" ? nonnegativeNumber(measurements?.leaveDistance ?? measurements?.leave) : null
        });
      }
      if (drill.kind === "club-gapping" || drill.kind === "wedge-matrix") {
        const yards = isYards(attempt.unit);
        carries.push({
          ...context,
          drillKind: drill.kind,
          carryYards: yards ? nonnegativeNumber(measurements?.carry ?? attempt.value) : null,
          totalYards: yards && drill.kind === "club-gapping" ? nonnegativeNumber(measurements?.total) : null,
          club: textValue(measurements?.club),
          targetYards: yards ? nonnegativeNumber(measurements?.target) : null,
          swing: textValue(measurements?.swing)
        });
      }
    }
  }
  const chronological = (a: PracticeContext, b: PracticeContext) => compareRecords(a.evidence, b.evidence);
  return { putting: putting.sort(chronological), carries: carries.sort(chronological) };
}
