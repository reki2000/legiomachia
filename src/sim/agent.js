// Agents (every soldier, animal and engine) and regiments.
import { clamp, wrapAngle, rand, randRange } from '../util.js';
import { AnimState, makeBasis, NJ, SEAT_RIDE, SEAT_STAND, SEAT_GROUND, SH_NONE, W_SWORD, W_SPEAR, W_BOW, W_HAMMER, W_BANNER, W_DAGGER, W_NONE } from '../anim/human.js';
import { QuadState } from '../anim/quadruped.js';
import { TYPES, WEAPONS, K_INF, K_CAV, K_ELE, K_CHR, K_DOG, K_ENG, shieldFor, genStats, genName, genNameFull, emblemFor, humanLook, horseLook, camelLook, dogLook, eleLook, chariotLook, engineLook } from './defs.js';
import { allocMount } from './mounts.js';

export const S_ALIVE = 0, S_DOWN = 1, S_GETUP = 2, S_DEAD = 3, S_GONE = 4;
// NOTE: there is deliberately no module-level id counter here. Agent.id is
// assigned by World.addAgent (world-local, = idx + 1) because ai.js uses
// a.id for think staggering and steering jitter: a process-global counter
// made the second battle in a process diverge from the first.

export function isActive(a) {
  return (a.state === S_ALIVE || a.state === S_GETUP) && !a.riderless;
}

export class Agent {
  constructor(team, type, reg, quality = 0.5) {
    const T = TYPES[type];
    this.T = T; this.type = type; this.kind = T.kind;
    this.id = 0; this.idx = -1;   // id assigned by World.addAgent (see note above)
    this.team = team; this.reg = reg; this.slot = 0;
    this.x = 0; this.z = 0; this.y = 0; this.vx = 0; this.vz = 0; this.heading = 0;
    this.prevX = 0; this.prevZ = 0; this.prevY = 0;
    this.floorStep = -1; this.floorVersion = -1; this.floorX = 0; this.floorZ = 0; this.floorY = 0;
    this.dvx = 0; this.dvz = 0; this.faceH = NaN; this.dh = 0; this.dspd = 0;
    this.radius = T.radius; this.ext = T.ext || 0;
    this.stats = genStats(quality);
    if (T.trait) this.stats.trait = T.trait;   // dedicated units (berserkers, Spartans) always carry their trait
    const nf = genNameFull(team);
    this.name = nf.name; this.nickLook = nf.look;
    this.buddy = null; this.buddyGone = false; this.rageT = 0; this.droppedWeapon = false;
    const S = this.stats;
    if (this.kind === K_INF) this.radius *= clamp(0.5 + S.size * 0.5, 0.9, 1.12);
    this.mass = T.mass * S.size * S.size;
    this.maxHp = T.hp * (0.7 + S.vit / 165) * (this.kind === K_INF ? 1 : 1);
    this.hp = this.maxHp; this.state = S_ALIVE;
    this.runMul = 0.84 + S.spd / 300;
    this.dmgMul = 0.65 + S.str / 140;
    this.defBonus = (S.def - 50) / 200;
    this.baseMorale = clamp(0.42 + S.mor / 190 + (T.disc || 0.5) * 0.22, 0.3, 1.1);
    this.morale = this.baseMorale; this.stamina = 1;
    this.fleeing = false; this.rallyT = 0; this.restT = 0;
    this.target = null; this.attackers = 0; this.retarget = rand() * 0.6;
    this.attackCd = rand() * 1.5; this.atkTarget = null; this.tdist = 99;
    this.eager = randRange(0.86, 1.12);
    this.traits = this.kind === K_INF ? {
      aggression: randRange(0.9, 1.1),
      caution: randRange(0.85, 1.15),
      discipline: randRange(0.9, 1.1),
      endurance: randRange(0.8, 1.2),
      reaction: randRange(0.85, 1.2),
      commitment: randRange(0.7, 1.3),
    } : null;
    // Reuse the eager roll: no extra PRNG calls, and 70% remain steady.
    const temperament = (this.eager - 0.86) / 0.26;
    this.behaviour = this.kind === K_INF && temperament >= 0.7 ?
      ['hothead', 'shirker', 'veteran', 'stalwart', 'duellist', 'comrade'][Math.min(5, Math.floor((temperament - 0.7) / 0.05))] : 'steady';
    this.targetHold = 0;
    this.behaviourAt = 0; this.reformUntil = 0; this.coverUntil = 0;
    this.coverX = 0; this.coverZ = 0; this.feintReady = false; this.duelFast = false;
    this.bashAt = 0; this.primaryWeapon = W_NONE; this.sidearm = W_NONE;
    this.closeThreat = null;
    this.cryT = 0; this.shootDelay = -1; this.shootTarget = null; this.ammo = 0; this.reloadT = 0;
    this.rag = null; this.frozen = false; this.downT = 0; this.getupT = 0; this.blendFrom = null; this.queued = false;
    this.roll = 0; this.rollSide = 1; this.rollPivot = 0; this.rollV = 0; this.dieT = 0;
    this.skirmish = false; this.riderless = false;
    this.rank = 0; this.captain = false; this.bearer = false; this.wing = null;
    this.basis = makeBasis();
    this.hits = 0; this.kills = 0; // men this soldier has personally killed (battle MVP)
    this.swimming = false; this.climbing = false;
    this.slotBlocked = false; this.slotCheckT = rand(); this.path = null; this.pathI = 0; this.pathT = 0;
    this.job = null; this.carry = null; this.load = null; // load: building material on his shoulder
    this.poseX = 0; this.poseZ = 0; this.poseY = 0; this.poseValid = false;
    this.lastHitT = -10; this.fallDrop = 0; this.yOff = 0;
    this.think = 0;
    this.weapon = 0; this.shield = 0; this.st = null; this.joints = null; this.look = null;
    this.q = null; this.crew = null; this.rage = 0; this.mode = 'form'; this.modeT = 0; this.lockT = 0;
    this.px = 0; this.pz = 0; this.mj = null; this.mj2 = null; this.horseLooks = null;
    this.gate = null; this.fireT = 3 + rand() * 3;
    this.nearEnemy = false; this.fear = 0; this.shotT = null; this.volleyShot = false;
    this.pointT = 0; this.faceTo = 0; this.deathNoted = false; this.hitDone = false; this.commanderBody = null;
    if (this.kind === K_INF) {
      this.weapon = T.weapon;
      this.shield = shieldFor(team, type);
      this.st = new AnimState();
      this.st.scale = S.size;
      this.st.lefty = S.lefty;
      this.joints = new Float32Array(NJ * 3);
      this.look = humanLook(team, type);
      if (this.nickLook === 'eyepatch') this.look.eyepatch = true;
      if (this.nickLook === 'redhair') { this.look.hairCol = [0.62, 0.25, 0.1]; this.look.beardCol = this.look.hairCol; }
      if (this.nickLook === 'bald') this.look.hair = 0;
      if (reg) { const em = emblemFor(team, reg.id || 0); this.look.emblemCol = em.col; this.look.emblemShape = em.shape; }
      const R = WEAPONS[this.weapon].ranged;
      if (R) {
        this.primaryWeapon = this.weapon;
        this.sidearm = S.str >= 55 ? W_SWORD : W_DAGGER;
        this.look.sidearmWeapon = this.sidearm;
        this.look.primaryWeapon = this.primaryWeapon;
      }
      if (R && R.ammo) this.ammo = R.ammo;
    } else {
      this.q = new QuadState();
      if (this.kind === K_ELE) this.q.tusk = 0.55 + S.size * 0.55;   // bigger elephants, longer tusks
      this.crew = [];
      allocMount(this);
      if (this.kind === K_CAV) {
        this.look = T.animal === 'camel' ? camelLook(team) : horseLook(team, T.barding);
        const w = T.rider !== undefined ? T.rider : team === 0 ? W_SPEAR : W_SWORD;
        this.crew.push(makeCrew(team, 'rider', w, SEAT_RIDE, 0, 0, T.riderHp, quality));
      } else if (this.kind === K_DOG) {
        this.look = dogLook();
        // some dogs fight on after the pack breaks:
        // bold dogs always, calm dogs sometimes; nervous dogs run
        this.loyalDog = S.temper === 'bold' || (S.temper === 'calm' && rand() < 0.3);
      } else if (this.kind === K_ELE) {
        this.look = eleLook(team);
        this.crew.push(makeCrew(team, 'mahout', W_SPEAR, SEAT_RIDE, 0, 0, 80, quality));
        this.crew.push(makeCrew(team, 'archer', W_BOW, SEAT_STAND, -0.35, 0, 70, quality));
        this.crew.push(makeCrew(team, 'archer', W_BOW, SEAT_STAND, 0.35, 0, 70, quality));
      } else if (this.kind === K_CHR) {
        this.look = chariotLook(team);
        this.crew.push(makeCrew(team, 'driver', W_SWORD, SEAT_STAND, 0, 0.2, 80, quality));
        this.crew.push(makeCrew(team, 'archer', W_BOW, SEAT_STAND, 0.1, -0.3, 70, quality));
        this.horseLooks = [horseLook(team), horseLook(team)];
      } else if (this.kind === K_ENG) {
        this.look = engineLook(team);
        const n = T.crew;
        for (let i = 0; i < n; i++) {
          let ox, oz, face = 0;
          if (T.sub === 'ram') { ox = (i % 2 ? 1 : -1) * 1.45; oz = -1.8 + Math.floor(i / 2) * 1.6; }
          else { ox = (i % 2 ? 1 : -1) * 1.5; oz = i < 2 ? -1.2 : 0.8; face = (i % 2 ? -1 : 1) * Math.PI / 2; }
          const c = makeCrew(team, 'engineer', W_HAMMER, SEAT_GROUND, ox, oz, 80, quality);
          c.face = face; c.hideWeapon = true;
          this.crew.push(c);
        }
      }
    }
  }
  get fx() { return Math.sin(this.heading); }
  get fz() { return Math.cos(this.heading); }
}

export function makeCrew(team, role, weapon, seat, ox, oz, hp, quality = 0.5) {
  const st = new AnimState();
  if (role === 'driver') st.combat = 0.7;
  const stats = genStats(quality);
  st.scale = stats.size;
  return {
    role, weapon, shield: SH_NONE, seat, ox, oz, hp, maxHp: hp, alive: true, stats, name: genName(team),
    st, joints: new Float32Array(NJ * 3), cd: randRange(0.5, 3), target: null, face: 0,
    look: humanLook(team, role === 'archer' ? 'archer' : role === 'engineer' ? 'engineer' : 'rider'),
    hideWeapon: role === 'driver',
  };
}

const FORM_SP = { tight: 0.82, normal: 1, loose: 1.9 };

export class Regiment {
  constructor(world, team, type, cols, spX, spZ, ax, az, facing, name, quality = 0.5) {
    this.world = world; this.team = team; this.type = type; this.T = TYPES[type];
    this.kind = this.T.kind; this.name = name; this.quality = quality;
    this.cols = cols; this.effCols = cols; this.spX = spX; this.spZ = spZ;
    this.formation = this.T.skirm ? 'loose' : 'normal';
    this.ax = ax; this.az = az; this.facing = facing; this.tFacing = facing;
    this.tx = ax; this.tz = az; this.avx = 0; this.avz = 0;
    this.order = 'hold'; this.targetReg = null; this.charging = false;
    this.manual = false; this.agents = []; this.initial = 0; this.alive = 0;
    this.cx = ax; this.cz = az; this.engaged = false; this.brace = false;
    this.volleyT = randRange(1, 3); this.compactT = 0; this.braceT = 0; this.colT = 0;
    this.cdx = Math.sin(facing); this.cdz = Math.cos(facing);
    this.id = world.regs.length;
    this.path = null; this.pathL = null; this.pathS = 0; this.pathVer = -1; this.repathT = 0; this.pathGoal = null;
    this.wing = null; this.captain = null; this.bearer = null;
    this.morale = 1; this.stamina = 1; this.fleeFrac = 0;
    this.aura = 0;
    this.task = null;
    this.defend = false; // AI posture: hold ground until the enemy closes
    this.waitT = 0;
    this.flank = null; this.flankReached = true; this.follow = null;
    this.slotMap = null; this.casualty = 0; this.noPath = false; this.pathTarget = null;
    this.pendingOrder = null; this.bearerT = 0; this.assaultSpot = null; this.threatD = 0;
  }
  // Phase-1 buddies: pair up the regiment's foot soldiers (adjacent slots).
  // When one of a pair dies, the survivor reacts (see Combat.killInf):
  // rage-charge or collapse, weighted by his trait. Mounted/animal
  // regiments are skipped — their crews already have the rider bond.
  pairBuddies() {
    if (this.kind !== K_INF) return;
    const men = this.agents.filter(a => a.kind === K_INF);
    for (let i = 0; i + 1 < men.length; i += 2) { men[i].buddy = men[i + 1]; men[i + 1].buddy = men[i]; }
  }
  get fs() { return FORM_SP[this.formation] || 1; }
  get width() { return this.effCols * this.spX * this.fs; }

  // ---- path following ----
  setPath(pts) {
    if (!pts || !pts.length) { this.path = null; return; }
    const p = [{ x: this.ax, z: this.az }, ...pts];
    const L = [0];
    for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z));
    this.path = p; this.pathL = L; this.pathS = 0;
  }
  pathEnd() { return this.path ? this.pathL[this.pathL.length - 1] : 0; }
  pointAt(s, out) {
    const p = this.path, L = this.pathL, n = p.length;
    if (s <= 0 || n < 2) {
      const dx = p[1] ? p[1].x - p[0].x : 0, dz = p[1] ? p[1].z - p[0].z : 1, l = Math.hypot(dx, dz) || 1;
      out.x = p[0].x + dx / l * s; out.z = p[0].z + dz / l * s; out.tx = dx / l; out.tz = dz / l;
      return out;
    }
    let i = 1;
    while (i < n - 1 && L[i] < s) i++;
    const a = p[i - 1], b = p[i];
    const seg = L[i] - L[i - 1] || 1;
    const t = (s - L[i - 1]) / seg;
    const dx = (b.x - a.x) / seg, dz = (b.z - a.z) / seg;
    out.x = a.x + (b.x - a.x) * t; out.z = a.z + (b.z - a.z) * t; out.tx = dx; out.tz = dz;
    if (s > L[n - 1]) { out.x = b.x + dx * (s - L[n - 1]); out.z = b.z + dz * (s - L[n - 1]); }
    return out;
  }
  // arc-length position on the path closest to (x,z)
  projectOnPath(x, z) {
    const p = this.path, L = this.pathL;
    let best = 0, bd = 1e9;
    for (let i = 1; i < p.length; i++) {
      const ax = p[i - 1].x, az = p[i - 1].z, dx = p[i].x - ax, dz = p[i].z - az;
      const l2 = dx * dx + dz * dz || 1;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1);
      const d = Math.hypot(ax + dx * t - x, az + dz * t - z);
      if (d < bd) { bd = d; best = L[i - 1] + t * (L[i] - L[i - 1]); }
    }
    return best;
  }

  slotPos(i, out) {
    const cols = this.effCols, fs = this.fs;
    const col = i % cols, row = Math.floor(i / cols);
    const lx = ((col - (cols - 1) / 2) + (row % 2 ? 0.25 : 0)) * this.spX * fs;
    const lz = row * this.spZ * fs;
    if (this.path) {
      this.pointAt(this.pathS - lz, out);
      out.x += -out.tz * lx; out.z += out.tx * lx;
      return out;
    }
    const s = Math.sin(this.facing), c = Math.cos(this.facing);
    out.x = this.ax - c * lx - s * lz;
    out.z = this.az + s * lx - c * lz;
    return out;
  }

  updateEffCols(nav) {
    const n = Math.max(1, this.alive);
    if (!this.path || nav.trivial) { this.effCols = Math.min(this.cols, Math.max(1, n)); return; }
    const tmp = { x: 0, z: 0 };
    // how far back the body of the unit reaches (capped: a 1-wide column of 200 men is
    // 250 m long, and measuring that far back made the narrow state sticky)
    const depth = Math.min(30, Math.ceil(n / this.effCols) * this.spZ * this.fs);
    // narrowest stretch of the route under the unit, measured across the direction of travel
    // (a bridge is as wide as its deck; the cleared distance to the nearest obstacle
    // would read 1-3 m on a 10 m bridge whenever the route is off-centre)
    let width = 1e9;
    const cls = this.kind === K_INF ? 0 : 1;
    for (const d of [-8, 0, depth * 0.5, depth]) {
      // behind the start of the route there is no route: skip those samples
      if (this.pathS - d < 0 && d > 0) continue;
      // nor beyond its end (the straight-line extension would run off the bridge into the water)
      this.pointAt(Math.min(this.pathS - d, this.pathEnd()), tmp);
      width = Math.min(width, nav.corridorWidth(tmp.x, tmp.z, -tmp.tz, tmp.tx, cls));
    }
    // two men abreast need under 2 m: never squeeze a unit into single file where that fits
    const want = clamp(Math.max(Math.floor((width - 0.6) / (this.spX * this.fs)), width >= 3 ? 2 : 1), 1, this.cols);
    // hysteresis so the unit does not re-shuffle every half second
    if (want < this.effCols || want > this.effCols + 1) this.effCols = want;
  }

  turnTo(h, dt, rate) {
    const d = wrapAngle(h - this.facing);
    this.facing = wrapAngle(this.facing + clamp(d, -rate * dt, rate * dt));
  }
}

export { K_INF, K_CAV, K_ELE, K_CHR, K_DOG, K_ENG, W_BANNER, W_HAMMER };
