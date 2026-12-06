import { WEAPONS, K_INF, K_ENG } from '../defs.js';
import { isActive } from '../agent.js';

// escort mode pairing: every Legion combat regiment is assigned to ONE
// wagon (round-robin over the living wagons, stable in regiment order);
// Kingdom regiments pick their wagon by a claimed-count score so the whole
// army does not focus-fire a single wagon. Rebuilt when the wagon set or
// the regiment set changes (signature check), not every tick.
export function escortPairing(command, obj) {
  const w = command.w;
  const wagons = (obj.wagons || []).filter(a => a && isActive(a));
  const sig = wagons.map(a => a.idx).join(',') + '|' + w.regs.length;
  if (obj._escortSig === sig) return obj._escortPair;
  const guards = w.regs.filter(r => r.team === 0 && r.alive > 0 && r.kind !== K_ENG && r.type !== 'wagon' && r.type !== 'engineer' && r.type !== 'guard');
  const pair = new Map();
  guards.forEach((r, i) => { if (wagons.length) pair.set(r, wagons[i % wagons.length]); });
  obj._escortSig = sig; obj._escortPair = pair;
  return pair;
}
// escort mode: team 0 guards its assigned wagon and intercepts anything
// closing on it; team 1 hunts the wagons, spread across them (melee
// through a wagon's nearest escort when one is in the way, missiles direct)
export function escortAI(command, army, reg, obj) {
  const w = command.w;
  if (reg.kind === K_ENG || reg.type === 'wagon' || reg.type === 'engineer' || reg.type === 'guard') return false;
  const wagons = (obj.wagons || []).filter(a => a && isActive(a));
  if (!wagons.length) return false;
  if (army.team === 0) {
    const pair = command.escortPairing(obj);
    const mine = pair.get(reg) || wagons[0];
    // canyon: a ring around each wagon does not fit a 30 m corridor and
    // fragments the line — instead the guards form one blocking line
    // across the pass, ahead of the lead wagon, and only sally at
    // threats that come within 50 m of the line
    if (w.stage.canyon) {
      let lead = wagons[0];
      for (const a of wagons) if (a.z > lead.z) lead = a;
      const lz = lead.z + 26;
      const guards = [...pair.keys()];
      const slot = guards.indexOf(reg);
      const gx = (slot - (guards.length - 1) / 2) * 7, gz = lz;
      const threat = command.threatNear(reg.cx, reg.cz, 50, 0);
      if (threat && Math.hypot(threat.cx - gx, threat.cz - gz) < 55) {
        if (reg.order !== 'charge' || reg.targetReg !== threat) w.orderCharge(reg, threat);
        return true;
      }
      if (Math.hypot(reg.cx - gx, reg.cz - gz) > 9) {
        const key = Math.round(gx / 6) + ',' + Math.round(gz / 6);
        if (reg.order !== 'move' || reg.objTarget !== key) { reg.objTarget = key; w.orderMove(reg, gx, gz); }
      } else if (reg.order === 'charge' && (!reg.targetReg || reg.targetReg.alive === 0)) w.orderHold(reg);
      return true;
    }
    // intercept: anything within 70 m of MY wagon (missile troops matter —
    // they used to shell the wagons from outside the old 45 m ring), or
    // within 45 m of my own regiment
    const threat = command.threatNear(mine.x, mine.z, 70, 0) || command.nearestThreat(reg, 45);
    if (threat) { if (reg.order !== 'charge' || reg.targetReg !== threat) w.orderCharge(reg, threat); return true; }
    // ride with the wagon: offset slot around it, re-issued as it moves
    const sibs = [...pair.values()].filter(a => a === mine).length;
    const slot = [...pair.keys()].filter(r => pair.get(r) === mine).indexOf(reg);
    const ang = (slot / Math.max(1, sibs)) * Math.PI * 2 + mine.heading;
    const rad = 13 + (slot % 2) * 6;
    const gx = mine.x + Math.sin(ang) * rad, gz = mine.z + Math.cos(ang) * rad;
    if (Math.hypot(reg.cx - gx, reg.cz - gz) > 10) {
      const key = Math.round(gx / 6) + ',' + Math.round(gz / 6);
      if (reg.order !== 'move' || reg.objTarget !== key) { reg.objTarget = key; w.orderMove(reg, gx, gz); }
    } else if (reg.order === 'charge' && (!reg.targetReg || reg.targetReg.alive === 0)) w.orderHold(reg);
    return true;
  }
  // team 1: choose a wagon, but spread the army over all of them — the
  // claimed count (regiments already ordered onto that wagon) dominates
  // the score, distance breaks ties
  const claimed = new Map();
  for (const r of w.regs) {
    if (r.team !== 1 || !r.targetReg || r.targetReg.type !== 'wagon') continue;
    claimed.set(r.targetReg, (claimed.get(r.targetReg) || 0) + 1);
  }
  let wagonReg = null, bestScore = 1e18;
  for (const r of w.regs) {
    if (r.team !== 0 || r.type !== 'wagon' || r.alive === 0) continue;
    const mine = r === reg.targetReg ? (claimed.get(r) || 1) - 1 : (claimed.get(r) || 0);
    const score = Math.hypot(r.cx - reg.cx, r.cz - reg.cz) + mine * 160;
    if (score < bestScore) { bestScore = score; wagonReg = r; }
  }
  if (!wagonReg) return false;
  const W = reg.kind === K_INF ? WEAPONS[reg.T.weapon] : null;
  if (W && W.ranged && !W.ranged.ammo) {
    const d = Math.hypot(wagonReg.cx - reg.cx, wagonReg.cz - reg.cz);
    if (d < W.ranged.range - 5) { if (reg.order !== 'fire' || reg.targetReg !== wagonReg) w.orderFire(reg, wagonReg); return true; }
    return false; // out of range: normal missile handling
  }
  // melee / cavalry: go through the wagon's nearest escort when one is close
  let escort = null, edWagon = 1e9, edSelf = 1e9;
  for (const r of w.regs) {
    if (r.team !== 0 || r.type === 'wagon' || r.kind === K_ENG || r.alive === 0) continue;
    const dw = Math.hypot(r.cx - wagonReg.cx, r.cz - wagonReg.cz);
    if (dw < edWagon) { edWagon = dw; escort = r; edSelf = Math.hypot(r.cx - reg.cx, r.cz - reg.cz); }
  }
  const target = (escort && (edWagon < 25 || edSelf < 25)) ? escort : wagonReg;
  if (reg.order !== 'charge' || reg.targetReg !== target) w.orderCharge(reg, target);
  return true;
}
