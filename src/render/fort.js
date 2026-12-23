// Fortress architecture per culture: wall faces and battlements, towers,
// gatehouses, citadels, harbour lights and village fences, from the building
// kit. The raster fixes where men walk (the wall and tower tops), so roofs over
// a fighting platform stand on posts, clear of the men below.
import { M } from './build-kit.js';
import { shade, archway, chhatri, stairs, BUILD } from './buildings.js';

const DARK = 0x26221e;
const CLEAR = 2.7; // headroom over a fighting platform

// battlement along local x from -len/2 to len/2, outer face at z, floor at y
export function parapet(p, A, len, y, z, c = A.wall[1]) {
  const run = (step, f) => { const n = Math.max(1, Math.round(len / step)); for (let i = 0; i < n; i++) f(len * ((i + 0.5) / n - 0.5), len / n, i); };
  switch (A.parapet) {
    case 'dobei': { // plastered wall with a tiled coping and shooting holes
      p('box', 0, y - 0.05, z - 0.18, len, 1.05, 0.3, 0xece6d8, M.plaster);
      p('gable', 0, y + 0.95, z - 0.18, len, 0.42, 1.0, A.roof[0], M.tile);
      run(2.8, (x, s, i) => p('box', x, y + 0.35, z - 0.18, 0.28, i % 2 ? 0.5 : 0.28, 0.34, DARK));
      break;
    }
    case 'coped': // Korean yeojang: low wall in short lengths, tile coping
      run(4, (x, s) => { p('box', x, y - 0.05, z - 0.25, s - 0.35, 0.95, 0.45, c, A.wallS); p('gable', x, y + 0.88, z - 0.25, s - 0.25, 0.3, 0.8, A.roof[0], M.tile); p('box', x, y + 0.3, z - 0.25, 0.3, 0.3, 0.5, DARK); });
      break;
    case 'fine': // close brick merlons over a solid breast wall
      p('box', 0, y - 0.05, z - 0.22, len, 0.5, 0.4, c, A.wallS);
      run(1.7, x => p('box', x, y + 0.4, z - 0.22, 1.05, 0.8, 0.4, c, A.wallS));
      break;
    case 'round':
      run(2.1, x => { p('box', x, y - 0.05, z - 0.25, 1.4, 0.7, 0.5, c, A.wallS); p('vault', x, y + 0.6, z - 0.25, 0.5, 0.55, 1.4, c, A.wallS, Math.PI / 2); });
      break;
    case 'kangura': // Rajput leaf-shaped merlons
      p('box', 0, y - 0.05, z - 0.25, len, 0.45, 0.5, c, A.wallS); p('box', 0, y - 0.45, z + 0.02, len, 0.22, 0.2, A.trim);
      run(1.35, x => p('onion', x, y + 0.36, z - 0.25, 1.15, 1.0, 0.5, c, M.plaster));
      break;
    case 'stepped':
      p('box', 0, y - 0.05, z - 0.25, len, 0.5, 0.5, c, A.wallS); p('box', 0, y - 0.6, z + 0.02, len, 0.35, 0.12, A.trim);
      run(2.6, x => { p('box', x, y + 0.4, z - 0.25, 1.5, 0.3, 0.5, c, A.wallS); p('box', x, y + 0.65, z - 0.25, 0.7, 0.35, 0.5, c, A.wallS); });
      break;
    case 'stake':
      run(0.5, (x, s, i) => { const h = 0.95 + (i * 7 % 5) * 0.07; p('box', x, y - 0.4, z - 0.12, 0.42, h + 0.1, 0.36, c, M.log); p('pyr', x, y + h - 0.32, z - 0.12, 0.42, 0.42, 0.36, shade(c, 1.35)); });
      break;
    case 'machicolis': // corbelled gallery thrown out over the wall foot
      run(1.3, x => { p('box', x, y - 1.25, z + 0.18, 0.35, 0.55, 0.4, A.stone); p('box', x, y - 0.75, z + 0.32, 0.35, 0.6, 0.7, A.stone); });
      p('box', 0, y - 0.2, z + 0.4, len, 0.3, 0.95, c, M.block); p('box', 0, y + 0.05, z + 0.68, len, 0.35, 0.4, c, M.block);
      run(2.3, x => p('box', x, y + 0.3, z + 0.68, 1.35, 0.95, 0.4, c, M.block));
      break;
    default: // merlons with a coping and arrow slits
      p('box', 0, y - 0.05, z - 0.25, len, 0.3, 0.5, c, A.wallS); p('box', 0, y - 0.5, z + 0.06, len, 0.25, 0.25, shade(A.stone, 0.9));
      run(2.4, (x, s, i) => { p('box', x, y, z - 0.25, 1.35, 1.15, 0.5, c, A.wallS); p('box', x, y + 1.12, z - 0.25, 1.5, 0.14, 0.62, A.stone); if (i % 2) p('box', x, y + 0.3, z - 0.23, 0.12, 0.65, 0.52, DARK); });
  }
}

// a length of curtain wall: x along it, +z outward, top of the walk at `top`
export function curtain(p, A, len, T, top, base, ground, c) {
  const H = top - base;
  if (A.wallS === M.log) { // earth rampart revetted with timber
    p('bwall', 0, base, 0, len, H, T + 1.1, 0x6f6a42, M.earth);
    p('box', 0, base, T / 2 - 0.15, len, H, 0.4, c, M.log);
    for (const y of [0.35, 0.75]) p('box', 0, ground + (top - ground) * y, T / 2 + 0.1, len, 0.25, 0.22, A.timber);
    p('box', 0, top - 0.1, 0, len, 0.14, T, 0x8a6a44, M.plank);
  } else {
    p('bwall', 0, base, 0, len, H, T / 0.8, c, A.wallS);
    p('box', 0, base, 0.1, len, ground + 0.8 - base, T / 0.8 + 0.4, shade(A.wall[0], 0.85), A.wallS === M.band ? M.block : A.wallS);
    p('box', 0, top - 0.08, 0, len, 0.12, T, shade(c, 1.05), M.block);
  }
  parapet(p, A, len, top, T / 2, c);
}

const POSTS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
// a roof on four posts over a platform
function canopy(p, y, w, d, c, t = 0.32) { for (const [sx, sz] of POSTS) p('box', sx * (w / 2 - t), y, sz * (d / 2 - t), t, CLEAR, t, c); }
function crown(p, A, w, d, y, c) { // battlement round a rectangular platform
  const side = (rot, len, z) => parapet((k, x, yy, zz, a, b, cc, col, s, r = 0) => {
    const cs = Math.cos(rot), sn = Math.sin(rot); p(k, x * cs + zz * sn, yy, -x * sn + zz * cs, a, b, cc, col, s, r + rot);
  }, A, len, y, z, c);
  side(0, w, d / 2); side(Math.PI, w, d / 2); side(Math.PI / 2, d, w / 2); side(-Math.PI / 2, d, w / 2);
}

// x along the wall, +z outward; s = side of the square platform
export function tower(p, A, s, top, base, ground, i) {
  const c = A.wall[i % 3], H = top - base, st = A.wallS, h = top - ground;
  const slits = (z, w = 0.22) => { for (const x of [-0.2, 0.2]) p('box', x * s, ground + h * 0.5, z, w, 1.2, 0.2, DARK); };
  switch (A.tower) {
    case 'yagura': { // sloped stone base, white watch storey, curved tile roof
      p('taper', 0, base, 0, s / 0.84 + 0.4, H, s / 0.84 + 0.4, c, M.rubble);
      p('box', 0, top - 0.06, 0, s, 0.12, s, 0x8a7a60, M.plank);
      canopy(p, top, s, s, A.timber);
      for (const [x, z, r] of [[0, s / 2 - 0.15, 0], [0, -s / 2 + 0.15, 0], [s / 2 - 0.15, 0, Math.PI / 2], [-s / 2 + 0.15, 0, Math.PI / 2]]) {
        p('box', x, top, z, s, 1.0, 0.25, 0xece6d8, M.plaster, r); p('box', x, top + CLEAR - 0.7, z, s, 0.75, 0.25, 0xece6d8, M.plaster, r);
        p('box', x, top, z, s + 0.02, 0.45, 0.32, A.timber, M.plank, r);
      }
      p('skirt', 0, top + CLEAR - 0.1, 0, s + 2, 0.75, s + 2, A.roof[0], M.tile);
      p('box', 0, top + CLEAR + 0.4, 0, s * 0.72, 1.5, s * 0.72, 0xece6d8, M.plaster);
      p('irimoya', 0, top + CLEAR + 1.8, 0, s * 1.08, 2.4, s * 1.0, A.roof[1], M.tile); p('box', 0, top + CLEAR + 4.05, 0, s * 0.72, 0.3, 0.35, shade(A.roof[0], 0.8));
      break;
    }
    case 'pavilion': // brick or earth platform, open timber hall above
      p('taper', 0, base, 0, s / 0.84, H, s / 0.84, c, st); crown(p, A, s, s, top, c);
      canopy(p, top, s - 1.2, s - 1.2, A.timber, 0.36);
      p('box', 0, top + CLEAR - 0.35, 0, s - 1.4, 0.4, s - 1.4, A.trim);
      p('irimoya', 0, top + CLEAR - 0.1, 0, s + 1.4, 2.8, s + 1.0, A.roof[i % 3], M.tile); p('box', 0, top + CLEAR + 2.55, 0, s * 0.8, 0.3, 0.35, shade(A.roof[0], 0.8));
      break;
    case 'round': { // drum tower; a timber hoarding and steep cone on the angles
      const D = s * 1.22;
      p('drum', 0, base, 0, D * 1.16, H, D * 1.16, c, M.block); p('cyl', 0, top - 0.5, 0, D + 0.5, 0.45, D + 0.5, shade(A.stone, 0.95), M.block);
      slits(D / 2 * 1.06);
      for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; p('box', Math.sin(a) * D * 0.5, top - 0.05, Math.cos(a) * D * 0.5, D * 0.17, k % 2 ? 1.15 : 0.45, 0.4, c, M.block, a); }
      if (i % 3 !== 1) {
        for (let k = 0; k < 6; k++) { const a = (k + 0.5) / 6 * Math.PI * 2; p('box', Math.sin(a) * D * 0.44, top, Math.cos(a) * D * 0.44, 0.25, CLEAR, 0.25, A.timber, M.plain, a); }
        p('cone', 0, top + CLEAR - 0.2, 0, D + 1.4, 5.2, D + 1.4, A.slate, M.tile); p('box', 0.5, top + CLEAR + 5.0, 0, 1.1, 0.6, 0.05, A.trim); p('box', 0, top + CLEAR + 4.6, 0, 0.08, 1.4, 0.08, A.timber);
      }
      break;
    }
    case 'timber': { // four-post lookout over a log blockhouse
      p('box', 0, base, 0, s, H, s, c, M.log);
      for (const y of [0.3, 0.7]) p('box', 0, ground + h * y, 0, s + 0.3, 0.28, s + 0.3, A.timber);
      crown(p, A, s, s, top, c); canopy(p, top, s, s, A.timber, 0.4);
      p('pyr', 0, top + CLEAR - 0.1, 0, s + 1.4, 3.0, s + 1.4, A.roof[0], M.thatch);
      break;
    }
    case 'bastion': { // swelling round bastion with a kiosk
      const D = s * 1.26;
      p('drum', 0, base, 0, D * 1.16, H, D * 1.16, c, M.block); p('cyl', 0, ground + h * 0.62, 0, D * 1.09, 0.25, D * 1.09, A.trim);
      for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; p('onion', Math.sin(a) * D * 0.48, top - 0.05, Math.cos(a) * D * 0.48, D * 0.17, 1.35, 0.5, c, M.plaster, a); }
      slits(D / 2 * 1.07);
      if (i % 2 === 0) chhatri(p, 0, top, 0, s * 0.72, c, A.trim, CLEAR);
      break;
    }
    case 'greek': // ashlar tower with catapult ports under a low tiled roof
      p('box', 0, base, 0, s, H, s, c, M.block); p('box', 0, base, 0, s + 0.6, ground + 1.2 - base, s + 0.6, shade(c, 0.88), M.block);
      for (const x of [-0.24, 0.24]) p('box', x * s, top - 2, s / 2, 0.9, 1.0, 0.12, DARK);
      for (const [sx, sz] of [...POSTS, [0, -1], [0, 1], [-1, 0], [1, 0]]) p('box', sx * (s / 2 - 0.35), top, sz * (s / 2 - 0.35), 0.7, CLEAR, 0.7, c, M.block);
      crown(p, { ...A, parapet: 'merlon' }, s, s, top, c);
      p('pyr', 0, top + CLEAR, 0, s + 0.9, 2.0, s + 0.9, A.roof[0], M.tile); p('box', 0, top + CLEAR - 0.15, 0, s + 0.2, 0.3, s + 0.2, A.stone);
      break;
    case 'flat':
      p('taper', 0, base, 0, s / 0.84, H, s / 0.84, c, st); crown(p, A, s, s, top, c); slits(s / 2 + 0.3);
      if (A.parapet === 'stepped') p('box', 0, ground + h * 0.7, 0, s / 0.84, 0.35, s / 0.84, A.trim);
      break;
    default: // Roman / Byzantine: projecting square tower, arched windows, high merlons
      p('box', 0, base, 0, s, H, s, c, st); p('box', 0, base, 0, s + 0.7, ground + 1.3 - base, s + 0.7, shade(c, 0.86), M.block);
      p('box', 0, top - 0.55, 0, s + 0.35, 0.3, s + 0.35, A.stone);
      for (const x of [-0.22, 0.22]) archway(p, x * s, ground + h * 0.52, s / 2 + 0.02, 0.8, 1.5);
      crown(p, A, s, s, top, c);
  }
}

// gatehouse superstructure over a passage w wide and T deep. The breakable
// doors are built separately (gateDoors); x along the wall, +z outward.
export function gatehouse(p, A, w, T, top, ground) {
  const c = A.wall[0], h = top - ground, hz = T / 2;
  for (const s of [-1, 1]) p('box', s * (w / 2 + 0.05), ground - 2, 0.05, 0.9, h + 2, T + 0.7, A.wallS === M.log ? A.timber : A.stone, A.wallS === M.log ? M.log : M.block);
  p('box', 0, top - 1.2, 0.05, w + 0.4, 1.2, T + 0.3, A.wallS === M.log ? A.timber : c, A.wallS === M.log ? M.plank : A.wallS);
  const hall = (wd, dp, roof, two) => { // timber gate hall on the wall walk
    for (const x of [-0.5, -0.17, 0.17, 0.5]) for (const z of [-1, 1]) p('box', x * (wd - 0.5), top, z * (dp / 2 - 0.2), 0.34, CLEAR, 0.34, A.timber);
    p('box', 0, top + CLEAR - 0.35, 0, wd, 0.42, dp, A.trim);
    if (two) {
      p('skirt', 0, top + CLEAR, 0, wd + 2.2, 0.9, dp + 2.2, roof, M.tile);
      p('box', 0, top + CLEAR + 0.6, 0, wd * 0.8, 1.9, dp * 0.74, A.timber, M.plank); p('box', 0, top + CLEAR + 1.1, dp * 0.37, wd * 0.6, 0.8, 0.1, 0xe8dcc0);
      p('irimoya', 0, top + CLEAR + 2.3, 0, wd + 1.4, 3, dp + 1.6, roof, M.tile); p('box', 0, top + CLEAR + 5.1, 0, (wd + 1.4) * 0.67, 0.36, 0.4, shade(roof, 0.8));
    } else { p('irimoya', 0, top + CLEAR, 0, wd + 2, 2.9, dp + 2, roof, M.tile); p('box', 0, top + CLEAR + 2.7, 0, (wd + 2) * 0.67, 0.34, 0.4, shade(roof, 0.8)); }
  };
  switch (A.gate) {
    case 'yaguramon':
      hall(w + 5, T + 0.4, A.roof[0], false);
      for (const z of [-1, 1]) { p('box', 0, top, z * (hz + 0.05), w + 5, 0.95, 0.22, A.timber, M.plank); p('box', 0, top + CLEAR - 0.95, z * (hz + 0.05), w + 5, 0.65, 0.22, 0xece6d8, M.plaster); }
      break;
    case 'pavilion': hall(w + 6, T + 1, A.roof[0], A.parapet !== 'coped'); parapet(p, A, w, top, hz + 0.3, c); break;
    case 'twin': // drum towers close on the passage, portcullis slot, wall-walk between
      for (const s of [-1, 1]) {
        p('drum', s * (w / 2 + 2.2), ground - 3, hz - 0.2, 5, h + 3, 5, c, M.block);
        for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; p('box', s * (w / 2 + 2.2) + Math.sin(a) * 2, top - 0.05, hz - 0.2 + Math.cos(a) * 2, 1.0, 1.2, 0.35, c, M.block, a); }
        p('box', s * (w / 2 + 2.2), ground + h * 0.5, hz + 2.15, 0.22, 1.3, 0.2, DARK);
      }
      parapet(p, A, w, top, hz + 0.25, c); p('box', 0, top - 1.0, hz + 0.3, 1.5, 1.0, 0.1, A.trim);
      break;
    case 'timber':
      hallPosts(p, A, w, T, top); p('gable', 0, top + CLEAR - 0.1, 0, w + 3.4, 2.8, T + 2.6, A.roof[0], M.thatch);
      parapet(p, A, w, top, hz + 0.1, c);
      break;
    case 'rajput': // pointed arch in a tall frame, kiosks either side
      p('box', 0, top - 0.6, hz + 0.25, w + 3, 0.3, 0.7, A.trim); parapet(p, A, w, top, hz + 0.2, c);
      for (const s of [-1, 1]) { p('taper', s * (w / 2 + 1.4), ground - 2, 0.2, 2.8, h + 2, T + 1.6, c, M.block); chhatri(p, s * (w / 2 + 1.4), top, 0.2, 2.4, c, A.trim, CLEAR); for (const y of [0.35, 0.65]) { p('box', s * (w / 2 + 1.4), ground + h * y, hz + 0.9, 1.7, 1.3, 0.5, A.trim); archway(p, s * (w / 2 + 1.4), ground + h * y + 0.1, hz + 1.17, 0.8, 1.1); } }
      break;
    case 'golden': // Byzantine main gate: marble-faced piers and a relieving arch
      for (const s of [-1, 1]) { p('box', s * (w / 2 + 1.2), ground - 2, 0.25, 2.2, h + 3.4, T + 1.2, 0xe2dccb, M.block); p('box', s * (w / 2 + 1.2), top + 1.3, 0.25, 2.6, 0.3, T + 1.6, A.stone); }
      p('box', 0, top - 1.25, hz + 0.3, w, 0.3, 0.3, 0xd0a040); parapet(p, A, w, top, hz + 0.3, c);
      break;
    case 'ottoman':
      for (const s of [-1, 1]) { p('box', s * (w / 2 + 1.1), ground - 2, 0.2, 2, h + 4, T + 1, c, M.block); p('dome', s * (w / 2 + 1.1), top + 1.95, 0.2, 2.4, 1.2, 2.4, A.lead); }
      parapet(p, A, w, top, hz + 0.3, c);
      break;
    case 'greek':
      p('gable', 0, top + CLEAR, 0, w + 2, 1.7, T + 1.4, A.roof[0], M.tile); p('box', 0, top + CLEAR - 0.35, 0, w + 1.6, 0.4, T + 0.8, A.stone);
      for (const x of [-0.5, -0.17, 0.17, 0.5]) for (const z of [-1, 1]) p('drum', x * (w + 0.6), top, z * hz, 0.5, CLEAR, 0.5, A.stone);
      break;
    case 'punic':
      for (const s of [-1, 1]) { p('taper', s * (w / 2 + 1.5), ground - 2, 0.2, 3, h + 4, T + 1.4, c, A.wallS); p('box', s * (w / 2 + 1.5), top + 1.95, 0.2, 2.9, 0.3, T + 1.2, A.trim); }
      parapet(p, A, w, top, hz + 0.1, c);
      break;
    default: // Roman: arcaded gallery over the passage
      for (const z of [-1, 1]) {
        for (let k = 0; k <= 4; k++) p('box', (k / 4 - 0.5) * (w + 0.8), top, z * (hz - 0.1), 0.6, CLEAR, 0.5, c, M.block);
        p('box', 0, top + CLEAR - 0.5, z * (hz - 0.1), w + 1.4, 0.6, 0.6, A.stone);
      }
      p('hip', 0, top + CLEAR + 0.05, 0, w + 2.2, 1.8, T + 1.2, A.roof[0], M.tile);
  }
}
function hallPosts(p, A, w, T, top) { for (const s of [-1, 1]) for (const z of [-1, 1]) p('box', s * (w / 2 + 0.6), top, z * (T / 2 - 0.1), 0.42, CLEAR, 0.42, A.timber); }

export function gateDoors(p, A, w, T, h, ground) {
  const dh = Math.max(1.8, h - 1.2), z = T / 2 - 0.1, iron = 0x3a3a40;
  p('box', 0, ground - 0.5, 0, w, dh + 0.5, T - 0.6, shade(A.door, 0.6), M.plank);
  for (const s of [-1, 1]) {
    p('box', s * w / 4, ground, z, w / 2 - 0.08, dh, 0.35, A.door, M.plank);
    p('cyl', s * 0.45, ground + dh * 0.45, z + 0.22, 0.3, 0.12, 0.3, 0xa8863a);
  }
  if (A.gate === 'pavilion' || A.gate === 'yaguramon') { // rows of door nails
    for (let y = 0.8; y < dh - 0.3; y += 0.9) for (let x = -w / 2 + 0.6; x < w / 2; x += 0.9) p('box', x, ground + y, z + 0.2, 0.18, 0.18, 0.1, 0xb08a3a);
  } else for (const y of [0.22, 0.55, 0.85]) p('box', 0, ground + dh * y, z + 0.18, w - 0.2, 0.24, 0.08, iron);
}

// ------------------------------------------------------------------ citadels
// w * d plot centred on the citadel terrace at y
export function keep(p, A, w, d, y) {
  const c = A.wall[1], t = A.roof[0];
  const b = (ww, dd, h) => ({ w: ww, d: dd, g: y, y0: y - 3, top: y + h, r: () => 0.3, A });
  switch (A.keep) {
    case 'tenshu': { // battered stone base, narrowing plastered tiers, dormer gables
      p('taper', 0, y - 3, 0, w, 7, d, A.wall[0], M.rubble);
      let q = y + 4, k = 0;
      for (const [f, h] of [[0.74, 5.2], [0.6, 4.6], [0.46, 4.2], [0.33, 4.4]]) {
        const ww = w * f, dd = d * f;
        p('box', 0, q - 0.1, 0, ww, h, dd, 0xf0ebdf, M.plaster); p('box', 0, q - 0.1, 0, ww + 0.1, h * 0.4, dd + 0.1, 0x3a322c, M.plank);
        for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const u = (i + 0.5) / 4 - 0.5; p('box', u * ww, q + h * 0.5, s * dd / 2, ww * 0.1, h * 0.26, 0.14, DARK); p('box', s * ww / 2, q + h * 0.5, u * dd, 0.14, h * 0.26, dd * 0.1, DARK); }
        q += h;
        if (k === 3) { p('box', 0, q - 2.4, 0, ww + 1.4, 0.15, dd + 1.4, A.trim); p('irimoya', 0, q - 0.2, 0, ww + 3, 4.2, dd + 3, t, M.tile); p('box', 0, q + 3.8, 0, (ww + 3) * 0.66, 0.4, 0.5, shade(t, 0.8)); for (const s of [-1, 1]) p('onion', s * (ww + 3) * 0.32, q + 4, 0, 0.5, 1.4, 0.4, 0xd0a040); } else {
          p('skirt', 0, q - 0.2, 0, ww + 2.8, 1.5, dd + 2.8, t, M.tile);
          for (const s of [-1, 1]) if (k % 2 === 0) p('gable', 0, q, s * dd * 0.42, dd * 0.36, 2.4, ww * 0.4, t, M.tile, Math.PI / 2); else p('gable', s * ww * 0.42, q, 0, ww * 0.36, 2.2, dd * 0.4, t, M.tile);
          for (const s of [-1, 1]) if (k % 2 === 0) p('gable', 0, q, s * (dd * 0.6 + 0.05), 0.12, 1.9, ww * 0.32, 0xf0ebdf, M.plaster, Math.PI / 2);
          q += 0.9;
        }
        k++;
      }
      break;
    }
    case 'donjon': { // great tower: pilaster buttresses, corner turrets, banner
      const W = w * 0.72, D = d * 0.72, H = 17;
      p('taper', 0, y - 3, 0, W * 1.14, 6, D * 1.14, shade(c, 0.9), M.block); p('box', 0, y, 0, W, H, D, c, M.block);
      for (const [sx, sz] of [...POSTS, [0, 1], [0, -1], [1, 0], [-1, 0]]) p('box', sx * W / 2, y, sz * D / 2, sx && sz ? 3.2 : 1.8, H + (sx && sz ? 3.6 : 0), sx && sz ? 3.2 : 1.8, A.wall[2], M.block);
      for (const [sx, sz] of POSTS) { p('pyr', sx * W / 2, y + H + 3.5, sz * D / 2, 3.8, 3.2, 3.8, A.slate, M.tile); }
      for (const f of [0.3, 0.55, 0.78]) for (const s of [-1, 1]) for (const x of [-0.26, 0.26]) { archway(p, x * W, y + H * f, s * (D / 2 + 0.03), 0.9, 1.9); p('box', s * (W / 2 + 0.03), y + H * f, x * D, 0.12, 1.7, 0.8, DARK); }
      crown(p, { ...A, parapet: 'merlon' }, W, D, y + H, c); p('hip', 0, y + H, 0, W * 0.8, 4, D * 0.8, A.slate, M.tile);
      p('box', 0, y + H + 4, 0, 0.14, 4, 0.14, A.timber); p('box', 1.3, y + H + 6.4, 0, 2.5, 1.4, 0.06, A.trim);
      break;
    }
    case 'motte': // timber keep on an earth mound
      p('taper', 0, y - 3, 0, w, 6.5, d, 0x6f7a42, M.earth); p('box', 0, y + 3.3, 0, w * 0.42, 9, d * 0.42, A.wall[0], M.log);
      crown(p, A, w * 0.76, d * 0.76, y + 3.5, A.wall[2]); p('pyr', 0, y + 12.2, 0, w * 0.52, 4, d * 0.52, A.roof[0], M.thatch);
      break;
    case 'hagia': { // great domed basilica: half-domes, buttresses, lead roofs
      const W = w * 0.92, D = d * 0.92, brick = 0xc89a7c;
      p('box', 0, y - 3, 0, W, 10, D, brick, M.band); p('box', 0, y + 6.9, 0, W + 0.5, 0.4, D + 0.5, A.stone);
      p('box', 0, y + 7, 0, W * 0.6, 6, D * 0.6, shade(brick, 1.05), M.band);
      for (const s of [-1, 1]) { p('dome', s * W * 0.3, y + 7.2, 0, W * 0.44, 5, D * 0.54, A.lead); for (const k of [-1, 1]) { p('box', k * W * 0.2, y, s * D * 0.42, 2.4, 13, D * 0.18, brick, M.band); p('dome', s * W * 0.4, y + 7, k * D * 0.26, W * 0.22, 2.8, D * 0.24, A.lead); } }
      p('cyl', 0, y + 12.9, 0, W * 0.6, 1.7, W * 0.6, brick, M.brick);
      for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; p('box', Math.sin(a) * W * 0.3, y + 13.1, Math.cos(a) * W * 0.3, 0.7, 1.3, 0.2, DARK, M.plain, a); }
      p('dome', 0, y + 14.5, 0, W * 0.62, 5, W * 0.62, A.lead); p('box', 0, y + 19.4, 0, 0.16, 2, 0.16, 0xd0a040); p('box', 0, y + 20.6, 0, 1, 0.16, 0.16, 0xd0a040);
      for (const s of [-1, 1]) for (let k = 0; k < 5; k++) archway(p, (k / 4 - 0.5) * W * 0.8, y + (k === 2 && s > 0 ? 0 : 2.6), s * (D / 2 + 0.03), 1.4, k === 2 && s > 0 ? 4.4 : 2.8);
      break;
    }
    case 'mosque': BUILD.mosque(p, b(w * 0.85, d * 0.85, 9)); break;
    case 'palace': { // hall on a white terrace under a double roof
      for (let k = 0; k < 2; k++) p('taper', 0, k ? y + 1.4 : y - 3, 0, w * (1.0 - k * 0.12), k ? 1.4 : 4.4, d * (0.92 - k * 0.12), 0xd8d2c2, M.block);
      stairs(p, 0, y, d * 0.46 + 1.5, w * 0.22, 2.8, 4, 0xe2dccc, 0xcfc8b6);
      const W = w * 0.7, D = d * 0.52, q = y + 2.8;
      p('box', 0, q, 0, W - 2.4, 4.6, D - 2.4, 0xa84a34, M.plaster);
      for (const s of [-1, 1]) for (let k = 0; k < 8; k++) p('cyl', (k / 7 - 0.5) * (W - 0.6), q, s * (D / 2 - 0.3), 0.55, 4.4, 0.55, A.timber);
      p('box', 0, q + 4.1, 0, W, 0.7, D, A.trim); p('skirt', 0, q + 4.7, 0, W + 3.6, 1.7, D + 3.6, t, M.tile);
      p('box', 0, q + 6, 0, W * 0.78, 2.2, D * 0.7, A.timber, M.plank); p('box', 0, q + 7.4, 0, W * 0.8, 0.6, D * 0.72, A.trim);
      p('irimoya', 0, q + 7.9, 0, W * 0.78 + 4, 5, D * 0.7 + 4, t, M.tile); p('box', 0, q + 12.6, 0, (W * 0.78 + 4) * 0.66, 0.55, 0.6, shade(t, 0.8));
      break;
    }
    case 'haveliPalace': // Rajput palace: tiers of balconies and kiosks
      for (let k = 0; k < 3; k++) { const f = 0.9 - k * 0.18, q = y + k * 4.6; p('box', 0, k ? q : y - 3, 0, w * f, k ? 4.6 : 7.6, d * f, A.house[k], M.plaster); p('box', 0, q + 4.3, 0, w * f + 1.4, 0.2, d * f + 1.4, c); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) archway(p, (i / 4 - 0.5) * w * f * 0.8, q + 0.9, s * (d * f / 2 + 0.03), 1.3, 2.6); for (const [sx, sz] of POSTS) chhatri(p, sx * w * f * 0.4, q + 4.5, sz * d * f * 0.4, 2.6, c, A.trim); }
      p('onion', 0, y + 13.8, 0, w * 0.3, 5, w * 0.3, A.trim);
      break;
    case 'templo': { // twin-temple pyramid: double stair, one red and one blue shrine
      const H = 13, n = 4;
      for (let k = 0; k < n; k++) { const f = 1 - k * 0.16; p('taper', 0, k ? y + H * k / n : y - 3, 0, w * f, H / n + (k ? 0 : 3), d * f, A.wall[k % 3], M.block); p('box', 0, y + H * (k + 1) / n - 0.25, 0, w * f * 0.86, 0.27, d * f * 0.86, A.house[0]); }
      for (const s of [-1, 1]) {
        stairs(p, s * w * 0.13, y, d * 0.5 + 0.6, w * 0.17, H, d * 0.3, A.house[0], A.trim);
        const col = s < 0 ? 0xa8382a : 0x2f6f9a;
        p('box', s * w * 0.13, y + H, -d * 0.06, w * 0.2, 3, d * 0.2, A.house[2], M.plaster); p('box', s * w * 0.13, y + H, d * 0.045, 1.4, 2.2, 0.1, DARK);
        p('taper', s * w * 0.13, y + H + 2.9, -d * 0.06, w * 0.23, 3.4, d * 0.23, col, M.plaster); for (const q of [0.8, 1.8]) p('box', s * w * 0.13, y + H + 2.9 + q, d * 0.055, w * 0.14, 0.3, 0.3, A.house[0]);
      }
      break;
    }
  }
}

// ------------------------------------------------------------------ harbour light, fences
// the lighthouse on the mole: s = side, y = pier level, fire about 15 m up
export function beacon(p, A, s, y) {
  const fire = q => p('box', 0, q, 0, 1.5, 1.3, 1.5, 0xff9a3a);
  switch (A.beacon) {
    case 'pagoda': { let q = y, f = s * 0.8; for (let k = 0; k < 5; k++) { p('box', 0, q, 0, f, 2.9, f, A.house[0], M.plaster); for (const [sx, sz] of POSTS) p('box', sx * f / 2, q, sz * f / 2, 0.28, 2.9, 0.28, A.timber); q += 2.8; if (k === 3) { fire(q + 0.5); } p(k === 4 ? 'flare' : 'skirt', 0, q - 0.05, 0, f + 1.6, k === 4 ? 2 : 0.7, f + 1.6, A.roof[0], M.tile); f *= 0.87; } break; }
    case 'lantern': // timber lantern tower on a stone foot
      p('taper', 0, y - 0.5, 0, s, 4, s, A.stone, M.rubble); p('taper', 0, y + 3.4, 0, s * 0.62, 9.6, s * 0.62, shade(A.timber, 1.5), M.plank);
      p('box', 0, y + 13, 0, s * 0.7, 0.25, s * 0.7, A.timber); fire(y + 13.3); canopy((k, x, q, z, a, h, c, col, m) => p(k, x, q, z, a, h * 0.85, c, col, m), y + 13.2, s * 0.6, s * 0.6, A.timber, 0.25);
      p('flare', 0, y + 15.4, 0, s * 0.95, 2.1, s * 0.95, A.roof[0], M.tile);
      break;
    case 'timber': // open-framed fire beacon
      for (const [sx, sz] of POSTS) p('box', sx * s * 0.34, y, sz * s * 0.34, 0.45, 14, 0.45, A.timber);
      for (let k = 1; k < 5; k++) { p('box', 0, y + k * 3, s * 0.34, s * 0.7, 0.25, 0.2, A.timber); p('box', 0, y + k * 3, -s * 0.34, s * 0.7, 0.25, 0.2, A.timber); p('box', s * 0.34, y + k * 3, 0, 0.2, 0.25, s * 0.7, A.timber); p('box', -s * 0.34, y + k * 3, 0, 0.2, 0.25, s * 0.7, A.timber); }
      p('box', 0, y + 13.8, 0, s * 0.85, 0.3, s * 0.85, A.wall[0], M.plank); fire(y + 14.1);
      break;
    case 'square':
      p('taper', 0, y, 0, s, 14, s, A.wall[1], M.block); crown(p, { ...A, parapet: 'merlon' }, s * 0.86, s * 0.86, y + 14, A.wall[0]); fire(y + 14.2);
      break;
    case 'teocalli': {
      const n = 4; for (let k = 0; k < n; k++) p('taper', 0, y + k * 3.4, 0, s * (1 - k * 0.17), 3.4, s * (1 - k * 0.17), A.wall[k % 3], M.block);
      p('box', 0, y + 13.4, 0, s * 0.4, 0.4, s * 0.4, A.trim); fire(y + 13.8);
      break;
    }
    default: // pharos: square, octagonal and round stages
      p('taper', 0, y, 0, s, 7, s, A.wall[2], M.block); p('box', 0, y + 6.9, 0, s, 0.4, s, A.stone);
      p('drum', 0, y + 7.2, 0, s * 0.68, 5, s * 0.68, A.house[2], M.block); p('cyl', 0, y + 12.1, 0, s * 0.7, 0.3, s * 0.7, A.stone);
      for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; p('cyl', Math.sin(a) * s * 0.24, y + 12.3, Math.cos(a) * s * 0.24, 0.36, 2.9, 0.36, A.stone); }
      fire(y + 12.6); p('cone', 0, y + 15.1, 0, s * 0.66, 1.7, s * 0.66, A.roof[0], M.tile);
      for (const x of [-0.2, 0.2]) archway(p, x * s, y + 2.5, s / 2 * 0.92, 0.7, 1.6);
  }
}

// a low wall or fence, x along it, about h high
export function fence(p, A, len, y, h) {
  const n = Math.max(1, Math.round(len / 2.2));
  switch (A.fence) {
    case 'bamboo':
      p('box', 0, y - 1, 0, len, h + 1, 0.12, 0xa89a5a, M.log);
      for (const q of [0.35, 0.8]) p('box', 0, y + h * q, 0.09, len, 0.09, 0.08, 0x6a5a34);
      break;
    case 'wattle':
      p('box', 0, y - 1, 0, len, h + 0.8, 0.2, 0x7a6240, M.thatch);
      for (let i = 0; i <= n; i++) p('box', len * (i / n - 0.5), y - 1, 0, 0.16, h + 1.25, 0.26, A.timber);
      break;
    case 'plaster': p('box', 0, y - 1, 0, len, h + 1, 0.45, A.house[1], M.earth); p('gable', 0, y + h - 0.05, 0, len + 0.3, 0.35, 0.9, A.roof[0], M.tile); break;
    default: p('box', 0, y - 1, 0, len, h + 1, 0.7, shade(A.stone, 0.9), M.rubble); p('box', 0, y + h - 0.05, 0, len, 0.14, 0.82, A.stone, M.block);
  }
}
