import { isActive } from '../sim/world.js';

// the box round every man still on the field, as a target and distance for the overview
export function frameAll(world) {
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
export function nextStop(rig, world, jump, camRand, camRange) {
  const f = rig.frameAll(world);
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
  const seen = rig.tourSeen || (rig.tourSeen = []);
  const fresh = top.filter(sp => !seen.some(v => Math.hypot(v.x - sp.x, v.z - sp.z) < cell));
  const pool = fresh.length ? fresh : top;
  let pick = pool[0];
  // the first look before a landing goes to the boats
  if (jump) for (const sp of spots) if (sp.boats > (pick.boats || 0)) pick = sp;
  if (!jump && pool.length > 1) { let r = camRand() * pool.reduce((t, sp) => t + sp.n, 0); for (const sp of pool) { r -= sp.n; if (r <= 0) { pick = sp; break; } } }
  seen.push({ x: pick.x, z: pick.z });
  if (seen.length > 3) seen.shift();
  rig.tour = { x: pick.x, z: pick.z, dist, yaw0: rig.yaw, spin: (camRand() < 0.5 ? -1 : 1) * 0.025 };
  rig.tourT = camRange(9, 13);
  if (jump) { rig.target.set(pick.x, 0, pick.z); rig.dist = dist; }
}
