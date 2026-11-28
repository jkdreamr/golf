import type { HoleRecord, JournalEntry, MissDirection, PracticeAttempt, PracticeDrill, PracticeSession, Round, StatField } from "../domain/types";
import { approachTarget, buildSets, upAndDownLie, type DrillSet } from "../practice/plan";
import { readConfig, type DrillConfig } from "../practice/protocols";
import { demoDb } from "./database";
import { DEFAULT_ROUTINES } from "./templates";

const demoVersion = { key: "demo-data-version", value: 1, updatedAt: "2026-11-24T00:00:00.000Z" };

export async function seedDemo() {
  const { rounds, practiceSessions, journalEntries, settings } = demoDb;
  return demoDb.transaction("rw", [rounds, practiceSessions, journalEntries, settings], async () => {
    if ((await settings.get(demoVersion.key))?.value === demoVersion.value) return;
    await Promise.all([rounds.clear(), practiceSessions.clear(), journalEntries.clear()]);
    await Promise.all([rounds.bulkAdd(DEMO_ROUNDS), practiceSessions.bulkAdd(DEMO_PRACTICE), journalEntries.bulkAdd(DEMO_JOURNAL)]);
    await settings.put(demoVersion);
  });
}

const courses = [
  { id: "demo-course", name: "Juniper Ridge", difficulty: 0,
    pars: [4, 4, 3, 5, 4, 4, 3, 5, 4, 4, 4, 3, 5, 4, 4, 3, 5, 4],
    yards: [372, 394, 162, 505, 328, 418, 148, 526, 382, 389, 362, 180, 510, 417, 344, 155, 535, 407] },
  { id: "demo-course-pine", name: "Pine Creek", difficulty: -.035,
    pars: [4, 3, 4, 4, 5, 3, 4, 4, 5, 4, 5, 4, 3, 4, 4, 3, 4, 4],
    yards: [356, 144, 348, 391, 488, 127, 368, 309, 502, 350, 493, 366, 160, 340, 373, 146, 390, 401] },
  { id: "demo-course-willow", name: "Willow Dunes", difficulty: .045,
    pars: [5, 4, 4, 3, 4, 5, 4, 3, 4, 4, 3, 4, 4, 5, 3, 4, 4, 5],
    yards: [520, 401, 417, 176, 370, 548, 430, 162, 405, 412, 192, 381, 452, 536, 159, 385, 426, 550] }
];
type CourseLayout = typeof courses[number];
type Sample = () => number;

function seeded(seed: number): Sample {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

const noise = (sample: Sample) => (sample() + sample() + sample() + sample() - 2) * Math.sqrt(3);
const iso = (time: number) => new Date(time).toISOString();
const minutes = (time: number, offset: number) => iso(time + offset * 60_000);
const start = Date.UTC(2025, 2, 1);
const span = Date.UTC(2026, 10, 28) - start;
const progressAt = (time: number) => (time - start) / span;

function schedule(seasons: readonly (readonly number[])[], sample: Sample, hour: number) {
  return seasons.flatMap((months, season) => months.flatMap((count, month) =>
    Array.from({ length: count }, (_, slot) => {
      const day = 2 + Math.floor((slot + .24 + sample() * .52) * 25 / count);
      return Date.UTC(2025 + season, month, day, hour);
    })));
}

const missDirection = (sample: Sample): MissDirection => {
  const roll = sample();
  return roll < .405 ? "short" : roll < .62 ? "right" : roll < .79 ? "left" : roll < .95 ? "long" : "other";
};

const firstPuttField: StatField = {
  id: "viz-first-putt", label: "First putt distance", kind: "number", unit: "ft", choices: [], min: 0, max: null
};

function makeRate(feet: number, reach: number) {
  const effectiveDistance = feet / reach;
  return Math.min(.995, 1 / (1 + (effectiveDistance / 8) ** 2 * (1 - Math.exp(-Math.max(0, effectiveDistance - 1) / 3))));
}

function playHole(course: CourseLayout, i: number, form: number, progress: number, sample: Sample): HoleRecord {
  const par = course.pars[i];
  const yardage = course.yards[i];
  const typicalYards = par === 3 ? 155 : par === 4 ? 382 : 510;
  const difficulty = course.difficulty + (yardage - typicalYards) / 650;
  const fairway = par === 3 ? null : sample() < .42 + form - difficulty / 3 ? "hit" : sample() < .45 ? "left" : "right";
  const penalties = sample() < .047 - form / 3 + difficulty / 5 ? (sample() < .06 ? 2 : 1) : 0;
  const extra = sample() < .42 - form + difficulty + (penalties ? .08 : 0) ? (sample() < .19 ? 2 : 1) : 0;
  const gir = penalties === 0 && sample() < .295 + form - difficulty + (fairway === "hit" ? .105 : fairway ? -.055 : .025);
  const approachMiss = gir ? null : missDirection(sample);
  const toGreen = gir ? par - 2 - Number(par === 5 && sample() < .045) : par - 1 + extra + penalties;
  const holedFromOffGreen = !gir && sample() < .012;
  const close = sample() < (gir ? .12 : .33);
  const feet = holedFromOffGreen ? null : Math.round((gir
    ? close ? 2 + sample() * 11 : 9 + sample() ** .86 * 47
    : close ? 1 + sample() * 6 : 3 + sample() ** 1.65 * 39) * 2) / 2;
  const putts = feet === null ? 0
    : sample() < makeRate(feet, .94 + .12 * progress) ? 1
    : sample() < Math.max(.005, Math.min(.26, (feet - 6) / 180)) ? (feet > 35 && sample() < .035 ? 4 : 3) : 2;
  const girRecorded = sample() >= .018;
  return {
    number: i + 1, par, yardage, played: true, score: toGreen + putts,
    putts: sample() < .014 ? null : putts,
    fairway: sample() < .025 ? null : fairway,
    greenInRegulation: girRecorded ? gir : null,
    approachMiss: girRecorded && sample() >= .035 ? approachMiss : null,
    penalties: sample() < .018 ? null : penalties,
    customValues: { [firstPuttField.id]: sample() < .045 ? null : feet },
    note: ""
  };
}

function makeRounds(): Round[] {
  const sample = seeded(73);
  const dates = schedule([
    [0, 0, 1, 2, 3, 4, 5, 4, 4, 3, 1, 0],
    [0, 1, 2, 2, 3, 4, 5, 5, 4, 3, 2, 0]
  ], sample, 14);
  return dates.map((time, index) => {
    const progress = progressAt(time);
    const form = (progress - .5) * .12 + noise(sample) * .067;
    const courseRoll = sample();
    const course = courses[courseRoll < .57 ? 0 : courseRoll < .83 ? 1 : 2];
    const nine = sample() < .13 && index > 0 && index < dates.length - 1;
    const holeCount = nine ? 9 : 18;
    const startedAt = iso(time);
    const completedAt = minutes(time, nine ? 120 : 238);
    return {
      id: `demo-round-${index + 1}`,
      courseId: course.id, courseName: course.name + " · demo",
      teeId: course.id + "-blue", teeName: "Blue", holeCount,
      startedAt, completedAt, status: "complete",
      classification: index !== dates.length - 1 && sample() < .09 ? "competitive" : "casual",
      tournamentMode: false, templateId: "performance", templateName: "Performance", templateFields: [firstPuttField],
      holes: Array.from({ length: holeCount }, (_, i) => playHole(course, i, form, progress, sample)),
      notes: "Sample only — not a real round.", tags: ["demo"], createdAt: startedAt, updatedAt: completedAt
    };
  });
}

const bag: Record<string, [mean: number, spread: number]> = {
  Driver: [235, 14], "3W": [211, 12], "5W": [199, 10], "4i": [173, 9], "5i": [167, 8],
  "6i": [160, 7.5], "7i": [150, 8.4], "8i": [138, 6], "9i": [125, 6],
  PW: [112, 5], GW: [98, 5], SW: [84, 5], LW: [72, 5]
};
const wedgeScale: Record<string, number> = { Half: .52, "Three-quarter": .77, Full: 1 };

function practiceOutcome(
  drill: PracticeDrill, config: DrillConfig, set: DrillSet, id: string, shot: number, progress: number, form: number, sample: Sample
): Partial<PracticeAttempt> {
  switch (config.kind) {
    case "putting-ladder":
      return { made: sample() < Math.min(.99, makeRate(set.distance!, .886 + .42 * progress) + form + .035) };
    case "lag-putting": {
      const holed = sample() < makeRate(set.distance!, .94 + .12 * progress);
      const made = holed || sample() < .84 - (set.distance! - 20) * .009 + form;
      return { made, measurements: made ? { finish: holed ? "holed" : "inside" } : { direction: sample() < .62 ? "short" : "long" } };
    }
    case "up-and-down": {
      const lie = upAndDownLie(config.lies, shot);
      const made = sample() < (lie === "Bunker" ? .34 : lie === "Rough" ? .43 : .58) + progress * .12 + form;
      const strokes = made ? (sample() < .025 ? 1 : 2) : sample() < .87 ? 3 : 4;
      return { made, score: strokes, target: `${lie} · attempt ${shot + 1}`, measurements: { lie, strokes } };
    }
    case "approach-random": {
      const target = approachTarget(id, drill.id, shot, config);
      const made = sample() < .54 - (target - 80) * .0019 + progress * .1 + form;
      return { made, value: target, unit: "yd", target: `${target} yd`,
        measurements: { target, criterion: config.criterion, radius: config.criterion === "radius" ? config.radius : null, direction: made ? null : missDirection(sample) } };
    }
    case "club-gapping":
    case "wedge-matrix": {
      const club = set.club ?? "";
      const [mean, spread] = bag[club];
      const scale = set.swing ? wedgeScale[set.swing] : 1;
      const missingFullSwing = id === "wedges" && club === "SW" && set.swing === "Full";
      const carry = missingFullSwing ? null : Math.round(mean * scale + (progress - .5) * 3 + noise(sample) * spread * scale + form * 25);
      return { value: carry, unit: "yd",
        measurements: set.swing ? { club, swing: set.swing, carry } : { club, carry, total: carry === null ? null : carry + Math.round(mean / 16 + sample() * 4) } };
    }
    case "custom":
      return {};
  }
}

function makePractice(): PracticeSession[] {
  const sample = seeded(193);
  const mix = ["putting-ladder", "up-and-down", "approach-random", "putting-ladder", "club-gapping", "lag-putting", "putting-ladder", "wedge-matrix", "lag-putting"] as const;
  const dates = schedule([
    [0, 0, 2, 2, 4, 3, 4, 3, 3, 2, 2, 1],
    [1, 2, 2, 3, 4, 4, 4, 3, 3, 3, 2, 0]
  ], sample, 17);
  const entries = [
    ...dates.map((time, i) => ({ time, kind: mix[i % mix.length], id: `demo-practice-${i + 1}` })),
    { id: "carry", time: Date.UTC(2025, 4, 7, 17), kind: "club-gapping" },
    { id: "wedges", time: Date.UTC(2025, 5, 8, 17), kind: "wedge-matrix" }
  ].sort((a, b) => a.time - b.time);

  return entries.map(({ id, time, kind }) => {
    const routine = DEFAULT_ROUTINES.find(({ drills }) => drills[0].kind === kind)!;
    const routineSnapshot = id === "wedges" ? { ...routine, drills: routine.drills.map((drill) => ({
      ...drill, settings: { ...drill.settings, clubs: "PW,GW,SW", reps: 4 }
    })) } : routine;
    const progress = progressAt(time);
    const form = noise(sample) * .045;
    const startedAt = iso(time);
    const attempts: PracticeAttempt[] = [];
    for (const drill of routineSnapshot.drills) {
      const config = readConfig(drill);
      let shot = 0;
      for (const set of buildSets(drill, config)) {
        for (let rep = 0; rep < set.reps; rep++, shot++) {
          const { measurements, ...outcome } = practiceOutcome(drill, config, set, id, shot, progress, form, sample);
          attempts.push({
            id: `${id}-${attempts.length + 1}`, drillId: drill.id, createdAt: minutes(time, attempts.length * .65 + 2),
            made: null, score: null, value: set.distance ?? null, unit: set.distance ? "ft" : "", target: set.label, note: "",
            ...outcome, measurements: { set: set.key, ...measurements }
          });
        }
      }
    }
    const completedAt = minutes(time, attempts.length * .65 + 5);
    return {
      id, startedAt, completedAt, createdAt: startedAt, updatedAt: completedAt, routineId: routine.id, routineName: routine.name,
      routineSnapshot, routineSnapshotSource: "recorded", notes: "Sample practice session.", attempts
    };
  });
}

export const DEMO_ROUNDS = makeRounds();
export const DEMO_PRACTICE = makePractice();

const notes = [
  ["2025-03-16", "goal", "Fewer three-putts", "Log first-putt distance and work on pace before chasing the line."],
  ["2025-05-10", "lesson", "Ladder pace", "Start the ball over a spot six inches ahead. Let the backswing set the pace."],
  ["2025-06-04", "equipment", "New gap wedge", "Put a 50° wedge in the bag. Check its three-quarter carry before taking it out."],
  ["2025-08-22", "swing-thought", "Finish the turn", "On uphill lies, finish facing the target rather than adding speed with the hands."],
  ["2025-10-17", "lesson", "Choose a carry", "Pick the yardage to the safe part of the green, not the distance to the flag."],
  ["2026-03-11", "goal", "Cover the front", "When the flag is front, check the front-edge carry and leave room for a slight miss."],
  ["2026-06-09", "lesson", "Lighter grip", "Rehearse a soft trail hand before the first putt. Keep the routine on long putts too."],
  ["2026-08-13", "equipment", "Higher-launch five wood", "Try the five wood into longer greens. Keep the four iron for lower shots."],
  ["2026-10-03", "swing-thought", "Land it on the green", "On short chips from rough, pick a landing spot safely past the fringe."]
] as const;

export const DEMO_JOURNAL: JournalEntry[] = notes.map(([day, kind, title, body], index) => {
  const date = `${day}T18:00:00.000Z`;
  return { id: `demo-note-${index + 1}`, kind, title, body, date, createdAt: date, updatedAt: date,
    roundId: null, practiceSessionId: null, tags: ["demo"] };
});
