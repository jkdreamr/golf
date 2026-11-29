/// <reference types="vite/client" />
import { describe, expect, it, vi } from "vitest";
import { catalogLayouts, getCatalogIndex, getRegionalCatalog, getVerifiedScorecard, searchCourses, type CatalogCourse } from "./course-catalog";
import manifest from "../../public/course-data/v4/manifest.json";

const assets = import.meta.glob("../../public/course-data/v4/catalog/*/*.json", { import: "default", eager: true }) as
  Record<string, { courses?: CatalogCourse[]; scorecards?: Record<string, { source: string }> }>;
const regional = (state: string) => assets[`../../public/course-data/v4/catalog/${manifest.timestamp}/${state}.json`]?.courses ?? [];
const sample = {
  AK: ["Chena Bend", "Anchorage Golf Course"],
  AZ: ["Papago Golf Club", "Arizona National"],
  CA: ["Baylands Golf Links", "Stanford University", "Sharp Park", "Golden Gate Park", "Lincoln Park", "Presidio Golf Course",
    "Pebble Beach", "Torrey Pines North", "Torrey Pines South", "Bing Maloney", "Blackberry Farm", "Buchanan Fields", "Mariners Point"],
  CO: ["Fossil Trace", "Antler Creek"],
  DC: ["East Potomac Red", "East Potomac White", "East Potomac Blue", "Langston"],
  FL: ["TPC Sawgrass", "Bay Hill Golf Club"],
  GA: ["Augusta National", "Cherokee Run"],
  HI: ["Ala Wai", "Pali Golf Course", "Moanalua"],
  IL: ["Jackson Park Golf Course", "Harborside"],
  KS: ["Prairie Dunes"],
  MI: ["Chemung Hills", "The Old Course at Sugar Loaf"],
  MO: ["Swope Memorial"],
  NC: ["Pinehurst No 2"],
  NE: ["Sand Hills Golf Club"],
  NM: ["Los Alamos"],
  NY: ["Van Cortlandt", "Bethpage Black", "Shinnecock Hills"],
  OH: ["Mills Creek"],
  PA: ["Oakmont Country Club"],
  SC: ["Kiawah Island Golf Resort The Ocean Course"],
  TX: ["Landa Park", "Gus Wortham", "Cedar Crest"],
  WA: ["Chambers Bay", "Jefferson Park Golf Course", "Jefferson Park Par 3"],
  WI: ["Whistling Straits", "Dretzka Park"],
};
const cases = Object.entries(sample).flatMap(([state, queries]) => queries.map((query) => [state, query]));

describe("Static course snapshot", () => {
  it.each(cases)("finds %s / %s by name and region", (state, query) => {
    const region = manifest.regions.find(({ id }) => id === state)!;
    expect(searchCourses(regional(state), `${query} ${region.name}`, [region]).length).toBeGreaterThan(0);
  });

  it("keeps exact course identities, distinct layouts, and independent coverage tiers", () => {
    const courses = manifest.regions.flatMap(({ id }) => regional(id));
    expect(new Set(courses.map(({ id }) => id)).size).toBe(courses.length);
    expect(courses).toHaveLength(manifest.regions.reduce((total, region) => total + region.courses, 0));
    expect(searchCourses(regional("CA"), "stanford university")).toHaveLength(1);
    expect(searchCourses(regional("CA"), "torrey pines").map(({ name }) => name)).toEqual(["Torrey Pines North Course", "Torrey Pines South Course"]);
    expect(searchCourses(courses, "kapalua")).toEqual([]);
    expect(searchCourses(courses, "pineway")).toEqual([]);
    const local = courses.find(({ id }) => id === "way-30903221")!;
    expect(local).toMatchObject({ verified: true, mapped: true, holeCount: 9 });
    expect(catalogLayouts(local.holeCount)).toEqual([["front", "9 holes"]]);
    expect(catalogLayouts(18).map(([layout]) => layout)).toEqual(["front", "back", "full"]);
    expect(catalogLayouts().map(([layout]) => layout)).toEqual(["front", "full"]);
  });

  it("loads only the chosen region and then its cards, keeping mapped data out of tee yardages", async () => {
    const fetch = vi.fn(async (path: string) => new Response(JSON.stringify(
      path.endsWith("manifest.json") ? manifest : assets["../../public" + path],
    )));
    vi.stubGlobal("fetch", fetch);
    try {
      const index = await getCatalogIndex();
      expect(fetch).toHaveBeenCalledTimes(1);
      const rows = await getRegionalCatalog(index, index.regions.find(({ id }) => id === "CA")!);
      const course = rows.find(({ id }) => id === "way-23631855")!;
      const card = await getVerifiedScorecard(course);
      expect(card?.tees.find(({ name }) => name === "Black")).toMatchObject({
        yardages: expect.arrayContaining([496, 389]),
        ratings: [{ audience: "", rating: 72.4, slope: 127 }],
      });
      expect(card?.tees.find(({ name }) => name === "Black")?.yardages.slice(0, 2)).toEqual([496, 389]);
      expect(await getVerifiedScorecard(rows.find(({ id }) => id === "relation-3570691")!)).toBeUndefined();
      expect(fetch.mock.calls.map(([path]) => path.split("/").at(-1))).toEqual(["manifest.json", "CA.json", "CA-scorecards.json"]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
