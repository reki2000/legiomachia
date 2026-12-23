// Ordinary and monumental buildings of each culture, assembled from the
// building kit. A builder gets (p, b): `p` places a solid in the building's own
// frame (x along the long side, +z the front), `b` is the plot:
//   w, d   footprint          g    ground level (highest corner)
//   y0     foundation depth   top  roof line = the raster block's top, so
//   r()    per-plot random         walls stop where arrows stop
//   A      architecture style (arch.js)
// Everything but the eaves stays on the footprint: men walk right past it.
import { M } from './build-kit.js';
import { mulberryMix } from '../util.js';

export const DARK = 0x2a221c, WATER = 0x4a7a86;
export const shade = (hex, f) => {
  const c = s => Math.min(255, Math.round(((hex >> s) & 255) * f));
  return (c(16) << 16) | (c(8) << 8) | c(0);
};
export const pickOf = (list, r) => list[Math.floor(r() * list.length) % list.length];
export function plotRandom(x, z) {
  let s = (Math.round(x * 13) * 73856093) ^ (Math.round(z * 13) * 19349663);
  return () => mulberryMix(s = (s + 0x6d2b79f5) | 0);
}

// ------------------------------------------------------------------ shared pieces
export function body(p, b, c, surf, o = {}) {
  const pl = o.plinth === undefined ? 0.45 : o.plinth;
  p('box', 0, b.y0, 0, b.w + 0.3, b.g + pl - b.y0, b.d + 0.3, o.stone || shade(b.A.stone, 0.85), M.rubble);
  p('box', 0, b.g + pl - 0.05, 0, b.w, b.top - b.g - pl + 0.05, b.d, c, surf);
}
export const door = (p, b, x, w = 1.2, h = 2.1, c = b.A.door) => {
  p('box', x, b.g, b.d / 2, w + 0.3, h + 0.2, 0.12, shade(b.A.timber, 0.9), M.plank);
  p('box', x, b.g, b.d / 2 + 0.03, w, h, 0.12, c, M.plank);
};
// a row of n windows on the front (s = 1) or back (s = -1)
export const windows = (p, b, y, n, w = 0.6, h = 0.8, c = DARK, s = 1, shutter = 0) => {
  for (let i = 0; i < n; i++) {
    const x = b.w * ((i + 0.5) / n - 0.5);
    p('box', x, y, s * b.d / 2, w, h, 0.1, c);
    if (shutter) for (const k of [-1, 1]) p('box', x + k * w * 0.78, y, s * (b.d / 2 + 0.03), w * 0.5, h, 0.08, shutter, M.plank);
  }
};
export const posts = (p, xs, z, y, h, t, c, kind = 'box', surf = M.plain) => { for (const x of xs) p(kind, x, y, z, t, h, t, c, surf); };
export const span = (w, n) => Array.from({ length: n }, (_, i) => w * (i / (n - 1) - 0.5));
// an arched opening: dark box and half-round head
export function archway(p, x, y, z, w, h, c = DARK, t = 0.14) {
  p('box', x, y, z, w, h - w / 2, t, c);
  p('vault', x, y + h - w / 2 - 0.01, z, t, w / 2, w, c, M.plain, Math.PI / 2);
}
// gabled roof with plastered gable ends showing inside the roof's edge
export function gable(p, y, w, d, h, c, surf, end, endS = M.plaster, over = 0.55) {
  p('gable', 0, y - 0.12, 0, w + over * 2, h, d + over * 2, c, surf);
  if (end !== undefined) p('gable', 0, y - 0.12, 0, w + over * 2 + 0.06, h * 0.86, d + over * 0.4, end, endS);
}
export function columns(p, xs, z, y, h, t, c) {
  posts(p, xs, z, y, h, t, c, 'drum');
  posts(p, xs, z, y + h - 0.22, 0.22, t * 1.35, c);
  posts(p, xs, z, y, 0.18, t * 1.3, c);
}
export function flatRoof(p, b, w, d, y, c, surf, h = 0.55) {
  for (const s of [-1, 1]) {
    p('box', 0, y - 0.02, s * (d / 2 - 0.15), w, h, 0.3, c, surf);
    p('box', s * (w / 2 - 0.15), y - 0.02, 0, 0.3, h, d, c, surf);
  }
}

// ------------------------------------------------------------------ houses
export const BUILD = {
  // --- Mediterranean
  domus(p, b) {
    const { A, r } = b, c = pickOf(A.house, r), t = pickOf(A.roof, r);
    body(p, b, c, M.plaster);
    p('box', 0, b.g + 0.35, 0, b.w + 0.06, 0.95, b.d + 0.06, A.trim, M.plaster); // red dado
    if (r() < 0.6 && b.d > 7) {
      p('atrium', 0, b.top - 0.1, 0, b.w + 0.9, 1.7, b.d + 0.9, t, M.tile);
      p('box', 0, b.top + 0.1, 0, b.w * 0.3, 0.1, b.d * 0.3, WATER); // impluvium
    } else gable(p, b.top, b.w, b.d, 1.9, t, M.tile, c);
    door(p, b, 0, 1.4, 2.3);
    for (const x of [-1.25, 1.25]) p('drum', x, b.g, b.d / 2 + 0.25, 0.4, 2.6, 0.4, A.stone);
    p('gable', 0, b.g + 2.6, b.d / 2 + 0.2, 1.0, 0.7, 3.3, t, M.tile, Math.PI / 2);
    windows(p, b, b.g + 2.3, 2, 0.5, 0.5);
  },
  insula(p, b) {
    const { A, r } = b, c = pickOf(A.house, r), t = pickOf(A.roof, r), H = b.top - b.g;
    body(p, b, c, M.plaster, { plinth: 0.3 });
    p('box', 0, b.g + 0.25, 0, b.w + 0.05, H * 0.48, b.d + 0.05, shade(0xa8644a, 0.95), M.brick);
    for (const x of [-0.3, 0.3]) archway(p, x * b.w, b.g, b.d / 2, 1.9, 2.1);     // shop fronts
    p('box', 0, b.g + H * 0.54, b.d / 2 + 0.3, b.w * 0.86, 0.16, 0.7, A.timber, M.plank); // balcony
    p('box', 0, b.g + H * 0.54 + 0.7, b.d / 2 + 0.6, b.w * 0.86, 0.09, 0.08, A.timber);
    posts(p, span(b.w * 0.84, 5), b.d / 2 + 0.6, b.g + H * 0.54, 0.75, 0.08, A.timber);
    windows(p, b, b.top - 1.15, 4, 0.55, 0.75, DARK, 1, shade(A.timber, 1.2)); windows(p, b, b.top - 1.15, 3, 0.55, 0.75, DARK, -1);
    gable(p, b.top, b.w, b.d, 1.7, t, M.tile, c);
  },
  cottage(p, b) {
    const { A, r } = b, c = pickOf(A.house, r);
    body(p, b, c, M.plaster);
    gable(p, b.top, b.w, b.d, 1.8, pickOf(A.roof, r), M.tile, c);
    door(p, b, -b.w * 0.2); windows(p, b, b.g + 1.7, 3, 0.5, 0.6, DARK, 1, A.trim);
    p('box', b.w * 0.36, b.g, b.d / 2 + 0.3, 1.1, 0.5, 0.5, A.timber, M.plank);
  },
  pastas(p, b) { // Greek courtyard house: a colonnaded porch before the rooms, low tiled roofs
    const { A, r } = b, c = pickOf(A.house, r), t = pickOf(A.roof, r), H = b.top - b.g;
    body(p, b, c, M.plaster, { stone: shade(A.stone, 0.8) });
    p('box', 0, b.g + 0.4, b.d / 2, b.w * 0.7, H * 0.62, 0.12, shade(c, 0.45));   // shaded porch
    columns(p, span(b.w * 0.7, 4), b.d / 2 + 0.2, b.g + 0.4, H * 0.62, 0.36, A.stone);
    p('box', 0, b.g + 0.4 + H * 0.62, b.d / 2 + 0.2, b.w * 0.76, 0.28, 0.55, A.trim);
    gable(p, b.top, b.w, b.d, 1.45, t, M.tile, c, M.plaster, 0.45);
    windows(p, b, b.g + 2, 2, 0.45, 0.5, DARK, -1);
    p('drum', b.w * 0.44, b.g, b.d / 2 + 0.3, 0.45, 0.8, 0.45, 0xa86440);
  },
  punic(p, b) { // tall flat-roofed town house: beam ends, roof room, awning
    const { A, r } = b, c = pickOf(A.house, r);
    body(p, b, c, M.plaster);
    flatRoof(p, b, b.w, b.d, b.top, c, M.plaster);
    p('box', -b.w * 0.2, b.top, -b.d * 0.15, b.w * 0.45, 1.9, b.d * 0.5, shade(c, 0.97), M.plaster);
    p('box', -b.w * 0.2, b.top + 1.9, -b.d * 0.15, b.w * 0.5, 0.18, b.d * 0.55, A.timber, M.plank);
    for (const x of span(b.w * 0.9, 8)) p('box', x, b.top - 0.55, b.d / 2 + 0.12, 0.16, 0.16, 0.4, A.timber);
    door(p, b, b.w * 0.2, 1.2, 2.2); windows(p, b, b.top - 1.6, 3, 0.45, 0.7);
    p('box', b.w * 0.2, b.g + 2.5, b.d / 2 + 0.35, 2.4, 0.07, 0.75, r() < 0.5 ? A.trim : 0xd8c890);
  },
  adobe(p, b) {
    const { A, r } = b, c = pickOf(A.house, r);
    body(p, b, c, M.earth, { plinth: 0.2 });
    flatRoof(p, b, b.w, b.d, b.top, c, M.earth, 0.4);
    for (const x of span(b.w * 0.88, 6)) p('box', x, b.top - 0.45, b.d / 2 + 0.15, 0.18, 0.18, 0.45, A.timber);
    door(p, b, 0, 1.1, 1.9); windows(p, b, b.g + 1.9, 2, 0.4, 0.4);
    p('drum', -b.w * 0.4, b.g, b.d / 2 + 0.3, 0.5, 0.9, 0.5, 0xa86440);
    p('box', b.w * 0.42, b.g, b.d / 2 + 0.2, 0.1, b.top - b.g + 0.9, 0.1, A.timber); // ladder to the roof
    p('box', b.w * 0.42 - 0.45, b.g, b.d / 2 + 0.2, 0.1, b.top - b.g + 0.9, 0.1, A.timber);
    for (let y = 0.4; y < b.top - b.g + 0.7; y += 0.45) p('box', b.w * 0.42 - 0.22, b.g + y, b.d / 2 + 0.2, 0.45, 0.07, 0.07, A.timber);
  },
  byzHouse(p, b) { // brick-banded ground floor, projecting timbered upper storey
    const { A, r } = b, c = pickOf(A.house, r), H = b.top - b.g;
    p('box', 0, b.y0, 0, b.w - 0.3, b.g + H * 0.52 - b.y0, b.d - 0.3, A.stone, M.band);
    p('box', 0, b.g + H * 0.52, 0, b.w + 0.2, H * 0.48, b.d + 0.5, c, M.plaster);
    for (const x of span(b.w * 0.9, 6)) p('box', x, b.g + H * 0.52 - 0.18, b.d / 2 + 0.05, 0.18, 0.18, 0.5, A.timber);
    for (const x of [-0.25, 0.25]) archway(p, x * b.w, b.g, b.d / 2 - 0.12, 1.3, 2.1);
    for (const x of span(b.w * 0.7, 4)) archway(p, x, b.g + H * 0.6, b.d / 2 + 0.24, 0.6, 1.1);
    gable(p, b.top, b.w, b.d + 0.4, 1.6, pickOf(A.roof, r), M.tile, c, M.plaster, 0.4);
  },
  konak(p, b) { // Ottoman house: jettied upper floor with a bay, wide tiled hip
    const { A, r } = b, c = pickOf(A.house, r), H = b.top - b.g;
    p('box', 0, b.y0, 0, b.w - 0.3, b.g + H * 0.48 - b.y0, b.d - 0.3, A.stone, M.rubble);
    p('box', 0, b.g + H * 0.48, 0, b.w + 0.2, H * 0.52, b.d + 0.3, c, M.plaster);
    p('box', 0, b.g + H * 0.48, b.d / 2 + 0.1, b.w * 0.4, H * 0.5, 0.9, shade(c, 1.04), M.plaster);
    for (const x of [-1, 1]) p('box', x * b.w * 0.17, b.g + H * 0.3, b.d / 2 + 0.1, 0.14, H * 0.2, 0.5, A.timber);
    for (const x of span(b.w * 0.84, 7)) p('box', x, b.g + H * 0.62, b.d / 2 + (Math.abs(x) < b.w * 0.18 ? 0.55 : 0.16), 0.55, 0.95, 0.09, DARK, M.plank);
    p('box', 0, b.g + H * 0.48 - 0.1, 0, b.w + 0.3, 0.2, b.d + 0.4, A.timber, M.plank);
    door(p, { ...b, d: b.d - 0.3 }, -b.w * 0.3, 1.3, 1.9);
    p('hip', 0, b.top - 0.1, 0, b.w + 2, 1.8, b.d + 2, pickOf(A.roof, r), M.tile);
  },

  // --- East Asia
  minka(p, b) { // farmhouse: deep thatch over a dark timber frame, earth walls, veranda
    const { A, r } = b, c = shade(pickOf(A.house, r), 0.85), H = b.top - b.g, th = pickOf(A.thatch, r);
    p('box', 0, b.y0, 0, b.w, b.g + 0.4 - b.y0, b.d, A.stone, M.rubble);
    p('box', 0, b.g + 0.35, 0, b.w - 0.9, H - 0.35, b.d - 0.9, c, M.plaster);
    p('box', 0, b.g + 0.35, 0, b.w - 0.84, 1.1, b.d - 0.84, A.timber, M.plank);
    posts(p, span(b.w - 0.9, 5), b.d / 2 - 0.42, b.g + 0.35, H - 0.4, 0.2, A.timber);
    p('box', b.w * 0.12, b.g + 0.45, b.d / 2 - 0.15, b.w * 0.7, 0.14, 0.8, shade(A.timber, 1.6), M.plank); // engawa
    for (const x of [-0.02, 0.16, 0.34]) p('box', x * b.w, b.g + 0.6, b.d / 2 - 0.38, b.w * 0.16, 1.75, 0.08, 0xf0ead8); // shoji
    p('box', -b.w * 0.32, b.g, b.d / 2 - 0.4, 1.5, 2.1, 0.1, DARK);
    p('thatch', 0, b.top - 0.75, 0, b.w + 1.5, 4.1, b.d + 1.5, th, M.thatch);
    p('gable', 0, b.top + 2.9, 0, b.w * 0.62, 0.62, 1.1, shade(th, 0.62), M.thatch); // ridge cap and its crossed billets
    for (const x of span(b.w * 0.5, 5)) p('gable', x, b.top + 2.98, 0, 0.18, 0.72, 1.4, A.timber);
  },
  machiya(p, b) { // Sengoku town house: board roof weighted with stones, lattice front
    const { A, r } = b, c = pickOf(A.house, r), H = b.top - b.g;
    body(p, b, c, M.plaster, { plinth: 0.2 });
    posts(p, span(b.w - 0.1, 5), b.d / 2 + 0.02, b.g + 0.2, H - 0.2, 0.18, A.timber);
    p('box', 0, b.g + H * 0.55, b.d / 2 + 0.02, b.w, 0.2, 0.14, A.timber);
    p('box', b.w * 0.12, b.g + 0.4, b.d / 2 + 0.05, b.w * 0.62, H * 0.42, 0.1, A.timber, M.plank);
    p('box', -b.w * 0.34, b.g, b.d / 2 + 0.05, 1.4, 1.9, 0.1, DARK);
    p('box', -b.w * 0.34, b.g + 1.45, b.d / 2 + 0.12, 1.5, 0.55, 0.05, pickOf([0x2a3a6a, 0x7a2a24, 0x3a5a3a], r)); // noren
    p('box', 0, b.g + H * 0.58, b.d / 2 + 0.4, b.w + 0.3, 0.1, 0.9, 0x7a6a54, M.plank);
    const wood = pickOf([0x7a6a54, 0x6e6050, 0x85745c], r);
    gable(p, b.top, b.w, b.d, 1.5, wood, M.plank, c);
    for (const s of [-1, 1]) for (const x of span(b.w * 0.85, 5)) p('box', x, b.top + 0.4, s * (b.d / 2 + 0.55) * 0.62, 0.34, 0.24, 0.3, 0x8a867c);
    for (const s of [-1, 1]) p('box', 0, b.top + 0.42, s * (b.d / 2 + 0.55) * 0.62 + s * 0.2, b.w + 0.9, 0.08, 0.1, A.timber);
  },
  kura(p, b) { // storehouse: thick white plaster, tiled dado, heavy tile roof
    const { A, r } = b;
    body(p, b, 0xece7da, M.plaster, { plinth: 0.6 });
    p('box', 0, b.g + 0.55, 0, b.w + 0.1, 1.5, b.d + 0.1, 0x4a4e54, M.block);
    gable(p, b.top, b.w, b.d, 2.1, pickOf(A.roof, r), M.tile, 0xece7da);
    p('box', 0, b.top + 1.9, 0, b.w + 1.2, 0.28, 0.42, shade(A.roof[0], 0.8));
    for (const x of b.w > 11 ? [-0.25, 0.25] : [0]) {
      p('box', x * b.w, b.g + 0.4, b.d / 2 + 0.05, 1.9, 2.3, 0.2, 0xf4f0e4); p('box', x * b.w, b.g + 0.4, b.d / 2 + 0.1, 1.3, 2.1, 0.2, DARK, M.plank);
      p('gable', x * b.w, b.g + 2.75, b.d / 2 + 0.25, 1.0, 0.6, 2.6, A.roof[0], M.tile, Math.PI / 2);
    }
    windows(p, b, b.top - 1.1, 2, 0.6, 0.55);
  },
  siheyuan(p, b) { // northern court house: brick walls, timbered front, swept grey roof
    const { A, r } = b, c = pickOf(A.house, r), H = b.top - b.g, t = pickOf(A.roof, r);
    body(p, b, c, M.plaster, { plinth: 0.6 });
    p('box', 0, b.g + 0.55, 0, b.w + 0.08, 0.9, b.d + 0.08, shade(A.stone, 0.75), M.brick);
    posts(p, span(b.w - 0.4, 4), b.d / 2 + 0.1, b.g + 0.6, H - 0.6, 0.26, A.timber, 'cyl');
    for (const x of [-0.33, 0.33]) p('box', x * b.w, b.g + 1.4, b.d / 2 + 0.05, b.w * 0.2, 1.1, 0.08, shade(A.timber, 1.3), M.plank);
    door(p, b, 0, 1.5, 2.2); p('box', 0, b.top - 0.4, b.d / 2 + 0.1, b.w, 0.3, 0.2, A.trim);
    p('irimoya', 0, b.top - 0.15, 0, b.w + 1.7, 2.7, b.d + 1.7, t, M.tile);
    p('box', 0, b.top + 2.45, 0, (b.w + 1.7) * 0.66, 0.3, 0.32, shade(t, 0.8));
    for (const s of [-1, 1]) p('taper', s * (b.w + 1.7) * 0.32, b.top + 2.5, 0, 0.35, 0.65, 0.35, shade(t, 0.75));
  },
  chineseShop(p, b) { // two-storey street house with a middle eave
    const { A, r } = b, c = pickOf(A.house, r), t = pickOf(A.roof, r), H = b.top - b.g;
    body(p, b, c, M.plaster, { plinth: 0.3 });
    posts(p, span(b.w - 0.3, 5), b.d / 2 + 0.08, b.g + 0.3, H - 0.3, 0.2, A.timber);
    p('skirt', 0, b.g + H * 0.5, 0, b.w + 1.3, 0.6, b.d + 1.3, t, M.tile);
    p('box', 0, b.g + 0.3, b.d / 2 + 0.03, b.w * 0.8, H * 0.42, 0.1, shade(A.timber, 0.6), M.plank);
    p('box', 0, b.g + H * 0.68, b.d / 2 + 0.03, b.w * 0.84, H * 0.2, 0.1, shade(A.timber, 1.2), M.plank);
    p('box', b.w * 0.3, b.g + 1.0, b.d / 2 + 0.5, 0.5, 1.3, 0.06, pickOf([0xb83a2a, 0xd0a040, 0x2a5a7a], r)); // shop sign
    gable(p, b.top, b.w, b.d, 1.9, t, M.tile, c);
    p('box', 0, b.top + 1.68, 0, b.w + 1.3, 0.26, 0.32, shade(t, 0.8));
  },
  chineseWare(p, b) {
    const { A, r } = b, t = pickOf(A.roof, r);
    body(p, b, A.wall[0], A.wallS, { plinth: 0.5 });
    gable(p, b.top, b.w, b.d, 2.2, t, M.tile, A.wall[1], A.wallS);
    p('box', 0, b.top + 1.98, 0, b.w + 1.3, 0.28, 0.36, shade(t, 0.8));
    for (const x of [-0.28, 0.28]) door(p, b, x * b.w, 1.8, 2.4);
    windows(p, b, b.top - 1, 3, 0.8, 0.4);
  },
  chineseHall(p, b) {
    const { A, r } = b, t = pickOf(A.roof, r), H = b.top - b.g;
    p('taper', 0, b.y0, 0, b.w + 0.6, b.g + 1.1 - b.y0, b.d + 0.6, A.stone, M.block);
    p('box', 0, b.g + 1.0, -0.3, b.w - 1.4, H - 1, b.d - 1.8, pickOf(A.house, r), M.plaster);
    posts(p, span(b.w - 0.7, 6), b.d / 2 - 0.4, b.g + 1.1, H - 1.1, 0.34, A.timber, 'cyl');
    p('box', 0, b.top - 0.45, 0, b.w - 0.5, 0.45, b.d - 0.6, A.trim);
    door(p, { ...b, g: b.g + 1.1, d: b.d - 2.4 }, 0, 1.8, 2.2);
    for (let k = 0; k < 3; k++) p('box', 0, b.g, b.d / 2 + 0.2 + k * 0.16, 2.6, 0.95 - k * 0.3, 0.35, A.stone);
    p('skirt', 0, b.top - 0.1, 0, b.w + 2.2, 0.95, b.d + 2.2, t, M.tile);
    p('box', 0, b.top - 0.1, 0, (b.w + 2.2) * 0.77, 2.1, (b.d + 2.2) * 0.77, A.timber, M.plank); // closes the eave's inner ring
    p('irimoya', 0, b.top + 1.9, 0, b.w + 1.2, 3, b.d + 1.6, t, M.tile);
    p('box', 0, b.top + 4.75, 0, b.w * 0.64, 0.36, 0.38, shade(t, 0.75));
  },
  pagoda(p, b) { // a square Tang pagoda beside nothing taller for miles
    const { A, r } = b, t = pickOf(A.roof, r), s = Math.min(b.w, b.d), H = b.top - b.g;
    p('taper', 0, b.y0, 0, b.w + 0.4, b.g + 0.9 - b.y0, b.d + 0.4, A.stone, M.block);
    let y = b.g + 0.8, q = s * 0.82, h = H - 0.8;
    for (let k = 0; k < 5; k++) {
      p('box', 0, y, 0, q, h, q, k ? shade(A.house[1], 0.95) : A.house[0], M.plaster);
      for (const [x, z, rot] of [[0, q / 2, 0], [0, -q / 2, 0], [q / 2, 0, Math.PI / 2], [-q / 2, 0, Math.PI / 2]]) p('box', x, y + h * 0.15, z, q * 0.2, h * 0.6, 0.1, A.door, M.plank, rot);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) p('box', sx * q / 2, y, sz * q / 2, 0.3, h, 0.3, A.timber);
      y += h;
      p(k === 4 ? 'flare' : 'skirt', 0, y - 0.1, 0, q + 2, k === 4 ? 2.3 : 0.85, q + 2, t, M.tile);
      y += 0.4; q *= 0.86; h = 2.1 - k * 0.12;
    }
    p('cone', 0, y + 1.7, 0, 0.4, 2.4, 0.4, 0xb89a4a);
    for (let k = 0; k < 4; k++) p('cyl', 0, y + 2 + k * 0.35, 0, 0.8 - k * 0.14, 0.12, 0.8 - k * 0.14, 0xb89a4a);
  },
  shrine(p, b) { // raised timber hall, broad curved roof, vermilion rail
    const { A, r } = b, H = b.top - b.g, red = A.trim;
    p('box', 0, b.y0, 0, b.w, b.g + 0.5 - b.y0, b.d, A.stone, M.rubble);
    p('box', 0, b.g + 1.0, 0, b.w - 0.3, 0.2, b.d - 0.3, shade(A.timber, 1.6), M.plank);
    for (const s of [-1, 1]) posts(p, span(b.w - 0.6, 6), s * (b.d / 2 - 0.4), b.g + 0.4, H - 0.4, 0.28, red, 'cyl');
    p('box', 0, b.g + 1.1, 0, b.w - 2.6, H - 1.1, b.d - 2.6, 0xeee8da, M.plaster);
    for (const s of [-1, 1]) p('box', s * (b.w * 0.36), b.g + 1.75, b.d / 2 - 0.3, b.w * 0.24, 0.1, 0.1, red);
    p('box', 0, b.g + 1.1, b.d / 2 - 1.28, b.w * 0.36, H * 0.5, 0.1, A.timber, M.plank);
    for (let k = 0; k < 3; k++) p('box', 0, b.g, b.d / 2 + 0.1 + k * 0.14, 2.4, 1.05 - k * 0.33, 0.3, shade(A.timber, 1.6));
    p('irimoya', 0, b.top - 0.3, 0, b.w + 2.6, 4.4, b.d + 2.6, 0x6a5238, M.thatch); // cypress bark
    p('box', 0, b.top + 3.9, 0, (b.w + 2.6) * 0.66, 0.45, 0.6, shade(A.roof[0], 0.9));
    for (const s of [-1, 1]) for (const k of [-1, 1]) p('box', s * (b.w + 2.6) * 0.32, b.top + 4.1, k * 0.35, 0.16, 1.2, 0.16, 0xb89a4a);
  },
  choga(p, b) { // Korean straw-roofed house: rounded roof, mud wall, jars by the wall
    const { A, r } = b, c = shade(pickOf(A.house, r), 0.88), H = b.top - b.g;
    body(p, b, c, M.plaster, { plinth: 0.45 });
    posts(p, span(b.w - 0.2, 5), b.d / 2 + 0.02, b.g + 0.4, H - 0.4, 0.2, A.timber);
    for (const x of [-0.25, 0, 0.25]) p('box', x * b.w, b.g + 0.6, b.d / 2 + 0.03, 1.0, 1.6, 0.1, 0xeadfc4);
    p('box', 0, b.g, b.d / 2 + 0.2, b.w * 0.6, 0.5, 0.6, shade(A.timber, 1.5), M.plank); // toenmaru
    p('choga', 0, b.top - 0.35, 0, b.w + 1.5, 2.4, b.d + 1.5, pickOf(A.thatch, r), M.thatch);
    for (const [x, s] of [[0.36, 0.7], [0.43, 0.55], [0.29, 0.5]]) p('onion', x * b.w, b.g, -b.d / 2 - 0.35, s, s * 1.3, s, 0x5a3a2a);
    p('box', -b.w / 2 - 0.2, b.g, -b.d * 0.3, 0.4, 1.6, 0.4, 0xa08a6a, M.rubble); // ondol flue
  },
  hanok(p, b) {
    const { A, r } = b, c = pickOf(A.house, r), H = b.top - b.g, t = pickOf(A.roof, r);
    p('taper', 0, b.y0, 0, b.w + 0.4, b.g + 0.75 - b.y0, b.d + 0.4, A.stone, M.block);
    p('box', 0, b.g + 0.7, 0, b.w - 0.4, H - 0.7, b.d - 0.4, c, M.plaster);
    posts(p, span(b.w - 0.3, 5), b.d / 2 - 0.15, b.g + 0.7, H - 0.7, 0.26, A.timber);
    p('box', 0, b.g + H * 0.62, b.d / 2 - 0.15, b.w - 0.3, 0.18, 0.2, A.timber);
    for (const x of [-0.37, -0.12, 0.12, 0.37]) p('box', x * b.w, b.g + 0.95, b.d / 2 - 0.14, b.w * 0.17, H * 0.42, 0.08, 0xf0ead8);
    p('irimoya', 0, b.top - 0.2, 0, b.w + 2, 2.6, b.d + 2, t, M.tile);
    p('box', 0, b.top + 2.3, 0, (b.w + 2) * 0.66, 0.34, 0.4, 0xd8d2c2);
  },
  koreanHall(p, b) {
    BUILD.chineseHall(p, b);
    p('box', 0, b.top - 0.62, b.d / 2 - 0.35, b.w - 0.6, 0.2, 0.3, 0xb84a34); // dancheong beam
    for (const x of span(b.w - 1.2, 9)) p('box', x, b.top - 0.32, b.d / 2 - 0.2, 0.3, 0.3, 0.3, 0x3a7ac0);
  },

  // --- northern Europe
  longhouse(p, b) { // bowed timber hall, turf-banked walls, thatch almost to the ground
    const { A, r } = b, c = pickOf(A.house, r), th = pickOf(A.roof, r), H = b.top - b.g;
    p('taper', 0, b.y0, 0, b.w + 0.4, b.g + 0.9 - b.y0, b.d + 0.4, 0x6a6a3c, M.earth);
    p('box', 0, b.g + 0.5, 0, b.w - 0.3, H * 0.42 + 0.3, b.d - 0.9, c, M.log); // to just under the slope of the thatch
    p('gable', 0, b.g + H * 0.42, 0, b.w + 0.7, H * 0.58 + 2.6, b.d + 1.3, th, M.thatch);
    p('gable', 0, b.g + H * 0.42, 0, b.w + 0.2, H * 0.58 + 2.0, b.d - 0.2, shade(c, 0.9), M.log);
    for (const s of [-1, 1]) {
      p('gable', s * (b.w / 2 + 0.4), b.g + H * 0.42 + 0.15, 0, 0.16, H * 0.58 + 2.75, b.d + 1.5, A.timber); // bargeboards
      p('box', s * (b.w / 2 + 0.4), b.top + 2.3, 0.18, 0.16, 1.1, 0.16, A.trim); p('box', s * (b.w / 2 + 0.4), b.top + 2.3, -0.18, 0.16, 1.1, 0.16, A.trim);
    }
    p('box', b.w / 2 - 0.05, b.g, 0, 0.3, 2.0, 1.2, DARK);
    p('box', -b.w * 0.1, b.top + 2.25, 0, 1.6, 0.35, 0.7, shade(th, 0.6), M.thatch); // smoke vent
  },
  wattle(p, b) {
    const { A, r } = b, c = pickOf(A.house, r), H = b.top - b.g;
    body(p, b, c, M.plaster, { plinth: 0.2 });
    posts(p, span(b.w - 0.1, 6), b.d / 2 + 0.03, b.g, H, 0.2, A.timber); posts(p, span(b.w - 0.1, 6), -b.d / 2 - 0.03, b.g, H, 0.2, A.timber);
    door(p, b, b.w * 0.1, 1.1, 1.8);
    p('thatch', 0, b.top - 0.7, 0, b.w + 1.3, 3.6, b.d + 1.3, pickOf(A.roof, r), M.thatch);
    p('gable', b.w * 0.36, b.g, -b.d / 2 - 0.35, 1.6, 0.9, 0.7, 0x8a6a40, M.log); // woodpile
  },
  timberBarn(p, b) {
    const { A, r } = b, c = pickOf(A.house, r);
    body(p, b, shade(c, 0.85), M.plank);
    gable(p, b.top, b.w, b.d, 3.4, pickOf(A.roof, r), M.thatch, shade(c, 0.8), M.plank);
    door(p, b, 0, 2.6, 2.7);
  },
  stave(p, b) { // stepped timber church
    const { A, r } = b, c = shade(A.timber, 1.25), H = b.top - b.g;
    body(p, b, c, M.log, { plinth: 0.5 });
    gable(p, b.top - 0.2, b.w, b.d, 3.2, 0x4e3a26, M.tile, c, M.log);
    p('box', 0, b.top + 1.2, 0, b.w * 0.36, 2.8, b.d * 0.46, c, M.log);
    p('pyr', 0, b.top + 3.9, 0, b.w * 0.46, 3.6, b.d * 0.6, 0x4e3a26, M.tile);
    p('box', 0, b.top + 7.3, 0, 0.12, 1.1, 0.12, 0xb89a4a); p('box', 0, b.top + 7.9, 0, 0.6, 0.12, 0.12, 0xb89a4a);
    archway(p, 0, b.g + 0.3, b.d / 2 + 0.03, 1.5, 2.4); p('gable', 0, b.g + 2.7, b.d / 2 + 0.3, 1.2, 1.1, 2.6, 0x4e3a26, M.tile, Math.PI / 2);
    windows(p, b, b.g + H * 0.6, 4, 0.3, 0.7);
  },
  cruck(p, b) { // peasant hall: crooked frame, lime daub, steep thatch
    const { A, r } = b, c = 0xd8ccae, H = b.top - b.g, th = pickOf([0x8f7a4e, 0x857046, 0x998558], r);
    body(p, b, c, M.plaster, { plinth: 0.6 });
    for (const s of [-1, 1]) {
      posts(p, span(b.w - 0.2, 4), s * (b.d / 2 + 0.02), b.g + 0.6, H - 0.6, 0.22, A.timber);
      p('box', 0, b.g + H * 0.58, s * (b.d / 2 + 0.02), b.w, 0.18, 0.12, A.timber);
    }
    door(p, b, b.w * 0.12); windows(p, b, b.g + H * 0.64, 3, 0.5, 0.5);
    gable(p, b.top - 0.3, b.w, b.d, 4.0, th, M.thatch, c, M.plaster, 0.7);
    for (const s of [-1, 1]) p('box', s * (b.w / 2 + 0.75), b.top - 0.3, 0, 0.1, 3.1, 0.2, A.timber);
    p('box', b.w * 0.28, b.top + 1.4, 0, 0.8, 2.9, 0.9, A.stone, M.rubble);
  },
  stoneHouse(p, b) { // merchant's stone hall: first-floor windows, tiled roof
    const { A, r } = b, c = pickOf(A.house, r), H = b.top - b.g;
    body(p, b, c, M.block);
    for (const x of [-0.28, 0.28]) archway(p, x * b.w, b.g + H * 0.52, b.d / 2 + 0.02, 0.9, 1.5);
    door(p, b, 0, 1.3, 2.1);
    for (const s of [-1, 1]) for (const k of [-1, 1]) p('taper', s * b.w / 2, b.g, k * b.d / 2, 0.8, H * 0.8, 0.8, A.stone, M.block);
    gable(p, b.top, b.w, b.d, 3.2, 0x9a4e36, M.tile, c, M.block, 0.35);
    p('box', b.w / 2 - 0.5, b.top, 0, 0.9, 4, 1.1, c, M.block);
  },
  titheBarn(p, b) {
    const { A, r } = b;
    body(p, b, pickOf(A.wall, r), M.rubble, { plinth: 0.6 });
    for (const s of [-1, 1]) for (const x of span(b.w - 0.6, 5)) p('taper', x, b.y0, s * (b.d / 2 + 0.1), 0.7, b.top - b.y0 - 0.8, 0.7, A.stone, M.block);
    gable(p, b.top, b.w, b.d, 3.8, pickOf([A.slate, 0x8f7a4e, 0x9a4e36], r), M.tile, A.wall[1], M.rubble);
    door(p, b, 0, 2.6, 2.9);
  },
  halfTimber(p, b) { // late-medieval town house: jettied floors, close studding, brick stack
    const { A, r } = b, c = pickOf(A.house, r), H = b.top - b.g, j = b.g + H * 0.48, t = pickOf(A.roof, r);
    p('box', 0, b.y0, 0, b.w - 0.4, j - b.y0, b.d - 0.4, pickOf([A.stone, c], r), M.block);
    p('box', 0, j, 0, b.w + 0.2, b.top - j, b.d + 0.4, c, M.plaster);
    p('box', 0, j - 0.12, 0, b.w + 0.35, 0.24, b.d + 0.55, A.timber);
    p('box', 0, b.top - 0.2, 0, b.w + 0.3, 0.2, b.d + 0.5, A.timber);
    const n = Math.max(5, Math.round(b.w / 1.3));
    for (const s of [-1, 1]) {
      posts(p, span(b.w + 0.1, n), s * (b.d / 2 + 0.2), j, b.top - j, 0.16, A.timber);
      for (const x of span(b.d + 0.2, 6)) p('box', s * (b.w / 2 + 0.1), j, x, 0.14, b.top - j, 0.16, A.timber);
      p('box', 0, j + (b.top - j) * 0.45, s * (b.d / 2 + 0.2), b.w, 0.14, 0.1, A.timber);
    }
    for (const x of [-0.25, 0.02, 0.29]) p('box', x * b.w, j + (b.top - j) * 0.52, b.d / 2 + 0.24, 0.8, (b.top - j) * 0.34, 0.1, 0x6a7a80);
    door(p, { ...b, d: b.d - 0.4 }, -b.w * 0.25, 1.2, 2.0);
    p('box', b.w * 0.18, b.g + 0.9, b.d / 2 - 0.18, b.w * 0.36, 0.9, 0.1, DARK);
    // the gable faces the street on narrow plots
    p('gable', 0, b.top - 0.1, 0, b.d + 1.2, 4.2, b.w + 0.9, t, M.tile, Math.PI / 2);
    p('gable', 0, b.top - 0.1, 0, b.d + 1.3, 3.7, b.w + 0.1, c, M.plaster, Math.PI / 2);
    for (const y of [0.9, 2.0]) p('box', 0, b.top + y, b.d / 2 + 0.65, (b.w + 0.1) * (1 - (y + 0.15) / 3.7), 0.15, 0.1, A.timber);
    p('box', 0, b.top, b.d / 2 + 0.65, 0.16, 3.4, 0.1, A.timber);
    p('box', b.w * 0.3, b.top + 0.5, -b.d * 0.2, 0.9, 4.3, 0.9, 0x9a5a44, M.brick);
  },
  romanesque(p, b) { // village church: round-arched stone nave and a squat west tower
    const { A, r } = b, c = A.wall[0], H = b.top - b.g, tw = Math.min(4.6, b.d * 0.52);
    body(p, b, c, M.block);
    gable(p, b.top, b.w, b.d, 3.6, 0x9a4e36, M.tile, c, M.block, 0.3);
    p('box', -b.w / 2 + tw / 2 - 0.2, b.y0, 0, tw, b.top + 6.5 - b.y0, tw, A.wall[2], M.block);
    for (const [x, z, rot] of [[0, 1, 0], [0, -1, 0], [-1, 0, Math.PI / 2], [1, 0, Math.PI / 2]]) {
      p('box', -b.w / 2 + tw / 2 - 0.2 + x * tw / 2, b.top + 4.2, z * tw / 2, tw * 0.42, 1.5, 0.12, DARK, M.plain, rot);
    }
    p('pyr', -b.w / 2 + tw / 2 - 0.2, b.top + 6.4, 0, tw + 0.7, 3.4, tw + 0.7, A.slate, M.tile);
    for (const x of [0.02, 0.2, 0.38]) archway(p, x * b.w, b.g + H * 0.4, b.d / 2 + 0.02, 0.6, 1.5);
    archway(p, -b.w / 2 + tw / 2 - 0.2, b.g, b.d / 2 + 0.02, 1.5, 2.5, A.door);
  },
  gothic(p, b) { // pointed windows, buttresses, tall slate roof and spire
    const { A } = b, c = A.wall[2], H = b.top - b.g, tw = Math.min(4, b.d * 0.46), tx = -b.w / 2 + tw / 2;
    body(p, b, c, M.block);
    gable(p, b.top, b.w, b.d, 5.4, A.slate, M.tile, c, M.block, 0.25);
    p('box', tx, b.y0, 0, tw, b.top + 7.5 - b.y0, tw, A.wall[0], M.block);
    p('pyr', tx, b.top + 7.4, 0, tw + 0.2, 8.5, tw + 0.2, A.slate, M.tile);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p('pyr', tx + sx * tw * 0.44, b.top + 7.4, sz * tw * 0.44, 0.8, 2.4, 0.8, c);
    for (const s of [-1, 1]) for (const x of span(b.w - 0.4, 5)) { p('taper', x, b.y0, s * (b.d / 2 + 0.15), 0.6, b.top - b.y0, 0.9, A.stone, M.block); p('pyr', x, b.top - 0.1, s * (b.d / 2 + 0.15), 0.6, 1.3, 0.8, c); }
    for (const x of [0.0, 0.2, 0.4]) { p('box', x * b.w - 0.4, b.g + H * 0.3, b.d / 2 + 0.03, 0.8, H * 0.36, 0.1, 0x4a5a78); p('gable', x * b.w - 0.4, b.g + H * 0.66, b.d / 2 + 0.03, 0.1, 0.8, 0.8, 0x4a5a78, M.plain, Math.PI / 2); }
    p('cyl', tx, b.top + 1, 0, 0.1, 0.1, 0.1, c);
  },

  // --- steppe
  ger(p, b) { // felt tent on its plot, cart and hitching line beside it
    const { A, r } = b, c = pickOf(A.house, r), D = Math.min(b.w, b.d) - 0.2, ox = (b.w - D) / 2 * (r() < 0.5 ? 1 : -1), H = Math.min(2.4, (b.top - b.g) * 0.55);
    gerAt(p, ox, b, D, H, c, A.trim);
    const cx = -Math.sign(ox || 1) * (b.w / 2 - 0.8);
    if (b.w - D > 1.2) {
      p('box', cx, b.g + 0.7, 0, 1.3, 0.2, 2.8, A.timber, M.plank);
      for (const s of [-1, 1]) p('box', cx + s * 0.75, b.g, 0, 0.12, 1.3, 1.3, shade(A.timber, 0.7));
      p('vault', cx, b.g + 0.9, 0, 2.4, 1.2, 1.4, c, M.plaster, Math.PI / 2);
    }
    for (const [sx, sz] of [[-1, -1], [1, 1]]) { p('box', sx * (b.w / 2 - 0.3), b.g, sz * (b.d / 2 - 0.3), 0.14, 1.5, 0.14, A.timber); }
    p('box', b.w / 2 - 0.7, b.g, b.d / 2 - 0.6, 1.0, 0.7, 0.8, 0x7a5a38, M.plank);
  },
  greatGer(p, b) {
    const D = Math.min(b.w, b.d) + 0.3;
    p('box', 0, b.y0, 0, b.w, b.g + 0.5 - b.y0, b.d, b.A.timber, M.plank);
    gerAt(p, 0, { ...b, g: b.g + 0.5 }, D, 2.7, 0xf4efe2, 0xc09a3a);
    for (const s of [-1, 1]) { p('box', s * 1.8, b.g, b.d / 2, 0.12, 5.5, 0.12, b.A.timber); p('cone', s * 1.8, b.g + 4.4, b.d / 2, 0.7, 1.0, 0.7, 0xe8e2d4, M.thatch); } // horse-tail standards
  },

  // --- South Asia, Mesoamerica
  haveli(p, b) { // court house: flat roof, projecting jharokha, shaded eave
    const { A, r } = b, c = pickOf(A.house, r), H = b.top - b.g;
    body(p, b, c, M.plaster, { plinth: 0.6 });
    p('box', 0, b.top - 0.35, 0, b.w + 1, 0.14, b.d + 1, shade(c, 0.8)); // chajja
    flatRoof(p, b, b.w, b.d, b.top, c, M.plaster, 0.6);
    p('box', 0, b.g + H * 0.5, b.d / 2 + 0.2, 2.2, H * 0.36, 0.6, A.trim, M.plaster);
    for (const x of [-0.6, 0, 0.6]) archway(p, x, b.g + H * 0.54, b.d / 2 + 0.5, 0.42, H * 0.26);
    p('dome', 0, b.g + H * 0.86, b.d / 2 + 0.2, 2.3, 0.6, 0.9, c);
    for (const x of [-0.34, 0.34]) { archway(p, x * b.w, b.g + H * 0.5, b.d / 2 + 0.03, 0.7, 1.2); archway(p, x * b.w, b.g + 0.6, b.d / 2 + 0.03, 0.7, 1.2); }
    archway(p, 0, b.g, b.d / 2 + 0.03, 1.3, 2.1, A.door);
    if (r() < 0.45) chhatri(p, -b.w * 0.34, b.top + 0.3, -b.d * 0.3, 1.9, c, A.trim);
  },
  mudHut(p, b) {
    const { A, r } = b, c = shade(pickOf(A.house, r), 0.85);
    body(p, b, c, M.earth, { plinth: 0.2 });
    p('box', 0, b.g + 0.2, 0, b.w + 0.05, 0.6, b.d + 0.05, A.trim, M.plaster);
    door(p, b, 0, 1.1, 1.8);
    p('thatch', 0, b.top - 0.6, 0, b.w + 1.4, 3.1, b.d + 1.4, pickOf(A.thatch, r), M.thatch);
    for (const x of [0.36, 0.43]) p('onion', x * b.w, b.g, b.d / 2 + 0.35, 0.5, 0.6, 0.5, 0x9a4a30);
  },
  adobeWare(p, b) {
    BUILD.adobe(p, b);
    for (const x of [-0.3, 0.3]) archway(p, x * b.w, b.g, b.d / 2 + 0.02, 2.0, 2.4);
  },
  calli(p, b) { // whitewashed adobe rooms round a patio, red band, flat roof
    const { A, r } = b, c = pickOf(A.house, r), H = b.top - b.g;
    p('taper', 0, b.y0, 0, b.w + 0.7, b.g + 0.6 - b.y0, b.d + 0.7, A.stone, M.rubble);
    p('box', 0, b.g + 0.55, 0, b.w, H - 0.55, b.d, c, M.plaster);
    p('box', 0, b.top - 0.75, 0, b.w + 0.08, 0.4, b.d + 0.08, A.trim);
    flatRoof(p, b, b.w, b.d, b.top, c, M.plaster, 0.4);
    p('box', 0, b.g + 0.6, b.d / 2, b.w * 0.42, H * 0.5, 0.12, DARK);
    posts(p, [-b.w * 0.07, b.w * 0.07], b.d / 2 + 0.1, b.g + 0.6, H * 0.5, 0.42, c, 'box', M.plaster);
    p('box', 0, b.g + 0.6 + H * 0.5, b.d / 2 + 0.05, b.w * 0.5, 0.25, 0.2, A.timber);
    if (r() < 0.4) { p('box', b.w * 0.2, b.top, -b.d * 0.15, b.w * 0.4, 1.7, b.d * 0.45, c, M.plaster); p('thatch', b.w * 0.2, b.top + 1.5, -b.d * 0.15, b.w * 0.52, 1.9, b.d * 0.6, pickOf(A.thatch, r), M.thatch); }
  },
  teocalli(p, b) { // stepped platform, balustraded stair, thatched shrine
    const { A, r } = b, H = b.top - b.g + 1.2, n = 4;
    for (let k = 0; k < n; k++) {
      const f = 1 - k * 0.17, y = b.g + H * k / n;
      p('taper', 0, k ? y : b.y0, 0, (b.w + 0.6) * f, k ? H / n : y + H / n - b.y0, (b.d + 0.4) * f, A.wall[k % 3], M.block);
      p('box', 0, y + H / n - 0.16, 0, (b.w + 0.6) * f * 0.9, 0.18, (b.d + 0.4) * f * 0.9, k % 2 ? A.trim : A.house[0]);
    }
    stairs(p, 0, b.g, b.d / 2 + 0.7, b.w * 0.3, H, b.d * 0.38, A.house[0], A.trim);
    const y = b.g + H;
    p('box', 0, y, -b.d * 0.12, b.w * 0.34, 2.2, b.d * 0.26, A.house[2], M.plaster);
    p('box', 0, y, b.d * 0.01, 1.0, 1.7, 0.1, DARK);
    p('thatch', 0, y + 1.9, -b.d * 0.12, b.w * 0.46, 3.4, b.d * 0.38, pickOf(A.thatch, r), M.thatch);
    for (const s of [-1, 1]) p('onion', s * b.w * 0.24, y, b.d * 0.06, 0.7, 0.8, 0.7, 0x8a3a24);
  },
  shikhara(p, b) { // Nagara temple: curved tower over the shrine, pillared porch
    const { A } = b, c = A.stone, s = Math.min(b.w * 0.55, b.d * 0.95), H = b.top - b.g, sx = -b.w / 2 + s / 2;
    p('taper', 0, b.y0, 0, b.w + 0.6, b.g + 1.1 - b.y0, b.d + 0.6, shade(c, 0.85), M.block);
    p('box', sx, b.g + 1, 0, s, H - 1, s, c, M.block);
    p('shikhara', sx, b.top - 0.1, 0, s * 1.02, 8.5, s * 1.02, shade(c, 1.05), M.brick);
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p('shikhara', sx + x * s * 0.4, b.top - 0.1, z * s * 0.4, s * 0.45, 4.6, s * 0.45, c, M.brick);
    p('dome', sx, b.top + 8.3, 0, s * 0.42, 0.7, s * 0.42, A.trim); p('cone', sx, b.top + 8.9, 0, 0.5, 1.3, 0.5, 0xd0a040);
    const mw = b.w - s - 0.6, mx = b.w / 2 - mw / 2 - 0.3;
    p('box', mx - 0.4, b.g + 1, 0, mw * 0.6, H - 1, b.d * 0.6, shade(c, 0.7), M.block);
    for (const z of [-1, 1]) for (const x of [-1, 0, 1]) p('drum', mx + x * mw * 0.42, b.g + 1, z * b.d * 0.38, 0.45, H - 1, 0.45, c);
    p('box', mx, b.top - 0.1, 0, mw + 0.8, 0.25, b.d * 0.95, shade(c, 0.8)); p('pyr', mx, b.top + 0.1, 0, mw + 0.3, 2.4, b.d * 0.85, c, M.brick);
  },

  // --- Mediterranean monuments and storehouses
  temple(p, b) { // podium temple: columned front, cella, pediment
    const { A, r } = b, st = A.stone, H = Math.max(3.4, b.top - b.g - 0.4), py = b.g + 1.2, t = pickOf(A.roof, r);
    p('box', 0, b.y0, 0, b.w + 0.5, py - b.y0, b.d + 0.5, st, M.block);
    p('box', -b.w * 0.12, py, 0, b.w * 0.68, H, b.d * 0.72, shade(st, 1.04), M.block);
    for (const s of [-1, 1]) columns(p, span(b.w * 0.94, 6), s * b.d * 0.43, py, H, 0.62, st);
    for (const z of [-0.15, 0.15]) columns(p, [b.w * 0.47], z * b.d, py, H, 0.62, st);
    p('box', b.w * 0.23, py, 0, 0.12, H * 0.72, 1.5, A.door, M.plank);
    p('box', 0, py + H, 0, b.w + 0.3, 0.55, b.d + 0.3, st); p('box', 0, py + H + 0.1, 0, b.w + 0.36, 0.22, b.d + 0.36, A.trim);
    p('gable', 0, py + H + 0.5, 0, b.w + 0.7, 2.1, b.d + 0.8, t, M.tile);
    p('gable', 0, py + H + 0.5, 0, b.w + 0.76, 1.75, b.d - 0.2, st);
    for (let k = 0; k < 4; k++) p('box', b.w / 2 + 0.25 + k * 0.1, b.g, 0, 0.4, 1.2 - k * 0.3, b.d * 0.7, shade(st, 0.95));
  },
  horreum(p, b) {
    const { A, r } = b, c = 0xb07a5a;
    body(p, b, c, M.brick, { plinth: 0.5 });
    const n = Math.max(2, Math.round(b.w / 4.5));
    for (let i = 0; i < n; i++) {
      const x = b.w * ((i + 0.5) / n - 0.5);
      archway(p, x, b.g, b.d / 2 + 0.02, 2.0, 2.5, A.door); p('box', x, b.top - 0.9, b.d / 2 + 0.02, 0.9, 0.3, 0.1, DARK);
      p('box', x + b.w / n / 2 - 0.2, b.g, b.d / 2 + 0.1, 0.45, b.top - b.g, 0.3, A.stone, M.block);
    }
    gable(p, b.top, b.w, b.d, 2.1, pickOf(A.roof, r), M.tile, c, M.brick);
  },
  stoa(p, b) {
    const { A, r } = b, H = b.top - b.g;
    body(p, b, A.house[0], M.plaster, { stone: A.stone });
    p('box', 0, b.g + 0.4, b.d / 2, b.w * 0.94, H * 0.7, 0.1, 0x4a4440);
    columns(p, span(b.w * 0.94, Math.max(4, Math.round(b.w / 2.4))), b.d / 2 + 0.25, b.g + 0.35, H * 0.72, 0.46, A.stone);
    p('box', 0, b.g + 0.35 + H * 0.72, b.d / 2 + 0.2, b.w, 0.3, 0.6, A.stone);
    gable(p, b.top, b.w, b.d, 1.7, pickOf(A.roof, r), M.tile, A.house[0]);
  },
  punicTemple(p, b) { // twin pylons, cavetto cornice, open court
    const { A } = b, c = A.stone, H = b.top - b.g;
    body(p, b, c, M.block, { plinth: 0.8 });
    p('box', 0, b.top - 0.05, 0, b.w + 0.7, 0.35, b.d + 0.7, shade(c, 0.9)); p('box', 0, b.top - 0.4, 0, b.w + 0.2, 0.3, b.d + 0.2, A.trim);
    flatRoof(p, b, b.w, b.d, b.top + 0.3, c, M.block, 0.5);
    for (const s of [-1, 1]) { p('taper', s * 2.6, b.g, b.d / 2 - 0.4, 2.2, H + 3.2, 1.7, c, M.block); p('box', s * 2.6, b.top + 3.1, b.d / 2 - 0.4, 2.2, 0.35, 1.8, shade(c, 0.9)); }
    archway(p, 0, b.g, b.d / 2 + 0.03, 1.8, 3.0, A.door);
  },
  byzChurch(p, b) { // cross-in-square: banded brick, drum and dome, apses
    const { A } = b, H = b.top - b.g, s = Math.min(b.w, b.d);
    p('box', 0, b.y0, 0, b.w, b.top - b.y0, b.d, 0xc4a07e, M.band);
    for (const rot of [0, Math.PI / 2]) p('vault', 0, b.top - 0.05, 0, (rot ? b.d : b.w) + 0.3, 1.9, s * 0.46, A.roof[0], M.tile, rot);
    p('drum', 0, b.top + 0.8, 0, s * 0.52, 2.7, s * 0.52, 0xc4a07e, M.band); p('dome', 0, b.top + 3.3, 0, s * 0.56, 2.0, s * 0.56, A.lead, M.plain);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { p('cyl', sx * b.w * 0.35, b.top - 0.1, sz * b.d * 0.35, s * 0.24, 1.3, s * 0.24, 0xc4a07e, M.brick); p('dome', sx * b.w * 0.35, b.top + 1.1, sz * b.d * 0.35, s * 0.27, 1.0, s * 0.27, A.lead); }
    for (const x of [-0.3, 0, 0.3]) archway(p, x * b.w, b.g + (x ? H * 0.35 : 0), b.d / 2 + 0.03, x ? 0.8 : 1.5, x ? 1.8 : 2.6, x ? DARK : A.door);
    p('box', 0, b.top + 5.2, 0, 0.1, 1.1, 0.1, 0xd0a040); p('box', 0, b.top + 5.8, 0, 0.5, 0.1, 0.1, 0xd0a040);
  },
  mosque(p, b) { // single-domed mosque: lead dome on an arcaded cube, pencil minaret
    const { A } = b, s = Math.min(b.w, b.d), H = b.top - b.g, c = 0xe4dcc8;
    body(p, b, c, M.block);
    p('taper', 0, b.top - 0.05, 0, s * 0.95, 1.0, s * 0.95, c, M.block);
    p('cyl', 0, b.top + 0.8, 0, s * 0.8, 1.1, s * 0.8, c, M.block); p('dome', 0, b.top + 1.8, 0, s * 0.86, s * 0.36, s * 0.86, A.lead);
    p('cone', 0, b.top + 1.7 + s * 0.36, 0, 0.3, 1.2, 0.3, 0xd0a040);
    for (const x of span(b.w * 0.72, 3)) { archway(p, x, b.g, b.d / 2 + 0.03, b.w * 0.2, H * 0.68); p('dome', x, b.top - 0.1, b.d / 2 - 0.6, 2.2, 0.8, 1.6, A.lead); }
    const mx = b.w / 2 - 0.6, mz = -b.d / 2 + 0.6;
    p('drum', mx, b.g, mz, 1.5, H + 10, 1.5, c, M.block); p('cyl', mx, b.top + 7, mz, 2.2, 0.5, 2.2, c); p('cone', mx, b.top + 10, mz, 1.6, 3.4, 1.6, A.lead);
  },
};
export function gerAt(p, x, b, D, H, c, trim) {
  p('cyl', x, b.y0, 0, D, b.g + H - b.y0, D, c, M.plaster);
  for (const f of [0.3, 0.72]) p('cyl', x, b.g + H * f, 0, D + 0.08, 0.1, D + 0.08, shade(c, 0.62));
  p('cyl', x, b.g + H - 0.3, 0, D + 0.1, 0.3, D + 0.1, trim);
  p('cone', x, b.g + H - 0.05, 0, D + 0.5, D * 0.27, D + 0.5, shade(c, 0.96), M.plaster);
  p('cyl', x, b.g + H + D * 0.22, 0, D * 0.2, 0.3, D * 0.2, shade(c, 0.5));
  p('box', x, b.g, D / 2 - 0.05, 1.2, H * 0.82, 0.25, b.A.door, M.plank);
}
// a domed kiosk on four posts; y is its floor
export function chhatri(p, x, y, z, s, c, trim, h = 1.7) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) p('box', x + sx * s * 0.4, y, z + sz * s * 0.4, 0.2, h, 0.2, trim);
  p('box', x, y + h, z, s * 1.25, 0.14, s * 1.25, shade(c, 0.85)); p('onion', x, y + h + 0.1, z, s * 0.95, s * 0.75, s * 0.95, trim);
  p('cone', x, y + h + s * 0.8, z, 0.18, 0.7, 0.18, 0xd0a040);
}
// a straight stair of height h climbing back (-z) from its foot at z
export function stairs(p, x, y, z, w, h, run, c, side) {
  const n = 7;
  for (let k = 0; k < n; k++) p('box', x, y, z - run * (k + 0.5) / n, w, h * (k + 1) / n, run / n + 0.05, c);
  if (side) for (const s of [-1, 1]) for (let k = 0; k < n; k++) p('box', x + s * (w / 2 + 0.2), y, z - run * (k + 0.5) / n, 0.4, h * (k + 1) / n + 0.35, run / n + 0.05, side);
}
