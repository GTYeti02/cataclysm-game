/* First-session coach (Claude Duet, 2026-12-21). Jonathan asked to keep building the list in "What God of the Cataclysm needs
   next"; item 8 there: a guided first session that teaches by doing. The Tutorial already teaches dice, checks and a practice
   fight; this coach rides along in the player's first real game and points at each tool the first time it matters.

   What lives here (window.gocCoach):
   - Tips, each shown once per device, one at a time, in a small card under the top bar, with the button it talks about
     glowing for about 1.6 seconds. "Got it" moves on; "No more tips" turns them off (localStorage 'goc-coach' { seen: [], off }).
   - When: the first story screen, the first fight, the hero falling, the first crafting materials, techniques and companions
     after the first fight, a level-up waiting, and the first trip away from the starting town.
   - Nothing here changes the game; it only reads it. It stays out of God modes and the Tutorial. */
(function () {
  'use strict';
  const W = window, KEY = 'goc-coach';
  const H = () => W.gocHost || {};
  const G = () => { try { return H().G(); } catch (e) { return null; } };
  const S = () => H().S || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches || localStorage.getItem('goc-fx') === 'off'; } catch (e) { return false; } };
  function st() { try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); o.seen = Array.isArray(o.seen) ? o.seen : []; return o; } catch (e) { return { seen: [] }; } }
  function save(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {} }

  function hero(g) { const uid = S().uid, mine = (g.chars || []).filter(c => c.ctrl === uid); return mine.find(c => c.name === g.hero) || mine[0] || null; }
  const inFight = g => (g.init || []).length > 0;
  const q = s => document.querySelector(s);
  const navBtn = word => [...document.querySelectorAll('nav button')].find(b => b.textContent.includes(word)) || null;
  let firstScene = null, lastShown = 0, fightsEnded = 0, wasFight = false;

  function hasMats(h) {
    try {
      const g = G(), set = W.gocBench && W.gocBench.matSet(g); if (!set) return false;
      return H().gItems(h).some(t => { const n = (H().invParse ? H().invParse(t).name : t).replace(/^\d+\s+/, '').toLowerCase(); return [...set].some(k => n.includes(String(k).toLowerCase())); });
    } catch (e) { return false; }
  }
  const TIPS = [
    { id: 'story', ok: g => !inFight(g) && q('.optchips'), at: () => q('.optchips'),
      t: 'This is your story. Tap one of the choices, or type what your hero does in your own words. The Dungeon Master answers and rolls the dice.' },
    { id: 'fight', ok: g => inFight(g), at: () => q('[data-qolspeed]'),
      t: 'A fight! Tap a choice like Press the attack and the dice roll for you. ⏩ makes fights play faster.' },
    { id: 'down', ok: g => { const h = hero(g); return h && (+h.hp || 0) <= 0; }, at: () => null,
      t: 'Your hero is down. Companions can patch you up, and if the game asks for a death save, roll it: three successes and you are stable.' },
    { id: 'mats', ok: g => !inFight(g) && fightsEnded > 0 && hasMats(hero(g)), at: () => q('[data-qolsheet="craft"]'),
      t: 'You picked up crafting materials. 🛠️ Crafting turns them into gear, food, medicine and keepsakes. Nearly everything can be made.' },
    { id: 'tech', ok: g => !inFight(g) && fightsEnded > 0 && q('[data-fu="open"]'), at: () => q('[data-fu="open"]'),
      t: '✨ Techniques: slot one and your hero uses it once a fight. Use a technique three times to master it, then fuse two into something new.' },
    { id: 'bond', ok: g => !inFight(g) && fightsEnded > 0 && q('[data-bd="open"]'), at: () => q('[data-bd="open"]'),
      t: '💞 Companions: a gift or a talk each day builds their bond. Close companions look after you in a fight.' },
    { id: 'level', ok: g => { if (inFight(g)) return false; const h = hero(g), T = H().XPT; return !!(h && T && +h.level < 20 && (+h.xp || 0) >= T[+h.level]); }, at: () => navBtn('Me'), /* polish pass, 2026-12-24: the hero must really have a level waiting, not just the old story line (fresh-eyes play-through: the tip came after Autoplay had already levelled the hero) */
      t: 'Your hero can level up. Open 🧍 Me, then XP & level, to pick what they gain.' },
    { id: 'map', ok: g => !inFight(g) && firstScene && g.scene && g.scene !== firstScene, at: () => navBtn('Map'),
      t: '🗺️ Map shows where you have been and where you can go next.' }
  ];

  function card(tip) {
    let p = document.getElementById('coachPop');
    if (!p) { p = document.createElement('div'); p.id = 'coachPop'; document.body.appendChild(p); }
    p.innerHTML = `<div class="coachCard" role="status" aria-live="polite"><span class="coachI" aria-hidden="true">💡</span><p>${esc(tip.t)}</p>
      <div class="coachAct"><button class="chip pri" data-coach="ok">Got it</button><button class="chip" data-coach="off">No more tips</button></div></div>`;
    p.dataset.id = tip.id;
    const at = tip.at && tip.at();
    if (at && !calm()) { at.classList.add('coachGlow'); setTimeout(() => at.classList.remove('coachGlow'), 1700); }
  }
  const open = () => !!document.getElementById('coachPop');
  function check() {
    const o = st();
    if (open() && !q('.optchips') && !q('#act')) { document.getElementById('coachPop').remove(); return; } // left the story screen: the tip waits for next time
    if (o.off || open()) return;
    const g = G(); if (!g || g.type === 'god' || !Array.isArray(g.chars) || !hero(g)) return;
    if (!q('.optchips') && !q('#act')) return; // only on the story screen of a game (Claude Duet, 2026-12-22: a fight tip popped up over the More menu)
    if (firstScene == null) firstScene = g.scene || '';
    const f = inFight(g); if (wasFight && !f) fightsEnded++; wasFight = f;
    if (Date.now() - lastShown < 6000) return;
    const tip = TIPS.find(t => !o.seen.includes(t.id) && !(W.gocFirst && W.gocFirst.quiet(t.id)) && (() => { try { return t.ok(g); } catch (e) { return false; } })());
    if (tip) { lastShown = Date.now(); card(tip); }
  }
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-coach]'); if (!b) return;
    const p = document.getElementById('coachPop'), o = st();
    if (p && p.dataset.id && !o.seen.includes(p.dataset.id)) o.seen.push(p.dataset.id);
    if (b.dataset.coach === 'off') o.off = true;
    save(o); if (p) p.remove(); lastShown = Date.now();
  });
  let tmr = 0;
  const mo = new MutationObserver(() => { if (tmr) return; tmr = setTimeout(() => { tmr = 0; try { check(); } catch (e) {} }, 500); });
  function start() { if (document.body) { mo.observe(document.body, { childList: true, subtree: true }); setInterval(() => { try { check(); } catch (e) {} }, 3000); } else setTimeout(start, 100); }
  start();

  const css = document.createElement('style');
  css.textContent = `#coachPop{position:fixed;left:0;right:0;top:calc(env(safe-area-inset-top) + 64px);z-index:55;display:flex;justify-content:center;pointer-events:none;padding:0 10px}
.coachCard{pointer-events:auto;max-width:460px;width:100%;background:var(--panel,#fff);color:var(--ink,#111);border:2px solid var(--acc,#0b5563);border-radius:14px;padding:10px 12px;box-shadow:0 6px 24px rgba(0,0,0,.25);display:grid;grid-template-columns:auto 1fr;gap:4px 10px;align-items:start;animation:coachIn .35s ease-out}
.coachCard p{margin:0;font-size:14.5px;line-height:1.4}.coachI{font-size:20px}.coachAct{grid-column:1/-1;display:flex;gap:8px;justify-content:flex-end;margin-top:6px}.coachAct .chip{min-height:40px}
.coachGlow{animation:coachRing 1.6s ease-out;border-radius:12px}
@keyframes coachIn{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}
@keyframes coachRing{0%{box-shadow:0 0 0 0 rgba(255,196,60,0)}25%{box-shadow:0 0 0 4px rgba(255,196,60,.9)}100%{box-shadow:0 0 0 0 rgba(255,196,60,0)}}
@media (prefers-reduced-motion: reduce){.coachCard,.coachGlow{animation:none}}`;
  document.head.appendChild(css);

  W.gocCoach = { check, reset: () => save({ seen: [] }), off: () => save(Object.assign(st(), { off: true })), on: () => save(Object.assign(st(), { off: false })), TIPS };
})();
