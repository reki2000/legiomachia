// The Mongol pack, and the flagship Genko scenario.
// Horse archers ride the existing hcav circling-fire behaviour,
// strengthened, plus a new regiment-level FEIGNED RETREAT (defs flag
// `feigned` -> Regiment.feigned -> Command.kiteRegiments): they keep
// 48-70 m off the nearest enemy and fall back shooting, luring
// pursuers out of formation. Before a wall they bring the Muslim
// engineers' counterweight trebuchets and fire pots.
import { W_SPEAR, W_SWORD, W_BOW, SH_ROUND, SH_NONE } from '../anim/human.js';
import { K_CAV, K_ENG, P_POT, registerNameSet } from '../sim/defs.js';
import { rand } from '../util.js';
import { L } from '../i18n.js';
import { castleSiege, fieldArmy } from './deploy.js';
import { eraLook } from './look.js';
import { WING } from '../scenario/scenario-builder.js';

registerNameSet('mongol0', {
  bMode: 'epithet',
  nick: [['隻眼', 'eyepatch'], ['禿頭', 'bald'], ['蒼き狼', null], ['鉄蹄', null], ['疾風', null], ['鷹', null], ['嵐', null], ['千里馬', null], ['沈黙', null], ['笑顔', null], ['傷痕', null], ['早馬', null], ['長髪', null], ['老兵', null], ['若者', null], ['赤毛', 'redhair']],
  nickEn: ['One-Eye', 'Bald', 'Blue Wolf', 'Iron-Hoof', 'Gale', 'Hawk', 'Storm', 'Swift Steed', 'Silent', 'Smiling', 'Scarred', 'Fast Rider', 'Longhair', 'Veteran', 'Young', 'Redhair'],
  a: ['テムジン', 'ジェベ', 'スブタイ', 'ムカリ', 'ボオルチュ', 'カサル', 'カチウン', 'ベルグタイ', 'ジャムカ', 'トオリル', 'バトゥ', 'モンケ', 'フビライ', 'グユク', 'オゴデイ', 'チャガタイ', 'ジョチ', 'トルイ', 'ソルコクタニ', 'バヤン', 'アジュ', 'アリクブカ', 'カイドゥ', 'ノガイ', 'トクタ', 'ウズベク', 'ティムール', 'バーブル', 'アクサイ', 'カラコルム', 'サマルカンド', 'ブハラ', 'ホラズム', 'カシュガル', 'タングート', 'キプチャク', 'ブルガル', 'アラン', 'ケレイト', 'ナイマン', 'メルキト'],
  aEn: ['Temujin', 'Jebe', 'Subutai', 'Muqali', 'Bo\'orchu', 'Qasar', 'Qachiun', 'Belgutei', 'Jamukha', 'Toghrul', 'Batu', 'Mongke', 'Kublai', 'Guyuk', 'Ogedei', 'Chagatai', 'Jochi', 'Tolui', 'Sorghaghtani', 'Bayan', 'Aju', 'Ariq Boke', 'Kaidu', 'Nogai', 'Toqta', 'Oz Beg', 'Timur', 'Babur', 'Aqsai', 'Karakorum', 'Samarkand', 'Bukhara', 'Khwarazm', 'Kashgar', 'Tangut', 'Kipchak', 'Bulgar', 'Alan', 'Kerait', 'Naiman', 'Merkit'],
  b: ['疾風', '鉄蹄', '鷹', '狼', '嵐', '矢', '鞭', '雷', '蒼き狼', '白馬', '黒馬', '赤馬', '早馬', '長駆', '千里', '百里', '追撃者', '包囲者', '征服者', '大汗', '将軍', '先鋒', '殿軍', '斥候', '射手', '槍手', '剣士', '勇者', '智者', '沈黙', '笑顔', '傷痕', '隻眼', '禿頭', '長髪', '辮髪', '老兵', '若者', '帰還者', '放浪者'],
  bEn: ['Gale', 'Iron-Hoof', 'Hawk', 'Wolf', 'Storm', 'Arrow', 'Whip', 'Thunder', 'Blue Wolf', 'White Horse', 'Black Horse', 'Red Horse', 'Fast Rider', 'Far-Rider', 'Thousand-League', 'Hundred-League', 'Pursuer', 'Encircler', 'Conqueror', 'Great Khan', 'Noyan', 'Vanguard', 'Rearguard', 'Scout', 'Bowman', 'Lancer', 'Swordsman', 'Baatur', 'Wise', 'Silent', 'Smiling', 'Scarred', 'One-Eye', 'Bald', 'Longhair', 'Braided', 'Veteran', 'Young', 'Returned', 'Wanderer'],
});

function look(team, role) {
  const L = eraLook(team, role, [[0x6a4a28, 0x7a6a54, 0x8a6a30], [0x4a3a5a, 0x6a6a72, 0x5a4a7a]], { helm: 3, helmCol: 0x9a7a4a, hips: 0.7 });
  L.helmProfile = 'fur';   // fur-trimmed cap
  return L;
}
const TYPES_MG = {
  mg_harcher: { kind: K_CAV, name: L('弓騎兵', 'Horse archer'), animal: 'horse', rider: W_BOW, hcav: true, hp: 185, riderHp: 110, max: 13.5, march: 3.6, accel: 4.6, turn: 2.2, radius: 0.62, ext: 0.62, mass: 580, chargeDist: 130, disc: 0.7, feigned: true },
  mg_lightcav: { kind: K_CAV, name: L('軽騎兵', 'Light horse archer'), animal: 'horse', rider: W_BOW, hcav: true, hp: 150, riderHp: 95, max: 14, march: 3.8, accel: 4.8, turn: 2.4, radius: 0.6, ext: 0.6, mass: 540, chargeDist: 140, disc: 0.6, feigned: true },
  mg_lancer: { kind: K_CAV, name: L('槍騎兵', 'Mongol lancer'), animal: 'horse', rider: W_SPEAR, hp: 210, riderHp: 125, max: 12.5, march: 3.4, accel: 4.2, turn: 2.0, radius: 0.63, ext: 0.63, mass: 640, chargeDist: 150, disc: 0.7 },
  mg_heavy: { kind: K_CAV, name: L('重騎兵', 'Heavy cavalry'), animal: 'horse', rider: W_SWORD, barding: true, hp: 310, riderHp: 160, max: 11, march: 3.2, accel: 3.6, turn: 1.8, radius: 0.65, ext: 0.64, mass: 800, chargeDist: 130, disc: 0.8 },
  mg_engineer: { kind: K_ENG, name: L('攻城技術者', 'Siege engine'), sub: 'onager', hp: 600, max: 0.7, march: 0.7, accel: 0.5, turn: 0.5, radius: 1.5, ext: 1.1, mass: 3000, crew: 5, range: 300, disc: 1, model: 'trebuchet', shot: { proj: P_POT, mix: 0.4, reload: [11, 14], breach: true } },
};
const SH_MG = { mg_harcher: SH_NONE, mg_lightcav: SH_NONE, mg_lancer: SH_ROUND, mg_heavy: SH_ROUND };
const ROSTER_MG = [
  ['mg_harcher', 10, 4, -60, -50, L('弓騎兵 右', 'Horse archers right'), { wing: WING.R, q: 0.7 }],
  ['mg_harcher', 10, 4, 60, -50, L('弓騎兵 左', 'Horse archers left'), { wing: WING.L, q: 0.7 }],
  ['mg_harcher', 10, 4, 0, -62, L('弓騎兵 中央', 'Horse archers centre'), { wing: WING.C, q: 0.7 }],
  ['mg_lightcav', 10, 3, -125, -64, L('軽騎兵 右', 'Light cavalry right'), { wing: WING.R, q: 0.6 }],
  ['mg_lightcav', 10, 3, 125, -64, L('軽騎兵 左', 'Light cavalry left'), { wing: WING.L, q: 0.6 }],
  ['mg_lancer', 9, 3, -30, -70, L('槍騎兵 右', 'Lancers right'), { wing: WING.R, q: 0.7 }],
  ['mg_lancer', 9, 3, 30, -70, L('槍騎兵 左', 'Lancers left'), { wing: WING.L, q: 0.7 }],
  ['mg_heavy', 8, 3, 0, -84, L('重騎兵', 'Heavy cavalry'), { wing: WING.Res, role: 'reserve', q: 0.8 }],
];
function deployMongol(b, st, team) {
  if (st.kind === 'field') { fieldArmy(b, team, ROSTER_MG); return true; }
  if (st.kind === 'siege') return castleSiege(b, st, team, {
    keep: 'keep', keepH: 12,
    wall: [['archer', 20, -60, L('城壁弓兵 西', 'Wall archers west')], ['spear', 16, 0, L('城壁守備隊', 'Wall garrison')], ['archer', 20, 60, L('城壁弓兵 東', 'Wall archers east')]],
    inside: [['mg_lancer', 7, 3, -10, 18, L('城内槍騎兵', 'Garrison lancers'), { q: 0.7 }], ['sword', 14, 5, 16, 40, L('城内歩兵', 'Garrison infantry'), { q: 0.55 }]],
    extra: {
      wall2: [['archer', 14, -30, L('内城弓兵 西', 'Inner wall archers west')], ['archer', 14, 40, L('内城弓兵 東', 'Inner wall archers east')]],
      bailey: [['sword', 12, 4, 0, 16, L('内城歩兵', 'Inner wall infantry'), { q: 0.55 }]],
      citadelWall: [['archer', 12, -18, L('本営弓兵', 'Citadel archers')]],
      citadel: [['spear', 9, 4, 22, 14, L('親衛隊', 'Keshig'), { q: 0.8 }]]
    },
    attack: [
      ['mg_engineer', 3, 1, 0, -60, L('回回砲', 'Counterweight trebuchets'), { fixed: true }],
      ['ram', 1, 1, 0, -4, L('破城槌', 'Battering ram'), { fixed: true }], ['ram', 1, 1, 26, -10, L('破城槌 II', 'Battering ram II'), { fixed: true }],
      ['sword', 16, 6, -44, -16, L('徴募歩兵 I', 'Levied infantry I'), { q: 0.55 }], ['sword', 16, 6, 44, -16, L('徴募歩兵 II', 'Levied infantry II'), { q: 0.55 }], ['spear', 18, 6, 0, -24, L('徴募槍兵', 'Levied spearmen'), { q: 0.5 }],
      ['archer', 20, 3, -54, -4, L('徒歩弓兵', 'Foot archers'), { q: 0.6 }], ['archer', 20, 3, 54, -4, L('徒歩弓兵 II', 'Foot archers II'), { q: 0.6 }],
      ['engineer', 10, 2, -30, -32, L('梯子隊 I', 'Ladder crew I'), { q: 0.6 }], ['engineer', 10, 2, 30, -32, L('梯子隊 II', 'Ladder crew II'), { q: 0.6 }],
      ['mg_harcher', 10, 3, -116, -44, L('弓騎兵', 'Horse archers'), { role: 'reserve', q: 0.7 }], ['mg_heavy', 7, 3, 116, -44, L('重騎兵', 'Heavy cavalry'), { role: 'reserve', q: 0.8 }],
    ],
  });
  return false;
}
deployMongol.handles = st => st.kind === 'field' || (st.kind === 'siege' && !!st.rings); // castle deploy needs the concentric rings (not wallpass)

// The Genko (1274/1281): when a Mongol pack meets Japan on a landing
// stage, a typhoon arrives late in the battle — missile accuracy
// collapses (env.acc) and the invasion fleet still at anchor loses
// most of its embarked marines. Approximation: hulls do not visibly
// sink; the drowned marines are the fleet's striking power.
function kamikaze(b, st) {
  const w = b.w;
  if (!(st.kind === 'harbor' || st.id === 'naval')) return;
  const ids = (w.eraPacks || []).map(p => p.id);
  if (!ids.includes('mongol') || !ids.includes('japan')) return;
  w.stageEvents.at(420, 'kamikaze', ww => {
    ww.emit('storm', {});
    ww.env.acc = 0.45;
    const mgTeam = w.eraPacks[0].id === 'mongol' ? 0 : 1;
    for (const r of ww.regs) {
      if (r.team !== mgTeam || r.galley === undefined || r.galley === null || r.galley < 0) continue;
      for (const a of r.agents) if (a.alive && rand() < 0.55) a.hp = 0;   // drowned with their ship
    }
  });
}

export const mongol = {
  id: 'mongol', name: L('モンゴル', 'Mongols'),
  factions: [{ name: L('モンゴル軍', 'Mongols'), names: 'mongol0' }, { name: L('草原連合', 'Steppe Coalition'), names: 'mongol0' }],
  types: TYPES_MG, weapons: {}, shields: SH_MG, look,
  scenario: deployMongol, stageHook: kamikaze, arch: 'mongol', reskin: {}, track: 'mongol', incendiary: true,
};
