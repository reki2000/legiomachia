// Web Audio plumbing shared by the sound effects (sound.js) and the music
// voices (music.js). Breakpoint lists are [value, time, curve] with curve
// 'l' (linear ramp), 'e' (exponential ramp) or none (set).
import { cosmeticRand } from '../util.js'; // noise offsets are audio dressing only

export function ramp(param, pts) {
  for (const [v, t, c] of pts) {
    if (c === 'e') param.exponentialRampToValueAtTime(v, t);
    else if (c === 'l') param.linearRampToValueAtTime(v, t);
    else param.setValueAtTime(v, t);
  }
  return param;
}
export function gain(ctx, v, dest) {
  const g = ctx.createGain(); g.gain.value = v;
  if (dest) g.connect(dest);
  return g;
}
// a gain node into dest shaped by the breakpoints
export function env(ctx, dest, pts) {
  const g = gain(ctx, 1, dest); ramp(g.gain, pts);
  return g;
}
export function filter(ctx, type, f, q = 1) {
  const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q;
  return b;
}
// an oscillator into dest, playing from t to end
export function osc(ctx, type, f, dest, t, end, detune = 0) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune;
  o.connect(dest); o.start(t); o.stop(end);
  return o;
}
// filtered noise into dest: a decaying burst, or (loop) a source shaped by envPts
export function noise(ctx, buf, dest, t, end, gainPts, type, f, q, rate = 1, loop = false) {
  const s = ctx.createBufferSource(); s.buffer = buf; s.loop = loop; s.playbackRate.value = rate;
  s.connect(filter(ctx, type, f, q)).connect(env(ctx, dest, gainPts));
  if (loop) s.start(t); else s.start(t, cosmeticRand() * 1.5);
  s.stop(end);
}
export function noiseBurst(ctx, buf, dest, t, dur, g, f, q, type, rate = 1) {
  noise(ctx, buf, dest, t, t + dur + 0.05, [[g, t], [0.001, t + dur, 'e']], type, f, q, rate);
}
