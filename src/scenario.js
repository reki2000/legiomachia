// Army deployments for each stage.
import { L } from './i18n.js';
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
    const fn = world.factionNames || [L('軍団', "Legion"), L('東方王国', "Eastern Kingdom")];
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
    const wing = this.wing(team, o.wing || L('中央', "Centre"), o.role);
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
    const R = this.reg(team, 'general', 1, 1, x, z, L('総大将', "General"), { fixed: true, wing: L('本陣', "Headquarters"), q: 1 });
    const a = R.agents[0];
    a.rank = 3; commanderLook(a.crew[0].look, team, 2);
    a.px = x; a.pz = z;
    this.armies[team].general = a;
    const dir = team === 0 ? -1 : 1;
    const G = this.reg(team, 'guard', guards, 1, x, z + dir * 7, L('親衛隊', "Guards"), { fixed: true, wing: L('本陣', "Headquarters"), q: 0.95 });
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
  else if (st.id === 'wallpass') wallpass(b, st);
  else if (st.kind === 'siege') siege(b, st);
  else if (st.id === 'ambush') ambush(b, st);
  else if (st.id === 'coastal') coastal(b, st);
  else if (st.id === 'farmland') farmland(b, st);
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

// ------------------------------------------------------------------ farmland
// Open countryside with four hamlets, hedged fields, orchards and a winding stream:
// both armies deploy broadly across the fields and fight for the hamlets and fords.
function farmland(b, st) {
  const S = st.S;
  const X = v => v * S;
  // Red: south of the stream, wings aligned on the west, central and east hamlets
  b.reg(0, 'jav', 14, 3, X(-34), -68 * S, L('軽装投槍兵 I', 'Velites I'), { wing: L('中央', 'Centre'), q: 0.45 });
  b.reg(0, 'jav', 14, 3, X(34), -68 * S, L('軽装投槍兵 II', 'Velites II'), { wing: L('中央', 'Centre'), q: 0.45 });
  b.reg(0, 'sword', 16, 7, X(-30), -86 * S, L('第1大隊', '1st Cohort'), { wing: L('中央', 'Centre'), q: 0.65 });
  b.reg(0, 'sword', 16, 7, X(30), -86 * S, L('第2大隊', '2nd Cohort'), { wing: L('中央', 'Centre'), q: 0.65 });
  b.reg(0, 'sword', 16, 6, X(-108), -88 * S, L('第3大隊', '3rd Cohort'), { wing: L('右翼', 'Right wing'), q: 0.65 });
  b.reg(0, 'spear', 16, 6, X(108), -88 * S, L('第4大隊', '4th Cohort'), { wing: L('左翼', 'Left wing'), q: 0.6 });
  b.reg(0, 'spear', 16, 5, 0, -108 * S, L('古参兵', 'Veterans'), { wing: L('予備', 'Reserve'), role: 'reserve', q: 0.9 });
  b.reg(0, 'archer', 20, 4, X(-24), -100 * S, L('クレタ弓兵', 'Cretan Archers'), { wing: L('中央', 'Centre'), q: 0.6 });
  b.reg(0, 'sling', 16, 3, X(24), -100 * S, L('バレアレス投石兵', 'Balearic Slingers'), { wing: L('中央', 'Centre'), q: 0.6 });
  b.reg(0, 'cav', 8, 3, X(-150), -96 * S, L('騎兵 右翼', 'Cavalry Right Wing'), { wing: L('右翼', 'Right wing'), q: 0.6 });
  b.reg(0, 'cav', 8, 3, X(150), -96 * S, L('騎兵 左翼', 'Cavalry Left Wing'), { wing: L('左翼', 'Left wing'), q: 0.6 });
  b.reg(0, 'dog', 8, 2, X(-76), -92 * S, L('モロシアン犬', 'Molossian Hounds'), { wing: L('右翼', 'Right wing'), q: 0.6 });
  b.officer(0, L('右翼', 'Right wing'), X(-110), -106 * S, L('右翼将', 'Right wing commander'));
  b.officer(0, L('中央', 'Centre'), 0, -116 * S, L('中央将', 'Centre commander'));
  b.officer(0, L('左翼', 'Left wing'), X(110), -106 * S, L('左翼将', 'Left wing commander'));
  b.officer(0, L('予備', 'Reserve'), 0, -124 * S, L('予備将', 'Reserve commander'));
  b.general(0, 0, -132 * S, 6);

  // Blue: north of the stream, holding the central and eastern hamlets
  b.reg(1, 'ele', Math.max(3, Math.round(5 * b.sq)), 1, 0, 74 * S, L('戦象隊', 'War Elephants'), { wing: L('中央', 'Centre'), fixed: true });
  b.reg(1, 'pike', 18, 7, X(-32), 86 * S, L('ファランクス I', 'Phalanx I'), { wing: L('中央', 'Centre'), q: 0.55 });
  b.reg(1, 'pike', 18, 7, X(32), 86 * S, L('ファランクス II', 'Phalanx II'), { wing: L('中央', 'Centre'), q: 0.55 });
  b.reg(1, 'spear', 16, 6, X(-110), 112 * S, L('重装槍兵', 'Heavy Spearmen'), { wing: L('右翼', 'Right wing'), q: 0.6 });
  b.reg(1, 'axe', 14, 6, X(112), 88 * S, L('蛮族斧兵', 'Barbarian Axemen'), { wing: L('左翼', 'Left wing'), q: 0.45 });
  b.reg(1, 'archer', 20, 4, X(-24), 102 * S, L('弓兵隊', 'Archers'), { wing: L('中央', 'Centre') });
  b.reg(1, 'xbow', 16, 4, X(24), 102 * S, L('弩兵隊', 'Crossbowmen'), { wing: L('中央', 'Centre') });
  b.reg(1, 'hcav', 8, 3, X(-150), 96 * S, L('弓騎兵', 'Horse Archers'), { wing: L('右翼', 'Right wing') });
  b.reg(1, 'cata', 8, 3, X(152), 96 * S, L('重装騎兵', 'Cataphracts'), { wing: L('左翼', 'Left wing'), q: 0.75 });
  b.reg(1, 'sword', 14, 6, 0, 118 * S, L('徴募兵', 'Levies'), { wing: L('予備', 'Reserve'), role: 'reserve', q: 0.25 });
  b.officer(1, L('右翼', 'Right wing'), X(-112), 124 * S, L('右翼将', 'Right wing commander'));
  b.officer(1, L('中央', 'Centre'), 0, 114 * S, L('中央将', 'Centre commander'));
  b.officer(1, L('左翼', 'Left wing'), X(112), 106 * S, L('左翼将', 'Left wing commander'));
  b.officer(1, L('予備', 'Reserve'), 0, 128 * S, L('予備将', 'Reserve commander'));
  b.general(1, 0, 136 * S, 6);
}

// ------------------------------------------------------------------ coastal plain
// Landing force formed up ashore beside its beached ships; defender holds the open plain
// behind the dunes with the eastern lagoon anchoring one flank.
function coastal(b, st) {
  const S = st.S, sh = st.coastal.shore;
  const X = v => v * S;
  const z0 = sh + 26 * S; // just inland of the beached ships
  // Red: landing force arrayed along the beach and dune breach
  b.reg(0, 'jav', 14, 3, X(-32), z0 + 18, L('軽装投槍兵 I', 'Velites I'), { wing: L('中央', 'Centre'), q: 0.45 });
  b.reg(0, 'jav', 14, 3, X(18), z0 + 18, L('軽装投槍兵 II', 'Velites II'), { wing: L('中央', 'Centre'), q: 0.45 });
  b.reg(0, 'sword', 16, 7, X(-60), z0 + 8, L('第1大隊', '1st Cohort'), { wing: L('中央', 'Centre'), q: 0.65 });
  b.reg(0, 'sword', 16, 7, X(-18), z0 + 8, L('第2大隊', '2nd Cohort'), { wing: L('中央', 'Centre'), q: 0.65 });
  b.reg(0, 'sword', 16, 7, X(24), z0 + 8, L('第3大隊', '3rd Cohort'), { wing: L('中央', 'Centre'), q: 0.65 });
  b.reg(0, 'spear', 16, 6, X(-104), z0 + 4, L('第4大隊', '4th Cohort'), { wing: L('右翼', 'Right wing'), q: 0.6 });
  b.reg(0, 'spear', 16, 5, X(-40), z0 - 6, L('古参兵', 'Veterans'), { wing: L('予備', 'Reserve'), role: 'reserve', q: 0.9 });
  b.reg(0, 'archer', 20, 4, X(-24), z0 - 2, L('クレタ弓兵', 'Cretan Archers'), { wing: L('中央', 'Centre'), q: 0.6 });
  b.reg(0, 'sling', 16, 3, X(16), z0 - 2, L('バレアレス投石兵', 'Balearic Slingers'), { wing: L('中央', 'Centre'), q: 0.6 });
  b.reg(0, 'cav', 8, 3, X(-138), z0 + 4, L('騎兵 右翼', 'Cavalry Right Wing'), { wing: L('右翼', 'Right wing'), q: 0.6 });
  b.reg(0, 'cav', 8, 3, X(68), z0 + 6, L('騎兵 左翼', 'Cavalry Left Wing'), { wing: L('左翼', 'Left wing'), q: 0.6 });
  b.reg(0, 'dog', 8, 2, X(-116), z0 - 4, L('モロシアン犬', 'Molossian Hounds'), { wing: L('右翼', 'Right wing'), q: 0.6 });
  b.officer(0, L('右翼', 'Right wing'), X(-100), z0 - 10, L('右翼将', 'Right wing commander'));
  b.officer(0, L('中央', 'Centre'), X(-10), z0 - 12, L('中央将', 'Centre commander'));
  b.officer(0, L('左翼', 'Left wing'), X(60), z0 - 10, L('左翼将', 'Left wing commander'));
  b.officer(0, L('予備', 'Reserve'), X(-40), z0 - 16, L('予備将', 'Reserve commander'));
  b.general(0, X(-10), z0 - 18, 6);

  // Blue: defending army arrayed on the open coastal plain north of the dunes & lagoon
  b.armies[1].posture = 'defend';
  const z1 = 36 * S;
  b.reg(1, 'ele', Math.max(3, Math.round(5 * b.sq)), 1, X(-20), z1 - 12, L('戦象隊', 'War Elephants'), { wing: L('中央', 'Centre'), fixed: true });
  b.reg(1, 'pike', 18, 8, X(-50), z1 + 8, L('ファランクス I', 'Phalanx I'), { wing: L('中央', 'Centre'), q: 0.55 });
  b.reg(1, 'pike', 18, 8, X(8), z1 + 8, L('ファランクス II', 'Phalanx II'), { wing: L('中央', 'Centre'), q: 0.55 });
  b.reg(1, 'spear', 16, 7, X(-102), z1 + 6, L('重装槍兵', 'Heavy Spearmen'), { wing: L('右翼', 'Right wing'), q: 0.6 });
  b.reg(1, 'axe', 14, 7, X(56), z1 + 14, L('蛮族斧兵', 'Barbarian Axemen'), { wing: L('左翼', 'Left wing'), q: 0.45 });
  b.reg(1, 'archer', 20, 4, X(-34), z1 + 24, L('弓兵隊', 'Archers'), { wing: L('中央', 'Centre') });
  b.reg(1, 'xbow', 16, 4, X(20), z1 + 24, L('弩兵隊', 'Crossbowmen'), { wing: L('中央', 'Centre') });
  b.reg(1, 'chr', Math.max(4, Math.round(8 * b.sq)), 2, X(-138), z1, L('鎌戦車隊', 'Scythed Chariots'), { wing: L('右翼', 'Right wing'), fixed: true });
  b.reg(1, 'hcav', 8, 3, X(-150), z1 + 18, L('弓騎兵', 'Horse Archers'), { wing: L('右翼', 'Right wing') });
  b.reg(1, 'cata', 8, 3, X(92), z1 + 28, L('重装騎兵', 'Cataphracts'), { wing: L('左翼', 'Left wing'), q: 0.75 });
  b.reg(1, 'sword', 14, 6, X(-18), z1 + 42, L('徴募兵', 'Levies'), { wing: L('予備', 'Reserve'), role: 'reserve', q: 0.25 });
  b.officer(1, L('右翼', 'Right wing'), X(-110), z1 + 26, L('右翼将', 'Right wing commander'));
  b.officer(1, L('中央', 'Centre'), X(-18), z1 + 32, L('中央将', 'Centre commander'));
  b.officer(1, L('左翼', 'Left wing'), X(72), z1 + 34, L('左翼将', 'Left wing commander'));
  b.officer(1, L('予備', 'Reserve'), X(-18), z1 + 52, L('予備将', 'Reserve commander'));
  b.general(1, X(-18), z1 + 58, 6);
}

// ------------------------------------------------------------------ ambush in the pass
// The Legion marches through the canyon in a long column; the Kingdom waits on the
// slopes above the neck and springs down on it.
function ambush(b, st) {
  b.cm = 0.5;
  b.armies[1].posture = 'defend';
  const half = z => st.canyonHalf(z);
  // Red: a marching column along the pass, head at the neck
  b.reg(0, 'jav', 12, 3, 0, -18, L('先行投槍兵', "Vanguard Javelinmen"), { wing: L('中央', "Centre"), q: 0.45 });
  b.reg(0, 'sword', 14, 6, 0, -52, L('第1大隊', "1st Cohort"), { wing: L('中央', "Centre"), q: 0.6 });
  b.reg(0, 'sword', 14, 6, 0, -88, L('第2大隊', "2nd Cohort"), { wing: L('中央', "Centre"), q: 0.6 });
  b.reg(0, 'archer', 16, 3, 0, -116, L('弓兵隊', "Archers"), { wing: L('中央', "Centre") });
  b.reg(0, 'spear', 14, 6, 0, -146, L('槍兵隊', "Spearmen"), { wing: L('予備', "Reserve"), role: 'reserve', q: 0.7 });
  b.reg(0, 'cav', 6, 2, 0, -176, L('騎兵', "Cavalry"), { wing: L('予備', "Reserve"), role: 'reserve' });
  b.reg(0, 'engineer', 8, 2, 6, -196, L('工兵隊', "Engineers"), { wing: L('予備', "Reserve"), role: 'reserve' });
  b.officer(0, L('中央', "Centre"), 0, -108, L('中央将', "Centre commander"));
  b.officer(0, L('予備', "Reserve"), 0, -186, L('予備将', "Reserve commander"));
  b.general(0, 0, -214, 5);
  // Blue: missile troops on both slopes, heavy foot ready to drop into the neck
  for (const sd of [-1, 1]) {
    const sx = sd * (half(-30) + 5);
    b.reg(1, 'archer', 16, 3, sx, -30, sd < 0 ? L('崖上弓兵 西', "Clifftop Archers West") : L('崖上弓兵 東', "Clifftop Archers East"), { wing: sd < 0 ? L('左翼', "Left wing") : L('右翼', "Right wing"), q: 0.55 });
    b.reg(1, 'sling', 12, 3, sd * (half(6) + 5), 6, sd < 0 ? L('崖上投石 西', "Clifftop Slingers West") : L('崖上投石 東', "Clifftop Slingers East"), { wing: sd < 0 ? L('左翼', "Left wing") : L('右翼', "Right wing") });
    b.reg(1, 'jav', 12, 3, sd * (half(34) + 4), 34, sd < 0 ? L('崖上投槍 西', "Clifftop Javelinmen West") : L('崖上投槍 東', "Clifftop Javelinmen East"), { wing: sd < 0 ? L('左翼', "Left wing") : L('右翼', "Right wing"), q: 0.45 });
    b.reg(1, 'axe', 12, 5, sd * (half(0) + 3), -2, sd < 0 ? L('伏兵斧兵 西', "Ambush Axemen West") : L('伏兵斧兵 東', "Ambush Axemen East"), { wing: sd < 0 ? L('左翼', "Left wing") : L('右翼', "Right wing"), q: 0.5 });
  }
  b.reg(1, 'spear', 14, 6, 0, 66, L('出口槍兵', "Exit Spearmen"), { wing: L('中央', "Centre"), q: 0.6 });
  b.reg(1, 'hcav', 8, 3, -30, 96, L('弓騎兵', "Horse Archers"), { wing: L('左翼', "Left wing") });
  b.reg(1, 'cata', 8, 3, 34, 100, L('重装騎兵', "Cataphracts"), { wing: L('右翼', "Right wing"), q: 0.8 });
  b.officer(1, L('左翼', "Left wing"), -half(20) - 4, 20, L('左翼将', "Left wing commander"));
  b.officer(1, L('右翼', "Right wing"), half(20) + 4, 20, L('右翼将', "Right wing commander"));
  b.officer(1, L('中央', "Centre"), 0, 84, L('中央将', "Centre commander"));
  b.general(1, 0, 122, 5);
}

// Kingdom marines for the naval stage: placed in the sea, then taken aboard the
// galleys by Dynamics.setupGalleys (they are not in world.agents until they board).
function navalMarines(b, st) {
  const H = st.harbor;
  const m1 = b.reg(1, 'sword', 12, 5, -120 * st.S, H.shore - 105, L('ガレー海兵 I', "Galley Marines I"), { wing: L('海兵', "Marines"), q: 0.6 });
  m1.galley = 0;
  const m2 = b.reg(1, 'archer', 14, 3, 130 * st.S, H.shore - 120, L('ガレー海兵 II', "Galley Marines II"), { wing: L('海兵', "Marines") });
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
  b.reg(0, 'jav', 14, 3, X(-40), Z(-38), L('軽装投槍兵 I', "Light Javelinmen I"), { wing: L('中央', "Centre"), q: 0.4 });
  b.reg(0, 'jav', 14, 3, X(40), Z(-38), L('軽装投槍兵 II', "Light Javelinmen II"), { wing: L('中央', "Centre"), q: 0.4 });
  b.reg(0, 'sword', 16, 7, X(-54), Z(-55), L('第1大隊', "1st Cohort"), { wing: L('右翼', "Right wing"), q: 0.6 });
  b.reg(0, 'sword', 16, 7, X(-18), Z(-55), L('第2大隊', "2nd Cohort"), { wing: L('中央', "Centre"), q: 0.65 });
  b.reg(0, 'sword', 16, 7, X(18), Z(-55), L('第3大隊', "3rd Cohort"), { wing: L('中央', "Centre"), q: 0.65 });
  b.reg(0, 'sword', 16, 7, X(54), Z(-55), L('第4大隊', "4th Cohort"), { wing: L('左翼', "Left wing"), q: 0.6 });
  b.reg(0, 'spear', 16, 5, X(-36), Z(-78), L('古参兵 右', "Veterans Right"), { wing: L('予備', "Reserve"), role: 'reserve', q: 0.9 });
  b.reg(0, 'spear', 16, 5, X(36), Z(-78), L('古参兵 左', "Veterans Left"), { wing: L('予備', "Reserve"), role: 'reserve', q: 0.9 });
  o.hills ? b.reg(0, 'archer', 20, 4, -100, -14, L('クレタ弓兵', "Cretan Archers"), { wing: L('中央', "Centre"), q: 0.6, fixed: true }) : b.reg(0, 'archer', 20, 4, X(-34), Z(-95), L('クレタ弓兵', "Cretan Archers"), { wing: L('中央', "Centre"), q: 0.6 });
  o.hills ? b.reg(0, 'sling', 16, 3, -72, -10, L('バレアレス投石兵', "Balearic Slingers"), { wing: L('中央', "Centre"), q: 0.6, fixed: true }) : b.reg(0, 'sling', 16, 3, X(0), Z(-92), L('バレアレス投石兵', "Balearic Slingers"), { wing: L('中央', "Centre"), q: 0.6 });
  // Republican legions fielded few archers: missiles came from velites, slingers and hired Cretans
  b.reg(0, 'sling', 20, 4, X(34), Z(-95), L('ロドス投石兵', "Rhodian Slingers"), { wing: L('中央', "Centre"), q: 0.5 });
  b.reg(0, 'cav', 8, 3, X(-104), Z(-62), L('騎兵 右翼', "Cavalry Right Wing"), { wing: L('右翼', "Right wing"), q: 0.6 });
  b.reg(0, 'dog', 10, 2, X(-84), Z(-70), L('モロシアン犬', "Molossian Hounds"), { wing: L('右翼', "Right wing"), q: 0.6 });
  b.reg(0, 'cav', 8, 3, X(104), Z(-62), L('騎兵 左翼', "Cavalry Left Wing"), { wing: L('左翼', "Left wing"), q: 0.6 });
  b.reg(0, 'engineer', 8, 2, X(0), Z(-104), L('工兵隊', "Engineers"), { wing: L('予備', "Reserve"), role: 'reserve', q: 0.5 });
  b.reg(0, 'onager', 2, 1, X(0), Z(-112), L('投石機', "Onager"), { wing: L('予備', "Reserve"), role: 'reserve', fixed: true });
  b.officer(0, L('右翼', "Right wing"), X(-70), Z(-85), L('右翼将', "Right wing commander"));
  b.officer(0, L('中央', "Centre"), X(0), Z(-80), L('中央将', "Centre commander"));
  b.officer(0, L('左翼', "Left wing"), X(70), Z(-85), L('左翼将', "Left wing commander"));
  b.officer(0, L('予備', "Reserve"), X(0), Z(-120), L('予備将', "Reserve commander"));
  b.general(0, X(0), Z(-130), 6);

  // Blue: the Eastern kingdom
  b.reg(1, 'ele', ...abreast(Math.max(3, Math.round(6 * b.sq))), 0, Z(40), L('戦象隊', "War Elephants"), { wing: L('中央', "Centre"), fixed: true });
  b.reg(1, 'pike', 18, 8, X(-24), Z(58), L('ファランクス I', "Phalanx I"), { wing: L('中央', "Centre"), q: 0.6 });
  b.reg(1, 'pike', 18, 8, X(24), Z(58), L('ファランクス II', "Phalanx II"), { wing: L('中央', "Centre"), q: 0.6 });
  b.reg(1, 'spear', 16, 7, X(-76), Z(60), L('重装槍兵', "Heavy Spearmen"), { wing: L('左翼', "Left wing"), q: 0.55 });
  b.reg(1, 'axe', 14, 7, X(76), Z(60), L('蛮族斧兵', "Tribal Axemen"), { wing: L('右翼', "Right wing"), q: 0.45 });
  o.hills ? b.reg(1, 'archer', 20, 4, 96, 34, L('弓兵隊', "Archers"), { wing: L('中央', "Centre"), q: 0.5, fixed: true }) : b.reg(1, 'archer', 20, 4, X(-30), Z(80), L('弓兵隊', "Archers"), { wing: L('中央', "Centre"), q: 0.5 });
  o.hills ? b.reg(1, 'xbow', 20, 3, 68, 30, L('弩兵隊', "Crossbowmen"), { wing: L('中央', "Centre"), q: 0.55, fixed: true }) : b.reg(1, 'xbow', 20, 3, X(30), Z(80), L('弩兵隊', "Crossbowmen"), { wing: L('中央', "Centre"), q: 0.55 });
  b.reg(1, 'chr', ...(o.narrow ? [3, Math.ceil(Math.max(3, Math.round(5 * b.sq)) * 2 / 3)] : [Math.max(3, Math.round(5 * b.sq)), 2]), X(-126), Z(62), L('鎌戦車隊', "Scythed Chariots"), { wing: L('左翼', "Left wing"), fixed: true });
  b.reg(1, 'hcav', 8, 3, X(-146), Z(82), L('弓騎兵', "Horse Archers"), { wing: L('左翼', "Left wing"), q: 0.6 });
  b.reg(1, 'camel', 8, 3, X(124), Z(62), L('駱駝騎兵', "Camel Cavalry"), { wing: L('右翼', "Right wing"), q: 0.5 });
  b.reg(1, 'cata', 8, 3, X(108), Z(80), L('重装騎兵', "Cataphracts"), { wing: L('右翼', "Right wing"), q: 0.8 });
  b.reg(1, 'mace', 14, 6, X(0), Z(94), L('徴募兵', "Levies"), { wing: L('予備', "Reserve"), role: 'reserve', q: 0.25 });
  b.reg(1, 'engineer', 8, 2, X(0), Z(104), L('工兵隊', "Engineers"), { wing: L('予備', "Reserve"), role: 'reserve' });
  b.officer(1, L('左翼', "Left wing"), X(-80), Z(88), L('左翼将', "Left wing commander"));
  b.officer(1, L('中央', "Centre"), X(0), Z(84), L('中央将', "Centre commander"));
  b.officer(1, L('右翼', "Right wing"), X(80), Z(88), L('右翼将', "Right wing commander"));
  b.officer(1, L('予備', "Reserve"), X(20), Z(112), L('予備将', "Reserve commander"));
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
  b.reg(1, 'pike', 16, 6, 0, 34, L('橋頭ファランクス', "Bridgehead Phalanx"), { wing: L('中央', "Centre"), q: 0.65 });
  b.reg(1, 'archer', 20, 4, X(-26), 25, L('弓兵隊', "Archers"), { wing: L('中央', "Centre") });
  b.reg(1, 'xbow', 20, 3, X(26), 25, L('弩兵隊', "Crossbowmen"), { wing: L('中央', "Centre") });
  b.reg(1, 'spear', 16, 6, wb, 34, L('木橋守備隊', "Timber Bridge Garrison"), { wing: L('左翼', "Left wing"), q: 0.5 });
  b.reg(1, 'sling', 14, 3, wb + X(36), 24, L('投石兵', "Slingers"), { wing: L('左翼', "Left wing") });
  b.reg(1, 'engineer', 8, 2, wb + 12, 46, L('工兵隊', "Engineers"), { wing: L('左翼', "Left wing") });
  b.reg(1, 'axe', 14, 6, fd, 36, L('浅瀬守備隊', "Ford Garrison"), { wing: L('右翼', "Right wing"), q: 0.45 });
  b.reg(1, 'camel', 8, 3, fd + X(30), 58, L('駱駝騎兵', "Camel Cavalry"), { wing: L('右翼', "Right wing") });
  b.reg(1, 'hcav', 8, 3, fd - X(40), 72, L('弓騎兵', "Horse Archers"), { wing: L('右翼', "Right wing") });
  b.reg(1, 'ele', Math.max(2, Math.round(4 * b.sq)), 1, 0, 72, L('戦象隊', "War Elephants"), { wing: L('予備', "Reserve"), role: 'reserve', fixed: true });
  b.reg(1, 'mace', 14, 6, X(-50), 76, L('徴募兵', "Levies"), { wing: L('予備', "Reserve"), role: 'reserve', q: 0.3 });
  b.reg(1, 'cata', 8, 3, X(50), 82, L('重装騎兵', "Cataphracts"), { wing: L('予備', "Reserve"), role: 'reserve', q: 0.8 });
  b.officer(1, L('左翼', "Left wing"), wb + 30, 62, L('左翼将', "Left wing commander"));
  b.officer(1, L('中央', "Centre"), 0, 56, L('中央将', "Centre commander"));
  b.officer(1, L('右翼', "Right wing"), fd - 20, 62, L('右翼将', "Right wing commander"));
  b.officer(1, L('予備', "Reserve"), 10, 94, L('予備将', "Reserve commander"));
  b.general(1, 0, 106, 6);
  // Red must cross
  b.reg(0, 'sword', 16, 7, X(-34), -52, L('第1大隊', "1st Cohort"), { wing: L('中央', "Centre"), q: 0.6 });
  b.reg(0, 'sword', 16, 7, 0, -52, L('第2大隊', "2nd Cohort"), { wing: L('中央', "Centre"), q: 0.65 });
  b.reg(0, 'sword', 16, 7, X(34), -52, L('第3大隊', "3rd Cohort"), { wing: L('中央', "Centre"), q: 0.6 });
  b.reg(0, 'archer', 20, 4, X(-40), -30, L('クレタ弓兵', "Cretan Archers"), { wing: L('中央', "Centre") });
  b.reg(0, 'sling', 16, 3, X(40), -30, L('投石兵', "Slingers"), { wing: L('中央', "Centre") });
  b.reg(0, 'sword', 16, 6, wb, -50, L('第4大隊', "4th Cohort"), { wing: L('右翼', "Right wing"), q: 0.55 });
  b.reg(0, 'jav', 14, 3, wb + X(30), -34, L('軽装兵', "Light Infantry"), { wing: L('右翼', "Right wing"), q: 0.4 });
  b.reg(0, 'cav', 8, 3, fd, -56, L('騎兵 I', "Cavalry I"), { wing: L('左翼', "Left wing") });
  b.reg(0, 'cav', 8, 3, fd + X(26), -60, L('騎兵 II', "Cavalry II"), { wing: L('左翼', "Left wing") });
  b.reg(0, 'spear', 16, 6, fd - X(40), -50, L('槍兵隊', "Spearmen"), { wing: L('左翼', "Left wing") });
  b.reg(0, 'spear', 16, 6, 0, -80, L('古参兵', "Veterans"), { wing: L('予備', "Reserve"), role: 'reserve', q: 0.9 });
  b.reg(0, 'engineer', 10, 2, X(70), -58, L('架橋工兵', "Bridge Engineers"), { wing: L('予備', "Reserve") });
  b.reg(0, 'onager', 2, 1, 0, -66, L('投石機', "Onager"), { wing: L('中央', "Centre"), fixed: true });
  b.reg(0, 'dog', 10, 2, X(-70), -62, L('軍用犬', "War Hounds"), { wing: L('右翼', "Right wing") });
  b.officer(0, L('右翼', "Right wing"), wb + 20, -74, L('右翼将', "Right wing commander"));
  b.officer(0, L('中央', "Centre"), 0, -72, L('中央将', "Centre commander"));
  b.officer(0, L('左翼', "Left wing"), fd - 20, -76, L('左翼将', "Left wing commander"));
  b.officer(0, L('予備', "Reserve"), 20, -96, L('予備将', "Reserve commander"));
  b.general(0, 0, -110, 6);
  // more pontoon companies where there is no bridge
  const extra = id === 'bridge' ? [-60] : [];
  for (const x of extra) b.reg(0, 'engineer', 10, 2, X(x), -76, L('架橋工兵', "Bridge Engineers"), { wing: L('予備', "Reserve") });
  const RENAME = {
    marsh: { [L('橋頭ファランクス', "Bridgehead Phalanx")]: L('中央ファランクス', "Centre Phalanx"), [L('木橋守備隊', "Timber Bridge Garrison")]: L('左岸守備隊', "Left Bank Garrison"), [L('浅瀬守備隊', "Ford Garrison")]: L('右岸守備隊', "Right Bank Garrison"), [L('架橋工兵', "Bridge Engineers")]: L('工兵隊', "Engineers") },
    ford: { [L('橋頭ファランクス', "Bridgehead Phalanx")]: L('中央ファランクス', "Centre Phalanx"), [L('木橋守備隊', "Timber Bridge Garrison")]: L('左岸守備隊', "Left Bank Garrison"), [L('浅瀬守備隊', "Ford Garrison")]: L('右岸守備隊', "Right Bank Garrison"), [L('架橋工兵', "Bridge Engineers")]: L('工兵隊', "Engineers") },
    bridge: { [L('木橋守備隊', "Timber Bridge Garrison")]: L('左岸守備隊', "Left Bank Garrison"), [L('浅瀬守備隊', "Ford Garrison")]: L('右岸守備隊', "Right Bank Garrison") },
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
  b.reg(1, 'archer', 20, 4, -24 * S, H.zN + Z(5), L('岸壁弓兵', "Quayside Archers"), { wing: L('中央', "Centre") });
  b.reg(1, 'xbow', 20, 3, 24 * S, H.zN + Z(5), L('岸壁弩兵', "Quayside Crossbowmen"), { wing: L('中央', "Centre") });
  b.reg(1, 'pike', 16, 6, 0, H.square.z, L('広場ファランクス', "Square Phalanx"), { wing: L('中央', "Centre"), q: 0.65 });
  b.reg(1, 'spear', 16, 6, -E - X(40), Z(-34), L('西岸守備隊', "West Bank Garrison"), { wing: L('左翼', "Left wing"), q: 0.55 });
  b.reg(1, 'sling', 14, 3, -E - X(10), Z(-48), L('投石兵', "Slingers"), { wing: L('左翼', "Left wing") });
  b.reg(1, 'sword', 14, 6, -E - X(95), Z(-28), L('市民兵', "Militia"), { wing: L('左翼', "Left wing"), q: 0.35 });
  b.reg(1, 'axe', 16, 6, E + X(40), Z(-34), L('東岸守備隊', "East Bank Garrison"), { wing: L('右翼', "Right wing"), q: 0.45 });
  b.reg(1, 'camel', 8, 3, E + X(100), Z(-16), L('駱駝騎兵', "Camel Cavalry"), { wing: L('右翼', "Right wing") });
  b.reg(1, 'hcav', 8, 3, E + X(60), Z(4), L('弓騎兵', "Horse Archers"), { wing: L('右翼', "Right wing") });
  b.reg(1, 'ele', Math.max(2, Math.round(4 * b.sq)), 1, 0, H.townZ1 + Z(20), L('戦象隊', "War Elephants"), { wing: L('予備', "Reserve"), role: 'reserve', fixed: true });
  b.reg(1, 'mace', 14, 6, -60 * S, H.townZ1 + Z(22), L('徴募兵', "Levies"), { wing: L('予備', "Reserve"), role: 'reserve', q: 0.3 });
  b.reg(1, 'cata', 8, 3, 64 * S, H.townZ1 + Z(26), L('重装騎兵', "Cataphracts"), { wing: L('予備', "Reserve"), role: 'reserve', q: 0.8 });
  b.officer(1, L('左翼', "Left wing"), -E - X(40), Z(-12), L('左翼将', "Left wing commander"));
  b.officer(1, L('中央', "Centre"), 0, H.square.z + Z(14), L('中央将', "Centre commander"));
  b.officer(1, L('右翼', "Right wing"), E + X(40), Z(-12), L('右翼将', "Right wing commander"));
  b.officer(1, L('予備', "Reserve"), 20 * S, H.townZ1 + Z(38), L('予備将', "Reserve commander"));
  b.general(1, 0, H.townZ1 + Z(48), 6);
  // Red: two landings, west and east of the harbour
  const zf = Z(-96);
  b.reg(0, 'sword', 16, 7, -E, zf, L('第1大隊', "1st Cohort"), { wing: L('右翼', "Right wing"), q: 0.65 });
  b.reg(0, 'sword', 16, 7, -E - X(52), zf, L('第2大隊', "2nd Cohort"), { wing: L('右翼', "Right wing"), q: 0.6 });
  b.reg(0, 'spear', 16, 6, -E - X(104), zf, L('第4大隊', "4th Cohort"), { wing: L('右翼', "Right wing"), q: 0.55 });
  b.reg(0, 'archer', 20, 4, -E - X(26), zf + Z(20), L('クレタ弓兵', "Cretan Archers"), { wing: L('右翼', "Right wing") });
  b.reg(0, 'jav', 14, 3, -E - X(84), zf + Z(18), L('軽装兵', "Light Infantry"), { wing: L('右翼', "Right wing"), q: 0.4 });
  b.reg(0, 'dog', 10, 2, -E - X(104), zf - Z(20), L('軍用犬', "War Hounds"), { wing: L('右翼', "Right wing") });
  b.reg(0, 'sword', 16, 7, E, zf, L('第3大隊', "3rd Cohort"), { wing: L('左翼', "Left wing"), q: 0.65 });
  b.reg(0, 'sword', 16, 7, E + X(52), zf, L('第5大隊', "5th Cohort"), { wing: L('左翼', "Left wing"), q: 0.6 });
  b.reg(0, 'spear', 16, 6, E + X(104), zf, L('槍兵隊', "Spearmen"), { wing: L('左翼', "Left wing"), q: 0.55 });
  b.reg(0, 'sling', 16, 3, E + X(26), zf + Z(18), L('投石兵', "Slingers"), { wing: L('左翼', "Left wing") });
  b.reg(0, 'cav', 8, 3, E + X(104), zf - Z(20), L('騎兵', "Cavalry"), { wing: L('左翼', "Left wing") });
  b.reg(0, 'spear', 16, 5, -E - X(44), zf - Z(18), L('古参兵', "Veterans"), { wing: L('予備', "Reserve"), role: 'reserve', q: 0.9 });
  b.reg(0, 'sword', 14, 5, E + X(44), zf - Z(18), L('海兵隊', "Marines"), { wing: L('予備', "Reserve"), role: 'reserve', q: 0.75 });
  b.officer(0, L('右翼', "Right wing"), -E - X(10), zf - Z(14), L('右翼将', "Right wing commander"));
  b.officer(0, L('左翼', "Left wing"), E + X(10), zf - Z(14), L('左翼将', "Left wing commander"));
  b.officer(0, L('予備', "Reserve"), E + X(74), zf - Z(22), L('予備将', "Reserve commander"));
  b.general(0, -E - X(74), zf - Z(18), 6);
  // and all of them are still out at sea
  b.w.landing = new Landing(b.w);
}

// ------------------------------------------------------------------ walled pass
// A mountain valley closed by a single fortified cross-wall: defenders hold the wall and
// gatehouse; attackers must smash the gate or ladder the parapet.
function wallpass(b, st) {
  const C = st.city, S = st.S;
  const X = v => v * S;
  const wz = (C.z0 + C.z1) / 2;
  b.armies[0].posture = 'assault';
  b.armies[1].posture = 'defend';
  // Blue: garrison on the cross-wall and reserves behind the gate
  b.reg(1, 'archer', 14, 2, X(-68), wz, L('関壁弓兵 西', 'Wall Archers West'), { wing: L('関壁', 'Cross-wall') });
  b.reg(1, 'archer', 14, 2, X(-32), wz, L('関壁弓兵 中西', 'Wall Archers Centre-West'), { wing: L('関壁', 'Cross-wall') });
  b.reg(1, 'xbow', 12, 2, 0, wz, L('関門弩兵', 'Gate Crossbowmen'), { wing: L('関壁', 'Cross-wall') });
  b.reg(1, 'archer', 14, 2, X(32), wz, L('関壁弓兵 中東', 'Wall Archers Centre-East'), { wing: L('関壁', 'Cross-wall') });
  b.reg(1, 'archer', 14, 2, X(68), wz, L('関壁弓兵 東', 'Wall Archers East'), { wing: L('関壁', 'Cross-wall') });
  b.reg(1, 'spear', 14, 2, X(-84), wz, L('関壁守備隊 西', 'Wall Garrison West'), { wing: L('関壁', 'Cross-wall'), q: 0.6 });
  b.reg(1, 'spear', 14, 2, X(84), wz, L('関壁守備隊 東', 'Wall Garrison East'), { wing: L('関壁', 'Cross-wall'), q: 0.6 });
  b.reg(1, 'pike', 14, 6, 0, C.z1 + 16, L('関門ファランクス', 'Gate Phalanx'), { wing: L('関内', 'Reserve'), q: 0.65 });
  b.reg(1, 'axe', 12, 5, X(-24), C.z1 + 26, L('関内斧兵', 'Garrison Axemen'), { wing: L('関内', 'Reserve'), q: 0.55 });
  b.reg(1, 'sword', 12, 5, X(24), C.z1 + 26, L('関内守備隊', 'Garrison Infantry'), { wing: L('関内', 'Reserve'), q: 0.55 });
  b.reg(1, 'cata', 6, 2, 0, C.z1 + 42, L('遊撃騎兵', 'Reserve Cavalry'), { wing: L('関内', 'Reserve'), role: 'reserve', q: 0.75 });
  b.officer(1, L('関壁', 'Cross-wall'), X(22), C.z1 + 8, L('関壁将', 'Wall commander'));
  b.officer(1, L('関内', 'Reserve'), 0, C.z1 + 36, L('関内将', 'Garrison commander'));
  b.general(1, 0, C.keepZ, 5);

  // Red: assault force with rams, ladders, cohorts and onagers
  b.reg(0, 'ram', 1, 1, -6, C.z0 - 26, L('破城槌 I', 'Battering Ram I'), { wing: L('中央', 'Centre'), fixed: true });
  b.reg(0, 'ram', 1, 1, 6, C.z0 - 34, L('破城槌 II', 'Battering Ram II'), { wing: L('中央', 'Centre'), fixed: true });
  b.reg(0, 'sword', 16, 6, X(-38), C.z0 - 36, L('第1大隊', '1st Cohort'), { wing: L('中央', 'Centre'), q: 0.65 });
  b.reg(0, 'sword', 16, 6, 0, C.z0 - 42, L('第2大隊', '2nd Cohort'), { wing: L('中央', 'Centre'), q: 0.65 });
  b.reg(0, 'sword', 16, 6, X(38), C.z0 - 36, L('第3大隊', '3rd Cohort'), { wing: L('中央', 'Centre'), q: 0.65 });
  b.reg(0, 'spear', 16, 5, X(-72), C.z0 - 38, L('第4大隊', '4th Cohort'), { wing: L('右翼', 'Right wing'), q: 0.6 });
  b.reg(0, 'axe', 14, 5, X(72), C.z0 - 38, L('同盟斧兵', 'Allied Axemen'), { wing: L('左翼', 'Left wing'), q: 0.5 });
  b.reg(0, 'archer', 20, 4, X(-36), C.z0 - 22, L('弓兵隊 右', 'Archers Right'), { wing: L('右翼', 'Right wing') });
  b.reg(0, 'archer', 20, 4, X(36), C.z0 - 22, L('弓兵隊 左', 'Archers Left'), { wing: L('左翼', 'Left wing') });
  b.reg(0, 'sling', 16, 3, 0, C.z0 - 20, L('投石兵', 'Slingers'), { wing: L('中央', 'Centre') });
  b.reg(0, 'engineer', 10, 2, X(-32), C.z0 - 50, L('梯子隊 I', 'Ladder Crew I'), { wing: L('右翼', 'Right wing'), q: 0.65 });
  b.reg(0, 'engineer', 10, 2, X(32), C.z0 - 50, L('梯子隊 II', 'Ladder Crew II'), { wing: L('左翼', 'Left wing'), q: 0.65 });
  b.reg(0, 'sword', 16, 5, 0, C.z0 - 66, L('古参兵', 'Veterans'), { wing: L('予備', 'Reserve'), role: 'reserve', q: 0.8 });
  b.reg(0, 'onager', 3, 1, 0, C.z0 - 78, L('投石機隊', 'Onager Battery'), { wing: L('中央', 'Centre'), fixed: true });
  b.reg(0, 'cav', 6, 2, X(-70), C.z0 - 66, L('騎兵', 'Cavalry'), { wing: L('予備', 'Reserve'), role: 'reserve' });
  b.officer(0, L('右翼', 'Right wing'), X(-56), C.z0 - 58, L('右翼将', 'Right wing commander'));
  b.officer(0, L('中央', 'Centre'), 0, C.z0 - 56, L('中央将', 'Centre commander'));
  b.officer(0, L('左翼', 'Left wing'), X(56), C.z0 - 58, L('左翼将', 'Left wing commander'));
  b.officer(0, L('予備', 'Reserve'), 0, C.z0 - 88, L('予備将', 'Reserve commander'));
  b.general(0, 0, C.z0 - 98, 6);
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
  tag(b.reg(1, 'archer', 12, 2, p1a.x, p1a.z, L('城壁弓兵 西', "Wall Archers West"), { wing: L('外壁', "Outer wall") }), 1, true);
  tag(b.reg(1, 'archer', 12, 2, p1b.x, p1b.z, L('城壁弓兵 中西', "Wall Archers Centre-West"), { wing: L('外壁', "Outer wall") }), 1, true);
  tag(b.reg(1, 'xbow', 10, 2, p1c.x, p1c.z, L('門楼弩兵', "Gatehouse Crossbowmen"), { wing: L('外壁', "Outer wall") }), 1, true);
  tag(b.reg(1, 'archer', 12, 2, p1d.x, p1d.z, L('城壁弓兵 中東', "Wall Archers Centre-East"), { wing: L('外壁', "Outer wall") }), 1, true);
  tag(b.reg(1, 'archer', 12, 2, p1e.x, p1e.z, L('城壁弓兵 東', "Wall Archers East"), { wing: L('外壁', "Outer wall") }), 1, true);
  tag(b.reg(1, 'spear', 15, 2, p1f.x, p1f.z, L('城壁守備隊 西', "Wall Garrison West"), { wing: L('外壁', "Outer wall"), q: 0.55 }), 1, true);
  tag(b.reg(1, 'spear', 15, 2, p1g.x, p1g.z, L('城壁守備隊 東', "Wall Garrison East"), { wing: L('外壁', "Outer wall"), q: 0.55 }), 1, true);
  tag(b.reg(1, 'pike', 10, 5, X(-30), R1.zS + 20, L('門内ファランクス', "Gate Phalanx"), { wing: L('外壁', "Outer wall"), q: 0.65 }), 1);
  tag(b.reg(1, 'axe', 9, 5, X(24), R1.zS + 22, L('斧兵', "Axemen"), { wing: L('外壁', "Outer wall") }), 1);
  // Blue layer 2: the middle wall, and the bailey behind it
  tag(b.reg(1, 'archer', 8, 2, p2a.x, p2a.z, L('二の丸弓兵 西', "Middle Bailey Archers West"), { wing: L('二の丸', "Middle bailey") }), 2, true);
  tag(b.reg(1, 'archer', 8, 2, p2b.x, p2b.z, L('二の丸弓兵 中', "Middle Bailey Archers Centre"), { wing: L('二の丸', "Middle bailey") }), 2, true);
  tag(b.reg(1, 'xbow', 8, 2, p2c.x, p2c.z, L('二の丸弩兵', "Middle Bailey Crossbowmen"), { wing: L('二の丸', "Middle bailey") }), 2, true);
  tag(b.reg(1, 'archer', 8, 2, p2d.x, p2d.z, L('二の丸弓兵 東', "Middle Bailey Archers East"), { wing: L('二の丸', "Middle bailey") }), 2, true);
  tag(b.reg(1, 'spear', 11, 2, p2e.x, p2e.z, L('二の丸守備隊', "Middle Bailey Garrison"), { wing: L('二の丸', "Middle bailey"), q: 0.55 }), 2, true);
  tag(b.reg(1, 'sword', 9, 4, 0, R2.zS + 16, L('市民兵', "Militia"), { wing: L('二の丸', "Middle bailey"), q: 0.3 }), 2);
  tag(b.reg(1, 'ele', Math.max(2, Math.round(2 * b.sq)), 1, X(-28), R2.zS + 14, L('戦象', "War Elephants"), { wing: L('二の丸', "Middle bailey"), fixed: true }), 2);
  // Blue layer 3: the citadel wall and the last stand at the keep
  tag(b.reg(1, 'archer', 6, 2, p3a.x, p3a.z, L('本丸弓兵', "Citadel Archers"), { wing: L('本丸', "Citadel") }), 3, true);
  tag(b.reg(1, 'spear', 7, 2, p3b.x, p3b.z, L('本丸守備隊', "Citadel Garrison"), { wing: L('本丸', "Citadel"), q: 0.55 }), 3, true);
  tag(b.reg(1, 'sword', 7, 4, X(24), R3.zS + 14, L('旗本', "Household Guard"), { wing: L('本丸', "Citadel"), q: 0.7 }), 3);
  b.officer(1, L('外壁', "Outer wall"), X(20), R1.zS + 8, L('外壁将', "Outer wall commander"));
  b.officer(1, L('二の丸', "Middle bailey"), X(-20), R2.zS + 10, L('二の丸将', "Middle bailey commander"));
  b.officer(1, L('本丸', "Citadel"), 0, R3.zS + 6, L('本丸将', "Citadel commander"));
  b.general(1, 0, C.keepRect.z0 - 2, 4);
  // Red: the besiegers — two rams for three gates (they re-task as each
  // gate falls), onagers, ladders and the assault columns. The rams
  // start close behind the assault line: a long approach under wall
  // fire kills their crews before they ever reach the gate.
  b.reg(0, 'ram', 1, 1, X(-44), -4, L('破城槌 I', "Battering Ram I"), { wing: L('中央', "Centre"), fixed: true });
  b.reg(0, 'ram', 1, 1, X(-2), -10, L('破城槌 II', "Battering Ram II"), { wing: L('中央', "Centre"), fixed: true });
  b.reg(0, 'ram', 1, 1, X(24), -16, L('破城槌 III', "Battering Ram III"), { wing: L('中央', "Centre"), fixed: true });
  b.reg(0, 'ram', 1, 1, X(58), -22, L('破城槌 IV', "Battering Ram IV"), { wing: L('中央', "Centre"), fixed: true });
  b.reg(0, 'sword', 18, 6, X(-42), -14, L('第1大隊', "1st Cohort"), { wing: L('中央', "Centre"), q: 0.65 });
  b.reg(0, 'sword', 18, 6, 0, -18, L('第2大隊', "2nd Cohort"), { wing: L('中央', "Centre"), q: 0.65 });
  b.reg(0, 'sword', 18, 6, X(42), -14, L('第3大隊', "3rd Cohort"), { wing: L('中央', "Centre"), q: 0.65 });
  b.reg(0, 'spear', 18, 6, X(-86), -14, L('第4大隊', "4th Cohort"), { wing: L('右翼', "Right wing"), q: 0.55 });
  b.reg(0, 'axe', 16, 6, X(86), -14, L('同盟斧兵', "Allied Axemen"), { wing: L('左翼', "Left wing"), q: 0.45 });
  b.reg(0, 'archer', 22, 4, X(-50), -2, L('クレタ弓兵', "Cretan Archers"), { wing: L('右翼', "Right wing") });
  b.reg(0, 'sling', 22, 4, X(50), -2, L('ロドス投石兵', "Rhodian Slingers"), { wing: L('左翼', "Left wing") });
  b.reg(0, 'sling', 20, 3, X(20), 2, L('投石兵', "Slingers"), { wing: L('中央', "Centre") });
  b.reg(0, 'engineer', 10, 2, X(-30), -28, L('梯子隊 I', "Ladder Crew I"), { wing: L('右翼', "Right wing"), q: 0.65 });
  b.reg(0, 'engineer', 10, 2, X(30), -28, L('梯子隊 II', "Ladder Crew II"), { wing: L('左翼', "Left wing"), q: 0.65 });
  b.reg(0, 'sword', 18, 6, X(-22), -40, L('第5大隊', "5th Cohort"), { wing: L('予備', "Reserve"), role: 'reserve', q: 0.7 });
  b.reg(0, 'sword', 18, 6, X(22), -40, L('第6大隊', "6th Cohort"), { wing: L('予備', "Reserve"), role: 'reserve', q: 0.7 });
  b.reg(0, 'sword', 18, 6, 0, -58, L('第7大隊', "7th Cohort"), { wing: L('予備', "Reserve"), role: 'reserve', q: 0.7 });
  b.reg(0, 'onager', 4, 1, 0, -48, L('投石機隊', "Onager Battery"), { wing: L('中央', "Centre"), fixed: true });
  b.reg(0, 'cav', 8, 3, X(-120), -40, L('騎兵', "Cavalry"), { wing: L('予備', "Reserve"), role: 'reserve' });
  b.reg(0, 'dog', 10, 2, X(120), -36, L('軍用犬', "War Hounds"), { wing: L('予備', "Reserve"), role: 'reserve' });
  b.officer(0, L('右翼', "Right wing"), X(-70), -40, L('右翼将', "Right wing commander"));
  b.officer(0, L('中央', "Centre"), 0, -36, L('中央将', "Centre commander"));
  b.officer(0, L('左翼', "Left wing"), X(70), -40, L('左翼将', "Left wing commander"));
  b.officer(0, L('予備', "Reserve"), X(-20), -70, L('予備将', "Reserve commander"));
  b.general(0, 0, -80, 6);
}

