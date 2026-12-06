// Phase 7: Carthage, sister pack to Rome. Massed war elephants,
// Numidian javelin cavalry, camels in the desert (field reskin), and
// a Cannae scenario hook: at the start of a field battle the
// Carthaginian cavalry wings receive timed orders to swing wide
// around both flanks into the enemy rear (reg.hookUntil hands them
// back to the AI afterwards). Heat: env.speed dips slightly for all
// armies in the desert sun (approximation — camels keep their dune
// advantage from the dynamics layer).
import { L } from '../i18n.js';
import { W_SPEAR, W_SWORD, W_JAV, SH_ROUND, SH_SMALL } from '../anim/human.js';
import { K_INF, K_CAV, registerNameSet } from '../sim/defs.js';
import { baseHumanLook } from '../sim/defs.js';
import { col } from '../render/segments.js';
import { rand } from '../util.js';
import { fieldArmy } from './deploy.js';

const jit = (hex, j = 0.05) => col(hex, j, rand);
registerNameSet('carthage0', {
  bMode: 'epithet',
  nick: [['隻眼', 'eyepatch'], ['若獅子', null], ['象使い', null], ['砂漠の狐', null], ['鉄拳', null], ['沈黙', null], ['笑顔', null], ['傷痕', null], ['早足', null], ['長駆', null], ['大男', null], ['老師', null], ['赤毛', 'redhair'], ['禿頭', 'bald'], ['商人', null], ['船長', null]],
  nickEn: ["One-Eye", "Young Lion", "Elephant Master", "Desert Fox", "Iron Fist", "Silent", "Smiler", "Scarface", "Swift", "Far-Rider", "Big Man", "Old Teacher", "Redhead", "Baldy", "Merchant", "Captain"],
  a: ['ハンニバル', 'ハスドルバル', 'マゴ', 'ハミルカル', 'ヒミルコ', 'ボミルカル', 'マハルバル', 'アドヘルバル', 'ハンノ', 'ギスコ', 'マサル', 'ユグルタ', 'ミキプサ', 'ヒエムプサル', 'アドヘル', 'マシニッサ', 'シュファクス', 'ガラ', 'ナルヴァス', 'ボッカス', 'ユバ', 'プトレマイオス', 'アブド', 'メラルト', 'ボドメラルト', 'アヒラム', 'イットバアル', 'ヒラム', 'アゼルバアル', 'タバアル', 'エシュムン', 'メルカルト', 'バアル', 'タニト', 'アスタルト', 'レシェフ', 'シャドラファ', 'ミルク', 'サフォン', 'ディド', 'エリッサ'],
  aEn: ["Hannibal", "Hasdrubal", "Mago", "Hamilcar", "Himilco", "Bomilcar", "Maharbal", "Adherbal", "Hanno", "Gisco", "Masal", "Jugurtha", "Micipsa", "Hiempsal", "Adher", "Masinissa", "Syphax", "Gala", "Naravas", "Bocchus", "Juba", "Ptolemy", "Abd", "Melart", "Bodmelqart", "Ahiram", "Ithobaal", "Hiram", "Azerbaal", "Tabaal", "Eshmun", "Melqart", "Baal", "Tanit", "Astarte", "Resheph", "Shadrapha", "Milk", "Saphon", "Dido", "Elissa"],
  b: ['象使い', '騎兵隊長', '傭兵隊長', '将軍', '提督', '商人', '大富豪', '老将', '若獅子', '隻眼', '傷痕', '沈黙', '笑顔', '鉄拳', '早足', '長駆', '包囲者', '征服者', '帰還者', '放浪者', '砂漠の民', 'ラクダ使い', '象飼い', '投槍手', '槍手', '剣士', '弓手', '斥候', '先鋒', '殿軍', '旗手', '司祭', '占い師', '鍛冶', '船長', '航海者', '隊商長', '守備隊長', '新兵', '老兵'],
  bEn: ["Elephant Master", "Cavalry Captain", "Mercenary Captain", "General", "Admiral", "Merchant", "Magnate", "Veteran General", "Young Lion", "One-Eyed", "Scarred", "Silent", "Smiler", "Iron-Fisted", "Swift", "Far-Rider", "Besieger", "Conqueror", "Returned", "Wanderer", "Desert Nomad", "Camel Master", "Elephant Keeper", "Javelinman", "Spearman", "Swordsman", "Archer", "Scout", "Vanguard", "Rearguard", "Standard-Bearer", "Priest", "Diviner", "Smith", "Captain", "Seafarer", "Caravan Master", "Garrison Captain", "Recruit", "Veteran"],
});

function look(team, role) {
  const L = baseHumanLook(0, 'spear');
  if (team === 0) { L.tunic = jit(0xe0d8c8); L.armor = jit(0x9a7a4a, 0.05); L.shield = jit(0xb03030); }
  else { L.tunic = jit(0xd8c8a8); L.armor = jit(0x8a8a92, 0.04); L.shield = jit(0x3060a0); }
  L.helm = 2; L.helmCol = jit(0xa8843c); L.crest = null;
  if (role === 'officer' || role === 'general') L.crest = jit(0xd8b040);
  L.sleeve = L.tunic; L.hips = L.tunic.map(v => v * 0.74);
  L.armorBase = L.armor; L.tunicBase = L.tunic;
  return L;
}
const TYPES_CA = {
  ca_spear: { kind: K_INF, name: L('カルタゴ槍兵', "Carthaginian Spearmen"), weapon: W_SPEAR, hp: 125, run: 5.4, march: 1.9, mass: 80, chargeDist: 50, disc: 0.6, radius: 0.34 },
  ca_sword: { kind: K_INF, name: L('イベリア剣兵', "Iberian Swordsmen"), weapon: W_SWORD, hp: 128, run: 5.8, march: 2.0, mass: 80, chargeDist: 52, disc: 0.62, radius: 0.34 },
  ca_numidian: { kind: K_CAV, name: L('ヌミディア騎兵', "Numidian Cavalry"), animal: 'horse', rider: W_JAV, hp: 150, riderHp: 95, max: 14.5, march: 3.8, accel: 5.0, turn: 2.5, radius: 0.6, ext: 0.6, mass: 520, chargeDist: 90, disc: 0.65 },
};
const SH_CA = { ca_spear: SH_ROUND, ca_sword: SH_SMALL, ca_numidian: SH_ROUND };
const ROSTER_CA = [
  ['ele', 3, 1, -70, -52, L('戦象隊 右', "War Elephants Right"), { wing: L('右翼', "Right wing"), q: 0.7 }],
  ['ele', 3, 1, 70, -52, L('戦象隊 左', "War Elephants Left"), { wing: L('左翼', "Left wing"), q: 0.7 }],
  ['ele', 2, 1, 0, -44, L('戦象隊 中央', "War Elephants Centre"), { wing: L('中央', "Centre"), q: 0.7 }],
  ['ca_spear', 18, 8, -26, -56, L('槍兵隊 I', "Spearmen I"), { wing: L('中央', "Centre"), q: 0.6 }],
  ['ca_spear', 18, 8, 26, -56, L('槍兵隊 II', "Spearmen II"), { wing: L('中央', "Centre"), q: 0.6 }],
  ['ca_sword', 16, 6, 0, -66, L('イベリア剣兵', "Iberian Swordsmen"), { wing: L('中央', "Centre"), q: 0.65 }],
  ['sling', 18, 3, 0, -48, L('投石隊', "Slingers"), { wing: L('中央', "Centre"), q: 0.5 }],
  ['ca_numidian', 10, 3, -125, -60, L('ヌミディア騎兵 右', "Numidian Cavalry Right"), { wing: L('右翼', "Right wing"), q: 0.65 }],
  ['ca_numidian', 10, 3, 125, -60, L('ヌミディア騎兵 左', "Numidian Cavalry Left"), { wing: L('左翼', "Left wing"), q: 0.65 }],
  ['camel', 8, 2, -95, -76, L('ラクダ隊', "Camel Riders"), { wing: L('右翼', "Right wing"), q: 0.6 }],
  ['cav', 8, 3, 95, -76, L('騎兵隊', "Cavalry"), { wing: L('左翼', "Left wing"), q: 0.6 }],
];
function deployCarthage(b, st, team) {
  if (st.kind === 'field') { fieldArmy(b, team, ROSTER_CA); return true; }
  return false;
}
deployCarthage.handles = st => st.kind === 'field';

// Cannae: the Carthaginian horse swings wide around both flanks.
function cannae(b, st) {
  const w = b.w;
  if (st.kind !== 'field') return;
  w.env.speed = 0.96;   // desert heat drags on everyone a little
  const ci = (w.eraPacks || []).findIndex(p => p.id === 'carthage');
  if (ci < 0) return;
  const team = ci, dir = team === 0 ? 1 : -1;
  w.stageEvents.at(8, 'cannae', ww => {
    for (const r of ww.regs) {
      if (r.team !== team || r.kind !== K_CAV || Math.abs(r.cx) < 55) continue;
      r.tx = -Math.sign(r.cx) * 30; r.tz = dir * 168;
      r.manual = true; r.hookUntil = ww.time + 170;
    }
  });
}

export const carthage = {
  id: 'carthage', name: L('カルタゴ', "Carthage"),
  factions: [{ name: L('カルタゴ軍', "Carthaginian Army"), names: 'carthage0' }, { name: L('ヌミディア連合', "Numidian Alliance"), names: 'carthage0' }],
  types: TYPES_CA, weapons: {}, shields: SH_CA, look,
  scenario: deployCarthage, stageHook: cannae, arch: 'carthage', reskin: { field: 'desert' }, track: 'carthage',
};
