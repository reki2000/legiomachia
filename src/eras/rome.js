// The default era pack: Rome vs the Eastern Kingdom, the standard game.
// An identity mapping (no unit overlays, the standard scenario, no stage
// reskins, the family BGM tracks), so other packs never move the Rome
// snapshot (tools/baseline.json).
import { L } from '../i18n.js';
import { deployRome } from './deploy_rome.js';

export const rome = {
  id: 'rome',
  name: L('古代ローマ', "Ancient Rome"),
  factions: [
    { name: L('軍団', "Legion"), names: 'rome0' },
    { name: L('東方王国', "Eastern Kingdom"), names: 'rome1' },
  ],
  types: {},        // overlays/additions onto defs.TYPES (none)
  weapons: {},      // overlays/additions onto defs.WEAPONS (none)
  scenario: deployRome,   // the standard field armies, for dream matchups
  arch: 'rome', reskin: {},       // stageId -> reskin key for the stage renderer (none)
  track: null,      // null = per-family tracks (the original behaviour)
};
