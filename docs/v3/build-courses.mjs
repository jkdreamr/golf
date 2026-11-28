import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const revision = process.argv[2] ?? "origin/devin/pin-v3-study";
const read = (path) => execFileSync("git", ["show", revision + ":research/v3/" + path], { cwd: root, maxBuffer: 16_000_000 });
const json = (path) => JSON.parse(read(path));
const output = new URL("../../public/course-data/v2/", import.meta.url);
await mkdir(output, { recursive: true });
const write = (name, data) => writeFile(new URL(name + ".json", output), JSON.stringify(data) + "\n");
const modelSource = read("prototypes/hole/geometry.js").toString("base64");
const { holeModel } = await import("data:text/javascript;base64," + modelSource);
const catalogBase = "prototypes/catalog/public/data/";
const { shards, timestamp } = json(catalogBase + "manifest.json");
const rows = new Map(shards.flatMap((shard) => json(catalogBase + shard + ".json")).map(([id, name, location]) => [id, { id, name, location }]));
const stanford = json("prototypes/hole/public/data/stanford.json");
const pilot = [["relation-3570691", stanford]];

for (const [asset, id] of [["us-baylands", "way-23631855"], ["us-sharp-park", "way-309007558"]]) {
  const raw = json("data/osm/" + asset + ".json");
  const boundary = raw.elements.find((item) => item.id === Number(id.split("-")[1]) && item.tags?.leisure === "golf_course");
  if (!boundary) throw new Error("Missing course boundary for " + asset);
  const { minlat, minlon, maxlat, maxlon } = boundary.bounds;
  const latitude = (minlat + maxlat) / 2, longitude = (minlon + maxlon) / 2;
  const coordinates = (geometry) => geometry.map(({ lat, lon }) => [Math.round((lon - longitude) * 1e6), Math.round((lat - latitude) * 1e6)]);
  const holes = [], surfaces = [];
  const kinds = { fairway: "fairway", green: "green", bunker: "bunker", tee: "tee", water_hazard: "water", lateral_water_hazard: "water" };
  for (const { tags, geometry } of raw.elements) {
    if (!geometry || geometry.length < 2 || !tags) continue;
    if (tags.golf === "hole") holes.push([Number(tags.ref), Number(tags.par) || null, coordinates(geometry)]);
    else if (kinds[tags.golf] && geometry.length >= 4 && geometry[0].lat === geometry.at(-1).lat && geometry[0].lon === geometry.at(-1).lon) {
      surfaces.push([kinds[tags.golf], [coordinates(geometry)]]);
    }
  }
  holes.sort(([a], [b]) => a - b);
  if (holes.length !== 18 || holes.some(([number], i) => number !== i + 1)) throw new Error("Ambiguous layout for " + asset);
  rows.set(id, { id, name: boundary.tags.name, location: rows.get(id)?.location ?? (asset === "us-sharp-park" ? "Pacifica" : "Palo Alto") });
  pilot.push([id, { holes, surfaces, latitude, timestamp: raw.osm3s.timestamp_osm_base, source: "https://www.openstreetmap.org/way/" + id.split("-")[1] }]);
}

for (const [id, source] of pilot) {
  rows.get(id).mapped = true;
  await write(id, {
    id, version: 2, source: source.source, timestamp: source.timestamp, license: "ODbL-1.0",
    holes: source.holes.map(([number]) => {
      const { par, distances, route, tee, target, surfaces, carries, neighbors, north, scale, length } = holeModel(source, number);
      return { number, par: par >= 3 && par <= 6 ? par : null, distances, route, tee, target, surfaces, carries, neighbors, north, scale, length };
    })
  });
}
await write("bay-area", { timestamp, license: "ODbL-1.0", courses: [...rows.values()].sort((a, b) => a.name.localeCompare(b.name)) });
