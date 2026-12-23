/* A home base: the holdfast (Claude Duet, 2026-12-22, from "What God of the Cataclysm needs next": "A home base: a
   holdfast with crafting stations, storage, hirelings and raids", built on the books' Vehicles and Holdfasts chapter,
   section Holdfast Building, Jonathan: "Keep working on these and adding them in").
   What lives here (window.gocHoldfast):
   - In Single Player and Party games of every mode (not World or Pantheon), outside a fight, a chip in Quick tools opens
     the home base sheet. The party can found one, once a game, and name it. What it is depends on the age and mode (see
     PROF below): a holdfast in Classic, a Hunter guild or a sect in Ascension, a team suite or challengers' courtyard in
     the Dungeon Dive.
   - Four scores (0 to 10, start at 1), ten facilities with their book costs and benefits, one build per season (per floor
     in the Dive), upkeep, a d12 event table, growth and milestones, as the books' Holdfast Building and Founding Your Own
     Sect rules run them. Sabotage or betrayal breaks a facility until it is restored for half its cost.
   - A HOME BASE line goes into the DM's prompt so either DM can bring it into the story.
   Saved as g.hold. Nothing in app/tabledm.js. */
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

  /* One profile for each age and mode (Jonathan, 2026-12-22: "make sure it matches the 3 game modes per theme").
     Classic: the books' Holdfast Building rules (Machine Age); the Primal Age gets this file's own wording until the
       books add a Primal section. Ascension: Machine Age, a Hunter guild (the Hunter's Handbook says a guild "works much
       like a holdfast": founding costs 2,000 gp in license fees and needs a C-Rank founder); Primal Age, a sect, from the
       Cultivator's Codex's "Founding Your Own Sect" (its own scores, facilities, upkeep of 10 low-grade spirit stones per
       point of Disciples and its own event table; a founder in the 4th realm). Dungeon Dive: the books give the party no
       home, so the show gives them one: a team suite off the Lobby (Machine) or a challengers' courtyard off the Gate Hall
       (Primal), paid for in Dive Coins or Merit Coins (gold works too, 1 for 1, as at a Dive Shop), that follows them down
       and turns a season on each new floor. The gates use the game's own tiers (tierOf in index.html: a
       new tier every odd level), so C-Rank and Core Formation, the 4th realm, both come at level 7.
     Facility rows: [key, name, cost, max builds, what it does, score gains, flags]. Flags: guard1 (raids can't surprise),
     guard2 (sickness can't take people), guard9 (event 9 does no harm), reroll (a bad event is rolled again once a
     season), income (2d6 x 10 each season), half (upkeep halved), craft (crafting there costs half). */
  const HOLD_T = [
    ['wall', 'Wall', 500, 3, 'Defense +1 (up to three times).', { def: 1 }],
    ['tower', 'Watchtower', 300, 1, 'Defense +1. Raiders can\'t surprise you, and storms do no harm.', { def: 1 }, 'guard1 guard9'],
    ['water', 'Water Purifier', 800, 1, 'Supplies +2.', { sup: 2 }],
    ['green', 'Greenhouse', 600, 1, 'Supplies +1, Morale +1.', { sup: 1, mor: 1 }],
    ['power', 'Generator', 1500, 1, 'Upkeep costs half as much.', {}, 'half'],
    ['shop', 'Workshop', 1000, 1, 'Heroes can craft and repair gear here at half cost.', {}, 'craft'],
    ['clinic', 'Clinic', 800, 1, 'Morale +1. Sickness can\'t take your people.', { mor: 1 }, 'guard2'],
    ['shrine', 'Shrine', 400, 1, 'Morale +1. Once a season, a bad event is rolled again.', { mor: 1 }, 'reroll'],
    ['market', 'Market', 1000, 1, 'Earns 2d6 x 10 gp in trade each season.', {}, 'income'],
    ['barracks', 'Barracks', 1200, 1, 'Defense +2. Ten guards can turn out in an emergency.', { def: 2 }]
  ];
  const rename = (rows, names) => rows.map((r, i) => [r[0], names[i] || r[1], r[2], r[3], r[4], r[5], r[6]]);
  const HOLD_P = rename(HOLD_T, ['Palisade', 'Watchtower', 'Spring Well', 'Terrace Gardens', 'Spirit Hearth', 'Workshop', 'Healing Hall', 'Shrine', 'Market', 'Barracks']);
  const SECT = [
    ['wall', 'Protective Formation', 800, 3, 'Defense +1 (up to three times).', { def: 1 }],
    ['ley', 'Ley Spring Pavilion', 2000, 1, 'Meditation here counts as a ley spring. Resources +1.', { sup: 1 }],
    ['herb', 'Spirit Herb Garden', 600, 1, 'Resources +1. Grows a Mortal pill\'s ingredients each week.', { sup: 1 }],
    ['shop', 'Pill Hall', 1500, 1, 'Heroes can make pills here at half cost.', {}, 'craft'],
    ['lib', 'Scripture Library', 1000, 1, 'Prestige +1. Disciples can learn the founders\' techniques.', { mor: 1 }],
    ['sword', 'Sword Pavilion', 1200, 1, 'Defense +1. Weapon path trials can be tried here.', { def: 1 }],
    ['beast', 'Beast Stables', 1000, 1, 'Spirit beast eggs hatch in half the time. Disciples ride spirit horses.', {}],
    ['shrine', 'Hall of Ancestors', 400, 1, 'Prestige +1. Once a season, a sect event is rolled again.', { mor: 1 }, 'reroll'],
    ['market', 'Guest Pavilion', 800, 1, 'Earns 2d6 x 10 gp each season from visiting cultivators.', {}, 'income'],
    ['trib', 'Tribulation Platform', 3000, 1, 'Advantage on Breakthrough checks here; tribulations can\'t harm the sect.', {}, 'guard9']
  ];
  const DIVE_T = rename(HOLD_T, ['Security Doors', 'Camera Room', 'Snack Bar', 'Fan Lounge', 'Sponsor Deal', 'Workshop', 'Med Bay', 'Lucky Wall', 'Merch Stand', 'Training Room']);
  const DIVE_P = rename(HOLD_T, ['Warding Charms', 'Watch Lantern', 'Rice Kitchen', 'Tea Garden', 'Patron\'s Pledge', 'Workshop', 'Herb Room', 'Ancestor Shrine', 'Fortune Stall', 'Sparring Hall']);
  for (const L of [DIVE_T, DIVE_P]) { L[4][4] = 'Upkeep costs half as much.'; L[1][4] = 'Security +1. Rivals can\'t surprise you, and floor hazards do no harm.'; L[0][4] = 'Security +1 (up to three times).'; L[2][4] = 'Pantry +2.'; L[3][4] = 'Pantry +1, Spirit +1.'; L[6][4] = 'Spirit +1. Bad food and fevers can\'t take your fans.'; L[7][4] = 'Spirit +1. Once a floor, a bad event is rolled again.'; L[8][4] = 'Earns 2d6 x 10 coins each floor.'; L[9][4] = 'Security +2. Hired muscle turns out in an emergency.'; }
  const SC4 = { hold: ['Population', 'Defense', 'Supplies', 'Morale'], sect: ['Disciples', 'Defense', 'Resources', 'Prestige'], dive: ['Fans', 'Security', 'Pantry', 'Spirit'] };
  const ICON = ['👥', '🛡️', '🌾', '🔥'];
  const PROF = {
    'T|CORE': { kind: 'hold', noun: 'holdfast', icon: '🏰', fac: HOLD_T, fuel: 'fuel cell', fuels: 'fuel cells', fuelRe: /fuel cell/i, per: 1, pitch: 'a home base the party can come back to: walls, a Workshop, a Market, people who count on you, and raids to hold off', city: 'the second city in the wastes after Last Light' },
    'P|CORE': { kind: 'hold', noun: 'holdfast', icon: '🏰', fac: HOLD_P, fuel: 'low-grade spirit stone', fuels: 'low-grade spirit stones', fuelRe: /spirit stone/i, per: 1, pitch: 'a home base the party can come back to: a palisade, a Workshop, a Market, people who count on you, and raids to hold off', city: 'a city of its own in the wilds' },
    'T|ASC': { kind: 'hold', guild: true, noun: 'guild', sc: ['Members', 'Defense', 'Supplies', 'Morale'], icon: '🏢', fac: rename(HOLD_T, ['Guild Wall', 'Rift Watch', 'Water Purifier', 'Mess Hall', 'Generator', 'Workshop', 'Clinic', 'Shrine', 'Market Stall', 'Barracks']), fuel: 'fuel cell', fuels: 'fuel cells', fuelRe: /fuel cell/i, per: 1, foundCost: 2000, minLv: 7, rank: 'C-Rank', need: 'a C-Rank founder and 2,000 gp in license fees', pitch: 'a Hunter guild with a name, a hall and a banner on the Scoreboard\'s guild rankings. It runs like a holdfast: members, defenses, supplies and morale', city: 'one of the great guilds on the Scoreboard' },
    'P|ASC': { kind: 'sect', noun: 'sect', icon: '⛩️', fac: SECT, fuel: 'low-grade spirit stone', fuels: 'low-grade spirit stones', fuelRe: /spirit stone/i, per: 10, minLv: 7, rank: 'Core Formation', need: 'a founder at Core Formation, the 4th realm', pitch: 'a sect of your own, with disciples, formations, a Pill Hall and rival sects to face' },
    'T|DIVE': { kind: 'dive', noun: 'team suite', icon: '🛋️', fac: DIVE_T, fuel: 'Dive Coin', fuels: 'Dive Coins', fuelRe: /dive coins?/i, coinRe: /dive coins?/i, per: 10, pitch: 'a team suite off the Lobby that the show moves down with you each floor: fans, security, a snack bar and sponsors to keep happy' },
    'P|DIVE': { kind: 'dive', noun: 'challengers\' courtyard', sc: ['Followers', 'Security', 'Pantry', 'Spirit'], icon: '🏮', fac: DIVE_P, fuel: 'Merit Coin', fuels: 'Merit Coins', fuelRe: /merit coins?/i, coinRe: /merit coins?/i, per: 10, pitch: 'a challengers\' courtyard off the Gate Hall that the Tower carries down with you each floor: followers, wards, a rice kitchen and patrons to keep pleased' }
  };
  const mo = g => { try { return H().gmode ? H().gmode(g) : 'CORE'; } catch (e) { return 'CORE'; } };
  const prof = g => PROF[(g && g.world === 'P' ? 'P' : 'T') + '|' + mo(g)] || PROF['T|CORE'];
  const SC = g => (prof(g).sc || SC4[prof(g).kind]).map((n, i) => [['pop', 'def', 'sup', 'mor'][i], n, ICON[i]]);
  const facOf = (g, k) => prof(g).fac.find(x => x[0] === k);
  const fname = (g, k) => { const f = facOf(g, k); return f ? f[1] : k; };
  const flag = (h, g, fl) => Object.keys(h.fac).some(k => works(h, k) && String((facOf(g, k) || [])[6] || '').split(' ').includes(fl));
  const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);

  const isDive = g => mo(g) === 'DIVE';
  const fight = g => (g.init || []).length > 0;
  const active = g => !!(g && g.type !== 'god' && Array.isArray(g.chars) && g.chars.length);
  const day = g => +(g && g.wt && g.wt.day) || 0;
  const floor = g => +(g && g.dive && g.dive.floor) || 1;
  const turns = () => (S().log || []).filter(e => e && e.k === 'dm').length;
  const seasonWord = g => isDive(g) ? 'floor' : 'season';
  function due(g) {
    const h = g && g.hold; if (!h) return false;
    if (isDive(g)) return floor(g) > (+h.lastFloor || 1);
    if (day(g)) return day(g) - (+h.lastDay || 0) >= SEASON_DAYS;
    return turns() - (+h.lastN || 0) >= SEASON_TURNS;
  }
  function untilNext(g) {
    const h = g.hold;
    if (isDive(g)) return due(g) ? 'now' : 'when you reach the next floor';
    if (day(g)) { const n = SEASON_DAYS - (day(g) - (+h.lastDay || 0)); return n <= 0 ? 'now' : `in ${n} day${n === 1 ? '' : 's'}`; }
    const n = SEASON_TURNS - (turns() - (+h.lastN || 0)); return n <= 0 ? 'now' : `in about ${n} turns`;
  }
  const built = (h, k) => +(h.fac[k] || 0);
  const works = (h, k) => built(h, k) > 0 && !(h.broken || {})[k];
  const topLv = g => (g.chars || []).reduce((m, c) => Math.max(m, +c.level || +c.lv || 1), 1);

  /* ---------- money: gold, and in the Dive the show's coins too (1 for 1, as at a Dive Shop) ---------- */
  const purse = c => { try { return H().purseCp(c.inv || ''); } catch (e) { return 0; } };
  const items = c => { try { return H().gItems ? H().gItems(c) : []; } catch (e) { return []; } };
  const qty = t => { const m = String(t).match(/×\s*(\d+)/); return m ? +m[1] : 1; };
  function count(g, re) { let n = 0; for (const c of g.chars || []) for (const t of items(c)) if (re.test(t)) n += qty(t); return n; }
  function take(g, re, n) { let left = n; for (const c of g.chars || []) { let L = items(c).filter(t => re.test(t)); while (left > 0 && L.length) { if (!H().invTake1(c, L[0])) break; left--; L = items(c).filter(t => re.test(t)); } } return n - left; }
  const coinRe = g => prof(g).coinRe || null;
  const partyCp = g => (g.chars || []).reduce((t, c) => t + purse(c), 0) + (coinRe(g) ? count(g, coinRe(g)) * 100 : 0);
  function pay(g, gp) {
    if (partyCp(g) < Math.round(gp * 100)) return false;
    let need = Math.round(gp * 100);
    if (coinRe(g)) need -= take(g, coinRe(g), Math.min(Math.floor(need / 100), count(g, coinRe(g)))) * 100;
    const L = [...g.chars].sort((a, b) => (b.hero ? 1 : 0) - (a.hero ? 1 : 0));
    for (const c of L) { if (need <= 0) break; const have = purse(c), t = Math.min(have, need); if (t > 0) { c.inv = H().purseSet(c.inv || '', have - t); need -= t; } }
    return true;
  }
  const money = g => coinRe(g) ? prof(g).fuels : 'gp';
  function earn(g, gp) {
    const c = (g.chars || []).find(x => x.hero) || g.chars[0];
    if (coinRe(g)) { try { c.inv = H().invAdd(c.inv || '', `${prof(g).fuels} ×${gp}`); } catch (e) { c.inv = H().purseSet(c.inv || '', purse(c) + gp * 100); } }
    else c.inv = H().purseSet(c.inv || '', purse(c) + gp * 100);
    return c;
  }

  /* ---------- found, build, repair ---------- */
  function canFound(g) {
    const P = prof(g);
    if (!active(g) || fight(g) || g.hold) return 'Not now.';
    if (P.minLv && topLv(g) < P.minLv) { const top = (g.chars || []).reduce((a, c) => (+c.level || 1) > (+a.level || 1) ? c : a, (g.chars || [])[0] || {});
      return `Not yet: your strongest hero is ${top.tier ? 'at ' + top.tier : 'level ' + topLv(g)}, and the founder needs ${P.rank || 'level ' + P.minLv} (level ${P.minLv}).`; }
    if (P.foundCost && partyCp(g) < P.foundCost * 100) return `Not yet: the party has ${Math.floor(partyCp(g) / 100)} gp of the ${P.foundCost.toLocaleString('en-US')} gp it needs.`;
    return '';
  }
  async function found(name) {
    const g = G(); if (canFound(g)) return false;
    const P = prof(g), where = (g.scene && g.scene !== '—' ? g.scene : (g.town && g.town.name) || (g.startArea && g.startArea.name) || 'the road');
    if (P.foundCost) pay(g, P.foundCost);
    const dflt = { hold: 'The Holdfast', sect: 'The New Peak Sect', dive: P.kind === 'dive' && g.world === 'P' ? 'The Lantern Courtyard' : 'The Team Suite' }[P.kind] || 'The Holdfast';
    g.hold = { kind: P.kind, name: String(name || '').trim().slice(0, 40) || (P.guild ? 'The New Guild' : dflt), near: String(where).slice(0, 60), pop: 1, def: 1, sup: 1, mor: 1, fac: {}, broken: {}, npc: [], season: 0, lastDay: day(g), lastN: turns(), lastFloor: floor(g), builtAt: -1, miles: {}, log: [] };
    const N = SC(g).map(x => x[1]);
    const open = P.kind === 'sect' ? `About twenty disciples kneel at the gate.` : P.kind === 'dive' ? (g.world === 'P' ? 'The Tower opens a courtyard for them off the Gate Hall, and a few followers drift in.' : 'The show hands them a key card to a suite off the Lobby, and a few fans already wait outside.') : P.guild ? 'The license fees are paid and the guild hall opens its doors to its first members.' : 'About fifty people settle in.';
    await save(g, true);
    await say(`${P.icon} The party founds ${g.hold.name}${P.kind === 'dive' ? '' : ' near ' + g.hold.near}. ${open} ${N.slice(0, 3).join(', ')} and ${N[3]} all start at 1. Build one facility each ${seasonWord(g)} and keep the ${P.fuels} coming.`);
    return true;
  }
  function canBuild(g, k) {
    const h = g.hold, f = facOf(g, k); if (!h || !f) return 'Unknown facility.';
    if (fight(g)) return 'Not during a fight.';
    if (h.builtAt === h.season) return `One build per ${seasonWord(g)}.`;
    if (built(h, k) >= f[3]) return 'Already built.';
    if (partyCp(g) < f[2] * 100) return `Costs ${f[2]} ${money(g)}.`;
    return '';
  }
  async function build(k) {
    const g = G(); if (!active(g) || !g.hold || canBuild(g, k)) return false;
    const f = facOf(g, k), h = g.hold;
    pay(g, f[2]); h.fac[k] = built(h, k) + 1; h.builtAt = h.season;
    const gn = f[5] || {}; for (const s in gn) h[s] = clamp(h[s] + gn[s]);
    await save(g, true);
    await say(`🏗️ ${h.name} builds the ${f[1]} for ${f[2]} ${money(g)}. ${f[4]}`);
    await miles(g);
    return true;
  }
  async function repair(k) {
    const g = G(); if (!active(g) || !g.hold || !(g.hold.broken || {})[k]) return false;
    const f = facOf(g, k), cost = Math.ceil(f[2] / 2); if (!pay(g, cost)) return false;
    delete g.hold.broken[k]; await save(g, true);
    await say(`🔧 The ${f[1]} in ${g.hold.name} is restored for ${cost} ${money(g)}.`);
    return true;
  }

  /* ---------- the season (a floor in the Dive) ---------- */
  async function rollCheck(g, roll, dc) {
    const c = (g.chars || []).find(x => x.hero && !(+x.hp <= 0)) || (g.chars || []).find(x => !(+x.hp <= 0)); if (!c) return false;
    const p = { id: 'hf' + Date.now(), who: c.name, roll, dc, reason: cap1(prof(g).noun) };
    try { await H().doRoll(p, null, true); } catch (e) { return false; }
    const L = S().log || [];
    for (let i = L.length - 1; i >= 0 && i > L.length - 12; i--) { const e = L[i]; if (e && e.k === 'roll' && e.who === p.who && String(e.text).startsWith(roll)) return /success/.test(e.text) || / at a cost/.test(e.text); }
    return false;
  }
  /* The d12 tables. Holdfast and guild: the books' Holdfast Events (guild words in Machine Ascension). Sect: the
     Cultivator's Codex's Sect Events. Dive: this file's own show events. Each row: [text if it goes well, text if not,
     how it's decided]. */
  function rows(g) {
    const P = prof(g), K = P.kind, T = g.world !== 'P';
    if (K === 'sect') return [
      ['A rival sect\'s young master comes to humiliate the sect, and the party beats him in a duel. Prestige +1.', 'A rival sect\'s young master humiliates the sect in a duel. Prestige -1.', 'duel'],
      ['A disciple\'s qi deviates badly, and the party calms it in time.', 'A disciple\'s qi deviates badly and they are lost. Disciples -1.', 'qi'],
      ['Gifted orphans ask to join, and the sect takes them in. Disciples +1, Resources -1.', 'Gifted orphans ask to join, but there isn\'t enough to feed them and they are turned away. Prestige -1.', 'take'],
      ['Spirit herbs bloom across the slopes. Resources +1.', '', 'herbs'],
      ['A great sect offers an alliance. The sect keeps its own counsel, so no new enemies either.', '', 'none'],
      ['A Blood Moon spy is found among the disciples, and the party catches them first.', 'A Blood Moon spy slips away with stores. Resources -1.', 'spy'],
      ['An eccentric hermit master asks to stay, and teaches the disciples a technique.', '', 'npc'],
      ['A disciple breaks through to a new realm, and the sect celebrates. Prestige +1.', '', 'party'],
      ['A disciple\'s tribulation strikes the sect, but the Tribulation Platform takes it.', 'A disciple\'s tribulation strikes the sect. Defense -1.', 'storm'],
      ['A secret realm will open nearby next season, and the disciples train hard (Resources +1, trouble guaranteed).', '', 'rumor'],
      ['An elder steals a manual and flees to a rival sect.', '', 'sabotage'],
      ['The Heavenly Ledger records the sect\'s name in golden light.', '', 'favor']
    ];
    if (K === 'dive') return T ? [
      ['A rival team tries to trash the suite, and security sends them packing. Spirit +1.', 'A rival team trashes the suite while you\'re out. Pantry -1, Fans -1.', 'raid'],
      ['Bad sushi from the snack cart goes around, but the Med Bay gets everyone through.', 'Bad sushi from the snack cart goes around. Fans -1.', 'sick'],
      ['Superfans camp outside the door, and you let them in. Fans +1, Pantry -1.', 'Superfans camp outside, but there\'s no food to share and you send them off. Spirit -1.', 'take'],
      ['A sponsor sends a hamper. Pantry +1.', '', 'herbs'],
      ['Another team offers an alliance on camera. You smile and keep your own counsel.', '', 'none'],
      ['A camera crew snoops through the suite, and the party catches them at it.', 'A camera crew snoops through the suite and leaks your snack stash. Pantry -1.', 'spy'],
      ['A washed-out former contestant asks to stay and help.', '', 'npc'],
      ['A clip of your last fight goes viral. Spirit +1.', '', 'party'],
      ['A floor hazard leaks into the suite, but the Camera Room sees it coming.', 'A floor hazard leaks into the suite. Security -1.', 'storm'],
      ['The Host hints at a twist on the next floor. Fans flock to the suite (Pantry +1, trouble guaranteed).', '', 'rumor'],
      ['A rival sabotages the suite.', '', 'sabotage'],
      ['A sponsor puts the team on a billboard.', '', 'favor']
    ] : [
      ['A rival band of challengers tries to wreck the courtyard, and the wards turn them back. Spirit +1.', 'A rival band of challengers wrecks the courtyard while you\'re out. Pantry -1, Followers -1.', 'raid'],
      ['A fever goes around the courtyard, but the Herb Room gets everyone through.', 'A fever goes around the courtyard. Followers -1.', 'sick'],
      ['Admirers gather at the gate, and you take them in. Followers +1, Pantry -1.', 'Admirers gather at the gate, but there\'s no rice to share and you send them off. Spirit -1.', 'take'],
      ['A patron sends a basket of rice and tea. Pantry +1.', '', 'herbs'],
      ['Another band of challengers offers an alliance before the patrons. You keep your own counsel.', '', 'none'],
      ['A Keeper\'s servant snoops through the courtyard, and the party catches them at it.', 'A Keeper\'s servant snoops through the courtyard and takes some stores. Pantry -1.', 'spy'],
      ['A challenger who washed out of the Tower asks to stay and help.', '', 'npc'],
      ['Your last fight is told in every tea house. Spirit +1.', '', 'party'],
      ['A floor\'s curse seeps into the courtyard, but the Watch Lantern warns you.', 'A floor\'s curse seeps into the courtyard. Security -1.', 'storm'],
      ['A patron hints at a trial on the next floor. Followers flock in (Pantry +1, trouble guaranteed).', '', 'rumor'],
      ['A rival sabotages the courtyard.', '', 'sabotage'],
      ['The patrons hang your names in the Gate Hall.', '', 'favor']
    ];
    const [Np, Nd, Ns, Nm] = SC(g).map(x => x[1]);
    const W = T ? { raid: P.guild ? 'A rival guild raids the hall' : 'A Junkmonger crew attacks', leak: 'Radiation leak', storm: 'A Surge Storm rolls over', walker: 'A Tomb Walker is sighted nearby. Relic Runners flock to the ' + P.noun } : { raid: 'A bandit clan attacks', leak: 'A tainted spring', storm: 'A spirit storm rolls over', walker: 'A great beast is sighted nearby. Hunters flock to the holdfast' };
    return [
      [`${W.raid}, but the defenders drive them off. ${Nm} +1.`, `${W.raid}. The walls don't hold: ${Ns} -1, ${Np} -1.`, 'raid'],
      ['A sickness goes around, but the Clinic keeps everyone alive.', `A sickness spreads. ${Np} -1.`, 'sick'],
      [`${P.guild ? 'Young Hunters ask to sign on' : 'Survivors arrive at the gates'}, and they are taken in. ${Np} +1, ${Ns} -1.`, `${P.guild ? 'Young Hunters ask to sign on' : 'Survivors arrive at the gates'}, but there isn't food to share and they are turned away. ${Nm} -1.`, 'take'],
      [`A good ${T ? 'salvage run' : 'harvest'}. ${Ns} +1.`, '', 'herbs'],
      [P.guild ? 'A bigger guild offers an alliance. The guild keeps its own counsel, so no new enemies either.' : 'An envoy offers an alliance. The holdfast keeps its own counsel, so no new enemies either.', '', 'none'],
      [`${W.leak} threatens the stores, and the party finds it and seals it in time.`, `${W.leak} spoils some stores before anyone finds it. ${Ns} -1.`, 'leak'],
      ['A skilled traveler asks to stay.', '', 'npc'],
      [`${P.guild ? 'The guild throws a party for a big clear' : 'The people hold a festival'}. ${Nm} +1.`, '', 'party'],
      [`${W.storm}, but the watch gives warning and nothing is lost.`, `${W.storm} and tears at the walls. ${Nd} -1.`, 'storm'],
      [`${W.walker} (${Ns} +1, and trouble is sure to follow).`, '', 'rumor'],
      ['A saboteur strikes.', '', 'sabotage'],
      ['A trade caravan makes it a regular stop.', '', 'favor']
    ];
  }
  const BAD = [0, 1, 5, 8, 10];
  async function event(g, out) {
    const h = g.hold, P = prof(g);
    let i = rnd(12) - 1;
    if (BAD.includes(i) && flag(h, g, 'reroll')) { out.push(`The ${fname(g, Object.keys(h.fac).find(k => String((facOf(g, k) || [])[6] || '').includes('reroll')))} turns the ${seasonWord(g)} another way.`); i = rnd(12) - 1; }
    const R = rows(g)[i], ok = R[0], bad = R[1], how = R[2];
    switch (how) {
      case 'raid': if (h.def > 3 || flag(h, g, 'guard1')) { h.mor = clamp(h.mor + 1); out.push(ok); } else { h.sup = clamp(h.sup - 1); h.pop = clamp(h.pop - 1); out.push(bad); } break;
      case 'duel': if (await rollCheck(g, 'Athletics check', 15)) { h.mor = clamp(h.mor + 1); out.push(ok); } else { h.mor = clamp(h.mor - 1); out.push(bad); } break;
      case 'sick': if (flag(h, g, 'guard2')) out.push(ok); else { h.pop = clamp(h.pop - 1); out.push(bad); } break;
      case 'qi': if (await rollCheck(g, 'Medicine check', 15)) out.push(ok); else { h.pop = clamp(h.pop - 1); out.push(bad); } break;
      case 'take': if (h.sup >= 2) { h.pop = clamp(h.pop + 1); h.sup = clamp(h.sup - 1); out.push(ok); } else { h.mor = clamp(h.mor - 1); out.push(bad); } break;
      case 'herbs': case 'rumor': h.sup = clamp(h.sup + 1); out.push(ok); break;
      case 'party': h.mor = clamp(h.mor + 1); out.push(ok); break;
      case 'leak': case 'spy': if (await rollCheck(g, 'Investigation check', 15)) out.push(ok); else { h.sup = clamp(h.sup - 1); out.push(bad); } break;
      case 'storm': if (flag(h, g, 'guard9')) out.push(ok); else { h.def = clamp(h.def - 1); out.push(bad); } break;
      case 'npc': { const roles = P.kind === 'sect' ? ['hermit master', 'alchemist', 'formation master', 'beast tamer'] : P.kind === 'dive' ? ['stylist', 'stunt coach', 'medic', 'sound tech', 'cook'] : ['mechanic', 'healer', 'scout', 'smith', 'cook', 'trader'], role = roles[rnd(roles.length) - 1]; h.npc = (h.npc || []).concat(role).slice(-6); out.push(`${ok} A ${role} joins.`); } break;
      case 'sabotage': { const ks = Object.keys(h.fac).filter(k => works(h, k));
        if (ks.length) { const k = ks[rnd(ks.length) - 1]; h.broken = h.broken || {}; h.broken[k] = 1; out.push(`${ok} The ${fname(g, k)} stops working until it is restored for half its cost.`); }
        else out.push(`${ok} There is nothing worth breaking yet.`); } break;
      case 'favor': { const c = earn(g, 300); h.mor = clamp(h.mor + 1); out.push(`${ok} 300 ${money(g)} to ${c.name}, and ${SC(g)[3][1]} +1.`); } break;
      default: out.push(ok);
    }
  }
  async function season() {
    const g = G(); if (!active(g) || fight(g) || !g.hold || !due(g)) return false;
    const h = g.hold, P = prof(g), N = SC(g), out = [];
    h.season = (+h.season || 0) + 1;
    // 1. upkeep
    const need = upkeep(g), have = count(g, P.fuelRe);
    if (need > 0 && have >= need) { take(g, P.fuelRe, need); out.push(`Upkeep: ${need} ${need === 1 ? P.fuel : P.fuels} paid.`); }
    else if (need > 0) { take(g, P.fuelRe, have); const k = h.sup >= h.mor ? 'sup' : 'mor'; h[k] = clamp(h[k] - 1); out.push(`Upkeep: the party is ${need - have} ${P.fuels} short, so ${N[k === 'sup' ? 2 : 3][1]} drops by 1.`); }
    // 2. the build is the player's, any time this season; 3. the event
    await event(g, out);
    const inc = Object.keys(h.fac).find(k => works(h, k) && String((facOf(g, k) || [])[6] || '').includes('income'));
    if (inc) { const gp = (rnd(6) + rnd(6)) * 10, c = earn(g, gp); out.push(`The ${fname(g, inc)} earns ${gp} ${money(g)} for ${c.name}.`); }
    // 4. growth
    if (h.sup >= h.pop && h.mor >= h.pop && h.pop < 10) { h.pop = clamp(h.pop + 1); out.push(`More come to join. ${N[0][1]} +1.`); }
    h.lastDay = day(g); h.lastN = turns(); h.lastFloor = floor(g);
    const lbl = isDive(g) ? `Floor ${floor(g)}` : `Season ${h.season}`;
    h.log = (h.log || []).concat(`${lbl}: ` + out.join(' ')).slice(-4);
    await save(g, true);
    await say(`${P.icon} ${lbl} at ${h.name}. ${out.join(' ')} ${scoreLine(g)}.`);
    await miles(g);
    return true;
  }
  const upkeep = g => { const h = g.hold, P = prof(g), n = h.pop * P.per; return flag(h, g, 'half') ? Math.ceil(n / 2) : n; };
  async function miles(g) {
    const h = g.hold, m = h.miles = h.miles || {}, P = prof(g), lines = [];
    const M = P.kind === 'sect' ? [['pop', 5, 'town', `${h.name} is recognized by the great sects and invited to the Tournament of a Hundred Peaks.`], ['pop', 8, 'city', `${h.name} is a great sect, with its own peak in the Thousand Peaks.`], ['def', 8, 'siege', `${h.name} could now hold out against a siege by a demon of CR 15 or lower.`], ['mor', 10, 'love', `${h.name}'s founders are spoken of alongside the Heavenly Sword's. Rival sects send their best to study with you.`]]
      : P.kind === 'dive' ? [['pop', 5, 'town', `${h.name} has a fan club now. The crowd chants your names when you walk out.`], ['pop', 8, 'city', `${h.name} is the most watched room in the whole show.`], ['def', 8, 'siege', `${h.name} is the safest room on any floor. Rivals don't even try.`], ['mor', 10, 'love', 'The team would follow each other into any floor.']]
      : [['pop', 5, 'town', P.guild ? `${h.name} is big enough that other guilds send people to talk.` : `${h.name} is a town now. Factions send people to stay for good.`], ['pop', 8, 'city', `${h.name} becomes ${P.city}.`], ['def', 8, 'siege', `${h.name} could now hold out against a siege by a demon of CR 15 or lower.`], ['mor', 10, 'love', `The people of ${h.name} would follow the party anywhere.`]];
    for (const [s, n, k, t] of M) if (h[s] >= n && !m[k]) { m[k] = 1; lines.push(t); }
    if (lines.length) { await save(g, true); await say('🏆 ' + lines.join(' ')); }
  }
  const scoreLine = g => SC(g).map(s => `${s[1]} ${g.hold[s[0]]}`).join(', ');

  async function save(g, chars) { try { await H().saveGame(chars ? { hold: g.hold, chars: g.chars } : { hold: g.hold }); } catch (e) {} chip(); }
  async function say(t) { try { const P = prof(G()); await H().post('sys', P.icon + ' ' + cap1(P.noun), t); } catch (e) {} }

  /* ---------- the DM's prompt ---------- */
  function line(g) {
    const h = g && g.hold; if (!h) return '';
    const P = prof(g), f = Object.keys(h.fac).map(k => fname(g, k) + (built(h, k) > 1 ? ' x' + built(h, k) : '') + ((h.broken || {})[k] ? ' (broken)' : '')).join(', ') || 'none yet';
    return `HOME BASE: the party's ${P.noun} ${h.name}${P.kind === 'dive' ? '' : ', near ' + h.near}. ${scoreLine(g)} (0-10). Facilities: ${f}.${(h.npc || []).length ? ' People of note there: ' + h.npc.join(', ') + '.' : ''}${flag(h, g, 'craft') ? ' Crafting there costs half.' : ''} Bring it in when the party goes back or hears news from it.\n`;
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
    const P = prof(g), n = cap1(P.noun);
    const txt = g.hold ? (due(g) ? `${P.icon} ${n}: new ${seasonWord(g)}` : `${P.icon} ${n}`) : `${P.icon} Found a ${P.noun}`;
    if (old && old.parentNode === bar && old.textContent === txt) return;
    if (old) old.remove();
    const b = document.createElement('button'); b.id = 'hfChip'; b.className = 'chip'; b.type = 'button'; b.textContent = txt; b.setAttribute('data-hf', 'open');
    bar.appendChild(b);
  }
  function sheetHTML(g) {
    const h = g.hold, P = prof(g), sw = seasonWord(g);
    if (!h) { const why = canFound(g);
      return `<b>${P.icon} Found a ${esc(P.noun)}</b><p>Build ${esc(P.pitch)}. ${P.foundCost ? '' : P.kind === 'dive' ? (g.world === 'P' ? 'The Tower sets it up for free.' : 'The show sets it up for free.') : 'It costs nothing to found.'} Each ${sw} you build one facility, pay upkeep in ${esc(P.fuels)}, and something happens.${P.need ? ' Founding needs ' + esc(P.need) + '.' : ''}</p>
      ${why ? `<p><b>${esc(why)}</b></p><div class="hfBtns"><button data-hf="close">Close</button></div>` : `<label for="hfName">Name</label><input id="hfName" maxlength="40" placeholder="Name it" style="width:100%"><div class="hfBtns"><button class="pri" data-hf="found">Found it${P.kind === 'dive' ? '' : ' here'}</button><button data-hf="close">Close</button></div>`}`; }
    const bar = s => `<div class="hfSc"><span>${s[2]} ${s[1]}</span><span class="hfBar"><i style="width:${h[s[0]] * 10}%"></i></span><b>${h[s[0]]}</b></div>`;
    const fac = f => { const k = f[0], n = built(h, k), br = (h.broken || {})[k], why = canBuild(g, k);
      const btn = br ? `<button class="chip" data-hf="fix" data-k="${k}">Restore ${Math.ceil(f[2] / 2)}</button>` : n >= f[3] ? '<span class="muted">Built</span>' : `<button class="chip" data-hf="build" data-k="${k}" ${why ? 'disabled title="' + esc(why) + '"' : ''}>Build ${f[2]}</button>`;
      return `<div class="hfRow"><div><b>${esc(f[1])}</b>${n > 1 ? ' ×' + n : ''}${br ? ' <span class="hfBad">broken</span>' : ''}<br><span class="muted">${esc(f[4])}</span></div>${btn}</div>`; };
    const have = count(g, P.fuelRe), need = upkeep(g), cheap = Math.min(...P.fac.map(f => f[2]));
    return `<b>${P.icon} ${esc(h.name)}</b> <span class="muted">${P.kind === 'dive' ? '' : 'near ' + esc(h.near) + ' · '}${isDive(g) ? 'floor ' + floor(g) : 'season ' + h.season}</span>
      ${SC(g).map(bar).join('')}
      <p>Next ${sw}: <b>${esc(untilNext(g))}</b>. Upkeep ${need} ${esc(need === 1 ? P.fuel : P.fuels)} (the party has ${have}). Party money: ${Math.floor(partyCp(g) / 100)} ${esc(money(g))}${coinRe(g) ? ' and gold' : ''}. Costs are in ${esc(money(g))}.${h.builtAt === h.season ? ` This ${sw}'s build is done.` : ` One build this ${sw}.`}${h.builtAt !== h.season && partyCp(g) < cheap * 100 ? ` The cheapest build costs ${cheap}.` : ''}${have < need ? ` Short on ${esc(P.fuels)}: ${esc(SC(g)[2][1])} or ${esc(SC(g)[3][1])} drops when the ${sw} turns.` : ''}</p>
      ${due(g) ? `<div class="hfBtns"><button class="pri" data-hf="season">🗓️ Run the ${sw}</button></div>` : ''}
      ${(h.log || []).length ? `<p class="muted">${esc(h.log[h.log.length - 1])}</p>` : ''}
      <div class="hfList">${P.fac.map(fac).join('')}</div><div class="hfBtns"><button data-hf="close">Close</button></div>`;
  }
  function sheet() {
    const g = G(); if (!active(g)) return;
    let el = document.getElementById('hfPop');
    if (!el) { el = document.createElement('div'); el.id = 'hfPop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Home base'); document.body.appendChild(el); }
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
  const obs = new MutationObserver(() => { if (tmr) return; tmr = setTimeout(() => { tmr = 0; try { chip(); } catch (e) {} }, 300); });
  (function start() { if (document.body) obs.observe(document.body, { childList: true, subtree: true }); else setTimeout(start, 100); })();

  const css = document.createElement('style');
  css.textContent = `#hfPop{position:fixed;inset:0;z-index:9000;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.35)}
#hfPop .hfBox{width:min(480px,94vw);max-height:86vh;overflow:auto;margin:0 0 6vh;padding:14px 16px;border-radius:14px;background:var(--panel,#fff);color:var(--ink,#111);border:1px solid var(--line,#999);box-shadow:0 8px 30px rgba(0,0,0,.3)}
#hfPop p{font-size:13.5px;margin:8px 0}.hfSc{display:flex;align-items:center;gap:8px;font-size:13.5px;margin:4px 0}.hfSc span:first-child{width:110px}
.hfBar{flex:1;height:8px;border-radius:4px;background:rgba(127,127,127,.25);overflow:hidden}.hfBar i{display:block;height:100%;background:#2e7d4f}
.hfRow{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-top:1px solid var(--line,#ddd);font-size:13.5px}.hfRow>div{flex:1;min-width:0}.hfRow .chip{flex:none;min-height:40px;white-space:nowrap}
.hfBad{color:#b3261e;font-weight:600}.hfBtns{display:flex;gap:8px;margin-top:10px}.hfBtns button{min-height:40px;padding:6px 14px}#hfPop input{min-height:40px;font-size:16px;margin-top:4px}`;
  (document.head || document.documentElement).appendChild(css);

  W.gocHoldfast = { found, build, repair, season, line, due, PROF, prof, _t: { event, canBuild, canFound, count, pay, rows } };
})();
