// i18n data check: every registered name pool with English names must be
// index-parallel (aEn/bEn/nickEn the same length as a/b/nick), so the
// language never changes the seeded rand() stream. Also renders a few English
// names per pool. usage: node tools/i18n-check.mjs
import '../src/eras/index.js';
import { NAME_SETS, NICKNAMES, NICKNAMES_EN } from '../src/sim/defs.js';
let fail = 0;
const chk = (key, ja, en, what) => {
  if (!en) { console.log(`WARN  ${key}: no ${what}En`); return; }
  if (ja.length !== en.length) { console.log(`FAIL  ${key}: ${what} ${ja.length} vs ${what}En ${en.length}`); fail++; }
  const bad = en.filter(x => typeof x !== 'string' || /[぀-ヿ一-鿿]/.test(x));
  if (bad.length) { console.log(`FAIL  ${key}: ${what}En has non-English entries ${bad.slice(0, 3).join(',')}`); fail++; }
};
if (NICKNAMES.length !== NICKNAMES_EN.length) { console.log('FAIL  NICKNAMES_EN length'); fail++; }
for (const [key, N] of Object.entries(NAME_SETS)) {
  chk(key, N.a, N.aEn, 'a'); chk(key, N.b, N.bEn, 'b');
  if (N.nick) chk(key, N.nick, N.nickEn, 'nick');
}
console.log(`i18n-check: ${fail} failure(s), ${Object.keys(NAME_SETS).length} pools`);
process.exit(fail ? 1 : 0);
