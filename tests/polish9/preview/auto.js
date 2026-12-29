/* Auto modes and Autoplay for Single Player (Claude Duet, 2026-12-13).
   Book rules: "Crafting Tables, Training and Attunement" (every player's guide) and "Running Crafting Tables" (every GM's guide).
   Jonathan asked for an Auto button with menus that farms a chosen enemy, a boss or a material, grinds experience, crafts,
   trains and attunes, plus stop rules and a summary when it stops. He then asked for Autoplay: the game plays itself on screen,
   he can take control at any moment, and when he lets it run it pauses and flags the big decisions for him.

   How it works: Auto plays exactly like a player would. It posts an action into the log, lets the DM answer, rolls the hero's
   dice when the DM asks, and reads the DM's reply. Farming modes always use the Table DM, so they cost no AI usage.
   Autoplay follows the AI DM switch for the mode, like normal play.
   Hooks in index.html (one line each): aiDM hands every reply to gocAuto.saw(o); aiLive asks gocAuto.tableOnly();
   the composer shows gocAuto.bar(g) and gocAuto.buttons(g). Everything else lives here. */
(function () {
  'use strict';
  const MODES = [
    ['enemy', '⚔️', 'Farm an enemy', 'Travel to the area where it lives and hunt it, fight after fight.'],
    ['boss', '👑', 'Farm a boss', 'Fight an area boss again and again. Each win drops a fresh hidden map, which Auto searches.'],
    ['material', '🧺', 'Farm a material', 'Beat the boss of the area that has it, search its hidden map, and keep the salvage from fights.'],
    ['xp', '⭐', 'Grind experience', 'Hunt in the area that fits your level, and move on when you outgrow it.'],
    ['craft', '🛠️', 'Craft at the table', 'Make a recipe from the Bench Recipes table until the materials run out.'],
    ['train', '🏋️', 'Train', 'A day at the training yard: 5 gp × level for 25 XP × level, up to 3 days a level.'],
    ['attune', '✨', 'Attune', 'Equip and attune to your best magic items, up to three.']
  ];
  const DM_MODES = { enemy: 1, boss: 1, material: 1, xp: 1, auto: 1 };
  /* The game's own script keeps its names inside a block, so they are not globals: index.html lends them through
     window.gocHost (getters), and bind() copies them here before anything runs. */
  let S, G, COINRE, EQATT, XPT, esc, gItems, gmode, isGod, MB, aiChars, mod, book, post, note, render, saveGame, aiDM, aiParty, doRoll, invParse, invNorm, invAdd, purseCp, purseSet, cpTxt, eqState, eqSlotsFor, eqDo, eqSave;
  function bind() {
    if (S) return true;
    const h = window.gocHost; if (!h) return false;
    try { ({ S, G, COINRE, EQATT, XPT, esc, gItems, gmode, isGod, MB, aiChars, mod, book, post, note, render, saveGame, aiDM, aiParty, doRoll, invParse, invNorm, invAdd, purseCp, purseSet, cpTxt, eqState, eqSlotsFor, eqDo, eqSave } = h); } catch (e) { S = null; return false; }
    return !!S;
  }
  const nn = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  // a material's key: "3 portions of talisman paper", "Talisman paper ×3" and "talisman papers" all become "talisman paper"
  const sing = w => /(ch|sh|x|ss|zz|ns)es$/.test(w) ? w.slice(0, -2) : /ies$/.test(w) ? w.slice(0, -3) + 'y' : /(ss|us|is|ns)$/.test(w) ? w : w.replace(/s$/, '');
  const matKey = s => nn(String(s || '').replace(/[×x]\s*\d+\s*$/i, '').replace(/^\d+\s+/, '').replace(/^portions? of /i, '')).replace(/(\w+)$/, w => sing(w));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  let R = null;          // the current run
  let LAST = null;       // the last run's summary, shown until dismissed
  let ui = null;         // the menu overlay
  const prefs = (() => { try { return JSON.parse(localStorage.getItem('goc-auto') || '{}') } catch (e) { return {} } })();
  const savePrefs = () => { try { localStorage.setItem('goc-auto', JSON.stringify(prefs)) } catch (e) {} };

  function g0() { try { return G() } catch (e) { return null } }
  function hero(g) { g = g || g0(); if (!g) return null; return g.chars.find(c => c.name === g.hero) || g.chars.find(c => c.ctrl !== 'ai') || g.chars[0]; }
  function canAuto(g) { return !!(g && g.hero && g.dm && g.dm.type === 'ai' && !(typeof isGod === 'function' && isGod(g))); }
  function started() { try { return S.log.some(e => e.k === 'dm') } catch (e) { return false } }
  function hpPct(c) { return c ? Math.round(100 * (c.hp || 0) / Math.max(1, c.maxhp || c.max || 1)) : 100; }
  function stacks(c) { try { return gItems(c).filter(t => !COINRE.test(t)).length } catch (e) { return 0 } }

  /* ---------- where are we? read from the DM's own chips ---------- */
  /* Claude Duet, 2026-12-25 (polish pass, fresh tester Runs 10-11): Dives ran out of torches and food because Autoplay never went
     to the Lobby's merchant. Torches or rations running low (fewer than one each per hero) count as low supplies. */
  function supplyLow(g) {
    try {
      const k = g.dkit || {}; if (k.dark) return 'torch'; if ((k.hungry || []).length) return 'food';
      const ch = (g.chars || []).filter(c => c && c.name && !isDead(c)); if (!ch.length) return false;
      const count = re => ch.reduce((a, c) => a + String(c.inv || '').split(';').reduce((b, it) => { const m = it.match(re); return m ? b + (+((it.match(/[×x]\s*(\d+)/) || [])[1]) || +((it.match(/^\s*(\d+)\s/) || [])[1]) || 1) : b; }, 0), 0);
      /* Claude Duet, 2026-12-27 (fresh tester 1: out of torches and food on Floor 4 with 1,100 gp): one torch a hero was not enough,
         since every watch burns one; low now means fewer torches than a floor's watches, or under two days of food each. Says which. */
      const watches = +((g.dive || {}).total) || 6;
      return count(/\btorch(es)?\b/i) < watches ? 'torch' : count(/\b(ration|rice cakes?|jerky|spirit buns?|trail food|hardtack|dumplings?)/i) < ch.length * 2 ? 'food' : '';
    } catch (e) { return false; }
  }
  function view(g) {
    const o = (g.options || []).map(String);
    const has = re => o.find(x => re.test(x));
    const inCombat = !!((g.init && g.init.length) || has(/^press the attack$/i) || has(/^fall back$/i));
    const boss = has(/^face the boss: /i);
    return {
      options: o, scene: g.scene || '', inCombat,
      area: boss ? boss.replace(/^face the boss: /i, '').trim() : null,         // the boss named on the area's chips
      town: !inCombat && !boss && !!has(/^(visit the shops|rest for the night|check the quest board|stay in |travel to |buy something else|look at the local map)/i),
      mapLeft: !!has(/^search the hidden map$/i),
      down: (g.chars || []).some(c => c && c.hp <= 0 && !isDead(c)),   // Claude Duet, 2026-12-22 (playtest round 7)
      hurt: (g.chars || []).some(c => c && c.hp > 0 && (+c.maxhp || +c.max || 0) > c.hp),   // Claude Duet, 2026-12-22 (playtest round 7)
      dive: g.dive && g.dive.total ? { left: +g.dive.left, total: +g.dive.total, floor: +g.dive.floor || 1 } : null,   // Claude Duet, 2026-12-23 (playtest round 9)
      low: supplyLow(g),   // Claude Duet, 2026-12-25 (polish pass)
      hero: hero(g)
    };
  }

  /* ---------- the decision for one turn (pure, so the harness can test it) ---------- */
  function decide(run, v) {
    const c = v.hero || {};
    const low = hpPct(c) <= run.stops.hp;
    if (c.hp <= 0) return { stop: c.name + ' is down.' };
    /* Claude Duet, 2026-12-25 (polish pass, fresh tester): after "Campaign Complete!" Autoplay pressed "Celebrate your victory"
       three times before it noticed it was looping. The end of a campaign is the end of the run. */
    if ((v.options || []).some(x => /^celebrate your victory$/i.test(x))) return { stop: 'The campaign is complete.' };
    if (v.inCombat) {
      if (run.mode === 'auto') {
        if (low && v.options.some(x => /^fall back$/i.test(x))) return { pause: c.name + ' is badly hurt in a fight. Press on or fall back?' };
      } else if (low) return { stop: c.name + ' is down to ' + c.hp + ' of ' + (c.maxhp || c.max) + ' hit points in a fight.' };
      /* Claude Duet, 2026-12-22 (playtest round 7): a Druid hero kept attacking while two companions lay dying and rolled death
         saves; "Help the wounded" was right there. With an ally down, Autoplay helps (twice in a row at most, then attacks). */
      const help = v.options.find(x => /^help the wounded$/i.test(x));
      if (help && v.down && (run.helps || 0) < 2) { run.helps = (run.helps || 0) + 1; return { act: help }; }
      run.helps = 0;
      return { act: v.options.find(x => /^press the attack$/i.test(x)) || v.options.find(x => /attack|strike|fight/i.test(x)) || 'Press the attack' };
    }
    if (run.mode === 'auto') return noLoop(run, v, autoplayPick(run, v));
    const A = run.area;
    if (!A) return { stop: 'No area on the local map fits this.' };
    const here = (v.area && nn(v.area) === nn(A.boss)) || (!!v.scene && nn(v.scene) === nn(A.name));   // after a search or a fight the chips drop the boss, so go by the scene too
    if (here) {
      if (low) {
        if (!run.restedAt) { run.restedAt = 1; return { act: 'Rest and bind wounds' }; }
        run.restedAt = 0; run.needTown = 1; return { act: 'Return to ' + (run.townName || 'town') };
      }
      run.restedAt = 0;
      if (run.mode === 'boss') return v.mapLeft ? { act: 'Search the hidden map' } : { act: 'Face the boss: ' + A.boss };
      if (run.mode === 'material' && run.gather && v.options.some(x => /^gather materials$/i.test(x))) return { act: 'Gather materials' };   // Claude Duet, 2026-12-14 (crafting everything): the ground holds it
      if (run.mode === 'material') return v.mapLeft ? { act: 'Search the hidden map' } : { act: 'Face the boss: ' + A.boss };
      const foe = run.mode === 'enemy' ? run.target : (A.enemies && A.enemies[0] && A.enemies[0].name) || 'foes';
      return { act: 'Hunt the local ' + String(foe).toLowerCase() };
    }
    if (v.town) {
      if (hpPct(c) < 100 && run.needTown !== 2) { run.needTown = 2; return { act: 'Rest for the night' }; }
      run.needTown = 0; run.lost = 0;
      return { act: 'Travel to ' + A.name };
    }
    // somewhere else: another area, the road, or an adventure scene
    run.lost = (run.lost || 0) + 1;
    if (run.lost > 4) return { stop: 'Auto could not find its way to ' + A.name + '.' };
    if (v.area) return { act: 'Travel to ' + A.name };
    return { act: run.lost > 2 ? 'Look at the local map' : 'Return to ' + (run.townName || 'town') };
  }

  /* Autoplay: pick what a sensible player would, and stop for the choices that are the player's to make. */
  const BIG = [
    [/^face the (floor )?boss\b|\bboss\b/i, 'You can take on a boss here.'], // Claude Duet, 2026-12-22: it was "A boss fight is next." while hunting was still on offer
    [/\b(spare|kill|execute|finish (?:him|her|them|it) off|betray|steal|rob|pickpocket|threaten|torture|intimidate|bribe|lie to|blackmail|sacrifice|desecrate|burn the|murder)\b/i, 'A choice that can shift your alignment.'],
    [/^roll it$|^think better of it$/i, 'A story choice.'],   // Claude Duet, 2026-12-25 (polish pass, fresh tester 4): Autoplay sent a stale "Roll it" from a theft check left on screen, and the fight vanished
    [/\b(side with|join (?:the|them)|swear|pledge|accept the|refuse the|decline|hear them out|make a deal|bargain|take the job|turn (?:them|it) in|let (?:them|it) go)\b/i, 'A story choice.'],
    [/\b(buy|sell|pay|spend|offer (?:the|a|your)|drink the|use the|break the seal|read the scroll)\b/i, 'Spending or using something of yours.'],
    [/^head out\b|^take the stair|^descend|^enter the\b|^open the\b/i, 'Heading somewhere new.']
  ];
  const SAFE = [/^press on$/i, /^search the area$/i, /^search the bodies$/i, /^look around$/i, /^continue/i, /^bind wounds$/i, /^rest/i, /^search the hidden map$/i, /^ready weapons$/i, /^press on carefully$/i];
  /* Claude Duet, 2026-12-22 (playtest round 6): after the Collapse dropped the party into a new Lobby, Autoplay picked "Look
     around the Lobby" over and over and never headed out, because a safe look-around always won over going somewhere new.
     The same choice three turns running in the same place now moves on: the way forward if there is one (or a pause, when
     the player asked Autoplay to stop before heading somewhere new), else the player picks. */
  function noLoop(run, v, d) {
    if (!d || !d.act) { run.repKey = ''; run.rep = 0; return d; }
    /* Claude Duet, 2026-12-28 (fresh tester 1: on Dive Floor 4 Autoplay swapped "Look around" and "Look around carefully" at a fortune
       chest and burned 3 watches and 3 torches before it stopped): the two count as one repeat, and in the Dive, where each look costs
       time, a second look in the same place is the limit */
    const key = nn(v.scene || '') + '|' + d.act.toLowerCase().replace(/\s+(carefully|again|more closely|closely|around again)$/, '');
    run.rep = run.repKey === key ? (run.rep || 0) + 1 : 1; run.repKey = key;
    const cap = v.dive && /^(look|search|investigate|examine|study)\b/i.test(d.act) ? 2 : 3;
    if (run.rep < cap || /^hunt the local /i.test(d.act)) return d;
    run.rep = 0; run.repKey = '';
    const o = v.options || [];
    const fwd = o.find(x => x !== d.act && /^(head out\b|take the stair|descend|press on|continue)/i.test(x));
    if (fwd && /^(head out\b|take the stair|descend)/i.test(fwd) && run.flags.travel) return { pause: 'Heading somewhere new.', opts: [fwd] };
    if (fwd) return { act: fwd };
    return { pause: 'Autoplay keeps doing the same thing here. Pick what ' + ((v.hero && v.hero.name) || 'your hero') + ' does next.', opts: o.slice() };
  }
  function autoplayPick(run, v) {
    const o = v.options;
    if (!o.length) return { act: 'Look around' };
    if (run.flags.risky && hpPct(v.hero) <= run.stops.hp) {
      const rest = o.find(x => /^(rest|bind wounds|rest and recover|rest for the night)/i.test(x));
      if (rest) return { act: rest };
    }
    /* Claude Duet, 2026-12-25 (polish pass, fresh tester 3): Autoplay walked into the Goblin Chief at 8 of 11 hit points with
       "Bind wounds" on offer. With a boss ahead and the hero under three quarters of their hit points, bind wounds or rest first
       (once in each place). */
    if (o.some(x => /^face the (floor )?boss\b/i.test(x)) && hpPct(v.hero) < 75) {
      const mend = o.find(x => /^(bind wounds|rest and recover|rest and bind wounds|short rest|rest\b)/i.test(x));
      const at = nn(v.scene || '');
      if (mend && run.mendAt !== at) { run.mendAt = at; return { act: mend }; }
    }
    const flagged = [];
    for (const x of o) for (const [re, why] of BIG) if (re.test(x) && !(/boss/.test(why) && /^visit /i.test(x))) { flagged.push([x, why]); break; }   // Claude Duet, 2026-12-25 (polish pass, fresh tester): "Visit Bay Boss Petra Lund" paused Autoplay as a boss fight
    const isFlagged = x => flagged.some(f => f[0] === x);
    const keyOn = why => (/boss/.test(why) && run.flags.boss) || (/alignment/.test(why) && run.flags.moral) || (/story/.test(why) && run.flags.story) || (/Spending/.test(why) && run.flags.spend) || (/somewhere new/.test(why) && run.flags.travel);
    const must = flagged.filter(f => keyOn(f[1]) && !(run.passed || []).includes(f[0]));
    const safe = o.find(x => !isFlagged(x) && SAFE.some(re => re.test(x)) && !(/^(bind wounds$|rest\b)/i.test(x) && v.hurt === false));   // Claude Duet, 2026-12-22 (playtest round 7): in town it rested and checked the board in turn forever instead of asking about the job
    // a fork where every way forward is a flagged choice is the player's
    if (must.length && (!safe || must.length === o.length || /\b(boss|alignment)\b/.test(must[0][1]))) return { pause: v.low && /Spending/.test(must[0][1]) && must.some(f => /\b(torch|ration|food|rice|bread)/i.test(f[0])) ? 'Torches or food are running low. Buy some here, or pick something else.' : must[0][1], opts: must.map(f => f[0]) };   // Claude Duet, 2026-12-25 (polish pass)
    /* Claude Duet, 2026-12-22 (playtest round 7): after a job was finished, Autoplay swapped "Bind wounds" (with nobody hurt) and
       "Press on" forever and never took "Return to <town>". Binding wounds is only worth it when someone is hurt, and with
       nothing left ahead (no Press on, hunt, boss or hidden map) it heads back to town. */
    const home = o.find(x => /^return to /i.test(x) && !isFlagged(x));
    if (home && !v.inCombat && !o.some(x => /^(press on|hunt the local|face the boss|search the hidden map|search the bodies)/i.test(x))) return { act: home };   // Claude Duet, 2026-12-23 (round 9): hurt too, since the town heals fully (it bound wounds and pressed on into "The job is finished" three times)
    /* Claude Duet, 2026-12-22 (playtest round 7): with "stop before heading somewhere new" off, Autoplay still never took
       "Head out: <the adventure>" in town, because the local map came first; it farmed the map areas and the story never
       started. When the player lets it travel, the adventure in town goes first. */
    /* Claude Duet, 2026-12-23 (playtest round 9): the round 8 rule took the stairwell the moment it opened, and it opens when half
       the floor's watches are gone, so Autoplay walked past every floor boss from Floor 2 on. With the boss still ahead it now
       presses on until one watch is left. A stairwell open with more than half the watches left means the boss is already down. */
    const stairsNow = x => !/^take the stairwell/i.test(x) || !v.dive || v.dive.left <= 1 || v.dive.left > v.dive.total / 2 || !o.some(y => /^press on\b/i.test(y));
    const goOn = !run.flags.travel && o.find(x => /^(head out\b|take the stairwell)/i.test(x) && stairsNow(x) && !(run.passed || []).includes(x)); // Claude Duet, 2026-12-23 (playtest round 8): in the Dive it pressed on past an open stairwell until the floor timer ran out and the torches burned down; it takes the stairs once they open
    const shop = v.dive && v.low && !v.inCombat && o.find(x => /^visit (?!the healer)/i.test(x) && !/healer|wardrobe/i.test(x));
    if (shop && run.shopFloor !== v.dive.floor) { run.shopFloor = v.dive.floor; return { act: shop }; }
    /* Claude Duet, 2026-12-27 (fresh tester 1): Autoplay visited the merchant and walked out, because a shop only offers its first two
       wares as chips. With supplies low it now asks for torches or food by name and takes "Buy it" (or asks first when the player set
       Autoplay to ask before spending). Four tries a floor at most. */
    if (run.buyFloor !== (v.dive && v.dive.floor)) { run.buyFloor = v.dive && v.dive.floor; run.buyTries = 0; run.buyAsk = null; }
    const buyIt = o.find(x => /^buy it$/i.test(x));
    if (v.dive && v.low && !v.inCombat && buyIt && run.buyAsk) { run.buyAsk = null; if (run.flags.spend) return { pause: 'Torches or food are running low. Buy them here?', opts: [buyIt] }; return { act: buyIt }; }
    const inShop = o.some(x => /^(see more wares|buy something else)$/i.test(x) || /^buy (?!it$)/i.test(x));
    if (v.dive && v.low && !v.inCombat && inShop && (run.buyTries || 0) < 4) { run.buyTries = (run.buyTries || 0) + 1; const want = v.low === 'food' ? 'Buy rations' : 'Buy torches'; run.buyAsk = want; return { act: want }; }   // Claude Duet, 2026-12-25 (polish pass): restock at the Lobby's merchant once a floor
    if (goOn && !must.length) return { act: goOn };
    if (safe) return { act: safe };
    const free = o.find(x => !isFlagged(x));
    /* Claude Duet, 2026-12-22 (playtest round 6): after the player passed on a boss, Autoplay hunted the same ash crows again and
       again (7 fights in a row) because the hunt was the only choice left that wasn't flagged. Three hunts of the same foe in a row
       is enough: ask the player where to go next. */
    if (free && /^hunt the local /i.test(free)) {
      run.hunts = run.lastHunt === free ? (run.hunts || 0) + 1 : 1; run.lastHunt = free;
      if (run.hunts > 3) { run.hunts = 0; return { pause: 'You have hunted here three times in a row. Hunt again, take on the boss, or go somewhere else?', opts: o.slice() }; }
    } else if (free) { run.hunts = 0; run.lastHunt = ''; }
    if (!free && flagged.length) return { pause: flagged[0][1], opts: flagged.map(f => f[0]) };   // only choices the player passed over are left: ask again
    /* Claude Duet, 2026-12-22 (polish): in a Dive Lobby the only unflagged chip is "Look around the Lobby", so Autoplay
       looked around forever. After the same free pick twice in a row, take a flagged way forward the player lets it take
       (its switch is off, like "Head out" with Heading somewhere new off) instead. */
    const pick = free || o[0];
    run.same = run.lastPick === pick ? (run.same || 0) + 1 : 0; run.lastPick = pick;
    if (run.same >= 2) { const go = flagged.find(f => !keyOn(f[1]) && /somewhere new/.test(f[1])) || flagged.find(f => !keyOn(f[1])); if (go) { run.same = 0; run.lastPick = go[0]; return { act: go[0] }; } }
    return { act: pick };
  }

  /* ---------- the run ---------- */
  function newRun(cfg) {
    const g = g0(), c = hero(g);
    return {
      mode: cfg.mode, target: cfg.target || '', count: Math.max(0, +cfg.count || 0),
      stops: { hp: Math.max(5, Math.min(90, +cfg.hp || 30)), bag: Math.max(5, +cfg.bag || 40), rare: cfg.rare !== false },
      flags: Object.assign({ boss: true, moral: true, story: true, spend: true, travel: false, risky: true }, cfg.flags || {}),
      area: null, townName: '', on: true, paused: null, n: 0, turns: 0, wins: 0, xp: 0, loot: [], crafted: 0, failed: 0,
      start: Date.now(), startXp: c ? +c.xp || 0 : 0, startCp: c ? purseCp(c.inv) : 0, startLv: c ? c.level : 1, heroName: c ? c.name : '', why: '', inFight: null
    };
  }
  // Claude Duet, 2026-12-13: is the party in the safe settlement? Town-only chips, or the scene is the town's name.
  async function atTown(g) {
    const o = (g.options || []).map(String);
    let town = '';
    try { if (window.gocTown && gocTown.localMap) { const map = await gocTown.localMap(g.world, gmode(g), { level: hero(g).level, size: g.chars.length }); town = (map.town && map.town.name) || ''; } } catch (e) {}
    if (view(g).inCombat) return { ok: false, town };
    if (o.some(x => /^(visit the shops|rest for the night|check the quest board|buy something else|stay in )/i.test(x))) return { ok: true, town };
    return { ok: !!town && nn(g.scene || '').includes(nn(town)), town };
  }
  async function pickArea(run) {
    const g = g0(), c = hero(g);
    if (!window.gocTown || !gocTown.localMap) return null;
    const map = await gocTown.localMap(g.world, gmode(g), { level: c.level, size: g.chars.length });
    run.townName = (map.town && map.town.name) || '';
    const A = map.areas || [];
    const fit = a => c.level >= a.band[0] && c.level <= a.band[1];
    const by = list => list.slice().sort((x, y) => (fit(y) - fit(x)) || (x.band[0] - y.band[0]))[0] || null;
    if (run.mode === 'enemy') return by(A.filter(a => (a.enemies || []).some(e => nn(e.name) === nn(run.target))));
    if (run.mode === 'boss') return by(A.filter(a => nn(a.boss) === nn(run.target)));
    if (run.mode === 'material') {
      const scored = [];
      for (const a of A) {
        const d = await gocTown.bossMapDrop(g.world, gmode(g), a.id).catch(() => null);
        const n = d ? d.spots.reduce((s, sp) => s + sp.items.filter(i => matKey(i.name) === matKey(run.target)).reduce((t, i) => t + i.qty, 0), 0) : 0;
        if (n) scored.push([a, n]);
      }
      scored.sort((x, y) => (fit(y[0]) - fit(x[0])) || (y[1] - x[1]));
      run.gather = false;
      if (scored.length) return scored[0][0];
      /* Claude Duet, 2026-12-14 (crafting everything): no hidden map has it, so look for ground where Gather materials finds it */
      if (window.gocGather && gocGather.groundsAt) {
        const ground = [];
        for (const a of A) {
          const pool = await gocGather.groundsAt(g.world, gmode(g), (a.terrain || '') + ' ' + a.name, 0).catch(() => null);
          if (pool && [].concat(pool.common, pool.uncommon, pool.rare).some(n => matKey(n) === matKey(run.target))) ground.push(a);
        }
        ground.sort((x, y) => (fit(y) - fit(x)) || (x.band[0] - y.band[0]));
        if (ground.length) { run.gather = true; return ground[0]; }
      }
      return null;
    }
    if (run.mode === 'xp') {
      if (run.target) return A.find(a => a.id === run.target || nn(a.name) === nn(run.target)) || null;
      const ok = A.filter(fit);
      return ok.length ? ok[ok.length - 1] : A.filter(a => a.band[0] <= c.level).pop() || A[0] || null;
    }
    return null;
  }
  async function targets(mode) {
    const g = g0(), c = hero(g);
    if (!g) return [];
    if (mode === 'craft') return (await recipes(g)).map(r => ({ v: r.name, t: r.name + ' · ' + r.mats.map(m => m.qty + ' ' + m.name).join(', ') + ' · DC ' + r.dc + ' · have ' + makeable(c, r) }));
    if (mode === 'train' || mode === 'attune') return [];
    if (!window.gocTown) return [];
    const map = await gocTown.localMap(g.world, gmode(g), { level: c.level, size: g.chars.length });
    const lv = a => ' (' + a.name + ', levels ' + a.band[0] + '-' + a.band[1] + ')';
    if (mode === 'enemy') { const seen = {}; const out = []; for (const a of map.areas) for (const e of a.enemies || []) if (!seen[nn(e.name)]) { seen[nn(e.name)] = 1; out.push({ v: e.name, t: e.name + lv(a) }); } return out; }
    if (mode === 'boss') return map.areas.filter(a => a.boss).map(a => ({ v: a.boss, t: a.boss + lv(a) }));
    if (mode === 'material') {
      const seen = {}, out = [];
      // easiest ground first, so the first pick is one a low-level hero can actually farm
      const areas = map.areas.slice().sort((x, y) => x.band[0] - y.band[0]);
      for (const a of areas) { const d = await gocTown.bossMapDrop(g.world, gmode(g), a.id).catch(() => null); if (!d) continue; for (const s of d.spots) for (const i of s.items) if (i.kind === 'good' && !seen[matKey(i.name)]) { seen[matKey(i.name)] = 1; out.push({ v: i.name, t: i.name + ' (' + a.name + ', levels ' + a.band[0] + '-' + a.band[1] + ', ' + i.each + ' gp)' }); } }
      // Claude Duet, 2026-12-14 (crafting everything): materials the ground gives up (Gather materials), after the hidden-map ones
      if (window.gocGather && gocGather.groundsAt) for (const a of areas) { const pool = await gocGather.groundsAt(g.world, gmode(g), (a.terrain || '') + ' ' + a.name, 0).catch(() => null); if (!pool) continue; for (const n of [].concat(pool.common, pool.uncommon, pool.rare)) if (!seen[matKey(n)]) { seen[matKey(n)] = 1; out.push({ v: n, t: n + ' (gather at ' + a.name + ', levels ' + a.band[0] + '-' + a.band[1] + ')' }); } }
      return out;
    }
    if (mode === 'xp') return [{ v: '', t: 'Best fit for my level (moves up as I level)' }].concat(map.areas.map(a => ({ v: a.id, t: a.name + ' · levels ' + a.band[0] + '-' + a.band[1] })));
    return [];
  }

  function saw(o) {
    if (!R || !R.on || !o) return;
    try {
      const g = g0(), c = hero(g);
      if (Array.isArray(o.combatants) && o.combatants.length) R.inFight = { names: o.combatants.map(x => String(x.name || '')), boss: /: the boss$/i.test(o.scene || '') };
      for (const ch of o.changes || []) if (c && ch.who === c.name && typeof ch.xp === 'number') R.xp += ch.xp;
      for (const L of o.loot || []) {
        const it = String(L.item || '');
        R.loot.push(it);
        if (R.mode === 'material' && matKey(it) === matKey(R.target)) R.n += (+((it.match(/^(\d+)\s/) || [])[1]) || 1);
        if (R.stops.rare && isRare(it)) R.rareHit = it;
      }
      // a lost fight: the Table DM wakes the party in town at full health, so hit points alone don't show it
      if (/\bevery hero is down\b|\bthe party falls\b|\byou are defeated\b/i.test(o.narration || '')) R.beaten = (R.inFight && R.inFight.names[0]) || 'the enemy';
      if (o.endCombat && R.inFight) {
        const won = !(c && c.hp <= 0) && !/\b(fled|retreat|fall back)\b/i.test(o.summary || '');
        if (won) {
          R.wins++;
          if (R.mode === 'enemy' && R.inFight.names.some(nm => nn(nm).includes(nn(R.target)))) R.n++;
          if (R.mode === 'boss' && (R.inFight.boss || R.inFight.names.some(nm => nn(nm).includes(nn(R.target))))) R.n++;
          if (R.mode === 'xp') R.n++;
        }
        R.inFight = null;
      }
    } catch (e) {}
  }
  function isRare(it) { return /\b(rare|very rare|legendary|artifact|requires attunement)\b/i.test(it) || /\+[1-3]\b/.test(it) || /\b(ring|wand|staff|amulet|cloak|boots) of\b/i.test(it); }

  function goalMet() { return R.count > 0 && R.n >= R.count; }
  const isDead = c => (c.conds || []).some(k => /^dead$/i.test(k)) || /\bdead\b/i.test(String(c.cond || '')); // Claude Duet, 2026-12-14
  const levelReady = c => !!c && c.hp > 0 && +c.level < 20 && XPT && (+c.xp || 0) >= XPT[+c.level || 1];
  function stopCheck(g) {
    const c = hero(g);
    if (!c) return 'No hero to play.';
    if (c.hp <= 0) return c.name + (isDead(c) ? ' has died.' : ' is down.');
    if (R.beaten) return c.name + ' was beaten by ' + String(R.beaten).replace(/\s+\d+$/, '') + '. Auto stopped so you can rest, level up or gear up first.';
    if (stacks(c) >= R.stops.bag) return c.name + "'s pack is full (" + stacks(c) + ' kinds of items).';
    if (R.rareHit) return 'Something rare dropped: ' + R.rareHit + '.';
    if (goalMet()) return 'Goal reached: ' + R.n + ' of ' + R.count + '.';
    return '';
  }

  async function dmTurn() { S.chain = 0; await aiDM(); }
  async function autoPicks(sub) {
    if (sub === 1) { const b = document.querySelector('#modal [data-subpick]'); if (b) b.click(); return; }
    for (let i = 0; i < 40; i++) {
      const done = document.querySelector('#modal #lvDone');
      if (!done) return;
      if (!done.disabled) { done.click(); return; }
      const btns = [...document.querySelectorAll('#modal [data-lvch]')], seen = new Set(), pick = [];
      for (const b of btns) { const id = b.getAttribute('data-lvch'); if (seen.has(id)) continue; const grp = btns.filter(x => x.getAttribute('data-lvch') === id); if (!grp.some(x => x.getAttribute('aria-pressed') === 'true')) pick.push(grp[0]); seen.add(id); }
      const next = pick[0] || btns.find(x => x.getAttribute('aria-pressed') !== 'true');
      if (!next) return;
      next.click(); await wait(120);
    }
  }
  async function act(text) {
    const g = g0(), c = hero(g);
    R.turns++;
    S.who = c.name;
    await post('act', c.name, text);
    if (!R || !R.on) return;
    if (aiChars().length) await aiParty();
    if (!R || !R.on) return;
    await dmTurn();
  }
  async function loop() {
    const me = R;
    while (R === me && me.on) {
      const g = g0();
      if (!g || !canAuto(g)) return stop('The game closed.');
      if (S.busy) { await wait(300); continue; }
      if (me.paused && me.paused.sub === 1 && hero(g) && hero(g).sub) { me.paused = null; render(); }
      if (me.paused && me.paused.sub === 2 && !document.querySelector('#modal [data-lvch]')) { me.paused = null; render(); }   // Claude Duet, 2026-12-17: the level-up picks were made (or put off with Later)   // Claude Duet, 2026-12-14: the subclass was picked
      if (me.paused) { await wait(400); if (me.paused && me.userMoved && !S.busy) { me.paused = null; me.userMoved = false; render(); } continue; }
      const v = view(g);
      /* Claude Duet, 2026-12-16 (Jonathan: "It should pause and give you the option to start a new hero or the option to take over a companion until you reach a point they can revive you"): a knocked-out hero pauses Autoplay on that choice (the box under the story, in index.html). Playing on as a companion, Autoplay heads back to town and prays at the shrine there (free), then hands the hero back. A revive item is the player's to use. */
      /* Claude Duet, 2026-12-24 (playtest round 9): a fight was won with the hero knocked out and two companions still standing, and
         Autoplay stopped at once ("take over a companion or start a new hero"). Out of a fight, the companions first try to get the
         hero back up with Bind wounds (twice at most), and Autoplay stops only if that doesn't work. */
      if (hero(g) && hero(g).hp <= 0 && me.mode === 'auto' && !v.inCombat && !isDead(hero(g)) && (me.upTries || 0) < 2 && g.chars.some(c => c !== hero(g) && c.hp > 0)) {
        const up = v.options.find(x => /^(bind wounds|help the wounded)$/i.test(x)) || 'Bind wounds';
        me.upTries = (me.upTries || 0) + 1; S.who = hero(g).name; await post('act', hero(g).name, up); await dmTurn(); await wait(900); continue;
      }
      if (hero(g) && hero(g).hp > 0) me.upTries = 0;
      if (hero(g) && hero(g).hp <= 0) { const h = hero(g); if (me.mode === 'auto') S.koBox = h.name; return stop(h.name + (isDead(h) ? ' has died.' : ' is knocked out.') + (me.mode === 'auto' ? ' Autoplay is paused: take over a companion or start a new hero.' : '')); }
      const RV = window.gocHost || {}, isDownC = RV.isDownC, heroBack = RV.heroBack, shrineHere = RV.shrineHere, reviveAct = RV.reviveAct;   // the revive helpers live in index.html
      if (!v.inCombat && g.waitHero && typeof isDownC === 'function') {
        const w = g.chars.find(c => c.name === g.waitHero);
        if (w && !isDownC(w) && typeof heroBack === 'function') { const was = heroBack(g); if (was) { await saveGame({ chars: g.chars, hero: g.hero, waitHero: null }); await post('sys', '', was + ' is back on their feet, and you play as ' + was + ' again.'); render(); continue; } }
        if (w && isDownC(w)) {
          if (typeof shrineHere === 'function' && shrineHere(g)) { await reviveAct(g, 'shrine'); me.backTries = 0; render(); await wait(600); continue; }
          if (me.mode === 'auto' && !v.town && (me.backTries || 0) < 4) { me.backTries = (me.backTries || 0) + 1; if (!me.townName) { try { me.townName = (await atTown(g)).town || ''; } catch (e) {} } await act('Return to ' + (me.townName || 'town')); await wait(1200); continue; }
        }
      }
      if (!v.inCombat) { const why = stopCheck(g); if (why) return stop(why); }
      const pend = (g.pending || []).filter(p => g.chars.some(c => c.name === p.who && c.ctrl !== 'ai'));
      /* Claude Duet, 2026-12-23 (playtest round 9): the round 7 rule (help a downed ally first) never ran, because every fight round
         opens with the hero's attack roll and Autoplay rolled it before looking at the chips. Two companions died rolling death saves
         beside a hero who swung at a Glitchfiend six times. With an ally down, Autoplay now takes "Help the wounded" in place of the
         attack roll (twice in a row at most, then it attacks). */
      if (!v.inCombat || !v.down) me.helps = 0;
      const helpC = me.mode === 'auto' && v.inCombat && v.down && (me.helps || 0) < 2 && v.options.find(x => /^help the wounded$/i.test(x));
      if (pend.length && helpC && pend.every(p => /attack/i.test(String(p.roll || '')))) {
        me.helps = (me.helps || 0) + 1;
        await saveGame({ pending: (g.pending || []).filter(p => !pend.includes(p)) });
        await act(helpC); await wait(900); continue;
      }
      // Claude Duet, 2026-12-27 (fresh tester 1: a companion lay dying for three rounds and nobody helped): after two helps in a row Autoplay attacks once, then may help again, instead of never helping again while someone is still down
      if (me.mode === 'auto' && v.inCombat && v.down && (me.helps || 0) >= 2) me.helps = 0;
      if (pend.length) { for (const p of pend) { if (!me.on) return; await doRoll(p, p.adv); } if (!me.on) return; await dmTurn(); await wait(me.mode === 'auto' ? 900 : 350); continue; }
      /* Claude Duet, 2026-12-14 (merged-main playtest): Auto and Autoplay never pressed Level up, so a hero ran whole sessions
         at level 1 with enough XP for level 3. Out of a fight, a hero with the XP now levels up the way the Me tab's button does.
         At a subclass level the game asks which path; Autoplay waits for the player there. */
      if (!v.inCombat && levelReady(hero(g))) {
        const c = hero(g), was = c.level, b = document.createElement('button');
        b.id = 'lvlC'; b.dataset.id = c.id; b.style.display = 'none'; document.body.appendChild(b); b.click(); b.remove();
        for (let i = 0; i < 15 && !document.querySelector('#modal [data-subpick], #modal [data-lvch]'); i++) await wait(100);   // the path prompt opens after the level-up is saved
        if (hero(g0()).level > was) continue;
      }
      if (!v.inCombat && document.querySelector('#modal [data-subpick]') && hero(g) && !hero(g).sub) {   // the subclass prompt is open: that pick is the player's
        if (me.mode !== 'auto') return stop(hero(g).name + ' reached level ' + hero(g).level + ' and picks a subclass path first.');
        me.paused = { why: hero(g).name + ' reached level ' + hero(g).level + ' and picks a subclass path.', opts: [], at: Date.now(), sub: 1 }; render(); continue;
      }
      if (!v.inCombat && document.querySelector('#modal [data-lvch]')) {   // Claude Duet, 2026-12-17: the level-up picks box is open: those picks are the player's too
        if (me.mode !== 'auto') return stop(hero(g).name + ' reached level ' + hero(g).level + ' and makes level-up choices first.');
        me.paused = { why: hero(g).name + ' reached level ' + hero(g).level + ' and has level-up choices to make.', opts: [], at: Date.now(), sub: 2 }; render(); continue;
      }
      if (me.mode === 'xp' && me.area && hero(g).level > me.area.band[1] && !me.target) { const a = await pickArea(me); if (a) me.area = a; }
      const d = decide(me, v);
      if (d.stop) return stop(d.stop);
      if (d.pause) { me.paused = { why: d.pause, opts: d.opts || [], at: Date.now() }; render(); try { if (navigator.vibrate) navigator.vibrate(120) } catch (e) {} continue; }
      if (v.inCombat && window.gocRows) { try { await window.gocRows.autoTurn(g); } catch (e) {} } // Claude Duet, 2026-12-21 (fight rows): pull a badly hurt hero back when a foe means to hit them
      await act(d.act);
      if (me.turns > 400) return stop('Auto ran 400 turns; take a look.');
      await wait(me.mode === 'auto' ? 1200 : 450);
    }
  }

  async function start(cfg) {
    const g = g0();
    if (!canAuto(g)) { note('Auto works in Single Player games.'); return; }
    if (/^(enemy|boss|material|craft)$/.test(cfg.mode) && !cfg.target) { const t = (await targets(cfg.mode).catch(() => []))[0]; cfg = Object.assign({}, cfg, { target: t ? t.v : '' }); }   // no pick yet: take the first one the menu offers
    if (R && R.on) stop('Started something else.', true);
    /* Claude Duet, 2026-12-14 (merged-main playtest): Auto started "Grind experience" for a hero who had died, then stopped at
       once with "is down". It now refuses up front, and a dead hero is called dead, not down. */
    { const h0 = hero(g); if (h0 && h0.hp <= 0) { S.koBox = h0.name; S.koSkip = ''; note(h0.name + (isDead(h0) ? ' has died.' : ' is knocked out.') + ' Take over a companion or start a new hero first.'); render(); return; } }   // Claude Duet, 2026-12-16: the choice box opens
    R = newRun(cfg); LAST = null; R.gid = (g || {}).id || '';
    if (DM_MODES[R.mode] && !started()) { R = null; note('Start the adventure first, then turn on Auto.'); return; }
    /* Claude Duet, 2026-12-13 (merged-main playtest): Auto opened mid-fight posted "Auto: Attune" and then stopped with
       "Not in the middle of a fight."; and below Floor 1 of a Dive the farming modes walked to a Floor 1 map area that isn't there. */
    if (!/^(enemy|boss|material|xp|auto)$/.test(R.mode) && view(g).inCombat) { R = null; note('Finish the fight first, then start Auto.'); return; }
    if (/^(enemy|boss|material|xp)$/.test(R.mode) && gmode(g) === 'DIVE' && g.dive && +g.dive.floor > 1) { R = null; note('The local map only covers Floor 1 of the Dive. Below it, use ▶️ Autoplay to play the floor.'); return; }
    /* Claude Duet, 2026-12-13 (merged-main playtest): Auto Train ran out at The Signal Cut right after a farm run ("trains for a
       day ... and rests that night" in the field). The book puts the training yard and the crafting table in a safe settlement. */
    if (R.mode === 'craft' || R.mode === 'train') {
      const tw = await atTown(g);
      if (!tw.ok) { const m = R.mode; R = null; note((m === 'train' ? 'The training yard' : 'The crafting table') + ' is in ' + (tw.town || 'town') + '. Head back there first, then start Auto.'); return; }
    }
    if (R.mode === 'craft') return localRun(craftOnce, 'crafting');
    if (R.mode === 'train') return localRun(trainOnce, 'training');
    if (R.mode === 'attune') return localRun(attuneAll, 'attuning');
    if (R.mode !== 'auto') {
      R.area = await pickArea(R).catch(() => null);
      if (!R.area) { const m = R.mode; R = null; note(m === 'material' ? 'No hidden map on this local map holds that material.' : 'Nothing on the local map fits that.'); return; }
    }
    await post('sys', '🤖 Auto', (R.mode === 'auto' ? 'Autoplay is on. It stops for big decisions, and you can take control any time.' : 'Auto: ' + label(R) + '.'));
    render();
    loop().catch(e => stop('Auto hit a problem: ' + (e && e.message || e)));
  }
  function label(run) {
    const m = (MODES.find(x => x[0] === run.mode) || [0, '', 'Autoplay'])[2];
    const t = run.mode === 'xp' ? (run.area ? ' at ' + run.area.name : '') : run.target ? ': ' + run.target : '';
    const where = run.area && run.mode !== 'xp' ? ' at ' + run.area.name : '';
    // Claude Duet, 2026-12-13 (merged-main playtest): "Attune, 2 wins" and "Craft …, 2 made" read wrong; say the goal in that mode's own unit
    return m + t + where + (run.count ? ', goal ' + run.count + ' ' + ({ material: 'pieces', craft: 'made', train: 'days', attune: 'items' }[run.mode] || (run.count === 1 ? 'win' : 'wins')) : '');
  }
  async function stop(why, quiet) {
    const run = R; if (!run) return;
    run.on = false; R = null;
    /* Claude Duet, 2026-12-25 (polish pass, fresh tester 3): after the player took over a companion, the summary set the companion's
       purse against the first hero's ("+263 gp" for a stretch that found 40). Count against the hero the run started with. */
    const g1 = g0(), c = (g1 && (g1.chars || []).find(x => x && x.name === run.heroName)) || hero(g1);
    const gotXp = c ? (+c.xp || 0) - run.startXp : run.xp;
    const gotCp = c ? purseCp(c.inv) - run.startCp : 0;
    const loot = group(run.loot.filter(x => !COINRE.test(x)));
    const mins = Math.max(1, Math.round((Date.now() - run.start) / 60000));
    const parts = [
      run.mode === 'auto' ? 'Autoplay' : label(run),
      run.turns ? run.turns + (run.turns === 1 ? ' turn' : ' turns') : '', run.wins ? run.wins + (run.wins === 1 ? ' fight won' : ' fights won') : '',
      run.crafted ? run.crafted + ' crafted' + (run.failed ? ', ' + run.failed + ' tries failed' : '') : '',
      gotXp > 0 ? '+' + gotXp + ' XP' : '', gotCp ? (gotCp > 0 ? '+' : '') + cpTxt(Math.abs(gotCp)).replace(/^/, gotCp < 0 ? '−' : '') : '',
      c && c.level > run.startLv ? 'level ' + run.startLv + ' → ' + c.level : '',
      run.count ? run.n + ' of ' + run.count + ' done' : '', mins + ' min'
    ].filter(Boolean);
    LAST = { why, line: parts.join(' · '), loot, hp: c ? c.hp + '/' + c.maxhp : '', gid: run.gid || (g0() || {}).id || '' };
    if (!quiet) { try { await post('sys', '🤖 Auto stopped', why + '\n' + LAST.line + (loot.length ? '\nLoot: ' + loot.join(', ') : '')) } catch (e) {} }
    render();
  }
  function group(list) { const by = {}; for (const x of list) { const k = matKey(x); const q = +((String(x).match(/^(\d+)\s/) || [])[1]) || +((String(x).match(/[×x]\s*(\d+)\s*$/) || [])[1]) || 1; by[k] = by[k] || { n: x.replace(/^\d+\s+/, '').replace(/\s*[×x]\s*\d+\s*$/, ''), q: 0 }; by[k].q += q; } return Object.values(by).map(o => (o.q > 1 ? o.q + ' × ' : '') + o.n); }

  /* ---------- crafting, training and attunement (no DM needed) ---------- */
  async function recipes(g) {
    // Claude Duet, 2026-12-14 (crafting table): app/craft.js knows the hero's crafting skill, grid and found recipes
    if (window.gocBench && window.gocBench.recipesFor) { try { return await window.gocBench.recipesFor(g, hero(g)); } catch (e) {} }
    const out = [];
    try {
      // MB() gives a list of books (['TP', 'GD'] in a Dive); asking book() for the whole list fetched "TP,GD.json" and found nothing
      const bk = [].concat(MB(g, 'pg'))[0];
      const b = await book(bk);
      const sec = b.find(s => /### Bench Recipes/.test(s.x || '')) || b.find(s => /^Crafting Tables/.test(s.s));
      const x = (sec && sec.x) || '';
      const at = x.indexOf('### Bench Recipes');
      for (const line of x.slice(at < 0 ? 0 : at).split('\n')) {
        const m = line.match(/^\| (.+?) \| (.+?) \| (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) \| (\d+) \| (\d+) \| (.+?)\s*$/);
        if (!m) continue;
        const pm = m[1].match(/^(.*?)\s*\((.*)\)\s*$/);
        out.push({
          name: (pm ? pm[1] : m[1]).trim(), full: m[1].trim(), note: pm ? pm[2] : '', ability: m[3], dc: +m[4], hours: +m[5], value: m[6],
          mats: m[2].split(';').map(s => s.trim().match(/^(\d+)\s+(.+)$/)).filter(Boolean).map(mm => ({ qty: +mm[1], name: mm[2].trim(), key: matKey(mm[2]) }))
        });
      }
    } catch (e) {}
    return out;
  }
  function counts(c) { const by = {}; for (const t of gItems(c)) { if (COINRE.test(t)) continue; const p = invParse(t); const k = matKey(p.name); by[k] = (by[k] || 0) + (p.q || 1); } return by; }
  function makeable(c, r) { const have = counts(c); return Math.min(...r.mats.map(m => Math.floor((have[m.key] || 0) / m.qty))); }
  function takeMats(c, r) {
    let L = gItems(c);
    for (const m of r.mats) {
      let need = m.qty;
      L = L.map(t => {
        if (!need || COINRE.test(t)) return t;
        const p = invParse(t); if (matKey(p.name) !== m.key) return t;
        const q = p.q || 1, use = Math.min(q, need); need -= use;
        if (q - use <= 0) return null;
        const base = p.name.replace(/^portions? of /i, '');
        return base + (p.stats || p.note ? ' (' + (p.stats || p.note) + ')' : '') + (q - use > 1 ? ' ×' + (q - use) : '');
      }).filter(Boolean);
    }
    c.inv = invNorm(L.join('; '));
  }
  const abil = { Strength: 'str', Dexterity: 'dex', Constitution: 'con', Intelligence: 'int', Wisdom: 'wis', Charisma: 'cha' };
  const profOf = lv => 2 + Math.floor((Math.max(1, lv) - 1) / 4);
  async function craftOnce(run) {
    const g = g0(), c = hero(g);
    if (window.gocBench && window.gocBench.autoOnce) return window.gocBench.autoOnce(run, c, g);   // Claude Duet, 2026-12-14: skill, grid and Artificer rules
    const list = await recipes(g);
    let r = list.find(x => nn(x.name) === nn(run.target));
    if (!run.target) r = list.filter(x => makeable(c, x) > 0).sort((x, y) => parseInt(y.value) - parseInt(x.value))[0];
    if (!r) return run.target ? 'That recipe is not in this book.' : 'You have the materials for nothing on the Bench Recipes table.';
    if (makeable(c, r) <= 0) return 'Out of materials for ' + r.name + ' (needs ' + r.mats.map(m => m.qty + ' ' + m.name).join(', ') + ').';
    const bonus = mod((c.stats || {})[abil[r.ability]] || 10) + profOf(c.level);
    const d20 = d(20), tot = d20 + bonus;
    if (tot >= r.dc) {
      takeMats(c, r); c.inv = invAdd(c.inv, r.full); run.crafted++; run.n++; run.loot.push(r.name);
      await eqSave(c);
      await post('sys', '🛠️ Crafting', c.name + ' makes ' + r.name + ' at the crafting table (' + r.ability + ' ' + tot + ' vs DC ' + r.dc + ', ' + r.hours + ' h).');
    } else {
      run.failed++;
      await post('sys', '🛠️ Crafting', c.name + ' works on ' + r.name + ' for ' + r.hours + ' h, but it does not come together (' + r.ability + ' ' + tot + ' vs DC ' + r.dc + '). The materials are kept.');
    }
    if (stacks(c) >= run.stops.bag) return c.name + "'s pack is full.";
    return '';
  }
  async function trainOnce(run) {
    const g = g0(), c = hero(g);
    if (c.level >= 20) return c.name + ' is already level 20.';
    const tr = c.train && c.train.lv === c.level ? c.train : { lv: c.level, days: 0 };
    if (tr.days >= 3) return c.name + ' has trained 3 days at level ' + c.level + ', the most the yard can teach. Real fights teach the rest.';
    const cost = 5 * c.level * 100, have = purseCp(c.inv);
    if (have < cost) return c.name + ' needs ' + cpTxt(cost) + ' for a day of training and has ' + cpTxt(have) + '.';
    c.inv = purseSet(c.inv, have - cost);
    tr.days++; c.train = tr;
    const xp = 25 * c.level, before = +c.xp || 0;
    c.xp = before + xp; c.hp = c.maxhp; run.n++; run.xp += xp;
    await eqSave(c);
    const up = c.level < 20 && c.xp >= XPT[c.level] && before < XPT[c.level];
    await post('sys', '🏋️ Training', c.name + ' trains for a day (' + cpTxt(cost) + ') and rests that night: +' + xp + ' XP, day ' + tr.days + ' of 3 at level ' + c.level + '.' + (up ? ' Ready to level up! Me → XP & level.' : ''));
    return '';
  }
  async function attuneAll(run) {
    const g = g0(), c = hero(g);
    const st = eqState(c);
    const on = Object.values(st).filter(x => x && EQATT.test(x));
    const score = t => (+((t.match(/\+([1-3])\b/) || [])[1]) || 0) * 10 + (/\bAC\b|armor|shield|protection|cloak|ring/i.test(t) ? 3 : 0) + (/save|resist/i.test(t) ? 2 : 0);
    const want = gItems(c).filter(t => EQATT.test(t) && eqSlotsFor(t).length && !on.includes(t)).sort((x, y) => score(y) - score(x));
    if (!want.length) return on.length ? c.name + ' is attuned to ' + on.length + ' of 3 items and has nothing else to attune.' : c.name + ' has no magic items that need attunement.';
    if (on.length >= 3) return c.name + ' is attuned to 3 items, the most anyone can hold.';
    const t = want[0];
    const slot = eqSlotsFor(t).find(s => !st[s]) || eqSlotsFor(t)[0];
    const ok = await eqDo(c, slot, t);
    if (!ok) return 'Could not attune to ' + invParse(t).name + '.';
    run.n++; run.loot.push(invParse(t).name);
    await post('sys', '✨ Attunement', c.name + ' spends a short rest (1 hour) attuning to ' + invParse(t).name + '.');
    return '';
  }
  async function localRun(fn, what) {
    const me = R;
    await post('sys', '🤖 Auto', 'Auto: ' + label(me) + '.');
    render();
    try {
      while (R === me && me.on) {
        const g = g0(); if (!g) return stop('The game closed.');
        if ((g.init || []).length || view(g).inCombat) return stop('A fight started, so Auto stopped. Finish the fight, then start it again.');
        if (me.count && me.n >= me.count) return stop('Goal reached: ' + me.n + ' of ' + me.count + '.');
        const why = await fn(me);
        if (why) return stop(why);
        render();
        await wait(700);
      }
    } catch (e) { stop('Auto hit a problem while ' + what + ': ' + (e && e.message || e)); }
  }

  /* ---------- screen ---------- */
  const css = `.aubar{border:1px solid var(--line,#3334);border-radius:12px;padding:8px 10px;margin:0 0 8px;background:color-mix(in srgb,var(--acc,#6366f1) 10%,transparent)}
.aubar b{font-size:13.5px}.aubar .row{gap:6px;margin-top:6px;flex-wrap:wrap}.aubar .sub{font-size:12.5px;opacity:.85;margin-top:2px}
.aubar.pause{background:color-mix(in srgb,#f59e0b 16%,transparent);border-color:#f59e0b88}
#auPop{position:fixed;inset:0;z-index:80;background:#0008;display:flex;align-items:flex-end;justify-content:center}
#auPop .sheet{background:var(--panel,#f8fbfc);color:var(--ink,#0d2a31);width:min(560px,100%);max-height:88vh;overflow:auto;border-radius:16px 16px 0 0;padding:14px 14px 20px}
#auPop h3{margin:0 0 8px}#auPop .mo{display:flex;gap:8px;align-items:flex-start;padding:8px;border-radius:10px;border:1px solid #8883;margin:6px 0;cursor:pointer}
#auPop .mo.on{border-color:var(--acc,#6366f1);background:color-mix(in srgb,var(--acc,#6366f1) 14%,transparent)}
#auPop .mo small{display:block;opacity:.75}#auPop label{display:flex;gap:8px;align-items:center;margin:6px 0;font-size:14px}#auPop input[type=number]{width:72px}
#auPop select{width:100%}#auPop fieldset{border:1px solid #8884;border-radius:10px;margin:10px 0;padding:6px 10px}#auPop legend{font-size:13px;opacity:.8}`;
  function addCss() { if (document.getElementById('auCss')) return; const s = document.createElement('style'); s.id = 'auCss'; s.textContent = css; document.head.appendChild(s); }
  const E = s => (typeof esc === 'function' ? esc(s) : String(s));
  function buttons(g) {
    if (!canAuto(g)) return '';
    addCss();
    if (R && R.on) return '';
    return `<button class="chip" id="auOpen" ${S.busy ? 'disabled' : ''}>🤖 Auto</button><button class="chip" id="auPlay" ${S.busy ? 'disabled' : ''}>▶️ Autoplay</button>`;
  }
  function bar(g) {
    if (!canAuto(g)) return '';
    addCss();
    if (R && R.on) {
      if (R.paused) return `<div class="aubar pause"><b>⏸️ Autoplay is waiting for you</b><div class="sub">${E(R.paused.why)} ${R.paused.sub === 2 ? 'Make the picks in the box on screen (or press Later), and A' : R.paused.sub ? 'Choose the path in the box on screen, and A' : 'Pick what ' + E(hero(g).name) + ' does below, and A'}utoplay carries on after.</div><div class="row"><button class="chip" id="auGo">▶️ Let Autoplay choose</button><button class="chip" id="auStop">✋ Take control</button></div></div>`;
      /* Claude Duet, 2026-12-25 (new-player polish, fresh tester): with Autoplay on, a Your move card with a Roll button still showed, and the tester didn't know whether to tap or wait */
      const sub = R.mode === 'auto' ? 'Playing on its own, dice rolls too, so there is no need to tap Roll. It stops for big decisions.' : (R.count ? R.n + ' of ' + R.count + ' · ' : '') + (R.wins ? R.wins + (R.wins === 1 ? ' fight won · ' : ' fights won · ') : '') + (R.crafted ? R.crafted + ' made · ' : '') + R.turns + ' turns';
      return `<div class="aubar"><b>🤖 ${E(R.mode === 'auto' ? 'Autoplay' : label(R))}</b><div class="sub">${E(sub)}</div><div class="row"><button class="chip" id="auStop">✋ Take control</button></div></div>`;
    }
    /* Claude Duet, 2026-12-25 (polish pass, fresh tester): "Auto stopped: The game closed" from the last run showed at the start of a new run.
       The card belongs to the game it stopped in. */
    if (LAST && LAST.gid && ((g0() || {}).id || '') !== LAST.gid) LAST = null;
    if (LAST) return `<div class="aubar"><b>🤖 Auto stopped: ${E(LAST.why)}</b><div class="sub">${E(LAST.line)}</div>${LAST.loot.length ? `<div class="sub">Loot: ${E(LAST.loot.join(', '))}</div>` : ''}<div class="row"><button class="chip" id="auDone">OK</button></div></div>`;
    return '';
  }
  async function openMenu() {
    addCss();
    const cfg = Object.assign({ mode: 'enemy', count: 10, hp: 30, bag: 40, rare: true }, prefs.last || {});
    if (!MODES.some(m => m[0] === cfg.mode)) cfg.mode = 'enemy';
    ui = document.getElementById('auPop') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'auPop' }));
    const draw = async () => {
      const tg = await targets(cfg.mode).catch(() => []);
      if (tg.length && !tg.some(t => t.v === cfg.target)) cfg.target = tg[0].v;
      if (!tg.length) cfg.target = '';
      const cnt = { enemy: 'wins against it', boss: 'boss wins', material: 'pieces', xp: 'fights won', craft: 'items made', train: 'days', attune: 'items' }[cfg.mode];
      ui.innerHTML = `<div class="sheet" role="dialog" aria-label="Auto"><h3>🤖 Auto</h3><p class="muted" style="margin:0 0 6px;font-size:13px">Pick a chore and Auto plays it out on screen with the Table DM (no AI usage). Tap ✋ Take control any time.</p>
${MODES.map(m => `<div class="mo ${m[0] === cfg.mode ? 'on' : ''}" data-aumode="${m[0]}"><span style="font-size:20px">${m[1]}</span><div><b>${m[2]}</b><small>${E(m[3])}</small></div></div>`).join('')}
${tg.length ? `<label style="display:block">${cfg.mode === 'craft' ? 'Recipe' : cfg.mode === 'xp' ? 'Where' : 'Target'}<select id="auTarget">${tg.map(t => `<option value="${E(t.v)}" ${t.v === cfg.target ? 'selected' : ''}>${E(t.t)}</option>`).join('')}</select></label>` : cfg.mode === 'craft' ? '<p class="muted">No recipes found in this book.</p>' : ''}
<fieldset><legend>Stop when</legend>
<label><input type="number" id="auCount" min="0" value="${+cfg.count || 0}"> ${cnt} (0 = no limit)</label>
${DM_MODES[cfg.mode] || cfg.mode === 'craft' ? `<label><input type="number" id="auHp" min="5" max="90" value="${cfg.hp}">% hit points or lower (out of a fight, Auto rests first)</label>
<label><input type="number" id="auBag" min="5" value="${cfg.bag}"> kinds of items in the pack (bags full)</label>
<label><input type="checkbox" id="auRare" ${cfg.rare ? 'checked' : ''} style="width:auto"> something rare or magic drops</label>` : ''}
</fieldset>
<div class="row" style="gap:8px"><button class="pri" id="auStart">Start</button><button class="chip" id="auClose">Cancel</button></div></div>`;
    };
    ui.onclick = async e => {
      const t = e.target.closest('[data-aumode],#auStart,#auClose') || (e.target === ui ? ui : null);
      if (!t) return;
      const read = () => { const q = id => ui.querySelector(id); if (q('#auTarget')) cfg.target = q('#auTarget').value; if (q('#auCount')) cfg.count = +q('#auCount').value || 0; if (q('#auHp')) cfg.hp = +q('#auHp').value || 30; if (q('#auBag')) cfg.bag = +q('#auBag').value || 40; if (q('#auRare')) cfg.rare = q('#auRare').checked; };
      if (t === ui || t.id === 'auClose') { ui.remove(); ui = null; return; }
      if (t.dataset.aumode) { read(); cfg.mode = t.dataset.aumode; cfg.target = ''; await draw(); return; }
      if (t.id === 'auStart') { read(); prefs.last = cfg; savePrefs(); ui.remove(); ui = null; start(cfg); }
    };
    await draw();
  }
  function play() { const p = prefs.play || {}; start({ mode: 'auto', hp: p.hp || 30, bag: 999, rare: false, flags: p.flags }); }

  // the composer's buttons, and "take control": any action the player makes while Auto runs hands the game back
  document.addEventListener('click', e => {
    if (!bind()) return;
    const t = e.target.closest && e.target.closest('#auOpen,#auPlay,#auStop,#auGo,#auDone,#send,#dmGo,#queue,[data-opt],[data-roll]');
    if (!t) return;
    // Claude Duet, 2026-12-27 (fresh tester 1: "Auto stopped: You took control" mid-fight at 2x battle speed with nothing touched): the 2x speed setting (app/qol.js) presses the hero's Roll buttons itself, and those presses counted as the player taking over. Only a real tap or click does now.
    if (!e.isTrusted && !/^au/.test(t.id || '')) return;
    if (t.id === 'auOpen') { openMenu(); return; }
    if (t.id === 'auPlay') { play(); return; }
    if (t.id === 'auDone') { LAST = null; render(); return; }
    if (t.id === 'auStop') { if (R) stop('You took control.'); return; }
    if (t.id === 'auGo') {
      /* Claude Duet, 2026-12-24 (polish pass, Grok's audit): "Let Autoplay choose" at a level-up or subclass pause did nothing (those
         pauses have no chips), so Autoplay stayed stuck behind the box. It now makes the picks: the first path offered, or the first
         open option in each level-up choice, then Done. */
      if (R && R.paused && R.paused.sub) { const sub = R.paused.sub; R.paused = null; render(); autoPicks(sub).catch(() => {}); return; }
      if (R && R.paused) { const o = R.paused.opts[0]; R.paused = null; render(); if (o) act(o).catch(() => {}); } return;
    }
    if (!R || !R.on) return;
    if (R.paused && R.mode === 'auto') {
      /* Claude Duet, 2026-12-22 (playtest): Autoplay paused for "Face the boss" after every fight in an area with a boss, even after the
         player had picked another way. A flagged choice the player passed over isn't asked about again this run. */
      const picked = t.matches('[data-opt]') ? String(t.textContent || '').trim() : '';
      if (picked) for (const o of R.paused.opts || []) if (o !== picked) (R.passed || (R.passed = [])).push(o);
      R.userMoved = true; return;
    }   // the player made the flagged choice; Autoplay carries on after
    stop('You took control.');
  }, true);

  const api = {
    saw, bar, buttons, start, stop: w => stop(w || 'You took control.'), openMenu, play,
    running: () => !!(R && R.on), tableOnly: () => !!(R && R.on && DM_MODES[R.mode] && R.mode !== 'auto'),
    atTown: g => atTown(g || g0()),   // Claude Duet, 2026-12-14: the crafting table (craft.js) asks where the hero is
    recipes: () => recipes(g0()), makeable: (c, r) => makeable(c, r), matKey   // for the craft queue (QOL thread): the bench recipes from the player's book, and how many the hero can make
  };
  // every way in binds the game's names first, and does nothing (rather than break the page) if it can't
  const safe = {};
  for (const k of Object.keys(api)) safe[k] = (...a) => { if (k !== 'matKey' && !bind()) return /^(bar|buttons)$/.test(k) ? '' : (k === 'running' || k === 'tableOnly' ? false : undefined); try { return api[k](...a); } catch (e) { try { console.error('Auto:', e); } catch (_) {} return /^(bar|buttons)$/.test(k) ? '' : undefined; } };
  /* For the QOL craft queue (Primal Age thread asked, 2026-12-13): gocCraft.recipes() lists the bench recipes with how many
     the hero can make now; gocCraft.craft(name) makes one attempt and answers { ok, made, why }. One call, one attempt. */
  window.gocCraft = {
    recipes: async () => { if (!bind()) return []; const g = g0(), c = hero(g); return (await recipes(g)).map(r => Object.assign({}, r, { have: c ? makeable(c, r) : 0 })); },
    craft: async name => {
      if (!bind()) return { ok: false, made: false, why: 'The game is not ready.' };
      if (R && R.on) return { ok: false, made: false, why: 'Auto is running.' };
      const run = { target: name || '', crafted: 0, failed: 0, n: 0, loot: [], stops: { bag: 999 } };
      try { const why = await craftOnce(run); render(); return { ok: !why, made: run.crafted > 0, why: why || '' }; }
      catch (e) { return { ok: false, made: false, why: String(e && e.message || e) }; }
    }
  };
  window.gocAuto = Object.assign(safe, {
    _decide: decide, _newRun: c => Object.assign({ mode: c.mode, target: c.target || '', count: 0, stops: { hp: 30, bag: 40, rare: true }, flags: { boss: true, moral: true, story: true, spend: true, travel: false, risky: true }, area: c.area || null, townName: c.townName || '', on: true, n: 0, turns: 0, wins: 0, xp: 0, loot: [] }, c),
    _matKey: matKey, _isRare: isRare
  });
})();
