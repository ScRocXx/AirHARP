// Mouse / touch / pen as agents, so the harp also plays without a camera.
//   mouse: hover across strings plucks; press-drag draws, or drags an end / pulls the middle
//   touch: swipe plucks; two fingers down together lay a string between them;
//          press on an end drags it; press-and-hold (still) draws or pulls

export class Pointers {
  constructor(el, field, gestures) {
    this.el = el; this.field = field; this.g = gestures;
    this.mouse = null;
    this.touches = new Map();
    const on = (n, f) => el.addEventListener(n, f, { passive: false });
    on('pointerdown', e => this._down(e));
    on('pointermove', e => this._move(e));
    on('pointerup', e => this._up(e));
    on('pointercancel', e => this._up(e, true));
    on('pointerleave', e => { if (e.pointerType === 'mouse' && this.mouse && !this.mouse.down) this.mouse = null; });
    el.addEventListener('contextmenu', e => e.preventDefault());
  }

  _pos(e) { const r = this.el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

  _down(e) {
    const p = this._pos(e), now = performance.now() / 1000;
    if (e.pointerType === 'touch') {
      e.preventDefault();
      const u = Math.min(innerWidth, innerHeight);
      const onEnd = this.field.nearestEnd(p, Math.max(30, u * 0.05), this.g.busyEnds());
      const t = { ...p, sx: p.x, sy: p.y, t0: now, mode: onEnd ? 'pinch' : 'tip' };
      // Second finger landing soon after a still first finger → both become a two-point draw.
      if (!onEnd) for (const o of this.touches.values()) {
        if (o.mode === 'tip' && now - o.t0 < 0.35 && Math.hypot(o.x - o.sx, o.y - o.sy) < 14 &&
            !this.field.nearestBody(o, 14)) { o.mode = 'pinch'; t.mode = 'pinch'; }
      }
      this.touches.set(e.pointerId, t);
      try { this.el.setPointerCapture(e.pointerId); } catch (_) {}
    } else {
      this.mouse = { ...p, down: e.button === 0, kind: e.pointerType };
      try { this.el.setPointerCapture(e.pointerId); } catch (_) {}
    }
  }

  _move(e) {
    const p = this._pos(e);
    if (e.pointerType === 'touch') {
      const t = this.touches.get(e.pointerId);
      if (t) { t.x = p.x; t.y = p.y; e.preventDefault(); }
    } else {
      this.mouse = { ...(this.mouse || {}), ...p, kind: e.pointerType, down: (e.buttons & 1) === 1, seen: performance.now() };
    }
  }

  _up(e) {
    if (e.pointerType === 'touch') { const t = this.touches.get(e.pointerId); if (t) t.gone = true; }   // reported once more as released
    else if (this.mouse) this.mouse.down = false;
  }

  agents() {
    const out = [], now = performance.now() / 1000;
    if (this.mouse) {
      const m = this.mouse;
      out.push({ id: 'mouse', kind: 'mouse', pinch: !!m.down, pinchPt: { x: m.x, y: m.y }, pinchAmt: m.down ? 1 : 0,
        tips: m.down ? [] : [{ k: 'm', x: m.x, y: m.y }], marks: [] });
    }
    for (const [id, t] of this.touches) {
      if (t.gone) {
        this.touches.delete(id);
        out.push({ id: `t${id}`, kind: 'touch', pinch: false, pinchPt: { x: t.x, y: t.y }, pinchAmt: 0, tips: [], marks: [], gone: true });
        continue;
      }
      // Held still long enough → start drawing (or pulling) from here.
      if (t.mode === 'tip' && now - t.t0 > 0.32 && Math.hypot(t.x - t.sx, t.y - t.sy) < 10) {
        t.mode = 'pinch';
        navigator.vibrate?.(8);
      }
      out.push({ id: `t${id}`, kind: 'touch', pinch: t.mode === 'pinch', pinchPt: { x: t.x, y: t.y }, pinchAmt: t.mode === 'pinch' ? 1 : 0,
        tips: t.mode === 'tip' ? [{ k: 't', x: t.x, y: t.y }] : [], marks: [] });
    }
    return out;
  }
}
