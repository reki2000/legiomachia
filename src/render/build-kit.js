// Building kit: a small set of unit solids (boxes, roof shapes, round shapes)
// collected as instances and drawn with one InstancedMesh per solid. Every
// instance carries a surface code; the shared material draws that surface's
// pattern (masonry courses, roof tiles, thatch, planks...) in world space, so
// there are no textures to load. Render only: nothing here touches the simulation.
import * as THREE from 'three';
import { mulberryMix } from '../util.js';

// surface codes (see SURF_GLSL)
export const M = { plaster: 0, block: 1, brick: 2, plank: 3, tile: 4, thatch: 5, rubble: 6, earth: 7, band: 8, log: 9, plain: 10 };

// ------------------------------------------------------------------ unit solids
// Footprint ±0.5, height 0..1. `ringsGeo` stacks rectangular rings
// [half x, half z, y, corner lift]; the lift turns the eave corners up.
const RING = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
// cap: true fans the top shut; 'closed' shuts top and bottom of a four-cornered
// solid with two triangles each, so it can be drawn single-sided.
function loft(rows, cap) {
  const pos = [], n = rows[0].length;
  const tri = (a, b, c) => pos.push(...a, ...b, ...c);
  for (let r = 0; r + 1 < rows.length; r++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = rows[r][i], b = rows[r][j], c = rows[r + 1][j], d = rows[r + 1][i];
      tri(a, d, b); tri(b, d, c);
    }
  }
  if (cap === 'closed') {
    const [a, b, c, d] = rows[0], [e, f, g, h] = rows[rows.length - 1];
    tri(a, b, c); tri(a, c, d); tri(e, g, f); tri(e, h, g);
  } else if (cap) {
    const top = rows[rows.length - 1], y = top[1][1];
    for (let i = 0; i < n; i++) tri(top[i], [0, y, 0], top[(i + 1) % n]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const prism = (hx, hz) => loft([CORNERS.map(([x, z]) => [x * .5, 0, z * .5]), CORNERS.map(([x, z]) => [x * hx, 1, z * hz])], 'closed');
const ringsGeo = (rings, cap = false) => loft(rings.map(([hx, hz, y, lift = 0]) => RING.map(([sx, sz], i) => [sx * hx, y + (i % 2 ? 0 : lift), sz * hz])), cap);
// round solids: profile of [radius, y]
const roundGeo = (prof, n = 12, cap = false) => loft(prof.map(([r, y]) => Array.from({ length: n }, (_, i) => {
  const a = -i / n * Math.PI * 2 + Math.PI / n;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
}).reverse()), cap);

const SOLIDS = {
  box: () => prism(.5, .5),
  taper: () => prism(.42, .42),            // battered on all sides
  bwall: () => prism(.5, .40),             // wall battered front and back
  gable: () => ringsGeo([[.5, .5, 0], [.5, 0, 1]]),                     // ridge along x
  vault: () => ringsGeo([[.5, .5, 0], [.5, .47, .34], [.5, .35, .7], [.5, .19, .93], [.5, 0, 1]]),
  hip: () => ringsGeo([[.5, .5, 0], [.5, .5, .05], [.28, 0, 1]]),
  pyr: () => ringsGeo([[.5, .5, 0], [0, 0, 1]]),
  irimoya: () => ringsGeo([[.5, .5, 0, .1], [.41, .39, .2, .03], [.35, .28, .42], [.33, .26, .46], [.33, 0, 1]]), // hip-and-gable, curved
  flare: () => ringsGeo([[.5, .5, 0, .13], [.36, .36, .25, .02], [.2, .2, .58], [0, 0, 1]]),
  skirt: () => ringsGeo([[.5, .5, 0, .2], [.38, .38, 1]]),              // eave between two storeys
  thatch: () => ringsGeo([[.5, .5, 0], [.49, .48, .1], [.4, .34, .55], [.3, .07, .94], [.28, 0, 1]]),
  choga: () => ringsGeo([[.5, .5, 0], [.5, .5, .14], [.45, .41, .5], [.34, .22, .84], [.2, 0, 1]]), // round straw roof
  atrium: () => ringsGeo([[.5, .5, 0], [.5, .5, .06], [.33, .33, 1], [.16, .16, .4]]), // roof falling to a light well
  shikhara: () => ringsGeo([[.5, .5, 0], [.47, .47, .3], [.4, .4, .55], [.28, .28, .78], [.13, .13, .93], [.13, .13, 1]], true),
  cyl: () => roundGeo([[.5, 0], [.5, 1]], 12, true),
  drum: () => roundGeo([[.5, 0], [.43, 1]], 12, true),                  // battered round tower
  cone: () => roundGeo([[.5, 0], [0, 1]]),
  dome: () => roundGeo([[.5, 0], [.483, .26], [.433, .5], [.354, .71], [.25, .87], [.13, .966], [0, 1]], 14),
  onion: () => roundGeo([[.42, 0], [.5, .2], [.47, .4], [.3, .64], [.1, .84], [0, 1]], 12),
};
const GEO = {};
const solid = kind => (GEO[kind] ||= SOLIDS[kind]());

// ------------------------------------------------------------------ surface patterns
const SURF_GLSL = `
float sfHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// 1 on the integer lines of x (half width w), faded out before it can alias
float sfLine(float x, float w){
  float f = fwidth(x), d = abs(fract(x - 0.5) - 0.5);
  return (1.0 - smoothstep(w, w + f * 1.5, d)) * (1.0 - smoothstep(0.2, 0.6, f));
}
float sfFar(float x){ return 1.0 - smoothstep(0.2, 0.7, fwidth(x)); }
vec3 surface(vec3 p, float m){
  vec3 n = normalize(cross(dFdx(p), dFdy(p)));
  float hl = length(n.xz);
  vec2 dir = hl > 0.12 ? n.xz / hl : vec2(0.0, 1.0);
  float u = dot(p.xz, vec2(-dir.y, dir.x));                             // along the face
  float v = hl > 0.12 ? p.y / max(hl, 0.12) : dot(p.xz, dir);           // up the wall / up the roof slope
  vec3 k = vec3(1.0);
  if (m < 0.5) {                                                        // plaster: weathering, darker at patches
    k *= 0.95 + 0.1 * sfHash(floor(vec2(u, v) * 0.8)) * sfFar(u * 0.8);
  } else if (m < 2.5) {                                                 // ashlar / brick
    vec2 q = m < 1.5 ? vec2(u / 1.15, v / 0.55) : vec2(u / 0.5, v / 0.17);
    q.x += 0.5 * mod(floor(q.y), 2.0);
    float joint = max(sfLine(q.x, 0.03), sfLine(q.y, 0.05));
    k *= (1.0 - 0.3 * joint) * (1.0 + (sfHash(floor(q)) - 0.5) * 0.22 * sfFar(q.y));
  } else if (m < 3.5) {                                                 // planks
    k *= 1.0 - 0.38 * sfLine(u / 0.32, 0.06);
    k *= 1.0 + (sfHash(vec2(floor(u / 0.32), 3.0)) - 0.5) * 0.24 * sfFar(u / 0.32);
  } else if (m < 4.5) {                                                 // roof tiles: rolls down the slope, courses across
    float r = u / 0.36;
    k *= 1.0 + 0.22 * sin(r * 6.2832) * sfFar(r) - 0.14 * sfLine(v / 0.5, 0.06);
  } else if (m < 5.5) {                                                 // thatch: straw streaks and layers
    float s = u / 0.13;
    k *= 1.0 + (sfHash(vec2(floor(s), floor(v / 0.9))) - 0.5) * 0.3 * sfFar(s) - 0.16 * sfLine(v / 0.9, 0.08);
  } else if (m < 6.5) {                                                 // fitted rubble (dry stone, ishigaki)
    vec2 q = vec2(u / 1.05, v / 0.8), c = floor(q);
    float far = sfFar(q.y);
    if (far > 0.0) { // the cell search is dear: skip it where the stones have blurred away
    float d1 = 9.0, d2 = 9.0; vec2 id = c;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
      vec2 g = c + vec2(float(i), float(j));
      vec2 o = g + 0.15 + 0.7 * vec2(sfHash(g), sfHash(g + 7.3));
      float d = distance(q, o);
      if (d < d1) { d2 = d1; d1 = d; id = g; } else if (d < d2) d2 = d;
    }
    k *= 1.0 + far * ((sfHash(id + 2.0) - 0.5) * 0.3 - 0.36 * (1.0 - smoothstep(0.02, 0.1, d2 - d1)));
    }
  } else if (m < 7.5) {                                                 // rammed earth lifts
    k *= 1.0 - 0.2 * sfLine(v / 0.42, 0.07);
    k *= 1.0 + (sfHash(vec2(floor(v / 0.42), 1.0)) - 0.5) * 0.12 * sfFar(v / 0.42);
  } else if (m < 8.5) {                                                 // brick bands through ashlar (Byzantine)
    float b = fract(v / 2.3);
    if (hl > 0.5 && b < 0.26) k = vec3(0.98, 0.66, 0.54) * (1.0 - 0.25 * sfLine(v / 0.16, 0.12));
    else k *= 1.0 - 0.2 * max(sfLine(v / 0.55, 0.05), sfLine(u / 1.1, 0.03));
  } else if (m < 9.5) {                                                 // upright logs
    float r = u / 0.5;
    k *= 1.0 + 0.3 * (abs(cos(r * 3.14159)) - 0.65) * sfFar(r);
  }
  return k;
}`;

// closed solids hide their back faces; roofs and round shapes are open underneath
const CLOSED = new Set(['box', 'taper', 'bwall']);
const MATS = {};
function kitMaterial(kind) {
  const side = CLOSED.has(kind) ? THREE.FrontSide : THREE.DoubleSide;
  if (MATS[side]) return MATS[side];
  const mat = MATS[side] = new THREE.MeshLambertMaterial({ flatShading: true, side });
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSurf; varying float vSurf; varying vec3 vKit;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf; vKit = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vSurf; varying vec3 vKit;' + SURF_GLSL)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= surface(vKit, vSurf);');
  };
  return mat;
}

// ------------------------------------------------------------------ collector
const UP = new THREE.Vector3(0, 1, 0);
export class Kit {
  constructor() { this.lists = {}; this.tag = null; this.tagged = new Map(); }
  // solid `kind` standing on y at (x, z), size w (x) * h * d (z), turned by rot
  put(kind, x, y, z, w, h, d, color, surf = M.plain, rot = 0) {
    const l = (this.lists[kind] ||= []);
    if (this.tag) {
      let t = this.tagged.get(this.tag);
      if (!t) this.tagged.set(this.tag, t = []);
      t.push([kind, l.length]);
    }
    l.push([x, y, z, w, h, d, color, surf, rot]);
  }
  // box by its bounds
  bounds(x0, y0, z0, x1, y1, z1, color, surf) { this.put('box', (x0 + x1) / 2, y0, (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, color, surf); }
  // local frame: x along the building, +z its front
  at(cx, cz, rot = 0) {
    const cs = Math.cos(rot), sn = Math.sin(rot);
    return (kind, x, y, z, w, h, d, color, surf, r = 0) => this.put(kind, cx + x * cs + z * sn, y, cz - x * sn + z * cs, w, h, d, color, surf, rot + r);
  }
  build(group) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    this.meshes = {};
    for (const [kind, list] of Object.entries(this.lists)) {
      const g = solid(kind).clone();
      g.setAttribute('aSurf', new THREE.InstancedBufferAttribute(new Float32Array(list.map(b => b[7])), 1));
      const im = this.meshes[kind] = new THREE.InstancedMesh(g, kitMaterial(kind), list.length);
      list.forEach((b, i) => {
        p.set(b[0], b[1], b[2]); q.setFromAxisAngle(UP, b[8]);
        s.set(Math.max(0.01, b[3]), Math.max(0.01, b[4]), Math.max(0.01, b[5]));
        im.setMatrixAt(i, m.compose(p, q, s));
        im.setColorAt(i, c.setHex(b[6]).multiplyScalar(0.95 + mulberryMix(i * 7919 + 13) * 0.1));
      });
      group.add(im);
    }
    return this;
  }
  // a burnt-out building: roof gone, walls charred; a collapsed one sinks to a stump
  char(tag, collapsed) {
    const parts = this.tagged.get(tag);
    if (!parts) return;
    this.tagged.delete(tag);
    let base = 1e9, top = -1e9;
    for (const [kind, i] of parts) { const b = this.lists[kind][i]; base = Math.min(base, b[1]); if (kind === 'box' || kind === 'taper') top = Math.max(top, b[1] + b[4]); }
    const cut = base + (top - base) * (collapsed ? 0.45 : 0.85);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    for (const [kind, i] of parts) {
      const im = this.meshes[kind], b = this.lists[kind][i];
      const stays = (kind === 'box' || kind === 'taper' || kind === 'cyl' || kind === 'drum') && b[1] < cut - 0.1;
      p.set(b[0], b[1], b[2]); q.setFromAxisAngle(UP, b[8]);
      if (stays) s.set(b[3], Math.min(b[4], cut - b[1]), b[5]); else s.set(0, 0, 0);
      im.setMatrixAt(i, m.compose(p, q, s));
      im.setColorAt(i, c.setHex(b[6]).multiplyScalar(0.3));
      im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true;
    }
  }
}
