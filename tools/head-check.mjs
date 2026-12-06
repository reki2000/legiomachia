// Geometry budgets and render-only identity against the pre-change emitter.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { headGeometry } from '../src/render/head-profiles.js';
import { SegmentSet } from '../src/render/segments.js';
import { emitHuman } from '../src/render/bodies.js';
import { humanLook, baseHumanLook, TYPES, setActiveLooks, K_CAV } from '../src/sim/defs.js';
import { ERA_LIST, applyEraTables } from '../src/eras/index.js';
import { setSeed, rand } from '../src/util.js';
import { Agent, Regiment } from '../src/sim/agent.js';
import { computeMount, computeCrew } from '../src/sim/mounts.js';
import { Ragdoll } from '../src/sim/ragdoll.js';
import { AnimState, NJ, J, poseHuman, makeBasis, setBasisYaw, SEAT_GROUND, W_SWORD, SH_NONE } from '../src/anim/human.js';

const BASE = '60c9c85';
async function original(file) {
  let source;
  try { source = execFileSync('git', ['show', `${BASE}:${file}`], { encoding: 'utf8' }); }
  catch (e) { if (e.status === 0 && typeof e.stdout === 'string') source=e.stdout; else throw e; }
  source = source.replace(/from ['"]([^'"]+)['"]/g, (all, spec) => spec.startsWith('.') ? `from '${pathToFileURL(resolve(file, '..', spec)).href}'` : `from '${import.meta.resolve(spec)}'`);
  return import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
}
const bareGeo=headGeometry('bare'), beardMask=bareGeo.getAttribute('headBeardMask');
let beardFaces=0;
for(let i=0;i<beardMask.count;i+=3) if([0,1,2].some(k=>beardMask.getX(i+k)>0))beardFaces++;
assert.equal(beardFaces,7,'beard reuses seven jaw faces without extra triangles');
const oldEmit = (await original('src/render/bodies.js')).emitHuman;
applyEraTables();
const scene = new THREE.Scene(), batches = new SegmentSet(scene, { box: 100, taper: 100, cyl: 100 });
const st = new AnimState(), joints = new Float32Array(NJ*3);
poseHuman(joints, st, W_SWORD, SH_NONE, SEAT_GROUND, setBasisYaw(makeBasis(), 0,0,0,0));
function triangles(emit, L, lod, modern) {
  let n=0;
  const S = Object.fromEntries([['box',12],['taper',12],['cyl',32]].map(([key,tris]) => [key,{seg(...args) {
    assert(args.flat().every(Number.isFinite)); n+=tris;
  }}]));
  if (modern) { S.head = profile => { n += headGeometry(profile).userData.triangles; }; S.crown = () => { n += 32; }; }
  emit(S, joints, L, W_SWORD, SH_NONE, false, false, lod, st); return n;
}
function oldHead(L,lod) {
  let n=12;
  if (L.helm) n+=32;
  if (L.helm===2) n+=12;
  if (lod===0) {
    if (L.helm===1 && L.crest || L.helm===2 && L.bigCrest) n+=12;
    if (L.helm && L.helmGuard) n+= L.helmGuard===1 ? 24 : 12;
    if (!L.helm && L.hair) n+=12+(L.hair===3?32:0);
    if (L.beard) n+=12;
    if (L.eyepatch) n+=12;
  }
  return n;
}
const csv = ['era,role,team,seed,lod,head_before,head_after,complete_before,complete_after'];
const nicknameFixtures=[];
let checked=0; const rows = new Map(), eraProfiles = new Map();
for (const pack of ERA_LIST) {
  const file = pack.id.startsWith('europe-') ? 'europe' : pack.id.startsWith('china-') ? 'china' : pack.id;
  const mod = await original(`src/eras/${file}.js`);
  const beforePack = Object.values(mod).find(p => p?.id===pack.id);
  assert(beforePack, pack.id);
  const profiles = new Set(); eraProfiles.set(pack.id, profiles);
  const roles = new Set([...Object.keys(pack.id==='rome'?TYPES:pack.types || {}), 'officer','general','rider','archer','engineer']);
  for (const role of roles) for (const team of [0,1]) for (let seed=1;seed<=12;seed++) {
    setSeed(seed); setActiveLooks(null,null);
    const old = beforePack.look ? beforePack.look(team,role) : humanLook(team,role); const tail=rand();
    setSeed(seed);
    const L = pack.look ? pack.look(team,role) : humanLook(team,role);
    assert.equal(rand(),tail,`${pack.id}/${role} unchanged sim PRNG`);
    const originalLook = {...L};
    if(seed===1)nicknameFixtures.push({old,L,tag:`${pack.id}/${role}/${team}`});
    for (const lod of [0,1,2]) {
      const before=triangles(oldEmit,old,lod,false), after=triangles(emitHuman,L,lod,true);
      const headBefore=oldHead(old,lod), headAfter=headBefore+after-before;
      csv.push([pack.id,role,team,seed,lod,headBefore,headAfter,before,after].join(','));
      assert(headAfter<= (lod===0?Math.floor(headBefore*1.3):headBefore), `${pack.id}/${role}/LOD${lod}: head ${headBefore}->${headAfter}`);
      assert(after <= (lod===0?Math.floor(before*1.3):before), 'complete soldier budget');
      if (lod===0) {
        const key = L.helm ? L.helmProfile || 'bowl' : L.headPlume ? 'feathers' : 'bare';
        const row=rows.get(key)||{beforeMin:Infinity,beforeMax:0,afterMin:Infinity,afterMax:0};
        row.beforeMin=Math.min(row.beforeMin,headBefore); row.beforeMax=Math.max(row.beforeMax,headBefore);
        row.afterMin=Math.min(row.afterMin,headAfter); row.afterMax=Math.max(row.afterMax,headAfter); rows.set(key,row);
      }
      const record = { crown(){}, head(profile) { profiles.add(profile); }, box:{seg(){}},taper:{seg(){}},cyl:{seg(){}} };
      setSeed(901); const renderTail=rand(); setSeed(901);
      emitHuman(record,joints,L,W_SWORD,SH_NONE,false,false,lod,st);
      assert.equal(rand(),renderTail,'emission never consumes sim PRNG');
    }
    assert.deepEqual(L,originalLook,'emission never mutates looks'); checked++;
  }
}
// Nicknames can remove hair or add an eyepatch after the era look is rolled.
for(const f of nicknameFixtures) for(const hair of [0,1,2,3]) for(const beard of [false,true]) for(const eyepatch of [false,true]) {
  const old={...f.old,hair,beard,eyepatch}, L={...f.L,hair,beard,eyepatch};
  for(const lod of [0,1,2]) {
    const before=triangles(oldEmit,old,lod,false),after=triangles(emitHuman,L,lod,true), hb=oldHead(old,lod),ha=hb+after-before;
    assert(ha<=(lod===0?Math.floor(hb*1.3):hb),f.tag+` nickname head budget ${hb}->${ha}`);
  }
}
// The real batches share each profile and add exactly one mesh per profile.
for (const name of new Set([...eraProfiles.values()].flatMap(s=>[...s]))) {
  const L=baseHumanLook(0,'sword');
  batches.head(name,0,0,0,0,1,0,-1,0,0,L);
  batches.head(name,0,0,0,0,1,0,-1,0,0,L);
  assert.equal(batches.headPools.get(name).n,2);
  assert.equal(batches.headPools.get(name).mesh.geometry.getAttribute('position'),headGeometry(name).getAttribute('position'),'immutable geometry shared across batches');
}
assert.equal(scene.children.length,3+batches.headPools.size,'one additional near batch per cached profile; distant crowns reuse cylinder batch');
batches.crown('jingasa',0,0,0,0,1,0,-1,0,0,baseHumanLook(0,'sword'));
assert.equal(batches.cyl.crownKinds[0],2);
batches.reset(); batches.cyl.seg(0,0,0,0,1,0,1,0,0,1,1,[1,1,1]);
assert.equal(batches.cyl.crownKinds[0],0,'ordinary cylinders never inherit crown deformation');
// Nose direction follows an actual turning mounted rider and a tumbling ragdoll.
const cavType=Object.keys(TYPES).find(k=>TYPES[k].kind===K_CAV);
const reg=new Regiment({regs:[]},0,cavType,1,1,1,0,0,0,'test');
const a=new Agent(0,cavType,reg); const crew=a.crew[0];
const noseIndex=Array.from(headGeometry('bare').getAttribute('position').array).findIndex((v,i)=>i%3===2 && v<-.14);
assert(noseIndex>=0);
function audit(j,label) {
  const head=[j[6],j[7],j[8]], up=new THREE.Vector3(j[6]-j[3],j[7]-j[4],j[8]-j[5]).normalize();
  const right=new THREE.Vector3(j[18]-j[9],j[19]-j[10],j[20]-j[11]);
  const forward=new THREE.Vector3().crossVectors(up,right).normalize();
  const L={...baseHumanLook(0,'sword'),helm:0,hair:0,beard:false};
  batches.reset(); emitHuman(batches,j,L,W_SWORD,SH_NONE,false,false,0,null);
  const pool=batches.headPools.get('bare'), matrix=new THREE.Matrix4().fromArray(pool.m,0);
  const nose=new THREE.Vector3().fromBufferAttribute(headGeometry('bare').getAttribute('position'),Math.floor(noseIndex/3)).applyMatrix4(matrix);
  const offset=nose.sub(new THREE.Vector3(...head));
  assert(offset.dot(forward)>.14,label+' nose points forward');
}
for (let i=0;i<12;i++) { a.heading=i*Math.PI/6; computeMount(a); computeCrew(a,0); audit(crew.joints,'turning rider'); }
const rag=new Ragdoll(joints,'r');
for (const angle of [0,.7,1.6,2.7]) {
  const out=rag.x.slice(), m=new THREE.Matrix4().makeRotationX(angle);
  for(let i=0;i<NJ;i++) new THREE.Vector3().fromArray(rag.x,i*3).applyMatrix4(m).toArray(out,i*3);
  audit(out,'ragdoll');
}
// Cheeks/nasal/nape must remain outside the skull envelope, at every profile.
for (const name of ['galea','corinthian','kabuto','kabuto-officer','nasal']) {
  const geo=headGeometry(name), pos=geo.getAttribute('position'), part=geo.getAttribute('headPart');
  for(let i=0;i<pos.count;i++) {
    if(part.getX(i)!==1 || pos.getY(i)>=-.07) continue;
    const x=Math.abs(pos.getX(i)), z=pos.getZ(i);
    const skullWidth = .074 + .027 * Math.max(0, Math.min(1, (pos.getY(i)+.23)/.23));
    assert(x>skullWidth || z < (x < .04 ? -.16 : -.115) || z>.11,`${name}: plate outside face (${x},${z})`);
  }
}
// Every upper skull vertex stays inside the crown, not through its facets.
for (const profile of ['bowl','galea','corinthian','jingasa','kabuto','kabuto-officer','nasal','great','kettle','turban','fur']) {
  const g=headGeometry(profile), pos=g.getAttribute('position'), parts=g.getAttribute('headPart');
  for(let i=0;i<pos.count;i++) {
    if(parts.getX(i)!==0 || pos.getY(i)<-.06) continue;
    const p=new THREE.Vector3().fromBufferAttribute(pos,i), dir=new THREE.Vector3(p.x,0,p.z).normalize();
    const ray=new THREE.Ray(p,dir);let enclosed=false;
    for(let k=0;k<pos.count;k+=3) {
      if(parts.getX(k)!==1)continue;
      const hit=ray.intersectTriangle(...[k,k+1,k+2].map(n=>new THREE.Vector3().fromBufferAttribute(pos,n)),false,new THREE.Vector3());
      if(hit && hit.distanceTo(p)>1e-5){enclosed=true;break;}
    }
    assert(enclosed,`${profile} encloses skull vertex ${i}`);
  }
}
console.log('profile, before near head tris (range), after near head tris (range)');
for(const [name,r] of rows) console.log(`${name}, ${r.beforeMin}-${r.beforeMax}, ${r.afterMin}-${r.afterMax}`);
console.log(`PASS: ${checked} seeded loadouts; near <=130%, middle/far <=100%; unchanged rand; rider/ragdoll forward; plate clearance; one batch/profile`);

const csvPath = process.argv.find(arg=>arg.startsWith('--csv='))?.slice(6);
if(csvPath) writeFileSync(csvPath, csv.join('\n')+'\n');
