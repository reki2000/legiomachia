// Head coordinates: +x is anatomical right, +y is neck -> crown,
// -z is forward (SegPool's third column is right x up).
import * as THREE from 'three';
const cache = new Map();

export function headGeometry(profile = 'bare') {
  if (cache.has(profile)) return cache.get(profile);
  const positions = [], parts = [], colors = [];
  function tri(a, b, c, part = 1, shade = 1) {
    for (const v of [a, b, c]) { positions.push(...v); parts.push(part); colors.push(shade, shade, shade); }
  }
  const v = [
    [-.074, -.23, -.078], [.074, -.23, -.078], [.074, -.23, .082], [-.074, -.23, .082],
    [-.101, 0, -.104], [.101, 0, -.104], [.101, 0, .098], [-.101, 0, .098],
    [0, -.105, -.151],
  ];
  for (const ids of [[0,1,2],[0,2,3],[4,6,5],[4,7,6],[1,6,2],[1,5,6],[2,7,3],[2,6,7],[3,4,0],[3,7,4],
    [0,8,1],[1,8,5],[5,8,4],[4,8,0]]) {
    const brow = ids.every(i => v[i][1] > -.11);
    tri(...ids.map(i => v[i]), 0, brow ? .76 : 1);
  }
  if (profile !== 'bare') {
    const lower = [], crown = [];
    for (let i = 0; i < 8; i++) {
      const t = i * Math.PI / 4;
      lower.push([Math.cos(t) * .129, -.065, Math.sin(t) * .137]);
      crown.push([Math.cos(t) * .091, .043, Math.sin(t) * .097]);
    }
    for (let i = 0; i < 8; i++) {
      const k = (i + 1) % 8;
      tri(lower[i], crown[i], lower[k]); tri(lower[k], crown[i], crown[k]);
      tri(crown[i], [0, .086, 0], crown[k]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('headPart', new THREE.Float32BufferAttribute(parts, 1));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals(); g.computeBoundingSphere();
  g.userData.triangles = positions.length / 9;
  cache.set(profile, g); return g;
}

export function headMaterial() {
  const mat = new THREE.MeshLambertMaterial({ flatShading: true, vertexColors: true });
  mat.onBeforeCompile = shader => {
    shader.vertexShader = `attribute float headPart; attribute vec3 headSkin;\n${shader.vertexShader}`;
    shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
      vColor.xyz = color * (headPart < .5 ? headSkin : instanceColor);`);
  };
  mat.customProgramCacheKey = () => 'head-profile-v1';
  return mat;
}
