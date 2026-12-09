import { clamp, approach, wrapAngle, rand, randRange } from '../../util.js';
import { ACT_NONE, ACT_ATTACK, ACT_SHOOT } from '../../anim/human.js';
import { WEAPONS, K_INF, K_CAV, K_ELE, P_ARROW } from '../defs.js';
import { isActive, S_GONE } from '../agent.js';

import { homeZ, reembark, updateMorale, scanThreats } from './shared.js';

const tmpS = { x: 0, z: 0, tx: 0, tz: 1 };

// ======================================================================= mounted
function riderMorale(w, a, dt) {
  const r = a.crew && a.crew[0];
  if (!r) return;
  if (a.lanceCd > 0) a.lanceCd -= dt;
  a.retarget -= 0;
  if ((a.id + w.stepN) % 30 === 0) scanThreats(w, a);
  updateMorale(w, a, dt, true);
}

export function thinkCav(w, a, dt) {
  const rider = a.crew[0], reg = a.reg, T = a.T;
  if (a.riderless) {
    a.modeT += dt;
    if (a.modeT > 0.8) {
      a.modeT = 0;
      const away = w.nearestEnemyAnywhere(a, 25);
      if (away) a.dh = Math.atan2(a.x - away.x, a.z - away.z) + randRange(-0.5, 0.5);
      else a.dh = a.heading + randRange(-0.6, 0.6);
      if (Math.hypot(a.x, a.z) > 250) a.dh = Math.atan2(-a.x, -a.z);
      a.dspd = away ? 9 : Math.max(1.2, a.dspd * 0.85);
    }
    return;
  }
  riderMorale(w, a, dt);
  if (a.fleeing) { fleeMount(w, a, dt); return; }
  // horses shy away from camels
  if (T.animal === 'horse' && (a.id + w.stepN) % 20 === 0) {
    for (const r of w.camelRegs[1 - a.team] || []) {
      if (r.alive > 0 && Math.hypot(r.cx - a.x, r.cz - a.z) < 22) { const tf = a.stats.temper === 'nervous' ? 1.6 : a.stats.temper === 'bold' ? 0.5 : 1; if (rand() < 0.3 * tf) a.q.rear = 1; a.morale -= 0.02 * tf; a.dspd *= 0.7; break; }
    }
  }
  if (T.commander) { thinkCommander(w, a, dt); return; }
  if (T.skirm) { thinkHorseArcher(w, a, dt); return; }
  riderCombat(w, a, rider, dt);

  if (a.mode === 'form') {
    if (reg.order === 'charge' && reg.targetReg && (reg.charging || !reg.flank || reg.flankReached)) { a.mode = 'charge'; a.retarget = 0; a.hits = 0; }
    mountSlotSeek(w, a, dt);
    return;
  }
  if (reg.order !== 'charge') { a.mode = 'form'; return; }
  if (a.mode === 'charge') {
    a.retarget -= dt;
    if (a.lockT > 0) a.lockT -= dt;
    if ((!a.target || !w.isEnemy(a, a.target) || a.retarget <= 0) && a.lockT <= 0) {
      a.retarget = 1.2;
      let t = reg.targetReg ? w.nearestInReg(a, reg.targetReg, 260) : null;
      if (!t) t = w.nearestEnemyAnywhere(a, 200, true);
      w.setTarget(a, t);
    }
    const t = a.target;
    if (!t) { a.mode = 'form'; return; }
    const d = Math.hypot(t.x - a.x, t.z - a.z);
    if (a.lockT <= 0) {
      const lead = clamp(d / 14, 0, 1.5);
      let gx = t.x + t.vx * lead, gz = t.z + t.vz * lead;
      if (d > 20) { const p = w.steerTo(a, gx, gz, 1, dt); if (p) { gx = p[0]; gz = p[1]; } }
      a.dh = Math.atan2(gx - a.x, gz - a.z) + (a.id % 7 - 3) * 0.01;
      if (d < 14) a.lockT = 2.2;
    }
    a.dspd = T.max * a.eager * (0.7 + 0.3 * a.stamina);
    a.tdist = d;
    a.stamina = Math.max(0, a.stamina - dt * 0.012);
    const sp = Math.hypot(a.vx, a.vz);
    if ((a.hits > 0 && sp < 3.5) || (a.lockT <= 0 && d < 4)) { a.mode = 'melee'; a.modeT = randRange(3, 6); a.lockT = 0; }
  } else if (a.mode === 'melee') {
    a.modeT -= dt;
    const t = w.nearestEnemy(a, 7);
    w.setTarget(a, t);
    if (t) {
      const d = w.distTo(a, t);
      a.tdist = d;
      a.dh = Math.atan2(t.x - a.x, t.z - a.z);
      a.dspd = d > a.radius + t.radius + 1.2 ? 3 : 0.6;
    } else { a.modeT -= dt * 3; a.dspd = 2; }
    if (a.modeT <= 0 || rider.hp < 35 || a.attackers >= 4 || a.hp < a.maxHp * 0.4) {
      const r = reg.targetReg || w.nearestEnemyReg(reg);
      const dx = a.x - (r ? r.cx : a.x), dz = a.z - (r ? r.cz : a.z - 1);
      const l = Math.hypot(dx, dz) || 1;
      a.px = a.x + dx / l * 55 + randRange(-10, 10); a.pz = a.z + dz / l * 55 + randRange(-10, 10);
      a.mode = 'withdraw';
    }
  } else if (a.mode === 'withdraw') {
    const p = w.steerTo(a, a.px, a.pz, 1, dt) || [a.px, a.pz];
    a.dh = Math.atan2(p[0] - a.x, p[1] - a.z); a.dspd = T.max * 0.75;
    w.setTarget(a, null);
    a.stamina = Math.min(1, a.stamina + dt * 0.02);
    if (Math.hypot(a.px - a.x, a.pz - a.z) < 8) { a.mode = 'charge'; a.hits = 0; a.retarget = 0; }
  }
}

// commanders ride behind their troops, point, and fight only when threatened
function thinkCommander(w, a, dt) {
  const rider = a.crew[0];
  riderCombat(w, a, rider, dt);
  const e = w.nearestEnemy(a, 10);
  if (e && a.hp > a.maxHp * 0.3) {
    w.setTarget(a, e);
    a.dh = Math.atan2(e.x - a.x, e.z - a.z);
    a.dspd = w.distTo(a, e) > 3 ? 4 : 0.5;
    return;
  }
  w.setTarget(a, null);
  const p = w.steerTo(a, a.px, a.pz, 1, dt) || [a.px, a.pz];
  const d = Math.hypot(a.px - a.x, a.pz - a.z);
  a.dh = d > 2 ? Math.atan2(p[0] - a.x, p[1] - a.z) : a.faceTo || a.heading;
  a.dspd = d > 25 ? 8 : d > 2 ? Math.min(4, d * 0.5) : 0;
}

function thinkHorseArcher(w, a, dt) {
  const reg = a.reg, T = a.T, c = a.crew[0];
  if (reg.order !== 'charge' && reg.order !== 'fire') { a.mode = 'form'; mountSlotSeek(w, a, dt); crewArchery(w, a, c, dt, T.range); return; }
  a.retarget -= dt;
  if (a.retarget <= 0 || !a.target || !w.isEnemy(a, a.target)) {
    a.retarget = 1.5;
    let t = reg.targetReg ? w.nearestInReg(a, reg.targetReg, 300, false) : null;
    if (!t) t = w.nearestEnemyAnywhere(a, 250);
    w.setTarget(a, t);
  }
  const t = a.target;
  if (!t) { mountSlotSeek(w, a, dt); return; }
  const dx = t.x - a.x, dz = t.z - a.z, d = Math.hypot(dx, dz) || 1;
  if ((a.id + w.stepN) % 10 === 0) {
    const danger = a.reg.threatD < 25 ? w.nearestEnemy(a, 18) : null;
    a.nearEnemy = !!(danger && (danger.kind !== K_INF || !WEAPONS[danger.weapon].ranged));
  }
  const threat = a.nearEnemy;
  let h;
  if (threat) h = Math.atan2(-dx, -dz);                 // gallop away (Parthian shot)
  else if (d > 55) h = Math.atan2(dx, dz);              // close in
  else h = Math.atan2(dx, dz) + (a.id % 2 ? 1.35 : -1.35); // circle at range
  const p = w.steerTo(a, a.x + Math.sin(h) * 20, a.z + Math.cos(h) * 20, 1, dt);
  a.dh = p ? Math.atan2(p[0] - a.x, p[1] - a.z) : h;
  a.dspd = T.max * (threat ? 1 : 0.7);
  a.tdist = d;
  crewArchery(w, a, c, dt, T.range, t);
}

function riderCombat(w, a, c, dt) {
  if (!c.alive) return;
  c.cd -= dt;
  if (c.cd > 0 || c.st.action !== ACT_NONE) return;
  const W = WEAPONS[c.weapon];
  const R = a.radius + a.ext + W.reach + 0.8;
  if (a.reg.threatD > 20) { c.cd = 0.5; return; }
  const t = w.nearestEnemy(a, R);
  if (!t || w.distTo(a, t) > W.reach + 0.35 + a.radius + t.radius + 0.2) { c.cd = 0.25; return; }
  const dur = randRange(W.atk[0], W.atk[1]);
  c.st.start(ACT_ATTACK, dur, rand() < (c.stats ? c.stats.atkStyle[0] : 0.5) ? 0 : 1);
  c.target = t;
  c.cd = dur + randRange(0.2, 0.9);
}

function crewArchery(w, a, c, dt, range, fixed) {
  if (!c.alive) return;
  c.cd -= dt;
  if (c.cd > 0 || c.st.action !== ACT_NONE || w.phase !== 'battle') return;
  const t = fixed && isActive(fixed) && Math.hypot(fixed.x - a.x, fixed.z - a.z) < range ? fixed : w.nearestEnemyAnywhere(a, range);
  c.cd = randRange(2.2, 4.0);
  if (!t) return;
  c.target = t;
  const d = Math.hypot(t.x - a.x, t.z - a.z);
  c.st.aimPitch = d > 45 ? 0.45 : 0.1;
  // turn in the saddle
  const yaw = wrapAngle(Math.atan2(t.x - a.x, t.z - a.z) - a.heading);
  c.st.aimYaw = -clamp(yaw, -2.2, 2.2) * 0.9;
  c.st.start(ACT_SHOOT, randRange(1.1, 1.5));
}

export function crewEvent(w, a, c, act) {
  const t = c.target;
  if (!t || !isActive(t)) return;
  if (act === ACT_ATTACK) {
    const W = WEAPONS[c.weapon];
    if (w.distTo(a, t) < W.reach + 0.35 + a.radius + t.radius + 0.7) {
      w.resolveMelee(a, a.x, a.z, t, c.weapon, 0.65 + c.stats.str / 140, true);
    }
  } else if (act === ACT_SHOOT) {
    const h = a.kind === K_ELE ? 4.9 : a.kind === K_CAV ? 2.4 : 2.2;
    w.fireMissile(a.x, a.y + h, a.z, t, Math.hypot(t.x - a.x, t.z - a.z) > 45, a.team, P_ARROW);
  }
}

function mountSlotSeek(w, a, dt) {
  const reg = a.reg;
  reg.slotPos(a.slot, tmpS);
  let tx = tmpS.x, tz = tmpS.z;
  const d = Math.hypot(tx - a.x, tz - a.z);
  const regSpd = Math.hypot(reg.avx, reg.avz);
  if (d > 1.5) {
    if (d > 8) { const p = w.steerTo(a, tx, tz, 1, dt); if (p) { tx = p[0]; tz = p[1]; } }
    a.dh = Math.atan2(tx - a.x, tz - a.z);
    a.dspd = Math.min(a.T.max * 0.7, regSpd + d * 0.6);
    if (d < 5 && Math.abs(wrapAngle(a.dh - reg.facing)) > 1.2) { a.dh = reg.facing; a.dspd = regSpd * 0.5; }
  } else {
    a.dh = reg.facing; a.dspd = regSpd;
  }
  w.setTarget(a, null);
}

function fleeMount(w, a, dt) {
  const hz = homeZ(a.team);
  const p = w.steerTo(a, a.x, hz, 1, dt) || [a.x, hz];
  a.dh = Math.atan2(p[0] - a.x, p[1] - a.z);
  a.dspd = a.T.max * 0.85;
  if (Math.abs(a.z) > 320 || Math.abs(a.x) > 440) a.state = S_GONE;
  reembark(w.stage, a);
}

export function thinkEle(w, a, dt) {
  const reg = a.reg, T = a.T;
  for (let i = 1; i < a.crew.length; i++) crewArchery(w, a, a.crew[i], dt, T.range);
  a.rage = approach(a.rage, a.mode === 'charge' || a.mode === 'panic' ? 1 : 0, dt * 0.7);
  if (a.mode !== 'panic' && (a.hp < a.maxHp * 0.3 || (!a.crew[0].alive && rand() < dt * 0.1 * (a.stats.temper === 'nervous' ? 1.7 : a.stats.temper === 'bold' ? 0.45 : 1)))) {
    a.mode = 'panic'; a.modeT = 0; w.emit('trumpet', a);
  }
  if (a.mode === 'panic') {
    a.modeT -= dt;
    if (a.modeT <= 0) {
      a.modeT = randRange(1.5, 3);
      const e = w.nearestEnemyAnywhere(a, 40);
      a.dh = e ? Math.atan2(a.x - e.x, a.z - e.z) + randRange(-0.8, 0.8) : a.heading + randRange(-1, 1);
      if (Math.hypot(a.x, a.z) > 300) a.dh = Math.atan2(-a.x, -a.z);
    }
    a.dspd = T.max; return;
  }
  if (a.fleeing) { fleeMount(w, a, dt); return; }
  if (a.mode === 'form') {
    if (reg.order === 'charge' && reg.targetReg) { a.mode = 'charge'; a.retarget = 0; w.emit('trumpet', a); }
    mountSlotSeek(w, a, dt); return;
  }
  if (reg.order !== 'charge') { a.mode = 'form'; return; }
  a.retarget -= dt;
  if (a.retarget <= 0 || !a.target || !w.isEnemy(a, a.target)) {
    a.retarget = 2;
    let t = reg.targetReg ? w.nearestInReg(a, reg.targetReg, 220) : null;
    if (!t) t = w.nearestEnemyAnywhere(a, 150, true);
    w.setTarget(a, t);
    if (!t) { a.mode = 'form'; return; }
  }
  const t = a.target;
  const p = w.steerTo(a, t.x, t.z, 1, dt) || [t.x, t.z];
  a.dh = Math.atan2(p[0] - a.x, p[1] - a.z);
  const d = Math.hypot(t.x - a.x, t.z - a.z);
  a.dspd = T.max * a.eager * (d < 60 || reg.charging ? 1 : 0.4);
  a.tdist = d;
}

export function thinkChr(w, a, dt) {
  const reg = a.reg, T = a.T;
  crewArchery(w, a, a.crew[1], dt, T.range);
  const driver = a.crew[0];
  if (!driver.alive) { a.dspd = Math.max(0, a.dspd - dt * 1.5); a.dh = a.heading; return; }
  riderMorale(w, a, dt);
  if (a.fleeing) { fleeMount(w, a, dt); return; }
  if (a.mode === 'form') {
    if (reg.order === 'charge' && reg.targetReg) { a.mode = 'charge'; a.px = NaN; }
    mountSlotSeek(w, a, dt); return;
  }
  if (reg.order !== 'charge') { a.mode = 'form'; return; }
  let dx = a.px - a.x, dz = a.pz - a.z;
  if (a.px !== a.px || Math.hypot(dx, dz) < 10) {
    let r = reg.targetReg && reg.targetReg.alive > 0 ? reg.targetReg : w.nearestEnemyReg(reg);
    if (!r) { a.mode = 'form'; return; }
    if (rand() < 0.5) r = w.nearestEnemyReg({ team: a.team, cx: a.x, cz: a.z }) || r;
    const ex = r.cx - a.x, ez = r.cz - a.z;
    const l = Math.hypot(ex, ez) || 1;
    a.px = r.cx + ex / l * 40 + randRange(-8, 8); a.pz = r.cz + ez / l * 40 + randRange(-8, 8);
    if (!w.nav.passable(a.px, a.pz, 1)) { a.px = r.cx; a.pz = r.cz; }
  }
  const p = w.steerTo(a, a.px, a.pz, 1, dt) || [a.px, a.pz];
  a.dh = Math.atan2(p[0] - a.x, p[1] - a.z);
  a.dspd = T.max * a.eager;
}
