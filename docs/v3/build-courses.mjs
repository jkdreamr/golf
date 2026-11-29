import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const revision = process.argv[2] ?? "origin/devin/pin-v3-study";
const read = (path) => execFileSync("git", ["show", revision + ":research/v3/" + path], { cwd: root, maxBuffer: 16_000_000 });
const json = (path) => JSON.parse(read(path));
const version = 4;
const output = new URL(`../../public/course-data/v${version}/`, import.meta.url);
await mkdir(output, { recursive: true });
const write = (name, data) => writeFile(new URL(name + ".json", output), JSON.stringify(data) + "\n");
const modelSource = read("prototypes/hole/geometry.js").toString("base64");
const { holeModel } = await import("data:text/javascript;base64," + modelSource);
const catalogBase = "prototypes/catalog/public/data/";
const { shards, timestamp } = json(catalogBase + "manifest.json");
const rows = new Map(shards.flatMap((shard) => json(catalogBase + shard + ".json")).map(([id, name, location]) => [id, { id, name, location }]));
const stanford = json("prototypes/hole/public/data/stanford.json");
const context = JSON.parse(await readFile(new URL("./pilot-context.json", import.meta.url), "utf8"));
stanford.longitude = -122.184;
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
  pilot.push([id, { holes, surfaces, latitude, longitude, timestamp: raw.osm3s.timestamp_osm_base, source: "https://www.openstreetmap.org/way/" + id.split("-")[1] }]);
}

function contextSurfaces(features, source, line, model) {
  const radians = source.latitude * Math.PI / 180;
  const metres = Math.PI * 6_371_008.8 / 180;
  const lng = Math.cos(radians);
  const [x0, y0] = line[0];
  const [x1, y1] = line.at(-1);
  const dx = (x1 - x0) * lng, dy = y1 - y0;
  const span = Math.hypot(dx, dy);
  const scale = model.scale / (50 * .9144);
  const position = ([lon, lat]) => {
    const x = ((lon - source.longitude) * 1e6 - x0) * lng, y = (lat - source.latitude) * 1e6 - y0;
    const screenX = model.tee[0] + (x * dy - y * dx) / span * scale * metres / 1e6;
    const screenY = model.tee[1] - (x * dx + y * dy) / span * scale * metres / 1e6;
    return [Math.round(screenX * 10) / 10, Math.round(screenY * 10) / 10];
  };
  return features.flatMap(([type, geometry]) => {
    const parts = geometry.map((part) => part.map(position));
    if (type === "tree") {
      const d = parts.flat().filter(([x, y]) => x >= -30 && x <= 510 && y >= -70 && y <= 600)
        .map(([x, y]) => `M${x} ${y}h0`).join("");
      return d ? [{ type, d }] : [];
    }
    const points = parts.flat();
    if (type !== "course" && (
      points.every(([x]) => x < -30) || points.every(([x]) => x > 510) ||
      points.every(([, y]) => y < -70) || points.every(([, y]) => y > 600)
    )) return [];
    const closed = !["cartpath", "tree_row"].includes(type);
    return [{ type, d: parts.map((part) => "M" + part.map((point) => point.join(" ")).join("L") + (closed ? "Z" : "")).join("") }];
  });
}

for (const [id, source] of pilot) {
  rows.get(id).mapped = true;
  const extra = context[id.split("-")[1]];
  await write(id, {
    id, version, source: source.source, timestamp: source.timestamp, contextSource: extra.source, license: "ODbL-1.0",
    holes: source.holes.map(([number, , line]) => {
      const model = holeModel(source, number);
      return { ...model, number, par: model.par >= 3 && model.par <= 6 ? model.par : null,
        surfaces: [...contextSurfaces(extra.features, source, line, model), ...model.surfaces] };
    })
  });
}
await writeFile(new URL("./bay-area.json", import.meta.url), JSON.stringify({
  timestamp, license: "ODbL-1.0", courses: [...rows.values()].sort((a, b) => a.name.localeCompare(b.name))
}) + "\n");
