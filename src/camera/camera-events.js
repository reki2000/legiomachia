// Event selection for the cinematic director; state is owned by CameraRig.
import { isActive } from '../sim/world.js';

export class CameraEvents {
  pushEvent(type, ev, now) {
    // Merge nearby duplicates of the same event type within 28 m
    for (const q of this.events) {
      if (q.type === type && Math.hypot(q.x - ev.x, q.z - ev.z) < 28) {
        q.t = now;
        q.count = (q.count || 1) + 1;
        q.weight = Math.max(q.weight, ev.weight) + Math.min(2.0, 0.35);
        if (ev.subject) q.subject = ev.subject;
        if (ev.reg) q.reg = ev.reg;
        if (ev.gate) q.gate = ev.gate;
        q.x = (q.x + ev.x) * 0.5;
        q.z = (q.z + ev.z) * 0.5;
        return;
      }
    }
    this.events.push({ type, ...ev, t: now, count: 1 });
    if (this.events.length > 32) this.events.shift();
  }
  pruneEvents(now) {
    for (let i = this.events.length - 1; i >= 0; i--) {
      const e = this.events[i];
      if (now - e.t > e.ttl) this.events.splice(i, 1);
    }
  }
  subjectKey(a, reg) { return reg || (a && a.reg) || a || null; }
  isSubjectOnCooldown(key, now) {
    if (!key) return false;
    const until = this.subjectCooldown.get(key);
    return until !== undefined && until > now;
  }
  eventScore(e, now) {
    const age = Math.max(0, now - e.t);
    const fresh = Math.max(0.15, 1 - age / e.ttl);
    let sc = e.weight * fresh;
    // Penalize events for a subject that just hit its dwell cap (except gatebreak/generaldeath)
    if (e.type !== 'gatebreak' && e.type !== 'generaldeath') {
      const k = this.subjectKey(e.subject, e.reg);
      if (this.isSubjectOnCooldown(k, now)) sc *= 0.2;
    }
    return sc;
  }
  popBestEvent(now) {
    this.pruneEvents(now);
    let bi = -1, bs = 0;
    for (let i = 0; i < this.events.length; i++) {
      const s = this.eventScore(this.events[i], now);
      if (s > bs) { bs = s; bi = i; }
    }
    if (bi < 0) return null;
    const ev = this.events.splice(bi, 1)[0];
    ev.score = bs;
    return ev;
  }
  peekBestEvent(now) {
    this.pruneEvents(now);
    let best = null, bs = 0;
    for (const e of this.events) {
      const s = this.eventScore(e, now);
      if (s > bs) { bs = s; best = e; }
    }
    return best ? { ev: best, score: bs } : null;
  }
  // Pick a live agent associated with an event (subject, regiment member, or nearest active fighter).
  resolveEventAgent(ev, world) {
    if (ev.subject && ev.subject.state !== 4 && isActive(ev.subject)) return ev.subject;
    if (ev.reg && ev.reg.agents) {
      for (const m of ev.reg.agents) if (isActive(m)) return m;
    }
    let best = null, bd = 35;
    for (const a of world.agents) {
      if (!isActive(a)) continue;
      const d = Math.hypot(a.x - ev.x, a.z - ev.z);
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }
}
