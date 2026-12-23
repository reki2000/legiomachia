// Procedural WebAudio sound: no assets. Metal clashes, horns, war cries,
// hoof rumble and arrow volleys, attenuated by distance to the camera.
import { Music } from './music.js';
import { trackFor } from './tracks.js';
import { cosmeticRand } from '../util.js'; // audio dressing only, never simulation
import { ramp, gain, env, filter, osc, noise, noiseBurst } from './synth.js';

export class Sound {
  constructor() {
    this.ctx = null;
    this.budget = {};
    this.rumbleLevel = 0;
    this.musicOn = false;
    this.rainLevel = 0;
    // music context from main ({ family, stage, weather, seed }): may arrive
    // before unlock() creates the Music, so it is stored and applied later
    this.musicContext = null;
    this._appliedTrackKey = null;
    // continuous music intensity bookkeeping
    this._intSmooth = null;
    this._prevKills = null;
    this._prevKillT = null;
    this._deathRate = 0;
  }
  // Store the stage/weather/seed context; apply it to the music when there is
  // one. A new track is only loaded when family/stage/seed actually change, so
  // a weather-only update does not restart the song.
  setMusicContext(ctxObj) {
    if (!ctxObj) return;
    this.musicContext = { ...(this.musicContext || {}), ...ctxObj };
    this.applyMusicContext();
  }
  applyMusicContext() {
    if (!this.music || !this.musicContext) return;
    const c = this.musicContext;
    if (c.family !== undefined || c.stage !== undefined || c.seed !== undefined) {
      const key = `${c.family || ''}|${c.stage || ''}|${c.seed ?? ''}`;
      if (key !== this._appliedTrackKey) {
        this._appliedTrackKey = key;
        this.music.setTrack(trackFor(c.family, c.stage, c.track), c.seed);
      }
    }
    if (c.weather) this.music.setWeatherMode(c.weather);
  }
  setWeatherMode(key) {
    this.musicContext = { ...(this.musicContext || {}), weather: key };
    if (this.music) this.music.setWeatherMode(key);
  }
  gameOver(win) {
    if (this.music) this.music.playJingle(win);
  }
  setRain(v) {
    this.rainLevel = v;
    if (this.rain) this.rain.gain.setTargetAtTime(v * 0.16, this.ctx.currentTime, 0.8);
  }
  setMusic(on) {
    this.musicOn = on;
    if (this.music) this.music.setEnabled(on);
  }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = gain(ctx, 0.55, ctx.destination);
    // shared noise buffer
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = cosmeticRand() * 2 - 1;
    this.noise = buf;
    this.music = new Music(ctx, buf, this.master);
    this.applyMusicContext();
    if (this.musicOn) this.music.setEnabled(true);
    // continuous beds of looped filtered noise: battle crowd, hooves, and the rain hiss
    const bed = (rate, type, f, v) => {
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.playbackRate.value = rate;
      const g = gain(ctx, v, this.master);
      src.connect(filter(ctx, type, f)).connect(g); src.start();
      return g;
    };
    this.bed = bed(1, 'lowpass', 420, 0);
    this.hoof = bed(0.5, 'lowpass', 90, 0);
    this.rain = bed(1.3, 'highpass', 1800, this.rainLevel * 0.16);
  }
  gainAt(data, camera) {
    if (!data || data.x === undefined && data.cx === undefined) return 0.6;
    const x = data.cx !== undefined ? data.cx : data.x, z = data.cz !== undefined ? data.cz : data.z;
    const d = Math.hypot(x - camera.position.x, z - camera.position.z, camera.position.y * 0.5);
    return Math.min(1, 18 / (d + 6));
  }
  allow(type, max) {
    const t = this.ctx.currentTime;
    const b = this.budget[type] || (this.budget[type] = { t: 0, n: 0 });
    if (t - b.t > 0.12) { b.t = t; b.n = 0; }
    if (b.n >= max) return false;
    b.n++; return true;
  }
  noiseBurst(g, dur, f, q, type = 'bandpass', delay = 0) {
    noiseBurst(this.ctx, this.noise, this.master, this.ctx.currentTime + delay, dur, g, f, q, type, 0.8 + cosmeticRand() * 0.4);
  }
  metal(g) {
    const ctx = this.ctx, t = ctx.currentTime;
    const base = 900 + cosmeticRand() * 1400;
    for (const m of [1, 2.76, 5.4]) osc(ctx, 'square', base * m, env(ctx, this.master, [[g * 0.05 / m, t], [0.0005, t + 0.25 / m + 0.05, 'e']]), t, t + 0.35);
    this.noiseBurst(g * 0.5, 0.08, 3500, 1.5);
  }
  horn(g, pitch = 110, dur = 2.2) {
    const ctx = this.ctx, t = ctx.currentTime, lp = filter(ctx, 'lowpass', 900);
    lp.connect(env(ctx, this.master, [[0, t], [g * 0.2, t + 0.25, 'l'], [g * 0.2, t + dur - 0.4], [0, t + dur, 'l']]));
    for (const [m, det] of [[1, 0], [1.5, 3], [2, -4]]) ramp(osc(ctx, 'sawtooth', pitch * m, lp, t, t + dur + 0.1, det).frequency, [[pitch * m * 0.94, t], [pitch * m, t + 0.3, 'l']]);
  }
  cry(g) {
    // many voices shouting: detuned formant-filtered noise swell
    const ctx = this.ctx, t = ctx.currentTime;
    for (const f of [520, 900, 1400]) noise(ctx, this.noise, this.master, t, t + 2.7, [[0, t], [g * 0.5, t + 0.5, 'l'], [0, t + 2.6, 'l']], 'bandpass', f, 4, 1, true);
  }
  trumpet(g) {
    const ctx = this.ctx, t = ctx.currentTime, bp = filter(ctx, 'bandpass', 1100, 2);
    bp.connect(env(ctx, this.master, [[0, t], [g * 0.35, t + 0.1, 'l'], [0, t + 1.2, 'l']]));
    ramp(osc(ctx, 'sawtooth', 380, bp, t, t + 1.3).frequency, [[380, t], [620, t + 0.3, 'l'], [480, t + 1.1, 'l']]);
  }
  event(type, data, camera) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const g = this.gainAt(data, camera);
    switch (type) {
      case 'start': this.horn(0.9, 98, 2.8); setTimeout(() => this.ctx && this.horn(0.6, 131, 2.0), 900); break;
      case 'charge': if (this.allow('charge', 1)) { this.cry(g * 1.5); if (data.team === 1) this.horn(g, 147, 1.6); } break;
      case 'volley': if (this.allow('volley', 1)) this.noiseBurst(g * 0.6, 1.2, 2500, 0.7, 'highpass', 0.4); break;
      case 'block': case 'clash': if (g > 0.08 && this.allow('metal', 3)) this.metal(g); break;
      case 'hurt': case 'death': if (g > 0.1 && this.allow('hit', 3)) this.noiseBurst(g * 0.5, 0.12, 300, 1.2); break;
      case 'crash': if (this.allow('crash', 2)) { this.noiseBurst(g * 1.2, 0.35, 160, 0.8, 'lowpass'); this.metal(g * 0.5); } break;
      case 'impale': case 'mountdeath': if (this.allow('md', 2)) this.noiseBurst(g, 0.5, 120, 0.7, 'lowpass'); break;
      case 'thud': if (this.allow('thud', 2)) this.noiseBurst(g * 1.3, 0.4, 80, 0.7, 'lowpass'); break;
      case 'trumpet': if (this.allow('trumpet', 1)) this.trumpet(g); break;
      case 'gatehit': if (this.allow('gate', 1)) { this.noiseBurst(g * 1.6, 0.6, 70, 0.8, 'lowpass'); this.noiseBurst(g * 0.6, 0.2, 400, 1); } break;
      case 'gatebreak': this.noiseBurst(1.2, 1.5, 90, 0.6, 'lowpass'); this.cry(0.8); if (this.music) this.music.stinger('gatebreak'); break;
      case 'reinforce': if (this.music) this.music.stinger('reinforce'); break;
      case 'bridge': this.noiseBurst(1.0, 2.0, 200, 0.5, 'lowpass'); break;
      case 'rock': if (this.allow('rock', 2)) this.noiseBurst(g * 1.4, 0.5, 90, 0.7, 'lowpass'); break;
      case 'bombard': if (this.allow('bombard', 1)) { this.noiseBurst(g * 2.2, 1.6, 60, 0.6, 'lowpass'); this.noiseBurst(g, 0.25, 500, 0.7, 'lowpass'); } break;
      case 'rocketvolley': if (this.allow('rockets', 1)) this.noiseBurst(g * 1.2, 1.8, 1900, 0.8, 'bandpass', 0.3); break;
      case 'trebuchet': if (this.allow('onager', 1)) this.noiseBurst(g, 0.5, 180, 1, 'lowpass'); break;
      case 'firepot': if (this.allow('firepot', 2)) { this.noiseBurst(g * 1.3, 0.6, 130, 0.7, 'lowpass'); this.noiseBurst(g * 0.5, 0.9, 1600, 0.6, 'bandpass'); } break;
      case 'walldrop': if (data.kind === 'oil' && this.allow('oil', 1)) this.noiseBurst(g * 0.7, 1.2, 3200, 0.6, 'highpass', 0.2); break;
      case 'onager': if (this.allow('onager', 1)) this.noiseBurst(g * 0.8, 0.25, 250, 1.2); break;
      case 'sling': if (this.allow('sling', 2)) this.noiseBurst(g * 0.25, 0.15, 1800, 3); break;
      case 'javelin': if (this.allow('jav', 2)) this.noiseBurst(g * 0.3, 0.3, 900, 2, 'bandpass'); break;
      case 'work': if (g > 0.15 && this.allow('work', 2)) this.noiseBurst(g * 0.35, 0.06, 1400, 4); break;
      case 'bite': if (g > 0.15 && this.allow('bite', 2)) this.noiseBurst(g * 0.5, 0.12, 700, 3); break;
      case 'ladderfall': case 'fall': if (this.allow('fall', 2)) this.noiseBurst(g * 0.8, 0.3, 150, 0.8, 'lowpass'); break;
      case 'generaldeath': this.horn(0.5, 82, 2.4); if (this.music) this.music.stinger('generaldeath'); break;
      case 'officerdeath': this.horn(0.5, 82, 2.4); break;
      case 'reserve': this.horn(0.5, 123, 1.5); break;
    }
  }
  update(dt, world, camera, ts) {
    if (!this.ctx) return;
    // ambient bed follows how much fighting / galloping is near the camera
    let fight = 0, gallop = 0;
    const cx = camera.position.x, cz = camera.position.z;
    const A = world.agents;
    for (let i = 0; i < A.length; i += 3) {
      const a = A[i];
      if (a.state !== 0) continue;
      const d = Math.hypot(a.x - cx, a.z - cz) + camera.position.y * 0.5;
      const w = 30 / (d + 30);
      if (a.target && a.tdist < 5) fight += w;
      if (a.kind !== 0 && Math.hypot(a.vx, a.vz) > 4) gallop += w * 4;
      else if (Math.hypot(a.vx, a.vz) > 3.5) gallop += w * 0.3;
    }
    // continuous music intensity: a base for the phase, plus how much fighting
    // is in earshot, plus the smoothed casualty rate, minus a dip while the
    // player's own regiments are routing. Smoothed again here so it breathes.
    if (world.kills && typeof world.time === 'number') {
      const kills = world.kills[0] + world.kills[1];
      if (this._prevKills === null) { this._prevKills = kills; this._prevKillT = world.time; }
      else if (world.time - this._prevKillT >= 0.5) {
        const raw = (kills - this._prevKills) / Math.max(0.001, world.time - this._prevKillT);
        this._deathRate = this._deathRate * 0.6 + raw * 0.4;
        this._prevKills = kills; this._prevKillT = world.time;
      }
    }
    let target = world.phase === 'battle' ? 0.45 : 0.18;
    target += Math.min(0.35, fight * 0.01);
    target += Math.min(0.2, this._deathRate * 0.02);
    if (world.regs) {
      let routs = 0;
      for (const r of world.regs) if (r.team === 0 && r.order === 'rout') routs++;
      target -= Math.min(0.2, routs * 0.05);
    }
    target = Math.min(1, Math.max(0, target));
    if (this._intSmooth === null) this._intSmooth = target;
    else this._intSmooth += (target - this._intSmooth) * Math.min(1, dt * 1.5);
    if (this.music) this.music.setIntensity(this._intSmooth);
    const k = Math.min(1, ts);
    this.bed.gain.value += (Math.min(0.5, fight * 0.006) * k - this.bed.gain.value) * Math.min(1, dt * 2);
    this.hoof.gain.value += (Math.min(1.2, gallop * 0.02) * k - this.hoof.gain.value) * Math.min(1, dt * 2);
    // random clashes proportional to fighting density
    if (ts > 0 && this.ctx.state === 'running' && cosmeticRand() < fight * dt * 0.15 * ts) this.metal(Math.min(0.6, 0.1 + fight * 0.004));
  }
}
