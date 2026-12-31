/* Checks with more than pass or fail (Claude Duet, 2026-12-21). Jonathan asked to keep building the list in
   "What God of the Cataclysm needs next"; these are the first two ideas under "Core rules and fights":
   - Success at a cost: a check that misses its DC by 1 or 2 still gets what was tried, plus a cost
     (a few hit points, or time on the adventure's danger clock). The middle result some tabletop games use.
   - Degrees of success: beat the DC by 10 or more for a critical success (the danger clock loses a piece, or
     +2 on that hero's next check); miss it by 10 or more for a critical failure (the danger clock gains a piece).
     Skill and ability checks only: attack rolls, saving throws and death saves stay plain 5e.
   - Push a roll: when your own hero fails a check you rolled with a tap, you may push it once: reroll the d20,
     and the strain costs 1d4 hit points (never below 1). From the "Push a roll" idea (Forbidden Lands).
   Stress (app/stress.js, when loaded): Shaken heroes get -1 and Steeled heroes +1 on checks; a critical failure adds 5
   stress, a critical success takes 5 away.
   What lives here (window.gocChecks); the only hooks are in app/index.html doRoll, marked "Claude Duet, 2026-12-21 (checks)":
   - edge(p, c): +2 a hero banked from a critical success, used on their next check.
   - grade(p, c, nat, tot, isAtk): the result word (' — critical success', ' — success at a cost', ' — critical failure') or ''.
   - push(p, c, o): asks the player, rerolls, plays the dice; returns { nat, tot, ok } or null.
   - after(p, c, ok): pays the cost or gives the edge, posts one ⚖️ line.
   Every roll line still says "success" or "failure" in it, so both DMs read the result as before:
   "success at a cost" and "critical success" count as a success, "critical failure" as a failure.
   The AI DM is told what the new words mean in a CHECKS line after SCENE (added as the prompt passes through S.sample). */
(function () {
  'use strict';
  const W = window;
  const H = () => W.gocHost || {};
  const G = () => { try { return H().G(); } catch (e) { return null; } };
  const S = () => H().S || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const rnd = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return 1 + a[0] % n; };

  // a check the new rules apply to: has a DC, is not an attack, a save, a death save or initiative
  function isCheck(p) {
    const r = String((p && p.roll) || '');
    return !!(p && +p.dc) && !/attack|to hit|strike|sav(e|ing)|death|initiative|concentrat/i.test(r);
  }
  const dangerClock = g => { try { return (W.gocClocks ? W.gocClocks.list() : []).find(c => c.kind === 'danger' && c.fill < c.size) || null; } catch (e) { return null; } };

  // peek(p, c): the same modifier edge() adds, without spending the banked edge (for the odds badge, app/odds.js)
  function peek(p, c) {
    if (!c || !isCheck(p)) return 0;
    const had = c.ckEdge, talk = c.fbTalk; let e = 0;
    try { e = edge(p, c); } finally { c.ckEdge = had; c.fbTalk = talk; }
    return e;
  }
  function edge(p, c) {
    if (!c || !isCheck(p)) return 0;
    let e = 0;
    if (+c.ckEdge > 0) { e = +c.ckEdge; c.ckEdge = 0; }
    try { if (W.gocStress) e += W.gocStress.mod(c); } catch (x) {} // Shaken -1, Steeled +1 (app/stress.js)
    try { if (W.gocDiveKit) e += W.gocDiveKit.mod(c); } catch (x) {} // in the dark -2, hungry -1 (app/divekit.js)
    try { if (W.gocDayNight) e += W.gocDayNight.mod(c, p); } catch (x) {} // night and fog make seeing harder (app/daynight.js)
    try { if (W.gocLegacy) e += W.gocLegacy.mod(c, p); } catch (x) {} // scars, age and the run's mentor (app/legacy.js)
    try { if (W.gocFlashback) e += W.gocFlashback.mod(c, p); } catch (x) {} // a flashback contact's talk bonus (app/flashback.js)
    try { if (W.gocLadder) e += W.gocLadder.checkMod(); } catch (x) {} // Spotlight 8: the crowd turns (app/ladder.js)
    return e;
  }

  function grade(p, c, nat, tot, isAtk) {
    if (isAtk || !isCheck(p)) return '';
    const dc = +p.dc;
    if (tot >= dc + 10) return ' — critical success';
    if (tot >= dc) return '';
    if (tot <= dc - 10) return ' — critical failure';
    if (tot >= dc - 2) return ' — success at a cost';
    return '';
  }

  /* ---------- push a roll ---------- */
  function ask(c, p, tot) {
    return new Promise(done => {
      const el = document.createElement('div');
      el.id = 'ckPush'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Push the roll?');
      const hp = +c.hp || 0;
      el.innerHTML = `<div class="ckBox"><b>${esc(c.name)} fails (${tot} vs DC ${+p.dc}).</b>
<p>Push it? Roll the d20 again, once. The strain costs 1d4 hit points (never below 1; ${esc(c.name)} has ${hp}).</p>
<div class="ckRow"><button class="pri" data-ckp="1">💪 Push it</button><button data-ckp="0">Accept it</button></div></div>`;
      const end = v => { try { el.remove(); } catch (e) {} done(v); };
      el.addEventListener('click', ev => { const b = ev.target.closest('[data-ckp]'); if (b) end(b.dataset.ckp === '1'); else if (ev.target === el) end(false); });
      document.body.appendChild(el);
      try { el.querySelector('[data-ckp="1"]').focus(); } catch (e) {}
    });
  }
  async function push(p, c, o) {
    const s = S();
    if (!c || !o || !o.show || o.show === 'auto' || o.isAtk || !isCheck(p)) return null;
    if (!/failure/.test(o.ok || '') || c.ctrl !== s.uid || (+c.hp || 0) <= 1) return null;
    try { if (W.gocAuto && W.gocAuto.running()) return null; } catch (e) {}
    try { if (W.gocLadder && W.gocLadder.has(5)) return null; } catch (e) {} // Spotlight 5: no second takes (app/ladder.js)
    if (!(await ask(c, p, o.tot))) return null;
    const cost = Math.min(rnd(4), Math.max(0, (+c.hp || 0) - 1));
    c.hp = (+c.hp || 0) - cost;
    const nat = rnd(20), tot = nat + (+o.m || 0);
    let ok = tot >= +p.dc ? ' — success' : ' — failure';
    ok = grade(p, c, nat, tot, false) || ok;
    try { await H().saveGame({ chars: G().chars }); } catch (e) {}
    try { await H().post('sys', '💪 Push', `${c.name} pushes the roll and pays ${cost} hit point${cost === 1 ? '' : 's'} for it.`); } catch (e) {}
    const w = ok.replace(/^ — /, '');
    if (W.gocDice && W.gocDice.speed() !== 'skip') {
      try { await W.gocDice.roll({ who: c.name, what: p.roll + ' (pushed)', dice: [nat], keep: nat, total: tot, showNums: true, speed: W.gocDice.speed(), word: WORD[w] || '' }); } catch (e) {}
    }
    return { nat, tot, ok };
  }
  const WORD = { success: 'Success!', failure: 'Failure', 'success at a cost': 'Success, at a cost', 'critical success': 'Great success!', 'critical failure': 'Bad failure' };

  /* ---------- the cost or the edge, after the roll line ---------- */
  async function after(p, c, ok) {
    const w = String(ok || '').replace(/^ — /, '');
    if (!c || !/at a cost|critical/.test(w)) return;
    const g = G(), dk = dangerClock(g);
    let line = '';
    if (w === 'success at a cost') {
      const hurt = !dk || rnd(2) === 1;
      if (hurt && (+c.hp || 0) > 1) {
        const n = Math.min(rnd(3), (+c.hp || 0) - 1);
        c.hp -= n;
        line = `${c.name} gets it done, but it costs ${n} hit point${n === 1 ? '' : 's'}.`;
        try { await H().saveGame({ chars: g.chars }); } catch (e) {}
      } else if (dk) {
        const l = W.gocClocks.tick(dk.id, 1, 'a check that took too long');
        line = `${c.name} gets it done, but it takes time: ${dk.name} is ${dk.fill}/${dk.size}.` + (l ? ' ' + l : '');
      } else line = `${c.name} gets it done, but only just. Something will come of it.`;
    } else if (w === 'critical success') {
      if (dk && dk.fill > 0) { W.gocClocks.tick(dk.id, -1, ''); line = `${c.name} does it so well it saves time: ${dk.name} drops to ${dk.fill}/${dk.size}.`; }
      else { c.ckEdge = 2; line = `${c.name} does it brilliantly and gets +2 on their next check.`; try { await H().saveGame({ chars: g.chars }); } catch (e) {} }
    } else if (w === 'critical failure') {
      if (dk) { const l = W.gocClocks.tick(dk.id, 1, 'a bad failure'); line = `${c.name} makes it worse: ${dk.name} is ${dk.fill}/${dk.size}.` + (l ? ' ' + l : ''); }
      else line = `${c.name} makes it worse, and it shows.`;
    }
    // stress (app/stress.js): a bad failure adds 5, a great success eases 5
    try { if (W.gocStress && /^critical/.test(w)) { const sl = W.gocStress.add(c, w === 'critical failure' ? 5 : -5, w === 'critical failure' ? 'a bad failure' : ''); if (sl.length) line += ' ' + sl.join(' '); await H().saveGame({ chars: g.chars }); } } catch (e) {}
    if (dk) { try { await H().saveGame({ clocks: g.clocks }); } catch (e) {} }
    if (line) { try { await H().post('sys', '⚖️ Check', line); } catch (e) {} }
  }

  /* ---------- tell the AI DM what the words mean ---------- */
  const RULE = 'CHECKS: a roll marked "success at a cost" gets what was tried, and the page already took a small cost; add one small complication in the story. "critical success" gets an extra edge or detail. "critical failure" makes the situation a little worse, not a disaster.\n';
  function wrap(fn) {
    if (typeof fn !== 'function' || fn.checks) return fn;
    const w = async function () {
      try {
        const m = arguments[0] && arguments[0][0];
        if (m && typeof m.content === 'string' && m.content.includes('STORY SO FAR:') && !m.content.includes('CHECKS: a roll')) {
          const t = m.content.replace(/\nSCENE: [^\n]*\n/, x => x + RULE);
          if (t !== m.content) { const a = Array.from(arguments); a[0] = [Object.assign({}, m, { content: t })].concat(a[0].slice(1)); return fn.apply(this, a); }
        }
      } catch (e) {}
      return fn.apply(this, arguments);
    };
    w.checks = true; return w;
  }
  function hook() {
    const s = S(); if (!s || s.__checks) return !!(s && s.__checks);
    if (typeof s.sample !== 'function') return false;
    const d = Object.getOwnPropertyDescriptor(s, 'sample');
    try {
      if (d && d.get) { let last = null, wrapped = null; Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { const f = d.get.call(s); if (f !== last) { last = f; wrapped = wrap(f); } return wrapped; }, set(v) { if (d.set) d.set.call(s, v); } }); }
      else { let fn = wrap(s.sample); Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { return fn; }, set(v) { fn = wrap(v); } }); }
    } catch (e) { return false; }
    s.__checks = true; return true;
  }
  (function tryHook(n) { if (hook() || n > 200) return; setTimeout(() => tryHook(n + 1), 100); })(0);

  const css = document.createElement('style');
  css.textContent = `#ckPush{position:fixed;inset:0;z-index:9000;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.35);animation:ckIn .25s ease-out}
#ckPush .ckBox{width:min(440px,94vw);margin:0 0 14vh;padding:14px 16px;border-radius:14px;background:var(--panel,#fff);color:var(--ink,#111);border:1px solid var(--line,#999);box-shadow:0 8px 30px rgba(0,0,0,.3)}
#ckPush p{margin:6px 0 10px;font-size:14px}#ckPush .ckRow{display:flex;gap:8px;flex-wrap:wrap}#ckPush button{min-height:40px;padding:6px 14px}
@keyframes ckIn{from{opacity:0}to{opacity:1}}@media (prefers-reduced-motion: reduce){#ckPush{animation:none}}`;
  (document.head || document.documentElement).appendChild(css);

  W.gocChecks = { peek, isCheck, edge, grade, push, after, WORD, RULE };
})();
