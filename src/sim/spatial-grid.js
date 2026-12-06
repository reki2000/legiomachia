// Counting-sort grid. Only occupied cells are cleared/prefixed each frame.
// Double coordinates and the fixed shared query buffer preserve deterministic results.
// Cell members retain the former linked-list order (descending agent index).
import { clamp } from '../util.js';

export class SpatialGrid {
  constructor(cell = 2, half = 500, capacity = 8192) {
    this.cell = cell; this.half = half; this.size = half * 2 / cell;
    const cells = this.size * this.size;
    this.cellStart = new Uint32Array(cells);
    this.cellCount = new Uint32Array(cells);
    this.cellWrite = new Uint32Array(cells);
    this.cellTeams = new Uint32Array(cells);
    this.teamCount0 = 0; this.teamCount1 = 0;
    this.rowMin0 = new Int32Array(this.size); this.rowMax0 = new Int32Array(this.size);
    this.rowMin1 = new Int32Array(this.size); this.rowMax1 = new Int32Array(this.size);
    this.usedCount = 0;
    this.capacity = 0;
    this.length = 0;
    this.queryItems = new Int32Array(16384);
    this.ensure(capacity);
  }
  ensure(length) {
    if (length <= this.capacity) return;
    const capacity = Math.max(length, this.capacity * 2, 16);
    for (const [name, Type] of [
      ['x', Float64Array], ['y', Float64Array], ['z', Float64Array],
      ['radius', Float64Array], ['extent', Float64Array],
      ['team', Int8Array], ['state', Int8Array], ['kind', Int8Array],
      ['teamItems0', Int32Array], ['teamItems1', Int32Array], ['cellOf', Int32Array], ['cellItems', Int32Array], ['usedCells', Uint32Array],
    ]) {
      const next = new Type(capacity);
      if (name === 'cellOf') next.fill(-1);
      if (this[name]) next.set(this[name]);
      this[name] = next;
    }
    this.capacity = capacity;
  }
  build(agents) {
    this.ensure(agents.length);
    const counts = this.cellCount, starts = this.cellStart, write = this.cellWrite;
    const used = this.usedCells, cellOf = this.cellOf, size = this.size;
    for (let k = 0; k < this.usedCount; k++) { counts[used[k]] = 0; this.cellTeams[used[k]] = 0; }
    this.rowMin0.fill(size); this.rowMin1.fill(size);
    this.rowMax0.fill(-1); this.rowMax1.fill(-1);
    let usedCount = 0, teamCount0 = 0, teamCount1 = 0;
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      this.x[i] = a.x; this.y[i] = a.y; this.z[i] = a.z;
      this.radius[i] = a.radius; this.extent[i] = a.ext;
      this.team[i] = a.team; this.state[i] = a.state; this.kind[i] = a.kind;
      // ALIVE=0, GETUP=2: riderless mounts still participate in collisions.
      if (a.state !== 0 && a.state !== 2) { cellOf[i] = -1; continue; }
      const cx = clamp(Math.floor((a.x + this.half) / this.cell), 0, size - 1);
      const cz = clamp(Math.floor((a.z + this.half) / this.cell), 0, size - 1);
      const c = cz * size + cx;
      cellOf[i] = c;
      if (counts[c]++ === 0) used[usedCount++] = c;
      if (a.team >= 0 && !a.riderless) this.cellTeams[c] |= 1 << a.team;
      if (!a.riderless) {
        if (a.team === 0) {
          this.teamItems0[teamCount0++] = i;
          if (cx < this.rowMin0[cz]) this.rowMin0[cz] = cx;
          if (cx > this.rowMax0[cz]) this.rowMax0[cz] = cx;
        } else if (a.team === 1) {
          this.teamItems1[teamCount1++] = i;
          if (cx < this.rowMin1[cz]) this.rowMin1[cz] = cx;
          if (cx > this.rowMax1[cz]) this.rowMax1[cz] = cx;
        }
      }
    }
    let offset = 0;
    for (let k = 0; k < usedCount; k++) {
      const c = used[k], count = counts[c];
      starts[c] = offset; write[c] = count; offset += count;
    }
    const items = this.cellItems;
    for (let i = 0; i < agents.length; i++) {
      const c = cellOf[i];
      if (c >= 0) items[starts[c] + --write[c]] = i;
    }
    this.usedCount = usedCount;
    this.teamCount0 = teamCount0; this.teamCount1 = teamCount1;
    this.length = agents.length;
  }
  // Membership remains a start-of-step snapshot, matching the old broad phase.
  // Coordinates are refreshed after movement and kept current during collisions.
  refreshPositions(agents) {
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      this.x[i] = a.x; this.y[i] = a.y; this.z[i] = a.z; this.state[i] = a.state;
    }
  }
  // AI callers consume enemies only. Outside that phase World keeps the
  // historical shared-buffer contents, including nested collision queries.
  queryEnemies(x, z, radius, team) {
    if (this.length > this.queryItems.length) return this.query(x, z, radius);
    const { cellStart: starts, cellCount: counts, cellItems: items, queryItems: out, size, half, cell } = this;
    const x0 = clamp(Math.floor((x - radius + half) / cell), 0, size - 1);
    const x1 = clamp(Math.floor((x + radius + half) / cell), 0, size - 1);
    const z0 = clamp(Math.floor((z - radius + half) / cell), 0, size - 1);
    const z1 = clamp(Math.floor((z + radius + half) / cell), 0, size - 1);
    const min = team === 0 ? this.rowMin1 : team === 1 ? this.rowMin0 : null;
    const max = team === 0 ? this.rowMax1 : this.rowMax0, enemies = ~(1 << team);
    let n = 0;
    for (let z = z0; z <= z1; z++) {
      const row = z * size;
      const lo = min ? Math.max(x0, min[z]) : x0, hi = min ? Math.min(x1, max[z]) : x1;
      for (let x = lo; x <= hi; x++) {
        const c = row + x;
        if (!(this.cellTeams[c] & enemies)) continue;
        const end = starts[c] + counts[c];
        for (let k = starts[c]; k < end; k++) {
          const i = items[k];
          if (this.team[i] >= 0 && this.team[i] !== team) out[n++] = i;
        }
      }
    }
    return n;
  }
  query(x, z, radius) {
    const { cellStart: starts, cellCount: counts, cellItems: items, queryItems: out, size, half, cell } = this;
    const x0 = clamp(Math.floor((x - radius + half) / cell), 0, size - 1);
    const x1 = clamp(Math.floor((x + radius + half) / cell), 0, size - 1);
    const z0 = clamp(Math.floor((z - radius + half) / cell), 0, size - 1);
    const z1 = clamp(Math.floor((z + radius + half) / cell), 0, size - 1);
    let n = 0;
    for (let z = z0; z <= z1; z++) {
      const row = z * size;
      for (let x = x0; x <= x1; x++) {
        const c = row + x, end = starts[c] + counts[c];
        for (let k = starts[c]; k < end && n < out.length; k++) out[n++] = items[k];
      }
    }
    return n;
  }
}
