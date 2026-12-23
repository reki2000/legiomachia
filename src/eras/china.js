// China, three era packs: each era reuses the
// previous one's units and adds its difference.
//   china-early (Warring States–Han): chariot armies, ji/ge halberds,
//     massed crossbow volleys, heavy infantry. Scenarios: a chariot
//     battle on the open plain, and a Hangu-pass style defile (canyon).
//   china-mid (Three Kingdoms–Tang): repeating crossbows, fire arrows,
//     heavy cavalry arrives; the Red Cliffs fire-ships stage (naval).
//   china-late (Song–Ming): gunpowder — fire lances, rocket arrows,
//     hand cannon, counterweight trebuchets; presets vs the Mongols.
import { W_SWORD, W_SPEAR, W_PIKE, W_XBOW, W_FIRELANCE, W_CANNON, W_FIREBOW, SH_SMALL, SH_ROUND, SH_NONE } from '../anim/human.js';
import { K_INF, K_CAV, K_CHR, K_ENG, P_BULLET, P_FIREARROW, P_POT, registerNameSet } from '../sim/defs.js';
import { FireSystem } from '../sim/fire.js';
import { L } from '../i18n.js';
import { castleSiege, fieldArmy } from './deploy.js';
import { eraLook, jit } from './look.js';
import { WING } from '../scenario/scenario-builder.js';

const CN_A = ['子房', '子長', '子敬', '子明', '子龍', '子揚', '子均', '子布', '子瑜', '子遠', '子廉', '子義', '子幹', '子仲', '子初', '子豐', '子山', '子林', '子平', '子安', '子寧', '子定', '子成', '子文', '子武', '子徳', '子仁', '子信', '子忠', '子孝', '子礼', '子智', '子勇', '子剛', '子強', '子勝', '子威', '子震', '子業', '子基'];
const CN_A_EN = ['Zifang', 'Zichang', 'Zijing', 'Ziming', 'Zilong', 'Ziyang', 'Zijun', 'Zibu', 'Ziyu', 'Ziyuan', 'Zilian', 'Ziyi', 'Zigan', 'Zizhong', 'Zichu', 'Zifeng', 'Zishan', 'Zilin', 'Ziping', 'Zian', 'Zining', 'Ziding', 'Zicheng', 'Ziwen', 'Ziwu', 'Zide', 'Ziren', 'Zixin', 'Zizhong', 'Zixiao', 'Zili', 'Zizhi', 'Ziyong', 'Zigang', 'Ziqiang', 'Zisheng', 'Ziwei', 'Zizhen', 'Ziye', 'Ziji'];
const CN_B = ['劉', '曹', '孫', '趙', '関', '張', '馬', '黄', '諸葛', '司馬', '周', '呂', '袁', '董', '李', '王', '陳', '徐', '郭', '荀', '賈', '程', '典', '許', '夏侯', '太史', '甘', '淩', '陸', '魯', '韓', '楊', '朱', '林', '何', '高', '梁', '鄭', '謝', '唐'];
const CN_B_EN = ['Liu', 'Cao', 'Sun', 'Zhao', 'Guan', 'Zhang', 'Ma', 'Huang', 'Zhuge', 'Sima', 'Zhou', 'Lu', 'Yuan', 'Dong', 'Li', 'Wang', 'Chen', 'Xu', 'Guo', 'Xun', 'Jia', 'Cheng', 'Dian', 'Xu', 'Xiahou', 'Taishi', 'Gan', 'Ling', 'Lu', 'Lu', 'Han', 'Yang', 'Zhu', 'Lin', 'He', 'Gao', 'Liang', 'Zheng', 'Xie', 'Tang'];
const CN_B2 = ['趙', '銭', '孫', '李', '周', '呉', '鄭', '王', '馮', '陳', '褚', '衛', '蔣', '沈', '韓', '楊', '朱', '秦', '尤', '許', '何', '呂', '施', '張', '孔', '曹', '厳', '華', '金', '魏', '陶', '姜', '戚', '謝', '鄒', '喩', '柏', '水', '竇', '章'];
const CN_B2_EN = ['Zhao', 'Qian', 'Sun', 'Li', 'Zhou', 'Wu', 'Zheng', 'Wang', 'Feng', 'Chen', 'Chu', 'Wei', 'Jiang', 'Shen', 'Han', 'Yang', 'Zhu', 'Qin', 'You', 'Xu', 'He', 'Lu', 'Shi', 'Zhang', 'Kong', 'Cao', 'Yan', 'Hua', 'Jin', 'Wei', 'Tao', 'Jiang', 'Qi', 'Xie', 'Zou', 'Yu', 'Bai', 'Shui', 'Dou', 'Zhang'];
const CN_NICK_EN = ['One-Eye', 'Redhair', 'Bald', 'One-Eyed Dragon', 'Swift Steed', 'Crouching Dragon', 'Tiger Fool', 'Flying General', 'Deadeye', 'Giant', 'Gale', 'Rock', 'Elder', 'Young General', 'Silent', 'Smiling'];
registerNameSet('china0', {
  order: 'ba',
  nick: [['隻眼', 'eyepatch'], ['赤毛', 'redhair'], ['禿頭', 'bald'], ['独眼龍', null], ['千里馬', null], ['臥龍', null], ['虎痴', null], ['飛将', null], ['神射', null], ['巨漢', null], ['疾風', null], ['岩', null], ['老師', null], ['若将', null], ['沈黙', null], ['笑顔', null]],
  nickEn: CN_NICK_EN,
  a: CN_A, aEn: CN_A_EN, b: CN_B, bEn: CN_B_EN });
registerNameSet('china1', {
  order: 'ba',
  nick: [['隻眼', 'eyepatch'], ['赤毛', 'redhair'], ['禿頭', 'bald'], ['独眼龍', null], ['千里馬', null], ['臥龍', null], ['虎痴', null], ['飛将', null], ['神射', null], ['巨漢', null], ['疾風', null], ['岩', null], ['老師', null], ['若将', null], ['沈黙', null], ['笑顔', null]],
  nickEn: CN_NICK_EN,
  a: [...CN_A].reverse(), aEn: [...CN_A_EN].reverse(), b: CN_B2, bEn: CN_B2_EN });

function look(team, role) {
  const L = eraLook(team, role, [[0x8a2a20, 0x5a4a38, 0x7a2020, 0.04], [0x2a4a3a, 0x6a5a40, 0x2a5a4a, 0.04]], { helm: 3, helmCol: 0x4a3a28 });
  if (role && (role.includes('heavy') || role === 'officer' || role === 'general')) { L.helm = 1; L.helmCol = jit(0x6a5a3a); }
  return L;
}

// ------------------------------------------------------------ CN1 early
const TYPES_EARLY = {
  cn_ji: { kind: K_INF, name: L('戟兵', 'Ji halberdier'), weapon: W_SPEAR, hp: 130, run: 5.2, march: 1.8, mass: 82, chargeDist: 36, disc: 0.6, radius: 0.34 },
  cn_ge: { kind: K_INF, name: L('戈兵', 'Ge dagger-axe'), weapon: W_PIKE, hp: 125, run: 4.8, march: 1.7, mass: 82, chargeDist: 24, disc: 0.6, radius: 0.34 },
  cn_xbow: { kind: K_INF, name: L('弩兵', 'Crossbowman'), weapon: W_XBOW, hp: 95, run: 5.2, march: 1.8, mass: 75, chargeDist: 0, disc: 0.55, radius: 0.32 },
  cn_heavy: { kind: K_INF, name: L('重装歩兵', 'Heavy infantry'), weapon: W_SWORD, hp: 155, run: 5.0, march: 1.7, mass: 92, chargeDist: 40, disc: 0.7, radius: 0.34 },
  cn_chariot: { kind: K_CHR, name: L('戦車', 'Chariot'), hp: 420, max: 11.5, march: 3.0, accel: 3.4, turn: 1.3, radius: 1.0, ext: 1.4, mass: 1150, chargeDist: 160, range: 60, disc: 0.6 },
  cn_cav: { kind: K_CAV, name: L('騎兵', 'Cavalry'), animal: 'horse', rider: W_SPEAR, hp: 180, riderHp: 110, max: 12.5, march: 3.5, accel: 4.2, turn: 2.0, radius: 0.62, ext: 0.62, mass: 600, chargeDist: 140, disc: 0.6 },
};
const SHIELDS_CN = { cn_ji: SH_ROUND, cn_ge: SH_SMALL, cn_heavy: SH_ROUND, cn_xbow: SH_NONE };
const ROSTER_EARLY = [
  ['cn_chariot', 5, 2, -120, -46, L('戦車隊 右', 'Chariots right'), { wing: WING.R, fixed: true, q: 0.6 }],
  ['cn_chariot', 5, 2, 120, -46, L('戦車隊 左', 'Chariots left'), { wing: WING.L, fixed: true, q: 0.6 }],
  ['cn_ge', 18, 7, -30, -48, L('戈兵 I', 'Dagger-axe I'), { wing: WING.C, q: 0.55 }],
  ['cn_ge', 18, 7, 30, -48, L('戈兵 II', 'Dagger-axe II'), { wing: WING.C, q: 0.55 }],
  ['cn_ji', 16, 6, -78, -52, L('戟兵 右', 'Halberdiers right'), { wing: WING.R, q: 0.6 }],
  ['cn_ji', 16, 6, 78, -52, L('戟兵 左', 'Halberdiers left'), { wing: WING.L, q: 0.6 }],
  ['cn_xbow', 20, 4, -24, -66, L('弩兵 I', 'Crossbowmen I'), { wing: WING.C, q: 0.55 }],
  ['cn_xbow', 20, 4, 24, -66, L('弩兵 II', 'Crossbowmen II'), { wing: WING.C, q: 0.55 }],
  ['cn_heavy', 14, 6, 0, -78, L('重装歩兵', 'Heavy infantry'), { wing: WING.Res, role: 'reserve', q: 0.7 }],
  ['cn_cav', 8, 3, -140, -70, L('騎兵 右', 'Cavalry right'), { wing: WING.R, q: 0.6 }],
  ['cn_cav', 8, 3, 140, -70, L('騎兵 左', 'Cavalry left'), { wing: WING.L, q: 0.6 }],
  ['wagon', 1, 1, -30, -110, L('輜重車', 'Supply wagon'), { wing: WING.Res, role: 'reserve', fixed: true }],
  ['wagon', 1, 1, 30, -110, L('輜重車', 'Supply wagon'), { wing: WING.Res, role: 'reserve', fixed: true }],
];
function deployEarly(b, st, team) {
  if (st.kind !== 'field') return false;
  fieldArmy(b, team, ROSTER_EARLY);
  return true;
}
deployEarly.handles = st => st.kind === 'field';

export const chinaEarly = {
  id: 'china-early', name: L('中国・戦国〜漢', 'China (Warring States–Han)'),
  factions: [{ name: L('漢軍', 'Han'), names: 'china0' }, { name: L('楚軍', 'Chu'), names: 'china1' }],
  types: TYPES_EARLY, weapons: {}, shields: SHIELDS_CN, look,
  scenario: deployEarly, arch: 'china1', reskin: {}, track: 'china-early',
};

// ------------------------------------------------------------ CN2 mid (adds to early)
const TYPES_MID = {
  ...TYPES_EARLY,
  cn_rxbow: { kind: K_INF, name: L('連弩兵', 'Repeating crossbowman'), weapon: W_XBOW, hp: 90, run: 5.2, march: 1.8, mass: 72, chargeDist: 0, disc: 0.5, radius: 0.32 },
  cn_firebow: { kind: K_INF, name: L('火矢隊', 'Fire archer'), weapon: W_FIREBOW, hp: 85, run: 5.5, march: 1.9, mass: 70, chargeDist: 0, disc: 0.5, radius: 0.32, fireArrows: true },
  cn_hcav: { kind: K_CAV, name: L('重騎兵', 'Heavy cavalry'), animal: 'horse', rider: W_SPEAR, barding: true, hp: 320, riderHp: 165, max: 10.8, march: 3.1, accel: 3.3, turn: 1.7, radius: 0.66, ext: 0.64, mass: 790, chargeDist: 125, disc: 0.75 },
};
const ROSTER_MID = [
  ['cn_ge', 18, 7, -30, -46, L('戈兵 I', 'Dagger-axe I'), { wing: WING.C, q: 0.55 }],
  ['cn_ge', 18, 7, 30, -46, L('戈兵 II', 'Dagger-axe II'), { wing: WING.C, q: 0.55 }],
  ['cn_ji', 16, 6, -78, -50, L('戟兵 右', 'Halberdiers right'), { wing: WING.R, q: 0.6 }],
  ['cn_ji', 16, 6, 78, -50, L('戟兵 左', 'Halberdiers left'), { wing: WING.L, q: 0.6 }],
  ['cn_rxbow', 18, 4, -26, -62, L('連弩隊 I', 'Repeating crossbows I'), { wing: WING.C, q: 0.55 }],
  ['cn_rxbow', 18, 4, 26, -62, L('連弩隊 II', 'Repeating crossbows II'), { wing: WING.C, q: 0.55 }],
  ['cn_firebow', 16, 3, 0, -58, L('火矢隊', 'Fire archers'), { wing: WING.C, q: 0.5 }],
  ['cn_heavy', 14, 6, 0, -76, L('重装歩兵', 'Heavy infantry'), { wing: WING.Res, role: 'reserve', q: 0.7 }],
  ['cn_chariot', 4, 2, -124, -52, L('戦車隊', 'Chariots'), { wing: WING.R, fixed: true, q: 0.55 }],
  ['cn_hcav', 8, 3, -120, -66, L('重騎兵 右', 'Heavy cavalry right'), { wing: WING.R, q: 0.75 }],
  ['cn_hcav', 8, 3, 120, -66, L('重騎兵 左', 'Heavy cavalry left'), { wing: WING.L, q: 0.75 }],
  ['cn_cav', 8, 3, 148, -80, L('騎兵', 'Cavalry'), { wing: WING.L, q: 0.6 }],
  ['wagon', 1, 1, 0, -108, L('輜重車', 'Supply wagon'), { wing: WING.Res, role: 'reserve', fixed: true }],
];
function deployMid(b, st, team) {
  if (st.kind === 'field') { fieldArmy(b, team, ROSTER_MID); return true; }
  return false;
}
deployMid.handles = st => st.kind === 'field';

const WEAPONS_MID = {
  [W_FIREBOW]: { name: L('火矢', 'Fire arrow'), reach: 0.8, dmg: [12, 26], atk: [0.8, 1.0], knock: 0.02, cap: 2, ranged: { proj: P_FIREARROW, range: 165, dur: 1.7 } },
};

// Red Cliffs (stage hook, runs after ANY deployment on the naval
// stage when a china-mid pack is in the battle): fire ships drift down
// the anchorage on the wind and ignite what they reach. The standard
// naval armies fight the battle; the fire is the scenario.
function redCliffs(b, st) {
  if (st.id !== 'naval') return;
  const w = b.w, H = st.harbor;
  if (!w.fire) w.fire = new FireSystem(w);
  for (let k = 0; k < 5; k++) {
    w.stageEvents.at(90 + k * 55, 'fireship' + k, ww => {
      ww.emit('fireship', {});
      let x = -190 + k * 12;
      const step = () => {
        if (ww.fire) ww.fire.ignite(x, H.shore - 8, 7);
        x += 14;
        if (x < 190) ww.stageEvents.after(2.5, 'fireshipdrift', step);
      };
      step();
    });
  }
}

export const chinaMid = {
  id: 'china-mid', name: L('中国・三国〜唐', 'China (Three Kingdoms–Tang)'),
  factions: [{ name: L('魏軍', 'Wei'), names: 'china0' }, { name: L('呉軍', 'Wu'), names: 'china1' }],
  types: TYPES_MID, weapons: WEAPONS_MID, shields: SHIELDS_CN, look,
  scenario: deployMid, stageHook: redCliffs, arch: 'china', paddies: true, reskin: {}, track: 'china-mid', incendiary: true,
};

// ------------------------------------------------------------ CN3 late (adds to mid)
const TYPES_LATE = {
  ...TYPES_MID,
  cn_firelance: { kind: K_INF, name: L('火槍兵', 'Fire-lancer'), weapon: W_FIRELANCE, hp: 100, run: 5.3, march: 1.8, mass: 74, chargeDist: 0, disc: 0.55, radius: 0.32 },
  cn_cannon: { kind: K_INF, name: L('火砲隊', 'Hand cannon'), weapon: W_CANNON, hp: 95, run: 4.6, march: 1.6, mass: 80, chargeDist: 0, disc: 0.6, radius: 0.32 },
  cn_trebuchet: { kind: K_ENG, name: L('回回砲', 'Counterweight trebuchet'), sub: 'onager', hp: 700, max: 0.6, march: 0.6, accel: 0.5, turn: 0.5, radius: 1.5, ext: 1.1, mass: 3200, crew: 5, range: 320, disc: 1, model: 'trebuchet', shot: { proj: P_POT, mix: 0.45, reload: [11, 14], breach: true } },
};
const WEAPONS_LATE = {
  [W_FIRELANCE]: { name: L('火槍', 'Fire lance'), reach: 1.6, dmg: [16, 30], atk: [0.9, 1.1], knock: 0.03, cap: 2, gun: true, ranged: { proj: P_BULLET, range: 30, dur: 1.0, reload: 7 } },
  [W_CANNON]: { name: L('火砲', 'Hand cannon'), reach: 0.8, dmg: [8, 16], atk: [1.0, 1.2], knock: 0.02, cap: 2, gun: true, ranged: { proj: P_BULLET, range: 135, dur: 1.6, reload: 15 } },
  [W_FIREBOW]: { name: L('火矢', 'Fire arrow'), reach: 0.8, dmg: [12, 26], atk: [0.8, 1.0], knock: 0.02, cap: 2, ranged: { proj: P_FIREARROW, range: 165, dur: 1.7 } },
};
const ROSTER_LATE = [
  ['cn_ge', 18, 7, -30, -44, L('戈兵 I', 'Dagger-axe I'), { wing: WING.C, q: 0.55 }],
  ['cn_ge', 18, 7, 30, -44, L('戈兵 II', 'Dagger-axe II'), { wing: WING.C, q: 0.55 }],
  ['cn_firelance', 14, 3, -24, -56, L('火槍隊 I', 'Fire-lancers I'), { wing: WING.C, q: 0.55 }],
  ['cn_firelance', 14, 3, 24, -56, L('火槍隊 II', 'Fire-lancers II'), { wing: WING.C, q: 0.55 }],
  ['cn_rxbow', 18, 4, 0, -64, L('連弩隊', 'Repeating crossbows'), { wing: WING.C, q: 0.55 }],
  ['cn_firebow', 16, 3, -60, -60, L('火箭隊', 'Rocket archers'), { wing: WING.R, q: 0.5 }],
  ['cn_heavy', 14, 6, -64, -72, L('重装歩兵', 'Heavy infantry'), { wing: WING.Res, role: 'reserve', q: 0.7 }],
  ['cn_hcav', 8, 3, -118, -64, L('重騎兵 右', 'Heavy cavalry right'), { wing: WING.R, q: 0.75 }],
  ['cn_hcav', 8, 3, 118, -64, L('重騎兵 左', 'Heavy cavalry left'), { wing: WING.L, q: 0.75 }],
  ['cn_cannon', 10, 2, 60, -70, L('火砲隊', 'Hand cannons'), { wing: WING.L, q: 0.6 }],
  ['cn_trebuchet', 2, 1, 0, -104, L('回回砲', 'Trebuchets'), { wing: WING.Res, role: 'reserve', fixed: true }],
  ['wagon', 1, 1, -34, -108, L('輜重車', 'Supply wagon'), { wing: WING.Res, role: 'reserve', fixed: true }],
];
// Xiangyang: counterweight trebuchets throw stones and thunder-crash bombs at the
// outer gate; the walls answer with crossbows, fire arrows and bombs of their own
function deployLate(b, st, team) {
  if (st.kind === 'field') { fieldArmy(b, team, ROSTER_LATE); return true; }
  if (st.kind === 'siege') return castleSiege(b, st, team, {
    reskin: 'castle-cn', keep: 'keep', keepH: 14,
    wall: [['cn_rxbow', 18, -60, L('城壁連弩隊 西', 'Wall repeating crossbows west')], ['cn_firebow', 14, 0, L('城壁火箭隊', 'Wall rocket archers')], ['cn_rxbow', 18, 60, L('城壁連弩隊 東', 'Wall repeating crossbows east')], ['cn_ge', 16, -30, L('城壁戈兵 西', 'Wall dagger-axes west')], ['cn_ge', 16, 30, L('城壁戈兵 東', 'Wall dagger-axes east')]],
    inside: [['cn_heavy', 12, 5, -6, 16, L('城内重装歩兵', 'Garrison heavy infantry'), { q: 0.7 }], ['cn_firelance', 14, 4, 14, 40, L('城内火槍隊', 'Garrison fire-lancers'), { q: 0.55 }]],
    extra: {
      wall2: [['cn_rxbow', 14, -30, L('内城連弩隊', 'Inner wall repeating crossbows')], ['cn_firebow', 12, 40, L('内城火箭隊', 'Inner wall rocket archers')]],
      bailey: [['cn_heavy', 12, 4, 0, 16, L('内城歩兵', 'Inner city infantry'), { q: 0.65 }]],
      citadelWall: [['cn_rxbow', 12, -18, L('宮城弩兵', 'Palace crossbows')]],
      citadel: [['cn_heavy', 9, 4, 22, 14, L('親衛隊', 'Palace guard'), { q: 0.85 }]]
    },
    attack: [
      ['cn_trebuchet', 3, 1, 0, -60, L('回回砲', 'Counterweight trebuchets'), { fixed: true }],
      ['ram', 1, 1, 0, -4, L('破城槌', 'Battering ram'), { fixed: true }],
      ['cn_heavy', 16, 6, -44, -16, L('重装歩兵 I', 'Heavy infantry I'), { q: 0.7 }], ['cn_heavy', 16, 6, 44, -16, L('重装歩兵 II', 'Heavy infantry II'), { q: 0.7 }],
      ['cn_ge', 18, 6, 0, -22, L('戈兵', 'Dagger-axes'), { q: 0.55 }],
      ['cn_firelance', 14, 3, -24, -40, L('火槍隊', 'Fire-lancers'), { q: 0.6 }],
      ['cn_rxbow', 18, 3, -56, -4, L('連弩隊', 'Repeating crossbows'), { q: 0.55 }], ['cn_firebow', 16, 3, 56, -4, L('火箭隊', 'Rocket archers'), { q: 0.5 }],
      ['engineer', 10, 2, -32, -32, L('雲梯隊 I', 'Cloud ladder crew I'), { q: 0.6 }], ['engineer', 10, 2, 32, -32, L('雲梯隊 II', 'Cloud ladder crew II'), { q: 0.6 }],
      ['cn_hcav', 7, 3, -120, -46, L('重騎兵', 'Heavy cavalry'), { role: 'reserve', q: 0.75 }],
    ],
  });
  return false;
}
deployLate.handles = st => st.kind === 'field' || (st.kind === 'siege' && !!st.rings); // castle deploy needs the concentric rings (not wallpass)

export const chinaLate = {
  id: 'china-late', name: L('中国・宋〜元明', 'China (Song–Ming)'), advancedArms: true,
  factions: [{ name: L('宋軍', 'Song'), names: 'china0' }, { name: L('明軍', 'Ming'), names: 'china1' }],
  types: TYPES_LATE, weapons: WEAPONS_LATE, shields: SHIELDS_CN, look,
  scenario: deployLate, arch: 'china3', paddies: true, reskin: { siege: 'castle-cn' }, track: 'china-late', wallDrop: 'fire', incendiary: true,
};
