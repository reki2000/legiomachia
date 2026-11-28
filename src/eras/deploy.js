// Shared deployment helpers for era packs. Rosters are written in
// team-0 coordinates (the south/attacker side, z < 0 on the field);
// team 1 is mirrored. Officers and the general use the base types and
// the pack's look function, like the standard armies.
export function fieldArmy(b, team, roster) {
  const X = v => v * Math.max(1, b.sq * 0.8);
  const Z = v => v * Math.max(1, b.sq * 0.35);
  const mz = team === 0 ? 1 : -1;
  for (const [type, cols, rows, x, z, name, o] of roster) {
    b.reg(team, type, cols, rows, X(x), Z(z) * mz, name, o || {});
  }
  b.officer(team, '右翼', X(-70), Z(-85) * mz, '右翼将');
  b.officer(team, '中央', X(0), Z(-80) * mz, '中央将');
  b.officer(team, '左翼', X(70), Z(-85) * mz, '左翼将');
  b.officer(team, '予備', X(0), Z(-120) * mz, '予備将');
  b.general(team, X(0), Z(-130) * mz, 6);
}

// Siege helpers: the defender mans the south wall (wz) and keeps
// reserves inside; the attacker deploys in front of the wall. On the
// concentric fortress every garrison regiment is layer-tagged for
// layerDefence (command.js): wall troops hold ring 1, 'inside' troops
// take the layer of the ground they stand on, and the optional `extra`
// rosters garrison ring 2 (wall2 on its south wall, bailey behind it)
// and the citadel (citadelWall, citadel — absolute z for ground lists).
export function siegeDefence(b, team, C, wall, inside, extra) {
  const st = b.w.stage, rings = st.rings;
  const tag = (r, layer, wallPost) => { r.layer = layer; r.home = { x: r.cx, z: r.cz }; if (wallPost) r.wallPost = true; };
  // wall garrisons stand on the ring traces (nearest point to the post)
  const R1 = rings[0];
  for (const [type, cols, x, name, o] of wall) { const tp = st.tracePoint(R1, x, R1.zS); tag(b.reg(team, type, cols, 2, tp.x, tp.z, name, { wing: '城壁', ...(o || {}) }), 1, true); }
  for (const [type, cols, rows, x, dz, name, o] of inside) {
    const r = b.reg(team, type, cols, rows, x, C.z1 + dz, name, { wing: '城内', role: 'reserve', ...(o || {}) });
    tag(r, Math.max(1, st.zoneAt(r.cx, r.cz)), false);
  }
  if (extra && rings) {
    const R2 = rings[1], R3 = rings[2];
    for (const [type, cols, x, name, o] of extra.wall2 || []) { const tp = st.tracePoint(R2, x, R2.zS); tag(b.reg(team, type, cols, 2, tp.x, tp.z, name, { wing: '二の丸', ...(o || {}) }), 2, true); }
    for (const [type, cols, rows, x, z, name, o] of extra.bailey || []) tag(b.reg(team, type, cols, rows, x, z, name, { wing: '二の丸', ...(o || {}) }), 2, false);
    for (const [type, cols, x, name, o] of extra.citadelWall || []) { const tp = st.tracePoint(R3, x, R3.zS); tag(b.reg(team, type, cols, 2, tp.x, tp.z, name, { wing: '本丸', ...(o || {}) }), 3, true); }
    for (const [type, cols, rows, x, z, name, o] of extra.citadel || []) tag(b.reg(team, type, cols, rows, x, z, name, { wing: '本丸', ...(o || {}) }), 3, false);
    if (extra.wall2 || extra.bailey) b.officer(team, '二の丸', -20, R2.zS + 10, '二の丸将');
    if (extra.citadelWall || extra.citadel) b.officer(team, '本丸', 0, R3.zS + 6, '本丸将');
  }
  b.officer(team, '城壁', 20, C.z1 + 8, '城壁将');
  b.officer(team, '城内', -20, C.z1 + 20, '城内将');
  // the general starts inside the citadel: mounted, he could never
  // path back in through the citadel gate once it matters
  b.general(team, 0, C.keepRect ? C.keepRect.z0 - 2 : C.z1 + 36, 4);
}
export function siegeAttack(b, team, roster) {
  for (const [type, cols, rows, x, z, name, o] of roster) b.reg(team, type, cols, rows, x, z, name, o || {});
  b.officer(team, '右翼', -60, -40, '右翼将');
  b.officer(team, '中央', 0, -36, '中央将');
  b.officer(team, '左翼', 60, -40, '左翼将');
  b.general(team, 0, -70, 6);
}
