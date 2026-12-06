// RTS camera with follow and an automatic "film director" mode.
import * as THREE from 'three';
import { clamp, lerp, wrapAngle } from './util.js';
import { groundHeight, waterLevel } from './terrain.js';
import { K_INF, K_CAV, K_ELE, K_CHR } from './sim/defs.js';
import { F_WALL, F_TOWER, F_HOUSE } from './sim/stage.js';
import { isActive } from './sim/world.js';

// Private PRNG for camera choices so the director never touches the sim rand() stream.
let _camSeed = 0x51a7c0de;
function camRand() {
  _camSeed = (_camSeed * 1664525 + 1013904223) >>> 0;
  return _camSeed / 4294967296;
}
function camRange(a, b) { return a + (b - a) * camRand(); }

// Event weights and lifetimes for the cinematic priority queue.
const EVENT_SPEC = {
  gatebreak:        { weight: 10.0, ttl: 10, interrupt: true },
  generaldeath:     { weight: 9.5,  ttl: 8,  interrupt: true },
  commander_danger: { weight: 8.5,  ttl: 6,  interrupt: true },
  officerdeath:     { weight: 7.5,  ttl: 7,  interrupt: true },
  captaindeath:     { weight: 7.2,  ttl: 7,  interrupt: true },
  standardlost:     { weight: 7.0,  ttl: 7,  interrupt: true },
  ladder:           { weight: 6.8,  ttl: 8,  interrupt: true },
  rout:             { weight: 6.5,  ttl: 9,  interrupt: false },
  crash:            { weight: 5.5,  ttl: 6,  interrupt: false },
  charge:           { weight: 5.0,  ttl: 7,  interrupt: false },
  flee:             { weight: 3.5,  ttl: 5,  interrupt: false },
};

export class CameraRig {
  constructor(camera, dom) {
    this.camera = camera;
    this.baseFov = camera.fov || 50;
    this.povAgent = null;
    this.povYaw = 0;
    this.povBobT = 0;
    this.povDeadT = 0;
    this.target = new THREE.Vector3(0, 0, -30);
    this.yaw = Math.PI; this.pitch = 0.32; this.dist = 95;
    this.mode = 'free';
    this.keys = new Set();
    this.follow = null;
    this.shot = null; this.shotT = 0;
    this.events = [];
    this.recentRouts = [];
    this.recentTypes = [];
    this.recentRegs = [];
    this.anticipatedRegs = new WeakMap();
    this.subjectCooldown = new WeakMap();
    this.curSubjectKey = null;
    this.subjectDwell = 0;
    this.nextPovAt = 55;
    this.axisX = 0; this.axisZ = 1;
    this.axisSide = 1;
    this.firstClashT = null;
    this.lastRoutWideT = -99;
    this._boundWorld = null;
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.smoothPos = new THREE.Vector3();
    this.smoothLook = new THREE.Vector3();
    this.first = true;
    this.rotating = false;
    window.addEventListener('keydown', e => { if (!e.target.closest || !e.target.closest('input,select')) this.keys.add(e.code); });
    window.addEventListener('keyup', e => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    dom.addEventListener('wheel', e => {
      e.preventDefault();
      if (this.mode !== 'free') this.setMode('free');
      this.dist = clamp(this.dist * Math.pow(1.0015, e.deltaY), 4, Math.max(450, this.overviewDist || 0));
    }, { passive: false });
    dom.addEventListener('mousedown', e => {
      if (e.button === 1 || (e.button === 0 && e.altKey)) { this.rotating = true; e.preventDefault(); }
    });
    window.addEventListener('mouseup', () => { this.rotating = false; });
    window.addEventListener('mousemove', e => {
      if (!this.rotating) return;
      if (this.mode !== 'free') this.setMode('free');
      this.yaw -= e.movementX * 0.005;
      this.pitch = clamp(this.pitch + e.movementY * 0.004, 0.03, 1.45);
    });
    // touch: one finger pans along the camera's ground axes, two fingers pinch-zoom and
    // twist to yaw. Touches are tracked by identifier; a drag hands control to free mode.
    this.touches = new Map();
    this.pinch = null; // { d, a } last pinch distance / angle
    const onTouch = e => {
      if (e.type === 'touchstart') for (const t of e.changedTouches) this.touches.set(t.identifier, { x: t.clientX, y: t.clientY });
      if (this.touches.size) e.preventDefault();
      if (e.type === 'touchmove') {
        for (const t of e.changedTouches) {
          const p = this.touches.get(t.identifier);
          if (!p) continue;
          if (this.touches.size === 1) {
            if (this.mode !== 'free') this.setMode('free');
            const dx = t.clientX - p.x, dy = t.clientY - p.y;
            const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
            const rx = -fz, rz = fx;
            const s = this.dist * 0.0016;
            this.target.x -= (rx * dx + fx * dy) * s;
            this.target.z -= (rz * dx + fz * dy) * s;
            this.target.x = clamp(this.target.x, -450, 450); this.target.z = clamp(this.target.z, -450, 450);
          }
          p.x = t.clientX; p.y = t.clientY;
        }
        if (this.touches.size === 2) {
          if (this.mode !== 'free') this.setMode('free');
          const [p, q] = [...this.touches.values()];
          const d = Math.hypot(p.x - q.x, p.y - q.y) || 1;
          const a = Math.atan2(p.y - q.y, p.x - q.x);
          if (this.pinch) {
            this.dist = clamp(this.dist * this.pinch.d / d, 4, Math.max(450, this.overviewDist || 0));
            let da = a - this.pinch.a;
            if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2;
            this.yaw += da;
          }
          this.pinch = { d, a };
        }
      }
      if (e.type === 'touchend' || e.type === 'touchcancel') {
        for (const t of e.changedTouches) this.touches.delete(t.identifier);
        if (this.touches.size < 2) this.pinch = null;
      }
    };
    dom.addEventListener('touchstart', onTouch, { passive: false });
    dom.addEventListener('touchmove', onTouch, { passive: false });
    dom.addEventListener('touchend', onTouch, { passive: false });
    dom.addEventListener('touchcancel', onTouch, { passive: false });
  }
  bindWorld(world) {
    if (!world || this._boundWorld === world) return;
    this._boundWorld = world;
    this.events = [];
    this.recentRouts = [];
    this.recentTypes = [];
    this.recentRegs = [];
    this.anticipatedRegs = new WeakMap();
    this.subjectCooldown = new WeakMap();
    this.curSubjectKey = null;
    this.subjectDwell = 0;
    this.nextPovAt = world.time + camRange(50, 75);
    this.axisX = 0; this.axisZ = 1;
    this.axisSide = 1;
    this.firstClashT = null;
    this.lastRoutWideT = -99;
    world.on((type, data) => this.onEvent(type, data, world));
  }
  onEvent(type, data, world) {
    const spec = EVENT_SPEC[type];
    if (!spec || !data) return;
    let x = 0, z = 0, subject = null, reg = null, gate = null;
    if (type === 'gatebreak') {
      gate = data; x = data.cx; z = data.cz;
    } else if (type === 'ladder') {
      x = data.footX ?? data.cx ?? 0; z = data.footZ ?? data.cz ?? 0;
    } else if (type === 'rout' || type === 'standardlost' || type === 'charge') {
      reg = data; x = data.cx ?? 0; z = data.cz ?? 0;
    } else {
      subject = data; reg = data.reg || null;
      x = data.x ?? data.cx ?? 0; z = data.z ?? data.cz ?? 0;
    }
    if (type === 'rout') {
      this.recentRouts.push({ x, z, t: world.time });
      this.recentRouts = this.recentRouts.filter(r => world.time - r.t <= 16);
      // Several neighbouring routs -> widen out to show the collapsing flank
      if (this.recentRouts.length >= 2 && world.time - this.lastRoutWideT > 14) {
        const near = this.recentRouts.filter(r => Math.hypot(r.x - x, r.z - z) < 130);
        if (near.length >= 2) {
          let sx = 0, sz = 0;
          for (const r of near) { sx += r.x; sz += r.z; }
          this.lastRoutWideT = world.time;
          this.pushEvent('rout_cascade', {
            x: sx / near.length, z: sz / near.length, reg, weight: 8.2, ttl: 9, interrupt: true,
          }, world.time);
        }
      }
    }
    this.pushEvent(type, { x, z, subject, reg, gate, weight: spec.weight, ttl: spec.ttl, interrupt: spec.interrupt }, world.time);
  }
  // Centroids of surviving regiments per team (for story-arc vistas and framing).
  armyCentres(world) {
    const out = [{ x: 0, z: 0, n: 0 }, { x: 0, z: 0, n: 0 }];
    for (const r of world.regs) {
      if (!r || r.alive <= 0) continue;
      const c = out[r.team];
      if (!c) continue;
      c.x += r.cx * r.alive; c.z += r.cz * r.alive; c.n += r.alive;
    }
    for (const c of out) if (c.n > 0) { c.x /= c.n; c.z /= c.n; }
    return out;
  }
  // Update the smoothed battle axis (team 0 -> team 1) to maintain the 180-degree rule.
  updateBattleAxis(world, dt) {
    const ac = this.armyCentres(world);
    if (ac[0].n > 0 && ac[1].n > 0) {
      let dx = ac[1].x - ac[0].x, dz = ac[1].z - ac[0].z;
      const dl = Math.hypot(dx, dz);
      if (dl > 5) {
        dx /= dl; dz /= dl;
        const e = 1 - Math.exp(-dt * 0.4);
        this.axisX += (dx - this.axisX) * e;
        this.axisZ += (dz - this.axisZ) * e;
        const nl = Math.hypot(this.axisX, this.axisZ) || 1;
        this.axisX /= nl; this.axisZ /= nl;
      }
    }
  }
  // Return +1 or -1 for s.side so the camera stays on this.axisSide of the battle axis.
  consistentSide(a) {
    const sx = -this.axisZ * this.axisSide, sz = this.axisX * this.axisSide;
    if (!a) return this.axisSide;
    const fx = Math.sin(a.heading), fz = Math.cos(a.heading);
    const rx = -fz, rz = fx;
    return (sx * rx + sz * rz) >= 0 ? 1 : -1;
  }
  // Choose a shot type from pool avoiding recent repeats; when crossing the axis, use a high bridge shot.
  pickShotType(pool, crossAxis = false) {
    if (crossAxis) return camRand() < 0.5 ? 'high' : 'crane';
    const last = this.recentTypes[this.recentTypes.length - 1];
    const prev2 = this.recentTypes.slice(-2);
    let fresh = pool.filter(t => !prev2.includes(t));
    if (!fresh.length) fresh = pool.filter(t => t !== last);
    if (!fresh.length) fresh = pool;
    return fresh[Math.floor(camRand() * fresh.length)];
  }
  recordShot(type, reg) {
    this.recentTypes.push(type);
    if (this.recentTypes.length > 4) this.recentTypes.shift();
    if (reg) {
      this.recentRegs.push(reg);
      if (this.recentRegs.length > 3) this.recentRegs.shift();
    }
  }
  pushEvent(type, ev, now) {
    // Merge nearby duplicates of the same event type within 28 m
    for (const q of this.events) {
      if (q.type === type && Math.hypot(q.x - ev.x, q.z - ev.z) < 28) {
        q.t = now;
        q.count = (q.count || 1) + 1;
        q.weight = Math.max(q.weight, ev.weight) + Math.min(2.0, 0.35);
        if (ev.subject) q.subject = ev.subject;
        if (ev.reg) q.reg = ev.reg;
        if (ev.gate) q.gate = ev.gate;
        q.x = (q.x + ev.x) * 0.5;
        q.z = (q.z + ev.z) * 0.5;
        return;
      }
    }
    this.events.push({ type, ...ev, t: now, count: 1 });
    if (this.events.length > 32) this.events.shift();
  }
  pruneEvents(now) {
    for (let i = this.events.length - 1; i >= 0; i--) {
      const e = this.events[i];
      if (now - e.t > e.ttl) this.events.splice(i, 1);
    }
  }
  subjectKey(a, reg) { return reg || (a && a.reg) || a || null; }
  isSubjectOnCooldown(key, now) {
    if (!key) return false;
    const until = this.subjectCooldown.get(key);
    return until !== undefined && until > now;
  }
  eventScore(e, now) {
    const age = Math.max(0, now - e.t);
    const fresh = Math.max(0.15, 1 - age / e.ttl);
    let sc = e.weight * fresh;
    // Penalize events for a subject that just hit its dwell cap (except gatebreak/generaldeath)
    if (e.type !== 'gatebreak' && e.type !== 'generaldeath') {
      const k = this.subjectKey(e.subject, e.reg);
      if (this.isSubjectOnCooldown(k, now)) sc *= 0.2;
    }
    return sc;
  }
  popBestEvent(now) {
    this.pruneEvents(now);
    let bi = -1, bs = 0;
    for (let i = 0; i < this.events.length; i++) {
      const s = this.eventScore(this.events[i], now);
      if (s > bs) { bs = s; bi = i; }
    }
    if (bi < 0) return null;
    const ev = this.events.splice(bi, 1)[0];
    ev.score = bs;
    return ev;
  }
  peekBestEvent(now) {
    this.pruneEvents(now);
    let best = null, bs = 0;
    for (const e of this.events) {
      const s = this.eventScore(e, now);
      if (s > bs) { bs = s; best = e; }
    }
    return best ? { ev: best, score: bs } : null;
  }
  // Pick a live agent associated with an event (subject, regiment member, or nearest active fighter).
  resolveEventAgent(ev, world) {
    if (ev.subject && ev.subject.state !== 4 && isActive(ev.subject)) return ev.subject;
    if (ev.reg && ev.reg.agents) {
      for (const m of ev.reg.agents) if (isActive(m)) return m;
    }
    let best = null, bd = 35;
    for (const a of world.agents) {
      if (!isActive(a)) continue;
      const d = Math.hypot(a.x - ev.x, a.z - ev.z);
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }
  setMode(m, world) {
    if (world) this.bindWorld(world);
    if (m === 'overview' && world) {
      // start over the busiest spot, looking north over the Legion's back
      this.tour = null; this.tourT = 0;
      this.nextStop(world, true);
      this.yaw = Math.PI; this.pitch = 0.95; this.first = true;
    } else if (m === 'free' && this.mode !== 'free' && this.mode !== 'overview') {
      // hand control back from wherever the camera currently is
      this.target.copy(this.smoothLook);
      this.target.y = 0;
      const d = new THREE.Vector3().subVectors(this.smoothPos, this.smoothLook);
      this.dist = clamp(d.length(), 8, 300);
      this.yaw = Math.atan2(d.x, d.z);
      this.pitch = clamp(Math.asin(clamp(d.y / (d.length() || 1), -1, 1)), 0.05, 1.4);
    }
    this.mode = m;
    this.shotT = 0;
    if (m === 'pov' && world) {
      if (!this.follow || !isActive(this.follow)) this.follow = this.pickPovCandidate(world, this.follow);
      this.povDeadT = 0;
      this.cut = true;
    }
    if (m === 'follow' && world && (!this.follow || !isActive(this.follow))) this.follow = this.pickInteresting(world);
  }
  setFov(targetFov, dt) {
    if (!this.camera || this.camera.fov === undefined) return;
    const next = Math.abs(this.camera.fov - targetFov) < 0.05
      ? targetFov
      : lerp(this.camera.fov, targetFov, 1 - Math.exp(-dt * 8));
    if (next !== this.camera.fov) {
      this.camera.fov = next;
      if (this.camera.updateProjectionMatrix) this.camera.updateProjectionMatrix();
    }
  }
  // Pick a soldier suited for first-person POV: ladder climber, charging rider, or front-rank fighter.
  pickPovCandidate(world, preferred = null, strict = false) {
    if (!strict && preferred && isActive(preferred)) return preferred;
    if (!strict && preferred && preferred.reg && preferred.reg.alive > 0) {
      for (const m of preferred.reg.agents) if (isActive(m)) return m;
    }
    const cands = [];
    for (const a of world.agents) {
      if (!isActive(a)) continue;
      let s = 0;
      if (a.climbing) s = 8.5;
      else if ((a.kind === K_CAV || a.kind === K_CHR) && a.mode === 'charge') s = 7.5;
      else if (a.kind === K_INF && a.reg && a.slot < a.reg.cols && (a.reg.charging || (a.target && a.tdist < 6))) s = 6.8;
      else if (!strict && a.target && a.tdist < 6) s = 4.0;
      if (s > 0) {
        if (a.reg && this.recentRegs.includes(a.reg)) s -= 1.8;
        cands.push([s + camRand() * 1.5, a]);
      }
    }
    if (cands.length) {
      cands.sort((x, y) => y[0] - x[0]);
      return cands[Math.floor(camRand() * Math.min(8, cands.length))][1];
    }
    return strict ? null : this.pickInteresting(world);
  }
  // Position camera at a soldier's eye with smoothed facing yaw, stride bob, and wider 75-deg FOV.
  povFrame(a, dt, cut) {
    const ax = a.rag ? a.rag.x[0] : a.x, az = a.rag ? a.rag.x[2] : a.z;
    const ay = a.rag ? (a.rag.x[1] - 0.9) : (a.climbing ? a.y : Math.max(a.y, groundHeight(ax, az)));
    const eyeH = a.kind === K_INF ? 1.60 : a.kind === K_ELE ? 4.25 : a.kind === K_CHR ? 2.15 : 2.42;
    if (cut) this.povYaw = a.heading;
    else this.povYaw = wrapAngle(this.povYaw + wrapAngle(a.heading - this.povYaw) * (1 - Math.exp(-dt * 8)));
    const sp = Math.hypot(a.vx || 0, a.vz || 0);
    this.povBobT += dt * (a.kind === K_INF ? 10 : 12) * clamp(sp / 4, 0.2, 1.8);
    const bobY = Math.sin(this.povBobT) * clamp(sp * 0.014, 0, 0.08);
    const bobX = Math.cos(this.povBobT * 0.5) * clamp(sp * 0.008, 0, 0.04);
    const fx = Math.sin(this.povYaw), fz = Math.cos(this.povYaw);
    const rx = -fz, rz = fx;
    this.pos.set(ax + fx * 0.22 + rx * bobX, ay + eyeH + bobY, az + fz * 0.22 + rz * bobX);
    const pitchOff = a.climbing ? 0.35 : a.kind === K_ELE ? -0.18 : a.kind === K_CAV ? -0.06 : -0.02;
    this.look.set(this.pos.x + fx * 18, this.pos.y + pitchOff * 18, this.pos.z + fz * 18);
    this.povAgent = a;
    this.setFov(75, dt);
    if (cut) { this.smoothPos.copy(this.pos); this.smoothLook.copy(this.look); }
    this.apply(dt, 24);
  }
  // the box round every man still on the field, as a target and distance for the overview
  frameAll(world) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const a of world.agents) {
      if (!isActive(a)) continue;
      if (a.x < x0) x0 = a.x; if (a.x > x1) x1 = a.x;
      if (a.z < z0) z0 = a.z; if (a.z > z1) z1 = a.z;
    }
    // and the boats of a landing, with the men still in them
    if (world.landing) for (const b of world.landing.boats) {
      if (!b.cargo.length) continue;
      if (b.x < x0) x0 = b.x; if (b.x > x1) x1 = b.x;
      if (b.z < z0) z0 = b.z; if (b.z > z1) z1 = b.z;
    }
    if (x0 > x1) return null;
    // the frame is about 85 degrees wide and 55 high; the tilt stretches the depth
    return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, dist: Math.max(120, (x1 - x0 + 50) * 0.6, (z1 - z0 + 50) * 1.15) };
  }
  // Overview tour: a high view showing about a ninth of the whole field, moving slowly from one
  // crowd of men to the next. Crowds are found by counting men in cells the size of the view.
  nextStop(world, jump) {
    const f = this.frameAll(world);
    if (!f) return;
    const dist = Math.max(90, f.dist / 3), cell = dist * 0.8;
    const bins = new Map();
    for (const a of world.agents) {
      if (!isActive(a)) continue;
      const k = Math.floor(a.x / cell) * 4096 + Math.floor(a.z / cell);
      let c = bins.get(k);
      if (!c) { c = { n: 0, x: 0, z: 0 }; bins.set(k, c); }
      c.n++; c.x += a.x; c.z += a.z;
    }
    // men in the landing boats count as well
    if (world.landing) for (const b of world.landing.boats) {
      if (!b.cargo.length) continue;
      const k = Math.floor(b.x / cell) * 4096 + Math.floor(b.z / cell);
      let c = bins.get(k);
      if (!c) { c = { n: 0, x: 0, z: 0 }; bins.set(k, c); }
      const n = b.cargo.length * 1.5;
      c.n += n; c.x += b.x * n; c.z += b.z * n; c.boats = (c.boats || 0) + n;
    }
    // where the two armies meet counts double
    const spots = [...bins.values()].map(c => ({ x: c.x / c.n, z: c.z / c.n, n: c.n, boats: c.boats || 0 }));
    for (const sp of spots) for (const o of spots) if (o !== sp && Math.hypot(o.x - sp.x, o.z - sp.z) < cell * 1.5) sp.n += o.n * 0.5;
    spots.sort((a, b) => b.n - a.n);
    const top = spots.slice(0, 6);
    // go somewhere not seen lately, the busier the likelier
    const seen = this.tourSeen || (this.tourSeen = []);
    const fresh = top.filter(sp => !seen.some(v => Math.hypot(v.x - sp.x, v.z - sp.z) < cell));
    const pool = fresh.length ? fresh : top;
    let pick = pool[0];
    // the first look before a landing goes to the boats
    if (jump) for (const sp of spots) if (sp.boats > (pick.boats || 0)) pick = sp;
    if (!jump && pool.length > 1) { let r = camRand() * pool.reduce((t, sp) => t + sp.n, 0); for (const sp of pool) { r -= sp.n; if (r <= 0) { pick = sp; break; } } }
    seen.push({ x: pick.x, z: pick.z });
    if (seen.length > 3) seen.shift();
    this.tour = { x: pick.x, z: pick.z, dist, yaw0: this.yaw, spin: (camRand() < 0.5 ? -1 : 1) * 0.025 };
    this.tourT = camRange(9, 13);
    if (jump) { this.target.set(pick.x, 0, pick.z); this.dist = dist; }
  }
  followAgent(a) { this.follow = a; this.mode = 'follow'; }

  // a living general or wing commander with the enemy at his horse's head, wounded, or just hit
  commanderInDanger(world) {
    let best = null, bs = 0;
    for (const army of world.armies) {
      if (!army) continue;
      for (const c of [army.general, ...army.wings.map(w => w.commander)]) {
        if (!c || !isActive(c) || !c.crew || !c.crew[0] || !c.crew[0].alive) continue;
        const r = c.crew[0];
        let s = 0;
        const e = world.nearestEnemy(c, 22);
        if (e) s += 3 + (22 - Math.hypot(e.x - c.x, e.z - c.z)) * 0.2;
        if (r.hp < r.maxHp * 0.6) s += 2;
        if (world.time - (c.lastHitT === undefined ? -10 : c.lastHitT) < 4) s += 2;
        if (s > 0 && c.rank >= 3) s += 2; // the general above all
        if (s > bs) { bs = s; best = c; }
      }
    }
    return bs >= 3 ? best : null;
  }
  // Detect charging cavalry/elephants/chariots 2-4 s before impact for an anticipation cut.
  findIncomingCharge(world) {
    let best = null, bestTti = 99;
    for (const r of world.regs) {
      if (!r || r.alive <= 0 || r.order !== 'charge' || !r.targetReg || r.targetReg.alive <= 0) continue;
      const lastT = this.anticipatedRegs.get(r);
      if (lastT !== undefined && world.time - lastT < 16) continue;
      let lead = null, bestD = 1e9;
      const tr = r.targetReg;
      for (const m of r.agents) {
        if (!isActive(m)) continue;
        if (m.kind !== K_CAV && m.kind !== K_ELE && m.kind !== K_CHR) break;
        if (m.mode !== 'charge') continue;
        const d = Math.hypot(tr.cx - m.x, tr.cz - m.z);
        if (d < bestD) { bestD = d; lead = m; }
      }
      if (!lead) continue;
      const dx = tr.cx - lead.x, dz = tr.cz - lead.z, dist = Math.hypot(dx, dz) || 1;
      const vClose = (lead.vx * dx + lead.vz * dz) / dist;
      if (vClose < 4.5) continue;
      const tti = Math.max(0, dist - 6) / vClose;
      if (tti >= 2.0 && tti <= 4.2 && tti < bestTti) {
        bestTti = tti;
        best = { subject: lead, reg: r, targetReg: tr, tti };
      }
    }
    return best;
  }
  pickInteresting(world) {
    const cands = [];
    for (const a of world.agents) {
      if (!isActive(a)) continue;
      let s = 0;
      const sp = Math.hypot(a.vx, a.vz);
      if (a.kind === K_CAV && a.mode === 'charge') s += 3 + sp * 0.3;
      if (a.kind === K_ELE && a.mode === 'charge') s += 4;
      if (a.kind === K_CHR && a.mode === 'charge') s += 3;
      if (a.kind === K_INF) {
        if (a.reg.charging && sp > 3) s += 2;
        if (a.target && a.tdist < 6) s += 2.5;
        if (a.slot < a.reg.cols) s += 0.5; // front rank
      }
      if (a.climbing) s += 5;
      if (a.swimming) s += 2;
      if (a.job) s += 1.5;
      if (a.kind === 5 && (a.mode === 'batter' || a.mode === 'approach')) s += 4;
      if (a.rank >= 2 && a.target) s += 3;
      const sk = this.subjectKey(a, a.reg);
      if (this.isSubjectOnCooldown(sk, world.time) || sk === this.curSubjectKey) s -= 8.0;
      else if (a.reg && this.recentRegs.includes(a.reg)) s -= 2.2;
      if (s > 0) cands.push([s + camRand() * 2, a]);
    }
    if (!cands.length) {
      const al = world.agents.filter(isActive);
      return al.length ? al[Math.floor(camRand() * al.length)] : null;
    }
    cands.sort((x, y) => y[0] - x[0]);
    return cands[Math.floor(camRand() * Math.min(12, cands.length))][1];
  }

  update(dt, world) {
    this.bindWorld(world);
    const k = this.keys;
    if (this.mode === 'overview') {
      // glide to the next crowd and turn slowly round it
      this.tourT -= dt;
      if (this.tourT <= 0 || !this.tour) this.nextStop(world, false);
      const t = this.tour;
      if (t) {
        const e = 1 - Math.exp(-dt * 0.45);
        this.target.x += (t.x - this.target.x) * e; this.target.z += (t.z - this.target.z) * e;
        this.dist += (t.dist - this.dist) * e;
        this.yaw += t.spin * dt;
        this.yaw += (Math.PI - this.yaw) * dt * 0.02; // never far from looking north
        this.overviewDist = Math.max(this.dist, t.dist);
      }
    }
    if (this.mode === 'free' || this.mode === 'overview') {
      this.povAgent = null;
      this.setFov(this.baseFov, dt);
      const sp = this.dist * 0.9 * dt * (k.has('ShiftLeft') ? 3 : 1);
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
      const rx = -fz, rz = fx;
      if (k.has('KeyW') || k.has('ArrowUp')) { this.target.x += fx * sp; this.target.z += fz * sp; }
      if (k.has('KeyS') || k.has('ArrowDown')) { this.target.x -= fx * sp; this.target.z -= fz * sp; }
      if (k.has('KeyD') || k.has('ArrowRight')) { this.target.x += rx * sp; this.target.z += rz * sp; }
      if (k.has('KeyA') || k.has('ArrowLeft')) { this.target.x -= rx * sp; this.target.z -= rz * sp; }
      if (k.has('KeyQ')) this.yaw += dt * 1.4;
      if (k.has('KeyE')) this.yaw -= dt * 1.4;
      if (k.has('KeyR')) this.pitch = clamp(this.pitch + dt, 0.03, 1.45);
      if (k.has('KeyF')) this.pitch = clamp(this.pitch - dt, 0.03, 1.45);
      this.target.x = clamp(this.target.x, -450, 450); this.target.z = clamp(this.target.z, -450, 450);
      this.target.y = groundHeight(this.target.x, this.target.z);
      const cp = Math.cos(this.pitch);
      this.pos.set(
        this.target.x + Math.sin(this.yaw) * cp * this.dist,
        this.target.y + Math.sin(this.pitch) * this.dist + 1.5,
        this.target.z + Math.cos(this.yaw) * cp * this.dist,
      );
      this.look.copy(this.target); this.look.y += 1.5;
      this.apply(dt, 12);
      return;
    }
    if (this.mode === 'pov') {
      let a = this.follow;
      if (!a || a.state === 4) {
        this.follow = a = this.pickPovCandidate(world, a, false);
        this.povDeadT = 0; this.cut = true;
      } else if (!isActive(a)) {
        this.povDeadT += dt;
        if (this.povDeadT > 1.1) {
          this.follow = a = this.pickPovCandidate(world, a, false);
          this.povDeadT = 0; this.cut = true;
        }
      } else {
        this.povDeadT = 0;
      }
      if (!a) { this.povAgent = null; this.setFov(this.baseFov, dt); return; }
      this.povFrame(a, dt, this.cut);
      this.cut = false;
      return;
    }
    if (this.mode === 'follow') {
      this.povAgent = null;
      this.setFov(this.baseFov, dt);
      const a = this.follow;
      if (!a || a.state === 4) { this.follow = this.pickInteresting(world); return; }
      const ax = a.rag ? a.rag.x[0] : a.x, az = a.rag ? a.rag.x[2] : a.z;
      const gy = groundHeight(ax, az);
      const h = a.kind === K_INF ? 2.6 : a.kind === K_ELE ? 5.5 : 3.2;
      const back = a.kind === K_INF ? 6 : a.kind === K_ELE ? 14 : 9;
      const fx = Math.sin(a.heading), fz = Math.cos(a.heading);
      if (k.has('KeyQ')) this.yaw += dt * 1.4;
      if (k.has('KeyE')) this.yaw -= dt * 1.4;
      const orbit = this.yaw - Math.PI;
      const ox = -(fx * Math.cos(orbit) - fz * Math.sin(orbit)), oz = -(fz * Math.cos(orbit) + fx * Math.sin(orbit));
      this.pos.set(ax + ox * back, gy + h + 0.8, az + oz * back);
      this.look.set(ax + fx * 8, gy + 1.0, az + fz * 8);
      this.apply(dt, 4);
      if (!isActive(a)) {
        this.shotT += dt;
        if (this.shotT > 3.5) { this.follow = this.pickInteresting(world); this.shotT = 0; }
      }
      return;
    }
    // cinematic director
    this.shotT -= dt;
    this.updateBattleAxis(world, dt);
    // Track continuous dwell on the same subject and cap at ~14 s so the camera moves on
    const activeKey = this.shot && !this.shot.anchor && !this.shot.boat ? this.subjectKey(this.shot.a, this.shot.a && this.shot.a.reg) : null;
    if (activeKey && activeKey === this.curSubjectKey) {
      this.subjectDwell += dt;
    } else {
      this.curSubjectKey = activeKey;
      this.subjectDwell = activeKey ? dt : 0;
    }
    const dwellExceeded = activeKey && this.subjectDwell >= 14.0;
    if (dwellExceeded) {
      this.subjectCooldown.set(activeKey, world.time + 22);
      this.shotT = 0;
    }
    // Story arc: battle end -> winner vista; deploy -> vista over both formations
    if (world.ended) {
      if (!this.shot || this.shot.type !== 'winnerVista') {
        const cnt = world.counts();
        const winTeam = cnt[0] >= cnt[1] ? 0 : 1;
        const ac = this.armyCentres(world);
        const w = ac[winTeam].n > 0 ? ac[winTeam] : { x: 0, z: 0 };
        this.shot = { anchor: true, type: 'winnerVista', winTeam, fx: w.x, fz: w.z, span: 65, importance: 12, t: 0, ang: camRand() * 6.28 };
        this.shotT = 999;
        this.cut = true;
      }
    } else if (world.phase === 'deploy') {
      if (!this.shot || this.shot.type !== 'deployVista') {
        const f = this.frameAll(world) || { x: 0, z: 0, dist: 140 };
        this.shot = { anchor: true, type: 'deployVista', fx: f.x, fz: f.z, span: clamp(f.dist * 0.75, 70, 180), importance: 1, t: 0, ang: Math.PI * 0.65 };
        this.shotT = 999;
        this.cut = true;
      }
    } else {
      if (this.shot && this.shot.type === 'deployVista') { this.shot = null; this.shotT = 0; }
      // Detect first sustained engagement to move closer onto the frontline clash
      if (this.firstClashT === null) {
        let engRegs = 0;
        for (const r of world.regs) if (r.alive > 0 && r.engaged) engRegs++;
        if (engRegs >= 2) {
          this.firstClashT = world.time;
          if (this.shot && (this.shot.type === 'wide' || this.shot.type === 'vista')) this.shotT = Math.min(this.shotT, 0.5);
        }
      }
    }
    const inOpeningClash = this.firstClashT !== null && world.time - this.firstClashT < 18;
    // Periodically check commanders in danger & oncoming heavy charges for anticipation cuts
    this.dangerT = (this.dangerT || 0) - dt;
    if (this.dangerT <= 0) {
      this.dangerT = 0.6;
      const cmd = this.commanderInDanger(world);
      const cmdKey = cmd ? this.subjectKey(cmd, cmd.reg) : null;
      if (cmd && cmd !== (this.shot && this.shot.a) && !this.isSubjectOnCooldown(cmdKey, world.time)) {
        const spec = EVENT_SPEC.commander_danger;
        this.pushEvent('commander_danger', { x: cmd.x, z: cmd.z, subject: cmd, reg: cmd.reg, weight: spec.weight, ttl: spec.ttl, interrupt: true }, world.time);
      }
      const inc = this.findIncomingCharge(world);
      if (inc) {
        this.anticipatedRegs.set(inc.reg, world.time);
        this.pushEvent('anticipate', {
          x: inc.targetReg.cx, z: inc.targetReg.cz, subject: inc.subject, reg: inc.reg, targetReg: inc.targetReg,
          weight: 7.4, ttl: 3.5, interrupt: true,
        }, world.time);
      }
    }
    // Check whether a high-priority event should interrupt the current shot
    const curElapsed = this.shot ? this.shot.t : 99;
    const curImp = this.shot ? (this.shot.importance || 0) : 0;
    const topEv = this.peekBestEvent(world.time);
    const subjectGone = this.shot && !this.shot.boat && !this.shot.anchor && (!this.shot.a || this.shot.a.state === 4);
    const canCutOrdinary = curElapsed >= 3.0;
    const shouldInterrupt = topEv && topEv.ev.interrupt && (
      (topEv.score >= 9.0 && curElapsed >= 1.2 && curImp < 9.0) ||
      (curElapsed >= 2.0 && topEv.score > curImp + 2.2)
    );
    if (shouldInterrupt || subjectGone || dwellExceeded || (this.shotT <= 0 && canCutOrdinary) || !this.shot) {
      // Schedule a cinematic POV cut roughly once every 60-90 s during battle when a good candidate exists
      const emergency = topEv && topEv.score >= 9.0;
      const povDue = world.phase === 'battle' && !world.ended && !emergency && world.time >= this.nextPovAt;
      const povCand = povDue ? this.pickPovCandidate(world, null, true) : null;
      if (povCand) {
        this.shot = { a: povCand, type: 'pov', importance: 5.0, t: 0, side: 1, ang: 0 };
        this.recordShot('pov', povCand.reg);
        this.nextPovAt = world.time + camRange(60, 90);
        this.shotT = camRange(4.5, 6.0);
        this.cut = true;
      } else {
        const ev = this.popBestEvent(world.time);
        const L = world.landing;
        const boats = L ? L.boats.filter(b => b.state === 'out' || b.state === 'unload') : [];
        const fighting = world.regs.some(r => r.engaged);
        if (ev) {
          const dwell = clamp(4.2 + ev.score * 0.45, 4.5, 10.0);
          if (ev.type === 'gatebreak' && ev.gate) {
            // Gate breach hold: anchor to the shattered gate until troops finish pouring through
            this.shot = {
              anchor: true, gate: ev.gate, evType: 'gatebreak', importance: 10.5,
              type: 'gatebreach', side: camRand() < 0.5 ? 1 : -1, t: 0, quietT: 0, maxHold: 22, ang: camRand() * 6.28,
            };
            this.shotT = 6.0;
            this.cut = true;
          } else if (ev.type === 'rout_cascade') {
            // Several neighbouring routs: widen out to frame the collapsing flank
            this.shot = {
              anchor: true, evType: 'rout_cascade', importance: ev.score,
              type: 'wide', fx: ev.x, fz: ev.z, span: 95, side: camRand() < 0.5 ? 1 : -1, t: 0, ang: camRand() * 6.28,
            };
            this.shotT = camRange(8, 11);
            this.cut = true;
          } else if (ev.type === 'anticipate' && ev.subject && ev.targetReg) {
            // Anticipation shot: plant behind the receiving line watching the heavy charge thunder in
            this.shot = {
              a: ev.subject, tr: ev.targetReg, evType: 'anticipate', importance: ev.score,
              type: 'anticipate', side: this.consistentSide(ev.subject), t: 0, ang: 0,
            };
            this.recordShot('anticipate', ev.reg);
            this.shotT = camRange(5.5, 7.0);
            this.cut = true;
          } else {
            const a = this.resolveEventAgent(ev, world);
            const evKey = a ? this.subjectKey(a, a.reg) : null;
            if (a && (!dwellExceeded || evKey !== activeKey)) {
              const types = ev.type === 'rout' || ev.type === 'standardlost'
                ? ['high', 'crane', 'side']
                : ev.type === 'ladder'
                  ? ['side', 'high', 'crane']
                  : ['side', 'high', 'crane', 'chase'];
              const type = this.pickShotType(types);
              this.shot = {
                a, danger: ev.type === 'commander_danger', evType: ev.type, importance: ev.score,
                type, side: this.consistentSide(a), t: 0, ang: camRand() * 6.28,
              };
              this.recordShot(type, a.reg);
              this.shotT = dwell;
              this.cut = true;
            } else {
              this.shot = null;
            }
          }
        } else if (boats.length && camRand() < (fighting ? 0.12 : 0.35)) {
          const b = boats[Math.floor(camRand() * boats.length)];
          const types = b.state === 'unload' ? ['beach', 'beach', 'boatHigh'] : ['boatChase', 'boatSide', 'boatHigh', 'boatFront'];
          this.shot = { boat: b, importance: 3.0, type: types[Math.floor(camRand() * types.length)], side: camRand() < 0.5 ? 1 : -1, t: 0, ang: camRand() * 6.28 };
          this.shotT = camRange(6, 9);
          this.cut = true;
        } else this.shot = null; // an ordinary shot, picked below
      }
    }
    if (this.shot && this.shot.boat) { this.povAgent = null; this.setFov(this.baseFov, dt); this.boatShot(dt, world); return; }
    if (!this.shot || (!this.shot.anchor && (!this.shot.a || this.shot.a.state === 4))) {
      const a = this.pickInteresting(world);
      if (!a) return;
      const types = inOpeningClash
        ? (a.kind === K_INF ? ['chase', 'side', 'front', 'low'] : ['chase', 'side', 'front', 'low'])
        : (a.kind === K_INF ? ['chase', 'side', 'front', 'crane', 'high', 'side'] : ['chase', 'side', 'front', 'crane', 'low', 'high']);
      // Occasionally cross the battle axis, always bridging through a high/crane neutral shot
      const crossAxis = !inOpeningClash && camRand() < 0.12;
      if (crossAxis) this.axisSide = -this.axisSide;
      const type = this.pickShotType(types, crossAxis);
      this.shot = { a, importance: inOpeningClash ? 3.5 : 2.5, type, side: this.consistentSide(a), t: 0, ang: camRand() * 6.28 };
      this.shotT = camRange(5, 8);
      // now and then pull right back to show the whole engagement (suppressed during opening clash)
      if (!inOpeningClash && !crossAxis && camRand() < 0.2) {
        const r = a.reg;
        let er = null, ed = 1e9;
        if (r) for (const o of world.regs) {
          if (o.team === r.team || o.alive === 0) continue;
          const d = Math.hypot(o.cx - r.cx, o.cz - r.cz);
          if (d < ed) { ed = d; er = o; }
        }
        if (r && er) {
          const sh = this.shot;
          sh.type = this.pickShotType(['wide', 'vista']);
          sh.r = r; sh.er = er;
          sh.fx = (r.cx + er.cx) / 2; sh.fz = (r.cz + er.cz) / 2;     // middle of the clash
          sh.rx = r.cx; sh.rz = r.cz; sh.ex = er.cx; sh.ez = er.cz;
          sh.span = Math.max(40, Math.min(160, ed));                    // how far apart the two sides are
          // Keep vista on the consistent side of the battle axis
          const vx = er.cx - r.cx, vz = er.cz - r.cz;
          const vside = (-vz * (-this.axisZ * this.axisSide) + vx * (this.axisX * this.axisSide)) >= 0 ? 1 : -1;
          sh.side = vside;
          this.shotT = camRange(9, 13);
        }
      }
      this.recordShot(this.shot.type, a.reg);
      this.cut = true;
    }
    const s = this.shot, a = s.a;
    s.t += dt;
    if (s.type === 'pov' && a) {
      if (!isActive(a)) { this.shotT = 0; this.povAgent = null; this.setFov(this.baseFov, dt); return; }
      this.povFrame(a, dt, this.cut);
      this.cut = false;
      return;
    }
    this.povAgent = null;
    this.setFov(this.baseFov, dt);
    if (s.type === 'gatebreach' && s.gate) {
      const g = s.gate;
      // Count active troops pouring through or fighting at the breach; release after ~4 quiet s
      let pouring = 0;
      for (const ag of world.agents) {
        if (!isActive(ag)) continue;
        if (Math.hypot(ag.x - g.cx, ag.z - g.cz) < 18 && (Math.hypot(ag.vx, ag.vz) > 0.6 || ag.target)) pouring++;
      }
      if (pouring >= 3) s.quietT = 0;
      else s.quietT += dt;
      if (s.quietT < 4.0 && s.t < s.maxHold) this.shotT = Math.max(this.shotT, 0.5);
      else this.shotT = 0;
      const baseY = g.base !== undefined ? g.base : groundHeight(g.cx, g.cz);
      const drift = clamp(s.t * 0.5, 0, 5);
      const px = g.cx + s.side * (11 + drift), pz = g.cz + 16;
      this.pos.set(px, Math.max(groundHeight(px, pz), baseY) + 6.5, pz);
      this.look.set(g.cx, baseY + 2.2, g.cz - 2);
      this.ensureSightline(world);
      if (this.cut) { this.smoothPos.copy(this.pos); this.smoothLook.copy(this.look); this.cut = false; }
      this.apply(dt, 3.5);
      return;
    }
    if (s.type === 'deployVista' || s.type === 'winnerVista') {
      if (s.type === 'winnerVista') {
        const ac = this.armyCentres(world);
        const w = ac[s.winTeam];
        if (w && w.n > 0) {
          const e = 1 - Math.exp(-dt * 0.5);
          s.fx += (w.x - s.fx) * e; s.fz += (w.z - s.fz) * e;
        }
      }
      const R = s.type === 'deployVista' ? s.span * 0.95 : 58 + s.t * 1.2;
      const ang = s.ang + s.t * (s.type === 'deployVista' ? 0.045 : 0.06);
      const px = s.fx + Math.cos(ang) * R, pz = s.fz + Math.sin(ang) * R;
      const baseY = Math.max(groundHeight(px, pz), groundHeight(s.fx, s.fz));
      this.pos.set(px, baseY + (s.type === 'deployVista' ? 38 + s.span * 0.16 : 26 + s.t * 0.4), pz);
      this.look.set(s.fx, groundHeight(s.fx, s.fz) + 2, s.fz);
      this.ensureSightline(world);
      if (this.cut) { this.smoothPos.copy(this.pos); this.smoothLook.copy(this.look); this.cut = false; }
      this.apply(dt, 2.5);
      return;
    }
    if (s.r && s.er && s.r.alive && s.er.alive) {
      // the two lines keep moving: let the framing follow them
      const k = 1 - Math.exp(-dt * 0.8);
      s.rx += (s.r.cx - s.rx) * k; s.rz += (s.r.cz - s.rz) * k; s.ex += (s.er.cx - s.ex) * k; s.ez += (s.er.cz - s.ez) * k;
      s.fx = (s.rx + s.ex) / 2; s.fz = (s.rz + s.ez) / 2;
    }
    const ax = a ? (a.rag ? a.rag.x[0] : a.x) : (s.fx || 0);
    const az = a ? (a.rag ? a.rag.x[2] : a.z) : (s.fz || 0);
    const gy = groundHeight(ax, az);
    const fx = a ? Math.sin(a.heading) : 0, fz = a ? Math.cos(a.heading) : 1;
    const rx = -fz, rz = fx;
    const h = !a || a.kind === K_INF ? 1.6 : a.kind === K_ELE ? 4.5 : 2.4;
    const sc = !a || a.kind === K_INF ? 1 : a.kind === K_ELE ? 2.2 : 1.5;
    switch (s.type) {
      case 'chase':
        // over the shoulder, high enough to see over the ranks
        this.pos.set(ax - fx * 8 * sc + rx * 1.5 * s.side, gy + 2.6 * sc + 0.8, az - fz * 8 * sc + rz * 1.5 * s.side);
        this.look.set(ax + fx * 12, gy + 0.8, az + fz * 12);
        break;
      case 'side': {
        // tracking shot from outside the unit's flank
        const r = a.reg;
        let off = 12 * sc;
        if (a.kind === K_INF && r) {
          const half = r.cols * r.spX * 0.5;
          const lat = (ax - r.cx) * rx + (az - r.cz) * rz;
          off = Math.max(10, half - lat * s.side + 9);
        }
        this.pos.set(ax + rx * off * s.side + fx * 3, gy + 2.0, az + rz * off * s.side + fz * 3);
        this.look.set(ax + fx * 2, gy + h * 0.6, az + fz * 2);
        break;
      }
      case 'anticipate': {
        // Planted just behind the receiving line looking over their shoulders at the incoming charge
        if (s.px === undefined && s.tr) {
          let dx = s.tr.cx - ax, dz = s.tr.cz - az;
          const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
          const sx = -dz * s.side, sz = dx * s.side;
          s.px = s.tr.cx + dx * 10 + sx * 3.5;
          s.pz = s.tr.cz + dz * 10 + sz * 3.5;
        }
        const px = s.px ?? (ax + fx * 26), pz = s.pz ?? (az + fz * 26);
        this.pos.set(px, groundHeight(px, pz) + 2.6, pz);
        this.look.set(ax, gy + h * 0.75, az);
        break;
      }
      case 'front': {
        // camera planted ahead of the charge; the unit comes straight at it
        if (!s.px) { s.px = ax + fx * 30 * sc + rx * 4 * s.side; s.pz = az + fz * 30 * sc + rz * 4 * s.side; }
        this.pos.set(s.px, groundHeight(s.px, s.pz) + 1.2, s.pz);
        this.look.set(ax, gy + h * 0.7, az);
        break;
      }
      case 'low':
        this.pos.set(ax + fx * 8 * sc + rx * 5 * s.side, gy + 0.8, az + fz * 8 * sc + rz * 5 * s.side);
        this.look.set(ax, gy + h, az);
        break;
      case 'high':
        this.pos.set(ax - fx * 22 + rx * 8 * s.side, gy + 16, az - fz * 22 + rz * 8 * s.side);
        this.look.set(ax + fx * 10, gy, az + fz * 10);
        break;
      case 'wide': {
        // high, slowly orbiting and backing off: the whole clash in frame, aimed at local ground
        const R = 50 + s.span * 0.5 + s.t * 2, ang = s.ang + s.t * 0.07;
        const px = s.fx + Math.cos(ang) * R, pz = s.fz + Math.sin(ang) * R;
        const fy = groundHeight(s.fx, s.fz);
        const baseY = Math.max(groundHeight(px, pz), fy);
        this.pos.set(px, baseY + 28 + s.span * 0.2 + s.t, pz);
        this.look.set(s.fx, fy + 2, s.fz);
        break;
      }
      case 'vista': {
        // from behind one army, over the heads, looking across at the other; drifts sideways
        let dx = s.ex - s.rx, dz = s.ez - s.rz;
        const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
        const sx = -dz * s.side, sz = dx * s.side;
        const back = 55 + s.span * 0.3, drift = -12 + s.t * 2.2;
        const px = s.rx - dx * back + sx * (20 + drift), pz = s.rz - dz * back + sz * (20 + drift);
        const lx = s.fx + dx * 10, lz = s.fz + dz * 10;
        const ly = groundHeight(lx, lz);
        this.pos.set(px, Math.max(groundHeight(px, pz), ly) + 20 + s.span * 0.12, pz);
        this.look.set(lx, ly + 2, lz);
        break;
      }
      case 'crane': {
        const ang = s.ang + s.t * 0.12;
        this.pos.set(ax + Math.cos(ang) * 30, gy + 14 + s.t * 1.2, az + Math.sin(ang) * 30);
        this.look.set(ax, gy + 1, az);
        break;
      }
    }
    this.ensureSightline(world);
    if (this.cut) { this.smoothPos.copy(this.pos); this.smoothLook.copy(this.look); this.cut = false; }
    this.apply(dt, s.type === 'front' || s.type === 'anticipate' ? 30 : s.type === 'wide' || s.type === 'vista' ? 3 : 5);
  }
  // Sample both terrain and raster structures (walls, towers, houses) at the camera and
  // along the sightline ray, lifting the camera clear of walls, roofs, and ridges.
  ensureSightline(world) {
    const st = world && world.stage;
    if (!st || !st.terrain) return;
    const p = this.pos, l = this.look;
    const STRUCT = F_WALL | F_TOWER | F_HOUSE;
    const surfClear = (x, z) => {
      const th = st.terrain(x, z);
      const fh = st.floorAt ? st.floorAt(x, z) : th;
      const fl = st.flagAt ? st.flagAt(x, z) : 0;
      const extra = (fl & STRUCT) ? 2.4 : 1.2;
      return Math.max(th, fh) + extra;
    };
    // Keep the camera itself clear of walls, towers, merlons, and house roofs (2.2 m halo)
    let reqY = p.y;
    for (const [ox, oz] of [[0, 0], [2.2, 0], [-2.2, 0], [0, 2.2], [0, -2.2]]) {
      const c = surfClear(p.x + ox, p.z + oz);
      if (c > reqY) reqY = c;
    }
    if (reqY > p.y) p.y = reqY;
    // Check sightline samples along camera -> look (stop slightly before subject on a wall)
    const steps = 7;
    for (let i = 1; i <= steps; i++) {
      const t = i / (steps + 1);
      if (t > 0.82 && st.flagAt && (st.flagAt(l.x, l.z) & STRUCT)) continue;
      const sx = p.x + (l.x - p.x) * t;
      const sz = p.z + (l.z - p.z) * t;
      const clearance = surfClear(sx, sz);
      const lineY = p.y * (1 - t) + l.y * t;
      if (clearance > lineY) {
        const need = (clearance - l.y * t) / (1 - t);
        if (need > reqY) reqY = need;
      }
    }
    if (reqY > p.y) p.y = Math.min(reqY, p.y + 35);
  }
  boatShot(dt, world) {
    const s = this.shot, b = s.boat, WL = world.stage.WL;
    s.t += dt;
    const fx = Math.sin(b.heading), fz = Math.cos(b.heading), rx = fz, rz = -fx;
    const bowX = b.x + fx * b.len * 0.5, bowZ = b.z + fz * b.len * 0.5;
    switch (s.type) {
      case 'boatChase':
        // astern and a little above: the boat's crowd and the beach ahead
        this.pos.set(b.x - fx * 15 + rx * 4 * s.side, WL + 5, b.z - fz * 15 + rz * 4 * s.side);
        this.look.set(b.x + fx * 14, WL + 1, b.z + fz * 14);
        break;
      case 'boatSide':
        this.pos.set(b.x + rx * 17 * s.side + fx * 5, WL + 2.6, b.z + rz * 17 * s.side + fz * 5);
        this.look.set(b.x + fx * 2, WL + 1, b.z + fz * 2);
        break;
      case 'boatFront':
        // from the beach, looking out at the boats coming in
        if (s.px === undefined) { s.px = b.dx + rx * 10 * s.side; s.pz = b.dz + 9; }
        this.pos.set(s.px, groundHeight(s.px, s.pz) + 1.8, s.pz);
        this.look.set(b.x, WL + 1.2, b.z);
        break;
      case 'beach':
        // on the sand beside the bow as the men step out
        if (s.px === undefined) { s.px = bowX + fx * 12 + rx * 9 * s.side; s.pz = bowZ + fz * 12 + rz * 9 * s.side; }
        this.pos.set(s.px, groundHeight(s.px, s.pz) + 1.7, s.pz);
        this.look.set(bowX - fx * 1, WL + 0.9, bowZ - fz * 1);
        break;
      default: { // boatHigh: slow crane round the boat
        const ang = s.ang + s.t * 0.1;
        this.pos.set(b.x + Math.cos(ang) * 26, WL + 15 + s.t, b.z + Math.sin(ang) * 26);
        this.look.set(b.x, WL, b.z);
      }
    }
    if (this.cut) { this.smoothPos.copy(this.pos); this.smoothLook.copy(this.look); this.cut = false; }
    this.apply(dt, s.type === 'beach' || s.type === 'boatFront' ? 30 : 5);
  }
  apply(dt, stiffness) {
    const k = this.first ? 1 : 1 - Math.exp(-stiffness * dt);
    this.first = false;
    // the camera never goes under water, in any mode: the floor for the
    // camera height is the higher of the ground and the water surface
    // (+ margin). waterLevel() reads the stage's live WL, so the clamp
    // follows the flood as it rises; on a frozen river the ice sheet
    // sits at WL - 0.08, so the same line keeps the camera above it.
    // Clamping the desired pos as well as the smoothed one keeps the
    // rig from being dragged down and snapping back at the shore.
    const wl = waterLevel();
    const w = wl > -1e8 ? wl + 0.45 : -Infinity;
    if (this.pos.y < w) this.pos.y = w;
    this.smoothPos.lerp(this.pos, k);
    this.smoothLook.lerp(this.look, k);
    const g = Math.max(groundHeight(this.smoothPos.x, this.smoothPos.z) + 0.4, w);
    if (this.smoothPos.y < g) this.smoothPos.y = g;
    this.camera.position.copy(this.smoothPos);
    this.camera.lookAt(this.smoothLook);
  }
}
