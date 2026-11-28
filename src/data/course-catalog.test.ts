import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createBackup, parseBackup, restoreBackup } from "./backup";
import { courseData, getCatalog, getCoursePack, removeCoursePack, saveCoursePack, scorecardPars, searchCourses } from "./course-catalog";
import { getCourseNote, saveCourseNote } from "./course-notes";
import { db } from "./database";
import { createRound } from "./rounds";
import { ai } from "../intelligence/ai";
import pilot from "../../public/course-data/v4/relation-3570691.json";

const courseId = pilot.id;
beforeEach(async () => { await Promise.all([db.open(), courseData.open()]); });
afterEach(async () => {
  vi.unstubAllGlobals();
  await Promise.all([db.delete(), courseData.delete()]);
});

describe("Bay Area course catalog", () => {
  it("searches names and locations locally with accent and case folding", () => {
    const list = [{ id: courseId, name: "Stanford Golf", location: "Palo Alto", mapped: true }, { id: "other", name: "Moffett Field", location: "Bay Area" }];
    expect(searchCourses(list, "gólf PALO")).toEqual([list[0]]);
    expect(searchCourses(list, " ")).toEqual([list[0]]);
    expect(searchCourses(list, "Pebble Beach")).toEqual([]);
  });

  it("saves attributed render data in a separate pack database and falls back to the source after removal", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(pilot))).mockResolvedValueOnce(new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", fetch);
    const saved = await getCoursePack(courseId);
    expect(saved.bytes).toBeGreaterThan(50_000);
    expect(saved.pack.holes).toHaveLength(18);
    const first = saved.pack.holes[0]!;
    expect(first.route).toMatch(/^M[\d.]+ [\d.]+L/);
    expect(first.surfaces.some(({ type }) => type === "green")).toBe(true);
    expect(first.surfaces.map(({ type }) => type)).toEqual(expect.arrayContaining(["course", "wood", "tree", "cartpath"]));
    expect(first.distances).toEqual([...first.distances].sort((a, b) => (a ?? 0) - (b ?? 0)));
    expect(first.distances[1]).toBeGreaterThan(100);
    await saveCoursePack(saved);
    expect(courseData.name).not.toBe(db.name);
    expect(await getCoursePack(courseId)).toEqual(saved);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(await createBackup())).not.toContain(courseId);
    await removeCoursePack(courseId);
    await expect(getCoursePack(courseId)).rejects.toThrow("Course data unavailable");
  });

  it("reports unsuccessful catalog fetches", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 404 })));
    await expect(getCatalog()).rejects.toThrow("Course data unavailable");
  });

  it.each([1, 2, 3])("refreshes a v%i pinned pack in place", async (version) => {
    const bytes = new TextEncoder().encode(JSON.stringify(pilot)).length;
    await courseData.table("packs").put({ id: courseId, pack: { ...pilot, version }, bytes: 100 });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(pilot))));
    await expect(getCoursePack(courseId)).resolves.toMatchObject({ bytes, pack: { version: 4 } });
    await expect(courseData.packs.get(courseId)).resolves.toMatchObject({ bytes, pack: { version: 4 } });
  });

  it("freezes selected pars without inferring a tee or yardages from a player's saved card", async () => {
    await createRound({ courseName: "Stanford", holeCount: 9, pars: [3, 4], yardages: [200, 420] });
    const pars = scorecardPars(undefined, 9);
    pars[0] = 5;
    const round = await createRound({ courseName: "Stanford", catalogCourseId: courseId, holeCount: 9, pars });
    expect(round).toMatchObject({ catalogCourseId: courseId, teeName: "", teeId: null, holeCount: 9 });
    expect(round.holes.slice(0, 2)).toMatchObject([{ par: 5, yardage: null }, { par: null, yardage: null }]);
    expect(await db.courses.count()).toBe(1);
    pars[0] = 4;
    expect((await db.rounds.get(round.id))?.holes[0]?.par).toBe(5);
  });

  it("restores private notes by course and hole and removes blank notes", async () => {
    await saveCourseNote(courseId, 2, "  Aim left  ");
    expect(await getCourseNote(courseId, 1)).toBeUndefined();
    expect(await getCourseNote("another", 2)).toBeUndefined();
    const backup = await createBackup();
    expect(backup.data.courseHoleNotes).toMatchObject([{ courseId, hole: 2, text: "Aim left" }]);
    await saveCourseNote(courseId, 2, " ");
    expect(await getCourseNote(courseId, 2)).toBeUndefined();
    await restoreBackup(backup);
    expect((await getCourseNote(courseId, 2))?.text).toBe("Aim left");
    await expect(saveCourseNote(courseId, 19, "Invalid")).rejects.toThrow("Invalid hole");
    expect(() => parseBackup({ ...backup, data: { ...backup.data, courseHoleNotes: [{ id: "wrong" }] } })).toThrow("valid courseHoleNotes");
  });

  it("offers a deterministic course brief and suppresses it during tournament recording", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    expect((await ai.courseBrief(courseId)).state).toBe("empty");
    await saveCourseNote(courseId, 7, "Aim left");
    const round = await createRound({ courseName: "Stanford", catalogCourseId: courseId, holeCount: 9 });
    await db.rounds.update(round.id, { status: "complete" });
    const brief = { state: "off", source: "local", value: ["Hole 7: Aim left", "1 completed round here."] };
    expect(await ai.courseBrief(courseId)).toEqual(brief);
    expect(await ai.courseBrief(courseId)).toEqual(brief);
    await createRound({ courseName: "Tournament", holeCount: 9, classification: "tournament", tournamentMode: true });
    expect(await ai.courseBrief(courseId)).toEqual({ state: "tournament", source: "local", value: null });
    expect(fetch).not.toHaveBeenCalled();
  });
});
