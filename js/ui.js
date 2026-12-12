// AirHARP — chrome. Quiet, small, fades while playing.
const ico = (d, s = 20) =>
  `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

const ICONS = {
  scale: ico('<path d="M6 14v6M11 8v12M16 4v16M21 10v10" transform="translate(-3 0)"/>', 18),
  rec: ico('<g class="rg"><circle cx="12" cy="12" r="8.5"/><rect class="rdot" x="8.6" y="8.6" width="6.8" height="6.8" rx="3.4"/></g>'),
  undo: ico('<path d="M9 6 5 10l4 4"/><path d="M5 10h8.5a5 5 0 0 1 0 10H10"/>'),
  clear: ico('<path d="M7 7l10 10M17 7 7 17"/>'),
  fsIn: ico('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'),
  fsOut: ico('<path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/>'),
  camoff: ico('<rect x="3" y="7" width="13" height="10" rx="2"/><path d="M16 11l5-3v8l-5-3"/><path d="M4 4l16 16"/>'),
  save: ico('<path d="M12 4v10M8 10l4 4 4-4M5 19h14"/>'),
  close: ico('<path d="M7 7l10 10M17 7 7 17"/>', 16)
};

const PORTRAIT = [
  [40, 150, 150, 340], [110, 110, 260, 290], [520, 70, 450, 300], [580, 210, 500, 350],
  [60, 920, 170, 650], [170, 960, 300, 710], [480, 940, 370, 700], [570, 890, 500, 670]
];
const STRINGS = [
  [60, 470, 190, 100], [120, 530, 260, 150], [185, 575, 330, 235], [250, 600, 400, 330],
  [940, 440, 830, 80], [880, 520, 735, 125], [800, 580, 665, 245]
];

const hint = `
<svg viewBox="0 0 400 240" aria-hidden="true">
  <path class="h-glow" d="M110 120 Q200 120 290 120"/>
  <path class="h-line" d="M110 120 Q200 120 290 120"/>
  <g class="h-pegs"><circle class="h-peg" cx="110" cy="120" r="2.4"/><circle class="h-peg" cx="290" cy="120" r="2.4"/></g>
  <g class="h-a"><circle class="h-ring" r="15"/><circle class="h-dot" r="3.6"/></g>
  <g class="h-b"><circle class="h-ring" r="15"/><circle class="h-dot" r="3.6"/></g>
  <line class="h-trail" x1="218" y1="30" x2="182" y2="212"/>
  <g class="h-c"><circle class="h-dot" r="3.6"/></g>
</svg>`;

const mark = `
<svg class="mark" viewBox="0 0 445 120" role="img" aria-label="AirHARP">
  <defs><linearGradient id="thr" x1="-180" x2="625" y1="0" y2="0" gradientUnits="userSpaceOnUse">
    <stop offset="0" stop-color="#f3e9d8" stop-opacity="0"/><stop offset=".34" stop-color="#f3e9d8" stop-opacity=".4"/>
    <stop offset=".66" stop-color="#f3e9d8" stop-opacity=".4"/><stop offset="1" stop-color="#f3e9d8" stop-opacity="0"/></linearGradient></defs>
  <path class="thread" d="M-180 54H625"/>
  <path class="stem" d="M19 98L44 28l25 70M29 70h30"/>
  <path class="stem" d="M92 54v44"/><circle class="dot" cx="92" cy="34" r="3.6"/>
  <path class="stem" d="M118 54v44M118 70q0-16 16-16h8"/>
  <path class="stem" d="M176 28v70M220 28v70M176 62h44"/>
  <path class="stem" d="M244 98l25-70 25 70M254 70h30"/>
  <path class="stem" d="M318 28v70M318 28h24a17.5 17.5 0 0 1 0 35h-24m22 0l20 35"/>
  <path class="stem" d="M384 28v70M384 28h24a17.5 17.5 0 0 1 0 35h-24"/>
</svg>`;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mmss = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
};

export function createUI({ scales = [], scaleId } = {}) {
  const cb = {};
  let phase = 'intro', current = scaleId || (scales[0] && scales[0].id), count = 0;
  let idleT = 0, clipT = 0, menuOpen = false, recording = false, lastTime = '';

  const tall = innerHeight > innerWidth;
  const root = document.createElement('div');
  root.id = 'ui';
  root.dataset.phase = phase;
  root.innerHTML = `
  <section class="veil">
    <svg class="idle-art" viewBox="${tall ? '0 0 600 1000' : '0 0 1000 600'}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      ${(tall ? PORTRAIT : STRINGS).map(([a, b, c, d], i) => `<path class="s" d="M${a} ${b}L${c} ${d}"/><path class="g" style="animation-delay:${(i * 1.9) % 9}s" d="M${a} ${b}L${c} ${d}"/><circle cx="${a}" cy="${b}" r="2"/><circle cx="${c}" cy="${d}" r="2"/>`).join('')}
    </svg>
    ${mark}
    <div class="slot">
      <button class="begin" type="button">begin</button>
      <div class="cap">camera and sound</div>
      <div class="track" role="progressbar" aria-valuemin="0" aria-valuemax="100" data-ind><i></i></div>
    </div>
  </section>
  <div class="hint" aria-hidden="true">${hint}</div>
  <button class="tb camoff" type="button" title="Camera off. Try again" aria-label="Camera off. Try again">${ICONS.camoff}</button>
  <div class="chip" role="status"><a class="save" href="#" download>${ICONS.save}<span>Save clip</span></a><button class="tb dismiss" type="button" aria-label="Dismiss">${ICONS.close}</button></div>
  <div class="dock" role="toolbar" aria-label="AirHARP">
    <div class="menu" role="listbox" aria-label="Scale"></div>
    <button class="tb scale" type="button" aria-haspopup="listbox" aria-expanded="false" aria-label="Scale">${ICONS.scale}<span></span></button>
    <i class="sep"></i>
    <button class="tb rec" type="button" aria-pressed="false" aria-label="Record">${ICONS.rec}<span class="t">00:00</span></button>
    <button class="tb undo" type="button" aria-label="Undo" title="Undo" disabled>${ICONS.undo}</button>
    <button class="tb clear" type="button" aria-label="Clear" title="Clear" disabled>${ICONS.clear}</button>
    <button class="tb fs" type="button" aria-label="Fullscreen" title="Fullscreen"><span class="e">${ICONS.fsIn}</span><span class="x">${ICONS.fsOut}</span></button>
  </div>`;
  document.body.appendChild(root);

  const $ = (s) => root.querySelector(s);
  const dock = $('.dock'), menu = $('.menu'), scaleBtn = $('.scale'), scaleLbl = $('.scale span');
  const recBtn = $('.rec'), recT = $('.rec .t'), undoBtn = $('.undo'), clearBtn = $('.clear'), fsBtn = $('.fs');
  const chip = $('.chip'), save = $('.save'), track = $('.track'), hintEl = $('.hint');

  // ---- scale menu
  menu.innerHTML = scales.map((s) =>
    `<button class="opt" type="button" role="option" tabindex="-1" data-id="${esc(s.id)}"><span class="nm">${esc(s.name)}</span><span class="nt">${esc(s.notes || '')}</span></button>`).join('');
  const opts = [...menu.querySelectorAll('.opt')];
  function paintScale() {
    const s = scales.find((x) => x.id === current);
    scaleLbl.textContent = s ? s.name : '';
    opts.forEach((o) => o.setAttribute('aria-selected', String(o.dataset.id === current)));
  }
  function openMenu() {
    menuOpen = true;
    menu.dataset.open = '';
    scaleBtn.setAttribute('aria-expanded', 'true');
    (opts.find((o) => o.dataset.id === current) || opts[0])?.focus({ preventScroll: true });
  }
  function closeMenu(refocus) {
    if (!menuOpen) return;
    menuOpen = false;
    delete menu.dataset.open;
    scaleBtn.setAttribute('aria-expanded', 'false');
    if (refocus) scaleBtn.focus({ preventScroll: true });
    wake();
  }
  scaleBtn.addEventListener('click', () => (menuOpen ? closeMenu(true) : openMenu()));
  scaleBtn.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); if (!menuOpen) openMenu(); }
  });
  menu.addEventListener('click', (e) => {
    const o = e.target.closest('.opt');
    if (!o) return;
    current = o.dataset.id;
    paintScale();
    closeMenu(true);
    cb.scale && cb.scale(current);
  });
  menu.addEventListener('keydown', (e) => {
    const i = opts.indexOf(document.activeElement);
    const go = (n) => { e.preventDefault(); opts[(n + opts.length) % opts.length].focus({ preventScroll: true }); };
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(opts.length - 1);
    else if (e.key === 'Tab') closeMenu(false);
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menuOpen) closeMenu(true); });
  document.addEventListener('pointerdown', (e) => {
    if (menuOpen && !menu.contains(e.target) && !scaleBtn.contains(e.target)) closeMenu(false);
  });

  // ---- toolbar buttons
  recBtn.addEventListener('click', () => cb.record && cb.record());
  undoBtn.addEventListener('click', () => cb.undo && cb.undo());
  clearBtn.addEventListener('click', () => cb.clear && cb.clear());
  $('.camoff').addEventListener('click', () => cb.retry && cb.retry());
  $('.begin').addEventListener('click', () => cb.begin && cb.begin());

  // ---- fullscreen
  const de = document.documentElement;
  const reqFs = de.requestFullscreen || de.webkitRequestFullscreen;
  const isFs = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  if (!reqFs || document.fullscreenEnabled === false) fsBtn.hidden = true;
  fsBtn.addEventListener('click', () => {
    try {
      const p = isFs() ? (document.exitFullscreen || document.webkitExitFullscreen).call(document) : reqFs.call(de);
      p && p.catch && p.catch(() => {});
    } catch (_) { /* unsupported */ }
  });
  const fsSync = () => { fsBtn.classList.toggle('on', isFs()); fsBtn.setAttribute('aria-label', isFs() ? 'Exit fullscreen' : 'Fullscreen'); };
  document.addEventListener('fullscreenchange', fsSync);
  document.addEventListener('webkitfullscreenchange', fsSync);

  // ---- auto-fade
  const playing = () => phase === 'live' || phase === 'nocamera';
  const canHover = matchMedia('(hover: hover)');
  function kbFocus() { try { return dock.matches(':has(:focus-visible)'); } catch (_) { return false; } }
  function fade() {
    if (!playing()) return;
    if (menuOpen || (canHover.matches && dock.matches(':hover')) || kbFocus()) { idleT = setTimeout(fade, 1000); return; }
    dock.classList.add('idle');
  }
  function wake() {
    dock.classList.remove('idle');
    clearTimeout(idleT);
    if (playing()) idleT = setTimeout(fade, 2500);
  }
  ['pointermove', 'pointerdown', 'keydown'].forEach((t) => window.addEventListener(t, wake, { passive: true }));
  window.addEventListener('touchstart', wake, { passive: true });

  // ---- clip chip
  function hideChip() { clearTimeout(clipT); delete chip.dataset.show; }
  function armChip(ms) { clearTimeout(clipT); clipT = setTimeout(hideChip, ms); }
  $('.dismiss').addEventListener('click', hideChip);
  save.addEventListener('click', () => armChip(2500));
  chip.addEventListener('pointerenter', () => clearTimeout(clipT));
  chip.addEventListener('pointerleave', () => { if ('show' in chip.dataset) armChip(4000); });

  paintScale();

  const ui = {
    el: root,
    onBegin(f) { cb.begin = f; },
    onScale(f) { cb.scale = f; },
    onRecord(f) { cb.record = f; },
    onUndo(f) { cb.undo = f; },
    onClear(f) { cb.clear = f; },
    onRetryCamera(f) { cb.retry = f; },
    setPhase(p) {
      phase = p;
      root.dataset.phase = p;
      if (p !== 'intro' && p !== 'loading') wake();
      if (!playing()) { closeMenu(false); clearTimeout(idleT); }
    },
    setLoading(f) {
      if (f == null || Number.isNaN(f)) {
        track.setAttribute('data-ind', '');
        track.removeAttribute('aria-valuenow');
      } else {
        const v = Math.min(1, Math.max(0, f));
        track.removeAttribute('data-ind');
        track.style.setProperty('--p', v);
        track.setAttribute('aria-valuenow', Math.round(v * 100));
      }
    },
    setScale(id) { current = id; paintScale(); },
    setRecording(on, seconds) {
      if (on !== recording) {
        recording = on;
        recBtn.classList.toggle('on', on);
        dock.classList.toggle('is-rec', on);
        recBtn.setAttribute('aria-pressed', String(on));
        recBtn.setAttribute('aria-label', on ? 'Stop recording' : 'Record');
        if (!on) { lastTime = ''; recT.textContent = '00:00'; }
      }
      if (on) {
        const t = mmss(seconds);
        if (t !== lastTime) { lastTime = t; recT.textContent = t; }
      }
    },
    setStringCount(n) {
      count = n;
      undoBtn.disabled = clearBtn.disabled = !n;
    },
    showHint(show) { hintEl.classList.toggle('show', !!show); },
    clipReady(url, filename) {
      save.href = url;
      save.download = filename || 'airharp.webm';
      chip.dataset.show = '';
      armChip(12000);
    },
    wake
  };
  return ui;
}
