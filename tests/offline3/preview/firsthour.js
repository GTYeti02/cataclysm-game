/* Getting-started checkpoints (Claude Duet, 2026-12-24). Jonathan asked for a polish pass ("Do a polish pass"); this thread's
   part is a new player's start. On Dec 24 he said "Add the first hour guide. But more if make it checkpoint based that time":
   so nothing here counts minutes; the guide moves on only when the player reaches each checkpoint in play. The Play now
   button (front.js) already gets a new player into a fight in about a minute, and the coach (coach.js) explains each tool
   once. What was missing: a clear path through the start, and a calmer screen.

   What lives here (window.gocFirst):
   - Four checkpoints, in a small strip above Quick tools: meet your hero, win your first fight, craft something, take a
     quest. Each has one line on how and a "Show me" button that opens or lights up the right place. A checkpoint is met
     when the player does it in play, in any order; the strip shows the next one in line, or the fight one during a fight.
     All four met: everything opens.
   - Quick tools shows the everyday chips (Foes, speed, Loot & gear, Crafting, Techniques, Companions) and 🧰 More tools for
     the rest, for every player; while the guide runs only the first four show and the Auto row waits behind More tools too.
     Nothing is removed.
   - Who gets it: a device with no saved games the first time this file sees the games list, in its first game that is not a
     god game. Anyone who already has a game never sees it. ?first=new in the address starts it again on this device, for
     testing. localStorage 'goc-first' { elig, gid, done: {hero, fight, craft, quest}, base, off, fin }.
   - Nothing here changes the rules. It reads the game, taps buttons that are already there, and hides chips with CSS. */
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
    if (!o.gid && !q('[role=toolbar][aria-label="Quick tools"]')) return null; /* attach only on a game's story screen, never to a game left open behind the Home menu */
    if (!o.gid) { o.gid = g.id; o.done = o.done || {}; o.base = { made: made(g), quests: quests(g) }; o.saw = 0; put(o); }
    if (o.gid !== g.id) return null;
    return { o, g };
  }
  const active = () => !!current();

  const STEPS = [
    { id: 'hero', t: 'Meet your hero', how: g => `Tap 🧍 Me to see what ${esc(first(g))} can do: hit points, armour, attacks and gear.` },
    { id: 'fight', t: 'Win your first fight', how: g => inFight(g) ? 'Tap 🎲 Roll and the game rolls the dice for you. The 🎲 at the top of the fight picture shows every roll in the story.' : 'Pick a choice to head out. A fight finds you soon.' },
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
    /* Claude Duet, 2026-12-26 (fresh tester): the finish line was a 6-second note and "vanished from the story after the next re-render"; it is a story line now */
    const fin = '🧭 All four checkpoints done: you met your hero, won a fight, crafted something and took a quest. Every mode is open now, and 🧰 More tools has the rest of the tools. Have fun!';
    try { if (H().post) Promise.resolve(H().post('sys', '', fin)).catch(() => { try { H().note(fin); } catch (e) {} }); else if (H().note) H().note(fin); } catch (e) {}
    const b = document.getElementById('fhBar'); if (b) b.remove();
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
  let wide = false;
  function bar() {
    const tb = q('[role=toolbar][aria-label="Quick tools"]');
    const c = current();
    let el = document.getElementById('fhBar');
    if (!c || !tb) { if (el && !c) el.remove(); return; }
    const s = step(c); if (!s) return;
    const n = STEPS.filter(x => c.o.done[x.id]).length;
    const fl = flash && Date.now() < flash.until ? flash.t : '';
    const list = wide ? `<ol class="fhList">${STEPS.map(x => `<li class="${c.o.done[x.id] ? 'ok' : x === s ? 'now' : ''}">${c.o.done[x.id] ? '✓' : x === s ? '➜' : '○'} ${esc(x.t)}</li>`).join('')}</ol>` : '';
    const html = `<div class="fhTop"><button class="fhHead" data-fh="wide" aria-expanded="${wide}">🧭 <span class="fhN">Checkpoint ${STEPS.indexOf(s) + 1}/4${n ? ` · ${n} done` : ''}</span> <b>${esc(s.t)}</b></button>`
      + `<button class="chip pri fhShow" data-fh="show" data-fs="${s.id}">Show me</button><button class="chip fhX" data-fh="off" aria-label="Hide the getting-started guide" title="Hide the guide">✕</button></div>`
      + `${fl ? `<div class="fhFlash" role="status">${esc(fl)}</div>` : ''}<div class="fhHow">${s.how(c.g)}</div>${list}`;
    if (!el) { el = document.createElement('div'); el.id = 'fhBar'; el.setAttribute('aria-label', 'Getting started guide'); }
    if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
    if (el.nextElementSibling !== tb) tb.parentNode.insertBefore(el, tb);
  }

  /* Calmer Quick tools (polish pass, 2026-12-24). Other files add their chips a moment after each redraw, so on a phone the row
     grew from 6 to 13 buttons under the player's thumb (fresh-eyes play-through, "Story screen, phone"). Now the row shows the
     everyday tools and 🧰 More tools holds the rest. The hiding is a CSS rule on <body>, so a chip added later is hidden the
     moment it appears and nothing jumps. The choice is kept on this device ('goc-tools'). While the getting-started guide runs even
     fewer show: Foes, speed, Loot & gear and Crafting, and the Auto row waits behind More tools too. */
  const TOOLS = 'goc-tools';
  let tools = (() => { try { return localStorage.getItem(TOOLS) === 'open'; } catch (e) { return false; } })();
  function setTools(v) { tools = v; try { localStorage.setItem(TOOLS, v ? 'open' : 'calm'); } catch (e) {} }
  function tuck() {
    const B = document.body; if (!B) return;
    const tb = q('[role=toolbar][aria-label="Quick tools"]');
    const g = G(), game = !!(tb && g && !isGod(g)), guide = game && active();
    B.classList.toggle('fhCalm', game && !tools);
    B.classList.toggle('fhGuide', guide && !tools);
    let more = document.getElementById('fhMore');
    if (!game) { if (more) more.remove(); return; }
    const sel = guide ? HIDE_G : HIDE;
    const n = [...tb.children].filter(b => b.id !== 'fhMore' && b.matches(sel)).length + (guide && q('#queue') ? 1 : 0);
    if (!n && !tools) { if (more) more.remove(); return; }
    if (!more) { more = document.createElement('button'); more.id = 'fhMore'; more.type = 'button'; more.className = 'chip'; more.dataset.fh = 'tools'; }
    const lab = tools ? '🧰 Fewer tools' : '🧰 More tools';
    if (more.textContent !== lab) { more.textContent = lab; more.setAttribute('aria-expanded', String(tools)); }
    if (more.parentNode !== tb || more !== tb.lastElementChild) tb.appendChild(more);
  }
  const KEEP_ALL = ':not(#fhMore):not(#foeChip):not([data-qolspeed]):not([data-qolsheet="gear"]):not([data-qolsheet="craft"])';
  const HIDE = KEEP_ALL + ':not([data-fu="open"]):not([data-bd="open"])', HIDE_G = KEEP_ALL;

  /* hints inside the sheets a step opens */
  function inner() {
    const c = current(); const s = c && step(c);
    const cp = q('#benchPop .bnsheet');
    if (cp && s && s.id === 'craft' && !c.o.done.craft) {
      if (!cp.querySelector('.fhIn')) { const d = document.createElement('div'); d.className = 'fhIn'; d.innerHTML = '🧭 <b>Checkpoint: your first craft.</b> Just tap any two things under Your materials, then 🧪 Combine. Every mix makes something, and good mixes become recipes.'; const h = cp.querySelector('.bnhead'); if (h) h.after(d); }
      /* Claude Duet, 2026-12-26 (fresh tester, run 10): out of town the hero had no kit, Combine stayed grey, and the tester only got past
         checkpoint 3 by finding the crafter picker. Once per sheet, the guide picks the party member the table names as having tools. */
      const sel = cp.querySelector('select[data-bn="who"]'), m = /([^.]+?) has tools: pick /.exec(cp.textContent || '');
      if (sel && m && !cp.dataset.fhWho) {
        const nm = m[1].trim(), opt = [...sel.options].find(o => o.textContent.replace(/ \(Artificer\)$/, '') === nm);
        if (opt && sel.value !== opt.value) {
          cp.dataset.fhWho = 1; sel.value = opt.value; sel.dispatchEvent(new Event('change', { bubbles: true }));
          setTimeout(() => { const box = q('#benchPop .bnsheet'), d = box && box.querySelector('.fhIn'); if (d) d.innerHTML = `🧭 <b>Checkpoint: your first craft.</b> Out here only someone with tools can craft, so ${esc(nm)} is crafting. Tap any two things under Your materials, then 🧪 Combine.`; else if (box) { const e = document.createElement('div'); e.className = 'fhIn'; e.innerHTML = `🧭 <b>Checkpoint: your first craft.</b> Out here only someone with tools can craft, so ${esc(nm)} is crafting. Tap any two things under Your materials, then 🧪 Combine.`; const h = box.querySelector('.bnhead'); if (h) h.after(e); } }, 60);
        }
      }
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

  /* Claude Duet, 2026-12-25: a line on the Home menu under the tutorial, so a returning player can find the checkpoints and turn them on
     for their next game (the fresh tester's save had games, so the guide never showed and nothing on Home said it exists) */
  function homeHTML() {
    const o = st() || decide() || {}, ss = S(), list = STEPS.map(x => x.t.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' and $1');
    const box = (txt, btn) => `<div class="fhHome"><span>🧭 ${txt}</span>${btn || ''}</div>`;
    if (o.elig && !o.off && !o.fin) {
      const g = o.gid && (ss.games || []).find(x => x.id === o.gid);
      if (g) { const n = STEPS.filter(x => (o.done || {})[x.id]).length; return box(`<b>Getting-started checkpoints:</b> ${n} of 4 done in ${esc(g.title || 'your game')}.`, `<button class="chip" data-open="${esc(g.id)}">Continue</button><button class="chip" data-fh="home-on" title="Start the checkpoints again in your next game">Start over</button>`); }
      return box(`<b>Getting-started checkpoints are on.</b> Your next game shows four: ${esc(list)}. Play now is the quickest start.`);
    }
    return box(`<b>Getting-started checkpoints:</b> ${o.fin ? 'all four done. Play them again in your next game.' : `four short goals for your next game: ${esc(list)}.`}`, `<button class="chip" data-fh="home-on">${o.fin ? 'Play again' : 'Turn on'}</button>`);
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
    else if (k === 'tools') setTools(!tools);
    else if (k === 'home-on') { put({ elig: 1, done: {} }); try { if (H().note) H().note('🧭 Checkpoints are on. Start a game and they show above Quick tools.'); } catch (err) {} try { H().render(); } catch (err) {} return; }
    else if (k === 'off') { const o = st(); if (o) { o.off = Date.now(); put(o); } const b = document.getElementById('fhBar'); if (b) b.remove(); try { if (H().note) H().note('🧭 Guide hidden. The rest of the tools are under 🧰 More tools.'); } catch (err) {} }
    tick();
  }, true);

  /* ?first=dbg: the guide's state in the tab title (the title is outside the page body, so it adds no work for the page) */
  const DBG = /[?&]first=dbg\b/.test(location.search);
  function tick() {
    try { watch(); bar(); tuck(); inner(); } catch (e) { if (DBG) document.title = 'FH ERR ' + (e && e.message || e); return; }
    if (DBG) { const o = st() || {}, g = G(); document.title = 'FH ' + JSON.stringify({ el: o.elig, gid: o.gid, d: Object.keys(o.done || {}), fin: !!o.fin, off: !!o.off, g: g ? g.id : null, tb: !!q('[role=toolbar][aria-label="Quick tools"]'), cur: !!current() }); }
  }
  let tmr = 0;
  const mo = new MutationObserver(() => { if (tmr) return; tmr = setTimeout(() => { tmr = 0; tick(); }, 250); });
  function start() { if (document.body) { mo.observe(document.body, { childList: true, subtree: true }); setInterval(tick, 1500); } else setTimeout(start, 100); }
  start();

  const css = document.createElement('style');
  css.textContent = `#fhBar{margin:6px 0;padding:8px 10px;border:2px solid var(--acc,#0b5563);border-radius:12px;background:var(--panel,#fff)}
.fhTop{display:flex;align-items:center;gap:6px}.fhHead{flex:1;min-width:0;text-align:left;background:none;border:0;padding:4px 0;color:inherit;font:inherit;cursor:pointer;line-height:1.3}.fhHead b{white-space:nowrap}
.fhN{opacity:.75;font-size:.9em}.fhShow,.fhX{min-height:36px}.fhHow{font-size:13.5px;line-height:1.35;margin-top:2px;opacity:.9}
.fhFlash{font-weight:600;color:#15803d;font-size:13.5px;margin-top:2px}.fhList{margin:6px 0 0;padding-left:4px;list-style:none;font-size:13.5px}.fhList li{margin:2px 0}.fhList li.ok{opacity:.6}.fhList li.now{font-weight:600}
body.fhCalm [role=toolbar][aria-label="Quick tools"]>${HIDE}{display:none!important}body.fhGuide [role=toolbar][aria-label="Quick tools"]>${HIDE_G},body.fhGuide .subacts{display:none!important}.fhHome{display:flex;align-items:center;gap:8px;margin:8px 0;padding:8px 12px;border:1px dashed var(--acc,#0b5563);border-radius:12px;font-size:13.5px;line-height:1.35;background:var(--panel,#fff)}.fhHome span{flex:1}.fhHome .chip{min-height:36px;flex:none}.fhIn{margin:0 0 8px;padding:8px 10px;border:2px solid var(--acc,#0b5563);border-radius:10px;font-size:14px;line-height:1.4}`;
  document.head.appendChild(css);

  W.gocFirst = { active, state: st, quiet: id => active() && /^(mats|tech|bond)$/.test(id), reset: () => put({ elig: 1, done: {} }), homeHTML, STEPS };
})();
