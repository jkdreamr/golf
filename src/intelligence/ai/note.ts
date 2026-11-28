import { db } from "../../data/database";
import { applyHoleChanges } from "../../data/rounds";
import { hidesUnfinishedTournamentStats } from "../../domain/round-privacy";
import type { FairwayResult, HoleRecord, JournalKind, MissDirection } from "../../domain/types";
import { matches, nullable, object, type Schema } from "./schema";

export const directions = ["left", "right", "short", "long", "other"] as const;
export const fairways = ["hit", ...directions] as const;
export const noteKinds = ["note", "lesson", "equipment", "swing-thought", "goal"] as const satisfies readonly JournalKind[];
export type NoteKind = typeof noteKinds[number];
export interface HoleDraft {
  hole: number;
  score: number | null;
  putts: number | null;
  penalties: number | null;
  fairway: FairwayResult;
  greenInRegulation: boolean | null;
  approachMiss: MissDirection;
}
export interface NoteDraft {
  holes: HoleDraft[];
  journal: { kind: NoteKind; title: string; body: string } | null;
}
export type NotePrediction = { holes: HoleDraft[]; journalKind: NoteKind };

const string: Schema = { type: "string" };
const integer: Schema = { type: "integer" };
const holeSchema = object({
  hole: integer, score: nullable(integer), putts: nullable(integer), penalties: nullable(integer),
  fairway: nullable({ type: "string", enum: fairways }), greenInRegulation: nullable({ type: "boolean" }),
  approachMiss: nullable({ type: "string", enum: directions })
});
export const noteSchema = object({ holes: { type: "array", items: holeSchema }, journalKind: { type: "string", enum: noteKinds } });
export const maxNoteLength = 2000;
export const emptyHole = (hole: number): HoleDraft => ({
  hole, score: null, putts: null, penalties: null, fairway: null, greenInRegulation: null, approachMiss: null
});
const validInt = (value: number | null, minimum: number, maximum: number) => value === null || Number.isInteger(value) && value >= minimum && value <= maximum;
export function validateHoles(holes: HoleDraft[]) {
  return holes.length <= 18 && new Set(holes.map(({ hole }) => hole)).size === holes.length
    && holes.every((value) => matches(holeSchema, value) && value.hole >= 1 && value.hole <= 18
      && validInt(value.score, 1, 99) && validInt(value.putts, 0, 99) && validInt(value.penalties, 0, 99)
      && !(value.greenInRegulation === true && value.approachMiss !== null));
}

const numberWord: Record<string, number> = { zero: 0, no: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, a: 1 };
const countPattern = "(?:[0-9]{1,2}|" + Object.keys(numberWord).join("|") + ")";
const count = (token: string | undefined) => token === undefined ? null : Object.hasOwn(numberWord, token) ? numberWord[token] : Number(token);
const holePattern = new RegExp("\\bhole\\s+(?<hole>" + countPattern + ")\\b", "gi");
const noteCounts = new RegExp("\\b" + countPattern + "\\b", "gi");

function noteSections(text: string) {
  const lower = text.toLowerCase();
  const markers = [...lower.matchAll(holePattern)];
  return markers.map((marker, index) => ({
    hole: count(marker.groups?.hole),
    clause: lower.slice(marker.index + marker[0].length, markers[index + 1]?.index)
  }));
}

export function matchesNoteStats(holes: HoleDraft[], text: string) {
  const sections = noteSections(text);
  return holes.every(({ hole, score, putts, penalties }) => sections.some(({ hole: recorded, clause }) => {
    if (recorded !== hole) return false;
    const numbers = new Set([...clause.matchAll(noteCounts)].map(([token]) => count(token)));
    return [score, putts, penalties].every((value) => value === null || numbers.has(value));
  }));
}

export function localNote(text: string): NotePrediction {
  const seen = new Set<number>();
  const holes = noteSections(text).flatMap(({ hole, clause }) => {
    if (!hole || hole > 18 || seen.has(hole)) return [];
    seen.add(hole);
    const score = count(new RegExp("\\b(?:score(?:d)?|made|strokes:?)\\s+(" + countPattern + ")\\b(?!\\s*(?:putts?|penalt(?:y|ies)))|\\b(" + countPattern + ")\\s+strokes?\\b").exec(clause)?.slice(1).find(Boolean));
    const putts = count(new RegExp("\\b(" + countPattern + ")\\s*[- ]?putts?\\b|\\bputts?[: ]+(" + countPattern + ")\\b").exec(clause)?.slice(1).find(Boolean));
    const penalties = count(new RegExp("\\b(" + countPattern + ")\\s*[- ]?penalt(?:y|ies)\\b|\\bpenalt(?:y|ies)[: ]+(" + countPattern + ")\\b").exec(clause)?.slice(1).find(Boolean));
    const greenInRegulation = /\b(?:missed\s+(?:the\s+)?green|no\s+gir|gir\s*[:=]?\s*(?:no|false))\b/.test(clause) ? false
      : /\b(?:green\s+in\s+regulation|gir(?:\s*[:=]?\s*(?:yes|true))?)\b/.test(clause) ? true : null;
    const fairway = /\b(?:fairway|tee shot)\s+(left|right|long|short|other)\b/.exec(clause)?.[1] as MissDirection | undefined;
    const approach = /\bapproach\s+(?:missed\s+|finished\s+)?(left|right|long|short|other)\b/.exec(clause)?.[1] as MissDirection | undefined;
    const draft = { hole, score: score === 0 ? null : score, putts, penalties, greenInRegulation,
      fairway: fairway ?? (/\bhit\s+(?:the\s+)?fairway\b/.test(clause) ? "hit" as const : null),
      approachMiss: greenInRegulation === true ? null : approach ?? null };
    return hasHoleStats(draft) ? [draft] : [];
  });
  return { holes, journalKind: "note" };
}

export function hasHoleStats({ hole: _, ...stats }: HoleDraft) {
  return Object.values(stats).some((value) => value !== null);
}
export function makeNoteDraft(model: NotePrediction, original: string): NoteDraft {
  return {
    holes: model.holes.filter(hasHoleStats),
    journal: { kind: model.journalKind, title: "Quick note", body: original }
  };
}

export function golfTermsOnly(text: string) {
  const allow = new Set([
    ...Object.keys(numberWord), "i", "and", "the", "on", "at", "in", "with", "for", "hole", "score", "scored", "made", "strokes", "stroke",
    "putt", "putts", "putted", "penalty", "penalties", "fairway", "fairways", "hit", "miss", "missed", "green", "greens", "regulation", "gir",
    "left", "right", "short", "long", "other", "approach", "yes", "true", "false", "lesson", "equipment", "goal", "swing", "thought", "note",
    "notes", "round", "rounds", "practice", "session", "sessions", "this", "last", "week", "month", "year", "today", "yesterday", "since",
    "before", "after", "from", "between", "to", "putting", "wedge", "driver", "chipping", "par", "birdie", "bogey", "eagle", "nine",
    "lost", "ball", "balls", "hazard", "bunker", "off", "tee", "finished"
  ]);
  // Keep numeric hole-stat syntax. Drop strings that could be identifiers, such as dates,
  // phone numbers, account numbers, handles, URLs, and words outside the golf vocabulary.
  return text.toLowerCase().replace(/\b(?:https?:\/\/\S+|\S+@\S+|\+?\d[\d./() -]{3,}\d)\b/g, " ")
    .replace(/[\p{L}\p{N}]+/gu, (token) => allow.has(token) || /^(?:[0-9]|[1-9][0-9])$/.test(token) ? token : " ")
    .replace(/[^a-z0-9.,;:\n -]/g, " ").replace(/[ \t]+/g, " ").trim();
}

export interface ApplyNoteInput { id: string; roundId: string | null; draft: NoteDraft }

export async function applyNoteDraft({ id, roundId, draft }: ApplyNoteInput) {
  if (!validateHoles(draft.holes)) throw new Error("Check the hole numbers and stat values.");
  if (draft.journal && (!matches(object({ kind: { type: "string", enum: noteKinds }, title: string, body: string }), draft.journal)
    || !draft.journal.body.trim() || draft.journal.body.length > maxNoteLength || draft.journal.title.length > 120)) {
    throw new Error("Check the journal title and note.");
  }
  const holesToApply = draft.holes.filter(hasHoleStats);
  if (holesToApply.length && !roundId) throw new Error("Choose an open round for the hole stats or remove the hole rows.");
  if (!holesToApply.length && !draft.journal) throw new Error("Add a note or a hole stat before saving.");
  return db.transaction("rw", db.rounds, db.journalEntries, async () => {
    if ((await db.rounds.where("status").equals("in-progress").toArray()).some(hidesUnfinishedTournamentStats)) {
      throw new Error("Quick note pauses during tournament recording.");
    }
    if (draft.journal && await db.journalEntries.get(id)) return;
    const now = new Date().toISOString();
    if (roundId && (holesToApply.length || draft.journal)) {
      const round = await db.rounds.get(roundId);
      if (!round || round.status !== "in-progress") throw new Error("This round is no longer open. Review the draft before saving.");
      const changes = new Map<number, HoleRecord>();
      for (const { hole, ...stats } of holesToApply) {
        const existing = round.holes.find(({ number }) => number === hole);
        if (!existing) throw new Error(`Hole ${hole} is outside this round.`);
        const patch = Object.fromEntries(Object.entries(stats).filter(([, value]) => value !== null)) as Partial<HoleRecord>;
        for (const key of Object.keys(patch) as Array<keyof HoleRecord>) {
          if (existing[key] !== null && existing[key] !== patch[key]) {
            throw new Error(`Hole ${hole} already has a different value. Remove that draft field and edit the original scorecard if needed.`);
          }
        }
        if ((patch.greenInRegulation === true && existing.approachMiss !== null)
          || (existing.greenInRegulation === true && patch.approachMiss !== undefined)) {
          throw new Error(`Hole ${hole} has a green result that conflicts with the draft.`);
        }
        changes.set(hole, applyHoleChanges(existing, patch));
      }
      if (changes.size) await db.rounds.update(roundId, { updatedAt: now, holes: round.holes.map((hole) => changes.get(hole.number) ?? hole) });
    }
    if (draft.journal) await db.journalEntries.add({
      id, kind: draft.journal.kind, title: draft.journal.title.trim() || "Quick note", body: draft.journal.body.trim(),
      roundId, practiceSessionId: null, tags: [], date: now, createdAt: now, updatedAt: now
    });
  });
}
