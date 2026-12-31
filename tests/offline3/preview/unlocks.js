/* Unlock variety, not power (Claude Duet, 2026-12-22, from the "What God of the Cataclysm needs next" doc, Jonathan:
   "Keep working on these and adding them in").
   Player progress (the profile totals from every run) unlocks starting blueprints: at the start of a new Single Player
   or Party game, heroes already know the recipe for one magic item or secret mix, picked at random from what is
   unlocked, so each run opens with a different crafting plan. The hero still needs the materials and the roll, so it is
   variety rather than power. Recipes come from the books' Item Recipes (Magic Items) and Hidden Recipes tables.
     Tier 1 (craft 5 items over all runs): the main hero starts with one Uncommon blueprint.
     Tier 2 (win 25 fights): every hero starts with one.
     Tier 3 (reach Dive floor 5 or hero level 5): secret mixes (Hidden Recipes) join the pool.
     Tier 4 (start 10 runs): Rare blueprints join the pool.
   The highest tier reached is also kept in localStorage 'goc-unlocks', so it survives a profile reset on this device.
   A game keeps what it gave as g.unlk = { tier, got: {hero: recipe} }; games made before this update are skipped.
   Nothing here touches app/tabledm.js. */
(function () {
  'use strict';
  const W = window;
  const H = () => W.gocHost || {};
  const G = () => { try { return H().G(); } catch (e) { return null; } };
  const S = () => H().S || {};
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const SINCE = Date.parse('2026-12-22T00:00:00Z');
  const KEY = 'goc-unlocks';

  const TIERS = [
    { n: 1, what: 'the main hero starts each run knowing one magic item recipe', need: 'craft 5 items', ok: T => (T.crafted || 0) >= 5 },
    { n: 2, what: 'every hero starts with a recipe of their own', need: 'win 25 fights', ok: T => (T.fights || 0) >= 25 },
    { n: 3, what: 'secret mixes can turn up as starting recipes', need: 'reach Dive floor 5 or hero level 5', ok: T => Math.max(+(T.floorW && T.floorW.T) || 0, +(T.floorW && T.floorW.P) || 0) >= 5 || (T.lv || 0) >= 5 },
    { n: 4, what: 'rare magic item recipes join the starting pool', need: 'start 10 runs', ok: T => (T.runs || 0) >= 10 }
  ];

  function totals() { try { return (W.gocProfile && W.gocProfile.totals && W.gocProfile.totals()) || {}; } catch (e) { return {}; } }
  function saved() { try { return +localStorage.getItem(KEY) || 0; } catch (e) { return 0; } }
  /* tiers unlock in order: a later tier counts only once the ones before it are reached */
  function tier(T) {
    T = T || totals(); let t = 0;
    for (const x of TIERS) { if (x.ok(T)) t = x.n; else break; }
    t = Math.max(t, saved());
    try { if (t > saved()) localStorage.setItem(KEY, String(t)); } catch (e) {}
    return t;
  }
  function next(t) { return TIERS.find(x => x.n === t + 1) || null; }

  function hash(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let a = hash(seed) || 1; return () => { a ^= a << 13; a ^= a >>> 17; a ^= a << 5; return (a >>> 0) / 4294967296; }; }

  async function pool(g, t) {
    const B = W.gocBench, T_ = B && B._t; if (!T_ || !T_.allRecipes) return [];
    let all = []; try { all = await T_.allRecipes(g); } catch (e) { return []; }
    return all.filter(r => {
      if (!r || !r.name || !B.needsLearn(r)) return false;
      if (r.kind === 'hidden') return t >= 3;
      const cat = String(r.cat || '');
      if (/uncommon/i.test(cat)) return true;
      if (/\brare\b/i.test(cat) && !/very/i.test(cat)) return t >= 4;
      return false;
    });
  }

  function isNew(g) {
    if (!g || g.type === 'god' || !(g.chars || []).length) return false;
    if ((+g.created || 0) < SINCE) return false;
    const L = S().log || []; return L.filter(e => e && e.k === 'dm').length <= 2;
  }

  async function give(g) {
    const t = tier(), lines = [];
    g.unlk = { tier: t, got: {} };
    const heroes = (g.chars || []).filter(c => c && !c.dead);
    if (t >= 1) {
      const P = await pool(g, t), r = rng(g.id || g.title || 'run'), used = {};
      const who = t >= 2 ? heroes : heroes.filter(c => c.hero).slice(0, 1).concat(heroes.some(c => c.hero) ? [] : heroes.slice(0, 1));
      for (const c of who) {
        /* Claude Duet, 2026-12-25 (polish, fresh tester): a level 1 hero got a Rare blueprint needing 10 Greater beast cores.
           A starting blueprint now fits the hero's crafting grid, and Rare ones wait until the hero is level 5. */
        const all = P.filter(x => !used[x.name] && !(W.gocBench.knows && W.gocBench.knows(c, x)));
        let gn = 9; try { gn = W.gocBench.gridOf(W.gocBench.skill(c).lv).n; } catch (e) {}
        const near = all.filter(x => (+x.units || 0) <= gn && ((+c.level || 1) >= 5 || !(/\brare\b/i.test(String(x.cat || '')) && !/very|uncommon/i.test(String(x.cat || '')))));
        const left = near.length ? near : all.filter(x => (+x.units || 0) <= gn);
        if (!left.length) break;
        const pick = left[Math.floor(r() * left.length)]; used[pick.name] = 1;
        try { const k = W.gocBench.skill(c); if (!k.known.includes(pick.name)) k.known.push(pick.name); } catch (e) { continue; }
        g.unlk.got[c.name] = pick.name;
        lines.push(`${c.name} knows the recipe for ${pick.name} (${(pick.mats || []).map(m => m.qty + ' ' + m.name).join(', ')}).`);
      }
    }
    const nx = next(t);
    if (lines.length) lines.unshift('📜 Starting blueprints for this run, from your unlocks:');
    if (nx) lines.push(`Next unlock (${nx.need}): ${nx.what}.`);
    else if (t) lines.push('Every unlock is open. Each run still picks different recipes.');
    try { await H().saveGame({ chars: g.chars, unlk: g.unlk }); } catch (e) {}
    if (lines.length) { try { await H().post('sys', '🔓 Unlocks', lines.join(' ')); } catch (e) {} }
  }

  let busy = null;
  function after() {
    if (busy) return;
    busy = (async () => {
      await wait(200);
      for (let i = 0; i < 900 && S().busy; i++) await wait(100);
      const g = G();
      try {
        if (g && !g.unlk) { if (isNew(g)) await give(g); else if (g.type !== 'god' && (+g.created || 0) < SINCE) g.unlk = { skip: 1 }; }
      } catch (e) {}
      busy = null;
    })();
  }

  function wrap(fn) {
    if (typeof fn !== 'function' || fn.unlocks) return fn;
    const w = async function () {
      const r = await fn.apply(this, arguments);
      try { if (r && typeof r.text === 'string' && /"narration"/.test(r.text)) after(); } catch (e) {}
      return r;
    };
    w.unlocks = true; return w;
  }
  function hook() {
    const s = S(); if (!s || s.__unlocks) return !!(s && s.__unlocks);
    if (typeof s.sample !== 'function') return false;
    const d = Object.getOwnPropertyDescriptor(s, 'sample');
    try {
      if (d && d.get) { let last = null, wrapped = null; Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { const f = d.get.call(s); if (f !== last) { last = f; wrapped = wrap(f); } return wrapped; }, set(v) { if (d.set) d.set.call(s, v); } }); }
      else { let fn = wrap(s.sample); Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { return fn; }, set(v) { fn = wrap(v); } }); }
    } catch (e) { return false; }
    s.__unlocks = true; return true;
  }
  (function tryHook(n) { if (hook() || n > 200) return; setTimeout(() => tryHook(n + 1), 100); })(0);

  /* for the profile or anything else that wants to list them */
  function list() { const t = tier(); return TIERS.map(x => ({ n: x.n, what: x.what, need: x.need, open: x.n <= t })); }
  W.gocUnlocks = { tier, list, TIERS, _t: { pool, give, isNew } };
})();
