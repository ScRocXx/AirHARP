// Night glass: a dimmed, almost colourless room, and strings of warm light.

import { noteName, degreeOf } from './scales.js';
import { BONES } from './tracker.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const TAU = Math.PI * 2;

function rgba(hex, a) {
  if (hex.startsWith('rgba') || hex.startsWith('rgb')) {
    const n = hex.match(/[\d.]+/g).map(Number);
    return `rgba(${n[0]},${n[1]},${n[2]},${(n[3] ?? 1) * a})`;
  }
  const h = hex.replace('#', ''), v = parseInt(h.length === 3 ? h.replace(/./g, c => c + c) : h, 16);
  return `rgba(${v >> 16 & 255},${v >> 8 & 255},${v & 255},${a})`;
}

export class Renderer {
  constructor(canvas, theme) {
    this.c = canvas; this.ctx = canvas.getContext('2d', { alpha: false });
    this.theme = theme;
    this.cam = document.createElement('canvas');
    this.camx = this.cam.getContext('2d', { alpha: false });
    this.parts = [];
    this.runners = [];
    this.w = 0; this.h = 0; this.dpr = 1;
    this.mobile = /Mobi|Android|iPhone|iPad/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && innerWidth < 1100);
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.dpr = Math.min(devicePixelRatio || 1, this.mobile ? 2 : 2);
    this.c.width = Math.round(w * this.dpr); this.c.height = Math.round(h * this.dpr);
    this.c.style.width = `${w}px`; this.c.style.height = `${h}px`;
    this.w = w; this.h = h;
    return { w, h };
  }

  // Normalised video coords → screen px (mirrored like a mirror, cover-fit).
  mapper(video) {
    const vw = video.videoWidth || 1280, vh = video.videoHeight || 720;
    const k = Math.max(this.w / vw, this.h / vh), dw = vw * k, dh = vh * k;
    const ox = (this.w - dw) / 2, oy = (this.h - dh) / 2;
    return (nx, ny) => ({ x: ox + (1 - nx) * dw, y: oy + ny * dh });
  }

  // ---- effects triggered by gestures --------------------------------------
  excite(s, vel, pos, t, amp = 0, dir = null) {
    const L = s.len;
    s.vib = { t0: t, amp: amp || clamp(L * 0.05, 5, 26) * (0.35 + 0.65 * vel), pos, fv: 7 + clamp((s.midi - 36) / 60, 0, 1) * 10 };
    s.glow = Math.min(1, s.glow * 0.4 + 0.55 + 0.45 * vel);
    const p = s.at(pos), n = s.normal, sp = this.theme.spark;
    const count = Math.round((this.mobile ? 3 : 5) + (this.mobile ? 9 : 16) * vel);
    for (let i = 0; i < count; i++) {
      const side = dir ? Math.sign(dir.x * n.x + dir.y * n.y) || 1 : (Math.random() < 0.5 ? -1 : 1);
      const sp1 = (60 + Math.random() * 240) * (0.4 + vel);
      const along = (Math.random() - 0.5) * 1.4;
      const ux = n.x * side + (s.b.x - s.a.x) / L * along, uy = n.y * side + (s.b.y - s.a.y) / L * along;
      this.parts.push({ x: p.x, y: p.y, vx: ux * sp1, vy: uy * sp1, life: 0, max: 0.35 + Math.random() * 0.6, col: sp[i % sp.length], w: 0.8 + Math.random() * 0.9 });
    }
    if (vel > 0.45) for (const d of [-1, 1]) this.runners.push({ s, u: pos, du: d * (0.7 + vel), life: 0, max: 0.9 });
  }

  born(s, t) {
    s.glow = 0.7;
    for (const d of [-1, 1]) this.runners.push({ s, u: 0.5, du: d * 0.9, life: 0, max: 0.75 });
  }

  puff(p) {
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * TAU, v = 40 + Math.random() * 120;
      this.parts.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 0.4 + Math.random() * 0.4, col: this.theme.spark[i % 2], w: 1 });
    }
  }

  // ---- frame ---------------------------------------------------------------
  draw(t, dt, { video, live, field, drafts, agents, scale, debug, busy }) {
    const x = this.ctx, th = this.theme, W = this.w, H = this.h;
    this._field = field;
    x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    x.globalCompositeOperation = 'source-over';
    x.globalAlpha = 1;
    x.fillStyle = th.bg; x.fillRect(0, 0, W, H);
    if (live && video.readyState >= 2) this._camera(video);
    this._vignette();

    for (const s of field.strings) this._string(s, t, dt, scale, busy);
    if (this.labels) for (const s of field.strings) if (!s.held && !s.pull) this._tag(s, scale);
    for (const d of drafts) this._draft(d);
    this._particles(dt);
    for (const a of agents) this._agent(a, field, busy, debug);
  }

  _camera(video) {
    const th = this.theme.camera, vw = video.videoWidth, vh = video.videoHeight;
    const cw = Math.min(vw, this.mobile ? 480 : 720), ch = Math.round(vh * cw / vw);
    if (this.cam.width !== cw || this.cam.height !== ch) { this.cam.width = cw; this.cam.height = ch; }
    const c = this.camx;
    c.globalCompositeOperation = 'source-over';
    c.setTransform(-1, 0, 0, 1, cw, 0);
    c.drawImage(video, 0, 0, cw, ch);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'saturation';
    c.fillStyle = `rgba(128,128,128,${1 - th.saturation})`; c.fillRect(0, 0, cw, ch);
    c.globalCompositeOperation = 'multiply';
    const b = th.brightness * 255, w = th.warmth;
    c.fillStyle = `rgb(${clamp(b * (1 + 0.35 * w), 0, 255) | 0},${clamp(b * (1 + 0.08 * w), 0, 255) | 0},${clamp(b * (1 - 0.3 * w), 0, 255) | 0})`;
    c.fillRect(0, 0, cw, ch);
    c.globalCompositeOperation = 'source-over';

    const k = Math.max(this.w / cw, this.h / ch), dw = cw * k, dh = ch * k;
    this.ctx.imageSmoothingQuality = 'high';
    this.ctx.drawImage(this.cam, (this.w - dw) / 2, (this.h - dh) / 2, dw, dh);
  }

  _vignette() {
    const x = this.ctx, W = this.w, H = this.h, R = Math.hypot(W, H) / 2;
    if (!this._vg || this._vgW !== W || this._vgH !== H) {
      this._vg = x.createRadialGradient(W / 2, H * 0.46, R * 0.25, W / 2, H / 2, R * 1.02);
      this._vg.addColorStop(0, rgba(this.theme.bg, 0));
      this._vg.addColorStop(1, rgba(this.theme.bg, this.theme.camera.vignette));
      this._vgW = W; this._vgH = H;
    }
    x.fillStyle = this._vg; x.fillRect(0, 0, W, H);
  }

  // Points along the string at time t (standing-wave mix set by pluck position).
  _shape(s, t) {
    if (s.pull) return [s.a, s.pull, s.b];
    const v = s.vib;
    if (!v) return [s.a, s.b];
    const age = t - v.t0, tau = 0.22 + clamp((84 - s.midi) / 48, 0, 1) * 0.55;
    const env = Math.exp(-age / tau);
    if (env < 0.01) { s.vib = null; return [s.a, s.b]; }
    const n = s.normal, N = 30, pts = [], amp = v.amp * env;
    const w = [1, 2, 3, 4].map(k => Math.sin(k * Math.PI * v.pos) / (k * k));
    const norm = Math.abs(w[0] * Math.sin(Math.PI * v.pos)) + 0.0001;
    for (let i = 0; i <= N; i++) {
      const u = i / N; let d = 0;
      for (let k = 1; k <= 4; k++) d += w[k - 1] * Math.sin(k * Math.PI * u) * Math.cos(TAU * k * v.fv * age + k * 0.7);
      d = d / norm * amp * 0.6;
      pts.push({ x: s.a.x + (s.b.x - s.a.x) * u + n.x * d, y: s.a.y + (s.b.y - s.a.y) * u + n.y * d });
    }
    return pts;
  }

  _line(pts) {
    const x = this.ctx;
    x.beginPath(); x.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) x.lineTo(pts[i].x, pts[i].y);
    x.stroke();
  }

  _string(s, t, dt, scale, busy) {
    const x = this.ctx, th = this.theme;
    s.glow *= Math.exp(-dt / 0.9);
    const pts = this._shape(s, t);
    const col = th.glow[degreeOf(s.midi, scale) % th.glow.length];
    x.lineCap = 'round'; x.lineJoin = 'round';

    // resting thread
    x.globalCompositeOperation = 'source-over';
    x.strokeStyle = th.string.idle; x.lineWidth = th.string.width;
    this._line(pts);

    const g = s.pull ? 0.25 + 0.5 * clamp(Math.hypot(s.pull.x - s.at(s.pull.s).x, s.pull.y - s.at(s.pull.s).y) / (s.len * 0.32), 0, 1) : s.glow;
    if (g > 0.01) {
      x.globalCompositeOperation = 'lighter';
      if (s.vib) for (const [lag, a] of [[1 / 70, 0.22], [2 / 70, 0.1]]) {        // afterimages
        x.strokeStyle = rgba(col, a * g); x.lineWidth = 1;
        this._line(this._shape(s, t - lag));
      }
      for (const [w, a] of [[16, 0.05], [7, 0.13], [2.6, 0.42]]) {
        x.strokeStyle = rgba(col, a * g); x.lineWidth = w; this._line(pts);
      }
      x.strokeStyle = rgba(th.string.core, Math.min(1, 0.35 + g)); x.lineWidth = th.string.width * 1.15;
      this._line(pts);
    }

    // the next string a tune wants: a slow breathing halo
    if (this.guide && this.guide.id === s.id) {
      const b = 0.5 + 0.5 * Math.sin(t * 4.2);
      x.globalCompositeOperation = 'lighter';
      for (const [w, a] of [[22, 0.05 + 0.05 * b], [9, 0.12 + 0.12 * b], [3, 0.3 + 0.25 * b]]) {
        x.strokeStyle = rgba(th.pinch, a); x.lineWidth = w; this._line([s.a, s.b]);
      }
    }

    // pegs
    x.globalCompositeOperation = 'source-over';
    for (const w of ['a', 'b']) {
      const p = s[w], held = busy.has(`${s.id}${w}`);
      x.strokeStyle = held ? th.pinch : th.peg; x.lineWidth = 1;
      x.beginPath(); x.arc(p.x, p.y, held ? 4 : 2.4, 0, TAU); x.stroke();
    }
    if (s.held || s.pull) this._label(s.at(0.5), s.normal, noteName(s.midi, !scale.pcs));
  }

  _draft(d) {
    const x = this.ctx, th = this.theme;
    x.globalCompositeOperation = 'source-over';
    x.setLineDash([1.5, 6]); x.lineCap = 'round';
    x.strokeStyle = th.draft; x.lineWidth = 1.2;
    this._line([d.a, d.b]);
    x.setLineDash([]);
    x.fillStyle = th.draft;
    for (const p of [d.a, d.b]) { x.beginPath(); x.arc(p.x, p.y, 2.2, 0, TAU); x.fill(); }
    const L = Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y);
    if (d.midi != null && L > 24) {
      const n = { x: -(d.b.y - d.a.y) / L, y: (d.b.x - d.a.x) / L };
      this._label({ x: (d.a.x + d.b.x) / 2, y: (d.a.y + d.b.y) / 2 }, n, noteName(d.midi, Number.isInteger(d.midi) === false));
    }
  }

  // Note name under the lower end of a string (while the notes book is open).
  _tag(s, scale) {
    const x = this.ctx, low = s.a.y > s.b.y ? s.a : s.b, hi = low === s.a ? s.b : s.a;
    const L = s.len || 1, ux = (low.x - hi.x) / L, uy = (low.y - hi.y) / L;
    x.globalCompositeOperation = 'source-over';
    x.font = this.theme.font; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = this.guide && this.guide.id === s.id ? this.theme.pinch : this.theme.label;
    x.fillText(noteName(s.midi, !scale.pcs), low.x + ux * 16, low.y + uy * 16);
  }

  _label(p, n, text) {
    const x = this.ctx, th = this.theme;
    const side = n.y > 0 ? -1 : 1;                        // keep labels above the line
    x.globalCompositeOperation = 'source-over';
    x.font = th.font; x.fillStyle = th.label; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, p.x + n.x * 16 * side, p.y + n.y * 16 * side);
  }

  _particles(dt) {
    const x = this.ctx;
    x.globalCompositeOperation = 'lighter'; x.lineCap = 'round';
    this.parts = this.parts.filter(p => (p.life += dt) < p.max);
    for (const p of this.parts) {
      p.vx *= Math.exp(-dt * 2.2); p.vy = p.vy * Math.exp(-dt * 2.2) + 260 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const a = 1 - p.life / p.max;
      x.strokeStyle = rgba(p.col, a * 0.9); x.lineWidth = p.w;
      x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x - p.vx * 0.022, p.y - p.vy * 0.022); x.stroke();
    }
    this.runners = this.runners.filter(r => (r.life += dt) < r.max && r.u > 0 && r.u < 1 && this._alive(r.s));
    for (const r of this.runners) {
      r.u += r.du * dt;
      const p = r.s.at(clamp(r.u, 0, 1)), a = (1 - r.life / r.max), L = r.s.len;
      const ux = (r.s.b.x - r.s.a.x) / L * Math.sign(r.du), uy = (r.s.b.y - r.s.a.y) / L * Math.sign(r.du);
      x.strokeStyle = rgba(this.theme.spark[0], a * 0.85); x.lineWidth = 1.8;
      x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x - ux * 18, p.y - uy * 18); x.stroke();
    }
    if (this.parts.length > 900) this.parts.splice(0, this.parts.length - 900);
  }

  _alive(s) { return !!this._field && this._field.strings.includes(s); }

  _agent(a, field, busy, debug) {
    const x = this.ctx, th = this.theme;
    x.globalCompositeOperation = 'source-over';
    if (debug && a.pts) {
      x.strokeStyle = 'rgba(255,240,220,0.25)'; x.lineWidth = 1;
      for (const [i, j] of BONES) { x.beginPath(); x.moveTo(a.pts[i].x, a.pts[i].y); x.lineTo(a.pts[j].x, a.pts[j].y); x.stroke(); }
    }
    if (a.kind === 'hand') {
      for (const m of a.marks) {
        const main = m.i === 4 || m.i === 8;
        x.fillStyle = rgba(th.finger, main ? 0.9 : 0.32);
        x.beginPath(); x.arc(m.x, m.y, main ? 2.6 : 1.6, 0, TAU); x.fill();
      }
    }
    const p = a.pinchPt;
    if (!p) return;
    const amt = a.pinch ? 1 : (a.pinchAmt || 0);
    const near = !a.pinch && amt > 0.25 && field.nearestEnd(p, Math.max(26, Math.min(this.w, this.h) * 0.04), busy);
    if (near) {                                            // an end is in reach: show it
      x.strokeStyle = rgba(th.pinch, 0.55); x.lineWidth = 1;
      x.beginPath(); x.arc(near.str[near.which].x, near.str[near.which].y, 8, 0, TAU); x.stroke();
    }
    if (a.kind === 'touch' && !a.pinch) return;
    if (a.kind === 'mouse' && !a.pinch) {
      x.fillStyle = rgba(th.finger, 0.8); x.beginPath(); x.arc(p.x, p.y, 2.4, 0, TAU); x.fill();
      return;
    }
    if (amt > 0.05) {
      x.strokeStyle = rgba(th.pinch, a.pinch ? 0.9 : 0.15 + 0.5 * amt); x.lineWidth = 1.2;
      x.beginPath(); x.arc(p.x, p.y, a.pinch ? 6 : 6 + 12 * (1 - amt), 0, TAU); x.stroke();
      if (a.pinch) { x.fillStyle = th.pinch; x.beginPath(); x.arc(p.x, p.y, 2.2, 0, TAU); x.fill(); }
    }
  }
}
