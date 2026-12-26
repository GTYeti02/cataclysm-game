/* God of the Cataclysm: the world map (Claude Duet, 2026-12-16, Jonathan: "When there is no active battle make it to where
   there's a world map that is accurate based on what you've explored. What you haven't explored or haven't heard rumors of
   make it to where there is a fog of war that's greyed out until you explore it. Make it to where the boss of an area will
   drop a map of the area surrounding it to find treasures or other things yet explored or groves of materials").

   What it shows: the hub town of the game's world and mode in the middle, the map areas of the books' Local Map around it
   (placed by their travel hours), the town's exits at the edge, and the places the story took the party that are not on
   the local map, as a trail out of the main gate. Dungeon Dive adds the Nine Floors as a ladder under the map.
   - Explored places (the party has been there) are drawn in full colour; the land around them is cleared of fog.
   - Heard of (a rumor, a map board, a DM line, a neighbour on a boss's map): a grey pin with a grey glimpse of the land.
   - Never heard of: under the fog, with no pin at all.
   - An area boss drops its Hidden Map (the books' "Hidden Map" table under each Local Map area): the map then shows its
     spots (caches, groves of materials, sealed kits), the gathering ground of that terrain, and the roads to the two
     nearest areas. A Surveyor's chart (Machine) or Spirit-ink chart (Primal), made at a crafting table, does the same for
     one area you've explored or heard of (Jonathan's rule: everything is craftable except what gods drop).

   Save data (game.explore): { key, at, seen{}, heard{}, cleared{}, maps{area:{name,src,done{}}}, trail[], floors{} }.
   The page calls gocWorldMap.note(g, dmReply, before) after each DM reply and saves game.explore; html(g) draws the Map tab;
   line(g) is the WORLD MAP line in the DM prompt (the Table DM reads its MAPS HELD part).
   Needs app/tabledm.js (window.gocTown) for the books' geography; app/gather.js (window.gocGather) for groves (optional). */
(function () {
  'use strict';
  const W = window;
  const H = () => W.gocHost || {};
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nn = s => String(s || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const bare = s => nn(s).replace(/^(the|a|an) /, '');
  const cap = t => t ? t[0].toUpperCase() + t.slice(1) : t;
  const slug = s => nn(s).replace(/ /g, '-').slice(0, 40);
  const hash = s => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = seed => { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const modeOf = g => { const gm = H().gmode; const m = gm ? gm(g) : (g && g.mode) || 'CORE'; return /dive/i.test(m) ? 'DIVE' : /asc/i.test(m) ? 'ASC' : 'CORE'; };
  const areaOf = g => (g && g.startArea && !g.startArea.hub && g.startArea.id) || ''; // Claude Duet 2026-12-19: the game's starting area
  const keyOf = g => (g && g.world || 'T') + '|' + modeOf(g) + (areaOf(g) ? '|' + areaOf(g) : '');
  const CHART = { T: "Surveyor's chart", P: 'Spirit-ink chart' };
  const CHART_RE = /surveyor'?s chart|spirit[- ]ink chart/i;
  const SZ = 128; // the map is laid out on a 128 x 128 grid and scaled up with crisp edges
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
  const HD = 2, N = SZ * HD; // Claude Duet 2026-12-18: drawn at twice that (256 x 256), smoothed and lightly textured

  /* ---------- geography from the books ---------- */
  const GEO = {}, LOADING = {};
  async function loadGeo(g) {
    const k = keyOf(g);
    if (GEO[k]) return GEO[k];
    if (LOADING[k]) return LOADING[k];
    LOADING[k] = (async () => {
      const T = W.gocTown;
      if (!T || !T.localMap) return null;
      const mode = modeOf(g);
      let map = null, town = null;
      try { map = await T.localMap(g.world, mode); } catch (e) { map = null; }
      try { town = T.starterTown ? await T.starterTown(g.world, mode, areaOf(g) || undefined) : null; } catch (e) { town = null; }
      const geo = layout(g.world, mode, map, town);
      if (geo && W.gocGather && W.gocGather.groundsAt) {
        for (const a of geo.areas) { try { a.grounds = await W.gocGather.groundsAt(g.world, mode, (a.terrain || '') + ' ' + a.name, 0); } catch (e) { a.grounds = null; } }
      }
      GEO[k] = geo;
      return geo;
    })().finally(() => { delete LOADING[k]; });
    return LOADING[k];
  }
  function kindOf(t) {
    const s = nn(t);
    const K = [['water', /marsh|swamp|bog|frog|dike|paddy|rice|pool|spring|river|lake|sluice|flood|water|drown|canal|culvert/],
      ['forest', /wood|forest|grove|bamboo|root|tree|orchard|deadfall|jungle|garden/],
      ['peak', /peak|ridge|mountain|cliff|crag|quarry|rock|stone|bone|skylight|roof/],
      ['burrow', /burrow|cave|den|hollow|pit|sink|tunnel|sewer|service/],
      ['rail', /rail|track|switch|road|overpass|highway|convoy|parking|deck|platform|bridge/],
      ['field', /field|farm|row|meadow|terrace|valley|ledge|herb|scarecrow|paddock|pasture/],
      ['neon', /neon|signal|glow|rad|arcade|penalty|glitch|blood moon|outpost/],
      ['ruin', /ruin|mall|shop|store|tower|station|pump|house|food court|wing|gate|building|shrine|tea|atrium|graveyard|factory/]];
    for (const [k, re] of K) if (re.test(s)) return k;
    return 'wild';
  }
  function layout(world, mode, map, town) {
    if (!map || !map.areas || !map.areas.length) return null;
    const R = rng(hash(world + mode + 'layout'));
    const areas = map.areas.map(a => Object.assign({}, a)).sort((a, b) => a.hours - b.hours);
    const hub = { id: 'town', name: (map.town && map.town.name) || (town && town.name) || 'Town', x: 0.5, y: 0.53, kind: 'town' };
    const exits = ((town && town.exits) || []).filter(e => !areas.some(a => bare(a.name) === bare(e.name.replace(/^(out|through) (the )?/i, ''))));
    // Claude Duet 2026-12-19: north is up. A place whose book text names a direction ("the East Gate", "under the east wall")
    // goes that way from town; a place that names a region or settlement ("toward the Rootwood", "to Bonefire") points at
    // it on the world map below. The rest fill the gaps as before.
    const WD = WORLD[world] || WORLD.T, hw = mode === 'DIVE' ? null : worldHub(WD, hub.name, town && town.region);
    const bearTo = txt => {
      if (!hw) return null;
      const s = ' ' + nn(txt) + ' ';
      for (const p of WD.towns.concat(WD.regions)) {
        const b = bare(p.name);
        if (b.length > 4 && s.includes(' ' + b + ' ') && Math.hypot(p.x - hw.x, p.y - hw.y) > 0.02) return Math.atan2(p.y - hw.y, p.x - hw.x);
      }
      return null;
    };
    const angOf = txt => { const d = dirOf(txt); return d != null ? d : bearTo(txt); };
    const slots = areas.length + 1; // one gap for the road out of the main gate
    const ex0 = exits[0];
    const fixedGate = ex0 ? angOf(ex0.name + ' ' + (ex0.text || '')) : null;
    const start = fixedGate != null ? fixedGate : R() * Math.PI * 2, step = Math.PI * 2 / slots;
    const order = areas.map((a, i) => i).sort((i, j) => hash(areas[i].id + 'o') - hash(areas[j].id + 'o'));
    const lo = areas[0].hours, hi = areas[areas.length - 1].hours;
    const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    const fixed = {};
    for (const a of areas) { const f = angOf(a.name + ' ' + (a.desc || '')); if (f != null) fixed[a.id] = angDiff(f, start) < 0.3 ? f + 0.35 : f; }
    const fixedAngs = Object.values(fixed);
    let cand = [];
    for (let k = 1; k < slots; k++) cand.push(start + k * step);
    const free = cand.filter(c => !fixedAngs.some(f => angDiff(c, f) < step * 0.5));
    cand = free.concat(cand.filter(c => !free.includes(c)));
    let ci = 0;
    order.forEach(ai => {
      const a = areas[ai];
      const ang = fixed[a.id] != null ? fixed[a.id] + (R() - 0.5) * 0.12 : cand[ci++ % cand.length] + (R() - 0.5) * step * 0.35;
      const r = 0.19 + 0.24 * (hi > lo ? (a.hours - lo) / (hi - lo) : 0.5) + (R() - 0.5) * 0.03;
      a.x = 0.5 + Math.cos(ang) * r; a.y = 0.53 + Math.sin(ang) * r * 0.92;
      a.kind = kindOf((a.terrain || '') + ' ' + a.name);
      a.ang = ang;
    });
    const gateAng = start; // the main exit (where the adventure opening begins) has the free gap
    const ex = exits.slice(0, 3).map((e, i) => {
      const fa = i === 0 ? null : angOf(e.name + ' ' + (e.text || ''));
      const ang = i === 0 ? gateAng : fa != null ? (angDiff(fa, gateAng) < 0.4 ? fa + 0.45 : fa) : gateAng + Math.PI + (i - 1.5) * 0.5;
      return { id: 'exit:' + slug(e.name), name: cap(e.name.replace(/^(out|through) /i, '')), text: e.text || '', x: 0.5 + Math.cos(ang) * 0.43, y: 0.53 + Math.sin(ang) * 0.4, ang, kind: 'exit', main: i === 0 };
    });
    const locs = ((town && town.locations) || []).map(l => ({ name: l.name, type: l.type, text: l.text }));
    return { world, mode, hub, areas, exits: ex, gateAng, locs, rumors: (town && town.rumors) || [], shrine: '', townDesc: (town && town.desc) || '', townRegion: (town && town.region) || '', hw };
  }

  /* ---------- directions ---------- */
  const DIRA = { east: 0, south: Math.PI / 2, west: Math.PI, north: -Math.PI / 2 };
  function dirOf(txt) {
    const s = ' ' + nn(txt) + ' ';
    let m = s.match(/ (north|south) ?(east|west)(ern|ward|wards)? /);
    if (m) return (DIRA[m[1]] + (m[1] === 'north' && m[2] === 'west' ? -Math.PI : DIRA[m[2]])) / 2;
    m = s.match(/ (north|south|east|west)(ern|ward|wards)? /);
    return m ? DIRA[m[1]] : null;
  }
  const DIR8 = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
  const dirName = ang => DIR8[((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8];

  /* ---------- the world (Claude Duet 2026-12-19) ----------
     Where the books' regions and settlements sit, north up, on a 0..1 square. The books give only hints (the Sky-Wound is
     above the eastern wastes, the Scar of the Dead crosses the continent, Mossgate is at the edge of the Rootwood, Bonefire
     a day and a half from it at the edge of the Scar, Saltwind is a cliff above the Drowned Coast); the rest is placed to
     fit them. Change a place here and the local maps and the DM's directions follow. The Sacred Grove is never placed: the
     books say it can't be found on any map. */
  const WORLD = {
    P: { name: 'The Primal Age',
      regions: [
        { name: 'The Thousand Peaks', x: 0.5, y: 0.19, r: 0.15, kind: 'peak' },
        { name: 'The Storm Steppe', x: 0.2, y: 0.25, r: 0.13, kind: 'steppe' },
        { name: 'The Rootwood', x: 0.29, y: 0.5, r: 0.13, kind: 'forest' },
        { name: 'The Drowned Coast', x: 0.075, y: 0.6, r: 0.08, kind: 'coast' },
        { name: 'The Hollow Cities', x: 0.68, y: 0.42, r: 0.1, kind: 'ruin' },
        { name: 'The Sky-Wound', x: 0.86, y: 0.3, r: 0.07, kind: 'wound' },
        { name: 'The Ember Flats', x: 0.8, y: 0.68, r: 0.09, kind: 'ember' },
        { name: 'The Glass Desert', x: 0.58, y: 0.84, r: 0.12, kind: 'desert' },
        { name: 'The Scar of the Dead', x: 0.5, y: 0.66, a: [0.1, 0.84], b: [0.92, 0.5], w: 0.032, kind: 'scar' }],
      towns: [
        { name: 'Mossgate', x: 0.4, y: 0.575 }, { name: 'The Outer Court of the Thousand Peaks', x: 0.5, y: 0.335 },
        { name: 'Bonefire', x: 0.465, y: 0.66 }, { name: "Lantern's Edge", x: 0.6, y: 0.47 }, { name: 'Saltwind', x: 0.12, y: 0.54 },
        { name: 'Last Watch', x: 0.8, y: 0.35 }, { name: 'The Anvil Town', x: 0.21, y: 0.41 }] },
    T: { name: 'The Machine Age',
      regions: [
        { name: 'Axiom', x: 0.5, y: 0.2, r: 0.1, kind: 'axiom' },
        { name: 'The Static Highlands', x: 0.24, y: 0.2, r: 0.13, kind: 'peak' },
        { name: 'The Heap', x: 0.76, y: 0.2, r: 0.085, kind: 'heap' },
        { name: 'The Rootwood', x: 0.28, y: 0.48, r: 0.11, kind: 'forest' },
        { name: 'The Drowned Coast', x: 0.075, y: 0.57, r: 0.08, kind: 'coast' },
        { name: 'The Rift Fields', x: 0.73, y: 0.47, r: 0.12, kind: 'rift' },
        { name: 'The Sky-Wound', x: 0.885, y: 0.36, r: 0.06, kind: 'wound' },
        { name: 'The Neon Wastes', x: 0.34, y: 0.67, r: 0.1, kind: 'neon' },
        { name: 'The Fallout Basin', x: 0.56, y: 0.64, r: 0.085, kind: 'basin' },
        { name: 'The Glass Desert', x: 0.6, y: 0.86, r: 0.11, kind: 'desert' },
        { name: 'The Scar of the Dead', x: 0.5, y: 0.73, a: [0.06, 0.86], b: [0.94, 0.62], w: 0.03, kind: 'scar' }],
      towns: [
        { name: 'Mossgate', x: 0.39, y: 0.565 }, { name: 'Last Light', x: 0.61, y: 0.47 }, { name: 'Bonefire', x: 0.465, y: 0.715 },
        { name: 'Neon Row', x: 0.31, y: 0.7 }, { name: 'Rustmarket', x: 0.73, y: 0.28 }, { name: 'Signal Hill', x: 0.3, y: 0.31 },
        { name: 'Saltwind', x: 0.12, y: 0.51 }, { name: "Doc's Hollow", x: 0.53, y: 0.6 }, { name: 'Last Watch', x: 0.84, y: 0.41 },
        { name: 'The Anvil Town', x: 0.2, y: 0.4 }] }
  };
  const LOC = 0.07; // how much of the world one local map covers (about a day's walk across)
  function worldHub(WD, name, region) {
    const s = ' ' + nn(name) + ' ';
    const t = WD.towns.find(t => s.includes(' ' + bare(t.name) + ' ')) || WD.towns.find(t => bare(t.name) === bare(name));
    if (t) return { x: t.x, y: t.y, t };
    const rg = WD.regions.find(r => r.r && nn(region).includes(bare(r.name)));
    return rg ? { x: rg.x, y: rg.y + rg.r * 0.8, t: null } : null;
  }
  // the region the town is in: the one its book line names ("The edge of the Rootwood"), else the nearest
  const homeOf = geo => homeRegion(WORLD[geo.world] || WORLD.T, geo.hw, geo.townRegion);
  function homeRegion(WD, hw, txt) {
    if (!hw) return null;
    if (txt) { const s = ' ' + nn(txt) + ' ', named = WD.regions.find(r => s.includes(' ' + bare(r.name) + ' ')); if (named) return named; }
    let best = null, bd = 9;
    for (const r of WD.regions) {
      const d = r.a ? segDist(hw.x, hw.y, r.a[0], r.a[1], r.b[0], r.b[1]) / (r.w * 3) : Math.hypot(hw.x - r.x, hw.y - r.y) / r.r;
      if (d < bd) { bd = d; best = r; }
    }
    return best;
  }
  function segDist(x, y, ax, ay, bx, by) {
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
    return Math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by - ay)));
  }

  /* ---------- the save record ---------- */
  function fresh(g) { return { v: 1, key: keyOf(g), at: 'town', seen: { town: 1 }, heard: {}, cleared: {}, maps: {}, trail: [], floors: {}, path: ['town'] }; }
  function rec(g) {
    let e = g.explore;
    if (!e || e.key !== keyOf(g)) e = fresh(g);
    for (const k of ['seen', 'heard', 'cleared', 'maps', 'floors']) if (!e[k] || typeof e[k] !== 'object') e[k] = {};
    if (!Array.isArray(e.trail)) e.trail = [];
    return e;
  }
  const findArea = (geo, txt) => {
    const s = ' ' + nn(txt) + ' ';
    let best = null;
    for (const a of geo.areas) { const b = bare(a.name); if (b.length > 3 && s.includes(' ' + b + ' ') && (!best || b.length > bare(best.name).length)) best = a; }
    return best;
  };
  const GENERIC = /^(|—|-|the wilds|wilds|on the road|the road|camp|campsite|nowhere|unknown|somewhere|travel|travelling|traveling|the party|story|battle|fight)$/;
  function placeOfScene(geo, scene) {
    const raw = String(scene || '').trim();
    if (!raw) return null;
    if (/^on the road\b/i.test(raw)) return { road: true };
    const fl = raw.match(/^floor (\d+)\b/i);
    if (fl) return { floor: +fl[1], name: raw.replace(/^floor \d+:\s*/i, '') };
    const a = findArea(geo, raw);
    if (a) return { id: a.id };
    const head = raw.split(/\s*(?::| — | - |,)\s*/)[0];
    if (bare(head) === bare(geo.hub.name) || nn(raw).startsWith(bare(geo.hub.name)) || nn(raw).includes(bare(geo.hub.name).split(' ')[0] + ' ') && bare(geo.hub.name).length > 6 && nn(raw).includes(bare(geo.hub.name))) return { id: 'town' };
    if (geo.locs.some(l => bare(l.name) && nn(raw).includes(bare(l.name)))) return { id: 'town' };
    const ex = geo.exits.find(x => bare(x.name).length > 4 && nn(raw).includes(bare(x.name)));
    if (ex) return { id: ex.id };
    const nm = head.replace(/^(at|in|inside|outside|near) /i, '').trim().slice(0, 40);
    if (GENERIC.test(nn(nm)) || nm.length < 3) return null;
    return { other: nm };
  }
  function mentions(geo, text) {
    const s = ' ' + nn(text) + ' ', out = [];
    for (const a of geo.areas) { const b = bare(a.name); if (b.length > 3 && s.includes(' ' + b + ' ')) out.push(a.id); }
    for (const x of geo.exits) { const b = bare(x.name); if (b.length > 5 && s.includes(' ' + b + ' ')) out.push(x.id); }
    return out;
  }
  function nearest(geo, a, n) {
    return geo.areas.filter(b => b.id !== a.id).map(b => [b, Math.hypot(b.x - a.x, b.y - a.y)]).sort((p, q) => p[1] - q[1]).slice(0, n).map(p => p[0]);
  }
  function giveMap(e, geo, areaId, name, src, spots) {
    const a = geo.areas.find(x => x.id === areaId);
    if (!a) return null;
    const old = e.maps[areaId];
    const done = Object.assign({}, old && old.done);
    for (const s of spots || []) if (s.done) done[s.id] = 1;
    e.maps[areaId] = { name: name || (old && old.name) || 'Hidden map', src: (old && old.src) || src, done };
    if (!e.seen[areaId]) e.heard[areaId] = e.heard[areaId] || 1;
    const nb = nearest(geo, a, 2);
    for (const b of nb) if (!e.seen[b.id]) e.heard[b.id] = e.heard[b.id] || 1;
    return { a, nb, first: !old };
  }
  function addTrail(e, name, floor) {
    const id = 'x:' + slug(name);
    const sl = id.slice(2), part = (a, b) => b.length >= 5 && ('-' + a + '-').includes('-' + b + '-');
    let t = e.trail.find(x => x.id === id) || e.trail.find(x => (x.floor || 0) === (floor || 0) && (part(x.id.slice(2), sl) || part(sl, x.id.slice(2)))); // "Lights Out in Dimwater" and "Dimwater" are one place
    if (!t) { t = { id, name: String(name).slice(0, 40), floor: floor || 0 }; e.trail.push(t); if (e.trail.length > 30) e.trail.splice(0, e.trail.length - 30); }
    return t;
  }

  /* Claude Duet 2026-12-19: the way the party walked, in order (e.path, place ids), drawn as straight lines on the map.
     Places past the main gate (the story's own places) mean the party went out through it, so that gate counts as explored. */
  function gateFix(e, geo) {
    const gx = geo.exits.find(x => x.main);
    if (gx && e.trail.some(t => !t.floor) && !e.seen[gx.id]) { e.seen[gx.id] = e.seen[gx.id] || 1; delete e.heard[gx.id]; }
  }
  function pathOf(e) {
    if (Array.isArray(e.path) && e.path.length) return e.path;
    // an older save: rebuild it from what was explored (town, the story's places out of the gate, then areas by when)
    const p = ['town'].concat(e.trail.filter(t => !t.floor).map(t => t.id));
    Object.keys(e.seen).filter(id => id !== 'town' && !id.startsWith('x:') && !id.startsWith('exit:')).sort((a, b) => (+e.seen[a] || 0) - (+e.seen[b] || 0)).forEach(id => p.push(id));
    if (e.at && e.at !== 'floor' && p[p.length - 1] !== e.at) p.push(e.at);
    return p;
  }
  function walk(e, geo, id) {
    const p = pathOf(e).slice();
    if (p[p.length - 1] !== id) p.push(id);
    e.path = p.slice(-60);
    gateFix(e, geo);
  }

  /* After each DM reply. o = the reply, before = { scene, init } from before it. Returns lines for a 🗺️ post. */
  async function note(g, o, before) {
    const geo = await loadGeo(g).catch(() => null);
    const e = rec(g);
    const said = [];
    if (!geo) { g.explore = e; return said; }
    const fight = (o && Array.isArray(o.combatants) && o.combatants.length) || ((g.init || []).length && !(o && o.endCombat));
    const text = [o && o.narration, o && o.summary].filter(Boolean).join(' ');
    // rumors and mentions: heard of
    for (const id of mentions(geo, text)) if (!e.seen[id]) e.heard[id] = e.heard[id] || 1;
    if (o && o.map && Array.isArray(o.map.areas)) for (const a of o.map.areas) { const ga = geo.areas.find(x => x.id === a.id) || findArea(geo, a.name || ''); if (ga && !e.seen[ga.id]) e.heard[ga.id] = 1; }
    // where the party is now
    const floor = modeOf(g) === 'DIVE' && o && o.dive && +o.dive.floor ? +o.dive.floor : modeOf(g) === 'DIVE' && g.dive ? +g.dive.floor || 1 : 0;
    if (floor) e.floors[floor] = 1;
    let moved = null;
    if (o && o.travel && o.travel.to && !(o.travel.encounter && fight)) {
      const to = o.travel.to === 'town' ? 'town' : (geo.areas.find(x => x.id === o.travel.to) || {}).id;
      if (to) moved = to;
    }
    // the same scene name as before means the party has not gone anywhere (the Table DM keeps the adventure's name as the scene while the party is still in town)
    const sameScene = !!(before && before.scene && e.at && nn(before.scene) === nn(o && o.scene || ''));
    if (!moved && o && o.scene) {
      const p = placeOfScene(geo, o.scene);
      if (p && p.id) moved = p.id;
      else if (p && p.floor) { e.floors[p.floor] = 1; if (p.floor > 1) moved = 'floor'; }
      else if (p && p.other && sameScene) { /* stays where it is */ }
      else if (p && p.other && !(floor > 1) && e.at === 'town' && !(o.travel) && (' ' + nn(text) + ' ').includes(' ' + bare(geo.hub.name).split(' ')[0] + ' ')) moved = 'town'; // a tavern or square inside town that the books don't list
      else if (p && p.other && !(floor > 1)) { const t = addTrail(e, p.other, 0); moved = t.id; }
      else if (p && p.other && floor > 1) { addTrail(e, p.other, floor); moved = 'floor'; }
    }
    if (floor > 1) moved = 'floor';
    if (moved) {
      e.at = moved;
      if (moved !== 'floor') { e.seen[moved] = e.seen[moved] || Date.now(); delete e.heard[moved]; }
      if (moved !== 'floor') walk(e, geo, moved);
    }
    // boss maps: the Table DM sends hiddenMap; with an AI DM, a fight that ends with the area's boss in it drops the map
    let got = null;
    if (o && o.hiddenMap && o.hiddenMap.area) {
      const isNew = !e.maps[o.hiddenMap.area];
      got = giveMap(e, geo, o.hiddenMap.area, o.hiddenMap.name, 'boss', o.hiddenMap.spots);
      if (isNew || o.endCombat) e.cleared[o.hiddenMap.area] = 1;
    } else if (o && o.endCombat && !(floor > 1) && before && Array.isArray(before.init) && W.gocTown && W.gocTown.bossMapDrop) {
      const here = geo.areas.find(a => a.id === e.at) || findArea(geo, (before.scene || '') + ' ' + (o.scene || ''));
      const foes = before.init.filter(x => !x.pc).map(x => nn(x.name));
      if (here && here.boss && foes.some(f => f.includes(bare(here.boss)) || bare(here.boss).includes(f.replace(/ \d+$/, '')))) {
        e.cleared[here.id] = 1;
        if (!e.maps[here.id]) {
          const d = await W.gocTown.bossMapDrop(g.world, modeOf(g), here.id).catch(() => null);
          if (d) got = giveMap(e, geo, here.id, d.name, 'boss', []);
        }
      }
    }
    if (got && got.first) {
      const m = e.maps[got.a.id];
      await mapData(g, got.a.id);
      said.push('The boss of ' + got.a.name + ' dropped ' + m.name + '. It is on your map now: ' + spotsCount(got.a) + ' hidden spots' + (got.a.grounds ? ', a gathering ground' : '') + (got.nb.length ? ', and the way to ' + got.nb.map(b => b.name).join(' and ') : '') + '.');
    }
    g.explore = e;
    return said;
  }
  const spotsCount = a => (MAPS[a && a.id] ? MAPS[a.id].spots.length : 0) || 'its';

  /* hidden map details (spots and loot) come from the Table DM's bossMapDrop, cached per area */
  const MAPS = {};
  async function mapData(g, areaId) {
    if (MAPS[areaId]) return MAPS[areaId];
    if (!W.gocTown || !W.gocTown.bossMapDrop) return null;
    const d = await W.gocTown.bossMapDrop(g.world, modeOf(g), areaId).catch(() => null);
    if (d) MAPS[areaId] = d;
    return d;
  }

  /* the WORLD MAP line for the DM prompt */
  function line(g) {
    const geo = GEO[keyOf(g)];
    const e = g && g.explore && g.explore.key === keyOf(g) ? g.explore : null;
    if (!geo || !e) return '';
    const nm = id => id === 'town' ? geo.hub.name : ((geo.areas.find(a => a.id === id) || geo.exits.find(x => x.id === id) || e.trail.find(t => t.id === id)) || {}).name;
    const seen = Object.keys(e.seen).map(nm).filter(Boolean), heard = Object.keys(e.heard).filter(id => !e.seen[id]).map(nm).filter(Boolean);
    const held = Object.keys(e.maps).map(id => id + ' (' + e.maps[id].name + (Object.keys(e.maps[id].done || {}).length ? '; spots done ' + Object.keys(e.maps[id].done).map(s => s.split('#')[1]).join(',') : '') + ')');
    if (!seen.length && !heard.length && !held.length) return '';
    return 'WORLD MAP: explored ' + (seen.join(', ') || 'nothing yet') + (heard.length ? '; heard of ' + heard.join(', ') : '') + '.' + (held.length ? ' MAPS HELD: ' + held.join('; ') + '.' : '') + dirLine(geo, e);
  }
  // Claude Duet 2026-12-19: the player's map has a compass, so the DM says the same directions the map shows
  function dirLine(geo, e) {
    const hx = geo.hub.x, hy = geo.hub.y, d = p => dirName(Math.atan2(p.y - hy, p.x - hx));
    const near = geo.exits.filter(x => x.main || e.seen[x.id] || e.heard[x.id]).map(x => x.name + ' ' + d(x))
      .concat(geo.areas.filter(a => e.seen[a.id] || e.heard[a.id] || e.maps[a.id]).map(a => a.name + ' ' + d(a)));
    let far = [];
    const WD = WORLD[geo.world];
    if (geo.hw && WD) {
      far = WD.regions.concat(WD.towns).filter(p => !(geo.hw.t && p === geo.hw.t))
        .map(p => [p, p.a ? segDist(geo.hw.x, geo.hw.y, p.a[0], p.a[1], p.b[0], p.b[1]) : Math.hypot(p.x - geo.hw.x, p.y - geo.hw.y)])
        .sort((a, b) => a[1] - b[1]).slice(0, 5).map(([p]) => {
          let tx = p.x, ty = p.y;
          if (p.a) { const t = Math.max(0, Math.min(1, ((geo.hw.x - p.a[0]) * (p.b[0] - p.a[0]) + (geo.hw.y - p.a[1]) * (p.b[1] - p.a[1])) / ((p.b[0] - p.a[0]) ** 2 + (p.b[1] - p.a[1]) ** 2))); tx = p.a[0] + t * (p.b[0] - p.a[0]); ty = p.a[1] + t * (p.b[1] - p.a[1]); }
          return p.name + ' ' + dirName(Math.atan2(ty - geo.hw.y, tx - geo.hw.x));
        });
    }
    if (!near.length && !far.length) return '';
    return ' DIRECTIONS from ' + geo.hub.name + ' (north is up on the players\' map; use these when you say which way): ' + near.concat(far).join('; ') + '.';
  }

  /* ---------- drawing ---------- */
  const PAL = {
    T: { ground: [[86, 80, 62], [96, 88, 66], [78, 73, 58]], speck: [110, 100, 74], road: [168, 150, 110],
      water: [[52, 84, 92], [64, 102, 110]], forest: [[48, 74, 50], [36, 58, 40]], peak: [[112, 108, 100], [86, 82, 78]], burrow: [[60, 50, 44], [44, 36, 32]],
      rail: [[92, 86, 80], [122, 112, 98]], field: [[104, 110, 70], [118, 120, 76]], neon: [[70, 52, 96], [196, 80, 200]], ruin: [[96, 92, 90], [70, 68, 66]], wild: [[90, 84, 64], [76, 70, 56]] },
    P: { ground: [[84, 104, 66], [94, 114, 72], [76, 94, 60]], speck: [116, 132, 84], road: [176, 156, 112],
      water: [[54, 96, 106], [70, 118, 126]], forest: [[40, 78, 52], [30, 62, 42]], peak: [[120, 116, 106], [92, 88, 82]], burrow: [[70, 58, 46], [52, 42, 34]],
      rail: [[120, 104, 80], [140, 124, 96]], field: [[132, 140, 78], [150, 150, 86]], neon: [[120, 40, 44], [200, 70, 60]], ruin: [[118, 108, 96], [94, 86, 78]], wild: [[86, 102, 64], [74, 90, 56]] }
  };
  const FOG = [[58, 62, 68], [66, 70, 76], [52, 56, 62]];
  const TERR = {};
  function terrain(geo) {
    const k = geo.world + geo.mode;
    if (TERR[k]) return TERR[k];
    const P = PAL[geo.world] || PAL.T, R = rng(hash(k + 'paint'));
    const px = new Uint8ClampedArray(SZ * SZ * 3);
    const set = (x, y, c) => { if (x < 0 || y < 0 || x >= SZ || y >= SZ) return; const i = (y * SZ + x) * 3; px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; };
    for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) { const n = hash(x * 131 + y * 7919 + k.length) % 100; set(x, y, n < 6 ? P.speck : P.ground[n % 3]); }
    // terrain blobs around each area
    for (const a of geo.areas) {
      const cx = a.x * SZ, cy = a.y * SZ, rad = 9 + (hash(a.id) % 4), cols = P[a.kind] || P.wild;
      for (let y = Math.floor(cy - rad - 3); y <= cy + rad + 3; y++) for (let x = Math.floor(cx - rad - 3); x <= cx + rad + 3; x++) {
        const d = Math.hypot(x - cx, y - cy) + ((hash(x * 17 + y * 31 + a.id.length) % 5) - 2);
        if (d > rad) continue;
        const h = hash(x * 7 + y * 13 + 1);
        let c = cols[h % cols.length];
        if (a.kind === 'forest' && h % 7 === 0) c = [24, 44, 30];
        if (a.kind === 'water' && (y % 3 === 0) && h % 4 === 0) c = [120, 160, 170];
        if (a.kind === 'field' && (y % 2 === 0)) c = cols[1];
        if (a.kind === 'peak' && h % 9 === 0) c = [168, 164, 156];
        if (a.kind === 'ruin' && (x % 4 === 0 || y % 4 === 0)) c = [64, 62, 60];
        if (a.kind === 'rail' && Math.abs((y - cy) - (x - cx) * 0.3) < 1) c = [140, 132, 120];
        if (a.kind === 'neon' && h % 11 === 0) c = cols[1];
        if (a.kind === 'burrow' && d < 2.5) c = [20, 16, 14];
        set(x, y, c);
      }
    }
    // roads from the town to each area and to the exits
    const road = (x0, y0, x1, y1, bend) => {
      const mx = (x0 + x1) / 2 + bend * (y1 - y0) * 0.18, my = (y0 + y1) / 2 - bend * (x1 - x0) * 0.18;
      for (let t = 0; t <= 1; t += 0.004) {
        const x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * mx + t * t * x1, y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * my + t * t * y1;
        if (Math.floor(t * 250) % 5 !== 4) set(Math.round(x), Math.round(y), P.road);
      }
    };
    const hx = geo.hub.x * SZ, hy = geo.hub.y * SZ;
    geo.areas.forEach((a, i) => road(hx, hy, a.x * SZ, a.y * SZ, (i % 2 ? 1 : -1) * (0.5 + R())));
    geo.exits.forEach(x => road(hx, hy, x.x * SZ, x.y * SZ, 0.3));
    // the town: a wall ring and roofs
    for (let y = -8; y <= 8; y++) for (let x = -8; x <= 8; x++) {
      const d = Math.hypot(x, y);
      if (d > 7.2 && d < 8.4) set(Math.round(hx + x), Math.round(hy + y), [70, 64, 58]);
      else if (d <= 7.2) set(Math.round(hx + x), Math.round(hy + y), (hash(x * 3 + y * 5 + 9) % 3 === 0) ? [150, 74, 56] : (x + y) % 3 === 0 ? [176, 150, 112] : [120, 108, 90]);
    }
    // Claude Duet 2026-12-18: smooth to 256 x 256 (Scale2x) and add a light texture, so edges round off and the ground has grain
    const hd = new Uint8ClampedArray(N * N * 3), at = (x, y) => (Math.min(SZ - 1, Math.max(0, y)) * SZ + Math.min(SZ - 1, Math.max(0, x))) * 3;
    const same = (a, b) => px[a] === px[b] && px[a + 1] === px[b + 1] && px[a + 2] === px[b + 2];
    for (let y = 0; y < SZ; y++) for (let x = 0; x < SZ; x++) {
      const P0 = at(x, y), A = at(x, y - 1), B = at(x + 1, y), C = at(x - 1, y), D = at(x, y + 1);
      const q = [P0, P0, P0, P0];
      if (same(C, A) && !same(C, D) && !same(A, B)) q[0] = A;
      if (same(A, B) && !same(A, C) && !same(B, D)) q[1] = B;
      if (same(D, C) && !same(D, B) && !same(C, A)) q[2] = C;
      if (same(B, D) && !same(B, A) && !same(D, C)) q[3] = D;
      for (let j = 0; j < 4; j++) {
        const fx = x * 2 + (j & 1), fy = y * 2 + (j >> 1), o = (fy * N + fx) * 3, s0 = q[j];
        const t = (hash(fx * 73 + fy * 9151 + 3) % 9) - 4 + ((fx + fy) & 1 ? 0 : -2);
        hd[o] = px[s0] + t; hd[o + 1] = px[s0 + 1] + t; hd[o + 2] = px[s0 + 2] + t;
      }
    }
    TERR[k] = hd;
    return hd;
  }
  /* the whole world, Claude Duet 2026-12-19: coast, regions, the Scar, drawn once per world at 384 x 384 */
  const WN = 512, WTEX = {}, WV = 384; // world texture size, and the canvas size for the two far views
  const WCOL = {
    peak: [[118, 112, 104], [92, 88, 82], [206, 210, 214]], steppe: [[124, 132, 74], [140, 146, 84], [196, 206, 120]], forest: [[44, 78, 50], [32, 60, 40], [22, 42, 28]],
    coast: [[34, 58, 70], [26, 46, 56], [70, 96, 104]], ruin: [[100, 96, 100], [78, 76, 82], [140, 132, 120]], wound: [[96, 32, 40], [64, 22, 30], [236, 70, 82]],
    ember: [[54, 38, 36], [40, 30, 30], [226, 116, 52]], desert: [[196, 178, 128], [178, 160, 112], [226, 236, 238]], scar: [[62, 56, 52], [46, 42, 40], [24, 20, 20]],
    axiom: [[40, 42, 52], [56, 60, 74], [150, 200, 230]], heap: [[104, 88, 70], [130, 110, 82], [168, 150, 110]], rift: [[66, 64, 96], [80, 78, 114], [120, 220, 232]],
    neon: [[68, 52, 92], [86, 66, 112], [226, 96, 220]], basin: [[76, 100, 60], [92, 118, 66], [150, 230, 90]]
  };
  const ih = n => { n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); return (n ^ (n >>> 16)) >>> 0; };
  function vn(x, y, sc, seed) { // smooth value noise, 0..1
    const X = x * sc, Y = y * sc, x0 = Math.floor(X), y0 = Math.floor(Y), fx = X - x0, fy = Y - y0, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = ih(x0 * 374761 + y0 * 668265 + seed) % 1000, b = ih((x0 + 1) * 374761 + y0 * 668265 + seed) % 1000, c = ih(x0 * 374761 + (y0 + 1) * 668265 + seed) % 1000, d = ih((x0 + 1) * 374761 + (y0 + 1) * 668265 + seed) % 1000;
    return ((a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy) / 1000;
  }
  function worldTex(world) {
    if (WTEX[world]) return WTEX[world];
    const WD = WORLD[world] || WORLD.T, P = PAL[world] || PAL.T, sd = hash(world + 'world') % 100000;
    const px = new Uint8ClampedArray(WN * WN * 3), own = new Int16Array(WN * WN);
    const rs = WD.regions;
    for (let Y = 0; Y < WN; Y++) for (let X = 0; X < WN; X++) {
      const x = (X + 0.5) / WN, y = (Y + 0.5) / WN, i = Y * WN + X, h = ih(X * 7919 + Y * 104729 + sd);
      const dx = (x - 0.5) / 0.455, dy = (y - 0.52) / 0.43;
      const dd = Math.hypot(dx, dy) - (vn(x, y, 7, sd) - 0.5) * 0.28 - (vn(x, y, 19, sd + 7) - 0.5) * 0.1;
      let c, o = -1;
      if (dd > 1) { // the sea, with a lighter shelf by the shore and a few waves
        c = dd < 1.03 ? [58, 92, 108] : dd < 1.07 ? [40, 70, 90] : (h % 29 === 0 ? [60, 92, 116] : [28, 50, 70]);
        o = -2;
      } else {
        const wob = (vn(x, y, 22, sd + 3) - 0.5) * 0.5 + (vn(x, y, 55, sd + 5) - 0.5) * 0.18;
        let best = 9;
        for (let k = 0; k < rs.length; k++) {
          const r = rs[k], d = r.a ? segDist(x, y, r.a[0], r.a[1], r.b[0], r.b[1]) / r.w : Math.hypot(x - r.x, (y - r.y) * 1.08) / r.r;
          if (d < best && d + wob * (r.a ? 0.7 : 1) < 1) { best = d; o = k; }
        }
        if (o >= 0) {
          const r = rs[o], cols = WCOL[r.kind] || WCOL.ruin;
          const n2 = vn(x, y, 90, sd + 11);
          c = n2 > 0.5 ? cols[0] : cols[1];
          const f = h % 13;
          if (r.kind === 'peak') { const ridge = vn(x, y, 60, sd + 13); c = ridge > 0.7 ? (best < 0.6 ? cols[2] : [150, 144, 134]) : ridge < 0.3 ? [72, 68, 64] : c; }
          else if (r.kind === 'forest' && vn(x, y, 140, sd + 17) > 0.62) c = cols[2];
          else if (r.kind === 'desert' && (f === 0 || vn(x, y, 40, sd + 19) > 0.72)) c = f === 0 ? cols[2] : [212, 196, 146];
          else if ((r.kind === 'axiom' || r.kind === 'ruin') && (X % 6 === 0 || Y % 6 === 0)) c = r.kind === 'axiom' && f < 2 ? cols[2] : [50, 50, 56];
          else if ((r.kind === 'neon' || r.kind === 'rift' || r.kind === 'basin' || r.kind === 'ember') && (f === 0 || vn(x, y, 70, sd + 23) > 0.78)) c = cols[2];
          else if (r.kind === 'scar' && best < 0.3 + (vn(x, y, 80, sd + 29) - 0.5) * 0.3) c = cols[2];
          else if (r.kind === 'wound' && Math.abs((x - r.x) * 1.2 + (y - r.y) * 0.35 + (vn(x, y, 60, sd + 31) - 0.5) * 0.02) < 0.007) c = cols[2];
          else if (r.kind === 'coast' && vn(x, y, 50, sd + 37) > 0.6) c = cols[2];
          else if (r.kind === 'steppe' && (Y % 3 === 0) && f < 6) c = cols[2];
        } else { const n3 = vn(x, y, 30, sd + 41); c = h % 23 === 0 ? P.speck : P.ground[n3 < 0.35 ? 2 : n3 < 0.65 ? 0 : 1]; }
      }
      const t = (h % 7) - 3;
      px[i * 3] = c[0] + t; px[i * 3 + 1] = c[1] + t; px[i * 3 + 2] = c[2] + t;
      own[i] = o;
    }
    return (WTEX[world] = { px, own });
  }
  // which regions the party knows first-hand: the hub's own, and any whose name the story's places or exits carry
  function litRegions(geo, e) {
    const WD = WORLD[geo.world] || WORLD.T, out = new Set();
    const home = homeOf(geo);
    if (home) out.add(WD.regions.indexOf(home));
    const names = e.trail.map(t => t.name).concat(geo.exits.filter(x => e.seen[x.id]).map(x => x.name + ' ' + x.text)).map(s => ' ' + nn(s) + ' ');
    WD.regions.forEach((r, k) => { const b = bare(r.name); if (names.some(s => s.includes(' ' + b + ' '))) out.add(k); });
    return out;
  }
  // vw: the square of the world shown, {x, y, w}
  function paintWorld(cv, g, geo, vw) {
    const ctx = cv.getContext && cv.getContext('2d');
    if (!ctx) return;
    const e = rec(g), T = worldTex(geo.world), lit = litRegions(geo, e);
    const M = cv.width || WV, img = ctx.createImageData(M, M), out = img.data;
    const hw = geo.hw;
    for (let Y = 0; Y < M; Y++) for (let X = 0; X < M; X++) {
      const wx = vw.x + (X + 0.5) / M * vw.w, wy = vw.y + (Y + 0.5) / M * vw.w;
      const tx = Math.min(WN - 1, Math.max(0, Math.floor(wx * WN))), ty = Math.min(WN - 1, Math.max(0, Math.floor(wy * WN)));
      const ti = ty * WN + tx, b = ti * 3, o = (Y * M + X) * 4;
      let r0 = T.px[b], g0 = T.px[b + 1], b0 = T.px[b + 2];
      let k = lit.has(T.own[ti]) ? 1 : 0;
      if (hw) { const d = Math.hypot(wx - hw.x, wy - hw.y) / (LOC * 0.75); if (d < 1) k = 1; else if (d < 1.35 && (1.35 - d) / 0.35 > BAYER[(Y & 3) * 4 + (X & 3)]) k = 1; }
      if (!k) { // known only from stories: faded and darker, the shapes and a little colour still showing
        const gy = 0.3 * r0 + 0.59 * g0 + 0.11 * b0;
        if (T.own[ti] === -2) { r0 = r0 * 0.75 + 6; g0 = g0 * 0.75 + 8; b0 = b0 * 0.8 + 10; }
        else { r0 = (gy * 0.55 + r0 * 0.45) * 0.78 + 10; g0 = (gy * 0.55 + g0 * 0.45) * 0.78 + 11; b0 = (gy * 0.55 + b0 * 0.45) * 0.78 + 16; }
      }
      out[o] = r0; out[o + 1] = g0; out[o + 2] = b0; out[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  function paint(cv, g, geo) {
    const e = rec(g);
    const ctx = cv.getContext && cv.getContext('2d');
    if (!ctx) return;
    const base = terrain(geo);
    const img = ctx.createImageData(N, N), out = img.data;
    const lit = [];
    const pos = id => id === 'town' ? geo.hub : geo.areas.find(a => a.id === id) || geo.exits.find(x => x.id === id) || trailPos(geo, e).find(t => t.id === id);
    lit.push([geo.hub.x * SZ, geo.hub.y * SZ, 17, 1]);
    for (const id of Object.keys(e.seen)) { const p = pos(id); if (p) lit.push([p.x * SZ, p.y * SZ, p.kind === 'exit' ? 9 : 15, 1]); }
    for (const id of Object.keys(e.heard)) { if (e.seen[id]) continue; const p = pos(id); if (p) lit.push([p.x * SZ, p.y * SZ, 8, 0.5]); }
    for (const t of trailPos(geo, e)) lit.push([t.x * SZ, t.y * SZ, 7, 1]);
    for (const id of Object.keys(e.maps)) { const a = geo.areas.find(x => x.id === id); if (a) lit.push([a.x * SZ, a.y * SZ, 17, 1]); }
    const walked = Object.keys(e.seen).map(pos).filter(p => p && p !== geo.hub);
    // Claude Duet 2026-12-19: the land along the straight path the party walked is clear too
    const segs = walked.map(p => [geo.hub, p]);
    const pp = pathOf(e).map(pos).filter(Boolean);
    for (let i = 1; i < pp.length; i++) if (pp[i] !== pp[i - 1]) segs.push([pp[i - 1], pp[i]]);
    for (let Y = 0; Y < N; Y++) for (let X = 0; X < N; X++) {
      const x = (X + 0.5) / HD, y = (Y + 0.5) / HD; // logical position on the 128 grid
      let lv = 0;
      for (const [cx, cy, r, v] of lit) {
        const d = Math.hypot(x - cx, y - cy);
        if (d < r - 2.5) lv = Math.max(lv, v);
        else if (d < r + 1) { const dith = (r + 1 - d) / 3.5 > BAYER[(Y & 3) * 4 + (X & 3)] ? v : 0; lv = Math.max(lv, dith * (v === 1 ? 1 : 0.5)); } // ordered dither: the fog edge fades out
      }
      if (lv < 1) for (const [p0, p] of segs) { // the road you walked is clear too
        const ax = p0.x * SZ, ay = p0.y * SZ, bx = p.x * SZ, by = p.y * SZ;
        const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
        if (Math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by - ay))) < 3.2) { lv = Math.max(lv, 0.8); break; }
      }
      const i = (Y * N + X), b = i * 3, o = i * 4;
      const r0 = base[b], g0 = base[b + 1], b0 = base[b + 2];
      const f = FOG[hash(i * 2654435761) % 3];
      const cloud = (hash((X >> 4) * 977 + (Y >> 4) * 131) % 9) - 4;
      if (lv >= 0.99) { out[o] = r0; out[o + 1] = g0; out[o + 2] = b0; }
      else if (lv > 0) { const gy = Math.round(0.3 * r0 + 0.59 * g0 + 0.11 * b0); const k2 = lv; // heard of: a grey glimpse of the land
        out[o] = Math.round(f[0] * (1 - k2) + gy * k2) + cloud; out[o + 1] = Math.round(f[1] * (1 - k2) + gy * k2) + cloud; out[o + 2] = Math.round(f[2] * (1 - k2) + (gy + 6) * k2) + cloud; }
      else { out[o] = f[0] + cloud; out[o + 1] = f[1] + cloud; out[o + 2] = f[2] + cloud; }
      out[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  function trailPos(geo, e) {
    const list = e.trail.filter(t => !t.floor).slice(-7);
    return list.map((t, i) => {
      const ang = geo.gateAng + (i % 2 ? 0.16 : -0.16) * Math.min(i, 3) * 0.6, r = 0.27 + i * 0.03;
      return { id: t.id, name: t.name, x: 0.5 + Math.cos(ang) * Math.min(r, 0.46), y: 0.53 + Math.sin(ang) * Math.min(r, 0.44), kind: 'trail' };
    });
  }

  /* pixel icons (8 x 8, one string per row) */
  const ICON = {
    town: ['...##...', '..####..', '.######.', '##.##.##', '.######.', '.#.##.#.', '.#.##.#.', '.######.'],
    skull: ['..####..', '.######.', '##.##.##', '##.##.##', '.######.', '..#..#..', '..####..', '........'],
    flag: ['.#......', '.####...', '.#####..', '.####...', '.#......', '.#......', '.#......', '###.....'],
    pin: ['..####..', '.##..##.', '....##..', '...##...', '...##...', '........', '...##...', '...##...'],
    exit: ['...#....', '...##...', '#######.', '########', '#######.', '...##...', '...#....', '........'],
    dot: ['........', '..####..', '.######.', '.######.', '.######.', '.######.', '..####..', '........'],
    chest: ['........', '.######.', '#..##..#', '########', '#..##..#', '#......#', '########', '........'],
    leaf: ['......##', '....####', '...#####', '..######', '.######.', '.####...', '.#......', '#.......'],
    kit: ['..####..', '..#..#..', '########', '#..##..#', '#.####.#', '#..##..#', '########', '........'],
    stair: ['......##', '......##', '....####', '....####', '..######', '..######', '########', '########']
  };
  const icon = (n, col, size) => {
    const rows = ICON[n] || ICON.dot; let r = '';
    rows.forEach((row, y) => { for (let x = 0; x < 8; x++) if (row[x] === '#') r += `<rect x="${x}" y="${y}" width="1.05" height="1.05"/>`; });
    return `<svg viewBox="-1 -1 10 10" width="${size || 18}" height="${size || 18}" aria-hidden="true" style="shape-rendering:crispEdges"><g fill="#0b0f12" transform="translate(.5 .5)" opacity=".75">${r}</g><g fill="${col}">${r}</g></svg>`;
  };

  /* ---------- the Map tab ---------- */
  const SEL = {}; // selected place per game
  // Claude Duet 2026-12-19: three zoom levels. near: the local map (as before); area: the land around the town; world: all of it
  const ZOOM = {};
  const VNAME = { near: 'Up close', area: 'Surrounding area', world: 'Whole world' };
  const viewsOf = geo => geo.hw ? ['near', 'area', 'world'] : ['near', 'world'];
  const gidOf = g => g.id || g.title || 'g';
  function viewOf(g, geo) { const v = ZOOM[gidOf(g)] || 'near'; return viewsOf(geo).includes(v) ? v : 'near'; }
  function rectOf(geo, v) {
    if (v !== 'area' || !geo.hw) return { x: 0, y: 0, w: 1 };
    const w = 0.34;
    return { x: Math.max(0, Math.min(1 - w, geo.hw.x - w / 2)), y: Math.max(0, Math.min(1 - w, geo.hw.y - w / 2)), w };
  }
  const COMPASS = '<div class="wm-compass" role="img" aria-label="Compass: north is up"><svg viewBox="-26 -26 52 52" aria-hidden="true">'
    + '<circle r="16.5" fill="#0b0f12" fill-opacity=".6" stroke="#d9c89a" stroke-width="1.6"/><circle r="12" fill="none" stroke="#d9c89a" stroke-opacity=".35"/>'
    + '<path d="M0-15L3.4 0H-3.4Z" fill="#e0533f"/><path d="M0-15L3.4 0H0Z" fill="#a8301f"/><path d="M0 15L3.4 0H-3.4Z" fill="#ece4cf"/><path d="M0 15L-3.4 0H0Z" fill="#b9b09a"/>'
    + '<path d="M-10.5 0L0-2.6V2.6Z" fill="#b8ad8e"/><path d="M10.5 0L0-2.6V2.6Z" fill="#b8ad8e"/><circle r="1.9" fill="#f2d27a" stroke="#0b0f12" stroke-width=".8"/>'
    + '<g font-family="system-ui,sans-serif" font-weight="800" font-size="8.5" text-anchor="middle" stroke="#0b0f12" stroke-width="2.2" style="paint-order:stroke">'
    + '<text y="-18.6" fill="#ff8a6e">N</text><text y="25.2" fill="#f4e7bf">S</text><text x="22" y="3" fill="#f4e7bf">E</text><text x="-22" y="3" fill="#f4e7bf">W</text></g></svg></div>';
  function zoomBar(geo, v) {
    return `<div class="wm-zoom" role="group" aria-label="Zoom the map">${viewsOf(geo).map(x => `<button data-wmzoom="${x}" aria-pressed="${x === v}" class="${x === v ? 'on' : ''}">${VNAME[x]}</button>`).join('')}</div>`;
  }
  function zoomBtns(geo, v) {
    const L = viewsOf(geo), i = L.indexOf(v);
    return `<div class="wm-zbtn"><button data-wmzoom="in" aria-label="Zoom in" ${i <= 0 ? 'disabled' : ''}>+</button><button data-wmzoom="out" aria-label="Zoom out" ${i >= L.length - 1 ? 'disabled' : ''}>−</button></div>`;
  }
  // the way the party walked: straight lines through the places, in percent of the box
  function pathSVG(pts) {
    if (pts.length < 2) return '';
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('');
    return `<svg class="wm-path" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="wm-path-sh" d="${d}"/><path class="wm-path-ln" d="${d}"/></svg>`;
  }
  function walkedPts(geo, e) {
    const out = [];
    for (const id of pathOf(e)) { const p = placeById(geo, e, id); if (p && !(out.length && out[out.length - 1] === p)) out.push(p); }
    return out;
  }
  function html(g) {
    if (!g) return '';
    const geo = GEO[keyOf(g)];
    if (!geo) {
      loadGeo(g).then(x => { if (x) redraw(); }).catch(() => {});
      return '<p class="muted">Drawing the world map…</p>';
    }
    const e = rec(g);
    if (!g.explore || g.explore.key !== e.key) g.explore = e;
    gateFix(e, geo);
    const v = viewOf(g, geo);
    return v === 'near' ? nearHTML(g, geo, e) : worldHTML(g, geo, e, v);
  }
  /* Claude Duet, 2026-12-21: quest markers and the quest arrow under the compass (app/quests.js). A quest's "area" is
     matched to a place the way the DM's scene is (placeOfScene); a quest with no matching place gets no marker, and the
     arrow says it isn't on the map yet. */
  let QSAVE = 0;
  function questPlaces(g, geo, e) {
    const Q = W.gocQuests;
    if (!Q || !Q.markers) return [];
    let L = [];
    try { L = Q.markers(g); } catch (x) { return []; }
    let heard = 0;
    const out = L.map(m => {
      const r = placeOfScene(geo, m.area);
      let p = r && r.id ? placeById(geo, e, r.id) : null;
      if (!p && r && r.other) p = trailPos(geo, e).find(t => bare(t.name) === bare(r.other)) || null;
      if (p && p.id && geo.areas.includes(p) && !e.seen[p.id] && !e.heard[p.id]) { e.heard[p.id] = 1; heard = 1; } // a quest there: you've heard of the place
      return Object.assign({}, m, { p });
    });
    if (heard && !QSAVE) { QSAVE = 1; setTimeout(() => { QSAVE = 0; try { const h = H(); if (h.saveGame && g.explore === e) h.saveGame({ explore: e }).then(redraw, () => {}); } catch (x) {} }, 0); }
    return out;
  }
  const QPIN = (x, y, q) => `<button class="wm-qm ${q.tracked ? 'trk' : ''} ${q.state}" data-qx="open" style="left:${x.toFixed(2)}%;top:${y.toFixed(2)}%" aria-label="${esc((q.state === 'offered' ? 'Quest offered: ' : 'Quest: ') + q.title + ', at ' + q.area)}"><b>${q.state === 'offered' ? '?' : '!'}</b></button>`;
  const DIRS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  function questDir(qs, from) {
    const t = qs.find(q => q.tracked) || null;
    if (!t) return '';
    if (!t.p) return `<button class="wm-qdir off" data-qx="open" aria-label="${esc('Quest ' + t.title + ' is not on this map yet')}"><span class="wm-qdi">?</span><span class="wm-qdl">Quest</span></button>`;
    const dx = t.p.x - from.x, dy = t.p.y - from.y;
    if (Math.hypot(dx, dy) < 0.02) return `<button class="wm-qdir" data-qx="open" aria-label="${esc('Quest ' + t.title + ': you are here')}"><span class="wm-qdi">!</span><span class="wm-qdl">Here</span></button>`;
    const deg = Math.atan2(dx, -dy) * 180 / Math.PI;
    const dir = DIRS[((Math.round(deg / 45) % 8) + 8) % 8];
    return `<button class="wm-qdir" data-qx="open" aria-label="${esc('Quest ' + t.title + ' lies ' + dir)}"><svg viewBox="-12 -12 24 24" aria-hidden="true"><g transform="rotate(${deg.toFixed(1)})"><path d="M0 9V-7M-5.5-2.5L0-9.5L5.5-2.5" fill="none" stroke="#0b0f12" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M0 9V-7M-5.5-2.5L0-9.5L5.5-2.5" fill="none" stroke="#f2d27a" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></g></svg><span class="wm-qdl">Quest</span></button>`;
  }
  function nearHTML(g, geo, e) {
    const gid = gidOf(g);
    const sel = SEL[gid] && placeById(geo, e, SEL[gid]) ? SEL[gid] : (e.at && e.at !== 'floor' && placeById(geo, e, e.at) ? e.at : 'town');
    const trail = trailPos(geo, e);
    const marks = [];
    const mk = (p, ic, col, label, cls) => marks.push(`<button class="wm-pin ${cls || ''} ${sel === p.id ? 'sel' : ''} ${p.x > 0.84 ? 'er' : p.x < 0.16 ? 'el' : ''}" data-wmsel="${esc(p.id)}" style="left:${(p.x * 100).toFixed(2)}%;top:${(p.y * 100).toFixed(2)}%" aria-label="${esc(label)}">${ic ? icon(ic, col) : ''}<span>${esc(short(p.name))}</span></button>`);
    const qs = questPlaces(g, geo, e); // first, so a quest's place shows as heard of
    mk(geo.hub, 'town', '#f2d27a', geo.hub.name + ', explored', 'seen');
    for (const a of geo.areas) {
      if (e.seen[a.id]) mk(a, e.cleared[a.id] ? 'flag' : 'skull', e.cleared[a.id] ? '#8fe08a' : '#f0e6d2', a.name + (e.cleared[a.id] ? ', boss defeated' : ', explored'), 'seen');
      else if (e.heard[a.id] || e.maps[a.id]) mk(a, 'pin', '#b9c0c8', a.name + ', heard of', 'heard');
    }
    for (const x of geo.exits) if (e.seen[x.id] || e.heard[x.id] || x.main) mk(x, 'exit', e.seen[x.id] ? '#f2d27a' : '#b9c0c8', x.name, (e.seen[x.id] ? 'seen' : 'heard') + ' exit');
    for (const t of trail) mk(t, null, '', t.name + ', explored', 'seen trail'); // no dot: the walked line shows where it is
    const trSel = trail.some(t => t.id === sel); // a story place's name hides the gate's, which sits close by
    // hidden map spots around their area
    for (const id of Object.keys(e.maps)) {
      const a = geo.areas.find(x => x.id === id), d = MAPS[id];
      if (!a) continue;
      if (!d) { mapData(g, id).then(x => { if (x) redraw(); }); continue; }
      d.spots.forEach((s, i) => {
        const ang = (i / d.spots.length) * Math.PI * 2 + 0.6, r = 0.075;
        const done = e.maps[id].done && e.maps[id].done[s.id];
        const ic = spotKind(s);
        marks.push(`<button class="wm-spot ${done ? 'done' : ''}" data-wmsel="${esc(id)}" style="left:${((a.x + Math.cos(ang) * r) * 100).toFixed(2)}%;top:${((a.y + Math.sin(ang) * r * 0.92) * 100).toFixed(2)}%" aria-label="${esc(s.name + (done ? ', searched' : ''))}">${icon(ic, ic === 'leaf' ? '#8ee07a' : ic === 'kit' ? '#ff8f8f' : '#ffd25a', 13)}</button>`);
      });
    }
    // the party, and the straight path it walked
    const herePos = e.at === 'floor' ? null : placeById(geo, e, e.at) || geo.hub;
    const lead = leadOf(g);
    if (herePos) marks.push(`<div class="wm-you" style="left:${(herePos.x * 100).toFixed(2)}%;top:${(herePos.y * 100).toFixed(2)}%" aria-hidden="true">${lead}</div>`);
    const path = pathSVG(walkedPts(geo, e).map(p => [p.x * 100, p.y * 100]));
    const seenN = geo.areas.filter(a => e.seen[a.id]).length, heardN = geo.areas.filter(a => !e.seen[a.id] && (e.heard[a.id] || e.maps[a.id])).length, mapsN = Object.keys(e.maps).length;
    const storyN = e.trail.filter(t => !t.floor).length;
    const ladder = geo.mode === 'DIVE' ? diveLadder(g, e) : '';
    const o = herePos || geo.hub;
    for (const q of qs) if (q.p) marks.push(QPIN(q.p.x * 100, q.p.y * 100, q));
    const qdir = questDir(qs, o);
    return `<div class="wm" data-wmg="${esc(gid)}"><div class="wm-head"><b>${geo.mode === 'DIVE' ? 'Floor 1: ' : ''}${esc(geo.hub.name)} and around</b><span class="muted">${seenN} of ${geo.areas.length} nearby areas explored${storyN ? ' · ' + storyN + ' story place' + (storyN > 1 ? 's' : '') + ' past the gate' : ''}${heardN ? ' · ' + heardN + ' heard of' : ''}${mapsN ? ' · ' + mapsN + ' hidden map' + (mapsN > 1 ? 's' : '') : ''}</span></div>
${zoomBar(geo, 'near')}<div class="wm-box"><div class="wm-in ${trSel ? 'trsel' : ''}" style="transform-origin:${(o.x * 100).toFixed(1)}% ${(o.y * 100).toFixed(1)}%"><canvas class="wm-cv" width="${N}" height="${N}" data-wmcv="${esc(keyOf(g))}" data-wmv="near"></canvas>${path}${marks.join('')}</div>${COMPASS}${qdir}${zoomBtns(geo, 'near')}</div>
<p class="muted wm-key">Grey is fog: places you haven't explored. A grey pin is a place you've only heard of. The gold line is the way you walked. Tap a place for more, or pinch to zoom.</p>
${ladder}<div class="wm-info">${info(g, geo, e, sel)}</div></div>`;
  }
  function worldHTML(g, geo, e, v) {
    const gid = gidOf(g), WD = WORLD[geo.world] || WORLD.T, vw = rectOf(geo, v), hw = geo.hw;
    const P = (x, y) => [(x - vw.x) / vw.w * 100, (y - vw.y) / vw.w * 100];
    const inside = (x, y, m) => x >= vw.x + vw.w * m && x <= vw.x + vw.w * (1 - m) && y >= vw.y + vw.w * m && y <= vw.y + vw.w * (1 - m);
    const lit = litRegions(geo, e), home = homeOf(geo);
    const sel = SEL[gid] && (/^[rs]:/.test(SEL[gid]) || SEL[gid] === 'town') ? SEL[gid] : home ? 'r:' + slug(home.name) : '';
    const marks = [], pc = (x, y) => { const [a, b] = P(x, y); return `left:${a.toFixed(2)}%;top:${b.toFixed(2)}%`; };
    // region names, placed where the region shows in this view
    WD.regions.forEach((r, k) => {
      let lx = r.x, ly = r.y;
      const cx = vw.x + vw.w / 2, cy = vw.y + vw.w / 2;
      if (r.a) { const t = Math.max(0.1, Math.min(0.9, ((cx - r.a[0]) * (r.b[0] - r.a[0]) + (cy - r.a[1]) * (r.b[1] - r.a[1])) / ((r.b[0] - r.a[0]) ** 2 + (r.b[1] - r.a[1]) ** 2))); lx = r.a[0] + t * (r.b[0] - r.a[0]); ly = r.a[1] + t * (r.b[1] - r.a[1]) + (v === 'area' ? r.w * 0.2 : 0); }
      else if (!inside(lx, ly, 0.08)) { const qx = Math.max(vw.x + vw.w * 0.14, Math.min(vw.x + vw.w * 0.86, lx)), qy = Math.max(vw.y + vw.w * 0.1, Math.min(vw.y + vw.w * 0.9, ly)); if (Math.hypot(qx - r.x, qy - r.y) > r.r * 0.85) return; lx = qx; ly = qy; }
      if (!inside(lx, ly, 0.04)) return;
      lx = Math.max(vw.x + vw.w * 0.14, Math.min(vw.x + vw.w * 0.86, lx)); ly = Math.max(vw.y + vw.w * 0.05, Math.min(vw.y + vw.w * 0.95, ly)); // keep the whole name on the map
      if (lx > vw.x + vw.w * 0.74 && ly < vw.y + vw.w * 0.17) ly = vw.y + vw.w * 0.19; // and out from under the compass
      const id = 'r:' + slug(r.name);
      marks.push(`<button class="wm-rg ${lit.has(k) ? 'seen' : 'lore'} ${sel === id ? 'sel' : ''}" data-wmsel="${id}" style="${pc(lx, ly)}" aria-label="${esc(r.name + (lit.has(k) ? ', explored' : ', known from stories'))}">${esc(short(r.name))}</button>`);
    });
    // settlements
    for (const t of WD.towns) {
      if (!inside(t.x, t.y, 0.02)) continue;
      const isHub = hw && hw.t === t, id = isHub ? 'town' : 's:' + slug(t.name);
      marks.push(`<button class="wm-pin ${isHub ? 'seen hub' : 'heard'} ${v === 'world' && !isHub ? 'quiet' : ''} ${sel === id ? 'sel' : ''} ${P(t.x, t.y)[0] > 84 ? 'er' : P(t.x, t.y)[0] < 16 ? 'el' : ''}" data-wmsel="${id}" style="${pc(t.x, t.y)}" aria-label="${esc(t.name + (isHub ? ', you started here' : ', a settlement'))}">${icon('town', isHub ? '#f2d27a' : '#b9c0c8', v === 'world' ? 13 : 16)}<span>${esc(short(t.name))}</span></button>`);
    }
    let you = '', foot = '', path = '', origin = '50% 50%', qdir = '';
    const qs = questPlaces(g, geo, e);
    for (const q of qs) { // a quest at a named settlement on the world map
      if (q.p) continue;
      const t = WD.towns.find(x => bare(x.name) === bare(q.area) || (bare(q.area).length > 5 && bare(q.area).includes(bare(x.name))));
      if (t && inside(t.x, t.y, 0.02)) { const [a, b] = P(t.x, t.y); marks.push(QPIN(a, b, q)); }
    }
    if (hw) {
      const ox = hw.x - geo.hub.x * LOC, oy = hw.y - geo.hub.y * LOC; // where the local map's corner sits in the world
      const W2 = p => P(ox + p.x * LOC, oy + p.y * LOC);
      const here = e.at === 'floor' ? geo.hub : placeById(geo, e, e.at) || geo.hub;
      const [yx, yy] = v === 'area' ? W2(here) : P(hw.x, hw.y);
      for (const q of qs) if (q.p && v === 'area') { const [a, b] = W2(q.p); marks.push(QPIN(a, b, q)); }
      qdir = questDir(qs, here);
      you = `<div class="wm-you" style="left:${yx.toFixed(2)}%;top:${yy.toFixed(2)}%" aria-hidden="true">${leadOf(g)}</div>`;
      const [hx, hy] = P(hw.x, hw.y);
      origin = hx.toFixed(1) + '% ' + hy.toFixed(1) + '%';
      if (v === 'area') {
        const [fx, fy] = P(ox, oy), fw = LOC / vw.w * 100;
        foot = `<button class="wm-foot" data-wmzoom="near" style="left:${fx.toFixed(2)}%;top:${fy.toFixed(2)}%;width:${fw.toFixed(2)}%;height:${fw.toFixed(2)}%" aria-label="Zoom in on ${esc(geo.hub.name)} and around"></button>`;
        path = pathSVG(walkedPts(geo, e).map(W2));
      }
    }
    const head = v === 'area'
      ? `<b>Around ${esc(geo.hub.name)}</b>${geo.townRegion ? `<span class="muted">${esc(geo.townRegion)}</span>` : ''}`
      : `<b>${esc(WD.name)}</b><span class="muted">${lit.size} of ${WD.regions.length} regions explored</span>`;
    const key = (v === 'area' ? 'The box is the map up close: tap it to zoom in. ' : '') + 'Grey land is known only from stories; go there to see it. ' + (hw ? '' : 'The Nine Floors lie below; the books don\'t place their way in on this map. ') + 'Tap a region or town for more.';
    return `<div class="wm" data-wmg="${esc(gid)}"><div class="wm-head">${head}</div>
${zoomBar(geo, v)}<div class="wm-box"><div class="wm-in" style="transform-origin:${origin}"><canvas class="wm-cv" width="${WV}" height="${WV}" data-wmcv="${esc(keyOf(g))}" data-wmv="${v}"></canvas>${foot}${path}${marks.join('')}${you}</div>${COMPASS}${qdir}${zoomBtns(geo, v)}</div>
<p class="muted wm-key">${key}</p>
<div class="wm-info">${worldInfo(g, geo, e, sel)}</div></div>`;
  }
  /* the books' region notes (the Player's Guide "Regions of the ..." section), loaded once */
  const LORE = {}, LORE_ASK = {};
  function lore(world) {
    if (LORE[world] || LORE_ASK[world]) return LORE[world] || null;
    LORE_ASK[world] = 1;
    const bk = H().book;
    if (!bk) return null;
    bk(world === 'P' ? 'PP' : 'TP').then(b => {
      const sec = (b || []).find(x => /^Regions of/.test(x.s || ''));
      const out = {};
      if (sec) String(sec.x || '').replace(/\*\*(.+?)\.\*\*\s*([^\n]+)/g, (m, n, t) => { out[bare(n)] = t.trim(); return m; });
      LORE[world] = out;
      redrawInfo();
    }).catch(() => { delete LORE_ASK[world]; });
    return null;
  }
  function worldInfo(g, geo, e, id) {
    const WD = WORLD[geo.world] || WORLD.T, hw = geo.hw;
    if (id === 'town') return info(g, geo, e, 'town');
    const way = (x, y) => hw ? ' It lies ' + dirName(Math.atan2(y - hw.y, x - hw.x)) + ' of ' + esc(geo.hub.name) + '.' : '';
    if (id && id.startsWith('s:')) {
      const t = WD.towns.find(t => 's:' + slug(t.name) === id);
      if (!t) return '';
      const rg = homeRegion(WD, { x: t.x, y: t.y });
      return `<div class="wm-title">${esc(t.name)} <span class="wm-tag heard">Heard of</span></div><p class="muted">A settlement${rg ? ' by ' + esc(rg.name) : ''}.${way(t.x, t.y)}</p>`;
    }
    const r = WD.regions.find(r => 'r:' + slug(r.name) === id);
    if (!r) return '';
    const k = WD.regions.indexOf(r), seen = litRegions(geo, e).has(k), here = homeOf(geo) === r;
    const L = lore(geo.world), txt = L && L[bare(r.name)];
    let tx = r.x, ty = r.y;
    if (r.a && hw) { const t = Math.max(0, Math.min(1, ((hw.x - r.a[0]) * (r.b[0] - r.a[0]) + (hw.y - r.a[1]) * (r.b[1] - r.a[1])) / ((r.b[0] - r.a[0]) ** 2 + (r.b[1] - r.a[1]) ** 2))); tx = r.a[0] + t * (r.b[0] - r.a[0]); ty = r.a[1] + t * (r.b[1] - r.a[1]); }
    return `<div class="wm-title">${esc(r.name)} ${here ? '<span class="wm-tag you">You are here</span>' : ''}<span class="wm-tag ${seen ? '' : 'heard'}">${seen ? 'Explored' : 'Known from stories'}</span></div>`
      + `<p>${txt ? esc(txt) : !L ? '<span class="muted">Reading the books…</span>' : here && geo.townRegion ? esc(geo.hub.name) + ' stands at ' + esc(geo.townRegion.replace(/^The /, 'the ')) + '.' : ''}</p>${here ? '' : `<p class="muted">${way(tx, ty).trim()}</p>`}`;
  }
  function redrawInfo() {
    const h = H(), g = h.G && h.G();
    if (!g) return;
    const geo = GEO[keyOf(g)];
    if (!geo) return;
    document.querySelectorAll('.wm .wm-info').forEach(inf => {
      const v = viewOf(g, geo), e = rec(g), s = SEL[gidOf(g)];
      if (v !== 'near') inf.innerHTML = worldInfo(g, geo, e, s && (/^[rs]:/.test(s) || s === 'town') ? s : (homeOf(geo) ? 'r:' + slug(homeOf(geo).name) : ''));
    });
  }
  const KINDWORD = { leaf: 'Materials to gather', kit: 'A sealed kit', chest: 'A hidden cache' }; // what is in a spot stays secret until it is searched
  const short = s => String(s || '').replace(/^The /, '').replace(/ of the Thousand Peaks$/, '').slice(0, 22);
  const spotKind = s => /medicine|\bkit\b|seal/i.test(s.check) ? 'kit' : /survival|harvest|gather|herb|grove/i.test(s.check + ' ' + s.name) || (s.goods > 0 && s.coins === 0) ? 'leaf' : 'chest';
  function placeById(geo, e, id) {
    if (!id) return null;
    if (id === 'town') return geo.hub;
    return geo.areas.find(a => a.id === id) || geo.exits.find(x => x.id === id) || trailPos(geo, e).find(t => t.id === id) || null;
  }
  function leadOf(g) {
    const h = H();
    const c = (g.chars || []).find(x => x.name === g.hero) || (g.chars || []).find(x => x.human) || (g.chars || [])[0];
    try { const u = c && h.pxURL && h.pxOf ? h.pxURL(h.pxOf(c)) : null; if (u) return `<img src="${u}" alt="">`; } catch (e) {}
    return icon('dot', '#ffffff', 14);
  }
  function diveLadder(g, e) {
    const cur = g.dive && +g.dive.floor || 1;
    const names = (W.gocTown && W.gocTown.diveFloors && W.gocTown.diveFloors(g.world)) || [];
    let rows = '';
    for (let n = 1; n <= 9; n++) {
      const been = n === 1 || e.floors[n] || n <= cur;
      const nm = names[n] || '';
      const here = n === cur;
      const places = e.trail.filter(t => t.floor === n).slice(-4).map(t => t.name);
      rows += `<div class="wm-floor ${been ? 'seen' : 'fog'} ${here ? 'here' : ''}">${icon(been ? 'stair' : 'pin', been ? '#f2d27a' : '#8d949c', 14)}<b>Floor ${n}</b><span>${been ? esc(nm || '') : 'Unexplored'}${here ? ' · you are here' : ''}${places.length && been ? '<br><small>' + esc(places.join(' · ')) + '</small>' : ''}</span></div>`;
    }
    return `<div class="wm-ladder"><div class="wm-sub">The Nine Floors</div>${rows}</div>`;
  }
  function info(g, geo, e, id) {
    let h = info0(g, geo, e, id);
    try {
      const p = placeById(geo, e, id) || geo.hub;
      const qs = questPlaces(g, geo, e).filter(q => q.p === p);
      if (qs.length) h += `<p class="wm-qinfo">${qs.map(q => `<button class="linkish" data-qx="open">${q.state === 'offered' ? '📨' : '📌'} ${esc(q.title)}</button>`).join(' · ')}</p>`;
    } catch (x) {}
    return h;
  }
  function info0(g, geo, e, id) {
    const p = placeById(geo, e, id) || geo.hub;
    const here = e.at === p.id;
    const isAI = g.dm && g.dm.type === 'ai';
    const busy = (g.init || []).length;
    const chip = (t, opt) => isAI && !busy ? `<button class="chip" data-opt="${esc(opt)}">${esc(t)}</button>` : '';
    let h = `<div class="wm-title">${esc(p.name)} ${here ? '<span class="wm-tag you">You are here</span>' : ''}`;
    if (p === geo.hub) {
      h += '<span class="wm-tag">Safe haven</span></div>';
      if (geo.townDesc) h += `<p>${esc(geo.townDesc)}</p>`;
      if (geo.locs.length) h += `<p class="muted">${geo.locs.map(l => esc(l.name) + ' (' + esc(l.type) + ')').join(' · ')}</p>`;
      if (!here) h += `<div class="chips">${chip('Return to ' + geo.hub.name, 'Return to ' + geo.hub.name)}</div>`;
      return h;
    }
    if (p.kind === 'exit') {
      h += `<span class="wm-tag">${e.seen[p.id] ? 'Explored' : 'Road out'}</span></div><p>${esc(p.text || 'A road out of ' + geo.hub.name + '.')}</p>`;
      const tr = e.trail.filter(t => !t.floor);
      if (p.main && tr.length) h += `<p class="muted">Where the story took you: ${tr.slice(-10).map(t => esc(t.name)).join(' → ')}</p>`;
      return h;
    }
    if (p.kind === 'trail') return h + `<span class="wm-tag">Explored</span></div><p class="muted">A place your story took you, beyond the local map of ${esc(geo.hub.name)}.</p>`;
    const a = p, seen = !!e.seen[a.id], m = e.maps[a.id], d = MAPS[a.id];
    h += `<span class="wm-tag ${seen ? '' : 'heard'}">${e.cleared[a.id] ? 'Boss defeated' : seen ? 'Explored' : 'Heard of'}</span></div>`;
    const lvl = (g.chars || []).length ? Math.round((g.chars || []).reduce((s, c) => s + (+c.level || 1), 0) / g.chars.length) : 1;
    const fit = lvl < a.band[0] ? 'harder than your party' : lvl > a.band[1] ? 'easy for your party' : 'right for your party';
    h += `<p class="muted">${a.hours} hour${a.hours > 1 ? 's' : ''} from ${esc(geo.hub.name)} · levels ${a.band[0]}–${a.band[1]} (${fit})</p>`;
    if (seen) {
      h += `<p>${esc(a.desc || a.terrain || '')}</p>`;
      const foes = (a.enemies || []).map(x => typeof x === 'string' ? x : x.name);
      if (foes.length) h += `<p class="muted">Lives here: ${esc(foes.join(', '))}. Boss: ${esc(a.boss || 'unknown')}${e.cleared[a.id] ? ' (defeated)' : ''}.</p>`;
    } else h += `<p class="muted">${esc(a.terrain || '')}. You've heard of it but haven't been. Go there to fill in the map.</p>`;
    if (m) {
      h += `<div class="wm-sub">🗺️ ${esc(m.name)}${m.src === 'chart' ? ' (from a chart)' : ''}</div>`;
      if (!d) h += '<p class="muted">Reading the map…</p>';
      else h += '<ul class="wm-spots">' + d.spots.map(s => { const done = m.done && m.done[s.id]; return `<li class="${done ? 'done' : ''}">${icon(spotKind(s), spotKind(s) === 'leaf' ? '#8ee07a' : spotKind(s) === 'kit' ? '#ff8f8f' : '#ffd25a', 14)}<span><b>${esc(s.name)}</b>${done ? ' · searched' : ''}<br><small>${done ? 'Found: ' + esc((s.rows || []).join('; ')) : esc(KINDWORD[spotKind(s)]) + ' · ' + esc(s.check) + ', DC ' + s.dc}</small></span></li>`; }).join('') + '</ul>';
      const gr = a.grounds;
      if (gr && (gr.common.length + gr.uncommon.length + gr.rare.length)) h += `<div class="wm-sub">🌿 Gathering ground</div><p class="muted">${gr.common.length ? 'Common: ' + esc(gr.common.slice(0, 5).join(', ')) + '. ' : ''}${gr.uncommon.length ? 'Uncommon: ' + esc(gr.uncommon.slice(0, 4).join(', ')) + '. ' : ''}${gr.rare.length ? 'Rare: ' + esc(gr.rare.slice(0, 3).join(', ')) + '.' : ''}</p>`;
      const nb = nearest(geo, a, 2);
      if (nb.length) h += `<p class="muted">The map also shows the way to ${nb.map(b => esc(b.name)).join(' and ')}.</p>`;
    } else if (a.hasHiddenMap) {
      const holder = chartHolder(g);
      h += `<p class="muted">${e.seen[a.id] && a.boss ? esc(a.boss) : 'The boss here'} guards a hidden map of this area${e.cleared[a.id] ? '' : ': defeat it to see its treasure spots and gathering ground'}.</p>`;
      if (holder) h += `<div class="chips"><button class="chip" data-wmchart="${esc(a.id)}">Read ${esc(holder.item.replace(/\s*×\d+$/, ''))} (${esc(holder.c.name)})</button></div>`;
      else h += `<p class="muted"><small>A ${esc(CHART[geo.world] || CHART.T)}, made at a crafting table, also maps one area.</small></p>`;
    }
    const acts = [];
    if (!here) acts.push(chip('Travel here', 'Travel to ' + a.name));
    if (here && m && d && d.spots.some(s => !(m.done && m.done[s.id]))) acts.push(chip('Search the hidden map', 'Search the hidden map'));
    if (here && !e.cleared[a.id] && a.boss) acts.push(chip('Face the boss', 'Face the boss: ' + a.boss));
    if (acts.join('')) h += `<div class="chips">${acts.join('')}</div>`;
    return h;
  }
  function chartHolder(g) {
    const gi = H().gItems;
    for (const c of g.chars || []) {
      if (c.dead) continue;
      const L = gi ? gi(c) : String(c.inv || '').split(/;\s*/);
      const item = L.find(t => CHART_RE.test(t));
      if (item) return { c, item };
    }
    return null;
  }
  async function useChart(areaId) {
    const h = H(), g = h.G && h.G();
    if (!g) return;
    const geo = await loadGeo(g), e = rec(g);
    const a = geo && geo.areas.find(x => x.id === areaId);
    const holder = chartHolder(g);
    if (!a || !holder || e.maps[areaId]) return;
    const d = await mapData(g, areaId);
    if (!d) return;
    if (h.invTake1) h.invTake1(holder.c, holder.item);
    const got = giveMap(e, geo, areaId, d.name, 'chart', []);
    g.explore = e;
    await h.saveGame({ explore: e, chars: g.chars });
    const what = holder.item.replace(/\s*×\d+$/, '').replace(/\s*\(.*\)$/, '');
    await h.post('sys', '🗺️ Map', holder.c.name + ' inks the ' + what + ' with what the party knows of ' + a.name + '. It marks ' + d.spots.length + ' hidden spots there' + (got && got.nb.length ? ' and the way to ' + got.nb.map(b => b.name).join(' and ') : '') + '.');
    redraw();
  }

  function redraw() {
    const h = H();
    try { if (h.fillW) h.fillW('map'); else if (h.render) h.render(); } catch (e) {}
    setTimeout(paintAll, 0);
  }
  function paintAll() {
    const h = H(), g = h.G && h.G();
    if (!g) return;
    const geo = GEO[keyOf(g)];
    if (!geo) return;
    document.querySelectorAll('canvas[data-wmcv]').forEach(cv => {
      const v = cv.dataset.wmv || 'near', sig = v + JSON.stringify(g.explore || {});
      if (cv.dataset.wmcv !== keyOf(g) || cv._p === sig) return;
      if (v === 'near') paint(cv, g, geo); else paintWorld(cv, g, geo, rectOf(geo, v));
      cv._p = sig;
    });
  }
  // Claude Duet 2026-12-19: change zoom level. to: 'near' | 'area' | 'world' | 'in' | 'out'
  function setZoom(box, to) {
    const h = H(), g = h.G && h.G();
    if (!g) return;
    const geo = GEO[keyOf(g)], wm = box && box.closest('.wm');
    if (!geo || !wm) return;
    const L = viewsOf(geo), cur = viewOf(g, geo), i = L.indexOf(cur);
    const nv = to === 'in' ? L[i - 1] : to === 'out' ? L[i + 1] : to;
    if (!nv || !L.includes(nv) || nv === cur) { const inn = wm.querySelector('.wm-in'); if (inn) inn.style.transform = ''; return; }
    ZOOM[gidOf(g)] = nv;
    const tmp = document.createElement('div');
    tmp.innerHTML = html(g);
    const fresh = tmp.firstElementChild;
    if (!fresh) return;
    const zin = L.indexOf(nv) < i, inn = fresh.querySelector('.wm-in');
    if (inn && !(W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches)) inn.classList.add(zin ? 'wm-zi' : 'wm-zo');
    wm.replaceWith(fresh);
    paintAll();
  }
  const twoDist = t => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  let pinch = null, wheelAt = 0;
  document.addEventListener('touchstart', ev => {
    const b = ev.target && ev.target.closest && ev.target.closest('.wm-box');
    if (b && ev.touches.length === 2) pinch = { b, d: twoDist(ev.touches) || 1, r: 1 };
  }, { passive: true });
  document.addEventListener('touchmove', ev => {
    if (!pinch || ev.touches.length !== 2) return;
    pinch.r = twoDist(ev.touches) / pinch.d;
    const inn = pinch.b.querySelector('.wm-in');
    if (inn) inn.style.transform = 'scale(' + Math.max(0.5, Math.min(2, pinch.r)).toFixed(3) + ')';
  }, { passive: true });
  const pinchEnd = ev => {
    if (!pinch || (ev.touches && ev.touches.length >= 2)) return;
    const { b, r } = pinch;
    pinch = null;
    setZoom(b, r > 1.2 ? 'in' : r < 0.83 ? 'out' : '');
  };
  document.addEventListener('touchend', pinchEnd, { passive: true });
  document.addEventListener('touchcancel', pinchEnd, { passive: true });
  document.addEventListener('gesturestart', ev => { if (ev.target && ev.target.closest && ev.target.closest('.wm-box')) ev.preventDefault(); });
  document.addEventListener('wheel', ev => { // a trackpad pinch (ctrl + wheel) on the map zooms it
    const b = ev.ctrlKey && ev.target && ev.target.closest && ev.target.closest('.wm-box');
    if (!b) return;
    ev.preventDefault();
    if (Date.now() - wheelAt < 450 || Math.abs(ev.deltaY) < 2) return;
    wheelAt = Date.now();
    setZoom(b, ev.deltaY < 0 ? 'in' : 'out');
  }, { passive: false });
  // the page swaps the Map tab's HTML on each render; paint any new canvas
  if (typeof MutationObserver !== 'undefined' && document.documentElement) {
    let q = 0;
    new MutationObserver(() => { if (q) return; q = 1; (W.requestAnimationFrame || setTimeout)(() => { q = 0; if (document.querySelector('canvas[data-wmcv]')) paintAll(); }); }).observe(document.documentElement, { childList: true, subtree: true });
  }
  document.addEventListener('click', ev => {
    const t = ev.target && ev.target.closest && ev.target.closest('[data-wmsel],[data-wmchart],[data-wmzoom]');
    if (!t) return;
    const h = H(), g = h.G && h.G();
    if (!g) return;
    if (t.dataset.wmchart) { ev.stopPropagation(); useChart(t.dataset.wmchart); return; }
    ev.stopPropagation();
    if (t.dataset.wmzoom) { setZoom(t.closest('.wm').querySelector('.wm-box'), t.dataset.wmzoom); return; }
    const gid = g.id || g.title || 'g';
    SEL[gid] = t.dataset.wmsel;
    const geo = GEO[keyOf(g)], box = t.closest('.wm');
    if (!geo || !box) return;
    box.querySelectorAll('[data-wmsel].sel').forEach(x => x.classList.remove('sel'));
    const inn = box.querySelector('.wm-in');
    if (inn) inn.classList.toggle('trsel', t.classList.contains('trail'));
    box.querySelectorAll(`.wm-pin[data-wmsel="${CSS && CSS.escape ? CSS.escape(t.dataset.wmsel) : t.dataset.wmsel}"],.wm-rg[data-wmsel="${CSS && CSS.escape ? CSS.escape(t.dataset.wmsel) : t.dataset.wmsel}"]`).forEach(x => x.classList.add('sel'));
    const inf = box.querySelector('.wm-info');
    if (inf) inf.innerHTML = viewOf(g, geo) === 'near' ? info(g, geo, rec(g), SEL[gid]) : worldInfo(g, geo, rec(g), SEL[gid]);
  }, true);

  const css = `.wm{display:flex;flex-direction:column;gap:6px}.wm-head{display:flex;flex-wrap:wrap;gap:2px 10px;align-items:baseline}.wm-head .muted{font-size:12.5px}
.wm-box{position:relative;width:100%;max-width:560px;aspect-ratio:1/1;margin:0 auto;border:2px solid var(--line);border-radius:6px;overflow:hidden;background:#3a3e44;touch-action:pan-y}
.wm-in{position:absolute;inset:0;transition:transform .12s ease-out}.wm-in.wm-zi{animation:wmzi .38s ease-out}.wm-in.wm-zo{animation:wmzo .38s ease-out}
@keyframes wmzi{from{transform:scale(.45);opacity:.35}}@keyframes wmzo{from{transform:scale(2.2);opacity:.35}}
.wm-compass{position:absolute;top:6px;right:6px;width:58px;height:58px;z-index:4;pointer-events:none;filter:drop-shadow(0 1px 2px #000)}.wm-compass svg{width:100%;height:100%;display:block}
.wm-zbtn{position:absolute;right:6px;bottom:6px;z-index:4;display:flex;flex-direction:column;gap:6px}.wm-zbtn button{width:40px;height:40px;border-radius:8px;border:1px solid #d9c89a;background:rgba(11,15,18,.72);color:#f4e7bf;font:700 22px/1 var(--bf);cursor:pointer;padding:0}.wm-zbtn button:disabled{opacity:.35;cursor:default}
.wm-zoom{display:flex;gap:4px;max-width:560px;width:100%;margin:0 auto}.wm-zoom button{flex:1;min-height:36px;padding:4px 6px;border-radius:8px;border:1px solid var(--line);background:none;color:var(--mute);font:600 12.5px/1.15 var(--bf);cursor:pointer}.wm-zoom button.on{color:var(--acc);border-color:var(--acc);background:color-mix(in srgb,var(--acc) 14%,transparent)}
.wm-path{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1;overflow:visible}.wm-path path{fill:none;vector-effect:non-scaling-stroke;stroke-linejoin:round;stroke-linecap:round}.wm-path-sh{stroke:#1a120a;stroke-opacity:.75;stroke-width:5.5}.wm-path-ln{stroke:#f2c46a;stroke-width:2.6;stroke-dasharray:8 5}
.wm-rg{position:absolute;transform:translate(-50%,-50%);background:none;border:0;padding:6px 4px;z-index:1;cursor:pointer;font:700 11px/1.1 var(--hf);letter-spacing:.06em;text-transform:uppercase;color:#f4e7bf;text-shadow:0 1px 0 #000,0 0 4px #000,1px 0 0 #000,-1px 0 0 #000;width:max-content;max-width:92px;text-align:center}.wm-rg.lore{color:#c9ced4;font-style:italic}.wm-rg.sel{color:#ffe9a8;text-decoration:underline}
.wm-in.trsel .wm-pin.exit span{display:none}.wm-pin.trail,.wm-pin.trail.el,.wm-pin.trail.er{transform:translate(-50%,0);padding-top:3px;align-items:center}.wm-pin.trail span{text-align:center}.wm-pin.quiet span{display:none}.wm-pin.quiet.sel span{display:block}.wm-pin.hub span{color:#ffe9a8}
.wm-foot{position:absolute;border:2px dashed #f2d27a;background:rgba(242,210,122,.08);border-radius:3px;z-index:1;cursor:zoom-in;padding:0;min-width:28px;min-height:28px}
.wm-cv{width:100%;height:100%;display:block;image-rendering:pixelated;image-rendering:crisp-edges}
.wm-pin{position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:0;padding:2px;min-width:30px;min-height:30px;background:none;border:0;color:#fff;cursor:pointer;z-index:2}
.wm-pin span{width:max-content;font:600 10.5px/1.1 var(--bf);text-shadow:0 1px 0 #000,0 0 3px #000,1px 0 0 #000,-1px 0 0 #000;max-width:84px;text-align:center;white-space:normal}
.wm-pin.er{align-items:flex-end;transform:translate(-80%,-50%)}.wm-pin.el{align-items:flex-start;transform:translate(-20%,-50%)}.wm-pin.er span{text-align:right}.wm-pin.el span{text-align:left}
.wm-pin.heard span{color:#c9ced4;font-style:italic}.wm-pin.trail span{display:none}.wm-pin.sel span{display:block;color:#ffe9a8}.wm-pin.sel svg{filter:drop-shadow(0 0 3px #ffe9a8)}
.wm-spot{position:absolute;transform:translate(-50%,-50%);background:none;border:0;padding:3px;z-index:1;cursor:pointer}.wm-spot.done{opacity:.35}
.wm-you{position:absolute;transform:translate(-50%,-92%);z-index:3;pointer-events:none;width:22px;animation:wmb 1.4s ease-in-out infinite}.wm-you svg,.wm-you img{width:22px;height:auto;display:block;image-rendering:pixelated;filter:drop-shadow(0 1px 1px #000)}
@keyframes wmb{50%{transform:translate(-50%,-104%)}}@media (prefers-reduced-motion:reduce){.wm-you{animation:none}}
.wm-key{font-size:12px;margin:0}.wm-info{border-top:1px solid var(--line);padding-top:6px}.wm-info p{margin:4px 0}.wm-title{font:700 16px/1.3 var(--hf);display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.wm-tag{font:600 11px/1 var(--bf);padding:3px 6px;border-radius:9px;border:1px solid var(--line);color:var(--mute)}.wm-tag.you{color:var(--acc);border-color:var(--acc)}.wm-tag.heard{font-style:italic}
.wm-sub{font:700 13px/1.3 var(--hf);margin-top:6px}.wm-spots{list-style:none;padding:0;margin:4px 0}.wm-spots li{display:flex;gap:6px;align-items:flex-start;margin:4px 0;font-size:13.5px}.wm-spots li.done{opacity:.55}.wm-spots small{color:var(--mute)}
.wm-ladder{display:flex;flex-direction:column;gap:2px}.wm-floor{display:flex;gap:6px;align-items:center;font-size:13px;padding:2px 4px;border-radius:4px}.wm-floor b{min-width:56px}.wm-floor.fog{color:var(--mute);font-style:italic}.wm-floor.here{background:color-mix(in srgb,var(--acc) 16%,transparent)}.wm-floor small{color:var(--mute)}`;
  const qcss = `.wm-qm{position:absolute;transform:translate(-10%,-135%);z-index:3;width:20px;height:20px;min-width:20px!important;min-height:20px!important;max-height:20px;box-sizing:border-box;padding:0;border-radius:50%;border:1.5px solid #0b0f12;background:#f2d27a;color:#0b0f12;font:800 13px/1 var(--bf);display:flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 1px 3px #000}
.wm-qm.offered{background:#c9ced4}.wm-qm.trk{animation:wmq 1.6s ease-in-out infinite}@keyframes wmq{50%{box-shadow:0 0 0 5px rgba(242,210,122,.35),0 1px 3px #000}}@media (prefers-reduced-motion:reduce){.wm-qm.trk{animation:none}}
.wm-qdir{position:absolute;top:68px;right:10px;z-index:4;width:50px;padding:3px 0 2px;border-radius:8px;border:1px solid #d9c89a;background:rgba(11,15,18,.72);color:#f4e7bf;display:flex;flex-direction:column;align-items:center;gap:1px;cursor:pointer}
.wm-qdir svg{width:24px;height:24px;display:block}.wm-qdi{font:800 16px/24px var(--bf);color:#f2d27a}.wm-qdir.off .wm-qdi{color:#c9ced4}.wm-qdl{font:600 10px/1 var(--bf)}.wm-qinfo{margin:6px 0 0}`;
  try { const st = document.createElement('style'); st.textContent = css + qcss; (document.head || document.documentElement).appendChild(st); } catch (e) {}

  W.gocWorldMap = { html, note, line, load: loadGeo, paintAll, useChart, rec, _t: { layout, placeOfScene, mentions, kindOf, GEO, MAPS, trailPos, info, fresh, worldTex, WORLD, dirOf } };
})();
