/* The Spotlight ladder for the Dungeon Dive (Claude Duet, 2026-12-22). Jonathan asked to keep building the list in
   "What God of the Cataclysm needs next"; this is "A difficulty ladder for Dungeon Dive": each clear unlocks a harder
   rule, so a player who has won the Dive has a reason to go again.
   What lives here (window.gocLadder):
   - Spotlight levels 0 to 8. Winning the Dive (the floor 9 boss down) at level L unlocks level L + 1. The highest unlocked
     level is kept on this device (localStorage 'goc-ladder') and in the player profile (P.ladder, app/profile.js).
   - A Dive picks its level on floor 1 with the 🔦 Spotlight chip (game.spot); from floor 2 it is locked in. Rules stack:
       1 Bigger crowds: fights 15% bigger.   2 Lean kit: the starter kit is 2 torches and 2 rations each.
       3 Hot lights: stress builds 25% faster.   4 Tough crowd: fights 30% bigger.
       5 No second takes: no pushing a failed check.   6 Long nights: a new floor burns 2 torches.
       7 Deadly show: fights 60% bigger.   8 The crowd turns: -1 on every check.
   - Hooks: fight size by wrapping gocSettings.dmul (the Table DM's encounter budget, app/tabledm.js reads it), and the AI
     DM gets a SPOTLIGHT line after SCENE. app/divekit.js, app/stress.js and app/checks.js ask has(n) for the rest.
   Only the script tag is added to app/index.html. Nothing in app/tabledm.js changes. */
(function () {
  'use strict';
  const W = window, KEY = 'goc-ladder', MAX = 8;
  const H = () => W.gocHost || {};
  const G = () => { try { return H().G(); } catch (e) { return null; } };
  const S = () => H().S || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const isDive = g => { try { return !!g && g.type !== 'god' && H().gmode && H().gmode(g) === 'DIVE'; } catch (e) { return false; } };

  const RULES = [null,
    ['Bigger crowds', 'Fights are 15% bigger.'],
    ['Lean kit', 'The starter kit is 2 torches and 2 rations each.'],
    ['Hot lights', 'Stress builds 25% faster.'],
    ['Tough crowd', 'Fights are 30% bigger.'],
    ['No second takes', 'You can\'t push a failed check.'],
    ['Long nights', 'Each new floor burns 2 torches.'],
    ['Deadly show', 'Fights are 60% bigger.'],
    ['The crowd turns', '-1 on every check.']];

  function unlocked() {
    let n = 0;
    try { n = +JSON.parse(localStorage.getItem(KEY) || '{}').max || 0; } catch (e) {}
    try { const P = W.gocProfile && W.gocProfile.data; if (P && +P.ladder > n) n = +P.ladder; } catch (e) {}
    return Math.max(0, Math.min(MAX, n));
  }
  function unlock(n) {
    n = Math.max(0, Math.min(MAX, n)); if (n <= unlocked()) return false;
    try { localStorage.setItem(KEY, JSON.stringify({ max: n })); } catch (e) {}
    try { const P = W.gocProfile && W.gocProfile.data; if (P) P.ladder = n; } catch (e) {}
    return true;
  }
  const level = g => { g = g || G(); return isDive(g) ? Math.max(0, Math.min(MAX, +g.spot || 0)) : 0; };
  const has = (n, g) => level(g) >= n;
  function fightMul(g) { const l = level(g); return l >= 7 ? 1.6 : l >= 4 ? 1.3 : l >= 1 ? 1.15 : 1; }
  const checkMod = () => has(8) ? -1 : 0;
  const stressMul = () => has(3) ? 1.25 : 1;

  // fights: scale the difficulty multiplier the Table DM reads
  (function wrapDiff(n) {
    const s = W.gocSettings;
    if (!s || typeof s.dmul !== 'function') { if (n < 100) setTimeout(() => wrapDiff(n + 1), 100); return; }
    if (s.dmul.ladder) return;
    const orig = s.dmul;
    const w = function () { let m = +orig.apply(this, arguments) || 1; try { m *= fightMul(G()); } catch (e) {} return m; };
    w.ladder = true; s.dmul = w;
  })(0);

  /* ---------- the AI DM line, and spotting a won Dive ---------- */
  const WON = /\b(the season is over|season is over, and you are still standing|you win the season|won the season|champions? of the season)\b/i;
  function line(g) {
    const l = level(g); if (!l) return '';
    return `SPOTLIGHT ${l} (a harder Dive the player chose; keep fights tough and supplies tight): ${RULES.slice(1, l + 1).map(r => r[0] + ': ' + r[1]).join(' ')}\n`;
  }
  async function saw(o) {
    const g = G(); if (!isDive(g) || !o || g.spotWon) return;
    const floor = +(g.dive && g.dive.floor) || 1;
    if (!(typeof o.narration === 'string' && WON.test(o.narration) && floor >= 9)) return;
    g.spotWon = true;
    const l = level(g), next = Math.min(MAX, l + 1), fresh = unlock(next);
    try { await H().saveGame({ spotWon: true }); } catch (e) {}
    try { W.gocProfile && W.gocProfile.touch(g); } catch (e) {}
    if (fresh) { try { await H().post('sys', '🔦 Spotlight', `You won the Dive${l ? ' at Spotlight ' + l : ''}. Spotlight ${next} is unlocked: ${RULES[next][0]}. ${RULES[next][1]} Pick it on floor 1 of your next Dive with 🔦 Spotlight.`); } catch (e) {} }
  }
  function wrap(fn) {
    if (typeof fn !== 'function' || fn.ladder) return fn;
    const w = async function () {
      let a = arguments;
      try {
        const m = a[0] && a[0][0];
        if (m && typeof m.content === 'string' && m.content.includes('STORY SO FAR:') && isDive(G())) {
          const ln = line(G());
          const t = ln ? m.content.replace(/\nSCENE: [^\n]*\n/, x => x + ln) : m.content;
          if (t !== m.content) { a = Array.from(a); a[0] = [Object.assign({}, m, { content: t })].concat(a[0].slice(1)); }
        }
      } catch (e) {}
      const r = await fn.apply(this, a);
      try { const t = r && r.text; if (typeof t === 'string' && /"narration"/.test(t) && isDive(G())) { const i = t.indexOf('{'), j = t.lastIndexOf('}'); saw(JSON.parse(t.slice(i, j + 1))); } } catch (e) {}
      return r;
    };
    w.ladder = true; return w;
  }
  function hook() {
    const s = S(); if (!s || s.__ladder) return !!(s && s.__ladder);
    if (typeof s.sample !== 'function') return false;
    const d = Object.getOwnPropertyDescriptor(s, 'sample');
    try {
      if (d && d.get) { let last = null, wrapped = null; Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { const f = d.get.call(s); if (f !== last) { last = f; wrapped = wrap(f); } return wrapped; }, set(v) { if (d.set) d.set.call(s, v); } }); }
      else { let fn = wrap(s.sample); Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { return fn; }, set(v) { fn = wrap(v); } }); }
    } catch (e) { return false; }
    s.__ladder = true; return true;
  }
  (function tryHook(n) { if (hook() || n > 200) return; setTimeout(() => tryHook(n + 1), 100); })(0);

  /* ---------- the chip and sheet ---------- */
  const canPick = g => isDive(g) && (+(g.dive && g.dive.floor) || 1) <= 1 && !g.spotLock;
  function chip() {
    const g = G(), bar = document.querySelector('.optchips ~ [role="toolbar"], [aria-label="Quick tools"]');
    const old = document.getElementById('spChip');
    if (g && isDive(g) && (+(g.dive && g.dive.floor) || 1) > 1 && !g.spotLock) g.spotLock = true;
    const show = bar && isDive(g) && (level(g) > 0 || (canPick(g) && unlocked() > 0));
    if (!show) { if (old) old.remove(); return; }
    const t = '🔦 Spotlight ' + level(g);
    if (old && old.parentNode === bar) { if (old.textContent !== t) old.textContent = t; return; }
    if (old) old.remove();
    const b = document.createElement('button'); b.id = 'spChip'; b.className = 'chip'; b.type = 'button'; b.textContent = t; b.setAttribute('data-sp', 'open');
    bar.appendChild(b);
  }
  function sheet() {
    const g = G(); if (!isDive(g)) return;
    const cur = level(g), max = unlocked(), pick = canPick(g);
    const rows = RULES.map((r, i) => {
      if (!i) return `<button class="spRow${cur === 0 ? ' on' : ''}" data-sp="set" data-v="0"${pick ? '' : ' disabled'}><b>0 · The regular show</b><br><span class="muted">No extra rules.</span></button>`;
      const lock = i > max;
      return `<button class="spRow${cur === i ? ' on' : ''}" data-sp="set" data-v="${i}"${pick && !lock ? '' : ' disabled'}><b>${lock ? '🔒 ' : ''}${i} · ${esc(r[0])}</b><br><span class="muted">${esc(r[1])}${lock ? ' Win the Dive at Spotlight ' + (i - 1) + ' to unlock.' : ''}</span></button>`;
    }).join('');
    const el = document.createElement('div'); el.id = 'spPop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Spotlight');
    el.innerHTML = `<div class="spBox"><b>🔦 Spotlight</b><p>${pick ? 'Pick how hard this Dive is. Each level keeps the rules of the ones below it. You can change it until you reach floor 2.' : 'This Dive is locked in at Spotlight ' + cur + '.'}</p><div class="spList">${rows}</div><div class="spBtns"><button data-sp="close">Close</button></div></div>`;
    document.body.appendChild(el);
  }
  document.addEventListener('click', async ev => {
    const b = ev.target.closest && ev.target.closest('[data-sp]'); if (!b) return;
    const k = b.getAttribute('data-sp'), pop = document.getElementById('spPop');
    if (k === 'open') { if (!pop) sheet(); return; }
    if (k === 'close') { if (pop) pop.remove(); return; }
    if (k === 'set') {
      const g = G(), v = +b.getAttribute('data-v'); if (!canPick(g) || v > unlocked()) return;
      g.spot = v; if (pop) pop.remove();
      try { if (W.gocDiveKit) { if (v >= 2) W.gocDiveKit.lean(g); else W.gocDiveKit.unlean(g); } } catch (e) {}
      try { await H().saveGame({ spot: v, chars: g.chars, dkit: g.dkit }); } catch (e) {}
      try { await H().post('sys', '🔦 Spotlight', v ? `This Dive runs at Spotlight ${v}: ${RULES.slice(1, v + 1).map(r => r[0]).join(', ')}.` : 'This Dive runs as the regular show.'); } catch (e) {}
      chip();
    }
  });
  let tmr = 0;
  const mo = new MutationObserver(() => { if (tmr) return; tmr = setTimeout(() => { tmr = 0; try { chip(); } catch (e) {} }, 300); });
  (function start() { if (document.body) mo.observe(document.body, { childList: true, subtree: true }); else setTimeout(start, 100); })();

  const css = document.createElement('style');
  css.textContent = `#spPop{position:fixed;inset:0;z-index:9000;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.35)}
#spPop .spBox{width:min(460px,94vw);max-height:84vh;overflow:auto;margin:0 0 8vh;padding:14px 16px;border-radius:14px;background:var(--panel,#fff);color:var(--ink,#111);border:1px solid var(--line,#999);box-shadow:0 8px 30px rgba(0,0,0,.3)}
#spPop p{font-size:13.5px;margin:6px 0 10px}.spList{display:flex;flex-direction:column;gap:6px}.spRow{text-align:left;min-height:44px;padding:8px 10px;border-radius:10px;font-size:13.5px}.spRow.on{outline:2px solid #f59e0b}.spRow:disabled{opacity:.55}
.spBtns{display:flex;gap:8px;margin-top:10px}.spBtns button{min-height:40px;padding:6px 14px}`;
  (document.head || document.documentElement).appendChild(css);

  W.gocLadder = { level, has, unlocked, unlock, fightMul, checkMod, stressMul, line, saw, RULES };
})();
