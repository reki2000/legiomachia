// Exact-output oracles for mechanical module splits. No timings or speed runs.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { buildStage, STAGE_NAMES } from '../src/sim/stage.js';
import { rand } from '../src/util.js';
const root=fileURLToPath(new URL('..',import.meta.url));
async function original(file) {
  let source;
  try { source=execFileSync('git',['show',`4862d1d:${file}`],{encoding:'utf8'}); }
  catch(e) { if(e.status===0 && typeof e.stdout==='string')source=e.stdout;else throw e; }
  source=source.replace(/from ['"]([^'"]+)['"]/g,(_,spec)=>`from '${spec.startsWith('.')?pathToFileURL(resolve(root,file,'..',spec)).href:import.meta.resolve(spec)}'`);
  return import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
}
function digest(value) {
  const h=createHash('sha256'), seen=new Map();
  function visit(v) {
    if(typeof v!=='object' || v===null) { h.update(`${typeof v}:${String(v)};`);return; }
    if(seen.has(v)){h.update(`ref:${seen.get(v)};`);return;}seen.set(v,seen.size);
    if(ArrayBuffer.isView(v)){h.update(v.constructor.name);h.update(Buffer.from(v.buffer,v.byteOffset,v.byteLength));return;}
    if(v instanceof Map){h.update('Map');for(const [k,x]of v){visit(k);visit(x);}return;}
    h.update(Array.isArray(v)?'Array':'Object');
    for(const k of Object.keys(v)){h.update(k+':');visit(v[k]);}
  }
  visit(value);return h.digest('hex');
}
const baseStage=(await original('src/sim/stage.js')).buildStage;
let cases=0;
for(const id of Object.keys(STAGE_NAMES))for(const scale of [.4,1]) {
  const before=baseStage(id,scale),tail=rand(),beforeHash=digest(before);
  const after=buildStage(id,scale);
  assert.equal(rand(),tail,`${id}/${scale} random tail`);
  assert.equal(digest(after),beforeHash,`${id}/${scale} stage data/raster/order`);
  for(let z=-300;z<=300;z+=43)for(let x=-300;x<=300;x+=47) {
    assert.equal(after.terrainExact(x,z),before.terrainExact(x,z),id+' exact terrain');
    assert.equal(after.terrain(x,z),before.terrain(x,z),id+' sampled terrain');
    assert.equal(after.floorAt(x,z),before.floorAt(x,z),id+' floor');
    assert.equal(after.flagAt(x,z),before.flagAt(x,z),id+' flags');
  }
  cases++;
}
console.log(`PASS: ${cases} original-stage oracles; exact data, raster, heights, flags, insertion order and random tails`);

if(existsSync(resolve(root,'src/scenario-builder.js'))) {
  const {World}=await import('../src/sim/world.js'),{setStage}=await import('../src/terrain.js');
  const {buildScenario}=await import('../src/scenario.js'),baseScenario=(await original('src/scenario.js')).buildScenario;
  function deploy(fn,id) {
    const stage=buildStage(id,.4);setStage(stage);const w=new World(stage,{trivial:true});fn(w,id,'S',7);return w;
  }
  for(const id of Object.keys(STAGE_NAMES)) {
    const before=deploy(baseScenario,id),tail=rand(),beforeHash=digest(before);
    const after=deploy(buildScenario,id);assert.equal(rand(),tail,id+' deployment random tail');
    assert.equal(digest(after),beforeHash,id+' complete initial world/agent/regiment/looks order');
  }
  console.log('PASS: all 19 initial deployments match original worlds and random tails');
}

if(existsSync(resolve(root,'src/camera-events.js'))) {
  const {CameraRig}=await import('../src/camera.js'),BaseRig=(await original('src/camera.js')).CameraRig;
  const subject={state:0,x:1,z:2},other={state:0,x:4,z:5},reg={agents:[subject,other]};
  function trace(proto) {
    const d=Object.create(proto);d.events=[];d.subjectCooldown=new Map();const out=[];
    for(let i=0;i<40;i++)d.pushEvent(i%2?'charge':'hit',{x:i*100,z:0,weight:2,ttl:10,reg},i*.1);
    out.push(digest(d.events));assert.equal(d.events.length,32);
    d.pushEvent('charge',{x:900,z:1,weight:3,ttl:10,reg,subject},4);
    d.subjectCooldown.set(reg,8);
    out.push(digest(d.peekBestEvent(5)),digest(d.popBestEvent(5)));
    d.pushEvent('generaldeath',{x:900,z:1,weight:2,ttl:10,reg,subject},6);
    d.pushEvent('gatebreak',{x:900,z:1,weight:2,ttl:10,reg,subject},6);
    out.push(digest(d.popBestEvent(6)),digest(d.popBestEvent(6)),digest(d.events));
    assert.equal(d.resolveEventAgent({subject},{}),subject);
    assert.equal(d.resolveEventAgent({subject:{state:4},reg},{}),subject);
    assert.equal(d.resolveEventAgent({x:0,z:0},{agents:[other,subject]}),subject);
    d.pruneEvents(30);out.push(d.events.length);assert.equal(d.events.length,0);return out;
  }
  assert.deepEqual(trace(CameraRig.prototype),trace(BaseRig.prototype));
  console.log('PASS: original camera event merging, cap, cooldown, score/ties, expiry and subject selection');
}

if(existsSync(resolve(root,'src/render/tree-geometries.js'))) {
  const {makeTreeGeos}=await import('../src/terrain.js'),before=(await original('src/terrain.js')).makeTreeGeos();
  const {setSeed}=await import('../src/util.js');setSeed(97);const tail=rand();setSeed(97);
  const after=makeTreeGeos();assert.equal(rand(),tail,'tree geometry never advances simulation randomness');
  for(const key of Object.keys(before)) {
    for(const attr of ['position','normal','uv'])assert.equal(digest(after[key].getAttribute(attr)?.array),digest(before[key].getAttribute(attr)?.array),key+' '+attr);
    assert.equal(digest(after[key].index?.array),digest(before[key].index?.array),key+' indices');
  }
  console.log('PASS: original tree position/normal/UV/index buffers and untouched simulation random stream');
}
