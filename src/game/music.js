// Background music and phone vibration. All synthesized in code (no files):
// an ambient drone with filtered wind, plus a heartbeat drum during boss fights that
// speeds up when the boss enrages. Sound effects live in sfx.js; this only adds the score.
// Phones only allow audio after the first tap, so everything starts on the first touch.

const KEY = "ashen-depths-music";

function loadSettings() {
  try { return { music: true, vibrate: true, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; }
  catch { return { music: true, vibrate: true }; }
}

export class Music {
  constructor() {
    this.settings = loadSettings();
    this.mood = "calm";
    this.beatT = 0;
    const unlock = () => this.start();
    for (const ev of ["pointerdown", "keydown"]) window.addEventListener(ev, unlock, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend().catch(() => {}); else this.ctx.resume().catch(() => {});
    });
  }

  set(key, on) {
    this.settings[key] = on;
    try { localStorage.setItem(KEY, JSON.stringify(this.settings)); } catch { /* ignore */ }
    if (key === "music") { if (on) this.start(); this.apply(); }
  }

  start() {
    if (!this.settings.music) return;
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { this.ctx = new AC(); } catch { return; }
    const c = this.ctx;
    this.bus = c.createGain(); this.bus.gain.value = 0; this.bus.connect(c.destination);
    const len = c.sampleRate;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // Ambient: three slow detuned drones and filtered wind.
    const drone = (f, detune) => {
      const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.detune.value = detune;
      const fl = c.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = 260; fl.Q.value = 3;
      const lfo = c.createOscillator(); lfo.frequency.value = 0.05 + Math.random() * 0.05;
      const lg = c.createGain(); lg.gain.value = 120; lfo.connect(lg); lg.connect(fl.frequency);
      const g = c.createGain(); g.gain.value = 0.045;
      o.connect(fl); fl.connect(g); g.connect(this.bus); o.start(); lfo.start();
    };
    drone(55, -8); drone(82.4, 6); drone(110, 3);
    const wind = c.createBufferSource(); wind.buffer = this.noise; wind.loop = true;
    const wf = c.createBiquadFilter(); wf.type = "bandpass"; wf.frequency.value = 500; wf.Q.value = 0.6;
    const wl = c.createOscillator(); wl.frequency.value = 0.08; const wlg = c.createGain(); wlg.gain.value = 300; wl.connect(wlg); wlg.connect(wf.frequency);
    const wg = c.createGain(); wg.gain.value = 0.035;
    wind.connect(wf); wf.connect(wg); wg.connect(this.bus); wind.start(); wl.start();
    this.apply();
    setInterval(() => this.tickDrums(), 100);
  }

  apply() {
    if (!this.ctx) return;
    this.bus.gain.setTargetAtTime(this.settings.music ? 0.6 : 0, this.ctx.currentTime, 0.5);
  }

  // calm | boss | enraged
  setMood(mood) { this.mood = mood; }

  vibrate(ms) {
    if (!this.settings.vibrate) return;
    try { navigator.vibrate?.(ms); } catch { /* ignore */ }
  }

  tone(f, f2, t, v, delay) {
    const c = this.ctx, now = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(f, now);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, now + t);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(v, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, now + t);
    o.connect(g); g.connect(this.bus);
    o.start(now); o.stop(now + t + 0.05);
  }

  hiss(t, v, f, delay) {
    const c = this.ctx, now = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const fl = c.createBiquadFilter(); fl.type = "bandpass"; fl.Q.value = 0.8; fl.frequency.value = f;
    const g = c.createGain(); g.gain.setValueAtTime(v, now); g.gain.exponentialRampToValueAtTime(0.0001, now + t);
    s.connect(fl); fl.connect(g); g.connect(this.bus);
    s.start(now, Math.random() * 0.5); s.stop(now + t + 0.05);
  }

  // Boss fights: a heartbeat drum, faster with a pulse on top once the boss enrages.
  tickDrums() {
    if (!this.ctx || this.ctx.state !== "running" || !this.settings.music || this.mood === "calm") { this.nextBeat = undefined; return; }
    const c = this.ctx, bpm = this.mood === "enraged" ? 132 : 104, step = 60 / bpm;
    if (this.nextBeat === undefined || this.nextBeat < c.currentTime) this.nextBeat = c.currentTime + 0.05;
    while (this.nextBeat < c.currentTime + 0.25) {
      const t = this.nextBeat - c.currentTime, beat = this.beatT++ % 4;
      this.tone(75, 35, 0.3, beat === 0 ? 0.5 : 0.32, t);
      if (beat === 2) this.hiss(0.12, 0.14, 1800, t);
      if (this.mood === "enraged") this.tone(beat % 2 ? 110 : 82.4, 0, 0.12, 0.08, t);
      this.nextBeat += step;
    }
  }
}

export const music = new Music();
