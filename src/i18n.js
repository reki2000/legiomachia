// UI language: 'ja' or 'en', fixed once at load. Switching language saves the
// choice and reloads the page, so data modules may resolve their strings at
// import time with L(ja, en).
//
// Choice order: ?lang= URL param, the saved choice (localStorage 'legioLang':
// 'ja' | 'en' | 'auto'), then the browser's languages (first of ja/en wins);
// other browser languages fall back to English. Headless node (tests, bench)
// stays Japanese unless LEGIO_LANG=en.
//
// Language never touches the simulation: name pools are index-parallel
// (same length in both languages), so the seeded rand() stream is identical.
const KEY = 'legioLang';

function detect() {
  if (typeof window === 'undefined') {
    const env = typeof process !== 'undefined' && process.env && process.env.LEGIO_LANG;
    return env === 'en' ? 'en' : 'ja';
  }
  try {
    const u = new URLSearchParams(location.search).get('lang');
    if (u === 'ja' || u === 'en') return u;
  } catch (e) { /* no location */ }
  const pref = getLangPref();
  if (pref === 'ja' || pref === 'en') return pref;
  const langs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language];
  for (const l of langs) {
    const p = (l || '').toLowerCase().slice(0, 2);
    if (p === 'ja' || p === 'en') return p;
  }
  return 'en';
}

export function getLangPref() {
  try { return localStorage.getItem(KEY) || 'auto'; } catch (e) { return 'auto'; }
}

export const LANG = detect();
export const EN = LANG === 'en';

// pick the string (or any value) for the current language; en falls back to ja
export function L(ja, en) { return EN && en !== undefined ? en : ja; }

// save 'ja' | 'en' | 'auto' and reload; a ?lang= param is dropped so the choice applies
export function setLangPref(pref) {
  try { localStorage.setItem(KEY, pref); } catch (e) { /* private mode: URL param below still works */ }
  const url = new URL(location.href);
  url.searchParams.delete('lang');
  location.href = url.toString();
}
