// The land around the battlefield, by culture: soil and grass colours, the trees
// that grow there, field crops and the skyline. Render only — heights, obstacles
// and paddies come from the stage.
import * as THREE from 'three';
import { makeTreeGeos } from './tree-geometries.js';

// trees   species weights (see TREES)          green  crown hue, saturation, lightness offsets
// n       tree count of the open country       walls  dry-stone field walls
// ridge   [base height, relief, foot colour, crest colour, snow line, volcano height]
const mediterranean = {
  grass: 0x6f8a3c, dry: 0x9c9a55, dirt: 0x8a7048, rock: 0x8a7f70, wheat: 0xb8a258, loam: 0x755c3c, fallow: 0x7e9044,
  trees: { cypress: 0.26, umbrella: 0.2, olive: 0.3, pine: 0.24 }, n: 520, green: [0, 0, 0], walls: true, farms: 1,
  ridge: [72, 1, 0x6e7884, 0x96a0ac, 1e9, 0],
};
const temperate = {
  ...mediterranean, grass: 0x5f8a3a, dry: 0x86984c, dirt: 0x7a6442, rock: 0x7f7c74, wheat: 0xc0a850, loam: 0x6a5236, fallow: 0x6f9040,
  trees: { broad: 0.72, pine: 0.16, birch: 0.12 }, n: 520, green: [0.01, 0.04, -0.01], ridge: [38, 0.55, 0x5f7a64, 0x7c9482, 1e9, 0],
};
const eastAsia = {
  ...mediterranean, grass: 0x5c8a3e, dry: 0x86974e, dirt: 0x7f6846, rock: 0x7e7c74, wheat: 0xb9a452, loam: 0x6b553a, fallow: 0x6d9244,
  trees: { broad: 0.42, matsu: 0.3, bamboo: 0.28 }, n: 520, green: [0.02, 0.06, -0.01], walls: false,
};
const LAND = {
  rome: { ...mediterranean, trees: { pine: 0.42, cypress: 0.26, broad: 0.32 } },
  greece: { ...mediterranean, grass: 0x84904a, dry: 0xaea264, dirt: 0x9c7f56, rock: 0xa9a08e, trees: { olive: 0.52, cypress: 0.28, umbrella: 0.2 }, n: 360, green: [0, -0.08, 0.05], ridge: [84, 1.1, 0x7f8488, 0xb4b6b4, 1e9, 0] },
  carthage: { ...mediterranean, grass: 0xb59a62, dry: 0xc9ae78, dirt: 0xb4915e, rock: 0xb09674, wheat: 0xc2a868, loam: 0xa07e52, fallow: 0xa69a5c, trees: { palm: 0.5, scrub: 0.32, umbrella: 0.18 }, n: 170, green: [-0.02, -0.06, 0.03], walls: false, farms: 0.3, ridge: [34, 0.6, 0xa89276, 0xc6ac88, 1e9, 0] },
  japan: { ...eastAsia, trees: { matsu: 0.34, broad: 0.28, bamboo: 0.26, maple: 0.12 }, ridge: [64, 0.9, 0x55705c, 0x748c86, 1e9, 230] },
  china1: { ...eastAsia, grass: 0x8a8f4c, dry: 0xb09c60, dirt: 0xa5845a, rock: 0xa08a6a, trees: { broad: 0.66, poplar: 0.34 }, n: 340, ridge: [62, 0.8, 0x8c7f68, 0xaa9b80, 1e9, 0] },
  china: { ...eastAsia, trees: { broad: 0.4, bamboo: 0.34, willow: 0.26 }, ridge: [88, 1.5, 0x5c766a, 0x86a098, 1e9, 0] },
  korea: { ...eastAsia, trees: { matsu: 0.6, broad: 0.3, maple: 0.1 }, walls: true, ridge: [76, 1, 0x5e7362, 0x8f988e, 1e9, 0] },
  eu1: { ...temperate, trees: { pine: 0.4, birch: 0.26, broad: 0.34 }, n: 620, walls: false, ridge: [46, 0.7, 0x5a705e, 0x76877c, 1e9, 0] },
  eu2: temperate,
  eu3: { ...temperate, grass: 0x64903c, trees: { broad: 0.78, poplar: 0.22 } },
  mongol: { ...mediterranean, grass: 0x8f9a52, dry: 0xb3a765, dirt: 0x94794e, rock: 0x8d8372, trees: { pine: 0.35, birch: 0.25, scrub: 0.4 }, n: 90, green: [-0.01, -0.04, 0.02], walls: false, farms: 0, ridge: [22, 0.45, 0x7c8468, 0x9c9c7c, 1e9, 0] },
  byzantine: { ...mediterranean, trees: { cypress: 0.4, broad: 0.36, umbrella: 0.24 }, n: 420, ridge: [40, 0.6, 0x74826f, 0x93a08c, 1e9, 0] },
  ottoman: { ...mediterranean, grass: 0x87904a, dry: 0xada060, trees: { poplar: 0.4, broad: 0.35, scrub: 0.25 }, n: 320, ridge: [92, 1.1, 0x807a70, 0xa8a49c, 128, 0] },
  india: { ...mediterranean, grass: 0x8a9246, dry: 0xb29a58, dirt: 0xa87650, rock: 0xa27c5e, wheat: 0xc0a450, loam: 0x8a5c3a, fallow: 0x86944a, trees: { acacia: 0.4, palm: 0.24, broad: 0.36 }, n: 380, green: [0, 0, 0], walls: false, ridge: [40, 0.6, 0x937a62, 0xb0927a, 1e9, 0] },
  aztec: { ...mediterranean, grass: 0x6c8e3e, dry: 0x9a9a52, dirt: 0x84684a, rock: 0x766c64, wheat: 0xa9a348, loam: 0x5f4a34, fallow: 0x5f8c3c, trees: { broad: 0.42, palm: 0.12, agave: 0.3, pine: 0.16 }, n: 420, green: [0.02, 0.05, 0], ridge: [70, 0.8, 0x5c6e66, 0x7f8c88, 1e9, 260] },
};
LAND.china3 = LAND.china;
export const landOf = arch => LAND[arch] || LAND.rome;

// skyline height at angle a, unit relief; a volcano stands alone behind the north ridge
export function skyline(R, a) {
  const [base, k, , , , volcano] = R;
  let y = base + k * (48 * Math.sin(a * 5 + 0.7) + 32 * Math.cos(a * 11 - 0.5) + 18 * Math.sin(a * 19 + 2.1));
  if (volcano) {
    let d = Math.abs(((a - 1.15) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI); // angle from the peak
    d = Math.max(0, d - 0.045);
    y = Math.max(y * 0.75, volcano * Math.exp(-d * 3.6));
  }
  return y;
}

// species: [crown geometry, crown height on the trunk, hue, hue spread, sat, light, trunk]
const TREES = {
  pine: ['pine', 0, 0.26, 0.06, 0.42, 0.28, 1], cypress: ['cypress', 0, 0.29, 0.05, 0.34, 0.22, 1], broad: ['foliage', 4.3, 0.2, 0.07, 0.4, 0.32, 1],
  olive: ['foliage', 3.0, 0.2, 0.05, 0.14, 0.42, 1], birch: ['cypress', 1.2, 0.2, 0.05, 0.42, 0.42, 1], poplar: ['cypress', 1.6, 0.23, 0.05, 0.36, 0.33, 1],
  umbrella: ['umbrella', 0, 0.26, 0.05, 0.36, 0.24, 1], acacia: ['umbrella', -0.8, 0.2, 0.05, 0.34, 0.34, 1], matsu: ['matsu', 0, 0.3, 0.05, 0.34, 0.22, 1],
  maple: ['foliage', 4.1, 0.02, 0.06, 0.6, 0.38, 1], willow: ['willow', 0, 0.21, 0.05, 0.42, 0.38, 1], palm: ['palm', 0, 0.23, 0.05, 0.42, 0.3, 'palmTrunk'],
  bamboo: ['bamboo', 0, 0.22, 0.05, 0.42, 0.36, 0], agave: ['agave', 0, 0.36, 0.05, 0.2, 0.4, 0], scrub: ['foliage', 0.5, 0.18, 0.05, 0.24, 0.36, 0],
};
export function pickSpecies(land, r) {
  const list = Object.entries(land.trees);
  for (const [k, w] of list) if ((r -= w) < 0) return k;
  return list[0][0];
}

// Collects trees and shrubs, one InstancedMesh per crown shape.
export class Grove {
  constructor(land, rand) { this.land = land; this.rand = rand; this.lists = {}; this.count = 0; }
  put(geo, x, y, z, sx, sy, rot, color) { (this.lists[geo] ||= []).push([x, y, z, sx, sy, rot, color]); }
  tree(species, x, y, z, s, sy = s) {
    const [crown, lift, h, dh, sat, l, trunk] = TREES[species], r = this.rand, g = this.land.green, rot = r() * 6.28;
    const c = new THREE.Color().setHSL(h + g[0] + r() * dh, Math.max(0.05, sat + g[1] + (r() - 0.5) * 0.14), l + g[2] + (r() - 0.5) * 0.09);
    if (trunk) this.put(trunk === 1 ? 'trunk' : trunk, x, y, z, s, sy, rot, new THREE.Color(species === 'birch' ? 0xb8b4a4 : 0x5a4028));
    this.put(crown, x, y + lift * sy, z, species === 'scrub' ? s * 0.6 : s, species === 'scrub' ? sy * 0.5 : sy, rot, c);
    this.count++;
  }
  shrub(x, y, z, s, hue, sat, l) { this.put('foliage', x, y, z, s * 0.45, s * 0.32, this.rand() * 6.28, new THREE.Color().setHSL(hue, sat, l)); }
  build(group) {
    const geos = makeTreeGeos(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    const mat = new THREE.MeshLambertMaterial({ flatShading: true, side: THREE.DoubleSide });
    for (const [k, list] of Object.entries(this.lists)) {
      const im = new THREE.InstancedMesh(geos[k], mat, list.length);
      list.forEach((t, i) => {
        p.set(t[0], t[1], t[2]); q.setFromAxisAngle(up, t[5]); s.set(t[3], t[4], t[3]);
        im.setMatrixAt(i, m.compose(p, q, s)); im.setColorAt(i, t[6]);
      });
      group.add(im);
    }
  }
}
