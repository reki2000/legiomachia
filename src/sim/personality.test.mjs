// Focused regression checks for bounded decisions and actual equipment swaps.
import assert from 'node:assert/strict';
import { Agent, Regiment, S_ALIVE, S_DOWN } from './agent.js';
import { thinkInf, actionEvent } from './ai.js';
import { thinkPersonality } from './personality.js';
import { TYPES, WEAPONS, K_INF } from './defs.js';
import { applyEraTables } from '../eras/index.js';
import { emitHuman } from '../render/bodies.js';
import { poseHuman, poseHumanFar, NJ, SEAT_GROUND, makeBasis, setBasisYaw } from '../anim/human.js';
import { setSeed } from '../util.js';
import { W_SWORD, W_DAGGER, W_BOW, W_XBOW, W_JAV, W_NONE, W_BANNER, ACT_NONE, ACT_ATTACK, ACT_BLOCK, ACT_RELOAD, ACT_SHOOT, swapHumanWeapon } from '../anim/human.js';

function fixture(weapon = W_SWORD) {
  const type = typeof weapon === 'string' ? weapon : Object.keys(TYPES).find(k => TYPES[k].kind === K_INF && TYPES[k].weapon === weapon);
  assert(type, `base type for weapon ${weapon}`);
  const w = {
    regs: [], time: 10, phase: 'battle', nav: { trivial: true }, stage: {}, eleRegs: [[], []],
    nearestEnemy: () => null, nearestInReg: () => null, nearestEnemyAnywhere: () => null,
    isEnemy: (a, b) => a.team !== b.team && b.state === S_ALIVE,
    steerTo: () => null, sameLevel: () => true, distTo: (a, b) => Math.hypot(a.x - b.x, a.z - b.z),
    setTarget(a, b) { a.target = b; }, emit() {},
  };
  const reg = new Regiment(w, 0, type, 4, 1, 1, 0, 0, 0, 'test');
  reg.threatD = 0;
  const a = new Agent(0, type, reg); reg.agents.push(a);
  a.behaviour = 'steady'; a.retarget = 0; a.attackCd = 0;
  const enemy = { team: 1, state: S_ALIVE, x: 0, z: 2, radius: 0.3, hp: 100, maxHp: 100, kind: K_INF };
  w.nearestEnemy = () => enemy;
  return { a, reg, w, enemy };
}

// Spawning repeats exactly with the same seed, including bounded traits.
const spawn = () => {
  setSeed(17);
  const { a, reg } = fixture();
  return Array.from({ length: 1000 }, (_, i) => i ? new Agent(0, a.type, reg) : a);
};
const men = spawn(), repeat = spawn();
assert.deepEqual(men.map(a => [a.behaviour, a.traits]), repeat.map(a => [a.behaviour, a.traits]));
const counts = {};
for (const a of men) {
  counts[a.behaviour] = (counts[a.behaviour] || 0) + 1;
  for (const [k, low, high] of [['aggression', .9, 1.1], ['caution', .85, 1.15], ['discipline', .9, 1.1], ['endurance', .8, 1.2], ['reaction', .85, 1.2], ['commitment', .7, 1.3]])
    assert(a.traits[k] >= low && a.traits[k] <= high);
}
assert(counts.steady > 650 && counts.steady < 750);
assert.equal(Object.keys(counts).length, 7);

for (const weapon of [W_BOW, W_XBOW, W_JAV]) {
  const { a, w, enemy } = fixture(weapon);
  a.st.start(ACT_RELOAD, 4); a.st.loaded = true;
  a.shootTarget = a.shotT = enemy; a.shootDelay = .2;
  thinkInf(w, a, 1 / 60);
  assert.equal(a.weapon, a.sidearm);
  assert(!WEAPONS[a.weapon].ranged);
  assert.equal(a.st.action, ACT_NONE);
  assert.equal(a.st.loaded, false, 'interrupted reload stays unloaded');
  assert.equal(a.shootTarget, null); assert.equal(a.shotT, null); assert.equal(a.shootDelay, -1);
  enemy.z = 5; a.retarget = 0; thinkInf(w, a, 1 / 60);
  assert.equal(a.weapon, a.sidearm, 'hysteresis avoids swapping within melee fringe');
  w.nearestEnemy = () => null; enemy.z = 20; a.target = null;
  a.retarget = 0; thinkInf(w, a, 1 / 60);
  assert.equal(a.weapon, weapon);
  if (weapon === W_XBOW) assert.equal(a.st.action, ACT_RELOAD, 'resumes reload after drawing primary');
  if (weapon === W_JAV) {
    a.ammo = 0; a.retarget = 0; thinkInf(w, a, 1 / 60);
    assert.equal(a.weapon, a.sidearm, 'empty throwers draw a real blade');
  }
  a.weapon = W_BANNER; a.retarget = 0; thinkInf(w, a, 1 / 60);
  assert.equal(a.weapon, W_BANNER, 'standard bearer retains the standard');
}
{
  const { a, w, enemy } = fixture();
  a.target = enemy; a.targetHold = 1; a.attackCd = 10;
  const other = { ...enemy, z: 1.5 };
  w.nearestEnemy = () => other;
  thinkInf(w, a, 1 / 60); assert.equal(a.target, enemy, 'committed target retained');
  enemy.state = S_DOWN; a.retarget = 0; thinkInf(w, a, 1 / 60);
  assert.equal(a.target, other, 'invalid target overrides commitment');
  a.targetHold = 10; other.z = 30; a.retarget = 0;
  thinkInf(w, a, 1 / 60); assert.equal(a.target, null, 'formation leash overrides commitment');
}
{
  const { a, reg, w } = fixture();
  a.behaviour = 'stalwart'; reg.order = 'rout'; reg.fleeFrac = .7;
  a.nearEnemy = true; a.fleeing = true;
  thinkPersonality(w, a); assert.equal(a.fleeing, false);
  a.stamina = .05; thinkPersonality(w, a); assert.equal(a.fleeing, true);
}
{
  const { a, reg, w, enemy } = fixture();
  a.behaviour = 'comrade'; a.slot = 4; reg.slotMap = [];
  const friend = { ...enemy, team: 0, state: S_DOWN, slot: 0 };
  reg.slotMap[0] = friend;
  thinkPersonality(w, a); assert(a.coverUntil > w.time);
  const out = {}; reg.slotPos(friend.slot, out);
  assert.equal(a.coverX, out.x); assert.equal(a.coverZ, out.z);
}
{
  const { a, w, enemy } = fixture();
  a.behaviour = 'duellist'; enemy.z = 1; a.heading = 0;
  thinkInf(w, a, 1 / 60); assert.equal(a.st.action, ACT_BLOCK, 'duellist feints');
  a.st.action = ACT_NONE; a.attackCd = 0; a.retarget = 1;
  thinkInf(w, a, 1 / 60); assert.equal(a.st.action, ACT_ATTACK);
}
{
  const { a, w, enemy } = fixture();
  a.behaviour = 'veteran'; enemy.z = 1; a.heading = 0;
  thinkInf(w, a, 1 / 60); assert.equal(a.st.actionKind, 2, 'veteran uses existing shield bash');
  w.resolveMelee = () => { enemy.state = S_DOWN; };
  actionEvent(w, a, ACT_ATTACK); assert(a.reformUntil > w.time); assert.equal(a.target, null);
}
{
  const { a, w, enemy } = fixture(W_BOW);
  a.st.start(ACT_SHOOT, 1); a.shootTarget = enemy;
  swapHumanWeapon(a, W_DAGGER);
  assert.equal(a.st.action, ACT_NONE); assert.equal(a.shootTarget, null);
  assert.equal(a.poseValid, false); assert.notEqual(a.sidearm, W_NONE);
  w.fireMissile = () => assert.fail('cancelled shot must not release');
  actionEvent(w, a, ACT_SHOOT);
}
{
  const speeds = {};
  for (const behaviour of ['steady', 'hothead', 'shirker']) {
    const { a, reg, w } = fixture();
    a.behaviour = behaviour; a.retarget = 1; a.eager = 1;
    reg.order = 'charge'; reg.charging = true;
    thinkInf(w, a, 1 / 60); speeds[behaviour] = a.dvz;
  }
  assert(speeds.hothead > speeds.steady && speeds.shirker < speeds.steady, 'distinct charge pace');
  const { a, reg, w } = fixture();
  a.behaviour = 'shirker'; a.morale = .3; a.retarget = 1;
  thinkInf(w, a, 1 / 60); assert(a.fleeing, 'shirker breaks early');
  a.fleeing = false; a.morale = 1; a.retarget = 1; w.nearestEnemy = () => null;
  const out = {}; reg.slotPos(a.slot, out); a.x = out.x; a.z = out.z;
  thinkInf(w, a, 1 / 60); assert(a.dvz < 0, 'shirker drifts behind his slot');
}
// Every era's ranged infantry must retain its primary's reload semantics.
applyEraTables();
for (const [type, T] of Object.entries(TYPES)) {
  if (T.kind !== K_INF || !WEAPONS[T.weapon].ranged) continue;
  const { a, w, enemy } = fixture(type);
  a.st.start(ACT_SHOOT, 1); a.shootTarget = enemy;
  thinkInf(w, a, 1 / 60);
  assert.equal(a.weapon, a.sidearm, `${type} draws a blade`);
  assert(!WEAPONS[a.weapon].ranged);
  assert.equal(a.shootTarget, null);
  // Include the new dagger in full and far poses, both handednesses and all LODs.
  for (const weapon of [W_DAGGER, W_SWORD]) for (const lefty of [false, true]) {
    a.st.lefty = lefty;
    const joints = new Float32Array(NJ * 3);
    const basis = setBasisYaw(makeBasis(), 0, 0, 0, .7);
    poseHuman(joints, a.st, weapon, a.shield, SEAT_GROUND, basis);
    assert(joints.every(Number.isFinite));
    const before = joints.slice();
    for (const lod of [0, 1, 2]) {
      let segments = 0;
      const pool = { seg(...args) {
        assert(args.flat().every(Number.isFinite)); segments++;
      } };
      emitHuman({ box: pool, taper: pool, cyl: pool, head() {}, crown() {} }, joints, a.look, weapon, a.shield, false, false, lod, a.st);
      assert(segments < 80, 'sidearm fits per-body segment reserves');
      assert.deepEqual(joints, before, 'stowed weapons leave physics joints untouched');
    }
    poseHumanFar(joints, a.st, weapon, basis); assert(joints.every(Number.isFinite));
  }
}
console.log('PASS: deterministic traits, 7 archetypes, target commitment/leash, sidearms/reload/bearer, feint/bash/cover');
