// Exact-output oracles for mechanical module splits. No timings or speed runs.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { buildStage, STAGE_NAMES } from '../src/sim/stage.js';
import { rand } from '../src/util.js';
const root=fileURLToPath(new URL('..',import.meta.url));
function gitText(args) {
  try { return execFileSync('git',args,{encoding:'utf8'}); }
  catch(e) { if(e.status===0 && typeof e.stdout==='string')return e.stdout;throw e; }
}
function originalSource(file, ref='4862d1d') { return gitText(['show',`${ref}:${file}`]); }
async function original(file) {
  let source=originalSource(file);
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

if(existsSync(resolve(root,'src/scenario/scenario-builder.js'))) {
  const {World}=await import('../src/sim/world.js'),{setStage}=await import('../src/terrain.js');
  const {buildScenario}=await import('../src/scenario/scenario.js'),baseScenario=(await original('src/scenario.js')).buildScenario;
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

if(existsSync(resolve(root,'src/camera/camera-events.js'))) {
  const {CameraRig}=await import('../src/camera/camera.js'),BaseRig=(await original('src/camera.js')).CameraRig;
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

if(existsSync(resolve(root,'src/ui/panels.js'))) {
  const {installPanels}=await import('../src/ui/panels.js'),{L}=await import('../src/i18n.js');
  const main=originalSource('src/main.js'),block=main.slice(main.indexOf('const PANEL_DEFS ='),main.indexOf('// engineer task buttons'));
  const oldInstall=new Function('L','$',block+'\nreturn { ensurePanelButton };');
  const current=readFileSync(resolve(root,'src/main.js'),'utf8');
  assert(current.indexOf('installPanels($)')<current.indexOf('function renderTree()'),'installation remains before tree redraws');
  const globals=['window','document','localStorage'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]);
  try {
    function trace(install,width,saved) {
      class Element {
        constructor(){this.children=[];this.classes=new Set();this.classList={toggle:(name,on)=>{const yes=on===undefined?!this.classes.has(name):on;if(yes)this.classes.add(name);else this.classes.delete(name);return yes;}};}
        set innerHTML(value){this.html=value;this.children=[];}
        appendChild(child){this.children.push(child);return child;}
        querySelector(){return this.children.find(c=>c.className==='pClose')||null;}
      }
      const nodes=new Map(['status','controls','tree','selPanel','soldier','minimapPanel','perfHud','launcher','hud','cPerf'].map(id=>[id,new Element()]));
      nodes.get('cPerf').checked=true;
      const store=new Map(saved===null?[]:[['legioPanels',saved]]),ops=[];
      globalThis.window={innerWidth:width,innerHeight:800};
      globalThis.document={createElement:()=>new Element()};
      globalThis.localStorage={getItem:key=>{ops.push(['get',key]);return store.get(key)||null;},setItem:(key,value)=>{ops.push(['set',key,value]);store.set(key,value);}};
      const panel=install(id=>nodes.get(id));
      const snapshot=()=>({nodes:[...nodes].map(([id,e])=>[id,[...e.classes],e.hidden,e.children.map(c=>[c.className,c.textContent,c.title])]),store:[...store],ops:[...ops]});
      const out=[snapshot()];
      if(nodes.get('launcher').children.length)nodes.get('launcher').children[0].onclick();
      out.push(snapshot());
      nodes.get('tree').querySelector().onclick();out.push(snapshot());
      nodes.get('launcher').children.find(b=>b.textContent===L('編成','Army')).onclick();out.push(snapshot());
      nodes.get('tree').innerHTML='redrawn tree';panel.ensurePanelButton('tree');panel.ensurePanelButton('tree');
      assert.equal(nodes.get('tree').children.length,1,'redraw installs exactly one close button');
      panel.ensurePanelButton('missing');
      nodes.get('perfHud').querySelector().onclick();assert(!nodes.get('hud').classes.has('perf-on'));
      nodes.get('launcher').children.find(b=>b.textContent===L('性能','Perf')).onclick();assert(nodes.get('hud').classes.has('perf-on'));
      out.push(snapshot());return out;
    }
    for(const [width,saved] of [[1200,null],[500,null],[1200,'{"tree":1}'],[1200,'{']])
      assert.deepEqual(trace(installPanels,width,saved),trace($=>oldInstall(L,$),width,saved));
  } finally {
    for(const [key,descriptor] of globals)if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];
  }
  console.log('PASS: original panel DOM/storage traces, narrow defaults, close/reopen, perf offset and tree-button recreation');
}

// Load complete independent module graphs: old AI must never call new helpers.
// The state accessor is appended ONLY to temporary copies of util.js; no rand probe
// is consumed and no test hook enters the application or changes the battle stream.
{
  const dir=mkdtempSync(join(tmpdir(),'refactor-midrun-'));
  try {
    writeFileSync(join(dir,'package.json'),'{"type":"module"}');
    symlinkSync(resolve(root,'node_modules'),join(dir,'node_modules'),'dir');
    const beforeDir=join(dir,'before'),afterDir=join(dir,'after');
    for(const file of gitText(['ls-tree','-r','--name-only','20a58fe','src']).trim().split('\n')) {
      if(!file.endsWith('.js'))continue;
      const dest=join(beforeDir,file);mkdirSync(resolve(dest,'..'),{recursive:true});
      writeFileSync(dest,originalSource(file,'20a58fe'));
    }
    cpSync(resolve(root,'src'),join(afterDir,'src'),{recursive:true});
    for(const folder of [beforeDir,afterDir]) {
      const file=join(folder,'src/util.js');
      writeFileSync(file,readFileSync(file,'utf8')+'\nexport function __refactorSeed() { return seed >>> 0; }\n');
    }
    async function graph(folder,scenario) {
      const load=file=>import(pathToFileURL(join(folder,'src',file)).href);
      return { ...(await load('sim/world.js')), ...(await load('sim/projectiles.js')),
        ...(await load('sim/stage.js')), ...(await load('sim/nav.js')),
        ...(await load('sim/engineering.js')), ...(await load('sim/command.js')),
        ...(await load('sim/objective.js')), ...(await load('terrain.js')),
        ...(await load(scenario)), ...(await load('util.js')) };
    }
    const before=await graph(beforeDir,'scenario.js'),after=await graph(afterDir,'scenario/scenario.js');
    function record(api,stageId,mode) {
      const stage=api.buildStage(stageId,.4);api.setStage(stage);
      const w=new api.World(stage,new api.Nav(stage));w.proj=new api.Projectiles();
      w.engineering=new api.Engineering(w);w.command=new api.Command(w);
      api.buildScenario(w,stageId,'S',7);w.command.setup();w.objective=new api.Objective(w,mode,w.builder);
      if(stageId==='siege')assert.equal(stage.rings.length,3,'triple-wall scenario');
      if(mode==='escort')assert.equal(w.objective.wagons.length,5,'active escort objective');
      let events=[],buffer=new Float64Array(0),targetSeen=false;const trace=[],kinds=new Set();
      w.on((type,d)=>{ kinds.add(type);events.push([type,d?.id??null,d?.idx??null,d?.team??null,d?.reg?.id??null,d?.x??null,d?.z??null]); });
      function tick() {
        w.update(1/60);
        const n=w.agents.length*16;if(buffer.length<n)buffer=new Float64Array(n);
        const crew=[];
        for(let i=0;i<w.agents.length;i++) {
          const a=w.agents[i],o=i*16;
          buffer.set([a.id,a.target?.id||0,a.atkTarget?.id||0,a.shotT?.id||0,a.state,a.x,a.y,a.z,a.hp,a.morale,a.stamina,a.heading,a.weapon,a.ammo,a.fleeing?1:0,a.slot],o);
          if(a.target)targetSeen=true;
          if(a.crew)crew.push(a.crew.map(c=>[c.target?.id||0,c.hp,c.alive,c.st.action]));
        }
        const orders=w.regs.map(r=>[r.id,r.order,r.targetReg?.id??null,r.ax,r.az,r.tx,r.tz,r.charging,r.alive,r.task?.type??null]);
        const h=createHash('sha256');h.update(Buffer.from(buffer.buffer,0,n*8));h.update(JSON.stringify([orders,crew,events]));
        trace.push([h.digest('hex'),api.__refactorSeed()]);events=[];
      }
      for(let i=0;i<60;i++)tick();w.start();
      for(let i=0;i<90*60;i++)tick();
      assert(targetSeen,stageId+'/'+mode+' must exercise combat targeting');
      assert(kinds.size>5,'event-order oracle must exercise varied events');
      return trace;
    }
    for(const [stage,mode] of [['field','annihilate'],['field','escort'],['siege','annihilate']]) {
      const expected=record(before,stage,mode),got=record(after,stage,mode);
      assert.equal(got.length,expected.length);
      for(let i=0;i<got.length;i++)assert.deepEqual(got[i],expected[i],`${stage}/${mode} tick ${i}: orders, targets, events, state or PRNG drift`);
      console.log(`PASS: ${stage}/${mode} mid-run ${got.length} ticks; isolated base graph, orders/targets/events/positions and PRNG state identical`);
    }
  } finally { rmSync(dir,{recursive:true,force:true}); }
}

// Replay each gesture against the original rig and compare after every input.
{
  const { CameraRig } = await import('../src/camera/camera.js');
  const base = (await original('src/camera.js')).CameraRig;
  function replay(Rig) {
    const handlers = new Map();
    const dom = { addEventListener(type, cb) { handlers.set(type, cb); } };
    globalThis.window = dom;
    try {
      const rig = new Rig({ fov: 50 }, dom);
      rig.mode = 'cine';
      const states = [];
      function send(type, props = {}) {
        handlers.get(type)({ type, target: {}, preventDefault() {}, ...props });
        states.push([rig.mode, rig.target.toArray(), rig.yaw, rig.pitch, rig.dist, [...rig.keys]]);
      }
      function touch(type, ...points) {
        send(type, {changedTouches: points.map(([identifier, clientX, clientY]) => ({identifier, clientX, clientY}))});
      }
      send('keydown', {code: 'KeyW'});
      send('blur');
      send('mousedown', {button: 1});
      send('mousemove', {movementX: 12, movementY: 4});
      send('mouseup');
      send('wheel', {deltaY: -20});
      touch('touchstart', [1, 10, 20], [2, 40, 50]);
      touch('touchmove', [1, 12, 25], [2, 50, 55]);
      touch('touchmove', [2, 70, 45]);
      touch('touchend', [2, 70, 45]);
      touch('touchmove', [1, 18, 33]);
      touch('touchend', [1, 18, 33]);
      return states;
    } finally { delete globalThis.window; }
  }
  assert.deepEqual(replay(CameraRig), replay(base));
  console.log('PASS: camera input replay including pinch to pan');
}

// Each rig module starts with the same private camera PRNG seed.
{
  const { PerspectiveCamera } = await import('three');
  const { setStage } = await import('../src/terrain.js');
  const stage = buildStage('field', .4);
  setStage(stage);
  const base = (await original('src/camera.js')).CameraRig;
  const current = (await import('../src/camera/camera.js?frame-oracle')).CameraRig;
  function frames(Rig) {
    const dom = { addEventListener() {} };
    globalThis.window = dom;
    try {
      const camera = new PerspectiveCamera(50, 1, .1, 1000);
      const rig = new Rig(camera, dom);
      rig.mode = 'cine';
      const r = {team: 0, alive: 8, cx: 8, cz: 4, cols: 4, spX: 1};
      const er = {...r, team: 1, cx: 28, cz: 32};
      const a = {x: 9, z: 8, kind: 0, heading: .6, state: 0, reg: r};
      const world = {stage, regs: [r, er], agents: [a], armies: [], time: 0, phase: 'battle', on() {}};
      const trace = [];
      const types = ['side', 'chase', 'anticipate', 'front', 'low', 'high', 'wide', 'vista', 'crane'];
      while (types.length) {
        const type = rig.pickShotType(types);
        types.splice(types.indexOf(type), 1);
        rig.shot = {type, a, r, er, tr: er, rx: 8, rz: 4, ex: 28, ez: 32, fx: 18, fz: 18, t: 0, side: 1, span: 45, ang: .4};
        rig.cut = true;
        rig.shotT = 10;
        rig.dangerT = 10;
        camera.fov = 41;
        for (const dt of [1/30, 1/60, .041, 1/60]) {
          world.time += dt;
          a.z += dt;
          rig.update(dt, world);
          trace.push([type, camera.position.toArray(), rig.smoothLook.toArray(), camera.fov]);
        }
      }
      world.landing = { boats: [{ x: 200, z: 120, cargo: [a] }] };
      for (let i = 0; i < 6; i++) {
        rig.nextStop(world, i === 0);
        trace.push([{...rig.tour}, rig.tourT, rig.target.toArray(), rig.dist]);
      }
      return trace;
    } finally { delete globalThis.window; }
  }
  assert.deepEqual(frames(current), frames(base));
  console.log('PASS: nine shot compositions, seeded choices and fixed-dt camera frames');
}
