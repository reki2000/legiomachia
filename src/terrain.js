import * as THREE from 'three';
import { smoothstep, rand, setSeed } from './util.js';
import { F_LADDER } from './sim/stage.js';

// The current stage provides the height field. Everything that stands on the
// ground asks these functions.
let STAGE = null;
export function setStage(s) { STAGE = s; }
export function getStage() { return STAGE; }

// walkable floor (terrain, walls, bridges, ladders...)
export function groundHeight(x, z) { return STAGE.floorAt(x, z); }
export function terrainHeight(x, z) { return STAGE.terrain(x, z); }
// floor under a point at height y: lets bodies falling beside a wall pass its face
export function floorBelow(x, z, y) {
  const f = STAGE.floorAt(x, z);
  if (y >= f - 0.6) return f;
  return STAGE.terrain(x, z);
}
export function waterLevel() { return STAGE.hasWater ? STAGE.WL : -1e9; }
// where a living body stands: on the floor, or treading water when it is deep
export function standHeight(x, z) {
  const f = STAGE.floorAt(x, z);
  if (STAGE.hasWater && STAGE.WL - f > 1.3) return STAGE.WL - 1.3;
  return f;
}
export function isLadder(x, z) { return (STAGE.flagAt(x, z) & F_LADDER) !== 0; }

export const WORLD_HALF = 500;

// Era-aware ground palettes for paved city streets, town yards, and country roads.
// Stone-paved cities (Rome, Greece, Ottoman, Carthage, medieval/late EU, China, Korea,
// India, Aztec) get distinct flagstone/cobble hues; Japan/early-EU/Mongol and rural
// villages/farmland use packed earth/gravel.
const GROUND_PAL = {
  rome:     { stone: true,  paved: 0x9e9484, curb: 0x6d6558, yard: 0xaa9678, road: 0xa28c68, rut: 0x7c6849, verge: 0x65543a },
  greece:   { stone: true,  paved: 0xbcb5a4, curb: 0x868072, yard: 0xb4a488, road: 0xaa9774, rut: 0x847355, verge: 0x6b5d44 },
  ottoman:  { stone: true,  paved: 0xab9f8d, curb: 0x766c5d, yard: 0xad9b7d, road: 0xa28e6c, rut: 0x7c6b4e, verge: 0x64553d },
  carthage: { stone: true,  paved: 0xbca98a, curb: 0x86765a, yard: 0xbaa37f, road: 0xb49c74, rut: 0x8b7654, verge: 0x705e42 },
  japan:    { stone: false, paved: 0x9b8d75, curb: 0x6a5f4d, yard: 0xa49275, road: 0x988464, rut: 0x746348, verge: 0x5d4f38 },
  china:    { stone: true,  paved: 0x989388, curb: 0x68645b, yard: 0xa69478, road: 0x9a8666, rut: 0x76654a, verge: 0x5f503a },
  korea:    { stone: true,  paved: 0x9a958a, curb: 0x6a665d, yard: 0xa79579, road: 0x9a8767, rut: 0x76664b, verge: 0x5f513b },
  eu1:      { stone: false, paved: 0x8e7c60, curb: 0x5f513c, yard: 0x9c8768, road: 0x917b5a, rut: 0x6e5c41, verge: 0x574832 },
  eu2:      { stone: true,  paved: 0x969084, curb: 0x676259, yard: 0xa59376, road: 0x988362, rut: 0x746247, verge: 0x5d4e37 },
  eu3:      { stone: true,  paved: 0x949086, curb: 0x64615a, yard: 0xa49377, road: 0x978364, rut: 0x736248, verge: 0x5c4e38 },
  mongol:   { stone: false, paved: 0x928063, curb: 0x62543e, yard: 0x9f8b6c, road: 0x96805e, rut: 0x726044, verge: 0x5b4c35 },
  india:    { stone: true,  paved: 0xaa8c72, curb: 0x785e49, yard: 0xb19574, road: 0xa48766, rut: 0x7e6549, verge: 0x665039 },
  aztec:    { stone: true,  paved: 0xa59d8d, curb: 0x726b5f, yard: 0xac9b7e, road: 0x9e8b6c, rut: 0x79694f, verge: 0x62543e },
};

export function buildTerrain(scene, stage) {
  setSeed(99);
  const group = new THREE.Group();
  const pal = GROUND_PAL[stage.arch] || GROUND_PAL.rome;
  const seg = 250;
  const geo = new THREE.PlaneGeometry(WORLD_HALF * 2, WORLD_HALF * 2, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const grass = new THREE.Color(0x6f8a3c), dry = new THREE.Color(0x9c9a55), dirt = new THREE.Color(0x8a7048);
  const rock = new THREE.Color(0x8a7f70), rockDark = new THREE.Color(0x625a50), rockWarm = new THREE.Color(0xa68560), rockPale = new THREE.Color(0xb2a58e);
  const mud = new THREE.Color(0x5a4a34), sand = new THREE.Color(0xb0a070), paved = new THREE.Color(pal.paved);
  const yardCol = new THREE.Color(pal.yard);
  const wheat = new THREE.Color(0xb8a258), loam = new THREE.Color(0x755c3c), fallow = new THREE.Color(0x7e9044);
  const c = new THREE.Color(), tmp = new THREE.Color();
  const hash2 = (a, b) => {
    const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  // Collect house/warehouse footprints once so any stage with buildings turns the ground
  // between houses into packed-earth yard rather than meadow grass.
  const houses = [];
  let hx0 = 1e9, hz0 = 1e9, hx1 = -1e9, hz1 = -1e9;
  for (const s of stage.structs) {
    if (s.type !== 'house' && s.type !== 'warehouse') continue;
    houses.push(s);
    if (s.x0 < hx0) hx0 = s.x0;
    if (s.z0 < hz0) hz0 = s.z0;
    if (s.x1 > hx1) hx1 = s.x1;
    if (s.z1 > hz1) hz1 = s.z1;
  }
  const hasHouses = houses.length > 0;
  hx0 -= 30; hz0 -= 30; hx1 += 30; hz1 += 30;
  const showFields = stage.id === 'field' || stage.id === 'hills';
  const fieldCos = Math.cos(0.32), fieldSin = Math.sin(0.32);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = stage.terrain(x, z);
    pos.setY(i, h);
    const gx = (stage.terrain(x + 2, z) - stage.terrain(x - 2, z)) * 0.25;
    const gz = (stage.terrain(x, z + 2) - stage.terrain(x, z - 2)) * 0.25;
    const slope = Math.hypot(gx, gz);
    const n = Math.sin(x * 0.07) * Math.cos(z * 0.05) + Math.sin(x * 0.013 + z * 0.02);
    c.copy(grass).lerp(dry, 0.5 + 0.35 * n);
    // farmland patchwork outside the central battlefield on open/hilly plains
    if (showFields && slope < 0.28) {
      const r = Math.hypot(x, z);
      const fm = smoothstep(stage.flatR * 0.82, stage.flatR * 1.12, r) * smoothstep(0.28, 0.14, slope);
      if (fm > 0.01) {
        const u = x * fieldCos - z * fieldSin, v = x * fieldSin + z * fieldCos;
        const cu = Math.floor(u / 62), cv = Math.floor(v / 48);
        const hval = hash2(cu, cv);
        const edge = Math.min(Math.abs(((u % 62) + 62) % 62 - 31) / 31, Math.abs(((v % 48) + 48) % 48 - 24) / 24);
        const patch = smoothstep(0.96, 0.84, edge);
        if (hval < 0.34) tmp.copy(wheat);
        else if (hval < 0.62) tmp.copy(loam);
        else tmp.copy(fallow);
        const furrow = hval < 0.62 ? Math.sin((hval < 0.34 ? u : v) * 1.3) * 0.05 : 0;
        tmp.multiplyScalar(1 + furrow);
        c.lerp(tmp, fm * patch * 0.58);
      }
    }
    const trample = Math.max(0, 1 - Math.abs(z) / 90) * Math.max(0, 1 - Math.abs(x) / (170 * stage.S));
    c.lerp(dirt, trample * 0.55 + rand() * 0.12);
    // slope-based scree & exposed rock on hillsides and cliffs
    if (slope > 0.16) {
      c.lerp(dirt, smoothstep(0.16, 0.36, slope) * 0.35);
      if (stage.rings && slope > 0.25) {
        const cf = smoothstep(0.25, 0.58, slope);
        const strata = Math.sin(h * 0.85 + x * 0.03) * 0.5 + 0.5;
        tmp.copy(rockDark).lerp(rock, strata * 0.75).lerp(rockPale, 0.15);
        c.lerp(tmp, cf * 0.9);
      } else {
        c.lerp(rock, smoothstep(0.28, 0.68, slope) * 0.82);
      }
    }
    // subtle ground verge darkening under country roads (crisp bordered roads sit on top)
    let road = 0;
    if (stage.river && stage.id !== 'farmland') {
      for (const b of stage.bridges) {
        const w = b.width * 0.5 + 2.2;
        const dx = Math.abs(x - b.cx - Math.sin(z * 0.018) * 3 * smoothstep(18, 90, Math.abs(z - b.zc)));
        road = Math.max(road, smoothstep(w + 3.2, w - 0.5, dx) * smoothstep(260, 190, Math.abs(z)));
      }
      if (stage.river.fordHalf > 0 && stage.river.fordHalf < 1000) {
        const fx = stage.river.fordX;
        const dx = Math.abs(x - fx - Math.sin(z * 0.022) * 4 * smoothstep(16, 80, Math.abs(z - stage.riverZ(fx))));
        road = Math.max(road, smoothstep(8.5, 3.5, dx) * smoothstep(210, 150, Math.abs(z)) * 0.72);
      }
    } else if (stage.forestLanes) {
      for (const l of stage.forestLanes) {
        const dx = Math.abs(x - l - 4 * Math.sin(z * 0.08));
        road = Math.max(road, smoothstep(5.5, 2.2, dx) * smoothstep(150, 90, Math.abs(z)) * 0.75);
      }
    } else if (stage.wallpass) {
      const dx = Math.abs(x - Math.sin(z * 0.015) * 4 * smoothstep(24, 120, Math.abs(z - 18)));
      road = Math.max(road, smoothstep(7.5, 3.5, dx) * smoothstep(260, 180, Math.abs(z)));
    } else if (stage.id === 'field' || stage.id === 'hills') {
      const rx = -38 + Math.sin(z * 0.011 + 0.4) * 18;
      road = Math.max(road, smoothstep(6.2, 2.8, Math.abs(x - rx)) * 0.65);
    }
    if (road > 0.01) c.lerp(dirt, road * 0.35);

    if (stage.hasWater) {
      const d = stage.WL - h;
      if (d > -0.6) c.lerp(sand, smoothstep(-0.6, 0.1, d));
      if (d > 0.3) c.lerp(mud, smoothstep(0.3, 1.5, d));
    }
    // town ground between houses: packed-earth yard rather than meadow; grass stays outside
    if (hasHouses && x >= hx0 && x <= hx1 && z >= hz0 && z <= hz1) {
      let minD = 1e9;
      for (let k = 0; k < houses.length; k++) {
        const s = houses[k];
        const dx = x < s.x0 ? s.x0 - x : (x > s.x1 ? x - s.x1 : 0);
        const dz = z < s.z0 ? s.z0 - z : (z > s.z1 ? z - s.z1 : 0);
        const d2 = dx * dx + dz * dz;
        if (d2 < minD) minD = d2;
      }
      const dist = Math.sqrt(minD);
      let yardF = smoothstep(23, 8, dist);
      if (stage.id === 'village') {
        // continuous village earth across alleys & skipped lots; grass only outside perimeter
        const vx = smoothstep(148, 128, Math.abs(x));
        const vz = smoothstep(-122, -104, z) * smoothstep(142, 124, z);
        yardF = Math.max(yardF, vx * vz);
      }
      if (yardF > 0.01 && (!stage.hasWater || h > stage.WL + 0.35)) {
        tmp.copy(yardCol).lerp(dirt, 0.14 + 0.12 * n);
        c.lerp(tmp, yardF * 0.94);
      }
    }
    if (stage.city && stage.insideCity(x, z)) {
      if (stage.wallpass) {
        // muster yard directly behind the pass gate
        const ap = smoothstep(28 * stage.S, 14 * stage.S, Math.abs(x)) * smoothstep(52 * stage.S, 24, z) * smoothstep(16, 21, z);
        if (ap > 0.01) c.lerp(yardCol, ap * 0.82);
      } else {
        // walled city wards (siege / firestorm): strong era-aware stone paving or packed earth
        const cityCol = pal.stone ? paved : yardCol;
        tmp.copy(cityCol).lerp(yardCol, 0.18 + 0.12 * n);
        c.lerp(tmp, 0.92);
      }
    }
    if (stage.harbor) {
      const Hb = stage.harbor, s = z - stage.shoreZ(x), d = stage.basinD(x, z);
      c.lerp(sand, smoothstep(30, 8, s) * smoothstep(-2, 6, d - 20) * 0.8);
      const quay = smoothstep(24, 12, d) * smoothstep(-4, 6, s);
      const town = Math.abs(x) < Hb.townX + 6 && z > Hb.townZ0 - 6 && z < Hb.townZ1 + 6;
      if (town) c.lerp(yardCol, 0.86);
      if (quay > 0.01) c.lerp(paved, quay * 0.94);
    }
    if (stage.coastal) {
      const s = z - stage.coastalShoreZ(x);
      c.lerp(sand, smoothstep(68, 12, s) * 0.88);
      const lg = stage.coastal.lagoon;
      const q = Math.hypot((x - lg.x) / lg.rx, (z - lg.z) / lg.rz);
      if (q < 1.35) c.lerp(sand, smoothstep(1.35, 0.9, q) * 0.55);
    }
    if (stage.canyon || stage.id === 'canyon') {
      const wallF = Math.max(smoothstep(1.5, 9, h), smoothstep(0.32, 0.72, slope));
      if (wallF > 0.01) {
        const strata = Math.sin(h * 0.85 + Math.sin(z * 0.04) * 0.9) * 0.5 + 0.5;
        const fine = Math.sin(h * 2.3 + x * 0.03) * 0.5 + 0.5;
        tmp.copy(rockDark).lerp(rockWarm, strata).lerp(rockPale, fine * 0.35);
        c.lerp(tmp, wallF * 0.88);
      }
    }
    c.multiplyScalar(0.92 + rand() * 0.12);
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const mesh = new THREE.Mesh(geo, mat);
  group.add(mesh);
  buildGroundPaint(group, stage);
  buildRoadsAndSquares(group, stage, pal);

  const deepSea = new THREE.Color(0x1f4b6e), deepRiv = new THREE.Color(0x255675);
  const shallowCol = new THREE.Color(0x4d8fa0), foamCol = new THREE.Color(0xdce8ec);
  const colorWater = (wg, deepC, isSea, ox = 0, oz = 0) => {
    const wp = wg.attributes.position;
    const wc = new Float32Array(wp.count * 3);
    const colW = new THREE.Color();
    for (let i = 0; i < wp.count; i++) {
      const x = wp.getX(i) + ox, z = wp.getZ(i) + oz;
      const inBounds = Math.abs(x) < WORLD_HALF - 2 && Math.abs(z) < WORLD_HALF - 2;
      const d = inBounds ? stage.WL - stage.terrain(x, z) : 8;
      const sh = smoothstep(isSea ? 4.2 : 2.6, 0.25, d);
      const n = 0.75 + 0.25 * Math.sin(x * 0.17 + z * 0.13);
      let foam = smoothstep(0.42, 0.02, d) * 0.74 * n;
      if (isSea && inBounds && stage.harbor) {
        const bd = Math.abs(stage.basinD(x, z));
        if (bd < 4.5 && !stage.harborMouth(x, z)) foam = Math.max(foam, smoothstep(4.5, 0.8, bd) * 0.38 * n);
      }
      colW.copy(deepC).lerp(shallowCol, sh).lerp(foamCol, foam);
      wc[i * 3] = colW.r; wc[i * 3 + 1] = colW.g; wc[i * 3 + 2] = colW.b;
    }
    wg.setAttribute('color', new THREE.BufferAttribute(wc, 3));
    wg.computeVertexNormals();
  };

  if (stage.harbor || stage.coastal) {
    // open sea out to the horizon; concentrate vertices near coast/basin/lagoon for crisp depth & foam
    const SEA = 2600;
    const shoreRef = stage.harbor ? stage.harbor.shore : stage.coastal.shore;
    const wg = new THREE.PlaneGeometry(SEA * 2, SEA, 88, 48);
    wg.rotateX(-Math.PI / 2);
    const wp = wg.attributes.position;
    const mapX = u => {
      const a = Math.abs(u), s = Math.sign(u);
      if (a <= 0.72) return s * (a / 0.72) * WORLD_HALF;
      const t = (a - 0.72) / 0.28;
      return s * (WORLD_HALF + t * t * (SEA - WORLD_HALF));
    };
    const mapZ = v => {
      const northZ = stage.coastal ? 40 : 20;
      if (v <= 0.62) return northZ - (v / 0.62) * (northZ + 260);
      const t = (v - 0.62) / 0.38;
      return -260 - t * t * (SEA - 260);
    };
    for (let i = 0; i < wp.count; i++) {
      const u = wp.getX(i) / SEA;
      const v = (wp.getZ(i) + SEA / 2) / SEA;
      const x = mapX(u);
      let z = mapZ(1 - v);
      if (z > shoreRef + 10 && Math.abs(x) > WORLD_HALF) z = shoreRef + 10;
      wp.setX(i, x); wp.setZ(i, z);
    }
    colorWater(wg, deepSea, true);
    const wmat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.84, flatShading: true });
    const water = new THREE.Mesh(wg, wmat);
    water.position.y = stage.WL;
    water.renderOrder = 1;
    group.add(water);
    group.userData.water = water;
  } else if (stage.pond) {
    const Pd = stage.pond;
    const wg = new THREE.PlaneGeometry(Pd.rx * 3.2, Pd.rz * 3.2, 16, 16);
    wg.rotateX(-Math.PI / 2);
    colorWater(wg, deepRiv, false, Pd.x, Pd.z);
    const wmat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.82, flatShading: true });
    const water = new THREE.Mesh(wg, wmat);
    water.position.set(Pd.x, stage.WL, Pd.z);
    water.renderOrder = 1;
    group.add(water);
    group.userData.water = water;
  } else if (stage.hasWater) {
    const wg = new THREE.PlaneGeometry(WORLD_HALF * 2, 60, 96, 10);
    wg.rotateX(-Math.PI / 2);
    const wp = wg.attributes.position;
    for (let i = 0; i < wp.count; i++) wp.setZ(i, wp.getZ(i) + stage.riverZ(wp.getX(i)));
    colorWater(wg, deepRiv, false);
    const wmat = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.82, flatShading: true });
    const water = new THREE.Mesh(wg, wmat);
    water.position.y = stage.WL;
    water.renderOrder = 1;
    group.add(water);
    group.userData.water = water;
  }

  buildScenery(group, stage);
  scene.add(group);
  return { group, ground: mesh };
}

// Ground paint (siege, farmland): terrain-conforming field patches and hedge ribbons,
// lifted a few cm off the ground with a polygon offset so they never z-fight the height field.
// Road ribbons (color 0x8f7350) are upgraded in buildRoadsAndSquares with crisp verges and ruts.
function buildGroundPaint(group, stage) {
  const GP = stage.groundPaint;
  if (!GP) return;
  const mat = c => new THREE.MeshLambertMaterial({ color: c, flatShading: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const ribbonGeo = (pts, w) => {
    const P = [];
    for (let k = 0; k + 1 < pts.length; k++) {
      const ax = pts[k][0], az = pts[k][1], bx = pts[k + 1][0], bz = pts[k + 1][1];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 3));
      for (let i = k ? 1 : 0; i <= n; i++) P.push([ax + (bx - ax) * i / n, az + (bz - az) * i / n]);
    }
    const pos = new Float32Array(P.length * 6);
    for (let i = 0; i < P.length; i++) {
      const [x, z] = P[i];
      const [qx, qz] = P[Math.max(0, i - 1)], [nx, nz] = P[Math.min(P.length - 1, i + 1)];
      let dx = nx - qx, dz = nz - qz;
      const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
      const px = -dz * w / 2, pz = dx * w / 2;
      pos.set([x + px, stage.terrain(x + px, z + pz) + 0.07, z + pz], i * 6);
      pos.set([x - px, stage.terrain(x - px, z - pz) + 0.07, z - pz], i * 6 + 3);
    }
    const idx = [];
    for (let i = 0; i + 1 < P.length; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  for (const r of GP.ribbons) {
    if (r.color === 0x8f7350) continue; // rendered with crisp verges/ruts in buildRoadsAndSquares
    const m = new THREE.Mesh(ribbonGeo(r.pts, r.w), mat(r.color));
    m.renderOrder = 1;
    group.add(m);
  }
  for (const p of GP.patches) {
    const g = new THREE.PlaneGeometry(p.w, p.d, Math.max(2, Math.round(p.w / 7)), Math.max(2, Math.round(p.d / 7)));
    g.rotateX(-Math.PI / 2); g.rotateY(p.rot);
    const pa = g.attributes.position;
    for (let i = 0; i < pa.count; i++) pa.setY(i, stage.terrain(p.cx + pa.getX(i), p.cz + pa.getZ(i)) + 0.06);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat(p.color));
    m.position.set(p.cx, 0, p.cz);
    m.renderOrder = 1;
    group.add(m);
  }
}

// Crisp bordered roads, town streets, and paved/packed-earth squares merged into one static
// vertex-colored mesh (zero per-frame cost, 1 draw call). Each road has a 6-point cross-section
// (dark verge/curb -> wheel rut/gutter -> crown -> wheel rut/gutter -> dark verge/curb).
function buildRoadsAndSquares(group, stage, pal) {
  const pos = [], col = [];
  const cEdge = new THREE.Color(), cRut = new THREE.Color(), cMid = new THREE.Color(), tmp = new THREE.Color();
  const pushTri = (ax, ay, az, bx, by, bz, cx, cy, cz, colA, colB, colC) => {
    pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    col.push(colA.r, colA.g, colA.b, colB.r, colB.g, colB.b, colC.r, colC.g, colC.b);
  };
  const shade = (x, z) => 0.95 + 0.09 * (0.5 + 0.5 * Math.sin(x * 0.13 + z * 0.17));

  // Bordered terrain-conforming ribbon: paved=true uses era stone + curb; paved=false uses packed earth + wheel ruts
  const addRibbon = (pts, w, paved = false, lift = 0.075) => {
    if (pts.length < 2) return;
    const P = [];
    for (let k = 0; k + 1 < pts.length; k++) {
      const ax = pts[k][0], az = pts[k][1], bx = pts[k + 1][0], bz = pts[k + 1][1];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 4));
      for (let i = k ? 1 : 0; i <= n; i++) P.push([ax + (bx - ax) * i / n, az + (bz - az) * i / n]);
    }
    if (P.length < 2) return;
    cMid.setHex(paved ? pal.paved : pal.road);
    cRut.setHex(paved ? pal.paved : pal.rut);
    if (paved) cRut.multiplyScalar(0.92);
    cEdge.setHex(paved ? pal.curb : pal.verge);
    const offs = [-0.5, -0.37, -0.17, 0.17, 0.37, 0.5];
    const cols = [cEdge, cRut, cMid, cMid, cRut, cEdge];
    const rows = [];
    for (let i = 0; i < P.length; i++) {
      const [x, z] = P[i];
      const [qx, qz] = P[Math.max(0, i - 1)], [nx, nz] = P[Math.min(P.length - 1, i + 1)];
      let dx = nx - qx, dz = nz - qz;
      const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
      const px = -dz * w, pz = dx * w;
      const sh = shade(x, z);
      const row = [];
      for (let j = 0; j < offs.length; j++) {
        const vx = x + px * offs[j], vz = z + pz * offs[j];
        const vy = stage.terrain(vx, vz) + lift;
        const cc = tmp.copy(cols[j]).multiplyScalar(sh).clone();
        row.push([vx, vy, vz, cc]);
      }
      rows.push(row);
    }
    for (let i = 0; i + 1 < rows.length; i++) {
      const r0 = rows[i], r1 = rows[i + 1];
      for (let j = 0; j < offs.length - 1; j++) {
        const a = r0[j], b = r0[j + 1], c = r1[j], d = r1[j + 1];
        pushTri(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], a[3], b[3], c[3]);
        pushTri(b[0], b[1], b[2], d[0], d[1], d[2], c[0], c[1], c[2], b[3], d[3], c[3]);
      }
    }
  };

  // Bordered terrain-conforming circular/polygonal square or plaza with a crisp curb/verge rim
  // and a subtle inner ring so larger squares do not read as a flat single-tone disk.
  const addSquare = (cx, cz, r, paved = false, segs = 20, lift = 0.068) => {
    cMid.setHex(paved ? pal.paved : pal.road);
    cRut.setHex(paved ? pal.paved : pal.rut);
    if (paved) cRut.multiplyScalar(0.93);
    cEdge.setHex(paved ? pal.curb : pal.verge);
    const ri = Math.max(1, r - Math.min(1.8, r * 0.14));
    const rm = ri * 0.56;
    const cy = stage.terrain(cx, cz) + lift;
    const cCenter = cMid.clone().multiplyScalar(1.04);
    const mid = [], inner = [], outer = [];
    for (let k = 0; k < segs; k++) {
      const a = (k / segs) * Math.PI * 2;
      const cs = Math.cos(a), sn = Math.sin(a);
      const mx = cx + cs * rm, mz = cz + sn * rm;
      const ix = cx + cs * ri, iz = cz + sn * ri;
      const ox = cx + cs * r, oz = cz + sn * r;
      const sh = shade(ix, iz);
      mid.push([mx, stage.terrain(mx, mz) + lift, mz, cRut.clone().multiplyScalar(sh)]);
      inner.push([ix, stage.terrain(ix, iz) + lift, iz, cMid.clone().multiplyScalar(sh)]);
      outer.push([ox, stage.terrain(ox, oz) + lift, oz, cEdge.clone().multiplyScalar(sh)]);
    }
    for (let k = 0; k < segs; k++) {
      const k2 = (k + 1) % segs;
      const m0 = mid[k], m1 = mid[k2], a = inner[k], b = inner[k2], c = outer[k], d = outer[k2];
      pushTri(cx, cy, cz, m1[0], m1[1], m1[2], m0[0], m0[1], m0[2], cCenter, m1[3], m0[3]);
      pushTri(m0[0], m0[1], m0[2], m1[0], m1[1], m1[2], a[0], a[1], a[2], m0[3], m1[3], a[3]);
      pushTri(m1[0], m1[1], m1[2], b[0], b[1], b[2], a[0], a[1], a[2], m1[3], b[3], a[3]);
      pushTri(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], a[3], b[3], c[3]);
      pushTri(b[0], b[1], b[2], d[0], d[1], d[2], c[0], c[1], c[2], b[3], d[3], c[3]);
    }
  };

  const samplePts = (z0, z1, step, xFn) => {
    const pts = [];
    for (let z = z0; z <= z1; z += step) pts.push([xFn(z), z]);
    if (pts.length && pts[pts.length - 1][1] < z1 - 0.5) pts.push([xFn(z1), z1]);
    return pts;
  };

  const S = stage.S;
  const cityPaved = pal.stone;

  // Upgrade road ribbons from stage.groundPaint (siege castle road/spur, farmland country lanes)
  if (stage.groundPaint && stage.groundPaint.ribbons) {
    for (const r of stage.groundPaint.ribbons) {
      if (r.color === 0x8f7350) addRibbon(r.pts, r.w * 1.15, false, 0.075);
    }
  }

  // Stage-specific streets, squares, and country roads
  if (stage.rings && stage.corridors) {
    // Siege / firestorm: era-aware paved or gravel avenues inside the walls (gate 1 -> gate 2 -> gate 3);
    // gate 1's outer approach is already drawn from stage.groundPaint.ribbons
    for (let i = 1; i < stage.corridors.length; i++) {
      const [x0, z0, x1, z1] = stage.corridors[i];
      addRibbon([[x0, z0], [x1, z1]], 5.6, cityPaved, 0.08);
    }
  } else if (stage.harbor) {
    const Hb = stage.harbor, sq = Hb.square;
    addSquare(sq.x, sq.z, sq.r - 0.5, cityPaved, 24, 0.068);
    addRibbon([[0, Hb.zN + 2], [0, sq.z - sq.r + 1.2]], 10.5 * S, cityPaved, 0.076);
    addRibbon([[0, sq.z + sq.r - 1.2], [0, Hb.townZ1 + 32]], 10.5 * S, cityPaved, 0.076);
    addRibbon([[-Hb.townX - 8, Math.round(42 * S)], [Hb.townX + 8, Math.round(42 * S)]], 6.8 * S, cityPaved, 0.076);
    addRibbon([[-Hb.townX, Hb.zN + 4.5], [Hb.townX, Hb.zN + 4.5]], 7.5, cityPaved, 0.074);
  } else if (stage.id === 'village') {
    const sq = stage.villageSquare || { x: 0, z: 10, r: 24 };
    addSquare(sq.x, sq.z, sq.r, false, 24, 0.068);
    // Main north-south street meets the square rim instead of cutting across it
    addRibbon([[0, -175], [0, sq.z - sq.r + 1.0]], 8.4, false, 0.076);
    addRibbon([[0, sq.z + sq.r - 1.0], [0, 180]], 8.4, false, 0.076);
    // Main cross street and secondary lanes running between the 17 m house rows
    addRibbon([[-146, 52], [142, 52]], 6.2, false, 0.076);
    addRibbon([[-84, -37.75], [84, -37.75]], 3.2, false, 0.074);
    addRibbon([[-84, 13.25], [sq.x - sq.r + 1.0, 13.25]], 3.2, false, 0.074);
    addRibbon([[sq.x + sq.r - 1.0, 13.25], [84, 13.25]], 3.2, false, 0.074);
    addRibbon([[-134, 81.25], [128, 81.25]], 3.2, false, 0.074);
    for (const lx of [-69.5, -35.5, 32.5, 66.5]) {
      addRibbon([[lx, -104], [lx, 126]], 3.0, false, 0.074);
    }
  } else if (stage.id === 'farmland') {
    // Packed-earth hamlet crossroads/squares where the country lanes meet the four hamlets
    for (const [hx, hz] of [[0, 34 * S], [-112 * S, -42 * S], [114 * S, 44 * S], [-96 * S, 86 * S]]) {
      addSquare(hx, hz, 12.5, false, 16, 0.068);
    }
  } else if (stage.wallpass) {
    const rx = z => Math.sin(z * 0.015) * 4 * smoothstep(24, 120, Math.abs(z - 18));
    addRibbon(samplePts(-260, 260, 10, rx), 7.2, cityPaved, 0.076);
    // short packed-earth tracks behind the wall to the garrison barracks
    addRibbon([[-42 * S, 44 * S], [42 * S, 44 * S]], 4.8, false, 0.072);
  } else if (stage.river) {
    for (const b of stage.bridges) {
      const rx = z => b.cx + Math.sin(z * 0.018) * 3 * smoothstep(18, 90, Math.abs(z - b.zc));
      addRibbon(samplePts(-255, b.z0 + 1, 10, rx), b.width + 1.8, false, 0.075);
      addRibbon(samplePts(b.z1 - 1, 255, 10, rx), b.width + 1.8, false, 0.075);
    }
    if (stage.river.fordHalf > 0 && stage.river.fordHalf < 1000) {
      const fx = stage.river.fordX, rz = stage.riverZ(fx), rh = stage.river.half + 2;
      const rx = z => fx + Math.sin(z * 0.022) * 4 * smoothstep(16, 80, Math.abs(z - rz));
      addRibbon(samplePts(-210, rz - rh, 10, rx), 6.0, false, 0.075);
      addRibbon(samplePts(rz + rh, 210, 10, rx), 6.0, false, 0.075);
    }
  } else if (stage.forestLanes) {
    for (const l of stage.forestLanes) {
      addRibbon(samplePts(-145, 145, 7, z => l + 4 * Math.sin(z * 0.08)), 5.0, false, 0.075);
    }
  } else if (stage.id === 'field' || stage.id === 'hills') {
    addRibbon(samplePts(-370, 370, 12, z => -38 + Math.sin(z * 0.011 + 0.4) * 18), 6.6, false, 0.075);
  }

  if (!pos.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({
    vertexColors: true, flatShading: true, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.renderOrder = 1;
  group.add(mesh);
}

function mergeGeos(list) {
  const nonIdx = list.map(g => (g.index ? g.toNonIndexed() : g));
  let total = 0;
  for (const g of nonIdx) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  let off = 0;
  for (const g of nonIdx) {
    pos.set(g.attributes.position.array, off);
    off += g.attributes.position.array.length;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.computeVertexNormals();
  return out;
}

export function makeTreeGeos() {
  const trunk = new THREE.CylinderGeometry(0.24, 0.38, 2.8, 4, 1, true).translate(0, 1.4, 0);
  const pine = mergeGeos([
    new THREE.ConeGeometry(2.1, 4.2, 5, 1, true).translate(0, 4.1, 0),
    new THREE.ConeGeometry(1.4, 3.6, 5, 1, true).translate(0, 6.4, 0),
  ]);
  const cypress = new THREE.ConeGeometry(1.05, 8.4, 5, 1, true).translate(0, 5.1, 0);
  const foliage = mergeGeos([
    new THREE.OctahedronGeometry(1.9, 0),
    new THREE.OctahedronGeometry(1.35, 0).translate(0.95, -0.35, 0.45),
  ]);
  return { trunk, pine, cypress, foliage };
}

function buildDryStoneWalls(group, stage, keepOut) {
  if (stage.id !== 'field' && stage.id !== 'hills') return;
  const fieldCos = Math.cos(0.32), fieldSin = Math.sin(0.32);
  const segs = [];
  const addLine = (u0, v0, u1, v1) => {
    const len = Math.hypot(u1 - u0, v1 - v0);
    const n = Math.max(1, Math.round(len / 12));
    const du = (u1 - u0) / n, dv = (v1 - v0) / n;
    const dx = du * fieldCos + dv * fieldSin;
    const dz = -du * fieldSin + dv * fieldCos;
    const yaw = Math.atan2(dx, dz);
    const segLen = Math.hypot(dx, dz) + 0.15;
    for (let k = 0; k < n; k++) {
      if (rand() < 0.12) continue;
      const u = u0 + du * (k + 0.5), v = v0 + dv * (k + 0.5);
      const x = u * fieldCos + v * fieldSin;
      const z = -u * fieldSin + v * fieldCos;
      if (Math.abs(x) > WORLD_HALF * 0.85 || Math.abs(z) > WORLD_HALF * 0.85) continue;
      if (keepOut(x, z)) continue;
      const r = Math.hypot(x, z);
      if (r < stage.flatR * 0.92 || r > stage.flatR + 210) continue;
      const gx = (stage.terrain(x + 2, z) - stage.terrain(x - 2, z)) * 0.25;
      const gz = (stage.terrain(x, z + 2) - stage.terrain(x, z - 2)) * 0.25;
      if (Math.hypot(gx, gz) > 0.24) continue;
      segs.push([x, stage.terrain(x, z) + 0.32, z, 0.55 + rand() * 0.15, 0.85 + rand() * 0.22, segLen, yaw]);
    }
  };
  for (let cu = -6; cu <= 6; cu++) {
    for (let cv = -8; cv <= 8; cv++) {
      const u0 = cu * 62, v0 = cv * 48;
      if (rand() < 0.24) addLine(u0, v0, u0 + 62, v0);
      if (rand() < 0.24) addLine(u0, v0, u0, v0 + 48);
    }
  }
  if (!segs.length) return;
  const g = new THREE.BoxGeometry(1, 1, 1);
  const mat = new THREE.MeshLambertMaterial({ color: 0x988e7c, flatShading: true });
  const im = new THREE.InstancedMesh(g, mat, segs.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < segs.length; i++) {
    const b = segs[i];
    p.set(b[0], b[1], b[2]);
    q.setFromAxisAngle(up, b[6]);
    s.set(b[3], b[4], b[5]);
    m.compose(p, q, s);
    im.setMatrixAt(i, m);
    c.setHex(0x9a907e).multiplyScalar(0.88 + rand() * 0.22);
    im.setColorAt(i, c);
  }
  group.add(im);
}

function buildScenery(group, stage) {
  const geos = makeTreeGeos();
  const rockGeo = new THREE.OctahedronGeometry(1.3, 0);
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5a4028, flatShading: true });
  const crownMat = new THREE.MeshLambertMaterial({ flatShading: true });
  const rockMat = new THREE.MeshLambertMaterial({ flatShading: true });
  const NT = 520, NS = 140, NR = 180;
  const trunks = new THREE.InstancedMesh(geos.trunk, trunkMat, NT);
  const pines = new THREE.InstancedMesh(geos.pine, crownMat, NT);
  const cypresses = new THREE.InstancedMesh(geos.cypress, crownMat, NT);
  const foliages = new THREE.InstancedMesh(geos.foliage, crownMat, NT + NS);
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, NR);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const clearX = stage.city ? Math.max(210 * stage.S, stage.city.L + 30) : 210 * stage.S;
  const clearZ = stage.city ? stage.city.zb + 30 : 190;
  const keepOut = (x, z) => (Math.abs(x) < clearX && z > -190 && z < clearZ) ||
    (stage.river && Math.abs(z - stage.riverZ(x)) < 22) ||
    (stage.pond && Math.hypot((x - stage.pond.x) / (stage.pond.rx + 12), (z - stage.pond.z) / (stage.pond.rz + 12)) < 1) ||
    (stage.harbor && (z < stage.shoreZ(x) + 40 * stage.S || stage.basinD(x, z) < 40)) ||
    (stage.coastal && (z < stage.coastalShoreZ(x) + 70 * stage.S || Math.hypot((x - stage.coastal.lagoon.x) / (stage.coastal.lagoon.rx + 18), (z - stage.coastal.lagoon.z) / (stage.coastal.lagoon.rz + 18)) < 1));
  const slopeAt = (x, z) => {
    const gx = (stage.terrain(x + 2, z) - stage.terrain(x - 2, z)) * 0.25;
    const gz = (stage.terrain(x, z + 2) - stage.terrain(x, z - 2)) * 0.25;
    return Math.hypot(gx, gz);
  };
  let nt = 0, np = 0, nc = 0, nf = 0, guard = 0;
  // suburban walled orchard trees (siege)
  if (stage.decor) {
    for (const d of stage.decor) {
      if (d.type !== 'garden') continue;
      for (let gx = -1; gx <= 1; gx++) {
        for (let gz = -1; gz <= 1; gz++) {
          if (nt >= NT || (gx === 0 && gz === 0)) continue;
          const x = d.x + gx * (d.w * 0.28) + (rand() - 0.5) * 1.8;
          const z = d.z + gz * (d.d * 0.28) + (rand() - 0.5) * 1.8;
          const sc = 0.65 + rand() * 0.3, sy = sc * (0.9 + rand() * 0.25);
          const ty = stage.terrain(x, z) - 0.2;
          p.set(x, ty, z); q.setFromAxisAngle(up, rand() * 6.28); s.set(sc, sy, sc);
          m.compose(p, q, s);
          trunks.setMatrixAt(nt++, m);
          if (rand() < 0.45) {
            cypresses.setMatrixAt(nc, m);
            col.setHSL(0.29 + rand() * 0.04, 0.30, 0.21 + rand() * 0.06);
            cypresses.setColorAt(nc++, col);
          } else {
            p.set(x, ty + 4.3 * sy, z); m.compose(p, q, s);
            foliages.setMatrixAt(nf, m);
            col.setHSL(0.22 + rand() * 0.05, 0.34, 0.29 + rand() * 0.08);
            foliages.setColorAt(nf++, col);
          }
        }
      }
    }
  }
  while (nt < NT && guard++ < 40000) {
    const x = (rand() * 2 - 1) * WORLD_HALF * 0.95, z = (rand() * 2 - 1) * WORLD_HALF * 0.95;
    const r = Math.hypot(x, z);
    if (keepOut(x, z)) continue;
    if (rand() > smoothstep(stage.flatR + 40, stage.flatR + 170, r) * 0.9 + 0.1) continue;
    if (slopeAt(x, z) > 0.52) continue;
    const sc = 0.75 + rand() * 0.8, sy = sc * (0.85 + rand() * 0.45);
    const ty = stage.terrain(x, z) - 0.2;
    p.set(x, ty, z); q.setFromAxisAngle(up, rand() * 6.28); s.set(sc, sy, sc);
    m.compose(p, q, s);
    trunks.setMatrixAt(nt++, m);
    const sp = rand();
    if (sp < 0.42) {
      pines.setMatrixAt(np, m);
      col.setHSL(0.26 + rand() * 0.06, 0.34 + rand() * 0.18, 0.24 + rand() * 0.10);
      pines.setColorAt(np++, col);
    } else if (sp < 0.68) {
      cypresses.setMatrixAt(nc, m);
      col.setHSL(0.29 + rand() * 0.05, 0.28 + rand() * 0.14, 0.19 + rand() * 0.08);
      cypresses.setColorAt(nc++, col);
    } else {
      p.set(x, ty + 4.3 * sy, z); m.compose(p, q, s);
      foliages.setMatrixAt(nf, m);
      col.setHSL(0.20 + rand() * 0.07, 0.32 + rand() * 0.18, 0.27 + rand() * 0.12);
      foliages.setColorAt(nf++, col);
    }
  }
  trunks.count = nt; pines.count = np; cypresses.count = nc;

  // shrubs & reeds sharing foliage InstancedMesh
  let ns = 0;
  const addShrub = (x, z, sc, hue = 0.23, sat = 0.36, lit = 0.28) => {
    if (ns >= NS || Math.abs(x) > WORLD_HALF * 0.9 || Math.abs(z) > WORLD_HALF * 0.9) return;
    const h = stage.terrain(x, z);
    if (stage.hasWater && h < stage.WL + 0.05) return;
    p.set(x, h + 0.28 * sc, z); q.setFromAxisAngle(up, rand() * 6.28); s.set(sc * 0.45, sc * 0.32, sc * 0.45);
    m.compose(p, q, s);
    foliages.setMatrixAt(nf, m);
    col.setHSL(hue + rand() * 0.06, sat + rand() * 0.14, lit + rand() * 0.1);
    foliages.setColorAt(nf++, col);
    ns++;
  };
  if (stage.river) {
    for (let j = 0; j < 200 && ns < 90; j++) {
      const x = (rand() * 2 - 1) * WORLD_HALF * 0.78;
      let nearCrossing = false;
      for (const b of stage.bridges) if (Math.abs(x - b.cx) < b.width + 6) nearCrossing = true;
      if (stage.river.fordHalf > 0 && stage.river.fordHalf < 1000 && Math.abs(x - stage.river.fordX) < stage.river.fordHalf + 6) nearCrossing = true;
      if (nearCrossing) continue;
      const side = rand() < 0.5 ? -1 : 1;
      addShrub(x, stage.riverZ(x) + side * (stage.river.half + 1.5 + rand() * 5.5), 0.7 + rand() * 0.7, 0.22, 0.34, 0.26);
    }
  }
  const shrubMaxR = stage.flatR + 140;
  for (let j = 0; j < 800 && ns < NS; j++) {
    const x = (rand() * 2 - 1) * shrubMaxR, z = (rand() * 2 - 1) * shrubMaxR;
    if (keepOut(x, z) || slopeAt(x, z) > 0.48) continue;
    addShrub(x, z, 0.7 + rand() * 0.85, 0.21, 0.30, 0.27);
  }
  foliages.count = nf;

  // clustered boulders, talus, riverbank rocks & breakwater stones
  let nr = 0;
  const addRock = (x, z, sc, tintHex = 0x8a8274) => {
    if (nr >= NR || Math.abs(x) > WORLD_HALF * 0.95 || Math.abs(z) > WORLD_HALF * 0.95) return;
    p.set(x, stage.terrain(x, z) - 0.32 * sc, z);
    q.setFromEuler(new THREE.Euler(rand() * 3, rand() * 3, rand() * 3));
    s.set(sc * (0.85 + rand() * 0.35), sc * (0.55 + rand() * 0.35), sc * (0.9 + rand() * 0.45));
    m.compose(p, q, s);
    rocks.setMatrixAt(nr, m);
    col.setHex(tintHex).multiplyScalar(0.84 + rand() * 0.26);
    rocks.setColorAt(nr++, col);
  };
  if (stage.canyon || stage.id === 'canyon') {
    for (let j = 0; j < 150 && nr < NR - 30; j++) {
      const z = (rand() * 2 - 1) * 240, side = rand() < 0.5 ? -1 : 1;
      const x = side * (stage.canyonHalf(z) + 0.8 + rand() * 7.5);
      addRock(x, z, 0.7 + rand() * 1.8, 0x927c62);
    }
  } else if (stage.harbor) {
    const H = stage.harbor, cz = (H.zS + H.zN) / 2, hz = (H.zN - H.zS) / 2;
    for (let j = 0; j < 110 && nr < 75; j++) {
      const a = rand() * Math.PI * 2;
      const x = (H.Bw + H.moleW + 1.5 + rand() * 3.5) * Math.cos(a);
      const z = cz + (hz + H.moleW + 1.5 + rand() * 3.5) * Math.sin(a);
      if (stage.harborMouth(x, z) || z > stage.shoreZ(x) + 2) continue;
      if (Math.abs(stage.basinD(x, z) - (H.moleW + 1.5)) > 4.5) continue;
      p.set(x, stage.WL - 0.15 + rand() * 0.65, z);
      q.setFromEuler(new THREE.Euler(rand() * 3, rand() * 3, rand() * 3));
      const sc = 0.85 + rand() * 1.25;
      s.set(sc * 1.2, sc * 0.75, sc * 1.1);
      m.compose(p, q, s);
      rocks.setMatrixAt(nr, m);
      col.setHex(0x7c7870).multiplyScalar(0.85 + rand() * 0.25);
      rocks.setColorAt(nr++, col);
    }
  } else if (stage.river) {
    for (let j = 0; j < 140 && nr < 75; j++) {
      const x = (rand() * 2 - 1) * WORLD_HALF * 0.8;
      let nearCrossing = false;
      for (const b of stage.bridges) if (Math.abs(x - b.cx) < b.width + 6) nearCrossing = true;
      if (stage.river.fordHalf > 0 && stage.river.fordHalf < 1000 && Math.abs(x - stage.river.fordX) < stage.river.fordHalf + 6) nearCrossing = true;
      if (nearCrossing) continue;
      const side = rand() < 0.5 ? -1 : 1;
      addRock(x, stage.riverZ(x) + side * (stage.river.half + 0.5 + rand() * 5.5), 0.5 + rand() * 1.0, 0x7e7a70);
    }
  }
  let outcropGuard = 0;
  while (nr < NR && outcropGuard++ < 500) {
    const cx = (rand() * 2 - 1) * WORLD_HALF * 0.85, cz = (rand() * 2 - 1) * WORLD_HALF * 0.85;
    if (keepOut(cx, cz) || (Math.abs(cx) < 170 * stage.S && Math.abs(cz) < 150)) continue;
    if (slopeAt(cx, cz) < 0.14 && rand() < 0.65) continue;
    const kMax = 2 + Math.floor(rand() * 3);
    for (let k = 0; k < kMax && nr < NR; k++) addRock(cx + (rand() * 2 - 1) * 4.5, cz + (rand() * 2 - 1) * 4.5, 0.55 + rand() * 1.4, 0x8a8376);
  }
  rocks.count = nr;
  group.add(trunks, pines, cypresses, foliages, rocks);
  buildDryStoneWalls(group, stage, keepOut);

  // continuous low-poly distant mountain ridge ring (2 rings: foot + crest, open to sea on harbor)
  const segA = stage.harbor ? 32 : 48;
  const a0 = stage.harbor ? 0.04 * Math.PI : 0;
  const aSpan = stage.harbor ? 0.92 * Math.PI : Math.PI * 2;
  const rings = [560, 760];
  const rPos = new Float32Array((segA + 1) * 2 * 3);
  const rCol = new Float32Array((segA + 1) * 2 * 3);
  const rIdx = [];
  const baseCol = new THREE.Color(0x6e7884), peakCol = new THREE.Color(0x96a0ac), mistCol = new THREE.Color(0x8896a4);
  for (let ir = 0; ir < 2; ir++) {
    for (let ia = 0; ia <= segA; ia++) {
      const t = ia / segA, a = a0 + t * aSpan;
      const rad = rings[ir] + (ir === 1 ? Math.sin(a * 7 + 1.2) * 35 : 0);
      let y = -12;
      if (ir === 1) {
        const endFade = stage.harbor ? smoothstep(0, 0.14, t) * smoothstep(1, 0.86, t) : 1;
        const ridge = 72 + 48 * Math.sin(a * 5 + 0.7) + 32 * Math.cos(a * 11 - 0.5) + 18 * Math.sin(a * 19 + 2.1);
        y = Math.max(8, ridge * endFade);
      }
      const idx = ir * (segA + 1) + ia;
      rPos[idx * 3] = Math.cos(a) * rad; rPos[idx * 3 + 1] = y; rPos[idx * 3 + 2] = Math.sin(a) * rad;
      col.copy(baseCol).lerp(peakCol, smoothstep(0, 145, y)).lerp(mistCol, ir === 0 ? 0.25 : 0.45);
      col.multiplyScalar(0.94 + Math.sin(ia * 1.7 + ir) * 0.06);
      rCol[idx * 3] = col.r; rCol[idx * 3 + 1] = col.g; rCol[idx * 3 + 2] = col.b;
    }
  }
  for (let ia = 0; ia < segA; ia++) {
    const i0 = ia, i1 = ia + 1, i2 = (segA + 1) + ia, i3 = i2 + 1;
    rIdx.push(i0, i2, i1, i1, i2, i3);
  }
  const ridgeGeo = new THREE.BufferGeometry();
  ridgeGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
  ridgeGeo.setAttribute('color', new THREE.BufferAttribute(rCol, 3));
  ridgeGeo.setIndex(rIdx);
  ridgeGeo.computeVertexNormals();
  group.add(new THREE.Mesh(ridgeGeo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide })));
}
