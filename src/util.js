// Small math helpers shared by simulation, animation and rendering.

export const TAU = Math.PI * 2;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
export function approach(v, target, rate) {
  if (v === target && rate > 0 && Number.isFinite(rate)) return target;
  return v < target ? Math.min(target, v + rate) : Math.max(target, v - rate);
}
export function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

// Deterministic PRNG (mulberry32) so a battle can be replayed from a seed.
let seed = 1234567;
export function setSeed(s) { seed = s >>> 0; }
export const getSeed = () => seed;
export function rand() {
  seed = (seed + 0x6d2b79f5) | 0;
  return mulberryMix(seed);
}
// the mulberry32 output mix of a state word, in [0, 1)
export function mulberryMix(t) {
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
// Cosmetic randomness: deliberately NOT the seeded PRNG. Use this (or plain
// Math.random, its alias) only for render/audio dressing whose result can
// never feed back into simulation state — particle jitter, colour jitter,
// camera shake, noise-buffer contents. Anything that can move a body, pick a
// target or gate a simulation event must use rand() above, or a battle will
// not replay from its seed.
export const cosmeticRand = () => Math.random();

export const randRange = (a, b) => a + (b - a) * rand();
export function randNormal() {
  return (rand() + rand() + rand() - 1.5) * 1.1547;
}

// Two-bone IK. Root a, target t, bone lengths l1/l2, bend hint h.
// Writes mid joint to out[mi..] and (reach-clamped) end to out[ei..].
export function ik2(out, mi, ei, ax, ay, az, tx, ty, tz, l1, l2, hx, hy, hz) {
  let dx = tx - ax, dy = ty - ay, dz = tz - az;
  let dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (dist < 1e-5) { dx = 0; dy = -1; dz = 0; dist = 1e-5; }
  dx /= dist; dy /= dist; dz /= dist;
  const maxR = l1 + l2 - 1e-3, minR = Math.abs(l1 - l2) + 1e-3;
  if (dist > maxR) dist = maxR;
  if (dist < minR) dist = minR;
  const cosA = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist);
  const along = l1 * cosA;
  const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  // bend direction: hint projected perpendicular to the limb axis
  const hd = hx * dx + hy * dy + hz * dz;
  let bx = hx - dx * hd, by = hy - dy * hd, bz = hz - dz * hd;
  let bl = Math.sqrt(bx * bx + by * by + bz * bz);
  if (bl < 1e-5) {
    bx = -dz; by = 0; bz = dx; bl = Math.sqrt(bx * bx + bz * bz) || 1;
  }
  bx /= bl; by /= bl; bz /= bl;
  out[mi] = ax + dx * along + bx * h;
  out[mi + 1] = ay + dy * along + by * h;
  out[mi + 2] = az + dz * along + bz * h;
  out[ei] = ax + dx * dist;
  out[ei + 1] = ay + dy * dist;
  out[ei + 2] = az + dz * dist;
}
// local joint coordinates (n joints) -> world space through basis B
export function toWorld(out, Lc, n, B) {
  const { ox, oy, oz, rx, ry, rz, ux, uy, uz, fx, fy, fz } = B;
  for (let i = 0; i < n * 3; i += 3) {
    const x = Lc[i], y = Lc[i + 1], z = Lc[i + 2];
    out[i] = ox + rx * x + ux * y + fx * z;
    out[i + 1] = oy + ry * x + uy * y + fy * z;
    out[i + 2] = oz + rz * x + uz * y + fz * z;
  }
}
