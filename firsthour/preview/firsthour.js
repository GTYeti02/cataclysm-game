/* First hour guide (Claude Duet, 2026-12-24). Jonathan asked for a polish pass ("Do a polish pass"); this thread's part is a
   new player's first hour. The Play now button (front.js) already gets a new player into a fight in about a minute, and the
   coach (coach.js) explains each tool once. What was missing: a clear path through the first hour, and a calmer screen.

   What lives here (window.gocFirst):
   - Four steps, in a small strip above Quick tools: meet your hero, win your first fight, craft something, take a quest.
     Each has one line on how and a "Show me" button that opens or lights up the right place. Steps can be done in any
     order; the strip shows the one that fits the moment (the fight step during a fight). All four done: everything opens.
   - While the guide runs, Quick tools shows only Foes, battle speed, Loot & gear and Crafting, plus 🧰 More tools for the
     rest (Techniques, Companions, Rows, Mentor, Flashback, Beasts, Tales and the Auto and Autoplay row). Nothing is removed.
   - Who gets it: a device with no saved games the first time this file sees the games list, in its first game that is not a
     god game. Anyone who already has a game never sees it. ?first=new in the address starts it again on this device, for
     testing. localStorage 'goc-first' { elig, gid, done: {hero, fight, craft, quest}, base, off, fin }.
   - Nothing here changes the rules. It reads the game, taps buttons that are already there, and hides chips with a class. */
(function () {
  'use strict';
  const W = window, KEY = 'goc-first';
  const H = () => W.gocHost || {};
  const S = () => H().S || {};
  const G = () => { try { return H().G(); } catch (e) { return null; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const q = s => document.querySelector(s);
  const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches || localStorage.getItem('goc-fx') === 'off'; } catch (e) { return false; } };
  function st() { try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); return o && typeof o === 'object' ? o : null; } catch (e) { return null; } }
  function put(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} return o; }

  if (/[?&]first=(new|dbg)\b/.test(location.search)) put({ elig: 1, test: 1, done: {} });

  const inFight = g => (g.init || []).length > 0;
  const isGod = g => !g || g.type === 'god' || (H().isGod && (() => { try { return H().isGod(g); } catch (e) { return false; } })());
  function hero(g) { const uid = S().uid, cs = g.chars || [], mine = cs.filter(c => c.ctrl === uid); return mine.find(c => c.name === g.hero) || mine[0] || cs.find(c => c.name === g.hero) || cs[0] || null; }
  const first = g => { const h = hero(g); return h ? String(h.name).split(' ')[0] : 'your hero'; };
  const made = g => (g.chars || []).reduce((n, c) => n + Object.values((c.craft && c.craft.made) || {}).reduce((a, b) => a + (+b || 0), 0), 0);
  const quests = g => (g.quests || []).filter(x => x && x.state && x.state !== 'offered').length;

  /* who is new: decided once, the first time the games list is loaded */
  function decide() {
    let o = st(); if (o) return o;
    const ss = S(); if (!ss.gamesLoaded) return null;
    return put({ elig: (ss.games || []).length ? 0 : 1, done: {} });
  }
  function current() {
    const o = decide(); if (!o || !o.elig || o.off || o.fin) return null;
    const g = G(); if (!g || isGod(g) || !Array.isArray(g.chars) || !g.chars.length) return null;
    if (!o.gid) { o.gid = g.id; o.done = o.done || {}; o.base = { made: made(g), quests: quests(g) }; o.saw = 0; put(o); }
    if (o.gid !== g.id) return null;
    return { o, g };
  }
  const active = () => !!current();

  const STEPS = [
    { id: 'hero', t: 'Meet your hero', how: g => `Tap 🧍 Me to see what ${esc(first(g))} can do: hit points, armour, attacks and gear.` },
    { id: 'fight', t: 'Win your first fight', how: g => inFight(g) ? 'Tap 🎲 Roll, or a choice like Press the attack. The game rolls the dice and tells you what happened.' : 'Pick a choice to head out. A fight finds you soon.' },
    { id: 'craft', t: 'Craft something', how: () => 'Open 🛠️ Crafting, tap any two things under Your materials, then 🧪 Combine. Every mix makes something.' },
    { id: 'quest', t: 'Take a quest', how: () => 'Open 📌 Quests and tap ✍️ Sign up on a job from the board.' }
  ];
  function step(c) {
    const left = STEPS.filter(s => !c.o.done[s.id]);
    if (!left.length) return null;
    if (inFight(c.g) && !c.o.done.fight) return STEPS[1];
    return left[0];
  }

  /* progress */
  function finish(c) {
    c.o.fin = Date.now(); put(c.o);
    try { const f = JSON.parse(localStorage.getItem('goc-front') || '{}') || {}; if (!f.open) localStorage.setItem('goc-front', JSON.stringify(Object.assign(f, { open: 1, why: 'guide', told: 1 }))); } catch (e) {}
    try { if (H().note) H().note('🧭 That\'s the first hour done: you met your hero, won a fight, crafted something and took a quest. Every tool and mode is open now. Have fun!'); } catch (e) {}
    const b = document.getElementById('fhBar'); if (b) b.remove();
    document.querySelectorAll('.fhTuck').forEach(x => x.classList.remove('fhTuck'));
    const m = document.getElementById('fhMore'); if (m) m.remove();
  }
  function mark(c, id) {
    if (c.o.done[id]) return;
    c.o.done[id] = Date.now(); put(c.o);
    const s = STEPS.find(x => x.id === id);
    if (STEPS.every(x => c.o.done[x.id])) { finish(c); return; }
    flash = { t: '✓ ' + s.t, until: Date.now() + 4000 };
  }
  let flash = null;
  function watch() {
    const c = current(); if (!c) return;
    const { o, g } = c, f = inFight(g), h = hero(g);
    if (f && !o.saw) { o.saw = 1; put(o); }
    if (o.saw && !f && h && (+h.hp || 0) > 0) mark(c, 'fight');
    if (made(g) > ((o.base && o.base.made) || 0)) mark(c, 'craft');
    if (quests(g) > ((o.base && o.base.quests) || 0)) mark(c, 'quest');
  }

  /* the strip */
  let tools = false, wide = false;
  function bar() {
    const tb = q('[role=toolbar][aria-label="Quick tools"]');
    const c = current();
    let el = document.getElementById('fhBar');
    if (!c || !tb) { if (el && !c) el.remove(); return; }
    const s = step(c); if (!s) return;
    const n = STEPS.filter(x => c.o.done[x.id]).length;
    const fl = flash && Date.now() < flash.until ? flash.t : '';
    const list = wide ? `<ol class="fhList">${STEPS.map(x => `<li class="${c.o.done[x.id] ? 'ok' : x === s ? 'now' : ''}">${c.o.done[x.id] ? '✓' : x === s ? '➜' : '○'} ${esc(x.t)}</li>`).join('')}</ol>` : '';
    const html = `<div class="fhTop"><button class="fhHead" data-fh="wide" aria-expanded="${wide}">🧭 <span class="fhN">First hour ${n}/4</span> <b>${esc(s.t)}</b></button>`
      + `<button class="chip pri fhShow" data-fh="show" data-fs="${s.id}">Show me</button><button class="chip fhX" data-fh="off" aria-label="Hide the first hour guide" title="Hide the guide">✕</button></div>`
      + `${fl ? `<div class="fhFlash" role="status">${esc(fl)}</div>` : ''}<div class="fhHow">${s.how(c.g)}</div>${list}`;
    if (!el) { el = document.createElement('div'); el.id = 'fhBar'; el.setAttribute('aria-label', 'First hour guide'); }
    if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
    if (el.nextElementSibling !== tb) tb.parentNode.insertBefore(el, tb);
  }

  /* calmer Quick tools while the guide runs */
  const KEEP = /^\s*(📜 Foes|⏩|🎒|🛠️)/;
  function tuck() {
    const tb = q('[role=toolbar][aria-label="Quick tools"]'); if (!tb) return;
    const on = active() && !tools;
    let more = document.getElementById('fhMore');
    [...tb.children].forEach(b => { if (b.id === 'fhMore') return; const hide = on && !KEEP.test(b.textContent || ''); b.classList.toggle('fhTuck', hide); });
    const row = [...document.querySelectorAll('button')].find(b => /^Act, wait for others$/.test((b.textContent || '').trim()));
    if (row && row.parentElement) row.parentElement.classList.toggle('fhTuck', on);
    if (!active()) { if (more) more.remove(); return; }
    if (!more) { more = document.createElement('button'); more.id = 'fhMore'; more.className = 'chip'; more.dataset.fh = 'tools'; }
    const lab = tools ? '🧰 Fewer tools' : '🧰 More tools';
    if (more.textContent !== lab) { more.textContent = lab; more.setAttribute('aria-expanded', String(tools)); }
    if (more.parentNode !== tb || more !== tb.lastElementChild) tb.appendChild(more);
  }

  /* hints inside the sheets a step opens */
  function inner() {
    const c = current(); const s = c && step(c);
    const cp = q('#benchPop .bnsheet');
    if (cp && s && s.id === 'craft' && !c.o.done.craft) {
      if (!cp.querySelector('.fhIn')) { const d = document.createElement('div'); d.className = 'fhIn'; d.innerHTML = '🧭 <b>Your first craft:</b> tap any two things under Your materials, then 🧪 Combine. Every mix makes something, and good mixes become recipes.'; const h = cp.querySelector('.bnhead'); if (h) h.after(d); }
    }
    if (s && s.id === 'quest' && !c.o.done.quest) {
      const b = q('[data-qx="signup"]');
      if (b && !b.dataset.fhg) { b.dataset.fhg = 1; glow(b); }
    }
  }
  function glow(el) { if (!el || calm()) return; el.classList.add('coachGlow'); setTimeout(() => el.classList.remove('coachGlow'), 1700); try { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {} }
  function open(key) {
    const el = q(`[data-mt="${key}"]`) || [...document.querySelectorAll('[role=tab][data-dt]')].find(b => b.dataset.dt.endsWith(':' + key));
    if (el) { el.click(); return true; }
    const more = q('[data-mt="more"]');
    if (more) { more.click(); setTimeout(() => { const b = q(`[data-mt="${key}"]`); if (b) b.click(); }, 250); return true; }
    return false;
  }
  function show(id) {
    const c = current(); if (!c) return;
    if (id === 'hero') { if (open('me')) mark(c, 'hero'); return; }
    if (id === 'fight') { glow([...document.querySelectorAll('.comp button')].find(b => /🎲\s*Roll/.test(b.textContent || '')) || q('.optchips button')); return; }
    if (id === 'craft') { const b = q('[data-qolsheet="craft"]'); if (b) b.click(); return; }
    if (id === 'quest') { open('quests'); return; }
  }

  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-fh]');
    if (!t) {
      const m = e.target.closest && e.target.closest('[data-mt="me"],[data-dt$=":me"],[data-dt$=":sheet"],[data-mt="sheet"]');
      if (m) { const c = current(); if (c) mark(c, 'hero'); }
      return;
    }
    e.preventDefault(); e.stopPropagation();
    const k = t.dataset.fh;
    if (k === 'wide') wide = !wide;
    else if (k === 'show') show(t.dataset.fs);
    else if (k === 'tools') tools = !tools;
    else if (k === 'off') { const o = st(); if (o) { o.off = Date.now(); put(o); } const b = document.getElementById('fhBar'); if (b) b.remove(); try { if (H().note) H().note('🧭 Guide hidden. Every tool is back in Quick tools.'); } catch (err) {} }
    tick();
  }, true);

  const DBG = /[?&]first=dbg\b/.test(location.search);
  function why() { const o = st(); const g = G(); return JSON.stringify({ o, g: g ? { id: g.id, type: g.type, chars: Array.isArray(g.chars) ? g.chars.length : typeof g.chars, gid: S().gid } : null, tb: !!q('[role=toolbar][aria-label="Quick tools"]'), cur: !!current() }); }
  function tick() {
    try { watch(); bar(); tuck(); inner(); } catch (e) { if (DBG) dbg('ERR ' + (e && e.stack || e)); }
    if (DBG) dbg(why());
  }
  function dbg(t) { let d = document.getElementById('fhDbg'); if (!d) { d = document.createElement('pre'); d.id = 'fhDbg'; d.style.cssText = 'position:fixed;left:0;right:0;bottom:60px;z-index:99;background:#000;color:#0f0;font-size:10px;white-space:pre-wrap;max-height:30vh;overflow:auto;margin:0'; document.body.appendChild(d); } d.textContent = t; }
  let tmr = 0;
  const mo = new MutationObserver(() => { if (tmr) return; tmr = setTimeout(() => { tmr = 0; tick(); }, 250); });
  function start() { if (document.body) { mo.observe(document.body, { childList: true, subtree: true }); setInterval(tick, 1500); } else setTimeout(start, 100); }
  start();

  const css = document.createElement('style');
  css.textContent = `#fhBar{margin:6px 0;padding:8px 10px;border:2px solid var(--acc,#0b5563);border-radius:12px;background:var(--panel,#fff)}
.fhTop{display:flex;align-items:center;gap:6px}.fhHead{flex:1;min-width:0;text-align:left;background:none;border:0;padding:4px 0;color:inherit;font:inherit;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fhN{opacity:.75;font-size:.9em}.fhShow,.fhX{min-height:36px}.fhHow{font-size:13.5px;line-height:1.35;margin-top:2px;opacity:.9}
.fhFlash{font-weight:600;color:#15803d;font-size:13.5px;margin-top:2px}.fhList{margin:6px 0 0;padding-left:4px;list-style:none;font-size:13.5px}.fhList li{margin:2px 0}.fhList li.ok{opacity:.6}.fhList li.now{font-weight:600}
.fhTuck{display:none!important}.fhIn{margin:0 0 8px;padding:8px 10px;border:2px solid var(--acc,#0b5563);border-radius:10px;font-size:14px;line-height:1.4}`;
  document.head.appendChild(css);

  W.gocFirst = { active, state: st, quiet: id => active() && /^(mats|tech|bond)$/.test(id), reset: () => put({ elig: 1, done: {} }), STEPS };
})();
