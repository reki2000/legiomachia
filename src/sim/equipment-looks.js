// Cosmetic loadouts reuse existing seeded appearance rolls. No additional PRNG
// calls, combat equipment changes, or animation/physics joints are introduced.
const ARMOUR = {
  sword: [1, 2, 5, 2], spear: [1, 3, 4, 2], pike: [2, 3, 3, 2],
  axe: [3, 5, 1, 1], mace: [3, 5, 1, 1], jav: [6, 3, 1, 0],
  archer: [6, 3, 1, 0], sling: [7, 3, 0, 0], xbow: [3, 4, 2, 1],
  engineer: [6, 4, 0, 0], rider: [1, 3, 4, 2],
};
const unit = x => Math.max(0, Math.min(0.999999999, x));
function weightedIndex(u, weights) {
  let remaining = unit(u) * weights.reduce((sum, w) => sum + w, 0);
  for (let i = 0; i < weights.length; i++) { remaining -= weights[i]; if (remaining < 0) return i; }
  return weights.length - 1;
}
export function equipmentLook(L, role, team = 0) {
  const crestRoll = unit((L.crestScale - 0.75) / 0.55);
  const buildRoll = unit((L.belly - 0.95) / 0.23);
  const shoulderRoll = unit((L.shoulder - 0.92) / 0.22);
  if (team === 0 && L.helm === 1 && L.crest) L.helmProfile = 'galea';
  L.weaponVariant = weightedIndex(crestRoll, [5, 3, 2]);
  L.armorKind = weightedIndex(buildRoll, ARMOUR[role] || ARMOUR.rider);
  L.helmGuard = L.helm ? weightedIndex(shoulderRoll, [4, 3, 3]) : 0;
  if (L.armorKind === 0) L.armor = L.tunic;
  else if (L.armorKind === 1) L.armor = L.wood.map(v => v * 0.85);
  else if (L.armorKind === 2) L.armor = L.metal.map(v => v * 0.78);
  L.armorBase = L.armor;
  L.armorTrim = L.armor.map(v => v * 0.7);
  L.shieldWear = shoulderRoll;
  L.shieldBoss = L.shieldRim.map((v, i) => v * (1 - crestRoll * 0.25) + L.wood[i] * crestRoll * 0.25);
  return L;
}
