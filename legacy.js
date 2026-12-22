/* Scars, aging and legacy heroes (Claude Duet, 2026-12-21). Jonathan asked to keep building the list in
   "What God of the Cataclysm needs next"; this is "Scars, aging and legacy heroes" under Story and world:
   heroes keep scars, grow weathered on the road, retire, and come back as mentors in later runs.
   What lives here (window.gocLegacy):
   - Scars: a hero who goes down and gets back up has a 1 in 2 chance of a lasting scar (3 at most). Each scar gives +1 on
     one skill and -1 on another (c.scars = [scar name]), read by app/checks.js (edge).
   - Aging: each hero counts seasons on the road (c.lgBorn = the day they joined, from app/daynight.js; 30 days a season).
     At 6 seasons, or level 10, a hero is Weathered: +1 on Insight, Medicine and Survival, -1 on Athletics and Acrobatics.
   - Retiring: in town, a hero at level 5 or more, with 2 scars, or Weathered, can retire from the Party tab (not the hero of
     a Single Player run, and not the last one standing). They leave the party for game.retired, and the profile keeps them
     as a legend (app/profile.js: ret, sc, sk on the hero record).
   - Mentors: in a new run, the 🎓 Mentor chip in Quick tools picks one legend from another run (retired, fallen, or level
     5 and up). The whole party gets +1 on the mentor's two trained skills for that run (game.mentor). The AI DM gets a
     LEGACY line after SCENE with the mentor and the heroes' scars.
   The only hooks: the script tag in app/index.html and one line in app/checks.js (edge). Nothing in app/tabledm.js. */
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
  const isDead = c => (c.conds || []).some(x => /^dead$/i.test(String(x)));
  function active(g) { return !!(g && g.type !== 'god' && Array.isArray(g.chars) && g.chars.length); }
  const heroes = g => (g.chars || []).filter(c => c && c.name);
  const townName = g => (g.town && g.town.name) || (g.startArea && g.startArea.name) || '';
  const inTown = g => { const t = townName(g); return !!t && g.scene === t; };
  const isDive = g => { try { return H().gmode && H().gmode(g) === 'DIVE'; } catch (e) { return false; } };
  const day = g => (g && g.wt && +g.wt.day) || 1;

  /* ---------- scars ---------- */
  const SCARS = [
    ['A jagged scar across the brow', 'Intimidation', 'Persuasion'],
    ['Burn-scarred hands', 'Intimidation', 'Sleight of Hand'],
    ['A limp from a badly set leg', 'Insight', 'Acrobatics'],
    ['A torn ear', 'Survival', 'Perception'],
    ['A clouded eye', 'Investigation', 'Perception'],
    ['A stiff shoulder', 'Medicine', 'Athletics'],
    ['A hollow, far-off stare', 'Insight', 'Performance'],
    ['A crooked, twice-broken nose', 'Deception', 'Persuasion'],
    ['A missing finger', 'Survival', 'Sleight of Hand']
  ];
  const SCAR = Object.fromEntries(SCARS.map(s => [s[0], s]));
  const scarText = n => { const s = SCAR[n]; return s ? `${s[0]} (+1 ${s[1]}, -1 ${s[2]})` : n; };
  const WEATHERED = { up: ['Insight', 'Medicine', 'Survival'], dn: ['Athletics', 'Acrobatics'] };
  const seasons = (g, c) => Math.max(0, Math.floor((day(g) - (+c.lgBorn || day(g))) / 30));
  const weathered = (g, c) => seasons(g, c) >= 6 || (+c.level || 1) >= 10;
  const skillOf = p => { const t = String((p && p.roll) || ''); for (const k of Object.keys(SKN)) if (t.toLowerCase().includes(k.toLowerCase())) return k; return ''; };
  const SKN = { Acrobatics: 1, Athletics: 1, 'Animal Handling': 1, Arcana: 1, Deception: 1, History: 1, Insight: 1, Intimidation: 1, Investigation: 1, Medicine: 1, Nature: 1, Perception: 1, Performance: 1, Persuasion: 1, Religion: 1, 'Sleight of Hand': 1, Stealth: 1, Survival: 1 };

  // the checks modifier: scars, age and the run's mentor
  function mod(c, p) {
    const g = G(); if (!c || !active(g)) return 0;
    const sk = skillOf(p); if (!sk) return 0;
    let m = 0;
    for (const n of c.scars || []) { const s = SCAR[n]; if (!s) continue; if (s[1] === sk) m += 1; if (s[2] === sk) m -= 1; }
    if (weathered(g, c)) { if (WEATHERED.up.includes(sk)) m += 1; if (WEATHERED.dn.includes(sk)) m -= 1; }
    if (g.mentor && (g.mentor.sk || []).includes(sk)) m += 1;
    return m;
  }

  function newScar(c) {
    const have = new Set(c.scars || []), left = SCARS.filter(s => !have.has(s[0]));
    if (!left.length) return null;
    const s = left[rnd(left.length) - 1];
    c.scars = [...(c.scars || []), s[0]];
    return s;
  }

  /* ---------- watching the DM's turns ---------- */
  let afterP = null;
  function afterTurn() {
    if (afterP) return;
    afterP = (async () => {
      await wait(150);
      for (let i = 0; i < 900 && S().busy; i++) await wait(100);
      await wait(150);
      afterP = null;
      const g = G(); if (!active(g)) return;
      const lines = [], age = []; let changed = false;
      for (const c of heroes(g)) {
        if (!c.lgBorn) { c.lgBorn = day(g); changed = true; }
        if (isDown(c) && !isDead(c)) { if (!c.lgDown) { c.lgDown = 1; changed = true; } continue; }
        if (c.lgDown && !isDead(c)) {
          c.lgDown = 0; changed = true;
          if ((c.scars || []).length < 3 && rnd(2) === 1) { const s = newScar(c); if (s) lines.push(`${c.name} gets back up, but it leaves a mark: ${s[0].replace(/^A /, 'a ')} (+1 ${s[1]}, -1 ${s[2]} from now on).`); }
        }
        const sn = seasons(g, c);
        if (sn > (+c.lgSeen || 0)) { const was = +c.lgSeen || 0; c.lgSeen = sn; changed = true; if (sn >= 6 && was < 6 && (+c.level || 1) < 10) age.push(`${c.name} has been on the road six seasons and is Weathered: +1 on Insight, Medicine and Survival, -1 on Athletics and Acrobatics.`); }
      }
      if (changed) { try { await H().saveGame({ chars: g.chars }); } catch (e) {} }
      if (lines.length) { try { await H().post('sys', '🩹 Scars', lines.join(' ')); } catch (e) {} }
      if (age.length) { try { await H().post('sys', '🍂 Seasons', age.join(' ')); } catch (e) {} }
      deco();
    })();
  }

  /* ---------- the prompt line ---------- */
  function line(g) {
    g = g || G(); if (!active(g)) return '';
    const bits = [];
    if (g.mentor) bits.push(`the party's mentor is ${g.mentor.n}, a legendary ${g.mentor.race} ${g.mentor.cls} (${g.mentor.how}); they may send word, appear in memories or be known by name`);
    for (const c of heroes(g)) {
      const L = (c.scars || []).map(n => n.replace(/^A /, 'a '));
      if (weathered(g, c)) L.push('weathered by long seasons on the road');
      if (L.length) bits.push(`${c.name}: ${L.join(', ')}`);
    }
    return bits.length ? `LEGACY (mention now and then, never every turn): ${bits.join('; ')}\n` : '';
  }
  function wrap(fn) {
    if (typeof fn !== 'function' || fn.legacy) return fn;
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
    const finish = r => { try { if (r && typeof r.text === 'string' && /"narration"/.test(r.text) && active(G())) afterTurn(); } catch (e) {} return r; };
    w.legacy = true; return w;
  }
  function hook() {
    const s = S(); if (!s || s.__legacy) return !!(s && s.__legacy);
    if (typeof s.sample !== 'function') return false;
    const d = Object.getOwnPropertyDescriptor(s, 'sample');
    try {
      if (d && d.get) { let last = null, wrapped = null; Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { const f = d.get.call(s); if (f !== last) { last = f; wrapped = wrap(f); } return wrapped; }, set(v) { if (d.set) d.set.call(s, v); } }); }
      else { let fn = wrap(s.sample); Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { return fn; }, set(v) { fn = wrap(v); } }); }
    } catch (e) { return false; }
    s.__legacy = true; return true;
  }
  (function tryHook(n) { if (hook() || n > 200) return; setTimeout(() => tryHook(n + 1), 100); })(0);

  /* ---------- retiring ---------- */
  function canRetire(g, c) {
    if (!active(g) || !c || isDive(g) || !inTown(g) || isDown(c) || isDead(c)) return false;
    if (g.hero && c.name === g.hero) return false;
    if (c.ctrl && c.ctrl !== 'ai' && c.ctrl !== S().uid) return false;
    if (!heroes(g).some(x => x !== c && !isDown(x) && !isDead(x))) return false;
    return (+c.level || 1) >= 5 || (c.scars || []).length >= 2 || weathered(g, c);
  }
  async function retire(name) {
    const g = G(); const c = g && heroes(g).find(h => h.name === name); if (!canRetire(g, c)) return false;
    c.retired = { at: Date.now(), day: day(g), where: g.scene || townName(g) };
    g.retired = (g.retired || []).filter(x => x.name !== c.name).concat([c]);
    g.chars = g.chars.filter(x => x !== c);
    try { await H().saveGame({ chars: g.chars, retired: g.retired }); } catch (e) {}
    try { await H().post('sys', '🏡 Retired', `${c.name} hangs up their gear in ${c.retired.where} and retires, a level ${+c.level || 1} ${c.cls}${(c.scars || []).length ? ' with ' + c.scars.length + ' scar' + (c.scars.length > 1 ? 's' : '') + ' to show for it' : ''}. They are a legend now, and can be a mentor in your later runs.`); } catch (e) {}
    return true;
  }

  /* ---------- mentors ---------- */
  function legends(g) {
    const P = W.gocProfile && W.gocProfile.data; if (!P || !P.runs) return [];
    const out = [], seen = new Set();
    for (const r of Object.values(P.runs).sort((a, b) => (b.last || 0) - (a.last || 0))) {
      if (g && r.id === g.id) continue;
      for (const h of r.heroes || []) {
        if (!(h.ret || h.dead || (+h.lv || 1) >= 5)) continue;
        const k = h.n + '|' + h.cls; if (seen.has(k)) continue; seen.add(k);
        out.push({ n: h.n, race: h.race || '', cls: h.cls || '', lv: +h.lv || 1, sk: ((h.sk || []).length ? h.sk : clsSkills(h.cls)).slice(0, 2), sc: h.sc || [], how: h.ret ? 'retired' : h.dead ? 'fallen' : 'a hero of an earlier story', run: r.title || '', w: r.w });
      }
    }
    return out.slice(0, 40);
  }
  // older hero records have no skills saved: use what the class is known for
  const CLSK = [[/fight|warrior|soldier|knight|blade/i, ['Athletics', 'Intimidation']], [/barbar|berserk/i, ['Athletics', 'Survival']], [/rogue|thief|assassin|shadow/i, ['Stealth', 'Sleight of Hand']], [/ranger|hunter|scout/i, ['Survival', 'Nature']], [/wizard|mage|scholar|artific|tinker|engineer/i, ['Arcana', 'Investigation']], [/cleric|priest|monk/i, ['Religion', 'Insight']], [/paladin/i, ['Athletics', 'Persuasion']], [/druid|shaman/i, ['Nature', 'Survival']], [/bard|face|streamer/i, ['Performance', 'Persuasion']], [/sorcer|warlock|witch/i, ['Arcana', 'Deception']]];
  const clsSkills = cls => { for (const [re, sk] of CLSK) if (re.test(String(cls || ''))) return sk.slice(); return ['Insight', 'Perception']; };
  async function pickMentor(i) {
    const g = G(); if (!active(g)) return;
    const L = legends(g), m = L[i]; if (!m) return;
    g.mentor = { n: m.n, race: m.race, cls: m.cls, lv: m.lv, sk: m.sk, how: m.how, run: m.run };
    try { await H().saveGame({ mentor: g.mentor }); } catch (e) {}
    try { await H().post('sys', '🎓 Mentor', `${m.n}, the ${m.how === 'retired' ? 'retired' : m.how === 'fallen' ? 'fallen' : 'legendary'} level ${m.lv} ${m.cls} from "${m.run}", watches over this party. Their lessons give everyone +1 on ${m.sk.join(' and ')} checks for this run.`); } catch (e) {}
  }

  function chip() {
    const g = G(), bar = document.querySelector('.optchips ~ [role="toolbar"], [aria-label="Quick tools"]');
    const old = document.getElementById('lgChip');
    const show = bar && active(g) && (g.mentor || legends(g).length);
    if (!show) { if (old) old.remove(); return; }
    const t = g.mentor ? '🎓 ' + g.mentor.n : '🎓 Mentor';
    if (old && old.parentNode === bar) { if (old.textContent !== t) old.textContent = t; return; }
    if (old) old.remove();
    const b = document.createElement('button'); b.id = 'lgChip'; b.className = 'chip'; b.type = 'button'; b.textContent = t; b.setAttribute('data-lg', 'open');
    bar.appendChild(b);
  }
  function sheet() {
    const g = G(); if (!active(g)) return;
    const el = document.createElement('div'); el.id = 'lgPop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Mentor');
    let body;
    if (g.mentor) {
      const m = g.mentor;
      body = `<b>🎓 ${esc(m.n)}</b><p>The ${esc(m.how)} level ${m.lv} ${esc(m.race)} ${esc(m.cls)} from "${esc(m.run)}" is this party's mentor. Everyone gets +1 on ${esc(m.sk.join(' and '))} checks. A run keeps its mentor to the end.</p><div class="jrBtns"><button data-lg="close">Close</button></div>`;
    } else {
      const L = legends(g);
      body = `<b>Choose a mentor</b><p>Heroes from your earlier runs who retired, fell, or reached level 5 can teach this party. Everyone gets +1 on the mentor's two best skills for the whole run. You pick once.</p><div class="lgList">${L.map((m, i) => `<button class="lgPick" data-lg="pick" data-i="${i}"><b>${esc(m.n)}</b> <span class="muted">${esc(m.race)} ${esc(m.cls)} · level ${m.lv} · ${esc(m.how)}</span><br><span class="muted">+1 ${esc(m.sk.join(', +1 '))}${m.sc.length ? ' · ' + m.sc.length + ' scar' + (m.sc.length > 1 ? 's' : '') : ''}</span></button>`).join('')}</div><div class="jrBtns"><button data-lg="close">Not now</button></div>`;
    }
    el.innerHTML = `<div class="lgBox">${body}</div>`;
    document.body.appendChild(el);
  }
  document.addEventListener('click', async ev => {
    const b = ev.target.closest && ev.target.closest('[data-lg]'); if (!b) return;
    const k = b.getAttribute('data-lg'), pop = document.getElementById('lgPop');
    if (k === 'open') { if (!pop) sheet(); return; }
    if (k === 'close') { if (pop) pop.remove(); return; }
    if (k === 'pick') { if (pop) pop.remove(); await pickMentor(+b.getAttribute('data-i')); chip(); return; }
    if (k === 'retire') {
      const n = b.getAttribute('data-n');
      if (!confirm(`Retire ${n}? They leave the party for good and become a legend you can pick as a mentor in later runs.`)) return;
      await retire(n);
    }
  });

  /* ---------- the Party tab ---------- */
  function deco() {
    const g = G(); if (!active(g)) return;
    for (const card of document.querySelectorAll('.pc2')) {
      const n = card.querySelector('.pc2h .n'); if (!n) continue;
      const c = heroes(g).find(h => h.name === n.textContent); if (!c) continue;
      const bits = (c.scars || []).map(x => '🩹 ' + esc(scarText(x)));
      if (weathered(g, c)) bits.push('🍂 Weathered (+1 Insight, Medicine, Survival; -1 Athletics, Acrobatics)');
      const sn = seasons(g, c);
      if (sn) bits.push(`${sn} season${sn > 1 ? 's' : ''} on the road`);
      const html = (bits.length ? `<div>${bits.join('<br>')}</div>` : '') + (canRetire(g, c) ? `<button class="chip" data-lg="retire" data-n="${esc(c.name)}">🏡 Retire</button>` : '');
      let r = card.querySelector('.lgRow');
      if (!html) { if (r) r.remove(); continue; }
      if (!r) { r = document.createElement('div'); r.className = 'lgRow muted'; card.appendChild(r); }
      if (r._h !== html) { r._h = html; r.innerHTML = html; }
    }
  }
  let tmr = 0;
  const mo = new MutationObserver(() => { if (tmr) return; tmr = setTimeout(() => { tmr = 0; try { deco(); chip(); } catch (e) {} }, 300); });
  (function start() { if (document.body) mo.observe(document.body, { childList: true, subtree: true }); else setTimeout(start, 100); })();

  const css = document.createElement('style');
  css.textContent = `.lgRow{font-size:12.5px;margin:4px 0 2px;display:flex;flex-direction:column;gap:4px;align-items:flex-start}
#lgPop{position:fixed;inset:0;z-index:9000;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.35)}
#lgPop .lgBox{width:min(460px,94vw);max-height:80vh;overflow:auto;margin:0 0 10vh;padding:14px 16px;border-radius:14px;background:var(--panel,#fff);color:var(--ink,#111);border:1px solid var(--line,#999);box-shadow:0 8px 30px rgba(0,0,0,.3)}
#lgPop p{font-size:13.5px;margin:6px 0 10px}.lgList{display:flex;flex-direction:column;gap:6px}.lgPick{text-align:left;min-height:44px;padding:8px 10px;border-radius:10px;font-size:13.5px}
#lgPop .jrBtns{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}#lgPop .jrBtns button{min-height:40px;padding:6px 14px}`;
  (document.head || document.documentElement).appendChild(css);

  W.gocLegacy = { mod, line, legends, retire, canRetire, pickMentor, seasons, weathered, newScar, afterTurn, SCARS };
})();
