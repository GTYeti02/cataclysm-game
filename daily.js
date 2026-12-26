/* The daily run (Claude Duet, 2026-12-23, from "What God of the Cataclysm needs next", Progression and replay: "A daily
   run: everyone gets the same start code each day, with a leaderboard. Start codes already exist. Medium, since a
   leaderboard needs a server."; Jonathan: "Keep working on these and adding them in").
   What lives here (window.gocDaily):
   - A 📅 Daily run card on the Home menu, under Play now. Each day (by UTC, so friends in other time zones share it)
     everyone gets the same Dungeon Dive: the same age, the same start code (starting area, opening scene, Floor 1) and
     the same ready-made party of three. The age swaps day to day by the date.
   - No server, so no shared leaderboard yet: the card keeps your own best floor for today, your streak of days played,
     and a Copy my result button that gives a line to send friends ("Daily run Dec 23 (PD110W): Floor 3, everyone alive.
     2-day streak."). The line is the leaderboard for now.
   - One daily game per day; the card's button continues it. Saved in localStorage 'goc-daily'. Nothing in app/tabledm.js. */
(function () {
  'use strict';
  const W = window, D = document, KEY = 'goc-daily';
  const H = () => W.gocHost || {};
  const day = (t) => new Date(t || Date.now()).toISOString().slice(0, 10);
  const nice = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const st = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
  const put = o => { try { localStorage.setItem(KEY, JSON.stringify(Object.assign(st(), o))); } catch (e) {} };
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let a = hash(seed) || 1; return () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; }; }
  const ageOf = d => hash('goc-daily-age:' + d) % 2 ? 'P' : 'T';

  /* Today's start code, worked out from the date the same way on every device. */
  const codes = {};
  async function codeFor(d) {
    if (codes[d]) return codes[d];
    const S = W.gocStarts; if (!S || !S.roll) return '';
    // roll() halves the area and skips the scene this device used last; hide those notes for a moment so every device gets the same code
    const w = ageOf(d), hid = {};
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k === 'goc-area-last:' + w + 'DIVE' || k.startsWith('goc-start-last:' + w + ':')) hid[k] = localStorage.getItem(k); } for (const k in hid) localStorage.removeItem(k); } catch (e) {}
    try { const r = await S.roll(w, 'DIVE', [], { rand: rng('goc-daily-code:' + d), remember: false, code: 'NONE00' }); return (codes[d] = r && r.code || ''); }
    catch (e) { return ''; }
    finally { try { for (const k in hid) localStorage.setItem(k, hid[k]); } catch (e) {} }
  }

  async function play() {
    const d = day(), s = st();
    if (s.day === d && s.id && openGame(d)) return;
    const run = H().quickRun; if (!run) return;
    const code = await codeFor(d), w = ageOf(d);
    let old = null; try { old = localStorage.getItem('goc-start-code'); if (code) localStorage.setItem('goc-start-code', code); } catch (e) {}
    try { const S = H().S; if (S && S.ngNames) delete S.ngNames[w]; } catch (e) {} // names are cached per visit; roll them fresh from today's seed
    const real = Math.random; Math.random = rng('goc-daily-party:' + d); // the same party for everyone: only the party builder runs before quickRun's first await
    let p;
    try { H().S.qrTitle = 'Daily run ' + nice(d); } catch (e) {} // Claude Duet, 2026-12-25 (polish pass): name the campaign from its first story line
    try { p = run(w); } finally { Math.random = real; }
    try { await p; } catch (e) { note('Could not start the daily run: ' + (e && e.message || e)); }
    try { H().S.qrTitle = ''; } catch (e) {}
    try { if (old) localStorage.setItem('goc-start-code', old); else localStorage.removeItem('goc-start-code'); } catch (e) {}
    // the new game loads a moment after quickRun returns; wait for it
    let g = null; const id = (H().S || {}).gid;
    for (let i = 0; i < 40 && !(g = G()) ; i++) await new Promise(r => setTimeout(r, 150));
    if (!g || (id && g.id !== id)) { if (id) put({ day: d, id, code, best: 1, alive: true }); return; }
    g.daily = d;
    try { await H().saveGame({ daily: d, title: 'Daily run ' + nice(d) }); g.title = 'Daily run ' + nice(d); } catch (e) {}
    const prev = st(), streak = prev.last === day(Date.now() - 864e5) ? (+prev.streak || 0) + 1 : prev.last === d ? (+prev.streak || 1) : 1;
    put({ day: d, id: g.id, code: code || (g.startArea && g.startArea.code) || '', best: 1, alive: true, last: d, streak, total: (+prev.total || 0) + (prev.last === d ? 0 : 1) });
    const until = Date.now() + 15000; // tap Begin, as Play now does, so the first fight comes quickly
    const t = setInterval(() => { const b = D.getElementById('begin'); if (b && !b.disabled) { b.click(); clearInterval(t); } else if (Date.now() > until) clearInterval(t); }, 400);
  }
  const G = () => { try { return H().G(); } catch (e) { return null; } };
  const note = m => { try { if (H().note) H().note(m); } catch (e) {} };
  /* Today's game is in the Continue list (or Party mode's list) under its title; open it from there. */
  function openGame(d) {
    const t = 'Daily run ' + nice(d);
    const b = [...D.querySelectorAll('main button')].find(x => x.textContent.includes(t));
    if (b) { b.click(); return true; }
    return false;
  }

  /* Watch today's daily game for the deepest floor and whether everyone is still standing. */
  setInterval(() => {
    const g = G(), s = st(); if (!g || !s.id || g.id !== s.id || s.day !== day()) return;
    const f = +(g.dive && g.dive.floor) || 1, alive = (g.chars || []).every(c => !(+c.hp <= 0) || (c.dive && +c.dive.lives > 0));
    if (f > (+s.best || 1) || alive !== s.alive) put({ best: Math.max(f, +s.best || 1), alive });
  }, 3000);

  function result() {
    const s = st(), d = day();
    if (s.day !== d) return '';
    return `God of the Cataclysm daily run, ${nice(d)} (start code ${s.code || '?'}): reached Floor ${s.best || 1}${s.alive === false ? '' : ', everyone still standing'}.${(+s.streak || 0) > 1 ? ` ${s.streak}-day streak.` : ''}`;
  }

  /* ---------- the Home menu card ---------- */
  function cardHTML() {
    const d = day(), s = st(), mine = s.day === d, w = ageOf(d);
    const streak = s.last === d || s.last === day(Date.now() - 864e5) ? +s.streak || 0 : 0;
    return `<div class="dyCard" id="dyCard"><div class="dyTop"><span class="dyI">📅</span><b>Daily run · ${nice(d)}</b><span class="muted dyAge">${w === 'P' ? 'Primal Age' : 'Machine Age'} · Dungeon Dive</span></div>
      <p class="muted dyP">Everyone gets the same start, the same three heroes and the same Floor 1 today. How deep can you get?</p>
      ${mine ? `<p class="dyP">Today: <b>Floor ${s.best || 1}</b>${s.alive === false ? '' : ', everyone still standing'}${streak > 1 ? ` · 🔥 ${streak}-day streak` : ''}</p>` : streak ? `<p class="dyP">🔥 ${streak}-day streak. Play today to keep it.</p>` : ''}
      <div class="row dyBtns"><button class="pri" data-daily="play">${mine ? 'Continue today\'s run' : 'Play today\'s run'}</button>${mine ? '<button data-daily="copy">Copy my result</button>' : ''}</div>
      <p class="muted dyMsg" id="dyMsg"></p></div>`;
  }
  function place() {
    const home = D.querySelector('main .view');
    const anchor = D.querySelector('[data-front="play"]');
    const old = D.getElementById('dyCard');
    if (W.gocFront && W.gocFront.locked && W.gocFront.locked()) { if (old) old.remove(); return; } /* polish pass, 2026-12-24: a brand-new player's Home shows one start, Play now */
    if (!anchor || !home || !home.contains(anchor)) { if (old && !(home && home.contains(old))) old.remove(); return; }
    if (old && old.previousElementSibling === anchor && old.dataset.day === day() && old.dataset.k === JSON.stringify(st())) return;
    if (old) old.remove();
    anchor.insertAdjacentHTML('afterend', cardHTML());
    const c = D.getElementById('dyCard'); c.dataset.day = day(); c.dataset.k = JSON.stringify(st());
  }
  const obs = new MutationObserver(() => { if (tmr) return; tmr = setTimeout(() => { tmr = 0; try { place(); } catch (e) {} }, 200); });
  let tmr = 0;
  (function start() { if (D.body) { obs.observe(D.body, { childList: true, subtree: true }); place(); } else setTimeout(start, 100); })();
  D.addEventListener('click', async ev => {
    const b = ev.target.closest && ev.target.closest('[data-daily]'); if (!b) return;
    ev.preventDefault(); ev.stopPropagation();
    if (b.dataset.daily === 'play') { b.disabled = true; b.textContent = 'Getting today\'s run ready…'; await play(); return; }
    if (b.dataset.daily === 'copy') {
      const t = result(), m = D.getElementById('dyMsg');
      try { await navigator.clipboard.writeText(t); if (m) m.textContent = 'Copied. Paste it to a friend and see who gets deeper.'; }
      catch (e) { if (m) m.textContent = t; }
    }
  }, true);

  const css = D.createElement('style');
  css.textContent = `.dyCard{margin:0 0 10px;padding:12px 14px;border-radius:14px;border:1px solid var(--line,#ccc);background:var(--panel,#fff)}
.dyTop{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 8px}.dyI{font-size:20px}.dyAge{font-size:12.5px;margin-left:auto}
.dyP{margin:6px 0;font-size:14px}.dyBtns{gap:8px;margin-top:6px}.dyBtns button{min-height:42px}.dyMsg{font-size:12.5px;margin:4px 0 0;min-height:0}`;
  (D.head || D.documentElement).appendChild(css);

  W.gocDaily = { play, codeFor, ageOf, result, state: st, day };
})();
