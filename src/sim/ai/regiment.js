import { lerp, rand, randRange } from '../../util.js';
import { W_SLING, W_XBOW, SH_NONE } from '../../anim/human.js';
import { WEAPONS, K_INF, K_DOG, K_ENG } from '../defs.js';
import { isActive, S_DOWN, S_DEAD, S_GONE } from '../agent.js';

const tmpS = { x: 0, z: 0, tx: 0, tz: 1 };

// Re-route a regiment, but keep the current route when the new one is not clearly
// shorter: two near-equal detours would otherwise be picked in turn and the whole
// unit would swing back and forth between them.
function applyPath(reg, nav, cls, p) {
  if (reg.path && p && p.length) {
    let len = 0, px = reg.ax, pz = reg.az;
    for (const q of p) { len += Math.hypot(q.x - px, q.z - pz); px = q.x; pz = q.z; }
    const rem = reg.pathEnd() - reg.pathS;
    let k = 1; while (k < reg.path.length - 1 && reg.pathL[k] <= reg.pathS) k++;
    const next = reg.path[k];
    if (len > rem * 0.85 && next && nav.raycast(reg.ax, reg.az, next.x, next.z, cls)) return;
  }
  reg.setPath(p || [{ x: reg.ax, z: reg.az }]);
}
export function updateRegiment(w, reg, dt) {
  let n = 0, sx = 0, sz = 0, eng = 0, mor = 0, sta = 0, flee = 0, fx = 0, fz = 0, fn = 0;
  for (const a of reg.agents) {
    if (!isActive(a) && a.state !== S_DOWN) continue;
    n++; sx += a.x; sz += a.z;
    mor += a.morale; sta += a.stamina;
    if (a.fleeing) flee++;
    if (a.target && a.tdist < 4) { eng++; fx += a.x; fz += a.z; fn++; }
  }
  reg.alive = n;
  const sea = reg.aboard ? reg.aboard.length : 0; // still aboard the transports
  if (n === 0) { if (!sea) { reg.order = 'dead'; reg.path = null; } return; }
  reg.cx = sx / n; reg.cz = sz / n;
  reg.engaged = eng > n * 0.12;
  { // veteran aura: each living veteran steadies the regiment slightly
    let v = 0;
    for (const a of reg.agents) if (a.stats && a.stats.trait === 'veteran' && isActive(a)) v++;
    reg.vetAura = Math.min(0.05, v * 0.004);
  }
  reg.morale = mor / n; reg.stamina = sta / n; reg.fleeFrac = flee / n;
  reg.casualty = 1 - (n + sea) / Math.max(1, reg.initial);

  reg.compactT -= dt;
  if (reg.compactT <= 0) {
    reg.compactT = 1.5;
    reg.agents = reg.agents.filter(a => a.state !== S_DEAD && a.state !== S_GONE && !a.riderless);
    let k = 0;
    reg.slotMap = [];
    for (const a of reg.agents) if (!a.skirmish) { a.slot = k; reg.slotMap[k] = a; k++; }
  }
  reg.colT -= dt;
  if (reg.colT <= 0) {
    reg.colT = 0.5; reg.updateEffCols(w.nav);
    // distance from our edge to the nearest enemy unit's edge
    let td = 1e9;
    for (const r of w.regs) {
      if (r.team === reg.team || r.alive === 0) continue;
      const d = Math.hypot(r.cx - reg.cx, r.cz - reg.cz) - (r.width + reg.width) * 0.6 - 4;
      if (d < td) td = d;
    }
    reg.threatD = td;
  }

  // rout & rally
  if (reg.order !== 'rout' && reg.initial >= 3 && reg.fleeFrac > 0.5) {
    reg.order = 'rout'; reg.path = null; reg.charging = false;
    for (const a of reg.agents) {
      // A few shield-wall men cover the retreat while they still have strength.
      if (a.behaviour === 'stalwart' && a.shield !== SH_NONE && a.nearEnemy && a.hp > a.maxHp * 0.15 && a.stamina > 0.12) continue;
      a.fleeing = true; a.morale = Math.min(a.morale, 0.1);
    }
    w.emit('rout', reg);
    // panic spreads to nearby units of the same army
    for (const r of w.regs) {
      if (r.team !== reg.team || r === reg || r.alive === 0) continue;
      if (Math.hypot(r.cx - reg.cx, r.cz - reg.cz) < 70) for (const a of r.agents) w.moraleHit(a, -0.12);
    }
  } else if (reg.order === 'rout' && reg.fleeFrac < 0.2 && n >= 3) {
    reg.order = 'hold'; reg.ax = reg.cx; reg.az = reg.cz; reg.manual = false;
    w.emit('rally', reg);
  }

  if (reg.follow) followLeader(w, reg, dt);

  const T = reg.T, nav = w.nav, cls = reg.kind === K_INF ? 0 : 1;
  let spd = 0;
  if (reg.order === 'move') {
    if (!reg.path || reg.pathVer !== nav.version || reg.pathGoal !== reg.tx + ',' + reg.tz) {
      reg.pathGoal = reg.tx + ',' + reg.tz; reg.pathVer = nav.version;
      const p = nav.findPath(reg.ax, reg.az, reg.tx, reg.tz, cls);
      reg.setPath(p || [{ x: reg.ax, z: reg.az }]);
    }
    spd = T.march;
  } else if (reg.order === 'charge') {
    const tr = reg.targetReg;
    if (!tr || tr.alive === 0 || (tr.order === 'rout' && tr.alive < 3)) {
      reg.targetReg = null; reg.order = 'hold'; reg.charging = false; reg.path = null;
      reg.ax = reg.cx; reg.az = reg.cz;
    } else {
      reg.repathT -= dt;
      const moved = !reg.pathTarget || Math.hypot(reg.pathTarget.x - tr.cx, reg.pathTarget.z - tr.cz) > 8;
      if (!reg.path || (reg.repathT <= 0 && (reg.pathVer !== nav.version || moved && !reg.noPath))) {
        reg.repathT = 3; reg.pathVer = nav.version;
        reg.pathTarget = { x: tr.cx, z: tr.cz };
        let gx = tr.cx, gz = tr.cz;
        if (reg.flank && !reg.charging) { gx = reg.flank.x; gz = reg.flank.z; }
        const p = nav.findPath(reg.ax, reg.az, gx, gz, cls);
        reg.noPath = !p;
        applyPath(reg, nav, cls, p);
      }
      const d = Math.hypot(tr.cx - reg.ax, tr.cz - reg.az) || 1;
      if (!reg.charging && d < T.chargeDist && (nav.trivial || nav.raycast(reg.ax, reg.az, tr.cx, tr.cz, cls))) {
        reg.charging = true;
        reg.cdx = (tr.cx - reg.ax) / d; reg.cdz = (tr.cz - reg.az) / d;
        for (const a of reg.agents) if (rand() < 0.6) a.cryT = randRange(0.8, 2.2);
        w.emit('charge', reg);
      }
      if (reg.charging) {
        const ex = (tr.cx - reg.ax) / d, ez = (tr.cz - reg.az) / d;
        reg.cdx = lerp(reg.cdx, ex, dt * 0.5); reg.cdz = lerp(reg.cdz, ez, dt * 0.5);
        const l = Math.hypot(reg.cdx, reg.cdz) || 1; reg.cdx /= l; reg.cdz /= l;
      }
      spd = reg.charging ? (T.run || T.max) * 0.8 : T.march;
      if (d < 3) spd = 0;
      if (reg.engaged && fn) {
        // the anchor sits just behind the fighting line, so rear ranks queue up behind it
        const lx = fx / fn - reg.cdx * 1.2, lz = fz / fn - reg.cdz * 1.2;
        reg.ax = lerp(reg.ax, lx, dt * 0.8); reg.az = lerp(reg.az, lz, dt * 0.8);
        reg.path = null; spd = 0;
        reg.turnTo(Math.atan2(tr.cx - reg.cx, tr.cz - reg.cz), dt, 0.5);
      }
    }
  } else if (reg.order === 'hold' || reg.order === 'fire') {
    if (reg.order === 'fire' && reg.targetReg) {
      const tr = reg.targetReg;
      if (tr.alive === 0) { reg.order = 'hold'; reg.targetReg = null; }
      else reg.tFacing = Math.atan2(tr.cx - reg.ax, tr.cz - reg.az);
    }
    reg.path = null;
    reg.turnTo(reg.tFacing, dt, 0.6);
  }
  if (reg.path && spd > 0) {
    // wait for stragglers: measure how far the front rank lags behind
    const lead = reg.slotMap && reg.slotMap[Math.floor(reg.effCols / 2)];
    if (lead && isActive(lead)) {
      reg.slotPos(lead.slot, tmpS);
      const lag = Math.hypot(tmpS.x - lead.x, tmpS.z - lead.z);
      if (lag > 6) spd *= 0.25; else if (lag > 3) spd *= 0.6;
    }
    reg.pathS = Math.min(reg.pathS + spd * dt, reg.pathEnd());
    reg.pointAt(reg.pathS, tmpS);
    reg.avx = (tmpS.x - reg.ax) / dt; reg.avz = (tmpS.z - reg.az) / dt;
    reg.ax = tmpS.x; reg.az = tmpS.z;
    reg.turnTo(Math.atan2(tmpS.tx, tmpS.tz), dt, 1.6);
    if (reg.pathS >= reg.pathEnd() - 0.01) {
      reg.path = null;
      if (reg.order === 'move') { reg.order = 'hold'; }
    }
  } else { reg.avx = 0; reg.avz = 0; }
  if (!reg.path && reg.order === 'hold') reg.turnTo(reg.tFacing, dt, 0.6);

  reg.braceT -= dt;
  if (reg.braceT <= 0) {
    reg.braceT = 0.5;
    reg.brace = false;
    if (reg.kind === K_INF && !reg.charging) {
      for (const r of w.regs) {
        if (r.team === reg.team || r.alive === 0 || r.kind === K_INF || r.kind === K_ENG || r.kind === K_DOG) continue;
        if (Math.hypot(r.cx - reg.cx, r.cz - reg.cz) < 45) { reg.brace = true; break; }
      }
    }
  }
  if (reg.order === 'fire') updateVolley(w, reg, dt);
}

function followLeader(w, reg, dt) {
  const L = reg.follow;
  if (!w.commanderAlive(L)) { reg.follow = null; return; }
  if (reg.order === 'charge') return;
  // follow the leader's heading slowly: he fidgets and turns on the spot, and the
  // guard must not orbit him every time he does
  reg.turnTo(L.heading, dt, 0.35);
  const fx = Math.sin(reg.facing), fz = Math.cos(reg.facing);
  reg.ax = L.x - fx * 7; reg.az = L.z - fz * 7;
  reg.tFacing = reg.facing;
  reg.order = 'hold'; reg.path = null;
}

function updateVolley(w, reg, dt) {
  const tr = reg.targetReg;
  if (!tr) return;
  reg.volleyT -= dt;
  if (reg.volleyT > 0) return;
  const W = WEAPONS[reg.T.weapon];
  const range = W.ranged ? W.ranged.range : 0;
  const d = Math.hypot(tr.cx - reg.cx, tr.cz - reg.cz);
  if (d > range) { reg.volleyT = 1; return; }
  reg.volleyT = reg.T.weapon === W_SLING ? randRange(3.5, 5) : reg.T.weapon === W_XBOW ? randRange(4.5, 6) : randRange(5.5, 7.5);
  const tgts = tr.agents;
  for (const a of reg.agents) {
    if (!isActive(a) || a.target || a.fleeing || a.job || !WEAPONS[a.weapon].ranged) continue;
    a.shootDelay = randRange(0, 0.9);
    let t = null;
    for (let k = 0; k < 4 && !t; k++) {
      const c = tgts[Math.floor(rand() * tgts.length)];
      if (c && isActive(c)) t = c;
    }
    a.shootTarget = t;
  }
  w.emit('volley', reg);
}
