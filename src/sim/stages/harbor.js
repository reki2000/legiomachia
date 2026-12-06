import { clamp, rand, randRange } from '../../util.js';
import { L } from '../../i18n.js';
import { F_HOUSE } from '../stage-flags.js';

// Harbour: the Legion has come ashore on the beaches either side of a port and must take the
// town. The basin between the landing beaches splits the attack in two; the quays and the
// warehouses round it are the defenders' line.
export function buildHarbor(st) {
  const S = st.S;
  const Bw = Math.round(46 * S);
  // the whole port grows with the armies, along the coast and inland
  const Z = v => Math.round(v * S);
  const H = st.harbor = {
    shore: Z(-135), Bw, zS: Z(-182), zN: Z(-40), r: 8, E: 12, Q: 1.1, bed: -3.6, seaBed: -6,
    cope: 3.6, moleW: 9, townX: Math.round(Bw + 50 * S), townZ0: Z(-22), townZ1: Z(64), square: { x: 0, z: Z(10), r: Z(22) },
  };
  st.WL = -0.45; st.hasWater = true; st.needsNav = true;
  const X = Math.round(H.townX + 30);
  st.initRaster(-X, H.zS - H.moleW - 6, X, H.townZ1 + 10);
  // the quay coping and the mole: crisp stone tops a little above the levelled ground
  for (let iz = 0; iz < st.rh; iz++) {
    for (let ix = 0; ix < st.rw; ix++) {
      const x = st.rx0 + (ix + 0.5) * st.res, z = st.rz0 + (iz + 0.5) * st.res;
      if (z < H.zN + 4 && st.onMole(x, z)) st.floor[iz * st.rw + ix] = H.Q + 0.08;
    }
  }
  const Q = H.Q;
  const block = (x0, z0, x1, z1, h, type = 'house') => {
    st.setRect(x0, z0, x1, z1, Q + h, F_HOUSE);
    st.structs.push({ type, x0, z0, x1, z1, h: Q + h, roof: rand() });
  };
  // warehouses along the north quay, with lanes through to the town
  for (let x = -H.townX + 4; x < H.townX - 14;) {
    const len = randRange(14, 22);
    if (Math.abs(x + len / 2) < 12 + len / 2) { x += 6; continue; } // the street up from the quay
    block(x, H.townZ0 - 2, x + len, H.townZ0 + 9, randRange(4.5, 6), 'warehouse');
    x += len + randRange(5, 8);
  }
  // and along the side quays
  for (const sx of [-1, 1]) {
    for (let z = Z(-98); z < Z(-50);) {
      const len = randRange(12, 16);
      const x0 = sx > 0 ? Bw + 16 : -Bw - 28;
      block(x0, z, x0 + 12, z + len, randRange(4, 5.5), 'warehouse');
      z += len + randRange(6, 9);
    }
  }
  // the town: houses round a square, a main street up from the quay and a cross street
  const sq = H.square;
  for (let z = H.townZ0 + 16; z < H.townZ1 - 8; z += 15) {
    for (let x = -H.townX + 4; x < H.townX - 12; x += 15) {
      const w = randRange(8, 11.5), d = randRange(8, 11), x0 = x + randRange(0, 2), z0 = z + randRange(0, 2);
      if (Math.abs(x0 + w / 2) < 9 * S + w / 2) continue;                              // main street
      if (Math.abs(z0 + d / 2 - Z(42)) < 6 * S + d / 2) continue;                       // cross street
      if (Math.hypot(Math.max(0, Math.abs(x0 + w / 2 - sq.x) - w / 2), Math.max(0, Math.abs(z0 + d / 2 - sq.z) - d / 2)) < sq.r) continue;
      if (rand() < 0.12) continue;
      block(x0, z0, x0 + w, z0 + d, randRange(3.5, 5.5));
    }
  }
  // lighthouse on the western mole head
  const lx = -H.E - 7, lz = H.zS - 3;
  st.setRect(lx - 3.5, lz - 3.5, lx + 3.5, lz + 3.5, Q + 14, F_HOUSE);
  st.structs.push({ type: 'lighthouse', x0: lx - 3.5, z0: lz - 3.5, x1: lx + 3.5, z1: lz + 3.5, h: Q + 14 });
  // boats moored in the basin, landing boats run up on the beaches, ships riding at anchor
  for (let z = H.zN - 14; z > H.zS + 16; z -= randRange(11, 15)) {
    for (const sx of [-1, 1]) if (rand() < 0.75) st.decor.push({ type: 'boat', x: sx * (Bw - 6.5), z, heading: randRange(-0.08, 0.08) });
  }
  for (let x = -Bw + 18; x < Bw - 16; x += randRange(21, 25)) st.decor.push({ type: 'ship', x, z: H.zN - 8.5, heading: Math.PI / 2 + randRange(-0.05, 0.05) });
  // the Legion's transports ride at anchor off the landing beaches
  st.transports = [];
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const x = sx * (Bw + 70 * S + k * 72 * S), z = Math.max(-480, H.shore - 62 - (k % 2) * 14);
      st.transports.push({ x, z, side: sx < 0 ? 0 : 1 });
      st.decor.push({ type: 'ship', x, z, heading: Math.PI / 2 + randRange(-0.08, 0.08), big: true });
    }
  }
}
