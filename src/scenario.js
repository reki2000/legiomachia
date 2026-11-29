// Army deployments for each stage.
import { Agent, Regiment } from './sim/world.js';
import { Army, Wing } from './sim/command.js';
import { Landing } from './sim/landing.js';
import { FireSystem } from './sim/fire.js';
import { setupDynamics } from './sim/dynamics.js';
import { randRange, setSeed } from './util.js';
import { W_BANNER, SH_NONE } from './anim/human.js';
import { K_INF, K_CAV, K_ENG, K_DOG, K_ELE, K_CHR, TYPES, commanderLook, TEAM_FLAG } from './sim/defs.js';

const SPACING = {
  sword: [1.35, 1.55], axe: [1.45, 1.65], mace: [1.45, 1.65], spear: [1.3, 1.5], pike: [1.3, 1.45],
  jav: [1.8, 1.9], sling: [1.8, 1.9], archer: [1.6, 1.7], xbow: [1.6, 1.7], engineer: [1.7, 1.8],
  cav: [3.2, 5.2], hcav: [3.6, 5.6], cata: [3.0, 5.0], camel: [3.4, 5.4], guard: [3.0, 4.8], officer: [3, 4], general: [3, 4],
  ele: [12, 10], chr: [7, 9], dog: [2.0, 2.2], ram: [8, 10], onager: [9, 9], wagon: [8, 9],
};

export const SIZES = { S: 0.4, M: 1, L: 2.2, XL: 5, XXL: 10 };

class Builder {
  constructor(world, sq, S) {
    this.w = world; this.sq = sq; this.S = S;
    const fn = world.factionNames || ['軍団', '東方王国'];
    this.armies = [new Army(0, fn[0]), new Army(1, fn[1])];
    world.armies = this.armies;
    this.wings = [{}, {}];
    this.cm = 1; // formations narrower (cm < 1) and deeper where the ground is tight
  }
  wing(team, key, role = 'line') {
    let w = this.wings[team][key];
    if (!w) { w = new Wing(this.armies[team], key, role); this.wings[team][key] = w; this.armies[team].wings.push(w); }
    return w;
  }
  reg(team, type, cols, rows, x, z, name, o = {}) {
    const w = this.w;
    const scale = o.fixed ? 1 : this.sq, cm = o.fixed ? 1 : this.cm;
    const c = Math.max(1, Math.round(cols * scale * cm));
    const r = Math.max(1, Math.round(rows * scale / cm));
    const facing = o.facing !== undefined ? o.facing : team === 0 ? 0 : Math.PI;
    // era-pack types fall back to kind-based spacing (foot 1.35/1.55,
    // horse 3.2/5.2, engines 8/9, beasts 10/10, dogs 2/2.2)
    const TT = TYPES[type];
    const [sx, sz] = SPACING[type] || (TT.kind === K_CAV ? [3.2, 5.2] : TT.kind === K_ENG ? [8, 9] : TT.kind === K_DOG ? [2.0, 2.2] : TT.kind === K_ELE || TT.kind === K_CHR ? [10, 10] : [1.35, 1.55]);
    const q = o.q !== undefined ? o.q : 0.5;
    const R = w.addRegiment(new Regiment(w, team, type, c, sx, sz, x, z, facing, name, q));
    if (TYPES[type] && TYPES[type].feigned) R.feigned = true;
    const p = { x: 0, z: 0 };
    for (let i = 0; i < c * r; i++) {
      const a = new Agent(team, type, R, q);
      R.slotPos(i, p);
      a.x = p.x + randRange(-0.12, 0.12); a.z = p.z + randRange(-0.12, 0.12);
      a.heading = facing + randRange(-0.08, 0.08);
      a.slot = i;
      w.addAgent(a);
      R.agents.push(a);
    }
    R.initial = R.agents.length;
    R.pairBuddies();
    R.cx = x; R.cz = z; R.alive = R.initial;
    R.slotMap = R.agents.slice();
    // captain in the middle of the front rank, standard bearer behind him
    if (R.agents.length >= 8 && (R.kind === K_INF || R.kind === K_CAV)) {
      const cap = R.agents[Math.floor(c / 2)];
      cap.captain = true; cap.rank = 1;
      cap.baseMorale += 0.15; cap.morale = cap.baseMorale;
      if (cap.kind === K_INF) commanderLook(cap.look, team, 0);
      else commanderLook(cap.crew[0].look, team, 0);
      R.captain = cap;
      if (R.kind === K_INF && R.agents.length >= 16 && r >= 2) {
        const b = R.agents[Math.floor(c / 2) + c];
        b.bearer = true; b.weapon = W_BANNER; b.shield = SH_NONE; b.look.flag = TEAM_FLAG[team];
        R.bearer = b;
      }
    }
    const wing = this.wing(team, o.wing || '中央', o.role);
    wing.regs.push(R); R.wing = wing;
    return R;
  }
  officer(team, wingKey, x, z, name) {
    const R = this.reg(team, 'officer', 1, 1, x, z, name, { fixed: true, wing: wingKey, q: 0.9 });
    const a = R.agents[0];
    a.rank = 2; commanderLook(a.crew[0].look, team, 1);
    this.wing(team, wingKey).commander = a;
    a.px = x; a.pz = z;
    return a;
  }
  general(team, x, z, guards) {
    const R = this.reg(team, 'general', 1, 1, x, z, '総大将', { fixed: true, wing: '本陣', q: 1 });
    const a = R.agents[0];
    a.rank = 3; commanderLook(a.crew[0].look, team, 2);
    a.px = x; a.pz = z;
    this.armies[team].general = a;
    const dir = team === 0 ? -1 : 1;
    const G = this.reg(team, 'guard', guards, 1, x, z + dir * 7, '親衛隊', { fixed: true, wing: '本陣', q: 0.95 });
    G.follow = a;
    this.armies[team].guard = G;
    return a;
  }
}

export function buildScenario(world, stageKind, sizeKey = 'M', seed = 7) {
  setSeed(seed);
  world.seed = seed;
  const m = SIZES[sizeKey] || 1;
  const sq = Math.sqrt(m);
  const b = new Builder(world, sq, world.stage.S);
  const st = world.stage;
  world.builder = b;
  // era packs may replace the deployment wholesale (world.eraDeploy is
  // set by main.js from the two teams' packs; it returns true when it
  // handled this stage kind, false to fall through to the standard one)
  const eraHandled = world.eraDeploy ? world.eraDeploy(b, st) : false;
  if (eraHandled) { /* deployed by the era pack */ }
  else if (st.kind === 'river') river(b, st);
  else if (st.kind === 'harbor') { harbor(b, st); if (st.id === 'naval') navalMarines(b, st); }
  else if (st.kind === 'siege') siege(b, st);
  else if (st.id === 'ambush') ambush(b, st);
  else if (st.id === 'canyon' || st.id === 'landslide') field(b, { kx: 0.45, kz: 1.5, cm: 0.55, narrow: true });
  else if (st.id === 'hills') field(b, { hills: true });
  else field(b, {});
  // era packs may attach dramatic extras (fire ships and the like)
  if (world.eraStageHooks) for (const h of world.eraStageHooks) h(b, st);
  // fire and dramatic stage dynamics attach to the finished deployment
  if (st.id === 'burnforest' || st.id === 'firestorm') world.fire = new FireSystem(world);
  setupDynamics(world);
  return world;
}

// ------------------------------------------------------------------ ambush in the pass
// The Legion marches through the canyon in a long column; the Kingdom waits on the
// slopes above the neck and springs down on it.
function ambush(b, st) {
  b.cm = 0.5;
  b.armies[1].posture = 'defend';
  const half = z => st.canyonHalf(z);
  // Red: a marching column along the pass, head at the neck
  b.reg(0, 'jav', 12, 3, 0, -18, '先行投槍兵', { wing: '中央', q: 0.45 });
  b.reg(0, 'sword', 14, 6, 0, -52, '第1大隊', { wing: '中央', q: 0.6 });
  b.reg(0, 'sword', 14, 6, 0, -88, '第2大隊', { wing: '中央', q: 0.6 });
  b.reg(0, 'archer', 16, 3, 0, -116, '弓兵隊', { wing: '中央' });
  b.reg(0, 'spear', 14, 6, 0, -146, '槍兵隊', { wing: '予備', role: 'reserve', q: 0.7 });
  b.reg(0, 'cav', 6, 2, 0, -176, '騎兵', { wing: '予備', role: 'reserve' });
  b.reg(0, 'engineer', 8, 2, 6, -196, '工兵隊', { wing: '予備', role: 'reserve' });
  b.officer(0, '中央', 0, -108, '中央将');
  b.officer(0, '予備', 0, -186, '予備将');
  b.general(0, 0, -214, 5);
  // Blue: missile troops on both slopes, heavy foot ready to drop into the neck
  for (const sd of [-1, 1]) {
    const sx = sd * (half(-30) + 5);
    b.reg(1, 'archer', 16, 3, sx, -30, sd < 0 ? '崖上弓兵 西' : '崖上弓兵 東', { wing: sd < 0 ? '左翼' : '右翼', q: 0.55 });
    b.reg(1, 'sling', 12, 3, sd * (half(6) + 5), 6, sd < 0 ? '崖上投石 西' : '崖上投石 東', { wing: sd < 0 ? '左翼' : '右翼' });
    b.reg(1, 'jav', 12, 3, sd * (half(34) + 4), 34, sd < 0 ? '崖上投槍 西' : '崖上投槍 東', { wing: sd < 0 ? '左翼' : '右翼', q: 0.45 });
    b.reg(1, 'axe', 12, 5, sd * (half(0) + 3), -2, sd < 0 ? '伏兵斧兵 西' : '伏兵斧兵 東', { wing: sd < 0 ? '左翼' : '右翼', q: 0.5 });
  }
  b.reg(1, 'spear', 14, 6, 0, 66, '出口槍兵', { wing: '中央', q: 0.6 });
  b.reg(1, 'hcav', 8, 3, -30, 96, '弓騎兵', { wing: '左翼' });
  b.reg(1, 'cata', 8, 3, 34, 100, '重装騎兵', { wing: '右翼', q: 0.8 });
  b.officer(1, '左翼', -half(20) - 4, 20, '左翼将');
  b.officer(1, '右翼', half(20) + 4, 20, '右翼将');
  b.officer(1, '中央', 0, 84, '中央将');
  b.general(1, 0, 122, 5);
}

// Kingdom marines for the naval stage: placed in the sea, then taken aboard the
// galleys by Dynamics.setupGalleys (they are not in world.agents until they board).
function navalMarines(b, st) {
  const H = st.harbor;
  const m1 = b.reg(1, 'sword', 12, 5, -120 * st.S, H.shore - 105, 'ガレー海兵 I', { wing: '海兵', q: 0.6 });
  m1.galley = 0;
  const m2 = b.reg(1, 'archer', 14, 3, 130 * st.S, H.shore - 120, 'ガレー海兵 II', { wing: '海兵' });
  m2.galley = 1;
}

// ------------------------------------------------------------------ plains
function field(b, o = {}) {
  const kx = o.kx || 1, kz = o.kz || 1;
  if (o.cm) b.cm = o.cm;
  const X = v => v * Math.max(1, b.sq * 0.8) * kx;
  const Z = v => v * Math.max(1, b.sq * 0.35) * kz;
  // big beasts stand abreast in threes where the ground is tight
  const abreast = n => (o.narrow ? [Math.min(n, 3), Math.ceil(n / 3)] : [n, 1]);
  // Red: the Legion
  b.reg(0, 'jav', 14, 3, X(-40), Z(-38), '軽装投槍兵 I', { wing: '中央', q: 0.4 });
  b.reg(0, 'jav', 14, 3, X(40), Z(-38), '軽装投槍兵 II', { wing: '中央', q: 0.4 });
  b.reg(0, 'sword', 16, 7, X(-54), Z(-55), '第1大隊', { wing: '右翼', q: 0.6 });
  b.reg(0, 'sword', 16, 7, X(-18), Z(-55), '第2大隊', { wing: '中央', q: 0.65 });
  b.reg(0, 'sword', 16, 7, X(18), Z(-55), '第3大隊', { wing: '中央', q: 0.65 });
  b.reg(0, 'sword', 16, 7, X(54), Z(-55), '第4大隊', { wing: '左翼', q: 0.6 });
  b.reg(0, 'spear', 16, 5, X(-36), Z(-78), '古参兵 右', { wing: '予備', role: 'reserve', q: 0.9 });
  b.reg(0, 'spear', 16, 5, X(36), Z(-78), '古参兵 左', { wing: '予備', role: 'reserve', q: 0.9 });
  o.hills ? b.reg(0, 'archer', 20, 4, -100, -14, 'クレタ弓兵', { wing: '中央', q: 0.6, fixed: true }) : b.reg(0, 'archer', 20, 4, X(-34), Z(-95), 'クレタ弓兵', { wing: '中央', q: 0.6 });
  o.hills ? b.reg(0, 'sling', 16, 3, -72, -10, 'バレアレス投石兵', { wing: '中央', q: 0.6, fixed: true }) : b.reg(0, 'sling', 16, 3, X(0), Z(-92), 'バレアレス投石兵', { wing: '中央', q: 0.6 });
  b.reg(0, 'archer', 20, 4, X(34), Z(-95), '弓兵隊', { wing: '中央', q: 0.5 });
  b.reg(0, 'cav', 8, 3, X(-104), Z(-62), '騎兵 右翼', { wing: '右翼', q: 0.6 });
  b.reg(0, 'dog', 10, 2, X(-84), Z(-70), 'モロシアン犬', { wing: '右翼', q: 0.6 });
  b.reg(0, 'cav', 8, 3, X(104), Z(-62), '騎兵 左翼', { wing: '左翼', q: 0.6 });
  b.reg(0, 'engineer', 8, 2, X(0), Z(-104), '工兵隊', { wing: '予備', role: 'reserve', q: 0.5 });
  b.reg(0, 'onager', 2, 1, X(0), Z(-112), '投石機', { wing: '予備', role: 'reserve', fixed: true });
  b.officer(0, '右翼', X(-70), Z(-85), '右翼将');
  b.officer(0, '中央', X(0), Z(-80), '中央将');
  b.officer(0, '左翼', X(70), Z(-85), '左翼将');
  b.officer(0, '予備', X(0), Z(-120), '予備将');
  b.general(0, X(0), Z(-130), 6);

  // Blue: the Eastern kingdom
  b.reg(1, 'ele', ...abreast(Math.max(3, Math.round(6 * b.sq))), 0, Z(40), '戦象隊', { wing: '中央', fixed: true });
  b.reg(1, 'pike', 18, 8, X(-24), Z(58), 'ファランクス I', { wing: '中央', q: 0.6 });
  b.reg(1, 'pike', 18, 8, X(24), Z(58), 'ファランクス II', { wing: '中央', q: 0.6 });
  b.reg(1, 'spear', 16, 7, X(-76), Z(60), '重装槍兵', { wing: '左翼', q: 0.55 });
  b.reg(1, 'axe', 14, 7, X(76), Z(60), '蛮族斧兵', { wing: '右翼', q: 0.45 });
  o.hills ? b.reg(1, 'archer', 20, 4, 96, 34, '弓兵隊', { wing: '中央', q: 0.5, fixed: true }) : b.reg(1, 'archer', 20, 4, X(-30), Z(80), '弓兵隊', { wing: '中央', q: 0.5 });
  o.hills ? b.reg(1, 'xbow', 20, 3, 68, 30, '弩兵隊', { wing: '中央', q: 0.55, fixed: true }) : b.reg(1, 'xbow', 20, 3, X(30), Z(80), '弩兵隊', { wing: '中央', q: 0.55 });
  b.reg(1, 'chr', ...(o.narrow ? [3, Math.ceil(Math.max(3, Math.round(5 * b.sq)) * 2 / 3)] : [Math.max(3, Math.round(5 * b.sq)), 2]), X(-126), Z(62), '鎌戦車隊', { wing: '左翼', fixed: true });
  b.reg(1, 'hcav', 8, 3, X(-146), Z(82), '弓騎兵', { wing: '左翼', q: 0.6 });
  b.reg(1, 'camel', 8, 3, X(124), Z(62), '駱駝騎兵', { wing: '右翼', q: 0.5 });
  b.reg(1, 'cata', 8, 3, X(108), Z(80), '重装騎兵', { wing: '右翼', q: 0.8 });
  b.reg(1, 'mace', 14, 6, X(0), Z(94), '徴募兵', { wing: '予備', role: 'reserve', q: 0.25 });
  b.reg(1, 'engineer', 8, 2, X(0), Z(104), '工兵隊', { wing: '予備', role: 'reserve' });
  b.officer(1, '左翼', X(-80), Z(88), '左翼将');
  b.officer(1, '中央', X(0), Z(84), '中央将');
  b.officer(1, '右翼', X(80), Z(88), '右翼将');
  b.officer(1, '予備', X(20), Z(112), '予備将');
  b.general(1, X(0), Z(124), 6);
}

// ------------------------------------------------------------------ river crossing
function river(b, st) {
  const S = st.S, id = st.id;
  // where the crossings are decides how tightly the armies bunch: one bridge draws everybody to it
  const xm = { river: 1, ford: 0.85, bridge: 0.4, marsh: 0.85 }[id] || 1;
  const X = v => v * S * xm;
  b.armies[1].posture = 'defend';
  const wb = -150 * S * xm, fd = 150 * S * xm;
  // Blue holds the north bank
  b.reg(1, 'pike', 16, 6, 0, 34, '橋頭ファランクス', { wing: '中央', q: 0.65 });
  b.reg(1, 'archer', 20, 4, X(-26), 25, '弓兵隊', { wing: '中央' });
  b.reg(1, 'xbow', 20, 3, X(26), 25, '弩兵隊', { wing: '中央' });
  b.reg(1, 'spear', 16, 6, wb, 34, '木橋守備隊', { wing: '左翼', q: 0.5 });
  b.reg(1, 'sling', 14, 3, wb + X(36), 24, '投石兵', { wing: '左翼' });
  b.reg(1, 'engineer', 8, 2, wb + 12, 46, '工兵隊', { wing: '左翼' });
  b.reg(1, 'axe', 14, 6, fd, 36, '浅瀬守備隊', { wing: '右翼', q: 0.45 });
  b.reg(1, 'camel', 8, 3, fd + X(30), 58, '駱駝騎兵', { wing: '右翼' });
  b.reg(1, 'hcav', 8, 3, fd - X(40), 72, '弓騎兵', { wing: '右翼' });
  b.reg(1, 'ele', Math.max(2, Math.round(4 * b.sq)), 1, 0, 72, '戦象隊', { wing: '予備', role: 'reserve', fixed: true });
  b.reg(1, 'mace', 14, 6, X(-50), 76, '徴募兵', { wing: '予備', role: 'reserve', q: 0.3 });
  b.reg(1, 'cata', 8, 3, X(50), 82, '重装騎兵', { wing: '予備', role: 'reserve', q: 0.8 });
  b.officer(1, '左翼', wb + 30, 62, '左翼将');
  b.officer(1, '中央', 0, 56, '中央将');
  b.officer(1, '右翼', fd - 20, 62, '右翼将');
  b.officer(1, '予備', 10, 94, '予備将');
  b.general(1, 0, 106, 6);
  // Red must cross
  b.reg(0, 'sword', 16, 7, X(-34), -52, '第1大隊', { wing: '中央', q: 0.6 });
  b.reg(0, 'sword', 16, 7, 0, -52, '第2大隊', { wing: '中央', q: 0.65 });
  b.reg(0, 'sword', 16, 7, X(34), -52, '第3大隊', { wing: '中央', q: 0.6 });
  b.reg(0, 'archer', 20, 4, X(-40), -30, '弓兵隊', { wing: '中央' });
  b.reg(0, 'sling', 16, 3, X(40), -30, '投石兵', { wing: '中央' });
  b.reg(0, 'sword', 16, 6, wb, -50, '第4大隊', { wing: '右翼', q: 0.55 });
  b.reg(0, 'jav', 14, 3, wb + X(30), -34, '軽装兵', { wing: '右翼', q: 0.4 });
  b.reg(0, 'cav', 8, 3, fd, -56, '騎兵 I', { wing: '左翼' });
  b.reg(0, 'cav', 8, 3, fd + X(26), -60, '騎兵 II', { wing: '左翼' });
  b.reg(0, 'spear', 16, 6, fd - X(40), -50, '槍兵隊', { wing: '左翼' });
  b.reg(0, 'spear', 16, 6, 0, -80, '古参兵', { wing: '予備', role: 'reserve', q: 0.9 });
  b.reg(0, 'engineer', 10, 2, X(70), -58, '架橋工兵', { wing: '予備' });
  b.reg(0, 'onager', 2, 1, 0, -66, '投石機', { wing: '中央', fixed: true });
  b.reg(0, 'dog', 10, 2, X(-70), -62, '軍用犬', { wing: '右翼' });
  b.officer(0, '右翼', wb + 20, -74, '右翼将');
  b.officer(0, '中央', 0, -72, '中央将');
  b.officer(0, '左翼', fd - 20, -76, '左翼将');
  b.officer(0, '予備', 20, -96, '予備将');
  b.general(0, 0, -110, 6);
  // more pontoon companies where there is no bridge
  const extra = id === 'bridge' ? [-60] : [];
  for (const x of extra) b.reg(0, 'engineer', 10, 2, X(x), -76, '架橋工兵', { wing: '予備' });
  const RENAME = {
    marsh: { '橋頭ファランクス': '中央ファランクス', '木橋守備隊': '左岸守備隊', '浅瀬守備隊': '右岸守備隊', '架橋工兵': '工兵隊' },
    ford: { '橋頭ファランクス': '中央ファランクス', '木橋守備隊': '左岸守備隊', '浅瀬守備隊': '右岸守備隊', '架橋工兵': '工兵隊' },
    bridge: { '木橋守備隊': '左岸守備隊', '浅瀬守備隊': '右岸守備隊' },
  }[id];
  if (RENAME) for (const r of b.w.regs) if (RENAME[r.name]) r.name = RENAME[r.name];
}

// ------------------------------------------------------------------ harbour landing
// The Legion has landed on the beaches either side of the port; the basin keeps its two halves
// apart until they meet in the town. The Kingdom holds the quays, the flanks and the square.
function harbor(b, st) {
  const S = st.S, H = st.harbor;
  const Z = v => v * S;
  // landing columns are spaced by the width of a cohort, so that big armies still fit on the beaches
  const u = Math.max(1, (16 * b.sq * 1.4 + 14) / 52);
  const X = v => v * u;
  const E = H.Bw + 48 * S; // first landing column, just clear of the side warehouses
  b.armies[1].posture = 'defend';
  // Blue: archers on the north quay shoot across the basin; a phalanx holds the square
  b.reg(1, 'archer', 20, 4, -24 * S, H.zN + Z(5), '岸壁弓兵', { wing: '中央' });
  b.reg(1, 'xbow', 20, 3, 24 * S, H.zN + Z(5), '岸壁弩兵', { wing: '中央' });
  b.reg(1, 'pike', 16, 6, 0, H.square.z, '広場ファランクス', { wing: '中央', q: 0.65 });
  b.reg(1, 'spear', 16, 6, -E - X(40), Z(-34), '西岸守備隊', { wing: '左翼', q: 0.55 });
  b.reg(1, 'sling', 14, 3, -E - X(10), Z(-48), '投石兵', { wing: '左翼' });
  b.reg(1, 'sword', 14, 6, -E - X(95), Z(-28), '市民兵', { wing: '左翼', q: 0.35 });
  b.reg(1, 'axe', 16, 6, E + X(40), Z(-34), '東岸守備隊', { wing: '右翼', q: 0.45 });
  b.reg(1, 'camel', 8, 3, E + X(100), Z(-16), '駱駝騎兵', { wing: '右翼' });
  b.reg(1, 'hcav', 8, 3, E + X(60), Z(4), '弓騎兵', { wing: '右翼' });
  b.reg(1, 'ele', Math.max(2, Math.round(4 * b.sq)), 1, 0, H.townZ1 + Z(20), '戦象隊', { wing: '予備', role: 'reserve', fixed: true });
  b.reg(1, 'mace', 14, 6, -60 * S, H.townZ1 + Z(22), '徴募兵', { wing: '予備', role: 'reserve', q: 0.3 });
  b.reg(1, 'cata', 8, 3, 64 * S, H.townZ1 + Z(26), '重装騎兵', { wing: '予備', role: 'reserve', q: 0.8 });
  b.officer(1, '左翼', -E - X(40), Z(-12), '左翼将');
  b.officer(1, '中央', 0, H.square.z + Z(14), '中央将');
  b.officer(1, '右翼', E + X(40), Z(-12), '右翼将');
  b.officer(1, '予備', 20 * S, H.townZ1 + Z(38), '予備将');
  b.general(1, 0, H.townZ1 + Z(48), 6);
  // Red: two landings, west and east of the harbour
  const zf = Z(-96);
  b.reg(0, 'sword', 16, 7, -E, zf, '第1大隊', { wing: '右翼', q: 0.65 });
  b.reg(0, 'sword', 16, 7, -E - X(52), zf, '第2大隊', { wing: '右翼', q: 0.6 });
  b.reg(0, 'spear', 16, 6, -E - X(104), zf, '第4大隊', { wing: '右翼', q: 0.55 });
  b.reg(0, 'archer', 20, 4, -E - X(26), zf + Z(20), '弓兵隊', { wing: '右翼' });
  b.reg(0, 'jav', 14, 3, -E - X(84), zf + Z(18), '軽装兵', { wing: '右翼', q: 0.4 });
  b.reg(0, 'dog', 10, 2, -E - X(104), zf - Z(20), '軍用犬', { wing: '右翼' });
  b.reg(0, 'sword', 16, 7, E, zf, '第3大隊', { wing: '左翼', q: 0.65 });
  b.reg(0, 'sword', 16, 7, E + X(52), zf, '第5大隊', { wing: '左翼', q: 0.6 });
  b.reg(0, 'spear', 16, 6, E + X(104), zf, '槍兵隊', { wing: '左翼', q: 0.55 });
  b.reg(0, 'sling', 16, 3, E + X(26), zf + Z(18), '投石兵', { wing: '左翼' });
  b.reg(0, 'cav', 8, 3, E + X(104), zf - Z(20), '騎兵', { wing: '左翼' });
  b.reg(0, 'spear', 16, 5, -E - X(44), zf - Z(18), '古参兵', { wing: '予備', role: 'reserve', q: 0.9 });
  b.reg(0, 'sword', 14, 5, E + X(44), zf - Z(18), '海兵隊', { wing: '予備', role: 'reserve', q: 0.75 });
  b.officer(0, '右翼', -E - X(10), zf - Z(14), '右翼将');
  b.officer(0, '左翼', E + X(10), zf - Z(14), '左翼将');
  b.officer(0, '予備', E + X(74), zf - Z(22), '予備将');
  b.general(0, -E - X(74), zf - Z(18), 6);
  // and all of them are still out at sea
  b.w.landing = new Landing(b.w);
}

// ------------------------------------------------------------------ siege
function siege(b, st) {
  const C = st.city, S = st.S;
  const X = v => v * S;
  const [R1, R2, R3] = st.rings;
  // layered garrison: layerDefence (command.js) reads layer/home/wallPost
  const tag = (r, layer, wallPost) => { r.layer = layer; r.home = { x: r.cx, z: r.cz }; if (wallPost) r.wallPost = true; };
  b.armies[0].posture = 'assault';
  b.armies[1].posture = 'defend';
  // wall garrisons spawn on the ring traces themselves (nearest point
  // to the nominal post), so nobody starts off the wall on the slopes
  const post = (R, x) => st.tracePoint(R, x, R.zS);
  const p1a = post(R1, X(-84)), p1b = post(R1, X(-56)), p1c = post(R1, R1.gate.cx), p1d = post(R1, X(26)), p1e = post(R1, X(72)), p1f = post(R1, X(-104)), p1g = post(R1, X(98));
  const p2a = post(R2, X(-58)), p2b = post(R2, 0), p2c = post(R2, R2.gate.cx), p2d = post(R2, X(68)), p2e = post(R2, X(-84));
  const p3a = post(R3, X(-20)), p3b = post(R3, X(22));
  // Blue layer 1: the outer wall, and a reserve in the killing ground
  tag(b.reg(1, 'archer', 12, 2, p1a.x, p1a.z, '城壁弓兵 西', { wing: '外壁' }), 1, true);
  tag(b.reg(1, 'archer', 12, 2, p1b.x, p1b.z, '城壁弓兵 中西', { wing: '外壁' }), 1, true);
  tag(b.reg(1, 'xbow', 10, 2, p1c.x, p1c.z, '門楼弩兵', { wing: '外壁' }), 1, true);
  tag(b.reg(1, 'archer', 12, 2, p1d.x, p1d.z, '城壁弓兵 中東', { wing: '外壁' }), 1, true);
  tag(b.reg(1, 'archer', 12, 2, p1e.x, p1e.z, '城壁弓兵 東', { wing: '外壁' }), 1, true);
  tag(b.reg(1, 'spear', 15, 2, p1f.x, p1f.z, '城壁守備隊 西', { wing: '外壁', q: 0.55 }), 1, true);
  tag(b.reg(1, 'spear', 15, 2, p1g.x, p1g.z, '城壁守備隊 東', { wing: '外壁', q: 0.55 }), 1, true);
  tag(b.reg(1, 'pike', 10, 5, X(-30), R1.zS + 20, '門内ファランクス', { wing: '外壁', q: 0.65 }), 1);
  tag(b.reg(1, 'axe', 9, 5, X(24), R1.zS + 22, '斧兵', { wing: '外壁' }), 1);
  // Blue layer 2: the middle wall, and the bailey behind it
  tag(b.reg(1, 'archer', 8, 2, p2a.x, p2a.z, '二の丸弓兵 西', { wing: '二の丸' }), 2, true);
  tag(b.reg(1, 'archer', 8, 2, p2b.x, p2b.z, '二の丸弓兵 中', { wing: '二の丸' }), 2, true);
  tag(b.reg(1, 'xbow', 8, 2, p2c.x, p2c.z, '二の丸弩兵', { wing: '二の丸' }), 2, true);
  tag(b.reg(1, 'archer', 8, 2, p2d.x, p2d.z, '二の丸弓兵 東', { wing: '二の丸' }), 2, true);
  tag(b.reg(1, 'spear', 11, 2, p2e.x, p2e.z, '二の丸守備隊', { wing: '二の丸', q: 0.55 }), 2, true);
  tag(b.reg(1, 'sword', 9, 4, 0, R2.zS + 16, '市民兵', { wing: '二の丸', q: 0.3 }), 2);
  tag(b.reg(1, 'ele', Math.max(2, Math.round(2 * b.sq)), 1, X(-28), R2.zS + 14, '戦象', { wing: '二の丸', fixed: true }), 2);
  // Blue layer 3: the citadel wall and the last stand at the keep
  tag(b.reg(1, 'archer', 6, 2, p3a.x, p3a.z, '本丸弓兵', { wing: '本丸' }), 3, true);
  tag(b.reg(1, 'spear', 7, 2, p3b.x, p3b.z, '本丸守備隊', { wing: '本丸', q: 0.55 }), 3, true);
  tag(b.reg(1, 'sword', 7, 4, X(24), R3.zS + 14, '旗本', { wing: '本丸', q: 0.7 }), 3);
  b.officer(1, '外壁', X(20), R1.zS + 8, '外壁将');
  b.officer(1, '二の丸', X(-20), R2.zS + 10, '二の丸将');
  b.officer(1, '本丸', 0, R3.zS + 6, '本丸将');
  b.general(1, 0, C.keepRect.z0 - 2, 4);
  // Red: the besiegers — two rams for three gates (they re-task as each
  // gate falls), onagers, ladders and the assault columns. The rams
  // start close behind the assault line: a long approach under wall
  // fire kills their crews before they ever reach the gate.
  b.reg(0, 'ram', 1, 1, X(-44), -4, '破城槌 I', { wing: '中央', fixed: true });
  b.reg(0, 'ram', 1, 1, X(-2), -10, '破城槌 II', { wing: '中央', fixed: true });
  b.reg(0, 'ram', 1, 1, X(24), -16, '破城槌 III', { wing: '中央', fixed: true });
  b.reg(0, 'ram', 1, 1, X(58), -22, '破城槌 IV', { wing: '中央', fixed: true });
  b.reg(0, 'sword', 18, 6, X(-42), -14, '第1大隊', { wing: '中央', q: 0.65 });
  b.reg(0, 'sword', 18, 6, 0, -18, '第2大隊', { wing: '中央', q: 0.65 });
  b.reg(0, 'sword', 18, 6, X(42), -14, '第3大隊', { wing: '中央', q: 0.65 });
  b.reg(0, 'spear', 18, 6, X(-86), -14, '第4大隊', { wing: '右翼', q: 0.55 });
  b.reg(0, 'axe', 16, 6, X(86), -14, '同盟斧兵', { wing: '左翼', q: 0.45 });
  b.reg(0, 'archer', 22, 4, X(-50), -2, '弓兵隊 右', { wing: '右翼' });
  b.reg(0, 'archer', 22, 4, X(50), -2, '弓兵隊 左', { wing: '左翼' });
  b.reg(0, 'sling', 20, 3, X(20), 2, '投石兵', { wing: '中央' });
  b.reg(0, 'engineer', 10, 2, X(-30), -28, '梯子隊 I', { wing: '右翼', q: 0.65 });
  b.reg(0, 'engineer', 10, 2, X(30), -28, '梯子隊 II', { wing: '左翼', q: 0.65 });
  b.reg(0, 'sword', 18, 6, X(-22), -40, '第5大隊', { wing: '予備', role: 'reserve', q: 0.7 });
  b.reg(0, 'sword', 18, 6, X(22), -40, '第6大隊', { wing: '予備', role: 'reserve', q: 0.7 });
  b.reg(0, 'sword', 18, 6, 0, -58, '第7大隊', { wing: '予備', role: 'reserve', q: 0.7 });
  b.reg(0, 'onager', 4, 1, 0, -48, '投石機隊', { wing: '中央', fixed: true });
  b.reg(0, 'cav', 8, 3, X(-120), -40, '騎兵', { wing: '予備', role: 'reserve' });
  b.reg(0, 'dog', 10, 2, X(120), -36, '軍用犬', { wing: '予備', role: 'reserve' });
  b.officer(0, '右翼', X(-70), -40, '右翼将');
  b.officer(0, '中央', 0, -36, '中央将');
  b.officer(0, '左翼', X(70), -40, '左翼将');
  b.officer(0, '予備', X(-20), -70, '予備将');
  b.general(0, 0, -80, 6);
}

