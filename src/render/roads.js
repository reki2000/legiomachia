// Roads, streets and squares are part of the ground: they are painted into a mask over the
// whole field and the ground's own material blends them in, so nothing stands proud of the
// grass, crossings run together and the edges wear away instead of ending at a border.
import * as THREE from 'three';
import { smoothstep } from '../util.js';

const N = 2048, HALF = 512, CELL = HALF * 2 / N;
const REACH = 4; // metres of distance field kept either side of a road's edge

// Mask channels, one byte each:
//   r  distance inside the edge, -REACH..REACH     g  wheel ruts
//   b  stone paving                                a  bare earth (the rest keeps some grass)
export class RoadMask {
  constructor() { this.data = new Uint8Array(N * N * 4); this.used = false; }
  put(i, inside, rut, paved, bare) {
    const d = this.data, r = Math.max(0, Math.min(255, (inside / REACH * 0.5 + 0.5) * 255));
    if (r > d[i]) d[i] = r;
    if (rut * 255 > d[i + 1]) d[i + 1] = rut * 255;
    if (paved && inside > -1 && d[i + 2] < 255) d[i + 2] = 255;
    if (bare * 255 > d[i + 3]) d[i + 3] = bare * 255;
  }
  each(x0, z0, x1, z1, f) {
    const c = v => Math.max(0, Math.min(N - 1, Math.floor((v + HALF) / CELL)));
    for (let k = c(z0), k1 = c(z1); k <= k1; k++) for (let i = c(x0), i1 = c(x1); i <= i1; i++) f((k * N + i) * 4, (i + 0.5) * CELL - HALF, (k + 0.5) * CELL - HALF);
    this.used = true;
  }
  // o.paved: stone; o.fade: metres over which each end peters out into the grass ([start, end] or both)
  road(pts, w, o = {}) {
    let total = 0;
    const segs = [], phase = pts[0][0] * 0.7 + pts[0][1] * 0.3;
    for (let k = 0; k + 1 < pts.length; k++) {
      const [ax, az] = pts[k], [bx, bz] = pts[k + 1], len = Math.hypot(bx - ax, bz - az);
      if (len > 1e-6) segs.push([ax, az, (bx - ax) / len, (bz - az) / len, len, total]);
      total += len;
    }
    const hw = w / 2, m = hw + REACH, [f0, f1] = [o.fade || 0].flat().concat([o.fade || 0].flat());
    // wheels keep to one pair of tracks on a lane, two on a wide road
    const tracks = o.paved ? [] : w > 6 ? [w * 0.13, w * 0.13 + 1.5] : [0.75];
    for (const [ax, az, dx, dz, len, s0] of segs) {
      const bx = ax + dx * len, bz = az + dz * len;
      this.each(Math.min(ax, bx) - m, Math.min(az, bz) - m, Math.max(ax, bx) + m, Math.max(az, bz) + m, (i, x, z) => {
        const u = (x - ax) * dx + (z - az) * dz, t = Math.max(0, Math.min(len, u)), s = s0 + t;
        const wander = o.paved ? 0 : Math.sin(s * 0.11 + phase) * 0.16 + Math.sin(s * 0.037 + phase * 2) * 0.22;
        const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
        if (d > m) return;
        const end = Math.min(f0 ? smoothstep(0, f0, s) : 1, f1 ? smoothstep(0, f1, total - s) : 1);
        let inside = hw * (0.25 + 0.75 * end) - d + wander - (1 - end) * 1.6;
        if (o.paved) inside = Math.min(inside, s0 + u, total - s0 - u); // stone ends square
        let rut = 0;
        for (const g of tracks) rut = Math.max(rut, Math.exp(-(((d - g - wander * 0.4) / 0.42) ** 2)));
        if (u < -0.3 || u > len + 0.3) rut = 0; // the neighbouring stretch has them
        const middle = !o.paved && w <= 7.5 ? Math.exp(-((d / 0.45) ** 2)) : 0;
        this.put(i, inside, rut * end * 0.9, o.paved, smoothstep(-0.3, 1.1, inside) * (1 - middle * 0.7) * (0.4 + 0.6 * end));
      });
    }
  }
  // an open place about r across each way: a paved one is laid out square, an earthen one is
  // just ground trodden bare, a lopsided patch thinning out towards the houses
  square(cx, cz, r, o = {}) {
    const hx = r * 0.92, hz = r * 0.8, round = o.paved ? 0.6 : r * 0.5, m = r + 8;
    this.each(cx - m, cz - m, cx + m, cz + m, (i, x, z) => {
      let u = x - cx, v = z - cz;
      if (!o.paved) { const a = u; u += Math.sin(v * 0.13 + cx) * r * 0.12 + v * 0.14; v += Math.sin(a * 0.11 + cz + 1) * r * 0.14 - a * 0.1; }
      const qx = Math.abs(u) - hx + round, qz = Math.abs(v) - hz + round;
      const inside = round - Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) - Math.min(Math.max(qx, qz), 0);
      if (o.paved) { if (inside > -REACH) this.put(i, inside, 0, true, 1); }
      else if (inside > -8) this.put(i, inside * 0.3, 0, false, smoothstep(-2, r * 0.6, inside) * 0.75);
    });
  }

  // blend the mask into a vertex-coloured Lambert material lying on the ground (world = object space)
  applyTo(mat, pal) {
    if (!this.used) return;
    if (!this.tex) {
      this.tex = new THREE.DataTexture(this.data, N, N, THREE.RGBAFormat);
      this.tex.magFilter = THREE.LinearFilter; this.tex.minFilter = THREE.LinearMipmapLinearFilter;
      this.tex.generateMipmaps = true; this.tex.anisotropy = 4; this.tex.needsUpdate = true;
    }
    const uniforms = {
      roadMask: { value: this.tex }, roadCol: { value: new THREE.Color(pal.road) }, rutCol: { value: new THREE.Color(pal.rut) },
      stoneCol: { value: new THREE.Color(pal.paved) }, jointCol: { value: new THREE.Color(pal.curb) },
    };
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position.xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${HEAD}`).replace('#include <color_fragment>', `#include <color_fragment>\n${BLEND}`);
    };
    mat.customProgramCacheKey = () => 'ground-roads';
  }
}

const HEAD = /* glsl */`
varying vec2 vGround;
uniform sampler2D roadMask;
uniform vec3 roadCol, rutCol, stoneCol, jointCol;
float rHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
float rNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rHash(i), rHash(i + vec2(1, 0)), f.x), mix(rHash(i + vec2(0, 1)), rHash(i + vec2(1, 1)), f.x), f.y);
}`;
const BLEND = /* glsl */`
{
  vec4 rm = texture2D(roadMask, vGround / ${(HALF * 2).toFixed(1)} + 0.5);
  float px = max(length(dFdx(vGround)), length(dFdy(vGround)));
  if (rm.r > 0.2) {
    float inside = (rm.r - 0.5) * ${(REACH * 2).toFixed(1)};
    float nearby = 1.0 - smoothstep(0.35, 1.6, px); // fine grain only where it can be resolved
    float broad = rNoise(vGround * 0.23), mid = rNoise(vGround * 0.9 + 17.0), fine = mix(0.5, rNoise(vGround * 3.7 + 5.0), nearby);
    // earth: a ragged edge, thin where grass still holds
    float edge = inside + (broad - 0.5) * 1.3 + (mid - 0.5) * 1.1 + (fine - 0.5) * 0.7;
    float worn = smoothstep(-0.7, 1.1, edge) * mix(0.5, 1.0, smoothstep(0.15, 0.85, rm.a + (fine - 0.5) * 0.5));
    vec3 earth = roadCol * (0.9 + 0.12 * broad + 0.1 * fine);
    earth = mix(earth, rutCol, rm.g * (0.3 + 0.35 * mid));
    // paving: slabs in staggered courses, laid flush
    vec2 q = vGround / vec2(1.15, 0.8); q.x += 0.5 * mod(floor(q.y), 2.0);
    vec2 cell = floor(q), e = min(fract(q), 1.0 - fract(q)) * vec2(1.15, 0.8);
    float joint = (1.0 - smoothstep(0.02, 0.07 + px, min(e.x, e.y))) * (1.0 - smoothstep(0.08, 0.35, px));
    vec3 stone = stoneCol * (0.96 + 0.1 * (rHash(cell) - 0.5) * nearby + 0.06 * (broad - 0.5));
    stone = mix(stone, jointCol, joint * 0.5);
    float laid = smoothstep(-0.15, 0.25 + px, inside + (mid - 0.5) * 0.35);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(earth, stone, rm.b), mix(worn * 0.88, laid * 0.92, rm.b));
  }
}`;
