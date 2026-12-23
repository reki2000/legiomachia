// Moored craft per culture: one hull profile, the rig, bow and upperworks change.
const SAIL = { square: 0xd8ccaa, lateen: 0xe2d6b4, junk: 0xb0673a, sekibune: 0xe6dfc8, longship: 0xb84a3a, cog: 0xd8cfb8, canoe: 0xe4dcc6 };

// at(k, x, y0, y1, w, len, color): a box k metres along the hull, x abeam
export function boat(at, rig) {
  const thin = rig === 'canoe' || rig === 'longship';
  for (let k = -3; k <= 3; k += 1.2) at(k, 0, -0.5, 0.35 + (rig === 'longship' ? Math.abs(k) * 0.12 : 0), (thin ? 1.5 : 2.3) - Math.abs(k) * (thin ? 0.15 : 0.22), 1.6, 0x5a3e24);
  at(0, 0, 0.2, 0.3, 0.12, 3.6, 0x4a3420);
  if (rig === 'junk' || rig === 'sekibune') { at(-1, 0, 0.35, 1.5, 1.5, 2.2, 0xa08a5a); at(-1, 0, 1.5, 1.62, 1.8, 2.5, 0x7a6a44); } // mat shelter
}
export function ship(at, rig, big) {
  const m = big ? 1.5 : 1, A = (k, x, y0, y1, w, len, c) => at(k * m, x * m, y0 * m, y1 * m, w * m, len * m, c);
  const boxy = rig === 'junk' || rig === 'cog' || rig === 'sekibune', sail = SAIL[rig] || SAIL.square;
  for (let k = -8; k <= 8; k += 1.6) {
    const u = k / 8;
    A(k, 0, -1.2, 1.0 + Math.abs(k) * (rig === 'longship' ? 0.09 : 0.05), 4.6 - u * u * (boxy ? 1.8 : 3.2), 1.7, 0x5e4126);
  }
  A(0, 0, 1.0, 1.15, 3.6, 13, 0x8a6a40);                       // deck
  A(-7.6, 0, 1.0, 2.6, 1.6, 1.8, 0x4e3420);                    // stern post
  A(8.4, 0, 0.4, 2.2, 0.5, 1.2, 0x4e3420);                     // stem
  if (rig === 'longship') {
    for (const s of [-1, 1]) { A(s * 8.9, 0, 1.4, 4.4, 0.34, 0.5, 0x4e3420); A(s * 9.2, 0, 4.0, 4.7, 0.42, s > 0 ? 1.2 : 0.7, 0x8a4a2a); }
    for (let k = -5; k <= 5; k += 1.1) for (const s of [-1, 1]) A(k, s * (2.2 - (k / 8) ** 2 * 1.5), 0.9, 1.7, 0.12, 0.8, Math.round(k * 10) % 2 ? 0xb83a2a : 0xd0a040); // shields along the rail
  } else if (rig === 'junk') {
    A(-6.4, 0, 1.1, 3.4, 3.4, 3.6, 0x7a4a2e); A(-6.4, 0, 3.4, 3.6, 3.8, 4, 0x5b646b); A(7.4, 0, 1.0, 2.4, 3, 1.2, 0x7a2a20);
  } else if (rig === 'sekibune') { // boxed fighting deck with loopholes, small deckhouse
    A(0, 0, 1.1, 2.9, 4.4, 12, 0x6a5238); for (let k = -5; k <= 5; k += 1.4) for (const s of [-1, 1]) A(k, s * 2.22, 2.0, 2.3, 0.06, 0.5, 0x241c16);
    A(-2, 0, 2.9, 4.6, 2.6, 4, 0xe9e3d3); A(-2, 0, 4.6, 5.0, 3.6, 5, 0x3a3f47);
  } else if (rig === 'cog') {
    for (const [k, h] of [[-6.8, 3.2], [7, 2.8]]) { A(k, 0, 1.1, h, 3, 2.8, 0x6a4a2c); for (const s of [-1, 0, 1]) A(k + (k > 0 ? 1.4 : -1.4), s, h, h + 0.5, 0.6, 0.3, 0x6a4a2c); }
  }
  const mast = (k, h, w, col) => {
    A(k, 0, 1.0, h, 0.28, 0.28, 0x4a3420);
    if (rig === 'lateen') { for (let i = 0; i < 7; i++) A(k - 4 + i * 1.35, 0.2, h - 4.4 + i * 0.75, h - 3.9 + i * 0.75, 0.22, 1.5, i % 2 ? sail : 0x6a4a2c); } // long yard, sail brailed up to it
    else if (rig === 'junk') { for (let i = 0; i < 6; i++) { A(k, 0.2, h - 1.4 - i * 1.25, h - 0.4 - i * 1.25, 0.1, w * (0.7 + i * 0.07), col); A(k, 0.2, h - 0.42 - i * 1.25, h - 0.3 - i * 1.25, 0.16, w * (0.74 + i * 0.07), 0x5a3a22); } } // battened lug
    else { A(k, 0, h - 1.4, h - 0.9, w, 0.5, col); if (rig === 'longship') for (let i = -2; i <= 2; i++) A(k, i * w / 5.2, h - 1.45, h - 0.85, w * 0.09, 0.56, 0xe8dcc0); }
  };
  mast(0.8, 12, rig === 'junk' ? 6 : 9.5, sail);
  if (rig === 'junk' || (rig === 'lateen' && big)) mast(5.4, 9, 4.4, sail);
  if (rig !== 'cog' && rig !== 'junk') for (let k = -5; k <= 5; k += 1.4) A(k, 0, 0.2, 0.32, 7.2, 0.14, 0x6e5232); // oars shipped
}
