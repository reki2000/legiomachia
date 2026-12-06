// Geometry shared by escalade planning, engineer handles and ladder rendering.
export function frontWalls(stage) {
  const C = stage.city;
  if (!C) return [];
  if (C._front) return C._front;
  if (stage.rings) {
    // hill fortress: the outer ring's south-facing edges, moved from the trace
    // (the wall's centre line) out to the outer face; normals point outward
    const R = stage.rings[0];
    C._front = R.southChain.map(([ax, az, bx, bz]) => {
      let nx = bz - az, nz = -(bx - ax);
      const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      const mx = (ax + bx) / 2 - R.cx, mz = (az + bz) / 2 - R.cz;
      if (nx * mx + nz * mz < 0) { nx = -nx; nz = -nz; }
      const o = R.T / 2;
      return { x0: ax + nx * o, z0: az + nz * o, x1: bx + nx * o, z1: bz + nz * o, h: R.top, nx, nz, front: true };
    });
    return C._front;
  }
  const oriented = C.wallLine?.filter(s => Number.isFinite(s.nx) && Number.isFinite(s.nz));
  if (oriented?.length) return (C._front = oriented.filter(s => s.front));
  // Older towns/camps describe wall rectangles instead of an oriented circuit.
  return (C._front = [{ x0: -C.L, z0: C.z0, x1: C.L, z1: C.z0, h: C.H, nx: 0, nz: -1, front: true, legacy: true }]);
}
// nearest spot on a front wall to (x, z), kept clear of gates
export function nearestWallSpot(stage, x, z) {
  let best = null, bd = 1e9;
  for (const s of frontWalls(stage)) {
    const dx = s.x1 - s.x0, dz = s.z1 - s.z0, len2 = dx * dx + dz * dz || 1;
    const t = Math.max(0.04, Math.min(0.96, ((x - s.x0) * dx + (z - s.z0) * dz) / len2));
    const px = s.x0 + dx * t, pz = s.z0 + dz * t, d = Math.hypot(px - x, pz - z);
    if (d < bd) { bd = d; best = { s, t, len: Math.sqrt(len2) }; }
  }
  if (!best) return null;
  let p = wallSpot(stage, best.s, best.t);
  // a ladder raised on a gate leaves its incline across the passage when the gate falls
  for (const g of stage.gates) {
    if (g.ring !== undefined && g.ring !== 0) continue;
    const half = (g.x1 - g.x0) / 2 + 4;
    const gx = (g.x0 + g.x1) / 2, gz = (g.z0 + g.z1) / 2;
    const along = (p.x - gx) * -p.nz + (p.z - gz) * p.nx;
    if (Math.abs(along) < half && Math.abs((p.x - gx) * p.nx + (p.z - gz) * p.nz) < 6) {
      const shift = (along < 0 ? -half : half) - along;
      p = wallSpot(stage, best.s, best.t + shift * (-p.nz * (best.s.x1 - best.s.x0) + p.nx * (best.s.z1 - best.s.z0)) / (best.len * best.len));
    }
  }
  return p;
}
export function wallSpot(stage, segment, t) {
  const d = Math.hypot(segment.nx, segment.nz) || 1;
  const nx = segment.nx / d, nz = segment.nz / d;
  t = Math.max(0, Math.min(1, t));
  const x = segment.x0 + (segment.x1 - segment.x0) * t - nx * 0.5;
  const z = segment.z0 + (segment.z1 - segment.z0) * t - nz * 0.5;
  return { segment, t, x, z, nx, nz, h: segment.legacy ? stage.floorAt(x, z) : segment.h };
}
export function ladderHandle(l, slot, raising = false) {
  const side = slot % 2 ? 0.55 : -0.55;
  const along = slot < 2 ? 1.6 : -1.6;
  const baseX = raising ? l.footX : l.cx, baseZ = raising ? l.footZ : l.cz;
  const forward = raising ? -(1.2 + (slot < 2 ? 0 : 0.9)) : along;
  return { x: baseX - l.nz * side - l.nx * forward, z: baseZ + l.nx * side - l.nz * forward };
}
export function ladderBounds(l, margin = 1.5) {
  return [Math.min(l.footX, l.topX) - margin, Math.min(l.footZ, l.topZ) - margin,
    Math.max(l.footX, l.topX) + margin, Math.max(l.footZ, l.topZ) + margin];
}
export function onLadder(l, x, z, margin = 0) {
  const dx = x - l.footX, dz = z - l.footZ;
  const along = -dx * l.nx - dz * l.nz, side = -dx * l.nz + dz * l.nx;
  return Math.abs(side) <= 1 + margin && along >= -margin && along <= l.run + margin;
}
export function paintLadder(stage, l, ladderFlag) {
  const [x0, z0, x1, z1] = ladderBounds(l);
  const r = stage.res, cells = l.rampCells = [];
  const ix0 = Math.max(0, Math.floor((x0 - stage.rx0) / r)), ix1 = Math.min(stage.rw - 1, Math.ceil((x1 - stage.rx0) / r));
  const iz0 = Math.max(0, Math.floor((z0 - stage.rz0) / r)), iz1 = Math.min(stage.rh - 1, Math.ceil((z1 - stage.rz0) / r));
  for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
    const x = stage.rx0 + (ix + 0.5) * r, z = stage.rz0 + (iz + 0.5) * r;
    if (!onLadder(l, x, z, r * 0.25)) continue;
    const i = iz * stage.rw + ix;
    cells.push({ i, floor: stage.floor[i], flags: stage.flags[i] });
    const t = Math.max(0, Math.min(1, (-(x - l.footX) * l.nx - (z - l.footZ) * l.nz) / l.run));
    const ground = stage.terrain(x, z);
    stage.floor[i] = ground + (l.h - ground) * t;
    stage.flags[i] = ladderFlag;
  }
}
export function clearLadder(stage, l, ladderFlag) {
  for (const c of l.rampCells || []) if (stage.flags[c.i] & ladderFlag) {
    stage.floor[c.i] = c.floor; stage.flags[c.i] = c.flags;
  }
  l.rampCells = [];
}
export function assaultSpots(stage, count = 4, blockedMask = 130) {
  const candidates = [];
  for (const s of frontWalls(stage)) {
    const len = Math.hypot(s.x1 - s.x0, s.z1 - s.z0);
    const steps = Math.max(1, Math.ceil(len / 3));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (t * len < 6 || (1 - t) * len < 6) continue;
      const p = wallSpot(stage, s, t);
      const blocked = [-2, 0, 2].some(offset => stage.flagAt(p.x - p.nz * offset, p.z + p.nx * offset) & blockedMask);
      if (blocked || stage.gates.some(g => p.x >= g.x0 - 6 && p.x <= g.x1 + 6 && p.z >= g.z0 - 6 && p.z <= g.z1 + 6)) continue;
      // the foot must stand on ground a ladder can reach from, not on a scarp
      const fx = p.x + p.nx * 5.5, fz = p.z + p.nz * 5.5, fg = stage.terrain(fx, fz);
      const rise = p.h - fg, grade = Math.abs(stage.terrain(fx + p.nx * 2, fz + p.nz * 2) - fg) / 2;
      if (rise < 2 || rise > 12 || grade > 0.45) continue;
      candidates.push(p);
    }
  }
  // Farthest-point placement spreads ladders across the available front, with
  // minimum separation so ramps and carrier lanes cannot overlap.
  const selected = [];
  while (selected.length < count && candidates.length) {
    let best = -1, score = -1;
    for (let i = 0; i < candidates.length; i++) {
      const p = candidates[i];
      const d = selected.length ? Math.min(...selected.map(q => (p.x - q.x) ** 2 + (p.z - q.z) ** 2)) : 1 / (1 + Math.abs(p.t - 0.5));
      if (selected.length && d < 100) continue;
      if (d > score) { score = d; best = i; }
    }
    if (best < 0) break;
    selected.push(candidates.splice(best, 1)[0]);
  }
  return selected;
}
export function gateFrame(g) {
  const nx = g.nx ?? (g.side === 'west' ? -1 : g.side === 'east' ? 1 : 0);
  const nz = g.nz ?? (g.side === 'west' || g.side === 'east' ? 0 : -1);
  return { x: g.cx ?? (g.x0 + g.x1) / 2, z: g.cz ?? g.z0, nx, nz, heading: Math.atan2(-nx, -nz) };
}
export function ladderPose(stage, l) {
  if (l.state === 'carried' || l.state === 'dropped') {
    const y = stage.floorAt(l.cx, l.cz) + (l.state === 'carried' ? 1.45 : 0.1);
    return { ax: l.cx + l.nx * 3.4, ay: y, az: l.cz + l.nz * 3.4,
      bx: l.cx - l.nx * 3.4, by: y, bz: l.cz - l.nz * 3.4 };
  }
  const baseY = stage.terrain(l.footX, l.footZ), rise = l.h + 0.6 - baseY;
  const length = Math.hypot(l.run, rise), upright = Math.atan2(rise, l.run);
  const angle = l.state === 'raising' ? upright * l.angle : l.state === 'up' ? upright : upright + (1 - l.angle) / 1.25 * (Math.PI - upright);
  const reach = Math.cos(angle) * length;
  return { ax: l.footX, ay: baseY, az: l.footZ,
    bx: l.footX - l.nx * reach, by: baseY + Math.sin(angle) * length, bz: l.footZ - l.nz * reach };
}
