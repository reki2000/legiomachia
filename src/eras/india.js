// Phase 12: India. An elephant-centric pack: ten war elephants a
// side with their temperaments (phase 1) driving the panic chains,
// chariots, Rajput swordsmen, spearmen and massed bows. The monsoon
// is a stage hook: mid-battle the rains arrive — missile accuracy
// and movement sag (env factors) as the ground turns. A rising-stream
// flood at true monsoon scale is out of scope for the hook; the rain
// factors are the documented approximation.
import { W_SPEAR, W_SWORD, W_BOW, SH_ROUND, SH_NONE } from '../anim/human.js';
import { K_INF, registerNameSet } from '../sim/defs.js';
import { L } from '../i18n.js';
import { fieldArmy } from './deploy.js';
import { eraLook } from './look.js';
import { WING } from '../scenario/scenario-builder.js';

registerNameSet('india0', {
  nick: [['隻眼', 'eyepatch'], ['赤毛', 'redhair'], ['禿頭', 'bald'], ['鉄拳', null], ['沈黙', null], ['笑顔', null], ['傷痕', null], ['早足', null], ['長髪', null], ['髭面', null], ['大男', null], ['老師', null], ['若者', null], ['象使い', null], ['戦象乗り', null], ['神射手', null]],
  nickEn: ['One-Eye', 'Redhair', 'Bald', 'Ironfist', 'Silent', 'Smiling', 'Scarred', 'Swiftfoot', 'Longhair', 'Bearded', 'Giant', 'Elder', 'Young', 'Mahout', 'Elephant-Rider', 'Deadeye'],
  a: ['アショーカ', 'チャンドラグプタ', 'ビンドゥサーラ', 'サムドラグプタ', 'チャンドラグプタ2世', 'ハルシャ', 'スカンダグプタ', 'クマーラグプタ', 'ミヒラクラ', 'ヤショーダルマン', 'プリトヴィーラージ', 'ジャイチャンド', 'アラウッディーン', 'ムハンマド', 'バーブル', 'フマーユーン', 'アクバル', 'ジャハーンギール', 'シャー・ジャハーン', 'アウラングゼーブ', 'シヴァージー', 'サンバージー', 'ラージプート', 'ラーナー', 'マハーラーナー', 'プラタープ', 'ドゥルガーダース', 'ジャスワント', 'アマル', 'ウダイ', 'クンバ', 'サンガ', 'ハンミーラ', 'ラタン', 'パドミニ', 'チャンド', 'ビール', 'アルジュン', 'ビーマ'],
  aEn: ['Ashoka', 'Chandragupta', 'Bindusara', 'Samudragupta', 'Chandragupta II', 'Harsha', 'Skandagupta', 'Kumaragupta', 'Mihirakula', 'Yashodharman', 'Prithviraj', 'Jaichand', 'Alauddin', 'Muhammad', 'Babur', 'Humayun', 'Akbar', 'Jahangir', 'Shah Jahan', 'Aurangzeb', 'Shivaji', 'Sambhaji', 'Rajput', 'Rana', 'Maharana', 'Pratap', 'Durgadas', 'Jaswant', 'Amar', 'Udai', 'Kumbha', 'Sanga', 'Hammira', 'Ratan', 'Padmini', 'Chand', 'Bir', 'Arjun', 'Bhima'],
  b: ['チャウハン', 'ラートール', 'シソーディア', 'カチワーハ', 'パーンディヤ', 'チョーラ', 'チャールキヤ', 'グプタ', 'マウリヤ', 'ラージプート', 'マラーター', 'シク', 'プラティーハラ', 'パーラ', 'セーナ', 'カダンバ', 'ホイサラ', 'カカティーヤ', 'ヴィジャヤナガラ', 'ムガル', 'ローディー', 'スール', 'サータヴァーハナ', 'パッラヴァ', 'ガーンガ', 'ソーランキ', 'パルマーラ', 'チャンデーラ', 'カールチュリ', 'トーマラ', 'ミーナー', 'グヒラ', 'ジャート', 'アヒール', 'カーヤスタ', 'ラーシュトラクータ', 'ヤーダヴァ', 'カールヤ', 'ボースラ', 'シンディア'],
  bEn: ['Chauhan', 'Rathore', 'Sisodia', 'Kachwaha', 'Pandya', 'Chola', 'Chalukya', 'Gupta', 'Maurya', 'Rajput', 'Maratha', 'Sikh', 'Pratihara', 'Pala', 'Sena', 'Kadamba', 'Hoysala', 'Kakatiya', 'Vijayanagara', 'Mughal', 'Lodi', 'Sur', 'Satavahana', 'Pallava', 'Ganga', 'Solanki', 'Paramara', 'Chandela', 'Kalachuri', 'Tomara', 'Meena', 'Guhila', 'Jat', 'Ahir', 'Kayastha', 'Rashtrakuta', 'Yadava', 'Kalya', 'Bhonsle', 'Scindia'],
});

function look(team, role) {
  return eraLook(team, role, [[0xd8a030, 0x9a7a4a, 0xb05020], [0x30a0a8, 0x8a8a92, 0x2868a0]], { helm: 3, helmCol: 0xd8b040, crest: 0xe8e0d0, hips: 0.74 });
}
const TYPES_IN = {
  in_rajput: { kind: K_INF, name: L('ラジプート歩兵', 'Rajput swordsman'), weapon: W_SWORD, hp: 148, run: 5.6, march: 1.9, mass: 82, chargeDist: 54, disc: 0.72, radius: 0.34 },
  in_spear: { kind: K_INF, name: L('インド槍兵', 'Indian spearman'), weapon: W_SPEAR, hp: 118, run: 5.4, march: 1.9, mass: 78, chargeDist: 50, disc: 0.55, radius: 0.33 },
  in_bow: { kind: K_INF, name: L('インド弓兵', 'Indian archer'), weapon: W_BOW, hp: 90, run: 5.5, march: 1.9, mass: 70, chargeDist: 0, disc: 0.5, radius: 0.32 },
};
const SH_IN = { in_rajput: SH_ROUND, in_spear: SH_ROUND, in_bow: SH_NONE };
const ROSTER_IN = [
  ['ele', 4, 1, -60, -48, L('戦象隊 右', 'War elephants right'), { wing: WING.R, q: 0.7 }],
  ['ele', 4, 1, 60, -48, L('戦象隊 左', 'War elephants left'), { wing: WING.L, q: 0.7 }],
  ['ele', 2, 1, 0, -40, L('戦象隊 中央', 'War elephants centre'), { wing: WING.C, q: 0.75 }],
  ['chr', 3, 1, -100, -58, L('戦車隊', 'Chariots'), { wing: WING.R, q: 0.65 }],
  ['in_rajput', 16, 7, -28, -58, L('ラジプート I', 'Rajputs I'), { wing: WING.C, q: 0.72 }],
  ['in_rajput', 16, 7, 28, -58, L('ラジプート II', 'Rajputs II'), { wing: WING.C, q: 0.72 }],
  ['in_spear', 18, 7, 0, -68, L('槍兵隊', 'Spearmen'), { wing: WING.C, q: 0.55 }],
  ['in_bow', 20, 4, 0, -52, L('弓兵隊', 'Archers'), { wing: WING.C, q: 0.5 }],
  ['cata', 6, 2, -130, -66, L('騎兵 右', 'Cavalry right'), { wing: WING.R, q: 0.7 }],
  ['cata', 6, 2, 130, -66, L('騎兵 左', 'Cavalry left'), { wing: WING.L, q: 0.7 }],
];
function deployIndia(b, st, team) {
  if (st.kind === 'field') { fieldArmy(b, team, ROSTER_IN); return true; }
  return false;
}
deployIndia.handles = st => st.kind === 'field';

// the monsoon breaks mid-battle
function monsoon(b, st) {
  const w = b.w;
  if (st.kind !== 'field' && st.kind !== 'river') return;
  w.stageEvents.at(300, 'monsoon', ww => {
    ww.emit('monsoon', {});
    ww.env.acc = 0.7; ww.env.speed = 0.94;
  });
}

export const india = {
  id: 'india', name: L('インド', 'India'),
  factions: [{ name: L('インド諸王国軍', 'Indian Kingdoms'), names: 'india0' }, { name: L('ラージプート連合', 'Rajput Confederacy'), names: 'india0' }],
  types: TYPES_IN, weapons: {}, shields: SH_IN, look,
  scenario: deployIndia, stageHook: monsoon, arch: 'india', reskin: {}, track: 'india',
};
