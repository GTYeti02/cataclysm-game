/* Error reports from players (Claude Duet, 2026-12-23, from "What God of the Cataclysm needs next", Before it goes
   on sale: "Error and crash reports from players. Export log already exists."; Jonathan: "Keep working on these and
   adding them in").
   What lives here (window.gocErrors):
   - Script errors and failed promises are kept on this device (localStorage 'goc-errors', the last 20, repeats
     counted, not stored twice): when, what, which file and line, where in the game, and the build date. File
     addresses are cut to the file name, so no invite code or other part of a link is ever kept.
   - When the 💬 Send feedback sheet opens and errors were kept, it offers "Include N recent errors", ticked, and
     they go into the shared or copied text. Nothing is sent anywhere by this file; the player shares it themselves.
   - Clear empties the list. Nothing in app/tabledm.js. */
(function () {
  'use strict';
  const W = window, D = document, KEY = 'goc-errors', MAX = 20;
  const H = () => W.gocHost || {};
  const load = () => { try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
  const save = a => { try { localStorage.setItem(KEY, JSON.stringify(a.slice(-MAX))); } catch (e) {} };
  const file = u => String(u || '').split(/[?#]/)[0].split('/').pop().slice(0, 40);
  const clip = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
  function where() {
    try {
      const S = H().S || {}, g = H().G && H().G();
      if (g) { const m = H().gmode ? H().gmode(g) : ''; return clip(`${g.world === 'P' ? 'Primal' : 'Machine'} ${({ CORE: 'Classic', ASC: 'Ascension', DIVE: 'Dive' })[m] || m} game`, 60); }
      return clip(S.menu || 'menu', 40);
    } catch (e) { return ''; }
  }
  function add(msg, src, line, stack) {
    msg = clip(msg, 200); if (!msg) return;
    if (/^Script error\.?$/i.test(msg) && !src) return; // cross-origin noise with no detail
    if (/ResizeObserver loop/i.test(msg)) return; // harmless browser notice
    const a = load(), at = file(src) + (line ? ':' + line : ''), last = a.find(e => e.m === msg && e.at === at);
    if (last) { last.n = (last.n || 1) + 1; last.t = Date.now(); }
    else a.push({ t: Date.now(), m: msg, at, w: where(), b: clip(D.lastModified, 30), s: clip(stack, 300), n: 1 });
    save(a.sort((x, y) => x.t - y.t));
  }
  W.addEventListener('error', ev => {
    if (ev.target && ev.target !== W && (ev.target.src || ev.target.href)) return; // a missing image or file, not a crash
    add(ev.message || (ev.error && ev.error.message), ev.filename, ev.lineno, ev.error && ev.error.stack && ev.error.stack.split('\n').slice(1, 3).map(s => s.replace(/\(?https?:\/\/[^)\s]*\/([^/?#)\s]+)[^)\s]*\)?/g, '$1')).join(' | '));
  });
  W.addEventListener('unhandledrejection', ev => {
    const r = ev.reason; add('Unhandled: ' + (r && r.message ? r.message : String(r)), '', 0, r && r.stack ? String(r.stack).split('\n').slice(1, 3).join(' | ').replace(/https?:\/\/[^\s)]*\/([^/?#\s)]+)[^\s)]*/g, '$1') : '');
  });

  const recent = () => load().filter(e => Date.now() - e.t < 7 * 864e5);
  function text(L) {
    L = L || recent();
    return L.map((e, i) => `${i + 1}. ${new Date(e.t).toISOString().slice(0, 16).replace('T', ' ')} UTC · ${e.m}${e.n > 1 ? ' (×' + e.n + ')' : ''}${e.at ? ' · ' + e.at : ''}${e.w ? ' · ' + e.w : ''}${e.s ? ' · ' + e.s : ''}`).join('\n');
  }
  function clear() { save([]); }

  /* ---------- the feedback sheet ---------- */
  let base = null;
  function apply(on) {
    const S = H().S; if (!S || !Array.isArray(S.fbCtx)) return;
    if (!base || !S.fbCtx.includes(base[0])) base = S.fbCtx.filter(x => !String(x).startsWith('Recent errors'));
    const L = recent();
    S.fbCtx = on && L.length ? base.concat('Recent errors:\n' + text(L)) : base.slice();
  }
  function decorate() {
    const sh = D.querySelector('#invPop [aria-label="Send feedback"]');
    if (!sh || sh.querySelector('#errBox')) return;
    const L = recent(); if (!L.length) return;
    base = null;
    const box = D.createElement('div'); box.id = 'errBox'; box.style.cssText = 'margin:6px 0;font-size:13px';
    box.innerHTML = `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="errInc" checked> Include ${L.length} recent error${L.length === 1 ? '' : 's'} from this device</label>
      <details style="margin-top:4px"><summary class="muted" style="font-size:12px">See them</summary><pre style="white-space:pre-wrap;font-size:11.5px;max-height:140px;overflow:auto;margin:4px 0">${text(L).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])}</pre>
      <button class="chip" type="button" id="errClear">Clear the list</button></details>`;
    const row = sh.querySelector('.row'); sh.insertBefore(box, row || null);
    apply(true);
    box.addEventListener('change', ev => { if (ev.target.id === 'errInc') apply(ev.target.checked); });
    box.addEventListener('click', ev => { if (ev.target.id === 'errClear') { clear(); apply(false); box.remove(); } });
  }
  const obs = new MutationObserver(() => { try { decorate(); } catch (e) {} });
  (function start() { if (D.body) obs.observe(D.body, { childList: true, subtree: true }); else setTimeout(start, 100); })();

  W.gocErrors = { add, list: recent, text, clear };
})();
