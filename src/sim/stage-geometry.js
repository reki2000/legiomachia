// --- polygon traces (the siege rings): points are [x, z], closed loops
export function pip(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
export function segNear(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
  let t = ((px - ax) * dx + (pz - az) * dz) / L2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const qx = ax + dx * t, qz = az + dz * t;
  return { d: Math.hypot(px - qx, pz - qz), t, qx, qz };
}
// Hot path (terrain baking, mud): nearest-edge search without allocating. Candidates are
// rejected on the squared distance with a hair of slack, so only contenders pay for hypot
// and the result is bit-identical to comparing every segNear().d.
const SLACK = 1 + 1e-12;
let nearD = 1e9, nearSq = Infinity;
function nearer(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
  let t = ((px - ax) * dx + (pz - az) * dz) / L2;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = px - (ax + dx * t), ez = pz - (az + dz * t), sq = ex * ex + ez * ez;
  if (sq > nearSq * SLACK) return false;
  const d = Math.hypot(ex, ez);
  if (!(d < nearD)) return false;
  nearD = d; nearSq = sq;
  return true;
}
// segNear onto the nearest edge of a closed polygon (first wins ties; null if none under 1e9)
export function polyNearest(poly, x, z) {
  nearD = 1e9; nearSq = Infinity;
  let bi = -1, bj = -1;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    if (nearer(x, z, poly[j][0], poly[j][1], poly[i][0], poly[i][1])) { bi = i; bj = j; }
  }
  return bi < 0 ? null : segNear(x, z, poly[bj][0], poly[bj][1], poly[bi][0], poly[bi][1]);
}
export function polySignedDist(poly, x, z) {
  nearD = 1e9; nearSq = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) nearer(x, z, poly[j][0], poly[j][1], poly[i][0], poly[i][1]);
  const d = nearD;
  return pip(poly, x, z) ? -d : d;
}
export function segListDist(segs, x, z) {
  nearD = 1e9; nearSq = Infinity;
  for (let i = 0; i < segs.length; i++) { const s = segs[i]; nearer(x, z, s[0], s[1], s[2], s[3]); }
  return nearD;
}
