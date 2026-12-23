// Era-specific siegecraft (era packs only; the Rome pack never reaches this code).
//
// Engines: a K_ENG type may carry `shot`, which replaces the onager's stone:
//   { proj, reload: [a, b], breach, flat, volley, mix, smoke }
//   breach  batter the outermost gate while it stands, then the defenders
//   flat    direct fire (bombard) instead of a lob
//   volley  missiles per discharge (hwacha), scattered over the target
//   mix     chance of a plain stone instead of `proj`
//   smoke   powder smoke at the muzzle
// Walls: a defending pack's `wallDrop` names what its men tip on ladders and gate
// parties: 'stone', 'oil' (boiling oil and water) or 'fire' (fire pots).
import { rand, randRange } from '../util.js';
import { isActive } from './agent.js';
import { K_ENG, K_INF, P_DROP, P_FIREARROW, P_POT, P_ROCK } from './defs.js';

const FRIEND_R = 11;          // hold fire on the gate while our own men are this close
const DROP_LOADS = 60;        // what a garrison has piled up on its walls
const DROP_EVERY = [5, 9];    // seconds between loads at one spot
const SCALD_R = 2.4, SCALD = [22, 48];

// outermost gate, while it stands and no friend is in the way
export function breachTarget(w, a) {
  const g = w.stage.gates[0];
  if (!g || !g.alive || a.team !== 0) return null;
  const x = (g.x0 + g.x1) / 2, z = g.z0, d = Math.hypot(x - a.x, z - a.z);
  if (d > a.T.range || d < 25) return null;
  const n = w.query(x, z - 2, FRIEND_R);
  for (let k = 0; k < n; k++) { const t = w.agents[w.qbuf[k]]; if (t.team === a.team && isActive(t)) return null; }
  // aim at the door leaves, a third of the way up
  return { x, z, y: (g.base || 0) + 1.4, vx: 0, vz: 0, kind: K_INF };
}

// fire one discharge of T.shot; t is the man or gate aimed at
export function discharge(w, a, t, atGate) {
  const S = a.T.shot, fx = Math.sin(a.heading), fz = Math.cos(a.heading), n = S.volley || 1;
  const proj = S.mix && rand() < S.mix ? P_ROCK : S.proj;
  const ox = a.x + fx * (S.flat ? 2.8 : 0.5), oz = a.z + fz * (S.flat ? 2.8 : 0.5), oy = a.y + (S.flat ? 1.5 : S.volley ? 1.8 : 5);
  for (let k = 0; k < n; k++) {
    // a volley is spread over the body of troops, not at one man
    const o = n > 1 ? { x: t.x + randRange(-9, 9), z: t.z + randRange(-9, 9), y: t.y, vx: t.vx, vz: t.vz, kind: t.kind } : t;
    w.fireMissile(ox, oy, oz, o, !S.flat, a.team, proj);
  }
  if (S.smoke && w.fx) w.fx.powder(ox, oy, oz, fx, fz, S.smoke);
  w.emit(S.flat ? 'bombard' : n > 1 ? 'rocketvolley' : 'trebuchet', { x: a.x, z: a.z, team: a.team, atGate });
  return randRange(S.reload[0], S.reload[1]);
}

export class WallDefence {
  constructor(world) {
    this.w = world;
    const p = world.eraPacks && world.eraPacks[1];
    this.kind = p && world.stage.kind === 'siege' ? p.wallDrop || 'stone' : null;
    this.loads = DROP_LOADS; this.spots = new Map();
  }
  update(dt) {
    if (!this.kind || this.loads <= 0 || this.w.phase !== 'battle') return;
    const st = this.w.stage;
    for (const l of st.ladders) if (l.state === 'up' && l.team === 0) this.spot(l, dt, l.topX - l.nx, l.topZ - l.nz, l.h, l.footX, l.footZ, l.nx, l.nz);
    for (const g of st.gates) if (g.alive) {
      const x = (g.x0 + g.x1) / 2;
      this.spot(g, dt, x, (g.z0 + g.z1) / 2, g.h, x, g.z0 - 2.2, 0, -1);
    }
  }
  // men on the wall at (tx, tz, h) over attackers at the foot (bx, bz); n points outward
  spot(key, dt, tx, tz, h, bx, bz, nx, nz) {
    const w = this.w;
    const left = (this.spots.has(key) ? this.spots.get(key) : rand() * 3) - dt;
    this.spots.set(key, left);
    if (left > 0) return;
    this.spots.set(key, 1); // look again in a second
    let man = null;
    for (let k = 0, n = w.query(tx, tz, 7); k < n; k++) {
      const a = w.agents[w.qbuf[k]];
      if (a.team === 1 && a.kind === K_INF && isActive(a) && !a.fleeing && Math.abs(a.y - h) < 1.2) { man = a; break; }
    }
    if (!man) return;
    const below = [];
    for (let k = 0, n = w.query(bx, bz, 5); k < n; k++) {
      const a = w.agents[w.qbuf[k]];
      if (a.team === 0 && isActive(a) && a.y < h - 2) below.push(a);
    }
    if (!below.length) return;
    this.spots.set(key, randRange(DROP_EVERY[0], DROP_EVERY[1]));
    this.loads--;
    const v = below[Math.floor(rand() * below.length)];
    // it leaves the parapet's outer edge above the victim
    const out = 1.6 + (v.kind === K_ENG ? 1 : 0), x = nx ? tx + nx * out : v.x, z = nz ? (nx ? tz + nz * out : bz + 0.6) : v.z;
    if (this.kind === 'oil') this.scald(v.x, v.z, h);
    else {
      const fall = Math.sqrt(2 * Math.max(1, h - v.y) / 9.8);
      w.proj.spawn(x, h + 0.6, z, (v.x - x) / fall, 0, (v.z - z) / fall, 1, this.kind === 'fire' ? P_POT : P_DROP);
    }
    w.emit('walldrop', { x: v.x, z: v.z, kind: this.kind });
  }
  scald(x, z, h) {
    const w = this.w, hit = [];
    for (let k = 0, n = w.query(x, z, SCALD_R + 1); k < n; k++) hit.push(w.agents[w.qbuf[k]]);
    for (const a of hit) {
      if (a.team !== 0 || !isActive(a) || a.y > h - 1.5) continue;
      const d = Math.hypot(a.x - x, a.z - z);
      if (d > SCALD_R + a.radius) continue;
      if (a.kind === K_INF) w.damageInf(a, randRange(SCALD[0], SCALD[1]), 0, 0, 0.6, null, 1);
      else if (a.kind === K_ENG && a.crew) { // the ram's roof sheds most of it
        const alive = a.crew.map((c, i) => (c.alive ? i : -1)).filter(i => i >= 0);
        if (alive.length && rand() < 0.6) w.damageCrew(a, alive[Math.floor(rand() * alive.length)], randRange(SCALD[0], SCALD[1]), 0, 0);
      }
    }
    if (w.fx) w.fx.steam(x, w.stage.floorAt(x, z) + 0.4, z, h);
  }
}
export const isIncendiary = shot => shot && (shot.proj === P_POT || shot.proj === P_FIREARROW);
