// Static structures of a stage in the battlefield's architecture: town houses,
// curtain walls, towers, gates, stairs, citadel, tombs, gardens and quays.
// Collects everything into one building kit; the raster is never touched.
import { M } from './build-kit.js';
import { BUILD as BASE, plotRandom, pickOf, shade } from './buildings.js';
import { MORE, yardThings } from './buildings-more.js';
import { beacon, curtain, fence, gatehouse, keep, tower } from './fort.js';
import { boat, ship } from './ships.js';

const BUILD = { ...BASE, ...MORE };
const mid = s => [(s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2];
const HEADROOM = 2.4; // lowest eave above the ground outside

function nearestOnSegs(segs, x, z) {
  let best = null, bd = 1e18;
  for (const [ax, az, bx, bz] of segs) {
    const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    const px = ax + dx * t, pz = az + dz * t, d = (px - x) ** 2 + (pz - z) ** 2;
    if (d < bd) { bd = d; best = [px, pz]; }
  }
  return best;
}

export function buildSettlement(kit, st, A) {
  const Y = (x, z) => st.terrain(x, z);
  const sq = st.villageSquare || (st.harbor && st.harbor.square);
  const streets = [...(st.corridors || []), ...(st.roadSegs || [])];
  const houses = st.structs.filter(s => s.type === 'house');

  // the settlement's monument: the plot by the square, or the largest ward plot
  let civic = null;
  if (sq || st.kind === 'siege') {
    let best = -1e9;
    for (const s of houses) {
      const [cx, cz] = mid(s), area = (s.x1 - s.x0) * (s.z1 - s.z0);
      if (!sq && !(s.dense && st.rings && st.ringDist(st.rings[0], cx, cz) < 0)) continue;
      const v = sq ? area * 0.12 - Math.hypot(cx - sq.x, cz - sq.z) : area;
      if (v > best) { best = v; civic = s; }
    }
  }

  const raise = (s, list) => {
    const [cx, cz] = mid(s), w = s.x1 - s.x0, d = s.z1 - s.z0, r = plotRandom(cx, cz);
    const hs = [Y(s.x0, s.z0), Y(s.x1, s.z0), Y(s.x0, s.z1), Y(s.x1, s.z1)];
    const g = Math.min(Math.max(...hs), s.h - HEADROOM), y0 = Math.min(...hs) - 1.4;
    // front towards the square or the nearest street; the long side is the front
    const to = sq ? [sq.x, sq.z] : streets.length ? nearestOnSegs(streets, cx, cz) : [0, cz];
    const rot = w >= d ? (to[1] > cz ? 0 : Math.PI) : (to[0] > cx ? Math.PI / 2 : -Math.PI / 2);
    kit.tag = s;
    const b = { w: Math.max(w, d), d: Math.min(w, d), g, y0, top: s.h, r, A }, at = kit.at(cx, cz, rot);
    if (s === civic) BUILD[A.civic](at, b);
    else {
      // no two neighbours alike where the choice allows it
      let kind = typeof list === 'string' ? list : pickOf(list, r);
      const near = built.filter(q => Math.hypot(q.x - cx, q.z - cz) < 26).map(q => q.kind);
      for (let k = 0; k < 3 && typeof list !== 'string' && near.slice(-2).includes(kind); k++) kind = pickOf(list, r);
      built.push({ x: cx, z: cz, kind });
      // half the houses are built the other way round
      const p = r() < 0.5 ? at : (k, x, y, z, w2, h, d2, c, surf, a = 0) => at(k, -x, y, z, w2, h, d2, c, surf, -a);
      BUILD[kind](p, b);
      if (s.type === 'house') yardThings(p, b);
    }
    kit.tag = null;
  };

  const built = [];
  let ti = 0;
  for (const s of st.structs) {
    const [cx, cz] = mid(s);
    if (s.type === 'house') raise(s, (st.kind === 'siege' && s.dense && A.town) || A.homes);
    else if (s.type === 'warehouse') raise(s, A.ware);
    else if (s.type === 'fence') {
      const w = s.x1 - s.x0, d = s.z1 - s.z0, y = Y(cx, cz);
      fence(kit.at(cx, cz, w >= d ? 0 : Math.PI / 2), A, Math.max(w, d), y, s.h - y);
    } else if (s.type === 'wallseg') {
      const len = Math.hypot(s.x1 - s.x0, s.z1 - s.z0), T = s.T;
      const ground = Y(cx, cz), base = Math.min(ground, Y(cx + s.out[0] * 4, cz + s.out[1] * 4)) - 3.5;
      // outward normal: perpendicular to the segment, on the `out` side
      let nx = -(s.z1 - s.z0) / len, nz = (s.x1 - s.x0) / len;
      if (nx * s.out[0] + nz * s.out[1] < 0) { nx = -nx; nz = -nz; }
      curtain(kit.at(cx, cz, Math.atan2(nx, nz)), A, len, T, s.top, base, Y(cx + nx * T, cz + nz * T), A.wall[ti % 3]);
    } else if (s.type === 'wall') {
      const n = Math.max(1, Math.round((s.x1 - s.x0) / 24)); // in lengths, so the footing follows the valley side
      for (let k = 0; k < n; k++) {
        const len = (s.x1 - s.x0) / n, x = s.x0 + len * (k + 0.5), g = Y(x, s.z0 - 1);
        if (g < s.top - 0.5) curtain(kit.at(x, cz, Math.PI), A, len, s.z1 - s.z0, s.top, Math.min(g, 0) - 2.5, g, A.wall[k % 3]);
      }
    } else if (s.type === 'tower') {
      const g = Math.min(Y(s.x0, s.z0), Y(s.x1, s.z0), Y(s.x0, s.z1), Y(s.x1, s.z1));
      let rot = Math.PI; // outward, by the nearest wall face
      if (st.kind === 'siege') {
        let bd = 1e9;
        for (const q of st.structs) if (q.type === 'wallseg') {
          const p = nearestOnSegs([[q.x0, q.z0, q.x1, q.z1]], cx, cz), dd = Math.hypot(p[0] - cx, p[1] - cz);
          if (dd < bd - 0.01) { bd = dd; rot = Math.abs(q.out[0]) > Math.abs(q.out[1]) ? Math.sign(q.out[0]) * Math.PI / 2 : q.out[1] > 0 ? 0 : Math.PI; }
        }
      }
      tower(kit.at(cx, cz, rot), A, s.x1 - s.x0, s.top, g - 3.5, g, ti++);
    } else if (s.type === 'ramp') stairway(kit, A, s);
    else if (s.type === 'keep' || s.type === 'tenshu') {
      if (A.keep) keep(kit.at(cx, cz, Math.PI), A, s.x1 - s.x0, s.z1 - s.z0, Y(cx, cz));
    } else if (s.type === 'lighthouse') beacon(kit.at(cx, cz, 0), A, s.x1 - s.x0, st.harbor.Q + 0.08);
  }
  for (const g of st.gates) gatehouse(kit.at((g.x0 + g.x1) / 2, (g.z0 + g.z1) / 2, Math.PI), A, g.x1 - g.x0, g.z1 - g.z0, g.h !== undefined ? g.h : st.city.H, g.base || 0);

  for (const d of st.decor) {
    if (d.type === 'tomb') tomb(kit.at(d.x, d.z, plotRandom(d.x, d.z)() * 6), A, Y(d.x, d.z), d.s || 1.15);
    else if (d.type === 'garden') garden(kit, A, d, Y);
    else if (d.type === 'boat' || d.type === 'ship') {
      const sn = Math.sin(d.heading), cs = Math.cos(d.heading);
      const at = (k, x, y0, y1, w, len, c) => kit.put('box', d.x + sn * k + cs * x, y0 + st.WL, d.z + cs * k - sn * x, w, y1 - y0, len, c, M.plain, d.heading);
      if (d.type === 'boat') boat(at, A.rig); else ship(at, A.rig, d.big);
    }
  }
  if (st.harbor) harbour(kit, st, A);
}

function stairway(kit, A, s) {
  const dx = s.x1 - s.x0, dz = s.z1 - s.z0, len = Math.hypot(dx, dz) || 1, base = s.base || 0, n = 12;
  const p = kit.at((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2, Math.atan2(-dz, dx));
  const wood = A.wallS === M.log;
  for (let k = 0; k < n; k++) {
    const h = (s.h - base) * (k + 0.5) / n;
    p('box', len * ((k + 0.5) / n - 0.5), base - 1.5, 0, len / n + 0.02, h + 1.5, s.w, wood ? 0x8a6a44 : shade(A.wall[k % 2], 0.95), wood ? M.plank : A.wallS === M.earth ? M.brick : M.block);
  }
}

function tomb(p, A, y, s) {
  const c = shade(A.stone, 0.9), g = A.gate;
  if (g === 'yaguramon') { // stacked five-ring stone
    p('box', 0, y - 0.6, 0, 2.2 * s, 0.9, 2.2 * s, c, M.rubble); p('box', 0, y + 0.3, 0, 0.9 * s, 0.7 * s, 0.9 * s, c);
    p('onion', 0, y + 0.95 * s, 0, 0.9 * s, 0.8 * s, 0.9 * s, c); p('flare', 0, y + 1.6 * s, 0, 1.2 * s, 0.4 * s, 1.2 * s, c); p('onion', 0, y + 1.95 * s, 0, 0.4 * s, 0.5 * s, 0.4 * s, c);
  } else if (g === 'pavilion') { // grass mound with an inscribed stele
    p('dome', 0, y - 0.3, -1.2 * s, 4.2 * s, 2 * s, 4.2 * s, 0x6f7f45, M.earth); p('box', 0, y - 0.3, 1.5 * s, 1.3 * s, 0.7, 0.9 * s, c); p('box', 0, y + 0.3, 1.5 * s, 0.85 * s, 1.8 * s, 0.25, c); p('gable', 0, y + 0.3 + 1.8 * s, 1.5 * s, 1.2 * s, 0.35, 0.6, A.roof[0], M.tile);
  } else if (g === 'timber') p('taper', 0, y - 0.5, 0, 1.1 * s, 3.2 * s, 0.5 * s, 0x86837a, M.plain); // runestone
  else if (g === 'twin') { // wayside cross
    for (let k = 0; k < 3; k++) p('box', 0, y - 0.4 + k * 0.35, 0, (2.4 - k * 0.6) * s, 0.4, (2.4 - k * 0.6) * s, c, M.block);
    p('box', 0, y + 0.9, 0, 0.3, 2.6 * s, 0.3, c); p('box', 0, y + 0.9 + 1.7 * s, 0, 1.3 * s, 0.3, 0.28, c);
  } else if (g === 'ottoman') { // turbe
    p('cyl', 0, y - 0.6, 0, 2.8 * s, 0.6 + 2 * s, 2.8 * s, A.wall[0], M.block); p('dome', 0, y + 2 * s, 0, 3 * s, 1.4 * s, 3 * s, A.lead); p('box', 0, y, 1.35 * s, 0.7 * s, 1.5 * s, 0.2, 0x2a221c);
  } else if (g === 'rajput') { p('taper', 0, y - 0.6, 0, 3 * s, 1.4, 3 * s, A.wall[1], M.block); for (const x of [-1, 1]) for (const z of [-1, 1]) p('box', x * 0.85 * s, y + 0.8, z * 0.85 * s, 0.22, 1.5 * s, 0.22, c); p('onion', 0, y + 0.8 + 1.5 * s, 0, 2.5 * s, 1.6 * s, 2.5 * s, A.trim); } else { // roadside monument with a low pyramid or gable
    p('box', 0, y - 0.8, 0, 2.6 * s, 0.8 + 0.65 * s, 2.6 * s, c, M.block); p('box', 0, y + 0.65 * s, 0, 1.8 * s, 1.55 * s, 1.8 * s, A.house[0], M.plaster);
    p('box', 0, y + 1.0 * s, 0.9 * s, 0.9 * s, 0.7 * s, 0.1, c); p(A.tower === 'roman' ? 'pyr' : 'gable', 0, y + 2.2 * s, 0, 2.1 * s, 1.1 * s, 2.1 * s, A.stone);
  }
}

// a walled kitchen garden: beds, fruit bushes and a gate gap to the road
function garden(kit, A, d, Y) {
  for (const [x, z, len, rot] of [[0, -d.d / 2, d.w, 0], [0, d.d / 2, d.w, 0], [-d.w / 2, 0, d.d, Math.PI / 2], [d.w / 2, 0, d.d, Math.PI / 2]]) {
    const n = Math.max(2, Math.round(len / 6));
    for (let k = 0; k < n; k++) {
      const u = len * ((k + 0.5) / n - 0.5), px = d.x + x + (rot ? 0 : u), pz = d.z + z + (rot ? u : 0);
      if (z < 0 && k === n >> 1) continue; // the way in
      fence(kit.at(px, pz, rot), A, len / n + 0.05, Y(px, pz), 0.95);
    }
  }
  const r = plotRandom(d.x, d.z);
  for (let z = -d.d / 2 + 2; z < d.d / 2 - 1.5; z += 1.9) for (let x = -d.w / 2 + 2.5; x < d.w / 2 - 2; x += 2.6) {
    if (Math.abs(x) < 1) continue;
    const y = Y(d.x + x, d.z + z), bush = r() < 0.16;
    kit.put('box', d.x + x, y - 0.3, d.z + z, 2.4, 0.42, 1.1, 0x5a452c, M.plain);
    if (r() < 0.85) kit.put(bush ? 'dome' : 'box', d.x + x, y + 0.1, d.z + z, bush ? 1.3 : 2.1, bush ? 1.3 : 0.28 + r() * 0.2, bush ? 1.3 : 0.6, [0x5f7f36, 0x6f8f42, 0x4f7034][Math.floor(r() * 3)], M.thatch);
  }
}

const crates = (kit, x, z, y, r) => {
  kit.put('box', x, y, z, 1, 0.9, 1, 0x8a6840, M.plank, r() * 0.4); kit.put('box', x + 1.05, y, z + 0.15, 0.85, 0.76, 0.85, 0x765634, M.plank, r() * 0.5);
  kit.put('cyl', x - 0.8, y, z + 0.2, 0.6, 0.9, 0.6, r() < 0.5 ? 0x6e4a2c : 0xa86440, M.plain);
};

// stone quay round the basin, the mole, cranes and quayside goods
function harbour(kit, st, A) {
  const H = st.harbor, Q = H.Q, top = Q + 0.08, cz = (H.zS + H.zN) / 2, hz = (H.zN - H.zS) / 2;
  const r = plotRandom(H.zS, H.zN), stone = () => A.wallS === M.log ? 0x8a8474 : pickOf(A.wall, r);
  const surf = A.wallS === M.rubble || A.wallS === M.log ? M.rubble : M.block;
  // walk the basin outline offset by o: f(x, z, heading, length) for each 2 m piece
  const outline = (o, f) => {
    const R = H.r + o, ax = H.Bw - H.r, az = hz - H.r, pts = [];
    const seg = (x0, z0, x1, z1) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 2)); for (let i = 0; i < n; i++) pts.push([x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n]); };
    const arc = (cx, c2, a0) => { const n = Math.max(2, Math.round(R * 0.8)); for (let i = 0; i < n; i++) { const a = a0 - (Math.PI / 2) * i / n; pts.push([cx + Math.cos(a) * R, c2 + Math.sin(a) * R]); } };
    // clockwise seen from above: north edge, NE corner, east edge, SE, south, SW, west, NW
    seg(-ax, cz + az + R, ax, cz + az + R); arc(ax, cz + az, Math.PI / 2);
    seg(ax + R, cz + az, ax + R, cz - az); arc(ax, cz - az, 0);
    seg(ax, cz - az - R, -ax, cz - az - R); arc(-ax, cz - az, -Math.PI / 2);
    seg(-ax - R, cz - az, -ax - R, cz + az); arc(-ax, cz + az, Math.PI);
    for (let i = 0; i < pts.length; i++) {
      const [x0, z0] = pts[i], [x1, z1] = pts[(i + 1) % pts.length];
      f((x0 + x1) / 2, (z0 + z1) / 2, Math.atan2(x1 - x0, z1 - z0), Math.hypot(x1 - x0, z1 - z0) + 0.35);
    }
  };
  // quay coping: from the water's edge to 1.5 m inland, standing on the basin floor
  const wIn = H.cope, wOut = 1.5;
  outline((wOut - wIn) / 2, (x, z, hd, len) => { if (!st.harborMouth(x, z)) kit.put('box', x, H.bed - 0.5, z, wIn + wOut, top - H.bed + 0.5, len, stone(), surf, hd); });
  // the mole: the same stones carried on out to sea round the seaward end of the basin
  outline((wOut + H.moleW) / 2, (x, z, hd, len) => { if (!st.harborMouth(x, z) && z <= st.shoreZ(x) + 4) kit.put('box', x, H.seaBed, z, H.moleW - wOut, top - H.seaBed, len, stone(), surf, hd); });
  outline(-H.cope + 0.5, (x, z, hd) => { if (!st.harborMouth(x, z) && r() < 0.25) kit.put('cyl', x, top, z, 0.35, 0.7, 0.35, 0x5a4a3a, M.plain, hd); });
  for (const s of st.structs) if (s.type === 'warehouse') {
    crates(kit, s.x0 + 1.4, s.z0 - 1.9, Q, r);
    if (s.x1 - s.x0 > 13) crates(kit, s.x1 - 2.2, s.z0 - 1.9, Q, r);
  }
  for (const sx of [-1, 1]) { // treadwheel cranes on the north quay
    const x = sx * (H.Bw - 11), z = H.zN + 2.4;
    kit.put('box', x, top, z, 1.8, 0.7, 1.8, 0x7c7468, M.block); kit.put('box', x, top + 0.5, z, 0.38, 5.4, 0.38, 0x5c3e24);
    kit.put('box', x, top + 5.05, z - 2.1, 0.3, 0.3, 4.8, 0x6e4e2e); kit.put('box', x, top + 2.1, z - 4.1, 0.1, 3, 0.1, 0x9a8a60);
  }
  const q = H.square, sr = q.r * 0.62;
  for (const [dx, dz] of [[-sr, -sr], [sr, -sr], [-sr, sr], [sr, sr]]) kit.put('box', q.x + dx, Q, q.z + dz, 2.4, 0.64, 0.7, A.stone, M.block, Math.atan2(dx, dz));
}
