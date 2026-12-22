/* A home base: the holdfast (Claude Duet, 2026-12-22, from "What God of the Cataclysm needs next": "A home base: a
   holdfast with crafting stations, storage, hirelings and raids", built on the books' Vehicles and Holdfasts chapter,
   section Holdfast Building, Jonathan: "Keep working on these and adding them in").
   What lives here (window.gocHoldfast):
   - In a Single Player or Party game (not the Dungeon Dive, not World or Pantheon), outside a fight, the 🏰 Holdfast chip in
     Quick tools opens the holdfast sheet. The party can found one, once a game, and name it.
   - The four scores from the book (Population, Defense, Supplies, Morale; 0 to 10, start at 1) and the ten facilities with
     their book costs and benefits. One facility can be built each season, paid in gold from the party's purses.
   - A season (the book says about three months; here a week of game days, or about 40 table turns without the day clock)
     runs the book's four steps: upkeep (fuel cells in the Machine Age, low-grade spirit stones in the Primal Age, one per
     point of Population, half with a Generator or Spirit Hearth; if short, Supplies or Morale drops), the build, a d12
     event from the book's table (choices are made for the party the sensible way and said in the post), and growth.
     The Market pays 2d6 x 10 gp, the Shrine rerolls one bad event, the Clinic stops sickness, the Watchtower stops storm
     damage. Milestones from the book are posted when reached.
   - Sabotage breaks a facility until it is repaired for half its cost.
   - A HOLDFAST line goes into the DM's prompt so either DM can bring it into the story.
   Primal Age names for the Machine Age facilities and events are this file's own words until the books add a Primal
   holdfast section (noted for Builder in NOTES.md). Saved as g.hold. Nothing in app/tabledm.js. */
(function () {
  'use strict';
  const W = window;
  const H = () => W.gocHost || {};
  const G = () => { try { return H().G(); } catch (e) { return null; } };
  const S = () => H().S || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const rnd = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return 1 + a[0] % n; };
  const clamp = v => Math.max(0, Math.min(10, v));
  const SEASON_DAYS = 7, SEASON_TURNS = 40;

  /* [key, Machine Age name, Primal Age name, cost gp, max builds, what it does] */
  const FAC = [
    ['wall', 'Wall', 'Palisade', 500, 3, 'Defense +1 (up to three times).'],
    ['tower', 'Watchtower', 'Watchtower', 300, 1, 'Defense +1. Raiders can\'t surprise the holdfast, and storms do it no harm.'],
    ['water', 'Water Purifier', 'Spring Well', 800, 1, 'Supplies +2.'],
    ['green', 'Greenhouse', 'Terrace Gardens', 600, 1, 'Supplies +1, Morale +1.'],
    ['power', 'Generator', 'Spirit Hearth', 1500, 1, 'Upkeep costs half as much.'],
    ['shop', 'Workshop', 'Workshop', 1000, 1, 'Heroes can craft and repair gear here at half cost.'],
    ['clinic', 'Clinic', 'Healing Hall', 800, 1, 'Morale +1. Sickness can\'t take your people.'],
    ['shrine', 'Shrine', 'Shrine', 400, 1, 'Morale +1. Once a season, a bad event is rolled again.'],
    ['market', 'Market', 'Market', 1000, 1, 'Earns 2d6 x 10 gp in trade each season.'],
    ['barracks', 'Barracks', 'Barracks', 1200, 1, 'Defense +2. Ten guards can turn out in an emergency.']
  ];
  const GAIN = { wall: { def: 1 }, tower: { def: 1 }, water: { sup: 2 }, green: { sup: 1, mor: 1 }, clinic: { mor: 1 }, shrine: { mor: 1 }, barracks: { def: 2 } };
  const SC = [['pop', 'Population', '👥'], ['def', 'Defense', '🛡️'], ['sup', 'Supplies', '🌾'], ['mor', 'Morale', '🔥']];
  const WORD = {
    T: { fuel: 'fuel cell', fuels: 'fuel cells', fuelRe: /fuel cell/i, raid: 'A Junkmonger crew attacks', leak: 'Radiation leak', storm: 'A Surge Storm rolls over', walker: 'A Tomb Walker is sighted nearby. Relic Runners flock to the holdfast', city: 'the second city in the wastes after Last Light' },
    P: { fuel: 'low-grade spirit stone', fuels: 'low-grade spirit stones', fuelRe: /spirit stone/i, raid: 'A bandit clan attacks', leak: 'A tainted spring', storm: 'A spirit storm rolls over', walker: 'A great beast is sighted nearby. Hunters flock to the holdfast', city: 'a city of its own in the wilds' }
  };
  const wd = g => WORD[g && g.world === 'P' ? 'P' : 'T'];
  const fname = (g, k) => { const f = FAC.find(x => x[0] === k); return f ? f[g && g.world === 'P' ? 2 : 1] : k; };

  const isDive = g => { try { return H().gmode && H().gmode(g) === 'DIVE'; } catch (e) { return false; } };
  const fight = g => (g.init || []).length > 0;
  const active = g => !!(g && g.type !== 'god' && Array.isArray(g.chars) && g.chars.length && !isDive(g));
  const day = g => +(g && g.wt && g.wt.day) || 0;
  const turns = () => (S().log || []).filter(e => e && e.k === 'dm').length;
  function due(g) {
    const h = g && g.hold; if (!h) return false;
    if (day(g)) return day(g) - (+h.lastDay || 0) >= SEASON_DAYS;
    return turns() - (+h.lastN || 0) >= SEASON_TURNS;
  }
  function untilNext(g) {
    const h = g.hold;
    if (day(g)) { const n = SEASON_DAYS - (day(g) - (+h.lastDay || 0)); return n <= 0 ? 'now' : `in ${n} day${n === 1 ? '' : 's'}`; }
    const n = SEASON_TURNS - (turns() - (+h.lastN || 0)); return n <= 0 ? 'now' : `in about ${n} turns`;
  }
  const built = (h, k) => +(h.fac[k] || 0);
  const works = (h, k) => built(h, k) > 0 && !(h.broken || {})[k];

  /* ---------- money ---------- */
  const purse = c => { try { return H().purseCp(c.inv || ''); } catch (e) { return 0; } };
  const partyCp = g => (g.chars || []).reduce((t, c) => t + purse(c), 0);
  function pay(g, gp) {
    let need = Math.round(gp * 100); if (partyCp(g) < need) return false;
    const L = [...g.chars].sort((a, b) => (b.hero ? 1 : 0) - (a.hero ? 1 : 0));
    for (const c of L) { if (need <= 0) break; const have = purse(c), take = Math.min(have, need); if (take > 0) { c.inv = H().purseSet(c.inv || '', have - take); need -= take; } }
    return true;
  }
  function earn(g, gp) { const c = (g.chars || []).find(x => x.hero) || g.chars[0]; c.inv = H().purseSet(c.inv || '', purse(c) + gp * 100); return c; }

  /* ---------- found, build, repair ---------- */
  async function found(name) {
    const g = G(); if (!active(g) || fight(g) || g.hold) return false;
    const where = (g.scene && g.scene !== '—' ? g.scene : (g.town && g.town.name) || (g.startArea && g.startArea.name) || 'the road');
    g.hold = { name: String(name || '').trim().slice(0, 40) || 'The Holdfast', near: String(where).slice(0, 60), pop: 1, def: 1, sup: 1, mor: 1, fac: {}, broken: {}, npc: [], season: 0, lastDay: day(g), lastN: turns(), builtAt: -1, miles: {}, log: [] };
    await save(g);
    await say(`🏰 The party founds ${g.hold.name} near ${g.hold.near}. About fifty people settle in. Population, Defense, Supplies and Morale all start at 1. Build one facility each season and keep the ${wd(g).fuels} coming.`);
    return true;
  }
  function canBuild(g, k) {
    const h = g.hold, f = FAC.find(x => x[0] === k); if (!h || !f) return 'Unknown facility.';
    if (fight(g)) return 'Not during a fight.';
    if (h.builtAt === h.season) return 'One build per season. The next comes after the season turns.';
    if (built(h, k) >= f[4]) return 'Already built.';
    if (partyCp(g) < f[3] * 100) return `Costs ${f[3]} gp.`;
    return '';
  }
  async function build(k) {
    const g = G(); if (!active(g) || !g.hold) return false;
    const why = canBuild(g, k); if (why) return false;
    const f = FAC.find(x => x[0] === k), h = g.hold;
    pay(g, f[3]); h.fac[k] = built(h, k) + 1; h.builtAt = h.season;
    const gn = GAIN[k] || {}; for (const s in gn) h[s] = clamp(h[s] + gn[s]);
    await save(g, true);
    await say(`🏗️ ${h.name} builds a ${fname(g, k)} for ${f[3]} gp. ${f[5]}`);
    await miles(g);
    return true;
  }
  async function repair(k) {
    const g = G(); if (!active(g) || !g.hold || !(g.hold.broken || {})[k]) return false;
    const f = FAC.find(x => x[0] === k), cost = Math.ceil(f[3] / 2); if (!pay(g, cost)) return false;
    delete g.hold.broken[k]; await save(g, true);
    await say(`🔧 The ${fname(g, k)} in ${g.hold.name} is repaired for ${cost} gp.`);
    return true;
  }

  /* ---------- the season ---------- */
  function fuelCount(g) { const re = wd(g).fuelRe; let n = 0; for (const c of g.chars || []) for (const t of (H().gItems ? H().gItems(c) : [])) if (re.test(t)) { const m = String(t).match(/×\s*(\d+)/); n += m ? +m[1] : 1; } return n; }
  function burnFuel(g, n) { const re = wd(g).fuelRe; let left = n; for (const c of g.chars || []) { let L = H().gItems(c).filter(t => re.test(t)); while (left > 0 && L.length) { if (!H().invTake1(c, L[0])) break; left--; L = H().gItems(c).filter(t => re.test(t)); } } return n - left; }

  async function rollCheck(g, roll, dc) {
    const c = (g.chars || []).find(x => x.hero && !(+x.hp <= 0)) || (g.chars || []).find(x => !(+x.hp <= 0)); if (!c) return false;
    const p = { id: 'hf' + Date.now(), who: c.name, roll, dc, reason: 'Holdfast' };
    try { await H().doRoll(p, null, true); } catch (e) { return false; }
    const L = S().log || [];
    for (let i = L.length - 1; i >= 0 && i > L.length - 12; i--) { const e = L[i]; if (e && e.k === 'roll' && e.who === p.who && String(e.text).startsWith(roll)) return /success/.test(e.text) || / at a cost/.test(e.text); }
    return false;
  }

  const BAD = [1, 2, 6, 9, 11];
  async function event(g, out) {
    const h = g.hold, w = wd(g);
    let r = rnd(12);
    if (BAD.includes(r) && works(h, 'shrine')) { out.push(`The ${fname(g, 'shrine')}'s keepers pray, and the season turns another way.`); r = rnd(12); }
    switch (r) {
      case 1: if (h.def <= 3 && !works(h, 'tower')) { h.sup = clamp(h.sup - 1); h.pop = clamp(h.pop - 1); out.push(`${w.raid}. The walls don't hold: Supplies -1, Population -1.`); }
        else { h.mor = clamp(h.mor + 1); out.push(`${w.raid}, but the defenders drive them off. Morale +1.`); } break;
      case 2: if (works(h, 'clinic')) out.push(`A sickness goes around, but the ${fname(g, 'clinic')} keeps everyone alive.`);
        else { h.pop = clamp(h.pop - 1); out.push('A sickness spreads through the holdfast. Population -1.'); } break;
      case 3: if (h.sup >= 2) { h.pop = clamp(h.pop + 1); h.sup = clamp(h.sup - 1); out.push('Survivors arrive at the gates, and the holdfast takes them in. Population +1, Supplies -1.'); }
        else { h.mor = clamp(h.mor - 1); out.push('Survivors arrive at the gates, but there isn\'t food to share and they are turned away. Morale -1.'); } break;
      case 4: h.sup = clamp(h.sup + 1); out.push('A good harvest. Supplies +1.'); break;
      case 5: out.push('An envoy offers an alliance. The holdfast keeps its own counsel for now, so no new enemies either.'); break;
      case 6: { const ok = await rollCheck(g, 'Investigation check', 15);
        if (ok) out.push(`${w.leak} threatens the stores, and the party finds it and seals it in time.`); else { h.sup = clamp(h.sup - 1); out.push(`${w.leak} spoils some stores before anyone finds it. Supplies -1.`); } } break;
      case 7: { const roles = ['mechanic', 'healer', 'scout', 'smith', 'cook', 'trader'], role = roles[rnd(roles.length) - 1]; h.npc = (h.npc || []).concat(role).slice(-6); out.push(`A skilled ${role} asks to stay, and the holdfast gains a useful hand.`); } break;
      case 8: h.mor = clamp(h.mor + 1); out.push('The people hold a festival. Morale +1.'); break;
      case 9: if (works(h, 'tower')) out.push(`${w.storm}. The ${fname(g, 'tower')} gives warning and nothing is lost.`);
        else { h.def = clamp(h.def - 1); out.push(`${w.storm} and tears at the walls. Defense -1.`); } break;
      case 10: h.sup = clamp(h.sup + 1); out.push(`${w.walker} (Supplies +1, and trouble is sure to follow).`); break;
      case 11: { const ks = Object.keys(h.fac).filter(k => works(h, k));
        if (ks.length) { const k = ks[rnd(ks.length) - 1]; h.broken = h.broken || {}; h.broken[k] = 1; out.push(`A saboteur damages the ${fname(g, k)}. It stops working until it is repaired for half its cost.`); }
        else out.push('A saboteur sneaks in, but finds nothing worth breaking yet.'); } break;
      default: { const c = earn(g, 300); h.mor = clamp(h.mor + 1); out.push(`A trade caravan makes the holdfast a regular stop: 300 gp to ${c.name} and Morale +1.`); }
    }
  }
  async function season() {
    const g = G(); if (!active(g) || fight(g) || !g.hold || !due(g)) return false;
    const h = g.hold, w = wd(g), out = [];
    h.season = (+h.season || 0) + 1;
    // 1. upkeep
    const need = works(h, 'power') ? Math.ceil(h.pop / 2) : h.pop, have = fuelCount(g);
    if (need > 0 && have >= need) { burnFuel(g, need); out.push(`Upkeep: ${need} ${need === 1 ? w.fuel : w.fuels} burned.`); }
    else if (need > 0) { burnFuel(g, have); const k = h.sup >= h.mor ? 'sup' : 'mor'; h[k] = clamp(h[k] - 1); out.push(`Upkeep: the party is ${need - have} ${w.fuels} short, so ${k === 'sup' ? 'Supplies' : 'Morale'} drops by 1.`); }
    // 2. the build is the player's, any time this season
    // 3. event
    await event(g, out);
    if (works(h, 'market')) { const gp = (rnd(6) + rnd(6)) * 10, c = earn(g, gp); out.push(`The ${fname(g, 'market')} earns ${gp} gp in trade for ${c.name}.`); }
    // 4. growth
    if (h.sup >= h.pop && h.mor >= h.pop && h.pop < 10) { h.pop = clamp(h.pop + 1); out.push('With food and spirits high, more people come to stay. Population +1.'); }
    h.lastDay = day(g); h.lastN = turns();
    h.log = (h.log || []).concat(`Season ${h.season}: ` + out.join(' ')).slice(-4);
    await save(g, true);
    await say(`🏰 Season ${h.season} at ${h.name}. ${out.join(' ')} ${scoreLine(h)}.`);
    await miles(g);
    return true;
  }
  async function miles(g) {
    const h = g.hold, m = h.miles = h.miles || {}, w = wd(g), lines = [];
    if (h.pop >= 5 && !m.town) { m.town = 1; lines.push(`${h.name} is a town now. Factions send people to stay for good.`); }
    if (h.pop >= 8 && !m.city) { m.city = 1; lines.push(`${h.name} becomes a city, ${w.city}.`); }
    if (h.def >= 8 && !m.siege) { m.siege = 1; lines.push(`${h.name} could now hold out against a siege by a demon of CR 15 or lower.`); }
    if (h.mor >= 10 && !m.love) { m.love = 1; lines.push(`The people of ${h.name} would follow the party anywhere.`); }
    if (lines.length) { await save(g, true); await say('🏆 ' + lines.join(' ')); }
  }
  const scoreLine = h => SC.map(s => `${s[1]} ${h[s[0]]}`).join(', ');

  async function save(g, chars) { try { await H().saveGame(chars ? { hold: g.hold, chars: g.chars } : { hold: g.hold }); } catch (e) {} chip(); }
  async function say(t) { try { await H().post('sys', '🏰 Holdfast', t); } catch (e) {} }

  /* ---------- the DM's prompt ---------- */
  function line(g) {
    const h = g && g.hold; if (!h) return '';
    const f = Object.keys(h.fac).map(k => fname(g, k) + (built(h, k) > 1 ? ' x' + built(h, k) : '') + ((h.broken || {})[k] ? ' (broken)' : '')).join(', ') || 'none yet';
    return `HOLDFAST: the party's home base ${h.name}, near ${h.near}. ${scoreLine(h)} (0-10). Facilities: ${f}.${(h.npc || []).length ? ' Settlers of note: ' + h.npc.join(', ') + '.' : ''}${works(h, 'shop') ? ' Crafting and repairs there cost half.' : ''} Bring it in when the party goes home or hears news from it.\n`;
  }
  function wrap(fn) {
    if (typeof fn !== 'function' || fn.holdfast) return fn;
    const w = async function () {
      try {
        const m = arguments[0] && arguments[0][0], g = G();
        if (m && typeof m.content === 'string' && m.content.includes('STORY SO FAR:') && g && g.hold) {
          const ln = line(g), t = ln ? m.content.replace(/\nSCENE: [^\n]*\n/, x => x + ln) : m.content;
          if (t !== m.content) { const a = Array.from(arguments); a[0] = [Object.assign({}, m, { content: t })].concat(a[0].slice(1)); return await fn.apply(this, a); }
        }
      } catch (e) {}
      return await fn.apply(this, arguments);
    };
    w.holdfast = true; return w;
  }
  function hook() {
    const s = S(); if (!s || s.__holdfast) return !!(s && s.__holdfast);
    if (typeof s.sample !== 'function') return false;
    const d = Object.getOwnPropertyDescriptor(s, 'sample');
    try {
      if (d && d.get) { let last = null, wrapped = null; Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { const f = d.get.call(s); if (f !== last) { last = f; wrapped = wrap(f); } return wrapped; }, set(v) { if (d.set) d.set.call(s, v); } }); }
      else { let fn = wrap(s.sample); Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { return fn; }, set(v) { fn = wrap(v); } }); }
    } catch (e) { return false; }
    s.__holdfast = true; return true;
  }
  (function tryHook(n) { if (hook() || n > 200) return; setTimeout(() => tryHook(n + 1), 100); })(0);

  /* ---------- the chip and sheet ---------- */
  function chip() {
    const g = G(), bar = document.querySelector('[aria-label="Quick tools"]');
    const old = document.getElementById('hfChip');
    if (!bar || !active(g) || fight(g)) { if (old) old.remove(); return; }
    const txt = g.hold ? (due(g) ? '🏰 Holdfast: new season' : '🏰 Holdfast') : '🏰 Found a holdfast';
    if (old && old.parentNode === bar && old.textContent === txt) return;
    if (old) old.remove();
    const b = document.createElement('button'); b.id = 'hfChip'; b.className = 'chip'; b.type = 'button'; b.textContent = txt; b.setAttribute('data-hf', 'open');
    bar.appendChild(b);
  }
  function sheetHTML(g) {
    const h = g.hold;
    if (!h) return `<b>🏰 Found a holdfast</b><p>Build a home base the party can come back to: walls, a ${esc(fname(g, 'shop'))}, a ${esc(fname(g, 'market'))}, people who count on you, and raids to hold off. It costs nothing to found. Each season you build one facility, pay upkeep in ${esc(wd(g).fuels)}, and something happens.</p>
      <label for="hfName">Name</label><input id="hfName" maxlength="40" placeholder="The Holdfast" style="width:100%"><div class="hfBtns"><button class="pri" data-hf="found">Found it here</button><button data-hf="close">Close</button></div>`;
    const bar = s => `<div class="hfSc"><span>${s[2]} ${s[1]}</span><span class="hfBar"><i style="width:${h[s[0]] * 10}%"></i></span><b>${h[s[0]]}</b></div>`;
    const fac = f => { const k = f[0], n = built(h, k), br = (h.broken || {})[k], why = canBuild(g, k);
      const btn = br ? `<button class="chip" data-hf="fix" data-k="${k}">Repair ${Math.ceil(f[3] / 2)} gp</button>` : n >= f[4] ? '<span class="muted">Built</span>' : `<button class="chip" data-hf="build" data-k="${k}" ${why ? 'disabled title="' + esc(why) + '"' : ''}>Build ${f[3]} gp</button>`;
      return `<div class="hfRow"><div><b>${esc(fname(g, k))}</b>${n > 1 ? ' ×' + n : ''}${br ? ' <span class="hfBad">broken</span>' : ''}<br><span class="muted">${esc(f[5])}</span></div>${btn}</div>`; };
    const fuel = fuelCount(g), need = works(h, 'power') ? Math.ceil(h.pop / 2) : h.pop;
    return `<b>🏰 ${esc(h.name)}</b> <span class="muted">near ${esc(h.near)} · season ${h.season}</span>
      ${SC.map(bar).join('')}
      <p>Next season: <b>${esc(untilNext(g))}</b>. Upkeep ${need} ${esc(need === 1 ? wd(g).fuel : wd(g).fuels)} (the party has ${fuel}). Party gold: ${Math.floor(partyCp(g) / 100)} gp.${h.builtAt === h.season ? ' This season\'s build is done.' : ' One build this season.'}${h.builtAt !== h.season && partyCp(g) < 30000 ? ' The cheapest build costs 300 gp.' : ''}${fuel < need ? ' Short on ' + esc(wd(g).fuels) + ': Supplies or Morale drops at the turn of the season.' : ''}</p>
      ${due(g) ? '<div class="hfBtns"><button class="pri" data-hf="season">🗓️ Run the season</button></div>' : ''}
      ${(h.log || []).length ? `<p class="muted">${esc(h.log[h.log.length - 1])}</p>` : ''}
      <div class="hfList">${FAC.map(fac).join('')}</div><div class="hfBtns"><button data-hf="close">Close</button></div>`;
  }
  function sheet() {
    const g = G(); if (!active(g)) return;
    let el = document.getElementById('hfPop');
    if (!el) { el = document.createElement('div'); el.id = 'hfPop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Holdfast'); document.body.appendChild(el); }
    el.innerHTML = `<div class="hfBox">${sheetHTML(g)}</div>`;
  }
  document.addEventListener('click', async ev => {
    const b = ev.target.closest && ev.target.closest('[data-hf]'); if (!b) return;
    const k = b.getAttribute('data-hf'), pop = document.getElementById('hfPop');
    if (k === 'open') { sheet(); return; }
    if (k === 'close') { if (pop) pop.remove(); return; }
    if (b.disabled) return;
    b.disabled = true;
    if (k === 'found') { const n = (document.getElementById('hfName') || {}).value; if (pop) pop.remove(); await found(n); return; }
    if (k === 'build') { await build(b.getAttribute('data-k')); if (document.getElementById('hfPop')) sheet(); return; }
    if (k === 'fix') { await repair(b.getAttribute('data-k')); if (document.getElementById('hfPop')) sheet(); return; }
    if (k === 'season') { if (pop) pop.remove(); await season(); }
  });
  let tmr = 0;
  const mo = new MutationObserver(() => { if (tmr) return; tmr = setTimeout(() => { tmr = 0; try { chip(); } catch (e) {} }, 300); });
  (function start() { if (document.body) mo.observe(document.body, { childList: true, subtree: true }); else setTimeout(start, 100); })();

  const css = document.createElement('style');
  css.textContent = `#hfPop{position:fixed;inset:0;z-index:9000;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.35)}
#hfPop .hfBox{width:min(480px,94vw);max-height:86vh;overflow:auto;margin:0 0 6vh;padding:14px 16px;border-radius:14px;background:var(--panel,#fff);color:var(--ink,#111);border:1px solid var(--line,#999);box-shadow:0 8px 30px rgba(0,0,0,.3)}
#hfPop p{font-size:13.5px;margin:8px 0}.hfSc{display:flex;align-items:center;gap:8px;font-size:13.5px;margin:4px 0}.hfSc span:first-child{width:110px}
.hfBar{flex:1;height:8px;border-radius:4px;background:rgba(127,127,127,.25);overflow:hidden}.hfBar i{display:block;height:100%;background:#2e7d4f}
.hfRow{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-top:1px solid var(--line,#ddd);font-size:13.5px}.hfRow>div{flex:1;min-width:0}.hfRow .chip{flex:none;min-height:40px;white-space:nowrap}
.hfBad{color:#b3261e;font-weight:600}.hfBtns{display:flex;gap:8px;margin-top:10px}.hfBtns button{min-height:40px;padding:6px 14px}#hfPop input{min-height:40px;font-size:16px;margin-top:4px}`;
  (document.head || document.documentElement).appendChild(css);

  W.gocHoldfast = { found, build, repair, season, line, due, FAC, _t: { event, canBuild, fuelCount, pay } };
})();
