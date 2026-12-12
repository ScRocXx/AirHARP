// Turns agents (hands, mouse, touches) into harp actions.
//   pinch in empty air → draw (one hand, or two hands pulling apart)
//   pinch an end       → drag it; pitch follows the length
//   pinch the middle   → mute + pull; release = slingshot pluck
//   fingertip crossing → pluck (several in one sweep = strum)
//   drag an end onto the other → string removed

import { crossing } from './strings.js';
import { lengthToMidi, snap } from './scales.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);

export class Gestures {
  constructor({ field, harp, fx, view, scale, onActivity, onPluck }) {
    Object.assign(this, { field, harp, fx, view, scale, onActivity, onPluck });
    this.mem = new Map();
    this.drafts = [];
    this.cool = new Map();
  }

  get u() { return Math.min(this.view.w, this.view.h); }   // size unit for hit radii
  pan(p) { return clamp((p.x / this.view.w) * 2 - 1, -1, 1) * 0.7; }

  update(agents, t) {
    const seen = new Set();
    for (const ag of agents) {
      seen.add(ag.id);
      let m = this.mem.get(ag.id);
      if (!m) { m = { mode: 'idle', pinch: false, ignore: false, tips: new Map() }; this.mem.set(ag.id, m); }
      m.seen = t;
      m.pt = ag.pinchPt;
      m.kind = ag.kind;

      if (ag.pinch && !m.pinch) {
        if (ag.fast) m.ignore = true; else this._start(ag, m, t);
        this.onActivity();
      } else if (ag.pinch && m.pinch && !m.ignore) {
        this._move(ag, m, t);
      } else if (!ag.pinch && m.pinch) {
        if (!m.ignore) this._end(ag, m, t);
        m.ignore = false;
      }
      m.pinch = ag.pinch;
      this._plucks(ag, m, t);
      if (ag.gone) { this.mem.delete(ag.id); seen.delete(ag.id); }
    }
    // Hands that vanished (tracking dropout): wait a moment, then let go.
    for (const [id, m] of this.mem) {
      if (seen.has(id)) continue;
      const busy = m.mode === 'draw' || m.mode === 'end' || m.mode === 'pull';
      if (t - m.seen > (busy && m.kind === 'hand' ? 0.5 : 0.28)) {
        if (m.pinch && !m.ignore) this._end({ id, pinchPt: m.pt }, m, t, true);   // lost, not released
        this.mem.delete(id);
      }
    }
  }

  busyEnds() {
    const s = new Set();
    for (const m of this.mem.values()) if (m.mode === 'end') s.add(`${m.str.id}${m.which}`);
    return s;
  }

  _start(ag, m, t) {
    const p = ag.pinchPt;
    const end = this.field.nearestEnd(p, Math.max(26, this.u * 0.04), this.busyEnds());
    if (end) {
      this.field.snapshot();
      Object.assign(m, { mode: 'end', str: end.str, which: end.which, off: { x: end.str[end.which].x - p.x, y: end.str[end.which].y - p.y } });
      end.str.held++;
      return;
    }
    const body = this.field.nearestBody(p, Math.max(16, this.u * 0.026));
    if (body) {
      Object.assign(m, { mode: 'pull', str: body.str, s: body.s });
      this.harp.damp(body.str, 0.04);
      body.str.vib = null;
      body.str.pull = { x: p.x, y: p.y, s: body.s };
      return;
    }
    // Join a fresh one-hand draft from another agent → two-hand string.
    const join = this.drafts.find(d => d.agents.length === 1 && d.agents[0] !== ag.id &&
      (t - d.born < 0.7 || dist(d.a, d.b) < this.u * 0.07));
    if (join) {
      join.agents.push(ag.id);
      join.hand = join.hand || ag.kind === 'hand';
      const other = this.mem.get(join.agents[0]);
      if (other?.pt) join.a = { ...other.pt };
      join.b = { ...p };
      Object.assign(m, { mode: 'draw', draft: join });
    } else {
      const d = { agents: [ag.id], a: { ...p }, b: { ...p }, born: t, midi: null, hand: ag.kind === 'hand' };
      this.drafts.push(d);
      Object.assign(m, { mode: 'draw', draft: d });
    }
  }

  _move(ag, m, t) {
    const p = ag.pinchPt;
    if (m.mode === 'end') {
      const s = m.str;
      m.off.x *= 0.85; m.off.y *= 0.85;                       // ease out the grab offset
      s[m.which] = { x: p.x + m.off.x, y: p.y + m.off.y };
      s.cont = lengthToMidi(s.len, this.view.w, this.view.h);
      if (this.scale.pcs) {
        const n = snap(s.cont, this.scale, s.midi);
        if (n !== s.midi && s.len > this._minLen()) {
          s.midi = n;
          const pos = m.which === 'a' ? 0.18 : 0.82;
          this.harp.pluck(s, { vel: 0.4, pos, pan: this.pan(s.at(0.5)) });
          this.fx.excite(s, 0.35, pos, t);
        }
      } else {
        s.midi = s.cont;
        this.harp.bend(s, s.midi);
      }
    } else if (m.mode === 'pull') {
      const s = m.str, L = s.len;
      const ab = { x: (s.b.x - s.a.x) / L, y: (s.b.y - s.a.y) / L };
      const along = clamp(((p.x - s.a.x) * ab.x + (p.y - s.a.y) * ab.y) / L, 0.08, 0.92);
      const base = s.at(along);
      let dx = p.x - base.x, dy = p.y - base.y;
      const d = Math.hypot(dx, dy), cap = L * 0.32;
      if (d > cap) { dx *= cap / d; dy *= cap / d; }
      s.pull = { x: base.x + dx, y: base.y + dy, s: along };
    } else if (m.mode === 'draw') {
      const d = m.draft;
      if (d.agents.length === 2) { if (d.agents[0] === ag.id) d.a = { ...p }; else d.b = { ...p }; }
      else d.b = { ...p };
      d.midi = snap(lengthToMidi(dist(d.a, d.b), this.view.w, this.view.h), this.scale);
    }
  }

  _end(ag, m, t, lost = false) {
    const field = this.field;
    if (m.mode === 'end') {
      const s = m.str;
      s.held = Math.max(0, s.held - 1);
      if (s.len < this._minLen()) {
        this.harp.damp(s, 0.02);
        this.fx.puff(s.at(0.5));
        field.remove(s);
      } else {
        s.cont = lengthToMidi(s.len, this.view.w, this.view.h);
        s.midi = this.scale.pcs ? snap(s.cont, this.scale, s.midi) : s.cont;
        this._quiet(s, ag.id, t);
        field.onChange();
      }
    } else if (m.mode === 'pull') {
      const s = m.str, pl = s.pull;
      s.pull = null;
      if (pl && !lost) {
        const base = s.at(pl.s), disp = dist(pl, base);
        if (disp > 4) {
          const vel = clamp(disp / (s.len * 0.2), 0.2, 1);
          this.harp.pluck(s, { vel, pos: pl.s, pan: this.pan(base) });
          this.fx.excite(s, vel, pl.s, t, disp);
          this._quiet(s, ag.id, t);
          this.onPluck?.(s, t);
        }
      }
    } else if (m.mode === 'draw') {
      const d = m.draft;
      this.drafts = this.drafts.filter(x => x !== d);
      for (const id of d.agents) {
        const o = this.mem.get(id);
        if (o && o !== m) o.mode = 'wait';
      }
      // Hands must mean it: tracked all the way to a real release, held a moment, pulled a real distance.
      const ok = !lost && t - d.born >= (d.hand ? 0.25 : 0.06) && dist(d.a, d.b) >= this._minLen(d.hand);
      if (ok) {
        const s = field.create(d.a, d.b, this.view, this.scale);
        s.born = t;
        for (const id of d.agents) this._quiet(s, id, t);
        this.harp.warm(s.midi);
        this.harp.pluck(s, { vel: 0.3, pos: 0.5, pan: this.pan(s.at(0.5)) });
        this.fx.born(s, t);
      }
    }
    m.mode = 'idle'; m.str = null; m.draft = null;
  }

  _minLen(hand = false) { return hand ? Math.max(40, this.u * 0.06) : Math.max(28, this.u * 0.045); }

  _quiet(s, id, t) { s.quietFor = id; s.quietUntil = t + 0.35; }

  // Fingertips that cross a string pluck it; a sweep across several strums them in order.
  _plucks(ag, m, t) {
    const live = new Set();
    for (const tip of ag.tips || []) {
      live.add(tip.k);
      const prev = m.tips.get(tip.k);
      m.tips.set(tip.k, { x: tip.x, y: tip.y, t });
      if (!prev || t - prev.t > 0.25) continue;
      const dt = Math.max(t - prev.t, 1 / 240), move = dist(prev, tip), speed = move / dt;
      if (move < 1.5 || speed < 80) continue;
      const hits = [];
      for (const s of this.field.strings) {
        if (s.pull) continue;
        if (s.quietFor === ag.id && t < s.quietUntil) continue;
        const c = crossing(prev, tip, s.a, s.b);
        if (!c) continue;
        const key = `${ag.id}:${tip.k}:${s.id}`;
        if (t - (this.cool.get(key) || 0) < 0.11) continue;
        this.cool.set(key, t);
        hits.push({ s, ...c });
      }
      if (!hits.length) continue;
      hits.sort((a, b) => a.t - b.t);
      const vel = clamp(Math.pow((speed - 60) / 1500, 0.7), 0.14, 1);
      for (const h of hits) {
        const pt = h.s.at(h.u);
        this.harp.pluck(h.s, { vel, pos: h.u, delay: (h.t - hits[0].t) * dt, pan: this.pan(pt) });
        this.onPluck?.(h.s, t);
        this.fx.excite(h.s, vel, h.u, t, 0, { x: (tip.x - prev.x) / move, y: (tip.y - prev.y) / move });
      }
      this.onActivity();
    }
    for (const k of m.tips.keys()) if (!live.has(k)) m.tips.delete(k);
    if (this.cool.size > 400) for (const [k, v] of this.cool) if (t - v > 1) this.cool.delete(k);
  }
}
