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
// segNear onto the nearest edge of a closed polygon (first wins ties; null if none under 1e9)
export function polyNearest(poly, x, z) {
  let best = null, bd = 1e9;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const s = segNear(x, z, poly[j][0], poly[j][1], poly[i][0], poly[i][1]);
    if (s.d < bd) { bd = s.d; best = s; }
  }
  return best;
}
export function polySignedDist(poly, x, z) {
  const s = polyNearest(poly, x, z), d = s ? s.d : 1e9;
  return pip(poly, x, z) ? -d : d;
}
export function segListDist(segs, x, z) {
  let d = 1e9;
  for (const s of segs) d = Math.min(d, segNear(x, z, s[0], s[1], s[2], s[3]).d);
  return d;
}

