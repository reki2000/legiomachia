// More house types per culture (see buildings.js for the builder contract), and the
// things people leave standing against their walls. Same rules: solid up to `top` over
// the whole footprint, only eaves, porches and clutter reach past it.
import { M } from './build-kit.js';
import {
  BUILD, DARK, archway, body, columns, door, flatRoof, gable, gerAt, pickOf, posts, shade, span, windows,
} from './buildings.js';

const CLOTH = [0xa8382a, 0xc8a050, 0x3a5a7a, 0xd8ccb0, 0x5a7a4a];
// a sloping cloth awning on two poles before the front wall
function awning(p, x, y, z, w, c) {
  p('box', x, y, z + 0.25, w, 0.07, 0.6, c, M.plank); p('box', x, y - 0.14, z + 0.53, w, 0.2, 0.05, shade(c, 0.85));
}
const jar = (p, x, y, z, s, c = 0xa86440) => p('onion', x, y, z, s, s * 1.25, s, c);

export const MORE = {
  // --- Mediterranean
  taberna(p, b) { // row of street shops: counters under awnings, low loft above
    const { A, r } = b, c = pickOf(A.house, r), H = b.top - b.g, n = Math.max(2, Math.round(b.w / 3.6));
    body(p, b, c, M.plaster, { plinth: 0.3 });
    p('box', 0, b.g + H * 0.62, 0, b.w + 0.06, 0.18, b.d + 0.06, A.trim);
    for (let i = 0; i < n; i++) {
      const x = b.w * ((i + 0.5) / n - 0.5), w = b.w / n * 0.62;
      p('box', x, b.g, b.d / 2, w, H * 0.5, 0.12, DARK); p('box', x - w * 0.18, b.g, b.d / 2 + 0.18, w * 0.6, 0.95, 0.4, A.stone, M.block);
      awning(p, x, b.g + H * 0.55, b.d / 2, w + 0.5, pickOf(CLOTH, r));
      p('box', x, b.g + H * 0.74, b.d / 2, 0.5, 0.55, 0.1, DARK);
    }
    gable(p, b.top, b.w, b.d, 1.5, pickOf(A.roof, r), M.tile, c);
  },
  peristyle(p, b) { // big town house: a colonnade along the front under a lower tiled roof
    const { A, r } = b, c = pickOf(A.house, r), t = pickOf(A.roof, r), H = b.top - b.g, n = Math.max(4, Math.round(b.w / 2));
    body(p, b, c, M.plaster, { stone: shade(A.stone, 0.85) });
    p('box', 0, b.g + 0.4, b.d / 2, b.w * 0.94, H * 0.6, 0.1, shade(A.trim, 0.75), M.plaster);
    columns(p, span(b.w * 0.94, n), b.d / 2 + 0.28, b.g + 0.35, H * 0.62, 0.34, A.stone);
    p('gable', 0, b.g + H * 0.64 + 0.3, b.d / 2 + 0.05, b.w + 0.4, 0.55, 1.6, t, M.tile);
    p('pyr', -b.w * 0.27, b.top - 0.1, 0, b.w * 0.52, 1.9, b.d + 0.8, t, M.tile); p('hip', b.w * 0.2, b.top - 0.1, 0, b.w * 0.66, 1.5, b.d + 0.8, shade(t, 0.94), M.tile);
    door(p, b, 0, 1.4, 2.2);
  },
  granary(p, b) { // buttressed store on a raised vented floor
    const { A, r } = b, c = A.wall[1];
    body(p, b, c, M.block, { plinth: 0.9 });
    for (const s of [-1, 1]) for (const x of span(b.w - 0.6, Math.max(4, Math.round(b.w / 2.4)))) { p('taper', x, b.y0, s * (b.d / 2 + 0.1), 0.65, b.top - b.y0 - 0.5, 0.7, A.stone, M.block); p('box', x + 0.9, b.g + 0.25, s * (b.d / 2 + 0.12), 0.7, 0.3, 0.1, DARK); }
    gable(p, b.top, b.w, b.d, 2.3, pickOf(A.roof, r), M.tile, c, M.block);
    p('box', 0, b.g, b.d / 2 + 0.35, 2.8, 0.9, 0.6, A.timber, M.plank); door(p, { ...b, g: b.g + 0.9 }, 0, 1.9, 2.2);
  },
  pyrgos(p, b) { // Greek tower house: a square farm tower at one end of low rooms
    const { A, r } = b, c = pickOf(A.house, r), t = pickOf(A.roof, r), s = Math.min(b.d, b.w * 0.42), x = -b.w / 2 + s / 2;
    body(p, b, c, M.plaster, { stone: shade(A.stone, 0.8) });
    p('box', x, b.y0, 0, s + 0.12, b.top + 3.4 - b.y0, b.d + 0.12, A.wall[0], M.block);
    p('pyr', x, b.top + 3.3, 0, s + 0.9, 1.3, b.d + 0.9, t, M.tile); p('box', x, b.top + 1.9, b.d / 2 + 0.06, 0.6, 0.8, 0.1, DARK); p('box', x, b.g + 1.9, b.d / 2 + 0.06, 0.5, 0.6, 0.1, DARK);
    p('gable', s / 2 + 0.1, b.top - 0.12, 0, b.w - s + 0.8, 1.4, b.d + 0.9, t, M.tile); p('gable', s / 2 + 0.1, b.top - 0.12, 0, b.w - s + 0.86, 1.2, b.d + 0.2, c);
    door(p, b, b.w * 0.18); for (const k of [0.05, 0.36]) p('box', k * b.w, b.g + 1.9, b.d / 2, 0.45, 0.5, 0.1, DARK);
  },
  punicBlock(p, b) { // stepped city block: rooms piled up to the rear, stairs between terraces
    const { A, r } = b, c = pickOf(A.house, r);
    body(p, b, c, M.plaster);
    flatRoof(p, b, b.w, b.d, b.top, c, M.plaster, 0.45);
    p('box', b.w * 0.22, b.top - 0.02, -b.d * 0.12, b.w * 0.55, 2.3, b.d * 0.72, shade(c, 1.03), M.plaster);
    p('box', b.w * 0.32, b.top + 2.2, -b.d * 0.2, b.w * 0.33, 2.0, b.d * 0.5, shade(c, 0.95), M.plaster);
    for (let k = 0; k < 5; k++) p('box', -b.w * 0.08 - k * 0.4, b.top, -b.d * 0.3, 0.42, 2.2 - k * 0.42, 0.9, c, M.plaster);
    for (const [x, y, z] of [[0.1, 0.9, 0.24], [0.32, 0.9, 0.24], [0.32, 3.0, 0.05]]) p('box', x * b.w, b.top + y, z * b.d, 0.5, 0.75, 0.1, DARK);
    door(p, b, -b.w * 0.22, 1.2, 2.2); windows(p, b, b.top - 1.5, 4, 0.4, 0.65);
    p('box', 0, b.top - 0.2, 0, b.w + 0.08, 0.16, b.d + 0.08, A.trim);
  },
  souk(p, b) { // market row: arched stalls, striped awnings, goods on the step
    const { A, r } = b, c = pickOf(A.house, r), H = b.top - b.g, n = Math.max(3, Math.round(b.w / 2.9));
    body(p, b, c, M.plaster, { plinth: 0.2 });
    flatRoof(p, b, b.w, b.d, b.top, c, M.plaster, 0.5);
    for (let i = 0; i < n; i++) {
      const x = b.w * ((i + 0.5) / n - 0.5);
      archway(p, x, b.g, b.d / 2 + 0.02, 1.7, Math.min(2.5, H * 0.6));
      const a = pickOf(CLOTH, r); awning(p, x, b.g + H * 0.64, b.d / 2, 2.1, a); p('box', x, b.g + H * 0.64 + 0.03, b.d / 2 + 0.25, 0.7, 0.07, 0.62, 0xe4dac0);
      if (r() < 0.7) jar(p, x - 0.6, b.g, b.d / 2 + 0.35, 0.5); else p('box', x + 0.5, b.g, b.d / 2 + 0.35, 0.7, 0.45, 0.45, pickOf([0xb87a3a, 0x8a3a24, 0xc8b060], r), M.thatch);
    }
    if (r() < 0.5) for (const x of [-0.25, 0.25]) p('dome', x * b.w, b.top + 0.05, 0, b.d * 0.5, b.d * 0.2, b.d * 0.5, shade(c, 1.04), M.plaster);
  },
  loggia(p, b) { // brick house with an arcaded upper gallery
    const { A, r } = b, c = pickOf(A.house, r), H = b.top - b.g, j = b.g + H * 0.5, n = Math.max(4, Math.round(b.w / 1.8));
    body(p, b, A.stone, M.band); p('box', 0, j, 0, b.w + 0.1, b.top - j, b.d + 0.1, c, M.plaster);
    p('box', 0, j - 0.1, 0, b.w + 0.3, 0.22, b.d + 0.4, A.stone);
    for (const x of span(b.w * 0.84, n)) archway(p, x, j + 0.25, b.d / 2 + 0.06, 1.0, H * 0.38);
    archway(p, 0, b.g, b.d / 2 + 0.03, 1.5, 2.3, A.door); for (const x of [-0.32, 0.32]) archway(p, x * b.w, b.g + 0.9, b.d / 2 + 0.03, 0.7, 1.2);
    p('hip', 0, b.top - 0.1, 0, b.w + 1.1, 1.6, b.d + 1.1, pickOf(A.roof, r), M.tile);
  },
  domedHouse(p, b) { // thick-walled house or bath roofed with small domes
    const { A, r } = b, c = pickOf(A.house, r), n = b.w > b.d * 1.5 ? 3 : 2, s = Math.min(b.w / n, b.d) * 0.86;
    body(p, b, c, A.gate === 'golden' ? M.band : M.block);
    p('box', 0, b.top - 0.02, 0, b.w + 0.3, 0.25, b.d + 0.3, A.stone);
    for (let i = 0; i < n; i++) {
      const x = b.w * ((i + 0.5) / n - 0.5);
      p('cyl', x, b.top + 0.2, 0, s, 0.5, s, c, M.block); p('dome', x, b.top + 0.65, 0, s * 1.05, s * 0.42, s * 1.05, i % 2 ? A.roof[0] : A.lead, i % 2 ? M.tile : M.plain);
      archway(p, x, b.g + 1.0, b.d / 2 + 0.03, 0.7, 1.4);
    }
    door(p, b, b.w * (n === 2 ? 0 : 0.17), 1.2, 2.0);
    p('box', b.w * 0.45, b.top, -b.d * 0.35, 0.7, 1.8, 0.7, A.stone, M.brick);
  },

  // --- East Asia
  itaya(p, b) { // poor man's board house: plank walls, stone-weighted shingles, lean-to
    const { A, r } = b, H = b.top - b.g, wood = pickOf([0x6e5a42, 0x7c6850, 0x5e4e3c], r);
    body(p, b, wood, M.plank, { plinth: 0.2 });
    posts(p, span(b.w - 0.1, 5), b.d / 2 + 0.02, b.g, H, 0.17, A.timber);
    p('box', b.w * 0.2, b.g, b.d / 2 + 0.05, 1.5, 1.9, 0.08, DARK); p('box', -b.w * 0.22, b.g + 1.0, b.d / 2 + 0.05, 1.8, 0.7, 0.08, 0xe6dfcc);
    gable(p, b.top, b.w, b.d, 1.25, shade(wood, 1.15), M.plank, wood, M.plank, 0.65);
    for (const s of [-1, 1]) for (const x of span(b.w * 0.9, 6)) p('box', x, b.top + 0.36, s * b.d * 0.33, 0.36, 0.24, 0.32, 0x8a867c);
    p('gable', -b.w * 0.34, b.g, b.d / 2 + 0.28, 1.5, 0.95, 0.55, 0x8a6a40, M.log); // firewood
  },
  buke(p, b) { // samurai residence: white walls over dark boards, hipped shingle roof, porch gable
    const { A, r } = b, H = b.top - b.g, t = r() < 0.5 ? 0x6a5a48 : pickOf(A.roof, r), s = t === 0x6a5a48 ? M.thatch : M.tile;
    p('box', 0, b.y0, 0, b.w, b.g + 0.55 - b.y0, b.d, A.stone, M.rubble);
    p('box', 0, b.g + 0.5, 0, b.w - 0.4, H - 0.5, b.d - 0.4, 0xeae4d6, M.plaster);
    p('box', 0, b.g + 0.5, 0, b.w - 0.32, H * 0.36, b.d - 0.32, A.timber, M.plank);
    posts(p, span(b.w - 0.4, 6), b.d / 2 - 0.16, b.g + 0.5, H - 0.5, 0.18, A.timber);
    for (const x of [-0.38, -0.22, 0.26, 0.4]) p('box', x * b.w, b.g + 0.6, b.d / 2 - 0.13, b.w * 0.13, H * 0.5, 0.08, 0xf2ecdc);
    p('irimoya', 0, b.top - 0.2, 0, b.w + 1.9, 2.9, b.d + 1.9, t, s); p('box', 0, b.top + 2.6, 0, (b.w + 1.9) * 0.66, 0.34, 0.45, shade(A.roof[0], 0.85));
    p('box', 0, b.g, b.d / 2 + 0.05, 2.4, 0.5, 0.8, shade(A.timber, 1.6), M.plank); p('box', 0, b.g + 0.5, b.d / 2 - 0.1, 1.8, 2, 0.1, DARK);
    p('gable', 0, b.g + H * 0.66, b.d / 2 + 0.1, 1.9, 1.05, 3.4, t, s, Math.PI / 2); p('gable', 0, b.g + H * 0.66, b.d / 2 + 0.1, 1.95, 0.8, 2.7, 0xeae4d6, M.plaster, Math.PI / 2);
  },
  kuraSmall(p, b) { BUILD.kura(p, b); },
  teaHouse(p, b) { // two-storey tea house: railed gallery all round, lanterns, sweeping roof
    const { A, r } = b, t = pickOf(A.roof, r), H = b.top - b.g, j = b.g + H * 0.5;
    p('box', 0, b.y0, 0, b.w + 0.2, b.g + 0.5 - b.y0, b.d + 0.2, A.stone, M.block);
    p('box', 0, b.g + 0.45, 0, b.w - 0.7, H - 0.45, b.d - 0.7, pickOf(A.house, r), M.plaster);
    for (const s of [-1, 1]) posts(p, span(b.w - 0.2, 5), s * (b.d / 2 - 0.1), b.g + 0.45, H - 0.45, 0.24, A.timber, 'cyl');
    p('box', 0, j, 0, b.w + 0.4, 0.18, b.d + 0.4, A.timber, M.plank);
    for (const s of [-1, 1]) for (const y of [0.45, 0.8]) p('box', 0, j + y, s * (b.d / 2 + 0.12), b.w + 0.3, 0.08, 0.08, A.trim);
    p('box', 0, b.g + 0.6, b.d / 2 - 0.33, b.w * 0.76, H * 0.36, 0.08, shade(A.timber, 1.25), M.plank); p('box', 0, j + 0.3, b.d / 2 - 0.33, b.w * 0.76, H * 0.34, 0.08, 0xe8dcb8);
    p('irimoya', 0, b.top - 0.15, 0, b.w + 2, 3.0, b.d + 2, t, M.tile); p('box', 0, b.top + 2.7, 0, (b.w + 2) * 0.66, 0.32, 0.34, shade(t, 0.8));
    for (const x of [-0.42, -0.14, 0.14, 0.42]) p('onion', x * b.w, j - 0.75, b.d / 2 + 0.3, 0.4, 0.55, 0.4, 0xc83a24);
  },
  horseHead(p, b) { // southern house: white walls, stepped fire gables standing above the roof
    const { A, r } = b, t = shade(pickOf(A.roof, r), 0.85), H = b.top - b.g;
    body(p, b, 0xe9e5da, M.plaster, { plinth: 0.5 });
    gable(p, b.top, b.w - 0.3, b.d, 1.9, t, M.tile, undefined, undefined, 0.2);
    for (const s of [-1, 1]) for (const [w, h] of [[1.06, 0.55], [0.68, 1.35], [0.32, 2.15]]) {
      p('box', s * (b.w / 2 - 0.05), b.top - 0.1, 0, 0.34, h + 0.1, b.d * w, 0xe9e5da, M.plaster); p('gable', s * (b.w / 2 - 0.05), b.top + h - 0.02, 0, b.d * w + 0.3, 0.28, 0.75, t, M.tile, Math.PI / 2);
    }
    door(p, b, 0, 1.4, 2.2); p('box', 0, b.g + 2.5, b.d / 2 + 0.08, 2.3, 0.35, 0.2, A.stone, M.block); p('gable', 0, b.g + 2.85, b.d / 2 + 0.2, 2.8, 0.4, 0.9, t, M.tile);
    windows(p, b, b.g + H * 0.66, 4, 0.5, 0.5);
  },
  hanTower(p, b) { // Han tower house: storeys stacked with deep eaves on brackets
    const { A, r } = b, t = pickOf(A.roof, r), c = pickOf(A.house, r), H = b.top - b.g;
    body(p, b, c, M.earth, { plinth: 0.5 });
    p('skirt', 0, b.top - 0.15, 0, b.w + 1.7, 0.7, b.d + 1.7, t, M.tile);
    let y = b.top, w = b.w * 0.66, d = b.d * 0.74;
    for (let k = 0; k < 2; k++) {
      p('box', 0, y, 0, w, 2.4, d, shade(c, 1.04), M.plaster);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) p('box', sx * w / 2, y, sz * d / 2, 0.24, 2.4, 0.24, A.timber);
      p('box', 0, y + 1.0, d / 2 + 0.02, w * 0.6, 0.8, 0.1, A.trim, M.plank); p('box', 0, y + 2.15, 0, w + 0.7, 0.22, d + 0.7, A.timber);
      p(k ? 'hip' : 'skirt', 0, y + 2.35, 0, w + 1.5, k ? 1.5 : 0.6, d + 1.5, t, M.tile); y += 2.75; w *= 0.78; d *= 0.8;
    }
    posts(p, span(b.w - 0.3, 4), b.d / 2 + 0.05, b.g + 0.45, H - 0.45, 0.24, A.timber); door(p, b, 0, 1.5, 2.1);
  },
  rammedHouse(p, b) { // peasant house: tamped-earth walls, straw roof, millet jars
    const { A, r } = b, c = pickOf(A.wall, r);
    body(p, b, c, M.earth, { plinth: 0.2 });
    door(p, b, b.w * 0.15, 1.1, 1.9); windows(p, b, b.g + 1.6, 2, 0.6, 0.5, DARK);
    gable(p, b.top - 0.1, b.w, b.d, 2.3, pickOf([0x9a8452, 0x8c7848, 0xa89260], r), M.thatch, c, M.earth, 0.7);
    for (const x of [-0.42, -0.35]) jar(p, x * b.w, b.g, b.d / 2 + 0.32, 0.55, 0x7a5a40);
  },
  neowa(p, b) { // Korean shingle house: split-board roof held by poles and stones, log-crib walls
    const { A, r } = b, wood = pickOf([0x7a6c5a, 0x6e604e], r);
    body(p, b, shade(pickOf(A.house, r), 0.8), M.log, { plinth: 0.45 });
    door(p, b, -b.w * 0.18, 1.2, 1.9); p('box', b.w * 0.2, b.g + 0.8, b.d / 2 + 0.03, 1.4, 1.2, 0.1, 0xeadfc4);
    p('hip', 0, b.top - 0.3, 0, b.w + 1.6, 2.3, b.d + 1.6, wood, M.plank);
    for (const s of [-1, 1]) { p('box', 0, b.top + 0.55, s * (b.d * 0.36), b.w * 0.86, 0.12, 0.12, A.timber); for (const x of span(b.w * 0.7, 4)) p('box', x, b.top + 0.62, s * b.d * 0.36, 0.36, 0.24, 0.34, 0x8a867c); }
    p('box', -b.w / 2 - 0.2, b.g, 0, 0.4, b.top - b.g + 0.6, 0.4, 0x8a7458, M.log); // hollow-log flue
  },
  nugak(p, b) { // raised pavilion: railed open floor over a closed store
    const { A, r } = b, t = pickOf(A.roof, r), H = b.top - b.g, j = b.g + H * 0.46;
    p('box', 0, b.y0, 0, b.w, b.g + 0.4 - b.y0, b.d, A.stone, M.block); p('box', 0, b.g + 0.35, 0, b.w - 1, j - b.g - 0.35, b.d - 1, pickOf(A.wall, r), M.rubble);
    p('box', 0, j - 0.05, 0, b.w + 0.3, 0.22, b.d + 0.3, shade(A.timber, 1.3), M.plank);
    p('box', 0, j, 0, b.w - 2.4, b.top - j, b.d - 2, 0xe8e0cc, M.plaster);
    for (const s of [-1, 1]) { posts(p, span(b.w - 0.4, 5), s * (b.d / 2 - 0.2), b.g + 0.4, H - 0.4, 0.28, 0x8a3a28, 'cyl'); p('box', 0, j + 0.6, s * (b.d / 2 + 0.05), b.w + 0.1, 0.12, 0.1, A.trim); p('box', 0, b.top - 0.4, s * (b.d / 2 - 0.2), b.w, 0.35, 0.25, A.trim); }
    for (const s of [-1, 1]) p('box', s * (b.w / 2 + 0.05), j + 0.6, 0, 0.1, 0.12, b.d + 0.1, A.trim);
    p('irimoya', 0, b.top - 0.2, 0, b.w + 2.4, 2.9, b.d + 2.4, t, M.tile); p('box', 0, b.top + 2.55, 0, (b.w + 2.4) * 0.66, 0.36, 0.4, 0xd8d2c2);
  },

  // --- northern Europe
  pithouse(p, b) { // sunken-floored workshop: hardly more than a thatch on the ground
    const { A, r } = b, th = pickOf(A.roof, r), H = b.top - b.g;
    p('box', 0, b.y0, 0, b.w - 0.2, b.g + 0.6 - b.y0, b.d - 0.2, 0x6a5a3c, M.earth);
    p('gable', 0, b.g + 0.3, 0, b.w + 0.3, H + 1.6, b.d + 0.9, th, M.thatch); p('gable', 0, b.g + 0.3, 0, b.w + 0.4, H + 1.0, b.d - 0.3, shade(pickOf(A.house, r), 0.8), M.log);
    p('box', b.w / 2 + 0.12, b.g, 0, 0.2, 1.9, 1.1, DARK);
    for (const s of [-1, 1]) p('box', s * (b.w / 2 + 0.22), b.g, 0, 0.2, H + 2.4, 0.2, A.timber);
    p('box', 0, b.top + 1.65, 0, b.w * 0.9, 0.3, 0.6, shade(th, 0.65), M.thatch);
  },
  logHouse(p, b) { // notched-log house, turf roof held by birch poles
    const { A, r } = b, c = pickOf([0x7a5c3c, 0x6c5034, 0x8a6a46], r);
    body(p, b, c, M.log, { plinth: 0.35 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) p('box', sx * (b.w / 2 - 0.15), b.g + 0.3, sz * (b.d / 2 - 0.15), 0.55, b.top - b.g - 0.4, 0.55, shade(c, 0.85), M.log);
    door(p, b, -b.w * 0.15, 1.2, 1.9); windows(p, b, b.g + 1.6, 3, 0.4, 0.35);
    gable(p, b.top, b.w, b.d, 1.9, pickOf([0x6a7a3c, 0x74843f, 0x5e6e38], r), M.earth, c, M.log, 0.6);
    for (const s of [-1, 1]) for (const x of [-1, 1]) p('gable', x * (b.w / 2 + 0.55), b.top - 0.1, 0, 0.14, 2.15, b.d + 1.35, A.timber);
    p('box', b.w * 0.2, b.top + 1.2, 0, 0.8, 1.6, 0.8, 0x7c766a, M.rubble);
  },
  towerHouse(p, b) { // fortified town tower beside a stone hall
    const { A, r } = b, c = pickOf(A.wall, r), s = Math.min(b.d, b.w * 0.5), x = b.w / 2 - s / 2, up = 4 + r() * 2.5, T = b.top + up;
    body(p, b, c, M.block);
    p('gable', -s / 2, b.top - 0.12, 0, b.w - s + 0.6, 2.7, b.d + 0.6, 0x9a4e36, M.tile); p('gable', -s / 2, b.top - 0.12, 0, b.w - s + 0.66, 2.3, b.d + 0.1, c, M.block);
    p('box', x, b.y0, 0, s + 0.14, T - b.y0, b.d + 0.14, shade(c, 1.05), M.block); p('box', x, T - 0.3, 0, s + 0.7, 0.35, b.d + 0.7, A.stone, M.block);
    for (const sz of [-1, 1]) for (const k of [-1, 0, 1]) p('box', x + k * s * 0.42, T, sz * (b.d / 2 + 0.15), s * 0.26, 0.95, 0.35, c, M.block);
    for (const sx of [-1, 1]) for (const k of [-0.5, 0.5]) p('box', x + sx * (s / 2 + 0.15), T, k * b.d * 0.4, 0.35, 0.95, b.d * 0.2, c, M.block);
    for (const y of [b.g + 2.6, b.top + up * 0.45]) archway(p, x, y, b.d / 2 + 0.08, 0.6, 1.2);
    door(p, b, -b.w * 0.2, 1.3, 2.1); archway(p, -b.w * 0.38, b.g + 1.5, b.d / 2 + 0.03, 0.6, 1.1);
  },
  forge(p, b) { // smithy: open working front with a glowing hearth, great chimney, lean-to roof
    const { A, r } = b, H = b.top - b.g, c = pickOf([0xc8bc9c, 0xb0a488], r);
    body(p, b, c, M.rubble, { plinth: 0.4 });
    p('box', -b.w * 0.14, b.g, b.d / 2, b.w * 0.56, H * 0.62, 0.12, 0x1c1613); p('box', -b.w * 0.26, b.g, b.d / 2 + 0.03, 1.3, 1.0, 0.14, A.stone, M.block); p('box', -b.w * 0.26, b.g + 0.95, b.d / 2 + 0.05, 0.9, 0.3, 0.14, 0xe8722a);
    p('box', -b.w * 0.02, b.g, b.d / 2 + 0.35, 0.35, 0.6, 0.35, A.timber); p('box', -b.w * 0.02, b.g + 0.6, b.d / 2 + 0.35, 0.8, 0.22, 0.28, 0x3a3c40); // anvil
    p('gable', -b.w * 0.14, b.g + H * 0.64, b.d / 2 + 0.05, b.w * 0.64, 0.55, 1.7, A.timber, M.plank);
    gable(p, b.top, b.w, b.d, 2.6, A.slate, M.tile, c, M.rubble, 0.45);
    p('taper', -b.w * 0.36, b.top - 0.2, -b.d * 0.12, 1.7, 4.4, 1.5, A.stone, M.block); door(p, b, b.w * 0.34, 1.2, 2.0);
  },
  guildHouse(p, b) { // merchants' hall: stepped brick gable to the street, rows of windows
    const { A, r } = b, c = pickOf([0x9a5642, 0x8c4c3a, 0xa86450], r), H = b.top - b.g, n = 5;
    body(p, b, c, M.brick, { plinth: 0.5 });
    p('gable', 0, b.top - 0.1, 0, b.d - 0.4, 4.6, b.w + 0.3, A.slate, M.tile, Math.PI / 2);
    for (const s of [-1, 1]) for (let k = 0; k < n; k++) { const w = (b.w + 0.2) * (1 - k / n * 0.92); p('box', 0, b.top - 0.1 + k * 1.0, s * (b.d / 2 - 0.08), w, 1.05, 0.4, c, M.brick); p('box', 0, b.top + 0.88 + k * 1.0, s * (b.d / 2 - 0.08), w + 0.12, 0.12, 0.5, A.stone); }
    for (const [y, m] of [[b.g + H * 0.56, 5], [b.top + 0.3, 4], [b.top + 1.8, 2]]) for (const x of span(b.w * 0.17 * (m - 1), m)) { p('box', x, y, b.d / 2 + (y > b.top ? 0.13 : 0.02), 0.75, 1.0, 0.1, 0x5a6a78); p('box', x, y + 1.0, b.d / 2 + (y > b.top ? 0.13 : 0.02), 0.95, 0.16, 0.14, A.stone); }
    archway(p, 0, b.g, b.d / 2 + 0.03, 1.8, 2.5, A.door); for (const x of [-0.3, 0.3]) p('box', x * b.w, b.g + 0.8, b.d / 2 + 0.02, 1.5, 1.2, 0.1, DARK);
  },
  inn(p, b) { // long timbered inn: coach arch, dormers, hanging sign
    const { A, r } = b, c = pickOf(A.house, r), H = b.top - b.g, j = b.g + H * 0.5, t = pickOf(A.roof, r), n = Math.max(7, Math.round(b.w / 1.2));
    p('box', 0, b.y0, 0, b.w - 0.2, j - b.y0, b.d - 0.3, A.stone, M.rubble); p('box', 0, j, 0, b.w + 0.1, b.top - j, b.d + 0.3, c, M.plaster);
    p('box', 0, j - 0.1, 0, b.w + 0.25, 0.22, b.d + 0.45, A.timber);
    for (const s of [-1, 1]) { posts(p, span(b.w, n), s * (b.d / 2 + 0.15), j, b.top - j, 0.15, A.timber); p('box', 0, j + (b.top - j) * 0.42, s * (b.d / 2 + 0.15), b.w, 0.13, 0.1, A.timber); }
    archway(p, b.w * 0.28, b.g, b.d / 2 - 0.1, 2.3, 2.3); door(p, { ...b, d: b.d - 0.3 }, -b.w * 0.12, 1.2, 1.9);
    gable(p, b.top, b.w, b.d + 0.3, 3.4, t, M.tile, c, M.plaster, 0.4);
    for (const x of [-0.28, 0, 0.28]) { p('box', x * b.w, b.top + 0.3, b.d * 0.32, 1.2, 1.2, 1.3, c, M.plaster); p('gable', x * b.w, b.top + 1.45, b.d * 0.3, 1.8, 0.8, 1.7, t, M.tile, Math.PI / 2); p('box', x * b.w, b.top + 0.55, b.d * 0.32 + 0.66, 0.65, 0.7, 0.08, 0x6a7a80); }
    p('box', -b.w * 0.24, b.g + H * 0.46, b.d / 2 + 0.4, 0.08, 0.08, 0.8, A.timber); p('box', -b.w * 0.24, b.g + H * 0.46 - 0.75, b.d / 2 + 0.5, 0.07, 0.7, 0.6, pickOf(CLOTH, r));
    p('box', -b.w * 0.42, b.top + 0.6, 0, 1.0, 4.2, 1.0, 0x9a5a44, M.brick);
  },

  // --- steppe
  gerPair(p, b) { // two family tents side by side
    const { A, r } = b, D = Math.min(b.w * 0.52, b.d - 0.1), H = Math.min(2.2, (b.top - b.g) * 0.5);
    for (const s of [-1, 1]) gerAt(p, s * (b.w / 2 - D / 2), b, D, H, pickOf(A.house, r), s > 0 ? A.trim : 0xa04a2a);
    p('box', 0, b.g, b.d / 2 - 0.3, 0.9, 0.7, 0.5, 0x7a5a38, M.plank);
  },
  maikhan(p, b) { // ridge-pole campaign tent with painted hems and guy pegs
    const { A, r } = b, c = pickOf([0xe8e0cc, 0xd8d8d4, 0xc8b890], r), H = b.top - b.g, t = pickOf([0x2a5a8a, 0xa04a2a, 0x3a6a4a], r);
    p('box', 0, b.y0, 0, b.w - 0.6, b.g + 0.9 - b.y0, b.d - 0.4, c, M.plaster); p('gable', 0, b.g + 0.85, 0, b.w - 0.3, H * 0.9, b.d + 0.4, c, M.plaster);
    p('box', 0, b.g + 0.75, 0, b.w - 0.5, 0.25, b.d - 0.3, t); p('gable', b.w / 2 - 0.13, b.g + 0.85, 0, 0.05, H * 0.62, b.d * 0.35, DARK);
    for (const s of [-1, 1]) { p('gable', s * (b.w / 2 - 0.2), b.g + 0.85, 0, 0.3, H * 0.94, b.d + 0.6, t); p('box', s * (b.w / 2 - 0.1), b.g, 0, 0.14, H + 1.3, 0.14, A.timber); for (const x of span(b.w, 5)) p('box', x, b.g, s * (b.d / 2 + 0.4), 0.1, 0.4, 0.1, A.timber); }
  },

  // --- South Asia, Mesoamerica
  bangla(p, b) { // curved-eaved Bengal cottage grown into a brick house
    const { A, r } = b, c = pickOf(A.house, r), H = b.top - b.g;
    body(p, b, c, M.brick, { plinth: 0.7 });
    for (const x of [-0.3, 0, 0.3]) archway(p, x * b.w, b.g + 0.5, b.d / 2 + 0.03, 1.3, H * 0.6, x ? DARK : A.door);
    posts(p, span(b.w * 0.98, 5), b.d / 2 + 0.06, b.g + 0.6, H - 0.6, 0.3, A.trim);
    p('box', 0, b.top - 0.4, 0, b.w + 0.2, 0.3, b.d + 0.2, A.trim);
    p('vault', 0, b.top - 0.1, 0, b.w + 0.8, 2.2, b.d + 0.8, r() < 0.5 ? pickOf(A.thatch, r) : c, M.thatch);
    for (const x of [-0.25, 0, 0.25]) p('cone', x * b.w, b.top + 2.05, 0, 0.3, 0.8, 0.3, A.trim);
  },
  calpulli(p, b) { // clan compound: two rooms and a walled patio between them
    const { A, r } = b, c = pickOf(A.house, r), H = b.top - b.g, w = b.w * 0.36;
    p('taper', 0, b.y0, 0, b.w + 0.7, b.g + 0.5 - b.y0, b.d + 0.7, A.stone, M.rubble);
    p('box', 0, b.g + 0.45, 0, b.w * 0.36, H * 0.62, b.d - 0.3, shade(c, 0.94), M.plaster);
    p('box', 0, b.g + 0.45 + H * 0.62, 0, b.w * 0.3, 0.12, b.d * 0.7, 0x8a7a60, M.earth); jar(p, 0, b.g + 0.5 + H * 0.62, 0, 1.0, 0x8a4a30);
    for (const s of [-1, 1]) {
      const x = s * (b.w / 2 - w / 2);
      p('box', x, b.g + 0.45, 0, w, H - 0.45, b.d, c, M.plaster); p('box', x, b.top - 0.6, 0, w + 0.08, 0.3, b.d + 0.08, A.trim);
      p('box', x, b.top - 0.05, 0, w + 0.2, 0.2, b.d + 0.2, shade(c, 0.9)); p('box', x, b.g + 0.5, b.d / 2 + 0.02, 1.0, H * 0.5, 0.1, DARK);
    }
    p('thatch', b.w / 2 - w / 2, b.top + 0.1, 0, w + 0.9, 2.2, b.d + 0.9, pickOf(A.thatch, r), M.thatch);
    archway(p, 0, b.g + 0.4, b.d / 2 - 0.12, 1.2, 1.9);
  },
  temazcal(p, b) { // house with a domed sweat bath and a clay maize bin
    const { A, r } = b, c = pickOf(A.house, r), s = Math.min(b.d * 0.8, b.w * 0.34), w = b.w - s - 0.2, x = -b.w / 2 + w / 2, H = b.top - b.g;
    p('box', 0, b.y0, 0, b.w, b.g + 0.4 - b.y0, b.d, A.stone, M.rubble);
    p('box', x, b.g + 0.35, 0, w, H - 0.35, b.d, c, M.plaster); p('thatch', x, b.top - 0.5, 0, w + 1.1, 3.0, b.d + 1.1, pickOf(A.thatch, r), M.thatch);
    p('box', x, b.g + 0.4, b.d / 2 + 0.02, 1.1, H * 0.52, 0.1, DARK); p('box', x, b.g + 0.5, 0, w + 0.06, 0.6, b.d + 0.06, A.trim);
    p('cyl', b.w / 2 - s / 2, b.g + 0.3, b.d * 0.12, s, 1.0, s, c, M.plaster); p('dome', b.w / 2 - s / 2, b.g + 1.25, b.d * 0.12, s * 1.04, s * 0.5, s * 1.04, c, M.plaster); p('box', b.w / 2 - s / 2, b.g + 0.35, b.d * 0.12 + s / 2, 0.7, 0.8, 0.12, DARK);
    p('onion', b.w / 2 - s / 2, b.g + 0.3, -b.d / 2 + 0.7, 1.3, H * 0.8, 1.3, 0xb8946a, M.earth); p('cone', b.w / 2 - s / 2, b.g + 0.2 + H * 0.8, -b.d / 2 + 0.7, 1.5, 0.8, 1.5, pickOf(A.thatch, r), M.thatch);
  },
};

// Things against a house wall: up to two of them, front or back, never in the doorway's middle.
const YARD = {
  barrels: (p, x, z, g) => { p('cyl', x, g, z, 0.55, 0.8, 0.55, 0x6e4a2c, M.plank); p('cyl', x + 0.62, g, z, 0.5, 0.72, 0.5, 0x7a5434, M.plank); },
  crates: (p, x, z, g) => { p('box', x, g, z, 0.75, 0.6, 0.5, 0x8a6840, M.plank); p('box', x + 0.1, g + 0.6, z, 0.5, 0.42, 0.42, 0x765634, M.plank); },
  wood: (p, x, z, g) => p('gable', x, g, z, 1.6, 0.9, 0.55, 0x8a6a40, M.log),
  jars: (p, x, z, g) => { jar(p, x, g, z, 0.6); jar(p, x + 0.6, g, z, 0.45, 0x8a5236); jar(p, x - 0.5, g, z, 0.4, 0xb87a50); },
  hay: (p, x, z, g) => p('dome', x, g, z, 1.3, 1.1, 0.7, 0xb8a058, M.thatch),
  bench: (p, x, z, g) => { p('box', x, g + 0.4, z, 1.5, 0.09, 0.4, 0x7a5a38, M.plank); for (const s of [-0.6, 0.6]) p('box', x + s, g, z, 0.1, 0.4, 0.34, 0x5a4028); },
  trough: (p, x, z, g) => { p('box', x, g, z, 1.7, 0.5, 0.5, 0x8c867a, M.block); p('box', x, g + 0.46, z, 1.5, 0.06, 0.34, 0x4a7a86); },
  racks: (p, x, z, g) => { for (const s of [-0.8, 0.8]) p('box', x + s, g, z, 0.08, 1.6, 0.08, 0x5a4028); p('box', x, g + 1.5, z, 1.7, 0.06, 0.06, 0x5a4028); p('box', x - 0.35, g + 0.75, z, 0.55, 0.75, 0.04, 0xd8ccb0); p('box', x + 0.35, g + 0.6, z, 0.6, 0.9, 0.04, 0x8a4a3a); },
};
const YARD_OF = { japan: ['wood', 'crates', 'racks', 'barrels'], dry: ['jars', 'jars', 'bench', 'crates'], north: ['barrels', 'wood', 'hay', 'trough', 'bench'], asia: ['jars', 'crates', 'wood', 'racks'], steppe: ['hay', 'crates', 'racks'] };
export function yardThings(p, b) {
  const { A, r } = b, g = b.g - 0.05;
  const set = YARD_OF[A.parapet === 'dobei' ? 'japan' : A.civic === 'greatGer' ? 'steppe' : A.rig === 'cog' || A.rig === 'longship' ? 'north' : A.rig === 'junk' ? 'asia' : 'dry'];
  const n = Math.floor(r() * 3);
  for (let i = 0; i < n; i++) YARD[pickOf(set, r)](p, (i ? -1 : 1) * b.w * (0.28 + r() * 0.1), r() < 0.35 ? b.d / 2 + 0.38 : -b.d / 2 - 0.38, g);
}
