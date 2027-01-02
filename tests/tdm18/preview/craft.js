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
  let S, G, esc, gItems, gmode, MB, book, post, note, render, invParse, invNorm, invAdd, mod, eqSave, eqState, COINRE, isGod, invIcon, invCat, saveGame;
  function bind() {
    if (S) return true;
    const h = window.gocHost; if (!h) return false;
    try { ({ S, G, esc, gItems, gmode, MB, book, post, note, render, invParse, invNorm, invAdd, mod, eqSave, eqState, COINRE, isGod, invIcon, invCat, saveGame } = h); } catch (e) { S = null; return false; }
    return !!S;
  }
  const W = window;
  const nn = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const sing = w => /(ch|sh|x|ss|zz|ns)es$/.test(w) ? w.slice(0, -2) : /ies$/.test(w) ? w.slice(0, -3) + 'y' : /(ss|us|is|ns)$/.test(w) ? w : w.replace(/s$/, '');
  const matKey = s => nn(String(s || '').replace(/[×x]\s*\d+\s*$/i, '').replace(/^\d+\s+/, '').replace(/^portions? of /i, '').replace(/^the /i, '')).replace(/(\w+)$/, w => sing(w)); // Claude Duet, 2026-12-24: the pack drops a leading "The" (The Producer's Clipboard), so keys do too
  const d20 = () => 1 + Math.floor(Math.random() * 20);
  const wait = ms => new Promise(r => setTimeout(r, ms));

  /* ---------- the skill ---------- */
  const MAXLV = 20;
  /* Grok (Builder), 2027-01-01: component table. Crafting level 1 holds 2 components. Milestones 3/6/9/12/15/18 each add one slot. */
  const SLOTS = [[18, 8], [15, 7], [12, 6], [9, 5], [6, 4], [3, 3], [1, 2]];
  const gridOf = lv => { for (const [l, n] of SLOTS) if (lv >= l) return { cols: 1, rows: n, n }; return { cols: 1, rows: 2, n: 2 }; };
  const xpAt = L => 20 * L * (L - 1);                     // crafting XP needed to reach level L (book: 40, 120, ... 7,600)
  const nextGridLv = lv => { for (const [l] of SLOTS.slice().reverse()) if (l > lv) return l; return 0; };
  const lvForUnits = n => { for (const [l, slots] of SLOTS.slice().reverse()) if (slots >= n) return l; return 99; };
  /* Grok (Builder), 2027-01-01: a stack of one material is one component slot. The cap counts distinct materials, not units. */
  const slotNeed = r => new Set((r && r.mats || []).map(m => m.key || m.name)).size;
  const distinctOn = cells => new Set((cells || []).filter(Boolean)).size;
  const isArt = c => /artificer/i.test((c && c.cls) || '');
  function skill(c) {
    const k = c.craft && typeof c.craft === 'object' ? c.craft : (c.craft = { lv: 1, xp: 0, known: [], tried: [] });
    k.lv = Math.max(1, Math.min(MAXLV, +k.lv || 1)); k.xp = Math.max(0, +k.xp || 0);
    k.known = Array.isArray(k.known) ? k.known : []; k.tried = Array.isArray(k.tried) ? k.tried : [];
    // the recipe journal (Claude Duet, 2026-12-14): made counts, near misses, the bench master's tips, failed experiments in a row
    k.made = k.made && typeof k.made === 'object' ? k.made : {}; k.near = Array.isArray(k.near) ? k.near : []; k.tips = Array.isArray(k.tips) ? k.tips : []; k.failRun = +k.failRun || 0;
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
  // Claude Duet, 2026-12-14 (crafting everything): Item Recipes (player's guides) and Trophy Recipes (GM's guides) are known to all, like Bench Recipes
  const KINDCAT = { bench: 'Bench', workshop: 'Workshop', hidden: 'Found', trophy: 'Trophies' };
  const books = (g, which) => { const b = MB(g, which); return Array.isArray(b) ? b : [b]; };
  function parseTable(x, head, kind, cat) {
    const out = [];
    for (let at = x.indexOf('### ' + head); at >= 0; at = x.indexOf('### ' + head, at + 4))   // a section may hold the table more than once
    for (const line of x.slice(at).split('\n').slice(1)) {
      if (/^###? /.test(line)) break;
      const m = line.match(/^\| (.+?) \| (.+?) \| (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) \| (\d+) \| (\d+) \| (.+?)\s*$/);
      if (!m) continue;
      const pm = m[1].match(/^(.*?)\s*\((.*)\)\s*$/);
      const mats = m[2].split(';').map(s => s.trim().match(/^(\d+)\s+(.+)$/)).filter(Boolean).map(mm => ({ qty: +mm[1], name: mm[2].trim(), key: matKey(mm[2]) }));
      out.push({
        name: (pm ? pm[1] : m[1]).trim(), full: m[1].trim(), note: pm ? pm[2] : '', ability: m[3], dc: +m[4], hours: +m[5],
        value: m[6].trim(), gp: +(m[6].replace(/,/g, '').match(/\d+/) || [0])[0], kind, mats, units: mats.reduce((s, q) => s + q.qty, 0),
        cat: cat || KINDCAT[kind] || 'Other'
      });
    }
    return out;
  }
  async function allRecipes(g) {
    const key = g.world + '/' + gmode(g);
    if (CACHE[key]) return CACHE[key];
    const out = [], seen = {};
    const add = r => { const k = nn(r.name); if (!seen[k]) { seen[k] = 1; out.push(r); } };
    for (const [which, tabs] of [['pg', [['Bench Recipes', 'bench'], ['Artificer Workshop', 'workshop'], ['Item Recipes', 'item']]], ['gm', [['Hidden Recipes', 'hidden'], ['Trophy Recipes', 'trophy']]]]) {
      for (const b of books(g, which)) {
        let d; try { d = await book(b); } catch (e) { continue; }
        for (const sec of Array.isArray(d) ? d : []) for (const [h, kind] of tabs) if ((sec.x || '').includes('### ' + h)) parseTable(sec.x, h, kind, kind === 'item' ? String(sec.s || 'Items').replace(/^\d+\.\s*/, '') : '').forEach(add);
      }
    }
    if (out.length) CACHE[key] = out;
    return out;
  }
  /* Learned recipes (Claude Duet, 2026-12-19, Jonathan: "make something that you can salvage or take apart to learn the recipe").
     Plain gear, supplies, tech, bench and trophy recipes stay known to everyone, as the books say. Magic item recipes (the four
     "Magic Items" sections of Item Recipes) and hidden recipes have to be learned: take one of the item apart (Salvage), study
     a blueprint, or find the mix by experiment. A hero who has already made one keeps it. Learned names go in c.craft.known. */
  const MAGICCAT = /^magic items\b/i;
  const needsLearn = r => !!r && (r.kind === 'hidden' || (r.kind === 'item' && MAGICCAT.test(r.cat || '')));
  const learned = (c, r) => { const k = skill(c); return k.known.some(n => nn(n) === nn(r.name)) || !!k.made[r.name]; };
  const knows = (c, r) => r.kind === 'bench' || r.kind === 'combo' || r.kind === 'trophy' || (r.kind === 'item' && (!needsLearn(r) || learned(c, r))) || (r.kind === 'workshop' && isArt(c)) || (r.kind === 'hidden' && learned(c, r));

  /* ---------- the hero's materials ---------- */
  // gear the books name plainly, but the Machine Age kit renames (a dagger is a Shiv, a shield a Stop-sign shield)
  const ALIAS = { dagger: /\b(dagger|shiv)\b/, shield: /\bshield\b/, 'leather armor': /\b(leather armor|biker leathers)\b/, spear: /\bspear\b/ };
  const unQ = ik => ik.replace(/^(fine|masterwork|exquisite) /, '').replace(/ \d+$/, '');   // a Fine or Masterwork item still counts as the plain one
  // Grok (Builder), 2027-01-02 (batch 17): ammunition named after its weapon is a separate item, not the weapon itself.
  const ammoOnly = (mk, ik) => {
    const k = String(ik || '').replace(/^(fine|masterwork|exquisite) /, '');
    return k !== mk && k.startsWith(mk + ' ') && /^(?:needles?|bullets?|bolts?|arrows?|darts?|ammunition|ammo|cartridges?|rounds?|pellets?)(?:\s|$)/i.test(k.slice(mk.length + 1));
  };
  const fits = (mk, ik, name) => !ammoOnly(mk, ik) && (ik === mk || ik.startsWith(mk + ' ') || unQ(ik) === mk || unQ(ik).startsWith(mk + ' ') || (ALIAS[mk] ? ALIAS[mk].test(String(name || '').toLowerCase()) : false));
  // what the hero can put on the table: every item but coins, less one of each thing equipped
  function pantry(c) {
    const by = {}, list = [];
    for (const t of gItems(c)) {
      if (!t || COINRE.test(t)) continue;
      const p = invParse(t), k = matKey(p.name);
      if (/^(?:an?\s+)?(?:scars?|tattoos?|birthmark|brand)\b(?!\s+of\b)/i.test(p.name)) continue;   // a look, not a material (Claude Duet, 2026-12-14)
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
    const used = {}, got = r.mats.map(() => 0);
    // Grok (Builder), 2027-01-02 (batch 17): reserve exact items before broader matches can take them.
    for (const pass of [0, 1]) {
      for (let j = 0; j < r.mats.length; j++) {
        const m = r.mats[j];
        for (const k of Object.keys(mix)) {
          if (used[k]) continue;
          const exact = k === m.key || unQ(k) === m.key;
          if (pass === 0 ? exact : fits(m.key, k, names[k] || k)) { got[j] += mix[k]; used[k] = 1; }
        }
      }
    }
    return r.mats.every((m, j) => got[j] === m.qty) && Object.keys(mix).every(k => used[k]);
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
      if (!needsLearn(r) || knows(c, r) || slotNeed(r) > grid.n) continue;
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

  // three failed experiments in a row: the bench master points at one material of the closest unknown recipe that fits the grid
  function benchTip(c, mix, list, P, grid) {
    const pool = list.filter(r => needsLearn(r) && !knows(c, r) && slotNeed(r) <= grid.n);
    if (!pool.length) return '';
    let bestR = null, bs = -1;
    for (const r of pool) { const k = closeness(mix, r, P), sc = k.inR / Math.max(k.total, r.units) + Math.random() * 0.01; if (sc > bs) { bs = sc; bestR = r; } }
    const names = {}; for (const x of P || []) names[x.key] = x.name;
    const missing = bestR.mats.filter(m => !Object.keys(mix).some(k => fits(m.key, k, names[k] || k)));
    const m = (missing.length ? missing : bestR.mats)[Math.floor(Math.random() * (missing.length || bestR.mats.length))];
    return 'The bench master leans over: "Ever worked with ' + m.name.toLowerCase() + '? I know a recipe that wants ' + m.qty + ' of ' + (m.qty > 1 ? 'them' : 'it') + (isArt(c) ? ': ' + bestR.name : '') + '."';
  }

  /* ---------- where the hero is ---------- */
  const hasTools = c => gItems(c).some(t => !COINRE.test(t) && /\b(tools?|kit)\b/i.test(t) && !/explorer'?s pack/i.test(t));
  async function place(g, c) {
    /* Claude Duet, 2026-12-14 (phone test): a fight left in the initiative list after it ended (a DM that forgot to end it)
       kept the table shut with "Finish the fight first". The options on screen decide: fight options mean a fight; peaceful
       options (Search the bodies, Press on...) mean it is over. With no options, the initiative list decides. */
    const opts = (g.options || []).map(String), fightOpt = opts.some(o => /^(press the attack|fall back|protect an ally|help the wounded)$/i.test(o));
    /* Claude Duet, 2026-12-26 (polish pass, fresh tester 4): Craft still made a talisman mid-fight when the fight's chips weren't the
       usual four. A fight in the initiative list now counts unless the chips are plainly peaceful (after-fight or town ones). */
    const peaceful = opts.some(o => /^(search the bodies|search the area|press on|bind wounds|return to |rest\b|rest for the night|look around|visit |check the quest board|head out)/i.test(o));
    const inFight = fightOpt || (Array.isArray(g.init) && g.init.length > 0 && !peaceful) || (Array.isArray(g.pending) && g.pending.some(p => /attack|damage|initiative/i.test(String((p && (p.roll || p.what)) || ''))));
    if (inFight) return { ok: false, why: 'Finish the fight first.' };
    let town = { ok: false, town: '' };
    try { if (W.gocAuto && W.gocAuto.atTown) town = (await W.gocAuto.atTown(g)) || town; } catch (e) {}
    if (town.ok && g.dive && +g.dive.floor > 1) town.town = 'the Floor ' + (+g.dive.floor) + ' Lobby';   // Claude Duet, 2026-12-25 (polish pass, fresh tester): it named the first floor's shrine on Floor 2
    if (town.ok) return { ok: true, table: true, town: town.town || 'town', where: 'At the crafting table' + (town.town ? ' in ' + town.town : '') };
    if (isArt(c)) return { ok: true, table: false, where: 'In the field, with your artificer\'s kit (no disadvantage)' };
    if (hasTools(c)) return { ok: true, table: false, dis: true, where: 'In the field with your tools: checks have disadvantage' + (town.town ? '. The table is in ' + town.town : '') };
    /* Claude Duet, 2026-12-25 (polish pass, fresh tester): with the hero picked and no kit, Combine stayed grey and the guide's
       "Craft something" checkpoint looked stuck. Name who in the party can craft out here. */
    const kit = ((g.chars || []).filter(x => x !== c && x && x.name && (x.ctrl === S.uid || x.ctrl === 'ai') && (isArt(x) || hasTools(x))).map(x => x.name)[0]) || '';
    return { ok: false, why: 'The crafting table is in ' + (town.town || 'town') + '. Out here you need tools (any kit) to craft.' + (kit ? ' ' + kit + ' has tools: pick ' + kit + ' as the crafter above.' : ''), where: 'No table here' };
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
  /* Quality (Claude Duet, 2026-12-14, player's guides "Quality"): beat the DC by 5 or more and the item is Fine; by 10 or more at
     crafting level 8 or higher, Masterwork. Fine weapons add 1 to attack rolls; Fine armor and shields are fitted (no Strength
     need, no Stealth disadvantage); Fine healing or damage items add 2. Masterwork weapons and armor carry "+1" in the name, so
     the game's gear rules read them like any +1 item (attack and damage, or AC); Masterwork healing or damage items add 4. */
  const WEPRE = /(sword|blade|axe|bow|hammer|spear|staff|knife|club|gun)\b|\b(dagger|shiv|hatchet|lance|glaive|halberd|pike|trident|pistol|rifle|shotgun|carbine|mace|maul|whip|flail|sickle|scythe|cleaver|machete|katana|jian|dao|weapon|javelin|rapier|scimitar)\b/i;
  const ARMRE = /\b(armor|armour|shield|buckler|vest|coat|plate|mail|harness|robe|leathers|breastplate|jacket|duster)\b|\bAC \d/i;
  const CONRE = /\b(heals?|regains?|hit points|damage)\b/i;
  function qualityKind(r) {
    const t = r.name + ' ' + r.note;
    if (ARMRE.test(t) && !/\b(weapon|melee|ranged)\b/i.test(r.note)) return 'armor';
    if (WEPRE.test(r.name) || /\b(melee|ranged) weapon\b|^(dagger|weapon)\b|^\d+d\d+ (slashing|piercing|bludgeoning)\b/i.test(r.note)) return 'weapon';
    if (CONRE.test(r.note)) return 'use';
    return '';
  }
  function qualityOf(c, r, R) {
    const qk = qualityKind(r); if (!qk || !R.ok) return { tier: '', qk };
    const by = R.tot - R.dc;
    const lv = skill(c).lv;
    // Claude Duet, 2026-12-22 (content batch 2, Jonathan: "At a higher crafting skill you can make a better quality of the same item"):
    // Exquisite, by 15 or more at crafting level 14+ ("+2" on weapons and armor, heals or hurts 6 more). See app/quality.js.
    return { tier: by >= 15 && lv >= 14 ? 'Exquisite' : by >= 10 && lv >= 8 ? 'Masterwork' : by >= 5 && lv >= 3 ? 'Fine' : '', qk }; // Claude Duet, 2026-12-26 (polish, fresh tester 4: everything came out Fine at level 1): Fine from crafting level 3
  }
  /* Claude Duet, 2026-12-23: gear (tools, trophies, trinkets, kits) only gets quality by reforging two of the same; what the
     quality does is written into its description, since there is no +N to read */
  const gearQ = (t, note) => { const n = QN.indexOf(t); return /\b(once (a|per) (day|long rest|week)|times (a|per) day|charges?|uses?\b)/i.test(note || '') ? (n === 1 ? 'one more use' : n + ' more uses') + ' each day or charge' : /\b(tools?|kit|supplies|set)\b/i.test(note || '') || /\b(tools?|kit|supplies)\b/i.test(t) ? '+' + n + ' to checks made with it' : 'it is well made and never breaks by accident' + (n >= 2 ? ', and gives +' + (n - 1) + ' to any check it helps with' : ''); };
  const qualityName = (r, q) => !q.tier ? r.full : q.qk === 'gear' ? q.tier + ' ' + r.name + ' (' + (r.note ? r.note + '; ' : '') + q.tier + ': ' + gearQ(q.tier, r.note + ' ' + r.name) + ')' : q.tier + ' ' + r.name + (q.qk !== 'use' ? (q.tier === 'Exquisite' ? ' +2' : q.tier === 'Masterwork' ? ' +1' : '') : '') + (r.note ? ' (' + r.note + ')' : '');
  // one attempt at a known recipe (the table's Craft button, the queue and Auto all come here)
  async function makeOnce(c, r, where, opts) {
    opts = opts || {};
    const k = skill(c), grid = gridOf(k.lv);
    if (slotNeed(r) > grid.n) return { stop: r.name + ' needs ' + slotNeed(r) + ' components; your table holds ' + grid.n + '. Crafting level ' + lvForUnits(slotNeed(r)) + ' unlocks it.' };
    if (makeable(c, r) <= 0) return { stop: 'Out of materials for ' + r.name + ' (needs ' + r.mats.map(m => m.qty + ' ' + m.name).join(', ') + ').' };
    if (r.refine && k.lv < QLV[r.qTier]) return { stop: 'Reforging into ' + QN[r.qTier] + ' quality needs crafting level ' + QLV[r.qTier] + '.' };
    const exp = !!opts.experiment, inv = !!opts.invent, R = roll(c, r, { experiment: exp, adv: exp && isArt(c), dis: where && where.dis }); // Claude Duet, 2026-12-26 (polish, fresh tester 4: free mixes were near-automatic): an artificer's advantage is on experiments, as the book says, not on inventions
    let line, up = 0, made = false, batch = 1;
    const Q = r.refine ? { tier: R.ok ? QN[r.qTier] : '', qk: r.qk || qualityKind(r) || 'gear' } : qualityOf(c, r, R);
    if (R.ok) {
      takeMats(c, r); c.inv = invAdd(c.inv, qualityName(r, Q)); made = true;
      /* Claude Duet, 2026-12-22 (content batch 3; the balance thread's combination run found ~110 cheap items per age that cost
         more to make than to buy, like a 1 gp Lamp from 13 gp of parts): cheap gear (worth 50 gp or less) whose materials are
         worth more than it comes out as a batch, enough to match the materials' worth, at most 5. Never more than the parts are worth. */
      try {
        if (!r.refine && r.kind !== 'combo' && r.gp > 0 && r.gp <= 50 && W.gocGather && G()) {
          const D = await W.gocGather.data(G().world, gmode(G()));
          const parts = r.mats.reduce((s, m) => s + m.qty * (((D && D.matBy && D.matBy[matKey(m.name)]) || {}).gp || 0), 0);
          if (parts > r.gp * 1.5) batch = Math.max(1, Math.min(5, Math.floor(parts / r.gp)));
        }
      } catch (e) {}
      for (let i = 1; i < batch; i++) c.inv = invAdd(c.inv, qualityName(r, Q));
      k.made[r.name] = (k.made[r.name] || 0) + 1; k.failRun = 0;
      if (Q.tier) { k.qual = k.qual && typeof k.qual === 'object' ? k.qual : {}; k.qual[Q.tier] = (+k.qual[Q.tier] || 0) + 1; } // Claude Duet, 2026-12-22: quality count for achievements
      let xp = r.dc + 2 * Math.min(24, r.hours);
      if (exp) { k.known.push(r.name); xp += 2 * r.dc; }
      let fresh = false;
      if (inv) { fresh = remember(c, r); if (fresh) xp += r.dc; }
      /* Claude Duet, 2026-12-24 (Firstforged mark): the first hero on this device to make a mix that isn't a reforge gets their name
         on it, in the crafting line and the hero's journal of inventions */
      let ff = '';
      if (inv && !r.refine && r.sig) { try { const kk = 'gocFF:inv:' + (G() && G().world || 'T') + ':' + r.sig; ff = localStorage.getItem(kk) || ''; if (!ff) { localStorage.setItem(kk, c.name); ff = c.name + '*'; } } catch (e) {} if (ff && k.combos && k.combos[r.sig]) k.combos[r.sig].ff = ff.replace(/\*$/, ''); }
      up = addXP(c, xp);
      recipeEvent(c, r, inv ? (fresh ? 'invented' : 'made') : exp ? 'discovered' : 'made');
      line = inv
        ? c.name + ' combines ' + r.mats.map(m => m.qty + ' ' + m.name).join(' + ') + ' and makes ' + (fresh ? 'something new: ' : '') + (Q.tier ? 'a ' + Q.tier.toLowerCase() + ' ' : '') + r.name + '! (' + R.txt + (r.abWhy ? (R.ab === r.ability ? ', ' + r.ability + ' for ' + r.abWhy : ', Intelligence, as an artificer') : '') + ', ' + r.hours + ' h). ' + (fresh ? 'It is in the crafting list as one of ' + c.name + "'s inventions now. " : '') + '+' + xp + ' crafting XP.'
        : exp
        ? c.name + ' experiments at the table and it works: ' + r.name + '! A new recipe, learned for good (' + R.txt + ', ' + r.hours + ' h). +' + xp + ' crafting XP.'
        : c.name + ' makes ' + (batch > 1 ? 'a batch of ' + batch + ' ' + (Q.tier ? Q.tier.toLowerCase() + ' ' : '') : (Q.tier ? 'a ' + Q.tier.toLowerCase() + ' ' : '')) + r.name + (where && !where.table ? ' in the field' : ' at the crafting table') + ' (' + R.txt + ', ' + r.hours + ' h). +' + xp + ' crafting XP.';
      if (ff && /\*$/.test(ff)) line += ' ✦ Firstforged: ' + c.name + ' is the first to make this mix.';
      if (Q.tier === 'Exquisite') line += ' 💎 Exquisite: ' + (Q.qk === 'weapon' ? '+2 to attack and damage.' : Q.qk === 'armor' ? '+2 to AC, and it fits like a glove.' : 'it heals or hurts 6 more.');
      else if (Q.tier) line += ' ' + (Q.tier === 'Masterwork' ? '✨ Masterwork: ' + (Q.qk === 'weapon' ? '+1 to attack and damage.' : Q.qk === 'armor' ? '+1 to AC, and it fits like a glove.' : 'it heals or hurts 4 more.') : '⭐ Fine work: ' + (Q.qk === 'weapon' ? '+1 to attack rolls.' : Q.qk === 'armor' ? 'fitted, so no Strength need and no Stealth disadvantage.' : 'it heals or hurts 2 more.'));
    } else {
      if (exp) { k.near.push({ mix: r.mats.map(m => m.qty + ' ' + m.name).join('; '), hint: 'This mix is a real recipe. The check failed; try it again.' }); if (k.near.length > 12) k.near.shift(); }
      up = addXP(c, 2);
      line = inv
        ? c.name + ' tries to combine ' + r.mats.map(m => m.qty + ' ' + m.name).join(' + ') + ' for ' + r.hours + ' h, and it falls apart in their hands (' + R.txt + (r.abWhy ? (R.ab === r.ability ? ', ' + r.ability + ' for ' + r.abWhy : ', Intelligence, as an artificer') : '') + '). The materials are kept. +2 crafting XP.'
        : exp
        ? c.name + ' works the mix for ' + r.hours + ' h. It almost holds, and then it doesn\'t (' + R.txt + '). That mix is something real: try it again. The materials are kept. +2 crafting XP.'
        : c.name + ' works on ' + r.name + ' for ' + r.hours + ' h, but it does not come together (' + R.txt + '). The materials are kept. +2 crafting XP.';
    }
    if (up) line += '\n⬆️ Crafting level ' + up + '!' + (gridOf(up).n > grid.n ? ' The table holds ' + gridOf(up).n + ' components now.' : '') + (checkBonus(up) > checkBonus(up - 1) ? ' +' + checkBonus(up) + ' to crafting checks.' : '');
    await saveHero(c);
    /* Claude Duet, 2026-12-26 (fresh tester 4: a failed combine cost nothing and 8 hours of crafting moved no time): every attempt,
       made or not, spends its hours, as the book says ("On a failure, the time passes but nothing is lost"). In the Dive that is the
       floor's watches and torches (app/divekit.js). The day's clock outside the Dive is the content thread's change (gocDayNight.saw). */
    try {
      const tl = W.gocDiveKit && W.gocDiveKit.passHours && G() && gmode(G()) === 'DIVE' ? await W.gocDiveKit.passHours(r.hours) : [];
      if (tl && tl.length) line += '\n' + tl.join(' ');
    } catch (e) {}
    try { if (W.gocSound) W.gocSound.craft(made, Q.tier); } catch (e) {} // Claude Duet, 2026-12-21 (sound)
    try { await post('sys', '🛠️ Crafting', line); } catch (e) {}
    return { made, line, up, tier: Q.tier, batch };
  }
  /* Claude Duet, 2026-12-22 (content batch 2, Jonathan: "Make xp bars for getting to the next tier of a skill as well and give hints
     on how to improve a skill"): under the crafting bar, the quality tiers this crafter can reach (star pills in rarity colours,
     greyed until their level) and a fold-out of ways to earn crafting XP, with how many of the best ready recipe reach the next level. */
  function skillHints(c, k, ready) {
    const Qy = W.gocQuality; if (!Qy) return '';
    const tiers = [1, 2, 3].map(q => `<span class="qpill q${q} ${k.lv >= Qy.LV[q] ? '' : 'off'}">${Qy.STARS[q]} ${Qy.NAMES[q]}${k.lv >= Qy.LV[q] ? '' : ' · level ' + Qy.LV[q]}</span>`).join('');
    const need = k.lv >= MAXLV ? 0 : xpAt(k.lv + 1) - k.xp;
    const best = (ready || []).map(x => ({ r: x.r, xp: x.r.dc + 2 * Math.min(24, x.r.hours) })).sort((a, b) => b.xp - a.xp)[0];
    let nb = 0; for (let l = k.lv + 1; l <= MAXLV; l++) if (checkBonus(l) > checkBonus(l - 1)) { nb = l; break; }
    const ng = nextGridLv(k.lv);
    const tips = [
      'Each item you make gives crafting XP equal to its DC plus 2 for every hour of work (up to 24). Harder, longer recipes level you fastest.',
      'Experimenting (🧪 on a mix close to a recipe) adds twice the DC when it works, and the recipe is yours for good.',
      'Combining your own mix into something new adds its DC again the first time.',
      'A try that fails still gives 2 XP, and you keep the materials.',
      'Monster trophies and fusions are high-DC recipes: good XP once you have the parts.',
    ];
    if (need > 0) tips.unshift('Next level in ' + need + ' XP' + (best ? ', about ' + Math.ceil(need / best.xp) + ' × ' + esc(best.r.name) + ' (' + best.xp + ' XP each)' : '') + '.');
    const gets = [ng ? gridOf(ng).n + ' components at level ' + ng : '', nb ? '+' + checkBonus(nb) + ' to checks at level ' + nb : '', k.lv < 8 ? 'Masterwork at level 8' : k.lv < 14 ? 'Exquisite at level 14' : ''].filter(Boolean);
    return `<div class="bnqual"><span class="muted">Quality:</span> ${tiers}</div><div class="bnsub muted">${esc(Qy.nextHint(k.lv))}</div>
      <details class="skhint"><summary><b>💡 How to raise crafting</b>${gets.length ? ' <span class="muted">· next: ' + esc(gets.join(', ')) + '</span>' : ''}</summary><ul>${tips.map(t => '<li>' + t + '</li>').join('')}</ul></details>`;
  }
  async function studyBlueprint(c, item, list) {
    const k = skill(c), grid = gridOf(k.lv), p = invParse(item);
    const sealed = /^sealed (blueprint|recipe scroll)/i.test(p.name);
    let r = null;
    if (sealed) {
      const pool = list.filter(x => needsLearn(x) && !knows(c, x));
      const fit = pool.filter(x => slotNeed(x) <= grid.n);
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
      if (needsLearn(r) && !k.known.some(n => nn(n) === nn(r.name))) k.known.push(r.name);
      const xp = 10 + r.dc, up = addXP(c, xp);
      line = c.name + ' studies the ' + (sealed ? 'sealed ' : '') + (/scroll/i.test(p.name) ? 'scroll' : 'blueprint') + ' for an hour and learns ' + r.name + ' (' + r.mats.map(m => m.qty + ' ' + m.name).join(', ') + ').' +
        (slotNeed(r) > grid.n ? ' It needs ' + slotNeed(r) + ' components, so it waits for crafting level ' + lvForUnits(slotNeed(r)) + '.' : '') + ' +' + xp + ' crafting XP.' + (up ? '\n⬆️ Crafting level ' + up + '!' : '');
    }
    await saveHero(c);
    try { await post('sys', '🛠️ Crafting', line); } catch (e) {}
    return { line, r };
  }
  const isBlueprint = t => /^(sealed )?(blueprint|recipe scroll|schematic)\b/i.test(invParse(t).name);

  /* ---------- learning a recipe by taking the item apart (Claude Duet, 2026-12-19) ---------- */
  // called by gather.js after a salvage: { line, learned } (line is '' when there is nothing to say)
  async function learnFrom(c, r) {
    if (!r) return { line: '', learned: false };
    const k = skill(c);
    if (r.kind === 'workshop' && !isArt(c)) return { line: 'Only an artificer can learn ' + r.name + ' from its parts.', learned: false };
    if (knows(c, r)) return { line: 'Its recipe (' + r.mats.map(m => m.qty + ' ' + m.name).join(', ') + ') is already in ' + c.name + "'s crafting list.", learned: false };
    k.known.push(r.name); recipeEvent(c, r, 'learned');
    const xp = 10 + r.dc, up = addXP(c, xp), grid = gridOf(k.lv);
    await saveHero(c);
    return { learned: true, up, line: '📜 ' + c.name + ' learns the recipe for ' + r.name + ': ' + r.mats.map(m => m.qty + ' ' + m.name).join(', ') + '. It is in the crafting list now.' +
      (slotNeed(r) > grid.n ? ' It needs ' + slotNeed(r) + ' components, so it waits for crafting level ' + lvForUnits(slotNeed(r)) + '.' : '') + ' +' + xp + ' crafting XP.' + (up ? '\n⬆️ Crafting level ' + up + '!' : '') };
  }
  // Material tag and recipe for one item, for the item sheet: { god, recipe, known, uses:[names], n }
  const GODRE = /divine relic|\bgod'?s?\s+(relic|drop)|godslay|dropped by (?:a |the )?god|slain god/i;
  const isGodItem = t => GODRE.test(String(t || ''));
  const baseOf = n => String(n || '').replace(/^(fine|masterwork|exquisite)\s+/i, '').replace(/\s*\+\d+\s*$/, '').trim();
  async function itemInfo(g, c, item) {
    const p = invParse(item), name = p.name, list = withCombos(await allRecipes(g), c);
    if (isGodItem(item)) return { god: true, recipe: null, known: false, uses: [], n: 0 };
    const recipe = list.find(r => nn(r.name) === nn(baseOf(name))) || null;
    const ik = matKey(name), uses = list.filter(r => r.mats.some(m => fits(m.key, ik, name)));
    uses.sort((a, b) => (knows(c, b) ? 1 : 0) - (knows(c, a) ? 1 : 0) || a.dc - b.dc);
    return { god: false, recipe, known: !!recipe && knows(c, recipe), learnable: needsLearn(recipe), uses: uses.map(r => r.name), n: uses.length };
  }
  // the material keys of this age and mode, once its recipes are loaded (for the 🧩 mark on inventory tiles); null until then
  function matSet(g) {
    if (!g) return null;
    const L = CACHE[g.world + '/' + gmode(g)];
    if (!L) { try { allRecipes(g).catch(() => {}); } catch (e) {} return null; }
    if (L._mats) return L._mats;
    const keys = new Set(); for (const r of L) for (const m of r.mats) keys.add(m.key);
    Object.defineProperty(L, '_mats', { value: { keys, has: (name) => { const k = matKey(baseOf(name)); if (keys.has(k)) return true; for (const m of keys) if (fits(m, k, name)) return true; return false; } } });
    return L._mats;
  }

  /* ---------- combining anything (Claude Duet, 2026-12-19, Jonathan: "I want more items and more craftables... They can make their
     own items with basically unlimited potential. Figure out a way to basically combine almost everything. Even if it's stupid").
     Any mix on the grid that no recipe matches now makes something: an invention built from what went in. Each item gives traits
     (elements from its name and stats, a form: weapon, armor, shield, drink, food, light, tool, gem or plain stuff, and a worth
     from its recipe value or the material catalog). The strongest form decides what comes out, the elements give it a power,
     the total worth sets its tier (and so the check), and odd company (bread on a sword) gives it a quirk. The result comes
     from the mix itself (a seeded roll on the mix and the age), so the same mix always makes the same thing, for every hero.
     A made invention is learned: it joins that hero's recipes as "My inventions" (c.craft.combos) and can be made again.
     Hand-made recipes always win: a mix that matches one makes that instead. Gods' relics can go in, but what comes out is
     never more than very rare and is never a relic. Inventions sell for less than their parts, so combining is not a gold mine. */
  const ELEM = [
    ['fire', /fire|flame|ember|burn|\bash(es|en)?\b|fuel|oil|coal|magma|blaze|heat|smold|scorch|pyre|cinder|phoenix|chili|pepper|torch|flare|candle/i, ['Smoldering', 'Scorching', 'Ember-Kissed', 'Blazing'], 'fire'],
    ['cold', /ice|frost|cold|snow|chill|frozen|glacier|winter|rime|hail/i, ['Frostbitten', 'Rimed', 'Chilling', 'Glacial'], 'cold'],
    ['lightning', /shock|lightning|storm|\barc\b|spark|battery|volt|charge|electr|copper|lithium|coil|thunderbird|tesla/i, ['Crackling', 'Sparking', 'Storm-Wired', 'Arcing'], 'lightning'],
    ['acid', /acid|corros|slime|bile|ooze|caustic|vinegar/i, ['Corroded', 'Sizzling', 'Caustic', 'Dripping'], 'acid'],
    ['poison', /poison|venom|toxin|toxic|gland|spore|\brad|fung|mushroom|sting|blight|rot\b/i, ['Venomous', 'Toxic', 'Festering', 'Sickly'], 'poison'],
    ['radiant', /holy|radiant|\bsun\b|sunlight|daylight|starlight|\blight (stone|orb|crystal)|\blens|prism|blessed|halo|\bgold\b|saint|sacred|dawn|prayer|jade/i, ['Hallowed', 'Gleaming', 'Sunlit', 'Shining'], 'radiant'],
    ['necrotic', /bone|grave|death|necro|shadow|ghost|soul|blood|skull|corpse|wraith|crypt|tomb/i, ['Grave-Touched', 'Bone-Bound', 'Shadowed', 'Haunted'], 'necrotic'],
    ['psychic', /mind|dream|psych|brain|memory|whisper|eye\b|thought/i, ['Dreaming', 'Whispering', 'Mind-Bent', 'Staring'], 'psychic'],
    ['thunder', /thunder|boom|explos|powder|blast|bomb|grenade|drum|roar/i, ['Booming', 'Rumbling', 'Thundering', 'Loud'], 'thunder'],
    ['force', /force|\bqi\b|spirit|beast core|core\b|arcane|mana|essence|rune|talisman|crystal/i, ['Humming', 'Thrumming', 'Qi-Bright', 'Resonant'], 'force']
  ];
  // Claude Duet, 2026-12-23 (Jonathan: "fuse weapons and ammunition together"): ammunition is its own form on the grid
  const AMMORE = /\b(arrows|bolts|bullets|shells|darts|ammunition|ammo|rounds|cartridges|needles|slugs|quarrels)\b/i;
  const FORM = [
    ['ammo', t => AMMORE.test(t) && !/\b(armor|shield|plate|fragment|launcher|bow|gun|rifle|pistol|sling)\b/i.test(t)],
    ['weapon', t => WEPRE.test(t) || /\b(weapon|melee|ranged)\b|\d+d\d+ (slashing|piercing|bludgeoning)/i.test(t)],
    ['shield', t => /\bshield|buckler\b/i.test(t)],
    ['armor', t => ARMRE.test(t)],
    ['drink', t => /\b(potions?|pills?|salves?|elixirs?|tonics?|draughts?|stim-?packs?|stims?|serums?|brews?|tea|medicines?|antidotes?|antitoxin|vials?|flasks?)\b/i.test(t)],
    ['food', t => /\b(food|rations?|bread|loaf|meat|fruits?|soup|noodles?|jerky|cheese|eggs?|rice|buns?|cakes?|pies?|stew|candy|snacks?|apples?|dumplings?)\b/i.test(t)],
    ['light', t => /torch|lamp|lantern|candle|flare|glowstick|flashlight/i.test(t)],
    ['gem', t => /gem|jewel|ruby|sapphire|emerald|diamond|pearl|jade|crystal|ring\b|amulet|locket|necklace|pendant/i.test(t)],
    ['tool', t => /tool|kit\b|rope|crowbar|hammer|pick\b|wrench|goggles|lens|mask|scope|drone|device|gadget|implant/i.test(t)]
  ];
  const QUIRKS = ['It hums when nobody is looking.', 'It smells faintly of soup.', 'It squeaks every time it does its job.', 'It is warm to the touch, always.',
    'It leaves a trail of glitter you can never fully clean up.', 'It insists, quietly, that it is a hat.', 'Small animals follow it around.',
    'It gets slightly heavier when you lie.', 'It tastes like copper, if you lick it. Why would you lick it.', 'It sneezes. Nobody knows how.',
    'Once a day it whistles the first four notes of a song nobody remembers.', 'It looks a little embarrassed about what it is made of.',
    'It is sticky in a way that never comes off on your hands.', 'It glows a soft green when someone nearby is hungry.',
    'It refuses to be put down on the floor and falls over sideways instead.', 'Merchants look at it and then at you, for a long time.',
    'It rattles. You have checked. There is nothing loose inside.', 'Birds land on it.', 'It makes your other gear look nervous.', 'Every so often it burps out a little smoke.'];
  const SILLY = ['Questionable', 'Improbable', 'Lopsided', 'Suspicious', 'Ill-Advised', 'Bewildering', 'Unlikely', 'Haphazard'];
  const TIERN = ['odd', 'uncommon', 'rare', 'very rare', 'legendary'];
  const tierOf = gp => gp >= 30000 ? 4 : gp >= 6000 ? 3 : gp >= 1000 ? 2 : gp >= 100 ? 1 : 0;
  function seeded(str) { let h = 2166136261 >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return () => { h ^= h << 13; h >>>= 0; h ^= h >> 17; h ^= h << 5; h >>>= 0; return (h % 100000) / 100000; }; }
  const cap1 = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);
  // traits of one pack item: { name, form, elems:{}, gp, god, dice, kind }
  function traitsOf(x, list, D) {
    const raw = String(x.raw || x.name), name = x.name, t = name + ' ' + raw, god = isGodItem(raw);
    const r = list.find(rr => nn(rr.name) === nn(baseOf(name)));
    const mat = D && D.matBy ? D.matBy[matKey(name)] : null;
    let gp = r ? r.gp : mat ? mat.gp : 0;
    if (!gp) { const m = raw.match(/(\d[\d,]*)\s*gp/i); gp = m ? +m[1].replace(/,/g, '') : /legendary/i.test(raw) ? 30000 : /very rare/i.test(raw) ? 8000 : /\brare\b/i.test(raw) ? 1500 : /uncommon|magic/i.test(raw) ? 300 : 5; }
    if (god) gp = Math.min(gp || 20000, 20000);
    /* Claude Duet, 2026-12-27 (polish, fresh tester 4: a cleaver and scrap came out radiant): a weapon's stat words ("slashing" held "ash",
       the "light" property read as light) no longer count as elements */
    const tE = t.replace(/\b(slashing|piercing|bludgeoning|light|heavy|finesse|thrown|versatile|reach|two-handed|loading|ammunition|special|range)\b/gi, ' ');
    const elems = {}; for (const [k, re] of ELEM) if (re.test(tE) || (mat && re.test(mat.type || ''))) elems[k] = 1;
    /* Claude Duet, 2026-12-22 (combination simulation): the name decides the form first, so a Servo-arm backpack whose text
       mentions a shield is no longer read as a shield; the description is the fallback. */
    let form = 'stuff'; for (const [f, test] of FORM) if (test(name)) { form = f; break; }
    if (form === 'stuff') for (const [f, test] of FORM) if (test(t) && ((f !== 'shield' && f !== 'armor') || /\bAC\b/.test(t))) { form = f; break; } // a description that only mentions a shield ("a shield's worth of scrap") doesn't make one
    if (mat && form === 'stuff') form = 'material';
    const dice = ((raw + ' ' + (r ? r.note : '')).match(/\b(\d+d\d+)\s+(slashing|piercing|bludgeoning)\b/i) || []);
    return { raw, name: baseOf(name), form, elems, gp, god, dice: dice[1] ? dice[1] + ' ' + dice[2].toLowerCase() : '', ac: +(((raw + ' ' + (r ? r.note : '')).match(/\bAC\s*(\d+)/i) || [])[1] || 0), r };
  }
  /* Claude Duet, 2026-12-23 (Jonathan: "making sure everything has a fusion or something of the sort"): reforging. Two
     copies of the same finished thing (weapon, armor, potion, tool, trophy piece, gear) on the grid, with any materials as polish, fuse into one copy a quality step
     above the lowest copy: Fine, then Masterwork (crafting level 8), then Exquisite (14). So every craftable thing has a
     fusion. Gear with no +N says what its quality does in its description (one more use a day, +N to checks with a tool). Worth at most 90% of what went in, so it is never a money maker. */
  const QN = ['', 'Fine', 'Masterwork', 'Exquisite'], QLV = [0, 3, 8, 14]; // Fine from crafting level 3 (2026-12-26)
  const qTierOf = n => { const m = String(n || '').match(/^(fine|masterwork|exquisite)\s/i); return m ? QN.findIndex(q => q.toLowerCase() === m[1].toLowerCase()) : 0; };
  function refineOf(parts, P) {
    const fin = parts.filter(p => p.form !== 'material' && p.form !== 'stuff' || (p.r && p.form === 'stuff'));
    if (!fin.length || fin.some(p => !p.r || nn(p.r.name) !== nn(fin[0].r.name))) return null;
    const base = fin[0].r, copies = fin.reduce((s, p) => s + p.qty, 0); if (copies !== 2) return null; // three or more forge together instead (more dice)
    if (fin.some(p => p.form === 'material') || /^(material|salvage)$/i.test(base.kind || '')) return null;
    const rawOf = p => { const x = P.find(q => q.key === p.key); return x ? String(x.name || x.raw || '') : p.key; };
    const low = Math.min(...fin.map(p => qTierOf(rawOf(p)))); if (low >= 3) return null;
    const qTier = low + 1, units = parts.reduce((s, p) => s + p.qty, 0), worth = parts.reduce((s, p) => s + (p.gp || 0) * p.qty, 0);
    const gp = Math.max(1, Math.round(Math.min(worth * .9, (base.gp || 1) * (1 + .5 * qTier))));
    return { name: base.name, full: base.full, note: base.note, ability: base.ability, dc: Math.min(25, (+base.dc || 10) + 2 * qTier), hours: Math.max(1, (+base.hours || 1) + qTier),
      value: gp.toLocaleString('en-US') + ' gp', gp, kind: 'combo', cat: 'My inventions', tier: 0, out: 'refine', refine: true, qTier, qk: qualityKind(base) || 'gear',
      mats: parts.map(p => ({ qty: p.qty, name: p.key, key: p.key })), units };
  }
  const dieOf2 = d => { const m = String(d || '').match(/(\d+)d(\d+)\s+(slashing|piercing|bludgeoning)/i); return m ? { n: +m[1], f: +m[2], t: m[3].toLowerCase() } : null; };
  // what a mix makes: a recipe-shaped object (kind 'combo'), or null when fewer than two things are on the grid
  function invent(g, mix, P, list, D) {
    const units = Object.values(mix).reduce((s, n) => s + n, 0); if (units < 2) return null;
    const sig = mixSig(mix), rnd = seeded((g.world || 'T') + '|' + sig), pick = a => a[Math.floor(rnd() * a.length) % a.length];
    const parts = Object.keys(mix).map(k => { const x = P.find(p => p.key === k) || { key: k, name: k, raw: k }; return Object.assign(traitsOf(x, list, D), { key: k, qty: mix[k] }); });
    const forms = {}; for (const p of parts) forms[p.form] = (forms[p.form] || 0) + p.qty;
    { const rf = refineOf(parts, P); if (rf) return Object.assign(rf, { sig }); }
    const order = ['weapon', 'ammo', 'shield', 'armor', 'drink', 'food', 'light', 'gem', 'tool', 'material', 'stuff'];
    /* Claude Duet, 2026-12-23 (Jonathan: "Weapons can also be fused with another weapon or multiple other weapons too. Or weapons
       and regular items to make another item or another weapon", "Need combinations up to combining 16 items", "Include weapons
       and ammo too"). What comes out: a weapon when weapons are at least a third of the finished things on the grid, or any
       ammunition goes in with them (a loaded weapon); ammunition alone or mostly makes better ammunition; otherwise the finished
       thing there is most of wins (materials and odd stuff only add power), so a sword in a pile of potions makes a potion. */
    const iU = order.slice(0, 9).reduce((s, f) => s + (forms[f] || 0), 0), wU = forms.weapon || 0, aU = forms.ammo || 0;
    let out;
    if (wU && (aU || wU * 3 >= iU)) out = 'weapon';
    else if (aU && aU * 2 >= iU) out = 'ammo';
    else out = order.slice(0, 9).filter(f => forms[f]).sort((a, b) => forms[b] - forms[a] || order.indexOf(a) - order.indexOf(b))[0] || 'charm';
    const base = parts.filter(p => p.form === out || (out === 'charm')).sort((a, b) => b.gp - a.gp)[0] || parts[0];
    const others = parts.filter(p => p !== base);
    const eCount = {}; for (const p of parts) for (const e of Object.keys(p.elems)) eCount[e] = (eCount[e] || 0) + p.qty;
    let elems = Object.keys(eCount).sort((a, b) => eCount[b] - eCount[a] || a.localeCompare(b));
    /* Claude Duet, 2026-12-25 (polish pass, fresh tester Run 11): Javelin + Pine torch came out "Bone-Bound" with nothing bone in it,
       because a mix with no element got a random one. A torch is fire now, and a mix with no element at all just hums (force). */
    if (!elems.length) elems = ['force'];
    const E1 = ELEM.find(e => e[0] === elems[0]), E2 = elems[1] ? ELEM.find(e => e[0] === elems[1]) : null;
    const worth = parts.reduce((s, p) => s + p.gp * p.qty, 0), god = parts.some(p => p.god);
    let tier = Math.min(tierOf(worth), god ? 3 : 4); if (units >= 3 && tier < 1 && worth >= 40) tier = 1;
    const silly = Object.keys(forms).length >= 3 || (forms.food && (forms.weapon || forms.armor || forms.shield)) || (forms.drink && forms.armor);
    const quirk = silly || rnd() < .35 ? pick(QUIRKS) : '';
    // the name: adjective from the main element, a part from the second thing, the base item's noun
    const GENERIC = /^(bundles?|sheets?|spools?|jars?|tins?|planks?|cords?|shards?|packs?|scraps?|chunks?|vials?|pieces?|bits?|lumps?|bags?|bottles?)$/i;
    const wordOf = n => { const w = String(n).split(/\s+of\s+/i)[0].split(/\s+/).filter(Boolean); const last = w[w.length - 1] || n; return cap1((GENERIC.test(last) && w.length > 1 ? w[0] : last).replace(/s$/, '')); };
    const adj = pick(E1[2]); let part = others.length ? wordOf(others.sort((a, b) => b.qty - a.qty)[0].name) : '';
    /* Claude Duet, 2026-12-22 (combination simulation): two pills made "Qi-Bright Pill" for 26 different mixes; when the second
       thing's word is the base's own noun, use its first word instead ("Spirit-gathering"). */
    if (others.length && nn(part) === nn(wordOf(base.name))) { const fw = cap1(String(others[0].name).split(/\s+/)[0]); if (nn(fw) !== nn(part)) part = fw; }
    const JOIN = { weapon: ['Hilted', 'Bound', 'Tipped', 'Wrapped'], armor: ['Lined', 'Plated', 'Stitched', 'Studded'], shield: ['Faced', 'Rimmed', 'Banded'], /* Claude Duet, 2026-12-27 (tester 4: a "Fuel-Studded" bow equipped as leather armour): no armour words on weapons and shields */ drink: ['Infused', 'Steeped', 'Laced'], food: ['Stuffed', 'Glazed', 'Crusted'] };
    /* Claude Duet, 2026-12-26 (polish, fresh tester 4): an invention fused again kept its whole name, so names snowballed
       ("Fine Ill-Advised Sickly Torch-Studded Gleaming Dagger-Bound Light hammer"). A part that is itself an invention, or carries
       a quality or size word, gives only its root noun ("Light hammer"). */
    const ADJW = new Set([].concat(...ELEM.map(e => e[2]), SILLY, ['Fine', 'Masterwork', 'Exquisite', 'Great', 'Grand', 'Paragon']).map(w => nn(w)));
    const rootOf = n0 => { let w = String(n0).split(/\s+/).filter(Boolean); const j = w.map(x => /-(Hilted|Bound|Studded|Tipped|Banded|Wrapped|Lined|Plated|Stitched|Faced|Rimmed|Infused|Steeped|Laced|Stuffed|Glazed|Crusted|Fused|Wired)$/i.test(x)).lastIndexOf(true); if (j >= 0 && j < w.length - 1) w = w.slice(j + 1); while (w.length > 1 && ADJW.has(nn(w[0]))) w = w.slice(1); return w.join(' '); };
    const baseNm = rootOf(base.name);
    const noun = out === 'charm' ? pick(['Charm', 'Trinket', 'Contraption', 'Doohickey', 'Fetish', 'Gizmo', 'Bauble', 'Totem', 'Widget', 'Curio', 'Whatsit', 'Thingamajig', 'Oddment', 'Gadget', 'Knickknack']) : out === 'drink' ? (/pill/i.test(base.name) ? 'Pill' : pick(['Tonic', 'Brew', 'Draught', 'Concoction'])) : out === 'food' ? pick(['Snack', 'Stew', 'Ration', 'Bite', 'Loaf']) : cap1(baseNm);
    const SIZE = units >= 16 ? 'Paragon ' : units >= 9 ? 'Grand ' : units >= 6 ? 'Great ' : ''; // Claude Duet, 2026-12-23: big mixes read big
    const name = SIZE + (silly ? pick(SILLY) + ' ' : '') + adj + ' ' + (part && out !== 'charm' && nn(part) !== nn(noun) ? part + '-' + pick(JOIN[out] || ['Bound', 'Fused', 'Wired', 'Laced']) + ' ' : part && out === 'charm' ? (nn(wordOf(base.name)) !== nn(part) ? wordOf(base.name) + '-and-' : '') + part + ' ' : '') + noun; // Claude Duet, 2026-12-22: a charm names both main parts ("Staring Eye Gizmo" came from 31 different mixes)
    // what it does, by form and tier (bonuses stay small: +1 at rare, +2 at very rare, +3 legendary)
    const dmg = ['1', '1d4', '1d6', '2d6', '3d6'][tier], plus = [0, 0, 1, 2, 3][tier], el = E1[3], el2 = E2 ? E2[3] : '';
    /* Claude Duet, 2026-12-23: bigger mixes stack more. Elements that count: 1 for 2–3 things on the grid, 2 for 4–7, 3 for 8–11,
       4 for 12 or more, but never more than the tier allows (2 for odd and uncommon, 3 rare, 4 very rare and up). Each extra element adds its own smaller die. Riders (debuffs) on a weapon or ammunition: 1 for every 5
       things, +1 when ammunition went in, at most 2, taken from the elements in the mix. Extra weapons add dice: +1 die for every
       two more weapons, at most +1 (caps from the balance sim, 2026-12-23). */
    /* Claude Duet, 2026-12-27 (polish, fresh tester 4; Jonathan Dec 22: "more elemental or debuffs stacked on to the attack"): fusing an
       invention again kept only the new top element, so the old effect was lost. A part that is already an invention brings its elements
       and riders along: the new one keeps at least as many, plus one more when something new went in, within the tier's caps. */
    const prev = parts.filter(p => /\binvention\b/i.test(String(p.raw || '')));
    const prevE = prev.reduce((m, p) => Math.max(m, Object.keys(p.elems).length), 0);
    let nE = Math.min(4, 1 + Math.floor(units / 4), [2, 2, 3, 4, 4][tier]);
    if (prevE) {
      nE = Math.min([2, 2, 3, 4, 4][tier], Math.max(nE, prevE + (elems.length > prevE ? 1 : 0)));
      const old = new Set(prev.flatMap(p => Object.keys(p.elems)));   // what it already did goes first, so a cap drops the new, not the old
      elems = elems.filter(k => old.has(k)).concat(elems.filter(k => !old.has(k)));
    }
    const EL = elems.slice(0, nE).map(k => ELEM.find(e => e[0] === k)[3]);
    /* Claude Duet, 2026-12-23 (balance sim: a full grid printed 67 average a hit): extra damage dice in all stay within the fight's
       cap, 1d6 at odd and uncommon, 2d6 rare, 3d6 very rare, 4d6 legendary. The first element takes what the others leave; each
       other element takes one smaller die. Resistances still count every element. */
    const budget = [1, 1, 2, 3, 4][tier], ELd = EL.slice(0, Math.max(1, budget + ((prevE || units >= 4) ? 1 : 0))) /* a re-fused invention keeps one more element die (2026-12-27) */, small = aU ? 'd6' : 'd4';
    const elDice = ELd.map((e, i) => (i === 0 ? (tier === 0 && !aU ? dmg : Math.max(1, budget - (ELd.length - 1)) + 'd6') : '1' + small) + ' ' + e).join(', ');
    const RIDE = { fire: 'it catches fire (1d4 fire at the start of each of its turns until it spends an action to put it out)', cold: 'its speed is halved until your next turn', lightning: "it can't take reactions until its next turn", acid: 'its AC drops by 1 until it washes off (up to 3)', poison: 'it makes a DC 13 Constitution save or is poisoned until the end of its next turn', radiant: "it glows for 1 minute and can't turn invisible", necrotic: "it can't regain hit points until your next turn", psychic: 'it has disadvantage on its next attack roll', thunder: 'it is pushed 5 feet away', force: 'a Medium or smaller target makes a DC 13 Strength save or falls prone' };
    const prevR = prev.reduce((m, p) => Math.max(m, Object.values(RIDE).filter(t => String(p.raw || '').toLowerCase().includes(String(t).slice(0, 24).toLowerCase())).length), 0);
    const nR = Math.min(2, Math.max(Math.floor(units / 5) + (aU ? 1 : 0), prevR + (prevR && elems.length > prevE ? 1 : 0))), riders = EL.slice(0, nR).map(e => RIDE[e]).filter(Boolean);
    /* Claude Duet, 2026-12-24 (element chains): two elements in a weapon or ammunition that react make a chain, named, with a
       small effect on a hit and no extra dice (the damage caps stay as they are) */
    const CHAIN = { 'cold+fire': ['Thermal shock', "the target's AC drops by 1 until your next turn"], 'fire+poison': ['Toxic smoke', 'each other creature within 5 feet of the target takes 1d4 poison damage'],
      'acid+lightning': ['Arc', 'the lightning jumps to one more creature within 10 feet for 1d4 lightning damage'], 'lightning+thunder': ['Thunderclap', 'the target is deafened until the end of its next turn'],
      'cold+force': ['Shatter', 'a roll of 19 or 20 is a critical hit'], 'necrotic+radiant': ['Eclipse', 'your next attack against the target has advantage'],
      'fire+force': ['Detonation', 'each other creature within 5 feet of the target takes 1d4 fire damage'], 'psychic+thunder': ['Dread chord', 'the target makes a DC 13 Wisdom saving throw or is frightened of you until the end of its next turn'],
      'cold+lightning': ['Supercharge', 'the target makes a DC 13 Constitution saving throw or is stunned until the start of your next turn (once per turn)'], 'acid+poison': ['Corrosion', "the target's resistance to acid and poison ends until your next turn"] };
    const chainKey = EL.length >= 2 ? [EL[0], EL[1]].sort().join('+') : '', chain = (out === 'weapon' || out === 'ammo') && CHAIN[chainKey];
    const rideTxt = (riders.length ? '; on a hit ' + riders.join('; ') : '') + (chain ? '; element chain, ' + chain[0] + ': ' + chain[1] : '');
    const bd = dieOf2(base.dice || '1d6 bludgeoning'), wDice = bd ? (bd.n + Math.min(1, Math.floor(Math.max(0, wU - 1) / 2))) + 'd' + bd.f + ' ' + bd.t : '1d6 bludgeoning, improvised';
    let stat;
    if (out === 'weapon') stat = wDice + (aU ? ' (loaded with ' + parts.filter(p => p.form === 'ammo').map(p => p.name.toLowerCase()).join(' and ') + ')' : '') + ', plus ' + elDice + (plus ? ', +' + plus + ' to attack and damage' : '') + rideTxt;
    else if (out === 'ammo') stat = (aU >= 2 ? Math.min(40, aU * 10) : 10) + ' pieces of ammunition; each hit deals ' + elDice + ' more' + (plus ? ', +' + plus + ' to the attack' : '') + rideTxt;
    else if (out === 'armor') stat = 'AC ' + Math.max(11, base.ac || 12) + (plus ? ' +' + plus : '') + (tier >= 1 ? ', resistance to ' + EL.slice(0, Math.max(1, Math.min(EL.length, tier))).join(' and ') + ' damage' : '') + (tier === 0 ? ', and you smell of ' + el + ' a little' : '');
    else if (out === 'shield') stat = '+' + (2 + Math.max(0, plus - 1)) + ' AC' + (tier >= 1 ? ', resistance to ' + EL.slice(0, Math.max(1, Math.min(EL.length, tier))).join(' and ') + ' damage while held' : '');
    else if (out === 'drink' || out === 'food') stat = (tier ? 'regains ' + ['', '2d4 + 2', '4d4 + 4', '8d4 + 8', '10d4 + 20'][tier] + ' hit points' : 'regains 1d4 hit points') + ' and for 1 hour resistance to ' + EL.join(', ').replace(/, ([^,]*)$/, ' and $1') + ' damage' + (el2 && EL.length < 2 ? ', but you burp ' + el2 + ' sparks' : '');
    else if (out === 'light') stat = 'sheds ' + el + '-coloured light 30 feet; ' + (tier ? 'once per long rest a flash: ' + elDice + ' to one creature within 10 feet' : 'it never needs fuel');
    else if (out === 'gem') stat = 'worn: resistance to ' + EL.slice(0, Math.max(1, tier)).join(' and ') + ' damage' + (tier >= 2 ? ', and +' + Math.max(1, plus) + ' to saving throws against it' : '') + (tier === 0 ? ' for 1 minute a day' : '');
    else if (out === 'tool') stat = 'advantage on checks made with it' + (tier ? '; once per long rest it deals ' + elDice + ' when it goes wrong on purpose' : ', when it feels like it');
    else stat = 'once per long rest: ' + (tier ? elDice + ' to a creature within 30 feet, or resistance to ' + el + ' for 1 minute' : 'a puff of ' + el + ' that does nothing much, but looks great');
    const tierWord = TIERN[tier] + (tier ? ' magic' : '') + ' invention';
    const full = name + ' (' + tierWord + ': ' + stat + (quirk ? '. ' + quirk.replace(/\.$/, '') : '') + ')';
    const ability = out === 'weapon' && /finesse|bow|sling|dart|whip|dagger|shiv|ranged/i.test(baseNm + ' ' + base.dice + ' ' + String(base.raw || '').replace(/\(([^)]*)\)/g, ' $1 ')) ? 'Dexterity' : out === 'drink' || out === 'food' ? 'Wisdom' : out === 'weapon' || out === 'armor' || out === 'shield' ? 'Strength' : 'Intelligence';
    /* Claude Duet, 2026-12-27 (polish, fresh tester 4: "the stat each craft rolls changes with no explanation"): the reason goes with the roll */
    const abWhy = ability === 'Dexterity' ? 'a finesse or ranged weapon' : ability === 'Wisdom' ? 'food and drink' : ability === 'Strength' ? (out === 'weapon' ? 'a heavy weapon' : 'armour and shields') : 'gadgets and charms';
    const gp = Math.max(1, Math.round(worth * .8));
    return { name, full, note: tierWord + ': ' + stat + (quirk ? '. ' + quirk.replace(/\.$/, '') : ''), ability, abWhy, dc: Math.min(25, 12 + 2 * tier + Math.floor(units / 2)) /* Claude Duet, 2026-12-26/27 (polish): base DC 12 (was 10), +1 for every two things (was three), so bigger mixes are harder */, hours: Math.max(1, Math.round(1 + tier * 2 + units / 2)),
      value: gp.toLocaleString('en-US') + ' gp', gp, kind: 'combo', cat: 'My inventions', sig, tier, out, silly: !!silly,
      mats: parts.map(p => ({ qty: p.qty, name: p.name, key: p.key })), units };
  }
  // a hero's own inventions as recipes
  function combosOf(c) {
    const k = skill(c); k.combos = k.combos && typeof k.combos === 'object' ? k.combos : {};
    return Object.values(k.combos).filter(x => x && x.name && Array.isArray(x.mats)).map(x => Object.assign({}, x, { kind: 'combo', cat: 'My inventions', units: x.mats.reduce((s, m) => s + m.qty, 0) }));
  }
  const withCombos = (list, c) => c ? list.concat(combosOf(c)) : list;
  function remember(c, r) {
    const k = skill(c); k.combos = k.combos && typeof k.combos === 'object' ? k.combos : {};
    if (k.combos[r.sig]) return false;
    const keys = Object.keys(k.combos); if (keys.length >= 200) delete k.combos[keys[0]];
    k.combos[r.sig] = { name: r.name, full: r.full, note: r.note, ability: r.ability, abWhy: r.abWhy, dc: r.dc, hours: r.hours, value: r.value, gp: r.gp, sig: r.sig, tier: r.tier, mats: r.mats, refine: !!r.refine, qTier: r.qTier || 0 };
    return true;
  }
  // tell anything listening (the profile's Codex, when it is there) that a recipe was made, learned or invented
  function recipeEvent(c, r, how) { try { W.dispatchEvent(new CustomEvent('goc:recipe', { detail: { hero: c && c.name, heroId: c && c.id, name: r.name, kind: r.kind, how, sig: r.sig, tier: r.tier, note: r.note, mats: r.mats } })); } catch (e) {} }

  /* ---------- the salvage effect (Claude Duet, 2026-12-19, Jonathan: "Salvage uses up the item. Make an animation for that from
     the hero and make the screen shake and the item disintegrate"): the item's icon breaks into its own pixels, which drift and
     fall away (about a second), the sheet shakes, the phone buzzes, and the hero's card pulls it apart (emotes.js 'salvage').
     Reduced motion in the device settings turns the crumble and the shake off. */
  const calm = () => { try { return !!(W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };
  function iconColor(svg) {
    const n = {}; if (!svg) return '';
    svg.querySelectorAll('rect[fill]').forEach(r => { const f = String(r.getAttribute('fill')).slice(0, 7).toLowerCase(), v = parseInt(f.slice(1), 16); if (!/^#[0-9a-f]{6}$/.test(f) || ((v >> 16) + (v >> 8 & 255) + (v & 255)) < 90) return; n[f] = (n[f] || 0) + (+r.getAttribute('width') || 1); });
    return Object.keys(n).sort((a, b) => n[b] - n[a])[0] || '';
  }
  function crumble(svg) {
    if (!svg || calm() || !W.document) return;
    const r = svg.getBoundingClientRect(); if (!r.width) return;
    const cl = svg.cloneNode(true); cl.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); const SW = 24, SH = 22; cl.setAttribute('width', SW); cl.setAttribute('height', SH);
    svg.style.visibility = 'hidden';
    const img = new Image();
    img.onload = () => {
      const c0 = document.createElement('canvas'); c0.width = SW; c0.height = SH; const g0 = c0.getContext('2d'); g0.drawImage(img, 0, 0, SW, SH);
      let d; try { d = g0.getImageData(0, 0, SW, SH).data; } catch (e) { return; }
      const pts = [];
      for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) { const i = (y * SW + x) * 4; if (d[i + 3] > 60) pts.push({ x, y, c: 'rgb(' + d[i] + ',' + d[i + 1] + ',' + d[i + 2] + ')', vx: (Math.random() - .5) * 2.4, vy: -Math.random() * 1.6, wait: (1 - x / SW) * 260 + Math.random() * 240 }); }
      const px = r.width / SW, pad = 70, cv = document.createElement('canvas');
      cv.width = Math.ceil(r.width + pad * 2); cv.height = Math.ceil(r.height + pad * 2);
      cv.style.cssText = `position:fixed;left:${r.left - pad}px;top:${r.top - pad}px;width:${cv.width}px;height:${cv.height}px;pointer-events:none;z-index:95`;
      document.body.appendChild(cv);
      const x = cv.getContext('2d'), t0 = performance.now(), D = 1100;
      const step = now => {
        const t = now - t0; x.clearRect(0, 0, cv.width, cv.height);
        if (t > D + 520) { cv.remove(); return; }
        for (const p of pts) {
          const e = Math.max(0, Math.min(1, (t - p.wait) / D));
          x.globalAlpha = 1 - e; x.fillStyle = p.c;
          x.fillRect(pad + p.x * px + p.vx * e * 34, pad + p.y * px + p.vy * e * 30 + 46 * e * e, Math.max(1, px * (1 - e * .5)), Math.max(1, px * (1 - e * .5)));
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(cl));
  }
  function shake(el) {
    try { navigator.vibrate && navigator.vibrate([18, 40, 30]); } catch (e) {}
    if (!el || calm() || !el.animate) return;
    try { el.animate([{ translate: '0 0' }, { translate: '-7px 2px' }, { translate: '6px -2px' }, { translate: '-5px 1px' }, { translate: '4px 0' }, { translate: '-2px 0' }, { translate: '0 0' }], { duration: 460, easing: 'ease-out' }); } catch (e) {}
  }

  /* ---------- salvage, journal and town orders (Claude Duet, 2026-12-14, crafting everything) ---------- */
  const QUALRE = /^(fine|masterwork|exquisite)\s+/i;
  async function salvageHTML(g, c, where, list) {
    const GA = W.gocGather, art0 = isArt(c);
    if (!GA) return '<p class="muted">Salvage is not ready in this game.</p>';
    let D = null; try { D = await GA.data(g.world, gmode(g)); } catch (e) {}
    const items = gItems(c).filter(t => t && !COINRE.test(t));
    const rows = items.map(t => ({ t, p: GA.salvagePlan(c, t, list, D) }));
    if (UI.salvFocus) { const i = rows.findIndex(x => x.t === UI.salvFocus); if (i > 0) rows.unshift(rows.splice(i, 1)[0]); }
    const ok = rows.filter(x => x.p.ok), no = rows.filter(x => !x.p.ok);
    const teaches = x => x.p.recipe && !knows(c, x.p.recipe) && !(x.p.recipe.kind === 'workshop' && !art0);
    const sk = GA.skill(c), pct = Math.round(100 * GA.salvFrac(sk.lv));
    const conf = UI.salvConfirm;
    return `<p class="muted" style="font-size:13px;margin:6px 0">Take a pack item apart. It is used up: crafted gear gives back about ${pct}% of its recipe at Scavenging level ${sk.lv}, other gear goes by the salvage table, and if you don't know its recipe yet you learn it. Equipped gear, coins, story items and gods' relics stay whole.</p>
      ${where.ok ? '' : '<p class="bnwhere bad">Salvage needs the crafting table, or tools out in the field.</p>'}
      <div class="bnrecs">${ok.map(x => { const nm = invParse(x.t).name, q = invParse(x.t).q || 1, isC = conf === x.t;
        return `<div class="bnrec ${isC ? 'ok' : ''}"><span class="bnrn">${icon(nm, 22)} <b>${esc(nm)}</b>${q > 1 ? ` <span class="bnhave">×${q}</span>` : ''}${x.p.magic ? ' <span class="bntag">magic</span>' : ''}${teaches(x) ? ' <span class="bntag bnlearn">📜 teaches its recipe</span>' : ''}</span>
          <span class="bnmats">→ ${x.p.yields.map(y => esc(y.qty + ' ' + y.name)).join(' · ')}</span>
          ${isC ? `<span class="bnnote">This is a magic item. Breaking it can't be undone.${teaches(x) ? ' You will learn its recipe.' : ''}</span><span class="bnacts"><button class="pri" data-bn="salvok" data-item="${esc(x.t)}" ${where.ok && !busy ? '' : 'disabled'}>Break it</button><button class="chip" data-bn="salvno">Keep it</button></span>`
            : `<span class="bnacts"><button class="chip" data-bn="salv" data-item="${esc(x.t)}" ${where.ok && !busy ? '' : 'disabled'}>🧰 Salvage one</button></span>`}</div>`; }).join('') || '<p class="muted">Nothing in the pack breaks down into anything useful.</p>'}</div>
      ${no.length ? `<details style="margin-top:8px"><summary class="muted">Won't break down (${no.length})</summary>${no.slice(0, 40).map(x => `<p class="muted" style="font-size:12px;margin:4px 0">${esc(x.p.why || '')}</p>`).join('')}</details>` : ''}`;
  }
  function journalHTML(c, k, list) {
    const made = Object.keys(k.made).sort((a, b) => k.made[b] - k.made[a]);
    const found = k.known.filter((n, i, a) => a.indexOf(n) === i);
    const byName = {}; for (const r of list) byName[nn(r.name)] = r;
    const matsOf = n => { const r = byName[nn(n)]; return r ? r.mats.map(m => m.qty + ' ' + m.name).join(', ') : ''; };
    return `<h4>Made at the table</h4>${made.length ? `<div class="bnrecs">${made.slice(0, 60).map(n => `<div class="bnrec"><span class="bnrn">${icon(n, 20)} <b>${esc(n)}</b> <span class="bnhave">×${k.made[n]}</span></span><span class="bnmats">${esc(matsOf(n))}</span></div>`).join('')}</div>` : '<p class="muted">Nothing yet. Everything you make is counted here.</p>'}
      <h4>Recipes learned (${found.length})</h4>${found.length ? `<div class="bnrecs">${found.map(n => `<div class="bnrec"><span class="bnrn">${icon(n, 20)} <b>${esc(n)}</b> <span class="bntag">${byName[nn(n)] && byName[nn(n)].kind === 'hidden' ? 'found' : 'learned'}</span></span><span class="bnmats">${esc(matsOf(n))}</span></div>`).join('')}</div>` : '<p class="muted">None yet. Take a magic item apart on the Salvage tab, experiment with new mixes, or study a blueprint.</p>'}
      ${(() => { const L = combosOf(c); return `<h4>My inventions (${L.length})</h4>${L.length ? `<div class="bnrecs">${L.slice().reverse().slice(0, 60).map(r => `<div class="bnrec"><span class="bnrn">${icon(r.name, 20)} <b>${esc(r.name)}</b> <span class="bntag">${esc(TIERN[r.tier || 0])}</span>${W.gocShare && r.sig ? ` <button class="chip bnshare" data-shcard="${esc(r.sig)}" data-shhero="${esc(c.id)}" aria-label="Share card for ${esc(r.name)}">📸</button>` : ''}</span><span class="bnmats">${esc(r.mats.map(m => m.qty + ' ' + m.name).join(' + '))}</span><span class="bnnote">${esc(r.note || '')}</span></div>`).join('')}</div>` : '<p class="muted">None yet. Put any two or more things on the grid and press Combine.</p>'}`; })()}
      <h4>Near misses</h4>${k.near.length ? `<div class="bnrecs">${k.near.slice().reverse().map(x => `<div class="bnrec"><span class="bnmats">${esc(x.mix)}</span><span class="bnnote">"${esc(x.hint)}"</span></div>`).join('')}</div>` : '<p class="muted">Mixes that came close show up here with the bench master\'s hint.</p>'}
      ${k.tips.length ? `<h4>The bench master's tips</h4>${k.tips.slice().reverse().map(t => `<p class="bnnote" style="margin:4px 0">💡 ${esc(t)}</p>`).join('')}` : `<p class="muted bnfoot">Fail three experiments in a row and the bench master names a material worth trying.${k.failRun ? ' (' + k.failRun + ' of 3 so far.)' : ''}</p>`}`;
  }
  // three orders per town from recipes the party could make, 1.5 × value in gold and +1 reputation; new ones after a long rest
  const fullHp = g => g.chars.filter(x => !/\bdead\b/i.test((x.conds || []).join(' '))).every(x => !x.maxhp || x.hp >= x.maxhp);
  // remember that the party was hurt, so the next time it is whole again (a long rest) every town posts new orders
  async function markHurt(g) {
    if (fullHp(g) || !g.craftOrders) return;
    const all = Object.assign({}, g.craftOrders); let ch = false;
    for (const t of Object.keys(all)) if (all[t] && !all[t].hurt) { all[t] = Object.assign({}, all[t], { hurt: true }); ch = true; }
    if (ch) await saveGame({ craftOrders: all });
  }
  async function ensureOrders(g, town, list) {
    const all = Object.assign({}, g.craftOrders || {});
    let o = all[town];
    const hurt = !fullHp(g);
    if (o && hurt && !o.hurt) { o = Object.assign({}, o, { hurt: true }); all[town] = o; await saveGame({ craftOrders: all }); }
    if (o && !(o.hurt && !hurt)) return o;          // fresh after a long rest: the party was hurt and is whole again
    const lvl = Math.max(1, Math.round(g.chars.reduce((s, x) => s + (+x.level || 1), 0) / Math.max(1, g.chars.length)));
    const bestLv = Math.max(1, ...g.chars.map(x => skill(x).lv)), grid = gridOf(bestLv);
    const pool = list.filter(r => /^(bench|item|trophy)$/.test(r.kind) && !needsLearn(r) && r.gp > 0 && slotNeed(r) <= grid.n && r.dc <= 12 + Math.ceil(lvl / 2) + checkBonus(bestLv) && r.gp <= 30 + 70 * lvl);
    const pick3 = [];
    const bag = pool.slice();
    while (pick3.length < 3 && bag.length) pick3.push(bag.splice(Math.floor(Math.random() * bag.length), 1)[0]);
    o = { list: pick3.map(r => ({ name: r.name, gp: r.gp, pay: Math.ceil(r.gp * 1.5), done: false })), hurt: false, at: Date.now() };
    all[town] = o;
    await saveGame({ craftOrders: all });
    return o;
  }
  const holds = (c, name) => gItems(c).find(t => !COINRE.test(t) && nn(invParse(t).name.replace(QUALRE, '').replace(/\s*\+\d+\s*$/, '')) === nn(name));
  async function ordersHTML(g, c, where, list) {
    const town = where.town || 'town', o = await ensureOrders(g, town, list), rep = (g.townRep || {})[town] || 0;
    return `<p class="muted" style="font-size:13px;margin:6px 0">${esc(town)} needs these made. Each pays one and a half times its value in gold and earns +1 reputation here. New orders come in after a long rest.</p>
      <p style="margin:4px 0"><b>Reputation in ${esc(town)}:</b> ${rep}</p>
      <div class="bnrecs">${o.list.map((x, i) => { const has = !x.done && holds(c, x.name);
        return `<div class="bnrec ${has ? 'ok' : x.done ? 'dim' : ''}"><span class="bnrn">${icon(x.name, 22)} <b>${esc(x.name)}</b>${x.done ? ' <span class="bntag">delivered</span>' : ''}</span>
          <span class="bnmeta">Pays ${x.pay} gp · +1 reputation</span>
          ${x.done ? '' : has ? `<span class="bnacts"><button class="pri" data-bn="order" data-i="${i}" ${busy ? 'disabled' : ''}>Turn in</button></span>` : `<span class="bnacts"><button class="chip" data-bn="pickorder" data-name="${esc(x.name)}">Find the recipe</button></span>`}</div>`; }).join('') || '<p class="muted">No orders today. Come back after a long rest.</p>'}</div>`;
  }
  async function turnIn(g, c, where, i) {
    const town = where.town || 'town', all = Object.assign({}, g.craftOrders || {}), o = all[town];
    const x = o && o.list[i]; if (!x || x.done) return 'That order is closed.';
    const t = holds(c, x.name); if (!t) return c.name + ' has no ' + x.name + ' to hand over.';
    const L = gItems(c), j = L.indexOf(t), p = invParse(t), q = p.q || 1;
    if (q > 1) L[j] = p.name + (p.stats || p.note ? ' (' + (p.stats || p.note) + ')' : '') + (q - 1 > 1 ? ' ×' + (q - 1) : ''); else L.splice(j, 1);
    c.inv = invAdd(invNorm(L.join('; ')), x.pay + ' gp');
    all[town] = Object.assign({}, o, { list: o.list.map((y, k2) => k2 === i ? Object.assign({}, y, { done: true }) : y) });
    const rep = Object.assign({}, g.townRep || {}); rep[town] = (rep[town] || 0) + 1;
    const idx = g.chars.findIndex(y => y.id === c.id); if (idx >= 0) g.chars[idx] = c;
    await saveGame({ craftOrders: all, townRep: rep, chars: g.chars });
    const line = c.name + ' hands over ' + (QUALRE.test(p.name) ? 'a ' + p.name.toLowerCase() : p.name) + ' to fill an order in ' + town + ' and is paid ' + x.pay + ' gp. Reputation in ' + town + ': ' + rep[town] + '.';
    try { await post('sys', '📦 Town order', line); } catch (e) {}
    return line;
  }

  /* ---------- the screen ---------- */
  const UI = { cid: null, cells: [], qty: 1, tab: 'ready', msg: '' };
  let busy = false;
  function heroOf(g, c) { if (c) return c; const mine = g.chars.filter(x => x.ctrl === S.uid); return mine.find(x => x.name === g.hero) || mine[0] || g.chars.find(x => x.name === g.hero) || g.chars[0]; }
  function pop(html) {
    let p = document.getElementById('benchPop');
    if (!p) { p = document.createElement('div'); p.id = 'benchPop'; document.body.appendChild(p); }
    // Claude Duet, 2026-12-14 (phone test): a second Close at the bottom, so the sheet can always be shut on a phone
    const prevSheet = p.querySelector('.bnsheet');
    const sheetTop = prevSheet ? prevSheet.scrollTop : 0;
    const feed = document.querySelector('#pb-story');
    if (html && feed && !document.body.classList.contains('bnopen')) window.__gocCraftFeed = feed.scrollTop;
    p.innerHTML = html ? `<div class="bnback" data-bn="close"></div><div class="invsheet bnsheet" role="dialog" aria-label="Crafting table">${html}<div class="bnbot"><button class="chip" data-bn="close">Close the crafting table</button></div></div>` : '';
    const nextSheet = p.querySelector('.bnsheet');
    if (nextSheet && sheetTop) nextSheet.scrollTop = sheetTop;
    if (feed && window.__gocCraftFeed != null) feed.scrollTop = window.__gocCraftFeed;
    try { document.body.classList.toggle('bnopen', !!html); } catch (e) {}
  }
  function icon(name, sz) { try { return invIcon(W.invPic ? W.invPic(name) : invCat(name), 0, sz || 22); } catch (e) { return ''; } }
  const short = s => { s = String(s); return s.length > 14 ? s.slice(0, 13) + '…' : s; };
  async function draw() {
    if (!bind()) return;
    const g = G(); if (!g) return pop('');
    const c = g.chars.find(x => x.id === UI.cid) || heroOf(g); if (!c) return pop('');
    UI.cid = c.id;
    const k = skill(c), grid = gridOf(k.lv), list = withCombos(await allRecipes(g), c), P = pantry(c), where = await place(g, c), art = isArt(c);
    try { await markHurt(g); } catch (e) {}
    /* Grok (Builder), 2027-01-01: do not trim stacks. Extra copies of one material stay on that component. */
    UI.cells = UI.cells.filter(Boolean);
    // drop units the hero no longer has
    const left = {}; for (const x of P) left[x.key] = x.q;
    /* Claude Duet, 2026-12-25 (polish pass, fresh tester): after a craft used up most of the mix, one Beast bone stayed on the grid by
       itself. When the hero can't make the whole mix again, the grid empties instead of keeping the leftovers. */
    /* Claude Duet, 2026-12-25 (polish pass, fresh tester Runs 10-11): leaving a mix that could be made again still read as items stuck on the grid. After a craft the grid empties; a recipe tap fills it again. */
    if (UI.justMade) { UI.justMade = false; UI.cells = UI.cells.map(() => null); }
    UI.cells = UI.cells.map(key => key && left[key] > 0 ? (left[key]--, key) : null);
    const mix = mixOf(UI.cells), placed = distinctOn(UI.cells);
    const match = placed ? ((UI.picked && list.find(r => r.name === UI.picked && matches(mix, r, P))) || list.find(r => matches(mix, r, P))) : null;
    const nm = {}; for (const x of P) nm[x.key] = x.name;
    const lo = xpAt(k.lv), hi = k.lv >= MAXLV ? lo : xpAt(k.lv + 1), pct = k.lv >= MAXLV ? 100 : Math.round(100 * (k.xp - lo) / Math.max(1, hi - lo));
    const ng = nextGridLv(k.lv);
    const known = list.filter(r => knows(c, r));
    // Claude Duet, 2026-12-14 (crafting everything): several hundred recipes, so a search box, a category filter and a capped list
    const qf = nn(UI.q || ''), catF = UI.cat || '';
    const cats = Array.from(new Set(known.map(r => r.cat || 'Other'))).sort();
    const pass = r => (!catF || (r.cat || 'Other') === catF) && (!qf || nn(r.name + ' ' + r.note + ' ' + r.mats.map(m => m.name).join(' ')).includes(qf));
    const rows = known.filter(pass).map(r => ({ r, have: makeable(c, r, P), fit: slotNeed(r) <= grid.n }));
    const ready = rows.filter(x => x.fit && x.have > 0).sort((a, b) => b.r.gp - a.r.gp), missing = rows.filter(x => x.fit && x.have <= 0), locked = rows.filter(x => !x.fit);
    // what's closest to makeable first: fewest units short
    const short1 = x => x.r.mats.reduce((s, m) => s + Math.max(0, m.qty - haveFor(P, m)), 0);
    missing.forEach(x => { x.short = short1(x); }); missing.sort((a, b) => a.short - b.short || a.r.units - b.r.units);
    const workshopLocked = art ? [] : list.filter(r => r.kind === 'workshop' && pass(r));
    const hiddenAll = list.filter(r => r.kind === 'hidden'), found = hiddenAll.filter(r => knows(c, r)).length;
    const bps = gItems(c).filter(t => !COINRE.test(t) && isBlueprint(t));
    /* Claude Duet, 2026-12-25 (polish, fresh tester): a search stayed on Missing parts while its match sat under Ready, so the list
       looked empty. With a search or category on, an empty tab gives way to the first tab that has a match. */
    let tab = UI.tab;
    if ((qf || catF) && !(tab === 'missing' ? missing.length : tab === 'locked' ? (locked.length + workshopLocked.length) : ready.length)) {
      const alt = ready.length ? 'ready' : missing.length ? 'missing' : (locked.length + workshopLocked.length) ? 'locked' : '';
      if (alt) { tab = alt; UI.tab = alt; }
    }
    let status;
    if (!placed) status = '<span class="muted">Tap materials below to add them to the table, or pick a recipe to fill it.</span>';
    else if (match && knows(c, match)) status = `<b>${esc(match.name)}</b> <span class="muted">· ${esc(match.ability)} DC ${match.dc} · ${match.hours} h · ${esc(match.value)}</span>`;
    else if (match && match.kind === 'workshop') status = '<b>Artificer work.</b> <span class="muted">Only an artificer knows how to put this together.</span>';
    else status = placed < 2 ? '<b>One component on the table.</b> <span class="muted">Add another to combine them.</span>' : `<b>New mix</b> <span class="muted">· ${placed} units. Combine them and see what you make${art ? ' (advantage)' : ''}. A mix close to a hidden recipe may teach it instead.</span>`;
    const canGo = where.ok && placed && (match || placed >= 2) && !(match && match.kind === 'workshop' && !art) && !busy;
    // Claude Duet, 2026-12-14 (phone test): a blocked button looked live in dark theme and did nothing. Now it looks greyed out,
    // a tap says why, and the reason shows right under it.
    const goWhy = !placed ? '' : !where.ok ? where.why : (!match && placed < 2) ? 'Add one more thing to combine.' : (match && match.kind === 'workshop' && !art) ? 'Only an artificer knows how to put this together.' : busy ? 'Working…' : '';
    const goLabel = !placed ? 'Craft' : match && knows(c, match) ? 'Craft' : match ? '🧪 Experiment' : '🧪 Combine';
    const tagOf = r => r.kind === 'combo' ? 'my invention' : needsLearn(r) ? 'learned' : r.kind === 'hidden' ? 'found' : r.kind === 'workshop' ? 'artificer' : r.kind === 'trophy' ? 'trophy' : '';
    const recRow = x => {
      const r = x.r, P2 = P, tg = tagOf(r);
      return `<button class="bnrec ${x.have > 0 && x.fit ? 'ok' : ''}" data-bn="pick" data-name="${esc(r.name)}" ${x.fit ? '' : 'aria-disabled="true"'}>
        <span class="bnrn">${icon(r.name, 22)} <b>${esc(r.name)}</b>${tg ? ' <span class="bntag">' + tg + '</span>' : ''}${x.fit && x.have > 0 ? ` <span class="bnhave">×${x.have}</span>` : ''}${(k.made[r.name] || 0) ? ` <span class="bntag">made ${k.made[r.name]}</span>` : ''}</span>
        <span class="bnmats">${r.mats.map(m => { const h = haveFor(P2, m); return `<span class="${h >= m.qty ? 'g' : 'b'}">${m.qty} ${esc(m.name)}${h < m.qty ? ' (' + h + ')' : ''}</span>`; }).join(' · ')}</span>
        <span class="bnmeta">${esc(r.cat || '')} · ${esc(r.ability)} DC ${r.dc} · ${r.hours} h · ${esc(r.value)}${x.fit ? '' : ' · needs ' + slotNeed(r) + ' components, crafting level ' + lvForUnits(slotNeed(r))}</span>
        ${r.note ? `<span class="bnnote">${esc(r.note)}</span>` : ''}</button>`;
    };
    const tabs = [['ready', 'Ready', ready.length], ['missing', 'Missing parts', missing.length], ['locked', 'Needs more slots', locked.length + workshopLocked.length]];
    const shown = tab === 'missing' ? missing : tab === 'locked' ? locked : ready;
    const cap = Math.max(30, +UI.cap || 30);
    const view = UI.view || 'craft';
    const views = [['craft', '🛠️ Craft'], ['salvage', '🧰 Salvage'], ['journal', '📓 Journal']].concat(where.table ? [['orders', '📦 Orders']] : []);
    const head = `<div class="bnhead"><h3>🛠️ Crafting table</h3><button class="chip qolx" data-bn="close" aria-label="Close">✕</button></div>
      <div class="bnwho">${g.chars.filter(x => x.ctrl === S.uid || x.ctrl === 'ai').length > 1 ? `<select data-bn="who" aria-label="Who crafts">${g.chars.filter(x => x.ctrl === S.uid || x.ctrl === 'ai').map(x => `<option value="${esc(x.id)}" ${x.id === c.id ? 'selected' : ''}>${esc(x.name)}${isArt(x) ? ' (Artificer)' : ''}</option>`).join('')}</select>` : `<b>${esc(c.name)}</b>${art ? ' <span class="bntag">Artificer</span>' : ''}`}
        <span class="bnlv">Crafting level ${k.lv}${checkBonus(k.lv) ? ' · +' + checkBonus(k.lv) + ' to checks' : ''}</span></div>
      <div class="bnxp" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="Crafting experience"><i style="width:${pct}%"></i></div>
      <div class="bnsub muted">${k.lv >= MAXLV ? 'Master crafter' : (k.xp - lo) + ' / ' + (hi - lo) + ' XP to level ' + (k.lv + 1)}${ng ? ' · ' + gridOf(ng).n + ' components at level ' + ng : ''}${W.gocGather ? ' · Scavenging level ' + W.gocGather.skill(c).lv : ''}</div>
      ${skillHints(c, k, ready)}
      <div class="bnwhere ${where.ok ? '' : 'bad'}">${esc(where.ok ? where.where : where.why)}</div>
      <div class="bntabs bnviews" role="tablist">${views.map(([v, n]) => `<button class="chip ${view === v ? 'pri' : ''}" role="tab" aria-selected="${view === v}" data-bn="view" data-v="${v}">${n}</button>`).join('')}</div>
      ${UI.msg ? `<div class="bnmsg">${esc(UI.msg)}${UI.shareSig && UI.shareFor === UI.msg && W.gocShare ? ` <button class="chip bnshare" data-shcard="${esc(UI.shareSig)}" data-shhero="${esc(UI.shareHero || '')}">📸 Share card</button>` : ''}</div>` : ''}`;
    if (view === 'salvage') return pop(head + await salvageHTML(g, c, where, list));
    if (view === 'journal') return pop(head + journalHTML(c, k, list));
    if (view === 'orders' && where.table) return pop(head + await ordersHTML(g, c, where, list));
    pop(`${head}
      <div class="bncount" aria-live="polite"><b>${placed} / ${grid.n}</b> components${(() => { const nx = nextGridLv(k.lv); if (placed >= grid.n && nx) return ' <span class="muted">· Table full. The next component slot unlocks at crafting level ' + nx + '.</span>'; if (nx) return ' <span class="muted">· Next unlock: ' + gridOf(nx).n + ' components at crafting level ' + nx + '.</span>'; return ''; })()}</div>
      <div class="bntable" aria-label="Components on the table, ${placed} of ${grid.n}">${(() => { const order = [], qty = {}; for (const key of UI.cells) { if (!key) continue; if (!qty[key]) { qty[key] = 0; order.push(key); } qty[key]++; } return order.map(key => `<div class="bncomp"><span>${icon(nm[key] || key, 26)}</span><span>${esc(nm[key] || key)} <b class="bnqty">×${qty[key]}</b></span><button type="button" class="chip" data-bn="minus" data-key="${esc(key)}" aria-label="One fewer ${esc(nm[key] || key)}">−</button><button type="button" class="chip" data-bn="plus" data-key="${esc(key)}" aria-label="One more ${esc(nm[key] || key)}">+</button><button type="button" class="chip" data-bn="cell" data-key="${esc(key)}" aria-label="Remove ${esc(nm[key] || key)}">Remove</button></div>`).join(''); })()}${Array(Math.max(0, grid.n - placed)).fill('<div class="bnslot" aria-hidden="true">Empty slot</div>').join('')}</div>
      <div class="bnstat">${status}</div>
      <div class="bnacts"><button class="pri ${canGo ? '' : 'bnoff'}" data-bn="go" ${placed ? '' : 'disabled'} ${canGo ? '' : 'aria-disabled="true"'}>${goLabel}</button>
        ${match && knows(c, match) && makeable(c, match, P) > 1 ? `<select data-bn="qty" aria-label="How many">${[1, 2, 3, 5, 10, 20].filter(n => n <= makeable(c, match, P) || n === 1).map(n => `<option ${n === UI.qty ? 'selected' : ''}>${n}</option>`).join('')}</select>` : ''}
        <button class="chip" data-bn="clear" ${placed ? '' : 'disabled'}>Clear</button></div>
      ${goWhy ? `<div class="bnwhy">${esc(goWhy)}</div>` : ''}
      <h4>Your materials</h4>
      <div class="bnpal">${P.length ? P.map(x => { const inG = UI.cells.filter(k2 => k2 === x.key).length, rem = x.q - inG; return `<button class="chip bnmat" data-bn="add" data-key="${esc(x.key)}" ${rem > 0 ? '' : 'disabled'} aria-label="Add one ${esc(x.name)}, ${rem} left">${icon(x.name, 18)} ${esc(x.name)} <b>${rem}</b></button>`; }).join('') : '<span class="muted">Nothing in the pack to work with. Monsters leave parts after a fight, Gather materials searches the ground out in the map areas, and the Salvage tab takes old gear apart.</span>'}</div>
      ${bps.length ? `<h4>Blueprints in your pack</h4><div class="bnpal">${bps.map(t => `<button class="chip pri" data-bn="study" data-item="${esc(t)}" ${where.ok && !busy ? '' : 'disabled'}>📜 Study: ${esc(invParse(t).name)}</button>`).join('')}</div>` : ''}
      <h4>Recipes</h4>
      <div class="bnfind"><input id="bnq" type="search" data-bn="q" placeholder="Search recipes or materials" value="${esc(UI.q || '')}" aria-label="Search recipes">
        <select data-bn="cat" aria-label="Category"><option value="">All kinds</option>${cats.map(x => `<option ${x === catF ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div>
      <div class="bntabs" role="tablist">${tabs.map(([v, n, cnt]) => `<button class="chip ${tab === v ? 'pri' : ''}" role="tab" aria-selected="${tab === v}" data-bn="tab" data-v="${v}">${n} ${cnt}</button>`).join('')}</div>
      <div class="bnrecs">${shown.slice(0, cap).map(recRow).join('') || `<p class="muted">${qf || catF ? (() => { const o = tabs.filter(t => t[0] !== tab && t[2] > 0).map(t => t[2] + ' under ' + t[1]); return o.length ? 'None here. ' + o.join(', ') + '.' : 'No recipe matches that search.'; })() /* Claude Duet, 2026-12-14 (crafting everything): point to the tab that has the matches */ : tab === 'ready' ? 'Your materials don\'t cover any recipe yet. Check Missing parts to see what to gather.' : tab === 'missing' ? 'Nothing here.' : ''}</p>`}
        ${shown.length > cap ? `<button class="chip" data-bn="more">Show ${Math.min(30, shown.length - cap)} more (${shown.length - cap} left)</button>` : ''}
        ${tab === 'locked' ? workshopLocked.map(r => `<div class="bnrec dim"><span class="bnrn">${icon(r.name, 22)} <b>${esc(r.name)}</b> <span class="bntag">artificers only</span></span><span class="bnmeta">${esc(r.note)}</span></div>`).join('') : ''}</div>
      <p class="muted bnfoot">${known.length} recipes known. Any two or more things on the table can be combined into something new. Hidden recipes found: ${found} of ${hiddenAll.length}. Try new mixes to find more, or find blueprints after fights and bosses.${art ? ' As an artificer you use Intelligence when it beats the recipe’s ability, add double proficiency, and have advantage on experiments.' : ''}</p>`);
  }
  async function open(c, opts) {
    if (!bind()) return;
    const g = G(); if (!g) return;
    if (c && c.id !== UI.cid) { UI.cid = c.id; UI.cells = []; }
    UI.msg = '';
    if (opts && opts.view) { UI.view = opts.view; UI.salvConfirm = null; UI.salvFocus = opts.item || null; }
    if (!document.querySelector('#benchPop .bnsheet')) pop('<div class="bnhead"><h3>🛠️ Crafting table</h3><button class="chip qolx" data-bn="close" aria-label="Close">✕</button></div><p class="muted">Laying out your materials…</p>');
    try { await draw(); } catch (e) { console.error('crafting table', e); pop(`<button class="chip bnx" data-bn="close" aria-label="Close">✕</button><h3 style="margin:0 0 6px">🛠️ Crafting</h3><p>The crafting table hit a problem and could not open.</p><p class="muted" style="font-size:12px">${esc(String(e && e.stack || e)).slice(0, 600)}</p>`); }
  }
  async function fillFor(name) {
    const g = G(), c = g.chars.find(x => x.id === UI.cid) || heroOf(g), list = withCombos(await allRecipes(g), c), r = list.find(x => x.name === name); if (!r) return;
    UI.picked = r.name;
    const k = skill(c), grid = gridOf(k.lv), P = pantry(c);
    if (slotNeed(r) > grid.n) { UI.msg = r.name + ' needs ' + slotNeed(r) + ' components. Crafting level ' + lvForUnits(slotNeed(r)) + ' unlocks a bigger table.'; return draw(); }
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
    UI.cells = cells;
    UI.qty = 1;
    UI.msg = short2.length ? 'Still missing: ' + short2.join(', ') + '.' : '';
    draw();
  }
  async function go() {
    if (busy) return;
    const g = G(), c = g.chars.find(x => x.id === UI.cid) || heroOf(g), list = withCombos(await allRecipes(g), c), P = pantry(c), where = await place(g, c);
    if (!where.ok) { UI.msg = where.why; return draw(); }
    const mix = mixOf(UI.cells); if (!Object.keys(mix).length) { UI.msg = 'Put some materials on the table first.'; return draw(); }
    /* Claude Duet, 2026-12-28 (polish, tester 4: picking Longsword made 5 Sickles): several recipes can share the same parts (Scrap bundle +
       Tough hide makes a Longsword, a Battleaxe, a Shortsword, a Handaxe or a Sickle), so the recipe you picked wins when the grid still fits it */
    const r = (UI.picked && list.find(x => x.name === UI.picked && matches(mix, x, P))) || list.find(x => matches(mix, x, P));
    busy = true; UI.msg = '';
    try {
      if (r && knows(c, r)) {
        const n = Math.max(1, Math.min(+UI.qty || 1, makeable(c, r)));
        if (n > 1 && W.gocQoL && W.gocQoL.craftRun) { pop(''); busy = false; return W.gocQoL.craftRun(c, r.name, n); }
        const res = await makeOnce(c, r, where);
        if (res.made) UI.justMade = true; if (res.made && W.heroEmote) W.heroEmote(c, 'craft'); // Claude Duet, 2026-12-19: the hero hammers it out (hero animations)
        UI.msg = res.stop || res.line.split('\n')[0];
      } else if (r && r.kind === 'workshop') {
        UI.msg = 'Only an artificer knows how to put that together.';
      } else if (r) {
        const res = await makeOnce(c, r, where, { experiment: true });
        if (res.made) UI.justMade = true; if (res.made && W.heroEmote) W.heroEmote(c, 'craft');
        UI.msg = res.stop || res.line.split('\n')[0];
      } else {
        // Claude Duet, 2026-12-19: no recipe matches, so the mix makes an invention (see "combining anything" above)
        const k = skill(c), h = hint(c, mix, list, P, gridOf(k.lv));
        let D = null; try { if (W.gocGather) D = await W.gocGather.data(g.world, gmode(g)); } catch (e) {}
        /* Claude Duet, 2026-12-27 (polish, fresh tester 4: Combine used up a Holo-Projector with no warning, while Salvage asks first): a mix
           with a magic item in it asks once; pressing Combine again goes ahead */
        const magicIn = Object.keys(mix).map(k => P.find(p => p.key === k)).filter(p => p && /\b(uncommon|rare|very rare|legendary|artifact|relic|magic|attunement)\b|\+\d\b/i.test(String(p.raw || p.name))).map(p => p.name);
        if (magicIn.length && UI.combConfirm !== mixSig(mix)) { UI.combConfirm = mixSig(mix); UI.msg = '⚠️ This mix uses up ' + magicIn.join(' and ') + ' (magic). Press Combine again to go ahead, or take it off the table.'; busy = false; return draw(); }
        UI.combConfirm = null;
        const inv = invent(g, mix, P, list, D);
        if (!inv) UI.msg = 'Put at least two things on the table to combine them.';
        else {
          const res = await makeOnce(c, inv, where, { invent: true });
          if (res.made) UI.justMade = true; if (res.made && W.heroEmote) W.heroEmote(c, 'craft');
          UI.msg = res.stop || res.line.split('\n')[0];
          if (res.made) { UI.shareSig = inv.sig; UI.shareHero = c.id; } // Claude Duet, 2026-12-22 (share cards, app/share.js)
          // a mix that was close to a real recipe still earns the bench master's word, kept in the journal
          if (h.near > 1) { const sig = mixSig(mix); k.near = k.near.filter(n => n.mix !== sig); k.near.push({ mix: sig, hint: h.t }); if (k.near.length > 12) k.near.shift(); await saveHero(c); UI.msg += ' The bench master: "' + h.t + '"'; }
          if (res.made) UI.shareFor = UI.msg;
        }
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
    if (a === 'tab') { UI.tab = t.dataset.v; UI.msg = ''; UI.cap = 30; return draw(); }
    if (a === 'view') { UI.view = t.dataset.v; UI.msg = ''; UI.salvConfirm = null; return draw(); }
    if (a === 'more') { UI.cap = (+UI.cap || 30) + 30; return draw(); }
    if (a === 'q' || a === 'cat') return;
    if (a === 'pickorder') { UI.view = 'craft'; UI.q = t.dataset.name; UI.cat = ''; UI.tab = 'missing'; return fillFor(t.dataset.name); }
    if (a === 'salvno') { UI.salvConfirm = null; return draw(); }
    if (a === 'salv' || a === 'salvok') {
      if (busy || !W.gocGather) return;
      const g = G(), c = g.chars.find(x => x.id === UI.cid) || heroOf(g), item = t.dataset.item;
      if (a === 'salv') { const pl = await W.gocGather.salvagePlanFor(c, item, g); if (pl.ok && pl.magic) { UI.salvConfirm = item; return draw(); } }
      busy = true; UI.salvConfirm = null;
      const row = t.closest('.bnrec'), svg = row && row.querySelector('svg');
      try {
        const res = await W.gocGather.salvage(c, item, g);
        UI.msg = res.ok ? res.line.split('\n')[0] + (res.learned ? ' ' + res.learnLine.split('\n')[0] : '') : res.why;
        if (res.ok) { const col = iconColor(svg); crumble(svg); shake(document.querySelector('#benchPop .bnsheet')); if (W.heroEmote) W.heroEmote(c, 'salvage', 0, { icol: col }); }
      } finally { busy = false; }
      try { render(); } catch (e) {}
      return draw();
    }
    if (a === 'order') {
      if (busy) return; busy = true;
      try { const g = G(), c = g.chars.find(x => x.id === UI.cid) || heroOf(g); UI.msg = await turnIn(g, c, await place(g, c), +t.dataset.i); } finally { busy = false; }
      try { render(); } catch (e) {}
      return draw();
    }
    if (a === 'pick') { if (t.getAttribute('aria-disabled') === 'true') { UI.msg = 'Your table does not have enough component slots for that one yet.'; return draw(); } return fillFor(t.dataset.name); }
    if (a === 'add') {
      const g = G(), c = g && (g.chars.find(x => x.id === UI.cid) || heroOf(g));
      const cap = c ? gridOf(skill(c).lv).n : 2;
      const key = t.dataset.key;
      const used = distinctOn(UI.cells);
      const already = UI.cells.includes(key);
      const have = c ? ((pantry(c).find(x => x.key === key) || {}).q || 0) : 0;
      if (UI.cells.filter(k => k === key).length >= have) { UI.msg = 'No more of that in the pack.'; return draw(); }
      if (!already && used >= cap) {
        const nx = nextGridLv(c ? skill(c).lv : 1);
        UI.msg = 'The table holds ' + cap + ' component' + (cap === 1 ? '' : 's') + '.' + (nx ? ' The next slot unlocks at crafting level ' + nx + '.' : '');
        return draw();
      }
      UI.cells.push(key);
      UI.msg = ''; return draw();
    }
    if (a === 'cell') { const key = t.dataset.key; if (key) UI.cells = UI.cells.filter(k => k !== key); UI.msg = ''; return draw(); }
    if (a === 'minus') { const key = t.dataset.key; const i = UI.cells.lastIndexOf(key); if (i >= 0) UI.cells.splice(i, 1); UI.msg = ''; return draw(); }
    if (a === 'plus') {
      const key = t.dataset.key;
      const g = G(), c = g && (g.chars.find(x => x.id === UI.cid) || heroOf(g));
      const P = c ? pantry(c) : [];
      const have = (P.find(x => x.key === key) || {}).q || 0;
      const on = UI.cells.filter(k => k === key).length;
      if (on < have) UI.cells.push(key);
      else UI.msg = 'No more ' + ((P.find(x => x.key === key) || {}).name || key) + ' in the pack.';
      return draw();
    }
    if (a === 'clear') { UI.picked = ''; UI.cells = UI.cells.map(() => null); UI.msg = ''; return draw(); }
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
    if (t.dataset.bn === 'cat') { UI.cat = t.value; UI.cap = 30; draw(); }
  });
  // the search box redraws after a short pause, and keeps the cursor in the box
  let qTimer = null;
  document.addEventListener('input', ev => {
    const t = ev.target; if (!t || !t.dataset || t.dataset.bn !== 'q' || !document.getElementById('benchPop') || !document.getElementById('benchPop').contains(t)) return;
    UI.q = t.value; UI.cap = 30;
    clearTimeout(qTimer);
    qTimer = setTimeout(async () => { await draw(); const b = document.getElementById('bnq'); if (b) { b.focus(); try { b.setSelectionRange(b.value.length, b.value.length); } catch (e) {} } }, 220);
  });

  /* ---------- drag and drop (Claude Duet, 2026-12-14, phone test: "I want it to be drag and drop") ----------
     Drag a material onto any square, drag a square to another square to swap them, or drag it off the grid to take it out.
     A mouse drags at once. A finger holds for a moment first, so a quick swipe still scrolls the sheet. Tapping still works. */
  const DND = { src: null, key: null, from: -1, on: false, ghost: null, timer: null, x0: 0, y0: 0, over: null, until: 0 };
  const cellAt = (x, y) => { const el = document.elementFromPoint(x, y); return el && el.closest ? el.closest('#benchPop .bncell') : null; };
  function dndStart() {
    const t = DND.src; if (!t) return;
    DND.on = true;
    const r = t.getBoundingClientRect(), gh = t.cloneNode(true);
    gh.removeAttribute('data-bn'); gh.className = (t.className + ' bnghost').replace(/\bbnmat\b/, 'bnmat');
    gh.style.cssText = `position:fixed;left:0;top:0;width:${r.width}px;height:${r.height}px;pointer-events:none;z-index:99;opacity:.9;transform:translate(${DND.x0 - r.width / 2}px,${DND.y0 - r.height / 2}px) scale(1.08)`;
    document.body.appendChild(gh); DND.ghost = gh;
    t.classList.add('bndrag');
    try { navigator.vibrate && navigator.vibrate(8); } catch (e) {}
  }
  function dndStop() {
    clearTimeout(DND.timer);
    if (DND.ghost) DND.ghost.remove();
    if (DND.src) DND.src.classList.remove('bndrag');
    if (DND.over) DND.over.classList.remove('bnover');
    Object.assign(DND, { src: null, key: null, from: -1, on: false, ghost: null, timer: null, over: null });
  }
  document.addEventListener('pointerdown', ev => {
    const t = ev.target && ev.target.closest && ev.target.closest('#benchPop .bnmat[data-key], #benchPop .bncell.on');
    if (!t || t.disabled || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    dndStop();
    DND.src = t; DND.from = t.classList.contains('bncell') ? +t.dataset.i : -1;
    DND.key = DND.from >= 0 ? UI.cells[DND.from] : t.dataset.key;
    DND.x0 = ev.clientX; DND.y0 = ev.clientY;
    if (ev.pointerType !== 'mouse') DND.timer = setTimeout(dndStart, 180);
  });
  document.addEventListener('pointermove', ev => {
    if (!DND.src) return;
    const far = Math.hypot(ev.clientX - DND.x0, ev.clientY - DND.y0) > 6;
    if (!DND.on) { if (!far) return; if (ev.pointerType === 'mouse') dndStart(); else return dndStop(); }
    const g = DND.ghost; if (g) { const w = g.offsetWidth, h = g.offsetHeight; g.style.transform = `translate(${ev.clientX - w / 2}px,${ev.clientY - h / 2}px) scale(1.08)`; }
    const c = cellAt(ev.clientX, ev.clientY);
    if (c !== DND.over) { if (DND.over) DND.over.classList.remove('bnover'); DND.over = c; if (c) c.classList.add('bnover'); }
  });
  // while a finger drags, the sheet must not scroll under it
  document.addEventListener('touchmove', ev => { if (DND.on) ev.preventDefault(); }, { passive: false });
  document.addEventListener('pointerup', ev => {
    if (!DND.src) return;
    if (!DND.on) return dndStop();
    const c = cellAt(ev.clientX, ev.clientY), key = DND.key, from = DND.from;
    dndStop();
    DND.until = Date.now() + 450;   // the click that follows a drop is not a tap
    if (!key) return;
    if (c) {
      const j = +c.dataset.i;
      if (from >= 0) { if (j !== from) { const was = UI.cells[j]; UI.cells[j] = key; UI.cells[from] = was || null; } }
      else UI.cells[j] = key;
    } else if (from >= 0) UI.cells[from] = null;
    else return;
    UI.msg = '';
    draw();
  });
  document.addEventListener('pointercancel', () => { if (DND.src && !DND.on) dndStop(); else if (DND.on) dndStop(); });
  document.addEventListener('click', ev => { if (Date.now() < DND.until && ev.target && ev.target.closest && ev.target.closest('#benchPop')) { ev.stopPropagation(); ev.preventDefault(); } }, true);
  document.addEventListener('contextmenu', ev => { if (ev.target && ev.target.closest && ev.target.closest('#benchPop .bnmat, #benchPop .bncell')) ev.preventDefault(); });
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && document.querySelector('#benchPop .bnsheet')) { dndStop(); pop(''); } });

  /* ---------- for Auto craft (auto.js) and the craft queue (qol.js) ---------- */
  // the recipes a hero can make here and now: known, and small enough for their grid
  async function recipesFor(g, c) {
    const list = withCombos(await allRecipes(g), c), grid = gridOf(skill(c).lv), P = pantry(c);
    return list.filter(r => knows(c, r) && slotNeed(r) <= grid.n).map(r => Object.assign({}, r, { have: makeable(c, r, P) }));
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
    open: (c, opts) => { if (!bind()) return; return open(c, opts); },
    itemInfo: (g, c, item) => bind() ? itemInfo(g || G(), c || heroNow(), item) : Promise.resolve(null),
    learnFrom: (c, r) => bind() ? learnFrom(c, r) : Promise.resolve({ line: '', learned: false }),
    matSet: g => bind() ? matSet(g || G()) : null, isGodItem, needsLearn, knows: (c, r) => bind() ? knows(c, r) : false,
    recipesFor: (g, c) => bind() ? recipesFor(g || G(), c || heroNow()) : Promise.resolve([]),
    autoOnce: (run, c, g) => bind() ? autoOnce(run, c || heroNow(), g || G()) : Promise.resolve('The game is not ready.'),
    skill: c => skill(c), gridOf, xpAt, isArt,
    get _t() { bind(); return T_; }
  };
  const T_ = { matKey, matches, mixOf, mixSig, closeness, hint, parseTable, pantry, makeable, fits, lvForUnits, allRecipes, studyBlueprint, makeOnce, addXP, qualityKind, qualityOf, qualityName, benchTip, ensureOrders, turnIn, journalHTML, needsLearn, learnFrom, itemInfo, invent, traitsOf, combosOf, remember, seeded };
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
#benchPop .bnsheet{position:fixed;left:0;right:0;bottom:0;max-height:88vh;max-height:calc(100dvh - env(safe-area-inset-top) - 20px);overflow:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch;z-index:61;padding:12px 14px calc(16px + env(safe-area-inset-bottom));border-radius:16px 16px 0 0;background:var(--panel);color:var(--ink);box-shadow:0 -8px 30px rgba(0,0,0,.35)}
@media(min-width:720px){#benchPop .bnsheet{left:50%;right:auto;bottom:auto;top:50%;transform:translate(-50%,-50%);width:min(640px,94vw);max-height:90vh;border-radius:16px}}
.bnhead{display:flex;align-items:center;gap:8px;position:sticky;top:-12px;z-index:2;margin:-12px -14px 0;padding:12px 14px 8px;background:var(--panel);border-bottom:1px solid var(--line)}.bnhead h3{flex:1;margin:0}.bnhead .qolx{min-width:44px;min-height:44px;font-size:18px}
.bnbot{position:sticky;bottom:calc(-16px - env(safe-area-inset-bottom));margin:12px -14px calc(-16px - env(safe-area-inset-bottom));padding:8px 14px calc(10px + env(safe-area-inset-bottom));background:var(--panel);border-top:1px solid var(--line);display:flex;justify-content:center}.bnbot .chip{min-height:44px;width:100%}
body.bnopen{overflow:hidden}
.bnacts .bnoff,.bnacts .pri[disabled]{opacity:.45;filter:grayscale(1)}.bnwhy{font-size:13px;color:var(--bad,#c0392b);margin:0 0 6px}
.bnwho{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:6px}.bnwho select{width:auto;min-height:40px}.bnlv{margin-left:auto;font-weight:600}
.bnxp{height:8px;border-radius:99px;background:var(--line);overflow:hidden;margin:6px 0 2px}.bnxp i{display:block;height:100%;background:var(--acc2)}
.bnsub{font-size:12px}.bnwhere{font-size:13px;margin:6px 0;padding:6px 8px;border-radius:8px;border:1px dashed var(--line)}.bnwhere.bad{border-color:var(--bad,#c0392b);color:var(--bad,#c0392b)}
.bngrid{display:grid;gap:6px;max-width:420px;margin:8px auto}.bncount{margin:8px 0 6px;font-size:14px}.bntable{display:flex;flex-direction:column;gap:6px;margin:0 0 8px}.bncomp{display:flex;align-items:center;gap:8px;width:100%;min-height:48px;padding:6px 10px;border-radius:10px;border:1px solid var(--acc);background:color-mix(in srgb,var(--acc) 12%,transparent);color:var(--ink);text-align:left}.bncomp span{flex:1}.bnxout{flex:0 0 auto;font-size:12px;color:var(--mute)}.bnslot{min-height:44px;border:2px dashed var(--line);border-radius:10px;display:flex;align-items:center;padding:0 10px;color:var(--mute);font-size:13px}
.bncell{aspect-ratio:1;min-height:44px;min-width:0;padding:2px;border-radius:10px;border:2px dashed var(--line);background:transparent;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;cursor:pointer;color:var(--ink)}
.bncell.on{border-style:solid;border-color:var(--acc);background:color-mix(in srgb,var(--acc) 14%,transparent)}.bncell span{font-size:10px;line-height:1.1;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bnstat{font-size:14px;margin:4px 0;min-height:20px}.bnmsg{font-size:13px;margin:4px 0;padding:6px 8px;border-radius:8px;background:color-mix(in srgb,var(--acc2) 15%,transparent)}
.bnacts{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0}.bnacts .pri{min-height:44px;padding:0 18px}.bnacts select{width:auto;min-height:44px}.bnacts .chip{min-height:44px}
.bnsheet h4{margin:12px 0 6px}.bnpal{display:flex;gap:6px;flex-wrap:wrap}.bnmat{min-height:40px;display:inline-flex;align-items:center;gap:4px}.bnmat[disabled]{opacity:.45}
.bntabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px}.bntabs .chip{min-height:40px}
.bnrecs{display:flex;flex-direction:column;gap:6px}.bnrec{text-align:left;display:flex;flex-direction:column;gap:2px;padding:8px 10px;border-radius:10px;border:1px solid var(--line);background:transparent;color:var(--ink);cursor:pointer;min-height:44px}
.bnrec.ok{border-color:var(--acc)}.bnrec.dim{opacity:.6;cursor:default}.bnrec[aria-disabled=true]{opacity:.65}
.bnrn{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.bnmats{font-size:12px}.bnmats .g{color:var(--good,#1d7a4c)}.bnmats .b{color:var(--mute)}.bnmeta,.bnnote{font-size:12px;color:var(--mute)}
.bnfind{display:flex;gap:6px;margin-bottom:6px}.bnfind input{flex:1;min-width:0;min-height:40px}.bnfind select{width:auto;max-width:45%;min-height:40px}.bnviews{margin-top:8px}
.invmt{position:absolute;bottom:2px;right:3px;font-size:10px;line-height:1}.invcraft{margin-top:6px}.invct{font-size:13px;margin:4px 0}.invct.god{color:#ca8a04}.invtag{display:inline-block;font-size:11px;font-weight:700;padding:1px 7px;margin-right:4px;border-radius:99px;border:1px solid var(--acc);color:var(--acc)}
.bntag.bnlearn{border-color:var(--acc);color:var(--acc)}.bntag{font-size:11px;padding:1px 6px;border-radius:99px;border:1px solid var(--line);color:var(--mute)}.bnhave{font-weight:700;color:var(--acc)}.bnfoot{font-size:12px;margin-top:10px}
.bnmat,.bncell{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}.bndrag{opacity:.35}.bncell.bnover{border-color:var(--acc2);border-style:solid;background:color-mix(in srgb,var(--acc2) 22%,transparent)}
.bnghost{box-shadow:0 6px 18px rgba(0,0,0,.4);border-radius:10px;background:var(--panel)}`;
  (document.head || document.documentElement).appendChild(css);
})();
