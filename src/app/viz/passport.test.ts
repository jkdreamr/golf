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
});
