import assert from 'node:assert/strict';
import { SpatialGrid } from './spatial-grid.js';
import { setSeed, randRange } from '../util.js';

// Independent linked-list oracle checks exact membership AND visitation order.
function legacyQuery(agents, x, z, radius) {
  const cells = new Map();
  const cell = v => Math.max(0, Math.min(499, Math.floor((v + 500) / 2)));
  agents.forEach((a, i) => {
    if (a.state !== 0 && a.state !== 2) return;
    const key = cell(a.z) * 500 + cell(a.x);
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).unshift(i);
  });
  const found = [];
  for (let cz = cell(z - radius); cz <= cell(z + radius); cz++)
    for (let cx = cell(x - radius); cx <= cell(x + radius); cx++)
      found.push(...(cells.get(cz * 500 + cx) || []));
  return found;
}
setSeed(61);
const agents = Array.from({ length: 600 }, (_, i) => ({
  x: randRange(-550, 550), y: i % 4, z: randRange(-550, 550), state: i % 5,
  team: i % 3 - 1, kind: i % 6, radius: 0.34, ext: 0,
}));
// Exercise capacity growth, dense cells, negative coordinates and both map edges.
for (let i = 0; i < 60; i++) agents[i].x = agents[i].z = -0.1;
const grid = new SpatialGrid(2, 500, 16);
for (let frame = 0; frame < 5; frame++) {
  grid.build(agents);
  for (const [x, z, radius] of [[0, 0, 2.5], [-501, 503, 7], [520, -530, 0], [0, 0, 600], ...Array.from({ length: 80 }, () => [randRange(-520, 520), randRange(-520, 520), randRange(0, 60)])]) {
    const n = grid.query(x, z, radius);
    assert.deepEqual([...grid.queryItems.subarray(0, n)], legacyQuery(agents, x, z, radius));
  }
  agents.forEach(a => { a.x += 13; a.z -= 9; a.state = (a.state + 1) % 5; });
}
// No stale members survive a rebuild with no active bodies.
agents.forEach(a => { a.state = 3; });
grid.build(agents); assert.equal(grid.query(0, 0, 1000), 0);
console.log('spatial grid oracle: passed');
// Enemy filtering retains the old cell/member order and full coordinate precision.
agents.forEach((a, i) => { a.state = i % 2 ? 0 : 2; });
grid.build(agents);
for (let i = 0; i < agents.length; i++) assert.equal(grid.x[i], agents[i].x);
for (const team of [0, 1]) for (const [x, z, radius] of [[0, 0, 30], [-400, 100, 70], [0, 0, 600]]) {
  const expected = legacyQuery(agents, x, z, radius).filter(i => agents[i].team >= 0 && agents[i].team !== team);
  const n = grid.queryEnemies(x, z, radius, team);
  assert.deepEqual([...grid.queryItems.subarray(0, n)], expected);
}
// Preserve the historical 16K shared-buffer truncation even for very dense scenes.
const crowded = Array.from({ length: 17000 }, (_, i) => ({ x: 0, y: 0, z: 0, radius: 0.3, ext: 0, kind: 0, state: 0, team: i % 2 }));
grid.build(crowded);
assert.equal(grid.query(0, 0, 2), 16384);
assert.equal(grid.queryItems[0], 16999); assert.equal(grid.queryItems[16383], 616);
assert.equal(grid.queryEnemies(0, 0, 2, 0), 16384);
console.log('packed precision, enemy order and shared-buffer truncation: passed');
