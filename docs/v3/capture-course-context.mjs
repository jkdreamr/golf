import { readFile, writeFile } from "node:fs/promises";

const courses = [
  [3570691, "-122.197,37.413,-122.170,37.432"],
  [23631855, "-122.124,37.451,-122.114,37.464"],
  [309007558, "-122.496,37.620,-122.476,37.631"]
];

function rings(segments) {
  const paths = [...segments];
  const result = [];
  while (paths.length) {
    let path = paths.shift();
    while (path[0] !== path.at(-1)) {
      const tail = path.at(-1);
      const index = paths.findIndex((part) => part[0] === tail || part.at(-1) === tail);
      if (index < 0) break;
      const [part] = paths.splice(index, 1);
      path = [...path, ...(part[0] === tail ? part : [...part].reverse()).slice(1)];
    }
    if (path.length >= 4 && path[0] === path.at(-1)) result.push(path);
  }
  return result;
}

const data = {};
for (const [index, [id, bbox]] of courses.entries()) {
  const source = "https://api.openstreetmap.org/api/0.6/map.json?bbox=" + bbox;
  const file = process.argv[index + 2];
  const raw = file ? JSON.parse(await readFile(file, "utf8")) : await fetch(source).then((response) => {
    if (!response.ok) throw new Error(`OSM API ${response.status}`);
    return response.json();
  });
  const nodes = new Map(raw.elements.filter(({ type }) => type === "node").map(({ id, lon, lat }) => [id, [lon, lat]]));
  const ways = new Map(raw.elements.filter(({ type }) => type === "way").map((way) => [way.id, way]));
  const features = [];
  const trees = raw.elements.filter(({ type, tags }) => type === "node" && tags?.natural === "tree");
  if (trees.length) features.push(["tree", trees.map(({ lon, lat }) => [[lon, lat]])]);
  for (const item of raw.elements) {
    if (!["way", "relation"].includes(item.type)) continue;
    const tags = item.tags ?? {};
    const type = item.id === id && tags.leisure === "golf_course" ? "course"
      : tags.golf === "cartpath" ? "cartpath"
        : ["wood", "tree_row", "water"].includes(tags.natural) ? tags.natural
          : tags.landuse === "forest" ? "wood" : null;
    if (!type) continue;
    const closed = !["cartpath", "tree_row"].includes(type);
    const parts = item.type === "way" ? [item.nodes]
      : ["outer", "inner"].flatMap((role) => rings(item.members.filter((member) => member.role === role)
        .map(({ ref }) => ways.get(ref)?.nodes).filter(Boolean)));
    const geometry = parts.filter((part) => part.length >= (closed ? 4 : 2)
      && (!closed || part[0] === part.at(-1)) && part.every((node) => nodes.has(node)))
      .map((part) => part.map((node) => nodes.get(node)));
    if (geometry.length) features.push([type, geometry]);
  }
  if (!features.some(([type]) => type === "course")) throw new Error(`Course boundary missing: ${id}`);
  data[id] = { source, features };
}
await writeFile(new URL("./pilot-context.json", import.meta.url), JSON.stringify(data) + "\n");
