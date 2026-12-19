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
    const slots = areas.length + 1; // one gap for the road out of the main gate
    const start = R() * Math.PI * 2, step = Math.PI * 2 / slots;
    const order = areas.map((a, i) => i).sort((i, j) => hash(areas[i].id + 'o') - hash(areas[j].id + 'o'));
    const lo = areas[0].hours, hi = areas[areas.length - 1].hours;
    order.forEach((ai, slot) => {
      const a = areas[ai];
      const ang = start + (slot + 1) * step + (R() - 0.5) * step * 0.35;
      const r = 0.19 + 0.24 * (hi > lo ? (a.hours - lo) / (hi - lo) : 0.5) + (R() - 0.5) * 0.03;
      a.x = 0.5 + Math.cos(ang) * r; a.y = 0.53 + Math.sin(ang) * r * 0.92;
      a.kind = kindOf((a.terrain || '') + ' ' + a.name);
      a.ang = ang;
    });
    const gateAng = start; // the main exit (where the adventure opening begins) has the free gap
    const ex = exits.slice(0, 3).map((e, i) => {
      const ang = i === 0 ? gateAng : gateAng + Math.PI + (i - 1.5) * 0.5;
      return { id: 'exit:' + slug(e.name), name: cap(e.name.replace(/^(out|through) /i, '')), text: e.text || '', x: 0.5 + Math.cos(ang) * 0.43, y: 0.53 + Math.sin(ang) * 0.4, ang, kind: 'exit', main: i === 0 };
    });
    const locs = ((town && town.locations) || []).map(l => ({ name: l.name, type: l.type, text: l.text }));
    return { world, mode, hub, areas, exits: ex, gateAng, locs, rumors: (town && town.rumors) || [], shrine: '', townDesc: (town && town.desc) || '', townRegion: '' };
  }

  /* ---------- the save record ---------- */
  function fresh(g) { return { v: 1, key: keyOf(g), at: 'town', seen: { town: 1 }, heard: {}, cleared: {}, maps: {}, trail: [], floors: {} }; }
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
    return 'WORLD MAP: explored ' + (seen.join(', ') || 'nothing yet') + (heard.length ? '; heard of ' + heard.join(', ') : '') + '.' + (held.length ? ' MAPS HELD: ' + held.join('; ') + '.' : '');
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
    for (let Y = 0; Y < N; Y++) for (let X = 0; X < N; X++) {
      const x = (X + 0.5) / HD, y = (Y + 0.5) / HD; // logical position on the 128 grid
      let lv = 0;
      for (const [cx, cy, r, v] of lit) {
        const d = Math.hypot(x - cx, y - cy);
        if (d < r - 2.5) lv = Math.max(lv, v);
        else if (d < r + 1) { const dith = (r + 1 - d) / 3.5 > BAYER[(Y & 3) * 4 + (X & 3)] ? v : 0; lv = Math.max(lv, dith * (v === 1 ? 1 : 0.5)); } // ordered dither: the fog edge fades out
      }
      if (lv < 1) for (const p of walked) { // the road you walked is clear too
        const ax = geo.hub.x * SZ, ay = geo.hub.y * SZ, bx = p.x * SZ, by = p.y * SZ;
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
  function html(g) {
    if (!g) return '';
    const geo = GEO[keyOf(g)];
    if (!geo) {
      loadGeo(g).then(x => { if (x) redraw(); }).catch(() => {});
      return '<p class="muted">Drawing the world map…</p>';
    }
    const e = rec(g);
    if (!g.explore || g.explore.key !== e.key) g.explore = e;
    const gid = g.id || g.title || 'g';
    const sel = SEL[gid] && placeById(geo, e, SEL[gid]) ? SEL[gid] : (e.at && e.at !== 'floor' && placeById(geo, e, e.at) ? e.at : 'town');
    const trail = trailPos(geo, e);
    const marks = [];
    const mk = (p, ic, col, label, cls) => marks.push(`<button class="wm-pin ${cls || ''} ${sel === p.id ? 'sel' : ''} ${p.x > 0.84 ? 'er' : p.x < 0.16 ? 'el' : ''}" data-wmsel="${esc(p.id)}" style="left:${(p.x * 100).toFixed(2)}%;top:${(p.y * 100).toFixed(2)}%" aria-label="${esc(label)}">${icon(ic, col)}<span>${esc(short(p.name))}</span></button>`);
    mk(geo.hub, 'town', '#f2d27a', geo.hub.name + ', explored', 'seen');
    for (const a of geo.areas) {
      if (e.seen[a.id]) mk(a, e.cleared[a.id] ? 'flag' : 'skull', e.cleared[a.id] ? '#8fe08a' : '#f0e6d2', a.name + (e.cleared[a.id] ? ', boss defeated' : ', explored'), 'seen');
      else if (e.heard[a.id] || e.maps[a.id]) mk(a, 'pin', '#b9c0c8', a.name + ', heard of', 'heard');
    }
    for (const x of geo.exits) if (e.seen[x.id] || e.heard[x.id] || x.main) mk(x, 'exit', e.seen[x.id] ? '#f2d27a' : '#b9c0c8', x.name, e.seen[x.id] ? 'seen' : 'heard');
    for (const t of trail) mk(t, 'dot', '#e9b36a', t.name + ', explored', 'seen trail');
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
    // the party
    const herePos = e.at === 'floor' ? null : placeById(geo, e, e.at) || geo.hub;
    const lead = leadOf(g);
    if (herePos) marks.push(`<div class="wm-you" style="left:${(herePos.x * 100).toFixed(2)}%;top:${(herePos.y * 100).toFixed(2)}%" aria-hidden="true">${lead}</div>`);
    const seenN = geo.areas.filter(a => e.seen[a.id]).length, heardN = geo.areas.filter(a => !e.seen[a.id] && (e.heard[a.id] || e.maps[a.id])).length, mapsN = Object.keys(e.maps).length;
    const ladder = geo.mode === 'DIVE' ? diveLadder(g, e) : '';
    return `<div class="wm" data-wmg="${esc(gid)}"><div class="wm-head"><b>${geo.mode === 'DIVE' ? 'Floor 1: ' : ''}${esc(geo.hub.name)} and around</b><span class="muted">${seenN} of ${geo.areas.length} areas explored${heardN ? ' · ' + heardN + ' heard of' : ''}${mapsN ? ' · ' + mapsN + ' hidden map' + (mapsN > 1 ? 's' : '') : ''}</span></div>
<div class="wm-box"><canvas class="wm-cv" width="${N}" height="${N}" data-wmcv="${esc(keyOf(g))}"></canvas>${marks.join('')}</div>
<p class="muted wm-key">Grey is fog: places you haven't explored. A grey pin is a place you've only heard of. Tap a place for more.</p>
${ladder}<div class="wm-info">${info(g, geo, e, sel)}</div></div>`;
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
    document.querySelectorAll('canvas[data-wmcv]').forEach(cv => { if (cv.dataset.wmcv === keyOf(g) && cv._p !== JSON.stringify(g.explore || {})) { paint(cv, g, geo); cv._p = JSON.stringify(g.explore || {}); } });
  }
  // the page swaps the Map tab's HTML on each render; paint any new canvas
  if (typeof MutationObserver !== 'undefined' && document.documentElement) {
    let q = 0;
    new MutationObserver(() => { if (q) return; q = 1; (W.requestAnimationFrame || setTimeout)(() => { q = 0; if (document.querySelector('canvas[data-wmcv]')) paintAll(); }); }).observe(document.documentElement, { childList: true, subtree: true });
  }
  document.addEventListener('click', ev => {
    const t = ev.target && ev.target.closest && ev.target.closest('[data-wmsel],[data-wmchart]');
    if (!t) return;
    const h = H(), g = h.G && h.G();
    if (!g) return;
    if (t.dataset.wmchart) { ev.stopPropagation(); useChart(t.dataset.wmchart); return; }
    ev.stopPropagation();
    const gid = g.id || g.title || 'g';
    SEL[gid] = t.dataset.wmsel;
    const geo = GEO[keyOf(g)], box = t.closest('.wm');
    if (!geo || !box) return;
    box.querySelectorAll('.wm-pin.sel').forEach(x => x.classList.remove('sel'));
    box.querySelectorAll(`.wm-pin[data-wmsel="${CSS && CSS.escape ? CSS.escape(t.dataset.wmsel) : t.dataset.wmsel}"]`).forEach(x => x.classList.add('sel'));
    const inf = box.querySelector('.wm-info');
    if (inf) inf.innerHTML = info(g, geo, rec(g), SEL[gid]);
  }, true);

  const css = `.wm{display:flex;flex-direction:column;gap:6px}.wm-head{display:flex;flex-wrap:wrap;gap:2px 10px;align-items:baseline}.wm-head .muted{font-size:12.5px}
.wm-box{position:relative;width:100%;max-width:560px;aspect-ratio:1/1;margin:0 auto;border:2px solid var(--line);border-radius:6px;overflow:hidden;background:#3a3e44}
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
  try { const st = document.createElement('style'); st.textContent = css; (document.head || document.documentElement).appendChild(st); } catch (e) {}

  W.gocWorldMap = { html, note, line, load: loadGeo, paintAll, useChart, rec, _t: { layout, placeOfScene, mentions, kindOf, GEO, MAPS, trailPos, info, fresh } };
})();
