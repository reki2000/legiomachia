// Shared army assembly used by the default deployment and era overrides.
import { L } from '../i18n.js';
import { Agent, Regiment } from '../sim/world.js';
import { Army, Wing } from '../sim/command.js';
import { randRange } from '../util.js';
import { W_BANNER, SH_NONE } from '../anim/human.js';
import { K_INF, K_CAV, K_ENG, K_DOG, K_ELE, K_CHR, TYPES, commanderLook, TEAM_FLAG } from '../sim/defs.js';

export const WING = { R: L('右翼', 'Right wing'), C: L('中央', 'Centre'), L: L('左翼', 'Left wing'), Res: L('予備', 'Reserve') };
const WING_CMD = { R: L('右翼将', 'Right wing commander'), C: L('中央将', 'Centre commander'), L: L('左翼将', 'Left wing commander'), Res: L('予備将', 'Reserve commander') };

const SPACING = {
  sword: [1.35, 1.55], axe: [1.45, 1.65], mace: [1.45, 1.65], spear: [1.3, 1.5], pike: [1.3, 1.45],
  jav: [1.8, 1.9], sling: [1.8, 1.9], archer: [1.6, 1.7], xbow: [1.6, 1.7], engineer: [1.7, 1.8],
  cav: [3.2, 5.2], hcav: [3.6, 5.6], cata: [3.0, 5.0], camel: [3.4, 5.4], guard: [3.0, 4.8], officer: [3, 4], general: [3, 4],
  ele: [12, 10], chr: [7, 9], dog: [2.0, 2.2], ram: [8, 10], onager: [9, 9], wagon: [8, 9],
};

export class Builder {
  constructor(world, sq, S) {
    this.w = world; this.sq = sq; this.S = S;
    const fn = world.factionNames || [L('軍団', "Legion"), L('東方王国', "Eastern Kingdom")];
    this.armies = [new Army(0, fn[0]), new Army(1, fn[1])];
    world.armies = this.armies;
    this.wings = [{}, {}];
    this.cm = 1; // formations narrower (cm < 1) and deeper where the ground is tight
    this.narrow = false;
  }
  wing(team, key, role = 'line') {
    let w = this.wings[team][key];
    if (!w) { w = new Wing(this.armies[team], key, role); this.wings[team][key] = w; this.armies[team].wings.push(w); }
    return w;
  }
  reg(team, type, cols, rows, x, z, name, o = {}) {
    const w = this.w;
    // a fixed beast / chariot line still widens with the army (at least o.grow
    // wide); where the ground is tight (this.narrow) it stands three abreast
    if (o.grow) {
      cols = Math.max(o.grow, Math.round(cols * this.sq));
      if (this.narrow) [cols, rows] = [Math.min(cols, 3), Math.ceil(cols * rows / 3)];
    }
    const scale = o.fixed ? 1 : this.sq, cm = o.fixed ? 1 : this.cm;
    const c = Math.max(1, Math.round(cols * scale * cm));
    const r = Math.max(1, Math.round(rows * scale / cm));
    const facing = o.facing !== undefined ? o.facing : team === 0 ? 0 : Math.PI;
    // era-pack types fall back to kind-based spacing (foot 1.35/1.55,
    // horse 3.2/5.2, engines 8/9, beasts 10/10, dogs 2/2.2)
    const TT = TYPES[type];
    const [sx, sz] = SPACING[type] || (TT.kind === K_CAV ? [3.2, 5.2] : TT.kind === K_ENG ? [8, 9] : TT.kind === K_DOG ? [2.0, 2.2] : TT.kind === K_ELE || TT.kind === K_CHR ? [10, 10] : [1.35, 1.55]);
    const q = o.q !== undefined ? o.q : 0.5;
    const R = w.addRegiment(new Regiment(w, team, type, c, sx, sz, x, z, facing, name, q));
    if (TYPES[type] && TYPES[type].feigned) R.feigned = true;
    const p = { x: 0, z: 0 };
    for (let i = 0; i < c * r; i++) {
      const a = new Agent(team, type, R, q);
      R.slotPos(i, p);
      a.x = p.x + randRange(-0.12, 0.12); a.z = p.z + randRange(-0.12, 0.12);
      a.heading = facing + randRange(-0.08, 0.08);
      a.slot = i;
      w.addAgent(a);
      R.agents.push(a);
    }
    R.initial = R.agents.length;
    R.pairBuddies();
    R.cx = x; R.cz = z; R.alive = R.initial;
    R.slotMap = R.agents.slice();
    // captain in the middle of the front rank, standard bearer behind him
    if (R.agents.length >= 8 && (R.kind === K_INF || R.kind === K_CAV)) {
      const cap = R.agents[Math.floor(c / 2)];
      cap.captain = true; cap.rank = 1;
      cap.baseMorale += 0.15; cap.morale = cap.baseMorale;
      if (cap.kind === K_INF) commanderLook(cap.look, team, 0);
      else commanderLook(cap.crew[0].look, team, 0);
      R.captain = cap;
      if (R.kind === K_INF && R.agents.length >= 16 && r >= 2) {
        const b = R.agents[Math.floor(c / 2) + c];
        b.bearer = true; b.weapon = W_BANNER; b.shield = SH_NONE; b.look.flag = TEAM_FLAG[team];
        R.bearer = b;
      }
    }
    const wing = this.wing(team, o.wing || L('中央', "Centre"), o.role);
    wing.regs.push(R); R.wing = wing;
    return R;
  }
  officer(team, wingKey, x, z, name) {
    const R = this.reg(team, 'officer', 1, 1, x, z, name, { fixed: true, wing: wingKey, q: 0.9 });
    const a = R.agents[0];
    a.rank = 2; commanderLook(a.crew[0].look, team, 1);
    this.wing(team, wingKey).commander = a;
    a.px = x; a.pz = z;
    return a;
  }
  // standard wing commanders: entries [wingKey ('R' | 'C' | 'L' | 'Res'), x, z], in order
  officers(team, ...entries) {
    for (const [k, x, z] of entries) this.officer(team, WING[k], x, z, WING_CMD[k]);
  }
  general(team, x, z, guards) {
    const R = this.reg(team, 'general', 1, 1, x, z, L('総大将', "General"), { fixed: true, wing: L('本陣', "Headquarters"), q: 1 });
    const a = R.agents[0];
    a.rank = 3; commanderLook(a.crew[0].look, team, 2);
    a.px = x; a.pz = z;
    this.armies[team].general = a;
    const dir = team === 0 ? -1 : 1;
    const G = this.reg(team, 'guard', guards, 1, x, z + dir * 7, L('親衛隊', "Guards"), { fixed: true, wing: L('本陣', "Headquarters"), q: 0.95 });
    G.follow = a;
    this.armies[team].guard = G;
    return a;
  }
}

