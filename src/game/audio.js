// All sound is made in code with the Web Audio API, so there are no sound files to ship.
// Short synthesized effects for combat plus a slow ambient drone that turns into a
// pounding pulse during boss fights. Phones only allow audio after the first tap,
// so the audio context is created lazily on the first touch or key press.

const KEY = "ashen-depths-audio";

function loadSettings() {
  try { return { sound: true, music: true, vibrate: true, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; }
  catch { return { sound: true, music: true, vibrate: true }; }
}

export class SoundSystem {
  constructor() {
    this.settings = loadSettings();
    this.last = {};
    this.mood = "calm";
    const unlock = () => this.start();
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
  }

  set(key, on) {
    this.settings[key] = on;
    try { localStorage.setItem(KEY, JSON.stringify(this.settings)); } catch { /* ignore */ }
    if (key === "music") this.applyMusic();
  }

  start() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = 0.55; this.master.connect(ctx.destination);
    this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = 0.9; this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain(); this.musicBus.gain.value = 0; this.musicBus.connect(this.master);
    // One second of white noise, reused by every noisy sound.
    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.startMusic();
  }

  // Pause everything when the app goes to the background.
  suspend(on) { if (!this.ctx) return; on ? this.ctx.suspend() : this.ctx.resume(); }

  vibrate(ms) {
    if (!this.settings.vibrate) return;
    try { navigator.vibrate?.(ms); } catch { /* ignore */ }
  }

  // ---------------- building blocks ----------------
  tone({ type = "sine", f = 440, f2 = null, t = 0.15, v = 0.3, at = 0.005, delay = 0, bus = this.sfxBus }) {
    const c = this.ctx, now = c.currentTime + delay;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, now);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), now + t);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(v, now + at);
    g.gain.exponentialRampToValueAtTime(0.0001, now + t);
    o.connect(g); g.connect(bus);
    o.start(now); o.stop(now + t + 0.05);
  }

  hiss({ t = 0.2, v = 0.3, f = 1200, f2 = null, q = 0.8, kind = "bandpass", delay = 0, bus = this.sfxBus }) {
    const c = this.ctx, now = c.currentTime + delay;
    const s = c.createBufferSource(); s.buffer = this.noise;
    s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const fl = c.createBiquadFilter(); fl.type = kind; fl.Q.value = q; fl.frequency.setValueAtTime(f, now);
    if (f2) fl.frequency.exponentialRampToValueAtTime(Math.max(30, f2), now + t);
    const g = c.createGain();
    g.gain.setValueAtTime(v, now); g.gain.exponentialRampToValueAtTime(0.0001, now + t);
    s.connect(fl); fl.connect(g); g.connect(bus);
    s.start(now, Math.random() * 0.5); s.stop(now + t + 0.05);
  }

  // ---------------- effects ----------------
  play(name, gap = 0.04) {
    if (!this.ctx || !this.settings.sound || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    if (now - (this.last[name] || -1) < gap) return; // don't stack the same sound 20 times in one frame
    this.last[name] = now;
    const r = (a, b) => a + Math.random() * (b - a);
    switch (name) {
      case "swing": this.hiss({ t: 0.12, v: 0.22, f: 2600, f2: 700, q: 1.2 }); break;
      case "shoot": this.hiss({ t: 0.1, v: 0.16, f: 3200, f2: 1800, q: 2 }); this.tone({ type: "triangle", f: r(700, 800), f2: 300, t: 0.08, v: 0.08 }); break;
      case "magic": this.tone({ type: "sine", f: r(500, 600), f2: 1400, t: 0.25, v: 0.15 }); this.tone({ type: "triangle", f: r(900, 1000), f2: 2000, t: 0.2, v: 0.06, delay: 0.03 }); break;
      case "hit": this.hiss({ t: 0.07, v: 0.3, f: 900, q: 1 }); this.tone({ type: "square", f: r(150, 190), f2: 60, t: 0.08, v: 0.1 }); break;
      case "crit": this.hiss({ t: 0.1, v: 0.35, f: 1600, q: 1 }); this.tone({ type: "sawtooth", f: 320, f2: 90, t: 0.14, v: 0.14 }); this.tone({ type: "sine", f: 1300, t: 0.12, v: 0.08 }); break;
      case "hurt": this.tone({ type: "sawtooth", f: 220, f2: 80, t: 0.18, v: 0.18 }); this.hiss({ t: 0.12, v: 0.25, f: 500, q: 0.7 }); break;
      case "kill": this.hiss({ t: 0.25, v: 0.25, f: 1400, f2: 200, q: 0.6 }); this.tone({ type: "triangle", f: 300, f2: 70, t: 0.22, v: 0.12 }); break;
      case "boom": this.hiss({ t: 0.6, v: 0.5, f: 800, f2: 60, kind: "lowpass", q: 0.5 }); this.tone({ type: "sine", f: 90, f2: 30, t: 0.5, v: 0.45 }); break;
      case "slam": this.tone({ type: "sine", f: 70, f2: 25, t: 0.5, v: 0.6 }); this.hiss({ t: 0.35, v: 0.35, f: 400, f2: 80, kind: "lowpass" }); break;
      case "roar": for (let i = 0; i < 3; i++) this.tone({ type: "sawtooth", f: 85 + i * 7, f2: 55, t: 1.1, v: 0.12, at: 0.1 }); this.hiss({ t: 1.0, v: 0.2, f: 600, f2: 200, q: 0.5 }); break;
      case "chain": for (let i = 0; i < 6; i++) this.tone({ type: "square", f: r(1800, 2600), t: 0.04, v: 0.05, delay: i * 0.05 }); break;
      case "gold": this.tone({ type: "triangle", f: 1320, t: 0.08, v: 0.07 }); this.tone({ type: "triangle", f: 1760, t: 0.1, v: 0.06, delay: 0.05 }); break;
      case "ember": this.tone({ type: "sine", f: 880, f2: 1320, t: 0.15, v: 0.06 }); break;
      case "item": [523, 659, 784].forEach((f, i) => this.tone({ type: "triangle", f, t: 0.18, v: 0.1, delay: i * 0.06 })); break;
      case "rare": [523, 659, 784, 1047].forEach((f, i) => this.tone({ type: "triangle", f, t: 0.3, v: 0.12, delay: i * 0.07 })); this.tone({ type: "sine", f: 2093, t: 0.6, v: 0.05, delay: 0.3 }); break;
      case "level": [392, 523, 659, 784, 1047].forEach((f, i) => this.tone({ type: "square", f, t: 0.22, v: 0.06, delay: i * 0.08 })); break;
      case "heal": this.tone({ type: "sine", f: 440, f2: 880, t: 0.35, v: 0.12 }); this.tone({ type: "sine", f: 660, f2: 1320, t: 0.35, v: 0.06, delay: 0.05 }); break;
      case "fire": this.hiss({ t: 0.9, v: 0.25, f: 700, q: 0.4, kind: "lowpass" }); this.tone({ type: "sine", f: 110, f2: 220, t: 0.8, v: 0.12 }); break;
      case "card": this.hiss({ t: 0.06, v: 0.2, f: 4000, q: 2 }); this.tone({ type: "triangle", f: 990, t: 0.1, v: 0.08, delay: 0.04 }); break;
      case "door": this.tone({ type: "square", f: 55, f2: 40, t: 0.6, v: 0.3 }); this.hiss({ t: 0.5, v: 0.3, f: 300, kind: "lowpass" }); break;
      case "victory": [392, 494, 587, 784].forEach((f, i) => this.tone({ type: "triangle", f, t: 0.6, v: 0.12, delay: i * 0.12 })); break;
      case "death": this.tone({ type: "sawtooth", f: 330, f2: 55, t: 1.6, v: 0.2, at: 0.02 }); this.tone({ type: "sine", f: 165, f2: 40, t: 1.8, v: 0.25 }); break;
      case "chest": this.tone({ type: "square", f: 180, f2: 260, t: 0.25, v: 0.08 }); this.hiss({ t: 0.2, v: 0.15, f: 1200 }); break;
      case "shrine": this.tone({ type: "sine", f: 196, t: 1.2, v: 0.15, at: 0.2 }); this.tone({ type: "sine", f: 294, t: 1.2, v: 0.1, at: 0.25 }); break;
      case "click": this.tone({ type: "triangle", f: 1200, t: 0.04, v: 0.05 }); break;
    }
  }

  // ---------------- music ----------------
  // Ambient: two slow detuned drones and filtered wind. Boss: adds a heartbeat drum
  // and a low pulse that speeds up when the boss enrages.
  startMusic() {
    const c = this.ctx, bus = this.musicBus;
    const drone = (f, detune) => {
      const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; o.detune.value = detune;
      const fl = c.createBiquadFilter(); fl.type = "lowpass"; fl.frequency.value = 260; fl.Q.value = 3;
      const lfo = c.createOscillator(); lfo.frequency.value = 0.05 + Math.random() * 0.05;
      const lg = c.createGain(); lg.gain.value = 120; lfo.connect(lg); lg.connect(fl.frequency);
      const g = c.createGain(); g.gain.value = 0.07;
      o.connect(fl); fl.connect(g); g.connect(bus); o.start(); lfo.start();
    };
    drone(55, -8); drone(82.4, 6); drone(110, 3);
    const wind = c.createBufferSource(); wind.buffer = this.noise; wind.loop = true;
    const wf = c.createBiquadFilter(); wf.type = "bandpass"; wf.frequency.value = 500; wf.Q.value = 0.6;
    const wl = c.createOscillator(); wl.frequency.value = 0.08; const wlg = c.createGain(); wlg.gain.value = 300; wl.connect(wlg); wlg.connect(wf.frequency);
    const wg = c.createGain(); wg.gain.value = 0.05;
    wind.connect(wf); wf.connect(wg); wg.connect(bus); wind.start(); wl.start();
    this.beatT = 0;
    this.applyMusic();
    // Drum scheduler for boss fights.
    setInterval(() => this.tickDrums(), 100);
  }

  setMood(mood) { this.mood = mood; }

  tickDrums() {
    if (!this.ctx || this.ctx.state !== "running" || !this.settings.music || this.mood === "calm") return;
    const c = this.ctx, bpm = this.mood === "enraged" ? 132 : 104, step = 60 / bpm;
    if (this.nextBeat === undefined || this.nextBeat < c.currentTime) this.nextBeat = c.currentTime + 0.05;
    while (this.nextBeat < c.currentTime + 0.25) {
      const t = this.nextBeat - c.currentTime, beat = (this.beatT++ % 4);
      this.tone({ type: "sine", f: 75, f2: 35, t: 0.3, v: beat === 0 ? 0.5 : 0.32, delay: t, bus: this.musicBus });
      if (beat === 2) this.hiss({ t: 0.12, v: 0.14, f: 1800, q: 0.8, delay: t, bus: this.musicBus });
      if (this.mood === "enraged") this.tone({ type: "square", f: beat % 2 ? 110 : 82.4, t: 0.12, v: 0.05, delay: t, bus: this.musicBus });
      this.nextBeat += step;
    }
  }

  applyMusic() {
    if (!this.ctx) return;
    this.musicBus.gain.setTargetAtTime(this.settings.music ? 0.8 : 0, this.ctx.currentTime, 0.5);
  }
}
