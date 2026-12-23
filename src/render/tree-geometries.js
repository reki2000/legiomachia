// Shared tree meshes; creation uses no simulation randomness.
import * as THREE from 'three';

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
  const blob = (r, sy, x, y, z) => new THREE.OctahedronGeometry(r, 0).scale(1, sy, 1).translate(x, y, z);
  // umbrella pine / acacia: a flat crown on spreading limbs
  const umbrella = mergeGeos([blob(3.0, 0.34, 0, 5.2, 0), blob(2.1, 0.3, 1.3, 4.6, 0.8), new THREE.CylinderGeometry(0.14, 0.24, 2.6, 4, 1, true).translate(0, 3.8, 0)]);
  // red / black pine: tiers of foliage pads on a leaning stem
  const matsu = mergeGeos([blob(2.1, 0.32, 0.9, 3.6, 0.3), blob(1.9, 0.32, -0.8, 5.0, -0.4), blob(1.4, 0.36, 0.3, 6.4, 0.1), new THREE.CylinderGeometry(0.1, 0.22, 3.8, 4, 1, true).translate(0, 4.4, 0)]);
  const willow = mergeGeos([blob(2.2, 0.7, 0, 4.7, 0), ...[0, 1, 2, 3, 4].map(i => new THREE.ConeGeometry(0.7, 3.6, 4, 1, true).rotateX(Math.PI).translate(Math.cos(i * 1.257) * 1.7, 2.9, Math.sin(i * 1.257) * 1.7))]);
  // fronds arching from the top of a tall bare stem
  const frond = i => new THREE.ConeGeometry(0.42, 3.1, 3, 1, true).scale(1, 1, 0.3).translate(0, 1.5, 0).rotateX(1.75 + (i % 2) * 0.35).rotateY(i * 0.9).translate(0, 7.2, 0);
  const palm = mergeGeos([0, 1, 2, 3, 4, 5, 6].map(frond));
  const palmTrunk = new THREE.CylinderGeometry(0.17, 0.3, 7.3, 5, 1, true).translate(0, 3.65, 0);
  // a clump of culms with drooping tips
  const bamboo = mergeGeos([0, 1, 2, 3, 4, 5].flatMap(i => {
    const a = i * 1.05, r = 0.5 + (i % 3) * 0.45, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 6.4 + (i % 4) * 0.7;
    return [new THREE.CylinderGeometry(0.06, 0.1, h, 3, 1, true).translate(x, h / 2, z), new THREE.ConeGeometry(0.46, h * 0.55, 4, 1, true).translate(x * 1.35, h * 0.78, z * 1.35)];
  }));
  const agave = mergeGeos([0, 1, 2, 3, 4, 5, 6].map(i => new THREE.ConeGeometry(0.2, 1.7, 3, 1, true).translate(0, 0.8, 0).rotateX(0.7 - (i % 2) * 0.3).rotateY(i * 0.9)));
  return { trunk, pine, cypress, foliage, umbrella, matsu, willow, palm, palmTrunk, bamboo, agave };
}

