/* Scavenging (Claude Duet, 2026-12-14, crafting everything). Jonathan asked that nearly everything be craftable, that every
   monster drop parts that fit it, and for a skill that makes finding materials better. This file is that skill and its
   three uses:
   - harvest: after a won fight, the Table DM (tabledm.js) asks for each kind of fallen foe's parts (GM's guides, Monster Drops).
   - gather: the "Gather materials" chip in a map area (or a Dive floor) searches the ground (GM's guides, Gathering Grounds).
   - salvage: the crafting table's Salvage tab breaks pack items down (recipes first, else the GM's guides' Salvage table).
   Book rules: "Scavenging", "Monster Parts", "Gathering" and "Salvage" in the player's guides' crafting chapter.

   Per hero, c.scav = { lv, xp } is saved with the hero, like c.craft. Level 1 to 20, XP to reach level L is 20 × L × (L − 1).
   Bonus to every scavenging check: + floor(level / 4). Extra gathering rolls at levels 6, 12 and 18. Salvage gives back about
   half a recipe's materials at level 1, rising to three quarters at 18. Rangers, Druids and Gorgers start at level 3.

   The core works without the page (the Table DM passes its own book loader), so the harness and tests can load it in node.
   index.html lends its names through window.gocHost; nothing here is a global of its. */
(function () {
  'use strict';
  const W = typeof window !== 'undefined' ? window : globalThis;
  const host = () => { try { return W.gocHost || null; } catch (e) { return null; } };
  const nn = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const sing = w => /(ch|sh|x|ss|zz|ns)es$/.test(w) ? w.slice(0, -2) : /ies$/.test(w) ? w.slice(0, -3) + 'y' : /(ss|us|is|ns)$/.test(w) ? w : w.replace(/s$/, '');
  const matKey = s => nn(String(s || '').replace(/[×x]\s*\d+\s*$/i, '').replace(/^\d+\s+/, '').replace(/^portions? of /i, '')).replace(/(\w+)$/, w => sing(w));
  const mkey = s => nn(String(s || '').replace(/\s+\d+\s*$/, '')).replace(/^the /, '');
  const rnd = n => 1 + Math.floor(Math.random() * n);
  const mod = v => Math.floor(((+v || 10) - 10) / 2);
  const prof = l => 2 + Math.floor((Math.max(1, +l || 1) - 1) / 4);
  const crNum = cr => { const s = String(cr == null ? '' : cr), f = s.match(/(\d+)\s*\/\s*(\d+)/); if (f) return +f[1] / +f[2]; const n = s.match(/(\d+(?:\.\d+)?)/); return n ? +n[1] : 1; };
  const GM = { T: { CORE: 'TG', ASC: 'RM', DIVE: 'GS' }, P: { CORE: 'PG', ASC: 'SE', DIVE: 'TK' } };
  const PB = { T: { CORE: 'TP', ASC: 'HH', DIVE: 'GD' }, P: { CORE: 'PP', ASC: 'CC', DIVE: 'TN' } };
  const normW = w => /^p/i.test(String(w || '')) ? 'P' : 'T';
  const normM = m => { m = String(m || '').toUpperCase(); return /ASC/.test(m) ? 'ASC' : /DIVE/.test(m) ? 'DIVE' : 'CORE'; };

  /* ---------- the skill ---------- */
  const MAXLV = 20;
  const xpAt = L => 20 * L * (L - 1);
  const bonusOf = lv => Math.floor(lv / 4);                       // +1 at 4, 8, 12, 16, 20
  const extraRolls = lv => lv >= 18 ? 3 : lv >= 12 ? 2 : lv >= 6 ? 1 : 0;
  const salvFrac = lv => 0.5 + 0.25 * Math.min(1, Math.max(0, (lv - 1) / 17));
  const START3 = /\b(ranger|druid|gorger)\b/i;
  function skill(c) {
    if (!c) return { lv: 1, xp: 0 };
    const k = c.scav && typeof c.scav === 'object' ? c.scav : (c.scav = { lv: 1, xp: 0 });
    k.lv = Math.max(1, Math.min(MAXLV, +k.lv || 1)); k.xp = Math.max(0, +k.xp || 0);
    if (START3.test(c.cls || '') && k.lv < 3) { k.lv = 3; k.xp = Math.max(k.xp, xpAt(3)); }   // Rangers, Druids, Gorgers: "Born foragers"
    return k;
  }
  function addXP(c, n) {
    const k = skill(c); k.xp += Math.max(0, Math.round(n)); const was = k.lv;
    while (k.lv < MAXLV && k.xp >= xpAt(k.lv + 1)) k.lv++;
    return k.lv > was ? k.lv : 0;
  }
  const upLine = (who, lv) => '⬆️ ' + who + ' reaches Scavenging level ' + lv + '!' + (bonusOf(lv) > bonusOf(lv - 1) ? ' +' + bonusOf(lv) + ' to scavenging checks.' : '') + (extraRolls(lv) > extraRolls(lv - 1) ? ' One more roll when gathering.' : '');
  // the page's own hero object for a sheet the Table DM parsed (so the skill is read and saved on the real hero)
  function realHero(c) {
    const h = host(); if (!h || !c) return null;
    try { const g = h.G(); return (g && g.chars || []).find(x => x.name === c.name || (c.id && x.id === c.id)) || null; } catch (e) { return null; }
  }
  async function saveHero(c) { const h = host(); if (!h || !c) return; try { await h.eqSave(c); } catch (e) {} }
  const skillsTxt = c => (Array.isArray(c && c.skills) ? c.skills.join(', ') : String((c && c.skills) || '')).toLowerCase();
  // the check bonus a hero brings to scavenging: Wisdom, proficiency (everyone counts as trained at it, like crafting), Scavenging
  function checkMod(c, survival) {
    const k = skill(realHero(c) || c), st = (c && c.stats) || {};
    return mod(st.wis) + (survival && !/survival/.test(skillsTxt(c)) ? 0 : prof(c && c.level)) + bonusOf(k.lv);
  }
  const best = (list, survival) => (list || []).filter(Boolean).slice().sort((a, b) => checkMod(b, survival) - checkMod(a, survival))[0] || null;
  /* Claude Duet, 2026-12-25 (polish, Grok's audit): the best scavenger still makes the roll, but when that's a companion the AI plays,
     what they cut or find goes in the pack of a hero a player controls, so a Single Player hero can craft with it. */
  const keeper = (h, list) => (h && h.ctrl === 'ai' && (list || []).find(c => c && c.ctrl && c.ctrl !== 'ai')) || h;

  /* ---------- tables from the books ---------- */
  function tableRows(x, head) {
    const out = [];
    let at = String(x || '').indexOf('### ' + head);
    while (at >= 0) {
      for (const line of x.slice(at).split('\n').slice(1)) {
        if (/^#{2,3} /.test(line)) break;
        if (!/^\|/.test(line)) continue;
        const cells = line.replace(/^\|/, '').replace(/\|\s*$/, '').split('|').map(s => s.trim());
        if (cells.every(c => /^:?-+:?$/.test(c) || !c)) continue;
        out.push(cells);
      }
      at = x.indexOf('### ' + head, at + 4);
    }
    return out;
  }
  const none = s => !s || /^(—|-|–|none|nothing)$/i.test(String(s).trim());
  const qtyList = s => none(s) ? [] : String(s).split(';').map(t => t.trim()).filter(Boolean).map(t => {
    /* Claude Duet, 2026-12-14: rows carry drop rates now: "1 Bone shard (75%)", "1 Mutant gland (DC 14, 45%)" */
    const pm = t.match(/\s*\((?:DC\s*(\d+))?(?:,?\s*(\d+)\s*%)?\)\s*$/i), base = pm ? t.slice(0, pm.index) : t;
    const qm = base.match(/^(\d+)\s+(.+)$/);
    const name = (qm ? qm[2] : base).trim();
    if (!name) return null;
    return { qty: qm ? +qm[1] : 1, name, dc: pm && pm[1] ? +pm[1] : 0, rate: pm && pm[2] ? +pm[2] : 0 };
  }).filter(Boolean);
  function parseDrops(x) {
    const out = [];
    for (const c of tableRows(x, 'Monster Drops')) {
      if (c.length < 2 || /^monster$/i.test(c[0])) continue;
      const tm = none(c[3]) ? null : String(c[3]).match(/^(.+?)\s*\(\s*DC\s*(\d+)\s*(?:,\s*\d+\s*%)?\s*(?:,\s*([\d,]+)\s*gp)?\s*\)\s*$/i);
      out.push({ monster: c[0], key: mkey(c[0]), drops: qtyList(c[1]), rare: qtyList(c[2]).map(r => Object.assign(r, { dc: r.dc || 14 })), trophy: tm ? { name: tm[1].trim(), dc: +tm[2], gp: tm[3] ? +tm[3].replace(/,/g, '') : 0 } : (none(c[3]) ? null : { name: String(c[3]).trim(), dc: 18, gp: 0 }) });
    }
    return out;
  }
  /* Claude Duet, 2026-12-22 (content batch 2, Jonathan: "more drops from monsters"): GM's guides, Bonus Finds. Each row gives a
     chance of one more material to every creature whose name or lore holds one of its words (or any creature, for "any"),
     from a challenge rating up. | Kind | Words | Find | Chance | From CR | */
  function parseBonus(x) {
    const out = [];
    for (const c of tableRows(x, 'Bonus Finds')) {
      if (c.length < 4 || /^kind$/i.test(c[0])) continue;
      const f = qtyList(c[2])[0]; if (!f) continue;
      const words = String(c[1]).toLowerCase().split(/\s*[,/]\s*/).map(w => nn(w)).filter(Boolean);
      out.push({ kind: c[0], any: words.includes('any'), re: words.includes('any') ? null : new RegExp('\\b(' + words.join('|') + ')(s|es)?\\b'), find: { qty: f.qty, name: f.name }, rate: +(String(c[3]).match(/\d+/) || [0])[0], cr: crNum(c[4] || 0) });
    }
    return out;
  }
  const names = s => none(s) ? [] : String(s).split(/;|,(?![^(]*\))/).map(t => t.trim().replace(/^\d+\s+/, '')).filter(t => t && !none(t));
  function parseGrounds(x) {
    const out = [];
    for (const c of tableRows(x, 'Gathering Grounds')) {
      if (c.length < 2 || /^terrain$/i.test(c[0])) continue;
      const t = c[0].toLowerCase();
      const fl = t.match(/floors?\s*(\d+)(?:\s*(?:-|–|to)\s*(\d+))?/);
      out.push({
        terrain: c[0], kws: t.replace(/\(.*?\)/g, '').split(/\s*(?:\/|,|;|\bor\b)\s*/).map(s => s.trim()).filter(Boolean),
        floors: fl ? [+fl[1], +(fl[2] || fl[1])] : null, any: /^(any|anywhere|everywhere|other|default|wilds?)\b/.test(t),
        common: names(c[1]), uncommon: names(c[2]), rare: names(c[3])
      });
    }
    return out;
  }
  function parseSalvage(x) {
    const out = [];
    for (const c of tableRows(x, 'Salvage')) {
      if (c.length < 2 || /^gear$/i.test(c[0])) continue;
      out.push({ gear: c[0], kws: c[0].toLowerCase().split(/\s*\/\s*/).map(s => s.trim()).filter(Boolean), yields: qtyList(c[1]).map(y => ({ qty: y.qty, name: y.name })) });
    }
    return out;
  }
  function parseMaterials(x) {
    const out = [];
    for (const c of tableRows(x, 'Materials')) {
      if (c.length < 4 || /^material$/i.test(c[0])) continue;
      out.push({ name: c[0], key: matKey(c[0]), tier: c[1], type: c[2], gp: +(String(c[3]).replace(/,/g, '').match(/\d+/) || [0])[0], found: c[4] || '' });
    }
    return out;
  }
  const DATA = {};
  async function defaultLoad(k) {
    const h = host();
    if (h && h.book) return h.book(k);
    const r = await fetch('data/' + k + '.json'); if (!r.ok) throw new Error('book ' + k); return r.json();
  }
  // every table this file reads, for one world and mode (GM books for drops/grounds/salvage, player books for materials)
  async function data(world, mode, load) {
    world = normW(world); mode = normM(mode); load = load || defaultLoad;
    const key = world + '/' + mode;
    if (DATA[key]) return DATA[key];
    const d = { world, mode, drops: [], byKey: {}, grounds: [], salvage: [], mats: [], matBy: {}, bonus: [] };
    const seen = new Set();
    for (const [k, gm] of [[GM[world][mode], 1], [GM[world].CORE, 1], [PB[world][mode], 0], [PB[world].CORE, 0]]) {
      if (!k || seen.has(k)) continue; seen.add(k);
      let b; try { b = await load(k); } catch (e) { continue; }
      for (const sec of b || []) {
        const x = sec.x || '';
        if (gm && x.includes('### Monster Drops')) for (const r of parseDrops(x)) if (!d.byKey[r.key]) { d.byKey[r.key] = r; d.drops.push(r); }
        if (gm && x.includes('### Bonus Finds')) for (const r of parseBonus(x)) if (!d.bonus.some(o => o.kind === r.kind && o.find.name === r.find.name)) d.bonus.push(r);
        if (gm && x.includes('### Gathering Grounds')) for (const r of parseGrounds(x)) if (!d.grounds.some(g => g.terrain === r.terrain)) d.grounds.push(r);
        if (gm && x.includes('### Salvage')) for (const r of parseSalvage(x)) if (!d.salvage.some(g => g.gear === r.gear)) d.salvage.push(r);
        if (x.includes('### Materials')) for (const r of parseMaterials(x)) if (!d.matBy[r.key]) { d.matBy[r.key] = r; d.mats.push(r); }
      }
    }
    if (d.drops.length || d.grounds.length || d.mats.length) DATA[key] = d;
    return d;
  }

  /* ---------- monster parts ---------- */
  // a creature with no Monster Drops row still leaves something that fits it, by what its name and lore say it is
  const TIERS = cr => cr >= 17 ? 4 : cr >= 11 ? 3 : cr >= 5 ? 2 : cr >= 1 ? 1 : 0;   // 0 common .. 4 legendary
  const RDC = [10, 12, 15, 18, 21];
  const FALL = {
    T: [
      [/\b(robot|drone|bot|construct|turret|machine|mech|android|sentry|automaton|cyborg|synth|tank|walker|ai)\b/, ['2 Scrap bundle', '1 Circuit board'], ['Copper wire spool', 'Servo motor', 'AI core fragment', 'Fusion core', 'Primeval code shard']],
      [/\b(insect|bug|crawler|spider|roach|beetle|scorpion|ant|wasp|mantis|centipede|tick|locust|chitin)\b/, ['1 Bone shard', '1 Sinew cord'], ['Hardened chitin', 'Hardened chitin', 'Alpha heart', 'Elder marrow', 'Star-iron ingot']],
      [/\b(undead|ghoul|ghost|zombie|skeleton|wraith|revenant|shade|specter|spectre|haunt|corpse|lich|banshee)\b/, ['2 Bone shard'], ['Chem jar', 'Rad crystal', 'Ghost static', 'Rift heartstone', 'Cataclysm ash']],
      [/\b(fiend|demon|rift|imp|devil|hellhound)\b/, ['1 Bone shard'], ['Chem jar', 'Mutant gland', 'Rift ichor', 'Rift heartstone', 'Cataclysm ash']],
      [/\b(plant|fung\w*|moss|spore|vine|tree|root|mold|bloom|shroom)\b/, ['1 Rad-moss', '1 Deadwood plank'], ['Chem jar', 'Rad crystal', 'Rift ichor', 'Elder marrow', 'Cataclysm ash']],
      [/\b(raider|bandit|scav\w*|soldier|cultist|guard|watch|ganger|merc\w*|marauder|thug|captain|warlord|trooper|hunter|knight|priest|mage|agent|smuggler|slaver|deserter|human|person|veteran)\b/, ['1 Cloth scraps', '1 Scrap bundle'], ['Gunpowder tin', 'Polymer weave', 'Plasma cell', 'Fusion core', 'Star-iron ingot']]
    ],
    P: [
      [/\b(puppet|golem|construct|statue|automaton|guardian|armou?r)\b/, ['1 Iron ore', '1 Hardwood plank'], ['River jade pebble', 'Cold iron ingot', 'Mystic iron', 'Star-sand', 'Sky-iron fragment']],
      [/\b(ghost|spirit|undead|zombie|jiangshi|corpse|wraith|shade|hungry|phantom|skeleton|soul)\b/, ['1 Ghost-ear moss', '1 Beast bone'], ['Talisman paper', 'Yin pearl dust', 'Ghost jade', 'Ancient spirit root', 'Chaos pearl']],
      [/\b(demon|devil|fiend|heart demon|asura)\b/, ['1 Beast bone'], ['Cinnabar powder', 'Spirit blood vial', 'Demon essence', 'Heaven-grade beast core', 'Chaos pearl']],
      [/\b(plant|tree|vine|root|flower|lotus|bamboo|fung\w*|mushroom|willow)\b/, ['1 Ironroot resin', '1 Hardwood plank'], ['Spirit-herb bundle', 'Black lacquer', 'Thousand-year ginseng', 'Ancient spirit root', 'Chaos pearl']],
      [/\b(serpent|snake|drake|dragon|wyrm|python|viper|lizard|crocodile|eel|turtle|scale)\b/, ['1 Beast-hide strip', '1 Beast bone'], ['Demon-beast scale', 'Demon-beast scale', 'Wyrm-blood sap', 'Heaven-grade beast core', 'Chaos pearl']],
      [/\b(bird|crow|crane|hawk|eagle|phoenix|roc|owl|raven|fire)\b/, ['1 Beast-hide strip', '1 Beast bone'], ['Beast fang', 'Cloud-silk', 'Flame-crow feather', 'Heaven-grade beast core', 'Chaos pearl']],
      [/\b(spider|insect|centipede|scorpion|moth|silkworm|wasp|beetle|mantis|locust)\b/, ['1 Bamboo-silk thread', '1 Beast bone'], ['Cinnabar powder', 'Spirit blood vial', 'Greater beast core', 'Heaven-grade beast core', 'Chaos pearl']],
      [/\b(bandit|disciple|cultivator|elder|sect|guard|watch|soldier|assassin|monk|priest|merchant|rogue|thug|cultist|warrior|hunter|official|human|person|master|scholar|villager)\b/, ['1 Hemp cloth', '1 Talisman paper'], ['low-grade spirit stone', 'Spirit-herb bundle', 'Mystic iron', 'Star-sand', 'Sky-iron fragment']]
    ]
  };
  const BEAST = {
    T: [['2 Tough hide', '1 Bone shard'], ['Sinew cord', 'Mutant gland', 'Alpha heart', 'Elder marrow', 'Star-iron ingot']],
    P: [['1 Beast-hide strip', '1 Beast bone'], ['Beast fang', 'Lesser beast core', 'Greater beast core', 'Heaven-grade beast core', 'Chaos pearl']]
  };
  function fallback(world, mon) {
    world = normW(world);
    const txt = nn((mon.base || mon.name || '') + ' ' + (mon.lore || '') + ' ' + String(mon.raw || '').slice(0, 300));
    const nameTxt = nn(mon.base || mon.name || '');
    const cr = crNum(mon.cr != null ? mon.cr : mon.eff), t = TIERS(cr);
    let hit = FALL[world].find(([re]) => re.test(nameTxt)) || FALL[world].find(([re]) => re.test(txt));
    const drops = (hit ? hit[1] : BEAST[world][0]).slice(), rares = hit ? hit[2] : BEAST[world][1];
    const rare = t >= 1 || cr >= 0.5 ? [{ qty: 1, name: rares[t], dc: RDC[t] }] : [];
    if (world === 'P' && !hit && /\b(wolf|tiger|bear|cat|fang|predator|hound|boar|leopard|lion|jackal|fox)\b/.test(txt)) drops.push('1 Beast fang');
    if (world === 'T' && !hit && cr >= 0.5) drops.push('1 Sinew cord');
    return { monster: mon.base || mon.name, key: mkey(mon.base || mon.name), drops: drops.map(s => qtyList(s)[0]), rare, trophy: null, guessed: true };
  }
  function rowFor(D, world, mon) {
    const k = mkey(mon.base || mon.name);
    let r = D.byKey[k];
    if (!r) { const k2 = mkey(String(mon.base || mon.name).replace(/\(.*?\)/g, '')); r = D.byKey[k2]; }
    if (!r) r = D.drops.find(x => x.key.length > 3 && (k.endsWith(' ' + x.key) || k.startsWith(x.key + ' ')));
    return r || fallback(world, mon);
  }
  function check(c, dc, opts) {
    const m = checkMod(c, false) + (opts.floorBonus || 0);
    const a = rnd(20), b = opts.adv ? rnd(20) : a, die = Math.max(a, b), tot = die + m;
    return { ok: tot >= dc, tot, dc };
  }
  /* Claude Duet, 2026-12-30 (Grok's batch 9 note): "2 Beast bone" reads as "2 Beast bones"; stuff names (moss, dust, ore) stay as they are */
  const MASS = /(?:^|[\s-])(paper|moss|cloth|thread|ore|powder|sap|lacquer|silk|resin|dust|sand|ginseng|iron|essence|tin|fuel|ichor|alloy|weave|paste|static|chitin|marrow|ash|jade|meat|blood|oil|wax|wool|fur|venom|slime|salt|glass|copper|silver|gold|steel|bronze|clay|grit|rubble|scrap|qi|incense|herbs?|leather|silt|ink|tar|bark)$/i;
  const many = k => { const m = String(k).match(/^(.*?)([A-Za-z]+)$/); if (!m) return k; const w = m[2]; if (/lens$/i.test(w)) return m[1] + w + 'es'; if (MASS.test(k) || /s$/i.test(w)) return k; return m[1] + (/[^aeiou]y$/i.test(w) ? w.slice(0, -1) + 'ies' : /(x|ch|sh)$/i.test(w) ? w + 'es' : w + 's'); };
  const listTxt = (o, cap) => { const ks = Object.keys(o).sort((a, b) => o[b] - o[a]); const s = ks.slice(0, cap || 8).map(k => o[k] + ' ' + (o[k] > 1 ? many(k) : k)); if (ks.length > (cap || 8)) s.push('and ' + (ks.length - (cap || 8)) + ' more'); return s.join(', '); };
  // after a won fight: { world, mode, load, pack: fallen foes, chars: the party (living first), floor: Dive floor, floorBoss }
  async function harvest(ctx) {
    const D = await data(ctx.world, ctx.mode, ctx.load);
    const pack = (ctx.pack || []).filter(Boolean);
    if (!pack.length) return { loot: [], lines: [] };
    const alive = (ctx.chars || []).filter(c => c && !c.dead && (c.hp == null || c.hp > 0));
    const h = best(alive.length ? alive : ctx.chars, false);
    if (!h) return { loot: [], lines: [] };
    const kinds = [];
    for (const m of pack) {
      const k = mkey(m.base || m.name);
      let e = kinds.find(x => x.k === k);
      if (!e) kinds.push(e = { k, name: String(m.base || m.name).replace(/\s+\d+\s*$/, ''), n: 0, mon: m, boss: false });
      e.n++; if (m.boss) e.boss = true;
    }
    const got = {}, add = (nm, q) => { if (!nm || q <= 0) return; const k = Object.keys(got).find(x => matKey(x) === matKey(nm)) || nm; got[k] = (got[k] || 0) + q; };
    const hits = [], miss = [];
    const fb = Math.floor((+ctx.floor || 0) / 3);
    let xp = 0;
    for (const e of kinds) {
      const r = rowFor(D, ctx.world, e.mon);
      /* Claude Duet, 2026-12-14: each part has a drop rate per creature (none listed = 100%); every Scavenging level adds 2% */
      const lvH = skill(realHero(h) || h).lv;
      for (const d of r.drops) if (d) { let q = 0; for (let i = 0; i < e.n; i++) if (!d.rate || rnd(100) <= Math.min(100, d.rate + 2 * lvH)) q += d.qty; add(d.name, q); }
      const adv = e.boss || !!ctx.floorBoss;
      for (const x of r.rare) { const R = check(h, x.dc, { adv, floorBonus: fb }); if (R.ok) { add(x.name, x.qty); hits.push(x.name); xp += x.dc; } else { miss.push(x.name); xp += 1; } }
      if (r.trophy) { const R = check(h, r.trophy.dc, { adv, floorBonus: fb }); if (R.ok) { add(r.trophy.name, 1); hits.push(r.trophy.name); xp += r.trophy.dc + 5; } else { miss.push(r.trophy.name); xp += 1; } }
      /* Claude Duet, 2026-12-16 (Jonathan: revive items "more rare or a boss drop", craftable too): an area boss leaves a revive item 1 time in 10 (GM's guides, Monster Drops). Not in the Dive, which has its own Revive Charm; gods leave relics instead. */
      // bonus finds (GM's guides, Bonus Finds): a chance per creature, +2% per Scavenging level like other parts
      if ((D.bonus || []).length) {
        const btxt = nn((e.mon.base || e.mon.name || '') + ' ' + (e.mon.lore || '') + ' ' + (e.mon.type || '') + ' ' + ((String(e.mon.raw || '').match(/^SUB (.+)$/m) || [])[1] || '')), bcr = crNum(e.mon.cr != null ? e.mon.cr : e.mon.eff);
        for (const b of D.bonus) {
          if (bcr < b.cr || !(b.any || b.re.test(btxt))) continue;
          let q = 0; for (let i = 0; i < e.n; i++) if (rnd(100) <= Math.min(100, b.rate + 2 * lvH)) q += b.find.qty;
          if (q) { add(b.find.name, q); hits.push(b.find.name); xp += 2; }
        }
      }
      if (e.boss && !ctx.floor && !ctx.floorBoss && !/dive/i.test(String(ctx.mode || '')) && !e.mon.god && rnd(100) <= 10) { const rv = /^p/i.test(String(ctx.world || '')) ? 'Soul-Returning Pill' : 'Restart Ampoule'; add(rv, 1); hits.push(rv); }
      xp += 2;
    }
    const real = realHero(h) || h, k0 = skill(real).lv;
    const up = addXP(real, xp);
    if (real !== h) await saveHero(real);
    const kp = keeper(h, ctx.chars);
    const loot = Object.keys(got).sort((a, b) => got[b] - got[a]).map(nm => ({ who: kp.name, item: got[nm] + ' ' + nm }));
    const lines = [];
    if (loot.length) lines.push('Harvest (' + h.name + ', Scavenging ' + k0 + '): ' + listTxt(got) + '.' + (kp !== h ? ' ' + h.name + ' hands it to ' + kp.name + '.' : '') + (miss.length ? ' Not this time: ' + Array.from(new Set(miss)).slice(0, 3).join(', ') + '.' : ''));
    else if (miss.length) lines.push(h.name + ' works over the remains but can\'t cut anything clean out (' + Array.from(new Set(miss)).slice(0, 3).join(', ') + ').');
    if (up) lines.push(upLine(h.name, up));
    return { loot, lines, who: h.name, xp, hits, miss };
  }

  /* ---------- gathering ---------- */
  function groundsFor(D, terrain, floor) {
    const t = nn(terrain);
    let rows = floor ? D.grounds.filter(r => r.floors && floor >= r.floors[0] && floor <= r.floors[1]) : [];
    if (!rows.length) rows = D.grounds.filter(r => !r.floors && !r.any && r.kws.some(k => k && new RegExp('\\b' + nn(k).replace(/ /g, '\\s+') + '(s|es)?\\b').test(t)));
    if (!rows.length) rows = D.grounds.filter(r => r.any);
    const pool = { common: [], uncommon: [], rare: [] };
    for (const r of rows) for (const tier of ['common', 'uncommon', 'rare']) for (const m of r[tier]) if (!pool[tier].includes(m)) pool[tier].push(m);
    return { rows, pool };
  }
  const pickOne = a => a[Math.floor(Math.random() * a.length)];
  // an hour gathering: { world, mode, load, chars, terrain (area terrain + name), place, floor }
  async function gather(ctx) {
    const D = await data(ctx.world, ctx.mode, ctx.load);
    const alive = (ctx.chars || []).filter(c => c && !c.dead && (c.hp == null || c.hp > 0));
    const h = best(alive, true);
    const place = ctx.place || 'here';
    if (!h) return { loot: [], text: 'Nobody is on their feet to gather anything.' };
    const { rows, pool } = groundsFor(D, ctx.terrain || '', +ctx.floor || 0);
    if (!rows.length || !(pool.common.length + pool.uncommon.length + pool.rare.length)) return { loot: [], text: h.name + ' spends an hour searching ' + place + ', but nothing here is worth carrying back.' };
    const real = realHero(h) || h, k = skill(real), lv0 = k.lv;
    const n = 1 + extraRolls(k.lv), adv = alive.length > 1, m = checkMod(h, true);
    const got = {}, rolls = [];
    let xp = 2;
    for (let i = 0; i < n; i++) {
      const a = rnd(20), b = adv ? rnd(20) : a, tot = Math.max(a, b) + m;
      rolls.push(tot);
      /* Claude Duet, 2026-12-14: the Rare column of a few grounds holds Very Rare or Legendary materials; those need 22 or 25 */
      const tierDC = nm => { const t = String(((D.matBy || {})[matKey(nm)] || {}).tier || '').toLowerCase(); return t === 'legendary' ? 25 : t === 'very rare' ? 22 : 18; };
      const rareOk = pool.rare.filter(nm => tot >= tierDC(nm));
      const tier = tot >= 18 && rareOk.length ? 'rare' : tot >= 14 && pool.uncommon.length ? 'uncommon' : tot >= 10 && pool.common.length ? 'common' : '';
      if (!tier) continue;
      const nm = pickOne(tier === 'rare' ? rareOk : pool[tier]), q = tier === 'common' ? rnd(3) + (k.lv >= 10 ? 1 : 0) : 1;
      got[nm] = (got[nm] || 0) + q;
      xp += tier === 'rare' ? 9 : tier === 'uncommon' ? 7 : 5;
    }
    const up = addXP(real, xp);
    if (real !== h) await saveHero(real);
    const kp = keeper(h, alive);
    const loot = Object.keys(got).map(nm => ({ who: kp.name, item: got[nm] + ' ' + nm }));
    const how = 'Wisdom (Survival) ' + rolls.join(', ') + (adv ? ', with help' : '') + '; Scavenging ' + lv0;
    const text = loot.length
      ? h.name + ' spends an hour gathering at ' + place + ' (' + how + ') and comes back with ' + listTxt(got) + '.' + (kp !== h ? ' ' + h.name + ' hands it to ' + kp.name + '.' : '')
      : h.name + ' spends an hour gathering at ' + place + ' (' + how + '), but finds nothing worth keeping this time.';
    return { loot, text: text + (up ? ' ' + upLine(h.name, up) : ''), who: h.name, xp, rolls };
  }
  // what a place can give, for Auto and the books: { common, uncommon, rare } names
  async function groundsAt(world, mode, terrain, floor, load) { const D = await data(world, mode, load); return groundsFor(D, terrain, floor).pool; }

  /* ---------- salvage ---------- */
  const QUAL = /^(fine|masterwork|exquisite)\s+/i;
  const baseName = s => String(s || '').replace(QUAL, '').replace(/\s*\+\d+\s*$/, '').trim();
  const QUEST = /\b(quest|letter|deed|key|map|relic|heart of|divine|god|blueprint|recipe scroll|schematic|token|seal of|sigil|writ|contract)\b/i;
  const MAGIC = /\+\d|magic|enchant|flaming|frost|glowing|runed|blessed|vorpal|relic|divine|rift-forged|spirit artifact|awakened|cursed|attun/i;
  // what breaking one of an item gives back (nothing is changed): { ok, why, yields:[{qty,name}], magic, from }
  function salvagePlan(c, item, recipes, D) {
    const h = host();
    const p = h ? h.invParse(item) : { name: String(item).replace(/\s*\(.*$/, ''), q: 1 };
    if (h && h.COINRE.test(item)) return { ok: false, why: 'Coins can\'t be broken down.' };
    try { if (h) { const eq = Object.values(h.eqState(c) || {}).filter(Boolean).map(v => h.invParse(v).key); if (eq.includes(p.key) && (p.q || 1) <= eq.filter(k => k === p.key).length) return { ok: false, why: 'Take ' + p.name + ' off first.' }; } } catch (e) {}
    /* Claude Duet, 2026-12-19 (Jonathan: everything is craftable except what gods drop): a god's relic says so */
    if (/divine relic|\bgod'?s?\s+(relic|drop)|godslay|dropped by (?:a |the )?god|slain god/i.test(item)) return { ok: false, god: true, why: p.name + ' was left by a god. It can\'t be taken apart, and no recipe makes it.' };
    // Claude Duet, 2026-12-24 (polish pass; Grok's audit): a thing with its own recipe (WiFi Sigil, Contract of Compliance, Relic Runner's Boots) is gear, not a story item
    const hasRecipe = Array.isArray(recipes) && recipes.some(r => r && String(r.name || '').toLowerCase() === baseName(p.name).toLowerCase());
    if (QUEST.test(p.name) && !hasRecipe && !/^(sealed )?(blueprint|recipe scroll)/i.test(p.name) || /\bgod\b|godly|divine relic|god relic/i.test(item)) return { ok: false, why: p.name + ' can\'t be broken down: it matters to the story, or a god left it behind.' };
    if (/^(sealed )?(blueprint|recipe scroll|schematic)/i.test(p.name)) return { ok: false, why: 'Study a blueprint at the table instead of breaking it.' };
    const lv = skill(c).lv, frac = salvFrac(lv);
    const bn = nn(baseName(p.name));
    const r = (recipes || []).find(x => nn(x.name) === bn);
    let yields = [], from = '';
    if (r) {
      yields = r.mats.map(m => ({ qty: Math.floor(m.qty * frac), name: m.name })).filter(y => y.qty > 0);
      if (!yields.length) { const big = r.mats.slice().sort((a, b) => b.qty - a.qty)[0]; if (big) yields = [{ qty: 1, name: big.name }]; }
      from = 'recipe';
    } else {
      const low = String(p.name).toLowerCase();
      const row = (D && D.salvage || []).find(s => s.kws.some(k => k && low.includes(k)));
      if (row) { yields = row.yields.map(y => ({ qty: Math.max(1, Math.floor(y.qty * frac / 0.5)), name: y.name })); from = 'table'; }
    }
    if (!yields.length) return { ok: false, why: p.name + ' has nothing in it worth taking apart.' };
    /* Claude Duet, 2026-12-19 (playtest): fine work gives back a little more, but never more than the recipe used (1 jerky + 1 flare made a fine bite that broke into 2 jerky) */
    if (QUAL.test(p.name) && yields.length) { const cap = r ? ((r.mats.find(m => nn(m.name) === nn(yields[0].name)) || {}).qty || 0) : Infinity; if (yields[0].qty + 1 <= cap) yields[0] = { qty: yields[0].qty + 1, name: yields[0].name }; }
    return { ok: true, yields, magic: MAGIC.test(item), from, name: p.name, frac, recipe: r || null };
  }
  async function salvagePlanFor(c, item, g) {
    const h = host(); g = g || (h && h.G());
    let recipes = [];
    try { if (W.gocBench && W.gocBench._t) { recipes = await W.gocBench._t.allRecipes(g); if (W.gocBench._t.combosOf) recipes = recipes.concat(W.gocBench._t.combosOf(c)); } } catch (e) {}
    const D = await data(g.world, h ? h.gmode(g) : 'CORE');
    return salvagePlan(c, item, recipes, D);
  }
  // break one of an item: takes it out of the pack, adds the parts, grants Scavenging XP, posts the line
  async function salvage(c, item, g) {
    const h = host(); if (!h) return { ok: false, why: 'The game is not ready.' };
    const plan = await salvagePlanFor(c, item, g);
    if (!plan.ok) return plan;
    const L = h.gItems(c), i = L.indexOf(item);
    if (i < 0) return { ok: false, why: 'That item is no longer in the pack.' };
    const p = h.invParse(item), q = p.q || 1;
    if (q > 1) L[i] = p.name + (p.stats || p.note ? ' (' + (p.stats || p.note) + ')' : '') + (q - 1 > 1 ? ' ×' + (q - 1) : ''); else L.splice(i, 1);
    c.inv = h.invNorm(L.join('; '));
    for (const y of plan.yields) c.inv = h.invAdd(c.inv, y.qty + ' ' + y.name);
    const units = plan.yields.reduce((s, y) => s + y.qty, 0), xp = 3 + 2 * units, lv0 = skill(c).lv, up = addXP(c, xp);
    // Claude Duet, 2026-12-19: taking it apart teaches its recipe (craft.js learnFrom; magic items and hidden recipes)
    let lr = { line: '', learned: false };
    try { if (plan.recipe && W.gocBench && W.gocBench.learnFrom) lr = await W.gocBench.learnFrom(c, plan.recipe); } catch (e) {}
    await saveHero(c);
    const line = c.name + ' takes ' + (/^[aeiou]/i.test(p.name) ? 'an ' : 'a ') + p.name + ' apart at the bench (Scavenging ' + lv0 + ') and keeps ' + plan.yields.map(y => y.qty + ' ' + y.name).join(', ') + '. +' + xp + ' scavenging XP.' + (lr.learned ? '\n' + lr.line : '') + (up ? '\n' + upLine(c.name, up) : '');
    try { await h.post('sys', '🧰 Salvage', line); } catch (e) {}
    return Object.assign({ line, up, learned: lr.learned, learnLine: lr.line }, plan);
  }

  /* ---------- the hero sheet line ---------- */
  /* Claude Duet, 2026-12-22 (content batch 2, Jonathan: "Make xp bars for getting to the next tier of a skill as well and give hints
     on how to improve a skill"): the hero sheet shows a bar for Crafting and for Scavenging, what the next level brings, and a
     fold-out of the ways each one grows. */
  function skillLine(c) {
    const h = host(); const esc = h ? h.esc : (s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])));
    let cr = null, B = null; try { if (W.gocBench) { cr = W.gocBench.skill(c); B = W.gocBench; } } catch (e) {}
    const k = skill(c);
    const bar = (icon, label, lv, xp, at, max, color, next) => {
      const lo = at(lv), hi = at(Math.min(max, lv + 1)), pct = lv >= max ? 100 : Math.round(100 * (xp - lo) / Math.max(1, hi - lo));
      return '<div class="skrow" style="display:flex;justify-content:space-between;gap:8px;font-size:12.5px;margin-top:6px"><span>' + icon + ' ' + label + ' level <b>' + lv + '</b></span><span class="muted">' + (lv >= max ? 'master' : esc(String(xp - lo)) + ' / ' + (hi - lo) + ' XP') + '</span></div>' +
        '<div class="bnxp" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100" aria-label="' + label + ' experience" style="margin:3px 0 1px"><i style="width:' + pct + '%;' + (color ? 'background:' + color : '') + '"></i></div>' +
        (next ? '<div class="muted" style="font-size:11.5px">Next: ' + esc(next) + '</div>' : '');
    };
    let crNext = '';
    if (cr && B) {
      const g1 = (B.gridOf && cr.lv < 20) ? (() => { for (let l = cr.lv + 1; l <= 20; l++) if (B.gridOf(l).n > B.gridOf(cr.lv).n) return 'a ' + B.gridOf(l).cols + ' × ' + B.gridOf(l).rows + ' crafting grid at level ' + l; return ''; })() : '';
      const q1 = cr.lv < 8 ? '★★ Masterwork items at level 8' : cr.lv < 14 ? '★★★ Exquisite items at level 14' : '';
      crNext = [g1, q1].filter(Boolean).join(', ');
    }
    let nb = 0, nr = 0; for (let l = k.lv + 1; l <= MAXLV; l++) { if (!nb && bonusOf(l) > bonusOf(l - 1)) nb = l; if (!nr && extraRolls(l) > extraRolls(l - 1)) nr = l; }
    const scNext = [nb ? '+' + bonusOf(nb) + ' to scavenging checks at level ' + nb : '', nr ? 'one more roll when gathering at level ' + nr : '', k.lv < 10 ? 'an extra common material per find at level 10' : ''].filter(Boolean).join(', ');
    const tips = (cr ? ['🛠️ <b>Crafting</b> grows each time you make something at a crafting table or in the field: its DC plus 2 per hour of work. New recipes you experiment or invent give extra, and a failed try still gives 2.'] : []).concat([
      '🧺 <b>Scavenging</b> grows when you harvest a fallen monster after a fight (2 XP, plus the DC of each rare part you pull, and the DC + 5 for a trophy), when you Gather materials in the map areas (5 a common find, 7 uncommon, 9 rare), and when you take old gear apart in the Salvage tab.',
      'Every Scavenging level also makes rare monster parts 2% likelier to drop.',
      'Monster drops and gathered materials feed the crafting table, so the two grow together.',
    ]);
    return '<div class="skbars" style="margin:6px 0 0">' + (cr ? bar('🛠️', 'Crafting', cr.lv, cr.xp, B.xpAt || xpAt, MAXLV, '', crNext) : '') + bar('🧺', 'Scavenging', k.lv, k.xp, xpAt, MAXLV, 'var(--acc,#3b82f6)', scNext) +
      '<details class="skhint" style="margin-top:6px"><summary><b>💡 How to raise these</b></summary><ul>' + tips.map(t => '<li>' + t + '</li>').join('') + '</ul></details></div>';
  }

  W.gocGather = {
    harvest, gather, groundsAt, salvage, salvagePlan, salvagePlanFor, skill, addXP, skillLine, data,
    xpAt, bonusOf, extraRolls, salvFrac, baseName,
    _t: { parseDrops, parseBonus, parseGrounds, parseSalvage, parseMaterials, tableRows, fallback, rowFor, groundsFor, mkey, matKey, check, DATA }
  };
})();
