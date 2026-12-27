/* Light and supplies in the Dungeon Dive (Claude Duet, 2026-12-21). Jonathan asked to keep building the list in
   "What God of the Cataclysm needs next"; this is "Running out of light and supplies in the Dive" under Core rules:
   torches that burn down and food that runs out, so the floors' watches (the Dive timer) mean something.
   What lives here (window.gocDiveKit), Dungeon Dive games only:
   - Light: each watch that passes burns one torch from the party (a lantern, flashlight, headlamp, spirit lamp or
     light stone lasts the whole Dive and burns nothing). With no light the party is in the dark: -2 on checks
     (read by app/checks.js) and the AI DM is told. A torch in anyone's pack (found, bought or crafted) is lit at once.
   - Food: each new floor every hero eats one day of rations (any ration item, buns or jerky that counts as rations).
     A hero with nothing to eat is Hungry: -1 on checks and +8 stress (app/stress.js) until they eat on a later floor.
   - Every party gets a starter kit the first time (3 torches and 3 days of rations a hero), once a game.
   - Packs count: a torch or a ration inside an Explorer's or Dungeoneer's pack is unpacked when it is used.
   - A small strip above the story choices shows 🔥 torches and 🍖 rations; tap it to read the rules.
   Torches and rations are craftable in both ages (Torch ×10, Rations (1 day) in the crafting books), which keeps
   Jonathan's rule that everything but god drops can be made.
   The only hook in app/index.html is the script tag. Nothing in app/tabledm.js changes: the Dive's floor and watches
   left come from game.dive, which the page already keeps. */
(function () {
  'use strict';
  const W = window;
  const H = () => W.gocHost || {};
  const G = () => { try { return H().G(); } catch (e) { return null; } };
  const S = () => H().S || {};
  const wait = ms => new Promise(r => setTimeout(r, ms));

  const LASTING = /\b(lantern|flashlight|head ?lamp|spirit lamp|light ?stone|glow ?lamp|everburning)\b/i;
  const TORCH = /\btorch(es)?\b/i;
  // Claude Duet, 2026-12-27 (fresh tester 1: Rice cakes ×5, "One day of food", and the party sat Hungry with 0 rations): more of the books' foods count, and so does anything whose note says it is rations or a day of food
  const FOOD = /\b(rations?|day'?s rations|trail food|spirit buns|glow jerky|crackers|mres?|meal packs?|rice cakes?|rice balls?|dumplings?|steamed buns?|jerky|hardtack|dried (meat|fish|fruit)|travel(l)?ers?'? (bread|food)|canned food|tinned food|food cans?)\b/i;
  const FOODNOTE = /\b(rations?|one day of food|a day'?s food|day of food)\b/i;
  const NOTFOOD = /\b(bag|box|case|pack)\b/i;

  function isDive(g) {
    try { return !!(g && g.dive && Array.isArray(g.chars) && (H().gmode ? H().gmode(g) === 'DIVE' : /dive/i.test(String(g.mode || '')))); } catch (e) { return false; }
  }
  const items = c => { try { return H().gItems(c) || []; } catch (e) { return []; } };
  const parse = t => { try { return H().invParse(t); } catch (e) { return { name: String(t), q: 1 }; } };
  const unpacked = c => { try { return H().packUnpack(items(c)); } catch (e) { return items(c); } };
  function count(g, re, no) {
    let n = 0;
    for (const c of g.chars || []) for (const t of unpacked(c)) { const p = parse(t); if ((re.test(p.name) || (re === FOOD && FOODNOTE.test(p.note || p.stats || ''))) && !(no && no.test(p.name))) n += +p.q || 1; }
    return n;
  }
  const hasLasting = g => (g.chars || []).some(c => items(c).some(t => LASTING.test(parse(t).name)));

  // take one matching item from a hero, opening a pack if that's where it is
  function takeOne(c, re, no) {
    const L = items(c);
    let t = L.find(x => { const p = parse(x); return (re.test(p.name) || (re === FOOD && FOODNOTE.test(p.note || p.stats || ''))) && !(no && no.test(p.name)); });
    if (!t) {
      const pk = L.find(x => { try { const inside = H().packOf(x); return inside && inside.some(y => re.test(parse(y).name)); } catch (e) { return false; } });
      if (!pk) return false;
      try {
        const inside = H().packOf(pk), rest = L.filter(x => x !== pk);
        c.inv = H().invNorm(rest.concat(inside).join('; '));
      } catch (e) { return false; }
      t = items(c).find(x => re.test(parse(x).name));
      if (!t) return false;
    }
    try { return H().invTake1(c, t); } catch (e) { return false; }
  }
  function takeFrom(g, re, no, prefer) {
    const order = prefer ? [prefer].concat((g.chars || []).filter(c => c !== prefer)) : (g.chars || []);
    for (const c of order) if (takeOne(c, re, no)) return c;
    return null;
  }

  function mod(c) {
    const g = G(); if (!isDive(g) || !g.dkit) return 0;
    let m = 0;
    if (g.dkit.dark) m -= 2;
    if (c && (g.dkit.hungry || []).includes(c.name)) m -= 1;
    return m;
  }

  /* ---------- after each DM turn ---------- */
  let afterP = null;
  function afterTurn() {
    if (afterP) return;
    afterP = (async () => {
      await wait(150);
      for (let i = 0; i < 900 && S().busy; i++) await wait(100);
      await wait(150);
      afterP = null;
      const g = G(); if (!isDive(g)) return;
      const lines = []; let changed = false;
      if (!g.dkit) { g.dkit = { floor: +g.dive.floor || 1, left: +g.dive.left, dark: false, hungry: [] }; changed = true; }
      if (!g.dkit.kit) {
        // the show (or the shrine) hands every new contestant a small kit, once a game, so no party starts in the dark
        g.dkit.kit = true;
        for (const c of g.chars || []) { try { c.inv = H().invAdd(c.inv || '', 'Torch ×3; Rations ×3'); } catch (e) {} }
        lines.push('🎒 Every contestant gets a starter kit for the Dive: 3 torches and 3 days of rations each, on top of what you already carry. Each watch burns a torch and each new floor costs a day of food, so craft more before you run out.')   // Claude Duet, 2026-12-25 (polish pass, fresh tester): the counter showed 18 torches after "3 each", and the Lobby has no shop to buy from;
        if (W.gocLadder && W.gocLadder.has(2)) lean(g);
        changed = true;
      }
      const k = g.dkit;
      const floor = +g.dive.floor || 1, left = +g.dive.left;
      // watches burned on this floor
      let burned = 0;
      if (floor === k.floor && Number.isFinite(left) && Number.isFinite(k.left) && left < k.left) burned = k.left - left;
      if (floor !== k.floor) burned = (W.gocLadder && W.gocLadder.has(6)) ? 2 : 1; // the way down to a new floor takes a torch's worth of light (2 at Spotlight 6, app/ladder.js)
      k.left = left;
      if (burned && !hasLasting(g)) {
        for (let i = 0; i < burned; i++) {
          if (takeFrom(g, TORCH)) { changed = true; continue; }
          if (!k.dark) { k.dark = true; changed = true; lines.push('🔥 The last torch gutters out. The party is in the dark: -2 on checks until you light another.'); }
          break;
        }
        const n = count(g, TORCH);
        if (!k.dark && burned && n <= 2) lines.push(n ? `🔥 Torches burn low: ${n} left.` : '🔥 That was the last torch.');
      }
      if (k.dark && (hasLasting(g) || count(g, TORCH) > 0)) { k.dark = false; changed = true; lines.push('🔥 You light a fresh torch, and the dark pulls back.'); }
      // a new floor: everyone eats
      if (floor !== k.floor) {
        k.floor = floor; changed = true;
        const hungry = [];
        for (const c of g.chars || []) {
          if ((c.conds || []).some(k => /^dead$/i.test(k))) continue;   // Claude Duet, 2026-12-25 (polish pass, fresh tester Run 11): the dead don't eat or go hungry
          if (takeOne(c, FOOD, NOTFOOD) || takeFrom(g, FOOD, NOTFOOD, c)) continue;
          hungry.push(c.name);
        }
        const was = k.hungry || [];
        k.hungry = hungry;
        const fed = was.filter(n => !hungry.includes(n));
        if (fed.length) lines.push(`🍖 ${fed.join(' and ')} eat${fed.length > 1 ? '' : 's'} again and feel better.`);
        if (hungry.length) {
          lines.push(`🍖 Nothing to eat for ${hungry.join(' and ')}: Hungry, -1 on checks until they eat.`);
          try { if (W.gocStress) for (const c of g.chars) if (hungry.includes(c.name)) for (const l of W.gocStress.add(c, 8, 'hunger')) lines.push(l); } catch (e) {}
        } else {
          const r = count(g, FOOD, NOTFOOD), per = (g.chars || []).filter(c => !(c.conds || []).some(k => /^dead$/i.test(k))).length || 1;
          if (r < per * 2) lines.push(`🍖 Everyone eats. Food left: ${r} day${r === 1 ? '' : 's'} of rations for ${per}.`);
        }
      }
      if (changed) {
        try { await H().saveGame({ chars: g.chars, dkit: g.dkit }); } catch (e) {}
      }
      if (lines.length) { try { await H().post('sys', '🎒 Supplies', lines.join(' ')); } catch (e) {} }
      strip();
    })();
  }

  /* ---------- prompt line and turn reading ---------- */
  function line(g) {
    g = g || G(); if (!isDive(g) || !g.dkit) return '';
    const b = [];
    if (g.dkit.dark) b.push('the party has no light and is in the dark (describe it; foes may close unseen)');
    if ((g.dkit.hungry || []).length) b.push('hungry: ' + g.dkit.hungry.join(', '));
    return b.length ? 'SUPPLIES: ' + b.join('; ') + '\n' : '';
  }
  function wrap(fn) {
    if (typeof fn !== 'function' || fn.divekit) return fn;
    const w = async function () {
      let r;
      try {
        const m = arguments[0] && arguments[0][0];
        if (m && typeof m.content === 'string' && m.content.includes('STORY SO FAR:') && isDive(G())) {
          const ln = line(G());
          const t = ln ? m.content.replace(/\nSCENE: [^\n]*\n/, x => x + ln) : m.content;
          if (t !== m.content) { const a = Array.from(arguments); a[0] = [Object.assign({}, m, { content: t })].concat(a[0].slice(1)); r = await fn.apply(this, a); }
        }
      } catch (e) {}
      if (r === undefined) r = await fn.apply(this, arguments);
      try { if (r && typeof r.text === 'string' && /"narration"/.test(r.text) && isDive(G())) afterTurn(); } catch (e) {}
      return r;
    };
    w.divekit = true; return w;
  }
  function hook() {
    const s = S(); if (!s || s.__divekit) return !!(s && s.__divekit);
    if (typeof s.sample !== 'function') return false;
    const d = Object.getOwnPropertyDescriptor(s, 'sample');
    try {
      if (d && d.get) { let last = null, wrapped = null; Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { const f = d.get.call(s); if (f !== last) { last = f; wrapped = wrap(f); } return wrapped; }, set(v) { if (d.set) d.set.call(s, v); } }); }
      else { let fn = wrap(s.sample); Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { return fn; }, set(v) { fn = wrap(v); } }); }
    } catch (e) { return false; }
    s.__divekit = true; return true;
  }
  (function tryHook(n) { if (hook() || n > 200) return; setTimeout(() => tryHook(n + 1), 100); })(0);

  /* ---------- the strip ---------- */
  function strip() {
    const g = G(), host = document.querySelector('.optchips');
    let el = document.getElementById('dkStrip');
    if (!host || !isDive(g)) { if (el) el.remove(); return; }
    const k = g.dkit || {}, lit = hasLasting(g), tn = count(g, TORCH), rn = count(g, FOOD, NOTFOOD);
    const html = `<button class="dkPill${k.dark ? ' dkBad' : ''}" data-dk="light">🔥 ${lit ? 'Lantern' : k.dark ? 'Dark' : 'Torches ' + tn}</button><button class="dkPill${(k.hungry || []).length ? ' dkBad' : ''}" data-dk="food">🍖 Rations ${rn}${(k.hungry || []).length ? ' · Hungry ' + k.hungry.length : ''}</button>`;
    const before = document.getElementById('ckStrip') || host;
    if (!el || el.nextElementSibling !== before) { if (el) el.remove(); el = document.createElement('div'); el.id = 'dkStrip'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Light and food'); before.parentNode.insertBefore(el, before); }
    if (el._h !== html) { el._h = html; el.innerHTML = html; }
  }
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-dk]'); if (!b) return;
    const t = b.dataset.dk === 'light'
      ? 'Light: each watch in the Dive burns one torch. With no light you are in the dark, -2 on checks. A lantern, flashlight, headlamp, spirit lamp or light stone lasts the whole Dive. Torches can be crafted (Torch ×10).'
      : 'Food: each new floor, every hero eats a day of rations. A hero with nothing to eat is Hungry: -1 on checks and more stress, until they eat on a later floor. Rations can be crafted (Rations, 1 day).';
    try { H().note(t); } catch (e) {}
  });
  let tmr = 0;
  const mo = new MutationObserver(() => { if (tmr) return; tmr = setTimeout(() => { tmr = 0; try { strip(); } catch (e) {} }, 300); });
  (function start() { if (document.body) mo.observe(document.body, { childList: true, subtree: true }); else setTimeout(start, 100); })();

  const css = document.createElement('style');
  css.textContent = `#dkStrip{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 6px}
.dkPill{min-height:36px;padding:4px 12px;border-radius:999px;border:1px solid var(--line,#999);background:var(--panel,#fff);color:var(--ink,#111);font-size:12.5px;cursor:pointer}
.dkBad{border-color:#d1495b;font-weight:700}`;
  (document.head || document.documentElement).appendChild(css);

  // Spotlight 2 (app/ladder.js): the lean kit is one torch and one ration less each
  function lean(g) {
    g = g || G(); if (!g || !g.dkit || !g.dkit.kit || g.dkit.lean) return 0;
    let n = 0; g.dkit.lean = true;
    for (const c of g.chars || []) { if (takeOne(c, TORCH)) n++; if (takeOne(c, FOOD, NOTFOOD)) n++; }
    return n;
  }
  function unlean(g) {
    g = g || G(); if (!g || !g.dkit || !g.dkit.lean) return;
    g.dkit.lean = false;
    for (const c of g.chars || []) { try { c.inv = H().invAdd(c.inv || '', 'Torch; Rations'); } catch (e) {} }
  }
  /* Claude Duet, 2026-12-26 (fresh tester 4: 2 h + 3 h + 3 h of crafting in the Dive and the floor still showed 4 of 6 watches, no
     torch burned): crafting in the Dive spends the floor's time. Every 4 hours of work is a watch: it comes off the floor's timer
     and burns a torch. Hours under a watch carry over to the next craft. app/craft.js calls this after each attempt. */
  async function passHours(hours) {
    const g = G(); if (!isDive(g) || !g.dive) return [];
    const k = g.dkit || (g.dkit = { floor: +g.dive.floor || 1, left: +g.dive.left, dark: false, hungry: [] });
    k.craftH = (+k.craftH || 0) + Math.max(0, +hours || 0);
    const n = Math.floor(k.craftH / 4); k.craftH -= 4 * n;
    const lines = [];
    if (n) {
      const before = +g.dive.left || 0;
      g.dive.left = Math.max(0, before - n); k.left = g.dive.left;
      lines.push(`⏳ The work took ${n === 1 ? 'a watch' : n + ' watches'} of the floor's time: ${g.dive.left} of ${g.dive.total || 6} left.`);
      if (!hasLasting(g)) {
        let burned = 0;
        for (let i = 0; i < n; i++) { if (takeFrom(g, TORCH)) { burned++; continue; } if (!k.dark) { k.dark = true; lines.push('🔥 The last torch gutters out. The party is in the dark: -2 on checks until you light another.'); } break; }
        const left = count(g, TORCH);
        if (burned) lines.push(`🔥 ${burned === 1 ? 'A torch' : burned + ' torches'} burned down while you worked: ${left} left.`);
      }
    }
    try { await H().saveGame({ chars: g.chars, dkit: g.dkit, dive: g.dive }); } catch (e) {}
    try { strip(); } catch (e) {}
    return lines;
  }
  // a hero who eats food from the pack (the item's Use one) is fed until the next floor
  async function eat(c) {
    const g = G(); if (!isDive(g) || !g.dkit || !c) return false;
    const was = (g.dkit.hungry || []).includes(c.name); if (!was) return false;
    g.dkit.hungry = g.dkit.hungry.filter(n => n !== c.name);
    try { await H().saveGame({ dkit: g.dkit }); } catch (e) {}
    try { strip(); } catch (e) {}
    return true;
  }
  W.gocDiveKit = { mod, line, count: re => count(G() || {}, re), afterTurn, lean, unlean, passHours, eat };
})();
