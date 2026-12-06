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
  return { trunk, pine, cypress, foliage };
}

