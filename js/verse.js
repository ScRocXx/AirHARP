// Tunes from the notes book: lay out their strings like a harp, play them once,
// then light up the next string to pluck until the player gets through it.

import { parseNote } from './book.js';
import { HarpString } from './strings.js';
import { midiToLength } from './scales.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export class Verses {
  constructor({ field, harp, fx, view, ui, setScale, bookRect }) {
    Object.assign(this, { field, harp, fx, view, ui, setScale, bookRect });
    this.cur = null;          // { verse, chapter, notes:[{midi, at, beats}], mode, idx, t0, shift }
  }

  get active() { return !!this.cur; }

  start(chapter, verse, t) {
    this.setScale(chapter.scaleId);
    const midis = verse.notes.map(([n]) => parseNote(n));
    const shift = this._layout(midis);
    const beat = 60 / (verse.bpm || 96);
    let at = 0;
    const notes = verse.notes.map(([, beats], i) => { const n = { midi: midis[i] + shift, at, beats }; at += beats * beat; return n; });
    this.cur = { verse, chapter, notes, shift, mode: 'demo', idx: 0, t0: t + 0.7, end: at, beat };
    this.ui.setVerse?.({ id: verse.id, index: 0, mode: 'demo' });
  }

  listen(t) {
    if (!this.cur) return;
    Object.assign(this.cur, { mode: 'demo', idx: 0, t0: t + 0.25 });
    this.ui.setVerse?.({ id: this.cur.verse.id, index: 0, mode: 'demo' });
  }

  stop() {
    this.cur = null;
    this.fx.guide = null;
    this.ui.setVerse?.(null);
  }

  // The string that plays a given note (prefer the ones this tune laid out).
  _find(midi) {
    let best = null;
    for (const s of this.field.strings) if (Math.round(s.midi) === midi && (!best || s.verse)) best = s;
    return best;
  }

  update(t) {
    const c = this.cur;
    if (!c) return;
    if (c.mode === 'demo') {
      while (c.idx < c.notes.length && t >= c.t0 + c.notes[c.idx].at) {
        const n = c.notes[c.idx], s = this._find(n.midi);
        if (s) {
          const pan = clamp((s.at(0.5).x / this.view.w) * 2 - 1, -1, 1) * 0.7;
          this.harp.pluck(s, { vel: 0.55, pos: 0.28, pan });
          this.fx.excite(s, 0.5, 0.28, t);
        }
        this.ui.setVerse?.({ id: c.verse.id, index: c.idx, mode: 'demo' });
        c.idx++;
      }
      if (c.idx >= c.notes.length && t >= c.t0 + c.end + 0.6) {
        Object.assign(c, { mode: 'follow', idx: 0 });
        this.ui.setVerse?.({ id: c.verse.id, index: 0, mode: 'follow' });
      }
      this.fx.guide = null;
    } else if (c.mode === 'follow') {
      const s = this._find(c.notes[c.idx].midi);
      this.fx.guide = s ? { id: s.id } : null;
    } else if (c.mode === 'done') {
      this.fx.guide = null;
      if (t > c.doneAt + 2.4) {                 // round again
        Object.assign(c, { mode: 'follow', idx: 0 });
        this.ui.setVerse?.({ id: c.verse.id, index: 0, mode: 'follow' });
      }
    }
  }

  // Called for every pluck the player makes.
  onPluck(s, t) {
    const c = this.cur;
    if (!c || c.mode !== 'follow') return;
    if (Math.round(s.midi) !== c.notes[c.idx].midi) return;
    c.idx++;
    if (c.idx >= c.notes.length) {
      Object.assign(c, { mode: 'done', doneAt: t });
      for (const x of this.field.strings) if (x.verse) this.fx.born(x, t);
      this.ui.setVerse?.({ id: c.verse.id, index: c.notes.length, mode: 'done' });
    } else {
      this.ui.setVerse?.({ id: c.verse.id, index: c.idx, mode: 'follow' });
    }
  }

  // One vertical string per distinct note, long and low on the left like a harp,
  // kept clear of the book and the dock. Returns the octave shift used to make it fit.
  _layout(midis) {
    const W = this.view.w, H = this.view.h;
    let x0 = Math.max(28, W * 0.06), x1 = W - Math.max(28, W * 0.06), y0 = Math.max(44, H * 0.05), y1 = H - Math.max(104, H * 0.13);
    const r = this.bookRect?.();
    if (r) {
      if (r.left > W * 0.45) x1 = Math.min(x1, r.left - 28);
      else if (r.top > H * 0.35) y1 = Math.min(y1, r.top - 20);
    }
    const uniq = [...new Set(midis)].sort((a, b) => a - b);
    const room = y1 - y0;
    let shift = 0;
    while (midiToLength(uniq[0] + shift, W, H) > room && shift < 24) shift += 12;
    const n = uniq.length;
    const gap = Math.min(96, (x1 - x0) / (n + 0.6));
    const cx = (x0 + x1) / 2;
    this.field.snapshot();
    this.field.strings = uniq.map((m, i) => {
      const L = Math.min(midiToLength(m + shift, W, H), room);
      const x = cx + (i - (n - 1) / 2) * gap;
      const bottom = y1 - i * gap * 0.16;                 // a gentle soundboard slope
      const s = new HarpString({ x, y: bottom }, { x, y: bottom - L }, m + shift, m + shift);
      s.verse = true;
      s.glow = 0.5;
      this.harp.warm(m + shift);
      return s;
    });
    this.field.onChange();
    return shift;
  }
}
