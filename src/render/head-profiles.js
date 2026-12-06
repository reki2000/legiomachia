// Head coordinates: +x is anatomical right, +y is neck -> crown,
// -z is forward (SegPool's third column is right x up).
import * as THREE from 'three';
const cache = new Map();

export function headGeometry(profile = 'bare') {
  if (cache.has(profile)) return cache.get(profile);
  const positions = [], parts = [], colors = [], beardMasks = [];
  function tri(a, b, c, part = 1, shade = 1, beardFace = false) {
    for (const v of [a, b, c]) { positions.push(...v); parts.push(part); colors.push(shade, shade, shade); beardMasks.push(beardFace && v[1] < -.16 && v[2] < .09 ? 1 : 0); }
  }
  const v = [
    [-.074, -.23, -.078], [.074, -.23, -.078], [.074, -.23, .082], [-.074, -.23, .082],
    [-.101, 0, -.104], [.101, 0, -.104], [.101, 0, .098], [-.101, 0, .098],
    [0, -.105, -.151],
  ];
  const face = [[0,1,2],[0,2,3],[4,6,5],[4,7,6],[1,6,2],[1,5,6],[2,7,3],[2,6,7],[3,4,0],[3,7,4],
    [0,8,1],[1,8,5],[5,8,4],[4,8,0]];
  // Seven existing jaw triangles form the beard; no overlapping beard box.
  const beardFaces = new Set([4,5,8,9,10,11,13]);
  for (const [i, ids] of face.entries()) {
    const brow = ids.every(i => v[i][1] > -.11);
    tri(...ids.map(i => v[i]), 0, brow ? .76 : 1, beardFaces.has(i));
  }
  const kind = profile.replace(/-crest$/, '');
  const quad = (a, b, c, d, part = 1, shade = 1) => { tri(a,b,c,part,shade); tri(a,c,d,part,shade); };
  const plate = (x, y, z, w, h, tilt = 0) => quad([x-w/2,y,z], [x+w/2,y,z], [x+w/2,y-h,z+tilt], [x-w/2,y-h,z+tilt]);
  if (kind !== 'bare' && kind !== 'feathers') {
    const lower = [], crown = [];
    const pointed = kind === 'nasal' || kind === 'fur';
    const turban = kind === 'turban';
    const great = kind === 'great';
    const kettle = kind === 'kettle';
    for (let i = 0; i < 8; i++) {
      const t = i * Math.PI / 4, radius = great ? .15 : kettle ? .185 : turban ? .166 : .16;
      lower.push([Math.cos(t)*radius, great ? -.18 : -.065, Math.sin(t)*(great ? .185 : radius*1.06)]);
      crown.push([Math.cos(t)*(great ? .15 : turban ? .15 : .145), great ? .055 : .043,
        Math.sin(t)*(great ? .185 : turban ? .16 : .151)]);
    }
    if (kind === 'jingasa') {
      for (let i=0;i<8;i++) {
        const t=i*Math.PI/4, u=(i+1)*Math.PI/4;
        const a=[Math.cos(t)*.205,-.01,Math.sin(t)*.205], b=[Math.cos(u)*.205,-.01,Math.sin(u)*.205];
        tri(a,[0,.085,0],b); tri(b,[0,.042,0],a,1,.72);
      }
    } else {
      for (let i = 0; i < 8; i++) {
        const k = (i + 1) % 8;
        // A dark slit remains open across the front of the great helm.
        if (great && i >= 4) {
          const a=lower[i], b=lower[k], c=crown[i], d=crown[k];
          const split = (v,y) => [v[0],y,v[2]];
          quad(a,split(a,-.105),split(b,-.105),b);
          quad(split(a,-.075),c,d,split(b,-.075));
        } else {
          const shade = (turban && i%2 ? .83 : kind === 'fur' ? .65 : 1);
          tri(lower[i], crown[i], lower[k],1,turban ? shade*.80 : shade); tri(lower[k], crown[i], crown[k],1,shade);
        }
        tri(crown[i], [0, great ? .055 : pointed ? .17 : turban ? .095 : .086, 0], crown[k]);
      }
    }
    if (kind === 'galea') {
      quad([-.12,-.055,.116],[.12,-.055,.116],[.145,-.16,.157],[-.145,-.16,.157]);
      // Cheeks sit laterally outside the tapered jaw, leaving mouth and eyes open.
      for (const side of [-1,1]) quad([side*.116,-.06,-.092],[side*.143,-.07,-.035],
        [side*.132,-.205,-.048],[side*.108,-.19,-.10]);
      quad([-.145,-.16,.157],[.145,-.16,.157],[.14,-.17,.173],[-.14,-.17,.173]);
    } else if (kind === 'corinthian') {
      plate(0,-.055,-.168,.022,.143,.004);
      for (const side of [-1,1]) quad([side*.092,-.063,-.125],[side*.136,-.065,-.085],
        [side*.117,-.215,-.105],[side*.079,-.195,-.137]);
      plate(0,-.042,-.143,.21,.021);
    } else if ((kind === 'kabuto' || kind === 'kabuto-officer')) {
      for (let i=0;i<3;i++) {
        const t=i*Math.PI/3, u=(i+1)*Math.PI/3;
        quad([Math.cos(t)*.122,-.04,Math.sin(t)*.134],[Math.cos(u)*.122,-.04,Math.sin(u)*.134],
          [Math.cos(u)*.184,-.15,Math.sin(u)*.182],[Math.cos(t)*.184,-.15,Math.sin(t)*.182]);
      }
      for (const side of [-1,1]) quad([side*.116,-.03,-.08],[side*.182,-.015,-.055],
        [side*.182,-.09,-.06],[side*.13,-.105,-.09]);
      if (kind === 'kabuto-officer') {
        tri([-.065,.03,-.125],[0,.17,-.14],[-.012,.06,-.153],2);
        tri([.065,.03,-.125],[.012,.06,-.153],[0,.17,-.14],2);
        tri([-.065,.03,-.125],[-.012,.06,-.153],[0,.17,-.14],2);
        tri([.065,.03,-.125],[0,.17,-.14],[.012,.06,-.153],2);
      }
    } else if (kind === 'nasal') plate(0,-.045,-.168,.026,.14,.003);
  }
  if (profile.endsWith('-crest')) {
    const a=[-.022,.085,0], b=[.022,.085,0], c=[0,.125,-.15], d=[0,.125,.15], top=[0,.22,0], bot=[0,.08,0];
    for (const [p,q] of [[a,c],[c,b],[b,d],[d,a]]) { tri(p,top,q,2); tri(q,bot,p,2); }
  } else if (kind === 'feathers') {
    for (let i=0;i<4;i++) {
      const x=(i-1.5)*.10, h=i===0||i===3?.20:.27;
      tri([-.013,.035,.10+i*.006],[x-.026,h,.115+i*.012],[x+.026,h-.025,.13-i*.006],2,.8+i*.06);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('headBeardMask', new THREE.Float32BufferAttribute(beardMasks, 1));
  g.setAttribute('headPart', new THREE.Float32BufferAttribute(parts, 1));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals(); g.computeBoundingSphere();
  g.userData.triangles = positions.length / 9;
  cache.set(profile, g); return g;
}

export function headMaterial() {
  const mat = new THREE.MeshLambertMaterial({ flatShading: true, vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = shader => {
    shader.vertexShader = `attribute float headPart; attribute vec3 headSkin; attribute vec3 headCrest; attribute float headCrestScale; attribute vec4 headBeard; attribute float headBeardMask;\n${shader.vertexShader}`;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      if (headPart < .5 && position.y < -.2) transformed.y -= .023 * headBeard.w;
      if (headPart > 1.5 && headPart < 2.5) transformed.y = .08 + (transformed.y - .08) * headCrestScale;`);
    shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
      vColor.xyz = color * (headPart < .5 ? mix(headSkin, headBeard.xyz, headBeardMask * headBeard.w) : headPart > 1.5 ? headCrest : instanceColor);`);
  };
  mat.customProgramCacheKey = () => 'head-profile-v3';
  return mat;
}
