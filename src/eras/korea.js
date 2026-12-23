// Korea (Imjin War). A bow-centric army with gunpowder
// support: hand cannon （勝字銃筒 as a handgonne variant), infantry
// cannon, hwacha rocket carts (onager variant firing volleys of fire
// arrows, see sim/siegecraft.js), and uibyeong militia
// (low quality, cheap and numerous; their terrain stubbornness is
// approximated by numbers rather than a terrain rule — noted).
// The turtle ship is a naval stage hook: when Korea defends the
// naval stage, turtle ships work the harbour mouth — the invader's
// landed regiments take a cannonade as they come ashore, and the
// Korean shore battery (added by the hook) shoots from the town.
// Approximation: no armoured hull prop, and fire resistance is
// represented by the turtle ships simply not being burnable targets.
import { W_BOW, W_SPEAR, W_SWORD, W_HANDGUN, W_CANNON, SH_SMALL, SH_ROUND, SH_NONE } from '../anim/human.js';
import { K_INF, K_CAV, K_ENG, P_FIREARROW, registerNameSet } from '../sim/defs.js';
import { rand } from '../util.js';
import { L } from '../i18n.js';
import { castleSiege, fieldArmy } from './deploy.js';
import { eraLook } from './look.js';
import { WING } from '../scenario/scenario-builder.js';

registerNameSet('korea0', {
  order: 'ba',
  nick: [['隻眼', 'eyepatch'], ['禿頭', 'bald'], ['鉄拳', null], ['早足', null], ['沈黙', null], ['笑顔', null], ['傷痕', null], ['長髪', null], ['大男', null], ['老師', null], ['若者', null], ['赤毛', 'redhair'], ['神射手', null], ['義兵', null], ['僧兵', null], ['水軍', null]],
  nickEn: ['One-Eye', 'Bald', 'Ironfist', 'Swiftfoot', 'Silent', 'Smiling', 'Scarred', 'Longhair', 'Giant', 'Elder', 'Young', 'Redhair', 'Deadeye', 'Righteous', 'Monk-Soldier', 'Navy'],
  a: ['スンシン', 'ユル', 'シミン', 'ホン', 'チェウ', 'チョンイル', 'ジョンアム', 'リプ', 'ソンリョン', 'サンへ', 'タク', 'ウン', 'ジン', 'ウンソ', 'オクヒョン', 'ホ', 'サンホ', 'ウネ', 'ケヨン', 'バル', 'サンヒョン', 'ワン', 'ウオン', 'ジン', 'チョン', 'ガク', 'ミョンウォン', 'ドゥス', 'ハンボク', 'チョル', 'ガン', 'ユルゴク', 'テウ', 'ウイチョン', 'サシン', 'ヨンギュ', 'キフ', 'サミョン', 'デヨン', 'ムンジェ'],
  aEn: ['Sun-sin', 'Yul', 'Si-min', 'Heon', 'Jae-u', 'Cheon-il', 'Jeong-am', 'Rip', 'Seong-ryong', 'San-hae', 'Tak', 'Un', 'Jin', 'Eung-seo', 'Eok-gi', 'Ho', 'Sang-ho', 'Un-ryeong', 'Gye-yeong', 'Bal', 'Sang-hyeon', 'Wan', 'U-won', 'Jin', 'Cheong', 'Gak', 'Myeong-won', 'Du-su', 'Hang-bok', 'Cheol', 'Gang', 'Yulgok', 'Tae-u', 'Ui-cheon', 'Sa-sin', 'Yeong-gyu', 'Gi-hu', 'Samyeong', 'Dae-yeong', 'Mun-je'],
  b: ['イ', 'キム', 'クォン', 'カク', 'チョ', 'シン', 'ユ', 'ソン', 'パク', 'ハン', 'イム', 'ファン', 'ミン', 'チョン', 'ユン', 'ハ', 'カン', 'ソ', 'ペ', 'ナム', 'シム', 'ノ', 'チャン', 'オ', 'ソク', 'アン', 'ヤン', 'ペク', 'ホ', 'ムン', 'グォン', 'ファ', 'バン', 'ウォン', 'パン', 'ギム', 'リュ', 'チョン', 'コン', 'ファン'],
  bEn: ['Yi', 'Kim', 'Gwon', 'Gwak', 'Jo', 'Sin', 'Yu', 'Seong', 'Bak', 'Han', 'Im', 'Hwang', 'Min', 'Jeong', 'Yun', 'Ha', 'Gang', 'Seo', 'Bae', 'Nam', 'Sim', 'No', 'Jang', 'O', 'Seok', 'An', 'Yang', 'Baek', 'Heo', 'Mun', 'Gwon', 'Hwa', 'Bang', 'Won', 'Ban', 'Gim', 'Ryu', 'Jeon', 'Gong', 'Hwang'],
});

function look(team, role) {
  return eraLook(team, role, [[0x3a5a8a, 0x7a6a54, 0x8a2a20], [0x8a3a2a, 0x6a6a72, 0x2a6a4a]], { helm: 3, helmCol: 0x2a2a2e, crest: 0xd8d0c0 });
}
const TYPES_KR = {
  kr_bow: { kind: K_INF, name: L('朝鮮弓兵', 'Joseon archer'), weapon: W_BOW, hp: 92, run: 5.6, march: 1.9, mass: 70, chargeDist: 0, disc: 0.55, radius: 0.32 },
  kr_spear: { kind: K_INF, name: L('朝鮮槍兵', 'Joseon spearman'), weapon: W_SPEAR, hp: 118, run: 5.4, march: 1.9, mass: 78, chargeDist: 50, disc: 0.55, radius: 0.33 },
  kr_militia: { kind: K_INF, name: L('義兵', 'Uibyeong militia'), weapon: W_SPEAR, hp: 100, run: 5.2, march: 1.8, mass: 72, chargeDist: 44, disc: 0.32, radius: 0.33 },
  kr_gun: { kind: K_INF, name: L('銃筒兵', 'Chongtong gunner'), weapon: W_HANDGUN, hp: 90, run: 5.2, march: 1.8, mass: 73, chargeDist: 0, disc: 0.5, radius: 0.32 },
  kr_cannon: { kind: K_INF, name: L('火砲兵', 'Cannon crew'), weapon: W_CANNON, hp: 95, run: 4.4, march: 1.5, mass: 84, chargeDist: 0, disc: 0.6, radius: 0.32 },
  kr_hwacha: { kind: K_ENG, name: L('火車', 'Hwacha'), sub: 'onager', hp: 480, max: 0.8, march: 0.8, accel: 0.5, turn: 0.5, radius: 1.3, ext: 1.0, mass: 1800, crew: 4, range: 300, disc: 1, model: 'hwacha', shot: { proj: P_FIREARROW, volley: 36, reload: [22, 28], smoke: 26 } },
  kr_cav: { kind: K_CAV, name: L('朝鮮騎兵', 'Joseon cavalry'), animal: 'horse', rider: W_SWORD, hp: 195, riderHp: 112, max: 12.5, march: 3.5, accel: 4.2, turn: 2.1, radius: 0.62, ext: 0.62, mass: 600, chargeDist: 140, disc: 0.6 },
};
const SH_KR = { kr_bow: SH_NONE, kr_spear: SH_ROUND, kr_militia: SH_SMALL, kr_gun: SH_NONE, kr_cannon: SH_NONE, kr_cav: SH_ROUND };
const ROSTER_KR = [
  ['kr_bow', 20, 4, -36, -44, L('弓兵隊 I', 'Archers I'), { wing: WING.R, q: 0.55 }],
  ['kr_bow', 20, 4, 36, -44, L('弓兵隊 II', 'Archers II'), { wing: WING.L, q: 0.55 }],
  ['kr_spear', 18, 7, 0, -54, L('槍兵隊', 'Spearmen'), { wing: WING.C, q: 0.55 }],
  ['kr_gun', 14, 3, -64, -50, L('銃筒隊', 'Chongtong gunners'), { wing: WING.R, q: 0.5 }],
  ['kr_cannon', 8, 2, 66, -56, L('火砲隊', 'Cannons'), { wing: WING.L, q: 0.6 }],
  ['kr_militia', 20, 6, -90, -64, L('義兵 右', 'Uibyeong right'), { wing: WING.R, q: 0.35 }],
  ['kr_militia', 20, 6, 90, -64, L('義兵 左', 'Uibyeong left'), { wing: WING.L, q: 0.35 }],
  ['kr_cav', 8, 3, -125, -68, L('騎兵 右', 'Cavalry right'), { wing: WING.R, q: 0.6 }],
  ['kr_cav', 8, 3, 125, -68, L('騎兵 左', 'Cavalry left'), { wing: WING.L, q: 0.6 }],
  ['kr_hwacha', 2, 1, 0, -80, L('火車隊', 'Hwacha battery'), { wing: WING.Res, role: 'reserve', fixed: true, q: 0.7 }],
];
function deployKorea(b, st, team) {
  if (st.kind === 'field') { fieldArmy(b, team, ROSTER_KR); return true; }
  // Haengju: hwacha volleys over the wall, stones and hand cannon on it
  if (st.kind === 'siege') return castleSiege(b, st, team, {
    reskin: 'castle-kr', keep: 'keep', keepH: 13,
    wall: [['kr_bow', 20, -60, L('城壁弓兵 西', 'Wall archers west')], ['kr_gun', 14, 0, L('城壁銃筒隊', 'Wall chongtong gunners')], ['kr_bow', 20, 60, L('城壁弓兵 東', 'Wall archers east')], ['kr_spear', 16, -30, L('城壁槍兵 西', 'Wall spearmen west')], ['kr_militia', 16, 30, L('城壁義兵 東', 'Wall uibyeong east'), { q: 0.45 }]],
    inside: [['kr_spear', 14, 5, -6, 16, L('城内槍兵', 'Garrison spearmen'), { q: 0.6 }], ['kr_militia', 16, 5, 14, 40, L('城内義兵', 'Garrison uibyeong'), { q: 0.45 }]],
    extra: {
      wall2: [['kr_bow', 14, -30, L('内城弓兵', 'Inner wall archers')], ['kr_gun', 12, 40, L('内城銃筒隊', 'Inner wall gunners')]],
      bailey: [['kr_spear', 12, 4, 0, 16, L('内城槍兵', 'Inner wall spearmen'), { q: 0.6 }], ['kr_hwacha', 2, 1, -26, 14, L('火車隊', 'Hwacha battery'), { fixed: true, q: 0.7 }]],
      citadelWall: [['kr_bow', 12, -18, L('本城弓兵', 'Citadel archers')]],
      citadel: [['kr_spear', 9, 4, 22, 14, L('親衛隊', 'Royal guard'), { q: 0.8 }]]
    },
    attack: [
      ['ram', 1, 1, 0, -2, L('破城槌', 'Battering ram'), { fixed: true }], ['ram', 1, 1, -26, -8, L('破城槌 II', 'Battering ram II'), { fixed: true }],
      ['kr_hwacha', 2, 1, 0, -56, L('火車隊', 'Hwacha battery'), { fixed: true, q: 0.7 }],
      ['kr_spear', 18, 6, -42, -16, L('槍兵隊 I', 'Spearmen I'), { q: 0.6 }], ['kr_spear', 18, 6, 42, -16, L('槍兵隊 II', 'Spearmen II'), { q: 0.6 }],
      ['kr_militia', 20, 6, 0, -24, L('義兵隊', 'Uibyeong'), { q: 0.45 }],
      ['kr_bow', 20, 3, -54, -4, L('弓兵隊', 'Archers'), { q: 0.55 }], ['kr_gun', 14, 3, 54, -4, L('銃筒隊', 'Chongtong gunners'), { q: 0.5 }],
      ['engineer', 10, 2, -30, -32, L('梯子隊 I', 'Ladder crew I'), { q: 0.6 }], ['engineer', 10, 2, 30, -32, L('梯子隊 II', 'Ladder crew II'), { q: 0.6 }],
      ['kr_cav', 8, 3, -116, -46, L('騎兵', 'Cavalry'), { role: 'reserve', q: 0.6 }],
    ],
  });
  return false;
}
deployKorea.handles = st => st.kind === 'field' || (st.kind === 'siege' && !!st.rings); // castle deploy needs the concentric rings (not wallpass)

// turtle ships at the harbour mouth (naval defence)
function turtleShips(b, st) {
  const w = b.w;
  if (st.id !== 'naval') return;
  const ki = (w.eraPacks || []).findIndex(p => p.id === 'korea');
  if (ki !== 1) return;   // Korea defends as team 1
  const H = st.harbor;
  b.reg(1, 'kr_cannon', 10, 2, -50, H.townZ0 + 6, L('亀甲船砲列', 'Turtle ship battery'), { wing: WING.C, q: 0.6, fixed: true });
  b.reg(1, 'kr_bow', 18, 3, 50, H.townZ0 + 6, L('水軍弓兵', 'Naval archers'), { wing: WING.C, q: 0.55 });
  w.stageEvents.at(120, 'turtle', ww => {
    ww.emit('turtle', {});
    for (const r of ww.regs) {
      if (r.team !== 0) continue;
      for (const a of r.agents) if (a.alive && rand() < 0.3) a.hp -= 60;   // the cannonade as they land
    }
  });
}

export const korea = {
  id: 'korea', name: L('朝鮮', 'Joseon Korea'),
  factions: [{ name: L('朝鮮軍', 'Joseon'), names: 'korea0' }, { name: L('義兵連合', 'Righteous Armies'), names: 'korea0' }],
  types: TYPES_KR, weapons: {}, shields: SH_KR, look, advancedArms: true,
  scenario: deployKorea, stageHook: turtleShips, arch: 'korea', paddies: true, reskin: { siege: 'castle-kr' }, track: 'korea', incendiary: true,
};
