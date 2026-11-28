import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { holeModel } from './hole/geometry.js';
import { search } from './catalog/search.js';

const read = async path => JSON.parse(await readFile(new URL(path, import.meta.url)));
test('catalog shards contain 35 searchable OSM courses with dedicated details', async () => {
  const manifest = await read('./catalog/public/data/manifest.json');
  const rows = (await Promise.all(manifest.shards.map(s => read(`./catalog/public/data/${s}.json`)))).flat();
  assert.equal(new Set(rows.map(r => r[0])).size, 35);
  for (const [id, name] of rows) {
    const detail = await read(`./catalog/public/data/courses/${id}.json`);
    assert.equal(detail.name, name);
    assert.match(detail.source, /^https:\/\/www.openstreetmap.org\//);
  }
  assert.equal(search(rows, 'stanfrd')[0][0], 'relation-3570691');
  assert.match(search(rows, 'hardng park')[0][1], /Harding Park/);
  assert.deepEqual(search(rows, 'unrelated'), []);
});
test('each mapped hole produces a finite route and ordered green estimates', async () => {
  const data = await read('./hole/public/data/stanford.json');
  assert.deepEqual(data.holes.map(([n]) => n), Array.from({ length: 18 }, (_, i) => i + 1));
  for (const [n] of data.holes) {
    const m = holeModel(data, n);
    assert.match(m.route, /^M[\d.-]+ [\d.-]+L/);
    assert.ok(m.length > 50, `Hole ${n}`);
    assert.ok(m.distances.every(Number.isFinite), `Hole ${n}`);
    assert.ok(m.distances[0] <= m.distances[1] && m.distances[1] <= m.distances[2]);
    assert.ok(m.surfaces.some(s => s.type === 'green'));
    assert.ok(m.carries.every(c => c.yards > 0));
  }
});
test('missing green remains unknown', () => {
  const m = holeModel({ latitude: 37, holes: [[1, 4, [[0, 0], [0, 1000]]]], surfaces: [] }, 1);
  assert.deepEqual(m.distances, [null, null, null]);
  assert.deepEqual(m.carries, []);
});
