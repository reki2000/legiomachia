Head geometry budgets, compared with `60c9c85`.

Near counts below include the face and stated headpiece; optional guards, hair, beard and eyepatch are excluded unless stated. Complete soldier counts are also checked.

| Loadout | Before tris | After tris |
|---|---:|---:|
| Bare | 12 | 14 |
| Bare + hair | 24 | 26 |
| Bare + beard | 24 | 14 |
| Bare + hair + beard | 36 | 26 |
| Plain bowl | 44 | 38 |
| Galea + crest | 56 | 54 |
| Corinthian | 56 | 46 |
| Corinthian + crest | 56 | 54 |
| Jingasa | 44 | 30 |
| Kabuto | 56 | 48 |
| Officer kabuto | 68 | 52 |
| Nasal cone | 44 | 40 |
| Great helm | 44 | 46 |
| Kettle | 44 | 38 |
| Turban | 44 | 38 |
| Fur-rimmed pointed crown | 44 | 38 |
| Elite feather fan + hair | 24 | 30 |

Each near loadout stays at or below `floor(1.30 * before)`. Clean bald elites omit the feather fan to respect the 15-triangle bare-head cap. Hair uses 12 tris; beard reuses seven jaw faces, adding none. The open bowl uses 24 tris; integrated guards use 8 more and an eligible crest uses 8. Colours use existing seeded look values without new random draws.

Middle/far: bare face 12 → 12; face + type-2 helmet 56 → 44; other helmeted faces 44 → 44. Ornaments disappear past 65 units; past 170 only the crown outline and original coarse face remain. Distant crowns deform instances in the existing cylinder batch, adding no draw calls. Near geometry is cached and shared; exactly one additional batch per head profile, including plain/crested variants, with no separate face or beard batches.

`node tools/head-check.mjs --csv=/tmp/heads-budget.csv` checks 6,552 seeded loadouts against the old emitter, all three LODs, unchanged look random streams, turning mounted riders, tumbling ragdolls, crown/face clearance, geometry sharing and batch counts. The CSV records exact head and complete soldier triangle counts for each era/role/team/seed/LOD.
