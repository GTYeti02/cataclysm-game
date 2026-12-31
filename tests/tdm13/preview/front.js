/* The front door (Claude Duet, 2026-12-22). From the market research Jonathan asked for ("God of the Cataclysm: market
   research and pitches", pitch 1; Grok's "Instant Play" is the same first step). Shoppers decide in seconds, so a new
   player gets one big button: a ready-made hero with two companions, a short Dungeon Dive run in the Primal Age, and the
   first fight about a minute later. The other modes and the Machine Age open after the first floor of that run.

   What lives here (window.gocFront):
   - locked(): true only for a brand-new player on this device: games loaded, none saved, the Tutorial not done, and the
     lock not opened (or ?front=new in the address, to see it on a device that has games). Anyone who already has a game never sees the lock. It opens by itself when the quick run reaches
     Floor 2, when its hero falls, when that game is deleted, or with "Show everything now" (localStorage 'goc-front').
   - homeHTML(parts): the Home menu while locked. playHTML(): the smaller Play now button on the normal Home menu.
   - The run itself is quickRun() in index.html (it needs the page's party builder). After it, this file taps Begin and
     then "Head out" for the player once, so the first fight starts on its own. Nothing here changes the rules. */
(function () {
  'use strict';
  const W = window, KEY = 'goc-front', AGE = 'P';
  const H = () => W.gocHost || {};
  const S = () => H().S || {};
  const G = () => { try { return H().G(); } catch (e) { return null; } };
  function st() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function put(o) { const s = Object.assign(st(), o); try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} return s; }

  function runOver(s) {
    const g = (S().games || []).find(x => x.id === s.quick);
    if (!g) return S().gamesLoaded ? 'gone' : '';
    if (g.dive && +g.dive.floor >= 2) return 'floor';
    const h = (g.chars || []).find(c => c.name === g.hero);
    if (h && (h.conds || []).some(k => /^dead$/i.test(k))) return 'fell';
    return '';
  }
  function locked() {
    const s = st();
    if (/[?&]front=new\b/.test(location.search)) return true; /* preview a new player's Home menu on any device, whatever this device has done */
    if (s.open) return false;
    if (s.quick) { const why = runOver(s); if (why) { put({ open: 1, why, told: 0 }); return false; } return true; }
    const ss = S();
    if (!ss.gamesLoaded) return false;
    if ((ss.games || []).length || (H().tutDone && H().tutDone())) { put({ open: 1, why: 'had games' , told: 1 }); return false; }
    return true;
  }

  const playCard = big => `<button class="mbtn frplay${big ? ' big' : ''}" data-front="play"><span class="mt"><span class="mi">⚔️</span>Play now</span><span class="md">A ready-made hero, two companions and a short dungeon run in the Primal Age. Your first fight starts in about a minute. No setup, no AI key.</span><span class="mx">${big ? 'Start here' : 'Quick run · one tap'}</span></button>`;
  function homeHTML(p) {
    return `<div class="view"><div class="wrap">${p.art || ''}<div style="text-align:center;margin:6px 0 14px"><h1 style="margin:0">God of the Cataclysm</h1><p class="muted" style="margin:4px 0 0">Roll the dice, fight the monsters, craft anything. Your save stays on this phone.</p></div>${p.fileWarn || ''}${p.dbNote || ''}${p.cont || ''}
 ${playCard(true)}${p.learn || ''}
 <div class="card frlock"><b>🔒 More ways to play</b><p class="muted" style="margin:4px 0 8px;font-size:13.5px">Build your own hero, Party, DM, World and Pantheon modes, and the Machine Age open when your first run reaches Floor 2.</p><button class="chip" data-front="open">Show everything now</button></div>
 <div class="frTail">${p.tail || ''}</div></div></div>`;
  }
  function playHTML() {
    const s = st();
    const told = s.open && s.why && s.why !== 'had games' && !s.told;
    if (told) put({ told: 1 });
    return (told ? `<div class="card frnew"><b>🔓 Everything is open.</b> <span class="muted">Build your own hero, try Party, DM, World or Pantheon mode, or switch to the Machine Age.</span></div>` : '') + playCard(false);
  }

  /* After the run is made: tap Begin once, then the first "Head out" chip once, for this game only. */
  let auto = null;
  function drive() {
    if (!auto) return;
    const g = G(), ss = S();
    if (Date.now() > auto.until || !g || g.id !== auto.id) { if (Date.now() > auto.until) auto = null; return; }
    if (ss.busy) return;
    if (!auto.begun) { const b = document.getElementById('begin'); if (b && !b.disabled) { auto.begun = true; b.click(); } return; }
    if (!auto.out) {
      const o = [...document.querySelectorAll('[data-opt]')].find(x => /^head out\b/i.test(x.dataset.opt || ''));
      if (o) { auto.out = true; o.click(); auto = null; }
    }
  }
  setInterval(drive, 500);

  /* Claude Duet, 2026-12-22 (polish): tell the player the moment the quick run opens everything (Floor 2 reached or
     the hero falls), in the game itself, instead of only on the next visit to the Home menu. */
  setInterval(() => {
    const s = st(); if (!s.quick || s.open) return;
    const g = G(); if (!g || g.id !== s.quick) return;
    const why = runOver(s); if (!why) return;
    put({ open: 1, why, told: 1 });
    const msg = why === 'fell' ? '🔓 Every mode is open now. Build your own hero, try Party or World mode, or visit the Machine Age from the Home menu.'
      : '🔓 Floor 2! Every mode is open now: build your own hero, try Party or World mode, or visit the Machine Age from the Home menu.';
    try { if (H().note) H().note(msg); } catch (e) {}
  }, 3000);

  async function play(btn) {
    const run = H().quickRun; if (!run) return;
    if (btn) { btn.disabled = true; const md = btn.querySelector('.md'); if (md) md.textContent = 'Getting your hero ready…'; }
    try {
      await run(AGE);
      const id = S().gid;
      if (id) { if (!st().open) put({ quick: id, at: Date.now() }); auto = { id, until: Date.now() + 45000 }; }
    } catch (e) { if (H().note) H().note('Could not start the quick run: ' + (e && e.message || e)); if (btn) btn.disabled = false; }
  }
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-front]'); if (!t) return;
    e.preventDefault(); e.stopPropagation();
    if (t.dataset.front === 'play') play(t);
    else if (t.dataset.front === 'open') { put({ open: 1, why: 'asked', told: 1 }); if (H().render) H().render(); }
  }, true);

  const css = document.createElement('style');
  css.textContent = '.frTail .aimode{display:none}.mbtn.frplay{--mc:#f59e0b;--mc2:#3b1d06;margin:0 0 10px}.mbtn.frplay.big{padding:22px 16px 18px;box-shadow:0 0 0 2px rgba(245,158,11,.35)}.mbtn.frplay.big .mt{font-size:25px}.frlock{opacity:.9;margin-top:10px}.frnew{border-color:#22c55e}';
  document.head.appendChild(css);

  W.gocFront = { locked, homeHTML, playHTML, state: st, reset: () => { try { localStorage.removeItem(KEY); } catch (e) {} } };
})();
