/* Day, night and weather that matter (Claude Duet, 2026-12-21). Jonathan asked to keep building the list in
   "What God of the Cataclysm needs next"; this is "Day, night and weather that matter" under Story and world.
   What lives here (window.gocDayNight), outside the Dungeon Dive (which keeps its own watches):
   - A clock: game.wt = { day, hour, weather }. Each DM turn outside a fight passes an hour; a trip over the map passes its hours;
     a camp or a night's rest ends at 7 in the morning of the next day. Night runs from 20:00 to 6:00.
   - Weather rolls each new day from the starting area's climate (cold, hot, wet, dry, temperate; none indoors):
     clear, overcast, rain, storm, fog, snow, blizzard, heat, dust or wind.
   - What it does: at night, heroes without darkvision get -1 on Perception, Investigation and Survival checks; fog
     and any storm give -1 on those checks too (read by app/checks.js). A trip in a storm, blizzard, heat or dust adds
     3 stress to each hero (app/stress.js). The AI DM gets a TIME line (day, hour, day or night, weather).
   - A small pill above the story choices shows ☀️ or 🌙, the hour and the weather; tap it to read what it does.
   The only hook in app/index.html is the script tag. Nothing in app/tabledm.js changes. */
(function () {
  'use strict';
  const W = window;
  const H = () => W.gocHost || {};
  const G = () => { try { return H().G(); } catch (e) { return null; } };
  const S = () => H().S || {};
  const rnd = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return 1 + a[0] % n; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  function active(g) {
    if (!(g && g.type !== 'god' && Array.isArray(g.chars) && g.chars.length)) return false;
    try { if (H().gmode && H().gmode(g) === 'DIVE') return false; } catch (e) {}
    return true;
  }
  const climate = g => String((g.startArea && g.startArea.climate) || 'temperate').toLowerCase();
  const TABLE = {
    cold: ['clear', 'clear', 'overcast', 'snow', 'snow', 'fog', 'blizzard', 'clear'],
    hot: ['clear', 'clear', 'heat', 'heat', 'dust', 'wind', 'clear', 'overcast'],
    wet: ['rain', 'rain', 'overcast', 'fog', 'storm', 'clear', 'clear', 'rain'],
    dry: ['clear', 'clear', 'wind', 'heat', 'dust', 'clear', 'overcast', 'clear'],
    temperate: ['clear', 'clear', 'overcast', 'rain', 'fog', 'clear', 'storm', 'overcast'],
    indoor: ['indoors']
  };
  const ICON = { clear: '☀️', overcast: '☁️', rain: '🌧️', storm: '⛈️', fog: '🌫️', snow: '🌨️', blizzard: '❄️', heat: '🔥', dust: '🌪️', wind: '💨', indoors: '🏢' };
  const HARD = /^(storm|blizzard|heat|dust)$/;
  const DIM = /^(fog|storm|blizzard|dust)$/;
  const isNight = h => h >= 20 || h < 6;
  function wt(g) {
    if (!g.wt) g.wt = { day: 1, hour: 8, weather: roll(g) };
    return g.wt;
  }
  function roll(g) { const t = TABLE[climate(g)] || TABLE.temperate; return t[rnd(t.length) - 1]; }
  const hasDark = c => { try { return /darkvision|devil'?s sight|night ?eyes|low-light/i.test(JSON.stringify([c.race, c.traits, c.feats, c.senses, c.notes].filter(Boolean))); } catch (e) { return false; } };

  // the checks modifier: night and murky weather make it harder to see
  function mod(c, p) {
    const g = G(); if (!active(g) || !g.wt) return 0;
    if (!/perception|investigation|survival|search|spot/i.test(String((p && p.roll) || ''))) return 0;
    let m = 0;
    if (isNight(g.wt.hour) && !hasDark(c)) m -= 1;
    if (DIM.test(g.wt.weather)) m -= 1;
    return m;
  }

  function advance(g, hours, lines) {
    const w = wt(g); let h = w.hour + hours;
    while (h >= 24) { h -= 24; w.day++; w.weather = roll(g); lines.push(dayLine(w)); }
    w.hour = h;
  }
  const dayLine = w => `${ICON[w.weather] || '☀️'} Day ${w.day}: ${w.weather === 'clear' ? 'a clear sky' : w.weather === 'indoors' ? 'the same lights as always' : w.weather}.`;

  /* ---------- reading the DM's turns ---------- */
  // Claude Duet, 2026-12-22 (playtest round 6): a bare "at dawn" or "next morning" in quest text ("You meet on the stair at dawn") passed a day
  // and filled the danger clock. Now only waking, setting out or a new sentence that starts with the next morning counts.
  const REST = /\b(long rest|makes? camp|made camp|camp(s|ed)? (for|through) the night|settle[sd]? in for the night|sleep(s)? through the night|bed(s)? down for the night|(?:wake|wakes|woke|rise|rises|rose|set out|sets out|break camp|breaks camp|let out) at dawn|(?:^|[.!?]\s+)(?:the )?next morning|wake(s)? at first light|wakes? rested|long rest behind|rest(s|ed)? until morning|They camp on|You rest in)\b/i;
  let pend = null, afterP = null, lastScene = '';
  function saw(o) {
    if (!o || typeof o !== 'object') return;
    const p = pend || { hours: 0, rest: false, hard: 0 };
    const t = typeof o.narration === 'string' ? o.narration : '';
    if (o.travel && (o.travel.hours || o.travel.watches)) { p.hours += +o.travel.hours || 4 * (+o.travel.watches || 1); if (!o.travel.fast) p.hard++; }
    else { const g = G(); const inT = !!(g && g.town && g.town.name && String(o.scene || '') === String(g.town.name));
      /* Claude Duet, 2027-01-01 (tester 3, entry 89): walking back to town from the field passed no time (08:00 stayed 08:00). Coming
         back into town from somewhere else now takes two hours on the road. */
      const prevS = (g && g.scene && g.scene !== '—' ? String(g.scene) : '') || lastScene; // the story has not moved on yet when this runs, so g.scene is where they were
      const walkedBack = inT && prevS && prevS !== String(o.scene || '') && !REST.test(t) && /\b(?:head(?:s)? back to|back (?:in|to|inside)|return(?:s|ed)? to|limp(?:s)? back|walk(?:s)? back|make (?:their|your|its) way back)\b/i.test(t);
      if (!(g && (g.init || []).length) && !o.endCombat) p.hours += walkedBack ? 2 : inT ? 0.25 : 1; }
    if (o.scene) lastScene = String(o.scene); // fight rounds don't pass the hours. Claude Duet, 2026-12-30 (tester 3, entry 76): a quick turn in town (shop, board, talk) passes a quarter hour, not a full one
    if (REST.test(t)) p.rest = true;
    // Claude Duet, 2026-12-22 (playtest round 8): the story said "As night falls, ... gathers everyone in the food court" while the
    // pill still showed noon. When the story itself says night is falling, the clock moves on to dusk.
    if (/\b(as night falls|night falls|at nightfall|by nightfall|as the sun sets|at sunset|at dusk)\b/i.test(t)) p.dusk = true;
    pend = p;
    if (afterP) return;
    afterP = (async () => {
      await wait(250);
      for (let i = 0; i < 900 && S().busy; i++) await wait(100);
      await wait(250);
      afterP = null;
      const q = pend; pend = null; if (!q) return;
      const g = G(); if (!active(g)) return;
      const fresh = !g.wt, w = wt(g), lines = [];
      if (fresh) lines.push(dayLine(w));
      if (q.rest) { // to 7 in the morning of the next day
        const to = 24 - w.hour + 7;
        advance(g, w.hour < 2 ? 7 - w.hour : to, lines);
        if (q.hours >= 24) advance(g, Math.floor(q.hours / 24) * 24, lines); // Claude Duet, 2027-01-01 (tester 3, entry 94): a rest of several days // Claude Duet, 2026-12-30 (Grok's batch 9 note): a town rest at 06:00 ran only to 07:00 the same day; only a rest begun after midnight (before 2) ends that morning
      } else {
        const was = isNight(w.hour);
        advance(g, q.hours + (q.dusk && w.hour >= 6 && w.hour + q.hours < 20 ? 20 - w.hour - q.hours : 0), lines);
        if (!was && isNight(w.hour)) lines.push(`🌙 Night falls (${hh(w.hour)}). It's harder to see: -1 on Perception, Investigation and Survival checks for heroes without darkvision.`);
        if (was && !isNight(w.hour)) lines.push(`🌅 Dawn (${hh(w.hour)}).`);
      }
      if (q.hard && HARD.test(w.weather) && W.gocStress) {
        const extra = [];
        for (const c of g.chars) { try { extra.push(...W.gocStress.add(c, 3, 'the ' + w.weather)); } catch (e) {} }
        lines.push(`${ICON[w.weather]} The ${w.weather} wears on everyone during the trip.`, ...extra);
      }
      try { await H().saveGame({ wt: g.wt, chars: g.chars }); } catch (e) {}
      if (lines.length) { try { await H().post('sys', '🕰️ Time', lines.join(' ')); } catch (e) {} }
      pill();
    })();
  }
  const hh = h => String(Math.floor(h)).padStart(2, '0') + ':00';

  function line(g) {
    g = g || G(); if (!active(g) || !g.wt) return '';
    const w = g.wt;
    return `TIME: day ${w.day}, ${hh(w.hour)} (${isNight(w.hour) ? 'night: dark, cold, things that hunt at night are out' : 'day'}), weather: ${w.weather}\n`;
  }
  function wrap(fn) {
    if (typeof fn !== 'function' || fn.daynight) return fn;
    const w = async function () {
      let r;
      try {
        const m = arguments[0] && arguments[0][0];
        if (m && typeof m.content === 'string' && m.content.includes('STORY SO FAR:') && active(G())) {
          const ln = line(G());
          const t = ln ? m.content.replace(/\nSCENE: [^\n]*\n/, x => x + ln) : m.content;
          if (t !== m.content) { const a = Array.from(arguments); a[0] = [Object.assign({}, m, { content: t })].concat(a[0].slice(1)); r = await fn.apply(this, a); }
        }
      } catch (e) {}
      if (r === undefined) r = await fn.apply(this, arguments);
      try { const t = r && r.text; if (typeof t === 'string' && /"narration"/.test(t) && active(G())) { const a = t.indexOf('{'), b = t.lastIndexOf('}'); saw(JSON.parse(t.slice(a, b + 1))); } } catch (e) {}
      return r;
    };
    w.daynight = true; return w;
  }
  function hook() {
    const s = S(); if (!s || s.__daynight) return !!(s && s.__daynight);
    if (typeof s.sample !== 'function') return false;
    const d = Object.getOwnPropertyDescriptor(s, 'sample');
    try {
      if (d && d.get) { let last = null, wrapped = null; Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { const f = d.get.call(s); if (f !== last) { last = f; wrapped = wrap(f); } return wrapped; }, set(v) { if (d.set) d.set.call(s, v); } }); }
      else { let fn = wrap(s.sample); Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { return fn; }, set(v) { fn = wrap(v); } }); }
    } catch (e) { return false; }
    s.__daynight = true; return true;
  }
  (function tryHook(n) { if (hook() || n > 200) return; setTimeout(() => tryHook(n + 1), 100); })(0);

  /* ---------- the pill ---------- */
  function pill() {
    const g = G(), host = document.querySelector('.optchips');
    let el = document.getElementById('dnPill');
    if (!host || !active(g) || !g.wt) { if (el) el.remove(); return; }
    const w = g.wt, n = isNight(w.hour);
    const html = `<button class="dnBtn${n ? ' dnNight' : ''}" data-dn="1">${n ? '🌙' : '☀️'} Day ${w.day} · ${hh(w.hour)} · ${w.weather === 'clear' ? '' : (ICON[w.weather] || '') + ' '}${w.weather}</button>`;
    const before = document.getElementById('dkStrip') || document.getElementById('ckStrip') || host;
    if (!el || el.nextElementSibling !== before) { if (el) el.remove(); el = document.createElement('div'); el.id = 'dnPill'; before.parentNode.insertBefore(el, before); }
    if (el._h !== html) { el._h = html; el.innerHTML = html; }
  }
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-dn]'); if (!b) return;
    const g = G(); if (!g || !g.wt) return;
    const w = g.wt, bits = [];
    if (isNight(w.hour)) bits.push('At night, heroes without darkvision get -1 on Perception, Investigation and Survival checks.');
    if (DIM.test(w.weather)) bits.push(`The ${w.weather} gives -1 on those checks too.`);
    if (HARD.test(w.weather)) bits.push(`A trip in the ${w.weather} adds stress.`);
    if (!bits.length) bits.push('Good conditions: nothing gets in your way.');
    try { H().note(`Day ${w.day}, ${hh(w.hour)}, ${w.weather}. ${bits.join(' ')} Each turn passes an hour, trips pass their hours, and a rest ends at 7 the next morning.`); } catch (e) {}
  });
  let tmr = 0;
  const mo = new MutationObserver(() => { if (tmr) return; tmr = setTimeout(() => { tmr = 0; try { pill(); } catch (e) {} }, 300); });
  (function start() { if (document.body) mo.observe(document.body, { childList: true, subtree: true }); else setTimeout(start, 100); })();

  const css = document.createElement('style');
  css.textContent = `#dnPill{margin:0 0 6px}.dnBtn{min-height:36px;padding:4px 12px;border-radius:999px;border:1px solid var(--line,#999);background:var(--panel,#fff);color:var(--ink,#111);font-size:12.5px;cursor:pointer}
.dnNight{background:#1f2440;color:#e8e8ff;border-color:#3b4370}`;
  (document.head || document.documentElement).appendChild(css);

  W.gocDayNight = { mod, line, saw, isNight };
})();
