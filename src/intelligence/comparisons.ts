import type { PracticeSession, Round } from "../domain/types";
import { puttingProfiles, type PuttingBucket } from "./putting";
import type { EvidenceRef } from "./types";

export interface PuttingComparison {
  comparable: boolean;
  reason: string;
  course: PuttingBucket;
  practice: PuttingBucket;
  delta: number | null;
  n: number;
  eligible: number;
  evidence: EvidenceRef[];
}

export function comparePracticeToCourse(rounds: readonly Round[], sessions: readonly PracticeSession[]): PuttingComparison[] {
  const { course, practice } = puttingProfiles(rounds, sessions);
  return course.buckets.map((onCourse, index) => {
    const inPractice = practice.buckets[index];
    const comparable = onCourse.value !== null && inPractice.value !== null;
    const reason = course.eligible === 0 ? "First-putt distance isn't recorded on the course yet"
      : onCourse.value === null ? "No on-course first-putt outcomes in this distance range"
      : inPractice.value === null ? "No practice makes or misses in this distance range"
      : "Same distance range; practice and on-course conditions may differ";
    return {
      comparable, reason, course: onCourse, practice: inPractice,
      delta: onCourse.value !== null && inPractice.value !== null ? inPractice.value - onCourse.value : null,
      n: onCourse.n + inPractice.n, eligible: onCourse.eligible + inPractice.eligible,
      evidence: [...onCourse.evidence, ...inPractice.evidence]
    };
  });
}
