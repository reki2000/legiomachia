Head geometry budgets, compared with `60c9c85`.

Near counts below include the face and stated headpiece; optional guards, hair, beard and eyepatch are excluded unless stated. Complete soldier counts are also checked.

| Loadout | Before tris | After tris |
|---|---:|---:|
| Bare | 12 | 14 |
| Bare + hair | 24 | 26 |
| Bare + beard | 24 | 14 |
| Bare + hair + beard | 36 | 26 |
| Plain bowl | 44 | 38 |
| Galea + arched crest | 56 | 66 |
| Centurion transverse fan | 56 | 66 |
| Corinthian | 56 | 46 |
| Corinthian + arched crest | 56 | 66 |
| Jingasa | 44 | 30 |
| Kabuto | 56 | 48 |
| Officer kabuto + crescent | 68 | 64 |
| Nasal cone | 44 | 40 |
| Great helm | 44 | 46 |
| Kettle | 44 | 38 |
| Turban | 44 | 38 |
| Fur-rimmed pointed crown | 44 | 38 |
| Elite feather fan + hair | 24 | 30 |

Each near loadout stays at or below `floor(1.30 * before)`. Clean bald elites omit the feather fan to respect the 15-triangle bare-head cap. Hair uses 12 tris; beard reuses seven jaw faces, adding none. The open bowl uses 24 tris; integrated guards use 8 more and an eligible arched/transverse crest uses 20. The large crescent uses 16. Colours use existing seeded look values without new random draws.

Ordinary middle/far counts remain unchanged: bare face 12 → 12; face + type-2 helmet 56 → 44; other helmeted faces 44 → 44. Ordinary crests disappear past 65 units. Marked commanders (`bigCrest && crest && helm`) keep their full head profile and ornament through the middle tier (65–170 units); their head budget permits **at most 22 additional middle triangles**. Past 170 units, living units use the original coarse face and crown without ornaments.

Commander counts compared with the merged head update (`544193d`), without optional eyepatches:

| Commander head | Near before → after | Middle before → after | Far before → after |
|---|---:|---:|---:|
| Centurion transverse fan | 54 → 66 | 44 → 66 | 44 → 44 |
| Greek arched crest | 54 → 66 | 44 → 66 | 44 → 44 |
| Officer crescent maedate | 52 → 64 | 44 → 64 | 44 → 44 |
| Other crested bowl | 46 → 58 | 44 → 58 | 44 → 44 |

At size M, seed 7, the default deployment has 35 marked heads out of 1,842 human heads in field (+594 middle triangles), and 41 out of 1,720 in siege (+678 middle triangles). These are spawn/deployment counts, not speed measurements; captains as well as army commanders carry marks.

The centurion fan spans anatomical left/right, while the horsehair crest spans front/back with three curved panels. The crescent spans 68 cm, with both horns swept forward and 6 cm plate depth (26.4 cm total front/back span). Its 16 triangles and 64-triangle complete officer head are unchanged; the sweep preserves a broad gold silhouette from the side as well as front and three-quarter views. Ornament RGB still comes directly from `L.crest`; a 1.15 vertex-colour lift and gentle ornament-only emissive fill keep gold readable in shade. No simulation state or random stream changes.

Distant crowns still use the existing cylinder batch. Near and middle officer ornaments share one cached head-profile batch; there is no additional batch per LOD. The transverse fan is one new shared profile. No separate face, beard or emissive batches are added.

`node tools/head-check.mjs --csv=/tmp/heads-budget.csv` checks 6,552 seeded loadouts against the old emitter, all three LODs, decorated commander paths and their +22 middle limit, crest-axis/size checks, unchanged look random streams, turning mounted riders, tumbling ragdolls, crown/face clearance, geometry sharing and batch counts. The CSV records exact head and complete soldier triangle counts for each era/role/team/seed/LOD.
