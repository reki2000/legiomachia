import { WEAPONS, K_INF, K_ENG } from '../defs.js';

// a regiment reduced to unmanned siege engines (a crewless ram or
// onager hulk): nobody is left to fight, so target selection in the
// siege AI treats it as a last resort — armies shot at hulks forever
// while live enemies stood elsewhere
export const isHulk = r => r.agents.length > 0 && r.agents.every(a => a.T && a.T.sub);

// ---- concentric fortress (siege): shared picture, refreshed ~1/s ----
// gateAlive per ring and the deepest fortress zone each army has reached
export function siegeState(command) {
  const w = command.w, st = w.stage;
  if (!st.rings) return null;
  if (command._ss && w.time - command._ss.t < 1) return command._ss;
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
  const ss = command._ss = { t: w.time, maxZone, gateAlive: st.gates.map(g => g.alive), ramAlive };
  return ss;
}
// the ring the attackers are currently breaking into (1..3), or 4 when
// every gate stands open / they are already inside the citadel
export function siegePhase(command, team) {
  const ss = command.siegeState();
  for (let i = 0; i < 3; i++) if (ss.gateAlive[i] && ss.maxZone[team] < i + 1) return i + 1;
  return 4;
}
export function layerPost(command, reg, layer) {
  const st = command.w.stage, R = st.rings[layer - 1];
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
export function layerDefence(command, army, reg) {
  const w = command.w, st = w.stage;
  const ss = command.siegeState();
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
    reg.home = command.layerPost(reg, L + 1);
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
  if (!reg.sally && reg.home && Math.hypot(reg.cx - reg.home.x, reg.cz - reg.home.z) > 7 && !command.nearestThreat(reg, 12)) {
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
  const e = command.nearestThreat(reg, 30);
  if (e && (st.zoneAt(e.cx, e.cz) >= st.zoneAt(reg.cx, reg.cz) || !ss.gateAlive[L - 1])) {
    if (reg.order !== 'charge' || reg.targetReg !== e) w.orderCharge(reg, e);
    return;
  }
  // melee wall troops on the outer ring keep minding the ladders
  if (reg.wallPost && L === 1 && reg.kind === K_INF && !(W && W.ranged)) { command.wallDefence(reg); return; }
  // otherwise hold the post
  if (!reg.sally && reg.home && Math.hypot(reg.cx - reg.home.x, reg.cz - reg.home.z) > 7) {
    if (reg.order !== 'move') w.orderMove(reg, reg.home.x, reg.home.z, Math.PI);
  } else if (reg.order === 'charge' && (!reg.targetReg || reg.targetReg.alive === 0)) w.orderHold(reg);
}
