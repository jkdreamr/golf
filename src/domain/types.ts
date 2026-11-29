export type OptionalValue = string | number | boolean | null;

export type FairwayResult = "hit" | "left" | "right" | "short" | "long" | "other" | null;
export type MissDirection = "left" | "right" | "short" | "long" | "other" | null;

export interface RecordedShot {
  id: string;
  club: string;
  type: string;
  startYards: number | null;
  finishYards: number | null;
  startLie: string;
  finishLie: string;
  penalties: number | null;
  note: string;
}

export interface HoleRecord {
  number: number;
  par: number | null;
  yardage: number | null;
  played: boolean;
  score: number | null;
  putts: number | null;
  fairway: FairwayResult;
  greenInRegulation: boolean | null;
  approachMiss: MissDirection;
  penalties: number | null;
  customValues: Record<string, OptionalValue>;
  note: string;
  shots?: RecordedShot[];
}

export interface CourseTee {
  id: string;
  name: string;
  pars: Array<number | null>;
  yardages: Array<number | null>;
}

export interface Course {
  id: string;
  name: string;
  normalizedName: string;
  location: string;
  tees: CourseTee[];
  createdAt: string;
  updatedAt: string;
}

export type RoundClassification = "casual" | "competitive" | "tournament";
export type RoundStatus = "in-progress" | "complete" | "abandoned";
export type RoundEntryMode = "hole" | "table";
export type RecordingStyle = "pocket" | "standard" | "detailed";
export interface RecordingPlan {
  layout: "full" | "front" | "back" | "partial";
  start: number;
  cursor: number;
  limit?: number;
}

export interface AggregateRoundFacts {
  holesPlayed: number;
  strokes: number | null;
  par: number | null;
  putts: number | null;
  penalties: number | null;
  fairways?: { hits: number; recorded: number };
  greens?: { hits: number; recorded: number };
}

export type CatalogLayout = "front" | "back" | "full";

export interface Round {
  id: string;
  courseId: string | null;
  catalogCourseId?: string;
  catalogLayout?: CatalogLayout;
  courseName: string;
  teeId: string | null;
  teeName: string;
  holeCount: 9 | 18;
  startedAt: string;
  completedAt: string | null;
  status: RoundStatus;
  entryMode?: RoundEntryMode;
  recordingStyle?: RecordingStyle;
  recordingPlan?: RecordingPlan;
  classification: RoundClassification;
  tournamentMode: boolean;
  templateId: string;
  templateName: string;
  templateFields: StatField[];
  holes: HoleRecord[];
  aggregate?: AggregateRoundFacts;
  notes: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export type AggregateRound = Round & { status: "complete"; holes: []; aggregate: AggregateRoundFacts };

export type StatFieldKind = "number" | "boolean" | "category" | "rating" | "text";

export interface StatField {
  id: string;
  label: string;
  kind: StatFieldKind;
  unit: string;
  choices: string[];
  min: number | null;
  max: number | null;
}

export interface StatTemplate {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  fields: StatField[];
  createdAt: string;
  updatedAt: string;
}

export type DrillKind =
  | "putting-ladder"
  | "lag-putting"
  | "up-and-down"
  | "wedge-matrix"
  | "approach-random"
  | "club-gapping"
  | "custom";

export interface PracticeDrill {
  id: string;
  name: string;
  kind: DrillKind;
  target: number | null;
  unit: string;
  notes: string;
  settings: Record<string, OptionalValue>;
}

export interface PracticeRoutine {
  id: string;
  name: string;
  category: string;
  description: string;
  drills: PracticeDrill[];
  isSystem: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PracticeAttempt {
  id: string;
  drillId: string;
  made: boolean | null;
  score: number | null;
  value: number | null;
  unit: string;
  target: string;
  measurements: Record<string, OptionalValue>;
  note: string;
  createdAt: string;
}

export interface PracticeCursor {
  drillId: string;
  skipped: string[];
}

export interface PracticeSession {
  id: string;
  routineId: string | null;
  routineName: string;
  startedAt: string;
  completedAt: string | null;
  attempts: PracticeAttempt[];
  routineSnapshot?: PracticeRoutine | null;
  routineSnapshotSource?: "recorded" | "legacy-inferred" | "unavailable";
  focus?: string | null;
  cursor?: PracticeCursor | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type JournalKind = "round" | "practice" | "note" | "equipment" | "lesson" | "swing-thought" | "goal";

export interface JournalEntry {
  id: string;
  kind: JournalKind;
  date: string;
  title: string;
  body: string;
  roundId: string | null;
  practiceSessionId: string | null;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface Setting {
  key: string;
  value: OptionalValue;
  updatedAt: string;
}

export interface Preferences {
  key: "player";
  recentCourseIds: string[];
  favoriteRoutineIds: string[];
  filters: Record<string, OptionalValue>;
}

export interface RoundStartInput {
  courseName: string;
  catalogCourseId?: string;
  catalogLayout?: CatalogLayout;
  entryMode?: RoundEntryMode;
  recordingStyle?: RecordingStyle;
  recordingPlan?: RecordingPlan;
  startedAt?: string;
  location?: string;
  teeName?: string;
  holeCount: 9 | 18;
  pars?: Array<number | null | undefined>;
  yardages?: Array<number | null | undefined>;
  classification?: RoundClassification;
  tournamentMode?: boolean;
  templateId?: string;
  templateName?: string;
  templateFields?: StatField[];
}

export interface CourseHoleNote {
  id: string;
  courseId: string;
  hole: number;
  text: string;
}

export interface SyncChangeRecord {
  id: string;
  table: string;
  recordId: string;
  op: "upsert" | "delete";
  updatedAt: string;
  syncedAt: string | null;
}

export interface BackupPayload {
  format: "pin-local-backup";
  version: 2;
  exportedAt: string;
  data: {
    rounds: Round[];
    aggregateRounds: AggregateRound[];
    courses: Course[];
    templates: StatTemplate[];
    routines: PracticeRoutine[];
    practiceSessions: PracticeSession[];
    journalEntries: JournalEntry[];
    settings: Setting[];
    preferences: Preferences[];
    courseHoleNotes?: CourseHoleNote[];
    [extraTable: string]: unknown[] | undefined;
  };
}
