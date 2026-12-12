// AirHARP — chrome. Quiet, small, fades while playing.
import { BOOK, BOOK_INTRO, prettyNote } from './book.js';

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
  book: ico('<path d="M12 7c-2-1.6-5-2-8-1.5v12.5c3-.5 6-.1 8 1.5 2-1.6 5-2 8-1.5V5.5C17 5 14 5.4 12 7zM12 7v12.5"/>'),
  prev: ico('<path d="M14.5 6 8.5 12l6 6"/>', 18),
  next: ico('<path d="M9.5 6l6 6-6 6"/>', 18),
  play: ico('<path d="M8.5 5.8v12.4a.6.6 0 0 0 .92.5l9.6-6.2a.6.6 0 0 0 0-1L9.42 5.3a.6.6 0 0 0-.92.5z" fill="currentColor"/>', 16),
  again: ico('<path d="M19 12a7 7 0 1 1-2.2-5.1"/><path d="M19.2 4.5v4.2h-4.2"/>', 16),
  stop: ico('<rect x="6.5" y="6.5" width="11" height="11" rx="2" fill="currentColor"/>', 16),
  close: ico('<path d="M7 7l10 10M17 7 7 17"/>', 16)
};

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

// The lid: a small harp drawn in strings. Pillar at left, neck curving over, soundboard below.
// Strings are vertical; their tops follow y = 30 + 120t² along the neck, bottoms a straight slant.
const HARP_N = 17;
function harpArt() {
  const X0 = 62, X1 = 338;
  let g = '';
  for (let i = 1; i <= HARP_N; i++) {
    const t = i / HARP_N, x = (X0 + (X1 - X0) * t).toFixed(1);
    const y0 = (30 + 150 * t * t).toFixed(1), y1 = (322 - 112 * t).toFixed(1);
    g += `<g class="st" data-x="${x}" style="--i:${i - 1}"><line class="gl" x1="${x}" x2="${x}" y1="${y0}" y2="${y1}"/><line class="co" x1="${x}" x2="${x}" y1="${y0}" y2="${y1}"/><circle class="pg" cx="${x}" cy="${y0}" r="1.7"/></g>`;
  }
  return `<svg class="harp" viewBox="0 0 400 350" aria-hidden="true">
    <path class="fr pl" d="M56 22V322M66 30V322"/><path class="fr nk" d="M56 22Q200 24 338 180"/><path class="fr sb" d="M56 322L338 210"/>
    <path class="fr ft" d="M36 330H92"/>
    <g class="strings">${g}</g></svg>`;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mmss = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
};

export function createUI({ scales = [], scaleId } = {}) {
  const cb = {};
  let phase = 'intro', current = scaleId || (scales[0] && scales[0].id), count = 0;
  let idleT = 0, clipT = 0, menuOpen = false, recording = false, lastTime = '';

  const root = document.createElement('div');
  root.id = 'ui';
  root.dataset.phase = phase;
  root.innerHTML = `
  <section class="veil">
    <div class="lid">
      ${harpArt()}
      <div class="side">
        <div class="word" role="img" aria-label="AirHARP"><span class="w1" aria-hidden="true">Air</span><span class="w2" aria-hidden="true">HARP</span></div>
        <div class="slot">
          <button class="begin" type="button">begin</button>
          <div class="cap">camera and sound</div>
          <div class="track" role="progressbar" aria-valuemin="0" aria-valuemax="100" data-ind><i></i></div>
        </div>
      </div>
    </div>
  </section>
  <div class="hint" aria-hidden="true">${hint}</div>
  <button class="tb camoff" type="button" title="Camera off. Try again" aria-label="Camera off. Try again">${ICONS.camoff}</button>
  <div class="chip" role="status"><a class="save" href="#" download>${ICONS.save}<span>Save clip</span></a><button class="tb dismiss" type="button" aria-label="Dismiss">${ICONS.close}</button></div>
  <div class="bookwrap">
    <aside class="book" id="airharp-book" aria-label="Notes" inert>
      <header class="bh">
        <button class="tb bprev" type="button" aria-label="Previous chapter">${ICONS.prev}</button>
        <h2 class="bt" aria-live="polite"></h2>
        <button class="tb bnext" type="button" aria-label="Next chapter">${ICONS.next}</button>
        <button class="tb bhide" type="button" aria-label="Hide notes">${ICONS.close}</button>
      </header>
      <div class="dots" role="tablist" aria-label="Chapters"></div>
      <div class="bb"></div>
    </aside>
  </div>
  <div class="dock" role="toolbar" aria-label="AirHARP">
    <div class="menu" role="listbox" aria-label="Scale"></div>
    <button class="tb scale" type="button" aria-haspopup="listbox" aria-expanded="false" aria-label="Scale">${ICONS.scale}<span></span></button>
    <i class="sep"></i>
    <button class="tb rec" type="button" aria-pressed="false" aria-label="Record">${ICONS.rec}<span class="t">00:00</span></button>
    <button class="tb bk" type="button" aria-pressed="false" aria-expanded="false" aria-controls="airharp-book" aria-label="Notes" title="Notes (B)">${ICONS.book}</button>
    <button class="tb undo" type="button" aria-label="Undo" title="Undo" disabled>${ICONS.undo}</button>
    <button class="tb clear" type="button" aria-label="Clear" title="Clear" disabled>${ICONS.clear}</button>
    <button class="tb fs" type="button" aria-label="Fullscreen" title="Fullscreen"><span class="e">${ICONS.fsIn}</span><span class="x">${ICONS.fsOut}</span></button>
  </div>`;
  document.body.appendChild(root);

  const $ = (s) => root.querySelector(s);
  const dock = $('.dock'), menu = $('.menu'), scaleBtn = $('.scale'), scaleLbl = $('.scale span');
  const recBtn = $('.rec'), recT = $('.rec .t'), undoBtn = $('.undo'), clearBtn = $('.clear'), fsBtn = $('.fs');
  const bookBtn = $('.bk'), panel = $('.book'), bTitle = $('.bh .bt'), bBody = $('.bb'), bDots = $('.dots'), bPrev = $('.bprev'), bNext = $('.bnext');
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


  // ---- notes book
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* private mode */ } },
  };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const chapterOf = (id) => { const i = BOOK.findIndex((c) => c.scaleId === id); return i < 0 ? 0 : i; };
  let chap = chapterOf(current), bookIsOpen = store.get('airharp.book') === '1', notifyRestore = bookIsOpen;
  let vstate = null, rows = [];

  bDots.innerHTML = BOOK.map((c, i) => `<button class="dot" type="button" role="tab" data-i="${i}" aria-label="${esc(c.title)}"></button>`).join('');
  const dotEls = [...bDots.children];

  function renderChapter(keepScroll) {
    const c = BOOK[chap];
    bTitle.textContent = c.title;
    dotEls.forEach((d, i) => {
      d.setAttribute('aria-selected', String(i === chap));
      d.classList.toggle('live', BOOK[i].scaleId === current);
    });
    bBody.innerHTML = `
      <p class="bn">${esc(c.notes)}</p>
      <p class="bf">${esc(c.feel)}</p>
      <p class="bx">${esc(c.text)}</p>
      ${c.verses && c.verses.length ? `<ul class="vs">${c.verses.map((v, vi) => `
        <li class="v" data-vi="${vi}" data-id="${esc(v.id)}" data-state="idle">
          <div class="vh"><span class="vn">${esc(v.name)}</span>${v.trad ? '<span class="tr">trad.</span>' : ''}
            <span class="va">
              <button class="vb vplay" type="button" data-act="start" aria-label="Play ${esc(v.name)}">${ICONS.play}</button>
              <button class="vb vagain" type="button" data-act="listen" aria-label="Listen again">${ICONS.again}</button>
              <button class="vb vstop" type="button" data-act="stop" aria-label="Stop">${ICONS.stop}</button>
            </span></div>
          <ol class="nc">${v.notes.map(([n, b]) => `<li style="--b:${b}">${esc(prettyNote(n))}</li>`).join('')}</ol>
        </li>`).join('')}</ul>` : ''}
      <p class="bi">${esc(BOOK_INTRO)}</p>`;
    rows = [...bBody.querySelectorAll('.v')];
    if (!keepScroll) bBody.scrollTop = 0;
    paintVerse(false);
  }
  function paintVerse(follow) {
    rows.forEach((r) => {
      const on = vstate && vstate.id === r.dataset.id;
      const mode = on ? vstate.mode : 'idle';
      r.dataset.state = mode;
      const chips = r.querySelectorAll('.nc li');
      chips.forEach((c, i) => {
        const done = on && (mode === 'done' || i < vstate.index);
        const cur = on && mode !== 'done' && i === vstate.index;
        c.classList.toggle('done', !!done);
        c.classList.toggle('cur', !!cur);
        if (cur) { c.setAttribute('aria-current', 'step'); if (follow && bookIsOpen) c.scrollIntoView({ block: 'nearest', behavior: reduce.matches ? 'auto' : 'smooth' }); }
        else c.removeAttribute('aria-current');
      });
    });
  }
  function gotoChapter(i, keepScroll) {
    chap = (i + BOOK.length) % BOOK.length;
    renderChapter(keepScroll);
  }
  bPrev.addEventListener('click', () => gotoChapter(chap - 1));
  bNext.addEventListener('click', () => gotoChapter(chap + 1));
  bDots.addEventListener('click', (e) => { const d = e.target.closest('.dot'); if (d) gotoChapter(+d.dataset.i); });
  bBody.addEventListener('click', (e) => {
    const b = e.target.closest('.vb');
    if (!b) return;
    const row = b.closest('.v'), ch = BOOK[chap], verse = ch.verses[+row.dataset.vi];
    cb.verse && cb.verse({ chapter: ch, verse, action: b.dataset.act });
  });
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); setBook(false); bookBtn.focus({ preventScroll: true }); } });

  function setBook(open, silent) {
    open = !!open;
    if (open === bookIsOpen) return;
    if (open && !bookIsOpen) { chap = chapterOf(current); renderChapter(); }
    bookIsOpen = open;
    root.toggleAttribute('data-book', open);
    panel.inert = !open;
    bookBtn.setAttribute('aria-pressed', String(open));
    bookBtn.setAttribute('aria-expanded', String(open));
    store.set('airharp.book', open ? '1' : '0');
    if (open) wake();
    if (!silent) cb.bookToggle && cb.bookToggle(open);
  }
  bookBtn.addEventListener('click', () => setBook(!bookIsOpen));
  $('.bhide').addEventListener('click', () => { setBook(false); });

  renderChapter();
  if (bookIsOpen) { root.setAttribute('data-book', ''); panel.inert = false; bookBtn.setAttribute('aria-pressed', 'true'); bookBtn.setAttribute('aria-expanded', 'true'); }

  paintScale();

  // ---- intro: the harp answers a passing pointer
  const harpEl = $('.harp'), strs = [...root.querySelectorAll('.st')];
  let lastHit = -1, lastHitT = 0;
  function pluck(el, amp) {
    el.animate([
      { transform: `translateX(${amp}px)` }, { transform: `translateX(${-amp * .8}px)` }, { transform: `translateX(${amp * .55}px)` },
      { transform: `translateX(${-amp * .3}px)` }, { transform: 'translateX(0)' }], { duration: 520, easing: 'ease-out' });
    el.querySelector('.gl').animate([{ opacity: .95 }, { opacity: 0 }], { duration: 1500, easing: 'ease-out' });
  }
  root.querySelector('.veil').addEventListener('pointermove', (e) => {
    if (phase !== 'intro') return;
    const r = harpEl.getBoundingClientRect(), k = r.width / 400;
    const x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k;
    if (y < 20 || y > 330) return;
    let bi = -1, bd = 9;
    strs.forEach((el, i) => { const d = Math.abs(+el.dataset.x - x); if (d < bd) { bd = d; bi = i; } });
    const now = performance.now();
    if (bi < 0 || (bi === lastHit && now - lastHitT < 450)) return;
    lastHit = bi; lastHitT = now;
    pluck(strs[bi], 1.4);
  }, { passive: true });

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
      panel.inert = !(bookIsOpen && playing());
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
    setScale(id) { current = id; paintScale(); if (BOOK.some((c) => c.scaleId === id)) gotoChapter(chapterOf(id), chapterOf(id) === chap); else renderChapter(true); },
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
    onVerse(f) { cb.verse = f; },
    onBookToggle(f) {
      cb.bookToggle = f;
      if (notifyRestore) { notifyRestore = false; Promise.resolve().then(() => f(true)); }
    },
    toggleBook(force) { setBook(force === undefined ? !bookIsOpen : !!force); },
    bookOpen() { return bookIsOpen; },
    bookRect() {
      if (!bookIsOpen) return null;
      const w = panel.offsetParent.getBoundingClientRect();   // layout box, ignoring the open/close slide
      return new DOMRect(w.left + panel.offsetLeft, w.top + panel.offsetTop, panel.offsetWidth, panel.offsetHeight);
    },
    setVerse(state) {
      vstate = state && state.id ? { id: state.id, index: state.index | 0, mode: state.mode || 'follow' } : null;
      if (vstate) {
        const ci = BOOK.findIndex((c) => (c.verses || []).some((v) => v.id === vstate.id));
        if (ci >= 0 && ci !== chap) { chap = ci; renderChapter(); }
      }
      paintVerse(true);
    },
    wake
  };
  return ui;
}
