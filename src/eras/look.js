// Shared era soldier look: team colours [tunic, armour, shield, armour
// jitter] over the neutral base look, a helm (o.helm, o.helmCol: one hex or
// one per team), an officer / general crest (o.crest) and the hip shade.
import { baseHumanLook } from '../sim/defs.js';
import { col } from '../render/segments.js';
import { rand } from '../util.js';

export const jit = (hex, j = 0.05) => col(hex, j, rand);
export function eraLook(team, role, pal, o) {
  const L = baseHumanLook(0, 'spear'), [tunic, armor, shield, aj = 0.05] = pal[team];
  L.tunic = jit(tunic); L.armor = jit(armor, aj); L.shield = jit(shield);
  const hc = Array.isArray(o.helmCol) ? o.helmCol[team] : o.helmCol;
  L.helm = o.helm; if (hc !== undefined) L.helmCol = jit(hc);
  L.crest = o.crest && (role === 'officer' || role === 'general') ? jit(o.crest) : null;
  L.sleeve = L.tunic; L.hips = L.tunic.map(v => v * (o.hips || 0.72));
  L.armorBase = L.armor; L.tunicBase = L.tunic;
  return L;
}
