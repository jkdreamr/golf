import { afterEach, expect, it } from "vitest";
import { db } from "../../data/database";
import { createRound } from "../../data/rounds";
import { catalogRecents } from "./catalog-picker";

afterEach(async () => { await db.delete(); });

it("finds catalog recents by stable ID even when their local course ID is null", async () => {
  const source = { courseName: "Baylands Golf Links", catalogCourseId: "way-23631855", holeCount: 18 as const };
  const first = await createRound({ ...source, catalogLayout: "full", teeName: "Blue" });
  const latest = await createRound({ ...source, catalogLayout: "back", teeName: "Black" });
  const sameNameOtherCourse = await createRound({ ...source, catalogCourseId: "another" });
  const tournament = await createRound({ ...source, tournamentMode: true });
  const custom = await createRound({ courseName: source.courseName, holeCount: 9 });
  expect(latest.courseId).toBeNull();
  expect(catalogRecents([tournament, latest, sameNameOtherCourse, custom, first])).toEqual([latest, sameNameOtherCourse]);
});
