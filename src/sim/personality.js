// Rare, visible decisions run on the existing infantry rescan, never a global scan.
import { ACT_BLOCK, SH_NONE } from '../anim/human.js';
import { isActive, S_DOWN, S_DEAD } from './agent.js';
const gap = { x: 0, z: 0 };

export function thinkPersonality(w, a) {
  const reg = a.reg;
  switch (a.behaviour) {
    case 'stalwart':
      if (a.shield !== SH_NONE && a.nearEnemy && a.hp > a.maxHp * 0.15 && a.stamina > 0.12) {
        if (reg.fleeFrac > 0.2 || reg.order === 'rout') {
          a.fleeing = false; a.morale = Math.max(a.morale, 0.15);
          a.coverX = a.x; a.coverZ = a.z; a.coverUntil = w.time + 1;
        }
      } else if (reg.order === 'rout') a.fleeing = true;
      break;
    case 'duellist':
      if (w.time >= a.behaviourAt) { a.feintReady = true; a.behaviourAt = w.time + 4; }
      break;
    case 'comrade': {
      if (a.fleeing || a.bearer || a.captain || a.skirmish || !reg.slotMap || w.time < a.behaviourAt) break;
      const cols = reg.effCols;
      // Four immediate formation neighbours, not a spatial query or a regiment sweep.
      for (let i = 0; i < 4; i++) {
        const slot = a.slot + (i === 0 ? -cols : i === 1 ? cols : i === 2 ? -1 : 1);
        if (slot < 0 || (i >= 2 && Math.floor(slot / cols) !== Math.floor(a.slot / cols))) continue;
        const friend = reg.slotMap[slot];
        if (!friend || friend === a) continue;
        const fallen = friend.state === S_DEAD || friend.state === S_DOWN;
        const wounded = isActive(friend) && friend.hp < friend.maxHp * 0.35 && !friend.fleeing;
        if (!fallen && !wounded) continue;
        reg.slotPos(friend.slot, gap);
        const dx = gap.x - a.x, dz = gap.z - a.z;
        if (dx * dx + dz * dz > 16) continue;
        // Cover the vacant slot, or stand just ahead of a wounded neighbour.
        a.coverX = fallen ? gap.x : friend.x + reg.cdx * 0.8;
        a.coverZ = fallen ? gap.z : friend.z + reg.cdz * 0.8;
        a.coverUntil = w.time + 2.5; a.behaviourAt = w.time + 3;
        if (a.shield !== SH_NONE) a.st.start(ACT_BLOCK, 0.6);
        break;
      }
      break;
    }
  }
}
