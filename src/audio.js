// Web Audio 합성 사운드 — 발걸음 · 급수 · 젤 · 부스트 · 구간 · 완주 팡파르 · 비/바람 앰비언스 · 가벼운 BGM
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfx = null;
    this.music = null;
    this.amb = null;
    this.muted = false;
    this.noiseBuf = null;
    this.ambNodes = {};
    this.weather = 'clear';
    this.musicOn = false;
    this._nextNote = 0;
    this._step = 0;
    this._bgmVol = 0.16;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(this.ctx.destination);
      this.sfx = this.ctx.createGain();
      this.sfx.gain.value = 0.7;
      this.sfx.connect(this.master);
      this.music = this.ctx.createGain();
      this.music.gain.value = this._bgmVol;
      this.music.connect(this.master);
      this.amb = this.ctx.createGain();
      this.amb.gain.value = 0.8;
      this.amb.connect(this.master);
      // 노이즈 버퍼
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      this._buildAmbience();
      this.setAmbience(this.weather);
    } catch (e) {
      this.ctx = null;
    }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.03);
  }

  _buildAmbience() {
    const c = this.ctx;
    const mkLoop = (type, freq, q) => {
      const src = c.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const f = c.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = c.createGain();
      g.gain.value = 0;
      src.connect(f);
      f.connect(g);
      g.connect(this.amb);
      src.start();
      return { src, f, g };
    };
    this.ambNodes.rain = mkLoop('bandpass', 2200, 0.55);
    this.ambNodes.wind = mkLoop('lowpass', 420, 0.4);
    this.ambNodes.hiss = mkLoop('highpass', 5200, 0.4);
  }

  setAmbience(weather) {
    this.weather = weather || 'clear';
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const set = (node, v) => node.g.gain.setTargetAtTime(v, t, 0.35);
    if (this.weather === 'rain') {
      set(this.ambNodes.rain, 0.36);
      set(this.ambNodes.wind, 0.2);
      set(this.ambNodes.hiss, 0.045);
      this.ambNodes.rain.f.frequency.setTargetAtTime(2000, t, 0.4);
    } else if (this.weather === 'snow') {
      set(this.ambNodes.rain, 0.0);
      set(this.ambNodes.wind, 0.42);
      set(this.ambNodes.hiss, 0.0);
      this.ambNodes.wind.f.frequency.setTargetAtTime(360, t, 0.4);
    } else {
      set(this.ambNodes.rain, 0.0);
      set(this.ambNodes.wind, 0.1);
      set(this.ambNodes.hiss, 0.0);
      this.ambNodes.wind.f.frequency.setTargetAtTime(480, t, 0.4);
    }
  }

  _tone(opts) {
    if (!this.ctx || !opts) return;
    const { type = 'sine', f0 = 440, f1 = null, t = 0, dur = 0.15, vol = 0.25, attack = 0.005, dest = null, curve = 'exp' } = opts;
    if (![f0, t, dur, vol, attack].every(Number.isFinite)) return;
    if (f1 != null && !Number.isFinite(f1)) f1 = null;
    const c = this.ctx;
    const now = Math.max(0, c.currentTime + t);
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, now);
    if (f1 != null) {
      if (curve === 'exp') o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), now + dur);
      else o.frequency.linearRampToValueAtTime(f1, now + dur);
    }
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g);
    g.connect(dest || this.sfx);
    o.start(now);
    o.stop(now + dur + 0.05);
  }

  _noise({ t = 0, dur = 0.1, vol = 0.2, type = 'bandpass', freq = 1200, q = 0.8, freq1 = null }) {
    if (!this.ctx) return;
    const c = this.ctx;
    const now = c.currentTime + t;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, now);
    if (freq1) f.frequency.exponentialRampToValueAtTime(freq1, now + dur);
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfx);
    src.start(now, Math.random() * 1.2, dur + 0.05);
  }

  // ── 효과음 ────────────────────────────────────
  step(intensity = 1) {
    if (!this.ctx) return;
    const v = 0.06 + 0.05 * Math.min(1, intensity);
    this._noise({ dur: 0.07, vol: v, type: 'lowpass', freq: 520 + Math.random() * 180, q: 0.6 });
    this._tone({ type: 'sine', f0: 95 + Math.random() * 20, f1: 55, dur: 0.08, vol: v * 1.5 });
  }
  jump() { this._tone({ type: 'triangle', f0: 320, f1: 640, dur: 0.16, vol: 0.16 }); }
  land() { this._noise({ dur: 0.08, vol: 0.14, type: 'lowpass', freq: 400 }); }
  pickupCup() {
    this._tone({ type: 'sine', f0: 880, dur: 0.1, vol: 0.2 });
    this._tone({ type: 'sine', f0: 1320, dur: 0.18, vol: 0.2, t: 0.07 });
  }
  pickupGel() {
    [660, 880, 1100, 1320].forEach((f, i) => this._tone({ type: 'triangle', f0: f, dur: 0.14, vol: 0.17, t: i * 0.055 }));
  }
  boost() {
    this._tone({ type: 'sawtooth', f0: 180, f1: 720, dur: 0.3, vol: 0.12 });
    this._noise({ dur: 0.35, vol: 0.18, type: 'bandpass', freq: 500, freq1: 3200, q: 0.8 });
  }
  hit() {
    this._tone({ type: 'square', f0: 160, f1: 60, dur: 0.22, vol: 0.22 });
    this._noise({ dur: 0.16, vol: 0.3, type: 'lowpass', freq: 700 });
  }
  section() {
    [523, 659, 784].forEach((f, i) => this._tone({ type: 'triangle', f0: f, dur: 0.32, vol: 0.17, t: i * 0.07 }));
  }
  beep(go = false) {
    if (go) {
      this._tone({ type: 'square', f0: 880, dur: 0.5, vol: 0.16 });
      this._tone({ type: 'sine', f0: 1320, dur: 0.5, vol: 0.12 });
    } else {
      this._tone({ type: 'square', f0: 440, dur: 0.16, vol: 0.13 });
    }
  }
  finish() {
    const notes = [523, 659, 784, 1047, 1319];
    notes.forEach((f, i) => {
      this._tone({ type: 'triangle', f0: f, dur: 0.5, vol: 0.2, t: i * 0.11 });
      this._tone({ type: 'sine', f0: f / 2, dur: 0.5, vol: 0.1, t: i * 0.11 });
    });
    this._noise({ dur: 0.7, vol: 0.12, type: 'highpass', freq: 4000, t: 0.45 });
  }
  click() { this._tone({ type: 'sine', f0: 620, f1: 820, dur: 0.07, vol: 0.12 }); }

  // ── 가벼운 BGM 루프 (신나는 아르페지오) ───────────────
  startMusic() { this.musicOn = true; this._nextNote = 0; }
  stopMusic() { this.musicOn = false; }
  updateMusic() {
    if (!this.ctx || !this.musicOn) return;
    try { this._tickMusic(); } catch (e) { /* 오디오 실패가 렌더 루프를 막지 않도록 */ }
  }
  _tickMusic() {
    const now = this.ctx.currentTime;
    if (this._nextNote < now) this._nextNote = now + 0.05;
    const eighth = 60 / 118 / 2; // 118 BPM 8분음표
    const chords = [
      [261.63, 329.63, 392.0, 523.25],   // C
      [392.0, 493.88, 587.33, 783.99],   // G
      [220.0, 261.63, 329.63, 440.0],    // Am
      [174.61, 220.0, 261.63, 349.23],   // F
    ];
    if (!Number.isFinite(this._nextNote)) this._nextNote = now + 0.05;
    if (this._nextNote < now) this._nextNote = now + 0.05;
    while (this._nextNote < now + 0.25) {
      const st = this._step;
      const bar = Math.floor(st / 8) % 4;
      const chord = chords[bar];
      const idx = st % 8;
      const tt = Math.max(0, this._nextNote - now);
      if (idx % 2 === 0) {
        const f = chord[(idx / 2) % chord.length] * 2;
        this._tone({ type: 'triangle', f0: f, dur: 0.28, vol: 0.3, t: tt, dest: this.music });
      }
      if (idx === 0 || idx === 4) {
        this._tone({ type: 'sine', f0: chord[0] / 2, dur: 0.42, vol: 0.55, t: tt, dest: this.music });
      }
      if (idx % 2 === 1) {
        // 하이햇
        this._hat(tt);
      }
      this._nextNote += eighth;
      this._step++;
    }
  }
  _hat(t) {
    const c = this.ctx;
    const now = c.currentTime + t;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7000;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    src.connect(f);
    f.connect(g);
    g.connect(this.music);
    src.start(now, Math.random() * 1.5, 0.08);
  }
}
