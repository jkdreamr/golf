import { describe, expect, it } from "vitest";
import { DEMO_ROUNDS } from "../../data/demo";
import { passportCourses } from "./passport";

describe("Course Passport", () => {
  it("counts completed rounds by explicit course identity before names", () => {
    const base = { ...DEMO_ROUNDS[0], courseId: null, status: "complete" as const };
    const rounds = [
      { ...base, catalogCourseId: "course-a", courseName: "Pines" },
      { ...base, catalogCourseId: "course-a", courseName: "Pines Golf Club" },
      { ...base, catalogCourseId: "course-b", courseName: "Pines" },
      { ...base, catalogCourseId: "course-a", status: "in-progress" as const }
    ];
    expect(passportCourses(rounds)).toEqual([{ name: "Pines", visits: 2 }, { name: "Pines", visits: 1 }]);
  });

  it("keeps abandoned rounds, draft tournament rounds and unlabelled courses out", () => {
    const base = { ...DEMO_ROUNDS[0], catalogCourseId: undefined, courseId: null, status: "complete" as const };
    expect(passportCourses([
      { ...base, courseName: "  Pines" },
      { ...base, courseName: "pines" },
      { ...base, courseName: "Draft", status: "in-progress", tournamentMode: true },
      { ...base, courseName: "Abandoned", status: "abandoned" },
      { ...base, courseName: " " }
    ])).toEqual([{ name: "Pines", visits: 2 }]);
  });

  it("counts visits only within the selected Golf Year", () => {
    const base = { ...DEMO_ROUNDS[0], catalogCourseId: undefined, courseId: null, status: "complete" as const };
    const rounds = [
      { ...base, startedAt: "2025-12-31", courseName: "Pines" },
      { ...base, startedAt: "2026-01-01", courseName: "Creek" },
      { ...base, startedAt: "2026-01-02", courseName: "Pines" }
    ];
    expect(passportCourses(rounds, 2025)).toEqual([{ name: "Pines", visits: 1 }]);
    expect(passportCourses(rounds, 2024)).toEqual([]);
  });
});
