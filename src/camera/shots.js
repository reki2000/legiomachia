import { groundHeight } from '../terrain.js';
import { K_INF, K_ELE } from '../sim/defs.js';

export function composeShot(rig, s, a, dt) {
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
      rig.pos.set(ax - fx * 8 * sc + rx * 1.5 * s.side, gy + 2.6 * sc + 0.8, az - fz * 8 * sc + rz * 1.5 * s.side);
      rig.look.set(ax + fx * 12, gy + 0.8, az + fz * 12);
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
      rig.pos.set(ax + rx * off * s.side + fx * 3, gy + 2.0, az + rz * off * s.side + fz * 3);
      rig.look.set(ax + fx * 2, gy + h * 0.6, az + fz * 2);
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
      rig.pos.set(px, groundHeight(px, pz) + 2.6, pz);
      rig.look.set(ax, gy + h * 0.75, az);
      break;
    }
    case 'front': {
      // camera planted ahead of the charge; the unit comes straight at it
      if (!s.px) { s.px = ax + fx * 30 * sc + rx * 4 * s.side; s.pz = az + fz * 30 * sc + rz * 4 * s.side; }
      rig.pos.set(s.px, groundHeight(s.px, s.pz) + 1.2, s.pz);
      rig.look.set(ax, gy + h * 0.7, az);
      break;
    }
    case 'low':
      rig.pos.set(ax + fx * 8 * sc + rx * 5 * s.side, gy + 0.8, az + fz * 8 * sc + rz * 5 * s.side);
      rig.look.set(ax, gy + h, az);
      break;
    case 'high':
      rig.pos.set(ax - fx * 22 + rx * 8 * s.side, gy + 16, az - fz * 22 + rz * 8 * s.side);
      rig.look.set(ax + fx * 10, gy, az + fz * 10);
      break;
    case 'wide': {
      // high, slowly orbiting and backing off: the whole clash in frame, aimed at local ground
      const R = 50 + s.span * 0.5 + s.t * 2, ang = s.ang + s.t * 0.07;
      const px = s.fx + Math.cos(ang) * R, pz = s.fz + Math.sin(ang) * R;
      const fy = groundHeight(s.fx, s.fz);
      const baseY = Math.max(groundHeight(px, pz), fy);
      rig.pos.set(px, baseY + 28 + s.span * 0.2 + s.t, pz);
      rig.look.set(s.fx, fy + 2, s.fz);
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
      rig.pos.set(px, Math.max(groundHeight(px, pz), ly) + 20 + s.span * 0.12, pz);
      rig.look.set(lx, ly + 2, lz);
      break;
    }
    case 'crane': {
      const ang = s.ang + s.t * 0.12;
      rig.pos.set(ax + Math.cos(ang) * 30, gy + 14 + s.t * 1.2, az + Math.sin(ang) * 30);
      rig.look.set(ax, gy + 1, az);
      break;
    }
  }
}
