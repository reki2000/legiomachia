// Battle stages: analytic terrain + a raster of man-made floors (walls, bridges,
// ladders, pontoons...). Everything walkable is a single height field, so walls
// are plateaus, ladders are steep ramps and a bridge is a causeway over water.
import { nearestWallSpot, ladderBounds, onLadder, paintLadder, clearLadder } from './wall-geometry.js';
import { smoothstep, clamp, rand, setSeed, randRange } from '../util.js';
import { L } from '../i18n.js';

export const F_LADDER = 1, F_GATE = 2, F_BRIDGE = 4, F_WALL = 8, F_RAMP = 16, F_PONTOON = 32, F_HOUSE = 64, F_TOWER = 128, F_ICE = 256;

// --- polygon traces (the siege rings): points are [x, z], closed loops
function pip(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
function segNear(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
  let t = ((px - ax) * dx + (pz - az) * dz) / L2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = ax + dx * t, qz = az + dz * t;
  return { d: Math.hypot(px - qx, pz - qz), t, qx, qz };
}
function polySignedDist(poly, x, z) {
  let d = 1e9;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const s = segNear(x, z, poly[j][0], poly[j][1], poly[i][0], poly[i][1]);
    if (s.d < d) d = s.d;
  }
  return pip(poly, x, z) ? -d : d;
}
function segListDist(segs, x, z) {
  let d = 1e9;
  for (const s of segs) d = Math.min(d, segNear(x, z, s[0], s[1], s[2], s[3]).d);
  return d;
}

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
    const P = R.poly;
    let best = null, bd = 1e9;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const s = segNear(x, z, P[j][0], P[j][1], P[i][0], P[i][1]);
      if (s.d < bd) { bd = s.d; best = s; }
    }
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
  waterDepth(x, z) { return this.WL - this.floorAt(x, z); }
  // marsh mud: 0 = firm ground, up to ~1 in the middle of a patch
  mudAt(x, z) {
    if (!this.mudAreas) return 0;
    // the castle road is metalled: no mud on it, ditch crossing included
    if (this.roadSegs && segListDist(this.roadSegs, x, z) < 3.4) return 0;
    let d = 0;
    for (const m of this.mudAreas) {
      const dd = Math.hypot(x - m.x, z - m.z);
      if (dd < m.r) d = Math.max(d, m.depth * (1 - dd / m.r * 0.45));
    }
    return d;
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

// Marsh: a ford river (built by buildRiver with ford parameters) plus broad patches of
// deep mud on both banks and in the shallows. Mud is a movement effect only (stage.mudAt,
// applied in World.maxSpeed / moveMount): it does not change the height field.
function buildMarsh(st) {
  const S = st.S;
  st.mudAreas = [];
  const spots = [[-120, -34], [-40, -30], [50, -36], [130, -28], [-90, 34], [0, 30], [90, 38], [-170, 0], [170, -4], [-20, -58], [60, 60], [-60, -64]];
  for (const [x, z] of spots) st.mudAreas.push({ x: x * S, z, r: randRange(13, 25), depth: randRange(0.65, 1) });
}

// Frozen river: an ice sheet over the whole channel (the bridges from buildRiver stand
// above it). The sheet is a raster floor at WL - 0.08 flagged F_ICE; dynamics can crack it.
function buildIce(st) {
  st.ice = true;
  const R = st.river;
  for (let iz = 0; iz < st.rh; iz++) {
    for (let ix = 0; ix < st.rw; ix++) {
      const x = st.rx0 + (ix + 0.5) * st.res, z = st.rz0 + (iz + 0.5) * st.res;
      if (Math.abs(z - st.riverZ(x)) > R.half + 2) continue;
      let onBridge = false;
      for (const b of st.bridges) if (x > b.x0 - 1 && x < b.x1 + 1 && z > b.z0 && z < b.z1) { onBridge = true; break; }
      if (onBridge) continue;
      const i = iz * st.rw + ix;
      st.floor[i] = st.WL - 0.08; st.flags[i] = F_ICE;
    }
  }
}

// Farmland: several small hamlets, hedged fields, orchards, and a winding stream with
// three fords spread across gentle countryside (larger and more open than village).
function buildFarmland(st) {
  const S = st.S;
  st.needsNav = true;
  st.sloped = true;
  // narrow winding stream across the middle with 3 broad fords
  st.river = {
    amp: 14, freq: 0.011, half: 7.5, fordX: 0, fordHalf: 22,
    extraFords: [-Math.round(108 * S), Math.round(108 * S)],
    bed: -1.45, fordBed: -0.74,
  };
  st.WL = -0.45; st.hasWater = true;
  const rx = Math.min(440, Math.round(230 * S)), rz = Math.min(440, Math.round(180 * S));
  st.initRaster(-rx, -rz, rx, rz);
  st.villageSquare = { x: 0, z: Math.round(32 * S), r: 24 };

  const block = (x0, z0, x1, z1, h, type = 'house') => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const top = st.terrainExact(cx, cz) + h;
    st.setRect(x0, z0, x1, z1, top, F_HOUSE);
    st.structs.push({ type, x0, z0, x1, z1, h: top, roof: rand() });
  };
  // 4 small hamlets spread across the countryside (central, west, east, north-west)
  const hamlets = [
    [0, 34 * S],
    [-112 * S, -42 * S],
    [114 * S, 44 * S],
    [-96 * S, 86 * S],
  ];
  const layouts = [
    [-18, -14, 10, 8], [10, -12, 10, 9], [-20, 8, 9, 9], [12, 10, 11, 8], [-4, 18, 9, 8],
  ];
  for (const [hx, hz] of hamlets) {
    for (const [dx, dz, w, d] of layouts) {
      if (rand() < 0.12) continue;
      const x0 = hx + dx + randRange(-1.5, 1.5), z0 = hz + dz + randRange(-1.5, 1.5);
      if (Math.abs(z0 + d / 2 - st.riverZ(x0 + w / 2)) < 14) continue;
      block(x0, z0, x0 + w, z0 + d, randRange(3.4, 5.2));
    }
    // short garden fences framing each hamlet
    block(hx - 24, hz - 20, hx - 10, hz - 19, 1.0, 'fence');
    block(hx + 10, hz + 20, hx + 24, hz + 21, 1.0, 'fence');
  }
  // 3 small orchards tucked beside the hamlets
  st.trees = [];
  for (const [ox, oz] of [[-70 * S, -58 * S], [74 * S, 64 * S], [148 * S, -36 * S]]) {
    for (let gx = -1; gx <= 1; gx++) {
      for (let gz = -1; gz <= 1; gz++) {
        const x = ox + gx * 8 + randRange(-1.2, 1.2), z = oz + gz * 8 + randRange(-1.2, 1.2);
        if (Math.abs(z - st.riverZ(x)) < 13) continue;
        st.trees.push({ x, z, s: randRange(0.75, 1.15) });
        st.setRect(x - 1, z - 1, x + 1, z + 1, st.terrainExact(x, z) + 3.2, F_HOUSE);
      }
    }
  }
  // hedged fields and country lanes linking the hamlets across the 3 fords
  const roadCol = 0x8f7350;
  const ribbons = [
    { pts: [[0, -170 * S], [0, 170 * S]], w: 4.5, color: roadCol },
    { pts: [[-108 * S, -155 * S], [-108 * S, 150 * S]], w: 4.0, color: roadCol },
    { pts: [[108 * S, -155 * S], [108 * S, 150 * S]], w: 4.0, color: roadCol },
    { pts: [[-160 * S, -42 * S], [0, -34 * S], [160 * S, -40 * S]], w: 3.6, color: roadCol },
    { pts: [[-160 * S, 40 * S], [0, 34 * S], [160 * S, 44 * S]], w: 3.6, color: roadCol },
  ];
  const patches = [];
  const FIELD_COLORS = [0x77572f, 0x5d7d33, 0x6d8a3c, 0xa3945f, 0xb3a06b];
  for (let gz = -140; gz <= 130; gz += 38) {
    for (let gx = -165; gx <= 165; gx += 46) {
      if (rand() < 0.28) continue;
      const cx = (gx + randRange(-4, 4)) * S, cz = (gz + randRange(-4, 4)) * S;
      if (Math.abs(cz - st.riverZ(cx)) < 22) continue;
      let nearH = false;
      for (const [hx, hz] of hamlets) if (Math.hypot(cx - hx, cz - hz) < 34) nearH = true;
      if (nearH || Math.abs(cx) < 18) continue;
      const w = randRange(24, 34) * S, d = randRange(18, 26) * S, rot = randRange(-0.08, 0.08);
      patches.push({ cx, cz, w, d, rot, color: FIELD_COLORS[Math.floor(rand() * FIELD_COLORS.length)] });
      const cs = Math.cos(rot), sn = Math.sin(rot), hw = w / 2, hd = d / 2;
      const pt = (lx, lz) => [cx + lx * cs + lz * sn, cz - lx * sn + lz * cs];
      if (rand() < 0.65) ribbons.push({ pts: [pt(-hw, -hd), pt(hw, -hd)], w: 1.4, color: 0x44582c });
      if (rand() < 0.45) ribbons.push({ pts: [pt(-hw, -hd), pt(-hw, hd)], w: 1.4, color: 0x44582c });
    }
  }
  st.groundPaint = { ribbons, patches };
}

// Walled pass: a broad mountain valley closed by a fortified cross-wall with one gate,
// towers, inner ramps and garrison huts behind the line. Reuses siege wall/ladder/ram mechanics.
function buildWallpass(st) {
  const S = st.S;
  const halfW = Math.round(92 * S);
  const L = Math.round(108 * S); // anchored into both rocky valley shoulders
  const z0 = 16, z1 = 20, T = 4, H = 7.5;
  st.wallpass = { halfW };
  st.needsNav = true;
  st.sloped = true;
  const C = st.city = {
    L, z0, z1, zb: Math.round(120 * S), H, T, camp: false,
    keepX: 0, keepZ: Math.round(66 * S),
    wallLine: [{ x0: -halfW, z0, x1: halfW, z0, h: H, nx: 0, nz: -1, front: true }],
  };
  st.initRaster(-L - 20, z0 - 24, L + 20, C.zb + 24);
  // cross-wall rasterized across the pass, split at the central gate
  const g = { x0: -5, x1: 5, z0, z1, hp: 2200, maxHp: 2200, alive: true, cx: 0, cz: z0, h: H, base: 0 };
  st.setRect(-L, z0, L, z1, H, F_WALL);
  st.setRect(g.x0, g.z0, g.x1, g.z1, H, F_GATE);
  st.gates.push(g);
  st.structs.push({ type: 'wall', x0: -L, z0, x1: g.x0, z1, h: H, top: H, outerZ: z0, palisade: false });
  st.structs.push({ type: 'wall', x0: g.x1, z0, x1: L, z1, h: H, top: H, outerZ: z0, palisade: false });
  // 5 bastion towers along the cross-wall
  const tw = 8;
  for (const tx of [-Math.round(88 * S), -Math.round(48 * S), -11, 11, Math.round(48 * S), Math.round(88 * S)]) {
    st.setRect(tx - tw / 2, z0 - 2, tx + tw / 2, z1 + 2, H, F_TOWER);
    st.structs.push({ type: 'tower', x0: tx - tw / 2, z0: z0 - 2, x1: tx + tw / 2, z1: z1 + 2, h: H + 4, top: H + 0.05, palisade: false });
  }
  // 3 inner stair ramps behind the cross-wall
  for (const rx of [-Math.round(70 * S), -Math.round(30 * S), Math.round(36 * S)]) {
    st.setRect(rx, z1, rx + 16, z1 + 4, x => H * clamp((x - rx) / 16, 0, 1), F_RAMP);
    st.structs.push({ type: 'ramp', x0: rx, z0: z1 + 2, x1: rx + 16, z1: z1 + 2, w: 4, base: 0, h: H });
  }
  // small garrison barracks behind the wall (kept clear of the central gate road)
  for (const [bx, bz, bw, bd] of [[-46, 48, 16, 9], [30, 48, 16, 9], [-44, 68, 14, 9], [32, 68, 14, 9]]) {
    const x0 = bx * S, z0b = bz * S, x1 = (bx + bw) * S, z1b = (bz + bd) * S;
    const top = st.terrainExact((x0 + x1) / 2, (z0b + z1b) / 2) + 4.4;
    st.setRect(x0, z0b, x1, z1b, top, F_HOUSE);
    st.structs.push({ type: 'house', x0, z0: z0b, x1, z1: z1b, h: top, roof: rand() });
  }
}

// Coastal plain: long sandy shore with beached ships, low dunes, and a shallow east lagoon.
// Landing force starts ashore by the ships; defender holds the open plain inland.
function buildCoastal(st) {
  const S = st.S;
  st.coastal = {
    shore: Math.round(-135 * S),
    lagoon: { x: Math.round(122 * S), z: Math.round(-18 * S), rx: Math.round(62 * S), rz: Math.round(34 * S) },
  };
  st.WL = -0.45; st.hasWater = true; st.needsNav = true;
  // beached ships & boats lined up along the sandy shore
  for (let x = -155 * S; x <= 145 * S; x += 36 * S) {
    const bx = x + randRange(-5, 5);
    const bz = st.coastalShoreZ(bx) - randRange(4, 10);
    st.decor.push({ type: rand() < 0.72 ? 'ship' : 'boat', x: bx, z: bz, heading: randRange(-0.22, 0.22) });
  }
}

// Village: houses and fences round a square, on field-family ground. Houses are raster
// blocks (F_HOUSE) exactly like the forest's trees and the city's houses; fences are low
// blocks (1 m: over the infantry step limit, so they block, but they stop no arrows high).
function buildVillage(st) {
  st.needsNav = true;
  st.initRaster(-200, -160, 200, 180);
  const sq = st.villageSquare = { x: 0, z: 10, r: 24 };
  const block = (x0, z0, x1, z1, h, type = 'house') => {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, top = st.terrain(cx, cz) + h;
    st.setRect(x0, z0, x1, z1, top, F_HOUSE);
    st.structs.push({ type, x0, z0, x1, z1, h: top, roof: rand() });
  };
  for (let z = -104; z < 128; z += 17) {
    for (let x = -136; x < 128; x += 17) {
      const w = randRange(8, 11.5), d = randRange(8, 11), x0 = x + randRange(0, 2.5), z0 = z + randRange(0, 2.5);
      if (Math.abs(x0 + w / 2) < 8 + w / 2) continue;                       // main street (north-south)
      if (Math.abs(z0 + d / 2 - 52) < 5 + d / 2) continue;                 // cross street
      if (Math.hypot(Math.max(0, Math.abs(x0 + w / 2 - sq.x) - w / 2), Math.max(0, Math.abs(z0 + d / 2 - sq.z) - d / 2)) < sq.r + 2) continue;
      if (rand() < 0.22) continue;
      block(x0, z0, x0 + w, z0 + d, randRange(3.4, 5.4));
    }
  }
  // fences along the south edge and the square: low walls men must go round
  for (const [x0, z0, x1, z1] of [[-70, -118, -18, -117], [20, -118, 74, -117], [-52, 96, -14, 97], [16, 96, 58, 97], [-88, -40, -87, 8], [88, -30, 89, 18]]) {
    block(x0, z0, x1, z1, 1.0, 'fence');
  }
}

// Woods across the middle of the field. Every tree is a 2 m block of the raster (the size of a
// navigation cell), so men walk around trees and arrows stop in them. Open lanes and glades
// are left, so the armies must funnel through them.
function buildForest(st) {
  st.needsNav = true;
  const S = st.S, half = Math.min(470, Math.round(215 * S)), band = 36;
  st.initRaster(-half, -band - 8, half, band + 8);
  const lanes = [-0.62 * half, 0.04 * half, 0.55 * half];
  st.forestLaneX = lanes[1];
  st.forestLanes = lanes;
  const glades = [[-0.3 * half, 6, 22], [0.3 * half, -8, 20]];
  st.trees = [];
  for (let cx = -half; cx < half; cx += 2) {
    for (let cz = -band - 6; cz < band + 6; cz += 2) {
      const x = cx + 1, z = cz + 1;
      const edge = smoothstep(band, band - 12, Math.abs(z));
      if (edge <= 0) continue;
      let lane = 1e9;
      for (const l of lanes) lane = Math.min(lane, Math.abs(x - l - 4 * Math.sin(z * 0.08)));
      let open = smoothstep(6, 11, lane);
      for (const [gx, gz, gr] of glades) open = Math.min(open, smoothstep(gr * 0.8, gr * 1.15, Math.hypot(x - gx, (z - gz) * 1.3)));
      const clump = 0.5 + 0.5 * Math.sin(x * 0.07 + 1) * Math.cos(z * 0.11);
      if (rand() < 0.66 * edge * open * (0.35 + 0.65 * clump)) {
        st.trees.push({ x: x + randRange(-0.3, 0.3), z: z + randRange(-0.3, 0.3), s: randRange(0.9, 1.7) });
        st.setRect(cx, cz, cx + 2, cz + 2, st.terrain(x, z) + 3.2, F_HOUSE);
      }
    }
  }
}

// River family (the ford and river stages were removed and folded into
// these). bridge: deep water and a single wooden bridge that can be torn
// down. frozen / flood: a stone bridge, a wooden bridge and one ford.
 // marsh keeps the old all-shallows layout with deep pools.
function buildRiver(st) {
  const S = st.S, id = st.id;
  const X = Math.min(490, 420 * S);
  let half = 13, zr = 40;
  if (id === 'marsh') {
    st.river = { amp: 5, freq: 0.012, half: 22, fordX: 0, fordHalf: 1e5, bed: -1.05, fordBed: -1.05 };
    st.pools = [-0.5, -0.18, 0.2, 0.55].map(f => f * X);
    half = 22;
  } else if (id === 'bridge') {
    st.river = { amp: 4, freq: 0.012, half: 15, fordX: 0, fordHalf: -1e5, bed: -3.2, fordBed: -3.2 };
    half = 15;
  } else {
    st.river = { amp: 4, freq: 0.012, half: 13, fordX: 150 * S, fordHalf: 20, bed: -3.0, fordBed: -1.05 };
  }
  st.WL = -0.45; st.hasWater = true;
  zr = half + 30;
  st.initRaster(-X, -zr, X, zr);
  if (id === 'frozen' || id === 'flood') {
    st.stoneBridge = st.addBridge(0, 10, false);
    st.woodBridge = st.addBridge(-150 * S, 5, true);
  } else if (id === 'bridge') {
    st.woodBridge = st.addBridge(0, 6, true);
    st.pontoonXs = [-45 * S, 45 * S];
  }
}

// Harbour: the Legion has come ashore on the beaches either side of a port and must take the
// town. The basin between the landing beaches splits the attack in two; the quays and the
// warehouses round it are the defenders' line.
function buildHarbor(st) {
  const S = st.S;
  const Bw = Math.round(46 * S);
  // the whole port grows with the armies, along the coast and inland
  const Z = v => Math.round(v * S);
  const H = st.harbor = {
    shore: Z(-135), Bw, zS: Z(-182), zN: Z(-40), r: 8, E: 12, Q: 1.1, bed: -3.6, seaBed: -6,
    cope: 3.6, moleW: 9, townX: Math.round(Bw + 50 * S), townZ0: Z(-22), townZ1: Z(64), square: { x: 0, z: Z(10), r: Z(22) },
  };
  st.WL = -0.45; st.hasWater = true; st.needsNav = true;
  const X = Math.round(H.townX + 30);
  st.initRaster(-X, H.zS - H.moleW - 6, X, H.townZ1 + 10);
  // the quay coping and the mole: crisp stone tops a little above the levelled ground
  for (let iz = 0; iz < st.rh; iz++) {
    for (let ix = 0; ix < st.rw; ix++) {
      const x = st.rx0 + (ix + 0.5) * st.res, z = st.rz0 + (iz + 0.5) * st.res;
      if (z < H.zN + 4 && st.onMole(x, z)) st.floor[iz * st.rw + ix] = H.Q + 0.08;
    }
  }
  const Q = H.Q;
  const block = (x0, z0, x1, z1, h, type = 'house') => {
    st.setRect(x0, z0, x1, z1, Q + h, F_HOUSE);
    st.structs.push({ type, x0, z0, x1, z1, h: Q + h, roof: rand() });
  };
  // warehouses along the north quay, with lanes through to the town
  for (let x = -H.townX + 4; x < H.townX - 14;) {
    const len = randRange(14, 22);
    if (Math.abs(x + len / 2) < 12 + len / 2) { x += 6; continue; } // the street up from the quay
    block(x, H.townZ0 - 2, x + len, H.townZ0 + 9, randRange(4.5, 6), 'warehouse');
    x += len + randRange(5, 8);
  }
  // and along the side quays
  for (const sx of [-1, 1]) {
    for (let z = Z(-98); z < Z(-50);) {
      const len = randRange(12, 16);
      const x0 = sx > 0 ? Bw + 16 : -Bw - 28;
      block(x0, z, x0 + 12, z + len, randRange(4, 5.5), 'warehouse');
      z += len + randRange(6, 9);
    }
  }
  // the town: houses round a square, a main street up from the quay and a cross street
  const sq = H.square;
  for (let z = H.townZ0 + 16; z < H.townZ1 - 8; z += 15) {
    for (let x = -H.townX + 4; x < H.townX - 12; x += 15) {
      const w = randRange(8, 11.5), d = randRange(8, 11), x0 = x + randRange(0, 2), z0 = z + randRange(0, 2);
      if (Math.abs(x0 + w / 2) < 9 * S + w / 2) continue;                              // main street
      if (Math.abs(z0 + d / 2 - Z(42)) < 6 * S + d / 2) continue;                       // cross street
      if (Math.hypot(Math.max(0, Math.abs(x0 + w / 2 - sq.x) - w / 2), Math.max(0, Math.abs(z0 + d / 2 - sq.z) - d / 2)) < sq.r) continue;
      if (rand() < 0.12) continue;
      block(x0, z0, x0 + w, z0 + d, randRange(3.5, 5.5));
    }
  }
  // lighthouse on the western mole head
  const lx = -H.E - 7, lz = H.zS - 3;
  st.setRect(lx - 3.5, lz - 3.5, lx + 3.5, lz + 3.5, Q + 14, F_HOUSE);
  st.structs.push({ type: 'lighthouse', x0: lx - 3.5, z0: lz - 3.5, x1: lx + 3.5, z1: lz + 3.5, h: Q + 14 });
  // boats moored in the basin, landing boats run up on the beaches, ships riding at anchor
  for (let z = H.zN - 14; z > H.zS + 16; z -= randRange(11, 15)) {
    for (const sx of [-1, 1]) if (rand() < 0.75) st.decor.push({ type: 'boat', x: sx * (Bw - 6.5), z, heading: randRange(-0.08, 0.08) });
  }
  for (let x = -Bw + 18; x < Bw - 16; x += randRange(21, 25)) st.decor.push({ type: 'ship', x, z: H.zN - 8.5, heading: Math.PI / 2 + randRange(-0.05, 0.05) });
  // the Legion's transports ride at anchor off the landing beaches
  st.transports = [];
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const x = sx * (Bw + 70 * S + k * 72 * S), z = Math.max(-480, H.shore - 62 - (k % 2) * 14);
      st.transports.push({ x, z, side: sx < 0 ? 0 : 1 });
      st.decor.push({ type: 'ship', x, z, heading: Math.PI / 2 + randRange(-0.08, 0.08), big: true });
    }
  }
}

// Siege family: a concentric fortress on a spur (the old single-ring
// walled city, and the palisaded 'camp' folded into it, grew three
// rings). The rings are irregular polygonal traces — distorted
// octagons of varying edge lengths with bastion towers at the angles —
// terraced into a hill: a gentle approach slope climbs from the south
// plain to gate 1, while the flanks and the north fall away steeply
// past the nav step limit, and a pond fills the western valley. Gates
// stay OFFSET ring to ring (bent approach across the killing ground).
// Each inner ring has ONE sally stair on the outer face of its south
// wall (west end): the garrison's way up when it falls back, and a
// second, narrow breach for infantry once the previous ring has
// fallen — the ram is still the only way through a gate, and no stair
// exists on the outer face of ring 1, where ladders and the ram work.
// Wall tops are absolute heights (terrace + wall height); the raster
// band follows the trace, so walls step with the terraces by design.
function buildSiege(st) {
  const S = st.S;
  const P = (x, z) => [x * S, 40 + (z - 40) * S];
  const TRACES = [
    { T: 4, H: 7, terr: 6, gateCx: -36, gateW: 8, gateHp: 1850,
      poly: [[-84, 40], [52, 40], [96, 62], [110, 100], [70, 152], [-60, 156], [-108, 110], [-112, 70]] },
    { T: 4, H: 7, terr: 10, gateCx: 38, gateW: 8, gateHp: 550,
      poly: [[-48, 74], [58, 74], [88, 96], [90, 122], [52, 140], [-44, 142], [-80, 112], [-78, 88]] },
    { T: 3, H: 5.5, terr: 14.5, gateCx: -13, gateW: 6, gateHp: 150,
      poly: [[-30, 94], [34, 94], [46, 110], [40, 130], [16, 136], [-22, 136], [-38, 120], [-36, 102]] },
  ];
  const rings = TRACES.map((t, i) => {
    const poly = t.poly.map(([x, z]) => P(x, z));
    let L = 0, zS = 1e9, zN = -1e9, sx = 0, sz = 0;
    for (const [x, z] of poly) { L = Math.max(L, Math.abs(x)); zS = Math.min(zS, z); zN = Math.max(zN, z); sx += x; sz += z; }
    const cx = sx / poly.length, cz = sz / poly.length;
    const gateCx = t.gateCx * S;
    const g = {
      x0: gateCx - t.gateW / 2, x1: gateCx + t.gateW / 2, z0: zS - t.T / 2, z1: zS + t.T / 2,
      hp: t.gateHp, maxHp: t.gateHp, alive: true, cx: gateCx, cz: zS, h: t.terr + t.H, base: t.terr, ring: i,
    };
    // the southern chain: edges facing the approach (the ditch follows it)
    const southChain = [];
    for (let k = 0, j = poly.length - 1; k < poly.length; j = k++) {
      const ax = poly[j][0], az = poly[j][1], bx = poly[k][0], bz = poly[k][1];
      const mx = (ax + bx) / 2 - cx, mz = (az + bz) / 2 - cz, md = Math.hypot(mx, mz) || 1;
      if (-mz / md > 0.3) southChain.push([ax, az, bx, bz]);
    }
    return { poly, L, zS, zN, z1: zS + t.T, T: t.T, H: t.H, terr: t.terr, top: t.terr + t.H, gate: g, cx, cz, southChain, sally: null, towers: [] };
  });
  st.rings = rings;
  for (const r of rings) st.gates.push(r.gate);
  const [R1, R2, R3] = rings;
  const C = st.city = {
    L: Math.ceil(R1.L + 6), z0: R1.zS, z1: R1.zS + R1.T, zb: R1.zN, H: R1.top, T: R1.T, camp: false,
    ditchZ: R1.zS - 9, rings,
    southSpan: [Math.min(R1.poly[0][0], R1.poly[1][0]), Math.max(R1.poly[0][0], R1.poly[1][0])],
  };
  C.keepX = 0; C.keepZ = 40 + (115 - 40) * S;
  C.keepRect = { x0: -13 * S, z0: 40 + (103 - 40) * S, x1: 13 * S, z1: 40 + (129 - 40) * S };
  st.pond = { x: -178 * S, z: 40 + (102 - 40) * S, rx: 54 * S, rz: 82 * S };
  st.WL = -0.45; st.hasWater = true; st.hilly = true;
  // gate-to-gate assault corridors (their banks climb more gently)
  const [g1, g2, g3] = [R1.gate, R2.gate, R3.gate];
  st.corridors = [
    [g1.cx, g1.cz - 36 * S, g1.cx, g1.cz],
    [g1.cx, g1.cz, g2.cx, g2.cz],
    [g2.cx, g2.cz, g3.cx, g3.cz],
  ];
  st.initRaster(-Math.round(150 * S), Math.round(40 - 250 * S), Math.round(150 * S), Math.round(R1.zN + 24 * S));

  // the castle road: from the south plain up the one gentle approach to
  // gate 1, with a spur into the castle town. Painted on the ground by
  // terrain.js; in the sim it is firm ground (mudAt exempts it), so the
  // ditch crossing on the road line is a causeway, not a wallow.
  const ZX = v => 40 + (v - 40) * S;
  const roadPts = [[-16, -260], [-27, -168], [-20, -108], [-33, -52], [-38, -8], [-36, 26], [-36, 44]].map(([x, z]) => [x * S, ZX(z)]);
  const spurPts = [[-24, -140], [1, -140]].map(([x, z]) => [x * S, ZX(z)]);
  st.roadSegs = [];
  for (const pts of [roadPts, spurPts]) for (let k = 0; k + 1 < pts.length; k++) st.roadSegs.push([pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1]]);
  st.groundPaint = { ribbons: [{ pts: roadPts, w: 5.2, color: 0x8f7350 }, { pts: spurPts, w: 4, color: 0x8f7350 }], patches: [] };

  // the ditch slows like marsh mud (world.groundDrag reads stage.mudAt):
  // patches a ditch-width out from the southern chain
  st.mudAreas = [];
  for (const s of R1.southChain) {
    const len = Math.hypot(s[2] - s[0], s[3] - s[1]);
    const n = Math.max(1, Math.round(len / 13));
    for (let k = 0; k <= n; k++) {
      const px = s[0] + (s[2] - s[0]) * k / n, pz = s[1] + (s[3] - s[1]) * k / n;
      let ox = px - R1.cx, oz = pz - R1.cz;
      const ol = Math.hypot(ox, oz) || 1;
      st.mudAreas.push({ x: px + ox / ol * 9, z: pz + oz / ol * 9, r: 11, depth: 0.5 });
    }
  }

  // stairs: ramps parallel to the south walls. Inner-face ramps climb
  // from the ring's own terrace; sally stairs climb the outer face of
  // rings 2 and 3 from whatever ground lies below them.
  const rampSpecs = [];
  const innerRamp = (R, xa, xb) => {
    const z = R.zS + R.T / 2 + 2;
    rampSpecs.push({ x0: xa * S, z0: z, x1: xb * S, z1: z, w: 6, base: R.terr, top: R.top });
  };
  const sallyRamp = (R, xa, xb) => {
    const z = R.zS - R.T / 2 - 2;
    // the base is sampled OUTSIDE the ramp's south edge: the bank rises
    // toward the wall, so a centreline sample leaves the ramp's foot
    // floating above the approach ground and nav cannot step onto it
    rampSpecs.push({ x0: xa * S, z0: z, x1: xb * S, z1: z, w: 6, base: st.terrainExact(xa * S, z - 3), top: R.top });
    R.sally = { x: xb * S, z: R.zS };
  };
  innerRamp(R1, -76, -60); innerRamp(R1, -16, 0); innerRamp(R1, 28, 44);
  // sally stairs climb the outer face west-to-east and their top ends
  // land ON the south wall band at its west corner — a stair that
  // stops short of the band leaves its top hanging over the bank
  sallyRamp(R2, -72, -46); innerRamp(R2, -40, -24); innerRamp(R2, 4, 20);
  // a second sally stair on ring 2's south face, west of the gate
  // (its top lands on the gate's west flank tower): one narrow stair
  // alone cannot throughput a whole assault army in the endgame
  rampSpecs.push({ x0: 0, z0: R2.zS - R2.T / 2 - 2, x1: 24 * S, z1: R2.zS - R2.T / 2 - 2, w: 6, base: st.terrainExact(0, R2.zS - R2.T / 2 - 5), top: R2.top });
  sallyRamp(R3, -56, -28); innerRamp(R3, -10, 4);
  for (const rs of rampSpecs) st.structs.push({ type: 'ramp', x0: rs.x0, z0: rs.z0, x1: rs.x1, z1: rs.z1, w: rs.w, base: rs.base, h: rs.top });

  // houses between the rings (they feed the firestorm variant), sampled
  // inside each ward, clear of the walls, the stairs and the corridors;
  // attach a second lower wing where space allows for denser ward clusters
  const house = (x0, hz0, w, d, base, dense = false) => {
    const top = base + randRange(3.5, 6);
    st.setRect(x0, hz0, x0 + w, hz0 + d, top, F_HOUSE);
    st.structs.push({ type: 'house', x0, z0: hz0, x1: x0 + w, z1: hz0 + d, h: top, roof: rand(), dense });
  };
  const rampSegs = rampSpecs.map(r => [r.x0, r.z0, r.x1, r.z1]);
  const tryHouses = (count, zone) => {
    let placed = 0, guard = 0;
    const inWard = (px, pz, mIn, mOut) => {
      const d1 = st.ringDist(R1, px, pz), d2 = st.ringDist(R2, px, pz), d3 = st.ringDist(R3, px, pz);
      return zone === 1 ? (d1 < -mIn && d2 > mOut) : (d2 < -mIn && d3 > mOut * 0.8);
    };
    const fitsRect = (x, z, w, d) => {
      const cx = x + w / 2, cz = z + d / 2;
      if (!inWard(cx, cz, 5.5, 5.5)) return false;
      if (segListDist(st.corridors, cx, cz) < 15) return false;
      if (segListDist(rampSegs, cx, cz) < 9) return false;
      for (const [qx, qz] of [[x + 1, z + 1], [x + w - 1, z + 1], [x + 1, z + d - 1], [x + w - 1, z + d - 1]]) {
        if (!inWard(qx, qz, 3, 3)) return false;
      }
      return true;
    };
    while (placed < count && guard++ < count * 65) {
      const w = randRange(8.5, 11.5), d = randRange(8.5, 11.5);
      const x = randRange(-R1.L + 6, R1.L - 6 - w), z = randRange(R1.zS + 8, R1.zN - 8 - d);
      if (!fitsRect(x, z, w, d)) continue;
      const base = zone === 1 ? R1.terr : R2.terr;
      house(x, z, w, d, base, true);
      // attach a neighbour sharing a wall when room allows (dense terraced ward feel)
      const aw = randRange(6.5, 8.5), ad = randRange(6.5, 9);
      const ax = rand() < 0.5 ? x + w : x - aw;
      if (fitsRect(ax, z, aw, ad)) house(ax, z, aw, ad, base, true);
      placed++;
    }
  };
  tryHouses(28, 1);
  tryHouses(12, 2);

  // --- the worked landscape below the walls. A castle town (faubourg)
  // straddles the road where the slope levels out, SOUTH of the ground
  // the besiegers deploy on: attached row-house clusters and courtyard
  // plots (F_HOUSE obstacles, era-styled by the renderer, flammable in
  // the firestorm like the ward houses), a miller's hut at the pond
  // shore, an orchard, walled gardens, and roadside tombs.
  const outHouse = (x0, z0, w, d, dense = false) => {
    const wx0 = x0 * S, wz0 = ZX(z0), wx1 = (x0 + w) * S, wz1 = ZX(z0 + d);
    const top = st.terrainExact((wx0 + wx1) / 2, (wz0 + wz1) / 2) + randRange(3.4, 5.6);
    st.setRect(wx0, wz0, wx1, wz1, top, F_HOUSE);
    st.structs.push({ type: 'house', x0: wx0, z0: wz0, x1: wx1, z1: wz1, h: top, roof: rand(), dense });
  };
  // attached townhouses & small courtyard clusters around the faubourg square (asymmetric)
  outHouse(-2, -128, 10, 9); outHouse(8, -128, 8, 8, true); outHouse(16, -129, 9, 10, true);
  outHouse(24, -146, 10, 9); outHouse(25, -137, 9, 9, true); outHouse(34, -145, 8, 9, true);
  outHouse(0, -158, 11, 9); outHouse(11, -158, 8, 8, true); outHouse(19, -157, 9, 10, true);
  outHouse(-16, -152, 9, 9); outHouse(-16, -143, 8, 7, true); outHouse(-14, -124, 10, 9);
  outHouse(34, -156, 10, 9); outHouse(-40, -162, 9, 9); outHouse(-40, -153, 8, 7, true);
  outHouse(-35, -118, 9, 9); outHouse(-2, -178, 10, 9); outHouse(8, -177, 9, 8, true);
  // asymmetric eastern hamlet cluster & miller's compound at the pond shore
  outHouse(44, -126, 9, 8, true); outHouse(53, -127, 8, 9, true);
  outHouse(-138, 40, 9, 8); outHouse(-138, 32, 7, 7, true);
  // roadside tombs along the castle approach road & walled suburban gardens
  for (const [tx, tz] of [[-46, -95], [-10, -86], [-48, -62], [-18, -38], [-50, -24]]) {
    st.decor.push({ type: 'tomb', x: tx * S, z: ZX(tz), s: randRange(0.95, 1.35) });
  }
  for (const [gx, gz, gw, gd] of [[68, -124, 22, 18], [-62, -148, 20, 16], [116, -68, 22, 18]]) {
    st.decor.push({ type: 'garden', x: gx * S, z: ZX(gz), w: gw * S, d: gd * S });
  }
  // orchard rows east of the town (solid trees, like the forest's)
  st.trees = [];
  for (const tx of [52, 60, 68]) for (const tz of [-156, -148, -140, -132]) {
    const x = tx * S + randRange(-0.8, 0.8), z = ZX(tz) + randRange(-0.8, 0.8);
    st.trees.push({ x, z, s: randRange(0.75, 1.1) });
    st.setRect(x - 1, z - 1, x + 1, z + 1, st.terrainExact(x, z) + 3.2, F_HOUSE);
  }
  // fields: a patchwork on the gentle low ground south and south-east.
  // Purely visual (ground paint + hedge lines) — no nav or speed effect.
  // Nothing grows on the cleared apron under the walls, on the road, or
  // through the town; plots keep to ground that is low and near-level.
  const FIELD_COLORS = [0x77572f, 0x77572f, 0x5d7d33, 0x6d8a3c, 0xa3945f, 0xb3a06b]; // tilled, crop, fallow, stubble
  const townBox = { x0: -48, z0: -190, x1: 80, z1: -112 }; // town + orchard reservation
  for (let gz = -208; gz < -20; gz += 27) {
    for (let gx = -150; gx < 138; gx += 33) {
      if (rand() < 0.22) continue;
      const w = randRange(23, 32), d = randRange(17, 24);
      const px = gx + randRange(0, 4), pz = gz + randRange(0, 3);
      if (px < townBox.x1 && px + w > townBox.x0 && pz < townBox.z1 && pz + d > townBox.z0) continue;
      const cx = (px + w / 2) * S, cz = ZX(pz + d / 2);
      if (st.ringDist(R1, cx, cz) < 36 * S) continue; // the glacis stays clear
      let clear = segListDist(st.roadSegs, cx, cz) > (Math.min(w, d) / 2 + 9) * S;
      for (const [qx, qz] of [[px, pz], [px + w, pz], [px, pz + d], [px + w, pz + d]]) {
        if (segListDist(st.roadSegs, qx * S, ZX(qz)) < 4.5 * S) clear = false;
      }
      if (!clear) continue;
      const hc = st.terrainExact(cx, cz);
      if (hc > 2.4) continue;
      if (Math.abs(st.terrainExact(cx + 8 * S, cz) - hc) > 1.7 || Math.abs(st.terrainExact(cx, cz + 8 * S) - hc) > 1.7) continue;
      const rot = randRange(-0.05, 0.05), color = FIELD_COLORS[Math.floor(rand() * FIELD_COLORS.length)];
      st.groundPaint.patches.push({ cx, cz, w: w * S, d: d * S, rot, color });
      // hedge lines along the south edge (and sometimes the west)
      const cs = Math.cos(rot), sn = Math.sin(rot), hw = w * S / 2, hd = d * S / 2;
      const corner = (lx, lz) => [cx + lx * cs + lz * sn, cz - lx * sn + lz * cs]; // matches rotateY(rot) in the renderer
      if (rand() < 0.55) st.groundPaint.ribbons.push({ pts: [corner(-hw, -hd), corner(hw, -hd)], w: 1.3, color: 0x44582c });
      if (rand() < 0.3) st.groundPaint.ribbons.push({ pts: [corner(-hw, -hd), corner(-hw, hd)], w: 1.3, color: 0x44582c });
    }
  }

  // raster: stairs first, then the wall bands and gates along the traces.
  // Only the fortress bbox can hold ramps or wall bands; the rest of the
  // (now much larger) raster stays terrain, so bound the loop to it.
  const bx0 = Math.max(0, Math.floor((-R1.L - 16 - st.rx0) / st.res)), bx1 = Math.min(st.rw - 1, Math.ceil((R1.L + 16 - st.rx0) / st.res) - 1);
  const bz0 = Math.max(0, Math.floor((R1.zS - 18 - st.rz0) / st.res)), bz1 = Math.min(st.rh - 1, Math.ceil((R1.zN + 12 - st.rz0) / st.res) - 1);
  for (let iz = bz0; iz <= bz1; iz++) {
    for (let ix = bx0; ix <= bx1; ix++) {
      const x = st.rx0 + (ix + 0.5) * st.res, z = st.rz0 + (iz + 0.5) * st.res;
      const i = iz * st.rw + ix;
      for (const rs of rampSpecs) {
        const s = segNear(x, z, rs.x0, rs.z0, rs.x1, rs.z1);
        if (s.d <= rs.w / 2) { st.floor[i] = rs.base + (rs.top - rs.base) * s.t; st.flags[i] = F_RAMP; }
      }
      for (const R of rings) {
        const d = st.ringDist(R, x, z);
        if (Math.abs(d) <= R.T / 2) {
          st.floor[i] = R.top;
          const g = R.gate;
          st.flags[i] = (x >= g.x0 && x <= g.x1 && z >= g.z0 && z <= g.z1) ? F_GATE : F_WALL;
        }
      }
    }
  }
  // bastion towers at the angles, mid-edge towers on the long faces,
  // and a pair flanking each gate
  for (const R of rings) {
    const size = R === R3 ? 6 : 8;
    const addTower = (x, z) => {
      if (R.towers.some(t => Math.hypot(t.x - x, t.z - z) < size + 5)) return;
      R.towers.push({ x, z, size });
    };
    for (const [x, z] of R.poly) addTower(x, z);
    const P = R.poly;
    for (let k = 0, j = P.length - 1; k < P.length; j = k++) {
      const ax = P[j][0], az = P[j][1], bx = P[k][0], bz = P[k][1];
      if (Math.hypot(bx - ax, bz - az) > 52) addTower((ax + bx) / 2, (az + bz) / 2);
    }
    addTower(R.gate.cx - (R.gate.x1 - R.gate.x0) / 2 - 10, R.zS);
    addTower(R.gate.cx + (R.gate.x1 - R.gate.x0) / 2 + 10, R.zS);
    for (const t of R.towers) {
      st.setRect(t.x - size / 2, t.z - size / 2, t.x + size / 2, t.z + size / 2, R.top, F_TOWER);
      st.structs.push({ type: 'tower', x0: t.x - size / 2, z0: t.z - size / 2, x1: t.x + size / 2, z1: t.z + size / 2, h: R.top + 4, top: R.top + 0.05, palisade: false });
    }
  }
  // wall meshes: one segment per trace edge, the gate edge split at the gate
  for (const R of rings) {
    const P = R.poly;
    for (let k = 0, j = P.length - 1; k < P.length; j = k++) {
      const ax = P[j][0], az = P[j][1], bx = P[k][0], bz = P[k][1];
      const mx = (ax + bx) / 2 - R.cx, mz = (az + bz) / 2 - R.cz, ml = Math.hypot(mx, mz) || 1;
      const out = [mx / ml, mz / ml];
      const emit = (x0, z0, x1, z1) => {
        if (Math.hypot(x1 - x0, z1 - z0) > 1) st.structs.push({ type: 'wallseg', x0, z0, x1, z1, T: R.T, top: R.top, out });
      };
      if (Math.abs(az - R.zS) < 0.01 && Math.abs(bz - R.zS) < 0.01) {
        const g = R.gate, lo = Math.min(ax, bx), hi = Math.max(ax, bx);
        emit(lo, az, g.x0, az);
        emit(g.x1, az, hi, az);
      } else emit(ax, az, bx, bz);
    }
  }
}
