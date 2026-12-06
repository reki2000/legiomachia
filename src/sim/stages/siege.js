import { smoothstep, clamp, rand, randRange } from '../../util.js';
import { L } from '../../i18n.js';
import { F_GATE, F_HOUSE, F_RAMP, F_TOWER, F_WALL } from '../stage-flags.js';
import { segNear, segListDist } from '../stage-geometry.js';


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
export function buildSiege(st) {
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
