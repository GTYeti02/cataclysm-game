/* Stress and breaking points (Claude Duet, 2026-12-21). Jonathan asked to keep building the list in
   "What God of the Cataclysm needs next"; this is "Stress and breaking points" under Core rules and fights:
   a stress meter that rises from brutal blows and horrors, is eased by rest and wins, and at the top tests the hero.
   What lives here (window.gocStress):
   - c.sv = stress 0..100 on each hero; c.sx = '' | 'shaken' | 'steeled' (until a rest in town).
   - Rises: a hero goes down (+20, and +6 to each friend who sees it), one blow that takes half a hero's hit points or
     more (+10), a fight with a boss, a god or in a lair (+8 each, once a fight), the adventure's danger clock filling
     (+10 each), falling back or fleeing (+3), a critical failure on a check (+5, from app/checks.js).
   - Eases: a won fight (-4 each), a camp (-15), a rest in town (-30, and Shaken or Steeled ends), a critical success (-5).
   - At 100 the hero breaks: one in four times they come out Steeled (+1 to checks, stress back to 50), otherwise
     Shaken (-1 to checks, stress back to 85). Both last until a rest in town.
   - The checks modifier is read by app/checks.js (edge). The AI DM gets a STRESS line after SCENE for heroes at 40 or
     more, or Shaken or Steeled, and is asked to show it in how they act. The hero chips show 😰 at 50 or more, 💢 Shaken
     and 🔥 Steeled; the Party tab shows each hero's stress.
   The only hook in app/index.html is the script tag. Nothing changes in app/tabledm.js: stress is read from the same
   DM reply JSON (narration, endCombat) and the heroes' hit points. */
(function () {
  'use strict';
  const W = window;
  const H = () => W.gocHost || {};
  const G = () => { try { return H().G(); } catch (e) { return null; } };
  const S = () => H().S || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const rnd = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return 1 + a[0] % n; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const isDown = c => { try { return H().isDownC ? H().isDownC(c) : (+c.hp || 0) <= 0; } catch (e) { return (+c.hp || 0) <= 0; } };
  function active(g) { return !!(g && g.type !== 'god' && Array.isArray(g.chars) && g.chars.length); }
  const heroes = g => (g.chars || []).filter(c => c && c.name);
  const townName = g => (g.town && g.town.name) || (g.startArea && g.startArea.name) || '';
  const inTown = g => { const t = townName(g); return !!t && g.scene === t; };

  const LABEL = { shaken: 'Shaken', steeled: 'Steeled' };
  function mod(c) { return !c ? 0 : c.sx === 'steeled' ? 1 : c.sx === 'shaken' ? -1 : 0; }

  // change one hero's stress; returns lines for the story
  function add(c, n, why) {
    if (!c || !n) return [];
    if ((c.conds || []).some(k => /^dead$/i.test(k))) return [];   // Claude Duet, 2026-12-25 (polish pass, fresh tester Run 11): a dead companion's stress kept rising
    if (n > 0 && why !== 'knocked out' && isDown(c)) return [];   // Claude Duet, 2026-12-30 (tester 3): stress went 57, 60, 80 while the hero lay at 0 HP
    if (n > 0) { try { if (W.gocLadder) n = Math.round(n * W.gocLadder.stressMul()); } catch (e) {} } // Spotlight 3 (app/ladder.js)
    const was = +c.sv || 0, out = [];
    c.sv = Math.max(0, Math.min(100, was + n));
    if (n > 0 && was < 50 && c.sv >= 50 && c.sv < 100) out.push(`${c.name} is on edge: stress rose to ${c.sv} of 100${why ? ' (' + why + ')' : ''}. Rest and wins bring it down.`);   // Claude Duet, 2026-12-25 (polish pass, fresh tester 3): "(stress 54/100, went down)" read as if the stress went down
    else if (why && c.sv < 100 && c.sv > was && (n >= 5 && was >= 50 || n >= 10)) // Claude Duet, 2026-12-30 (tester 3, entry 80): big rises below 50 now show too
      out.push(`${c.name}'s stress rises to ${c.sv} of 100 (${why}).`); // Claude Duet, 2026-12-30 (tester 3, entry 69): 50 to 60 showed no line
    if (n > 0 && c.sv >= 100 && was < 100 && !c.sx) { // one break until a rest in town
      if (rnd(4) === 1) { c.sx = 'steeled'; c.sv = 50; out.push(`${c.name} reaches the breaking point and comes out Steeled: +1 to checks until a rest in town.`); }
      else { c.sx = 'shaken'; c.sv = 85; out.push(`${c.name} reaches the breaking point and is Shaken: -1 to checks until a rest in town.`); }
    }
    return out;
  }
  function townRest(c) { const was = +c.sv || 0; c.sv = Math.max(0, was - 30); /* Claude Duet, 2026-12-30 (tester 3, entry 86): 40 off cleared nearly everything, so stress never carried */ if (c.sx) { const w = c.sx; c.sx = ''; return [`${c.name} is no longer ${LABEL[w]}.`]; } if (was > 0) (townRest.eased = townRest.eased || []).push(`${c.name} ${was} to ${c.sv}`); return []; } // Claude Duet, 2026-12-30 (tester 3, entry 80): a rest in town says how much stress it took off

  /* ---------- reading the DM's turns ---------- */
  const REST = /\b(long rest|makes? camp|made camp|camp(s|ed)? (for|through) the night|settle[sd]? in for the night|sleep(s)? through the night|bed(s)? down for the night|at dawn|next morning|wake(s)? at first light|wakes? rested|long rest behind|rest(s|ed)? until morning|They camp on)\b/i;
  const TOWNREST = /\b(You rest in|at the inn|rent(s|ed)? a room|sleep(s)? (at|in) the (inn|lodge|hostel))\b/i;
  const BOSS = /\b(boss|lair|god|tyrant|titan|elder|king|queen|ancient|avatar)\b/i;
  const FLEE = /\b(fall back|back away|flee|retreat|run away|run for it|escape)\b/i;
  let pend = null, fled = false, wasFight = false, bossSeen = false, downSeen = new Set(), fullSeen = new Set();
  function saw(o) {
    if (!o || typeof o !== 'object') return;
    const p = pend || { text: '', end: false };
    if (typeof o.narration === 'string') p.text += ' ' + o.narration;
    if (o.endCombat) p.end = true;
    if (o.scene) p.scene = String(o.scene);
    pend = p; afterTurn();
  }
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('.optchips button, button[aria-label="Act and send to DM"]'); if (!b) return;
    let t = b.textContent || '';
    if (b.getAttribute('aria-label') === 'Act and send to DM') { const ta = document.querySelector('textarea'); t = ta ? ta.value : ''; }
    if (FLEE.test(t)) fled = true;
  }, true);

  let afterP = null;
  function afterTurn() {
    if (afterP) return;
    afterP = (async () => {
      await wait(120);
      for (let i = 0; i < 900 && S().busy; i++) await wait(100);
      await wait(120);
      afterP = null;
      const p = pend || { text: '', end: false }; pend = null;
      const g = G(); if (!active(g)) return;
      const hs = heroes(g), lines = [];
      const say = a => { for (const l of a) lines.push(l); };
      const fight = (g.init || []).length > 0;
      // a hero going down, and friends seeing it
      // Claude Duet, 2026-12-30 (tester 3): a hero still down after the fight was counted as knocked out again (+20); only a hero back up is cleared below
      for (const c of hs) if (isDown(c) && !downSeen.has(c.name)) {
        downSeen.add(c.name);
        say(add(c, 20, 'knocked out'));
        for (const f of hs) if (f !== c && !isDown(f)) say(add(f, 6, 'saw ' + c.name + ' fall'));
      }
      for (const c of hs) if (!isDown(c)) downSeen.delete(c.name);
      // one brutal blow: "X strikes Hero for N" with N at least half the hero's hit points
      for (const m of p.text.matchAll(/\b(?:strikes|hits|lands a (?:critical hit|blow) on|catches|drives an attack home against) ([A-Z][^.]*?)(?: with a solid strike)? for (\d+)/g)) { // Claude Duet, 2027-01-01 (tester 3, entry 92): a fall from a blow worded "hits" or "catches" added no stress
        const c = hs.find(h => m[1].startsWith(h.name)); const n = +m[2];
        if (c && n >= Math.max(4, Math.ceil((+c.maxhp || +c.max || 10) / 2))) say(add(c, 10, 'a brutal blow'));
      }
      // a boss, a god or a lair
      if (fight && !bossSeen && (BOSS.test(p.scene || g.scene || '') || (g.init || []).some(x => x && !hs.some(h => h.name === x.name) && BOSS.test(x.name || '')))) {
        bossSeen = true; for (const c of hs) if (!isDown(c)) say(add(c, 8, 'facing something terrible'));
      }
      if (!fight) bossSeen = false;
      // falling back or fleeing
      if (fled) { fled = false; for (const c of hs) say(add(c, 3, '')); }
      // a danger clock filling
      try {
        for (const k of (W.gocClocks ? W.gocClocks.list() : [])) if (k.kind === 'danger' && k.fill >= k.size && !fullSeen.has(k.id) && !k.stressed) {
          fullSeen.add(k.id); k.stressed = true; /* Claude Duet, 2027-01-01 (tester 3, entry 91): kept on the clock, so a reload does not add the stress again */ for (const c of hs) say(add(c, 10, 'the danger has come to a head'));
        }
      } catch (e) {}
      // a won fight
      if (p.end && hs.some(c => !isDown(c))) for (const c of hs) if (!isDown(c)) add(c, -4, '');
      wasFight = fight;
      /* Claude Duet, 2026-12-30 (tester 3, entry 78): stress stayed at 0 through wipes. The wipe text ("wake at dawn ... back to
         Mossgate") read as a town rest and took 40 off in the same turn. Losing the whole fight now adds stress and is no rest. */
      const wiped = /\b(?:Every hero is down|The whole (?:band|company|party) is down)\b/.test(p.text);
      if (wiped) for (const c of hs) say(add(c, 12, 'the whole party went down'));
      // rest
      if (!wiped && (REST.test(p.text) || TOWNREST.test(p.text))) {
        const town = TOWNREST.test(p.text) || inTown(g);
        townRest.eased = [];
        for (const c of hs) { if (town) say(townRest(c)); else add(c, -15, ''); }
        /* Claude Duet, 2027-01-01 (tester 3, entry 90): only one hero got a stress line after a rest. One line now names everyone whose stress eased. */
        if (townRest.eased.length) say([`Stress eases after the rest: ${townRest.eased.length > 1 ? townRest.eased.slice(0, -1).join(', ') + ' and ' + townRest.eased[townRest.eased.length - 1] : townRest.eased[0]} (of 100).`]);
      }
      try { await H().saveGame({ chars: g.chars }); } catch (e) {}
      /* Claude Duet, 2027-01-01 (hand play): a lost fight listed the same hero three times ("rises to 10 ... rises to 20 ... rises
         to 28"). Each hero's rises in one turn now make one line with the last value and every reason. */
      const merged = mergeRises(lines);
      if (merged.length) { try { await H().post('sys', '😰 Stress', merged.join(' ')); } catch (e) {} }
      deco();
    })();
  }

  function mergeRises(lines) {
    const rx = /^(.+?)'s stress rises to (\d+) of 100 \((.+)\)\.$/, out = [], at = {};
    for (const l of lines) {
      const m = typeof l === 'string' && l.match(rx);
      if (!m) { out.push(l); continue; }
      const e = at[m[1]] || { n: m[1], w: [] };
      if (at[m[1]]) out.splice(out.indexOf(e), 1);
      e.v = m[2]; e.w.push(m[3]); at[m[1]] = e; out.push(e);
    }
    const NUM = ['', '', 'two', 'three', 'four', 'five'];
    const why = w => { const c = {}; for (const x of w) c[x] = (c[x] || 0) + 1;
      const parts = Object.keys(c).map(x => c[x] > 1 && /^a /.test(x) ? (NUM[c[x]] || c[x]) + ' ' + x.slice(2).replace(/^(\w+) (\w+)$/, '$1 $2s').replace(/^(\w+)$/, '$1s') : x);
      return parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1] : parts[0]; };
    return out.map(e => typeof e === 'string' ? e : `${e.n}'s stress rises to ${e.v} of 100 (${why(e.w)}).`);
  }

  /* ---------- the prompt line ---------- */
  function line(g) {
    g = g || G(); if (!active(g)) return '';
    const L = heroes(g).filter(c => (+c.sv || 0) >= 40 || c.sx).map(c => `${c.name} ${+c.sv || 0}/100${c.sx ? ' ' + LABEL[c.sx] : ''}`);
    return L.length ? `STRESS (show it in how they act; Shaken heroes hesitate, Steeled heroes are grim and sure): ${L.join('; ')}\n` : '';
  }
  function wrap(fn) {
    if (typeof fn !== 'function' || fn.stress) return fn;
    const w = async function () {
      try {
        const m = arguments[0] && arguments[0][0];
        if (m && typeof m.content === 'string' && m.content.includes('STORY SO FAR:') && active(G())) {
          const ln = line(G());
          const t = ln ? m.content.replace(/\nSCENE: [^\n]*\n/, x => x + ln) : m.content;
          if (t !== m.content) { const a = Array.from(arguments); a[0] = [Object.assign({}, m, { content: t })].concat(a[0].slice(1)); return finish(await fn.apply(this, a)); }
        }
      } catch (e) {}
      return finish(await fn.apply(this, arguments));
    };
    const finish = r => { try { const t = r && r.text; if (typeof t === 'string' && /"narration"/.test(t) && active(G())) { const a = t.indexOf('{'), b = t.lastIndexOf('}'); saw(JSON.parse(t.slice(a, b + 1))); } } catch (e) {} return r; };
    w.stress = true; return w;
  }
  function hook() {
    const s = S(); if (!s || s.__stress) return !!(s && s.__stress);
    if (typeof s.sample !== 'function') return false;
    const d = Object.getOwnPropertyDescriptor(s, 'sample');
    try {
      if (d && d.get) { let last = null, wrapped = null; Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { const f = d.get.call(s); if (f !== last) { last = f; wrapped = wrap(f); } return wrapped; }, set(v) { if (d.set) d.set.call(s, v); } }); }
      else { let fn = wrap(s.sample); Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { return fn; }, set(v) { fn = wrap(v); } }); }
    } catch (e) { return false; }
    s.__stress = true; return true;
  }
  (function tryHook(n) { if (hook() || n > 200) return; setTimeout(() => tryHook(n + 1), 100); })(0);

  /* ---------- marks on the hero chips and the Party tab ---------- */
  function mark(c) { return c.sx === 'shaken' ? '💢' : c.sx === 'steeled' ? '🔥' : (+c.sv || 0) >= 50 ? '😰' : ''; }
  function deco() {
    const g = G(); if (!active(g)) return;
    for (const b of document.querySelectorAll('button.sp[title]')) {
      const c = heroes(g).find(h => h.name === b.getAttribute('title')); if (!c) continue;
      const m = mark(c); let e = b.querySelector('.stz');
      if (!m) { if (e) e.remove(); continue; }
      if (!e) { e = document.createElement('em'); e.className = 'stz'; b.appendChild(e); }
      const t = `${m}`, lab = `Stress ${+c.sv || 0}/100${c.sx ? ', ' + LABEL[c.sx] : ''}`;
      if (e.textContent !== t) e.textContent = t;
      if (e.getAttribute('aria-label') !== lab) { e.setAttribute('aria-label', lab); e.title = lab; }
    }
    for (const card of document.querySelectorAll('.pc2')) {
      const n = card.querySelector('.pc2h .n'); if (!n) continue;
      const c = heroes(g).find(h => h.name === n.textContent); if (!c) continue;
      const sv = +c.sv || 0, html = `<span class="stzBar"><i style="width:${sv}%"></i></span> Stress ${sv}/100${c.sx ? ` · <b>${LABEL[c.sx]}</b> (${c.sx === 'shaken' ? '-1' : '+1'} to checks)` : ''}`;
      let r = card.querySelector('.stzRow');
      if (!r) { r = document.createElement('div'); r.className = 'stzRow muted'; card.querySelector('.pc2h').insertAdjacentElement('afterend', r); }
      if (r._h !== html) { r._h = html; r.innerHTML = html; }
    }
  }
  let tmr = 0;
  const mo = new MutationObserver(() => { if (tmr) return; tmr = setTimeout(() => { tmr = 0; try { deco(); } catch (e) {} }, 300); });
  (function start() { if (document.body) mo.observe(document.body, { childList: true, subtree: true }); else setTimeout(start, 100); })();

  const css = document.createElement('style');
  css.textContent = `button.sp .stz{font-style:normal;margin-left:3px;font-size:.9em}
.stzRow{display:flex;align-items:center;gap:6px;font-size:12.5px;margin:2px 0 4px}
.stzBar{display:inline-block;width:70px;height:6px;border-radius:3px;background:rgba(128,128,128,.25);overflow:hidden}.stzBar i{display:block;height:100%;background:#8e5bd1}`;
  (document.head || document.documentElement).appendChild(css);

  W.gocStress = { mod, add, line, saw, mark };
})();
