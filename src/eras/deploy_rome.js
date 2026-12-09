// The standard Legion vs Eastern Kingdom field armies as rosters: the
// default battle deploys them on every field-kind stage, and the Rome
// pack fields them against any other pack.
import { L } from '../i18n.js';
import { fieldArmy } from './deploy.js';
import { WING } from '../scenario/scenario-builder.js';

export const ROSTER0 = [
  ['jav', 14, 3, -40, -38, L('軽装投槍兵 I', "Light Javelinmen I"), { wing: WING.C, q: 0.4 }],
  ['jav', 14, 3, 40, -38, L('軽装投槍兵 II', "Light Javelinmen II"), { wing: WING.C, q: 0.4 }],
  ['sword', 16, 7, -54, -55, L('第1大隊', "1st Cohort"), { wing: WING.R, q: 0.6 }],
  ['sword', 16, 7, -18, -55, L('第2大隊', "2nd Cohort"), { wing: WING.C, q: 0.65 }],
  ['sword', 16, 7, 18, -55, L('第3大隊', "3rd Cohort"), { wing: WING.C, q: 0.65 }],
  ['sword', 16, 7, 54, -55, L('第4大隊', "4th Cohort"), { wing: WING.L, q: 0.6 }],
  ['spear', 16, 5, -36, -78, L('古参兵 右', "Veterans Right"), { wing: WING.Res, role: 'reserve', q: 0.9 }],
  ['spear', 16, 5, 36, -78, L('古参兵 左', "Veterans Left"), { wing: WING.Res, role: 'reserve', q: 0.9 }],
  ['archer', 20, 4, -34, -95, L('クレタ弓兵', "Cretan Archers"), { wing: WING.C, q: 0.6, hill: [-100, -14] }],
  ['sling', 16, 3, 0, -92, L('バレアレス投石兵', "Balearic Slingers"), { wing: WING.C, q: 0.6, hill: [-72, -10] }],
  // Republican legions fielded few archers: missiles came from velites, slingers and hired Cretans
  ['sling', 20, 4, 34, -95, L('ロドス投石兵', "Rhodian Slingers"), { wing: WING.C, q: 0.5 }],
  ['cav', 8, 3, -104, -62, L('騎兵 右翼', "Cavalry Right Wing"), { wing: WING.R, q: 0.6 }],
  ['dog', 10, 2, -84, -70, L('モロシアン犬', "Molossian Hounds"), { wing: WING.R, q: 0.6 }],
  ['cav', 8, 3, 104, -62, L('騎兵 左翼', "Cavalry Left Wing"), { wing: WING.L, q: 0.6 }],
  ['engineer', 8, 2, 0, -104, L('工兵隊', "Engineers"), { wing: WING.Res, role: 'reserve', q: 0.5 }],
  ['onager', 2, 1, 0, -112, L('投石機', "Onager"), { wing: WING.Res, role: 'reserve', fixed: true }],
];
export const ROSTER1 = [
  ['ele', 6, 1, 0, -40, L('戦象隊', "War Elephants"), { wing: WING.C, fixed: true, grow: 3 }],
  ['pike', 18, 8, 24, -58, L('ファランクス I', "Phalanx I"), { wing: WING.C, q: 0.6 }],
  ['pike', 18, 8, -24, -58, L('ファランクス II', "Phalanx II"), { wing: WING.C, q: 0.6 }],
  ['spear', 16, 7, 76, -60, L('重装槍兵', "Heavy Spearmen"), { wing: WING.L, q: 0.55 }],
  ['axe', 14, 7, -76, -60, L('蛮族斧兵', "Tribal Axemen"), { wing: WING.R, q: 0.45 }],
  ['archer', 20, 4, 30, -80, L('弓兵隊', "Archers"), { wing: WING.C, q: 0.5, hill: [-96, -34] }],
  ['xbow', 20, 3, -30, -80, L('弩兵隊', "Crossbowmen"), { wing: WING.C, q: 0.55, hill: [-68, -30] }],
  ['chr', 5, 2, 126, -62, L('鎌戦車隊', "Scythed Chariots"), { wing: WING.L, fixed: true, grow: 3 }],
  ['hcav', 8, 3, 146, -82, L('弓騎兵', "Horse Archers"), { wing: WING.L, q: 0.6 }],
  ['camel', 8, 3, -124, -62, L('駱駝騎兵', "Camel Cavalry"), { wing: WING.R, q: 0.5 }],
  ['cata', 8, 3, -108, -80, L('重装騎兵', "Cataphracts"), { wing: WING.R, q: 0.8 }],
  ['mace', 14, 6, 0, -94, L('徴募兵', "Levies"), { wing: WING.Res, role: 'reserve', q: 0.25 }],
  ['engineer', 8, 2, 0, -104, L('工兵隊', "Engineers"), { wing: WING.Res, role: 'reserve' }],
];
export function deployRome(b, st, team) {
  if (st.kind !== 'field') return false;
  fieldArmy(b, team, team === 0 ? ROSTER0 : ROSTER1);
  return true;
}
deployRome.handles = st => st.kind === 'field';
