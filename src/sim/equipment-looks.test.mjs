import assert from 'node:assert/strict';
import { humanLook, baseHumanLook, setActiveLooks, TYPES, K_INF } from './defs.js';
import { rand, setSeed } from '../util.js';
import { AnimState, NJ, poseHuman, makeBasis, setBasisYaw, SEAT_GROUND, SH_ROUND } from '../anim/human.js';
import { emitHuman } from '../render/bodies.js';

setActiveLooks(null, null);
const seen = { armorKind: new Set(), weaponVariant: new Set(), helmGuard: new Set() };
let rendered = 0;
for (const team of [0, 1]) for (const [role, T] of Object.entries(TYPES)) {
  if (T.kind !== K_INF) continue;
  for (let seed = 1; seed <= 50; seed++) {
    setSeed(seed); const original = baseHumanLook(team, role), expectedNext = rand();
    setSeed(seed); const look = humanLook(team, role), next = rand();
    assert.equal(next, expectedNext, 'cosmetic loadouts do not advance the simulation PRNG');
    assert.deepEqual(look.tunic, original.tunic, 'team colours remain unchanged');
    assert.equal(look.helm, original.helm, 'retain existing helmet styles');
    for (const key of Object.keys(seen)) seen[key].add(look[key]);
    const st = new AnimState(), joints = new Float32Array(NJ * 3);
    poseHuman(joints, st, T.weapon, SH_ROUND, SEAT_GROUND, setBasisYaw(makeBasis(), 0, 0, 0, 0));
    const before = joints.slice();
    for (const lod of [0, 1, 2]) {
      const counts = { box: 0, taper: 0, cyl: 0 };
      const pools = Object.fromEntries(Object.keys(counts).map(key => [key, { seg(...args) {
        assert(args.slice(0, 11).every(Number.isFinite));
        assert(args[11].every(Number.isFinite)); counts[key]++;
      } }]));
      pools.head = pools.crown = () => {};
      setSeed(94); const tail = rand(); setSeed(94);
      emitHuman(pools, joints, look, T.weapon, SH_ROUND, false, false, lod, st);
      assert.equal(rand(), tail, 'drawing consumes no simulation randomness');
      assert.deepEqual(joints, before, 'visual variants leave animation/physics joints untouched');
      assert(counts.box < 60 && counts.taper < 10 && counts.cyl < 10, 'fits existing per-body pool reserve');
      rendered++;
    }
  }
}
assert.equal(seen.armorKind.size, 4); assert.equal(seen.weaponVariant.size, 3); assert.equal(seen.helmGuard.size, 3);
// Era-provided looks stay authoritative; no default-pack overlay is applied.
const eraLook = { identity: 'custom' };
setActiveLooks(() => eraLook, null);
assert.equal(humanLook(0, 'sword'), eraLook);
setActiveLooks(null, null);
console.log('equipment checks passed:', rendered, 'bodies; unchanged PRNG stream, joints and era overrides');
