import { expect, it } from "vitest";
import { DEMO_ROUNDS } from "../../data/demo";
import stanford from "../../../public/course-data/v4/relation-3570691.json";
import baylands from "../../../public/course-data/v4/way-23631855.json";
import sharpPark from "../../../public/course-data/v4/way-309007558.json";
import type { HoleMap } from "../../data/course-catalog";
import { fitHole, moveCamera } from "./hole-map";
import { holeScores } from "./yardage-book";

it("frames each pilot hole on landscape and portrait maps", () => {
  for (const hole of [stanford, baylands, sharpPark].flatMap(({ holes }) => holes) as unknown as HoleMap[]) {
    const desktop = fitHole(hole, 800, 600);
    const mobile = fitHole(hole, 390, 844);
    expect(hole.tee[0]).toBe(hole.target[0]);
    expect(hole.tee[1]).toBeGreaterThan(hole.target[1]);
    expect(desktop.fit).toBeGreaterThan(.5);
    expect(mobile.fit).toBeGreaterThan(.5);
    const y = (point: [number, number]) => (point[1] - mobile.y) * mobile.fit + mobile.screenY;
    expect(y(hole.target)).toBeGreaterThan(65);
    expect(y(hole.tee)).toBeLessThan(740);
  }
});

it("zooms about a pinch midpoint, pans, and resets at the zoom limits", () => {
  const origin = { x: 0, y: 0, zoom: 1 };
  const zoomed = moveCamera(origin, 2, { x: 20, y: 0 }, { x: 40, y: 30 }, 390, 420);
  expect(zoomed).toEqual({ zoom: 2, x: 0, y: 30 });
  expect(moveCamera(zoomed, 1, { x: 0, y: 0 }, { x: 800, y: -800 }, 390, 420)).toEqual({ zoom: 2, x: 195, y: -210 });
  expect(moveCamera(zoomed, .1, origin, origin, 390, 420)).toEqual(origin);
  expect(moveCamera(zoomed, 10, origin, origin, 390, 420).zoom).toBe(4);
});

it("only includes completed scored visits on the selected course and hole", () => {
  const base = DEMO_ROUNDS[0];
  const course = { id: "mapped", name: "A course", location: "" };
  const score = { ...base, catalogCourseId: course.id, holes: [{ ...base.holes[0], number: 7, score: 4, played: true }] };
  expect(holeScores([
    score,
    { ...score, catalogCourseId: undefined, courseName: "A COURSE ", holes: [{ ...score.holes[0], score: 5 }] },
    { ...score, status: "in-progress", tournamentMode: true },
    { ...score, catalogCourseId: "different", courseName: course.name },
    { ...score, holes: [{ ...score.holes[0], played: false }] }
  ], course, 7)).toEqual([4, 5]);
  expect(holeScores([score], course, 1)).toEqual([]);
});
