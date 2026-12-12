import { createUI } from './ui.js';
import { theme } from './theme.js';
import { SCALES, scaleById } from './scales.js';
import { Field } from './strings.js';
import { Harp } from './audio.js';
import { Tracker } from './tracker.js';
import { Gestures } from './gestures.js';
import { Pointers } from './pointer.js';
import { Renderer } from './render.js';
import { Recorder } from './recorder.js';
import { Verses } from './verse.js';

const canvas = document.getElementById('stage');
const video = document.getElementById('cam');

const store = {
  get(k, d) { try { return localStorage.getItem(k) ?? d; } catch (_) { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} },
};

let scale = scaleById(store.get('airharp.scale', store.get('ito.scale', 'hirajoshi')));
const ui = createUI({ scales: SCALES.map(({ id, name, notes }) => ({ id, name, notes })), scaleId: scale.id });

const renderer = new Renderer(canvas, theme);
const view = renderer.resize();
const field = new Field();
const harp = new Harp();
const tracker = new Tracker();
const recorder = new Recorder(canvas, () => harp.stream);
let lastActivity = 0, everMade = false;

let verses = null;
const gestures = new Gestures({ field, harp, fx: renderer, view, scale, onActivity: () => { lastActivity = performance.now() / 1000; }, onPluck: (s, t) => verses?.onPluck(s, t) });
const pointers = new Pointers(canvas, field, gestures);
field.onChange = () => { ui.setStringCount(field.strings.length); if (field.strings.length) everMade = true; };
ui.setStringCount(0);

let phase = 'intro', camOn = false, debug = false, lastVT = -1, extra = [];

// ---- camera -----------------------------------------------------------------
async function startCamera() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
    });
    video.srcObject = stream;
    await video.play().catch(() => {});
    camOn = true;
    return true;
  } catch (e) {
    camOn = false;
    return false;
  }
}

function goLive() {
  phase = camOn ? 'live' : 'nocamera';
  ui.setPhase(phase);
  lastActivity = performance.now() / 1000;
}

ui.onBegin(() => {
  harp.unlock();                                // must happen inside the click
  ui.setPhase('loading'); ui.setLoading(0);
  phase = 'loading';
  const cam = startCamera();
  const model = tracker.init(f => ui.setLoading(f)).then(() => true, e => { console.warn('hand model', e); return false; });
  cam.then(ok => { if (!ok) goLive(); });       // no camera: play with mouse / touch right away
  Promise.all([cam, model]).then(([ok, m]) => { if (!m) camOn = false; if (phase === 'loading' || ok) goLive(); });
});

ui.onRetryCamera(async () => {
  if (await startCamera()) { if (!tracker.lm) await tracker.init(() => {}).catch(() => {}); goLive(); }
});

// ---- controls ---------------------------------------------------------------
function setScale(id) {
  scale = scaleById(id);
  gestures.scale = scale;
  field.rescale(scale);
  ui.setScale(scale.id);
  store.set('airharp.scale', scale.id);
}
ui.onScale(setScale);

// ---- notes book ---------------------------------------------------------------
verses = new Verses({ field, harp, fx: renderer, view, ui, setScale, bookRect: () => ui.bookRect?.() });
ui.onVerse?.(({ chapter, verse, action }) => {
  const t = performance.now() / 1000;
  lastActivity = t;
  if (action === 'start') verses.start(chapter, verse, t);
  else if (action === 'listen') verses.listen(t);
  else verses.stop();
});
ui.onBookToggle?.(open => { renderer.labels = open; });

ui.onUndo(() => { if (field.undo()) for (const s of field.strings) s.glow = 0.4; });
ui.onClear(() => { verses.stop(); for (const s of field.strings) { harp.damp(s, 0.08); renderer.puff(s.at(0.5)); } field.clear(); });

async function toggleRecord() {
  if (recorder.on) {
    const clip = await recorder.stop();
    ui.setRecording(false, 0);
    if (clip && clip.size) ui.clipReady(clip.url, clip.name);
  } else if (recorder.start()) {
    ui.setRecording(true, 0);
  }
}
ui.onRecord(toggleRecord);

addEventListener('keydown', e => {
  if (e.target.closest && e.target.closest('input, textarea, [role="menu"], [role="listbox"]')) return;
  const k = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); ui.wake(); field.undo(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (k === 'z') field.undo();
  else if (k === 'c') { verses.stop(); for (const s of field.strings) harp.damp(s, 0.08); field.clear(); }
  else if (k === 'b') ui.toggleBook?.();
  else if (k === 'r' && phase !== 'intro') toggleRecord();
  else if (k === 's') setScale(SCALES[(SCALES.indexOf(scale) + 1) % SCALES.length].id);
  else if (k >= '1' && k <= String(SCALES.length)) setScale(SCALES[+k - 1].id);
  else if (k === 'h') debug = !debug;
  else return;
  ui.wake();
});

addEventListener('resize', () => {
  const ow = view.w, oh = view.h, n = renderer.resize();
  field.resize(ow, oh, n.w, n.h);
  view.w = n.w; view.h = n.h;
});

// ---- frame loop ---------------------------------------------------------------
let last = performance.now(), recTick = 0;
function frame(now) {
  const t = now / 1000, dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;

  let hands = tracker.hands;
  if (camOn && tracker.lm && video.readyState >= 2 && video.currentTime !== lastVT) {
    lastVT = video.currentTime;
    hands = tracker.update(video, renderer.mapper(video), now);
  }
  const agents = (camOn ? hands : []).concat(pointers.agents(), extra);
  if (phase === 'live' || phase === 'nocamera') { gestures.update(agents, t); verses.update(t); }

  renderer.draw(t, dt, {
    video, live: camOn, field, drafts: gestures.drafts, agents, scale, debug, busy: gestures.busyEnds(),
  });

  if (phase === 'live' || phase === 'nocamera') {
    const idle = t - lastActivity;
    ui.showHint(!field.strings.length && !gestures.drafts.length && !verses.active && idle > (everMade ? 8 : 0.6));
  }
  if (recorder.on && now - recTick > 250) { recTick = now; ui.setRecording(true, recorder.seconds); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Small handle for tinkering in the console (and for automated tests).
window.airharp = { field, gestures, harp, tracker, renderer, setScale, verses, ui, setAgents: a => { extra = a || []; } };
