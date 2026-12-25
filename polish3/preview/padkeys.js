/* Keyboard and controller play for PC (Claude Duet, 2026-12-23, from "What God of the Cataclysm needs next",
   Before it goes on sale: "Full keyboard and controller play for PC. Only a few screens take keys today.";
   Jonathan: "Keep working on these and adding them in").
   What lives here (window.gocPad):
   - Keys, when you aren't typing in a box: 1 to 9 pick the story's choices, R rolls (or Begins a new story),
     / jumps to the text box, [ and ] change tabs, Esc closes the open sheet, ? shows the keys. Arrow keys move
     between buttons once one has focus (Tab gets you there); Enter and Space press it, as always.
   - Any standard controller (Xbox, PlayStation, Switch Pro, most PC pads) through the browser's Gamepad API:
     D-pad or left stick moves between buttons, A presses, B closes, X rolls, Y jumps to the choices,
     LB and RB change tabs, the right stick scrolls, Start shows the buttons. Left and right change a drop-down.
   - A clear focus ring so you can see where you are, and number badges on the choices once you use keys or a pad.
   Nothing in app/tabledm.js. Sheets that close themselves on Esc (crafting bench, profile, share) are left to
   their own handlers. */
(function () {
  'use strict';
  const W = window, D = document;
  const vis = el => !!(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
  const fine = () => { try { return W.matchMedia('(hover: hover) and (pointer: fine)').matches; } catch (e) { return false; } };
  const typing = el => !!(el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)));
  const OWN_ESC = ['benchPop', 'pfSheet', 'shPop']; // these close themselves on Esc
  const FOCUS = 'button,a[href],select,input:not([type=hidden]),textarea,[tabindex]:not([tabindex="-1"])';

  /* ---------- where the player is: the top sheet, or the page ---------- */
  function scope() {
    const m = D.querySelector('#modal .modal');
    if (m && vis(m)) return m;
    const L = [...D.querySelectorAll('[role="dialog"],[aria-modal="true"]')].filter(vis);
    return L.length ? L[L.length - 1] : D.body;
  }
  const inScope = () => [...scope().querySelectorAll(FOCUS)].filter(el => !el.disabled && vis(el) && el.getAttribute('aria-hidden') !== 'true');
  const options = () => [...D.querySelectorAll('.optchips [data-opt]')].filter(el => vis(el) && !el.disabled);

  function focusEl(el) {
    if (!el) return false;
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
    try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {}
    return true;
  }

  /* ---------- moving between buttons by direction ---------- */
  function move(dir) {
    const L = inScope(); if (!L.length) return false;
    const cur = D.activeElement;
    if (!cur || cur === D.body || !L.includes(cur)) {
      const vh = innerHeight, first = L.find(el => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < vh; }) || L[0];
      return focusEl(first);
    }
    const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2, hz = dir === 'left' || dir === 'right';
    const C = [];
    for (const el of L) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const main = dir === 'left' ? -dx(x) : dir === 'right' ? dx(x) : dir === 'up' ? -(y - ay) : y - ay;
      if (main <= 2) continue;
      // same row (left/right) or the nearest row (up/down) wins, then the closest across
      const overlap = hz ? Math.min(r.bottom, a.bottom) - Math.max(r.top, a.top) > 4 : true;
      C.push({ el, main, side: hz ? Math.abs(y - ay) : Math.abs(x - ax), overlap, h: r.height });
    }
    function dx(x) { return x - ax; }
    let best = null;
    if (hz) {
      const row = C.filter(c => c.overlap).sort((p, q) => p.main - q.main);
      best = row.length ? row[0].el : (C.sort((p, q) => (p.main + p.side * 2.5) - (q.main + q.side * 2.5))[0] || {}).el;
    } else if (C.length) {
      const near = Math.min(...C.map(c => c.main));
      best = C.filter(c => c.main <= near + Math.max(12, c.h * 0.6)).sort((p, q) => p.side - q.side)[0].el;
    }
    return best ? focusEl(best) : false;
  }

  /* ---------- the actions ---------- */
  function press(el) { if (el && !el.disabled) { el.click(); return true; } return false; }
  function pick(n) { return press(options()[n - 1]); }
  function roll() {
    const r = [...scope().querySelectorAll('[data-roll]')].find(el => vis(el) && !el.disabled);
    if (r) return press(r);
    const b = D.getElementById('begin');
    return vis(b) ? press(b) : false;
  }
  function closeTop() {
    const s = scope();
    if (s === D.body || OWN_ESC.some(id => s.id === id || s.closest('#' + id))) return false;
    const L = [...s.querySelectorAll('button')].filter(vis);
    const b = L.find(x => x.id === 'closeM') ||
      L.find(x => [...x.attributes].some(at => at.name.startsWith('data-') && /^(close|cancel)$/i.test(at.value))) ||
      L.find(x => /^(close|cancel|done|not now|back|✕|×)$/i.test(x.textContent.trim()));
    return press(b);
  }
  function tabs(step) {
    const sets = [[...D.querySelectorAll('.mbar [data-mt]')], [...D.querySelectorAll('#tabs button')], [...D.querySelectorAll('main [role="tablist"] [role="tab"]')]];
    const L = (sets.find(x => x.some(vis)) || []).filter(vis);
    if (!L.length) return false;
    let i = L.findIndex(b => b.getAttribute('aria-current') === 'true' || b.getAttribute('aria-selected') === 'true' || b.classList.contains('on') || b.classList.contains('active'));
    if (i < 0) i = 0;
    const b = L[(i + step + L.length) % L.length];
    press(b);
    setTimeout(() => { const nb = [...D.querySelectorAll('.mbar [data-mt],#tabs button,main [role="tablist"] [role="tab"]')].find(x => vis(x) && x.textContent === b.textContent); if (nb && pad) focusEl(nb); }, 60);
    return true;
  }
  function toSay() { const t = D.getElementById('say'); return vis(t) ? (t.focus(), true) : false; }
  function toOptions() { return focusEl(options()[0]); }
  function nudgeSelect(el, step) {
    if (!el || el.tagName !== 'SELECT' || !el.options.length) return false;
    const i = Math.max(0, Math.min(el.options.length - 1, el.selectedIndex + step));
    if (i !== el.selectedIndex) { el.selectedIndex = i; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
    return true;
  }
  let scroller = null, scAt = 0;
  function scrollStory(dy) {
    if (!scroller || Date.now() - scAt > 2000 || !vis(scroller)) {
      scAt = Date.now(); scroller = null; let h = 0;
      for (const el of D.querySelectorAll('main *')) {
        if (el.scrollHeight <= el.clientHeight + 20 || el.clientHeight < 120) continue;
        const o = getComputedStyle(el).overflowY; if (o !== 'auto' && o !== 'scroll') continue;
        if (vis(el) && el.clientHeight > h) { h = el.clientHeight; scroller = el; }
      }
    }
    (scroller || D.scrollingElement || D.documentElement).scrollBy(0, dy);
  }

  /* ---------- the keys sheet ---------- */
  function help() {
    let el = D.getElementById('kpHelp');
    if (el) { el.remove(); return; }
    el = D.createElement('div'); el.id = 'kpHelp'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Keys and controller');
    const row = (k, t) => `<div class="kpRow"><span class="kpK">${k}</span><span>${t}</span></div>`;
    el.innerHTML = `<div class="kpBox"><b>⌨️ Keys</b>
      ${row('1 – 9', 'Pick a choice')}${row('R', 'Roll the dice, or Begin')}${row('/', 'Type what your hero does')}
      ${row('[ &nbsp; ]', 'Previous and next tab')}${row('Tab, arrows', 'Move between buttons')}${row('Enter, Space', 'Press the button')}
      ${row('Esc', 'Close the open sheet')}${row('?', 'Show or hide this')}
      <b style="display:block;margin-top:10px">🎮 Controller</b>
      ${row('D-pad, left stick', 'Move between buttons')}${row('A', 'Press')}${row('B', 'Close')}${row('X', 'Roll, or Begin')}
      ${row('Y', 'Jump to the choices')}${row('LB, RB', 'Change tabs')}${row('Right stick', 'Scroll the story')}${row('Start', 'Show or hide this')}
      <div class="kpBtns"><button data-kp="close">Close</button></div></div>`;
    D.body.appendChild(el);
    focusEl(el.querySelector('button'));
  }
  D.addEventListener('click', ev => {
    const h = D.getElementById('kpHelp'); if (!h) return;
    if (ev.target.closest('[data-kp="close"]') || ev.target === h) h.remove();
  });
  function closeHelp() { const h = D.getElementById('kpHelp'); if (h) { h.remove(); return true; } return false; }

  let tipShown = false;
  function tip(t) {
    if (tipShown) return; tipShown = true;
    try { if (localStorage.getItem('goc-keys-tip') === t) return; localStorage.setItem('goc-keys-tip', t); } catch (e) {}
    const n = D.createElement('div'); n.className = 'kpTip'; n.setAttribute('role', 'status'); n.textContent = t;
    D.body.appendChild(n); setTimeout(() => n.remove(), 4500);
  }
  const used = () => D.documentElement.classList.add('kpOn');

  /* ---------- keyboard ---------- */
  W.addEventListener('keydown', ev => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const t = ev.target, k = ev.key;
    if (k === 'Escape') {
      if (closeHelp() || (!typing(t) && closeTop())) { ev.preventDefault(); ev.stopPropagation(); }
      else if (typing(t) && t.id === 'say') t.blur();
      return;
    }
    /* polish pass, 2026-12-24 (fresh-eyes play-through: "Pressing Enter in the action box adds a new line"): on a device with a
       keyboard and a mouse, Enter in the action box sends, and Shift+Enter still starts a new line. Phones keep Enter as a new line. */
    if (k === 'Enter' && !ev.shiftKey && !ev.isComposing && t.id === 'act' && fine()) {
      const b = D.getElementById('send');
      if (b && !b.disabled && String(t.value || '').trim()) { ev.preventDefault(); b.click(); used(); }
      else if (!String(t.value || '').trim()) ev.preventDefault();
      return;
    }
    if (typing(t) || (t.closest && t.closest('.ausv,.auhue'))) return; // boxes and the colour picker keep their keys
    let done = false;
    if (/^[1-9]$/.test(k) && scope() === D.body) done = pick(+k);
    else if (k === 'r' || k === 'R') done = roll();
    else if (k === '/') done = toSay();
    else if (k === '[') done = tabs(-1);
    else if (k === ']') done = tabs(1);
    else if (k === '?') { help(); done = true; }
    else if (/^Arrow/.test(k) && t !== D.body && t !== D.documentElement && t.matches && t.matches(FOCUS)) done = move(k.slice(5).toLowerCase());
    if (done) { ev.preventDefault(); used(); if (k !== '?') tip('⌨️ Keys work here. Press ? to see them.'); }
  }, true);

  /* ---------- controller ---------- */
  let pad = false, raf = 0;
  const held = {}, next = {};
  function edge(i, on, now, repeat) {
    if (!on) { held[i] = false; return false; }
    if (!held[i]) { held[i] = true; next[i] = now + 380; return true; }
    if (repeat && now >= next[i]) { next[i] = now + 140; return true; }
    return false;
  }
  function poll() {
    raf = 0;
    const pads = (navigator.getGamepads ? [...navigator.getGamepads()] : []).filter(p => p && p.connected);
    if (!pads.length) { pad = false; return; }
    const p = pads[0], now = performance.now(), B = i => !!(p.buttons[i] && p.buttons[i].pressed);
    const ax = p.axes[0] || 0, ay = p.axes[1] || 0, ry = p.axes[3] || 0;
    if (D.visibilityState === 'visible') {
      const dirs = { up: B(12) || ay < -0.6, down: B(13) || ay > 0.6, left: B(14) || ax < -0.6, right: B(15) || ax > 0.6 };
      for (const d in dirs) if (edge('d' + d, dirs[d], now, true)) {
        const f = D.activeElement;
        if ((d === 'left' || d === 'right') && f && f.tagName === 'SELECT') nudgeSelect(f, d === 'left' ? -1 : 1);
        else move(d);
        used();
      }
      if (edge(0, B(0), now)) { const f = D.activeElement; if (f && f !== D.body && f.tagName !== 'SELECT') press(f); else if (!f || f === D.body) move('down'); }
      if (edge(1, B(1), now) || edge(8, B(8), now)) { closeHelp() || closeTop(); }
      if (edge(2, B(2), now)) roll();
      if (edge(3, B(3), now)) toOptions();
      if (edge(4, B(4), now)) tabs(-1);
      if (edge(5, B(5), now)) tabs(1);
      if (edge(9, B(9), now)) help();
      if (Math.abs(ry) > 0.25) scrollStory(ry * 18);
    }
    raf = requestAnimationFrame(poll);
  }
  W.addEventListener('gamepadconnected', () => {
    pad = true; used();
    tip('🎮 Controller ready. Press Start to see the buttons.');
    if (!raf) raf = requestAnimationFrame(poll);
  });
  W.addEventListener('gamepaddisconnected', () => {
    const left = (navigator.getGamepads ? [...navigator.getGamepads()] : []).some(p => p && p.connected);
    if (!left) { pad = false; if (raf) { cancelAnimationFrame(raf); raf = 0; } }
  });

  const css = D.createElement('style');
  css.textContent = `.kpOn button:focus-visible,.kpOn select:focus-visible,.kpOn a:focus-visible,.kpOn textarea:focus-visible,.kpOn input:focus-visible,
button:focus-visible,select:focus-visible{outline:3px solid #f2b705;outline-offset:2px}
.kpOn .optchips{counter-reset:kpo}.kpOn .optchips .chip:nth-child(-n+9)::before{counter-increment:kpo;content:counter(kpo);display:inline-block;min-width:1.2em;margin-right:6px;padding:0 4px;border-radius:4px;background:rgba(127,127,127,.22);font-size:12px;font-weight:700;text-align:center}
#kpHelp{position:fixed;inset:0;z-index:9500;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.4)}
#kpHelp .kpBox{width:min(420px,92vw);max-height:86vh;overflow:auto;padding:14px 16px;border-radius:14px;background:var(--panel,#fff);color:var(--ink,#111);border:1px solid var(--line,#999);box-shadow:0 8px 30px rgba(0,0,0,.3)}
.kpRow{display:flex;gap:10px;padding:4px 0;font-size:14px}.kpK{flex:0 0 112px;font-weight:700}
.kpBtns{margin-top:10px}.kpBtns button{min-height:40px;padding:6px 14px}
.kpTip{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:9400;padding:8px 14px;border-radius:10px;background:rgba(20,20,20,.88);color:#fff;font-size:14px;max-width:90vw;pointer-events:none}`;
  (D.head || D.documentElement).appendChild(css);

  W.gocPad = { move, pick, roll, closeTop, tabs, help, scope, options };
})();
