// Webcam hand tracking (MediaPipe Hand Landmarker) turned into "agents":
// smoothed fingertips + a pinch state per hand, in screen pixels.

const WASM_JS = 'vendor/mediapipe/wasm/vision_wasm_internal.js';
const WASM_BIN = 'vendor/mediapipe/wasm/vision_wasm_internal.wasm';
const MODEL_LOCAL = 'models/hand_landmarker.task';
const MODEL_REMOTE = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

async function fetchBytes(url, onBytes) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const total = +res.headers.get('content-length') || 0;
  if (!res.body || !res.body.getReader) {
    const b = new Uint8Array(await res.arrayBuffer()); onBytes(b.length, b.length); return b;
  }
  const reader = res.body.getReader(), parts = []; let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length; onBytes(got, total);
  }
  const out = new Uint8Array(got); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

// One Euro filter: steady when still, responsive when moving.
class OneEuro {
  constructor(minCut = 1.4, beta = 0.012, dCut = 1.2) { Object.assign(this, { minCut, beta, dCut }); this.x = null; this.dx = 0; }
  static a(cut, dt) { const r = 2 * Math.PI * cut * dt; return r / (r + 1); }
  f(x, dt) {
    if (this.x == null || dt <= 0) { this.x = x; return x; }
    const dx = (x - this.x) / dt;
    this.dx += OneEuro.a(this.dCut, dt) * (dx - this.dx);
    const cut = this.minCut + this.beta * Math.abs(this.dx);
    this.x += OneEuro.a(cut, dt) * (x - this.x);
    return this.x;
  }
}

const TIPS = [4, 8, 12, 16, 20];
const USED = [0, 4, 5, 8, 9, 12, 16, 17, 20];
export const BONES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];

export class Tracker {
  constructor() { this.lm = null; this.hands = []; this.lost = []; this.lastT = 0; this.nextId = 1; this.delegate = ''; }

  async init(onProgress = () => {}) {
    const sizes = { wasm: 14.7e6, model: 7.8e6 }, got = { wasm: 0, model: 0 };
    const report = () => onProgress(Math.min(0.99, (got.wasm + got.model) / (sizes.wasm + sizes.model)));
    const track = k => (n, total) => { if (total) sizes[k] = total; got[k] = n; report(); };

    const [vision, wasm, model] = await Promise.all([
      import('../vendor/mediapipe/vision_bundle.mjs'),
      fetchBytes(WASM_BIN, track('wasm')),
      fetchBytes(MODEL_LOCAL, track('model')).catch(() => fetchBytes(MODEL_REMOTE, track('model'))),
    ]);
    const fileset = {
      wasmLoaderPath: new URL(WASM_JS, location.href).href,
      wasmBinaryPath: URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' })),
    };
    const opts = d => ({
      baseOptions: { modelAssetBuffer: model, delegate: d },
      runningMode: 'VIDEO', numHands: 2,
      minHandDetectionConfidence: 0.55, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    });
    try { this.lm = await vision.HandLandmarker.createFromOptions(fileset, opts('GPU')); this.delegate = 'GPU'; }
    catch (e) { this.lm = await vision.HandLandmarker.createFromOptions(fileset, opts('CPU')); this.delegate = 'CPU'; }
    onProgress(1);
  }

  // map(nx, ny) -> {x, y} screen px (mirror + cover). Returns hand agents.
  update(video, map, tMs) {
    if (!this.lm || video.readyState < 2) return this.hands;
    let res;
    try { res = this.lm.detectForVideo(video, tMs); } catch (e) { return this.hands; }
    const dt = this.lastT ? Math.min(0.1, (tMs - this.lastT) / 1000) : 1 / 30;
    this.lastT = tMs;

    const vw = video.videoWidth || 1280, vh = video.videoHeight || 720;
    const det = (res.landmarks || []).map((l, i) => ({
      raw: l.map(p => map(p.x, p.y)),
      v3: l.map(p => [p.x * vw, p.y * vh, (p.z || 0) * vw]),       // camera px, depth in the same units
      side: res.handedness?.[i]?.[0]?.categoryName || '',
      score: res.handedness?.[i]?.[0]?.score ?? 1,
    })).filter(d => d.score >= 0.6);

    // Keep identities stable: match each detection to the nearest previous hand by wrist.
    // Hands lost in the last half second can be reclaimed, so a tracking blink doesn't end a gesture.
    const now = tMs / 1000;
    this.lost = this.lost.filter(x => now - x.t < 0.5);
    const prev = this.hands.slice(), next = [];
    for (const d of det) {
      const handSize = Math.hypot(d.raw[0].x - d.raw[9].x, d.raw[0].y - d.raw[9].y);
      let best = null, bd = Infinity;
      for (const h of prev) {
        const dd = Math.hypot(h.raw0.x - d.raw[0].x, h.raw0.y - d.raw[0].y);
        if (dd < bd) { bd = dd; best = h; }
      }
      let h = best && bd < Math.max(160, handSize * 2.5) ? best : null;
      if (h) prev.splice(prev.indexOf(h), 1);
      else {
        let lb = null, ld = Math.max(220, handSize * 3);
        for (const x of this.lost) { const dd = Math.hypot(x.h.raw0.x - d.raw[0].x, x.h.raw0.y - d.raw[0].y); if (dd < ld) { ld = dd; lb = x; } }
        if (lb) { h = lb.h; this.lost.splice(this.lost.indexOf(lb), 1); h.lastWrist = null; }
        else h = { id: `h${this.nextId++}`, kind: 'hand', f: {}, pinch: false, on: 0, off: 0, vel: 0, born: now };
      }
      next.push(this._read(h, d, dt, now));
    }
    for (const h of prev) this.lost.push({ h, t: now });
    this.hands = next;
    return next;
  }

  _read(h, d, dt, now) {
    const P = {};
    for (const i of USED) {
      const fx = h.f[`${i}x`] || (h.f[`${i}x`] = new OneEuro());
      const fy = h.f[`${i}y`] || (h.f[`${i}y`] = new OneEuro());
      P[i] = { x: fx.f(d.raw[i].x, dt), y: fy.f(d.raw[i].y, dt) };
    }
    const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const v = d.v3;
    // Depth counts half: MediaPipe's z is noisy, but it stops an edge-on hand from faking a pinch.
    const dz = (i, j, w = 0.5) => Math.hypot(v[i][0] - v[j][0], v[i][1] - v[j][1], w * (v[i][2] - v[j][2]));
    const size = Math.max(dz(0, 9, 1), dz(5, 17, 1) * 1.35, 20);    // rotation-proof hand size
    const gap = dz(4, 8), r = gap / size;
    const lim = h.on ? 0.34 : 0.3;                                    // easier to keep closing than to start
    const shut = r < lim && dz(4, 8, 1) / size < 0.42 && gap < dz(4, 7) * 1.1 && dz(4, 12) > gap * 1.4;   // thumb on the index TIP, not a fist
    const screenSize = Math.max(D(d.raw[0], d.raw[9]), 30);

    const wrist = d.raw[0];
    if (h.lastWrist) h.vel = h.vel * 0.6 + 0.4 * D(wrist, h.lastWrist) / Math.max(dt, 1e-3);
    h.lastWrist = { ...wrist };
    const young = now - h.born < 0.3;
    const pt = { x: (d.raw[4].x + d.raw[8].x) / 2, y: (d.raw[4].y + d.raw[8].y) / 2 };

    if (!h.pinch) {
      // A pinch counts once it stays closed for 3 frames without the hand flying about.
      if (shut && !young && h.vel < 1100) {
        if (!h.on) h.anchor = pt;
        h.on++;
        if (D(pt, h.anchor) > screenSize * 1.0) { h.on = 1; h.anchor = pt; }
        if (h.on >= 3) { h.pinch = true; h.off = 0; }
      } else h.on = 0;
    } else {
      h.off = r > 0.42 ? h.off + 1 : 0;
      if (h.off >= 2) { h.pinch = false; h.on = 0; }
    }
    h.ratio = r;


    h.raw0 = d.raw[0];
    h.pts = d.raw;
    h.size = screenSize;
    h.pinchAmt = h.pinch ? 1 : Math.min(0.95, Math.max(0, (0.6 - r) / 0.32) * (0.4 + 0.2 * Math.min(h.on, 3)));
    h.pinchPt = { x: (P[4].x + P[8].x) / 2, y: (P[4].y + P[8].y) / 2 };
    h.fast = h.vel > 1400;
    h.marks = TIPS.map(i => ({ i, ...P[i] }));
    h.tips = h.pinch ? [] : [8, 12, 16, 20].map(i => ({ k: i, x: P[i].x, y: P[i].y }));
    return h;
  }
}
