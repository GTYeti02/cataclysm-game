/* Danger clocks (Claude Duet, 2026-12-21). Jonathan asked to keep building the list in "What God of the Cataclysm needs next";
   item 9 there: clocks for threats, the pie timers some tabletop games use to show trouble growing (a circle cut into 4, 6
   or 8 pieces; each setback fills a piece; when it is full, the trouble happens).

   What lives here (window.gocClocks):
   - g.clocks = [{ id, name, size, fill, kind: 'danger' | 'wanted' | 'dm', why: [last reasons], full: day it filled or -1 }].
   - Danger clock for the adventure the party set out on (g.startArea.adv), size 6, made when the party first leaves town.
     It fills by one when a day passes (the party camps or wakes at dawn), when the party falls back or flees, and when a
     hero goes down in a fight (once a fight). When it fills, the story says the threat has come to a head.
   - Wanted clock for the town, size 6: crimes in town fill it (theft, cons and threats 1; assault, vandalism, arson and
     sabotage 2; killing and slaving 3), and each new day empties one piece. When it fills, the watch knows your faces.
   - Any DM can run its own clocks: a DM reply may carry "clock": {"name", "size": 4|6|8, "tick": n, "done": bool}.
     The AI DM is told about this field and gets a CLOCKS line with every clock and whether it is full, so it makes the
     full ones happen. The Table DM gets the same CLOCKS line in its prompt (Grok can act on it).
   - A strip of small pies sits above the story choices; tap one to read what fills it.
   The only hook in app/index.html is the script tag: the CLOCKS line (after SCENE) and the "clock" field are added to the DM
   prompt as it passes through S.sample. */
(function () {
  'use strict';
  const W = window;
  const H = () => W.gocHost || {};
  const G = () => { try { return H().G(); } catch (e) { return null; } };
  const S = () => H().S || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  const isDown = c => { try { return H().isDownC ? H().isDownC(c) : (+c.hp || 0) <= 0; } catch (e) { return (+c.hp || 0) <= 0; } };

  function active(g) { return !!(g && g.type !== 'god' && Array.isArray(g.chars) && g.chars.length); }
  const list = g => (Array.isArray(g.clocks) ? g.clocks : (g.clocks = []));
  const day = g => (g && +g.ckDay) || 0;
  /* Claude Duet, 2026-12-25 (polish pass, fresh tester): in a Dungeon Dive the clock kept the first floor's name ("Floor 1: The Mall
     at Midnight 5/6") down to Floor 9. Each floor now gets its own clock, named for the floor the party is on. */
  const diveFloor = g => (g && g.dive && +g.dive.floor) || 0;
  const advName = g => diveFloor(g) > 1 ? 'Floor ' + diveFloor(g) : String((g.startArea && g.startArea.adv) || '').replace(/\s*\(levels?[^)]*\)\s*$/i, '').replace(/^Free play.*$/i, '').trim();
  const townName = g => (g.town && g.town.name) || (g.startArea && g.startArea.name) || '';
  const inTown = g => { const t = townName(g); return !!t && g.scene === t; };

  function get(g, id) { return list(g).find(c => c.id === id) || null; }
  function make(g, id, name, size, kind) {
    let c = get(g, id);
    if (!c) { c = { id, name, size, fill: 0, kind, why: [], full: -1 }; list(g).push(c); }
    return c;
  }
  // returns a line for the story when something worth saying happened
  function tick(g, c, n, why, quiet) { // quiet: the caller writes its own line (checks, journey), so no "grows" line
    if (!c || !n) return '';
    const was = c.fill; c.fill = Math.max(0, Math.min(c.size, c.fill + n));
    if (c.fill === was) return '';
    if (n > 0 && why) { c.why.unshift(why); c.why = c.why.slice(0, 4); }
    if (c.fill >= c.size && was < c.size) {
      c.full = day(g);
      if (c.kind === 'danger') return `⏳ The danger in ${c.name} comes to a head: you took too long. Word comes of raids along the way, and the threat there grows bolder. Everyone feels it.`; // Claude Duet, 2026-12-30 (tester 3, entry 80): say what struck; app/stress.js adds the stress (+10)
      if (c.kind === 'wanted') return `⏳ ${c.name}'s watch knows your faces now. Expect guards to stop you on sight.`;
      return `⏳ ${c.name}: the clock is full.`;
    }
    if (n > 0 && c.fill === c.size - 1) return `⏳ ${c.name} is one step from full (${c.fill}/${c.size})${why ? ': ' + why : ''}.`;
    /* Claude Duet, 2027-01-01 (tester 3, entry 92): the Trouble clock went 1 to 2 with no line saying why. A danger clock now says
       each step and the reason. */
    if (n > 0 && c.kind === 'danger' && why && !quiet) return `⏳ Trouble at ${c.name} grows (${c.fill}/${c.size}): ${why}.`;
    if (n > 0 && c.kind === 'wanted' && why && !quiet) return `⏳ ${c.name}'s watch is warier of you (${c.fill}/${c.size}): ${why}.`;
    return '';
  }

  /* ---------- reading the DM's turns ---------- */
  // Claude Duet, 2026-12-22 (playtest round 6): a bare "at dawn" or "next morning" in quest text ("You meet on the stair at dawn") passed a day
  // and filled the danger clock. Now only waking, setting out or a new sentence that starts with the next morning counts.
  const REST = /\b(long rest|makes? camp|made camp|camp(s|ed)? (for|through) the night|settle[sd]? in for the night|sleep(s)? through the night|bed(s)? down for the night|(?:wake|wakes|woke|rise|rises|rose|set out|sets out|break camp|breaks camp|let out) at dawn|(?:^|[.!?]\s+)(?:the )?next morning|wake(s)? at first light|wakes? rested|long rest behind|rest(s|ed)? until morning|They camp on|You rest in|the night passes|until morning|wakes? with full hit points|wakes? fully healed)\b/i; // Claude Duet, 2027-01-01 (tester 3, entry 93): "You rest in X. The night passes..." moved the day with no Trouble step
  const CRIME = { steal: 1, con: 1, threat: 1, slander: 1, assault: 2, vandal: 2, arson: 2, sabotage: 2, betray: 2, kill: 3, slaver: 3 };
  let pend = null, fled = false, downSeen = new Set(), wasFight = false, fightTurns = 0;
  function saw(o) {
    if (!o || typeof o !== 'object') return;
    const p = pend || { rest: false, deeds: [], clocks: [], wasInTown: (() => { try { const g0 = G(); return !!(g0 && inTown(g0)); } catch (e) { return false; } })() };
    if (typeof o.narration === 'string' && REST.test(o.narration)) p.rest = true;
    if (o.deed && o.deed.kind && CRIME[o.deed.kind] && !/\bgot away with it\b/i.test(String(o.summary || ''))) p.deeds.push(o.deed.kind);   // Claude Duet, 2026-12-26 (fresh tester 4, Grok's note): a theft nobody saw no longer fills the watch clock
    if (o.clock && o.clock.name) p.clocks.push(o.clock);
    if (o.travel && +o.travel.hours >= 24) p.extraDays = (p.extraDays | 0) + Math.floor(+o.travel.hours / 24); // Claude Duet, 2027-01-01: a rest of several days
    if (o.xp && o.xp.total) p.won = true; // Claude Duet, 2026-12-22 (playtest round 6): see the fall-back tick below
    pend = p; afterTurn();
  }
  const SPEC = /"achievement":null or \{[^}]*\},/;
  const CLOCKSPEC = '"clock":null or {"name":short name of a threat or race against time,"size":4|6|8,"tick":pieces to fill now (1 for a setback),"done":true once it is resolved} (a clock shows trouble growing; when one is FULL in CLOCKS, make it happen),';
  function wrap(fn) {
    if (typeof fn !== 'function' || fn.clocks) return fn;
    const w = async function () {
      try { // add the CLOCKS line and the "clock" field to a DM prompt (AI or Table DM), without touching index.html
        const m = arguments[0] && arguments[0][0];
        if (m && typeof m.content === 'string' && m.content.includes('STORY SO FAR:') && active(G())) {
          let t = m.content;
          const ln = line(G()); if (ln) t = t.replace(/\nSCENE: [^\n]*\n/, x => x + ln);
          t = t.replace(SPEC, x => x + CLOCKSPEC);
          if (t !== m.content) { const a = Array.from(arguments); a[0] = [Object.assign({}, m, { content: t })].concat(a[0].slice(1)); return finish(await fn.apply(this, a)); }
        }
      } catch (e) {}
      return finish(await fn.apply(this, arguments));
    };
    const finish = r => {
      try { const t = r && r.text; if (typeof t === 'string' && /"narration"/.test(t) && active(G())) { const a = t.indexOf('{'), b = t.lastIndexOf('}'); saw(JSON.parse(t.slice(a, b + 1))); } } catch (e) {}
      return r;
    };
    w.clocks = true; return w;
  }
  function hook() {
    const s = S(); if (!s || s.__clocks) return !!(s && s.__clocks);
    if (typeof s.sample !== 'function') return false;
    const d = Object.getOwnPropertyDescriptor(s, 'sample');
    try {
      if (d && d.get) { let last = null, wrapped = null; Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { const f = d.get.call(s); if (f !== last) { last = f; wrapped = wrap(f); } return wrapped; }, set(v) { if (d.set) d.set.call(s, v); } }); }
      else { let fn = wrap(s.sample); Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { return fn; }, set(v) { fn = wrap(v); } }); }
    } catch (e) { return false; }
    s.__clocks = true; return true;
  }
  // the player falling back or fleeing (a story choice or typed words)
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('.optchips button, button[aria-label="Act and send to DM"]'); if (!b) return;
    let t = b.textContent || '';
    if (b.getAttribute('aria-label') === 'Act and send to DM') { const ta = document.querySelector('textarea'); t = ta ? ta.value : ''; }
    /* Claude Duet, 2026-12-22 (playtest round 7): "Back away" from a check ("You leave it alone for now") filled the danger
       clock as if the party had fled a fight. Backing away counts only in a fight; fleeing and retreating count anywhere. */
    const g0 = G(), inFight = !!(g0 && (g0.init || []).length);
    if (/\b(flee|retreat|run away|run for it|escape)\b/i.test(t) || (inFight && /\b(fall back|back away)\b/i.test(t))) fled = true;
  }, true);

  let afterP = null;
  function afterTurn() {
    if (afterP) return;
    afterP = (async () => {
      await wait(80);
      for (let i = 0; i < 900 && S().busy; i++) await wait(100);
      await wait(80);
      afterP = null;
      const p = pend || { rest: false, deeds: [], clocks: [] }; pend = null;
      const g = G(); if (!active(g)) return;
      const lines = []; let changed = false;
      const say = l => { if (l) lines.push(l); changed = true; };
      const adv = advName(g);
      /* Claude Duet, 2026-12-25 (polish pass, fresh tester Run 11): on Floor 5 the floor's watches read 5/9 and the danger clock 1/6. In a Dungeon Dive the watches are the floor's clock, so there is no second one. */
      if (diveFloor(g) > 0 || /^Floor \d+:/.test(adv)) { const n0 = list(g).length; g.clocks = list(g).filter(c => c.kind !== 'danger'); if (g.clocks.length !== n0) { changed = true; strip(); } }
      /* Claude Duet, 2026-12-25 (polish, Grok's and the fresh tester's runs): a finished adventure kept its danger clock, which
         filled again and "struck" after the job was done. Once the quest log shows it done, its clock goes and isn't made again. */
      const advDone = !!adv && (Array.isArray(g.quests) ? g.quests : []).some(q => q && (q.state === 'done' || q.state === 'failed') && slug(String(q.title || '').replace(/\s*\(levels?[^)]*\)\s*$/i, '')) === slug(adv));
      if (advDone && get(g, 'adv:' + slug(adv))) { g.clocks = list(g).filter(c => c.id !== 'adv:' + slug(adv)); changed = true; }
      if (adv && !advDone && !(g.ckStruck || []).includes('adv:' + slug(adv)) && !(diveFloor(g) > 0 || /^Floor \d+:/.test(adv)) && !inTown(g) && !get(g, 'adv:' + slug(adv))) { make(g, 'adv:' + slug(adv), adv, 6, 'danger'); changed = true; }
      const dc = list(g).find(c => c.kind === 'danger' && c.fill < c.size);
      if (p.rest) {
        const nd = 1 + Math.min(6, p.extraDays | 0);
        g.ckDay = day(g) + nd; changed = true;
        if (dc) say(tick(g, dc, nd, nd > 1 ? nd + ' days went by' : 'a day went by'));
        /* Claude Duet, 2027-01-01 (tester 3, entry 95): the watch clock lost a piece each night, and one at 0 went with no word. */
        for (const c of list(g)) if (c.kind === 'wanted' && c.fill > 0 && c.fill < c.size) {
          c.fill = Math.max(0, c.fill - nd); changed = true;
          say(c.fill > 0 ? `⏳ ${c.name}'s watch cools off a little (${c.fill}/${c.size}): ${nd > 1 ? nd + ' quiet days' : 'a quiet night'}.` : `⏳ ${c.name}'s watch has stopped looking for you. That clock is cleared.`);
        }
        g.clocks = list(g).filter(c => !(c.kind === 'wanted' && c.fill <= 0));
      }
      /* Claude Duet, 2026-12-22 (playtest round 6): "Fall back" filled a piece even when the companions killed the last foe that
         same round, so a won fight counted as a retreat. A turn that ends the fight with XP is a win, not a retreat. */
      /* Claude Duet, 2027-01-01 (tester 3, entry 90): backing off before any blow was struck filled the clock, so a clock could fill
         with no fighting. Falling back counts once a round has been fought. */
      if (fled) { fled = false; if (dc && !p.won && fightTurns > 1) say(tick(g, dc, 1, 'you fell back')); }
      const f = (g.init || []).length > 0;
      if (!f && wasFight) downSeen = new Set();
      fightTurns = f ? fightTurns + 1 : 0;
      wasFight = f;
      if (f && dc) { const down = g.chars.filter(c => isDown(c) && !downSeen.has(c.name)); if (down.length && !downSeen.size) say(tick(g, dc, 1, down[0].name + ' went down')); down.forEach(c => downSeen.add(c.name)); }
      if (p.deeds.length) {
        const t = townName(g);
        /* Claude Duet, 2027-01-01 (tester 3, entry 93): a fight lost out on the road dragged the party back to town, and that turn's deed
           counted as a crime in town (the watch clock jumped 1 to 4 with no line). Only a deed done while already in town counts. */
        if (t && inTown(g) && p.wasInTown) { const wc = make(g, 'wanted:' + slug(t), t, 6, 'wanted'); for (const k of p.deeds) say(tick(g, wc, CRIME[k], 'a crime in town')); }
      }
      for (const x of p.clocks) {
        const size = [4, 6, 8].includes(+x.size) ? +x.size : 6, id = 'dm:' + slug(x.name);
        if (x.done) { const c = get(g, id); if (c) { g.clocks = list(g).filter(y => y !== c); changed = true; } continue; }
        const c = make(g, id, String(x.name).slice(0, 40), size, 'dm'); changed = true;
        if (+x.tick) say(tick(g, c, +x.tick, 'the DM'));
      }
      // a full clock stays on view for a day, then goes
      /* Claude Duet, 2027-01-01 (tester 3, entry 90): a full clock stayed 6/6 after more turns and a night's rest. It now goes on the
         next turn after it fills, with a line, and a struck adventure clock is not made again at 0/6. */
      const keep = list(g).filter(c => {
        if (!(c.fill >= c.size && c.full >= 0)) return true;
        if (c.kind !== 'danger') return !(day(g) > c.full + 1);
        if (!c.seenFull) { c.seenFull = true; changed = true; return true; }
        if (c.kind === 'danger') { g.ckStruck = Array.from(new Set((g.ckStruck || []).concat([c.id]))); }
        return false;
      });
      if (keep.length !== list(g).length) {
        /* Claude Duet, 2026-12-30 (tester 3, entry 86): a full clock vanished after a rest with no word. Now it says why it went. */
        for (const c of list(g)) if (!keep.includes(c)) say(c.kind === 'wanted' ? `⏳ A day on, ${c.name}'s watch has other worries and stops looking for your faces.` : c.kind === 'danger' ? `⏳ The trouble at ${c.name} has struck. That clock is cleared, and the job there goes on without it.` : `⏳ ${c.name} has run its course.`);
        g.clocks = keep; changed = true;
      }
      if (changed) { try { await H().saveGame({ clocks: g.clocks, ckDay: g.ckDay || 0, ckStruck: g.ckStruck || [] }); } catch (e) {} }
      if (lines.length) { try { await H().post('sys', '⏳ Clocks', lines.join('\n')); } catch (e) {} }
      strip();
    })();
  }

  /* ---------- the prompt line ---------- */
  function line(g) {
    g = g || G(); if (!active(g) || !list(g).length) return '';
    const L = list(g).map(c => `${c.name} ${c.kind === 'wanted' ? '(town watch)' : c.kind === 'danger' ? '(adventure danger)' : ''} ${c.fill}/${c.size}${c.fill >= c.size ? ' FULL: make this happen now' : ''}`.replace(/\s+/g, ' '));
    return `CLOCKS: ${L.join('; ')}\n`;
  }

  /* ---------- the strip ---------- */
  function pie(c) {
    const r = 9, cx = 11, cy = 11, n = c.size, segs = [];
    for (let i = 0; i < n; i++) {
      const a0 = -Math.PI / 2 + (i / n) * 2 * Math.PI, a1 = -Math.PI / 2 + ((i + 1) / n) * 2 * Math.PI;
      const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0), x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
      segs.push(`<path d="M${cx},${cy} L${x0.toFixed(2)},${y0.toFixed(2)} A${r},${r} 0 0 1 ${x1.toFixed(2)},${y1.toFixed(2)} Z" class="${i < c.fill ? 'ckOn' : 'ckOff'}"/>`);
    }
    return `<svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">${segs.join('')}</svg>`;
  }
  function strip() {
    const g = G(), host = document.querySelector('.optchips');
    let el = document.getElementById('ckStrip');
    if (!host || !active(g) || !list(g).length) { if (el) el.remove(); return; }
    /* Claude Duet, 2026-12-25 (new-player polish, fresh tester): "Floor 1 ... 0/6 stayed at 0 after winning both fights. Not sure what fills it": the danger pie says Trouble, so it reads as setbacks, not progress */
    const html = list(g).map(c => `<button class="ckPie${c.fill >= c.size ? ' ckFull' : ''}" data-ck="${esc(c.id)}" aria-label="${c.kind === 'danger' ? 'Trouble clock, fills on setbacks: ' : ''}${esc(c.name)}: ${c.fill} of ${c.size}">${pie(c)}<span>${c.kind === 'danger' ? 'Trouble · ' : ''}${esc(c.kind === 'wanted' ? c.name + ' watch' : c.name)} ${c.fill}/${c.size}</span></button>`).join('');
    if (!el || el.nextElementSibling !== host) { if (el) el.remove(); el = document.createElement('div'); el.id = 'ckStrip'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Clocks'); host.parentNode.insertBefore(el, host); }
    // Compare with what we last wrote: the browser rewrites SVG markup, so innerHTML never matches the source string.
    if (el._ckHtml !== html) { el._ckHtml = html; el.innerHTML = html; }
  }
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-ck]'); if (!b) return;
    const g = G(), c = g && get(g, b.dataset.ck); if (!c) return;
    const what = c.kind === 'danger' ? 'Fills when a day passes, when you fall back or flee, and when a hero goes down. When it is full, the threat strikes.'
      : c.kind === 'wanted' ? 'Crimes in town fill it; each new day empties one piece. When it is full, the watch knows your faces.'
        : 'The Dungeon Master runs this one.';
    try { H().note(`${c.name}: ${c.fill}/${c.size}. ${what}${c.why.length ? ' Last: ' + c.why.slice(0, 2).join(', ') + '.' : ''}`); } catch (e) {}
  });
  let tmr = 0;
  const mo = new MutationObserver(() => { if (tmr) return; tmr = setTimeout(() => { tmr = 0; try { strip(); } catch (e) {} }, 300); });
  function start() { if (document.body) mo.observe(document.body, { childList: true, subtree: true }); else setTimeout(start, 100); }
  start();
  (function tryHook(n) { if (hook() || n > 200) return; setTimeout(() => tryHook(n + 1), 100); })(0);

  const css = document.createElement('style');
  css.textContent = `#ckStrip{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 6px}
.ckPie{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:4px 10px 4px 6px;border-radius:999px;border:1px solid var(--line,#999);background:var(--panel,#fff);color:var(--ink,#111);font-size:12.5px;cursor:pointer}
.ckPie .ckOn{fill:#d1495b}.ckPie .ckOff{fill:rgba(128,128,128,.28)}.ckPie path{stroke:var(--panel,#fff);stroke-width:1}
.ckFull{border-color:#d1495b;font-weight:700;animation:ckPulse 1.8s ease-in-out 2}
@keyframes ckPulse{0%,100%{box-shadow:0 0 0 0 rgba(209,73,91,0)}50%{box-shadow:0 0 0 4px rgba(209,73,91,.45)}}
@media (prefers-reduced-motion: reduce){.ckFull{animation:none}}`;
  document.head.appendChild(css);

  W.gocClocks = { line, saw, list: () => list(G() || {}), tick: (id, n, why) => { const g = G(); const c = g && get(g, id); const l = c ? tick(g, c, n, why, true) : ''; strip(); return l; }, make: (id, name, size, kind) => make(G(), id, name, size || 6, kind || 'dm') };
})();
