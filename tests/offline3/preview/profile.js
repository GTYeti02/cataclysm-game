/* God of the Cataclysm: the player profile and player achievements (Claude Duet, 2026-12-18, Jonathan: "Make a main
   profile that players can make an avatar and has the stats from every run you've made. Make achievements that can be
   earned as well based on what the player has accomplished in every story and every mode. So not only can heroes have
   achievements but the player actually has achievements linked to there account too").

   Where it lives: one record per player, at data/users/<uid>/profile, through the page's own store() (the Claude
   account's data when the game runs on claude.ai, this device's storage in the phone build). <uid> is the same id the
   page already uses for layouts and notes. When the game gets real player accounts, only store() and the uid change;
   this record moves over whole (see exportData()).

   Record: { v:1, name, av (avatar look, same shape as a hero's px plus race and cls), title (an earned achievement id
   shown under the name), created, updated, runs:{ <game id>: run summary }, ach:{ <id>: time earned }, tut, scanned }.
   - A run summary is rebuilt from the game itself each time the game saves (stats.ev, the heroes, the world map, the
     Dive floor, God mode counts). Counts only ever go up, so a deleted game, or the game's trimmed event list, never
     takes stats away. Old games are added the first time the profile opens.
   - Player achievements (ACH below) are worked out from the totals of every run. They belong to the player, not a hero:
     heroes keep their own DM-awarded achievements (c.ach), which the Heroes tab lists too.

   The page calls: gocProfile.touch(game) after every save (saveGame), gocProfile.view() for the Profile screen
   (S.menu 'profile'), gocProfile.cardHTML() on the Home menu. The fight hook in aiDM logs stats events 'win'
   {n, v} and 'lose' {n, v} when a fight ends, which feed Fights won and Foes defeated. */
(function () {
  'use strict';
  const W = window;
  const H = () => W.gocHost || {};
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = n => (+n || 0).toLocaleString();
  const WN = { T: 'Machine Age', P: 'Primal Age' };
  const MN = { CORE: 'Classic', ASC: 'Ascension', DIVE: 'Dungeon Dive' };
  const KN = { hero: ['🛡️', 'Single Player'], party: ['🗡️', 'Party mode'], dm: ['🎭', 'DM mode'], god: ['🌌', 'World and Pantheon'] };

  let P = null, PUID = null, loading = null, saveT = null, touchT = {}, queue = [], showing = false;
  const UI = { tab: 'stats', edit: false, av: null, name: '', open: '' };

  const uid = () => { try { return (H().S && H().S.uid) || 'local'; } catch (e) { return 'local'; } };
  const ref = () => H().store().doc('data/users/' + uid() + '/profile');
  const blank = () => ({ v: 1, name: '', av: null, title: '', created: Date.now(), updated: 0, runs: {}, ach: {}, tut: false, scanned: false });
  function norm(o) {
    const b = blank(); o = o && typeof o === 'object' ? o : {};
    return Object.assign(b, o, { runs: o.runs && typeof o.runs === 'object' ? o.runs : {}, ach: o.ach && typeof o.ach === 'object' ? o.ach : {}, cx: o.cx && typeof o.cx === 'object' ? o.cx : {} });
  }
  function load() {
    if (P && PUID === uid()) return Promise.resolve(P);
    if (loading) return loading;
    loading = (async () => {
      const u = uid();
      try { const s = await ref().get(); P = s && s.exists ? norm(s.data()) : blank(); } catch (e) { P = blank(); }
      PUID = u; loading = null; tagSync(); return P;
    })();
    return loading;
  }
  /* Gamer tags (Claude Duet, 2026-12-19): on the phone version the tester's gamer tag (standalone-src/gate.js) is the player name.
     The gate keeps it in this device's storage; the profile follows it, and changing the name here changes the tag. */
  const tagOf = () => { const T = W.gocTester; return T && T.tag ? T.tag : ''; };
  function tagSync() { const t = tagOf(); if (P && t && P.name !== t) { P.name = t; save(); } }
  W.addEventListener('goc-tester', () => { if (P) tagSync(); });
  function save(now) {
    clearTimeout(saveT);
    const go = () => {
      if (!P) return; P.updated = Date.now();
      /* on this device the store is localStorage, and a write through store() wakes every open screen to redraw;
         the profile changes nothing on those screens, so it writes the same record quietly (Claude Duet, 2026-12-18) */
      const S0 = H().S || {};
      if (!S0.db) { try { const k = 'ct-store', o = JSON.parse(localStorage.getItem(k) || '{}'); o['data/users/' + uid() + '/profile'] = JSON.parse(JSON.stringify(P)); localStorage.setItem(k, JSON.stringify(o)); return; } catch (e) {} }
      try { ref().set(JSON.parse(JSON.stringify(P))).catch(() => {}); } catch (e) {}
    };
    if (now) go(); else saveT = setTimeout(go, 400);
  }

  /* ---------- the hardest foe: challenge ratings from the GM books (gods, the Star-Eater, the Nine Floors' bosses) ---------- */
  const nn = s => String(s || '').toLowerCase().replace(/^\d+\.\s*/, '').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const crN = c => { const f = String(c || '').match(/(\d+)\s*\/\s*(\d+)/); if (f) return +f[1] / +f[2]; const n = String(c || '').match(/\d+/); return n ? +n[0] : 0; };
  const GODCH = /ascendants|sovereigns|heavenly lords/i, IDX = {};
  function foeIndex(w) {
    w = w === 'P' ? 'P' : 'T';
    if (IDX[w]) return IDX[w];
    IDX[w] = (async () => {
      const m = new Map();
      for (const k of (w === 'P' ? ['PG', 'SE', 'TK'] : ['TG', 'RM', 'GS'])) {
        let b = []; try { b = (await H().book(k)) || []; } catch (e) { b = []; }
        for (const sec of b) {
          const x = sec.x || '', c = x.match(/KV Challenge \| ([^\n(]*)/); if (!c) continue;
          const n = nn(sec.s); if (!n || m.has(n)) continue;
          m.set(n, { cr: crN(c[1]), name: String(sec.s || '').replace(/^\d+\.\s*/, '').trim(), god: GODCH.test(sec.c || ''), star: /star-eater/i.test(sec.c || ''), floor: /nine floors/i.test(sec.c || '') });
        }
      }
      return m;
    })().catch(() => new Map());
    return IDX[w];
  }
  function foeLook(idx, name) {
    if (!idx || !idx.size) return null;
    const n = nn(name), b = n.replace(/ \d+$/, '');
    return idx.get(n) || idx.get(b) || idx.get(b.replace(/^the /, '')) || idx.get('the ' + b) || null;
  }
  /* Claude Duet, 2026-12-24 (polish pass; Grok's audit): a win lists its foes joined by ', ', and some bosses have a comma in
     their name ("Prima Diva, the Last Popstar"), so pieces that make a name in the books are joined back together */
  function splitFoes(v, idx) {
    const t = String(v || '').split(', '), out = [];
    for (let i = 0; i < t.length; i++) {
      let hit = 0; if (idx && idx.size) for (let j = Math.min(t.length, i + 4); j > i + 1; j--) if (foeLook(idx, t.slice(i, j).join(', '))) { hit = j; break; }
      if (hit) { out.push(t.slice(i, hit).join(', ')); i = hit - 1; } else out.push(t[i]);
    }
    return out;
  }
  function foeStats(wins, idx) {
    const r = { cr: 0, foe: '', gods: 0, star: 0, fb: 0 };
    for (const e of wins) for (const nm of splitFoes(e.v, idx)) {
      const f = foeLook(idx, nm); if (!f) continue;
      if (f.cr > r.cr) { r.cr = f.cr; r.foe = f.name; }
      if (f.god) r.gods++; if (f.star) r.star++; if (f.floor) r.fb++;
    }
    return r;
  }

  /* the Codex (Jonathan, 2026-12-18: "Also want a “codex” of all the monsters you've slain and recipes made"):
     each run keeps mon { key: { n name, k kills, f first, l last, cr, g god, b floor boss } } from its 'win' events,
     rec { recipe: times made } and kn [recipes known] from its heroes' crafting journals. Runs are summed in codexAll(). */
  const foeBase = nm => String(nm || '').trim().replace(/\s+\d+$/, '');
  const minT = (a, b) => (a && b) ? Math.min(a, b) : (a || b || 0);
  function codexRun(wins, team, w, idx) {
    const mon = {};
    for (const e of wins) for (const nm0 of splitFoes(e.v, idx)) {
      const nm = foeBase(nm0), f = foeLook(idx, nm), key = nn(f ? f.name : nm); if (!key) continue;
      const m = mon[key] || (mon[key] = { n: (f && f.name) || nm, k: 0, f: e.ts || 0, l: e.ts || 0, w, cr: f ? f.cr : 0, g: !!(f && f.god), b: !!(f && f.floor) });
      m.k++; if (e.ts) { m.f = Math.min(m.f || e.ts, e.ts); m.l = Math.max(m.l || 0, e.ts); }
    }
    const rec = {}, kn = new Set();
    for (const c of team || []) {
      const k = c.craft || {};
      for (const [n, x] of Object.entries(k.made || {})) rec[n] = (rec[n] || 0) + (+x || 0);
      for (const n of (Array.isArray(k.known) ? k.known : [])) kn.add(String(n));
    }
    return { mon, rec, kn: [...kn].slice(0, 400) };
  }

  /* ---------- one run, summed up from the saved game ---------- */
  const modeOf = g => { const gm = H().gmode; return gm ? gm(g) : (g && g.mode) || 'CORE'; };
  const kindOf = g => g.type === 'god' ? 'god' : g.hero ? 'hero' : g.dm && g.dm.type === 'ai' ? 'party' : 'dm';
  function mine(g, u) {
    if (!g || !g.id) return false;
    if (g.type === 'god') return !g.owner || g.owner === u;
    return g.owner === u || (g.chars || []).some(c => c.ctrl === u) || !!(g.dm && g.dm.uid === u);
  }
  /* Claude Duet, 2026-12-22 (content round 2): named sets for achievements (the Long Road and Broken Seasons monsters,
     Trophy Craft and Item Fusions recipes, the hunting quests). Names are matched without case or punctuation. */
  const nq = x => String(x || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const SETS = {
    // Claude Duet, 2026-12-23: Trophy Pairings and Field Fusions (c_03g, c_03h, c_03i)
    tpair: ["Mall marshal's kit", "Glitchlight lantern", "Mask of a hundred faces", "Reactor cradle", "Plague-proof breather", "Screamer's stack", "Ghost-signal ring", "Bargain-breaker's folio", "Skyrunner engine", "Showrunner's clipboard", "Warden's hunting visor", "Queen's war stinger", "Memory spike", "Studio rig", "Fate engine", "Titan battery", "Twin forge heart", "Null veil", "Dream loop collar", "Tyrant's twin crown", "General's ghost standard", "Tide-walker's mantle", "Fox court veil", "Plague crow banner", "Thorn garden heart", "Shadestalker shroud", "Clear mirror of the heart", "Phoenix lute", "Staff of a hundred springs", "Void-silk mantle", "Board of fate", "Heaven's weather fan", "Jiao King's regalia", "Colossus blade heart", "Hollow prism pearl"],
    ffuse: ["Pathfinder's pole", "Camp in a sack", "Feast pot", "Trap-layer's kit", "Signal lantern", "Wasteland feast", "Grand traveller's pack", "Climber's rig", "Smuggler's lockbox", "Disguise trunk", "Busker's rig", "Firebomb cluster", "Artisan's grand case", "Master's tool roll", "Rad-proof field kit", "Field alchemy case", "Travelling library", "Scav's survey kit", "Medic's mixed draught", "Elixir of the deep", "Explorer's chart case", "Sect banquet", "Wanderer's guqin set", "Herb-gatherer's field case", "Breakthrough cauldron draught", "Talisman string"],
    // Claude Duet, 2026-12-23: the named Grand Fusions (books/src/c_03f_grand_fusions.md)
    gfuse: ['Flame-loaded shortbow', 'Shock-bolt crossbow', 'Twinned shortsword', 'Rad-shell pipe launcher', 'Three-in-one polearm', "Field surgeon's satchel", 'Storm-volley longbow', 'Prism arrows', 'Bristling rig armor', 'Railstorm rifle', "Bombardier's bandolier", 'Arsenal blade', 'Siege thrower', 'Paragon of the Wasteland',
      'Cinnabar-fire shortbow', 'Thunder-needle blowgun', 'Twin-dragon swords', 'Venom-rain sling', 'Nine-ring polearm', 'Herbal blade satchel', 'Thunder-cloud longbow', 'Five-element arrows', 'Thousand-blade armor', 'Heaven-thunder crossbow', 'Talisman bandolier', 'Arsenal of the sect', 'Mountain-splitting siege bow', 'Nine Heavens executioner',
      "Scrapstorm reaver", "Gridbreaker maul", "Overcharge halberd", "Wreckyard warbow", "Dreadnought cleaver", "Rad-rain pike", "Hellforge siege crossbow", "Iron tempest", "Cataclysm engine blade", "Starfall greatbow", "Primeval codebreaker", "Last light of the Old World", "Titan's verdict", "Rift-eater glaive", "Sundered-sky hammer", "Ten-ton thunder", "Ironclad apocalypse", "Ashen crown blade", "Worldline severer", "Omega arsenal", "Thousand-li reaver", "Mountain-cleaving maul", "Nine-dragon halberd", "Cloud-piercing warbow", "Heaven-shaking cleaver", "Venom-sea pike", "Five-thunder crossbow", "Iron typhoon", "Star-forged blade", "Falling-star greatbow", "Primordial chaos blade", "Last light of the Primal Age", "Heaven's verdict", "Void-devouring glaive", "Sky-sundering hammer", "Ten-thousand-catty thunder", "Celestial ruin", "Ashen lotus blade", "Fate-severing sword", "Arsenal of the Nine Heavens"],
    roadT: ['Wire Wraith', 'Tollgate Sentry', 'Smog Hulk', 'Chrome Jackal Packlord', 'Billboard Siren', 'Furnace Crawler', 'Satellite Wreck Wyrm', 'Grid Leviathan'],
    roadP: ['Moss-Tail Fox Spirit', 'Bamboo Viper Brood', 'Lotus Pond Toad', 'Ironfeather Hawk', 'Paper Lantern General', 'Thunder-Hoof Ox King', 'Nine-Coil River Serpent', 'Cloud-Swallowing Whale'],
    seasT: ['Scrap Pigeon Flock', 'Riot Shield Husk', 'Cathedral Pipe Wraith', 'Rust Mammoth', 'Highway Juggernaut', 'Archive Lich'],
    seasP: ['Paper Kite Imp', 'Stone Lion Guardian', 'Ink-Wash Tiger', 'Hundred-Arm Mountain Ape', 'Thousand-Year Banyan Spirit', 'Eclipse Firebird'],
    trophy: ['Dial-tone charm', 'Toll-punch knuckles', 'Smog-lung rebreather', 'Grille-jaw gauntlet', 'Slogan visor', 'Crucible-heart hammer', 'Solar-wing glider', 'Substation-heart core', 'Moss fox-tail brush', 'Green-venom needles', 'Toad-pearl charm', 'Knife-plume fan', 'Funeral-lantern staff', 'Thunder-horn warhorn', 'Ninth-coil scale armor', 'Drifting-mountain moss cloak', 'Tin-beak sling', 'Riot-shield buckler', 'Organ-pipe flute', 'Tusk-cap maul', 'Juggernaut wheel shield', 'Backup-drive circlet', 'Kite-face mask', 'Stone-pearl amulet', 'Ink-stone brush', 'Bell-stone gauntlets', 'Heartwood staff', 'Black-sun ash pill'],
    ifuse: ['Shock flail', 'Riot hubcap shield', 'Flamer glaive', 'Fire-and-smoke grenade', 'Camp sentry drone', 'Geiger goggles', 'Tire-scale armor', 'Grapple drone', 'Meteor rope dart', 'Peach-wood fan sword', 'Talisman ink bomb', 'Whistling storm repeater', 'Wok-and-cleaver set', 'Banner of the calm sect', 'Flame-crow chain whip', "Pilgrim's lantern compass", 'Lead-lined poncho', 'Flashlight helmet', 'Static grapple', 'Patch drone', 'Calm-mind meditation mat', 'Lucky cat compass', 'Lantern raft', 'Door-ward bell']
  };
  const SETN = Object.fromEntries(Object.entries(SETS).map(([k, L]) => [k, new Set(L.map(nq))]));
  const HUNTQ = new Set(["The Toll Road Home", "Smoke Over the Refinery", "Don't Look at the Billboard", "Slag Road", "The Wyrm in the Dish", "Lights Out, City Wide", "Foxfire on the Shrine Road", "The Toad Who Ate the Ferryman", "The General's Last Muster", "Thunder on the Steppe", "Where the River Bends Nine Times", "The Drifting Mountain Is Sinking", "Pigeons Over the Overpass", "The Riot That Never Ended", "The Organ Plays at Midnight", "Tracks in the Snow", "Stop the Truck", "The Library Remembers", "The Kite Thief", "The Lion Wakes", "The Tiger Left the Painting", "The Ape on the Pagoda", "The Village in the Tree", "Under a Black Sun"].map(nq));
  const isDead = c => (c.conds || []).some(x => /^dead$/i.test(String(x)));
  function summarize(g, u, idx) {
    const god = g.type === 'god', k = kindOf(g), ev = (g.stats && g.stats.ev) || [];
    const by = t => ev.filter(e => e.t === t), add = a => a.reduce((x, e) => x + (+e.v || 0), 0);
    const all = god ? (g.parties || []).flatMap(p => p.chars || []) : (g.chars || []);
    const mineC = god ? [] : all.filter(c => c.ctrl === u);
    const ret = god ? [] : (g.retired || []).filter(c => c && (c.ctrl === u || c.ctrl === 'ai' || k === 'hero')); // Claude Duet, 2026-12-21: retired heroes (app/legacy.js)
    const heroes = (k === 'hero' ? all.filter(c => c.name === g.hero) : mineC).concat(ret).slice(0, 8);
    const team = god ? [] : all;
    const r = {
      id: g.id, title: String(g.title || 'Untitled').slice(0, 80), k, w: g.world === 'P' ? 'P' : 'T', m: modeOf(g),
      at: g.created || Date.now(), last: g.updated || Date.now(),
      played: god ? (+g.turnNo || 0) > 0 : !!String(g.summary || '').trim() || ev.length > 0, // Claude Duet, 2026-12-26 (fresh tester 4): "Both Sides of the Veil" and "Survivor" unlocked when the worlds were only created; a run counts once it has been played
      fights: by('win').length, foes: by('win').reduce((x, e) => x + (+e.n || 0), 0), lost: by('lose').length,
      dmg: god ? 0 : add(by('dmg')), heal: god ? 0 : add(by('heal')), downs: god ? 0 : by('dmg').reduce((x, e) => x + (+e.down || 0), 0),
      deaths: team.filter(isDead).length, loot: god ? 0 : by('loot').length,
      hach: god ? by('ach').length : team.reduce((x, c) => x + (c.ach || []).length, 0),
      crafted: team.reduce((x, c) => x + Object.values((c.craft && c.craft.made) || {}).reduce((a, b) => a + (+b || 0), 0), 0),
      clv: team.reduce((x, c) => Math.max(x, +(c.craft && c.craft.lv) || 0), 0),
      qfine: team.reduce((x, c) => { const q = (c.craft && c.craft.qual) || {}; return x + (+q.Fine || 0) + (+q.Masterwork || 0) + (+q.Exquisite || 0); }, 0), // Claude Duet, 2026-12-22: Fine or better made
      qmw: team.reduce((x, c) => { const q = (c.craft && c.craft.qual) || {}; return x + (+q.Masterwork || 0) + (+q.Exquisite || 0); }, 0),
      qex: team.reduce((x, c) => x + (+((c.craft && c.craft.qual) || {}).Exquisite || 0), 0),
      maps: Object.keys((g.explore && g.explore.maps) || {}).length, seen: Object.keys((g.explore && g.explore.seen) || {}).length,
      floor: modeOf(g) === 'DIVE' ? (+(g.dive && g.dive.floor) || 1) : 0,
      qdone: (Array.isArray(g.quests) ? g.quests : []).filter(q => q && q.state === 'done').length, // Claude Duet, 2026-12-22 (content round 2): quests finished
      bb: +((g.beasts || {}).nb) || 0, bf: +((g.beasts || {}).nf) || 0, bff: +((g.beasts || {}).nff) || 0, bbond: +((g.beasts || {}).mb) || 0, // Claude Duet, 2026-12-24: Beastbinding (app/beasts.js)
      qhunt: (Array.isArray(g.quests) ? g.quests : []).filter(q => q && q.state === 'done' && (/Hunts on the Long Road/i.test(q.chapter || '') || HUNTQ.has(nq(q.title)))).length,
      lv: (heroes.length ? heroes : team).reduce((x, c) => Math.max(x, +c.level || 0), 0),
      heroes: heroes.map(c => ({ n: String(c.name || '').slice(0, 40), race: c.race || '', cls: c.cls || '', sub: c.sub || '', lv: +c.level || 1, dead: isDead(c), ach: (c.ach || []).slice(0, 30).map(a => String(a).slice(0, 60)), px: c.px || null, ret: !!c.retired, sc: (c.scars || []).slice(0, 3), sk: (c.skills || []).slice(0, 2) }))
    };
    if (!god) Object.assign(r, foeStats(by('win'), idx), codexRun(by('win'), team, r.w, idx));
    if (god) Object.assign(r, {
      turns: +g.turnNo || 0, parties: (g.parties || []).length, fallen: (g.parties || []).filter(p => p.status === 'fallen').length,
      majors: by('major').length, rulings: by('ruling').length, powers: by('power').length, tpk: by('tpk').length,
      deals: by('contract').filter(e => /^done/.test(e.v || '')).length, done: !!g.done
    });
    return r;
  }
  const MAXK = ['bb', 'bf', 'bff', 'bbond', 'qdone', 'qhunt', 'qfine', 'qmw', 'qex', 'seen', 'cr', 'gods', 'star', 'fb', 'fights', 'foes', 'lost', 'dmg', 'heal', 'downs', 'deaths', 'loot', 'hach', 'crafted', 'clv', 'maps', 'floor', 'lv', 'turns', 'parties', 'fallen', 'majors', 'rulings', 'powers', 'tpk', 'deals'];
  function merge(old, nu) {
    if (!old) return nu;
    const r = Object.assign({}, old, nu);
    for (const k of MAXK) if (old[k] != null || nu[k] != null) r[k] = Math.max(+old[k] || 0, +nu[k] || 0);
    r.done = !!(old.done || nu.done);
    if ((+old.cr || 0) > (+nu.cr || 0)) r.foe = old.foe;
    const hs = new Map((old.heroes || []).map(h => [h.n, h]));
    for (const h of nu.heroes || []) { const o = hs.get(h.n); hs.set(h.n, o ? Object.assign({}, h, { lv: Math.max(o.lv || 1, h.lv || 1), dead: h.dead, ach: h.ach.length >= (o.ach || []).length ? h.ach : o.ach, ret: !!(o.ret || h.ret), sc: (h.sc || []).length >= (o.sc || []).length ? h.sc : o.sc, sk: (h.sk || []).length ? h.sk : o.sk }) : h); }
    r.heroes = [...hs.values()].slice(0, 8);
    if (old.mon || nu.mon) {
      const m = Object.assign({}, old.mon || {});
      for (const [k, v] of Object.entries(nu.mon || {})) { const o = m[k]; m[k] = o ? Object.assign({}, v, { k: Math.max(o.k || 0, v.k || 0), f: minT(o.f, v.f), l: Math.max(o.l || 0, v.l || 0), cr: Math.max(o.cr || 0, v.cr || 0) }) : v; }
      r.mon = m;
    }
    if (old.rec || nu.rec) { const m = Object.assign({}, old.rec || {}); for (const [k, v] of Object.entries(nu.rec || {})) m[k] = Math.max(+m[k] || 0, +v || 0); r.rec = m; }
    if (old.kn || nu.kn) r.kn = [...new Set([...(old.kn || []), ...(nu.kn || [])])].slice(0, 400);
    return r;
  }

  /* every run's codex summed, plus recipes other code reported through recordRecipe() (P.cx) */
  function codexAll(p) {
    const mon = {}, rec = {};
    for (const r of Object.values(p.runs || {})) {
      for (const [k, v] of Object.entries(r.mon || {})) { const o = mon[k]; mon[k] = o ? Object.assign({}, o, { k: o.k + (v.k || 0), f: minT(o.f, v.f), l: Math.max(o.l || 0, v.l || 0), cr: Math.max(o.cr || 0, v.cr || 0), runs: o.runs + 1, w: o.w === v.w ? o.w : 'TP' }) : Object.assign({}, v, { runs: 1 }); }
      for (const [n, x] of Object.entries(r.rec || {})) { const o = rec[n] || (rec[n] = { n, made: 0, how: 'made' }); o.made += +x || 0; }
      for (const n of r.kn || []) if (!rec[n]) rec[n] = { n, made: 0, how: 'learned' };
    }
    for (const [n, v] of Object.entries(p.cx || {})) { const o = rec[n] || (rec[n] = { n, made: 0, how: v.how || 'learned' }); if (!o.made && v.how) o.how = v.how; o.made = Math.max(o.made, +v.made || 0); o.at = v.at; o.from = v.from; }
    return { mon, rec };
  }
  /* The hook for crafting, salvage and Combine (they can call it, or send the event, so load order doesn't matter):
       gocProfile.recordRecipe(name, { how: 'made' | 'learned' | 'salvage' | 'combine', from: 'what it came from', made: 1 })
       window.dispatchEvent(new CustomEvent('goc:recipe', { detail: { name, how, from } }))
     It adds the recipe to the player's Codex (P.cx), across every run. Recipes made at the bench are also picked up
     from each hero's crafting journal (c.craft.made, c.craft.known) when the game saves, so the bench needs no call. */
  function recordRecipe(name, o) {
    name = String(name || '').trim().slice(0, 80); if (!name) return;
    o = o || {};
    load().then(() => {
      P.cx = P.cx && typeof P.cx === 'object' ? P.cx : {};
      const e = P.cx[name] || (P.cx[name] = { how: 'learned', at: Date.now(), made: 0 });
      const how = ['made', 'learned', 'salvage', 'combine'].includes(o.how) ? o.how : e.how;
      if (o.how === 'made' || o.how === 'combine') e.made = (+e.made || 0) + (+o.made || 1);
      e.how = how; if (o.from) e.from = String(o.from).slice(0, 80); e.last = Date.now();
      check(false); save(); if (document.getElementById('pfSheetBody')) draw();
    }).catch(() => {});
  }
  try { W.addEventListener('goc:recipe', e => { const d = (e && e.detail) || {}; recordRecipe(d.name, Object.assign({}, d, { how: d.how === 'invented' ? 'combine' : d.how === 'discovered' ? 'learned' : d.how })); }); } catch (e) {} // Claude Duet, 2026-12-23: the bench says 'invented' and 'discovered'
  try { W.addEventListener('goc:fusion', () => { load().then(() => { check(false); save(); }).catch(() => {}); }); } catch (e) {} // Claude Duet, 2026-12-22: fusion achievements unlock when found

  /* ---------- totals over every run ---------- */
  function totals(p) {
    const R = Object.values(p.runs || {}), T = { runs: R.length, kind: {}, world: {}, wm: {}, floorW: { T: 0, P: 0 }, lvW: { T: 0, P: 0 }, lvM: {}, worlds: 0 };
    for (const k of ['fights', 'foes', 'lost', 'dmg', 'heal', 'downs', 'deaths', 'loot', 'hach', 'crafted', 'maps', 'majors', 'rulings', 'powers', 'tpk', 'deals', 'turns', 'qdone', 'qhunt', 'qfine', 'qmw', 'qex', 'bb', 'bf', 'bff']) T[k] = R.reduce((x, r) => x + (+r[k] || 0), 0);
    T.bbond = R.reduce((x, r) => Math.max(x, +r.bbond || 0), 0); // Claude Duet, 2026-12-24: Beastbinding
    T.lv = R.reduce((x, r) => Math.max(x, +r.lv || 0), 0); T.clv = R.reduce((x, r) => Math.max(x, +r.clv || 0), 0);
    T.godDone = R.filter(r => r.k === 'god' && r.done).length; T.heroDead = R.reduce((x, r) => x + (r.heroes || []).filter(h => h.dead).length, 0);
    for (const r of R) {
      if (r.played === false) continue;
      T.kind[r.k] = (T.kind[r.k] || 0) + 1; T.world[r.w] = (T.world[r.w] || 0) + 1; T.wm[r.w + '|' + r.m] = (T.wm[r.w + '|' + r.m] || 0) + 1;
      if (r.m === 'DIVE') T.floorW[r.w] = Math.max(T.floorW[r.w], +r.floor || 0);
      T.lvW[r.w] = Math.max(T.lvW[r.w], +r.lv || 0); T.lvM[r.m] = Math.max(T.lvM[r.m] || 0, +r.lv || 0);
      if (r.k === 'god') T.worlds++;
    }
    T.seenW = { T: 0, P: 0 }; T.fbW = { T: 0, P: 0 }; T.lvWM = {}; T.cr = 0; T.foe = ''; T.gods = 0; T.star = 0;
    for (const r of R) {
      T.seenW[r.w] += +r.seen || 0; T.fbW[r.w] += +r.fb || 0; T.gods += +r.gods || 0; T.star += +r.star || 0;
      if ((+r.cr || 0) > T.cr) { T.cr = +r.cr; T.foe = r.foe || ''; }
      const km = r.w + '|' + r.m; T.lvWM[km] = Math.max(T.lvWM[km] || 0, +r.lv || 0);
    }
    { const cx = codexAll(p); T.kinds_slain = Object.keys(cx.mon).length; T.recipes = Object.keys(cx.rec).length; }
    T.combos = Object.keys(T.wm).length; T.kinds = Object.keys(T.kind).length;
    { const cx = codexAll(p), mons = new Set(Object.entries(cx.mon).map(([k, v]) => nq((v && v.n) || k))), made = new Set(Object.entries(cx.rec).filter(([, v]) => (+(v && v.made) || 0) > 0).map(([k, v]) => nq((v && v.n) || k)));
      const cnt = (S, have) => [...S].filter(n => have.has(n)).length; // Claude Duet, 2026-12-22 (content round 2)
      T.roadT = cnt(SETN.roadT, mons); T.roadP = cnt(SETN.roadP, mons); T.seasT = cnt(SETN.seasT, mons); T.seasP = cnt(SETN.seasP, mons);
      T.trophy = cnt(SETN.trophy, made); T.ifuse = cnt(SETN.ifuse, made); T.gfuse = cnt(SETN.gfuse, made); T.tpair = cnt(SETN.tpair, made); T.ffuse = cnt(SETN.ffuse, made); { const inv = Object.entries(cx.rec).filter(([, v]) => v && (+v.made || 0) > 0).map(([k, v]) => String((v && v.n) || k)).filter(n => !['gfuse', 'ffuse', 'tpair', 'trophy', 'ifuse'].some(k => SETN[k] && SETN[k].has(nq(n)))); T.inv9 = inv.filter(n => /^(Grand|Paragon) /.test(n)).length; T.inv16 = inv.filter(n => /^Paragon /.test(n)).length; } }
    { const F = Object.values(p.fu || {}); T.fus = F.length; T.fusS = F.filter(e => e && e.spell).length; T.fusL = new Set(F.filter(e => e && e.legend).map(e => e.n)).size; T.fusT = F.reduce((x, e) => Math.max(x, +(e && e.tier) || 0), 0); T.fus3 = F.filter(e => e && e.spell && +e.count >= 3).length; T.fus4 = F.filter(e => e && e.spell && +e.count >= 4).length; } // Claude Duet, 2026-12-22: fusion achievements
    T.tut = !!p.tut; T.avatar = !!p.av;
    return T;
  }

  /* ---------- player achievements: [id, icon, name, what earns it, group, progress(T) -> [have, need]] ---------- */
  const one = v => [v ? 1 : 0, 1];
  const ACH = [
    ['tut', '🎓', 'First Lesson', 'Finish the tutorial.', 'Getting started', T => one(T.tut)],
    ['face', '🪞', 'A Face in the Ash', 'Make your player avatar.', 'Getting started', T => one(T.avatar)],
    ['run1', '🚪', 'Out of the Bunker', 'Start your first run in any mode.', 'Getting started', T => [T.runs, 1]],
    ['win1', '⚔️', 'First Blood', 'Win your first fight.', 'Getting started', T => [T.fights, 1]],
    ['ageT', '⚙️', 'Child of the Machine', 'Play a run in the Machine Age.', 'Stories', T => [T.world.T || 0, 1]],
    ['ageP', '🌿', 'Child of the Wilds', 'Play a run in the Primal Age.', 'Stories', T => [T.world.P || 0, 1]],
    ['ages', '🌗', 'Both Sides of the Veil', 'Play runs in both ages.', 'Stories', T => [(T.world.T ? 1 : 0) + (T.world.P ? 1 : 0), 2]],
    ['lvT', '🔩', 'Iron Legend', 'Take a hero to level 10 in the Machine Age.', 'Stories', T => [Math.min(T.lvW.T, 10), 10]],
    ['lvP', '🍃', 'Legend of the Old Growth', 'Take a hero to level 10 in the Primal Age.', 'Stories', T => [Math.min(T.lvW.P, 10), 10]],
    ['explT5', '🔦', 'Wasteland Scout', 'Explore 5 places in the Machine Age.', 'Stories', T => [Math.min(T.seenW.T, 5), 5]],
    ['explT15', '📡', 'Mapper of the Ruins', 'Explore 15 places in the Machine Age.', 'Stories', T => [Math.min(T.seenW.T, 15), 15]],
    ['explP5', '🥾', 'Path Finder', 'Explore 5 places in the Primal Age.', 'Stories', T => [Math.min(T.seenW.P, 5), 5]],
    ['explP15', '🏞️', 'Walker of the Old Growth', 'Explore 15 places in the Primal Age.', 'Stories', T => [Math.min(T.seenW.P, 15), 15]],
    ['mCORE', '🏕️', 'Survivor', 'Play a Classic run.', 'Modes', T => [(T.wm['T|CORE'] || 0) + (T.wm['P|CORE'] || 0), 1]],
    ['mASC', '📈', 'Ascendant', 'Play an Ascension run.', 'Modes', T => [(T.wm['T|ASC'] || 0) + (T.wm['P|ASC'] || 0), 1]],
    ['mDIVE', '🕳️', 'Into the Depths', 'Play a Dungeon Dive run.', 'Modes', T => [(T.wm['T|DIVE'] || 0) + (T.wm['P|DIVE'] || 0), 1]],
    ['all6', '🧭', 'Every Road Walked', 'Play all three modes in both ages.', 'Modes', T => [T.combos, 6]],
    ['ascT', '📈', 'Hunter Rising', 'Take a hero to level 5 in a Machine Age Ascension run.', 'Modes', T => [Math.min(T.lvWM['T|ASC'] || 0, 5), 5]],
    ['ascP', '🌠', 'First Breakthrough', 'Take a hero to level 5 in a Primal Age Ascension run.', 'Modes', T => [Math.min(T.lvWM['P|ASC'] || 0, 5), 5]],
    ['dive5T', '🎥', 'Prime Time', 'Reach floor 5 of the Grand Descent (Machine Age Dive).', 'Modes', T => [Math.min(T.floorW.T, 5), 5]],
    ['dive9T', '🏆', 'Season Finale', 'Reach floor 9 of the Grand Descent.', 'Modes', T => [Math.min(T.floorW.T, 9), 9]],
    ['dive5P', '🏯', 'Halfway to Heaven', 'Reach floor 5 of the Tower of Nine Heavens (Primal Age Dive).', 'Modes', T => [Math.min(T.floorW.P, 5), 5]],
    ['dive9P', '☁️', 'Ninth Heaven', 'Reach floor 9 of the Tower of Nine Heavens.', 'Modes', T => [Math.min(T.floorW.P, 9), 9]],
    ['kHero', '🛡️', 'Main Character', 'Play a Single Player run.', 'Ways to play', T => [T.kind.hero || 0, 1]],
    ['kParty', '🗡️', 'Party Leader', 'Play a Party mode run.', 'Ways to play', T => [T.kind.party || 0, 1]],
    ['kDm', '🎭', 'Behind the Screen', 'Run a game as the Dungeon Master.', 'Ways to play', T => [T.kind.dm || 0, 1]],
    ['kGod', '🌌', 'Eye Above', 'Watch over a world in World or Pantheon mode.', 'Ways to play', T => [T.kind.god || 0, 1]],
    ['kAll', '🎲', 'Every Seat at the Table', 'Play all four ways: Single Player, Party, DM, and World or Pantheon.', 'Ways to play', T => [T.kinds, 4]],
    ['lv5', '⭐', 'Seasoned', 'Take a hero to level 5.', 'Heroes', T => [Math.min(T.lv, 5), 5]],
    ['lv10', '🌟', 'Veteran', 'Take a hero to level 10.', 'Heroes', T => [Math.min(T.lv, 10), 10]],
    ['lv20', '👑', 'Legend of the Cataclysm', 'Take a hero to level 20.', 'Heroes', T => [Math.min(T.lv, 20), 20]],
    ['hach10', '🎖️', 'Crowd Pleaser', 'Your heroes earn 10 achievements in their stories.', 'Heroes', T => [Math.min(T.hach, 10), 10]],
    ['down1', '🤕', 'Knocked Flat', 'A hero of yours drops to 0 hit points.', 'Heroes', T => [Math.min(T.downs, 1), 1]],
    ['dead1', '🕯️', 'Remembered', 'Have a hero die in a fight.', 'Heroes', T => [Math.min(Math.max(T.heroDead, T.deaths), 1), 1]],
    ['win10', '🥊', 'Brawler', 'Win 10 fights.', 'Battle', T => [Math.min(T.fights, 10), 10]],
    ['win50', '⚡', 'Warlord', 'Win 50 fights.', 'Battle', T => [Math.min(T.fights, 50), 50]],
    ['foe100', '💀', 'Hundred Fallen', 'Defeat 100 foes.', 'Battle', T => [Math.min(T.foes, 100), 100]],
    ['foe500', '☄️', 'Walking Cataclysm', 'Defeat 500 foes.', 'Battle', T => [Math.min(T.foes, 500), 500]],
    ['cr1', '🐾', 'Monster Hunter', 'Defeat a foe of challenge 1 or higher.', 'Battle', T => [Math.min(T.cr, 1), 1]],
    ['cr5', '🦴', 'Beast Breaker', 'Defeat a foe of challenge 5 or higher.', 'Battle', T => [Math.min(T.cr, 5), 5]],
    ['cr10', '🗡️', 'Giant Slayer', 'Defeat a foe of challenge 10 or higher.', 'Battle', T => [Math.min(T.cr, 10), 10]],
    ['cr15', '🩸', 'Terror of Terrors', 'Defeat a foe of challenge 15 or higher.', 'Battle', T => [Math.min(T.cr, 15), 15]],
    ['cr20', '🐉', 'Mythbreaker', 'Defeat a foe of challenge 20 or higher.', 'Battle', T => [Math.min(T.cr, 20), 20]],
    ['god1', '⚡', 'Godslayer', 'Defeat a god in battle.', 'Battle', T => [Math.min(T.gods, 1), 1]],
    ['star1', '🌑', 'The Star Goes Out', 'Defeat the Star-Eater.', 'Battle', T => [Math.min(T.star, 1), 1]],
    ['fbT', '🎤', 'Showstopper', 'Defeat a floor boss of the Grand Descent (Machine Age Dive).', 'Modes', T => [Math.min(T.fbW.T, 1), 1]],
    ['fbP', '🏮', 'Tower Breaker', 'Defeat a floor boss of the Tower of Nine Heavens (Primal Age Dive).', 'Modes', T => [Math.min(T.fbW.P, 1), 1]],
    ['dmg1k', '🧱', 'Hard to Kill', 'Your parties take 1,000 damage and keep going.', 'Battle', T => [Math.min(T.dmg, 1000), 1000]],
    ['heal500', '🩹', 'Patch Job', 'Heal 500 hit points.', 'Battle', T => [Math.min(T.heal, 500), 500]],
    ['loot25', '🎒', 'Pack Rat', 'Find 25 pieces of loot.', 'Loot and crafting', T => [Math.min(T.loot, 25), 25]],
    ['loot100', '💰', 'Hoarder', 'Find 100 pieces of loot.', 'Loot and crafting', T => [Math.min(T.loot, 100), 100]],
    ['craft1', '🛠️', 'Bench Hand', 'Craft your first item.', 'Loot and crafting', T => [Math.min(T.crafted, 1), 1]],
    ['craft50', '⚒️', 'Master of the Bench', 'Craft 50 items.', 'Loot and crafting', T => [Math.min(T.crafted, 50), 50]],
    ['map1', '🗺️', 'Treasure Hunter', 'Hold an area\'s hidden map.', 'Loot and crafting', T => [Math.min(T.maps, 1), 1]],
    ['map5', '🧭', 'Cartographer', 'Hold 5 hidden maps.', 'Loot and crafting', T => [Math.min(T.maps, 5), 5]],
    ['rule10', '⚖️', 'Divine Judge', 'Rule on 10 judgments as a god.', 'World and Pantheon', T => [Math.min(T.rulings, 10), 10]],
    ['pow10', '🌩️', 'Hand of the God', 'Use your powers 10 times as a god.', 'World and Pantheon', T => [Math.min(T.powers, 10), 10]],
    ['major5', '📜', 'Witness to History', 'See 5 major moments in your worlds.', 'World and Pantheon', T => [Math.min(T.majors, 5), 5]],
    ['worlds3', '🌐', 'Many Heavens', 'Watch over 3 worlds.', 'World and Pantheon', T => [Math.min(T.worlds, 3), 3]],
    ['godEnd', '🌅', 'The Last Page', 'See a World or Pantheon campaign to its end.', 'World and Pantheon', T => [Math.min(T.godDone, 1), 1]],
    ['runs5', '🔁', 'Regular', 'Play 5 runs.', 'Dedication', T => [Math.min(T.runs, 5), 5]],
    ['runs25', '🔥', 'Devoted', 'Play 25 runs.', 'Dedication', T => [Math.min(T.runs, 25), 25]],
    ['cx10', '📖', 'Field Notes', 'Slay 10 different kinds of monster.', 'Codex', T => [Math.min(T.kinds_slain, 10), 10]],
    ['cx50', '📚', 'Bestiary', 'Slay 50 different kinds of monster.', 'Codex', T => [Math.min(T.kinds_slain, 50), 50]],
    ['rec10', '📜', 'Recipe Card', 'Make or learn 10 recipes.', 'Codex', T => [Math.min(T.recipes, 10), 10]],
    ['rec50', '🗒️', 'Cookbook of the Cataclysm', 'Make or learn 50 recipes.', 'Codex', T => [Math.min(T.recipes, 50), 50]],
    /* Claude Duet, 2026-12-22 (more content, batch 1): more tiers on stats the game already keeps, and a Fusions group */
    ['ages10', '🌓', 'Twice-Told Legend', 'Take a hero to level 10 in both ages.', 'Stories', T => [(T.lvW.T >= 10 ? 1 : 0) + (T.lvW.P >= 10 ? 1 : 0), 2]],
    ['expl30', '🛰️', 'Nothing Left Unmapped', 'Explore 30 places across both ages.', 'Stories', T => [Math.min(T.seenW.T + T.seenW.P, 30), 30]],
    ['dive9both', '🗼', 'Both Summits', 'Reach floor 9 of the Dive in both ages.', 'Modes', T => [(T.floorW.T >= 9 ? 1 : 0) + (T.floorW.P >= 9 ? 1 : 0), 2]],
    ['fb10', '🎬', 'Encore', 'Defeat 10 Dive floor bosses.', 'Modes', T => [Math.min(T.fbW.T + T.fbW.P, 10), 10]],
    ['asc10', '🌄', 'Ascended Twice Over', 'Take a hero to level 10 in an Ascension run in both ages.', 'Modes', T => [((T.lvWM['T|ASC'] || 0) >= 10 ? 1 : 0) + ((T.lvWM['P|ASC'] || 0) >= 10 ? 1 : 0), 2]],
    ['lv15', '💫', 'Paragon', 'Take a hero to level 15.', 'Heroes', T => [Math.min(T.lv, 15), 15]],
    ['hach50', '🏅', 'Living Legend', 'Your heroes earn 50 achievements in their stories.', 'Heroes', T => [Math.min(T.hach, 50), 50]],
    ['hach150', '🏆', 'Song of the Ages', 'Your heroes earn 150 achievements in their stories.', 'Heroes', T => [Math.min(T.hach, 150), 150]],
    ['down10', '🩼', 'Still Standing', 'Your heroes drop to 0 hit points 10 times and get back up.', 'Heroes', T => [Math.min(T.downs, 10), 10]],
    ['dead5', '⚱️', 'Hall of the Fallen', 'Have 5 heroes die in a fight.', 'Heroes', T => [Math.min(Math.max(T.heroDead, T.deaths), 5), 5]],
    ['win100', '🛡️', 'Centurion', 'Win 100 fights.', 'Battle', T => [Math.min(T.fights, 100), 100]],
    ['win250', '🏛️', 'Undying Legion', 'Win 250 fights.', 'Battle', T => [Math.min(T.fights, 250), 250]],
    ['foe1k', '🌋', 'Extinction Event', 'Defeat 1,000 foes.', 'Battle', T => [Math.min(T.foes, 1000), 1000]],
    ['dmg5k', '🪨', 'Unbreakable', 'Your parties take 5,000 damage and keep going.', 'Battle', T => [Math.min(T.dmg, 5000), 5000]],
    ['heal2k', '💚', 'Field Surgeon', 'Heal 2,000 hit points.', 'Battle', T => [Math.min(T.heal, 2000), 2000]],
    ['heal10k', '🌿', 'Saint of the Ash', 'Heal 10,000 hit points.', 'Battle', T => [Math.min(T.heal, 10000), 10000]],
    ['god3', '🌩️', 'Pantheon Breaker', 'Defeat 3 gods in battle.', 'Battle', T => [Math.min(T.gods, 3), 3]],
    ['god10', '🔱', 'Twilight of the Gods', 'Defeat 10 gods in battle.', 'Battle', T => [Math.min(T.gods, 10), 10]],
    ['star3', '🌒', 'Again, and Again', 'Defeat the Star-Eater 3 times.', 'Battle', T => [Math.min(T.star, 3), 3]],
    ['loot250', '🪙', 'Scrap Baron', 'Find 250 pieces of loot.', 'Loot and crafting', T => [Math.min(T.loot, 250), 250]],
    ['craft10', '🔨', 'Apprentice of the Bench', 'Craft 10 items.', 'Loot and crafting', T => [Math.min(T.crafted, 10), 10]],
    ['craft150', '🏭', 'Forge-Born', 'Craft 150 items.', 'Loot and crafting', T => [Math.min(T.crafted, 150), 150]],
    ['craft500', '♨️', 'Thousand Hammers', 'Craft 500 items.', 'Loot and crafting', T => [Math.min(T.crafted, 500), 500]],
    ['qfine1', '⭐', 'Fine Work', 'Craft a Fine item (crafting level 3, beat the DC by 5).', 'Loot and crafting', T => [Math.min(T.qfine || 0, 1), 1]],
    ['qmw1', '✨', "Maker's Mark", 'Craft a Masterwork item (crafting level 8).', 'Loot and crafting', T => [Math.min(T.qmw || 0, 1), 1]],
    ['qmw10', '🏅', 'Workshop Pride', 'Craft 10 Masterwork or Exquisite items.', 'Loot and crafting', T => [Math.min(T.qmw || 0, 10), 10]],
    ['qex1', '💎', 'Exquisite', 'Craft an Exquisite item (crafting level 14).', 'Loot and crafting', T => [Math.min(T.qex || 0, 1), 1]],
    ['clv10', '🧰', 'Journeyman Crafter', 'Raise a hero\'s crafting to level 10.', 'Loot and crafting', T => [Math.min(T.clv, 10), 10]],
    ['clv20', '💎', 'Grandmaster of the Bench', 'Raise a hero\'s crafting to level 20.', 'Loot and crafting', T => [Math.min(T.clv, 20), 20]],
    ['map10', '📍', 'Atlas of the Lost', 'Hold 10 hidden maps.', 'Loot and crafting', T => [Math.min(T.maps, 10), 10]],
    ['cx25', '📓', 'Hunter\'s Ledger', 'Slay 25 different kinds of monster.', 'Codex', T => [Math.min(T.kinds_slain, 25), 25]],
    ['cx100', '🦕', 'Keeper of the Bestiary', 'Slay 100 different kinds of monster.', 'Codex', T => [Math.min(T.kinds_slain, 100), 100]],
    ['rec25', '🍲', 'Recipe Box', 'Make or learn 25 recipes.', 'Codex', T => [Math.min(T.recipes, 25), 25]],
    ['rec100', '📕', 'Grand Grimoire', 'Make or learn 100 recipes.', 'Codex', T => [Math.min(T.recipes, 100), 100]],
    ['fu1', '✨', 'Two Become One', 'Fuse your first technique or spell.', 'Fusions', T => [Math.min(T.fus, 1), 1]],
    ['fu10', '🧬', 'Weaver of Arts', 'Find 10 different fusions.', 'Fusions', T => [Math.min(T.fus, 10), 10]],
    ['fu30', '🌀', 'Living Library', 'Find 30 different fusions.', 'Fusions', T => [Math.min(T.fus, 30), 30]],
    ['fuS1', '🔮', 'Spellweaver', 'Fuse two spells into one.', 'Fusions', T => [Math.min(T.fusS, 1), 1]],
    ['fuS10', '🌌', 'Loom of Stars', 'Find 10 different fused spells.', 'Fusions', T => [Math.min(T.fusS, 10), 10]],
    ['fuL1', '🌟', 'The Old Pairing', 'Find one of the known legendary pairings.', 'Fusions', T => [Math.min(T.fusL, 1), 1]],
    ['fuL10', '📿', 'Keeper of Pairings', 'Find 10 of the known legendary pairings.', 'Fusions', T => [Math.min(T.fusL, 10), 10]],
    ['fuT3', '🔺', 'Third Form', 'Fuse a technique or spell that is already a fusion (tier 3 or higher). Items on the crafting grid count elsewhere.', 'Fusions', T => [Math.min(T.fusT, 3), 3]],
    ['fuS3', '🧵', 'Third Thread', 'Weave three spells into one (School of Fusion, 10th level).', 'Fusions', T => [Math.min(T.fus3 || 0, 1), 1]],
    ['fuS4', '🪢', 'Four in One', 'Weave two woven spells together (School of Fusion, 14th level).', 'Fusions', T => [Math.min(T.fus4 || 0, 1), 1]],
    ['gf1', '🧩', 'Grand Fusion', 'Make one of the named Grand Fusions.', 'Fusions', T => [Math.min(T.gfuse || 0, 1), 1]],
    ['gf5', '🗜️', 'Master of the Big Grid', 'Make 5 different Grand Fusions.', 'Fusions', T => [Math.min(T.gfuse || 0, 5), 5]],
    ['tp1', '🏆', 'Paired Trophies', 'Fuse magic trophies into one of the Trophy Pairings.', 'Fusions', T => [Math.min(T.tpair || 0, 1), 1]],
    ['tp5', '👑', 'Hall of Pairings', 'Make 5 different Trophy Pairings.', 'Fusions', T => [Math.min(T.tpair || 0, 5), 5]],
    ['ff3', '🎒', 'Packed It All', 'Make 3 different Field Fusions.', 'Fusions', T => [Math.min(T.ffuse || 0, 3), 3]],
    ['ff10', '🧰', 'Quartermaster', 'Make 10 different Field Fusions.', 'Fusions', T => [Math.min(T.ffuse || 0, 10), 10]],
    ['inv9', '🔳', 'Grand Design', 'Invent something from 9 or more things on the grid.', 'Fusions', T => [Math.min(T.inv9 || 0, 1), 1]],
    ['inv16', '💠', 'Full Grid', 'Invent something from 16 or more things on the grid.', 'Fusions', T => [Math.min(T.inv16 || 0, 1), 1]],
    ['rule50', '🏛️', 'Throne of Judgment', 'Rule on 50 judgments as a god.', 'World and Pantheon', T => [Math.min(T.rulings, 50), 50]],
    ['pow50', '☄️', 'Wrath and Mercy', 'Use your powers 50 times as a god.', 'World and Pantheon', T => [Math.min(T.powers, 50), 50]],
    ['major25', '🖋️', 'Chronicler of Ages', 'See 25 major moments in your worlds.', 'World and Pantheon', T => [Math.min(T.majors, 25), 25]],
    ['worlds10', '🪐', 'Ten Thousand Heavens', 'Watch over 10 worlds.', 'World and Pantheon', T => [Math.min(T.worlds, 10), 10]],
    ['tpk1', '🥀', 'Grim Harvest', 'See a whole party fall in one of your worlds.', 'World and Pantheon', T => [Math.min(T.tpk, 1), 1]],
    ['deals10', '🤝', 'Broker of Fates', 'See 10 contracts finished in your worlds.', 'World and Pantheon', T => [Math.min(T.deals, 10), 10]],
    ['runs50', '♾️', 'Lifer', 'Play 50 runs.', 'Dedication', T => [Math.min(T.runs, 50), 50]],
    ['runs100', '🌞', 'Eternal Return', 'Play 100 runs.', 'Dedication', T => [Math.min(T.runs, 100), 100]],
    /* Claude Duet, 2026-12-22 (content round 2): hunts, trophies, item fusions and quests */
    ['roadT8', '🛣️', 'Warden of the Long Road', 'Slay all 8 Long Road monsters of the Machine Age.', 'Hunts and trophies', T => [Math.min(T.roadT, 8), 8]],
    ['roadP8', '🏮', 'Walker of the Long Road', 'Slay all 8 Long Road monsters of the Primal Age.', 'Hunts and trophies', T => [Math.min(T.roadP, 8), 8]],
    ['road16', '🗺️', 'Every Beast of the Road', 'Slay all 16 Long Road monsters, in both ages.', 'Hunts and trophies', T => [Math.min(T.roadT + T.roadP, 16), 16]],
    ['seasT6', '🍂', 'Season Breaker', 'Slay all 6 Broken Seasons monsters of the Machine Age.', 'Hunts and trophies', T => [Math.min(T.seasT, 6), 6]],
    ['seasP6', '🌸', 'Keeper of the Seasons', 'Slay all 6 Broken Seasons monsters of the Primal Age.', 'Hunts and trophies', T => [Math.min(T.seasP, 6), 6]],
    ['trophy1', '🏺', 'First Trophy', 'Make a piece of Trophy Craft gear.', 'Hunts and trophies', T => [Math.min(T.trophy, 1), 1]],
    ['trophy10', '🗿', 'Trophy Hall', 'Make 10 different pieces of Trophy Craft gear.', 'Hunts and trophies', T => [Math.min(T.trophy, 10), 10]],
    ['ifuse1', '🔗', 'Better Together', 'Make one of the named Item Fusions (Crafting, Item Fusions recipes, like a Shock flail). Your own free mixes from the grid do not count here.', 'Hunts and trophies', T => [Math.min(T.ifuse, 1), 1]],
    ['ifuse8', '⛓️', 'Master Joiner', 'Make 8 different named Item Fusions.', 'Hunts and trophies', T => [Math.min(T.ifuse, 8), 8]],
    ['bb1', '🐾', 'First Bond', 'Bind a beast you beat in a fight.', 'Hunts and trophies', T => [Math.min(T.bb || 0, 1), 1]],
    ['bb6', '🎒', 'Full Pouch', 'Bind 6 beasts.', 'Hunts and trophies', T => [Math.min(T.bb || 0, 6), 6]],
    ['bf1', '🧬', 'Beastfuser', 'Fuse two bound beasts into one.', 'Hunts and trophies', T => [Math.min(T.bf || 0, 1), 1]],
    ['bff1', '✦', 'Firstforged', 'Be the first on this device to fuse a pair of beasts.', 'Hunts and trophies', T => [Math.min(T.bff || 0, 1), 1]],
    ['bbond5', '💞', 'Bound for Life', 'Raise a beast to Bond 5.', 'Hunts and trophies', T => [Math.min(T.bbond || 0, 5), 5]],
    ['q1', '📌', 'Job Done', 'Finish a quest.', 'Hunts and trophies', T => [Math.min(T.qdone, 1), 1]],
    ['q10', '🧾', 'Fixer', 'Finish 10 quests.', 'Hunts and trophies', T => [Math.min(T.qdone, 10), 10]],
    ['q30', '📋', 'Name on Every Board', 'Finish 30 quests.', 'Hunts and trophies', T => [Math.min(T.qdone, 30), 30]],
    ['qh1', '🎯', 'Hunter for Hire', 'Finish a hunting quest.', 'Hunts and trophies', T => [Math.min(T.qhunt, 1), 1]],
    ['qh6', '🪓', 'Bounty Legend', 'Finish 6 hunting quests.', 'Hunts and trophies', T => [Math.min(T.qhunt, 6), 6]]
  ];
  const ACHBY = Object.fromEntries(ACH.map(a => [a[0], a]));
  /* collectibles (Jonathan, 2026-12-18: "some achievements unlock different backgrounds based on what you've explored or
     different borders ... based on the hardest monster/god you've killed"; cosmetic only, locked ones say how to earn them).
     [id, 'bg' (profile background, a book picture) or 'fr' (avatar frame), name, picture id or frame style, achievement] */
  const REW = [
    ['bg0', 'bg', 'Ashen Sky', 'ui/UI-007', ''],
    ['bgT', 'bg', 'The Day of Two Fires', 'MP-002', 'ageT'], ['bgP', 'bg', 'The Rootwood', 'PP-003', 'ageP'],
    ['bgNeon', 'bg', 'The Neon Wastes', 'MP-005', 'explT5'], ['bgWound', 'bg', 'The Sky-Wound', 'MP-012', 'explT15'],
    ['bgPeaks', 'bg', 'The Thousand Peaks', 'PP-002', 'explP5'], ['bgGrove', 'bg', 'The Sacred Grove', 'PP-011', 'explP15'],
    ['bgHunt', 'bg', 'Hunter Tiers', 'HH-002', 'ascT'], ['bgRealm', 'bg', 'Realms and Stages', 'CC-002', 'ascP'],
    ['bgK5', 'bg', 'Kitchen Stadium', 'GS-012', 'dive5T'], ['bgFin', 'bg', 'The Finale', 'GS-020', 'dive9T'],
    ['bgBanq', 'bg', 'The Imperial Banquet', 'TK-012', 'dive5P'], ['bgNinth', 'bg', 'The Ninth Heaven', 'TK-020', 'dive9P'],
    ['bgCity', 'bg', 'The Stopped City', 'MG-224', 'map5'], ['bgCore', 'bg', 'The God-Machine Core', 'MG-022', 'kGod'],
    ['bgJudg', 'bg', 'The Eye of Judgment', 'PG-033', 'godEnd'], ['bgLeg', 'bg', 'Act Four: Legends', 'MG-248', 'lv20'],
    ['bgAll', 'bg', 'Two Ages', 'MP-001', 'all6'],
    ['fr0', 'fr', 'Plain', 'plain', ''],
    ['frBr', 'fr', 'Bronze', 'bronze', 'cr1'], ['frSi', 'fr', 'Silver', 'silver', 'cr5'], ['frGo', 'fr', 'Gold', 'gold', 'cr10'],
    ['frCr', 'fr', 'Crimson', 'crimson', 'cr15'], ['frMy', 'fr', 'Mythic', 'mythic', 'cr20'],
    ['frGod', 'fr', 'Godslayer', 'godslayer', 'god1'], ['frStar', 'fr', 'Starless', 'starless', 'star1'],
    ['frNeon', 'fr', 'Spotlight', 'neon', 'fbT'], ['frJade', 'fr', 'Jade Lantern', 'jade', 'fbP'],
    ['frDice', 'fr', 'Every Seat', 'dice', 'kAll'],
    ['frCirc', 'fr', 'Circuit', 'circuit', 'lvT'],
    ['frBone', 'fr', 'Bone and Amber', 'bone', 'lvP'],
    ['frRule', 'fr', 'Rulebook', 'rule', 'rule10'],
    ['frEmber', 'fr', 'Ember', 'ember', 'dmg1k'],
    ['frLaurel', 'fr', 'Laurel', 'laurel', 'hach10'],
    /* name colours: how your player name looks on Home and your profile */
    ['nc0', 'nc', 'Plain', 'plain', ''],
    ['ncSteel', 'nc', 'Steel', 'steel', 'kHero'],
    ['ncBanner', 'nc', 'Banner Red', 'banner', 'kParty'],
    ['ncInk', 'nc', 'Storyteller Ink', 'ink', 'kDm'],
    ['ncDeep', 'nc', 'Deep Blue', 'deep', 'mDIVE'],
    ['ncAsc', 'nc', 'Ascendant Gold', 'asc', 'mASC'],
    ['ncHoard', 'nc', 'Hoard Gold', 'hoard', 'loot100'],
    ['ncForge', 'nc', 'Forge Orange', 'forge', 'craft50'],
    ['ncVictor', 'nc', 'Victor', 'victor', 'win50'],
    ['ncWorld', 'nc', 'Worldwalker', 'world', 'worlds3'],
    ['ncVet', 'nc', 'Veteran Silver', 'vet', 'runs25'],
    ['ncMend', 'nc', 'Mender Green', 'mend', 'heal500'],
    /* Claude Duet, 2026-12-22 (more content, batch 1): one cosmetic for each new achievement; looks only, never sold, never power */
    ['bgSkyW', 'bg', 'Sky-Wound over the Old Growth', 'PP-010', 'ages10'],
    ['bgSteppe', 'bg', 'The Storm Steppe', 'PP-004', 'expl30'],
    ['bgCrane', 'bg', 'The Crane of Nine Heavens', 'TK-021', 'dive9both'],
    ['bgEncore', 'bg', 'The Last Popstar', 'GS-017', 'fb10'],
    ['bgEye', 'bg', 'The Eye of the Storm', 'PG-022', 'asc10'],
    ['bgMaw', 'bg', 'The Maw in the Sky', 'MG-063', 'star3'],
    ['bgNebula', 'bg', 'The Anvil Nebula', 'PG-028', 'craft500'],
    ['bgChain', 'bg', 'The Chained Forge', 'MG-030', 'clv10'],
    ['bgChrome', 'bg', 'Chrome Dragon', 'MG-118', 'cx100'],
    ['bgMarket', 'bg', 'Rustmarket', 'MG-265', 'rec100'],
    ['bgLotus', 'bg', 'The Wheel Lotus', 'PG-021', 'fu30'],
    ['bgOrbit', 'bg', 'The Orbital Eye', 'MG-015', 'worlds10'],
    ['bgTree', 'bg', 'The Sacred Tree', 'PG-146', 'runs100'],
    ['frPara', 'fr', 'Paragon', 'paragon', 'lv15'],
    ['frUrn', 'fr', 'Ash Urn', 'urn', 'dead5'],
    ['frLegion', 'fr', 'Legion Iron', 'legion', 'win100'],
    ['frWall', 'fr', 'Shieldwall', 'shieldwall', 'win250'],
    ['frMagma', 'fr', 'Magma', 'magma', 'foe1k'],
    ['frGranite', 'fr', 'Granite', 'granite', 'dmg5k'],
    ['frHalo', 'fr', 'Halo', 'halo', 'heal10k'],
    ['frStorm', 'fr', 'Stormcrown', 'storm', 'god3'],
    ['frTwi', 'fr', 'Twilight', 'twilight', 'god10'],
    ['frGM', 'fr', 'Grandmaster', 'grandmaster', 'clv20'],
    ['frHelix', 'fr', 'Helix', 'helix', 'fu10'],
    ['frEclipse', 'fr', 'Eclipse', 'eclipse', 'fuS1'],
    ['frTwin', 'fr', 'Twin Stars', 'twinstar', 'fuL10'],
    ['frPrism', 'fr', 'Third Form', 'prism', 'fuT3'],
    ['ncLegend', 'nc', 'Living Legend', 'legend', 'hach50'],
    ['ncSong', 'nc', 'Song of Ages', 'song', 'hach150'],
    ['ncBruise', 'nc', 'Bruise Violet', 'bruise', 'down10'],
    ['ncSurgeon', 'nc', 'Surgeon Teal', 'surgeon', 'heal2k'],
    ['ncBaron', 'nc', 'Scrap Baron', 'baron', 'loot250'],
    ['ncCopper', 'nc', 'Apprentice Copper', 'copper', 'craft10'],
    ['ncAnvil', 'nc', 'Anvil Glow', 'anvil', 'craft150'],
    ['ncAtlas', 'nc', 'Atlas Blue', 'atlas', 'map10'],
    ['ncHunter', 'nc', 'Hunter Moss', 'hunter', 'cx25'],
    ['ncSaffron', 'nc', 'Saffron', 'saffron', 'rec25'],
    ['ncWeaver', 'nc', 'Weaver Violet', 'weaver', 'fu1'],
    ['ncStarloom', 'nc', 'Starloom', 'starloom', 'fuS10'],
    ['ncOldGold', 'nc', 'Old Gold', 'oldgold', 'fuL1'],
    ['ncThrone', 'nc', 'Throne Purple', 'throne', 'rule50'],
    ['ncWrath', 'nc', 'Wrath and Mercy', 'wrathmercy', 'pow50'],
    ['ncSepia', 'nc', 'Chronicle Sepia', 'sepia', 'major25'],
    ['ncGrave', 'nc', 'Grave Ash', 'grave', 'tpk1'],
    ['ncBroker', 'nc', 'Broker Jade', 'broker', 'deals10'],
    ['ncLifer', 'nc', 'Lifer Crimson', 'lifer', 'runs50'],
    /* Claude Duet, 2026-12-22 (content round 2) */
    ['bgRing', 'bg', 'The Ring Above the Rift Fields', 'MG-032', 'roadT8'],
    ['bgSwords', 'bg', 'The Valley of Ten Thousand Swords', 'PG-158', 'roadP8'],
    ['bgVault', 'bg', 'The Sunken Vault', 'PG-157', 'road16'],
    ['bgNull', 'bg', 'The Null Citadel', 'MG-229', 'seasT6'],
    ['bgFox', 'bg', 'The Fox Spirit\'s Pavilion', 'PG-154', 'seasP6'],
    ['frTrophy', 'fr', 'Trophy Gold', 'trophy', 'trophy10'],
    ['frChain', 'fr', 'Chainlink', 'chain', 'ifuse8'],
    ['frBoard', 'fr', 'Notice Board', 'board', 'q30'],
    ['frBounty', 'fr', 'Bounty', 'bounty', 'qh6'],
    ['ncBone2', 'nc', 'Trophy Ivory', 'ivory', 'trophy1'],
    ['ncSolder', 'nc', 'Solder Silver', 'solder', 'ifuse1'],
    ['ncPaper', 'nc', 'Job Paper', 'paper', 'q1'],
    ['ncFixer', 'nc', 'Fixer Teal', 'fixer', 'q10'],
    ['ncHunt', 'nc', 'Hunter Red', 'huntred', 'qh1'],
    ['ncMark', 'nc', "Maker's Blue", 'makerblue', 'qmw1'],
    ['ncGem', 'nc', 'Exquisite Violet', 'gemviolet', 'qex1'],
    ['frStars', 'fr', 'Three Stars', 'stars', 'qmw10'],
    ['frLoom', 'fr', 'Three Threads', 'loom', 'fuS3'],
    ['ncParagon', 'nc', 'Paragon Prism', 'paragon', 'inv16'],
    ['ncGrid', 'nc', 'Grid Gold', 'gridgold', 'gf5'],
  ];
  const KINDN = { bg: 'background', fr: 'frame', nc: 'name colour' };
  const REWBY = Object.fromEntries(REW.map(r => [r[0], r])), REWOF = Object.fromEntries(REW.filter(r => r[4]).map(r => [r[4], r]));
  const owned = r => !r[4] || !!(P && P.ach[r[4]]);
  const bgOf = p => { const r = REWBY[p.bg]; return r && r[1] === 'bg' && owned(r) ? r : REWBY.bg0; };
  const frOf = p => { const r = REWBY[p.fr]; return r && r[1] === 'fr' && owned(r) ? r : REWBY.fr0; };
  const ncOf = p => { const r = REWBY[p.nc]; return r && r[1] === 'nc' && owned(r) ? r : REWBY.nc0; };
  const ncCls = p => 'pfn pfn-' + ncOf(p)[3];
  const bgStyle = p => `style="background-image:linear-gradient(rgba(8,10,16,.45),rgba(8,10,16,.88)),url('art/${bgOf(p)[3]}.jpg')"`;
  function check(silent) {
    if (!P) return [];
    const T = totals(P), got = [];
    for (const a of ACH) { if (P.ach[a[0]]) continue; let pr; try { pr = a[5](T); } catch (e) { continue; } if (pr[0] >= pr[1]) { P.ach[a[0]] = Date.now(); got.push(a); } }
    if (got.length && !silent) { queue.push(...got); pump(); }
    return got;
  }
  /* one toast at a time, so two unlocks in a row are both seen */
  function pump() {
    if (showing || !queue.length) return;
    const a = queue.shift(); showing = true;
    try { if (navigator.vibrate) navigator.vibrate([30, 40, 60]); } catch (e) {}
    let el = document.getElementById('pfToast');
    if (!el) { el = document.createElement('div'); el.id = 'pfToast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.innerHTML = `<span class="pfti">${a[1]}</span><span><small>Player achievement</small><b>${esc(a[2])}</b><em>${esc(a[3])}</em>${REWOF[a[0]] ? `<em>🎁 New ${KINDN[REWOF[a[0]][1]]}: ${esc(REWOF[a[0]][2])}</em>` : ''}</span>`;
    el.className = 'pfshow'; el.onclick = () => { el.className = ''; openSheet('ach'); };
    setTimeout(() => { el.className = ''; setTimeout(() => { showing = false; pump(); }, 350); }, 4200);
  }

  /* ---------- keeping runs up to date ---------- */
  const fought = g => ((g.stats && g.stats.ev) || []).some(e => e.t === 'win');
  const idxFor = async g => g.type !== 'god' && fought(g) ? foeIndex(g.world) : null;
  function touch(g) {
    if (!g || !g.id) return;
    clearTimeout(touchT[g.id]);
    touchT[g.id] = setTimeout(async () => {
      delete touchT[g.id];
      try {
        await load(); if (!P.scanned) await scanAll(); const u = uid(); if (!mine(g, u)) return;
        const was = JSON.stringify(P.runs[g.id] || null), nu = merge(P.runs[g.id], summarize(g, u, await idxFor(g)));
        const tut = !!(H().tutDone && H().tutDone());
        if (JSON.stringify(nu) === was && tut === P.tut) return;
        P.runs[g.id] = nu; P.tut = tut; check(false); save();
      } catch (e) {}
    }, 2500);
  }
  /* adds every saved game of this player (old games, and games played before this file existed) */
  async function scanAll() {
    await load(); const u = uid(), first = !P.scanned; let ch = false;
    for (const g of (H().S.games || [])) {
      if (!mine(g, u)) continue;
      const nu = merge(P.runs[g.id], summarize(g, u, await idxFor(g)));
      if (JSON.stringify(nu) !== JSON.stringify(P.runs[g.id] || null)) { P.runs[g.id] = nu; ch = true; }
    }
    const tut = !!(H().tutDone && H().tutDone()); if (tut !== P.tut) { P.tut = tut; ch = true; }
    P.scanned = true;
    const got = check(first); /* the first scan unlocks what old runs already earned, without a pile of pop-ups */
    if (ch || got.length || first) save();
    return got;
  }

  /* ---------- avatar ---------- */
  const races = w => (H().W && H().W[w] && H().W[w].races) || [];
  const classes = () => Object.keys(H().CL || {});
  function avOf(p) {
    const a = p.av; if (!a || !a.race) return null;
    try { return H().pxCur({ name: p.name || 'Player', race: a.race, cls: a.cls || 'Fighter', px: a, inv: '' }); } catch (e) { return null; }
  }
  function avSVG(p, sc, fr) {
    const px = avOf(p), f = fr || frOf(p)[3];
    const inner = !px || !H().pxSVG ? `<div class="pfnoav">${esc((p.name || '?').slice(0, 1).toUpperCase())}</div>` : String(H().pxSVG(px, sc || 4)).replace('<svg class="pxhero"', '<svg class="pxhero pfav"');
    return `<span class="pffr pff-${esc(f)}">${inner}</span>`;
  }
  function editStart() {
    const a = P.av || {}; const race = a.race || races('T')[0] || 'Rustborn', cls = a.cls || 'Fighter';
    let base; try { base = H().pxDefaults({ name: P.name || 'Player', race }); } catch (e) { base = {}; }
    UI.av = Object.assign({}, base, a, { race, cls }); UI.name = P.name || ''; UI.edit = true;
  }
  function editHTML() {
    const av = UI.av, px = (() => { try { return H().pxCur({ name: UI.name || 'Player', race: av.race, cls: av.cls, px: av, inv: '' }); } catch (e) { return av; } })();
    const rc = w => races(w).map(r => `<button class="chip${r === av.race ? ' pri' : ''}" data-pf="race" data-v="${esc(r)}">${esc(r)}</button>`).join('');
    return `<div class="card pfedit"><h3 style="margin-top:0">Your player avatar</h3>
      <label for="pfName">${W.gocTester ? 'Gamer tag' : 'Player name'}</label><input id="pfName" maxlength="24" value="${esc(UI.name)}" placeholder="What should the game call you?" autocomplete="nickname">
      <details class="pfdet" ${UI.open === 'race' ? 'open' : ''} data-pfdet="race"><summary>Race: <b>${esc(av.race)}</b></summary><p class="muted pfsm">Machine Age</p><div class="pfchips">${rc('T')}</div><p class="muted pfsm">Primal Age</p><div class="pfchips">${rc('P')}</div></details>
      <details class="pfdet" ${UI.open === 'cls' ? 'open' : ''} data-pfdet="cls"><summary>Outfit: <b>${esc(av.cls)}</b></summary><div class="pfchips">${classes().map(c => `<button class="chip${c === av.cls ? ' pri' : ''}" data-pf="cls" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div></details>
      ${H().pxPickHTML ? H().pxPickHTML(px, 'pfa') : ''}
      <p class="muted pfsm">Your avatar is you, the player, not a hero. It shows on your profile.</p>
      <div class="row" style="gap:8px;margin-top:10px"><button class="pri" data-pf="avsave">Save avatar</button><button class="ghost" data-pf="avcancel">Cancel</button></div></div>`;
  }

  /* ---------- the Profile screen ---------- */
  const ago = t => { const d = (Date.now() - (t || 0)) / 864e5; return d < 1 ? 'today' : d < 2 ? 'yesterday' : d < 30 ? Math.floor(d) + ' days ago' : new Date(t).toLocaleDateString(); };
  const big = (n, l) => `<div class="pfbig"><b>${typeof n === 'number' ? num(n) : esc(n)}</b><span>${esc(l)}</span></div>`;
  function statsHTML(T) {
    const R = Object.values(P.runs);
    const cell = (w, m) => { const n = T.wm[w + '|' + m] || 0; return `<td class="${n ? '' : 'pfzero'}">${n}</td>`; };
    const grid = `<table class="pftab"><thead><tr><th></th><th>Classic</th><th>Ascension</th><th>Dive</th></tr></thead><tbody>${['T', 'P'].map(w => `<tr><th>${WN[w]}</th>${cell(w, 'CORE')}${cell(w, 'ASC')}${cell(w, 'DIVE')}</tr>`).join('')}</tbody></table>`;
    const kinds = Object.entries(KN).map(([k, [i, n]]) => `<span class="tag">${i} ${n}: ${T.kind[k] || 0}</span>`).join('');
    const god = T.kind.god ? `<div class="card"><h3>🌌 World and Pantheon</h3><div class="pfgrid">${big(T.worlds, 'Worlds watched')}${big(T.turns, 'World turns')}${big(T.rulings, 'Judgments')}${big(T.powers, 'Powers used')}${big(T.majors, 'Major moments')}${big(T.tpk, 'Parties fallen')}</div></div>` : '';
    return `<div class="card"><h3>Every run</h3><div class="pfgrid">${big(T.runs, 'Runs')}${big(T.fights, 'Fights won')}${big(T.foes, 'Foes defeated')}${big(T.lv || '—', 'Highest hero level')}${big(T.loot, 'Loot found')}${big(T.crafted, 'Items crafted')}${big(T.hach, 'Hero achievements')}${big(Math.max(T.floorW.T, T.floorW.P) || '—', 'Deepest Dive floor')}</div>
      <div class="pfgrid pfsmall">${big(T.lost, 'Fights lost')}${big(T.downs, 'Times knocked out')}${big(T.dmg, 'Damage taken')}${big(T.heal, 'Hit points healed')}${big(T.maps, 'Hidden maps held')}${big(T.clv || '—', 'Best crafting level')}</div>${T.foe ? `<div class="pffoe">💀 Hardest foe defeated: <b>${esc(T.foe)}</b> (challenge ${T.cr < 1 ? (T.cr === .5 ? '1/2' : T.cr === .25 ? '1/4' : '1/8') : T.cr})</div>` : ''}</div>
      <div class="card"><h3>Runs by story and mode</h3>${grid}<div style="margin-top:8px">${kinds}</div></div>${god}
      ${R.length ? '' : '<p class="muted">Your stats fill in as you play. Every run you start in any mode is counted here.</p>'}
      <p class="muted pfsm">Fights and foes are counted from today's update on; older runs add their levels, loot, crafting, maps and achievements.</p>`;
  }
  function achHTML(T) {
    const have = ACH.filter(a => P.ach[a[0]]).length, groups = [...new Set(ACH.map(a => a[4]))];
    return `<div class="card"><div class="row" style="justify-content:space-between"><b>${have} of ${ACH.length} earned</b><span class="muted">${Math.round(have / ACH.length * 100)}%</span></div><div class="bar" style="margin-top:6px"><i style="width:${have / ACH.length * 100}%;background:#facc15"></i></div><p class="muted pfsm">These belong to you, the player, and count every story and every mode. Tap one you've earned to wear it as your title.</p></div>
      ${groups.map(gr => `<h3 class="pfgh">${esc(gr)}</h3><div class="pfach">${ACH.filter(a => a[4] === gr).map(a => {
      const at = P.ach[a[0]]; let pr = [0, 1]; try { pr = a[5](T); } catch (e) {}
      const pct = Math.max(0, Math.min(100, pr[0] / pr[1] * 100));
      return `<button class="pfa${at ? ' got' : ''}${P.title === a[0] ? ' worn' : ''}" ${at ? `data-pf="title" data-v="${a[0]}"` : 'disabled'} aria-label="${esc(a[2] + (at ? ', earned' : ', not earned yet'))}"><span class="pfai">${at ? a[1] : '🔒'}</span><span class="pfat"><b>${esc(a[2])}</b><span>${esc(a[3])}</span>${REWOF[a[0]] ? `<small class="pfrw">🎁 Unlocks ${/^the /i.test(REWOF[a[0]][2]) ? '' : 'the '}${esc(REWOF[a[0]][2])} ${KINDN[REWOF[a[0]][1]]}</small>` : ''}${at ? `<small>Earned ${esc(ago(at))}${P.title === a[0] ? ' · your title' : ''}</small>` : pr[1] > 1 ? `<span class="bar pfbar"><i style="width:${pct}%"></i></span><small>${num(pr[0])} / ${num(pr[1])}</small>` : ''}</span></button>`;
    }).join('')}</div>`).join('')}`;
  }
  function collHTML() {
    const lock = r => { const a = ACHBY[r[4]]; return a ? `Earn “${esc(a[2])}”: ${esc(a[3])}` : ''; };
    const bgs = REW.filter(r => r[1] === 'bg'), frs = REW.filter(r => r[1] === 'fr'), ncs = REW.filter(r => r[1] === 'nc');
    const nb = bgs.filter(owned).length, nf = frs.filter(owned).length, cb = bgOf(P)[0], cf = frOf(P)[0], nn = ncs.filter(owned).length, cn = ncOf(P)[0];
    return `<div class="card"><p class="muted pfsm" style="margin:0">Looks for your profile, earned with player achievements. They change how your profile looks, nothing else. Tap one you own to use it.</p></div>
      <h3 class="pfgh">🖼️ Backgrounds <span class="muted">${nb} of ${bgs.length}</span></h3><div class="pfcoll">${bgs.map(r => owned(r)
        ? `<button class="pfbg${r[0] === cb ? ' on' : ''}" data-pf="bg" data-v="${r[0]}" aria-pressed="${r[0] === cb}"><img src="art/${r[3]}.jpg" alt="" loading="lazy"><b>${esc(r[2])}</b>${r[0] === cb ? '<small>In use</small>' : ''}</button>`
        : `<div class="pfbg locked"><img src="art/${r[3]}.jpg" alt="" loading="lazy"><b>🔒 ${esc(r[2])}</b><small>${lock(r)}</small></div>`).join('')}</div>
      <h3 class="pfgh">🔲 Avatar frames <span class="muted">${nf} of ${frs.length}</span></h3><div class="pfcoll pffrs">${frs.map(r => owned(r)
        ? `<button class="pfbg pffrc${r[0] === cf ? ' on' : ''}" data-pf="fr" data-v="${r[0]}" aria-pressed="${r[0] === cf}">${avSVG(P, 2, r[3])}<b>${esc(r[2])}</b>${r[0] === cf ? '<small>In use</small>' : ''}</button>`
        : `<div class="pfbg pffrc locked">${avSVG(P, 2, r[3])}<b>🔒 ${esc(r[2])}</b><small>${lock(r)}</small></div>`).join('')}</div>
      <h3 class="pfgh">✒️ Name colours <span class="muted">${nn} of ${ncs.length}</span></h3><div class="pfcoll pfncs">${ncs.map(r => owned(r)
        ? `<button class="pfbg pfncc${r[0] === cn ? ' on' : ''}" data-pf="nc" data-v="${r[0]}" aria-pressed="${r[0] === cn}"><span class="pfsw"><span class="pfn pfn-${r[3]}">${esc(P.name || 'Player')}</span></span><b>${esc(r[2])}</b>${r[0] === cn ? '<small>In use</small>' : ''}</button>`
        : `<div class="pfbg pfncc locked"><span class="pfsw"><span class="pfn pfn-${r[3]}">${esc(P.name || 'Player')}</span></span><b>🔒 ${esc(r[2])}</b><small>${lock(r)}</small></div>`).join('')}</div>`;
  }
  /* ---------- the Codex tab ---------- */
  const crTxt = c => !c ? '' : c < 1 ? (c === .5 ? '1/2' : c === .25 ? '1/4' : '1/8') : String(c);
  const day = t => t ? new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';
  function foeImg(name, cls) {
    try { const f = W.gocSprites && W.gocSprites.foe(name); if (f && f.idle) return `<img class="${cls || 'pfcxi'}" src="${f.idle[0]}" alt="" loading="lazy">`; } catch (e) {}
    try { if (typeof W.pxMonsterSVG === 'function') { const m = W.pxMonsterSVG(name); if (m) return `<span class="${cls || 'pfcxi'}">${m}</span>`; } } catch (e) {}
    return `<span class="${cls || 'pfcxi'} pfcxq">👾</span>`;
  }
  let allFoes = null;
  function loadAllFoes() {
    if (allFoes) return; allFoes = { T: [], P: [], busy: true };
    Promise.all(['T', 'P'].map(w => foeIndex(w).then(m => { allFoes[w] = [...m.entries()]; }))).then(() => { allFoes.busy = false; if (UI.tab === 'codex') draw(); }).catch(() => { allFoes.busy = false; });
  }
  function codexHTML() {
    const cx = codexAll(P), v = UI.cxv || 'mon';
    const sw = `<div class="pfcxsw" role="tablist"><button class="chip${v === 'mon' ? ' pri' : ''}" role="tab" aria-selected="${v === 'mon'}" data-pf="cxv" data-v="mon">💀 Monsters</button><button class="chip${v === 'rec' ? ' pri' : ''}" role="tab" aria-selected="${v === 'rec'}" data-pf="cxv" data-v="rec">🛠️ Recipes</button>${W.gocFusion ? `<button class="chip${v === 'fus' ? ' pri' : ''}" role="tab" aria-selected="${v === 'fus'}" data-pf="cxv" data-v="fus">✨ Fusions</button>` : ''}${W.gocFusionTable ? `<button class="chip${v === 'tab' ? ' pri' : ''}" role="tab" aria-selected="${v === 'tab'}" data-pf="cxv" data-v="tab">📋 Fusion table</button>` : ''}</div>`;
    if (v === 'fus' && W.gocFusion) return sw + W.gocFusion.codexHTML(P); // Claude Duet, 2026-12-20: skill fusion
    if (v === 'tab' && W.gocFusionTable) return sw + W.gocFusionTable.html(); // Claude Duet, 2026-12-23: the fusion table (app/fusiontable.js)
    if (v === 'rec') {
      const L = Object.values(cx.rec).sort((a, b) => (b.made - a.made) || a.n.localeCompare(b.n));
      const made = L.filter(r => r.made), learned = L.filter(r => !r.made);
      const HOW = { learned: '📜 learned', salvage: '🔧 learned by taking one apart', combine: '🧪 your own combination', made: '🛠️ made' };
      const row = r => `<div class="pfcxr"><span class="pfcxri">${r.how === 'combine' ? '🧪' : r.how === 'salvage' ? '🔧' : r.made ? '🛠️' : '📜'}</span><div><b>${esc(r.n)}</b>${r.made ? ` <span class="tag">×${num(r.made)}</span>` : ''}<div class="muted pfsm">${HOW[r.how] || ''}${r.from ? ' · from ' + esc(r.from) : ''}</div></div></div>`;
      return `${sw}<div class="card"><div class="pfgrid">${big(made.length, 'Recipes made')}${big(L.length, 'Recipes known')}</div><p class="muted pfsm" style="margin-bottom:0">Every recipe you have crafted or learned, in every run. Recipes you work out by taking things apart or combining them land here too.</p></div>
        ${made.length ? `<h3 class="pfgh">🛠️ Made <span class="muted">${made.length}</span></h3><div class="card pfcxl">${made.map(row).join('')}</div>` : ''}
        ${learned.length ? `<h3 class="pfgh">📜 Learned, not made yet <span class="muted">${learned.length}</span></h3><div class="card pfcxl">${learned.map(row).join('')}</div>` : ''}
        ${L.length ? '' : '<div class="card"><p class="muted" style="margin:0">No recipes yet. Craft something at a bench, or learn a recipe, and it goes in your Codex.</p></div>'}`;
    }
    loadAllFoes();
    const M = Object.values(cx.mon).sort((a, b) => (b.k - a.k) || a.n.localeCompare(b.n));
    const total = M.reduce((x, m) => x + m.k, 0), hard = M.reduce((x, m) => (m.cr || 0) > ((x && x.cr) || 0) ? m : x, null);
    const seen = new Set(Object.keys(cx.mon)), bookN = allFoes && !allFoes.busy ? allFoes.T.length + allFoes.P.length : 0;
    const locked = allFoes && !allFoes.busy ? [...allFoes.T, ...allFoes.P].filter(([k]) => !seen.has(k)).sort((a, b) => (a[1].cr || 0) - (b[1].cr || 0)) : [];
    const card = m => `<div class="pfcxm${m === hard ? ' hard' : ''}">${foeImg(m.n)}<div class="pfcxt"><b>${esc(m.n)}</b> <span class="tag">×${num(m.k)}</span>${m.g ? ' <span class="tag">⚡ god</span>' : ''}${m.b ? ' <span class="tag">👑 floor boss</span>' : ''}${m === hard ? ' <span class="tag pfcxh">💀 hardest</span>' : ''}
      <div class="muted pfsm">${m.cr ? 'Challenge ' + crTxt(m.cr) + ' · ' : ''}${m.w === 'TP' ? 'both ages' : WN[m.w] || ''}</div>
      <div class="muted pfsm">${m.f ? 'First slain ' + esc(day(m.f)) : ''}${m.l && m.l !== m.f ? ' · last ' + esc(ago(m.l)) : ''}</div></div></div>`;
    const lk = locked.slice(0, 24).map(([, f]) => `<div class="pfcxm locked">${foeImg(f.name, 'pfcxi pfcxs')}<div class="pfcxt"><b>🔒 ???</b><div class="muted pfsm">${f.god ? 'A god. ' : f.floor ? 'A floor boss. ' : ''}${f.cr ? 'Challenge ' + crTxt(f.cr) : 'Not slain yet'}</div></div></div>`).join('');
    return `${sw}<div class="card"><div class="pfgrid">${big(M.length, 'Kinds slain')}${big(total, 'Monsters slain')}</div>${hard ? `<div class="pffoe">💀 Hardest: <b>${esc(hard.n)}</b>${hard.cr ? ' (challenge ' + crTxt(hard.cr) + ')' : ''}</div>` : ''}${bookN ? `<div class="bar" style="margin-top:8px"><i style="width:${Math.min(100, M.length / bookN * 100)}%;background:#facc15"></i></div><p class="muted pfsm" style="margin-bottom:0">${num(Math.min(M.length, bookN))} of ${num(bookN)} monsters from the books</p>` : ''}</div>
      ${M.length ? `<div class="pfcxg">${M.map(card).join('')}</div>` : '<div class="card"><p class="muted" style="margin:0">Win a fight and the monsters you beat are written here, with how many you have slain.</p></div>'}
      ${locked.length ? `<h3 class="pfgh">🔒 Not slain yet <span class="muted">${num(locked.length)}</span></h3><div class="pfcxg pfcxlk">${lk}</div>${locked.length > 24 ? `<p class="muted pfsm">And ${num(locked.length - 24)} more out there.</p>` : ''}` : ''}
      <p class="muted pfsm">Monsters are counted from fights won since the profile update. Gods and floor bosses are marked.</p>`;
  }
  function heroesHTML() {
    const L = Object.values(P.runs).sort((a, b) => (b.last || 0) - (a.last || 0)).flatMap(r => (r.heroes || []).map(h => ({ h, r })));
    if (!L.length) return '<div class="card"><p class="muted" style="margin:0">Heroes you play show here with their own achievements. Start a Single Player or Party run.</p></div>';
    return L.slice(0, 60).map(({ h, r }) => {
      let px = null; try { px = H().pxCur({ name: h.n, race: h.race, cls: h.cls, px: h.px || undefined, inv: '' }); } catch (e) {}
      return `<div class="card pfhero"><div class="pfhpic">${px && H().pxSVG ? `<svg class="pfav" viewBox="-2 -2 36 52" shape-rendering="crispEdges">${H().pxSVG(px, 3)}</svg>` : ''}</div><div><b>${esc(h.n)}</b>${h.dead ? ' <span class="tag">🕯️ fallen</span>' : ''}${h.ret ? ' <span class="tag">🏡 retired</span>' : ''}${h.ret || h.dead || (+h.lv || 1) >= 5 ? ' <span class="tag">🎓 can mentor</span>' : ''}<div class="muted">${esc(h.race)} ${esc(h.cls)}${h.sub ? ' · ' + esc(h.sub) : ''} · level ${h.lv}</div><div class="muted pfsm">${esc(r.title)} · ${WN[r.w]} ${MN[r.m] || ''}</div>${(h.sc || []).length ? `<div class="muted pfsm">🩹 ${h.sc.map(esc).join(' · ')}</div>` : ''}${(h.ach || []).length ? `<div class="pfhach">${h.ach.map(a => `<span class="tag">🏅 ${esc(a)}</span>`).join('')}</div>` : ''}</div></div>`;
    }).join('');
  }
  function runsHTML() {
    const ids = new Set((H().S.games || []).map(g => g.id));
    const R = Object.values(P.runs).sort((a, b) => (b.last || 0) - (a.last || 0));
    if (!R.length) return '<div class="card"><p class="muted" style="margin:0">No runs yet. Every game you start is listed here, with its stats.</p></div>';
    return R.slice(0, 100).map(r => {
      const bits = r.k === 'god' ? [r.parties && r.parties + ' parties', r.turns && r.turns + ' turns', r.majors && r.majors + ' major moments', r.done && 'finished'] : [r.lv && 'level ' + r.lv, r.fights && r.fights + ' fights won', r.foes && r.foes + ' foes', r.loot && r.loot + ' loot', r.m === 'DIVE' && 'floor ' + r.floor, r.deaths && r.deaths + ' fallen'];
      return `<${ids.has(r.id) ? 'button' : 'div'} class="card pfrun"${ids.has(r.id) ? ` data-open="${esc(r.id)}"` : ''}><b>${KN[r.k][0]} ${esc(r.title)}</b><div class="muted">${KN[r.k][1]} · ${WN[r.w]} · ${MN[r.m] || ''} · ${esc(ago(r.last))}${ids.has(r.id) ? '' : ' · game deleted, stats kept'}</div>${bits.filter(Boolean).length ? `<div class="pfsm">${bits.filter(Boolean).map(esc).join(' · ')}</div>` : ''}</${ids.has(r.id) ? 'button' : 'div'}>`;
    }).join('');
  }
  function where() { const S0 = H().S || {}; return S0.db ? 'Saved to your Claude account.' : 'Saved on this device.'; }
  function viewHTML() {
    const T = totals(P), have = ACH.filter(a => P.ach[a[0]]).length, t = P.title && ACHBY[P.title];
    const head = `<div class="card pfhead" ${bgStyle(P)}>${avSVG(P, 4)}<div class="pfhi"><h2><span class="${ncCls(P)}">${esc(P.name || 'Player')}</span></h2>${t ? `<div class="pftitle">${t[1]} ${esc(t[2])}</div>` : ''}<div class="muted pfsm">${num(T.runs)} run${T.runs === 1 ? '' : 's'} · ${have}/${ACH.length} achievements</div><button class="chip" data-pf="edit">${P.av ? (W.gocTester ? '✏️ Edit avatar and tag' : '✏️ Edit avatar') : '✨ Make your avatar'}</button></div></div>`;
    const tabs = [['stats', '📊 Stats'], ['ach', '🏆 Achievements'], ['coll', '🎨 Collection'], ['codex', '📖 Codex'], ['heroes', '🛡️ Heroes'], ['runs', '📜 Runs']];
    const body = UI.tab === 'ach' ? achHTML(T) : UI.tab === 'coll' ? collHTML() : UI.tab === 'codex' ? codexHTML() : UI.tab === 'heroes' ? heroesHTML() : UI.tab === 'runs' ? runsHTML() : statsHTML(T);
    return `<div class="view pfview"><div class="wrap">${UI.edit ? editHTML() : head}<div class="pftabs" role="tablist">${tabs.map(([k, n]) => `<button class="chip${UI.tab === k ? ' pri' : ''}" role="tab" aria-selected="${UI.tab === k}" data-pf="tab" data-v="${k}">${n}</button>`).join('')}</div>${body}<p class="muted pfsm" style="text-align:center">${esc(where())}</p></div></div>`;
  }
  let lastScan = 0;
  function view() {
    const m = document.getElementById('main'); if (!m) return;
    const t = document.getElementById('title'); if (t) t.textContent = 'My profile';
    m.classList.remove('dashm');
    if (!P || PUID !== uid()) { m.innerHTML = '<div class="view"><div class="wrap" style="text-align:center;padding-top:16vh"><h2>👤 Opening your profile…</h2></div></div>'; load().then(() => { lastScan = 0; if (H().S.menu === 'profile' && !(H().G && H().G())) view(); }); return; }
    if (Date.now() - lastScan > 4000) { lastScan = Date.now(); scanAll().then(() => { if (H().S.menu === 'profile' && !(H().G && H().G())) draw(); }); }
    draw();
  }
  function draw() {
    topIcon();
    const sb = document.getElementById('pfSheetBody');
    if (sb && P) { const y = sb.scrollTop; sb.innerHTML = viewHTML(); sb.scrollTop = y; return; }
    const m = document.getElementById('main'); if (!m || !P) return; const html = viewHTML(); if (H().viewSet) H().viewSet(m, 'profile', html); else m.innerHTML = html; }
  /* Jonathan, 2026-12-18: "I want it above everything where you see the home menu thing. That when you press on it it opens it up. Make sure there's a back button and it's own UI as well. Make that icon visible in the top right of every mode as well." The avatar sits top right in the header bar on every screen; tapping it opens the profile as its own full screen over whatever is open, and Back returns to it. */
  function topIcon() {
    const b = document.getElementById('pfTopBtn'); if (!b) return;
    const k = P ? JSON.stringify([P.av, P.fr, P.name]) : '';
    if (b.dataset.k === k && b.innerHTML) return; b.dataset.k = k;
    const px = P && avOf(P);
    b.innerHTML = px && H().pxSVG ? `<span class="pffr pff-${esc(frOf(P)[3])}">${String(H().pxSVG(px, 1)).replace('<svg class="pxhero"', '<svg class="pxhero pfav"')}</span>` : '<span class="pftopi">👤</span>';
  }
  function openSheet(tab) {
    if (tab) UI.tab = tab;
    let sh = document.getElementById('pfSheet');
    if (!sh) {
      sh = document.createElement('div'); sh.id = 'pfSheet'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); sh.setAttribute('aria-label', 'My profile');
      sh.innerHTML = '<div class="pfsbar"><button class="ghost" id="pfBack" aria-label="Back">← Back</button><div class="t">My profile</div></div><div id="pfSheetBody"><div class="wrap" style="text-align:center;padding-top:16vh"><h2>👤 Opening your profile…</h2></div></div>';
      document.body.appendChild(sh);
      sh.querySelector('#pfBack').onclick = closeSheet;
    }
    document.documentElement.classList.add('pfopen');
    requestAnimationFrame(() => sh.classList.add('pfin'));
    load().then(() => { draw(); return scanAll(); }).then(() => draw()).catch(() => {});
  }
  function closeSheet() {
    const sh = document.getElementById('pfSheet'); if (!sh) return;
    UI.edit = false; UI.av = null;
    sh.classList.remove('pfin'); document.documentElement.classList.remove('pfopen');
    sh.id = 'pfSheetGone'; const b = sh.querySelector('#pfSheetBody'); if (b) b.id = '';
    setTimeout(() => sh.remove(), 220);
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('pfSheet')) closeSheet(); });
  function initTop() {
    if (document.getElementById('pfTopBtn')) return;
    const top = document.querySelector('.top'); if (!top) return;
    const b = document.createElement('button'); b.id = 'pfTopBtn'; b.className = 'ghost pftop'; b.setAttribute('aria-label', 'My profile');
    b.onclick = () => openSheet();
    top.appendChild(b); topIcon();
    load().then(() => topIcon()).catch(() => {});
  }
  try { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initTop); else initTop(); } catch (e) {}
  function cardHTML() {
    if (!P || PUID !== uid()) { load().then(p => { if (p && !(H().G && H().G()) && (H().S.menu || 'home') === 'home') { scanAll().then(() => H().render && H().render()); } }); return ''; }
    const have = ACH.filter(a => P.ach[a[0]]).length, t = P.title && ACHBY[P.title], n = Object.keys(P.runs).length;
    return `<button class="mbtn pfcard" data-mm="profile" ${bgStyle(P)}>${avSVG(P, 3)}<span class="pfci"><span class="mt"><span class="${ncCls(P)}">${esc(P.name || 'My profile')}</span>${t ? ` <span class="mcount">${t[1]} ${esc(t[2])}</span>` : ''}</span><span class="md">${P.av ? '' : 'Make your avatar. '}${n} run${n === 1 ? '' : 's'} · ${have} of ${ACH.length} player achievements</span><span class="mx">Your stats from every run, and achievements for you, not just your heroes</span></span></button>`;
  }

  /* ---------- taps ---------- */
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-pf],[data-pfa],[data-pfdet]');
    if (!t || !P) return;
    if (t.dataset.pfdet !== undefined) { setTimeout(() => { UI.open = t.open ? t.dataset.pfdet : (UI.open === t.dataset.pfdet ? '' : UI.open); }); return; }
    const nm = document.getElementById('pfName'); if (nm) UI.name = nm.value.trim().slice(0, 24);
    const a = t.dataset.pf, v = t.dataset.v;
    if (t.dataset.pfa) {
      if (!UI.av) return;
      if (t.dataset.pfa === 'pxa') { try { UI.av[t.dataset.k] = H().pxStep(Object.assign({}, UI.av), t.dataset.k, +t.dataset.d); } catch (e2) {} }
      /* Claude Duet, 2026-12-21: a colour from the aura picker (swatch, drag or colour code) */
      if (t.dataset.pfa === 'pxc') { try { const n = H().auNorm ? H().auNorm(t.dataset.v) : null; if (n) UI.av[t.dataset.k] = n; } catch (e2) {} }
      if (t.dataset.pfa === 'pxr') { try { const L = H().pxLists(UI.av.race); for (const [k, , arr] of L) UI.av[k] = arr[Math.floor(Math.random() * arr.length)]; } catch (e2) {} }
      return draw();
    }
    if (a === 'tab') { UI.tab = v; return draw(); }
    if (a === 'cxv') { UI.cxv = v; return draw(); }
    if (a === 'edit') { editStart(); return draw(); }
    if (a === 'race' && UI.av) { let d = {}; try { d = H().pxDefaults({ name: UI.name || 'Player', race: v }); } catch (e2) {} UI.av = Object.assign({}, d, { race: v, cls: UI.av.cls, au: UI.av.au, sx: UI.av.sx }); UI.open = 'race'; return draw(); }
    if (a === 'cls' && UI.av) { UI.av.cls = v; UI.open = 'cls'; return draw(); }
    if (a === 'avcancel') { UI.edit = false; UI.av = null; return draw(); }
    if (a === 'avsave' && UI.av) {
      const keep = ['race', 'cls', 'skin', 'hair', 'hs', 'eye', 'rv', 'mk', 'bd', 'sx', 'au', 'fh', 'hw', 'bk']; // Claude Duet, 2026-12-22: the new look rows save too
      P.av = Object.fromEntries(keep.filter(k => UI.av[k] !== undefined).map(k => [k, UI.av[k]]));
      if (UI.name && W.gocTester && W.gocTagOk && !W.gocTagOk(UI.name)) { if (H().note) H().note('A gamer tag is 2 to 24 letters or numbers (spaces and . _ - \' are fine too).'); return draw(); }
      P.name = UI.name || P.name || ''; if (UI.name && W.gocSetTag) W.gocSetTag(UI.name); UI.edit = false; UI.av = null; check(false); save(true);
      if (H().note) H().note('Your avatar is saved.'); return draw();
    }
    if ((a === 'bg' || a === 'fr' || a === 'nc') && REWBY[v] && owned(REWBY[v])) { P[a] = v; save(); return draw(); }
    if (a === 'title' && v && P.ach[v]) { P.title = P.title === v ? '' : v; save(); return draw(); }
  });

  /* ---------- look ---------- */
  const css = document.createElement('style');
  css.textContent = `.pfview h2{margin:0}.pfhead{display:flex;gap:14px;align-items:center}.pfhi{flex:1;min-width:0}.pfhi .chip{margin-top:8px;color:#0f172a;background:#f8fafc;border-color:#f8fafc}
.pfav{width:72px;height:104px;flex:0 0 auto;image-rendering:pixelated}.pfnoav{width:72px;height:72px;border-radius:50%;display:grid;place-items:center;font-size:32px;font-weight:700;background:var(--line);flex:0 0 auto}
.pftitle{color:#facc15;font-weight:600;margin-top:2px}.pfsm{font-size:12.5px}.pftabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:4px 0 10px}.pftabs .chip{justify-content:center;text-align:center;min-height:40px;padding:5px 4px;font-size:12.5px;line-height:1.15;white-space:normal;overflow-wrap:anywhere}@media(min-width:620px){.pftabs{display:flex;flex-wrap:wrap}.pftabs .chip{font-size:14px;padding:6px 12px}}/* Claude Duet, 2026-12-20: six tabs in one scrolling row were crowded on phones; two rows of three there */
.pfgrid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}.pfgrid.pfsmall{margin-top:8px}.pfbig{background:rgba(255,255,255,.04);border:1px solid var(--line);border-radius:10px;padding:8px 10px;display:flex;flex-direction:column}
.pfbig b{font-size:22px;line-height:1.2}.pfsmall .pfbig b{font-size:16px}.pfbig span{font-size:12.5px;color:var(--mute)}
@media(min-width:620px){.pfgrid{grid-template-columns:repeat(4,1fr)}}
.pftab{width:100%;border-collapse:collapse;font-size:14px}.pftab th,.pftab td{padding:6px 4px;text-align:center;border-bottom:1px solid var(--line)}.pftab tbody th{text-align:left;font-weight:600}.pftab .pfzero{color:var(--mute)}
.pfgh{margin:14px 0 6px;font-size:15px}.pfach{display:grid;grid-template-columns:1fr;gap:6px}@media(min-width:620px){.pfach{grid-template-columns:1fr 1fr}}
.pfa{display:flex;gap:10px;align-items:flex-start;text-align:left;width:100%;min-height:56px;padding:8px 10px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:inherit;opacity:.72}
.pfa.got{opacity:1;border-color:#a16207}.pfa.worn{box-shadow:0 0 0 2px #facc15 inset}.pfa:disabled{cursor:default}
.pfai{font-size:24px;line-height:1;width:30px;text-align:center;flex:0 0 auto}.pfat{display:flex;flex-direction:column;min-width:0;flex:1}.pfat span{font-size:13px;color:var(--mute)}.pfat small{font-size:12px;color:var(--mute);margin-top:2px}
.pfbar{height:5px!important;margin-top:5px;display:block}.pfbar i{display:block;height:100%;background:#a78bfa}
.pfhero{display:flex;gap:10px;align-items:flex-start}.pfhero .pfav{width:54px;height:78px}.pfhach{margin-top:4px}
.pfrun{display:block;width:100%;text-align:left;color:inherit}.pfedit input{width:100%;margin:4px 0 8px}
.pfdet{margin:6px 0;border:1px solid var(--line);border-radius:10px;padding:6px 10px}.pfdet summary{cursor:pointer;min-height:32px;line-height:32px}.pfchips{display:flex;flex-wrap:wrap;gap:6px;margin:4px 0}
.pfcard{display:flex!important;gap:12px;align-items:center;text-align:left}.pfcard .pfav{width:46px;height:66px}.pfcard .pfnoav{width:46px;height:46px;font-size:20px}.pfci{display:flex;flex-direction:column;flex:1;min-width:0}
#pfToast{position:fixed;left:50%;top:12px;transform:translate(-50%,-140%);transition:transform .3s ease;z-index:9999;display:flex;gap:10px;align-items:center;max-width:min(92vw,420px);padding:10px 14px;border-radius:14px;background:#1c1405;border:1px solid #a16207;color:#fef3c7;box-shadow:0 8px 24px rgba(0,0,0,.45);cursor:pointer}
#pfToast.pfshow{transform:translate(-50%,0)}#pfToast .pfti{font-size:28px}#pfToast span{display:flex;flex-direction:column}#pfToast small{font-size:11.5px;color:#fcd34d;text-transform:uppercase;letter-spacing:.04em}#pfToast em{font-style:normal;font-size:12.5px;opacity:.85}
.pfhead,.pfcard{background-size:cover;background-position:center;color:#f8fafc}.pfhead .muted,.pfcard .md,.pfcard .mx{color:#cbd5e1}
.pffoe{margin-top:10px;font-size:14px}.pfrw{color:#b45309!important;font-weight:600}
.pffr{display:inline-flex;padding:4px;border-radius:14px;flex:0 0 auto;background:var(--line);line-height:0}.pffr>.pfav,.pffr>.pfnoav{background:#0b1018;border-radius:10px}
.pff-bronze{background:linear-gradient(135deg,#7c4a1e,#e0a060,#7c4a1e)}.pff-silver{background:linear-gradient(135deg,#64748b,#f1f5f9,#64748b)}
.pff-gold{background:linear-gradient(135deg,#a16207,#fde047,#a16207);box-shadow:0 0 10px rgba(250,204,21,.45)}
.pff-crimson{background:linear-gradient(135deg,#7f1d1d,#f87171,#7f1d1d);box-shadow:0 0 12px rgba(220,38,38,.5)}
.pff-mythic{background:conic-gradient(#a78bfa,#38bdf8,#f472b6,#facc15,#a78bfa);box-shadow:0 0 14px rgba(167,139,250,.6)}
.pff-godslayer{background:conic-gradient(#fde047,#fff7d6,#f59e0b,#fff,#fde047);animation:pfglow 2.4s ease-in-out infinite}
.pff-starless{background:radial-gradient(circle at 30% 30%,#312e81,#000 70%);box-shadow:0 0 12px rgba(99,102,241,.7),inset 0 0 0 1px #6366f1}
.pff-neon{background:linear-gradient(90deg,#f0abfc,#d946ef,#22d3ee);box-shadow:0 0 12px rgba(217,70,239,.6)}
.pff-jade{background:linear-gradient(135deg,#065f46,#6ee7b7,#f97316,#065f46);box-shadow:0 0 10px rgba(16,185,129,.5)}
.pff-dice{background:repeating-linear-gradient(45deg,#e5e7eb 0 5px,#111827 5px 10px)}
.pff-circuit{background:repeating-linear-gradient(90deg,#0f172a 0 4px,#22d3ee 4px 6px),#0f172a;box-shadow:0 0 10px rgba(34,211,238,.5)}
.pff-bone{background:linear-gradient(135deg,#f5f5dc,#d97706,#f5f5dc,#92400e)}
.pff-rule{background:repeating-linear-gradient(0deg,#fef3c7 0 5px,#b45309 5px 6px);box-shadow:inset 0 0 0 1px #78350f}
.pff-ember{background:radial-gradient(circle at 50% 100%,#fde047,#f97316 40%,#7f1d1d 80%);box-shadow:0 0 12px rgba(249,115,22,.6)}
.pff-laurel{background:repeating-conic-gradient(#15803d 0 12deg,#facc15 12deg 18deg)}
.pfn{font-weight:700}.pfn-steel{color:#94a3b8}.pfn-banner{color:#ef4444}.pfn-ink{color:#a78bfa}.pfn-deep{color:#38bdf8}.pfn-asc{color:#facc15;text-shadow:0 0 6px rgba(250,204,21,.6)}
.pfn-hoard{background:linear-gradient(90deg,#fde047,#f59e0b,#fde047);-webkit-background-clip:text;background-clip:text;color:transparent}
.pfn-forge{background:linear-gradient(90deg,#f97316,#fde047);-webkit-background-clip:text;background-clip:text;color:transparent}
.pfn-victor{color:#f8fafc;text-shadow:0 0 8px rgba(248,250,252,.8)}
.pfn-world{background:linear-gradient(90deg,#22d3ee,#a78bfa,#f472b6);-webkit-background-clip:text;background-clip:text;color:transparent}
.pfn-vet{background:linear-gradient(90deg,#e2e8f0,#64748b,#e2e8f0);-webkit-background-clip:text;background-clip:text;color:transparent}.pfn-mend{color:#4ade80}
.pff-paragon{background:linear-gradient(135deg,#e0e7ff,#818cf8,#fef9c3,#818cf8,#e0e7ff);box-shadow:0 0 12px rgba(129,140,248,.55)}
.pff-urn{background:linear-gradient(180deg,#57534e,#a8a29e 45%,#292524);box-shadow:inset 0 0 0 1px #d6d3d1}
.pff-legion{background:repeating-linear-gradient(90deg,#475569 0 6px,#94a3b8 6px 8px)}
.pff-shieldwall{background:repeating-linear-gradient(135deg,#7f1d1d 0 6px,#d6d3d1 6px 8px,#1e293b 8px 14px);box-shadow:0 0 8px rgba(214,211,209,.35)}
.pff-magma{background:radial-gradient(circle at 30% 70%,#fde047,#ea580c 30%,#1c1917 70%);box-shadow:0 0 12px rgba(234,88,12,.6)}
.pff-granite{background:radial-gradient(#9ca3af 1px,transparent 1.5px) 0 0/5px 5px,linear-gradient(135deg,#374151,#6b7280,#374151)}
.pff-halo{background:radial-gradient(circle,#fff 0,#fef3c7 35%,#4ade80 75%);box-shadow:0 0 14px rgba(254,243,199,.8)}
.pff-storm{background:linear-gradient(160deg,#1e3a8a,#38bdf8 40%,#fef08a 48%,#1e3a8a 56%,#0f172a);box-shadow:0 0 12px rgba(56,189,248,.6)}
.pff-twilight{background:linear-gradient(180deg,#fb923c,#a21caf 50%,#1e1b4b);box-shadow:0 0 12px rgba(162,28,175,.55)}
.pff-grandmaster{background:conic-gradient(#b45309,#fde68a,#78350f,#fde68a,#b45309);box-shadow:0 0 10px rgba(253,230,138,.55),inset 0 0 0 1px #451a03}
.pff-helix{background:repeating-linear-gradient(60deg,#c084fc 0 4px,#0f172a 4px 7px,#22d3ee 7px 11px,#0f172a 11px 14px)}
.pff-eclipse{background:radial-gradient(circle at 60% 40%,#000 38%,#fde68a 42%,#7c3aed 70%,#000);box-shadow:0 0 12px rgba(253,230,138,.5)}
.pff-twinstar{background:radial-gradient(circle at 25% 25%,#fff 0 2px,transparent 3px),radial-gradient(circle at 75% 75%,#fff 0 2px,transparent 3px),linear-gradient(135deg,#1e1b4b,#4338ca)}
.pff-prism{background:conic-gradient(#ef4444,#f59e0b,#84cc16,#06b6d4,#8b5cf6,#ec4899,#ef4444);box-shadow:0 0 12px rgba(139,92,246,.6)}
.pfn-legend{color:#fde68a;text-shadow:0 0 6px rgba(234,179,8,.7)}.pfn-song{background:linear-gradient(90deg,#fde68a,#f472b6,#a78bfa,#fde68a);-webkit-background-clip:text;background-clip:text;color:transparent}
.pfn-bruise{color:#c4b5fd}.pfn-surgeon{color:#2dd4bf}.pfn-baron{background:linear-gradient(90deg,#a3a3a3,#facc15,#a3a3a3);-webkit-background-clip:text;background-clip:text;color:transparent}
.pfn-copper{color:#d97706}.pfn-anvil{color:#fb923c;text-shadow:0 0 7px rgba(251,146,60,.75)}.pfn-atlas{color:#60a5fa}.pfn-hunter{color:#86c06c}.pfn-saffron{color:#fbbf24}
.pfn-weaver{color:#c084fc}.pfn-starloom{background:linear-gradient(90deg,#818cf8,#e0e7ff,#22d3ee);-webkit-background-clip:text;background-clip:text;color:transparent}
.pfn-oldgold{color:#ca8a04}.pfn-throne{color:#a855f7;text-shadow:0 0 6px rgba(168,85,247,.55)}.pfn-wrathmercy{background:linear-gradient(90deg,#ef4444,#f8fafc,#38bdf8);-webkit-background-clip:text;background-clip:text;color:transparent}
.pfn-sepia{color:#d6b98c}.pfn-grave{color:#a8a29e}.pfn-broker{color:#34d399}.pfn-lifer{color:#f43f5e}
.pff-trophy{background:linear-gradient(160deg,#78350f,#fbbf24 35%,#fef3c7 50%,#b45309 70%,#78350f);box-shadow:0 0 10px rgba(251,191,36,.5)}
.pff-chain{background:repeating-linear-gradient(90deg,#9ca3af 0 6px,#374151 6px 8px,#d1d5db 8px 14px,#374151 14px 16px)}
.pff-board{background:repeating-linear-gradient(0deg,#a16207 0 7px,#78350f 7px 8px);box-shadow:inset 0 0 0 2px #fef3c7}
.pff-bounty{background:radial-gradient(circle,#fef2f2 0 18%,#dc2626 20% 34%,#fef2f2 36% 50%,#dc2626 52%);box-shadow:0 0 10px rgba(220,38,38,.5)}
.pfn-ivory{color:#f5f0dc;text-shadow:0 0 4px rgba(120,113,108,.8)}.pfn-solder{background:linear-gradient(90deg,#cbd5e1,#64748b,#f8fafc);-webkit-background-clip:text;background-clip:text;color:transparent}
.pfn-paper{color:#d6c7a1}.pfn-fixer{color:#14b8a6}.pfn-huntred{color:#dc2626;text-shadow:0 0 5px rgba(220,38,38,.5)}
.pfn-makerblue{color:#3b82f6;text-shadow:0 0 5px rgba(59,130,246,.45)}.pfn-gemviolet{color:#a855f7;text-shadow:0 0 6px rgba(168,85,247,.6)}
.pff-loom{background:conic-gradient(#f43f5e 0 33%,#38bdf8 0 66%,#facc15 0);box-shadow:0 0 10px rgba(56,189,248,.5)}.pfn-paragon{background:linear-gradient(90deg,#f43f5e,#facc15,#22c55e,#38bdf8,#a855f7);-webkit-background-clip:text;background-clip:text;color:transparent}.pfn-gridgold{color:#eab308;text-shadow:0 0 6px rgba(234,179,8,.55)}
.pff-stars{background:conic-gradient(from 0deg,#22c55e,#3b82f6,#a855f7,#22c55e);box-shadow:0 0 10px rgba(168,85,247,.5)}
.pfsw{display:block;font-size:1.05em;padding:10px 4px;background:#0b1020;border-radius:6px;text-align:center;color:#f8fafc}
.pftop{margin-left:auto;padding:2px 6px!important;min-height:36px;display:inline-flex;align-items:center}.pftop .pffr{padding:2px;border-radius:7px;display:inline-flex}.pftop .pfav{width:22px;height:33px}.pftopi{font-size:20px}
#pfSheet,#pfSheetGone{position:fixed;inset:0;z-index:9000;background:var(--bg,#0b1020);display:flex;flex-direction:column;transform:translateX(100%);transition:transform .22s ease}#pfSheet.pfin{transform:none}
.pfsbar{display:flex;align-items:center;gap:10px;padding:8px 12px;padding-top:max(8px,env(safe-area-inset-top));border-bottom:1px solid var(--line);background:var(--panel)}.pfsbar .t{font-weight:700}
#pfSheetBody{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:12px 0 24px}#pfSheetBody>.pfview{overflow:visible}/* Claude Duet, 2026-12-22: the sheet body is the one scroller here; a second (never-scrolling) one inside it stopped the pinned avatar preview from sticking */html.pfopen,html.pfopen body{overflow:hidden}
@media(prefers-reduced-motion:reduce){#pfSheet,#pfSheetGone{transition:none}}
.pfcxsw{display:flex;gap:6px;margin:0 0 10px}.pfcxg{display:grid;grid-template-columns:1fr;gap:8px}@media(min-width:620px){.pfcxg{grid-template-columns:1fr 1fr}}
.pfcxm{display:flex;gap:10px;align-items:center;padding:8px 10px;border-radius:12px;border:1px solid var(--line);background:var(--panel)}.pfcxm.hard{border-color:#a16207;box-shadow:0 0 0 1px #a16207 inset}.pfcxm.locked{opacity:.7}
.pfcxi{width:56px;height:56px;flex:0 0 auto;image-rendering:pixelated;object-fit:contain;display:grid;place-items:center;font-size:30px;background:rgba(0,0,0,.18);border-radius:10px}.pfcxi svg{width:100%;height:100%}.pfcxs{filter:brightness(0) opacity(.55)}
.pfcxt{min-width:0;flex:1}.pfcxlk{grid-template-columns:1fr 1fr!important}@media(min-width:620px){.pfcxlk{grid-template-columns:repeat(4,1fr)!important}}.pfcxlk .pfcxm{flex-direction:column;text-align:center;gap:4px;padding:8px 6px}.pfcxlk .pfcxi{width:44px;height:44px}.pfcxh{background:#a16207;color:#fff}.pfcxl{padding:4px 10px}.pfcxr{display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-bottom:1px solid var(--line)}.pfcxr:last-child{border-bottom:0}.pfcxri{font-size:20px;width:26px;text-align:center}
@keyframes pfglow{0%,100%{box-shadow:0 0 8px rgba(253,224,71,.5)}50%{box-shadow:0 0 22px rgba(253,224,71,.95)}}
.pfcoll{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}@media(min-width:620px){.pfcoll{grid-template-columns:repeat(4,1fr)}}
.pfbg{display:flex;flex-direction:column;gap:4px;text-align:left;padding:6px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:inherit;min-height:44px}
.pfbg img{width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:8px}.pfbg b{font-size:13.5px}.pfbg small{font-size:12px;color:var(--mute)}
.pfbg.on{box-shadow:0 0 0 2px #facc15 inset}.pfbg.locked img{filter:grayscale(1) brightness(.45)}.pfbg.locked .pffr{filter:grayscale(.85) brightness(.55)}
.pffrc{align-items:center;text-align:center}.pffrc .pfav{width:42px;height:60px}
@media(prefers-reduced-motion:reduce){#pfToast{transition:none}.pff-godslayer{animation:none}}`;
  document.head.appendChild(css);

  /* for a later real account: the whole record, and a way to load one back */
  function exportData() { return P ? JSON.parse(JSON.stringify(Object.assign({ format: 'cataclysm-player', uid: uid() }, P))) : null; }

  W.gocProfile = { touch, view, cardHTML, scanAll, load, totals: () => P && totals(P), ACH, REW, summarize, merge, exportData, recordRecipe, codex: () => P && codexAll(P), ui: UI, open: openSheet, close: closeSheet, get data() { return P; } };
})();
