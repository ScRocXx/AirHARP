// The strings in the air: geometry, pitch, undo history.

import { lengthToMidi, snap } from './scales.js';

let nextId = 1;
const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);

export class HarpString {
  constructor(a, b, cont, midi, id = nextId++) {
    this.id = id;
    nextId = Math.max(nextId, id + 1);
    this.a = { x: a.x, y: a.y };
    this.b = { x: b.x, y: b.y };
    this.cont = cont;        // un-snapped pitch from length (MIDI, fractional)
    this.midi = midi;        // sounding pitch
    this.glow = 0;           // 0..1, light left over from the last pluck
    this.vib = null;         // { t0, amp, pos, fv }
    this.pull = null;        // { x, y, s } while pinched in the middle
    this.held = 0;           // number of endpoints being dragged
    this.born = 0;
    this.quietFor = null;    // agent id that just made it (no instant self-pluck)
    this.quietUntil = 0;
  }
  get len() { return dist(this.a, this.b); }
  at(s) { return { x: this.a.x + (this.b.x - this.a.x) * s, y: this.a.y + (this.b.y - this.a.y) * s }; }
  get normal() {
    const L = this.len || 1;
    return { x: -(this.b.y - this.a.y) / L, y: (this.b.x - this.a.x) / L };
  }
  toJSON() { return { id: this.id, a: this.a, b: this.b, cont: this.cont, midi: this.midi }; }
}

export class Field {
  constructor() {
    this.strings = [];
    this.history = [];
    this.max = 24;
    this.onChange = () => {};
  }

  snapshot() {
    this.history.push(JSON.stringify(this.strings));
    if (this.history.length > 60) this.history.shift();
  }

  undo() {
    const s = this.history.pop();
    if (s == null) return false;
    this.strings = JSON.parse(s).map(o => new HarpString(o.a, o.b, o.cont, o.midi, o.id));
    this.onChange();
    return true;
  }

  create(a, b, view, scale) {
    const cont = lengthToMidi(dist(a, b), view.w, view.h);
    const str = new HarpString(a, b, cont, snap(cont, scale));
    this.snapshot();
    this.strings.push(str);
    if (this.strings.length > this.max) this.strings.shift();
    this.onChange();
    return str;
  }

  remove(str) {
    const i = this.strings.indexOf(str);
    if (i >= 0) { this.strings.splice(i, 1); this.onChange(); }
  }

  clear() {
    if (!this.strings.length) return false;
    this.snapshot();
    this.strings = [];
    this.onChange();
    return true;
  }

  // Re-pitch everything for a new scale (length → pitch is unchanged).
  rescale(scale) { for (const s of this.strings) s.midi = snap(s.cont, scale); }

  // Keep strings in place relative to the screen when the window changes size.
  resize(ow, oh, nw, nh) {
    if (!ow || !oh) return;
    const fx = nw / ow, fy = nh / oh;
    for (const s of this.strings) for (const p of [s.a, s.b]) { p.x *= fx; p.y *= fy; }
  }

  nearestEnd(p, r, busy = new Set()) {
    let best = null, bd = r;
    for (const s of this.strings) for (const w of ['a', 'b']) {
      if (busy.has(`${s.id}${w}`)) continue;
      const d = dist(p, s[w]);
      if (d < bd) { bd = d; best = { str: s, which: w, d }; }
    }
    return best;
  }

  nearestBody(p, r) {
    let best = null, bd = r;
    for (const s of this.strings) {
      if (s.pull || s.held) continue;
      const L2 = (s.b.x - s.a.x) ** 2 + (s.b.y - s.a.y) ** 2;
      if (!L2) continue;
      const u = ((p.x - s.a.x) * (s.b.x - s.a.x) + (p.y - s.a.y) * (s.b.y - s.a.y)) / L2;
      if (u < 0.1 || u > 0.9) continue;
      const d = dist(p, s.at(u));
      if (d < bd) { bd = d; best = { str: s, s: u, d }; }
    }
    return best;
  }
}

// Where does the moving segment p→q cross string a→b? Returns {t, u} or null.
export function crossing(p, q, a, b) {
  const rx = q.x - p.x, ry = q.y - p.y, sx = b.x - a.x, sy = b.y - a.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-6) return null;
  const t = ((a.x - p.x) * sy - (a.y - p.y) * sx) / den;
  const u = ((a.x - p.x) * ry - (a.y - p.y) * rx) / den;
  return t >= 0 && t <= 1 && u >= 0.015 && u <= 0.985 ? { t, u } : null;
}
