import type { PracticeSession, Round } from "../domain/types";
import { summarizePerformance } from "./engine";

export const missDirections = ["short", "long", "left", "right", "other"] as const;
const number = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

export function courseKey(round: Round) {
  return round.courseName.trim().toLocaleLowerCase();
}

export function teeKey(round: Round) {
  return round.teeName.trim().toLocaleLowerCase();
}

export function layoutKey(round: Round) {
  return JSON.stringify([courseKey(round), teeKey(round), round.holeCount,
    round.holes.map(({ number, par, yardage }) => [number, par, yardage])]);
}

export function playedHoles(rounds: Round[]) {
  return rounds.flatMap((round) => round.holes.filter((hole) => hole.played).map((hole) => ({ round, hole })));
}

export function approachEvidence(rounds: Round[]) {
  const eligible = playedHoles(rounds).filter(({ hole }) => hole.greenInRegulation === false ||
    (hole.greenInRegulation === null && hole.approachMiss !== null));
  const outcomes = eligible.filter(({ hole }) => hole.approachMiss !== null);
  const bins = missDirections.map((direction) => ({ direction, matches: outcomes.filter(({ hole }) => hole.approachMiss === direction) }));
  return { eligible: eligible.length, outcomes, bins };
}

export function recentApproachObservation(rounds: Round[]) {
  const recent = approachEvidence(rounds).outcomes.slice(-20);
  const ranked = missDirections.map((direction) => ({ direction, matches: recent.filter(({ hole }) => hole.approachMiss === direction) }))
    .sort((a, b) => b.matches.length - a.matches.length);
  return recent.length >= 5 && ranked[0].matches.length > ranked[1].matches.length
    ? { ...ranked[0], recent, focus: `Approach distance and direction · ${ranked[0].direction} misses` } : null;
}

export function holePatterns(rounds: Round[]) {
  const layouts = new Map<string, Round[]>();
  for (const round of rounds) {
    if (!teeKey(round) || !round.holes.length) continue;
    const key = layoutKey(round);
    const group = layouts.get(key);
    if (group) group.push(round); else layouts.set(key, [round]);
  }
  return [...layouts.entries()].filter(([, group]) => group.length > 1).map(([key, group]) => {
    const record = group.at(-1)!;
    const holes = playedHoles(group);
    const usePar = holes.some(({ hole }) => number(hole.score) && number(hole.par));
    return { key, record, roundCount: group.length, usePar, holes: record.holes.map(({ number: holeNumber }) => {
      const eligible = holes.filter(({ hole }) => hole.number === holeNumber);
      const recorded = eligible.filter(({ hole }) => number(hole.score) && (!usePar || number(hole.par)));
      const value = recorded.length ? recorded.reduce((sum, { hole }) => sum + hole.score! - (usePar ? hole.par! : 0), 0) / recorded.length : null;
      return { holeNumber, eligible: eligible.length, recorded, value };
    }) };
  }).reverse();
}

export function courseComparisons(rounds: Round[]) {
  const groups = new Map<string, Round[]>();
  for (const round of rounds) {
    if (!teeKey(round)) continue;
    const key = JSON.stringify([courseKey(round), teeKey(round), round.holeCount]);
    const group = groups.get(key);
    if (group) group.push(round); else groups.set(key, [round]);
  }
  return [...groups.entries()].map(([key, records]) => ({ key, records, summary: summarizePerformance(records) }))
    .filter(({ summary }) => summary.scoring.recorded > 0).sort((a, b) => b.records.length - a.records.length);
}

export function firstPuttResults(rounds: Round[]) {
  const distanceFields = new Map(rounds.map((round) => [round.id, round.templateFields.filter((field) => field.kind === "number" &&
    /^first[- ]putt (distance|length)$/i.test(field.label.trim()) && /^(ft|feet)$/i.test(field.unit.trim()))]));
  const groups = [3, 6, 10, 20, Infinity].map((max, index, bounds) => ({ max, min: bounds[index - 1] ?? 0, hits: 0, eligible: 0, recorded: 0, rounds: new Set<Round>() }));
  for (const { hole, round } of playedHoles(rounds)) {
    const fields = distanceFields.get(round.id)!;
    const length = fields.length === 1 ? hole.customValues[fields[0].id] : null;
    if (!number(length) || length <= 0 || hole.putts === 0) continue;
    const bucket = groups.find(({ max }) => length <= max)!;
    bucket.eligible++;
    if (!number(hole.putts) || hole.putts < 1) continue;
    bucket.recorded++;
    if (hole.putts === 1) bucket.hits++;
    bucket.rounds.add(round);
  }
  return groups;
}

export function practiceResults(sessions: PracticeSession[]) {
  const putting = new Map<number, { hits: number; recorded: number; eligible: number; sessions: Set<PracticeSession> }>();
  const distances = new Map<string, { label: string; values: number[]; eligible: number; sessions: Set<PracticeSession> }>();
  const wedges = new Map<string, { club: string; swing: string; values: number[]; eligible: number; sessions: Set<PracticeSession> }>();
  const protocols = new Map<string, { label: string; rows: Array<{ session: PracticeSession; hits: number; recorded: number; eligible: number }> }>();
  let unlabelledWedges = 0;
  for (const session of sessions) {
    if (!session.completedAt) continue;
    const drills = new Map(session.routineSnapshot?.drills.map((drill) => [drill.id, drill]));
    const byProtocol = new Map<string, { label: string; hits: number; recorded: number; eligible: number }>();
    for (const attempt of session.attempts) {
      const drill = drills.get(attempt.drillId);
      const kind = session.routineSnapshotSource === "legacy-inferred" ? undefined : drill?.kind;
      const { club, swing, carry, total } = attempt.measurements ?? {};
      if ((kind === "putting-ladder" || (!drill && attempt.drillId === "drill-putting-ladder")) && attempt.unit === "ft" && number(attempt.value) && attempt.value > 0) {
        const bucket = putting.get(attempt.value) ?? { hits: 0, recorded: 0, eligible: 0, sessions: new Set() };
        bucket.eligible++;
        if (typeof attempt.made === "boolean") {
          bucket.recorded++;
          if (attempt.made) bucket.hits++;
          bucket.sessions.add(session);
        }
        putting.set(attempt.value, bucket);
      }
      if (typeof swing === "string" && swing.trim() && attempt.unit === "yd") {
        if (typeof club !== "string" || !club.trim()) { if (number(carry)) unlabelledWedges++; }
        else {
          const key = JSON.stringify([club.trim(), swing.trim()]);
          const bucket = wedges.get(key) ?? { club: club.trim(), swing: swing.trim(), values: [], eligible: 0, sessions: new Set() };
          bucket.eligible++;
          if (number(carry)) { bucket.values.push(carry); bucket.sessions.add(session); }
          wedges.set(key, bucket);
        }
      } else if (typeof club === "string" && club.trim() && attempt.unit === "yd") {
        for (const [label, value] of [["Carry", carry], ["Total", total]] as const) {
          const key = `${club.trim()} · ${label}`;
          const bucket = distances.get(key) ?? { label: key, values: [], eligible: 0, sessions: new Set() };
          bucket.eligible++;
          if (number(value)) { bucket.values.push(value); bucket.sessions.add(session); }
          distances.set(key, bucket);
        }
      }
      if (kind && drill && kind !== "custom" && kind !== "club-gapping" && kind !== "wedge-matrix") {
        const key = JSON.stringify([drill.id, kind, drill.target, drill.unit, Object.entries(drill.settings).sort(), attempt.target]);
        const bucket = byProtocol.get(key) ?? { label: [drill.name, attempt.target].filter(Boolean).join(" · "), hits: 0, recorded: 0, eligible: 0 };
        bucket.eligible++;
        if (typeof attempt.made === "boolean") { bucket.recorded++; if (attempt.made) bucket.hits++; }
        byProtocol.set(key, bucket);
      }
    }
    for (const [key, { label, ...counts }] of byProtocol) {
      const protocol = protocols.get(key) ?? { label, rows: [] };
      protocol.rows.push({ session, ...counts });
      protocols.set(key, protocol);
    }
  }
  return { putting, distances, wedges, protocols, unlabelledWedges };
}

export function measurementRange(values: number[]) {
  if (!values.length) return null;
  const ordered = [...values].sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  return { min: ordered[0], max: ordered.at(-1)!, median: (ordered[middle] + ordered[Math.floor((ordered.length - 1) / 2)]) / 2 };
}
