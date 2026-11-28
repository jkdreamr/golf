import { DEMO_ROUNDS } from "../../data/demo";
import { DEFAULT_ROUTINES } from "../../data/templates";
import type { PracticeAttempt, PracticeRoutine, PracticeSession, Round } from "../../domain/types";

const routine = (kind: string) => DEFAULT_ROUTINES.find(({ drills }) => drills[0].kind === kind)!;
const date = (month: number, day: number) => new Date(Date.UTC(2025, month, day, 17)).toISOString();

function session(routine: PracticeRoutine, id: string, startedAt: string, inputs: Partial<PracticeAttempt>[]): PracticeSession {
  const drillId = routine.drills[0].id;
  return {
    id, startedAt, completedAt: startedAt, createdAt: startedAt, updatedAt: startedAt,
    routineId: routine.id, routineName: routine.name, routineSnapshot: routine, routineSnapshotSource: "recorded", notes: "",
    attempts: inputs.map((input, i) => ({ id: `${id}-${i}`, drillId, made: null, score: null, value: null, unit: "yd",
      target: "", measurements: {}, note: "", createdAt: startedAt, ...input }))
  };
}

export const chartSamples: PracticeSession[] = [
  ...Array.from({ length: 14 }, (_, i) => session(routine("putting-ladder"), `ladder-${i}`, date(i % 12, 3 + i % 7),
    [3, 6, 9, 12].flatMap((feet, j) => Array.from({ length: 5 }, (_, k) => ({
      made: (i * 3 + j * 7 + k * 11) % 17 < 16 - j * 4, value: feet, unit: "ft", target: `${feet} ft`
    }))))),
  session(routine("club-gapping"), "carry", date(4, 7), [["5i", 171], ["6i", 159], ["7i", 148], ["8i", 138]].flatMap(([club, baseline]) =>
    Array.from({ length: 21 }, (_, i) => ({ measurements: { club, carry: Number(baseline) + (i * 7 % 23) - 11 } })))),
  session(routine("wedge-matrix"), "wedges", date(5, 8), [["PW", 88], ["GW", 74], ["SW", 60]].flatMap(([club, baseline]) =>
    ["Half", "Three-quarter", "Full"].flatMap((swing, j) => String(club) === "SW" && j === 2 ? [] :
      Array.from({ length: 4 }, (_, i) => ({ measurements: { club, swing, carry: Number(baseline) + j * 16 + i % 3 - 1 } })))))
];

export const chartRoundSamples: Round[] = DEMO_ROUNDS.map((round, j) => ({
  ...round,
  templateFields: [...round.templateFields, { id: "viz-first-putt", label: "First putt distance", kind: "number", unit: "ft", choices: [], min: 0, max: null }],
  holes: round.holes.map((hole, i) => ({
    ...hole, customValues: { ...hole.customValues, "viz-first-putt": hole.putts === null || !hole.putts ? null : hole.putts === 1 ? 1 + (i + j) % 12 : 3 + (i * 2 + j * 4) % 41 }
  }))
}));
