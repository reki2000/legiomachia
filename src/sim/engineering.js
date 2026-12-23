// Engineers and siege engines: stakes, ladders, rams, onagers, bridges and pontoons.
import { clamp, rand, randRange, wrapAngle } from '../util.js';
import { ACT_NONE, ACT_WORK } from '../anim/human.js';
import { K_INF, K_ENG, P_ROCK } from './defs.js';
import { WallDefence, breachTarget, discharge } from './siegecraft.js';
import { isActive, S_ALIVE } from './agent.js';
import { ladderHandle, onLadder } from './wall-geometry.js';

// Building materials are carried, not conjured: a pile stands where the unit parks its
// carts, and a man brings one load at a time from it to the works.
//   n      units in a load (stakes: poles; pontoon: metres of decking)
//   speed  walking pace under the load, m/s
const LOADS = { stakes: { kind: 'stakes', n: 4, speed: 3.2 }, pontoon: { kind: 'planks', n: 2, speed: 3.2 } };
const PILE_R = 2.2;         // reach of the pile
const LANE = 1;             // loads go out on one side of the deck, empty hands come back on the other
const PILE_BANK = 9;        // the bridging park: metres back from the near end

export class Engineering {
  constructor(world) {
    this.w = world;
    this.stage = world.stage;
    this.tasks = [];
  }

  // ------------------------------------------------------------ task assignment
  assign(reg, spec) {
    const st = this.stage, w = this.w;
    // cancel previous task of this unit
    for (const t of this.tasks) if (t.reg === reg) t.cancelled = true;
    for (const a of reg.agents) { if (a.job || a.load) this.release(a); }
    if (spec.type === 'ram') { for (const a of reg.agents) if (a.kind === K_ENG) { a.mode = 'approach'; a.ramOff = (this.ramSeq = (this.ramSeq || 0) + 1) % 2 ? 2.4 : -2.4; } return; }
    if (spec.type === 'onager') { reg.targetReg = spec.target || null; return; }
    let task = null;
    if (spec.type === 'stakes') {
      const f = spec.facing, fx = Math.sin(f), fz = Math.cos(f), rx = -fz, rz = fx;
      const n = clamp(Math.round(spec.count || reg.alive * 2), 6, 40);
      const pts = [];
      for (let i = 0; i < n; i++) {
        const row = i % 2, k = Math.floor(i / 2);
        const lx = (k - (n / 2 - 1) / 2) * 2.4 + row * 1.2;
        const lz = row * 1.6;
        pts.push({ x: spec.x + rx * lx + fx * lz, z: spec.z + rz * lx + fz * lz, h: f, prog: 0, done: false, taken: null });
      }
      task = { type: 'stakes', pts, reg, pile: { x: reg.cx, z: reg.cz, kind: 'stakes', total: n } };
    } else if (spec.type === 'ladder') {
      const C = st.city;
      if (!C) return;
      // spots: wall spots or {x, z} points (snapped to the nearest front wall); xs: bare x on the south face
      const spots = spec.spots || (spec.xs || [spec.x]).map(x0 => Math.round(x0 / 2) * 2 + 1);
      task = { type: 'ladders', reg, list: [] };
      for (const spot of spots) {
        const l = st.addLadder(spot, reg.team);
        if (!l) continue;
        // carried up to a point 4 m out from the face, along its normal
        l.cx = reg.cx + randRange(-3, 3); l.cz = reg.cz; l.goalX = l.topX + l.nx * 4; l.goalZ = l.topZ + l.nz * 4;
        l.carriers = [];
        task.list.push(l);
      }
    } else if (spec.type === 'demolish') {
      const b = spec.bridge;
      if (!b || !b.alive || !b.wood) return;
      const side = reg.cz < b.zc ? -1 : 1;
      task = { type: 'demolish', reg, bridge: b, prog: 0, spotZ: b.zc + side * (st.river.half + 4), side };
    } else if (spec.type === 'pontoon') {
      if (!st.river) return;
      const p = st.startPontoon(spec.x, reg.team);
      // the park stands beside the approach, clear of the men crossing
      task = { type: 'pontoon', reg, pont: p, pile: { x: p.x + 7, z: p.z0 - p.dir * PILE_BANK, kind: 'planks', total: p.total } };
    } else if (spec.type === 'ignite') {
      task = { type: 'ignite', reg, x: spec.x, z: spec.z, prog: 0, done: false };
    } else if (spec.type === 'clear') {
      if (!st.rubble || !st.rubble.alive) return;
      task = { type: 'clear', reg, prog: 0, done: false };
    }
    if (task) { this.tasks.push(task); w.emit('task', task); }
    reg.task = task;
  }
  release(a) {
    const j = a.job;
    a.load = null; // whatever he had on his shoulder is dropped
    if (!j) return;
    if (j.pt && j.pt.taken === a) j.pt.taken = null;
    if (j.ladder) j.ladder.carriers = j.ladder.carriers.filter(c => c !== a);
    a.job = null; a.carry = null;
    if (a.st && a.st.action === ACT_WORK) a.st.action = ACT_NONE;
  }
  dropCarry(a) { this.release(a); }

  // ------------------------------------------------------------ per step
  update(dt) {
    const w = this.w, st = this.stage;
    if (w.eraPacks) (this.walls ||= new WallDefence(w)).update(dt);
    for (const task of this.tasks) {
      if (task.cancelled || task.done) continue;
      const reg = task.reg;
      if (reg.alive === 0) { task.cancelled = true; continue; }
      // hand out jobs to idle engineers
      for (const a of reg.agents) {
        if (!isActive(a) || a.kind !== K_INF || a.job || a.fleeing || a.target) continue;
        this.giveJob(task, a);
      }
      if (task.type === 'stakes' && task.pts.every(p => p.done)) { task.done = true; this.finish(task); }
      if (task.type === 'ladders') this.updateLadderTask(task, dt);
      if (task.type === 'pontoon' && task.pont.done) { task.done = true; this.finish(task); w.emit('pontoon', task.pont); }
      if (task.type === 'clear' && (!st.rubble || !st.rubble.alive)) { task.done = true; this.finish(task); }
      if (task.type === 'ignite' && task.done) { /* finished in workBlow */ }
    }
    this.tasks = this.tasks.filter(t => !t.cancelled && !t.done);
    // ladders: raising, falling, being pushed off by defenders
    for (const l of st.ladders) {
      if (l.state === 'raising') {
        l.t += dt / 2.5; l.angle = clamp(l.t, 0, 1);
        if (l.t >= 1) { st.raiseLadder(l); w.emit('ladder', l); for (const c of l.carriers) this.release(c); }
      } else if (l.state === 'falling') {
        l.t += dt;
        l.angle = 1 - Math.min(1.25, l.t * l.t * 1.8);
        if (l.angle <= -0.25) { l.state = 'fallen'; l.angle = -0.25; const tx = l.footX + l.nx * 3, tz = l.footZ + l.nz * 3; w.emit('thud', { x: tx, z: tz }); if (w.fx) w.fx.dustBurst(tx, st.floorAt(tx, tz), tz, 8, 1.2); }
      } else if (l.state === 'up') this.ladderDefence(l, dt);
    }
  }

  giveJob(task, a) {
    if (task.type === 'stakes') {
      let best = null, bd = 1e9;
      for (const p of task.pts) {
        if (p.done || p.taken) continue;
        const d = Math.hypot(p.x - a.x, p.z - a.z);
        if (d < bd) { bd = d; best = p; }
      }
      if (best) { best.taken = a; a.job = { task, pt: best }; }
    } else if (task.type === 'ladders') {
      for (const l of task.list) {
        if ((l.state === 'carried' || l.state === 'fallen' || l.state === 'dropped') && l.carriers.length < 4) {
          l.carriers.push(a); a.job = { task, ladder: l, slot: l.carriers.length - 1 };
          if (l.state !== 'carried') { l.state = 'carried'; l.angle = 0; }
          return;
        }
      }
    } else if (task.type === 'demolish' || task.type === 'pontoon' || task.type === 'ignite' || task.type === 'clear') {
      a.job = { task, off: randRange(-1.6, 1.6) };
    }
  }
  finish(task) {
    for (const a of task.reg.agents) if (a.job ? a.job.task === task : a.load) this.release(a);
    task.reg.task = null;
  }

  // ------------------------------------------------------------ workers
  // returns true when the worker's behaviour was handled here
  thinkWorker(a, dt) {
    const j = a.job, task = j.task, w = this.w, st = this.stage;
    if (task.cancelled || task.done) { this.release(a); return false; }
    const near = w.nearestEnemy(a, 2.5);
    if (near) { this.release(a); return false; } // drop tools and defend yourself
    let gx, gz, face, working = false;
    if (task.type === 'stakes') {
      const p = j.pt;
      if (p.done) { this.release(a); return false; }
      if (!a.load) return this.fetchLoad(a, task, dt);
      gx = p.x - Math.sin(p.h) * 0.9; gz = p.z - Math.cos(p.h) * 0.9; face = p.h;
      working = Math.hypot(gx - a.x, gz - a.z) < 0.8;
    } else if (task.type === 'ladders') {
      const l = j.ladder;
      if (l.state === 'up' || l.state === 'falling') { this.release(a); return false; }
      a.carry = l.state === 'carried' ? l : null;
      const k = l.carriers.indexOf(a);
      const hd = ladderHandle(l, k, l.state === 'raising');
      gx = hd.x; gz = hd.z; face = l.heading;
      if (l.state === 'raising') a.carry = l;
    } else if (task.type === 'demolish') {
      const b = task.bridge;
      if (!b.alive) { task.done = true; this.finish(task); return false; }
      gx = b.cx + j.off * b.width * 0.3; gz = task.spotZ; face = task.side > 0 ? Math.PI : 0;
      working = Math.hypot(gx - a.x, gz - a.z) < 1.2;
    } else if (task.type === 'pontoon') {
      const p = task.pont;
      if (!a.load) return this.fetchLoad(a, task, dt);
      const tip = p.z0 + p.dir * p.len;
      gx = p.x + j.off * 0.8; gz = tip - p.dir * (1.2 + Math.abs(j.off)); face = p.dir > 0 ? 0 : Math.PI;
      working = Math.hypot(gx - a.x, gz - a.z) < 1.3;
    } else if (task.type === 'ignite') {
      gx = task.x + j.off; gz = task.z; face = 0;
      working = Math.hypot(gx - a.x, gz - a.z) < 2;
    } else if (task.type === 'clear') {
      const r = st.rubble;
      if (!r || !r.alive) { task.done = true; this.finish(task); return false; }
      gx = (r.x0 + r.x1) / 2 + j.off * 6; gz = r.z0 - 2; face = 0;
      working = Math.hypot(gx - a.x, gz - a.z) < 2;
    }
    if (task.type === 'pontoon' && !working && this.onDeckWay(a, task.pont, true, (gz - a.z) * task.pont.dir)) return true;
    const dx = gx - a.x, dz = gz - a.z, d = Math.hypot(dx, dz);
    if (working) {
      a.dvx = dx; a.dvz = dz;
      a.faceH = face;
      if (a.st.action === ACT_NONE) a.st.start(ACT_WORK, randRange(0.75, 0.95));
      a.stamina = Math.max(0, a.stamina - dt * 0.004);
      return true;
    }
    const p = w.steerTo(a, gx, gz, 0, dt) || [gx, gz];
    const ex = p[0] - a.x, ez = p[1] - a.z, el = Math.hypot(ex, ez) || 1;
    const v = a.carry ? Math.min(3, d * 2) : a.load ? Math.min(LOADS[task.type].speed, d * 1.5 + 0.5) : Math.min((a.T.run || 5) * 0.8, d * 1.5 + 0.5);
    a.dvx = ex / el * v; a.dvz = ez / el * v;
    if (d < 1) a.faceH = face;
    return true;
  }
  // Keep to the lane on the deck; a man pushed off it wades back to the bank and starts over.
  // left = metres still to go out along the deck. False when the ordinary route will do.
  onDeckWay(a, p, out, left) {
    const along = (a.z - p.z0) * p.dir, off = a.x - p.x, wet = Math.abs(off) > p.width / 2 - 0.1;
    let x, z;
    if (along > 0.3 && wet) { x = a.x + Math.sign(off) * 0.5; z = p.z0 - p.dir * 1.5; }           // alongside, in the river
    else if (out) {
      if (left < 2.5) return false;                                                                // at the works
      const lane = p.x - LANE;
      if (along < -4) return false;                                                                // still on the bank
      x = lane; z = along < -0.3 && Math.abs(a.x - lane) > 0.8 ? p.z0 - p.dir : a.z + p.dir * 3;
    } else {
      if (along < 0) return false;
      x = p.x + LANE; z = a.z - p.dir * 3;
    }
    const ex = x - a.x, ez = z - a.z, el = Math.hypot(ex, ez) || 1, v = a.load ? LOADS.pontoon.speed : (a.T.run || 5) * 0.8;
    a.dvx = ex / el * v; a.dvz = ez / el * v;
    return true;
  }
  // walk to the pile and shoulder a load
  fetchLoad(a, task, dt) {
    const s = task.pile, d = Math.hypot(s.x - a.x, s.z - a.z);
    if (d < PILE_R) {
      const L = LOADS[task.type];
      a.load = { kind: L.kind, left: L.n };
      this.w.emit('load', a);
      return true;
    }
    if (task.type === 'pontoon' && this.onDeckWay(a, task.pont, false, 0)) return true;
    const p = this.w.steerTo(a, s.x, s.z, 0, dt) || [s.x, s.z];
    const ex = p[0] - a.x, ez = p[1] - a.z, el = Math.hypot(ex, ez) || 1, v = (a.T.run || 5) * 0.8;
    a.dvx = ex / el * v; a.dvz = ez / el * v;
    return true;
  }
  // each hammer blow advances the job
  workBlow(a) {
    const j = a.job, w = this.w, st = this.stage;
    if (!j) return;
    const task = j.task;
    const skill = 0.7 + a.stats.str / 200;
    w.emit('work', a);
    if (task.type === 'stakes') {
      const p = j.pt;
      p.prog += 0.22 * skill;
      if (p.prog >= 1 && !p.done) { 
        p.done = true; st.addStake(p.x, p.z, p.h);
        // the next stake comes off his shoulder; an empty one sends him back to the pile
        const load = a.load && --a.load.left > 0 ? a.load : null;
        this.release(a); a.load = load;
      }
    } else if (task.type === 'demolish') {
      task.prog += 0.007 * skill;
      if (w.fx && rand() < 0.3) w.fx.dust(a.x, a.y + 0.5, a.z, 0.4);
      if (task.prog >= 1) this.collapseBridge(task.bridge, task);
    } else if (task.type === 'pontoon') {
      if (!a.load) return;
      const dl = Math.min(a.load.left, 0.5 * skill);
      st.growPontoon(task.pont, dl);
      if ((a.load.left -= dl) < 0.01) a.load = null;
    } else if (task.type === 'ignite') {
      task.prog = (task.prog || 0) + 0.25 * skill;
      if (task.prog >= 1 && !task.done) {
        if (w.fire) w.fire.ignite(task.x, task.z, 6);
        task.done = true; this.finish(task);
      }
    } else if (task.type === 'clear') {
      const r = st.rubble;
      if (r && r.alive) {
        r.hp -= 2.2 * skill;
        // Dynamics.update clears the rubble when hp <= 0; update() then finishes this task
      } else { task.done = true; this.finish(task); }
    }
  }

  collapseBridge(b, task) {
    const st = this.stage, w = this.w;
    st.destroyBridge(b);
    for (let z = b.z0; z < b.z1; z += 1.5) w.spawnDebris(b.cx + randRange(-2, 2), 0.4, z, 1, 0.6, 0x7a5a38, 2);
    if (w.fx) for (let z = b.z0; z < b.z1; z += 3) w.fx.splash(b.cx, st.WL, z, 6);
    w.emit('bridge', b);
    if (task) { task.done = true; this.finish(task); }
  }

  // ------------------------------------------------------------ ladders
  updateLadderTask(task, dt) {
    for (const l of task.list) {
      if (l.state !== 'carried') continue;
      const car = l.carriers.filter(c => isActive(c) && c.job && c.job.ladder === l);
      l.carriers = car;
      if (car.length < 2) { if (car.length === 0 && l.cz !== l.goalZ) l.state = 'dropped'; continue; }
      // advance when the carriers are at their handles
      let ok = 0;
      for (const [k, c] of car.entries()) {
        const hd = ladderHandle(l, k);
        if (Math.hypot(hd.x - c.x, hd.z - c.z) < 1.9) ok++;
      }
      if (ok < Math.min(2, car.length)) continue;
      const nav = this.w.nav;
      const dx = l.goalX - l.cx, dz = l.goalZ - l.cz, d = Math.hypot(dx, dz);
      const v = 2.4 * dt * (car.length / 4 + 0.25);
      if (d < 0.5) { l.state = 'raising'; l.t = 0; l.cx = l.goalX; l.cz = l.goalZ; this.w.emit('raising', l); continue; }
      let mx = dx / d * v, mz = dz / d * v;
      if (!nav.trivial) {
        // route the ladder around obstacles with the first carrier's path
        const p = this.w.steerTo(car[0], l.goalX, l.goalZ, 0, dt);
        if (p) { const ex = p[0] - l.cx, ez = p[1] - l.cz, el = Math.hypot(ex, ez) || 1; mx = ex / el * v; mz = ez / el * v; }
      }
      l.cx += mx; l.cz += mz;
    }
  }
  // defenders at the top shove unmanned ladders away
  ladderDefence(l, dt) {
    const w = this.w, H = l.h;
    const n = w.query(l.topX - l.nx, l.topZ - l.nz, 3);
    let def = 0, att = 0;
    for (let k = 0; k < n; k++) {
      const a = w.agents[w.qbuf[k]];
      if (!isActive(a) || a.kind !== K_INF) continue;
      if (a.team !== l.team && a.y > H - 1) def++;
      if (a.team === l.team && a.y > H - 2.5) att++;
    }
    if (def && !att) l.push = (l.push || 0) + dt * def;
    else l.push = Math.max(0, (l.push || 0) - dt * 2);
    if (l.push > 5) {
      l.push = 0;
      this.stage.dropLadder(l);
      w.emit('ladderfall', l);
      // anyone still on the rungs is thrown backwards by constrain()->fall()
      for (const a of w.agents) {
        if (a.state === S_ALIVE && a.kind === K_INF && onLadder(l, a.x, a.z, 0.5) && a.y > 1) {
          a.vx += randRange(-1, 1) * -l.nz + l.nx * 3.2; a.vz += randRange(-1, 1) * l.nx + l.nz * 3.2;
        }
      }
    }
  }

  // ------------------------------------------------------------ engines
  thinkEngine(a, dt) {
    const w = this.w, st = this.stage, T = a.T;
    const crew = a.crew.filter(c => c.alive).length;
    const k = crew / T.crew;
    if (T.sub === 'wagon') {
      // a wagon whose two drivers are killed is not stranded forever: the
      // draught team keeps plodding toward the goal at 40% speed (it used
      // to stop dead, which made two cheap crew kills a guaranteed stall)
      const crewK = crew === 0 ? 0.4 : 1;
      const goal = a.escortGoal || { x: 260, z: a.z };
      const gx = goal.x, gz = goal.z;
      const d = Math.hypot(gx - a.x, gz - a.z);
      // hold behind the escort screen: if enemies are within 26 m the wagon
      // stops and lets its guards clear them, instead of plodding into the
      // melee (a crewless wagon at 40% speed driving into a fight was the
      // main way wagons got isolated and ground down)
      // (fleeing men and single stragglers do not block it)
      let foes = 0;
      const n = w.query(a.x, a.z, 30 + a.radius);
      for (let k = 0; k < n; k++) {
        const t = w.agents[w.qbuf[k]];
        if (t.team !== a.team && isActive(t) && !t.fleeing && t.kind !== K_ENG) foes++;
      }
      const blocked = foes >= 2;
      const p = w.steerTo(a, gx, gz, 1, dt) || [gx, gz];
      a.dh = Math.atan2(p[0] - a.x, p[1] - a.z);
      a.dspd = blocked ? 0 : (d > 12 ? T.max : d > 0.6 ? T.max * Math.max(0.25, d / 12) : 0) * crewK;
      for (const c of a.crew) if (c.alive) c.st.push = 1;
      return;
    }
    if (T.sub === 'ram') {
      // a siege tower is taller than any gate arch: it works the outer gate only,
      // then draws aside to clear the breach for the rams
      const g = T.model === 'tower' ? (st.gates[0] && st.gates[0].alive ? st.gates[0] : null) : st.gates.find(x => x.alive);
      if (T.model === 'tower' && !g && a.mode !== 'done') { a.mode = 'done'; a.px = a.x + Math.sign(a.ramOff || 1) * 12; a.pz = a.z - 10; }
      if (!g || crew === 0) {
        a.dspd = 0; a.dh = a.heading;
        if (!g && a.mode === 'batter') { a.mode = 'done'; a.px = a.x - 3; a.pz = a.z - 10; }
        if (a.mode === 'done') { const d = Math.hypot(a.px - a.x, a.pz - a.z); a.dh = Math.atan2(a.px - a.x, a.pz - a.z); a.dspd = d > 1 && crew ? T.max : 0; }
        return;
      }
      // each ram takes its own battering point along the gate face, so
      // two rams on one gate do not queue for the same spot
      const gx = (g.x0 + g.x1) / 2 + (a.ramOff || 0), gz = g.z0 - 3.4;
      // concentric fortress: when the gate being battered falls, the ram
      // re-tasks to the next ring's gate — it must drive there first, not
      // keep swinging at the new gate from the old one's ruins
      if (a.mode === 'batter' && Math.hypot(gx - a.x, gz - a.z) > 2.5) a.mode = 'approach';
      if (a.mode === 'approach') {
        const d = Math.hypot(gx - a.x, gz - a.z);
        const p = w.steerTo(a, gx, gz, 1, dt) || [gx, gz];
        a.dh = d > 2 ? Math.atan2(p[0] - a.x, p[1] - a.z) : 0;
        a.dspd = d > 0.6 ? T.max * Math.sqrt(k) : 0;
        if (d < 0.8) { a.mode = 'batter'; a.q.swing = 0; a.modeT = 0; }
      } else if (a.mode === 'batter') {
        a.dh = 0; a.dspd = 0;
        a.modeT += dt * (0.5 + 0.5 * k);
        const ph = a.modeT % 2.4;
        a.q.swing = ph < 1.8 ? -Math.sin(ph / 1.8 * Math.PI / 2) : -1 + (ph - 1.8) / 0.6 * 1.6;
        if (ph >= 2.2 && !a.hitDone) {
          a.hitDone = true;
          g.hp -= randRange(70, 110) * (0.4 + 0.6 * k);
          if (w.fx) { w.fx.dustBurst(gx, 1.5, g.z0, 8, 1); w.fx.sparks(gx, 2, g.z0 - 0.2, 6); }
          w.spawnDebris(gx, 2, g.z0 - 0.3, 3, 0.2, 0x6a4a2a, 3);
          w.emit('gatehit', g);
          if (g.hp <= 0) this.breakGate(g);
        }
        if (ph < 2.2) a.hitDone = false;
      } else { a.dspd = 0; a.dh = a.heading; }
      for (const c of a.crew) if (c.alive) c.st.push = 1;
      return;
    }
    if (T.sub === 'onager') {
      const reg = a.reg;
      a.dspd = 0; a.dh = a.heading;
      if (reg.order === 'move' || reg.order === 'hold') {
        // creep to formation slot
        const tmp = { x: 0, z: 0 };
        reg.slotPos(a.slot, tmp);
        const d = Math.hypot(tmp.x - a.x, tmp.z - a.z);
        if (d > 1.5 && crew > 1) { a.dh = Math.atan2(tmp.x - a.x, tmp.z - a.z); a.dspd = T.max; }
      }
      if (crew < 2 || w.phase !== 'battle') return;
      const gate = T.shot && T.shot.breach ? breachTarget(w, a) : null;
      let tr = gate ? { cx: gate.x, cz: gate.z } : reg.targetReg && reg.targetReg.alive > 0 ? reg.targetReg : null;
      if (!tr) {
        let bd = T.range;
        for (const r of w.regs) {
          if (r.team === a.team || r.alive === 0) continue;
          const d = Math.hypot(r.cx - a.x, r.cz - a.z);
          if (d < bd && d > 25) { bd = d; tr = r; }
        }
      }
      if (!tr) return;
      a.dh = Math.atan2(tr.cx - a.x, tr.cz - a.z);
      a.fireT -= dt * k;
      a.q.swing = Math.max(0, a.q.swing - dt * 0.4);
      for (const c of a.crew) if (c.alive && c.st.action === ACT_NONE && a.fireT > 1) c.st.start(ACT_WORK, 0.9);
      if (a.fireT <= 0 && Math.abs(wrapAngle(a.dh - a.heading)) < 0.1) {
        a.fireT = randRange(7, 9.5);
        const t = gate || tr.agents[Math.floor(rand() * tr.agents.length)];
        if (T.shot) {
          if (gate || t && isActive(t)) { a.q.swing = 1; a.fireT = discharge(w, a, t, !!gate); }
        } else if (t && isActive(t)) {
          a.q.swing = 1;
          const fx = Math.sin(a.heading), fz = Math.cos(a.heading);
          w.fireMissile(a.x + fx * 0.5, a.y + 3.2, a.z + fz * 0.5, t, true, a.team, P_ROCK);
        }
      }
    }
  }

  breakGate(g) {
    const w = this.w, st = this.stage;
    if (!g.alive) return;
    st.breakGate(g);
    const gx = (g.x0 + g.x1) / 2;
    for (let i = 0; i < 18; i++) w.spawnDebris(gx + randRange(-3, 3), randRange(1, 5), g.z0 + randRange(0, 3), 1, 0.5, 0x6a4a2a, 6);
    if (w.fx) w.fx.dustBurst(gx, 2, g.z0 + 1, 30, 3);
    for (const r of w.regs) {
      if (Math.hypot(r.cx - gx, r.cz - g.z0) > 90) continue;
      for (const a of r.agents) w.moraleHit(a, r.team === 1 ? -0.12 : 0.1);
    }
    w.emit('gatebreak', g);
  }
}
