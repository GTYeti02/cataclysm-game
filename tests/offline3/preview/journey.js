/* Journeys with roles and camp nights (Claude Duet, 2026-12-21). Jonathan asked to keep building the list in
   "What God of the Cataclysm needs next"; this is "Journeys with roles" under Story and world: pathfinder, hunter and
   lookout jobs on world-map travel, and camp events at night.
   What lives here (window.gocJourney):
   - Roles: on each trip over the Local Map (a DM reply with `travel`, not fast travel), the hero best at each job takes
     it: the pathfinder (Wisdom (Survival)), the lookout (Wisdom (Perception)) and the hunter (Survival, a different hero
     when the party has three or more). Each rolls once, DC 10 + 1 per watch on the road (12 at most):
       pathfinder: a fail means a wrong turn, and the adventure's danger clock gains a piece (time lost);
       hunter: a pass brings back food, 1d3 days of rations (rations matter in the Dungeon Dive and are craftable);
       lookout: a pass steadies everyone (-4 stress); a fail when the road brought trouble shakes them (+5 stress).
     Pick who does which job with the 🧭 Roles chip; your picks stay for the whole game.
   - Camp nights: when the party camps away from town (the same rest words the other modules read), one camp event:
     stories by the fire, a noise in the dark (the lookout rolls), a bad night for one hero, a quiet night, a companion
     who opens up (companion bond +3, app/bonds.js), or a clear sky. Each eases or adds a little stress (app/stress.js).
   The only hook in app/index.html is the script tag; the 🧭 Roles chip is added next to the quick tools at run time.
   Nothing changes in app/tabledm.js: the trip comes from the `travel` object the Table DM already returns. */
(function () {
  'use strict';
  const W = window;
  const H = () => W.gocHost || {};
  const G = () => { try { return H().G(); } catch (e) { return null; } };
  const S = () => H().S || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const rnd = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return 1 + a[0] % n; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const isDown = c => (+c.hp || 0) <= 0;
  function active(g) { return !!(g && g.type !== 'god' && Array.isArray(g.chars) && g.chars.length); }
  const townName = g => (g.town && g.town.name) || (g.startArea && g.startArea.name) || '';
  const inTown = g => { const t = townName(g); return !!t && g.scene === t; };

  const ROLE = { path: ['🧭', 'Pathfinder', 'Survival', 'wis'], hunt: ['🏹', 'Hunter', 'Survival', 'wis'], look: ['👁️', 'Lookout', 'Perception', 'wis'] };
  const md = v => Math.floor(((+v || 10) - 10) / 2);
  const prof = c => 2 + Math.floor(((+c.level || 1) - 1) / 4);
  function bonus(c, skill, ab) {
    const st = c.stats || {}; let b = md(st[ab]);
    const sk = c.skills || [];
    if (sk.includes(skill)) b += prof(c);
    if ((c.exp || []).includes(skill) && sk.includes(skill)) b += prof(c);
    try { if (W.gocChecks) b += W.gocChecks.edge({ roll: skill + ' check', dc: 10 }, Object.assign({}, c, { ckEdge: 0 })); } catch (e) {} // stress, dark, hunger
    return b;
  }
  function pickRoles(g) {
    const up = g.chars.filter(c => !isDown(c));
    const set = g.jrRoles || {};
    const find = n => up.find(c => c.name === n);
    const best = (skill, ab, not) => up.filter(c => !not.includes(c)).sort((a, b) => bonus(b, skill, ab) - bonus(a, skill, ab))[0] || null;
    const out = {};
    out.path = find(set.path) || best('Survival', 'wis', []);
    out.look = find(set.look) || best('Perception', 'wis', up.length >= 2 ? [out.path] : []);
    out.hunt = find(set.hunt) || best('Survival', 'wis', up.length >= 3 ? [out.path, out.look] : [out.path]) || out.path;
    return out;
  }
  function roll(c, k, dc) {
    const r = ROLE[k], b = bonus(c, r[2], r[3]), d = rnd(20), t = d + b;
    return { ok: t >= dc, t, txt: `${c.name} (${r[1]}, ${r[2]} ${t} vs DC ${dc})` };
  }
  const dangerClock = () => { try { return (W.gocClocks ? W.gocClocks.list() : []).find(c => c.kind === 'danger' && c.fill < c.size) || null; } catch (e) { return null; } };
  const stress = (c, n, why) => { try { return W.gocStress ? W.gocStress.add(c, n, why) : []; } catch (e) { return []; } };

  /* ---------- a trip ---------- */
  async function trip(g, tr) {
    const R = pickRoles(g); if (!R.path) return [];
    const watches = Math.max(1, +tr.watches || 1), dc = Math.min(12, 10 + watches), lines = [], extra = [];
    const p = roll(R.path, 'path', dc);
    if (p.ok) lines.push(`🧭 ${p.txt} keeps the party on the best path.`);
    else {
      const dk = dangerClock(), l = dk ? W.gocClocks.tick(dk.id, 1, 'a wrong turn') : '';
      lines.push(`🧭 ${p.txt} takes a wrong turn and the trip runs long${dk ? `: ${dk.name} is ${dk.fill}/${dk.size}` : ''}.` + (l ? ' ' + l : ''));
      if (dk) { try { await H().saveGame({ clocks: g.clocks }); } catch (e) {} }
    }
    const h = roll(R.hunt, 'hunt', dc);
    if (h.ok) {
      const n = rnd(3);
      try { R.hunt.inv = H().invAdd(R.hunt.inv || '', 'Rations' + (n > 1 ? ' ×' + n : ' (1 day)')); } catch (e) {}
      lines.push(`🏹 ${h.txt} brings back food: ${n} day${n > 1 ? 's' : ''} of rations.`);
    } else lines.push(`🏹 ${h.txt} finds nothing worth eating.`);
    const trouble = !!(tr.encounter && /combat|fight|hazard/i.test(tr.encounter.kind || ''));
    const o = roll(R.look, 'look', dc);
    if (o.ok) { lines.push(`👁️ ${o.txt} ${trouble ? 'calls out the danger early' : 'keeps watch'}, and everyone breathes easier.`); for (const c of g.chars) extra.push(...stress(c, -4, '')); }
    else if (trouble) { lines.push(`👁️ ${o.txt} misses the signs, and the trouble catches everyone off guard.`); for (const c of g.chars) extra.push(...stress(c, 5, 'caught off guard')); }
    else lines.push(`👁️ ${o.txt} sees nothing much.`);
    return lines.concat(extra);
  }

  /* ---------- a camp night ---------- */
  const CAMP = [
    g => { const out = ['🔥 Stories by the fire: someone tells the one about the cook and the bandit, and everyone laughs.']; for (const c of g.chars) out.push(...stress(c, -8, '')); return out; },
    g => {
      const L = pickRoles(g).look; if (!L) return [];
      const o = roll(L, 'look', 12);
      if (o.ok) return [`🌑 A noise in the dark. ${o.txt} finds only a fox in the brush.`];
      const out = [`🌑 A noise in the dark. ${o.txt} can't find what made it, and nobody sleeps well after.`]; for (const c of g.chars) out.push(...stress(c, 6, 'a noise in the dark')); return out;
    },
    g => { const up = g.chars.filter(c => !isDown(c)); const c = up[rnd(up.length) - 1]; if (!c) return []; return [`😣 ${c.name} sleeps badly, dreaming of the last fight.`].concat(stress(c, 8, 'a bad night')); },
    () => ['🌙 A quiet night. The fire burns low and nothing comes.'],
    g => {
      try {
        const B = W.gocBonds, cs = B ? B.companions() : [];
        if (cs.length) { const c = cs[rnd(cs.length) - 1]; const l = B._shift(c, 3, 'a talk under the stars', g); return [`💬 ${c.name} opens up by the fire about where they came from.`].concat(l ? [l] : []); }
      } catch (e) {}
      const out = ['✨ A clear sky full of stars. For a while, the world feels whole.']; for (const c of g.chars) out.push(...stress(c, -5, '')); return out;
    },
    g => { const out = ['✨ A clear sky full of stars. For a while, the world feels whole.']; for (const c of g.chars) out.push(...stress(c, -5, '')); return out; }
  ];

  /* ---------- reading the DM's turns ---------- */
  const REST = /\b(long rest|makes? camp|made camp|camp(s|ed)? (for|through) the night|settle[sd]? in for the night|sleep(s)? through the night|bed(s)? down for the night|wakes? rested|long rest behind|rest(s|ed)? until morning|They camp on)\b/i;
  // Claude Duet, 2026-12-22 (playtest round 8): the Collapse line "You wake in the Lobby of Floor 2 ... with a long rest behind you" drew a
  // camp-night event ("A clear sky full of stars") in a safe Lobby, mid-Dive. A Lobby is a safe haven like a town.
  const TOWNREST = /\b(You rest in|at the inn|rent(s|ed)? a room|the Lobby|in the Lobby)\b/i;
  let pend = null, afterP = null;
  function saw(o) {
    if (!o || typeof o !== 'object') return;
    const p = pend || { trips: [], camp: false };
    if (o.travel && !o.travel.fast && (o.travel.watches || o.travel.hours)) p.trips.push(o.travel);
    const t = typeof o.narration === 'string' ? o.narration : '';
    if (REST.test(t) && !TOWNREST.test(t)) p.camp = true;
    pend = p;
    if (afterP) return;
    afterP = (async () => {
      await wait(200);
      for (let i = 0; i < 900 && S().busy; i++) await wait(100);
      await wait(200);
      afterP = null;
      const q = pend; pend = null; if (!q) return;
      const g = G(); if (!active(g)) return;
      let lines = [];
      for (const tr of q.trips) lines = lines.concat(await trip(g, tr));
      if (q.camp && !inTown(g)) lines = lines.concat(CAMP[rnd(CAMP.length) - 1](g));
      if (!lines.length) return;
      try { await H().saveGame({ chars: g.chars }); } catch (e) {}
      try { await H().post('sys', q.trips.length ? '🧭 Journey' : '🏕️ Camp', lines.join(' ')); } catch (e) {}
    })();
  }
  function wrap(fn) {
    if (typeof fn !== 'function' || fn.journey) return fn;
    const w = async function () {
      const r = await fn.apply(this, arguments);
      try { const t = r && r.text; if (typeof t === 'string' && /"narration"/.test(t) && active(G())) { const a = t.indexOf('{'), b = t.lastIndexOf('}'); saw(JSON.parse(t.slice(a, b + 1))); } } catch (e) {}
      return r;
    };
    w.journey = true; return w;
  }
  function hook() {
    const s = S(); if (!s || s.__journey) return !!(s && s.__journey);
    if (typeof s.sample !== 'function') return false;
    const d = Object.getOwnPropertyDescriptor(s, 'sample');
    try {
      if (d && d.get) { let last = null, wrapped = null; Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { const f = d.get.call(s); if (f !== last) { last = f; wrapped = wrap(f); } return wrapped; }, set(v) { if (d.set) d.set.call(s, v); } }); }
      else { let fn = wrap(s.sample); Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { return fn; }, set(v) { fn = wrap(v); } }); }
    } catch (e) { return false; }
    s.__journey = true; return true;
  }
  (function tryHook(n) { if (hook() || n > 200) return; setTimeout(() => tryHook(n + 1), 100); })(0);

  /* ---------- the 🧭 Roles chip and sheet ---------- */
  function chip() {
    const g = G(), bar = document.querySelector('.optchips ~ [role="toolbar"], [aria-label="Quick tools"]');
    if (!bar || !active(g) || g.chars.length < 2 || (H().gmode && H().gmode(g) === 'DIVE')) { const old = document.getElementById('jrChip'); if (old) old.remove(); return; }
    if (bar.querySelector('#jrChip')) return;
    const b = document.createElement('button'); b.id = 'jrChip'; b.className = 'chip'; b.type = 'button'; b.textContent = '🧭 Roles'; b.setAttribute('data-jr', 'open');
    bar.appendChild(b);
  }
  function sheet() {
    const g = G(); if (!active(g)) return;
    const R = pickRoles(g), set = g.jrRoles || {};
    const row = k => {
      const r = ROLE[k];
      const opts = g.chars.map(c => `<option value="${esc(c.name)}"${R[k] === c ? ' selected' : ''}>${esc(c.name)} (${r[2]} ${bonus(c, r[2], r[3]) >= 0 ? '+' : ''}${bonus(c, r[2], r[3])})</option>`).join('');
      return `<label class="jrRow"><span>${r[0]} <b>${r[1]}</b>${set[k] ? '' : ' <i>(auto)</i>'}</span><select data-jrk="${k}">${opts}</select></label>`;
    };
    const el = document.createElement('div'); el.id = 'jrPop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Journey roles');
    el.innerHTML = `<div class="jrBox"><b>Journey roles</b><p>On every trip over the map, each job makes one roll. The 🧭 pathfinder keeps you from a wrong turn (time lost), the 🏹 hunter brings back food, and the 👁️ lookout spots trouble and keeps spirits up.</p>${row('path')}${row('hunt')}${row('look')}<div class="jrBtns"><button class="pri" data-jr="save">Save</button><button data-jr="auto">Pick for me</button><button data-jr="close">Close</button></div></div>`;
    document.body.appendChild(el);
  }
  document.addEventListener('click', async ev => {
    const b = ev.target.closest && ev.target.closest('[data-jr]'); if (!b) return;
    const k = b.getAttribute('data-jr'), pop = document.getElementById('jrPop'), g = G();
    if (k === 'open') { if (!pop) sheet(); return; }
    if (k === 'close') { if (pop) pop.remove(); return; }
    if (!g) return;
    if (k === 'auto') g.jrRoles = {};
    if (k === 'save' && pop) { const r = {}; for (const s of pop.querySelectorAll('select[data-jrk]')) r[s.getAttribute('data-jrk')] = s.value; g.jrRoles = r; }
    try { await H().saveGame({ jrRoles: g.jrRoles }); } catch (e) {}
    if (pop) pop.remove();
    try { H().note(k === 'auto' ? 'Journey roles go to whoever is best at each job.' : 'Journey roles saved.'); } catch (e) {}
  });
  let tmr = 0;
  const mo = new MutationObserver(() => { if (tmr) return; tmr = setTimeout(() => { tmr = 0; try { chip(); } catch (e) {} }, 300); });
  (function start() { if (document.body) mo.observe(document.body, { childList: true, subtree: true }); else setTimeout(start, 100); })();

  const css = document.createElement('style');
  css.textContent = `#jrPop{position:fixed;inset:0;z-index:9000;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.35)}
#jrPop .jrBox{width:min(460px,94vw);margin:0 0 10vh;padding:14px 16px;border-radius:14px;background:var(--panel,#fff);color:var(--ink,#111);border:1px solid var(--line,#999);box-shadow:0 8px 30px rgba(0,0,0,.3)}
#jrPop p{font-size:13.5px;margin:6px 0 10px}.jrRow{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:6px 0}.jrRow select{max-width:60%;min-height:36px}
.jrBtns{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.jrBtns button{min-height:40px;padding:6px 14px}`;
  (document.head || document.documentElement).appendChild(css);

  W.gocJourney = { pickRoles, trip, saw, CAMP };
})();
