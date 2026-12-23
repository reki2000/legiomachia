// Point-sprite particles: dust clouds, blood, sparks. Square pixels on purpose.
import * as THREE from 'three';
import { cosmeticRand } from '../util.js'; // render-only particle jitter

const CAP = 12000;

export class FX {
  constructor(scene) {
    this.pos = new Float32Array(CAP * 3);
    this.vel = new Float32Array(CAP * 3);
    this.col = new Float32Array(CAP * 4);
    this.size = new Float32Array(CAP);
    this.life = new Float32Array(CAP);
    this.max = new Float32Array(CAP);
    this.grow = new Float32Array(CAP);
    this.grav = new Float32Array(CAP);
    this.a0 = new Float32Array(CAP);
    this.head = 0; this.tail = 0; this.used = 0; // live particles sit in ring slots tail .. tail + used
    const g = new THREE.BufferGeometry();
    this.geo = g;
    this.gPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.gCol = new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage);
    this.gSize = new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.gPos);
    g.setAttribute('color', this.gCol);
    g.setAttribute('size', this.gSize);
    this.uScale = { value: 800 };
    const mat = new THREE.ShaderMaterial({
      uniforms: { uScale: this.uScale, uTint: { value: new THREE.Color(1, 1, 1) }, fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 1000 } },
      vertexShader: `
        attribute float size; attribute vec4 color; varying vec4 vC; varying float vFog;
        uniform float uScale;
        void main(){
          vC = color;
          vec4 mv = modelViewMatrix * vec4(position,1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = size <= 0.0 ? 0.0 : clamp(size * uScale / -mv.z, 1.0, 160.0);
          vFog = -mv.z;
          // fade out sprites right in front of the lens
          vC.a *= smoothstep(1.5, 9.0, -mv.z);
        }`,
      fragmentShader: `
        varying vec4 vC; varying float vFog;
        uniform vec3 uTint; uniform vec3 fogColor; uniform float fogNear; uniform float fogFar;
        void main(){
          if (vC.a <= 0.01) discard;
          float f = smoothstep(fogNear, fogFar, vFog);
          gl_FragColor = vec4(mix(vC.rgb * uTint, fogColor, f), vC.a);
        }`,
      transparent: true, depthWrite: false,
    });
    this.mat = mat;
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
    scene.add(this.points);
  }
  setFog(fog) {
    this.mat.uniforms.fogColor.value.copy(fog.color);
    this.mat.uniforms.fogNear.value = fog.near;
    this.mat.uniforms.fogFar.value = fog.far;
  }
  spawn(x, y, z, vx, vy, vz, life, size, grow, grav, r, g, b, a) {
    const i = this.head;
    this.head = (this.head + 1) % CAP;
    if (this.used < CAP) this.used++; else this.tail = this.head;
    const j = i * 3, k = i * 4;
    this.pos[j] = x; this.pos[j + 1] = y; this.pos[j + 2] = z;
    this.vel[j] = vx; this.vel[j + 1] = vy; this.vel[j + 2] = vz;
    this.col[k] = r; this.col[k + 1] = g; this.col[k + 2] = b; this.col[k + 3] = a;
    this.a0[i] = a;
    this.size[i] = size; this.life[i] = life; this.max[i] = life; this.grow[i] = grow; this.grav[i] = grav;
  }
  dust(x, y, z, s = 1) {
    const c = 0.55 + cosmeticRand() * 0.12;
    this.spawn(x + (cosmeticRand() - 0.5) * s, y, z + (cosmeticRand() - 0.5) * s,
      (cosmeticRand() - 0.5) * 0.8, 0.3 + cosmeticRand() * 0.5, (cosmeticRand() - 0.5) * 0.8,
      2.5 + cosmeticRand() * 2, 0.7 * s, 0.7 * s, -0.05, c, c * 0.88, c * 0.68, 0.22);
  }
  dustBurst(x, y, z, n, s = 1) {
    for (let i = 0; i < n; i++) {
      const a = cosmeticRand() * 6.28, sp = (0.5 + cosmeticRand()) * 2 * s;
      const c = 0.52 + cosmeticRand() * 0.1;
      this.spawn(x, y, z, Math.cos(a) * sp, 0.4 + cosmeticRand() * 1.2, Math.sin(a) * sp,
        1.5 + cosmeticRand() * 1.5, 0.5 * s, 0.9 * s, 0.3, c, c * 0.87, c * 0.66, 0.3);
    }
  }
  blood(x, y, z, dx, dz, n) {
    for (let i = 0; i < n; i++) {
      this.spawn(x, y, z,
        dx * (0.5 + cosmeticRand()) + (cosmeticRand() - 0.5) * 1.5, cosmeticRand() * 2, dz * (0.5 + cosmeticRand()) + (cosmeticRand() - 0.5) * 1.5,
        0.5 + cosmeticRand() * 0.4, 0.07, 0, 9.8, 0.45 + cosmeticRand() * 0.15, 0.02, 0.02, 0.95);
    }
  }
  splash(x, y, z, n) {
    for (let i = 0; i < n; i++) {
      const a = cosmeticRand() * 6.28, sp = cosmeticRand() * 2;
      this.spawn(x, y, z, Math.cos(a) * sp, 2 + cosmeticRand() * 3, Math.sin(a) * sp,
        0.6 + cosmeticRand() * 0.4, 0.18, 0.4, 9.8, 0.8, 0.88, 0.95, 0.7);
    }
  }
  sparks(x, y, z, n) {
    for (let i = 0; i < n; i++) {
      this.spawn(x, y, z, (cosmeticRand() - 0.5) * 5, cosmeticRand() * 3, (cosmeticRand() - 0.5) * 5,
        0.18 + cosmeticRand() * 0.15, 0.06, 0, 9.8, 1, 0.9, 0.5, 1);
    }
  }
  // powder smoke rolling out of a muzzle, with a flash at its heart
  powder(x, y, z, dx, dz, n) {
    for (let i = 0; i < n; i++) {
      const s = 1 + cosmeticRand() * 5, c = 0.72 + cosmeticRand() * 0.16;
      this.spawn(x, y, z, dx * s + (cosmeticRand() - 0.5) * 2, 0.2 + cosmeticRand() * 0.9, dz * s + (cosmeticRand() - 0.5) * 2,
        3 + cosmeticRand() * 3, 0.6, 1.0, -0.04, c, c, c * 0.98, 0.42);
      if (i % 4 === 0) this.spawn(x, y, z, dx * s * 2, cosmeticRand(), dz * s * 2, 0.16, 0.6, 1.5, 0, 1, 0.75, 0.3, 0.95);
    }
  }
  fireBurst(x, y, z, n) {
    for (let i = 0; i < n; i++) {
      const a = cosmeticRand() * 6.28, s = 1 + cosmeticRand() * 4;
      this.spawn(x, y, z, Math.cos(a) * s, 1 + cosmeticRand() * 3, Math.sin(a) * s, 0.5 + cosmeticRand() * 0.6, 0.4, 0.6, 1.5, 1, 0.35 + cosmeticRand() * 0.4, 0.08, 0.9);
      if (i % 2) this.spawn(x, y + 0.4, z, Math.cos(a) * s * 0.4, 1.2, Math.sin(a) * s * 0.4, 2.5 + cosmeticRand() * 2, 0.6, 0.8, -0.1, 0.2, 0.18, 0.16, 0.35);
    }
  }
  // boiling oil or water poured from height h: the falling sheet and its steam
  steam(x, y, z, h) {
    for (let i = 0; i < 12; i++) this.spawn(x + (cosmeticRand() - 0.5) * 0.8, h - i * (h - y) / 14, z + (cosmeticRand() - 0.5) * 0.8, 0, -3, 0, 0.7, 0.2, 0.1, 9.8, 0.36, 0.28, 0.14, 0.9);
    for (let i = 0; i < 10; i++) this.spawn(x, y, z, (cosmeticRand() - 0.5) * 3, 0.6 + cosmeticRand(), (cosmeticRand() - 0.5) * 3, 1.6 + cosmeticRand(), 0.5, 0.9, -0.1, 0.92, 0.92, 0.9, 0.3);
  }
  step(dt) {
    const p = this.pos, v = this.vel, L = this.life, c = this.col;
    while (this.used && L[this.tail] <= 0) { this.tail = (this.tail + 1) % CAP; this.used--; }
    for (let k = 0, i = this.tail; k < this.used; k++, i = i + 1 === CAP ? 0 : i + 1) {
      if (L[i] <= 0) continue;
      L[i] -= dt;
      const j = i * 3;
      if (L[i] <= 0) { this.size[i] = 0; c[i * 4 + 3] = 0; continue; }
      v[j + 1] -= this.grav[i] * dt;
      const drag = 1 - Math.min(1, dt * 1.2);
      v[j] *= drag; v[j + 2] *= drag;
      p[j] += v[j] * dt; p[j + 1] += v[j + 1] * dt; p[j + 2] += v[j + 2] * dt;
      this.size[i] += this.grow[i] * dt;
      const t = L[i] / this.max[i];
      c[i * 4 + 3] = this.a0[i] * Math.min(1, t * 2);
    }
  }
  flush() {
    this.points.visible = this.used > 0;
    if (!this.used) return;
    // a stretch that wraps round the ring's end falls back to the whole buffer
    const wraps = this.tail + this.used > CAP, from = wraps ? 0 : this.tail, n = wraps ? CAP : this.used;
    this.geo.setDrawRange(from, n);
    for (const at of [this.gPos, this.gCol, this.gSize]) {
      at.clearUpdateRanges(); at.addUpdateRange(from * at.itemSize, n * at.itemSize);
      at.needsUpdate = true;
    }
  }
}
