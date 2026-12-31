/* Quality-of-life tools for single player (Claude, 2026-12-13, branch claude/qol-single-player). Jonathan asked for:
     1. battle speed 1x / 2x / 4x            4. a craft queue (bulk crafting)
     2. a loot filter by rarity (sell/skip)  5. inventory sort, filter, stash and compare
     3. auto-equip better gear + loadouts    6. fast travel to places already found
   index.html runs its code inside one { } block, so its functions can't be swapped from outside. This file hooks in without
   editing that code: it wraps S.sample (every DM reply passes through it), watches the page with a MutationObserver to add
   its buttons, and presses the page's own Roll / option buttons for battle speed. The only lines it needs in index.html are
   window.__qolIn (constants) and the <script src="qol.js"> tag. Settings are per device, in localStorage 'goc-qol'.
   Saved loadouts (c.loadouts), the stash (c.stash) and found places (g.qolPlaces) live on the game. */
(function () {
  'use strict';
  const CT = window.__ct, I = window.__qolIn;
  if (!CT || !I || !CT.S) return;
  const S = CT.S, G = () => CT.G(), W = window;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const esc = I.esc || (s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const { gKind, gArmor, gShield, eqTwoH, eqWorn, EQS, EQN, EQATT, COINRE, INVMAG } = I;
  const DEF = { speed: 1, lootMode: 'off', lootBelow: 0, autoEq: true, sort: 'new', show: 'all' };
  function cfg() { try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem('goc-qol') || '{}')); } catch (e) { return Object.assign({}, DEF); } }
  function setCfg(p) { const c = Object.assign(cfg(), p); try { localStorage.setItem('goc-qol', JSON.stringify(c)); } catch (e) {} return c; }
  const isDM = () => { const g = G(); return !!(g && g.dm && g.dm.type === 'human' && g.dm.uid === S.uid); };
  const myChars = () => ((G() || {}).chars || []).filter(c => c.ctrl === S.uid);
  const solo = () => { const g = G(); return !!(g && g.type !== 'god' && g.dm && g.dm.type === 'ai' && myChars().length); };
  const mineOrAi = c => c && (c.ctrl === S.uid || c.ctrl === 'ai');
  const inFight = () => { const g = G(); return !!(g && (g.init || []).length); };
  const items = c => W.invSplit(W.invNorm(c.inv)).filter(t => t && !COINRE.test(t));
  const gItems = c => W.invSplit(c.inv);
  const say = t => { try { W.note(t); } catch (e) {} };
  const redraw = () => { try { W.render(); } catch (e) {} };
  async function saveChar(c) { try { await W.eqSave(c); } catch (e) { try { await CT.saveGame({ chars: G().chars }); } catch (e2) {} } }
  function heroSel() { const m = myChars(); const w = (document.getElementById('who') || {}).value || S.who; return m.find(c => c.name === w) || m.find(c => c.hero) || m[0]; }

  /* ---------- 1. Battle speed ---------- */
  W.gocSpeed = () => { const s = +cfg().speed; return s === 2 || s === 4 ? s : 1; };
  /* 2x: in a fight, your hero's Roll buttons are pressed for you. 4x: also picks the attack option when the fight waits for
     your move, and skips attack animations. Each player action allows a capped number of automatic presses. */
  S.qolAuto = 0;
  document.addEventListener('click', ev => { if (ev.isTrusted && ev.target.closest && ev.target.closest('#send,#queue,[data-opt],#dmGo,[data-roll]')) S.qolAuto = 0; }, true);
  let autoT = null;
  function autoPlay() {
    if (autoT || W.gocSpeed() < 2 || !solo() || !inFight() || S.busy) return;
    const sp = W.gocSpeed();
    if (S.qolAuto >= (sp === 4 ? 60 : 30)) return;
    const mine = new Set(myChars().map(c => c.name));
    const btn = [...document.querySelectorAll('.pend [data-roll]')].find(b => { const row = b.closest('.pend'); return row && [...mine].some(n => row.textContent.includes(n)); });
    let target = btn;
    if (!target && sp === 4 && !document.querySelector('.pend [data-roll]')) target = [...document.querySelectorAll('[data-opt]')].find(b => !b.closest('#qolPop') && /^(attack|strike|fight|keep fighting|hit|shoot|slash|charge|press the attack)\b/i.test(b.dataset.opt));
    if (!target) return;
    autoT = setTimeout(() => { autoT = null; if (!target.isConnected || S.busy || !inFight()) return; S.qolAuto++; target.click(); }, sp === 4 ? 120 : 380);
  }
  /* app/fx.js reads window.gocSpeed() itself: animations run faster at 2x and are skipped at 4x (19d7e3d). */

  /* ---------- 2. Loot filter, by rarity ---------- */
  const RAR = ['Junk', 'Common', 'Uncommon', 'Rare', 'Very rare', 'Legendary'];
  const JUNK = /\b(broken|rusty|rusted|tattered|torn|cracked|bent|chipped|worn-out|moth-eaten|rotten|rotting|scrap|junk|rags?|frayed|dented|splintered|shattered|mouldy|moldy|stained|useless|cheap)\b/i;
  const KEEP = /\b(grenades?|bombs?|explosives?|stim|medkit|bandages?|rations?|kits?|keys?|maps?|letters?|quest|deeds?|tokens?|seals?|badges?|sigils?|orders|journal|notes?|ledger|evidence|proof|heads?)\b/i;
  function rarity(t) {
    const s = String(t);
    if (/legendary|artifact/i.test(s)) return 5;
    if (/very rare|\+3\b/i.test(s)) return 4;
    if (/\brare\b|\+2\b/i.test(s)) return 3;
    if (/uncommon|\+1\b/i.test(s) || INVMAG.test(s)) return 2;
    if (JUNK.test(s)) return 0;
    try { const k = W.invKind ? W.invKind(s) : null; if (k) return k.junk || (k.type === 'Charm' && !W.invParse(s).stats) || /rather not explain/i.test(s) ? 0 : 1; } catch (e) {} // Claude Duet, 2026-12-23 (item comb): a bedroll or cook's utensils is gear, not junk; plain keepsakes stay junk
    if (['trinket', 'cloth', 'belt'].includes(W.invCat(s)) && !W.invParse(s).stats) return 0;
    return 1;
  }
  const PRICE = [['studded leather', 45], ['half plate', 750], ['chain shirt', 50], ['chain mail', 75], ['ring mail', 30], ['scale mail', 50], ['breastplate', 400], ['splint', 200], ['plate', 1500], ['padded', 5], ['hide', 10], ['leather', 10], ['shield', 10],
    ['hand crossbow', 75], ['heavy crossbow', 50], ['light crossbow', 25], ['longbow', 50], ['shortbow', 25], ['greatsword', 50], ['greataxe', 30], ['longsword', 15], ['shortsword', 10], ['rapier', 25], ['scimitar', 25], ['battleaxe', 10],
    ['warhammer', 15], ['war pick', 5], ['morningstar', 15], ['halberd', 20], ['glaive', 20], ['maul', 10], ['flail', 10], ['lance', 10], ['pike', 5], ['trident', 5], ['handaxe', 5], ['javelin', .5], ['light hammer', 2],
    ['mace', 5], ['quarterstaff', .2], ['sickle', 1], ['spear', 1], ['dagger', 2], ['club', .1], ['whip', 2], ['sling', .1], ['dart', .05], ['blowgun', 10]];
  const CATGP = { sword: 5, axe: 5, bow: 25, gun: 25, dagger: 2, mace: 5, staff: .2, spear: 1, armor: 10, shield: 10, tool: 2, tech: 2, pack: 1, rope: 1, cloth: 1, trinket: 1, belt: 1 };
  /* what a trader pays: half the book price (PHB: gear sells for half), junk a flat 1 sp, magic by rarity */
  function sellCp(t) {
    const p = W.invParse(t), s = String(t).toLowerCase(), q = p.q || 1;
    const m = s.match(/worth\s+(\d[\d,]*)\s*(gp|sp|cp)\b/);
    if (m) return Math.floor(+m[1].replace(/,/g, '') * ({ gp: 100, sp: 10, cp: 1 }[m[2]]) / 2) * q;
    const r = rarity(t);
    if (r === 0) return 10 * q;
    if (r >= 2) return [0, 0, 5000, 50000, 250000, 1000000][r] * q;
    const hit = PRICE.find(([k]) => s.includes(k));
    const gp = hit ? hit[1] : (CATGP[W.invCat(t)] || 1);
    return Math.max(1, Math.floor(gp * 100 / 2)) * q;
  }
  const coinTxt = cp => cp >= 100 && cp % 100 === 0 ? cp / 100 + ' gp' : cp >= 10 && cp % 10 === 0 ? cp / 10 + ' sp' : cp + ' cp';
  const filterable = t => !COINRE.test(t) && !KEEP.test(t) && !['coin', 'potion', 'food', 'ammo', 'torch', 'scroll', 'gem'].includes(W.invCat(t));
  function lootPass(o) {
    if (!o || !Array.isArray(o.loot) || !o.loot.length || !solo()) return false;
    const k = cfg(), g = G(), keep = [], sold = {}, left = [];
    for (const x of o.loot) {
      const c = x && g.chars.find(ch => ch.name === x.who), it = x && String(x.item || '');
      if (!c || !it || !mineOrAi(c)) { keep.push(x); continue; }
      if (k.lootMode !== 'off' && filterable(it) && rarity(it) <= k.lootBelow && !betterSlot(c, it)) {
        if (k.lootMode === 'sell') { const s = sold[c.name] = sold[c.name] || { cp: 0, n: [] }; s.cp += sellCp(it); s.n.push(W.invParse(it).name); }
        else left.push(c.name + ': ' + W.invParse(it).name);
        continue;
      }
      keep.push(x);
      if (!COINRE.test(it)) (S.qolNew = S.qolNew || []).push({ who: c.name, item: it.slice(0, 120) });
    }
    for (const [who, s] of Object.entries(sold)) keep.push({ who, item: coinTxt(s.cp) + ' (sold junk: ' + s.n.join(', ').slice(0, 70) + ')' });
    if (left.length) (S.qolMsgs = S.qolMsgs || []).push('Left behind: ' + left.join('; ') + '.');
    const changed = keep.length !== o.loot.length || Object.keys(sold).length > 0;
    o.loot = keep;
    return changed;
  }
  /* found places. With a live AI DM, any named scene the party arrives at (the AI reads "Fast travel to X" itself).
     With the free Table DM, only its map areas and the town, because those are the places its travel rules know. */
  const areaCache = {};
  async function tdmAreas(g) {
    const mode = (W.gocTown && W.gocTown.normMode) ? W.gocTown.normMode(g.mode) : 'CORE', k = g.world + '|' + mode;
    if (!areaCache[k]) { try { const m = await W.gocTown.localMap(g.world, mode, g.chars); areaCache[k] = new Set(((m && m.areas) || []).map(a => a.name)); } catch (e) { areaCache[k] = new Set(); } }
    return areaCache[k];
  }
  const liveAI = () => { try { return !!(W.gocPreferAI && W.gocPreferAI()); } catch (e) { return false; } };
  async function placePass(o) {
    if (!o || typeof o.narration !== 'string' || !solo()) return;
    const g = G(), town = g.town && g.town.name, sc = String(o.scene || '').trim();
    if (!sc || sc.length > 44) return;
    if (liveAI()) {
      if (/^on the road|^the road|road to|fight|battle|ambush|boss|^floor \d|lobby|camp$/i.test(sc)) return;
      if (!(o.travel || sc === town || /\b(arrives?|arrived|reach(?:es|ed)?|enters?|entered|steps? into|comes? to)\b/i.test(o.narration.slice(0, 300)))) return;
    } else if (sc !== town && !(W.gocTown && (await tdmAreas(g)).has(sc))) return;
    const P = (S.qolPlaces || g.qolPlaces || []).slice();
    if (P.includes(sc)) return;
    P.push(sc); S.qolPlaces = P.slice(-24);
  }
  /* every DM reply (AI or Table DM) comes back through S.sample as JSON text; trim its loot before the page applies it */
  function wrapSample(fn) {
    if (typeof fn !== 'function' || fn.qol) return fn;
    const w = async function () {
      const r = await fn.apply(this, arguments);
      try {
        const t = r && r.text;
        if (typeof t === 'string' && /"narration"/.test(t) && solo()) {
          const a = t.indexOf('{'), b = t.lastIndexOf('}');
          const o = JSON.parse(t.slice(a, b + 1));
          const ch = lootPass(o); await placePass(o);
          if ((S.qolNew || []).length || (S.qolMsgs || []).length || S.qolPlaces) afterTurn();
          if (ch) return Object.assign({}, r, { text: JSON.stringify(o) });
        }
      } catch (e) {}
      return r;
    };
    w.qol = true; return w;
  }
  let sampleFn = wrapSample(S.sample);
  try { Object.defineProperty(S, 'sample', { configurable: true, enumerable: true, get() { return sampleFn; }, set(v) { sampleFn = wrapSample(v); } }); } catch (e) {}
  /* after the page has applied the DM's turn (S.busy goes false): post filter notes, save places, auto-equip */
  let afterP = null;
  function afterTurn() {
    if (afterP) return;
    afterP = (async () => {
      await wait(50);
      for (let i = 0; i < 900 && S.busy; i++) await wait(100);
      await wait(50);
      afterP = null;
      const g = G(); if (!g) return;
      const msgs = S.qolMsgs || [], fresh = S.qolNew || [], pl = S.qolPlaces;
      S.qolMsgs = []; S.qolNew = []; S.qolPlaces = null;
      if (pl) { try { await CT.saveGame({ qolPlaces: pl }); } catch (e) {} }
      for (const m of msgs) { try { await W.post('sys', '🎒 Loot filter', m); } catch (e) {} }
      if (cfg().autoEq) for (const f of fresh) {
        const c = G().chars.find(x => x.name === f.who);
        if (!c || !mineOrAi(c)) continue;
        const t = gItems(c).find(x => W.invParse(x).key === W.invParse(f.item).key);
        const slot = t && betterSlot(c, t);
        if (slot) { try { await W.eqDo(c, slot, t); } catch (e) {} }
      }
      schedule();
    })();
  }

  /* ---------- 3. Auto-equip (safe upgrades only) and loadouts ---------- */
  const avgDice = s => { let a = 0; for (const m of String(s).matchAll(/(\d+)d(\d+)/g)) a += +m[1] * (+m[2] + 1) / 2; return a; };
  const plus = t => +((String(t).match(/\+(\d)\b/) || [])[1] || 0);
  /* base weapon dice (PHB) by name, then by kind, for items whose text gives no damage line */
  const BASE = [['greatsword', '2d6'], ['greataxe', '1d12'], ['heavy crossbow', '1d10'], ['hand crossbow', '1d6'], ['light crossbow', '1d8'], ['longbow', '1d8'], ['shortbow', '1d6'], ['longsword', '1d8'], ['shortsword', '1d6'], ['rapier', '1d8'], ['scimitar', '1d6'], ['battleaxe', '1d8'], ['handaxe', '1d6'], ['warhammer', '1d8'], ['war pick', '1d8'], ['morningstar', '1d8'], ['halberd', '1d10'], ['glaive', '1d10'], ['pike', '1d10'], ['lance', '1d12'], ['maul', '2d6'], ['flail', '1d8'], ['trident', '1d6'], ['javelin', '1d6'], ['spear', '1d6'], ['quarterstaff', '1d6'], ['mace', '1d6'], ['dagger', '1d4'], ['sickle', '1d4'], ['club', '1d4'], ['whip', '1d4'], ['sling', '1d4'], ['dart', '1d4']];
  const KBASE = { sword: '1d8', bigsword: '2d6', axe: '1d8', spear: '1d6', staff: '1d6', mace: '1d6', wrench: '1d6', dagger: '1d4', bow: '1d8', xbow: '1d8', gun: '1d10' };
  function wScore(t) {
    if (!t) return -1;
    if (I.wepScore) return I.wepScore(t); /* index.html's gearOf scores weapons the same way since 2026-12-13 */
    const p = W.invParse(t), s = String(p.stats || ''), low = String(t).toLowerCase();
    const own = s.replace(/\b(extra|plus|additional)\s+\d+d\d+/gi, ''), extra = (s.match(/\b(?:extra|plus|additional)\s+(\d+d\d+)/gi) || []).join(' ');
    let base = avgDice(own);
    if (!base) { const b = BASE.find(([k]) => low.includes(k)); base = avgDice(b ? b[1] : (KBASE[gKind(t)] || '1d6')); }
    return base + avgDice(extra) + plus(t) * 1.5 + (INVMAG.test(t) ? .5 : 0);
  }
  function acWith(c, slot, t) {
    try { const k = JSON.parse(JSON.stringify(c)); if (!gItems(k).some(x => W.invParse(x).key === W.invParse(t).key)) k.inv = W.invAdd(k.inv, t); const r = W.eqSet(k, slot, t); return r === false || (r && r.ok === false) ? -1 : W.acCalc(k).ac; } catch (e) { return -1; }
  }
  /* The slot to put t in when it is clearly better and the hero already uses that kind of gear, else null.
     Weapons: same kind as the main weapon now (a sword for a sword), or any when the hand is empty. Armor: same kind and
     a higher AC. Shield: only into an empty off hand. Rings, cloaks, boots and the like: magic only, empty slot only,
     never one that needs attunement (that takes a short rest). */
  function betterSlot(c, t) {
    try {
      if (!t || COINRE.test(t)) return null;
      const fits = W.eqSlotsFor(t) || [], st = W.eqState(c);
      if (!fits.length) return null;
      if (fits[0] === 'armor') {
        const cur = st.armor;
        if (!cur || gArmor(cur) !== gArmor(t) || W.invParse(cur).key === W.invParse(t).key) return null;
        return acWith(c, 'armor', t) > (c.ac || 0) ? 'armor' : null;
      }
      if (fits.includes('main') && gKind(t)) {
        const cur = st.main;
        if (cur && W.invParse(cur).key === W.invParse(t).key) return null;
        if (cur && gKind(cur) !== gKind(t)) return null;
        if (eqTwoH(t) && st.off && gShield(st.off)) return null;
        return wScore(t) > wScore(cur) + .4 ? 'main' : null;
      }
      if (fits[0] === 'off' && gShield(t)) return !st.off && !eqTwoH(st.main) ? 'off' : null;
      if (EQATT.test(t)) return null;
      const free = fits.find(k => !st[k]);
      return free && INVMAG.test(t) ? free : null;
    } catch (e) { return null; }
  }
  function loadoutSave(c, name) {
    const st = W.eqState(c), eq = {};
    for (const [k] of EQS) if (st[k]) eq[k] = st[k];
    c.loadouts = (c.loadouts || []).filter(x => x.n !== name).concat([{ n: name, eq }]).slice(-6);
  }
  async function loadoutUse(c, name) {
    const L = (c.loadouts || []).find(x => x.n === name);
    if (!L) return;
    if (inFight()) { say('Change loadouts after the fight. Swapping a whole set of gear takes longer than a turn.'); return; }
    const e = {}, miss = [];
    for (const [k] of EQS) { const x = L.eq[k]; if (!x) { e[k] = '—'; continue; } const f = W.eqFind(c, x); if (f) e[k] = f; else { e[k] = '—'; miss.push(W.invParse(x).name); } }
    const old = c.ac; c.eq = e; c.ac = W.acCalc(c).ac;
    await saveChar(c);
    try { await W.post('sys', '', c.name + ' switches to the "' + name + '" loadout.' + (old !== c.ac ? ' AC ' + old + ' → ' + c.ac + '.' : '') + (miss.length ? ' Not in the pack any more: ' + miss.join(', ') + '.' : '')); } catch (e2) {}
    redraw();
  }

  /* ---------- 5. Inventory: sort, filter, stash, compare ---------- */
  const SHOW = [['all', 'All'], ['wep', 'Weapons'], ['arm', 'Armor & worn'], ['use', 'Consumables'], ['val', 'Valuables'], ['oth', 'Other']];
  const showOf = t => { const k = W.invCat(t); if (gKind(t) && !gShield(t)) return 'wep'; if (['sword', 'axe', 'bow', 'gun', 'dagger', 'mace', 'staff', 'spear'].includes(k)) return 'wep'; if (['armor', 'shield', 'cloth'].includes(k) || eqWorn(t)) return 'arm'; if (['potion', 'food', 'ammo', 'torch'].includes(k)) return 'use'; if (['gem', 'trinket', 'belt'].includes(k) || INVMAG.test(t)) return 'val'; return 'oth'; };
  const SORTS = [['new', 'Newest'], ['name', 'Name'], ['type', 'Type'], ['rar', 'Rarity'], ['val', 'Value']];
  function boxChar(box) {
    const g = G(); if (!g) return null;
    if (box.dataset.qolcid) return g.chars.find(c => c.id === box.dataset.qolcid) || null;
    const el = box.querySelector('[data-cid]');
    return (el && g.chars.find(c => c.id === el.dataset.cid)) || null;
  }
  const sig = c => [cfg().sort, cfg().show, S.qolStashOpen === c.id, c.inv, c.stash || ''].join('|');
  function enhanceInv(box) {
    const c = boxChar(box), grid = box.querySelector('.invgrid');
    if (!c || !grid) return;
    box.dataset.qolcid = c.id;
    const k = cfg(), can = isDM() || c.ctrl === S.uid, stash = W.invSplit(W.invNorm(c.stash || '')).filter(Boolean), stashOn = S.qolStashOpen === c.id;
    let bar = box.querySelector('.qolinv');
    if (!bar) { bar = document.createElement('div'); bar.className = 'qolinv'; (box.querySelector('.invhead') || grid).after(bar); }
    bar.innerHTML = `<select data-qolsort="${esc(c.id)}" aria-label="Sort inventory">${SORTS.map(([v, n]) => `<option value="${v}" ${k.sort === v ? 'selected' : ''}>Sort: ${n}</option>`).join('')}</select><select data-qolshow="${esc(c.id)}" aria-label="Show">${SHOW.map(([v, n]) => `<option value="${v}" ${k.show === v ? 'selected' : ''}>${n}</option>`).join('')}</select>${can ? `<button class="chip ${stashOn ? 'pri' : ''}" data-qolstash="${esc(c.id)}">📦 Stash${stash.length ? ' (' + stash.length + ')' : ''}</button>` : ''}`;
    const L = items(c);
    const btns = [...grid.querySelectorAll('[data-inv]')];
    const rows = btns.map(b => { const i = +b.dataset.inv, t = L[i] || ''; return { b, i, t, name: W.invParse(t).name.toLowerCase(), cat: W.invCat(t), r: rarity(t), v: sellCp(t) }; });
    const cmp = { new: (a, b) => b.i - a.i, name: (a, b) => a.name.localeCompare(b.name), type: (a, b) => a.cat.localeCompare(b.cat) || a.name.localeCompare(b.name), rar: (a, b) => b.r - a.r || a.name.localeCompare(b.name), val: (a, b) => b.v - a.v || a.name.localeCompare(b.name) }[k.sort];
    if (cmp) rows.sort(cmp);
    let shown = 0;
    rows.forEach(x => { const on = k.show === 'all' || showOf(x.t) === k.show; x.b.style.display = on ? '' : 'none'; if (on) shown++; if (x.r >= 2) x.b.title = RAR[x.r]; grid.appendChild(x.b); });
    const empty = grid.querySelector('.qolnone');
    if (!shown && btns.length) { if (!empty) grid.insertAdjacentHTML('beforeend', '<p class="muted qolnone">Nothing of that kind. Pick "All" to see everything.</p>'); } else if (empty) empty.remove();
    let sg = box.querySelector('.qolstashg');
    grid.style.display = stashOn ? 'none' : '';
    if (stashOn) {
      const html = (stash.length ? `<div class="invgrid">${stash.map((t, i) => { const p = W.invParse(t), cat = W.invCat(t), mg = INVMAG.test(t); return `<button class="invt ${mg ? 'mg' : ''}" data-qoltake="${i}" data-qoltc="${esc(c.id)}" aria-label="Take out ${esc(p.name)}">${W.invIcon(W.invPic ? W.invPic(t) : cat, mg, 34)}<span class="invn">${esc(p.name)}</span>${p.q > 1 ? `<span class="invq">×${p.q}</span>` : ''}</button>`; }).join('')}</div>` : '<p class="muted">The stash is empty. Open an item and choose "Stash it" to keep it here, out of your pack.</p>') + '<p class="muted" style="font-size:12px;margin:4px 0 0">The stash stays at camp, so the DM does not count it as carried. Tap an item to take it back.</p>';
      if (!sg) { sg = document.createElement('div'); sg.className = 'qolstashg'; grid.after(sg); }
      sg.innerHTML = html;
    } else if (sg) sg.remove();
    box.dataset.qolsig = sig(c);
  }
  function refreshInv(c) {
    document.querySelectorAll('.invbox').forEach(b => { const bc = boxChar(b); if (bc && bc.id === c.id) { try { const tmp = document.createElement('div'); tmp.innerHTML = W.invTilesHTML(c); const nb = tmp.firstElementChild; if (nb) b.replaceWith(nb); } catch (e) { enhanceInv(b); } } });
    schedule();
  }
  function compareHTML(c, t) {
    const fits = W.eqSlotsFor(t) || []; if (!fits.length) return '';
    const st = W.eqState(c), slot = fits[0], cur = st[slot];
    if (!cur || W.invParse(cur).key === W.invParse(t).key) return '';
    const P = W.invParse(t), Q = W.invParse(cur);
    let a = '', b = '', verdict = '';
    if (slot === 'armor') { const nw = acWith(c, 'armor', t); a = 'AC ' + (c.ac || '?'); b = 'AC ' + nw; verdict = nw > c.ac ? '▲ better AC' : nw < c.ac ? '▼ lower AC' : 'same AC'; }
    else if (slot === 'main' && gKind(t)) { const x = wScore(t), y = wScore(cur); a = (Q.stats || '—') + ' · about ' + y.toFixed(1) + ' a hit'; b = (P.stats || '—') + ' · about ' + x.toFixed(1) + ' a hit'; verdict = x > y + .2 ? '▲ hits harder' : x < y - .2 ? '▼ hits softer' : 'about the same'; if (eqTwoH(t) && !eqTwoH(cur)) verdict += ' · needs both hands'; if (gKind(t) !== gKind(cur)) verdict += ' · a different kind of weapon'; }
    else { a = Q.stats || Q.note || (INVMAG.test(cur) ? 'magic' : 'plain'); b = P.stats || P.note || (INVMAG.test(t) ? 'magic' : 'plain'); verdict = RAR[rarity(t)] + ' vs ' + RAR[rarity(cur)].toLowerCase(); }
    return `<div class="qolcmp"><b>Compare with what you use now (${esc(String(EQN[slot] || slot).toLowerCase())})</b><div class="qolcmpg"><div><span class="muted">Now</span><br>${esc(Q.name)}<br><small>${esc(a)}</small></div><div><span class="muted">This</span><br>${esc(P.name)}<br><small>${esc(b)}</small></div></div><div class="qolcmpv">${esc(verdict)}</div></div>`;
  }
  function enhancePop(sh) {
    const sel = S.invSel, g = G(); if (!sel || !g || !sh.querySelector('[data-invact]')) return;
    const c = g.chars.find(x => x.id === sel.cid), t = sel.t; if (!c || !t) return;
    sh.classList.add('qoldone');
    const can = isDM() || c.ctrl === S.uid;
    sh.insertAdjacentHTML('beforeend', compareHTML(c, t) + `<div class="row qolpopx" style="gap:8px;margin-top:8px;flex-wrap:wrap;align-items:center"><span class="muted" style="font-size:12px;flex:1">${W.gocRarity ? (filterable(t) ? 'A trader pays about ' + coinTxt(sellCp(t)) : '') : esc(RAR[rarity(t)]) + (filterable(t) ? ' · a trader pays about ' + coinTxt(sellCp(t)) : '')}</span>${can ? `<button class="chip" data-qolstashput="${esc(c.id)}">📦 Stash it</button>` : ''}</div>`);
  }
  function moveOut(list, t) { const L = W.invSplit(W.invNorm(list)).filter(Boolean); const i = L.indexOf(t); if (i < 0) return null; L.splice(i, 1); return L.join('; '); }
  function closePop() { const pop = document.getElementById('invPop'); if (pop) pop.innerHTML = ''; document.body.classList.remove('invopen'); document.querySelectorAll('.invt.sel').forEach(x => x.classList.remove('sel')); S.invSel = null; }
  async function stashPut(c) {
    const t = S.invSel && S.invSel.t;
    if (!t) return;
    if (inFight()) { say('Stash things after the fight.'); return; }
    if (Object.values(W.eqState(c)).some(x => x && W.invParse(x).key === W.invParse(t).key)) { say('Take it off first, then stash it.'); return; }
    const rest = moveOut(c.inv, t); if (rest === null) return;
    c.inv = W.invNorm(rest); c.stash = W.invAdd(c.stash || '', t);
    closePop();
    await saveChar(c); refreshInv(c);
    say(W.invParse(t).name + ' is in the stash.');
  }
  async function stashTake(c, i) {
    const L = W.invSplit(W.invNorm(c.stash || '')).filter(Boolean), t = L[i];
    if (!t) return;
    if (inFight()) { say('Take things from the stash after the fight.'); return; }
    L.splice(i, 1); c.stash = W.invNorm(L.join('; ')); c.inv = W.invAdd(c.inv, t);
    await saveChar(c); refreshInv(c);
  }

  /* ---------- 4. Craft queue ---------- */
  /* Crafting tables live in app/auto.js (the Auto modes thread). It exposes window.gocCraft: await recipes() gives the
     hero's bench recipes ({name, have, mats, ...}); await craft(name) makes one try ({ok, made, why}; ok:false = stop, made:false =
     a failed roll with materials kept). The queue loops on that until n are made, a fight starts, or craft says stop (it posts
     its own crafting lines). With no gocCraft (or no recipe of that name), it sends "I craft <item>" to the DM one at a time. */
  const hasCraft = () => W.gocCraft && typeof W.gocCraft.craft === 'function' && typeof W.gocCraft.recipes === 'function';
  async function craftRecipes() { try { return hasCraft() ? ((await W.gocCraft.recipes()) || []) : []; } catch (e) { return []; } }
  async function craftRun(c, name, n) {
    S.qolCraft = { who: c.name, name, n, done: 0, stop: false };
    schedule();
    const bench = (await craftRecipes()).some(r => (r.name || r) === name);
    let why = '';
    for (let k = 0, tries = 0; k < n && tries < n * 4; tries++) {
      if (!S.qolCraft || S.qolCraft.stop) break;
      if (inFight()) { why = 'a fight started'; break; }
      try {
        for (let i = 0; i < 900 && S.busy; i++) await wait(100);
        if (bench) {
          const r = await W.gocCraft.craft(name, c.name) || {};
          if (r.ok === false) { why = r.why || ''; break; }
          if (r.made) k++;
        } else { S.chain = 0; await W.post('act', c.name, 'I craft ' + name + (n > 1 ? ' (' + (k + 1) + ' of ' + n + ')' : '') + '.'); await W.aiDM(); k++; }
      } catch (e) { break; }
      for (let i = 0; i < 900 && S.busy; i++) await wait(100);
      if (S.qolCraft) S.qolCraft.done = k;
      schedule();
      await wait(250);
    }
    const d = S.qolCraft; S.qolCraft = null; schedule();
    if (d) say('Craft queue: ' + d.done + ' of ' + d.n + ' ' + d.name + ' made' + (why ? '. Stopped: ' + String(why).replace(/[.\s]+$/, '').slice(0, 90) : '') + '.');
  }

  /* ---------- 6. Fast travel ---------- */
  const places = () => { const g = G(); if (!g) return []; const t = g.town && g.town.name; return [...new Set([t, ...(g.qolPlaces || [])].filter(Boolean))].filter(p => p !== g.scene); };
  /* the free Table DM moves the party only between its town and map areas, not in the middle of a written adventure */
  const canTravel = () => { const g = G(); if (!g || inFight()) return false; if (liveAI()) return true; const t = g.town && g.town.name; return g.scene === t || (g.qolPlaces || []).includes(g.scene); };

  /* ---------- the bar above the action box, and its sheets ---------- */
  function barHTML() {
    const sp = W.gocSpeed(), k = cfg(), pl = places(), q = S.qolCraft;
    return `<button class="chip ${sp > 1 ? 'pri' : ''}" data-qolspeed="1" aria-label="Battle speed ${sp} times. Tap to change.">⏩ ${sp}×</button><button class="chip" data-qolsheet="gear">🎒 Loot & gear${k.lootMode !== 'off' ? ' ✓' : ''}</button><button class="chip" data-qolsheet="craft">${W.gocBench ? '🛠️ Crafting' : '🔨 Craft queue'}${q ? ' ' + q.done + '/' + q.n : ''}</button>${pl.length && canTravel() ? '<button class="chip" data-qolsheet="travel">🧭 Fast travel</button>' : ''}${W.gocFusion ? '<button class="chip" data-fu="open">✨ Techniques</button>' : ''}${W.gocBonds && (W.gocBonds.companions().length || (G() && (G().parted || []).length)) ? '<button class="chip" data-bd="open">💞 Companions</button>' : ''}${W.gocRows ? '<button class="chip" data-rows="open">⇅ Rows</button>' : ''}`; // Claude Duet, 2026-12-20: skill fusion (app/fusion.js); companion bonds (app/bonds.js); fight rows (app/rows.js)
  }
  function enhanceComp(comp) {
    const row = comp.querySelector('.actrow'); if (!row) return;
    let bar = comp.querySelector('.qolbar');
    const h = barHTML();
    if (!bar) { bar = document.createElement('div'); bar.className = 'qolbar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Quick tools'); row.before(bar); }
    if (bar.dataset.h !== h) { bar.innerHTML = h; bar.dataset.h = h; }
  }
  function sheet(html) {
    let p = document.getElementById('qolPop');
    if (!p) { p = document.createElement('div'); p.id = 'qolPop'; document.body.appendChild(p); }
    p.innerHTML = html ? `<div class="qolback" data-qolclose="1"></div><div class="invsheet qolsheet" role="dialog"><button class="chip qolx" data-qolclose="1" aria-label="Close">✕</button>${html}</div>` : '';
  }
  function gearSheet() {
    const k = cfg(), c = heroSel(), L = (c && c.loadouts) || [];
    sheet(`<h3 style="margin:0 0 6px">🎒 Loot & gear</h3>
      <label for="qolLM">Loot filter</label><select id="qolLM">${[['off', 'Off: keep everything'], ['sell', 'Sell junk for coin as it drops'], ['skip', 'Leave junk behind']].map(([v, n]) => `<option value="${v}" ${k.lootMode === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <label for="qolLB">What counts as junk</label><select id="qolLB">${[[0, 'Junk only (broken, rusty, odds and ends)'], [1, 'Junk and plain common gear'], [2, 'Everything up to uncommon magic']].map(([v, n]) => `<option value="${v}" ${+k.lootBelow === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <p class="muted" style="font-size:12px;margin:4px 0 8px">Never filtered: coins, potions, food, ammo, gems, maps, keys, letters and quest items, or anything better than what you use now. Sold junk fetches half its book price.</p>
      <label class="row" style="gap:8px;margin:0;align-items:flex-start"><input type="checkbox" id="qolAE" style="width:auto" ${k.autoEq ? 'checked' : ''}> <span>Auto-equip clear upgrades as they drop: the same kind of weapon or armor, or magic gear for an empty slot</span></label>
      ${c ? `<h4 style="margin:12px 0 4px">Loadouts for ${esc(c.name)}</h4>${L.length ? L.map(x => `<div class="row" style="gap:6px;margin-top:4px"><span style="flex:1">${esc(x.n)} <span class="muted" style="font-size:12px">${esc(Object.values(x.eq).map(v => W.invParse(v).name).join(', ').slice(0, 80))}</span></span><button class="chip pri" data-qoluse="${esc(x.n)}">Equip</button><button class="chip" data-qoldel="${esc(x.n)}">Delete</button></div>`).join('') : '<p class="muted" style="margin:0">None yet. Save what you wear now, then switch sets in one tap.</p>'}
      <div class="row" style="gap:6px;margin-top:8px"><input id="qolLN" placeholder="Name, like Stealth or Boss fight" maxlength="24" style="flex:1"><button class="chip" data-qolsave="1">Save current gear</button></div>` : ''}`);
  }
  async function craftSheet() {
    // Claude Duet, 2026-12-14: the crafting table (app/craft.js) replaces this sheet; it queues through craftRun below
    if (!S.qolCraft && W.gocBench && W.gocBench.open) { sheet(''); return W.gocBench.open(heroSel()); }
    const c = heroSel(), q = S.qolCraft, R = q ? [] : await craftRecipes();
    sheet(`<h3 style="margin:0 0 6px">🔨 Craft queue</h3>${q ? `<p>${esc(q.who)} is crafting ${esc(q.name)}: ${q.done} of ${q.n} done.</p><button class="chip" data-qolcstop="1">Stop after this one</button>` : `
      <label for="qolCN">What to craft</label>${R.length ? `<select id="qolCN">${R.map(r => `<option value="${esc(r.name || r)}">${esc(r.name || r)}${typeof r.have === 'number' ? ' (materials for ' + r.have + ')' : ''}</option>`).join('')}</select>` : `<input id="qolCN" placeholder="Arrows, a healing salve, a spear…" maxlength="60">`}
      <label for="qolCQ">How many</label><select id="qolCQ">${[2, 3, 5, 10, 20].map(n => `<option>${n}</option>`).join('')}</select>
      <div class="row" style="margin-top:8px"><button class="pri" data-qolcgo="1">Queue it for ${esc(c ? c.name : 'your hero')}</button></div>
      <p class="muted" style="font-size:12px">${R.length ? 'Uses your bench recipes. One at a time; a failed try keeps the materials and tries again. Stops when materials run out or a fight starts.' : 'One at a time. The queue stops if a fight starts or the DM says you are out of materials.'}</p>`}`);
  }
  function travelSheet() {
    const pl = places();
    sheet(`<h3 style="margin:0 0 6px">🧭 Fast travel</h3><p class="muted" style="margin:0 0 8px">Places you have already reached. The trip still takes its hours, but nothing finds you on a road you know.</p><div class="chips">${pl.map(p => `<button class="chip" data-opt="Fast travel to ${esc(p)}">${esc(p)}</button>`).join('') || '<span class="muted">Nowhere yet.</span>'}</div>`);
  }

  document.addEventListener('click', async ev => {
    const t = ev.target.closest && ev.target.closest('button,[data-qolclose]');
    if (!t) return;
    const d = t.dataset;
    if (d.opt && t.closest('#qolPop')) { S.chain = 0; setTimeout(() => sheet(''), 0); return; }
    if (d.qolclose) return sheet('');
    if (d.qolspeed) { const n = { 1: 2, 2: 4, 4: 1 }[W.gocSpeed()]; setCfg({ speed: n }); say(n === 1 ? 'Battle speed 1×: you roll and choose every move.' : n === 2 ? 'Battle speed 2×: in fights, your rolls are made for you.' : 'Battle speed 4×: in fights, your rolls are made for you, you keep attacking, and attack animations are skipped.'); return schedule(); }
    if (d.qolsheet) return d.qolsheet === 'gear' ? gearSheet() : d.qolsheet === 'craft' ? craftSheet() : travelSheet();
    if (d.qolsave) { const c = heroSel(); if (!c) return; const n = ((document.getElementById('qolLN') || {}).value || '').trim() || 'Loadout ' + ((c.loadouts || []).length + 1); loadoutSave(c, n.slice(0, 24)); await saveChar(c); return gearSheet(); }
    if (d.qoluse) { const c = heroSel(); if (c) await loadoutUse(c, d.qoluse); return gearSheet(); }
    if (d.qoldel) { const c = heroSel(); if (!c) return; c.loadouts = (c.loadouts || []).filter(x => x.n !== d.qoldel); await saveChar(c); return gearSheet(); }
    if (d.qolcgo) { const c = heroSel(), name = ((document.getElementById('qolCN') || {}).value || '').trim(), n = +((document.getElementById('qolCQ') || {}).value || 1); if (!c || !name) return; sheet(''); return craftRun(c, name, n); }
    if (d.qolcstop) { if (S.qolCraft) S.qolCraft.stop = true; return sheet(''); }
    if (d.qolstash) { S.qolStashOpen = S.qolStashOpen === d.qolstash ? null : d.qolstash; document.querySelectorAll('.invbox').forEach(b => { const bc = boxChar(b); if (bc && bc.id === d.qolstash) enhanceInv(b); }); return; }
    if (d.qolstashput) { const c = G() && G().chars.find(x => x.id === d.qolstashput); if (c) await stashPut(c); return; }
    if (d.qoltake != null && d.qoltc) { const c = G() && G().chars.find(x => x.id === d.qoltc); if (c) await stashTake(c, +d.qoltake); return; }
  });
  document.addEventListener('change', ev => {
    const t = ev.target; if (!t || !t.dataset) return;
    if (t.dataset.qolsort || t.dataset.qolshow) { setCfg(t.dataset.qolsort ? { sort: t.value } : { show: t.value }); const box = t.closest('.invbox'); if (box) enhanceInv(box); return; }
    if (t.id === 'qolLM') setCfg({ lootMode: t.value });
    if (t.id === 'qolLB') setCfg({ lootBelow: +t.value });
    if (t.id === 'qolAE') setCfg({ autoEq: t.checked });
    if (/^qol(LM|LB|AE)$/.test(t.id)) schedule();
  });

  /* watch the page: add the bar, the inventory tools and the compare box whenever the page redraws them */
  let pend = false;
  function tick() {
    pend = false;
    try {
      const g = G();
      if (g && solo() && !isDM()) document.querySelectorAll('.comp').forEach(cp => { if (cp.querySelector('#send')) enhanceComp(cp); });
      if (g) document.querySelectorAll('.invbox').forEach(b => { const c = boxChar(b); if (c && b.dataset.qolsig !== sig(c)) enhanceInv(b); });
      const sh = document.querySelector('#invPop .invsheet:not(.qoldone)'); if (sh) enhancePop(sh);
      autoPlay();
    } catch (e) {}
  }
  function schedule() { if (!pend) { pend = true; setTimeout(tick, 30); } }
  const start = () => { new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true }); schedule(); };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  setInterval(() => { if (W.gocSpeed() > 1 && inFight()) schedule(); }, 700);
  const css = document.createElement('style');
  css.textContent = '.qolbar{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 6px}@media (max-width:640px){.qolbar{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;-webkit-mask-image:linear-gradient(90deg,#000 88%,transparent);mask-image:linear-gradient(90deg,#000 88%,transparent);padding-right:24px}.qolbar::-webkit-scrollbar{display:none}.qolbar .chip{flex:none;white-space:nowrap}}.qolbar .chip,.qolinv .chip,.qolsheet .chip,.qolsheet button,.qolsheet select,.qolinv select{min-height:40px;cursor:pointer}.qolbar .chip{font-size:13px}.qolinv{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0}.qolinv select{width:auto;padding:4px 6px;font-size:13px}.qolinv .chip{font-size:13px}.qolcmp{margin-top:10px;padding:8px;border:1px solid var(--line,#444);border-radius:10px}.qolcmpg{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px}.qolcmpv{margin-top:6px;font-weight:600}#qolPop .qolback{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:60}#qolPop .qolsheet{position:fixed;left:0;right:0;bottom:0;z-index:61;max-height:80vh;overflow:auto}#qolPop .qolx{float:right}.qolsheet label{display:block;margin:6px 0 2px;font-size:13px}';
  (document.head || document.documentElement).appendChild(css);
  W.gocQoL = { rarity, sellCp, betterSlot, wScore, places, cfg, setCfg, lootPass, craftRun };
})();
