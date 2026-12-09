// Shared deployment helpers for era packs and the standard armies. Field
// rosters are written in team-0 coordinates (the south side, z < 0, right
// wing at -x); team 1 is turned round (x and z mirrored). Roster entries:
// [type, cols, rows, x, z, name, opts]; opts.hill is the raw post a
// missile company takes on the hills stage. Officers and the
// general use the base types and the pack's look function.
import { L } from '../i18n.js';

export function fieldArmy(b, team, roster, o = {}) {
  const m = team === 0 ? 1 : -1;
  const X = v => v * Math.max(1, b.sq * 0.8) * (o.kx || 1) * m;
  const Z = v => v * Math.max(1, b.sq * 0.35) * (o.kz || 1) * m;
  for (const [type, cols, rows, x, z, name, opt = {}] of roster) {
    if (o.hills && opt.hill) b.reg(team, type, cols, rows, opt.hill[0] * m, opt.hill[1] * m, name, { ...opt, fixed: true });
    else b.reg(team, type, cols, rows, X(x), Z(z), name, opt);
  }
  b.officers(team, ['R', X(-70), Z(-85)], ['C', X(0), Z(-80)], ['L', X(70), Z(-85)], ['Res', X(0), Z(-120)]);
  b.general(team, X(0), Z(-130), 6);
}

// Siege helpers: the defender mans the south wall (wz) and keeps
// reserves inside; the attacker deploys in front of the wall. On the
// concentric fortress every garrison regiment is layer-tagged for
// layerDefence (command.js): wall troops hold ring 1, 'inside' troops
// take the layer of the ground they stand on, and the optional `extra`
// rosters garrison ring 2 (wall2 on its south wall, bailey behind it)
// and the citadel (citadelWall, citadel — ground lists give z behind that ring's south wall).
export function siegeDefence(b, team, C, wall, inside, extra) {
  const st = b.w.stage, rings = st.rings;
  const tag = (r, layer, wallPost) => { r.layer = layer; r.home = { x: r.cx, z: r.cz }; if (wallPost) r.wallPost = true; };
  // wall garrisons stand on the ring traces (nearest point to the post)
  // (the walled pass has a single straight cross-wall and no rings)
  const R1 = rings && rings[0];
  for (const [type, cols, x, name, o] of wall) { const tp = R1 ? st.tracePoint(R1, x, R1.zS) : { x, z: (C.z0 + C.z1) / 2 }; tag(b.reg(team, type, cols, 2, tp.x, tp.z, name, { wing: L('城壁', "Wall"), ...(o || {}) }), 1, true); }
  for (const [type, cols, rows, x, dz, name, o] of inside) {
    const r = b.reg(team, type, cols, rows, x, C.z1 + dz, name, { wing: L('城内', "Town"), role: 'reserve', ...(o || {}) });
    tag(r, Math.max(1, st.zoneAt(r.cx, r.cz)), false);
  }
  if (extra && rings) {
    const R2 = rings[1], R3 = rings[2];
    for (const [type, cols, x, name, o] of extra.wall2 || []) { const tp = st.tracePoint(R2, x, R2.zS); tag(b.reg(team, type, cols, 2, tp.x, tp.z, name, { wing: L('二の丸', "Middle bailey"), ...(o || {}) }), 2, true); }
    for (const [type, cols, rows, x, dz, name, o] of extra.bailey || []) tag(b.reg(team, type, cols, rows, x, R2.zS + dz, name, { wing: L('二の丸', "Middle bailey"), ...(o || {}) }), 2, false);
    for (const [type, cols, x, name, o] of extra.citadelWall || []) { const tp = st.tracePoint(R3, x, R3.zS); tag(b.reg(team, type, cols, 2, tp.x, tp.z, name, { wing: L('本丸', "Citadel"), ...(o || {}) }), 3, true); }
    for (const [type, cols, rows, x, dz, name, o] of extra.citadel || []) tag(b.reg(team, type, cols, rows, x, R3.zS + dz, name, { wing: L('本丸', "Citadel"), ...(o || {}) }), 3, false);
    if (extra.wall2 || extra.bailey) b.officer(team, L('二の丸', "Middle bailey"), -20, R2.zS + 10, L('二の丸将', "Middle bailey commander"));
    if (extra.citadelWall || extra.citadel) b.officer(team, L('本丸', "Citadel"), 0, R3.zS + 6, L('本丸将', "Citadel commander"));
  }
  b.officer(team, L('城壁', "Wall"), 20, C.z1 + 8, L('城壁将', "Wall commander"));
  b.officer(team, L('城内', "Town"), -20, C.z1 + 20, L('城内将', "Town commander"));
  // the general starts inside the citadel: mounted, he could never
  // path back in through the citadel gate once it matters
  b.general(team, 0, C.keepRect ? C.keepRect.z0 - 2 : C.z1 + 36, 4);
}
// A castle-siege era deployment: team 1 garrisons the fortress (siegeDefence) and
// raises the pack's keep, team 0 deploys the `attack` roster before the wall.
export function castleSiege(b, st, team, D) {
  if (team !== 1) { b.armies[0].posture = 'assault'; siegeAttack(b, team, D.attack); return true; }
  const C = st.city;
  b.armies[1].posture = 'defend';
  siegeDefence(b, team, C, D.wall, D.inside, D.extra);
  st.reskin = D.reskin;
  if (C.keepRect) st.structs.push({ type: D.keep, x0: C.keepRect.x0, z0: C.keepRect.z0, x1: C.keepRect.x1, z1: C.keepRect.z1, h: D.keepH });
  if (D.after) D.after(b, st);
  return true;
}
export function siegeAttack(b, team, roster) {
  for (const [type, cols, rows, x, z, name, o] of roster) b.reg(team, type, cols, rows, x, z, name, o || {});
  b.officers(team, ['R', -60, -40], ['C', 0, -36], ['L', 60, -40]);
  b.general(team, 0, -70, 6);
}
