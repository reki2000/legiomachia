// Stage-local builders; dispatch and terrain baking remain in stage.js.
import { smoothstep, clamp, rand, randRange } from '../../util.js';
import { L } from '../../i18n.js';
import { F_GATE, F_HOUSE, F_ICE, F_RAMP, F_TOWER, F_WALL } from '../stage-flags.js';

// Marsh: a ford river (built by buildRiver with ford parameters) plus broad patches of
// deep mud on both banks and in the shallows. Mud is a movement effect only (stage.mudAt,
// applied in World.maxSpeed / moveMount): it does not change the height field.
export function buildMarsh(st) {
  const S = st.S;
  st.mudAreas = [];
  const spots = [[-120, -34], [-40, -30], [50, -36], [130, -28], [-90, 34], [0, 30], [90, 38], [-170, 0], [170, -4], [-20, -58], [60, 60], [-60, -64]];
  for (const [x, z] of spots) st.mudAreas.push({ x: x * S, z, r: randRange(13, 25), depth: randRange(0.65, 1) });
}

// Frozen river: an ice sheet over the whole channel (the bridges from buildRiver stand
// above it). The sheet is a raster floor at WL - 0.08 flagged F_ICE; dynamics can crack it.
export function buildIce(st) {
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
export function buildFarmland(st) {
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
export function buildWallpass(st) {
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
export function buildCoastal(st) {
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
export function buildVillage(st) {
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
export function buildForest(st) {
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
export function buildRiver(st) {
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

