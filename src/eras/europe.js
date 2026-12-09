// Europe, three era packs (restructured plan; Greece and Rome stay
// outside the EU numbering as the ancient prelude).
//   EU1 europe-early (8th–11th c.): the Viking pack folded in —
//     longship landings, shield-wall, berserkers, huscarls, and the
//     Norman proto-knight. Scenarios: landing raid (harbor), a
//     Hastings-style hill fight (hills).
//   EU2 europe-mid (12th–13th c.): the knight at his height — couched
//     lance charge, stone castles, siege towers, trebuchets.
//   EU3 europe-late (14th–15th c.): the Hundred Years War — longbows
//     behind stakes in the mud (marsh), handgonnes, Swiss pike
//     mercenaries, early cannon; the Ottoman Constantinople preset
//     pairs against this era.
import { W_SWORD, W_SPEAR, W_BOW, W_AXE, W_PIKE, W_XBOW, W_LANCE, W_HANDGUN, W_LONGBOW, W_CANNON, SH_SMALL, SH_ROUND, SH_NONE } from '../anim/human.js';
import { K_INF, K_CAV, K_ENG, P_ARROW, P_BULLET, registerNameSet } from '../sim/defs.js';
import { baseHumanLook } from '../sim/defs.js';
import { col } from '../render/segments.js';
import { rand } from '../util.js';
import { L } from '../i18n.js';
import { fieldArmy, siegeDefence, siegeAttack } from './deploy.js';

const jit = (hex, j = 0.05) => col(hex, j, rand);
registerNameSet('norse0', {
  bMode: 'epithet',
  a: ['ロロ', 'ハーラル', 'オラフ', 'エイリーク', 'スヴェン', 'クヌート', 'ラグナル', 'ビョルン', 'イヴァル', 'ハルフダン', 'シグルズ', 'エギル', 'レイフ', 'トルフィン', 'グンナル', 'スノッリ', 'ハーコン', 'オルム', 'トルケル', 'アスケル', 'フロキ', 'ウッボ', 'グズムンド', 'ヘルギ', 'オッタル', 'シグヴァト', 'トルモズ', 'ケットル', 'アウズン', 'バルドル', 'フレイル', 'イングヤルド', 'オーラヴ', 'マグヌス', 'ハラルド', 'エリク', 'スヴェイン', 'トルギルス', 'アルン', 'ヨーム'],
  aEn: ['Rollo', 'Harald', 'Olaf', 'Erik', 'Sweyn', 'Cnut', 'Ragnar', 'Bjorn', 'Ivar', 'Halfdan', 'Sigurd', 'Egil', 'Leif', 'Thorfinn', 'Gunnar', 'Snorri', 'Hakon', 'Orm', 'Thorkell', 'Askell', 'Floki', 'Ubba', 'Gudmund', 'Helgi', 'Ottar', 'Sigvat', 'Thormod', 'Ketil', 'Audun', 'Baldr', 'Freyr', 'Ingjald', 'Olav', 'Magnus', 'Haraldr', 'Eirik', 'Svein', 'Thorgils', 'Arne', 'Jom'],
  nick: [['血斧', null], ['隻眼', 'eyepatch'], ['赤毛', 'redhair'], ['禿頭', 'bald'], ['狂戦士', null], ['熊', null], ['狼', null], ['大男', null], ['早足', null], ['沈黙', null], ['傷痕', null], ['長髪', null], ['老師', null], ['若者', null], ['隻腕', null], ['雷', null]],
  nickEn: ['Bloodaxe', 'One-Eye', 'Redhair', 'Bald', 'Berserker', 'Bear', 'Wolf', 'Giant', 'Swiftfoot', 'Silent', 'Scarred', 'Longhair', 'Elder', 'Young', 'One-Hand', 'Thunder'],
  b: ['赤髭', '隻眼', '長身', '血斧', '鉄拳', '熊', '狼', '雷', '岩', '早足', '傷痕', '禿頭', '笑顔', '沈黙', '長髪', '髭面', '大男', '老兵', '新兵', '帰還者', '放浪者', '略奪者', '航海者', '探検者', '詩人', '鍛冶', '族長', '戦士長', '盾持ち', '旗手', '先鋒', '殿軍', '狂戦士', '隻腕', '金髪', '黒髪', '赤毛', '白髪', '童顔', '古老'],
  bEn: ['Redbeard', 'One-Eye', 'Tall', 'Bloodaxe', 'Ironfist', 'Bear', 'Wolf', 'Thunder', 'Rock', 'Swiftfoot', 'Scarred', 'Bald', 'Smiling', 'Silent', 'Longhair', 'Bearded', 'Giant', 'Veteran', 'Recruit', 'Returned', 'Wanderer', 'Raider', 'Seafarer', 'Explorer', 'Skald', 'Smith', 'Chieftain', 'Warlord', 'Shieldbearer', 'Standard-Bearer', 'Vanguard', 'Rearguard', 'Berserker', 'One-Hand', 'Fairhair', 'Blackhair', 'Redhair', 'Whitehair', 'Young', 'Elder'],
});
registerNameSet('europe0', {
  bMode: 'epithet',
  a: ['ロロ', 'ハーラル', 'オラフ', 'エイリーク', 'スヴェン', 'クヌート', 'ウィリアム', 'ロベール', 'リチャード', 'ヘンリー', 'ゴドフロワ', 'ボードゥアン', 'タンクレード', 'レイモン', 'ユーグ', 'ジャン', 'ピエール', 'ギヨーム', 'アンリ', 'シャルル', 'ルイ', 'フィリップ', 'エドワード', 'ジョン', 'トマス', 'ロバート', 'ウォルター', 'ラルフ', 'ヒュー', 'ジェフリー', 'サイモン', 'アダム', 'ギルバート', 'ロジャー', 'ゴドフロワ2世', 'ボードゥアン2世', 'フルク', 'アモーリー', 'コンラッド', 'ギー', 'オード'],
  aEn: ['Rollo', 'Harald', 'Olaf', 'Erik', 'Sweyn', 'Cnut', 'William', 'Robert', 'Richard', 'Henry', 'Godfrey', 'Baldwin', 'Tancred', 'Raymond', 'Hugh', 'Jean', 'Pierre', 'Guillaume', 'Henri', 'Charles', 'Louis', 'Philip', 'Edward', 'John', 'Thomas', 'Rob', 'Walter', 'Ralph', 'Huw', 'Geoffrey', 'Simon', 'Adam', 'Gilbert', 'Roger', 'Godfrey II', 'Baldwin II', 'Fulk', 'Amalric', 'Conrad', 'Guy', 'Odo'],
  nick: [['隻眼', 'eyepatch'], ['赤毛', 'redhair'], ['禿頭', 'bald'], ['獅子心', null], ['鉄拳', null], ['熊', null], ['狐', null], ['雷', null], ['岩', null], ['早足', null], ['沈黙', null], ['笑顔', null], ['大男', null], ['小男', null], ['傷痕', null], ['老師', null]],
  nickEn: ['One-Eye', 'Redhair', 'Bald', 'Lionheart', 'Ironfist', 'Bear', 'Fox', 'Thunder', 'Rock', 'Swiftfoot', 'Silent', 'Smiling', 'Giant', 'Short', 'Scarred', 'Elder'],
  b: ['氏族長', '戦団長', '古老', '赤髭', '隻眼', '長身', '沈黙', '鉄拳', '熊', '狐', '雷', '岩', '早足', '傷痕', '禿頭', '笑顔', '若様', '老師', '征服者', '無慈悲', '敬虔', '大胆', '穏和', '神経質', '灰色', '金髪', '黒髪', '赤毛', '白髪', '長髪', '短髪', '髭面', '童顔', '老兵', '新兵', '帰還者', '放浪者', '傭兵', '巡礼者', '修道士'],
  bEn: ['Chieftain', 'Warlord', 'Elder', 'Redbeard', 'One-Eye', 'Tall', 'Silent', 'Ironfist', 'Bear', 'Fox', 'Thunder', 'Rock', 'Swiftfoot', 'Scarred', 'Bald', 'Smiling', 'Young', 'Master', 'Conqueror', 'Merciless', 'Pious', 'Bold', 'Gentle', 'Restless', 'Grey', 'Fair', 'Dark', 'Red', 'White', 'Longhair', 'Shorn', 'Bearded', 'Boyish', 'Veteran', 'Recruit', 'Returned', 'Wanderer', 'Mercenary', 'Pilgrim', 'Monk'],
});
registerNameSet('europe1', {
  bMode: 'epithet',
  a: ['アーサー', 'ランスロット', 'ガウェイン', 'パーシヴァル', 'ガラハッド', 'トリスタン', 'ベディヴィア', 'ケイ', 'モルドレッド', 'ローラン', 'オリヴィエ', 'シャルルマーニュ', 'オジエ', 'ルノー', 'ジークフリート', 'ハーゲン', 'グンテル', 'ブリュンヒルト', 'クリームヒルト', 'ディートリヒ', 'ヒルデブラント', 'ベーオウルフ', 'ウィグラム', 'ヘンゲスト', 'ホルサ', 'アルフレッド', 'エゼルレッド', 'エドマンド', 'クヌート', 'ハーラル', 'エドリック', 'ゴドウィン', 'レオフリック', 'モルカー', 'エドウィン', 'トゥルキル', 'ウルフケテル', 'ビヨルン', 'アスケル', 'トルフィン'],
  aEn: ['Arthur', 'Lancelot', 'Gawain', 'Percival', 'Galahad', 'Tristan', 'Bedivere', 'Kay', 'Mordred', 'Roland', 'Oliver', 'Charlemagne', 'Ogier', 'Renaud', 'Siegfried', 'Hagen', 'Gunther', 'Brunhild', 'Kriemhild', 'Dietrich', 'Hildebrand', 'Beowulf', 'Wiglaf', 'Hengist', 'Horsa', 'Alfred', 'Aethelred', 'Edmund', 'Cnut', 'Harald', 'Eadric', 'Godwin', 'Leofric', 'Morcar', 'Edwin', 'Thorkell', 'Ulfcytel', 'Bjorn', 'Askell', 'Thorfinn'],
  nick: [['隻眼', 'eyepatch'], ['赤毛', 'redhair'], ['禿頭', 'bald'], ['獅子心', null], ['鉄拳', null], ['熊', null], ['狐', null], ['雷', null], ['岩', null], ['早足', null], ['沈黙', null], ['笑顔', null], ['大男', null], ['小男', null], ['傷痕', null], ['老師', null]],
  nickEn: ['One-Eye', 'Redhair', 'Bald', 'Lionheart', 'Ironfist', 'Bear', 'Fox', 'Thunder', 'Rock', 'Swiftfoot', 'Silent', 'Smiling', 'Giant', 'Short', 'Scarred', 'Elder'],
  b: ['円卓騎士', '聖騎士', '竜騎士', '円卓', '聖杯', '竜殺し', '獅子心', '征服者', '敬虔者', '大胆者', '無慈悲者', '正義者', '賢者', '愚者', '放浪者', '帰還者', '殉教者', '異端者', '巡礼者', '十字軍', '傭兵隊長', '弓兵隊長', '騎士団長', '修道騎士', '聖堂騎士', '病院騎士', '旗手', '盾持ち', '従者', '馬丁', '鍛冶', '司祭', '修道士', '隠者', '予言者', '詩人', '吟遊詩人', '商人', '農夫', '猟師'],
  bEn: ['Round Table', 'Paladin', 'Dragon Knight', 'Table-Knight', 'Grail', 'Dragonslayer', 'Lionheart', 'Conqueror', 'Pious', 'Bold', 'Merciless', 'Just', 'Wise', 'Foolish', 'Wanderer', 'Returned', 'Martyr', 'Heretic', 'Pilgrim', 'Crusader', 'Mercenary Captain', 'Archer Captain', 'Grand Master', 'Knight-Monk', 'Templar', 'Hospitaller', 'Standard-Bearer', 'Shieldbearer', 'Squire', 'Groom', 'Smith', 'Priest', 'Monk', 'Hermit', 'Prophet', 'Poet', 'Minstrel', 'Merchant', 'Peasant', 'Hunter'],
});

function look(team, role, period = 'early') {
  const L = baseHumanLook(0, 'spear');
  if (team === 0) { L.tunic = jit(0x5a2e2e); L.armor = jit(0x7a7d84, 0.04); L.shield = jit(0x8a2a20); }
  else { L.tunic = jit(0x2e4a6a); L.armor = jit(0x8a8d94, 0.04); L.shield = jit(0x2a4a8a); }
  L.helm = 1; L.helmCol = jit(0x8f9098); L.crest = null;
  if (role && (role.includes('knight') || role.includes('huscarl') || role === 'officer' || role === 'general')) { L.crest = jit(team === 0 ? 0xd8b040 : 0xe8e0d0); }
  if (role && role.includes('berserk')) { L.helm = 0; L.hair = 2; }
  const heavy = role === 'rider' || role === 'officer' || role === 'general' || role?.includes('knight') || role === 'eu_heavyinf';
  L.helmProfile = period === 'early' ? 'nasal' : heavy ? 'great' : 'kettle';
  L.sleeve = L.tunic; L.hips = L.tunic.map(v => v * 0.72);
  L.armorBase = L.armor; L.tunicBase = L.tunic;
  return L;
}
const SH_EU = { eu_shieldwall: SH_ROUND, eu_huscarl: SH_ROUND, eu_berserk: SH_ROUND, eu_knight_inf: SH_SMALL };

// ------------------------------------------------------------ EU1 early (Vikings folded in)
const TYPES_EU1 = {
  eu_shieldwall: { kind: K_INF, name: L('盾の壁歩兵', 'Shieldwall infantry'), weapon: W_AXE, hp: 140, run: 5.6, march: 1.9, mass: 84, chargeDist: 48, disc: 0.65, radius: 0.34 },
  eu_berserk: { kind: K_INF, name: L('狂戦士', 'Berserker'), weapon: W_AXE, hp: 150, run: 6.4, march: 2.1, mass: 86, chargeDist: 70, disc: 0.5, radius: 0.34, trait: 'berserk' },
  eu_huscarl: { kind: K_INF, name: L('フスカール', 'Huscarl'), weapon: W_AXE, hp: 165, run: 5.4, march: 1.8, mass: 92, chargeDist: 46, disc: 0.8, radius: 0.34 },
  eu_bow_e: { kind: K_INF, name: L('弓兵', 'Archer'), weapon: W_BOW, hp: 85, run: 5.5, march: 1.9, mass: 70, chargeDist: 0, disc: 0.45, radius: 0.32 },
  eu_norman: { kind: K_CAV, name: L('ノルマン重騎兵', 'Norman heavy cavalry'), animal: 'horse', rider: W_SPEAR, barding: true, hp: 300, riderHp: 155, max: 11, march: 3.2, accel: 3.4, turn: 1.7, radius: 0.64, ext: 0.63, mass: 760, chargeDist: 125, disc: 0.75 },
  eu_cav_e: { kind: K_CAV, name: L('騎兵', 'Cavalry'), animal: 'horse', rider: W_SPEAR, hp: 185, riderHp: 112, max: 12.5, march: 3.5, accel: 4.2, turn: 2.0, radius: 0.62, ext: 0.62, mass: 600, chargeDist: 140, disc: 0.6 },
};
const ROSTER_EU1 = [
  ['eu_shieldwall', 18, 9, -30, -48, L('盾の壁 I', 'Shieldwall I'), { wing: L('中央', 'Centre'), q: 0.6 }],
  ['eu_shieldwall', 18, 9, 30, -48, L('盾の壁 II', 'Shieldwall II'), { wing: L('中央', 'Centre'), q: 0.6 }],
  ['eu_berserk', 10, 3, 0, -36, L('狂戦士', 'Berserkers'), { wing: L('中央', 'Centre'), q: 0.7 }],
  ['eu_huscarl', 14, 6, -70, -56, L('フスカール 右', 'Huscarls right'), { wing: L('右翼', 'Right wing'), q: 0.8 }],
  ['eu_huscarl', 14, 6, 70, -56, L('フスカール 左', 'Huscarls left'), { wing: L('左翼', 'Left wing'), q: 0.8 }],
  ['eu_bow_e', 16, 3, 0, -62, L('弓兵隊', 'Archers'), { wing: L('中央', 'Centre'), q: 0.5 }],
  ['eu_norman', 8, 3, -112, -60, L('ノルマン騎兵 右', 'Norman cavalry right'), { wing: L('右翼', 'Right wing'), q: 0.75 }],
  ['eu_norman', 8, 3, 112, -60, L('ノルマン騎兵 左', 'Norman cavalry left'), { wing: L('左翼', 'Left wing'), q: 0.75 }],
  ['eu_cav_e', 8, 3, 140, -76, L('騎兵', 'Cavalry'), { wing: L('左翼', 'Left wing'), q: 0.6 }],
  ['dog', 8, 2, -84, -70, L('軍用犬', 'War dogs'), { wing: L('右翼', 'Right wing'), q: 0.6 }],
];
function deployEU1(b, st, team) {
  if (st.kind === 'field') { fieldArmy(b, team, ROSTER_EU1); return true; }
  if (st.kind === 'harbor') {
    // landing raid: team 0 comes ashore on the beaches, team 1 holds the town
    const H = st.harbor;
    if (team === 0) {
      b.reg(0, 'eu_shieldwall', 16, 6, -H.Bw - 30, H.shore + 6, L('上陸隊 I', 'Landing party I'), { wing: L('右翼', 'Right wing'), q: 0.6 });
      b.reg(0, 'eu_shieldwall', 16, 6, H.Bw + 30, H.shore + 6, L('上陸隊 II', 'Landing party II'), { wing: L('左翼', 'Left wing'), q: 0.6 });
      b.reg(0, 'eu_berserk', 10, 3, 0, H.shore + 16, L('狂戦士', 'Berserkers'), { wing: L('中央', 'Centre'), q: 0.7 });
      b.reg(0, 'eu_bow_e', 14, 3, -40, H.shore + 22, L('弓兵隊', 'Archers'), { wing: L('中央', 'Centre'), q: 0.5 });
      b.reg(0, 'eu_huscarl', 12, 4, 40, H.shore + 20, L('フスカール', 'Huscarls'), { wing: L('中央', 'Centre'), q: 0.8 });
      b.officer(0, L('中央', 'Centre'), 0, H.shore + 30, L('中央将', 'Centre commander'));
      b.general(0, 0, H.shore + 42, 6);
    } else {
      b.reg(1, 'eu_shieldwall', 16, 6, -50, H.townZ0 + 10, L('守備隊 I', 'Garrison I'), { wing: L('中央', 'Centre'), q: 0.55 });
      b.reg(1, 'eu_huscarl', 12, 5, 50, H.townZ0 + 10, L('守備隊 II', 'Garrison II'), { wing: L('中央', 'Centre'), q: 0.75 });
      b.reg(1, 'eu_bow_e', 16, 3, 0, H.townZ0 + 22, L('弓兵隊', 'Archers'), { wing: L('中央', 'Centre'), q: 0.5 });
      b.reg(1, 'eu_norman', 7, 3, 120, H.townZ0 + 26, L('騎兵', 'Cavalry'), { wing: L('右翼', 'Right wing'), q: 0.7 });
      b.officer(1, L('中央', 'Centre'), 0, H.townZ0 + 30, L('中央将', 'Centre commander'));
      b.general(1, 0, H.townZ0 + 44, 5);
    }
    return true;
  }
  return false;
}
deployEU1.handles = st => st.kind === 'field' || st.kind === 'harbor';
export const europeEarly = {
  id: 'europe-early', name: L('欧州・中世前期', 'Early Medieval Europe'),
  factions: [{ name: L('ノース人', 'Norsemen'), names: 'norse0' }, { name: L('フランク軍', 'Franks'), names: 'europe1' }],
  types: TYPES_EU1, weapons: {}, shields: SH_EU, look,
  scenario: deployEU1, arch: 'eu1', reskin: { harbor: 'longship' }, track: 'europe-early',
};

// ------------------------------------------------------------ EU2 mid (knights)
const TYPES_EU2 = {
  ...TYPES_EU1,
  eu_knight: { kind: K_CAV, name: L('騎士', 'Knight'), animal: 'horse', rider: W_LANCE, barding: true, hp: 340, riderHp: 175, max: 11.5, march: 3.2, accel: 3.6, turn: 1.8, radius: 0.65, ext: 0.64, mass: 820, chargeDist: 150, disc: 0.85 },
  eu_squire: { kind: K_CAV, name: L('従騎士', 'Squire'), animal: 'horse', rider: W_SPEAR, hp: 200, riderHp: 120, max: 12.5, march: 3.5, accel: 4.2, turn: 2.1, radius: 0.62, ext: 0.62, mass: 610, chargeDist: 140, disc: 0.6 },
  eu_heavyinf: { kind: K_INF, name: L('重装歩兵', 'Men-at-arms'), weapon: W_SWORD, hp: 160, run: 5.0, march: 1.7, mass: 92, chargeDist: 40, disc: 0.75, radius: 0.34 },
  eu_xbow_e: { kind: K_INF, name: L('弩兵', 'Crossbowman'), weapon: W_XBOW, hp: 95, run: 5.2, march: 1.8, mass: 75, chargeDist: 0, disc: 0.5, radius: 0.32 },
  eu_trebuchet: { kind: K_ENG, name: L('トレビュシェット', 'Trebuchet'), sub: 'onager', hp: 750, max: 0.6, march: 0.6, accel: 0.5, turn: 0.5, radius: 1.6, ext: 1.2, mass: 3400, crew: 5, range: 330, disc: 1 },
  eu_siegetower: { kind: K_ENG, name: L('攻城塔', 'Siege tower'), sub: 'ram', hp: 2600, max: 1.0, march: 1.0, accel: 0.6, turn: 0.4, radius: 1.5, ext: 2.4, mass: 6000, crew: 8, disc: 1 },
};
const WEAPONS_EU2 = {
  [W_LANCE]: { name: L('ランス', 'Lance'), reach: 2.6, dmg: [26, 48], atk: [1.0, 1.25], knock: 0.06, antiCav: 0.3, cap: 3, lance: true },
};
const ROSTER_EU2 = [
  ['eu_knight', 8, 3, -60, -52, L('騎士団 右', 'Knights right'), { wing: L('右翼', 'Right wing'), q: 0.85 }],
  ['eu_knight', 8, 3, 60, -52, L('騎士団 左', 'Knights left'), { wing: L('左翼', 'Left wing'), q: 0.85 }],
  ['eu_knight', 8, 3, 0, -64, L('騎士団 中央', 'Knights centre'), { wing: L('中央', 'Centre'), q: 0.9 }],
  ['eu_heavyinf', 18, 9, -28, -46, L('重装歩兵 I', 'Men-at-arms I'), { wing: L('中央', 'Centre'), q: 0.7 }],
  ['eu_heavyinf', 18, 9, 28, -46, L('重装歩兵 II', 'Men-at-arms II'), { wing: L('中央', 'Centre'), q: 0.7 }],
  ['eu_xbow_e', 18, 3, 0, -58, L('弩兵隊', 'Crossbowmen'), { wing: L('中央', 'Centre'), q: 0.55 }],
  ['eu_squire', 8, 3, -118, -66, L('従騎士 右', 'Squires right'), { wing: L('右翼', 'Right wing'), q: 0.6 }],
  ['eu_squire', 8, 3, 118, -66, L('従騎士 左', 'Squires left'), { wing: L('左翼', 'Left wing'), q: 0.6 }],
  ['eu_shieldwall', 14, 6, 0, -80, L('盾の壁', 'Shieldwall'), { wing: L('予備', 'Reserve'), role: 'reserve', q: 0.6 }],
];
function deployEU2(b, st, team) {
  if (st.kind === 'field') { fieldArmy(b, team, ROSTER_EU2); return true; }
  if (st.kind === 'siege') {
    const C = st.city;
    if (team === 1) {
      b.armies[1].posture = 'defend';
      siegeDefence(b, team, C,
        [['eu_xbow_e', 18, -60, L('城壁弩兵 西', 'Wall crossbowmen west')], ['eu_xbow_e', 18, 60, L('城壁弩兵 東', 'Wall crossbowmen east')], ['eu_heavyinf', 16, 0, L('城壁守備隊', 'Wall garrison')]],
        [['eu_knight', 6, 3, -10, 18, L('城内騎士', 'Garrison knights'), { q: 0.85 }], ['eu_heavyinf', 14, 5, 16, 42, L('二の丸歩兵', 'Middle ward infantry'), { q: 0.7 }]],
        { wall2: [['eu_xbow_e', 14, -30, L('内壁弩兵 西', 'Inner wall crossbowmen west')], ['eu_xbow_e', 14, 44, L('内壁弩兵 東', 'Inner wall crossbowmen east')]],
          bailey: [['eu_heavyinf', 12, 4, 0, st.rings[1].zS + 16, L('内庭歩兵', 'Bailey infantry'), { q: 0.7 }]],
          citadelWall: [['eu_xbow_e', 12, 0, L('本丸弩兵', 'Citadel crossbowmen')]],
          citadel: [['eu_knight', 5, 2, 22, st.rings[2].zS + 14, L('近衛騎士', 'Household knights'), { q: 0.9 }]] });
      st.reskin = 'castle-eu';
      st.structs.push({ type: 'keep', x0: C.keepRect.x0, z0: C.keepRect.z0, x1: C.keepRect.x1, z1: C.keepRect.z1, h: 15 });
    } else {
      b.armies[0].posture = 'assault';
      siegeAttack(b, team, [
        ['eu_siegetower', 1, 1, -30, -6, L('攻城塔 I', 'Siege tower I'), { fixed: true }], ['eu_siegetower', 1, 1, 30, -6, L('攻城塔 II', 'Siege tower II'), { fixed: true }],
        ['eu_heavyinf', 16, 6, -44, -16, L('重装歩兵 I', 'Men-at-arms I'), { q: 0.7 }], ['eu_heavyinf', 16, 6, 44, -16, L('重装歩兵 II', 'Men-at-arms II'), { q: 0.7 }],
        ['eu_xbow_e', 18, 3, 0, -8, L('弩兵隊', 'Crossbowmen'), { q: 0.55 }],
        ['engineer', 10, 2, -60, -30, L('工兵隊 I', 'Engineers I'), { q: 0.6 }], ['engineer', 10, 2, 60, -30, L('工兵隊 II', 'Engineers II'), { q: 0.6 }],
        ['eu_trebuchet', 2, 1, 0, -64, L('トレビュシェット', 'Trebuchets'), { fixed: true }],
        ['eu_knight', 7, 3, -120, -48, L('騎士団', 'Knights'), { role: 'reserve', q: 0.85 }],
      ]);
    }
    return true;
  }
  return false;
}
deployEU2.handles = st => st.kind === 'field' || (st.kind === 'siege' && !!st.rings); // castle deploy needs the concentric rings (not wallpass)
export const europeMid = {
  id: 'europe-mid', name: L('欧州・中世盛期', 'High Medieval Europe'),
  factions: [{ name: L('フランス軍', 'French'), names: 'europe0' }, { name: L('帝国軍', 'Imperial Army'), names: 'europe1' }],
  types: TYPES_EU2, weapons: WEAPONS_EU2, shields: SH_EU, look: (team, role) => look(team, role, 'mid'),
  scenario: deployEU2, arch: 'eu2', reskin: { siege: 'castle-eu' }, track: 'europe-mid',
};

// ------------------------------------------------------------ EU3 late (Hundred Years War)
const TYPES_EU3 = {
  ...TYPES_EU2,
  eu_longbow: { kind: K_INF, name: L('ロングボウ兵', 'Longbowman'), weapon: W_LONGBOW, hp: 85, run: 5.6, march: 1.9, mass: 70, chargeDist: 0, disc: 0.55, radius: 0.32 },
  eu_handgonne: { kind: K_INF, name: L('手銃兵', 'Handgonner'), weapon: W_HANDGUN, hp: 88, run: 5.2, march: 1.8, mass: 73, chargeDist: 0, disc: 0.5, radius: 0.32 },
  eu_swiss: { kind: K_INF, name: L('スイス槍兵', 'Swiss pikeman'), weapon: W_PIKE, hp: 140, run: 4.6, march: 1.7, mass: 86, chargeDist: 26, disc: 0.8, radius: 0.34 },
  eu_cannon_e: { kind: K_INF, name: L('大砲隊', 'Cannon crew'), weapon: W_CANNON, hp: 95, run: 4.4, march: 1.5, mass: 84, chargeDist: 0, disc: 0.6, radius: 0.32 },
};
const WEAPONS_EU3 = {
  [W_LONGBOW]: { name: L('ロングボウ', 'Longbow'), reach: 0.8, dmg: [14, 30], atk: [0.75, 0.95], knock: 0.02, cap: 2, ranged: { proj: P_ARROW, range: 215, dur: 1.5 } },
  [W_HANDGUN]: { name: L('手銃', 'Handgonne'), reach: 0.7, dmg: [8, 16], atk: [1.0, 1.2], knock: 0.02, cap: 2, gun: true, ranged: { proj: P_BULLET, range: 62, dur: 1.0, reload: 9 } },
  [W_CANNON]: { name: L('大砲', 'Cannon'), reach: 0.8, dmg: [8, 16], atk: [1.0, 1.2], knock: 0.02, cap: 2, gun: true, ranged: { proj: P_BULLET, range: 150, dur: 1.8, reload: 16 } },
};
const ROSTER_EU3 = [
  ['eu_longbow', 20, 5, -34, -44, L('ロングボウ I', 'Longbowmen I'), { wing: L('右翼', 'Right wing'), q: 0.55 }],
  ['eu_longbow', 20, 5, 34, -44, L('ロングボウ II', 'Longbowmen II'), { wing: L('左翼', 'Left wing'), q: 0.55 }],
  ['eu_swiss', 18, 10, 0, -52, L('スイス槍兵', 'Swiss pikemen'), { wing: L('中央', 'Centre'), q: 0.8 }],
  ['eu_heavyinf', 14, 6, -66, -54, L('重装歩兵', 'Men-at-arms'), { wing: L('右翼', 'Right wing'), q: 0.7 }],
  ['eu_handgonne', 12, 3, 62, -50, L('手銃隊', 'Handgonners'), { wing: L('左翼', 'Left wing'), q: 0.5 }],
  ['eu_knight', 8, 3, -112, -62, L('騎士団 右', 'Knights right'), { wing: L('右翼', 'Right wing'), q: 0.85 }],
  ['eu_knight', 8, 3, 112, -62, L('騎士団 左', 'Knights left'), { wing: L('左翼', 'Left wing'), q: 0.85 }],
  ['eu_cannon_e', 8, 2, 0, -84, L('大砲隊', 'Cannons'), { wing: L('予備', 'Reserve'), role: 'reserve', q: 0.6 }],
  ['eu_xbow_e', 16, 3, 0, -70, L('弩兵隊', 'Crossbowmen'), { wing: L('中央', 'Centre'), q: 0.55 }],
];
function deployEU3(b, st, team) {
  if (st.kind === 'field') { fieldArmy(b, team, ROSTER_EU3); return true; }
  if (st.id === 'marsh') {
    // the mud-archery fight: the defender's longbows sit behind the
    // wet ground; the attacker's knights must cross it
    if (team === 1) {
      b.armies[1].posture = 'defend';
      b.reg(1, 'eu_longbow', 20, 4, -40, 44, L('ロングボウ I', 'Longbowmen I'), { wing: L('中央', 'Centre'), q: 0.6, fixed: true });
      b.reg(1, 'eu_longbow', 20, 4, 40, 44, L('ロングボウ II', 'Longbowmen II'), { wing: L('中央', 'Centre'), q: 0.6, fixed: true });
      b.reg(1, 'eu_swiss', 16, 7, 0, 56, L('スイス槍兵', 'Swiss pikemen'), { wing: L('中央', 'Centre'), q: 0.8 });
      b.reg(1, 'eu_handgonne', 12, 3, -76, 48, L('手銃隊', 'Handgonners'), { wing: L('右翼', 'Right wing'), q: 0.5 });
      b.officer(1, L('中央', 'Centre'), 0, 64, L('中央将', 'Centre commander'));
      b.general(1, 0, 78, 5);
    } else {
      b.reg(0, 'eu_knight', 9, 3, -70, -52, L('騎士団 右', 'Knights right'), { wing: L('右翼', 'Right wing'), q: 0.85 });
      b.reg(0, 'eu_knight', 9, 3, 70, -52, L('騎士団 左', 'Knights left'), { wing: L('左翼', 'Left wing'), q: 0.85 });
      b.reg(0, 'eu_heavyinf', 16, 6, 0, -58, L('重装歩兵', 'Men-at-arms'), { wing: L('中央', 'Centre'), q: 0.7 });
      b.reg(0, 'eu_xbow_e', 16, 3, 0, -72, L('弩兵隊', 'Crossbowmen'), { wing: L('中央', 'Centre'), q: 0.55 });
      b.reg(0, 'eu_squire', 8, 3, -130, -66, L('従騎士', 'Squires'), { wing: L('右翼', 'Right wing'), q: 0.6 });
      b.officer(0, L('中央', 'Centre'), 0, -80, L('中央将', 'Centre commander'));
      b.general(0, 0, -92, 6);
    }
    return true;
  }
  return false;
}
deployEU3.handles = st => st.kind === 'field' || st.id === 'marsh';
export const europeLate = {
  id: 'europe-late', name: L('欧州・中世後期', 'Late Medieval Europe'),
  factions: [{ name: L('イングランド軍', 'English'), names: 'europe0' }, { name: L('フランス軍', 'French'), names: 'europe1' }],
  types: TYPES_EU3, weapons: WEAPONS_EU3, shields: SH_EU, look: (team, role) => look(team, role, 'late'),
  advancedArms: true,
  scenario: deployEU3, arch: 'eu3', reskin: {}, track: 'europe-late',
};
