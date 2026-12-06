// Chain of command: general -> wing commanders -> regiment captains / standard bearers.
// Provides morale auras, shocks when leaders fall, and the hierarchical battle AI.
import { assaultSpots } from './wall-geometry.js';
import { clamp, rand, randRange } from '../util.js';
import { W_BANNER, SH_NONE } from '../anim/human.js';
import { WEAPONS, K_INF, K_CAV, K_ELE, K_CHR, K_DOG, K_ENG, TEAM_FLAG } from './defs.js';
import { isActive } from './agent.js';

// a regiment reduced to unmanned siege engines (a crewless ram or
// onager hulk): nobody is left to fight, so target selection in the
// siege AI treats it as a last resort — armies shot at hulks forever
// while live enemies stood elsewhere
const isHulk = r => r.agents.length > 0 && r.agents.every(a => a.T && a.T.sub);

// Enemy (team 1) AI difficulty: reaction interval multiplier, reserve-commit
// thresholds and morale-aura multiplier. 'normal' is exactly the pre-existing behaviour.
export const DIFF = {
  easy: { react: 1.8, reserveMorale: 0.42, reserveTime: 150, auraMul: 0.85 },
  normal: { react: 1, reserveMorale: 0.55, reserveTime: 75, auraMul: 1 },
  hard: { react: 0.55, reserveMorale: 0.68, reserveTime: 40, auraMul: 1.15 },
};
export function diffFor(w, team) {
  return team === 1 ? (DIFF[w.difficulty] || DIFF.normal) : DIFF.normal;
}

export class Army {
  constructor(team, name) {
    this.team = team; this.name = name;
    this.general = null; this.guard = null;
    this.wings = [];
    this.posture = 'attack';
    this.fwdX = 0; this.fwdZ = team === 0 ? 1 : -1;
  }
}
export class Wing {
  constructor(army, name, role = 'line') {
    this.army = army; this.name = name; this.role = role; // line | reserve | flank
    this.commander = null; this.regs = [];
    this.committed = role !== 'reserve';
    this.aiT = rand();
    this.cx = 0; this.cz = 0;
  }
}

// where an escalade regiment waits out of bowshot: dist metres out from its
// ladder spot along the wall normal, 9 m to the side of the ladder lane
// (no spot: straight south of the regiment); returns [x, z, heading]
function assaultWait(reg, C, dist) {
  const p = reg.assaultSpot;
  if (!p) return [reg.cx, C.z0 - dist, 0];
  return [p.x + p.nx * dist - p.nz * 9, p.z + p.nz * dist + p.nx * 9, Math.atan2(-p.nx, -p.nz)];
}
export class Command {
  constructor(world) {
    this.w = world;
    this.auraT = 0; this.posT = 0; this.checkT = 0; this.genT = 0;
    this.started = false; this.deployDone = false;
    this.riverTrigger = false;
    this.clearT = 0;
  }
  setup() {
    const w = this.w;
    w.eleRegs = [[], []]; w.camelRegs = [[], []];
    for (const r of w.regs) {
      if (r.kind === K_ELE) w.eleRegs[r.team].push(r);
      if (r.T.animal === 'camel') w.camelRegs[r.team].push(r);
    }
  }
  onDeath(a) { this.checkT = 0; }

  update(dt) {
    const w = this.w;
    this.auraT -= dt; this.posT -= dt; this.checkT -= dt;
    if (this.checkT <= 0) { this.checkT = 0.5; this.checkLeaders(); }
    if (this.posT <= 0) { this.posT = 0.5; this.placeCommanders(); }
    if (this.auraT <= 0) { this.auraT = 1; this.auras(); }
    if (!this.deployDone && w.time > 0.3) { this.deployDone = true; this.deployTasks(); }
    if (w.phase !== 'battle') return;
    if (!this.started) { this.started = true; this.battleTasks(); }
    // endgame collapse (concentric siege, annihilation only): an army
    // reduced to a handful of men against a force several times its
    // size has lost, even if the last men are stuck somewhere the
    // victors cannot quite reach (a ladder, a stair, the keep) —
    // without this the battle can hang on two or three agents forever
    this.collapseT = (this.collapseT || 0) - dt;
    if (this.collapseT <= 0) {
      this.collapseT = 5;
      const st = w.stage;
      if (st.rings && w.objective && w.objective.mode === 'annihilate' && w.time > 120) {
        const c = [0, 0];
        for (const r of w.regs) if (r.order !== 'rout') c[r.team] += r.alive;
        const weak = c[0] <= c[1] ? 0 : 1, strong = 1 - weak;
        if (c[weak] > 0 && c[weak] <= 18 && c[strong] >= 24 && c[strong] >= 2 * c[weak]) {
          for (const r of w.regs) {
            if (r.team !== weak || r.alive === 0 || r.order === 'rout') continue;
            // follow must go too: followLeader would otherwise reset
            // the general's guard to 'hold' every tick and un-rout it
            r.order = 'rout'; r.path = null; r.charging = false; r.follow = null;
            for (const a of r.agents) { a.fleeing = true; a.morale = Math.min(a.morale, 0.1); }
            w.emit('rout', r);
          }
        }
      }
    }
    this.kiteRegiments();
    this.genT -= dt;
    for (const army of w.armies) {
      if (!army) continue;
      if (this.genT <= 0) this.generalAI(army);
      for (const wing of army.wings) {
        wing.aiT -= dt;
        if (wing.aiT > 0) continue;
        const alive = w.commanderAlive(wing.commander) || !wing.commander;
        wing.aiT = alive ? (army.team === 1 ? 1 * diffFor(w, 1).react : 1) : 3.5; // leaderless wings react slowly
        if (w.auto[army.team]) this.wingAI(army, wing);
        if (alive && wing.commander) wing.commander.pointT = 1.2;
      }
    }
    if (this.genT <= 0) this.genT = 3;
    this.stageTriggers();
    this.clearT -= dt;
    if (this.clearT <= 0) { this.clearT = 5; this.checkClearTask(); }
  }

  // ------------------------------------------------------------ leaders
  checkLeaders() {
    const w = this.w;
    for (const army of w.armies) {
      if (!army) continue;
      const g = army.general;
      if (g && !g.deathNoted && !w.commanderAlive(g)) {
        g.deathNoted = true;
        for (const r of w.regs) if (r.team === army.team) for (const a of r.agents) w.moraleHit(a, -0.25);
        w.emit('generaldeath', g);
      }
      for (const wing of army.wings) {
        const c = wing.commander;
        if (c && !c.deathNoted && !w.commanderAlive(c)) {
          c.deathNoted = true;
          for (const r of wing.regs) for (const a of r.agents) w.moraleHit(a, -0.18);
          w.emit('officerdeath', c);
        }
      }
    }
    for (const r of w.regs) {
      if (r.alive === 0) continue;
      const cap = r.captain;
      if (cap && !cap.deathNoted && !isActive(cap) && cap.state !== 1 && cap.state !== 2) {
        cap.deathNoted = true;
        for (const a of r.agents) w.moraleHit(a, -0.13);
        w.emit('captaindeath', cap);
      }
      const b = r.bearer;
      if (b && !b.deathNoted && !isActive(b) && b.state !== 1 && b.state !== 2) {
        b.deathNoted = true;
        for (const a of r.agents) w.moraleHit(a, -0.1);
        w.emit('standardlost', r);
        r.bearerT = w.time + randRange(2, 4);
      }
      // someone picks up the fallen standard
      if (b && b.deathNoted && r.bearerT && w.time > r.bearerT && r.alive > 5 && r.order !== 'rout') {
        r.bearerT = 0;
        let best = null, bd = 1e9;
        for (const a of r.agents) {
          if (!isActive(a) || a === r.captain || a.kind !== K_INF || a.fleeing) continue;
          const d = Math.hypot(a.x - b.x, a.z - b.z);
          if (d < bd) { bd = d; best = a; }
        }
        if (best) {
          best.weapon = W_BANNER; best.shield = SH_NONE; best.bearer = true; best.look.flag = TEAM_FLAG[r.team];
          w.setTarget(best, null);
          r.bearer = best;
          for (const a of r.agents) w.moraleHit(a, 0.06);
          w.emit('standardraised', r);
        }
      }
    }
  }
  auras() {
    const w = this.w;
    for (const r of w.regs) {
      if (r.alive === 0) continue;
      let aura = 0;
      if (r.captain && isActive(r.captain)) aura += 0.06;
      if (r.bearer && isActive(r.bearer)) aura += 0.05;
      const wc = r.wing && r.wing.commander;
      if (wc && w.commanderAlive(wc) && Math.hypot(wc.x - r.cx, wc.z - r.cz) < 70) aura += 0.05;
      const army = w.armies[r.team];
      const g = army && army.general;
      if (g && w.commanderAlive(g) && Math.hypot(g.x - r.cx, g.z - r.cz) < 100) aura += 0.07;
      if (r.team === 1) aura *= diffFor(w, 1).auraMul;
      r.aura = aura;
    }
  }
  placeCommanders() {
    const w = this.w;
    for (const army of w.armies) {
      if (!army) continue;
      // army facing: towards the enemy's centre of mass
      let ex = 0, ez = 0, en = 0, ox = 0, oz = 0, on = 0;
      for (const r of w.regs) {
        if (r.alive === 0) continue;
        if (r.team === army.team) { ox += r.cx * r.alive; oz += r.cz * r.alive; on += r.alive; }
        else { ex += r.cx * r.alive; ez += r.cz * r.alive; en += r.alive; }
      }
      if (en && on) {
        const dx = ex / en - ox / on, dz = ez / en - oz / on, l = Math.hypot(dx, dz) || 1;
        army.fwdX = dx / l; army.fwdZ = dz / l;
      }
      const fx = army.fwdX, fz = army.fwdZ;
      for (const wing of army.wings) {
        let cx = 0, cz = 0, n = 0;
        for (const r of wing.regs) if (r.alive > 0 && r.kind !== K_ENG) { cx += r.cx; cz += r.cz; n++; }
        if (!n) continue;
        wing.cx = cx / n; wing.cz = cz / n;
        const c = wing.commander;
        if (c && isActive(c)) {
          const back = this.w.stage.city && army.team === 1 ? 6 : 26;
          c.px = wing.cx - fx * back; c.pz = wing.cz - fz * back;
          if (!w.nav.passable(c.px, c.pz, 1)) { c.px = wing.cx; c.pz = wing.cz; }
          // keep the post on the field: a wing centroid dragged away by
          // routing regiments (or by the officer's own regiment late in
          // a battle) must not walk the commander off the map forever
          c.px = Math.max(-280, Math.min(280, c.px)); c.pz = Math.max(-280, Math.min(280, c.pz));
          c.faceTo = Math.atan2(fx, fz);
        }
      }
      const g = army.general;
      if (g && isActive(g)) {
        const center = army.wings.find(x => x.role === 'line' && /中|centre|center/i.test(x.name)) || army.wings[0];
        const back = this.w.stage.city && army.team === 1 ? 20 : 48;
        g.px = center.cx - fx * back; g.pz = center.cz - fz * back;
        if (this.w.stage.city && army.team === 1) { const C = this.w.stage.city; g.px = C.keepX || 0; g.pz = C.keepRect ? C.keepRect.z0 - 2 : C.keepZ || C.z1 + 25; }
        else { g.px = Math.max(-280, Math.min(280, g.px)); g.pz = Math.max(-280, Math.min(280, g.pz)); }
        g.faceTo = Math.atan2(fx, fz);
      }
    }
  }

  // ------------------------------------------------------------ strategy
  generalAI(army) {
    const w = this.w;
    let own = 0, foe = 0, engaged = 0, lineMorale = 0, ln = 0;
    for (const r of w.regs) {
      if (r.alive === 0) continue;
      if (r.team === army.team) { own += r.alive; if (r.engaged) engaged++; if (r.wing && r.wing.role !== 'reserve') { lineMorale += r.morale; ln++; } }
      else foe += r.alive;
    }
    const diff = diffFor(w, army.team);
    for (const wing of army.wings) {
      if (wing.role === 'reserve' && !wing.committed) {
        const m = ln ? lineMorale / ln : 1;
        if (w.time > diff.reserveTime || (engaged > 1 && m < diff.reserveMorale) || (army.posture === 'defend' && this.enemyInside(army))) {
          wing.committed = true;
          w.emit('reserve', wing);
        }
      }
    }
  }
  enemyInside(army) {
    const w = this.w, st = w.stage;
    if (!st.city) return false;
    for (const r of w.regs) if (r.team !== army.team && r.alive > 0 && st.insideCity(r.cx, r.cz)) return true;
    return !st.gates.every(g => g.alive);
  }

  // feigned retreat (Mongol horse archers): a regiment flagged feigned
  // keeps its distance from the nearest enemy regiment and falls back
  // while its riders shoot over their shoulders, luring pursuers out.
  // It only kites MELEE pursuers — against a missile-heavy enemy the
  // standoff band sits inside their range and just gets shot.
  kiteRegiments() {
    const w = this.w;
    for (const r of w.regs) {
      if (!r.feigned || r.manual || r.alive === 0 || r.fleeT > 0) continue;
      const e = w.nearestEnemyReg(r);
      if (!e) continue;
      let ranged = 0;
      for (const m of e.agents) {
        if (!m.alive) continue;
        const wid = m.crew && m.crew.length ? m.crew[0].weapon : (m.T ? m.T.weapon : -1);
        if (WEAPONS[wid] && WEAPONS[wid].ranged) ranged++;
      }
      if (ranged > e.alive * 0.4) continue;
      const dx = r.cx - e.cx, dz = r.cz - e.cz, d = Math.hypot(dx, dz) || 1;
      if (d < 70) {
        const E = w.stage.extent;
        r.tx = Math.max(-E, Math.min(E, r.cx + dx / d * 46));
        r.tz = Math.max(-E, Math.min(E, r.cz + dz / d * 46));
        r.hold = false;
      }
    }
  }

  wingAI(army, wing) {
    const w = this.w, st = w.stage;
    const claimed = new Map();
    const obj = w.objective;
    // landing: the wing forms up on the beach until its last boatload is ashore; missile troops
    // already landed shoot back at whatever is in range
    if (wing.regs.some(r => r.aboard && r.aboard.length)) {
      for (const reg of wing.regs) {
        if (reg.manual || reg.alive === 0 || reg.order === 'rout' || reg.follow || reg.kind === K_ENG) continue;
        if (reg.kind === K_CAV && reg.T.commander) continue;
        if (reg.type === 'guard') { this.guardAI(army, reg); continue; }
        const W = reg.kind === K_INF ? WEAPONS[reg.T.weapon] : null;
        if (W && W.ranged && !W.ranged.ammo) {
          const e = w.nearestEnemyReg(reg);
          if (e && Math.hypot(e.cx - reg.cx, e.cz - reg.cz) < W.ranged.range - 5) { if (reg.order !== 'fire' || reg.targetReg !== e) w.orderFire(reg, e); continue; }
        }
        this.holdGround(reg);
      }
      return;
    }
    for (const reg of wing.regs) {
      if (reg.hookUntil && w.time > reg.hookUntil) { reg.manual = false; reg.hookUntil = 0; }
      if (reg.manual || reg.alive === 0 || reg.order === 'rout' || reg.follow) continue;
      if (reg.kind === K_CAV && reg.T.commander) continue;
      // flood evacuation (dynamics.js) outranks battle orders until dry
      if (reg.floodEvac) continue;
      // escort: the Legion guards the convoy, the Kingdom hunts the wagons
      if (obj && obj.mode === 'escort' && this.escortAI(army, reg, obj)) continue;
      const type = reg.type;
      const W = reg.kind === K_INF ? WEAPONS[reg.T.weapon] : null;
      if (type === 'engineer' || reg.kind === K_ENG) continue; // handled by stage tasks
      if (type === 'guard') { this.guardAI(army, reg); continue; }
      // concentric fortress: layered garrisons run their own defence
      // (wall posts, fire from the walls, fallback ring by ring)
      if (st.rings && reg.layer && army.posture === 'defend') { this.layerDefence(army, reg); continue; }
      if (!wing.committed) { this.holdGround(reg); continue; }
      if (obj && obj.mode === 'capture' && army.posture === 'attack' && st.kind !== 'siege' && this.captureMove(army, reg, obj.point)) continue;
      if (W && W.ranged && !W.ranged.ammo) { if (army.posture === 'assault' && st.rings) this.assaultMissile(army, reg); else this.missileAI(army, reg); continue; }
      const defend = army.posture === 'defend';
      if (defend) {
        const e = this.nearestThreat(reg, st.city ? 30 : 50);
        if (e) { if (reg.order !== 'charge' || reg.targetReg !== e) w.orderCharge(reg, e); }
        else if (reg.order === 'charge' && (!reg.targetReg || reg.targetReg.alive === 0)) w.orderHold(reg);
        else if (st.city && army.team === 1) this.wallDefence(reg);
        continue;
      }
      if (army.posture === 'assault' && st.city) { this.assaultAI(army, reg); continue; }
      let pref = null;
      if (reg.kind === K_CAV || reg.kind === K_CHR || reg.kind === K_DOG) pref = r => (r.type === 'archer' || r.type === 'sling' || r.type === 'xbow' || r.kind !== K_INF ? 1 : r.type === 'spear' || r.type === 'pike' ? -2 : 0);
      else pref = r => -(claimed.get(r) || 0) * 0.4; // spread our regiments over theirs
      const e = w.nearestEnemyReg(reg, pref);
      if (!e) { if (reg.order === 'charge') w.orderHold(reg); continue; }
      claimed.set(e, (claimed.get(e) || 0) + 1);
      if (reg.order !== 'charge' || !reg.targetReg || reg.targetReg.alive === 0) {
        w.orderCharge(reg, e);
        if (reg.kind === K_CAV && e.kind === K_INF && !reg.T.skirm) this.planFlank(reg, e);
      } else if (reg.targetReg !== e && reg.kind === K_INF) {
        const dc = Math.hypot(reg.targetReg.cx - reg.cx, reg.targetReg.cz - reg.cz);
        const dn = Math.hypot(e.cx - reg.cx, e.cz - reg.cz);
        if (dn < dc * 0.6) reg.targetReg = e;
      }
    }
  }
  // escort mode pairing: every Legion combat regiment is assigned to ONE
  // wagon (round-robin over the living wagons, stable in regiment order);
  // Kingdom regiments pick their wagon by a claimed-count score so the whole
  // army does not focus-fire a single wagon. Rebuilt when the wagon set or
  // the regiment set changes (signature check), not every tick.
  escortPairing(obj) {
    const w = this.w;
    const wagons = (obj.wagons || []).filter(a => a && isActive(a));
    const sig = wagons.map(a => a.idx).join(',') + '|' + w.regs.length;
    if (obj._escortSig === sig) return obj._escortPair;
    const guards = w.regs.filter(r => r.team === 0 && r.alive > 0 && r.kind !== K_ENG && r.type !== 'wagon' && r.type !== 'engineer' && r.type !== 'guard');
    const pair = new Map();
    guards.forEach((r, i) => { if (wagons.length) pair.set(r, wagons[i % wagons.length]); });
    obj._escortSig = sig; obj._escortPair = pair;
    return pair;
  }
  // nearest enemy regiment with a man within R of (x, z)
  threatNear(x, z, R, team) {
    let best = null, bd = R;
    for (const r of this.w.regs) {
      if (r.team === team || r.alive === 0) continue;
      for (const a of r.agents) {
        if (!isActive(a)) continue;
        const d = Math.hypot(a.x - x, a.z - z);
        if (d < bd) { bd = d; best = r; }
      }
    }
    return best;
  }
  // escort mode: team 0 guards its assigned wagon and intercepts anything
  // closing on it; team 1 hunts the wagons, spread across them (melee
  // through a wagon's nearest escort when one is in the way, missiles direct)
  escortAI(army, reg, obj) {
    const w = this.w;
    if (reg.kind === K_ENG || reg.type === 'wagon' || reg.type === 'engineer' || reg.type === 'guard') return false;
    const wagons = (obj.wagons || []).filter(a => a && isActive(a));
    if (!wagons.length) return false;
    if (army.team === 0) {
      const pair = this.escortPairing(obj);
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
        const threat = this.threatNear(reg.cx, reg.cz, 50, 0);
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
      const threat = this.threatNear(mine.x, mine.z, 70, 0) || this.nearestThreat(reg, 45);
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
  // capture mode: units with nothing close to fight make for the flag and fan out around it
  captureMove(army, reg, p) {
    const w = this.w;
    if (this.nearestThreat(reg, 45)) return false;
    const d = Math.hypot(reg.cx - p.x, reg.cz - p.z);
    if (d < p.r * 0.6) { if (reg.order !== 'hold' && reg.order !== 'charge') w.orderHold(reg); return true; }
    const idx = w.regs.indexOf(reg);
    const ox = ((idx % 5) - 2) * 9, oz = (army.team === 0 ? -1 : 1) * (4 + Math.floor(idx / 5) % 3 * 8);
    const key = Math.round(p.x + ox) + ',' + Math.round(p.z + oz);
    if (reg.order !== 'move' || reg.objTarget !== key) { reg.objTarget = key; w.orderMove(reg, p.x + ox, p.z + oz); }
    return true;
  }
  holdGround(reg) {
    const w = this.w;
    const e = this.nearestThreat(reg, 30);
    if (e) { if (reg.order !== 'charge') w.orderCharge(reg, e); }
    else if (reg.order === 'charge' && (!reg.targetReg || reg.targetReg.alive === 0)) w.orderHold(reg);
  }
  nearestThreat(reg, R) {
    let best = null, bd = R;
    for (const r of this.w.regs) {
      if (r.team === reg.team || r.alive === 0) continue;
      for (const a of r.agents) {
        if (!isActive(a)) continue;
        const d = Math.hypot(a.x - reg.cx, a.z - reg.cz) - reg.width * 0.5;
        if (d < bd && Math.abs(a.y - (reg.agents[0] ? reg.agents[0].y : a.y)) < 2) { bd = d; best = r; }
      }
    }
    return best;
  }
  missileAI(army, reg) {
    const w = this.w;
    const range = WEAPONS[reg.T.weapon].ranged.range;
    const e = w.nearestEnemyReg(reg, r => (r.kind === K_INF ? 0.2 : r.kind === K_ENG ? -1.5 : 0));
    if (!e) return;
    const d = Math.hypot(e.cx - reg.cx, e.cz - reg.cz);
    if (d < range - 5) { if (reg.order !== 'fire' || reg.targetReg !== e) w.orderFire(reg, e); }
    else if (army.posture === 'attack' && reg.order !== 'move') {
      const k = (d - range + 25) / d;
      const tx = reg.cx + (e.cx - reg.cx) * k, tz = reg.cz + (e.cz - reg.cz) * k;
      if (w.nav.passable(tx, tz, 0)) w.orderMove(reg, tx, tz);
    }
  }
  guardAI(army, reg) {
    const w = this.w, g = army.general;
    if (g && w.commanderAlive(g)) {
      reg.follow = g;
      const e = this.nearestThreat(reg, 35);
      if (e) { reg.follow = null; w.orderCharge(reg, e); }
      return;
    }
    reg.follow = null;
    const e = w.nearestEnemyReg(reg);
    if (e && reg.order !== 'charge') w.orderCharge(reg, e);
  }
  // horsemen ride around the flank before charging
  planFlank(reg, e) {
    const fx = Math.sin(e.facing), fz = Math.cos(e.facing);
    const toX = reg.cx - e.cx, toZ = reg.cz - e.cz;
    const front = (toX * fx + toZ * fz) / (Math.hypot(toX, toZ) || 1);
    if (front < 0.4) { reg.flank = null; reg.flankReached = true; return; }
    const rx = -fz, rz = fx;
    const side = toX * rx + toZ * rz >= 0 ? 1 : -1;
    const off = e.width * 0.5 + 28;
    const p = { x: e.cx + rx * side * off - fx * 15, z: e.cz + rz * side * off - fz * 15 };
    if (!this.w.nav.passable(p.x, p.z, 1)) { reg.flank = null; reg.flankReached = true; return; }
    reg.flank = p; reg.flankReached = false;
  }

  // ------------------------------------------------------------ sieges
  wallDefence(reg) {
    const w = this.w, st = w.stage, C = st.city;
    if (reg.kind !== K_INF || WEAPONS[reg.T.weapon].ranged) return;
    const onWall = reg.agents.length && reg.agents[0].y > C.H - 1;
    if (!onWall) {
      // reserves inside: storm out when the gate falls or the enemy is inside
      if (this.enemyInside(w.armies[1])) { const e = w.nearestEnemyReg(reg); if (e && reg.order !== 'charge') w.orderCharge(reg, e); }
      return;
    }
    // reinforce the most threatened ladder
    let best = null, bd = 1e9;
    for (const l of st.ladders) {
      if (l.state !== 'up' && l.state !== 'raising') continue;
      if (l.claimedBy && l.claimedBy !== reg && l.claimedBy.alive > 0) continue;
      const d = Math.hypot(l.topX - reg.cx, l.topZ - reg.cz);
      if (d < bd) { bd = d; best = l; }
    }
    if (best && bd > 4 && reg.order !== 'move') {
      best.claimedBy = reg;
      w.orderMove(reg, best.topX - best.nx * 1.2, best.topZ - best.nz * 1.2, Math.atan2(best.nx, best.nz));
    }
  }
  // ---- concentric fortress (siege): shared picture, refreshed ~1/s ----
  // gateAlive per ring and the deepest fortress zone each army has reached
  siegeState() {
    const w = this.w, st = w.stage;
    if (!st.rings) return null;
    if (this._ss && w.time - this._ss.t < 1) return this._ss;
    const maxZone = [0, 0];
    for (const r of w.regs) {
      if (r.alive === 0 || r.kind === K_ENG) continue;
      const z = st.zoneAt(r.cx, r.cz);
      if (z > maxZone[r.team]) maxZone[r.team] = z;
    }
    // a ram only counts while it has a living crew to swing it — a
    // crewless hulk in the corridor must not block the defenders' sally
    const ramAlive = [false, false];
    for (const a of w.agents) if (a.kind === K_ENG && a.T.sub === 'ram' && a.state !== 3 && a.crew && a.crew.some(c => c.alive)) ramAlive[a.team] = true;
    const ss = this._ss = { t: w.time, maxZone, gateAlive: st.gates.map(g => g.alive), ramAlive };
    return ss;
  }
  // the ring the attackers are currently breaking into (1..3), or 4 when
  // every gate stands open / they are already inside the citadel
  siegePhase(team) {
    const ss = this.siegeState();
    for (let i = 0; i < 3; i++) if (ss.gateAlive[i] && ss.maxZone[team] < i + 1) return i + 1;
    return 4;
  }
  layerPost(reg, layer) {
    const st = this.w.stage, R = st.rings[layer - 1];
    // wall posts stand on the ring's trace, nearest the regiment's home
    if (reg.wallPost) return st.tracePoint(R, reg.home ? reg.home.x : reg.cx, reg.home ? reg.home.z : reg.cz);
    // ground posts: inside the ring, a little behind its south wall
    const z = R.zS + R.T + 12;
    const wdt = st.ringWidthAt(R, z);
    let x = (reg.home ? reg.home.x : reg.cx) * 0.6;
    if (wdt) x = Math.max(wdt[0] + 12, Math.min(wdt[1] - 12, x));
    return { x, z };
  }
  // garrison of one fortress layer: man the wall post, volley from the
  // walls, fight only what has reached this layer — and when the layer is
  // breached, fall back to the next ring in instead of dying in place
  layerDefence(army, reg) {
    const w = this.w, st = w.stage;
    const ss = this.siegeState();
    const foeZone = ss.maxZone[1 - army.team];
    const L = reg.layer;
    // split regiment (see assaultAI): re-form on the mass. While
    // sallying the anchor legitimately marches out ahead down the
    // stairs while the men file after it — step in only when the
    // anchor has already arrived at the enemy and the men are still
    // stranded far behind (they will never cross on their own)
    if (reg.order === 'charge' && !reg.engaged && Math.hypot(reg.cx - reg.ax, reg.cz - reg.az) > 30 &&
        (!reg.sally || (reg.targetReg && Math.hypot(reg.ax - reg.targetReg.cx, reg.az - reg.targetReg.cz) < 12))) {
      const t = reg.targetReg;
      w.orderHold(reg);
      if (t && t.alive > 0) w.orderCharge(reg, t);
    }
    if (L < 3 && ((!ss.gateAlive[L - 1] && foeZone >= L) || foeZone > L || (reg.alive < reg.initial * 0.3 && foeZone >= L))) {
      reg.layer = L + 1;
      reg.home = this.layerPost(reg, L + 1);
      // mounted troops and elephants cannot use the stairs: while the
      // next gate stands they have no path in, and direct steering
      // would strand them on the wall tops — rally inside this ring
      if (reg.kind !== K_INF && !w.nav.findPath(reg.cx, reg.cz, reg.home.x, reg.home.z, 1)) {
        const R = st.rings[L - 1];
        const zm = (R.zS + R.zN) / 2, wdt = st.ringWidthAt(R, zm);
        reg.home = { x: wdt ? Math.max(wdt[0] + 14, Math.min(wdt[1] - 14, reg.cx)) : reg.cx, z: zm };
      }
      w.orderMove(reg, reg.home.x, reg.home.z, Math.PI);
      return;
    }
    // the spent-assault sally: the enemy never reached this layer and
    // has no ram left to open the way — standing behind the wall forever
    // would freeze the battle, so after a while the garrison comes out
    // and finishes it (infantry paths out via the stairs and breaches).
    // Once sallying, the transit/home orders below must not cancel the
    // charge every time the regiment's centre sways from its post.
    const spent = foeZone < L && !ss.ramAlive[1 - army.team];
    if (!spent) { reg.sally = false; reg.sallyT = 0; }
    else if (reg.kind === K_INF) {
      reg.sallyT = (reg.sallyT || 0) + 1;
      if (reg.sallyT > 30) {
        reg.sally = true;
        const e = w.nearestEnemyReg(reg, r => (isHulk(r) ? -3 : 0));
        if (e) {
          const W = WEAPONS[reg.T.weapon];
          if (W && W.ranged) {
            // ranged troops cannot charge (orderCharge becomes a fire
            // order, and from behind their own wall every shot is
            // blocked): sally by advancing out until close enough that
            // the shots actually clear the walls (a long bow range
            // would otherwise keep them firing through the masonry)
            const d = Math.hypot(e.cx - reg.cx, e.cz - reg.cz);
            const blocked = !(e.agents.length > 0 && e.agents[0].y > 3) && !(reg.agents.length > 0 && reg.agents[0].y > 3) &&
              !w.nav.trivial && !w.nav.raycast(reg.cx, reg.cz, e.cx, e.cz, 0);
            if (d > 40 || blocked) { if (reg.order !== 'move' || !reg.path) w.orderMove(reg, e.cx, e.cz, Math.PI); }
            else if (reg.order !== 'fire' || reg.targetReg !== e) w.orderFire(reg, e);
          } else if (reg.order !== 'charge' || reg.targetReg !== e) w.orderCharge(reg, e);
          return;
        }
      }
    }
    // in transit to the fallback post: keep moving unless the enemy is
    // already on top of the regiment (a fire order here would cancel the
    // move and strand the garrison on the wrong ring)
    if (!reg.sally && reg.home && Math.hypot(reg.cx - reg.home.x, reg.cz - reg.home.z) > 7 && !this.nearestThreat(reg, 12)) {
      if (reg.order !== 'move') w.orderMove(reg, reg.home.x, reg.home.z, Math.PI);
      return;
    }
    // ranged wall troops volley at whatever is in range below — at the
    // men, not the roofed engines: a ram is the nearest regiment to the
    // wall, and six volleyed crew kills would strand it (and the whole
    // assault) in front of the gate
    const W = reg.kind === K_INF ? WEAPONS[reg.T.weapon] : null;
    if (W && W.ranged && !W.ranged.ammo) {
      const e = w.nearestEnemyReg(reg, r => (isHulk(r) ? -3 : r.kind === K_INF ? 0.2 : r.kind === K_ENG ? -1.5 : 0));
      // ground-to-ground fire across a wall never lands: hold fire
      // (wall-top targets, and shooting down from a wall, are exempt)
      const blocked = e && !(e.agents.length > 0 && e.agents[0].y > 3) && !(reg.agents.length > 0 && reg.agents[0].y > 3) &&
        !w.nav.trivial && !w.nav.raycast(reg.cx, reg.cz, e.cx, e.cz, 0);
      if (e && !blocked && Math.hypot(e.cx - reg.cx, e.cz - reg.cz) < W.ranged.range - 5) {
        if (reg.order !== 'fire' || reg.targetReg !== e) w.orderFire(reg, e);
        return;
      }
      // nothing in range: drop a stale fire order (its target may be
      // behind a wall by now, and the men would plink at it forever)
      if (reg.order === 'fire') w.orderHold(reg);
    }
    // fight only enemies on my level that have reached my layer (or that
    // pour through my broken gate)
    const e = this.nearestThreat(reg, 30);
    if (e && (st.zoneAt(e.cx, e.cz) >= st.zoneAt(reg.cx, reg.cz) || !ss.gateAlive[L - 1])) {
      if (reg.order !== 'charge' || reg.targetReg !== e) w.orderCharge(reg, e);
      return;
    }
    // melee wall troops on the outer ring keep minding the ladders
    if (reg.wallPost && L === 1 && reg.kind === K_INF && !(W && W.ranged)) { this.wallDefence(reg); return; }
    // otherwise hold the post
    if (!reg.sally && reg.home && Math.hypot(reg.cx - reg.home.x, reg.cz - reg.home.z) > 7) {
      if (reg.order !== 'move') w.orderMove(reg, reg.home.x, reg.home.z, Math.PI);
    } else if (reg.order === 'charge' && (!reg.targetReg || reg.targetReg.alive === 0)) w.orderHold(reg);
  }
  // attacker missile troops in the concentric fortress: shoot what is in
  // range, otherwise advance to a firing position off the current ring's
  // gate (the nav grid routes them through breaches already taken)
  assaultMissile(army, reg) {
    const w = this.w, st = w.stage;
    const range = WEAPONS[reg.T.weapon].ranged.range;
    const e = w.nearestEnemyReg(reg, r => (isHulk(r) ? -3 : r.kind === K_INF ? 0.2 : r.kind === K_ENG ? -1.5 : 0));
    if (!e) return;
    const d = Math.hypot(e.cx - reg.cx, e.cz - reg.cz);
    // fire only when close enough for the shots to clear the walls —
    // at full bow range from outside, volleys just plink the masonry.
    // A ground-level target behind a wall is not a target at all (the
    // walk-raycast fails across it); wall-top garrisons are fine —
    // arrows arc onto the parapet
    const wallTop = e.agents.length > 0 && e.agents[0].y > 3;
    if (d < Math.min(range - 5, 45) && (wallTop || w.nav.trivial || w.nav.raycast(reg.cx, reg.cz, e.cx, e.cz, 0))) { if (reg.order !== 'fire' || reg.targetReg !== e) w.orderFire(reg, e); return; }
    const ring = st.rings[Math.min(this.siegePhase(army.team), 3) - 1];
    const gx = ring.gate.cx + ((w.regs.indexOf(reg) % 5) - 2) * 9, gz = ring.gate.z0 - 26;
    if (Math.hypot(reg.cx - gx, reg.cz - gz) > 10) { if (reg.order !== 'move') w.orderMove(reg, gx, gz, 0); }
    // already staged and the enemy still will not come into shot
    // range (the endgame, when the garrison hides deep in the inner
    // rings): advance on the enemy itself instead of waiting forever
    else if (reg.order !== 'move' || !reg.path) w.orderMove(reg, e.cx, e.cz, 0);
  }
  // concentric assault: sequential sub-objectives, ring by ring. Targets
  // are restricted to defenders at or outside the ring being attacked —
  // charging regiments sealed behind a later gate has no path and is the
  // classic siege stall.
  assaultAI(army, reg) {
    const w = this.w, st = w.stage, C = st.city;
    if (!st.rings) { this.assaultLegacy(army, reg); return; }
    const phase = this.siegePhase(army.team);
    const ring = st.rings[Math.min(phase, 3) - 1];
    const gate = ring.gate;
    if (reg.kind !== K_INF && phase === 1 && gate.alive) {
      // horse and elephants wait for the first gate, as before
      if (reg.order !== 'move' && Math.hypot(reg.cx, reg.cz - (C.z0 - 45)) > 12) w.orderMove(reg, reg.cx * 0.5, C.z0 - 45 - rand() * 10, 0);
      return;
    }
    if (reg.order === 'charge' && reg.targetReg && reg.targetReg.alive > 0 && !reg.noPath) {
      // split regiment: the anchor crossed a wall (ladder, stair) and
      // reached the target while the men are stranded on the other side,
      // charging blindly in the stale charge direction — sometimes for
      // kilometres. Re-form on the mass and charge again from there.
      if (!reg.engaged && Math.hypot(reg.cx - reg.ax, reg.cz - reg.az) > 30) {
        const t = reg.targetReg;
        w.orderHold(reg);
        w.orderCharge(reg, t);
      }
      return;
    }
    // entry points into the ring being attacked: only crossings that
    // are actually open — the gate once it falls, the nearest raised
    // ladder on ring 1, the sally stair on the inner rings. Targets are
    // picked by distance to an entry: charging a garrison far along a
    // wall from the crossing (e.g. the gatehouse crew while the gate is
    // still shut) strands the regiment's men at the wall base
    const entries = [];
    if (!gate.alive) entries.push({ x: gate.cx, z: gate.z0 });
    let ladderFound = false;
    if (reg.kind === K_INF) {
      if (phase === 1) {
        let bl = null, bld = 1e9;
        for (const l of st.ladders) {
          if (l.team !== army.team || l.state !== 'up') continue;
          const d = Math.hypot(l.topX - reg.cx, l.topZ - reg.cz);
          if (d < bld) { bld = d; bl = l; }
        }
        if (bl) { entries.push({ x: bl.topX, z: bl.topZ }); ladderFound = true; }
      } else if (gate.alive && ring.sally) entries.push({ x: ring.sally.x, z: ring.sally.z });
    }
    if (!entries.length) entries.push({ x: gate.cx, z: gate.z0 });
    // outer gate still shut and no ladder up: wait out of bowshot
    if (phase === 1 && gate.alive && reg.kind === K_INF && !ladderFound) {
      const [tx, tz, th] = assaultWait(reg, C, 75);
      reg.formation = 'tight';
      if (reg.order !== 'move' && Math.hypot(reg.cx - tx, reg.cz - tz) > 8) w.orderMove(reg, tx, tz, th);
      return;
    }
    let best = null, bd = 1e9;
    // do not pile the whole army onto one regiment: a target already
    // being charged by three friends is skipped while alternatives
    // exist — six regiments converging on one crossing jam solid
    const crowded = r => {
      let n = 0;
      for (const o of w.regs) if (o !== reg && o.team === army.team && o.alive > 0 && o.order === 'charge' && o.targetReg === r) n++;
      return n >= 3;
    };
    for (const pass of [0, 1]) {
      best = null; bd = 1e9;
      for (const r of w.regs) {
      if (r.team === army.team || r.alive === 0) continue;
      if (pass === 0 && crowded(r)) continue;
      if (st.zoneAt(r.cx, r.cz) > phase) continue;
      // troops that cannot climb never charge wall-top garrisons, and
      // while the phase gate stands they cannot reach the next zone at
      // all — they wait in the breached space instead of grinding on
      // the wall under it
      if (reg.kind !== K_INF && gate.alive && st.zoneAt(r.cx, r.cz) >= phase) continue;
      if (reg.kind !== K_INF && r.agents[0] && r.agents[0].y > 3) continue;
      let d = 1e9;
      for (const e of entries) d = Math.min(d, Math.hypot(r.cx - e.x, r.cz - e.z));
      // a shattered remnant squatting at the crossing must not fixate
      // the whole assault: it is mopped up by the men streaming past,
      // while formed bodies are charged properly. Remnants are only
      // worth a charge when nothing formed is left in the phase zone.
      const score = d - (r.alive >= 5 ? 30 : 0);
      if (score < bd) { bd = score; best = r; }
      }
      if (best) break;
    }
    if (best) { reg.formation = 'normal'; w.orderCharge(reg, best); return; }
    // nobody reachable this phase: stage at the current gate (inside the
    // previous breach once we hold it) while the ram works
    if (st.zoneAt(reg.cx, reg.cz) >= phase) return;
    const [sx, sz, sh] = phase === 1 ? assaultWait(reg, C, 75) : [gate.cx + (reg.assaultSpot ? reg.assaultSpot.x : 0) * 0.3, gate.z0 - 14, 0];
    reg.formation = 'tight';
    if (reg.order !== 'move' && Math.hypot(reg.cx - sx, reg.cz - sz) > 8) w.orderMove(reg, sx, sz, sh);
  }
  assaultLegacy(army, reg) {
    const w = this.w, st = w.stage, C = st.city;
    const gateOpen = !st.gates.every(g => g.alive);
    const ladders = st.ladders.filter(l => l.team === army.team && l.state === 'up');
    const e = w.nearestEnemyReg(reg);
    if (!e) return;
    if (reg.kind !== K_INF && !gateOpen) {
      // horse waits for the gate
      if (reg.order !== 'move' && Math.hypot(reg.cx - 0, reg.cz - (C.z0 - 45)) > 12) w.orderMove(reg, reg.cx * 0.5, C.z0 - 45 - rand() * 10, 0);
      return;
    }
    if (reg.order === 'charge' && reg.targetReg && reg.targetReg.alive > 0 && !reg.noPath) return;
    if (gateOpen || ladders.length) {
      // pick the defender unit nearest to our assigned entry point
      const entry = gateOpen && (!ladders.length || rand() < 0.5 || reg.kind !== K_INF) ? { x: 0, z: C.z0 } : ladders[Math.floor(rand() * ladders.length)];
      const ex = entry.x, ez = entry.z0 !== undefined ? entry.z1 : entry.z;
      let best = null, bd = 1e9;
      for (const r of w.regs) {
        if (r.team === reg.team || r.alive === 0) continue;
        const d = Math.hypot(r.cx - ex, r.cz - ez);
        if (d < bd) { bd = d; best = r; }
      }
      if (best) { reg.formation = 'normal'; w.orderCharge(reg, best); return; }
    }
    // no way in yet: wait out of bowshot... almost
    // wait beside (not in) the ladder lane, beyond comfortable bowshot, shields locked
    const [tx, tz, th] = assaultWait(reg, C, 75);
    reg.formation = 'tight';
    if (reg.order !== 'move' && Math.hypot(reg.cx - tx, reg.cz - tz) > 8) w.orderMove(reg, tx, tz, th);
  }

  // ------------------------------------------------------------ engineers
  deployTasks() {
    const w = this.w, st = w.stage;
    if (st.kind !== 'field') return;
    for (const reg of w.regs) {
      if (reg.type !== 'engineer' || !w.auto[reg.team] && reg.team === 0 && reg.manual) continue;
      // stake the front of the most exposed missile/spear unit
      let best = null, bd = 1e9;
      for (const r of w.regs) {
        if (r.team !== reg.team || r.kind !== K_INF || r === reg) continue;
        if (!['archer', 'spear', 'pike', 'xbow'].includes(r.type)) continue;
        const d = Math.abs(r.cx);
        if (d < bd) { bd = d; best = r; }
      }
      if (!best) continue;
      const f = best.facing;
      w.engineering.assign(reg, { type: 'stakes', x: best.ax + Math.sin(f) * 5, z: best.az + Math.cos(f) * 5, facing: f, count: best.cols * 1.2 });
    }
  }
  battleTasks() {
    const w = this.w, st = w.stage;
    if (st.kind === 'siege') {
      const C = st.city, S = st.S;
      // ladder spots spread over the front walls (on the hill fortress: every
      // south-facing face of ring 1 whose foot stands on reachable ground),
      // each with its own outward normal; gate spans and towers are skipped
      const spots = assaultSpots(st, 4);
      const engs = w.regs.filter(r => r.team === 0 && r.type === 'engineer' && w.auto[0]);
      engs.forEach((r, i) => {
        w.engineering.assign(r, { type: 'ladder', spots: spots.filter((_, k) => k % engs.length === i) });
      });
      // assault troops pair up with ladder spots
      const inf = w.regs.filter(r => r.team === 0 && r.kind === K_INF && !WEAPONS[r.T.weapon].ranged && r.type !== 'engineer');
      if (spots.length) inf.forEach((r, i) => { r.assaultSpot = spots[i % spots.length]; });
      for (const r of w.regs) if (r.kind === K_ENG && r.team === 0 && w.auto[0]) w.engineering.assign(r, { type: r.type === 'ram' ? 'ram' : 'onager' });
    }
    if (st.kind === 'river') {
      // the attackers' engineers throw pontoon bridges across (one site each where the stage lists several)
      let k = 0;
      for (const r of w.regs) {
        if (r.type !== 'engineer' || !w.auto[r.team] || r.team !== 0) continue;
        if (st.id === 'ford') continue; // the river can be waded
        if (st.id === 'frozen' || st.id === 'marsh') continue; // ice / fordable marsh: no pontoon needed (flood keeps pontoons)
        const xs = st.pontoonXs;
        w.engineering.assign(r, { type: 'pontoon', x: xs ? xs[k++ % xs.length] : 70 * st.S });
      }
    }
    if (st.id === 'landslide') this.assignClearTasks();
    if (st.id === 'burnforest') {
      // the Legion's engineers fire the forest lane; the Kingdom's get no such task
      for (const r of w.regs) {
        if (r.type !== 'engineer' || r.team !== 0 || !w.auto[0]) continue;
        w.engineering.assign(r, { type: 'ignite', x: st.forestLaneX || 0, z: 0 });
      }
    }
  }
  // landslide: one auto engineer regiment per team clears the rockfall
  assignClearTasks() {
    const w = this.w, st = w.stage;
    if (st.id !== 'landslide' || !st.rubble || !st.rubble.alive || !w.engineering) return;
    for (let team = 0; team < 2; team++) {
      if (!w.auto[team]) continue;
      if (w.engineering.tasks.some(t => t.type === 'clear' && !t.done && !t.cancelled && t.reg && t.reg.team === team)) continue;
      const reg = w.regs.find(r => r.team === team && r.type === 'engineer' && r.alive > 0);
      if (reg) w.engineering.assign(reg, { type: 'clear' });
    }
  }
  checkClearTask() {
    const st = this.w.stage;
    if (st.id === 'landslide' && st.rubble && st.rubble.alive) this.assignClearTasks();
  }
  stageTriggers() {
    const w = this.w, st = w.stage;
    if (st.kind === 'river' && !this.riverTrigger && st.woodBridge && st.woodBridge.alive) {
      const b = st.woodBridge;
      for (const r of w.regs) {
        if (r.team !== 0 || r.alive === 0) continue;
        if (Math.hypot(r.cx - b.cx, r.cz - b.zc) < 110) {
          this.riverTrigger = true;
          for (const e of w.regs) if (e.team === 1 && e.type === 'engineer' && w.auto[1]) w.engineering.assign(e, { type: 'demolish', bridge: b });
          break;
        }
      }
    }
  }
}
