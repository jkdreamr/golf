import type { PracticeRoutine } from "../../domain/types";
import type { RehearsalTarget } from "../../intelligence/scenarios";
import { compilePractice, makeDrill, withPracticeEstimate } from "../../practice/compiler";

export function makeRehearsal({ courseId, localCourseId, courseName, teeId, teeName, targets, minutes, now }: {
  courseId?: string; localCourseId?: string; courseName: string; teeId?: string; teeName?: string;
  targets: readonly RehearsalTarget[]; minutes: number; now: Date;
}): PracticeRoutine {
  const name = `${courseName} Rehearsal`;
  const generic = targets[0]?.type === "Generic";
  const drills = generic ? compilePractice({ now, minutes, facility: "range" }).drills : targets.map((target, index) => {
    const limit = Math.floor(minutes * (index + 1) / targets.length) - Math.floor(minutes * index / targets.length);
    const yards = target.yards!;
    const drill = makeDrill(`rehearsal-${target.hole}`, { kind: "approach-random", min: yards, max: yards, step: 1,
      attempts: Math.max(1, Math.min(50, Math.floor((limit - 1) * 60 / 45))), criterion: "radius", radius: 30 }, limit);
    drill.name = `Hole ${target.hole}: ${target.type}`;
    drill.settings.rehearsalHole = target.hole;
    drill.settings.rehearsalTarget = target.yards;
    drill.settings.rehearsalDetail = `${target.source}: ${target.length} yd${target.assumedTeeClub ? `; assumes ${target.assumedTeeClub} at ${target.recordedCarry} yd carry` : ""}.`;
    if (target.recordId) drill.settings.rehearsalRecord = target.recordId;
    return withPracticeEstimate(drill);
  });
  for (const drill of drills) {
    drill.settings.rehearsal = courseId ?? localCourseId ?? "generic";
    drill.settings.rehearsalGeneric = generic;
    drill.settings.rehearsalMapped = Boolean(courseId);
    if (teeId) drill.settings.rehearsalTeeId = teeId;
    if (teeName) drill.settings.rehearsalTee = teeName;
  }
  const date = now.toISOString();
  return { id: `rehearsal-${courseId ?? localCourseId ?? "unknown"}`, name, category: "Rehearsal", description: teeName ?? "", drills, isSystem: false,
    createdAt: date, updatedAt: date };
}
