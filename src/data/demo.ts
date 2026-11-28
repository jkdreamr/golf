import type { HoleRecord, PracticeSession, Round } from "../domain/types";

const holesFor = (scores: number[], pars: number[], fir: Array<boolean | null>, gir: Array<boolean | null>, putts: number[]): HoleRecord[] =>
  scores.map((score, index) => {
    const par = pars[index];
    const isPar4or5 = par === 4 || par === 5;
    return {
      number: index + 1,
      par,
      yardage: null,
      played: true,
      score,
      putts: putts[index],
      fairway: isPar4or5 && fir[index] !== null ? (fir[index] ? "hit" : "left") : null,
      greenInRegulation: gir[index],
      approachMiss: gir[index] === false ? (index % 2 === 0 ? "short" : "right") : null,
      penalties: index === 7 && score > par ? 1 : 0,
      customValues: {},
      note: ""
    };
  });

const basePars = [4, 4, 3, 5, 4, 4, 3, 5, 4, 4, 4, 3, 5, 4, 4, 3, 5, 4];
const roundsSeed = [
  { date: "2025-04-06T14:00:00.000Z", scores: [5, 4, 4, 6, 5, 5, 3, 7, 5, 5, 5, 4, 6, 4, 5, 4, 6, 5] },
  { date: "2025-04-20T14:00:00.000Z", scores: [4, 5, 3, 6, 4, 5, 4, 6, 5, 5, 4, 4, 6, 5, 4, 3, 5, 5] },
  { date: "2025-05-04T14:00:00.000Z", scores: [5, 4, 4, 5, 5, 4, 3, 6, 5, 4, 5, 3, 7, 4, 5, 4, 6, 4] },
  { date: "2025-05-18T14:00:00.000Z", scores: [4, 4, 3, 5, 5, 4, 3, 6, 4, 5, 4, 3, 6, 4, 5, 4, 5, 4] },
  { date: "2025-06-01T14:00:00.000Z", scores: [4, 5, 2, 3, 4, 6, 3, 6, 4, 4, 4, 4, 6, 5, 4, 3, 6, 4] }
];

export const DEMO_ROUNDS: Round[] = roundsSeed.map((seed, roundIndex) => {
  const id = `demo-round-${roundIndex + 1}`;
  const holes = holesFor(
    seed.scores,
    basePars,
    basePars.map((par, index) => (par === 4 || par === 5 ? (index + roundIndex) % 3 !== 0 : null)),
    basePars.map((par, index) => (seed.scores[index] <= par - 2 ? true : seed.scores[index] >= par + 2 ? false : (index + roundIndex) % 5 !== 0)),
    seed.scores.map((score, index) => Math.max(1, Math.min(3, score - basePars[index] + 2)))
  );
  return {
    id,
    courseId: "demo-course",
    courseName: "Juniper Ridge · demo",
    teeId: "demo-blue",
    teeName: "Blue",
    holeCount: 18,
    startedAt: seed.date,
    completedAt: seed.date,
    status: "complete",
    classification: "casual",
    tournamentMode: false,
    templateId: "performance",
    templateName: "Performance",
    templateFields: [],
    holes,
    notes: "Sample only — not a real round.",
    tags: ["demo"],
    createdAt: seed.date,
    updatedAt: seed.date
  };
});

export const DEMO_PRACTICE: PracticeSession[] = [
  {
    id: "demo-practice-1",
    routineId: "routine-putting-ladder",
    routineName: "Putting ladder",
    startedAt: "2025-05-21T16:00:00.000Z",
    completedAt: "2025-05-21T16:22:00.000Z",
    attempts: [
      { id: "demo-attempt-1", drillId: "drill-putting-ladder", made: true, score: null, value: 3, unit: "ft", target: "3 ft", measurements: {}, note: "", createdAt: "2025-05-21T16:04:00.000Z" },
      { id: "demo-attempt-2", drillId: "drill-putting-ladder", made: true, score: null, value: 6, unit: "ft", target: "6 ft", measurements: {}, note: "", createdAt: "2025-05-21T16:08:00.000Z" },
      { id: "demo-attempt-3", drillId: "drill-putting-ladder", made: false, score: null, value: 9, unit: "ft", target: "9 ft", measurements: {}, note: "", createdAt: "2025-05-21T16:12:00.000Z" },
      { id: "demo-attempt-4", drillId: "drill-putting-ladder", made: true, score: null, value: 12, unit: "ft", target: "12 ft", measurements: {}, note: "", createdAt: "2025-05-21T16:16:00.000Z" }
    ],
    notes: "Demo practice session.",
    createdAt: "2025-05-21T16:00:00.000Z",
    updatedAt: "2025-05-21T16:22:00.000Z"
  }
];
