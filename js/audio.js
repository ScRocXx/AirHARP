// Plucked-string sound: Karplus–Strong rendered per pluck into cached buffers,
// a short pick transient, stereo placement, and a dark convolution room.

import { midiToFreq } from './scales.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class Harp {
  constructor() {
    this.ctx = null;
    this.cache = new Map();          // key -> AudioBuffer (LRU by re-insert)
    this.cacheMax = /Mobi|Android|iPhone|iPad/.test(navigator.userAgent) ? 28 : 48;
    this.voices = new Map();         // stringId -> voice
    this.live = [];                  // all voices, for the polyphony cap
  }

  // Must run inside a user gesture (click / tap).
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this._build();
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    // iOS: a silent one-sample buffer fully unlocks output.
    const b = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
    const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.ctx.destination); s.start();
  }

  get stream() { return this.recDest ? this.recDest.stream : null; }

  _build() {
    const c = this.ctx;
    this.master = c.createGain(); this.master.gain.value = 0.9;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 4;
    comp.attack.value = 0.003; comp.release.value = 0.25;
    this.master.connect(comp); comp.connect(c.destination);
    this.recDest = c.createMediaStreamDestination(); comp.connect(this.recDest);

    this.dry = c.createGain(); this.dry.gain.value = 0.9; this.dry.connect(this.master);
    const verb = c.createConvolver(); verb.buffer = this._room(3.2);
    const wet = c.createGain(); wet.gain.value = 0.34;
    this.send = c.createGain(); this.send.connect(verb); verb.connect(wet); wet.connect(this.master);
  }

  // Exponentially decaying stereo noise that darkens as it fades.
  _room(sec) {
    const c = this.ctx, sr = c.sampleRate, n = Math.floor(sec * sr), pre = Math.floor(0.014 * sr);
    const buf = c.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch); let lp = 0;
      for (let i = pre; i < n; i++) {
        const t = (i - pre) / sr, k = 0.55 + 0.42 * Math.min(1, t / sec);
        lp = lp * k + (Math.random() * 2 - 1) * (1 - k);
        d[i] = lp * Math.pow(1 - t / sec, 2.2) * 2.4;
      }
    }
    return buf;
  }

  _key(midi, vb, pb) { return `${midi}|${vb}|${pb}`; }

  _buffer(midi, vel, pos) {
    const vb = vel < 0.42 ? 0 : vel < 0.75 ? 1 : 2;
    const p = pos > 0.5 ? 1 - pos : pos;
    const pb = p < 0.17 ? 0 : p < 0.32 ? 1 : 2;
    const key = this._key(midi, vb, pb);
    let buf = this.cache.get(key);
    if (buf) { this.cache.delete(key); this.cache.set(key, buf); return buf; }
    buf = this._render(midiToFreq(midi), [0.3, 0.62, 0.95][vb], [0.11, 0.24, 0.42][pb]);
    this.cache.set(key, buf);
    if (this.cache.size > this.cacheMax) this.cache.delete(this.cache.keys().next().value);
    return buf;
  }

  _render(freq, vel, pos) {
    const sr = this.ctx.sampleRate;
    const t60 = clamp(9 * Math.pow(262 / freq, 0.5), 1.8, 11);
    const len = Math.ceil((Math.min(t60 * 0.8, 6.5) + 0.05) * sr);
    const buf = this.ctx.createBuffer(1, len, sr);
    const y = buf.getChannelData(0);

    const P = sr / freq, w0 = 2 * Math.PI * freq / sr;
    const loss = Math.pow(10, -3 / (freq * t60));          // wanted per-pass gain at the fundamental
    // Loop lowpass H(z) = (1-b) + b z^-1. Brighter when b is small; high notes
    // need a small b or the loop itself would kill them faster than `loss`.
    const mag = bb => Math.sqrt((1 - bb) ** 2 + bb * bb + 2 * bb * (1 - bb) * Math.cos(w0));
    let b = 0.5 - 0.22 * vel;
    while (b > 0.004 && mag(b) < loss * 1.00005) b *= 0.85;
    const g = Math.min(0.99998, loss / mag(b));
    // Exact phase delays at the fundamental so the pitch stays in tune.
    const pdH = Math.atan2(b * Math.sin(w0), (1 - b) + b * Math.cos(w0)) / w0;
    const R = P - pdH, Di = Math.floor(R) - 1, want = R - Di;   // allpass covers want ∈ [1, 2)
    const pdA = C => -Math.atan2(Math.sin(w0) * (C * C - 1), 2 * C + (C * C + 1) * Math.cos(w0)) / w0;
    let lo = -0.95, hi = 0.95, C = 0;
    for (let i = 0; i < 40; i++) { C = (lo + hi) / 2; if (pdA(C) > want) lo = C; else hi = C; }

    // Excitation: filtered noise, comb-notched at the pluck position.
    const N = Math.max(2, Math.round(P));
    const ex = new Float32Array(N);
    const k = 0.18 + 0.75 * vel; let lp = 0, mean = 0;
    for (let i = 0; i < N; i++) { lp += k * ((Math.random() * 2 - 1) - lp); ex[i] = lp; }
    const pick = Math.max(1, Math.round(pos * N));
    for (let i = N - 1; i >= pick; i--) ex[i] -= ex[i - pick];
    for (let i = 0; i < N; i++) mean += ex[i];
    mean /= N;
    for (let i = 0; i < N; i++) ex[i] -= mean;

    // Delay line → lowpass → allpass (fractional delay) → loss → back in.
    let up = 0, wp = 0, ap = 0;
    const b1 = 1 - b;
    for (let n = 0; n < len; n++) {
      const u = n >= Di ? y[n - Di] : 0;
      const w = b1 * u + b * up; up = u;
      const a = C * w + wp - C * ap; wp = w; ap = a;
      y[n] = (n < N ? ex[n] : 0) + g * a;
    }
    // Pick click: a few ms of bright noise.
    const clickN = Math.floor(0.004 * sr); let hp = 0, prev = 0;
    for (let i = 0; i < clickN; i++) {
      const w = Math.random() * 2 - 1; hp = 0.6 * (hp + w - prev); prev = w;
      y[i] += hp * 0.12 * vel * (1 - i / clickN);
    }
    let peak = 0;
    for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(y[i]));
    const norm = peak > 0 ? 0.92 / peak : 1;
    const fade = Math.floor(0.05 * sr);
    for (let i = 0; i < len; i++) y[i] *= norm * (i > len - fade ? (len - i) / fade : 1);
    return buf;
  }

  // Pre-render so the first pluck of a new string is instant.
  warm(midi) { if (this.ctx) this._buffer(Math.round(midi), 0.5, 0.24); }

  pluck(str, { vel = 0.6, pos = 0.25, delay = 0, pan = 0 } = {}) {
    if (!this.ctx) return;
    const c = this.ctx, when = c.currentTime + 0.005 + delay;
    const midi = str.midi, base = Math.round(midi);
    this._release(this.voices.get(str.id), when, 0.012);

    const src = c.createBufferSource();
    src.buffer = this._buffer(base, vel, pos);
    src.playbackRate.value = midiToFreq(midi) / midiToFreq(base);
    const amp = c.createGain();
    const tilt = 1 - 0.32 * clamp((midi - 62) / 34, 0, 1) + 0.15 * clamp((55 - midi) / 19, 0, 1);
    amp.gain.value = 0.52 * Math.pow(clamp(vel, 0.08, 1), 1.15) * tilt;
    const p = c.createStereoPanner ? c.createStereoPanner() : null;
    let node = src; node.connect(amp); node = amp;
    if (p) { p.pan.value = clamp(pan, -0.9, 0.9); node.connect(p); node = p; }
    node.connect(this.dry); node.connect(this.send);
    src.start(when);

    const v = { src, amp, base, end: when + src.buffer.duration };
    src.onended = () => { this.live = this.live.filter(x => x !== v); if (this.voices.get(str.id) === v) this.voices.delete(str.id); };
    this.voices.set(str.id, v);
    this.live.push(v);
    if (this.live.length > 36) this._release(this.live.shift(), c.currentTime, 0.02);
  }

  // Slide the pitch of a ringing string (free mode, slingshot pull).
  bend(str, midi) {
    const v = this.voices.get(str.id);
    if (!v || !this.ctx) return;
    v.src.playbackRate.setTargetAtTime(midiToFreq(midi) / midiToFreq(v.base), this.ctx.currentTime, 0.015);
  }

  isRinging(str) {
    const v = this.voices.get(str.id);
    return !!v && this.ctx && this.ctx.currentTime < v.end - 0.3;
  }

  damp(str, tau = 0.03) {
    const v = this.voices.get(str.id);
    if (v && this.ctx) { this._release(v, this.ctx.currentTime, tau); this.voices.delete(str.id); }
  }

  _release(v, when, tau) {
    if (!v) return;
    try {
      v.amp.gain.cancelScheduledValues(when);
      v.amp.gain.setTargetAtTime(0, when, tau);
      v.src.stop(when + tau * 8);
    } catch (_) { /* already stopped */ }
  }
}
