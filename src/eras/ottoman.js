// Phase 11: Ottoman vs Byzantium. Janissaries (elite infantry on the
// bow-to-matchlock transition — here a disciplined gun unit), Sipahi
// cavalry, akinci horse archers, azab spear masses, and the great
// bombard: a giant onager-variant engine whose shot out-ranges every
// other engine (its wall damage rides the standard rock mechanics —
// the calibre is approximated by range, size and crew, noted).
// Byzantium: theme spearmen, cataphracts (existing type) and Greek
// fire — a short-range flame projector (W_FLAME) that ignites via
// the fire system like any other ignition source.
// Constantinople: the siege stage at full stretch, Greek fire on the
// walls and bombards in the attack. The sea chain and the Golden
// Horn galleys are not representable in the siege geometry — noted.
import { W_SPEAR, W_SWORD, W_BOW, W_GUN, W_FLAME, SH_ROUND, SH_SMALL, SH_NONE } from '../anim/human.js';
import { K_INF, K_CAV, K_ENG, P_FIREARROW, registerNameSet } from '../sim/defs.js';
import { baseHumanLook } from '../sim/defs.js';
import { col } from '../render/segments.js';
import { rand } from '../util.js';
import { L } from '../i18n.js';
import { fieldArmy, siegeDefence, siegeAttack } from './deploy.js';

const jit = (hex, j = 0.05) => col(hex, j, rand);
registerNameSet('ottoman0', {
  nick: [['隻眼', 'eyepatch'], ['雷光', null], ['鉄拳', null], ['沈黙', null], ['笑顔', null], ['傷痕', null], ['早足', null], ['長髪', null], ['髭面', null], ['大男', null], ['老師', null], ['若者', null], ['赤毛', 'redhair'], ['禿頭', 'bald'], ['砲手', null], ['旗手', null]],
  nickEn: ['One-Eye', 'Thunderbolt', 'Ironfist', 'Silent', 'Smiling', 'Scarred', 'Swiftfoot', 'Longhair', 'Bearded', 'Giant', 'Elder', 'Young', 'Redhair', 'Bald', 'Gunner', 'Standard-Bearer'],
  a: ['オスマン', 'オルハン', 'ムラト', 'バヤズィト', 'メフメト', 'セリム', 'スレイマン', 'イブラヒム', 'カラ・ムスタファ', 'ザガノス', 'ハッサン', 'ウルバン', 'ハリル', 'シナン', 'ソコルル', 'キョプリュリュ', 'バルバロッサ', 'ピーリー', 'セイディ', 'トゥルグト', 'ケマル', 'アリ', 'オメル', 'ユスフ', 'ムスタファ', 'アフメト', 'メフメト2世', 'バヤズィト2世', 'セリム2世', 'ムラト3世', 'アフメト1世', 'オスマン2世', 'ムラト4世', 'イブラヒム1世', 'メフメト4世', 'スレイマン2世', 'アフメト2世', 'ムスタファ2世', 'アフメト3世'],
  aEn: ['Osman', 'Orhan', 'Murad', 'Bayezid', 'Mehmed', 'Selim', 'Suleiman', 'Ibrahim', 'Kara Mustafa', 'Zaganos', 'Hasan', 'Orban', 'Halil', 'Sinan', 'Sokollu', 'Koprulu', 'Barbarossa', 'Piri', 'Seydi', 'Turgut', 'Kemal', 'Ali', 'Omer', 'Yusuf', 'Mustafa', 'Ahmed', 'Mehmed II', 'Bayezid II', 'Selim II', 'Murad III', 'Ahmed I', 'Osman II', 'Murad IV', 'Ibrahim I', 'Mehmed IV', 'Suleiman II', 'Ahmed II', 'Mustafa II', 'Ahmed III'],
  b: ['征服者', '雷光', '厳格者', '立法者', '壮麗者', '大帝', '提督', '総大将', '宰相', '大宰相', '砲兵隊長', '騎兵隊長', 'イェニチェリ長官', '近衛隊長', '旗手', '先鋒', '殿軍', '斥候', '隻眼', '傷痕', '沈黙', '笑顔', '鉄拳', '早足', '長髪', '髭面', '老将', '若者', '帰還者', '放浪者', '傭兵隊長', '守備隊長', '船長', '航海者', '隊商長', '新兵', '老兵', '改宗者', '奴隷兵', '解放奴隷'],
  bEn: ['Conqueror', 'Thunderbolt', 'Grim', 'Lawgiver', 'Magnificent', 'Great', 'Admiral', 'Serdar', 'Vizier', 'Grand Vizier', 'Topcu Bashi', 'Sipahi Aga', 'Janissary Aga', 'Guard Captain', 'Standard-Bearer', 'Vanguard', 'Rearguard', 'Scout', 'One-Eye', 'Scarred', 'Silent', 'Smiling', 'Ironfist', 'Swiftfoot', 'Longhair', 'Bearded', 'Old General', 'Young', 'Returned', 'Wanderer', 'Mercenary Captain', 'Warden', 'Reis', 'Navigator', 'Caravan Master', 'Recruit', 'Veteran', 'Convert', 'Ghulam', 'Freedman'],
});
registerNameSet('byzantine0', {
  nick: [['隻眼', 'eyepatch'], ['赤毛', 'redhair'], ['禿頭', 'bald'], ['鉄拳', null], ['沈黙', null], ['笑顔', null], ['傷痕', null], ['早足', null], ['長髪', null], ['髭面', null], ['大男', null], ['老師', null], ['若者', null], ['近衛', null], ['傭兵', null], ['修道士', null]],
  nickEn: ['One-Eye', 'Redhair', 'Bald', 'Ironfist', 'Silent', 'Smiling', 'Scarred', 'Swiftfoot', 'Longhair', 'Bearded', 'Giant', 'Elder', 'Young', 'Guardsman', 'Mercenary', 'Monk'],
  a: ['コンスタンティノス', 'ユスティニアヌス', 'ヘラクレイオス', 'レオン', 'バシレイオス', 'ニケフォロス', 'ヨハネス', 'アレクシオス', 'マヌエル', 'アンドロニコス', 'ミカエル', 'テオドロス', 'コンスタンティノス11世', 'ルカス', 'ゲンナディオス', 'ベリサリオス', 'ナルセス', 'ゲオルギオス', 'ニケフォロス2世', 'ヨハネス1世', 'バシレイオス2世', 'ロマノス', 'イサキオス', 'アレクシオス3世', 'テオドロス1世', 'ヨハネス3世', 'ミカエル8世', 'アンドロニコス2世', 'ヨハネス5世', 'マヌエル2世', 'ヨハネス8世', 'コンスタンティノス・ドラガセス', 'ジュスティニアーニ', 'ノタラス', 'スフォルツァ', 'ミノット', 'ボッチアルド', 'グラデニーゴ', 'ロンゴ', 'アルベルガーティ'],
  aEn: ['Constantine', 'Justinian', 'Heraclius', 'Leo', 'Basil', 'Nikephoros', 'John', 'Alexios', 'Manuel', 'Andronikos', 'Michael', 'Theodore', 'Constantine XI', 'Loukas', 'Gennadios', 'Belisarius', 'Narses', 'George', 'Nikephoros II', 'John I', 'Basil II', 'Romanos', 'Isaac', 'Alexios III', 'Theodore I', 'John III', 'Michael VIII', 'Andronikos II', 'John V', 'Manuel II', 'John VIII', 'Constantine Dragases', 'Giustiniani', 'Notaras', 'Sforza', 'Minotto', 'Bocchiardo', 'Gradenigo', 'Longo', 'Albergati'],
  b: ['コムネノス', 'パレオロゴス', 'アンゲロス', 'ドゥーカス', 'カンタクゼノス', 'ヴァタツェス', 'ラスカリス', 'ブレンノス', 'コルテス', 'ノタラス', 'スフォルツァ', 'ミノット', 'ロンゴ', 'グラデニーゴ', 'アルベルガーティ', 'ボッチアルド', 'クリトブロス', 'スフランツェス', 'ハルココンディレス', 'ドゥーカス2', 'メリッセノス', 'タルハニオテス', 'ブラナス', 'カマテロス', 'パレオロゴス2', 'コムネノス2', 'アンゲロス2', 'ガバラス', 'シナデノス', 'トルニケス', 'ペトラリファス', 'ラウル', 'メタクサス', 'プセロス', 'イタリコス', 'マウロポス', 'クシフィリノス', 'アルギュロス', 'スケレロス', 'ボタネイアテス'],
  bEn: ['Komnenos', 'Palaiologos', 'Angelos', 'Doukas', 'Kantakouzenos', 'Vatatzes', 'Laskaris', 'Bryennios', 'Kourkouas', 'Notaras', 'Sforza', 'Minotto', 'Longo', 'Gradenigo', 'Albergati', 'Bocchiardo', 'Kritoboulos', 'Sphrantzes', 'Chalkokondyles', 'Doukas II', 'Melissenos', 'Tarchaneiotes', 'Branas', 'Kamateros', 'Palaiologos II', 'Komnenos II', 'Angelos II', 'Gabras', 'Synadenos', 'Tornikes', 'Petraliphas', 'Raoul', 'Metaxas', 'Psellos', 'Italos', 'Mauropous', 'Xiphilinos', 'Argyros', 'Skleros', 'Botaneiates'],
});

function look(team, role) {
  const L = baseHumanLook(0, 'spear');
  if (team === 0) { L.tunic = jit(0x2a6a4a); L.armor = jit(0x8a7a5a, 0.05); L.shield = jit(0xb03030); }
  else { L.tunic = jit(0x6a2a6a); L.armor = jit(0x9a8a4a, 0.05); L.shield = jit(0xd8b040); }
  L.helm = 3; L.helmCol = jit(team === 0 ? 0xd8d0c0 : 0x8a8a92); L.crest = null;
  if (role === 'officer' || role === 'general') L.crest = jit(0xd83030);
  L.helmProfile = team === 0 && role !== 'rider' ? 'turban' : 'nasal';
  L.sleeve = L.tunic; L.hips = L.tunic.map(v => v * 0.72);
  L.armorBase = L.armor; L.tunicBase = L.tunic;
  return L;
}
const TYPES_OT = {
  ot_janissary: { kind: K_INF, name: L('イェニチェリ', 'Janissary'), weapon: W_GUN, hp: 142, run: 5.4, march: 1.9, mass: 80, chargeDist: 0, disc: 0.85, radius: 0.33 },
  ot_azab: { kind: K_INF, name: L('アザブ兵', 'Azab'), weapon: W_SPEAR, hp: 108, run: 5.6, march: 1.9, mass: 74, chargeDist: 50, disc: 0.45, radius: 0.33 },
  ot_sipahi: { kind: K_CAV, name: L('シパーヒー', 'Sipahi'), animal: 'horse', rider: W_SWORD, barding: true, hp: 300, riderHp: 152, max: 11.5, march: 3.3, accel: 3.8, turn: 1.9, radius: 0.64, ext: 0.64, mass: 780, chargeDist: 140, disc: 0.78 },
  ot_akinci: { kind: K_CAV, name: L('アクンジュ', 'Akinci'), animal: 'horse', rider: W_BOW, hcav: true, hp: 155, riderHp: 96, max: 13.5, march: 3.6, accel: 4.6, turn: 2.3, radius: 0.61, ext: 0.61, mass: 560, chargeDist: 120, disc: 0.6 },
  ot_bombard: { kind: K_ENG, name: L('巨砲', 'Great bombard'), sub: 'onager', hp: 900, max: 0.5, march: 0.5, accel: 0.4, turn: 0.4, radius: 1.9, ext: 1.4, mass: 5200, crew: 8, range: 380, disc: 1 },
  bz_theme: { kind: K_INF, name: L('テマ軍団兵', 'Theme spearman'), weapon: W_SPEAR, hp: 126, run: 5.2, march: 1.8, mass: 80, chargeDist: 46, disc: 0.65, radius: 0.34 },
  bz_greekfire: { kind: K_INF, name: L('ギリシア火兵', 'Greek fire siphon'), weapon: W_FLAME, hp: 100, run: 5.2, march: 1.8, mass: 76, chargeDist: 0, disc: 0.6, radius: 0.33 },
};
const WEAPONS_OT = {
  [W_FLAME]: { name: L('ギリシア火', 'Greek fire'), reach: 0.7, dmg: [6, 12], atk: [1.0, 1.2], knock: 0.02, cap: 2, ranged: { proj: P_FIREARROW, range: 26, dur: 0.5 } },
};
const SH_OT = { ot_janissary: SH_NONE, ot_azab: SH_ROUND, ot_sipahi: SH_ROUND, ot_akinci: SH_NONE, bz_theme: SH_ROUND, bz_greekfire: SH_SMALL };
const ROSTER_OT = [
  ['ot_janissary', 16, 4, -30, -48, L('イェニチェリ I', 'Janissaries I'), { wing: L('右翼', 'Right wing'), q: 0.85 }],
  ['ot_janissary', 16, 4, 30, -48, L('イェニチェリ II', 'Janissaries II'), { wing: L('左翼', 'Left wing'), q: 0.85 }],
  ['ot_azab', 20, 8, 0, -56, L('アザブ兵', 'Azabs'), { wing: L('中央', 'Centre'), q: 0.45 }],
  ['ot_sipahi', 8, 3, -105, -60, L('シパーヒー 右', 'Sipahis right'), { wing: L('右翼', 'Right wing'), q: 0.78 }],
  ['ot_sipahi', 8, 3, 105, -60, L('シパーヒー 左', 'Sipahis left'), { wing: L('左翼', 'Left wing'), q: 0.78 }],
  ['ot_akinci', 9, 3, -140, -70, L('アクンジュ 右', 'Akinci right'), { wing: L('右翼', 'Right wing'), q: 0.6 }],
  ['ot_akinci', 9, 3, 140, -70, L('アクンジュ 左', 'Akinci left'), { wing: L('左翼', 'Left wing'), q: 0.6 }],
  ['bz_theme', 16, 7, 0, -72, L('テマ軍団兵', 'Theme spearmen'), { wing: L('中央', 'Centre'), q: 0.65 }],
];
function deployOttoman(b, st, team) {
  if (st.kind === 'field') { fieldArmy(b, team, ROSTER_OT); return true; }
  if (st.kind === 'siege') {
    const C = st.city;
    if (team === 1) {
      b.armies[1].posture = 'defend';
      siegeDefence(b, team, C,
        [['bz_greekfire', 12, -60, L('ギリシア火 西', 'Greek fire west')], ['bz_theme', 18, 0, L('城壁守備隊', 'Wall garrison')], ['bz_greekfire', 12, 60, L('ギリシア火 東', 'Greek fire east')]],
        [['cata', 6, 3, -12, 20, L('カタフラクト', 'Cataphracts'), { q: 0.8 }], ['bz_theme', 14, 5, 16, 38, L('城内歩兵', 'Garrison infantry'), { q: 0.65 }]],
        { wall2: [['bz_greekfire', 10, 30, L('内壁ギリシア火', 'Inner wall Greek fire')]],
          bailey: [['bz_theme', 12, 4, -20, st.rings[1].zS + 16, L('内庭歩兵', 'Bailey infantry'), { q: 0.65 }]],
          citadelWall: [['bz_greekfire', 8, -16, L('本丸ギリシア火', 'Citadel Greek fire')]],
          citadel: [['cata', 5, 2, 22, st.rings[2].zS + 14, L('近衛騎兵', 'Imperial Guard cavalry'), { q: 0.85 }]] });
      st.reskin = 'constantinople';
      st.structs.push({ type: 'keep', x0: C.keepRect.x0, z0: C.keepRect.z0, x1: C.keepRect.x1, z1: C.keepRect.z1, h: 15 });
    } else {
      b.armies[0].posture = 'assault';
      siegeAttack(b, team, [
        ['ot_bombard', 2, 1, 0, -70, L('巨砲', 'Great bombards'), { fixed: true }],
        ['ot_janissary', 16, 4, -46, -20, L('イェニチェリ I', 'Janissaries I'), { q: 0.85 }], ['ot_janissary', 16, 4, 46, -20, L('イェニチェリ II', 'Janissaries II'), { q: 0.85 }],
        ['ot_azab', 20, 7, 0, -14, L('アザブ兵', 'Azabs'), { q: 0.45 }],
        ['engineer', 10, 2, -64, -32, L('工兵隊', 'Engineers'), { q: 0.6 }],
        ['ram', 1, 1, 0, -6, L('破城槌', 'Battering ram'), { fixed: true }],
        ['ot_sipahi', 7, 3, -120, -50, L('シパーヒー', 'Sipahis'), { role: 'reserve', q: 0.78 }],
      ]);
    }
    return true;
  }
  return false;
}
deployOttoman.handles = st => st.kind === 'field' || (st.kind === 'siege' && !!st.rings); // castle deploy needs the concentric rings (not wallpass)
export const ottoman = {
  id: 'ottoman', name: L('オスマン vs ビザンツ', 'Ottomans vs Byzantium'),
  factions: [{ name: L('オスマン軍', 'Ottomans'), names: 'ottoman0' }, { name: L('ビザンツ軍', 'Byzantines'), names: 'byzantine0' }],
  types: TYPES_OT, weapons: WEAPONS_OT, shields: SH_OT, look, advancedArms: true,
  scenario: deployOttoman, arch: 'ottoman', reskin: { siege: 'constantinople' }, track: 'ottoman',
};
