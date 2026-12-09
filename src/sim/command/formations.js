import { rand } from '../../util.js';

export class Army {
  constructor(team, name) {
    this.team = team; this.name = name;
    this.general = null; this.guard = null;
    this.wings = [];
    this.posture = 'attack';
    this.fwdX = 0; this.fwdZ = team === 0 ? 1 : -1;
  }
}
export class Wing {
  constructor(army, name, role = 'line') {
    this.army = army; this.name = name; this.role = role; // line | reserve | flank
    this.commander = null; this.regs = [];
    this.committed = role !== 'reserve';
    this.aiT = rand();
    this.cx = 0; this.cz = 0;
  }
}
