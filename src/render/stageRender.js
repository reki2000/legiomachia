// Meshes for stage structures (walls, towers, gate, houses, bridges) and the
// per-frame parts that move or appear during the battle (ladders, stakes, pontoons, debris).
import * as THREE from 'three';
import { rand, setSeed } from '../util.js';
import { col } from './segments.js';
import { ARCH } from './arch.js';
import { Kit, M } from './build-kit.js';
import { shade } from './buildings.js';
import { gateDoors } from './fort.js';
import { buildSettlement } from './settlement.js';
import { Grove, landOf, pickSpecies } from './land.js';
import { ladderPose } from '../sim/wall-geometry.js';

const C_RED_FLAG = col(0xc03030), C_BLUE_FLAG = col(0x3a5ac8), C_NEUTRAL = col(0xcfc8b0);
const C_HULL = col(0x4e3420), C_WOOD = col(0x6e4e2e), C_WOOD2 = col(0x8a6a40), C_ROPE = col(0x9a8a60), C_DARK = col(0x3a2a1a);
const C_FIRE = col(0xff7a26), C_ROCK = col(0x8a8478);

export class StageRenderer {
  constructor(scene, stage) {
    this.stage = stage;
    this.group = new THREE.Group();
    scene.add(this.group);
    setSeed(777);
    // everything built stands in the battlefield's own architecture (see arch.js)
    const A = ARCH[stage.arch] || ARCH.rome;
    this.kit = new Kit();
    buildSettlement(this.kit, stage, A);
    this.kit.build(this.group);
    // the breakable doors are a small kit of their own per gate, hidden when it falls
    this.gateMeshes = stage.gates.map(g => {
      const grp = new THREE.Group(), k = new Kit(), top = g.h !== undefined ? g.h : stage.city.H, base = g.base || 0;
      gateDoors(k.at((g.x0 + g.x1) / 2, (g.z0 + g.z1) / 2, Math.PI), A, g.x1 - g.x0, g.z1 - g.z0, top - base, base);
      k.build(grp); this.group.add(grp);
      return { g, meshes: [grp], broken: false };
    });
    this.bridgeGroups = new Map();
    if (stage.river) for (const b of stage.bridges) {
      const grp = this.buildBridge(b, A);
      this.group.add(grp);
      this.bridgeGroups.set(b, grp);
    }
    if (stage.trees && stage.trees.length) this.buildForest(stage.trees);
  }
  buildBridge(b, A) {
    const { stage } = this, grp = new THREE.Group(), k = new Kit(), stone = A.wallS === M.log ? 0x8a8474 : A.stone;
    for (let z = b.z0; z < b.z1; z += 2) {
      const zc = z + 1, h = b.deck(b.cx, zc);
      if (b.wood) {
        k.bounds(b.x0, h - 0.25, z + 0.05, b.x1, h, z + 1.95, 0x7a5a38, M.plank);
        if (Math.abs(zc - b.zc) < stage.river.half + 1 && Math.round(z) % 4 === 0) for (const x of [b.x0 + 0.2, b.x1 - 0.6]) k.bounds(x, stage.WL - 3, zc - 0.2, x + 0.4, h, zc + 0.2, 0x5a4028);
        for (const x of [b.x0, b.x1 - 0.15]) { k.bounds(x, h + 0.75, z, x + 0.15, h + 0.9, z + 2, A.trim); k.bounds(x, h, z, x + 0.15, h + 0.8, z + 0.18, 0x6a4a2a); }
      } else {
        k.bounds(b.x0, h - 1.0, z, b.x1, h, z + 2, shade(stone, 0.92), M.block);
        for (const x of [b.x0, b.x1 - 0.5]) k.bounds(x, h, z, x + 0.5, h + 0.8, z + 2, stone, M.block);
      }
    }
    // piers with cutwaters
    if (!b.wood) for (const dz of [-6, 0, 6]) {
      const y1 = b.deck(b.cx, b.zc + dz) - 0.9;
      k.bounds(b.x0 + 0.5, -4, b.zc + dz - 1.2, b.x1 - 0.5, y1, b.zc + dz + 1.2, shade(stone, 0.85), M.block);
      for (const x of [b.x0 + 0.4, b.x1 - 0.4]) k.put('box', x, -4, b.zc + dz, 1.7, y1 + 2.6, 1.7, shade(stone, 0.8), M.block, Math.PI / 4);
    }
    k.build(grp);
    return grp;
  }
  buildForest(trees) {
    const land = landOf(this.stage.arch), grove = new Grove(land, rand);
    for (const t of trees) {
      const y = this.stage.terrain(t.x, t.z) - 0.2, s = t.s * 0.85;
      let sp = pickSpecies(land, rand());
      if (sp === 'scrub' || sp === 'agave') sp = 'broad'; // every one of these stops men and arrows
      grove.tree(sp, t.x, y, t.z, s, t.s * (0.85 + rand() * 0.35));
      if (rand() < 0.12) {
        const a = rand() * 6.28, d = 0.6 + rand() * 0.8;
        grove.shrub(t.x + Math.cos(a) * d, y + 0.35, t.z + Math.sin(a) * d, 0.9 + rand() * 0.7, 0.22 + rand() * 0.06, 0.38, 0.27);
      }
    }
    grove.build(this.group);
  }
  // landing boats: hull and oars (the men, horses and oarsmen are drawn by the body renderer)
  emitLanding(box, world, visible) {
    const WL = this.stage.WL;
    for (const b of world.landing.boats) {
      if (!visible(b.x, WL, b.z, b.len)) continue;
      const fx = Math.sin(b.heading), fz = Math.cos(b.heading), rx = fz, rz = -fx;
      const hl = b.len / 2, hw = b.width / 2;
      // hull: a flat bottom, two sides and a raised bow. The top face must stay
      // clear of the water plane: at exactly WL it z-fights the transparent
      // water sheet and the waterline band shimmers / blows out mid-ship.
      box.seg(b.x - fx * hl, WL - 0.05, b.z - fz * hl, b.x + fx * hl, WL - 0.05, b.z + fz * hl, rx, 0, rz, b.width * 0.8, 0.6, C_HULL);
      for (const s of [-1, 1]) box.seg(b.x - fx * hl * 0.9 + rx * hw * s, WL + 0.1, b.z - fz * hl * 0.9 + rz * hw * s, b.x + fx * hl * 0.9 + rx * hw * 0.6 * s, WL + 0.1, b.z + fz * hl * 0.9 + rz * hw * 0.6 * s, 0, 1, 0, 0.15, 0.7, C_WOOD);
      box.seg(b.x + fx * hl * 0.9, WL - 0.3, b.z + fz * hl * 0.9, b.x + fx * (hl + 0.4), WL + 0.8, b.z + fz * (hl + 0.4), rx, 0, rz, b.width * 0.5, 0.25, C_WOOD);
      // one oar for each oarsman (see BodyRenderer.emitRowers), sweeping while she is under way
      const rowing = b.state === 'out' || b.state === 'back';
      const sw = rowing ? Math.sin(b.oar * 2) : 0, lift = rowing ? Math.cos(b.oar * 2) * 0.3 : 0.35;
      for (const r of b.rowers) {
        // pivots on the gunwale beside the oarsman; the handle is in his hands, aft of him
        const sd = Math.sign(r.s);
        const ox = b.x + fx * r.k + rx * sd * hw, oz = b.z + fz * r.k + rz * sd * hw;
        const hx = b.x + fx * (r.k - 0.45 - sw * 0.2) + rx * sd * (hw - 0.9), hz = b.z + fz * (r.k - 0.45 - sw * 0.2) + rz * sd * (hw - 0.9);
        const ex = ox + (ox - hx) * 2.4, ez = oz + (oz - hz) * 2.4;
        box.seg(hx, WL + 0.75, hz, ex, WL - 0.25 + lift, ez, 0, 1, 0, 0.08, 0.08, C_WOOD2);
      }
    }
  }
  // structure changes (broken gate, destroyed bridge)
  sync(fire) {
    for (const gm of this.gateMeshes) {
      if (!gm.g.alive && !gm.broken) { gm.broken = true; for (const m of gm.meshes) m.visible = false; }
    }
    for (const [b, grp] of this.bridgeGroups) grp.visible = b.alive;
    // burnt-out buildings: roofless and charred, a collapsed one down to a stump
    if (fire) for (const it of fire.items) if (it.state === 2 && it.kind === 'struct' && this.kit.tagged.has(it.ref)) this.kit.char(it.ref, this.stage.flagAt(it.x, it.z) === 0);
  }

  // the engineers' stack of stakes or planks: it shrinks as the work eats it up
  emitPile(box, t, visible) {
    const s = t.pile, st = this.stage, y = st.floorAt(s.x, s.z);
    if (!visible(s.x, y, s.z, 4)) return;
    const left = t.pts ? t.pts.filter(p => !p.done).length : s.total - t.pont.len;
    const planks = s.kind === 'planks', n = Math.ceil(planks ? left / 1.2 : left), row = planks ? 5 : 8, w = planks ? 0.34 : 0.13, h = planks ? 0.09 : 0.12, L = planks ? 1.3 : 0.95;
    for (const k of [-0.7, 0.7]) box.seg(s.x - row * w * 0.55, y + 0.06, s.z + k * L, s.x + row * w * 0.55, y + 0.06, s.z + k * L, 0, 1, 0, 0.12, 0.12, C_DARK);
    for (let i = 0; i < n; i++) {
      const x = s.x + (i % row - (row - 1) / 2) * w * 1.08, yy = y + 0.17 + Math.floor(i / row) * h;
      box.seg(x, yy, s.z - L, x, yy, s.z + L, 1, 0, 0, w, h, i % 3 ? C_WOOD2 : C_WOOD);
    }
  }
  emitDynamic(S, world, visible) {
    const st = this.stage, box = S.box;
    this.sync(world.fire);
    // stakes: two crossed sharpened poles leaning at the enemy
    for (const s of st.stakes) {
      if (!s.alive || !visible(s.x, 0.6, s.z, 1.5)) continue;
      const fx = Math.sin(s.h !== undefined ? s.h : s.heading), fz = Math.cos(s.h !== undefined ? s.h : s.heading);
      const y = st.floorAt(s.x, s.z);
      const rx = -fz, rz = fx;
      for (const k of [-0.35, 0.35]) {
        box.seg(s.x - fx * 0.5 + rx * k, y - 0.1, s.z - fz * 0.5 + rz * k, s.x + fx * 0.7 - rx * k, y + 1.2, s.z + fz * 0.7 - rz * k, rx, 0, rz, 0.12, 0.12, C_WOOD2);
      }
      box.seg(s.x + rx * 0.6, y + 0.35, s.z + rz * 0.6, s.x - rx * 0.6, y + 0.35, s.z - rz * 0.6, 0, 1, 0, 0.1, 0.1, C_WOOD);
    }
    // ladders
    if (st.city) {
      for (const l of st.ladders) {
        const { ax, ay, az, bx, by, bz } = ladderPose(st, l);
        const tx = -l.nz, tz = l.nx;
        if (!visible((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, 6)) continue;
        for (const s of [-0.3, 0.3]) box.seg(ax + tx * s, ay, az + tz * s, bx + tx * s, by, bz + tz * s, tx, 0, tz, 0.09, 0.09, C_WOOD2);
        const n = 14;
        for (let i = 1; i < n; i++) {
          const t = i / n;
          const x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t;
          box.seg(x - tx * 0.3, y, z - tz * 0.3, x + tx * 0.3, y, z + tz * 0.3, 0, 1, 0, 0.05, 0.05, C_WOOD);
        }
      }
    }
    // objective markers: the flag and ring of a capture point, the line of flags at the exit
    const obj = world.objective;
    if (obj && obj.point) {
      const p = obj.point, m = obj.meter, a = Math.min(1, Math.abs(m));
      const tint = m > 0 ? C_RED_FLAG : C_BLUE_FLAG;
      const c = [C_NEUTRAL[0] + (tint[0] - C_NEUTRAL[0]) * a, C_NEUTRAL[1] + (tint[1] - C_NEUTRAL[1]) * a, C_NEUTRAL[2] + (tint[2] - C_NEUTRAL[2]) * a];
      const y = st.floorAt(p.x, p.z);
      if (visible(p.x, y + 3, p.z, p.r + 10)) {
        box.seg(p.x, y, p.z, p.x, y + 7.5, p.z, 1, 0, 0, 0.2, 0.2, C_WOOD);
        const sway = Math.sin(world.time * 2.5) * 0.25;
        box.seg(p.x, y + 7.0, p.z, p.x + 2.4, y + 7.0, p.z + sway, 0, 1, 0, 1.3, 0.05, c);
        const N = 48;
        for (let i = 0; i < N; i++) {
          const a0 = i / N * Math.PI * 2, a1 = (i + 1) / N * Math.PI * 2;
          const x0 = p.x + Math.cos(a0) * p.r, z0 = p.z + Math.sin(a0) * p.r, x1 = p.x + Math.cos(a1) * p.r, z1 = p.z + Math.sin(a1) * p.r;
          if (i % 2) continue; // dashed
          box.seg(x0, st.floorAt(x0, z0) + 0.2, z0, x1, st.floorAt(x1, z1) + 0.2, z1, 0, 1, 0, 0.35, 0.06, c);
        }
      }
    }
    if (obj && obj.exit) {
      const z = obj.exit.z;
      for (let x = -260; x <= 260; x += 10) {
        const y = st.floorAt(x, z);
        if (!visible(x, y + 2, z, 6)) continue;
        box.seg(x, y, z, x, y + 4, z, 1, 0, 0, 0.12, 0.12, C_WOOD);
        box.seg(x, y + 3.9, z, x + 1.1, y + 3.9, z, 0, 1, 0, 0.7, 0.04, C_RED_FLAG);
      }
    }
    if (world.landing) this.emitLanding(box, world, visible);
    if (world.engineering) for (const t of world.engineering.tasks) if (t.pile && !t.cancelled) this.emitPile(box, t, visible);
    // pontoon bridges: boats and planks
    for (const p of st.pontoons) {
      if (p.len <= 0) continue;
      const y = st.WL;
      for (let d = 0; d < p.len; d += 2) {
        const z = p.z0 + p.dir * (d + 1);
        if (!visible(p.x, y, z, 4)) continue;
        const ty = Math.max(st.terrain(p.x, z) + 0.05, y + 0.3);
        box.seg(p.x - p.width / 2, ty - 0.1, z, p.x + p.width / 2, ty - 0.1, z, 0, 0, 1, 1.9, 0.18, C_WOOD2);
        if (Math.floor(d) % 6 === 0 && st.terrain(p.x, z) < y - 0.3) box.seg(p.x - p.width / 2 - 0.4, y - 0.2, z, p.x + p.width / 2 + 0.4, y - 0.2, z, 0, 0, 1, 1.2, 0.6, C_DARK);
      }
    }
    // the next boat of a growing bridge is floated out alongside the deck and warped in
    for (const p of st.pontoons) if (p.len > 0 && !p.done) {
      const slot = Math.ceil(p.len / 6) * 6 + 1, k = 1 - (slot - 1 - p.len) / 6, z = p.z0 + p.dir * Math.min(slot, slot * k * 1.25), x = p.x - (p.width + 1.2) * Math.min(1, (1 - k) * 5);
      if (slot < p.total && st.terrain(x, z) < st.WL - 0.3 && visible(x, st.WL, z, 4)) box.seg(x - p.width / 2 - 0.4, st.WL - 0.05, z, x + p.width / 2 + 0.4, st.WL - 0.05, z, 0, 0, 1, 1.2, 0.6, C_DARK);
    }
    // debris
    const cache = this._dc || (this._dc = new Map());
    for (const d of world.debris) {
      if (!visible(d.x, d.y, d.z, 1)) continue;
      const cx = Math.cos(d.ax) * d.len * 0.5, cz = Math.sin(d.ax) * d.len * 0.5, cy = Math.sin(d.ax * 0.7) * d.len * 0.3;
      let c = cache.get(d.color);
      if (!c) { c = col(d.color); cache.set(d.color, c); }
      box.seg(d.x - cx, d.y - cy, d.z - cz, d.x + cx, d.y + cy, d.z + cz, 0, 1, 0, d.w, d.w * 0.6, c);
    }
    // naval: enemy war galleys, drawn like the landing boats; a plank runs to the shore (+z)
    if (st.galleys) {
      const WL = st.WL;
      for (const g of st.galleys) {
        const len = g.len || 22, wid = g.width || 5;
        if (!visible(g.x, WL, g.z, len)) continue;
        const fx = Math.sin(g.heading || 0), fz = Math.cos(g.heading || 0), rx = fz, rz = -fx;
        const hl = len / 2, hw = wid / 2;
        box.seg(g.x - fx * hl, WL - 0.05, g.z - fz * hl, g.x + fx * hl, WL - 0.05, g.z + fz * hl, rx, 0, rz, wid * 0.8, 0.6, C_HULL); // top face clear of the water plane (see emitLanding)
        for (const s of [-1, 1]) box.seg(g.x - fx * hl * 0.9 + rx * hw * s, WL + 0.1, g.z - fz * hl * 0.9 + rz * hw * s, g.x + fx * hl * 0.9 + rx * hw * 0.6 * s, WL + 0.1, g.z + fz * hl * 0.9 + rz * hw * 0.6 * s, 0, 1, 0, 0.15, 0.7, C_WOOD);
        box.seg(g.x + fx * hl * 0.9, WL - 0.3, g.z + fz * hl * 0.9, g.x + fx * (hl + 0.4), WL + 0.8, g.z + fz * (hl + 0.4), rx, 0, rz, wid * 0.5, 0.25, C_WOOD);
        box.seg(g.x, WL + 0.4, g.z, g.x, WL + 7, g.z, 1, 0, 0, 0.18, 0.18, C_DARK); // mast
        if (g.plank) box.seg(g.x, WL + 0.35, g.z + hl * 0.6, g.x, WL + 0.35, g.z + hl * 0.6 + 8, 0, 1, 0, 1.6, 0.15, C_WOOD2);
      }
    }
    // fire glow: a small flickering orange block over each burning item (first 40)
    if (world.fire) {
      let n = 0;
      for (const it of world.fire.items) {
        if (it.state !== 1) continue;
        if (++n > 40) break;
        if (!visible(it.x, 1, it.z, it.r + 4)) continue;
        const y = st.floorAt(it.x, it.z) + 0.5;
        const fl = 0.7 + 0.3 * Math.sin(world.time * 9 + it.x * 1.7 + it.z);
        box.seg(it.x, y, it.z, it.x, y + 1.3 * fl, it.z, 1, 0, 0, 0.9 * fl, 0.9 * fl, C_FIRE);
      }
    }
    // landslide: the rockfall block across the pass, until the engineers clear it
    if (st.rubble && st.rubble.alive) {
      const r = st.rubble, zm = (r.z0 + r.z1) / 2;
      if (visible((r.x0 + r.x1) / 2, 2, zm, (r.x1 - r.x0) / 2 + 4)) {
        for (let i = 0; i < 7; i++) {
          const x = r.x0 + (r.x1 - r.x0) * (i + 0.5) / 7;
          const y = st.floorAt(x, zm);
          box.seg(x, y, zm, x + 0.8, y + 1.2 + (i % 3) * 0.7, zm + 0.4, 0, 1, 0, 2.6, 2.2, C_ROCK);
        }
      }
    }
    // rubble where the gate stood
    for (const gm of this.gateMeshes) {
      if (!gm.broken || !visible(gm.g.cx || 0, 1, gm.g.z0, 8)) continue;
      const g = gm.g, gb = g.base || 0;
      for (let i = 0; i < 6; i++) {
        const x = g.x0 - 1 + (i % 3) * 0.8 + (i > 2 ? g.x1 - g.x0 : 0), z = g.z0 + 0.5 + (i % 2);
        box.seg(x, gb, z, x + 0.8, gb + 0.5 + (i % 3) * 0.3, z + 0.5, 0, 1, 0, 1.2, 0.9, C_WOOD);
      }
    }
  }
}
