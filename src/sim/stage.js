import { buildSiege } from './stages/siege.js';
import { buildHarbor } from './stages/harbor.js';
import { buildMarsh, buildIce, buildFarmland, buildWallpass, buildCoastal, buildVillage, buildForest, buildRiver } from './stages/environment.js';
// Battle stages: analytic terrain + a raster of man-made floors (walls, bridges,
// ladders, pontoons...). Everything walkable is a single height field, so walls
// are plateaus, ladders are steep ramps and a bridge is a causeway over water.
import { nearestWallSpot, ladderBounds, onLadder, paintLadder, clearLadder } from './wall-geometry.js';
import { smoothstep, clamp, setSeed } from '../util.js';
import { L } from '../i18n.js';

import { F_LADDER, F_GATE, F_BRIDGE, F_WALL, F_RAMP, F_PONTOON, F_HOUSE, F_TOWER, F_ICE } from './stage-flags.js';
export { F_LADDER, F_GATE, F_BRIDGE, F_WALL, F_RAMP, F_PONTOON, F_HOUSE, F_TOWER, F_ICE } from './stage-flags.js';

import { polyNearest, polySignedDist, segListDist } from './stage-geometry.js';

export const STAGE_NAMES = {
  field: L('平原の会戦', 'Open Field'), hills: L('丘陵の会戦', 'Rolling Hills'), forest: L('森の会戦', 'Forest'), canyon: L('峡谷の隘路', 'Canyon Pass'),
  bridge: L('落橋の渡河戦', 'River Crossing'), harbor: L('港の上陸戦', 'Harbour Landing'),
  siege: L('攻城戦', 'Siege'),
  marsh: L('沼地の戦い', 'Marsh'), village: L('村落戦', 'Village'), ambush: L('峠の伏撃', 'Mountain Ambush'), frozen: L('凍河の戦い', 'Frozen River'),
  flood: L('決壊洪水', 'Dam Burst'), firestorm: L('燃える都', 'Burning City'), landslide: L('崩れる峠', 'Landslide Pass'), naval: L('海戦接舷', 'Galley Boarding'),
  burnforest: L('火攻めの森', 'Forest Fire'),
  coastal: L('海岸平野', 'Coastal Plain'),
  wallpass: L('関門の戦い', 'Walled Pass'),
  farmland: L('農村地帯', 'Farmland'),
};
// the families share behaviour (AI, engineering tasks, navigation); the id picks the variant
export const STAGE_FAMILY = {
  field: 'field', hills: 'field', forest: 'field', canyon: 'field',
  bridge: 'river', harbor: 'harbor',
  siege: 'siege',
  marsh: 'river', village: 'field', ambush: 'field', frozen: 'river',
  flood: 'river', firestorm: 'siege', landslide: 'field', naval: 'harbor',
  burnforest: 'field',
  coastal: 'field',
  wallpass: 'siege',
  farmland: 'field',
};

const PADDY_MUD = 0.45, RICE_PLOTS = [0x77572f, 0x5d7d33, 0x6d8a3c]; // tilled and crop colours of buildFarmland / buildSiege

export class Stage {
  constructor(id, scale = 1) {
    this.id = id;
    this.kind = STAGE_FAMILY[id] || id;
    this.needsNav = false;   // open ground needs no navigation grid; obstacles and cliffs do
    this.sloped = false;     // natural slopes steep enough to slow men down (see World.maxSpeed)
    this.hilly = false;      // height decides: uphill is slower, the high ground hits harder
    this.trees = null;       // [{x, z, s}] solid trees (forest)
    this.decor = [];         // purely visual props (moored boats)
    this.pontoonXs = null;
    this.scale = scale;
    this.S = Math.max(1, Math.sqrt(scale) * 0.8); // geometric widening for big armies
    this.flatR = 160 * this.S;
    this.WL = -1e9; this.hasWater = false;
    this.res = 0.5; this.rx0 = 0; this.rz0 = 0; this.rw = 0; this.rh = 0;
    this.floor = null; this.flags = null;
    this.structs = []; this.gates = []; this.bridges = []; this.ladders = []; this.pontoons = []; this.stakes = [];
    this.stakeGrid = new Map();
    this.river = null; this.city = null; this.harbor = null;
    this.coastal = null;        // coastal: open sandy shore, dunes & lagoon {shore, lagoon}
    this.wallpass = null;       // wallpass: valley pass half-width closed by a cross-wall {halfW}
    this.rings = null;          // siege: concentric fortress rings, outer first [{poly, L, zS, zN, T, H, terr, top, gate, sally}]
    this.pond = null;           // siege: the western valley pond {x, z, rx, rz}
    this.corridors = null;      // siege: gate-to-gate assault corridors (gentler banks)
    this.roadSegs = null;       // siege: the castle road — firm ground, mudAt exempts it
    this.groundPaint = null;    // siege: render-only road ribbons / field patches (terrain.js)
    this.canyon = false;        // sheer canyon walls (canyon / ambush / landslide)
    this.mudAreas = null;       // [{x, z, r, depth}] marsh: deep mud patches
    this.ice = false;           // frozen: the river surface is an ice sheet (F_ICE cells)
    this.villageSquare = null;  // village: the capture point
    this.galleys = null;        // naval: Kingdom war galleys [{x, z, heading, berthX}]
    this.rubble = null;         // landslide: the rockfall block, cleared by engineers
    this.version = 0;
    this.listeners = [];
  }

  // ---------------------------------------------------------------- terrain
  base(x, z) {
    const r = Math.sqrt(x * x + z * z);
    const hills = smoothstep(this.flatR, this.flatR + 180, r);
    let small = 0.7 * Math.sin(x * 0.019 + 0.5) * Math.cos(z * 0.016) + 0.35 * Math.sin(x * 0.047 + z * 0.041);
    if (this.id === 'hills') {
      // broad round hills on both flanks and a gentle swell in the middle, with shallow radial erosion gullies
      for (const [hx, hz, hh, hs] of HILLS) {
        const dx = x - hx, dz = z - hz;
        const g = Math.exp(-(dx * dx + dz * dz) / (2 * hs * hs));
        const ang = Math.atan2(dz, dx);
        const gully = hh > 10 ? -0.55 * g * (1 - g) * Math.pow(Math.max(0, Math.sin(ang * 5 + hx * 0.03)), 2) : 0;
        small += hh * g + gully;
      }
    }
    const big = 9 * Math.sin(x * 0.009 + 1.3) * Math.cos(z * 0.011 - 0.4) + 6 * Math.sin(x * 0.021 - z * 0.017) + 7;
    const gNoise = Math.abs(Math.sin(x * 0.028 + Math.sin(z * 0.019) * 1.4));
    const gullyOut = -1.1 * hills * Math.pow(1 - gNoise, 3);
    return small + hills * big + gullyOut;
  }
  canyonHalf(z) { return 15 + 62 * smoothstep(12, 125, Math.abs(z)) * this.S; }
  riverZ(x) { return this.river.amp * Math.sin(x * this.river.freq); }
  // terrain is sampled into a 1 m grid once; lookups are bilinear
  bakeTerrain() {
    const N = 1001;
    const g = new Float32Array(N * N);
    for (let iz = 0; iz < N; iz++) for (let ix = 0; ix < N; ix++) g[iz * N + ix] = this.terrainExact(ix - 500, iz - 500);
    this.tg = g;
  }
  terrain(x, z) {
    const g = this.tg;
    if (!g) return this.terrainExact(x, z);
    let fx = x + 500, fz = z + 500;
    if (fx < 0) fx = 0; else if (fx > 999.999) fx = 999.999;
    if (fz < 0) fz = 0; else if (fz > 999.999) fz = 999.999;
    const ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz;
    const i = iz * 1001 + ix;
    const a = g[i] + (g[i + 1] - g[i]) * tx, b = g[i + 1001] + (g[i + 1002] - g[i + 1001]) * tx;
    return a + (b - a) * tz;
  }
  // signed distance to a siege ring's trace (negative inside the ring)
  ringDist(R, x, z) { return polySignedDist(R.poly, x, z); }
  // nearest point on a ring's trace to (x, z): where wall posts stand
  tracePoint(R, x, z) {
    const best = polyNearest(R.poly, x, z);
    return { x: best.qx, z: best.qz };
  }
  // [xmin, xmax] of a ring's trace at height z (for interior posts)
  ringWidthAt(R, z) {
    const P = R.poly;
    let lo = 1e9, hi = -1e9;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const ax = P[j][0], az = P[j][1], bx = P[i][0], bz = P[i][1];
      if ((az <= z && bz > z) || (bz <= z && az > z)) {
        const x = ax + (bx - ax) * (z - az) / (bz - az);
        if (x < lo) lo = x;
        if (x > hi) hi = x;
      }
    }
    return hi > lo ? [lo, hi] : null;
  }
  // Siege terrain: a spur crowned by the fortress. South of the outer
  // ring a gentle approach slope climbs to the gate (the ditch crosses
  // it); on every other side the ground falls away steeply — past the
  // nav step limit, so a serious assault can only come up the road.
  // Each ring stands on its own levelled terrace, the citadel highest;
  // the banks just inside the inner walls are the glacis, gentler along
  // the gate-to-gate corridors so rams and horse can climb them once
  // the outer gates fall. A pond fills the western valley.
  siegeHeight(x, z) {
    const R = this.rings;
    const d1 = this.ringDist(R[0], x, z);
    let h;
    if (d1 >= 0) {
      const dx = x - R[0].cx, dz = z - R[0].cz, dist = Math.hypot(dx, dz) || 1;
      const south = smoothstep(0.05, 0.5, -dz / dist);
      const gentle = R[0].terr - 5.2 * smoothstep(0, 85, d1);
      const steep = R[0].terr - 5.6 * smoothstep(1, 15, d1);
      h = gentle * south + steep * (1 - south);
    } else h = R[0].terr;
    const w1 = smoothstep(10, -3, d1);
    const dd = segListDist(R[0].southChain, x, z);
    const dg = Math.exp(-(((dd - 9) / 4.2) ** 2));
    h -= 0.85 * dg * (1 - w1);
    h += (R[0].terr - h) * w1;
    const cp = this.corridors ? smoothstep(24, 10, segListDist(this.corridors, x, z)) : 0;
    const rng = 9 + 13 * cp;
    h += (R[1].terr - h) * smoothstep(rng, -3, this.ringDist(R[1], x, z));
    h += (R[2].terr - h) * smoothstep(rng, -3, this.ringDist(R[2], x, z));
    const namp = d1 > 0 ? clamp(1 - d1 / 140, 0.3, 1) * (1 - w1) : 0;
    h += (0.45 * Math.sin(x * 0.019 + 0.5) * Math.cos(z * 0.016) + 0.22 * Math.sin(x * 0.047 + z * 0.041)) * namp;
    const Pd = this.pond;
    if (Pd) {
      const q = ((x - Pd.x) / Pd.rx) ** 2 + ((z - Pd.z) / Pd.rz) ** 2;
      h += (-2.6 - h) * smoothstep(1.2, 0.55, q);
    }
    return h;
  }
  terrainExact(x, z) {
    if (this.harbor) return this.harborHeight(x, z);
    if (this.coastal) return this.coastalHeight(x, z);
    if (this.wallpass) return this.wallpassHeight(x, z);
    if (this.rings) return this.siegeHeight(x, z);
    if (this.id === 'farmland') return this.farmlandHeight(x, z);
    let h = this.base(x, z);
    const R = this.river;
    if (R) {
      const d = Math.abs(z - this.riverZ(x));
      const ch = smoothstep(R.half + 7, R.half - 2, d);
      if (ch > 0) {
        let f = smoothstep(R.fordHalf + 12, R.fordHalf, Math.abs(x - R.fordX));
        if (R.extraFords) for (const fx of R.extraFords) f = Math.max(f, smoothstep(R.fordHalf + 10, R.fordHalf, Math.abs(x - fx)));
        let bed = R.bed + (R.fordBed - R.bed) * f + 0.9 * (d / R.half) * (d / R.half);
        // deep pools break up a ford
        if (this.pools) for (const px of this.pools) bed -= 2.2 * Math.exp(-((x - px) * (x - px) + d * d) / 128);
        h = h * 0.4 + (bed - h * 0.4) * ch;
      } else h *= 0.4 + 0.6 * smoothstep(R.half + 7, R.half + 60, d);
    }
    if (this.canyon) {
      // sheer rock walls close in to a narrow neck in the middle
      const d = Math.abs(x) - this.canyonHalf(z);
      h += smoothstep(0, 9, d) * (24 + 5 * Math.sin(z * 0.05 + x * 0.03));
    }
    const C = this.city;
    if (C) {
      // the city sits on a levelled plateau
      const m = smoothstep(18, 4, Math.max(Math.abs(x) - C.L - 4, C.z0 - z, z - C.zb - 4, 0));
      h = h * (1 - m);
      // the ditch before the outer wall: a shallow depression the ram and
      // the assault columns must wallow through (the slowdown itself is
      // stage.mudAt via the mud patches buildSiege lays along it)
      if (C.ditchZ !== undefined && z < C.z0) {
        const dz = (z - C.ditchZ) / 4.2;
        const lat = smoothstep(C.L + 22, C.L + 6, Math.abs(x));
        h -= 0.85 * Math.exp(-dz * dz) * lat;
      }
    }
    return h;
  }

  // ---------------------------------------------------------------- farmland
  // Gentle rolling countryside that always stays well above WL outside the stream channel,
  // avoiding negative outer-hill troughs that would trigger riverbed sand/mud shading.
  farmlandHeight(x, z) {
    const r = Math.hypot(x, z);
    const hills = smoothstep(this.flatR, this.flatR + 190, r);
    const small = 0.55 * Math.sin(x * 0.017 + 0.5) * Math.cos(z * 0.015) + 0.28 * Math.sin(x * 0.041 + z * 0.037);
    const big = 5.5 * (0.5 + 0.5 * Math.sin(x * 0.009 + 1.3) * Math.cos(z * 0.011 - 0.4))
      + 3.5 * (0.5 + 0.5 * Math.sin(x * 0.021 - z * 0.017)) + 1.4;
    const land = 1.15 + small + hills * big;
    const R = this.river;
    const d = Math.abs(z - this.riverZ(x));
    const valley = 0.35 + 0.65 * smoothstep(R.half + 8, R.half + 55, d);
    let h = 0.8 + (land - 0.8) * valley;
    const ch = smoothstep(R.half + 8, R.half - 2, d);
    if (ch > 0) {
      let f = smoothstep(R.fordHalf + 12, R.fordHalf, Math.abs(x - R.fordX));
      if (R.extraFords) for (const fx of R.extraFords) f = Math.max(f, smoothstep(R.fordHalf + 10, R.fordHalf, Math.abs(x - fx)));
      const bed = R.bed + (R.fordBed - R.bed) * f + 0.9 * (d / R.half) * (d / R.half);
      h += (bed - h) * ch;
    }
    return h;
  }

  // ---------------------------------------------------------------- walled valley pass
  // Broad valley floor (~190 m wide at the cross-wall, widening north & south) flanked by
  // high rocky mountain shoulders that anchor both ends of the cross-wall.
  wallpassHalf(z) { return this.wallpass.halfW + 45 * smoothstep(30, 180, Math.abs(z - 18)) * this.S; }
  wallpassHeight(x, z) {
    let h = this.base(x, z) * 0.45;
    const hw = this.wallpassHalf(z);
    const d = Math.abs(x) - hw;
    // steep rocky mountain shoulders closing the valley flanks past the nav step limit
    h += smoothstep(0, 14, d) * (28 + 6 * Math.sin(z * 0.032 + x * 0.02));
    // level the valley floor around the cross-wall so wall, gate, ramps and ladders sit cleanly at y=0
    const m = smoothstep(36, 12, Math.abs(z - 18)) * smoothstep(hw + 6, hw - 8, Math.abs(x));
    return h * (1 - m);
  }

  // ---------------------------------------------------------------- coastal plain
  // Long curved sandy shore to the south, low broken sand dunes behind the beach,
  // a shallow tidal lagoon on the east flank, and an open grassy coastal plain inland.
  coastalShoreZ(x) { return this.coastal.shore + 10 * Math.sin(x * 0.008 + 0.5) + 4 * Math.sin(x * 0.023 + 1.7); }
  coastalHeight(x, z) {
    const C = this.coastal, WL = this.WL;
    const small = 0.45 * Math.sin(x * 0.017 + 0.3) * Math.cos(z * 0.015) + 0.2 * Math.sin(x * 0.043 + z * 0.037);
    const hills = smoothstep(160 * this.S, 330 * this.S, z + 0.25 * Math.abs(x));
    const big = 8 * Math.sin(x * 0.009 + 1.1) * Math.cos(z * 0.011 - 0.3) + 5 * Math.sin(x * 0.02 - z * 0.016) + 8;
    const plain = 1.6 + small + hills * big;
    const s = z - this.coastalShoreZ(x);
    let h = s >= 0 ? WL + 0.12 + (plain - WL - 0.12) * smoothstep(0, 38, s) : Math.max(-5.8, WL + 0.12 + s * 0.085);
    // broken coastal sand dunes behind the beach
    if (s > 14 && s < 78) {
      const band = Math.sin(clamp((s - 14) / 64, 0, 1) * Math.PI);
      const ridge = 0.5 + 0.5 * Math.sin(x * 0.042 + 0.9) * Math.cos(x * 0.018 - 0.4);
      const gap = smoothstep(14, 34, Math.abs(x + 25 * this.S)); // central breach through dunes
      h += 3.1 * band * band * ridge * (0.25 + 0.75 * gap);
    }
    // shallow coastal lagoon on the eastern flank
    const lg = C.lagoon;
    const q = ((x - lg.x) / lg.rx) ** 2 + ((z - lg.z) / lg.rz) ** 2;
    if (q < 1.8) h += (-1.55 - h) * smoothstep(1.5, 0.55, q);
    return h;
  }

  // ---------------------------------------------------------------- harbour
  // The sea lies to the south. A rectangular basin with stone quays is cut into the coast and
  // closed off by a mole with a narrow mouth; the town stands on the level ground behind it.
  shoreZ(x) { return this.harbor.shore + 5 * Math.sin(x * 0.011 + 0.7) + 2.5 * Math.sin(x * 0.031 + 2); }
  // signed distance to the basin's water edge (negative inside the basin)
  basinD(x, z) {
    const H = this.harbor;
    const qx = Math.abs(x) - H.Bw + H.r, qz = Math.abs(z - (H.zS + H.zN) / 2) - (H.zN - H.zS) / 2 + H.r;
    return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - H.r;
  }
  // the gap in the mole through which ships come in
  harborMouth(x, z) { const H = this.harbor; return Math.abs(x) < H.E && z < H.zS + 4; }
  // stone pier ground: the quay coping round the basin and the mole out at sea
  onMole(x, z) {
    const H = this.harbor, d = this.basinD(x, z);
    if (d < -H.cope || this.harborMouth(x, z)) return false;
    return d < 1.5 || (d < H.moleW && z < this.shoreZ(x) + 4);
  }
  harborHeight(x, z) {
    const H = this.harbor, WL = this.WL;
    const small = 0.5 * Math.sin(x * 0.019 + 0.5) * Math.cos(z * 0.016) + 0.25 * Math.sin(x * 0.047 + z * 0.041);
    const hills = smoothstep(150 * this.S, 320 * this.S, z + 0.3 * Math.abs(x));
    const big = 9 * Math.sin(x * 0.009 + 1.3) * Math.cos(z * 0.011 - 0.4) + 6 * Math.sin(x * 0.021 - z * 0.017) + 9;
    const land = 1.4 + small + hills * big;
    // a sandy beach shelving gently into the sea
    const s = z - this.shoreZ(x);
    let h = s >= 0 ? WL + 0.15 + (land - WL - 0.15) * smoothstep(0, 34, s) : Math.max(H.seaBed, WL + 0.15 + s * 0.09);
    const d = this.basinD(x, z);
    if (d < -0.5) return H.Q + (H.bed - H.Q) * smoothstep(-0.5, -1.5, d);
    if (d < 6 && !this.harborMouth(x, z)) return H.Q; // hidden under the quay stones (the renderer draws them)
    // the ground round the basin is levelled for the quays
    if (d < 30) h += (H.Q - h) * smoothstep(30, 6, d) * smoothstep(-6, 4, s);
    return h;
  }
  // which way a swimmer should strike out for land
  landDir(x, z, out) {
    const d = this.basinD(x, z);
    let gx, gz;
    if (d < 0) { gx = this.basinD(x + 1, z) - this.basinD(x - 1, z); gz = this.basinD(x, z + 1) - this.basinD(x, z - 1); }
    else { gx = this.terrain(x + 2, z) - this.terrain(x - 2, z); gz = this.terrain(x, z + 2) - this.terrain(x, z - 2); }
    const l = Math.hypot(gx, gz);
    if (l < 1e-4) { out.x = 0; out.z = 1; } else { out.x = gx / l; out.z = gz / l; }
    return out;
  }

  // ---------------------------------------------------------------- raster
  initRaster(x0, z0, x1, z1) {
    this.rx0 = x0; this.rz0 = z0;
    this.rw = Math.ceil((x1 - x0) / this.res); this.rh = Math.ceil((z1 - z0) / this.res);
    this.floor = new Float32Array(this.rw * this.rh).fill(NaN);
    this.flags = new Uint16Array(this.rw * this.rh); // 16-bit: F_ICE is bit 256
  }
  idx(x, z) {
    if (!this.floor) return -1;
    const ix = Math.floor((x - this.rx0) / this.res), iz = Math.floor((z - this.rz0) / this.res);
    if (ix < 0 || iz < 0 || ix >= this.rw || iz >= this.rh) return -1;
    return iz * this.rw + ix;
  }
  floorAt(x, z) {
    const i = this.idx(x, z);
    if (i >= 0) { const f = this.floor[i]; if (f === f) return f; }
    return this.terrain(x, z);
  }
  flagAt(x, z) { const i = this.idx(x, z); return i >= 0 ? this.flags[i] : 0; }
  // hfn(x, z) -> height, or null to clear the cell back to terrain
  setRect(x0, z0, x1, z1, hfn, flag = 0) {
    if (!this.floor) return;
    const r = this.res;
    const ix0 = Math.max(0, Math.floor((x0 - this.rx0) / r)), ix1 = Math.min(this.rw - 1, Math.ceil((x1 - this.rx0) / r) - 1);
    const iz0 = Math.max(0, Math.floor((z0 - this.rz0) / r)), iz1 = Math.min(this.rh - 1, Math.ceil((z1 - this.rz0) / r) - 1);
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const x = this.rx0 + (ix + 0.5) * r, z = this.rz0 + (iz + 0.5) * r;
        const i = iz * this.rw + ix;
        if (hfn === null) { this.floor[i] = NaN; this.flags[i] = 0; continue; }
        const h = typeof hfn === 'number' ? hfn : hfn(x, z);
        this.floor[i] = h; this.flags[i] = flag;
      }
    }
  }
  changed(x0, z0, x1, z1) {
    this.version++;
    for (const l of this.listeners) l(x0, z0, x1, z1);
  }
  // marsh mud: 0 = firm ground, up to ~1 in the middle of a patch
  mudAt(x, z) {
    if (this.paddy) { const i = this.idx(x, z); if (i >= 0 && this.paddy[i] && !this.flags[i]) return PADDY_MUD; }
    if (!this.mudAreas) return 0;
    let d = 0;
    for (const m of this.mudAreas) {
      const dx = x - m.x, dz = z - m.z;
      if (dx * dx + dz * dz > m.r * m.r * 1.000001) continue;
      const dd = Math.hypot(dx, dz);
      if (dd < m.r) d = Math.max(d, m.depth * (1 - dd / m.r * 0.45));
    }
    // the castle road is metalled: no mud on it, ditch crossing included
    if (d > 0 && this.roadSegs && segListDist(this.roadSegs, x, z) < 3.4) return 0;
    return d;
  }
  // rice country: the green and tilled plots of the farmland lie under water, knee-deep
  // mud that slows men a little and horses a lot (set by the era pack, before deployment)
  floodPaddies() {
    if (!this.groundPaint || !this.floor) return;
    this.paddy = new Uint8Array(this.rw * this.rh);
    for (const p of this.groundPaint.patches) {
      if (!RICE_PLOTS.includes(p.color)) continue;
      p.paddy = true;
      const cs = Math.cos(p.rot), sn = Math.sin(p.rot), r = Math.hypot(p.w, p.d) / 2;
      for (let z = p.cz - r; z <= p.cz + r; z += this.res) for (let x = p.cx - r; x <= p.cx + r; x += this.res) {
        const dx = x - p.cx, dz = z - p.cz, i = this.idx(x, z);
        if (i >= 0 && Math.abs(dx * cs - dz * sn) < p.w / 2 && Math.abs(dx * sn + dz * cs) < p.d / 2) this.paddy[i] = 1;
      }
    }
  }
  iceAt(x, z) { return this.ice && (this.flagAt(x, z) & F_ICE) !== 0; }

  // ---------------------------------------------------------------- stakes (hazards)
  addStake(x, z, heading) {
    const s = { x, z, heading, alive: true, hp: 1 };
    this.stakes.push(s);
    const k = (Math.floor(x / 4) + 1000) * 4096 + Math.floor(z / 4) + 1000;
    let b = this.stakeGrid.get(k);
    if (!b) { b = []; this.stakeGrid.set(k, b); }
    b.push(s);
    return s;
  }
  stakesNear(x, z, out) {
    out.length = 0;
    const cx = Math.floor(x / 4), cz = Math.floor(z / 4);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const b = this.stakeGrid.get((cx + dx + 1000) * 4096 + cz + dz + 1000);
      if (b) for (const s of b) if (s.alive) out.push(s);
    }
    return out;
  }

  // ---------------------------------------------------------------- bridges
  addBridge(cx, width, wood) {
    const R = this.river;
    const zc = this.riverZ(cx);
    const halfL = R.half + 8;
    const b = {
      x0: cx - width / 2, x1: cx + width / 2, z0: zc - halfL, z1: zc + halfL, cx, zc, width, wood,
      alive: true, progress: 0, name: wood ? L('木橋', 'The wooden bridge') : L('石橋', 'The stone bridge'),
    };
    b.deck = (x, z) => Math.max(this.terrain(x, z) + 0.05, (wood ? 0.25 : 0.3) + (wood ? 0.15 : 0.6) * (1 - ((z - zc) / halfL) ** 2));
    this.setRect(b.x0, b.z0, b.x1, b.z1, b.deck, F_BRIDGE);
    this.bridges.push(b);
    return b;
  }
  destroyBridge(b) {
    if (!b.alive) return;
    b.alive = false;
    this.setRect(b.x0, b.z0, b.x1, b.z1, null);
    this.changed(b.x0, b.z0, b.x1, b.z1);
  }
  // pontoon: grows from the bank at z0 in direction dir (+1 / -1)
  startPontoon(x, team) {
    const R = this.river;
    const zc = this.riverZ(x);
    const dir = team === 0 ? 1 : -1;
    const p = { x, zc, dir, z0: zc - dir * (R.half + 6), len: 0, total: 2 * R.half + 12, width: 4, done: false, team };
    this.pontoons.push(p);
    return p;
  }
  growPontoon(p, dl) {
    if (p.done) return;
    const old = p.len;
    p.len = Math.min(p.total, p.len + dl);
    const a = p.z0 + p.dir * old, b = p.z0 + p.dir * p.len;
    const zA = Math.min(a, b), zB = Math.max(a, b);
    const WL = this.WL;
    this.setRect(p.x - p.width / 2, zA, p.x + p.width / 2, zB, (x, z) => Math.max(this.terrain(x, z) + 0.05, WL + 0.3), F_PONTOON);
    if (p.len >= p.total) p.done = true;
    // only report to navigation once a meaningful piece is added
    if (Math.floor(p.len / 4) !== Math.floor(old / 4) || p.done) this.changed(p.x - 3, zA - 4, p.x + 3, zB + 4);
  }

  // ---------------------------------------------------------------- siege works
  wallTop() { return this.city.H; }
  // ladders stand against a front wall at any angle: spot is a wall spot
  // ({x, z, nx, nz, h} from wall-geometry), a point {x, z} snapped to the
  // nearest front wall, or a bare x (on the outer wall's south face)
  addLadder(spot, team) {
    if (typeof spot === 'number') spot = { x: spot, z: this.city.z0 };
    if (spot.nx === undefined) spot = nearestWallSpot(this, spot.x, spot.z);
    if (!spot) return null;
    const { x, z, nx, nz, h } = spot;
    const run = 5, footX = x + nx * run, footZ = z + nz * run;
    const l = { team, state: 'carried', angle: 0, t: 0, alive: true,
      x, z, topX: x, topZ: z, footX, footZ, nx, nz, h, run,
      cx: footX + nx * 3, cz: footZ + nz * 3, heading: Math.atan2(-nx, -nz), carriers: [] };
    this.ladders.push(l);
    return l;
  }
  raiseLadder(l) {
    l.state = 'up'; l.angle = 1;
    paintLadder(this, l, F_LADDER);
    this.changed(...ladderBounds(l, 2));
  }
  dropLadder(l) {
    if (l.state !== 'up') return;
    l.state = 'falling'; l.t = 0;
    clearLadder(this, l, F_LADDER);
    this.changed(...ladderBounds(l, 2));
  }
  // climbers face the wall their ladder leans on
  ladderHeadingAt(x, z) {
    for (const l of this.ladders) if (l.state === 'up' && onLadder(l, x, z, this.res)) return l.heading;
    return 0;
  }
  breakGate(g) {
    if (!g.alive) return;
    g.alive = false;
    this.setRect(g.x0, g.z0, g.x1, g.z1, null);
    this.changed(g.x0, g.z0 - 2, g.x1, g.z1 + 2);
  }
  insideCity(x, z) {
    if (this.rings) return this.zoneAt(x, z) > 0;
    const C = this.city;
    return C && Math.abs(x) < C.L && z > C.z1 && z < C.zb;
  }
  // concentric-siege depth of a point: 0 = outside the fortress, 1 = inside
  // ring 1 (the killing ground), 2 = inside ring 2 (the bailey), 3 = citadel.
  // A point counts as inside a ring when it is within the trace or on the
  // wall band itself (a small halo, so wall-top troops read as inside
  // their ring while an assault column at the gate stays outside).
  zoneAt(x, z) {
    const R = this.rings;
    if (!R) return 0;
    for (let i = R.length - 1; i >= 0; i--) {
      if (this.ringDist(R[i], x, z) <= Math.min(R[i].T / 2, 2)) return i + 1;
    }
    return 0;
  }
}

const HILLS = [[-100, -12, 21, 46], [96, 30, 18, 44], [0, 0, 5, 85]];

// ------------------------------------------------------------------ builders
export function buildStage(id, scale) {
  setSeed(4242);
  const st = new Stage(id, scale);
  if (st.kind === 'river') buildRiver(st);
  else if (st.kind === 'harbor') buildHarbor(st);
  else if (id === 'wallpass') buildWallpass(st);
  else if (st.kind === 'siege') buildSiege(st);
  if (id === 'hills') st.hilly = true;
  if (id !== 'field' && id !== 'forest' && id !== 'burnforest') st.sloped = true;
  if (id === 'canyon' || id === 'ambush' || id === 'landslide') { st.needsNav = true; st.canyon = true; st.initRaster(-90, -300, 90, 300); } // raster so the landslide rubble (and any pass works) can block the neck
  if (id === 'marsh') buildMarsh(st);
  if (id === 'frozen') buildIce(st);
  if (id === 'village') buildVillage(st);
  if (id === 'coastal') buildCoastal(st);
  if (id === 'farmland') buildFarmland(st);
  if (id === 'naval') {
    const H = st.harbor;
    st.galleys = [
      { x: -120 * st.S, z: H.shore - 105, heading: 0, berthX: -105 * st.S, oar: 0 },
      { x: 130 * st.S, z: H.shore - 120, heading: 0, berthX: 115 * st.S, oar: 2 },
    ];
  }
  st.bakeTerrain();
  if (id === 'forest' || id === 'burnforest') buildForest(st);
  return st;
}
