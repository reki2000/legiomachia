import { W_NONE, SH_NONE } from '../../anim/human.js';
import { K_INF, K_CAV, K_DOG } from '../defs.js';
import { S_ALIVE, S_GONE } from '../agent.js';

export function homeZ(team) { return team === 0 ? -330 : 330; }
// harbour: a routed legionary who wades out past the beach is taken off by the boats
export function reembark(st, a) {
  if (!st.harbor || a.team !== 0 || !a.fleeing || a.z > st.shoreZ(a.x) - 4) return false;
  if (st.WL - st.floorAt(a.x, a.z) < 0.3) return false;
  a.state = S_GONE;
  return true;
}

// ======================================================================= morale
export function updateMorale(w, a, dt, rider) {
  const reg = a.reg;
  const fear = a.fear || 0;
  // personality (phase 1): traits shift the morale target and the flee /
  // rally thresholds; veterans steady the whole regiment a little (the
  // aura is accumulated in updateRegiment); the loyal hold near a living
  // standard; a buddy's death-rage overrides fear while it burns.
  const tr = a.stats ? a.stats.trait : '';
  let target = a.baseMorale + reg.aura + (reg.vetAura || 0) - (reg.casualty || 0) * 0.55 - 0.2 * (1 - a.stamina) - fear;
  if (tr === 'brave') target += 0.08;
  else if (tr === 'coward') target -= 0.09;
  else if (tr === 'berserk') target += 0.14;
  else if (tr === 'veteran') target += 0.05;
  else if (tr === 'loyal' && reg.bearer && reg.bearer.state === S_ALIVE) target += 0.10;
  if (a.rageT > 0) { a.rageT -= dt; target = Math.max(target, 0.85); }
  let fleeAt = a.kind === K_DOG && a.loyalDog ? 0.02 : tr === 'coward' ? 0.20 : tr === 'brave' ? 0.06 : tr === 'berserk' ? 0.03 : 0.12;
  if (a.kind === K_INF) {
    fleeAt += (a.traits.caution - 1) * 0.16;
    if (a.behaviour === 'shirker') fleeAt = Math.max(fleeAt, 0.35);
    else if (a.behaviour === 'stalwart' && a.shield !== SH_NONE && a.hp > a.maxHp * 0.15 && a.stamina > 0.12) fleeAt = Math.min(fleeAt, 0.025);
  }
  const rate = target > a.morale ? (a.nearEnemy ? 0.015 : 0.05) : 0.03;
  a.morale += (target - a.morale) * Math.min(1, dt * rate * 3);
  if (!a.fleeing && a.morale < fleeAt && w.phase === 'battle' && !(tr === 'berserk' && a.nearEnemy)) {
    a.fleeing = true;
    w.setTarget(a, null);
    w.emit('flee', a);
  } else if (a.fleeing && reg.order !== 'rout' && a.morale > 0.42 && !a.nearEnemy) {
    a.fleeing = false; a.skirmish = a.kind === K_INF ? a.skirmish : false;
    w.emit('rally1', a);
  }
  if (a.fleeing && !a.nearEnemy) a.morale += dt * 0.03 * (reg.aura > 0.05 ? 2 : 1);
}

export function scanThreats(w, a) {
  // cheap periodic scan: enemies close by? terrifying elephants?
  const td = a.reg.threatD;
  const near = td < 30 ? w.nearestEnemy(a, a.fleeing ? 14 : 8) : null;
  a.nearEnemy = !!near;
  if (a.sidearm !== W_NONE) a.closeThreat = near;
  let fear = 0;
  for (const r of w.eleRegs[1 - a.team] || []) {
    if (r.alive > 0 && Math.hypot(r.cx - a.x, r.cz - a.z) < 25) { fear += 0.15; break; }
  }
  if (a.lastHitT > w.time - 3) fear += 0.05;
  // horses fear fire (phase 1): burning ground nearby spooks them,
  // scaled by the individual's temperament
  if (a.kind === K_CAV && a.T.animal === 'horse' && w.fire && w.fire.smokeMulAt(a.x, a.z) < 0.9) {
    fear += 0.08 * (a.stats.temper === 'nervous' ? 1.6 : a.stats.temper === 'bold' ? 0.5 : 1);
  }
  a.fear = fear;
}
