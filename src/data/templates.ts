import type { PracticeRoutine, StatField, StatTemplate } from "../domain/types";
import { db } from "./database";

function field(
  id: string,
  label: string,
  kind: StatField["kind"],
  options: Partial<Omit<StatField, "id" | "label" | "kind">> = {}
): StatField {
  return {
    id,
    label,
    kind,
    unit: options.unit ?? "",
    choices: options.choices ?? [],
    min: options.min ?? null,
    max: options.max ?? null
  };
}

const timestamp = "2025-01-01T00:00:00.000Z";

export const DEFAULT_TEMPLATES: StatTemplate[] = [
  {
    id: "essential",
    name: "Essential",
    description: "The essentials, one quick hole at a time.",
    isSystem: true,
    fields: [],
    createdAt: timestamp,
    updatedAt: timestamp
  },
  {
    id: "performance",
    name: "Performance",
    description: "Add club, miss direction, and a simple quality rating.",
    isSystem: true,
    fields: [
      field("approach-club", "Approach club", "category", { choices: ["Wedge", "9i", "8i", "7i", "6i", "5i", "Hybrid", "Wood"] }),
      field("approach-quality", "Approach quality", "rating", { min: 1, max: 5 }),
      field("tee-club", "Tee club", "category", { choices: ["Driver", "Fairway wood", "Hybrid", "Iron"] })
    ],
    createdAt: timestamp,
    updatedAt: timestamp
  },
  {
    id: "competitive",
    name: "Competitive",
    description: "A more detailed, distraction-free record for event rounds.",
    isSystem: true,
    fields: [
      field("penalty-type", "Penalty type", "category", { choices: ["Water", "Out of bounds", "Unplayable", "Other"] }),
      field("bunker-save", "Bunker save", "boolean"),
      field("tee-shot-rating", "Tee shot", "rating", { min: 1, max: 5 })
    ],
    createdAt: timestamp,
    updatedAt: timestamp
  }
];

const drill = (
  id: string,
  name: string,
  kind: PracticeRoutine["drills"][number]["kind"],
  options: Partial<PracticeRoutine["drills"][number]> = {}
) => ({
  id,
  name,
  kind,
  target: options.target ?? null,
  unit: options.unit ?? "",
  notes: options.notes ?? "",
  settings: options.settings ?? {}
});

export const DEFAULT_ROUTINES: PracticeRoutine[] = [
  {
    id: "routine-putting-ladder",
    name: "Putting ladder",
    category: "Putting",
    description: "Build pace and confidence from four distances.",
    drills: [drill("drill-putting-ladder", "3 · 6 · 9 · 12 ft", "putting-ladder", { target: 3, unit: "makes per distance", settings: { distances: "3,6,9,12", reps: 5 } })],
    isSystem: true,
    createdAt: timestamp,
    updatedAt: timestamp
  },
  {
    id: "routine-lag-putting",
    name: "Lag putting",
    category: "Putting",
    description: "Leave long putts inside a comfortable circle.",
    drills: [drill("drill-lag-putting", "20 · 30 · 40 ft", "lag-putting", { target: 3, unit: "ft from the cup", settings: { distances: "20,30,40", reps: 5 } })],
    isSystem: true,
    createdAt: timestamp,
    updatedAt: timestamp
  },
  {
    id: "routine-up-and-down",
    name: "Up & down challenge",
    category: "Short game",
    description: "Chip, pitch, or bunker shot followed by one putt.",
    drills: [drill("drill-up-and-down", "Save the hole", "up-and-down", { target: 7, unit: "saves out of 10", settings: { attempts: 10 } })],
    isSystem: true,
    createdAt: timestamp,
    updatedAt: timestamp
  },
  {
    id: "routine-wedge-matrix",
    name: "Wedge distance matrix",
    category: "Wedges",
    description: "Map repeatable carries across your wedge distances.",
    drills: [drill("drill-wedge-matrix", "40 · 60 · 80 · 100 yd", "wedge-matrix", { unit: "yd", settings: { distances: "40,60,80,100", swings: "half,three-quarter,full" } })],
    isSystem: true,
    createdAt: timestamp,
    updatedAt: timestamp
  },
  {
    id: "routine-random-approach",
    name: "Random approach challenge",
    category: "Approach",
    description: "Switch targets so every shot asks for a fresh decision.",
    drills: [drill("drill-random-approach", "Random target", "approach-random", { unit: "yd", settings: { min: 80, max: 200, step: 10, attempts: 10 } })],
    isSystem: true,
    createdAt: timestamp,
    updatedAt: timestamp
  },
  {
    id: "routine-club-gapping",
    name: "Club gapping",
    category: "Bag",
    description: "Record carry and total distance for each club.",
    drills: [drill("drill-club-gapping", "Carry & total", "club-gapping", { unit: "yd", settings: { clubs: "Driver,3W,5W,4i,5i,6i,7i,8i,9i,PW,GW,SW,LW" } })],
    isSystem: true,
    createdAt: timestamp,
    updatedAt: timestamp
  }
];

export async function seedDefaults(): Promise<void> {
  await db.transaction("rw", db.templates, db.routines, async () => {
    for (const template of DEFAULT_TEMPLATES) {
      if (!(await db.templates.get(template.id))) await db.templates.add(template);
    }
    for (const routine of DEFAULT_ROUTINES) {
      if (!(await db.routines.get(routine.id))) await db.routines.add(routine);
    }
  });
}

export function makeTemplate(name: string, fields: StatField[]): StatTemplate {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    name: name.trim(),
    description: "A personal stat sheet.",
    isSystem: false,
    fields,
    createdAt: now,
    updatedAt: now
  };
}
