// Phase 9 (lightweight): Greece vs Persia. The phalanx rides the
// TYPES.phalanx arc rule in Combat.damageInf (front x0.6 / flank
// x1.15 / rear x1.35); Spartans are spear elites with the 'brave'
// trait fixed on; peltasts are javelin skirmishers. Persia is kept
// cheap: spear masses, horse, and the Immortals as elite bowmen
// (their spear side is not modelled). Thermopylae: on canyon the
// Greek team blocks the neck with phalanx while the Persian team
// deploys in depth — three reserve regiments commit as later waves
// through the normal reserve AI.
import { L } from '../i18n.js';
import { W_SPEAR, W_PIKE, W_BOW, W_JAV, SH_ROUND, SH_SMALL } from '../anim/human.js';
import { K_INF, K_CAV, registerNameSet } from '../sim/defs.js';
import { baseHumanLook } from '../sim/defs.js';
import { col } from '../render/segments.js';
import { rand } from '../util.js';
import { fieldArmy } from './deploy.js';

const jit = (hex, j = 0.05) => col(hex, j, rand);
registerNameSet('greece0', {
  bMode: 'epithet',
  nick: [['隻眼', 'eyepatch'], ['赤毛', 'redhair'], ['禿頭', 'bald'], ['盾', null], ['槍', null], ['長髪', null], ['赤マント', null], ['鉄拳', null], ['早足', null], ['沈黙', null], ['笑顔', null], ['大男', null], ['傷痕', null], ['老師', null], ['若者', null], ['三百人', null]],
  nickEn: ["One-Eye", "Redhead", "Baldy", "Shield", "Spear", "Longhair", "Red Cloak", "Iron Fist", "Swift", "Silent", "Smiler", "Big Man", "Scarface", "Old Teacher", "Youngster", "Three Hundred"],
  a: ['レオニダス', 'アゲシラオス', 'リュサンドロス', 'パウサニアス', 'ブラシダス', 'アリストデモス', 'エウリュビアデス', 'テミストクレス', 'ミルティアデス', 'キモン', 'ペリクレス', 'アルキビアデス', 'ニキアス', 'デモステネス', 'クセノフォン', 'アゲシラオス2世', 'エパメイノンダス', 'ペロピダス', 'フィリッポス', 'アレクサンドロス', 'パルメニオン', 'ヘファイスティオン', 'クレイトス', 'プトレマイオス', 'セレウコス', 'アンティゴノス', 'デメトリオス', 'ピュロス', 'アラトス', 'フィロポイメン', 'クレオメネス', 'アギス', 'リュクルゴス', 'ソロン', 'ドラコン', 'クレイステネス', 'エフィアルテス', 'アリステイデス', 'フォルミオン', 'イフィクラテス'],
  aEn: ["Leonidas", "Agesilaus", "Lysander", "Pausanias", "Brasidas", "Aristodemus", "Eurybiades", "Themistocles", "Miltiades", "Cimon", "Pericles", "Alcibiades", "Nicias", "Demosthenes", "Xenophon", "Agesilaus II", "Epaminondas", "Pelopidas", "Philip", "Alexander", "Parmenion", "Hephaestion", "Cleitus", "Ptolemy", "Seleucus", "Antigonus", "Demetrius", "Pyrrhus", "Aratus", "Philopoemen", "Cleomenes", "Agis", "Lycurgus", "Solon", "Draco", "Cleisthenes", "Ephialtes", "Aristides", "Phormio", "Iphicrates"],
  b: ['盾', '槍', '300人', '王', '将軍', '提督', '隻眼', '傷痕', '沈黙', '鉄拳', '早足', '長髪', '赤マント', '青銅兜', '老兵', '若者', '帰還者', '放浪者', '傭兵隊長', '先鋒', '殿軍', '旗手', '司令官', '僭主', '民主派', '寡頭派', '哲学者', '詩人', '鍛冶', '農夫', '猟師', '船長', '航海者', '隊商長', '守備隊長', '新兵', '重装兵', '軽装兵', '騎兵', '射手'],
  bEn: ["Shield", "Spear", "Commander of the Three Hundred", "King", "General", "Admiral", "One-Eyed", "Scarred", "Silent", "Iron-Fisted", "Swift", "Long-Haired", "Red-Cloaked", "Bronze-Helmed", "Veteran", "Youth", "Returned", "Wanderer", "Mercenary Captain", "Vanguard", "Rearguard", "Standard-Bearer", "Commander", "Tyrant", "Democrat", "Oligarch", "Philosopher", "Poet", "Smith", "Farmer", "Hunter", "Captain", "Seafarer", "Caravan Master", "Garrison Captain", "Recruit", "Hoplite", "Skirmisher", "Horseman", "Archer"],
});
registerNameSet('persia0', {
  bMode: 'epithet',
  nick: [['隻眼', 'eyepatch'], ['金鎖', null], ['紫衣', null], ['長髪', null], ['髭面', null], ['沈黙', null], ['笑顔', null], ['鉄拳', null], ['早足', null], ['大男', null], ['傷痕', null], ['老師', null], ['若者', null], ['赤毛', 'redhair'], ['禿頭', 'bald'], ['不死隊', null]],
  nickEn: ["One-Eye", "Gold Chain", "Purple Robe", "Longhair", "Beard", "Silent", "Smiler", "Iron Fist", "Swift", "Big Man", "Scarface", "Old Teacher", "Youngster", "Redhead", "Baldy", "Immortal"],
  a: ['キュロス', 'カンビュセス', 'ダレイオス', 'クセルクセス', 'アルタクセルクセス', 'キュロス若年', 'ティッサフェルネス', 'ファルナバゾス', 'メムノン', 'ダタメス', 'アルタバゾス', 'スピトリダテス', 'マウスソロス', 'アリオバルザネス', 'バゴアス', 'ナバルザネス', 'ベッソス', 'スピタメネス', 'オクシュアルテス', 'アトロパテス', 'ヒュダルネス', 'メガビュゾス', 'アルタフェルネス', 'ピシュト', 'フアルナケス', 'ミトラダテス', 'レオミトレス', 'オマレス', 'ニファテス', 'アルブパレス', 'コフェン', 'アサフェルネス', 'ティリバゾス', 'ストルタス', 'オルンテス', 'マイオサレス', 'ダレイオス3世', 'コドマノス', 'アケメネス'],
  aEn: ["Cyrus", "Cambyses", "Darius", "Xerxes", "Artaxerxes", "Cyrus the Younger", "Tissaphernes", "Pharnabazus", "Memnon", "Datames", "Artabazus", "Spithridates", "Mausolus", "Ariobarzanes", "Bagoas", "Nabarzanes", "Bessus", "Spitamenes", "Oxyartes", "Atropates", "Hydarnes", "Megabyzus", "Artaphernes", "Pissuthnes", "Pharnaces", "Mithradates", "Rheomithres", "Omares", "Niphates", "Arbupales", "Cophen", "Asaphernes", "Tiribazus", "Struthas", "Orontes", "Maiosares", "Darius III", "Codomannus", "Achaemenes"],
  b: ['不死部隊', '大王', '太守', '将軍', '提督', '隻眼', '傷痕', '沈黙', '金鎖', '紫衣', '長髪', '髭面', '老将', '若者', '帰還者', '放浪者', '傭兵隊長', '先鋒', '殿軍', '旗手', '司令官', '総督', '徴税官', '宦官', '近衛', '槍手', '弓手', '騎兵隊長', '戦車隊長', '象使い', '船長', '航海者', '隊商長', '守備隊長', '新兵', '老兵', '反逆者', '亡命者', '人質', '使者'],
  bEn: ["Immortal", "Great King", "Satrap", "General", "Admiral", "One-Eyed", "Scarred", "Silent", "Gold-Chained", "Purple-Robed", "Long-Haired", "Bearded", "Veteran General", "Youth", "Returned", "Wanderer", "Mercenary Captain", "Vanguard", "Rearguard", "Standard-Bearer", "Commander", "Governor", "Tax Collector", "Eunuch", "Royal Guard", "Spearman", "Archer", "Cavalry Captain", "Chariot Captain", "Elephant Master", "Captain", "Seafarer", "Caravan Master", "Garrison Captain", "Recruit", "Veteran", "Rebel", "Exile", "Hostage", "Envoy"],
});

function look(team, role) {
  const L = baseHumanLook(0, 'spear');
  if (team === 0) { L.tunic = jit(0xb03024); L.armor = jit(0xb08a3e, 0.05); L.shield = jit(0xc09840); }
  else { L.tunic = jit(0x7a3a8a); L.armor = jit(0x9a8a6a, 0.05); L.shield = jit(0x8a5aa0); }
  L.helm = 2; L.helmCol = jit(0xc09a48);
  L.crest = (role === 'officer' || role === 'general') ? jit(0xd03028) : null;
  L.helmProfile = team === 0 && ['gr_phalanx', 'gr_spartan', 'officer', 'general', 'rider'].includes(role) ? 'corinthian' : 'bowl';
  L.sleeve = L.tunic; L.hips = L.tunic.map(v => v * 0.72);
  L.armorBase = L.armor; L.tunicBase = L.tunic;
  return L;
}
const TYPES_GR = {
  gr_phalanx: { kind: K_INF, name: L('ファランクス', "Phalanx"), weapon: W_PIKE, hp: 138, run: 4.4, march: 1.6, mass: 88, chargeDist: 20, disc: 0.8, radius: 0.34, phalanx: true },
  gr_spartan: { kind: K_INF, name: L('スパルタ精鋭', "Spartan Elites"), weapon: W_SPEAR, hp: 168, run: 5.2, march: 1.8, mass: 88, chargeDist: 44, disc: 0.92, radius: 0.34, phalanx: true, trait: 'brave' },
  gr_peltast: { kind: K_INF, name: L('ペルタスト', "Peltasts"), weapon: W_JAV, hp: 92, run: 6.2, march: 2.1, mass: 70, chargeDist: 30, disc: 0.5, radius: 0.32 },
  pe_immortal: { kind: K_INF, name: L('不死部隊', "Immortals"), weapon: W_BOW, hp: 132, run: 5.4, march: 1.9, mass: 78, chargeDist: 0, disc: 0.8, radius: 0.33 },
  pe_spear: { kind: K_INF, name: L('ペルシャ槍兵', "Persian Spearmen"), weapon: W_SPEAR, hp: 112, run: 5.6, march: 1.9, mass: 76, chargeDist: 48, disc: 0.5, radius: 0.33 },
  pe_cav: { kind: K_CAV, name: L('ペルシャ騎兵', "Persian Cavalry"), animal: 'horse', rider: W_SPEAR, hp: 190, riderHp: 108, max: 12.5, march: 3.5, accel: 4.2, turn: 2.1, radius: 0.62, ext: 0.62, mass: 600, chargeDist: 140, disc: 0.6 },
};
const SH_GR = { gr_phalanx: SH_ROUND, gr_spartan: SH_ROUND, gr_peltast: SH_SMALL, pe_immortal: SH_SMALL, pe_spear: SH_ROUND, pe_cav: SH_ROUND };
const ROSTER_GR = [
  ['gr_phalanx', 20, 9, -30, -50, L('ファランクス I', "Phalanx I"), { wing: L('中央', "Centre"), q: 0.75 }],
  ['gr_phalanx', 20, 9, 30, -50, L('ファランクス II', "Phalanx II"), { wing: L('中央', "Centre"), q: 0.75 }],
  ['gr_spartan', 14, 6, 78, -54, L('スパルタ精鋭', "Spartan Elites"), { wing: L('左翼', "Left wing"), q: 0.9 }],
  ['gr_peltast', 16, 4, -78, -46, L('ペルタスト', "Peltasts"), { wing: L('右翼', "Right wing"), q: 0.55 }],
  ['pe_immortal', 16, 4, 0, -64, L('不死部隊', "Immortals"), { wing: L('中央', "Centre"), q: 0.8 }],
  ['pe_cav', 8, 3, -120, -64, L('騎兵 右', "Cavalry Right"), { wing: L('右翼', "Right wing"), q: 0.6 }],
  ['pe_cav', 8, 3, 120, -64, L('騎兵 左', "Cavalry Left"), { wing: L('左翼', "Left wing"), q: 0.6 }],
];
function deployGreece(b, st, team) {
  if (st.id === 'canyon') {
    // Thermopylae: the Greek team seals the neck; the Persian team
    // comes on in depth, three reserves deep as successive waves
    if (team === 0) {
      b.armies[0].posture = 'defend';
      b.reg(0, 'gr_phalanx', 20, 10, 0, -2, L('ファランクス', "Phalanx"), { wing: L('中央', "Centre"), q: 0.8, fixed: true });
      b.reg(0, 'gr_spartan', 12, 5, 0, -14, L('スパルタ精鋭', "Spartan Elites"), { wing: L('中央', "Centre"), q: 0.92 });
      b.reg(0, 'gr_peltast', 14, 3, -26, -10, L('ペルタスト', "Peltasts"), { wing: L('右翼', "Right wing"), q: 0.55 });
      b.officer(0, L('中央', "Centre"), 0, -22, L('中央将', "Centre commander"));
      b.general(0, 0, -34, 4);
    } else {
      b.reg(1, 'pe_spear', 20, 8, -24, 60, L('槍兵隊 I', "Spearmen I"), { wing: L('中央', "Centre"), q: 0.5 });
      b.reg(1, 'pe_spear', 20, 8, 24, 60, L('槍兵隊 II', "Spearmen II"), { wing: L('中央', "Centre"), q: 0.5 });
      b.reg(1, 'pe_immortal', 18, 4, 0, 78, L('不死部隊', "Immortals"), { wing: L('中央', "Centre"), q: 0.8 });
      b.reg(1, 'pe_spear', 20, 8, 0, 110, L('第二波', "Second Wave"), { wing: L('予備', "Reserve"), role: 'reserve', q: 0.5 });
      b.reg(1, 'pe_immortal', 16, 4, -30, 128, L('第三波', "Third Wave"), { wing: L('予備', "Reserve"), role: 'reserve', q: 0.8 });
      b.reg(1, 'pe_spear', 20, 8, 30, 128, L('第四波', "Fourth Wave"), { wing: L('予備', "Reserve"), role: 'reserve', q: 0.5 });
      b.reg(1, 'pe_cav', 8, 3, -90, 90, L('騎兵', "Cavalry"), { wing: L('右翼', "Right wing"), q: 0.6 });
      b.officer(1, L('中央', "Centre"), 0, 92, L('中央将', "Centre commander"));
      b.general(1, 0, 142, 5);
    }
    return true;
  }
  if (st.kind === 'field') { fieldArmy(b, team, ROSTER_GR); return true; }
  return false;
}
deployGreece.handles = st => st.kind === 'field' || st.id === 'canyon';
export const greece = {
  id: 'greece', name: L('ギリシャ vs ペルシャ', "Greece vs Persia"),
  factions: [{ name: L('ギリシャ連合', "Greek Alliance"), names: 'greece0' }, { name: L('ペルシャ軍', "Persian Army"), names: 'persia0' }],
  types: TYPES_GR, weapons: {}, shields: SH_GR, look,
  scenario: deployGreece, arch: 'greece', reskin: {}, track: 'greece',
};
