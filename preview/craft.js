/* Crafting table (Claude Duet, 2026-12-14). Jonathan asked for a crafting table that shows what the hero's materials can make,
   a crafting skill whose level unlocks a bigger grid (3x3, 3x4 at level 3, 4x4 at level 6, and on), experiments that find
   recipes nobody lists, blueprints to find, and better crafting for Artificers.
   Book rules: "Crafting Tables, Training and Attunement" (player's guides: Bench Recipes, Crafting Skill, The Crafting Grid,
   Experiments, Blueprints, Artificers at the Table, Artificer Workshop) and "Running Crafting Tables" (GM's guides: Hidden
   Recipes, Blueprints and Experiments).

   What lives here:
   - window.gocBench: the table screen (open), and the crafting engine the Auto craft mode and the craft queue use.
   - window.gocCraft: replaces auto.js's version (same shape: recipes() and craft(name)), now with the skill, the grid and the
     Artificer rules, so the 🔨 craft queue and Auto craft follow the same rules as the table.
   Per hero, c.craft = { lv, xp, known: [hidden recipe names], tried: [mixes that made nothing] } is saved with the hero.
   index.html lends its names through window.gocHost (see the top of its big script block); nothing here is a global of its. */
(function () {
  'use strict';
  let S, G, esc, gItems, gmode, MB, book, post, note, render, invParse, invNorm, invAdd, mod, eqSave, eqState, COINRE, isGod, invIcon, invCat;
  function bind() {
    if (S) return true;
    const h = window.gocHost; if (!h) return false;
    try { ({ S, G, esc, gItems, gmode, MB, book, post, note, render, invParse, invNorm, invAdd, mod, eqSave, eqState, COINRE, isGod, invIcon, invCat } = h); } catch (e) { S = null; return false; }
    return !!S;
  }
  const W = window;
  const nn = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const sing = w => /(ch|sh|x|ss|zz|ns)es$/.test(w) ? w.slice(0, -2) : /ies$/.test(w) ? w.slice(0, -3) + 'y' : /(ss|us|is|ns)$/.test(w) ? w : w.replace(/s$/, '');
  const matKey = s => nn(String(s || '').replace(/[×x]\s*\d+\s*$/i, '').replace(/^\d+\s+/, '').replace(/^portions? of /i, '')).replace(/(\w+)$/, w => sing(w));
  const d20 = () => 1 + Math.floor(Math.random() * 20);
  const wait = ms => new Promise(r => setTimeout(r, ms));

  /* ---------- the skill ---------- */
  const MAXLV = 20;
  const GRIDS = [[18, 6, 6], [15, 5, 6], [12, 5, 5], [9, 4, 5], [6, 4, 4], [3, 3, 4], [1, 3, 3]];   // [from level, columns, rows]
  const gridOf = lv => { for (const [l, c, r] of GRIDS) if (lv >= l) return { cols: c, rows: r, n: c * r }; return { cols: 3, rows: 3, n: 9 }; };
  const xpAt = L => 20 * L * (L - 1);                     // crafting XP needed to reach level L (book: 40, 120, ... 7,600)
  const nextGridLv = lv => { for (const [l] of GRIDS.slice().reverse()) if (l > lv) return l; return 0; };
  const lvForUnits = n => { for (const [l, c, r] of GRIDS.slice().reverse()) if (c * r >= n) return l; return 99; };
  const isArt = c => /artificer/i.test((c && c.cls) || '');
  function skill(c) {
    const k = c.craft && typeof c.craft === 'object' ? c.craft : (c.craft = { lv: 1, xp: 0, known: [], tried: [] });
    k.lv = Math.max(1, Math.min(MAXLV, +k.lv || 1)); k.xp = Math.max(0, +k.xp || 0);
    k.known = Array.isArray(k.known) ? k.known : []; k.tried = Array.isArray(k.tried) ? k.tried : [];
    if (isArt(c) && k.lv < 3) { k.lv = 3; k.xp = Math.max(k.xp, xpAt(3)); }   // Artificers: "Bench born", start at crafting level 3
    return k;
  }
  function addXP(c, n) {
    const k = skill(c); k.xp += Math.max(0, Math.round(n)); const was = k.lv;
    while (k.lv < MAXLV && k.xp >= xpAt(k.lv + 1)) k.lv++;
    return k.lv > was ? k.lv : 0;
  }
  const checkBonus = lv => Math.floor(lv / 4);           // +1 at 4, 8, 12, 16, 20
  const profOf = lv => 2 + Math.floor((Math.max(1, +lv || 1) - 1) / 4);
  const ABIL = { Strength: 'str', Dexterity: 'dex', Constitution: 'con', Intelligence: 'int', Wisdom: 'wis', Charisma: 'cha' };

  /* ---------- recipes from the books ---------- */
  const CACHE = {};
  const books = (g, which) => { const b = MB(g, which); return Array.isArray(b) ? b : [b]; };
  function parseTable(x, head, kind) {
    const out = [], at = x.indexOf('### ' + head);
    if (at < 0) return out;
    for (const line of x.slice(at).split('\n').slice(1)) {
      if (/^###? /.test(line)) break;
      const m = line.match(/^\| (.+?) \| (.+?) \| (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) \| (\d+) \| (\d+) \| (.+?)\s*$/);
      if (!m) continue;
      const pm = m[1].match(/^(.*?)\s*\((.*)\)\s*$/);
      const mats = m[2].split(';').map(s => s.trim().match(/^(\d+)\s+(.+)$/)).filter(Boolean).map(mm => ({ qty: +mm[1], name: mm[2].trim(), key: matKey(mm[2]) }));
      out.push({
        name: (pm ? pm[1] : m[1]).trim(), full: m[1].trim(), note: pm ? pm[2] : '', ability: m[3], dc: +m[4], hours: +m[5],
        value: m[6].trim(), gp: +(m[6].replace(/,/g, '').match(/\d+/) || [0])[0], kind, mats, units: mats.reduce((s, q) => s + q.qty, 0)
      });
    }
    return out;
  }
  async function allRecipes(g) {
    const key = g.world + '/' + gmode(g);
    if (CACHE[key]) return CACHE[key];
    const out = [], seen = {};
    const add = r => { const k = nn(r.name); if (!seen[k]) { seen[k] = 1; out.push(r); } };
    for (const [which, tabs] of [['pg', [['Bench Recipes', 'bench'], ['Artificer Workshop', 'workshop']]], ['gm', [['Hidden Recipes', 'hidden']]]]) {
      for (const b of books(g, which)) {
        let d; try { d = await book(b); } catch (e) { continue; }
        for (const sec of d || []) for (const [h, kind] of tabs) if ((sec.x || '').includes('### ' + h)) parseTable(sec.x, h, kind).forEach(add);
      }
    }
    if (out.length) CACHE[key] = out;
    return out;
  }
  const knows = (c, r) => r.kind === 'bench' || (r.kind === 'workshop' && isArt(c)) || (r.kind === 'hidden' && skill(c).known.some(n => nn(n) === nn(r.name)));

  /* ---------- the hero's materials ---------- */
  // gear the books name plainly, but the Machine Age kit renames (a dagger is a Shiv, a shield a Stop-sign shield)
  const ALIAS = { dagger: /\b(dagger|shiv)\b/, shield: /\bshield\b/, 'leather armor': /\b(leather armor|biker leathers)\b/, spear: /\bspear\b/ };
  const fits = (mk, ik, name) => ik === mk || ik.startsWith(mk + ' ') || (ALIAS[mk] ? ALIAS[mk].test(String(name || '').toLowerCase()) : false);
  // what the hero can put on the table: every item but coins, less one of each thing equipped
  function pantry(c) {
    const by = {}, list = [];
    for (const t of gItems(c)) {
      if (!t || COINRE.test(t)) continue;
      const p = invParse(t), k = matKey(p.name);
      if (!by[k]) { by[k] = { key: k, name: p.name, q: 0, raw: t }; list.push(by[k]); }
      by[k].q += p.q || 1;
    }
    try { for (const v of Object.values(eqState(c) || {})) { if (!v) continue; const k = matKey(invParse(v).name); if (by[k]) by[k].q--; } } catch (e) {}
    return list.filter(x => x.q > 0);
  }
  function haveFor(P, m) { return P.filter(x => fits(m.key, x.key, x.name)).reduce((s, x) => s + x.q, 0); }
  function makeable(c, r, P) { P = P || pantry(c); return Math.min(...r.mats.map(m => Math.floor(haveFor(P, m) / m.qty))); }
  // take a recipe's materials out of the pack (exact matches first, then renamed gear)
  function takeMats(c, r) {
    let L = gItems(c);
    for (const m of r.mats) {
      let need = m.qty;
      for (const pass of [0, 1]) {
        L = L.map(t => {
          if (!need || !t || COINRE.test(t)) return t;
          const p = invParse(t), k = matKey(p.name);
          if (pass === 0 ? k !== m.key : !fits(m.key, k, p.name)) return t;
          const q = p.q || 1, use = Math.min(q, need); need -= use;
          if (q - use <= 0) return null;
          const base = p.name.replace(/^portions? of /i, '');
          return base + (p.stats || p.note ? ' (' + (p.stats || p.note) + ')' : '') + (q - use > 1 ? ' ×' + (q - use) : '');
        }).filter(Boolean);
      }
    }
    c.inv = invNorm(L.join('; '));
  }
  // a grid's contents as a sorted mix, so the same mix in any order is one mix
  const mixOf = cells => { const by = {}; for (const k of cells) if (k) by[k] = (by[k] || 0) + 1; return by; };
  const mixSig = mix => Object.keys(mix).sort().map(k => mix[k] + ' ' + k).join('; ');
  function matches(mix, r, P) {
    const names = {}; for (const x of P || []) names[x.key] = x.name;
    const total = Object.values(mix).reduce((s, n) => s + n, 0);
    if (total !== r.units) return false;
    const used = {};
    for (const m of r.mats) {
      let got = 0;
      for (const k of Object.keys(mix)) if (!used[k] && fits(m.key, k, names[k] || k)) { got += mix[k]; used[k] = 1; }
      if (got !== m.qty) return false;
    }
    return Object.keys(mix).every(k => used[k]);
  }
  // how a mix compares with a recipe: units that belong, units missing, units extra
  function closeness(mix, r, P) {
    const names = {}; for (const x of P || []) names[x.key] = x.name;
    let inR = 0, missing = 0; const used = {};
    for (const m of r.mats) {
      let got = 0;
      for (const k of Object.keys(mix)) if (!used[k] && fits(m.key, k, names[k] || k)) { got += mix[k]; used[k] = 1; }
      inR += Math.min(got, m.qty); missing += Math.max(0, m.qty - got);
    }
    const total = Object.values(mix).reduce((s, n) => s + n, 0);
    return { inR, missing, extra: total - inR, total };
  }
  function hint(c, mix, list, P, grid) {
    const art = isArt(c);
    let best = null;
    for (const r of list) {
      if (r.kind !== 'hidden' || knows(c, r) || r.units > grid.n) continue;
      const k = closeness(mix, r, P);
      const score = k.inR / Math.max(k.total, r.units);
      if (!best || score > best.score) best = Object.assign({ score, r }, k);
    }
    if (!best || best.inR === 0) return { t: "That's just a pile of parts.", near: 0 };
    if (best.extra === 0 && best.missing > 0) return { t: "You're onto something. It wants more." + (art ? ' (' + best.missing + ' more unit' + (best.missing > 1 ? 's' : '') + ')' : ''), near: 2 };
    if (best.missing === 0 && best.extra > 0) return { t: 'Too much in there.' + (art ? ' (' + best.extra + ' unit' + (best.extra > 1 ? 's' : '') + ' too many)' : ''), near: 2 };
    if (best.inR * 2 >= best.total) return { t: "Close, but something's off." + (art ? ' (' + best.missing + ' missing, ' + best.extra + ' extra)' : ''), near: 1 };
    return { t: "That's just a pile of parts.", near: 0 };
  }

  /* ---------- where the hero is ---------- */
  const hasTools = c => gItems(c).some(t => !COINRE.test(t) && /\b(tools?|kit)\b/i.test(t) && !/explorer'?s pack/i.test(t));
  async function place(g, c) {
    const inFight = !!((g.init || []).length || (g.options || []).some(o => /^(press the attack|fall back)$/i.test(String(o))));
    if (inFight) return { ok: false, why: 'Finish the fight first.' };
    let town = { ok: false, town: '' };
    try { if (W.gocAuto && W.gocAuto.atTown) town = (await W.gocAuto.atTown(g)) || town; } catch (e) {}
    if (town.ok) return { ok: true, table: true, where: 'At the crafting table' + (town.town ? ' in ' + town.town : '') };
    if (isArt(c)) return { ok: true, table: false, where: 'In the field, with your artificer\'s kit (no disadvantage)' };
    if (hasTools(c)) return { ok: true, table: false, dis: true, where: 'In the field with your tools: checks have disadvantage' + (town.town ? '. The table is in ' + town.town : '') };
    return { ok: false, why: 'The crafting table is in ' + (town.town || 'town') + '. Out here you need tools (any kit) to craft.', where: 'No table here' };
  }

  /* ---------- one try ---------- */
  function roll(c, r, opts) {
    const k = skill(c), art = isArt(c);
    const st = c.stats || {};
    let ab = r.ability, m = mod(st[ABIL[r.ability]] || 10);
    if (art) { const mi = mod(st.int || 10); if (mi > m) { m = mi; ab = 'Intelligence'; } }
    const pb = profOf(c.level) * (art ? 2 : 1), cb = checkBonus(k.lv);
    const adv = !!opts.adv, dis = !!opts.dis && !adv;
    const a = d20(), b = (adv || dis) ? d20() : a, die = adv ? Math.max(a, b) : dis ? Math.min(a, b) : a;
    const dc = r.dc + (opts.experiment ? 2 : 0), tot = die + m + pb + cb;
    const how = (adv ? ' with advantage' : dis ? ' with disadvantage' : '');
    return { ok: tot >= dc, tot, dc, ab, txt: ab + ' ' + tot + ' vs DC ' + dc + how };
  }
  async function saveHero(c) { try { await eqSave(c); } catch (e) {} }
  // one attempt at a known recipe (the table's Craft button, the queue and Auto all come here)
  async function makeOnce(c, r, where, opts) {
    opts = opts || {};
    const k = skill(c), grid = gridOf(k.lv);
    if (r.units > grid.n) return { stop: r.name + ' needs ' + r.units + ' squares; your grid has ' + grid.n + '. Crafting level ' + lvForUnits(r.units) + ' unlocks it.' };
    if (makeable(c, r) <= 0) return { stop: 'Out of materials for ' + r.name + ' (needs ' + r.mats.map(m => m.qty + ' ' + m.name).join(', ') + ').' };
    const exp = !!opts.experiment, R = roll(c, r, { experiment: exp, adv: exp && isArt(c), dis: where && where.dis });
    let line, up = 0, made = false;
    if (R.ok) {
      takeMats(c, r); c.inv = invAdd(c.inv, r.full); made = true;
      let xp = r.dc + 2 * Math.min(24, r.hours);
      if (exp) { k.known.push(r.name); xp += 2 * r.dc; }
      up = addXP(c, xp);
      line = exp
        ? c.name + ' experiments at the table and it works: ' + r.name + '! A new recipe, learned for good (' + R.txt + ', ' + r.hours + ' h). +' + xp + ' crafting XP.'
        : c.name + ' makes ' + r.name + (where && !where.table ? ' in the field' : ' at the crafting table') + ' (' + R.txt + ', ' + r.hours + ' h). +' + xp + ' crafting XP.';
    } else {
      up = addXP(c, 2);
      line = exp
        ? c.name + ' works the mix for ' + r.hours + ' h. It almost holds, and then it doesn\'t (' + R.txt + '). That mix is something real: try it again. The materials are kept. +2 crafting XP.'
        : c.name + ' works on ' + r.name + ' for ' + r.hours + ' h, but it does not come together (' + R.txt + '). The materials are kept. +2 crafting XP.';
    }
    if (up) line += '\n⬆️ Crafting level ' + up + '!' + (gridOf(up).n > grid.n ? ' The grid grows to ' + gridOf(up).cols + ' × ' + gridOf(up).rows + '.' : '') + (checkBonus(up) > checkBonus(up - 1) ? ' +' + checkBonus(up) + ' to crafting checks.' : '');
    await saveHero(c);
    try { await post('sys', '🛠️ Crafting', line); } catch (e) {}
    return { made, line, up };
  }
  async function studyBlueprint(c, item, list) {
    const k = skill(c), grid = gridOf(k.lv), p = invParse(item);
    const sealed = /^sealed (blueprint|recipe scroll)/i.test(p.name);
    let r = null;
    if (sealed) {
      const pool = list.filter(x => x.kind === 'hidden' && !knows(c, x));
      const fit = pool.filter(x => x.units <= grid.n);
      const from = fit.length ? fit : pool;
      r = from.length ? from[Math.floor(Math.random() * from.length)] : null;
    } else {
      const want = nn(p.name.replace(/^(blueprint|recipe scroll|schematic)\s*(for|:|-)?\s*/i, ''));
      r = list.find(x => nn(x.name) === want) || list.find(x => want && (nn(x.name).includes(want) || want.includes(nn(x.name))));
    }
    // use the item up
    const L = gItems(c); const i = L.indexOf(item);
    if (r && knows(c, r) && !sealed) return { line: c.name + ' already knows how to make ' + r.name + '.' };
    if (i >= 0) { const q = p.q || 1; if (q > 1) L[i] = p.name + (p.stats || p.note ? ' (' + (p.stats || p.note) + ')' : '') + (q - 1 > 1 ? ' ×' + (q - 1) : ''); else L.splice(i, 1); c.inv = invNorm(L.join('; ')); }
    let line;
    if (!r) { c.inv = invAdd(c.inv, '25 gp'); line = c.name + ' breaks the seal: a recipe ' + c.name + ' already knows. The bench master buys the paper for 25 gp.'; }
    else {
      if (r.kind === 'hidden') k.known.push(r.name);
      const xp = 10 + r.dc, up = addXP(c, xp);
      line = c.name + ' studies the ' + (sealed ? 'sealed ' : '') + (/scroll/i.test(p.name) ? 'scroll' : 'blueprint') + ' for an hour and learns ' + r.name + ' (' + r.mats.map(m => m.qty + ' ' + m.name).join(', ') + ').' +
        (r.units > grid.n ? ' It needs ' + r.units + ' squares, so it waits for crafting level ' + lvForUnits(r.units) + '.' : '') + ' +' + xp + ' crafting XP.' + (up ? '\n⬆️ Crafting level ' + up + '!' : '');
    }
    await saveHero(c);
    try { await post('sys', '🛠️ Crafting', line); } catch (e) {}
    return { line, r };
  }
  const isBlueprint = t => /^(sealed )?(blueprint|recipe scroll|schematic)\b/i.test(invParse(t).name);

  /* ---------- the screen ---------- */
  const UI = { cid: null, cells: [], qty: 1, tab: 'ready', msg: '' };
  let busy = false;
  function heroOf(g, c) { if (c) return c; const mine = g.chars.filter(x => x.ctrl === S.uid); return mine.find(x => x.name === g.hero) || mine[0] || g.chars.find(x => x.name === g.hero) || g.chars[0]; }
  function pop(html) {
    let p = document.getElementById('benchPop');
    if (!p) { p = document.createElement('div'); p.id = 'benchPop'; document.body.appendChild(p); }
    p.innerHTML = html ? `<div class="bnback" data-bn="close"></div><div class="invsheet bnsheet" role="dialog" aria-label="Crafting table">${html}</div>` : '';
  }
  function icon(name, sz) { try { return invIcon(invCat(name), 0, sz || 22); } catch (e) { return ''; } }
  const short = s => { s = String(s); return s.length > 14 ? s.slice(0, 13) + '…' : s; };
  async function draw() {
    if (!bind()) return;
    const g = G(); if (!g) return pop('');
    const c = g.chars.find(x => x.id === UI.cid) || heroOf(g); if (!c) return pop('');
    UI.cid = c.id;
    const k = skill(c), grid = gridOf(k.lv), list = await allRecipes(g), P = pantry(c), where = await place(g, c), art = isArt(c);
    if (UI.cells.length !== grid.n) UI.cells = UI.cells.slice(0, grid.n).concat(Array(Math.max(0, grid.n - UI.cells.length)).fill(null));
    // drop units the hero no longer has
    const left = {}; for (const x of P) left[x.key] = x.q;
    UI.cells = UI.cells.map(key => key && left[key] > 0 ? (left[key]--, key) : null);
    const mix = mixOf(UI.cells), placed = UI.cells.filter(Boolean).length;
    const match = placed ? list.find(r => matches(mix, r, P)) : null;
    const nm = {}; for (const x of P) nm[x.key] = x.name;
    const lo = xpAt(k.lv), hi = k.lv >= MAXLV ? lo : xpAt(k.lv + 1), pct = k.lv >= MAXLV ? 100 : Math.round(100 * (k.xp - lo) / Math.max(1, hi - lo));
    const ng = nextGridLv(k.lv);
    const known = list.filter(r => knows(c, r));
    const rows = known.map(r => ({ r, have: makeable(c, r, P), fit: r.units <= grid.n }));
    const ready = rows.filter(x => x.fit && x.have > 0), missing = rows.filter(x => x.fit && x.have <= 0), locked = rows.filter(x => !x.fit);
    const workshopLocked = art ? [] : list.filter(r => r.kind === 'workshop');
    const hiddenAll = list.filter(r => r.kind === 'hidden'), found = hiddenAll.filter(r => knows(c, r)).length;
    const bps = gItems(c).filter(t => !COINRE.test(t) && isBlueprint(t));
    const tab = UI.tab;
    let status;
    if (!placed) status = '<span class="muted">Pick a recipe below to fill the grid, or tap your materials to try your own mix.</span>';
    else if (match && knows(c, match)) status = `<b>${esc(match.name)}</b> <span class="muted">· ${esc(match.ability)} DC ${match.dc} · ${match.hours} h · ${esc(match.value)}</span>`;
    else if (match && match.kind === 'workshop') status = '<b>Artificer work.</b> <span class="muted">Only an artificer knows how to put this together.</span>';
    else status = `<b>Unknown mix</b> <span class="muted">· ${placed} unit${placed > 1 ? 's' : ''}. Work it to experiment${art ? ' (advantage)' : ''}.</span>`;
    const canGo = where.ok && placed && !(match && match.kind === 'workshop' && !art) && !busy;
    const goLabel = !placed ? 'Craft' : match && knows(c, match) ? 'Craft' : '🧪 Experiment';
    const recRow = x => {
      const r = x.r, P2 = P;
      return `<button class="bnrec ${x.have > 0 && x.fit ? 'ok' : ''}" data-bn="pick" data-name="${esc(r.name)}" ${x.fit ? '' : 'aria-disabled="true"'}>
        <span class="bnrn">${icon(r.name, 22)} <b>${esc(r.name)}</b>${r.kind === 'hidden' ? ' <span class="bntag">found</span>' : r.kind === 'workshop' ? ' <span class="bntag">artificer</span>' : ''}${x.fit && x.have > 0 ? ` <span class="bnhave">×${x.have}</span>` : ''}</span>
        <span class="bnmats">${r.mats.map(m => { const h = haveFor(P2, m); return `<span class="${h >= m.qty ? 'g' : 'b'}">${m.qty} ${esc(m.name)}${h < m.qty ? ' (' + h + ')' : ''}</span>`; }).join(' · ')}</span>
        <span class="bnmeta">${esc(r.ability)} DC ${r.dc} · ${r.hours} h · ${esc(r.value)}${x.fit ? '' : ' · needs crafting level ' + lvForUnits(r.units) + ' (' + r.units + ' squares)'}</span>
        ${r.note ? `<span class="bnnote">${esc(r.note)}</span>` : ''}</button>`;
    };
    const tabs = [['ready', 'Ready', ready.length], ['missing', 'Missing parts', missing.length], ['locked', 'Bigger grid', locked.length + workshopLocked.length]];
    const shown = tab === 'missing' ? missing : tab === 'locked' ? locked : ready;
    pop(`<div class="bnhead"><h3>🛠️ Crafting table</h3><button class="chip qolx" data-bn="close" aria-label="Close">✕</button></div>
      <div class="bnwho">${g.chars.filter(x => x.ctrl === S.uid || x.ctrl === 'ai').length > 1 ? `<select data-bn="who" aria-label="Who crafts">${g.chars.filter(x => x.ctrl === S.uid || x.ctrl === 'ai').map(x => `<option value="${esc(x.id)}" ${x.id === c.id ? 'selected' : ''}>${esc(x.name)}${isArt(x) ? ' (Artificer)' : ''}</option>`).join('')}</select>` : `<b>${esc(c.name)}</b>${art ? ' <span class="bntag">Artificer</span>' : ''}`}
        <span class="bnlv">Crafting level ${k.lv}${checkBonus(k.lv) ? ' · +' + checkBonus(k.lv) + ' to checks' : ''}</span></div>
      <div class="bnxp" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Crafting experience"><i style="width:${pct}%"></i></div>
      <div class="bnsub muted">${k.lv >= MAXLV ? 'Master crafter' : (k.xp - lo) + ' / ' + (hi - lo) + ' XP to level ' + (k.lv + 1)}${ng ? ' · ' + gridOf(ng).cols + ' × ' + gridOf(ng).rows + ' grid at level ' + ng : ''}</div>
      <div class="bnwhere ${where.ok ? '' : 'bad'}">${esc(where.ok ? where.where : where.why)}</div>
      <div class="bngrid" style="grid-template-columns:repeat(${grid.cols},1fr);max-width:${grid.cols * 74}px" aria-label="Crafting grid, ${grid.cols} by ${grid.rows}">${UI.cells.map((key, i) => key
        ? `<button class="bncell on" data-bn="cell" data-i="${i}" aria-label="${esc(nm[key] || key)}, tap to take out">${icon(nm[key] || key, 26)}<span>${esc(short(nm[key] || key))}</span></button>`
        : `<button class="bncell" data-bn="cell" data-i="${i}" aria-label="Empty square"></button>`).join('')}</div>
      <div class="bnstat">${status}</div>
      ${UI.msg ? `<div class="bnmsg">${esc(UI.msg)}</div>` : ''}
      <div class="bnacts"><button class="pri" data-bn="go" ${canGo ? '' : 'disabled'}>${goLabel}</button>
        ${match && knows(c, match) && makeable(c, match, P) > 1 ? `<select data-bn="qty" aria-label="How many">${[1, 2, 3, 5, 10, 20].filter(n => n <= makeable(c, match, P) || n === 1).map(n => `<option ${n === UI.qty ? 'selected' : ''}>${n}</option>`).join('')}</select>` : ''}
        <button class="chip" data-bn="clear" ${placed ? '' : 'disabled'}>Clear</button></div>
      <h4>Your materials</h4>
      <div class="bnpal">${P.length ? P.map(x => { const inG = UI.cells.filter(k2 => k2 === x.key).length, rem = x.q - inG; return `<button class="chip bnmat" data-bn="add" data-key="${esc(x.key)}" ${rem > 0 && placed < grid.n ? '' : 'disabled'} aria-label="Add one ${esc(x.name)}, ${rem} left">${icon(x.name, 18)} ${esc(x.name)} <b>${rem}</b></button>`; }).join('') : '<span class="muted">Nothing in the pack to work with. Materials come from hidden maps, salvage after fights near town, and traders.</span>'}</div>
      ${bps.length ? `<h4>Blueprints in your pack</h4><div class="bnpal">${bps.map(t => `<button class="chip pri" data-bn="study" data-item="${esc(t)}" ${where.ok && !busy ? '' : 'disabled'}>📜 Study: ${esc(invParse(t).name)}</button>`).join('')}</div>` : ''}
      <h4>Recipes</h4>
      <div class="bntabs" role="tablist">${tabs.map(([v, n, cnt]) => `<button class="chip ${tab === v ? 'pri' : ''}" role="tab" aria-selected="${tab === v}" data-bn="tab" data-v="${v}">${n} ${cnt}</button>`).join('')}</div>
      <div class="bnrecs">${shown.map(recRow).join('') || `<p class="muted">${tab === 'ready' ? 'Your materials don\'t cover any recipe yet. Check Missing parts to see what to gather.' : tab === 'missing' ? 'Nothing here.' : ''}</p>`}
        ${tab === 'locked' ? workshopLocked.map(r => `<div class="bnrec dim"><span class="bnrn">${icon(r.name, 22)} <b>${esc(r.name)}</b> <span class="bntag">artificers only</span></span><span class="bnmeta">${esc(r.note)}</span></div>`).join('') : ''}</div>
      <p class="muted bnfoot">Hidden recipes found: ${found} of ${hiddenAll.length}. Try new mixes to find more, or find blueprints after fights and bosses.${art ? ' As an artificer you use Intelligence, add double proficiency, and have advantage on experiments.' : ''}</p>`);
  }
  async function open(c) {
    if (!bind()) return;
    const g = G(); if (!g) return;
    if (c && c.id !== UI.cid) { UI.cid = c.id; UI.cells = []; }
    UI.msg = '';
    if (!document.querySelector('#benchPop .bnsheet')) pop('<div class="bnhead"><h3>🛠️ Crafting table</h3><button class="chip qolx" data-bn="close" aria-label="Close">✕</button></div><p class="muted">Laying out your materials…</p>');
    try { await draw(); } catch (e) { console.error('crafting table', e); pop(`<button class="chip bnx" data-bn="close" aria-label="Close">✕</button><h3 style="margin:0 0 6px">🛠️ Crafting</h3><p>The crafting table hit a problem and could not open.</p><p class="muted" style="font-size:12px">${esc(String(e && e.stack || e)).slice(0, 600)}</p>`); }
  }
  async function fillFor(name) {
    const g = G(), c = g.chars.find(x => x.id === UI.cid) || heroOf(g), list = await allRecipes(g), r = list.find(x => x.name === name); if (!r) return;
    const k = skill(c), grid = gridOf(k.lv), P = pantry(c);
    if (r.units > grid.n) { UI.msg = r.name + ' needs ' + r.units + ' squares. Crafting level ' + lvForUnits(r.units) + ' unlocks a big enough grid.'; return draw(); }
    const cells = []; let short2 = [];
    for (const m of r.mats) {
      let need = m.qty;
      for (const x of P.filter(x => x.key === m.key).concat(P.filter(x => x.key !== m.key && fits(m.key, x.key, x.name)))) {
        const used = cells.filter(k2 => k2 === x.key).length, take = Math.min(need, x.q - used);
        for (let i = 0; i < take; i++) cells.push(x.key);
        need -= Math.max(0, take);
        if (!need) break;
      }
      if (need > 0) short2.push(need + ' ' + m.name);
    }
    UI.cells = cells.concat(Array(grid.n - cells.length).fill(null));
    UI.qty = 1;
    UI.msg = short2.length ? 'Still missing: ' + short2.join(', ') + '.' : '';
    draw();
  }
  async function go() {
    if (busy) return;
    const g = G(), c = g.chars.find(x => x.id === UI.cid) || heroOf(g), list = await allRecipes(g), P = pantry(c), where = await place(g, c);
    if (!where.ok) { UI.msg = where.why; return draw(); }
    const mix = mixOf(UI.cells); if (!Object.keys(mix).length) return;
    const r = list.find(x => matches(mix, x, P));
    busy = true; UI.msg = '';
    try {
      if (r && knows(c, r)) {
        const n = Math.max(1, Math.min(+UI.qty || 1, makeable(c, r)));
        if (n > 1 && W.gocQoL && W.gocQoL.craftRun) { pop(''); busy = false; return W.gocQoL.craftRun(c, r.name, n); }
        const res = await makeOnce(c, r, where);
        UI.msg = res.stop || res.line.split('\n')[0];
      } else if (r && r.kind === 'workshop') {
        UI.msg = 'Only an artificer knows how to put that together.';
      } else if (r) {
        const res = await makeOnce(c, r, where, { experiment: true });
        UI.msg = res.stop || res.line.split('\n')[0];
      } else {
        const k = skill(c), sig = mixSig(mix), h = hint(c, mix, list, P, gridOf(k.lv));
        let xp = 0;
        if (!k.tried.includes(sig)) { k.tried.push(sig); if (k.tried.length > 300) k.tried.shift(); xp = 1; }
        const up = xp ? addXP(c, xp) : 0;
        await saveHero(c);
        const line = c.name + ' spends an hour on a new mix (' + sig + '). It makes nothing. The bench master: "' + h.t + '" The materials are kept.' + (xp ? ' +1 crafting XP.' : '') + (up ? '\n⬆️ Crafting level ' + up + '!' : '');
        try { await post('sys', '🧪 Experiment', line); } catch (e) {}
        UI.msg = 'Nothing. "' + h.t + '"';
      }
    } finally { busy = false; }
    try { render(); } catch (e) {}
    await draw();
  }
  document.addEventListener('click', async ev => {
    const t = ev.target.closest && ev.target.closest('[data-bn]');
    if (!t || !document.getElementById('benchPop') || !document.getElementById('benchPop').contains(t)) return;
    if (!bind()) return;
    const a = t.dataset.bn;
    if (a === 'close') return pop('');
    if (a === 'who' || a === 'qty') return;
    if (a === 'tab') { UI.tab = t.dataset.v; UI.msg = ''; return draw(); }
    if (a === 'pick') { if (t.getAttribute('aria-disabled') === 'true') { UI.msg = 'Your grid is too small for that one yet.'; return draw(); } return fillFor(t.dataset.name); }
    if (a === 'add') { const i = UI.cells.indexOf(null); if (i >= 0) UI.cells[i] = t.dataset.key; UI.msg = ''; return draw(); }
    if (a === 'cell') { const i = +t.dataset.i; if (UI.cells[i]) { UI.cells[i] = null; UI.msg = ''; return draw(); } return; }
    if (a === 'clear') { UI.cells = UI.cells.map(() => null); UI.msg = ''; return draw(); }
    if (a === 'go') return go();
    if (a === 'study') {
      if (busy) return; busy = true;
      try { const g = G(), c = g.chars.find(x => x.id === UI.cid) || heroOf(g); const res = await studyBlueprint(c, t.dataset.item, await allRecipes(g)); UI.msg = res.line.split('\n')[0]; } finally { busy = false; }
      try { render(); } catch (e) {}
      return draw();
    }
  });
  document.addEventListener('change', ev => {
    const t = ev.target; if (!t || !t.dataset || !document.getElementById('benchPop') || !document.getElementById('benchPop').contains(t)) return;
    if (t.dataset.bn === 'who') { UI.cid = t.value; UI.cells = []; UI.msg = ''; draw(); }
    if (t.dataset.bn === 'qty') UI.qty = +t.value || 1;
  });

  /* ---------- for Auto craft (auto.js) and the craft queue (qol.js) ---------- */
  // the recipes a hero can make here and now: known, and small enough for their grid
  async function recipesFor(g, c) {
    const list = await allRecipes(g), grid = gridOf(skill(c).lv), P = pantry(c);
    return list.filter(r => knows(c, r) && r.units <= grid.n).map(r => Object.assign({}, r, { have: makeable(c, r, P) }));
  }
  // Auto's craftOnce contract: mutate run (crafted, failed, n, loot) and return '' to go on or a reason to stop
  async function autoOnce(run, c, g) {
    const list = await recipesFor(g, c);
    let r = list.find(x => nn(x.name) === nn(run.target));
    if (!run.target) r = list.filter(x => x.have > 0).sort((x, y) => y.gp - x.gp)[0];
    if (!r) return run.target ? 'That recipe is not one ' + c.name + ' knows, or it needs a bigger grid.' : 'You have the materials for nothing you know how to make.';
    const where = await place(g, c);
    if (!where.ok) return where.why;
    const res = await makeOnce(c, r, where);
    if (res.stop) return res.stop;
    if (res.made) { run.crafted++; run.n++; run.loot.push(r.name); } else run.failed++;
    if (run.stops && gItems(c).filter(t => !COINRE.test(t)).length >= run.stops.bag) return c.name + "'s pack is full.";
    return '';
  }
  function heroNow() { const g = G(); if (!g) return null; return heroOf(g); }
  W.gocBench = {
    open: c => { if (!bind()) return; return open(c); },
    recipesFor: (g, c) => bind() ? recipesFor(g || G(), c || heroNow()) : Promise.resolve([]),
    autoOnce: (run, c, g) => bind() ? autoOnce(run, c || heroNow(), g || G()) : Promise.resolve('The game is not ready.'),
    skill: c => skill(c), gridOf, xpAt, isArt,
    _t: { matKey, matches, mixOf, mixSig, closeness, hint, parseTable, pantry, makeable, fits, lvForUnits, allRecipes, studyBlueprint, makeOnce, addXP }
  };
  // the craft queue and Auto use this; same shape as before (auto.js made the first one)
  W.gocCraft = {
    recipes: async () => { if (!bind()) return []; const g = G(), c = heroNow(); return c ? recipesFor(g, c) : []; },
    craft: async (name, who) => {
      if (!bind()) return { ok: false, made: false, why: 'The game is not ready.' };
      try { if (W.gocAuto && W.gocAuto.running && W.gocAuto.running()) return { ok: false, made: false, why: 'Auto is running.' }; } catch (e) {}
      const g = G(), c = (who && g.chars.find(x => x.name === who || x.id === who)) || heroNow();
      const run = { target: name || '', crafted: 0, failed: 0, n: 0, loot: [], stops: { bag: 999 } };
      try { const why = await autoOnce(run, c, g); try { render(); } catch (e) {} return { ok: !why, made: run.crafted > 0, why: why || '' }; }
      catch (e) { return { ok: false, made: false, why: String(e && e.message || e) }; }
    }
  };

  const css = document.createElement('style');
  css.textContent = `#benchPop .bnback{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:60}
#benchPop .bnsheet{position:fixed;left:0;right:0;bottom:0;max-height:92vh;overflow:auto;z-index:61;padding:12px 14px calc(16px + env(safe-area-inset-bottom));border-radius:16px 16px 0 0;background:var(--panel);color:var(--ink);box-shadow:0 -8px 30px rgba(0,0,0,.35)}
@media(min-width:720px){#benchPop .bnsheet{left:50%;right:auto;bottom:auto;top:50%;transform:translate(-50%,-50%);width:min(640px,94vw);border-radius:16px}}
.bnhead{display:flex;align-items:center;gap:8px}.bnhead h3{flex:1;margin:0}
.bnwho{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px}.bnwho select{width:auto;min-height:40px}.bnlv{margin-left:auto;font-weight:600}
.bnxp{height:8px;border-radius:99px;background:var(--line);overflow:hidden;margin:6px 0 2px}.bnxp i{display:block;height:100%;background:var(--acc2)}
.bnsub{font-size:12px}.bnwhere{font-size:13px;margin:6px 0;padding:6px 8px;border-radius:8px;border:1px dashed var(--line)}.bnwhere.bad{border-color:var(--bad,#c0392b);color:var(--bad,#c0392b)}
.bngrid{display:grid;gap:6px;max-width:420px;margin:8px auto}
.bncell{aspect-ratio:1;min-height:44px;min-width:0;padding:2px;border-radius:10px;border:2px dashed var(--line);background:transparent;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;cursor:pointer;color:var(--ink)}
.bncell.on{border-style:solid;border-color:var(--acc);background:color-mix(in srgb,var(--acc) 14%,transparent)}.bncell span{font-size:10px;line-height:1.1;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bnstat{font-size:14px;margin:4px 0;min-height:20px}.bnmsg{font-size:13px;margin:4px 0;padding:6px 8px;border-radius:8px;background:color-mix(in srgb,var(--acc2) 15%,transparent)}
.bnacts{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0}.bnacts .pri{min-height:44px;padding:0 18px}.bnacts select{width:auto;min-height:44px}.bnacts .chip{min-height:44px}
.bnsheet h4{margin:12px 0 6px}.bnpal{display:flex;gap:6px;flex-wrap:wrap}.bnmat{min-height:40px;display:inline-flex;align-items:center;gap:4px}.bnmat[disabled]{opacity:.45}
.bntabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px}.bntabs .chip{min-height:40px}
.bnrecs{display:flex;flex-direction:column;gap:6px}.bnrec{text-align:left;display:flex;flex-direction:column;gap:2px;padding:8px 10px;border-radius:10px;border:1px solid var(--line);background:transparent;color:var(--ink);cursor:pointer;min-height:44px}
.bnrec.ok{border-color:var(--acc)}.bnrec.dim{opacity:.6;cursor:default}.bnrec[aria-disabled=true]{opacity:.65}
.bnrn{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.bnmats{font-size:12px}.bnmats .g{color:var(--good,#1d7a4c)}.bnmats .b{color:var(--mute)}.bnmeta,.bnnote{font-size:12px;color:var(--mute)}
.bntag{font-size:11px;padding:1px 6px;border-radius:99px;border:1px solid var(--line);color:var(--mute)}.bnhave{font-weight:700;color:var(--acc)}.bnfoot{font-size:12px;margin-top:10px}`;
  (document.head || document.documentElement).appendChild(css);
})();
