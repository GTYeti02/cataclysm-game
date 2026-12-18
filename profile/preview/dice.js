/* God of the Cataclysm: the dice roll you can watch (Claude Duet, 2026-12-15).
   Jonathan asked for "a pixel art of the dice being rolled on a table so you can visual see it":
   the character's hand shakes the die and throws it into a tray that changes with the setting,
   the die bounces and spins at random until it settles on the result, with 1x, 2x, 4x or Skip.

   index.html calls:
     gocDice.roll(o) -> Promise, resolves when the die has settled (or at once when skipped)
       o = {who, what, dice:[a] or [a,b], keep, adv:'adv'|'dis'|undefined, word:'Hit!'|..., total, showNums,
            skin, sleeve, setting, speed}
       Claude Duet, 2026-12-16 (Jonathan: "I want the table roll animation for this screen too. Any roll should have it"):
       dice may also hold {v, f} objects for other dice (d4, d6, d8, d10, d12, d100), up to 8 in one throw;
       drop:[i] dims the dice that don't count (4d6 drop lowest); quick:true shortens the shake for a run of throws.
     gocDice.settingOf(game) -> tray name
     gocDice.speed() / gocDice.setSpeed('1'|'2'|'4'|'skip')
   The result is decided before the throw (index.html rolls it); the bounces and spins only show it.
   Owned by Claude Duet. All pixel art here is original and drawn in code. */
(function () {
  'use strict';
  const KEY = 'goc-dicefx';
  const speed = () => { try { const v = localStorage.getItem(KEY); return v === '2' || v === '4' || v === 'skip' ? v : '1'; } catch (e) { return '1'; } };
  const setSpeed = v => { try { localStorage.setItem(KEY, v); } catch (e) {} };
  const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches || localStorage.getItem('goc-fx') === 'off'; } catch (e) { return false; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rnd = (a, b) => a + Math.random() * (b - a);

  /* ---------- the trays ---------- */
  // bg table, floor, floor2 (pattern), rimHi, rim, rimLo, trim (accent)
  const TRAY = {
    felt:  { n: 'Tavern table', bg: '#24170f', fl: '#2f6b3a', f2: '#28603a', hi: '#a0683a', rim: '#7a4a22', lo: '#4a2a12', tr: '#d4a73a', pat: 'dither' },
    stone: { n: 'Dungeon stone', bg: '#16161c', fl: '#56565e', f2: '#45454d', hi: '#8a8a94', rim: '#66666e', lo: '#33333a', tr: '#ff9a3a', pat: 'blocks' },
    steel: { n: 'Steel tray', bg: '#0e131a', fl: '#364050', f2: '#4f5c6e', hi: '#b8c6d6', rim: '#7f8fa2', lo: '#404c5c', tr: '#4ff5e6', pat: 'plate' },
    rust:  { n: 'Scrap tray', bg: '#1a120c', fl: '#5a3a2a', f2: '#8a4a22', hi: '#a87a50', rim: '#7a5434', lo: '#3e2818', tr: '#e0a040', pat: 'spots' },
    jade:  { n: 'Jade tray', bg: '#140d0a', fl: '#1f5a4a', f2: '#2a7462', hi: '#c0392b', rim: '#8a1f1f', lo: '#4a0e0e', tr: '#e6c050', pat: 'cloud' },
    wood:  { n: 'Camp board', bg: '#18200f', fl: '#5a4028', f2: '#48321e', hi: '#8a6a40', rim: '#6b4a2a', lo: '#3a2814', tr: '#5f9e3a', pat: 'grain' },
    sand:  { n: 'Bone tray', bg: '#2a1e12', fl: '#c8a870', f2: '#b0904f', hi: '#f2e8d0', rim: '#d8ccb0', lo: '#8f8268', tr: '#a04a2a', pat: 'dither' },
    ice:   { n: 'Ice tray', bg: '#0c1622', fl: '#9cd2ec', f2: '#d8f2ff', hi: '#e8f8ff', rim: '#7ab8dc', lo: '#3f7aa0', tr: '#ffffff', pat: 'cracks' }
  };
  function settingOf(g) {
    try {
      const s = (String(g && g.scene || '') + ' ' + String(g && g.loc || '')).toLowerCase();
      const has = re => re.test(s);
      if (has(/snow|ice\b|icy|frost|frozen|glacier|tundra|blizzard/)) return 'ice';
      if (has(/tavern|\binn\b|saloon|\bbar\b|pub\b|diner|teahouse|tea house|feast|banquet|gambling|casino/)) return g.world === 'P' ? 'jade' : 'felt';
      if (has(/desert|dune|sand|wastes?\b|badlands|bone|ossuary|grave|catacomb|battlefield/)) return 'sand';
      if (has(/scrap|junk|salvage|rust|wreck|ruin|rubble|crater|reactor|radiat/)) return g.world === 'T' ? 'rust' : 'stone';
      if (has(/dungeon|cave|cavern|crypt|tomb|vault|sewer|tunnel|mine\b|underground|floor \d|labyrinth|dive|descent|cell\b|prison|dark/)) return 'stone';
      if (has(/forest|wood|jungle|swamp|marsh|grove|glade|camp|road|trail|river|hill|mountain|field|meadow|wild|valley|bamboo/)) return g.world === 'P' && has(/bamboo|temple|sect|valley|peak/) ? 'jade' : 'wood';
      if (has(/temple|shrine|sect|court|palace|monastery|pavilion|hall/)) return g.world === 'P' ? 'jade' : 'stone';
      if (has(/lab|factory|bunker|station|tower|city|street|market|town|lobby|hub|guild/)) return g.world === 'T' ? 'steel' : g.world === 'P' ? 'jade' : 'felt';
      if (g && g.mode === 'DIVE') return 'stone';
      if (g && g.world === 'T') return 'steel';
      if (g && g.world === 'P') return 'jade';
      return 'felt';
    } catch (e) { return 'felt'; }
  }

  /* ---------- pixel helpers ---------- */
  const W = 128, H = 64;
  const TX0 = 38, TY0 = 8, TX1 = 125, TY1 = 60, RIM = 4;       // tray outer box
  const FX0 = TX0 + RIM, FY0 = TY0 + RIM, FX1 = TX1 - RIM, FY1 = TY1 - RIM; // tray floor
  const OUT = '#0b0b12';
  const px = (x, X, Y, c, w, h) => { x.fillStyle = c; x.fillRect(Math.round(X), Math.round(Y), w || 1, h || 1); };
  const DIG = { 0: ['111', '101', '101', '101', '111'], 1: ['010', '110', '010', '010', '111'], 2: ['111', '001', '111', '100', '111'], 3: ['111', '001', '011', '001', '111'], 4: ['101', '101', '111', '001', '001'], 5: ['111', '100', '111', '001', '111'], 6: ['111', '100', '111', '101', '111'], 7: ['111', '001', '010', '010', '010'], 8: ['111', '101', '111', '101', '111'], 9: ['111', '101', '111', '001', '111'] };
  function num(x, n, cx, cy, c) {
    const s = String(n), w = s.length * 4 - 1; let X = Math.round(cx - w / 2), Y = Math.round(cy - 2);
    for (const ch of s) { const g = DIG[ch]; if (g) g.forEach((r, j) => { for (let i = 0; i < 3; i++) if (r[i] === '1') px(x, X + i, Y + j, c); }); X += 4; }
  }

  function drawTray(x, t, tick) {
    x.fillStyle = t.bg; x.fillRect(0, 0, W, H);
    // the table under everything: faint planks
    for (let y = 3; y < H; y += 9) { x.fillStyle = '#ffffff08'; x.fillRect(0, y, W, 1); }
    // shadow of the tray
    x.fillStyle = '#00000066'; x.fillRect(TX0 + 2, TY0 + 3, TX1 - TX0, TY1 - TY0);
    // rim: top and left lit, bottom and right in shade
    x.fillStyle = t.rim; x.fillRect(TX0, TY0, TX1 - TX0, TY1 - TY0);
    x.fillStyle = t.hi; x.fillRect(TX0, TY0, TX1 - TX0, 1); x.fillRect(TX0, TY0, 1, TY1 - TY0);
    x.fillStyle = t.lo; x.fillRect(TX0, TY1 - 1, TX1 - TX0, 1); x.fillRect(TX1 - 1, TY0, 1, TY1 - TY0);
    // inner wall (the tray's depth): top inner edge dark, a lip of shade
    x.fillStyle = t.lo; x.fillRect(FX0 - 1, FY0 - 1, FX1 - FX0 + 2, 2);
    // floor
    x.fillStyle = t.fl; x.fillRect(FX0, FY0 + 1, FX1 - FX0, FY1 - FY0 - 1);
    x.fillStyle = t.f2;
    for (let j = FY0 + 1; j < FY1; j++) for (let i = FX0; i < FX1; i++) {
      const a = i - FX0, b = j - FY0;
      let on = false;
      if (t.pat === 'dither') on = (a + b) % 4 === 0 && (a * 7 + b * 3) % 5 === 0;
      else if (t.pat === 'blocks') on = b % 8 === 0 || ((a + (Math.floor(b / 8) % 2) * 6) % 12 === 0);
      else if (t.pat === 'plate') on = (a % 6 === 2 && b % 6 === 2) || (a % 6 === 3 && b % 6 === 3) || (a % 6 === 5 && b % 6 === 5);
      else if (t.pat === 'spots') on = ((a * 13 + b * 7) % 23 === 0) || ((a * 5 + b * 11) % 31 === 1);
      else if (t.pat === 'cloud') on = (b % 10 === 4 && (a % 14 > 3 && a % 14 < 9)) || (b % 10 === 5 && (a % 14 === 3 || a % 14 === 9)) || (b % 10 === 3 && a % 14 > 4 && a % 14 < 8);
      else if (t.pat === 'grain') on = (b + Math.round(Math.sin(a / 6) * 1.5)) % 5 === 0;
      else if (t.pat === 'cracks') on = (a === b * 2 % (FX1 - FX0)) || (a + b === 40) || (a === 60 && b < 20);
      if (on) x.fillRect(i, j, 1, 1);
    }
    // shade along the top inner wall so the floor sits lower than the rim
    x.fillStyle = '#00000040'; x.fillRect(FX0, FY0 + 1, FX1 - FX0, 2); x.fillRect(FX0, FY0, 2, FY1 - FY0);
    // trims and touches per tray
    if (t === TRAY.steel) { for (let i = TX0 + 4; i < TX1 - 2; i += 10) { px(x, i, TY0 + 1, t.hi); px(x, i, TY1 - 3, t.hi); } x.fillStyle = (tick % 60 < 50) ? t.tr : '#2a8f88'; x.fillRect(TX0 + 6, TY1 - 2, TX1 - TX0 - 12, 1); }
    else if (t === TRAY.jade) { x.fillStyle = t.tr; x.fillRect(TX0 + 1, TY0 + 1, TX1 - TX0 - 2, 1); x.fillRect(TX0 + 1, TY1 - 2, TX1 - TX0 - 2, 1); for (const [cx, cy] of [[TX0 + 2, TY0 + 2], [TX1 - 3, TY0 + 2], [TX0 + 2, TY1 - 3], [TX1 - 3, TY1 - 3]]) px(x, cx, cy, t.tr); }
    else if (t === TRAY.felt) { x.fillStyle = t.tr; for (const [cx, cy] of [[TX0 + 1, TY0 + 1], [TX1 - 3, TY0 + 1], [TX0 + 1, TY1 - 3], [TX1 - 3, TY1 - 3]]) x.fillRect(cx, cy, 2, 2); }
    else if (t === TRAY.wood) { for (let i = TX0 + 3; i < TX1; i += 13) { px(x, i, TY0, t.tr, 3, 1); px(x, i + 1, TY0 - 1, t.tr); } }
    else if (t === TRAY.rust) { for (let i = TX0 + 5; i < TX1 - 2; i += 9) px(x, i, TY0 + 1, '#3a2010'); px(x, TX1 - 12, TY0, t.tr, 4, 1); }
    else if (t === TRAY.sand) { for (let j = TY0 + 3; j < TY1 - 3; j += 6) { px(x, TX0 + 1, j, t.hi, 2, 2); px(x, TX1 - 3, j, t.hi, 2, 2); } }
    else if (t === TRAY.ice) { px(x, TX0 + 10, TY0 + 1, '#ffffff', 6, 1); px(x, TX1 - 20, TY1 - 2, '#ffffff', 8, 1); }
    else if (t === TRAY.stone) { // a torch glow in the corner, flickering
      const f = 0.10 + 0.05 * Math.sin(tick / 4) + 0.03 * Math.sin(tick / 1.7);
      const g = x.createRadialGradient(TX1, TY0, 2, TX1, TY0, 50); g.addColorStop(0, `rgba(255,150,60,${f + 0.12})`); g.addColorStop(1, 'rgba(255,150,60,0)');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
    }
  }

  /* ---------- the hand ---------- */
  // s skin, d skin shade, c sleeve, l sleeve light. Faces right, toward the tray.
  const FIST = [
    '......................',
    '..........ttttt.......',
    '........tttttttts.....',
    'cccccc.sssddddddsss...',
    'llllccssssssssssssss..',
    'ccccccsssssssssddsss..',
    'ccccccssssssssssssss..',
    'ccccccsssssssssddsss..',
    'llllccssssssssssssss..',
    'ccccccsssssssssddsss..',
    'cccccc.sssssssssssss..',
    '........ssssssssss....',
    '......................'];
  const OPEN = [
    '......................',
    '......................',
    '........tt............',
    '.........tt...........',
    'cccccc...ttt..........',
    'llllccsssssssssssssss.',
    'ccccccssssssssssssssss',
    'ccccccssssssssssddddd.',
    'ccccccssssssssssssssss',
    'llllccsssssssssddddd..',
    'ccccccssssssssssssss..',
    'cccccc.ssssssssss.....',
    '......................'];
  function shade(hex, k) { const n = parseInt(String(hex).replace('#', ''), 16); if (isNaN(n)) return hex; const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255, f = v => Math.max(0, Math.min(255, Math.round(v * k))); return '#' + [f(r), f(g), f(b)].map(v => v.toString(16).padStart(2, '0')).join(''); }
  function drawHand(x, rows, X, Y, o) {
    const n = rows[0].length, col = { s: o.skin, t: shade(o.skin, 1.12), d: shade(o.skin, 0.76), c: o.sleeve, l: shade(o.sleeve, 1.35) };
    const at = (i, j) => j >= 0 && j < rows.length && i >= 0 && i < n && rows[j][i] !== '.';
    // the arm runs off the left edge
    if (X > 0) { x.fillStyle = OUT; x.fillRect(0, Y + 3, X, 1); x.fillRect(0, Y + 11, X, 1); x.fillStyle = o.sleeve; x.fillRect(0, Y + 4, X, 7); x.fillStyle = shade(o.sleeve, 1.35); x.fillRect(0, Y + 5, X, 1); x.fillStyle = shade(o.sleeve, 0.7); x.fillRect(0, Y + 9, X, 1); }
    for (let j = -1; j <= rows.length; j++) for (let i = -1; i <= n; i++) {
      if (at(i, j)) px(x, X + i, Y + j, col[rows[j][i]] || o.skin);
      else if (i >= 0 && (at(i - 1, j) || at(i + 1, j) || at(i, j - 1) || at(i, j + 1))) px(x, X + i, Y + j, OUT);
    }
  }

  /* ---------- the d20 ---------- */
  // flat-topped hexagon with the triangle face in the middle; spins by turning the outline and face
  function drawDie(x, cx, cy, ang, face, o) {
    const R = 8.2, sq = o.squash || 1, dim = o.dim;
    // facet colours: lit top-left, mid top-right, dark bottom; the face itself brightest
    const C = dim ? { face: '#8a8f9c', l: '#7a7f8c', m: '#666b78', d: '#4a4f5a', line: '#3a3f4a', ink: '#e8e8ee' }
                  : { face: '#e0453b', l: '#c4302a', m: '#a3241f', d: '#741612', line: '#5a0f0c', ink: '#ffffff' };
    const ca = Math.cos(-ang), sa = Math.sin(-ang);
    const inHex = (u, v, r) => { const a = Math.abs(u), b = Math.abs(v); return b <= r * 0.866 && (a * 0.866 + b * 0.5) <= r * 0.866; };
    const T = 5.9, V = [[0, -T], [T * 0.866, T * 0.5], [-T * 0.866, T * 0.5]];
    const side = (P, A, B) => (B[0] - A[0]) * (P[1] - A[1]) - (B[1] - A[1]) * (P[0] - A[0]);
    for (let j = -10; j <= 10; j++) for (let i = -10; i <= 10; i++) {
      const xx = i + 0.5, yy = (j + 0.5) / sq;
      const u = xx * ca - yy * sa, v = xx * sa + yy * ca, P = [u, v];
      if (!inHex(u, v, R)) { if (inHex(u, v, R + 1.15)) px(x, cx + i, cy + j, OUT); continue; }
      const s0 = side(P, V[0], V[1]), s1 = side(P, V[1], V[2]), s2 = side(P, V[2], V[0]);
      const inside = s0 >= 0 && s1 >= 0 && s2 >= 0;
      let c;
      if (inside) { const edge = Math.min(s0, s1, s2) / T; c = edge < 0.55 ? C.line : C.face; }
      else if (s0 < 0) c = C.m;          // across the right edge
      else if (s2 < 0) c = C.l;          // across the left edge
      else c = C.d;                      // below the bottom edge
      // facet ridges from the triangle's corners out to the rim
      if (!inside) { for (const Q of V) { const L = Math.hypot(Q[0], Q[1]), dx = Q[0] / L, dy = Q[1] / L, t = u * dx + v * dy; if (t > L && Math.abs(u * dy - v * dx) < 0.55) c = C.line; } }
      px(x, cx + i, cy + j, c);
    }
    if (face != null) num(x, face, cx + 0.5, cy + 1.5, C.ink);
    if (!dim) { px(x, cx - 5, cy - 4, '#ff9a8a'); px(x, cx - 4, cy - 5, '#ff9a8a'); }
    if (o.lit) { px(x, cx - 6, cy - 3, '#ffffff'); px(x, cx - 3, cy - 6, '#ffffff'); }
  }

  /* ---------- the other dice (Claude Duet, 2026-12-16: "Any roll should have it") ---------- */
  // d6 is an ivory cube with pips; d4 a triangle, d8 a diamond, d10 a kite, d12 a cut square, each with its number.
  // colours: lit, mid, shade, ink
  const DCOL = { 4: ['#4fc06a', '#2f9a4a', '#1a6230', '#ffffff'], 6: ['#fbf4e2', '#e2d6b8', '#b0a080', '#2a2018'], 8: ['#5a8af0', '#3866c8', '#22428e', '#ffffff'], 10: ['#a868e0', '#8044c0', '#522888', '#ffffff'], 12: ['#ee9a3a', '#c87020', '#844610', '#ffffff'], 100: ['#9aa0ac', '#767c88', '#50555f', '#ffffff'] };
  const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]], 5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]] };
  const inShape = (f, u, v, r) => f === 6 ? Math.abs(u) <= r * 0.86 && Math.abs(v) <= r * 0.86
    : f === 4 ? v <= r * 0.6 && (v + r * 0.95) >= Math.abs(u) * 1.6
    : f === 8 ? Math.abs(u) + Math.abs(v) <= r * 1.1
    : f === 10 ? Math.abs(u) * 1.3 + Math.abs(v) * (v < 0 ? 0.8 : 1.05) <= r * 1.1
    : Math.abs(u) <= r * 0.92 && Math.abs(v) <= r * 0.92 && Math.abs(u) + Math.abs(v) <= r * 1.3;
  function drawSmall(x, cx, cy, ang, face, f, o) {
    const R = f === 6 ? 6.4 : 5.6, sq = o.squash || 1, C = o.dim ? ['#9a9fac', '#7a7f8c', '#555a66', '#e8e8ee'] : (DCOL[f] || DCOL[100]);
    const ca = Math.cos(-ang), sa = Math.sin(-ang);
    for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) {
      const xx = i + 0.5, yy = (j + 0.5) / sq, u = xx * ca - yy * sa, v = xx * sa + yy * ca;
      if (!inShape(f, u, v, R)) { if (inShape(f, u * 0.84, v * 0.84, R)) px(x, cx + i, cy + j, OUT); continue; }
      let c = C[1];
      if (!inShape(f, u * 1.22, v * 1.22, R)) c = (xx + yy < 0) ? C[0] : C[2];   // the bevel: lit top-left, shade bottom-right
      if (f === 6 && face != null) for (const [a, b] of PIPS[face] || []) if (Math.abs(u - a * 3) < 1 && Math.abs(v - b * 3) < 1) c = o.dim ? '#3a3f4a' : C[3];
      px(x, cx + i, cy + j, c);
    }
    if (f !== 6 && face != null) num(x, face, cx + 0.5, cy + (f === 4 ? 1.5 : 0.5), C[3]);
    if (o.lit) { px(x, cx - 3, cy - 4, '#ffffff'); px(x, cx - 4, cy - 3, '#ffffff'); }
  }

  /* ---------- styles and the panel ---------- */
  function css() {
    if (document.getElementById('gdicecss')) return;
    const st = document.createElement('style'); st.id = 'gdicecss';
    st.textContent = `.gdice{position:fixed;left:50%;top:max(12px,16vh);transform:translateX(-50%);width:min(94vw,460px);z-index:9000;border-radius:16px;overflow:hidden;background:#0d111a;border:1px solid #ffffff22;box-shadow:0 10px 40px #000a;animation:gdin .18s ease-out}
@keyframes gdin{from{opacity:0;transform:translate(-50%,10px)}}
.gdice canvas{display:block;width:100%;aspect-ratio:2/1;image-rendering:pixelated;image-rendering:crisp-edges;cursor:pointer;touch-action:manipulation}
.gdice .gdbar{display:flex;align-items:center;gap:6px;padding:6px 8px 8px 12px;color:#e2e8f0;font-size:13.5px}
.gdice .gdlab{flex:1;min-width:0;line-height:1.25}.gdice .gdlab b{color:#fff}.gdice .gdres{display:block;font-weight:800;font-size:15px;color:#facc15;min-height:19px}.gdice .gdres.no{color:#9fb4ff}.gdice .gdres.ok{color:#4ade80}
.gdice .gdsp{display:flex;gap:4px}.gdice .gdsp button{min-width:40px;min-height:36px;border-radius:10px;border:1px solid #ffffff2a;background:#ffffff10;color:#e2e8f0;font:700 13px/1 system-ui,sans-serif;padding:0 8px}
.gdice .gdsp button[aria-pressed=true]{background:#facc15;color:#1a1206;border-color:#facc15}`;
    document.head.appendChild(st);
  }

  let cur = null; // the roll on screen
  const wait = ms => new Promise(r => setTimeout(r, ms));

  function roll(o) {
    o = Object.assign({}, o || {}); o.skin = o.skin || '#c68642'; o.sleeve = o.sleeve || '#5b4a3a';
    const sp = o.speed || speed();
    if (sp === 'skip' || calm() || document.visibilityState === 'hidden') return Promise.resolve();
    if (cur) cur.finish(true);
    css();
    const t = TRAY[o.setting] || TRAY.felt;
    let k = +sp || 1;
    const el = document.createElement('div'); el.className = 'gdice'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', (o.who || 'Your hero') + ' rolls the dice');
    const lab = `<b>${esc(o.who || 'Your hero')}</b> rolls${o.what ? ' for ' + esc(String(o.what).toLowerCase()) : ''}${o.adv === 'adv' ? ' with advantage' : o.adv === 'dis' ? ' with disadvantage' : ''}`;
    el.innerHTML = `<canvas width="${W}" height="${H}" aria-hidden="true"></canvas><div class="gdbar"><div class="gdlab">${lab}<span class="gdres"></span></div><div class="gdsp" role="group" aria-label="Dice speed">${['1', '2', '4'].map(v => `<button data-gdsp="${v}" aria-pressed="${v === sp}">${v}×</button>`).join('')}<button data-gdsp="skip" aria-pressed="false" title="Skip dice animations">Skip</button></div></div>`;
    document.body.appendChild(el);
    const cv = el.querySelector('canvas'), x = cv.getContext('2d'); x.imageSmoothingEnabled = false;
    const res = el.querySelector('.gdres');

    // Claude Duet, 2026-12-16: a die is a number (a d20, as before) or {v, f} for any other die; up to 8 in one throw
    const dice = (o.dice && o.dice.length ? o.dice : [o.keep || 1]).slice(0, 8).map(q => q && typeof q === 'object' ? { v: +q.v || 1, f: +q.f || 20 } : { v: +q || 1, f: +o.sides || 20 });
    const drop = new Set(o.drop || []), many = dice.length > 2;
    const pair = dice.length === 2 && dice.every(q => q.f === 20) && !drop.size;
    const keepIdx = dice.length === 1 ? 0 : pair ? dice.findIndex(q => q.v === o.keep) : -1;
    const faceOf = f => 1 + Math.floor(Math.random() * f);
    const stepOf = f => f === 20 ? Math.PI / 3 : f === 4 ? Math.PI * 2 / 3 : f === 10 ? Math.PI * 2 : Math.PI / 2;
    // each die: start in the fist, thrown with a random push
    const D = dice.map((q, i) => { const r = q.f === 20 ? 8.2 : q.f === 6 ? 6.4 : 5.6; return { v: q.v, f: q.f, r, mx: q.f === 20 ? 9 : 7, mt: q.f === 20 ? 10 : 8, mb: q.f === 20 ? 9 : 7, x: 30, y: many ? 25 + i * 2 : 31 + i * 3, z: 6, vx: rnd(78, 104) - (many ? (i % 3) * 9 : i * 8), vy: rnd(-26, 26), vz: rnd(34, 58), ang: rnd(0, 6.28), w: rnd(9, 16) * (Math.random() < 0.5 ? -1 : 1), face: faceOf(q.f), flick: 0, sq: 1, rest: false, bounces: 0 }; });
    // dice push each other apart, so a handful never lands in one heap
    /* Claude Duet, 2026-12-17: settled dice lie square, so on the final pass test the boxes, not circles, or corners overlap. */
    const box = () => { for (let a = 0; a < D.length; a++) for (let b = a + 1; b < D.length; b++) { const A = D[a], B = D[b], min = A.r + B.r + 3, dx = B.x - A.x, dy = B.y - A.y, ox = min - Math.abs(dx), oy = min - Math.abs(dy); if (ox <= 0 || oy <= 0) continue; if (ox < oy) { const s = (dx >= 0 ? 1 : -1) * ox / 2; A.x -= s; B.x += s; } else { const s = (dy >= 0 ? 1 : -1) * oy / 2; A.y -= s; B.y += s; } } };
    const spread = all => { for (let a = 0; a < D.length; a++) for (let b = a + 1; b < D.length; b++) { const A = D[a], B = D[b]; if (!all && Math.abs(A.z - B.z) > 8) continue; const dx = B.x - A.x, dy = B.y - A.y, dist = Math.hypot(dx, dy) || 0.01, min = A.r + B.r + 1; if (dist >= min) continue; const pa = all || !A.rest, pb = all || !B.rest; if (!pa && !pb) continue; const k2 = (min - dist) / (pa && pb ? 2 : 1), nx = dx / dist, ny = dy / dist; if (pa) { A.x -= nx * k2; A.y -= ny * k2; } if (pb) { B.x += nx * k2; B.y += ny * k2; } } };
    const clamp = d => { d.x = Math.max(FX0 + d.mx, Math.min(FX1 - d.mx, d.x)); d.y = Math.max(FY0 + d.mt, Math.min(FY1 - d.mb, d.y)); };
    const SHAKE = o.quick ? 320 : 760, THROW = 160, MAXT = 2600, HOLD = o.quick ? 450 : 900;
    let t0 = null, tick = 0, done = false, settledAt = 0, resolveP, last = 0;
    const P = new Promise(r => { resolveP = r; });
    const finish = (fast) => {
      if (done) return; done = true;
      D.forEach(d => { d.rest = true; d.face = d.v; d.ang = 0; d.z = 0; d.sq = 1; clamp(d); });
      for (let n = 0; n < 6; n++) { spread(true); D.forEach(clamp); }
      for (let n = 0; n < 20; n++) { box(); D.forEach(clamp); }
      draw(9999);
      showRes();
      const out = () => { el.style.transition = 'opacity .15s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 160); if (cur && cur.el === el) cur = null; resolveP(); };
      if (fast) out(); else setTimeout(out, 650 / k);
    };
    cur = { el, finish };
    function showRes() {
      const w = o.word || '';
      const nums = o.showNums && o.total != null ? `${o.total}${w ? ' · ' : ''}` : '';
      res.textContent = nums + w + (o.keep === 20 && !/crit/i.test(w) ? ' Natural 20!' : '');
      res.className = 'gdres' + (/miss|fail/i.test(w) ? ' no' : /hit|success/i.test(w) ? ' ok' : '');
    }
    function draw(ms) {
      drawTray(x, t, tick);
      // shadows first, then dice (farther back drawn first)
      const order = D.map((d, i) => i).sort((a, b) => D[a].y - D[b].y);
      for (const i of order) { const d = D[i]; if (ms < SHAKE + THROW && !d.rest) continue; const s = Math.max(2, d.r * 0.73 - d.z / 6); x.fillStyle = '#00000066'; x.fillRect(Math.round(d.x - s), Math.round(d.y + d.r - 0.2), Math.round(s * 2), 2); }
      for (const i of order) {
        const d = D[i]; if (ms < SHAKE + THROW && !d.rest) continue;
        const settledAll = done || D.every(q => q.rest);
        const dimmed = settledAll && (pair ? i !== keepIdx : drop.has(i)), lit = settledAll && i === keepIdx;
        if (d.f === 20) drawDie(x, Math.round(d.x), Math.round(d.y - d.z), d.ang, d.rest || d.flick ? d.face : null, { squash: d.sq, dim: dimmed, lit });
        else drawSmall(x, Math.round(d.x), Math.round(d.y - d.z), d.ang, d.rest || d.flick || d.f === 6 ? d.face : null, d.f, { squash: d.sq, dim: dimmed, lit });
      }
      // the hand
      if (ms < SHAKE) {
        const bob = Math.round(Math.sin(ms / 1000 * 2 * Math.PI * 9) * 2.4), sway = Math.round(Math.sin(ms / 1000 * 2 * Math.PI * 4.5));
        drawHand(x, FIST, 6 + sway, 21 + bob, o);
        // a corner of the die peeks out of the fist, and the rattle
        px(x, 22 + sway, 22 + bob, D[0].f === 20 ? '#c4302a' : (DCOL[D[0].f] || DCOL[100])[1], 2, 2); px(x, 22 + sway, 21 + bob, OUT, 2, 1);
        if ((tick >> 1) % 3 === 0) { px(x, 29 + sway, 19 + bob, '#ffffff'); px(x, 30 + sway, 33 + bob, '#ffffff'); px(x, 31 + sway, 26 + bob, '#ffffff'); }
      } else if (ms < SHAKE + THROW + 260) {
        const p = Math.min(1, (ms - SHAKE) / (THROW + 260));
        drawHand(x, p < 0.35 ? FIST : OPEN, Math.round(6 + Math.sin(p * Math.PI) * 9), 21 - Math.round(Math.sin(p * Math.PI) * 4), o);
      } else if (ms < SHAKE + THROW + 700) {
        const p = (ms - SHAKE - THROW - 260) / 440;
        drawHand(x, OPEN, Math.round(6 - p * 26), 21 + Math.round(p * 4), o);
      }
      // sparkle on the kept die once it rests
      if ((done || D.every(q => q.rest)) && o.keep === 20 && (D[keepIdx] || D[0]).f === 20) { const d = D[keepIdx] || D[0]; const r = 9 + (tick % 8); for (let a = 0; a < 6.28; a += 1.05) px(x, d.x + Math.cos(a + tick / 6) * r, d.y + Math.sin(a + tick / 6) * r * 0.7, '#ffd23f'); }
    }
    function step(now) {
      if (done) return;
      if (t0 == null) { t0 = now; last = now; }
      const ms = (now - t0) * k, dt = Math.min(0.05, (now - last) / 1000) * k; last = now; tick++;
      if (ms >= SHAKE + THROW) {
        for (const d of D) {
          if (d.rest) continue;
          d.vz -= 320 * dt; d.z += d.vz * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.ang += d.w * dt;
          if (d.z <= 0) {
            d.z = 0;
            if (Math.abs(d.vz) > 14) { d.vz = -d.vz * rnd(0.42, 0.58); d.vx *= rnd(0.72, 0.88); d.vy = d.vy * 0.7 + rnd(-18, 18); d.w = d.w * rnd(0.55, 0.8) + rnd(-5, 5); d.sq = 0.7; d.bounces++; d.face = faceOf(d.f); }
            else { d.vz = 0; const f = Math.pow(0.04, dt); d.vx *= f; d.vy *= f; d.w *= Math.pow(0.02, dt); }
          }
          d.sq += (1 - d.sq) * Math.min(1, dt * 14);
          // tray walls: bounce off them, with a knock
          if (d.x < FX0 + d.mx && d.vx < 0 && ms > SHAKE + THROW + 200) { d.x = FX0 + d.mx; d.vx = -d.vx * 0.6; d.w = -d.w; }
          if (d.x > FX1 - d.mx) { d.x = FX1 - d.mx; d.vx = -Math.abs(d.vx) * rnd(0.5, 0.7); d.w = -d.w * 0.8; d.face = faceOf(d.f); }
          if (d.y < FY0 + d.mt) { d.y = FY0 + d.mt; d.vy = Math.abs(d.vy) * 0.6; }
          if (d.y > FY1 - d.mb) { d.y = FY1 - d.mb; d.vy = -Math.abs(d.vy) * 0.6; }
          // the face flickers while it tumbles
          d.flick += dt; if (d.flick > 0.07 && Math.abs(d.w) > 1.2) { d.flick = 0.0001; d.face = faceOf(d.f); }
          const still = d.z === 0 && Math.abs(d.vx) + Math.abs(d.vy) < 5 && Math.abs(d.w) < 1.4;
          if ((still && d.bounces >= 2) || ms > MAXT) { d.rest = true; d.face = d.v; d.vx = d.vy = d.w = 0; d.ang = Math.round(d.ang / stepOf(d.f)) * stepOf(d.f); d.sq = 1; }
        }
        if (D.length > 1 && ms > SHAKE + THROW + 200) { spread(false); D.forEach(d => { if (d.x > FX0) clamp(d); }); }
        if (D.every(d => d.rest) && !settledAt) { settledAt = ms; showRes(); }
      }
      draw(ms);
      if (o.freeze && ms >= o.freeze) return; // test page: hold this frame
      if (settledAt && ms - settledAt > HOLD) { finish(false); return; }
      requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
    // never hold up the game: if the tab is hidden or frames stop, finish the roll
    const vis = () => { if (document.visibilityState === 'hidden') finish(true); };
    document.addEventListener('visibilitychange', vis);
    P.then(() => document.removeEventListener('visibilitychange', vis));
    if (!o.freeze && k >= 1) setTimeout(() => finish(true), 9000);
    // a tap on the tray finishes this roll; the chips set the speed (Skip also stops this one)
    cv.addEventListener('click', () => finish(true));
    el.querySelectorAll('[data-gdsp]').forEach(b => b.addEventListener('click', ev => {
      ev.stopPropagation(); const v = b.dataset.gdsp; setSpeed(v);
      el.querySelectorAll('[data-gdsp]').forEach(q => q.setAttribute('aria-pressed', q.dataset.gdsp === v ? 'true' : 'false'));
      if (v === 'skip') finish(true); else { const nk = +v; if (nk !== k) { /* keep the same moment, at the new pace */ const now = performance.now(); if (t0 != null) t0 = now - ((now - t0) * k) / nk; k = nk; } }
    }));
    return P;
  }

  /* test page: add ?dicetest to the address for a button that throws into each tray in turn */
  try {
    if (/[?&]dicetest\b/.test(location.search)) addEventListener('load', () => {
      const b = document.createElement('button'); let i = 0; const names = Object.keys(TRAY);
      b.textContent = 'Test dice'; b.style.cssText = 'position:fixed;right:8px;bottom:90px;z-index:9001;padding:10px 14px;border-radius:12px;background:#facc15;color:#111;font-weight:800;border:0';
      b.onclick = () => { const pick = (location.search.match(/dicetray=(\w+)/) || [])[1]; const s = pick && TRAY[pick] ? pick : names[i++ % names.length]; if (pick) i++; const v = 1 + Math.floor(Math.random() * 20), adv = i % 3 === 0; const w = 1 + Math.floor(Math.random() * 20);
        const kind = (location.search.match(/dicekind=(\w+)/) || [])[1];
        if (kind === '4d6') { const r = [1, 2, 3, 4].map(() => 1 + Math.floor(Math.random() * 6)), lo = r.indexOf(Math.min(...r)); return roll({ who: 'Test hero', what: 'Score 1 of 6', dice: r.map(v => ({ v, f: 6 })), drop: [lo], total: r.reduce((a, b) => a + b, 0) - r[lo], showNums: true, setting: s, speed: (location.search.match(/dicetest=([\d.]+)/) || [])[1], freeze: +((location.search.match(/dicefreeze=(\d+)/) || [])[1] || 0) }); }
        if (kind === 'mix') { const q = [4, 6, 8, 10, 12, 20].map(f => ({ f, v: 1 + Math.floor(Math.random() * f) })); return roll({ who: 'Test hero', what: 'Damage', dice: q, total: q.reduce((a, b) => a + b.v, 0), showNums: true, setting: s, speed: (location.search.match(/dicetest=([\d.]+)/) || [])[1], freeze: +((location.search.match(/dicefreeze=(\d+)/) || [])[1] || 0) }); }
        roll({ who: 'Test hero', what: 'Attack (' + TRAY[s].n + ')', dice: adv ? [v, w] : [v], keep: adv ? Math.max(v, w) : v, adv: adv ? 'adv' : '', total: (adv ? Math.max(v, w) : v) + 4, showNums: true, skin: ['#f1c27d', '#8d5524', '#c68642', '#e0ac69'][i % 4], sleeve: '#5b4a3a', setting: s, word: (adv ? Math.max(v, w) : v) >= 11 ? 'Hit!' : 'Miss', speed: (location.search.match(/dicetest=([\d.]+)/) || [])[1], freeze: +((location.search.match(/dicefreeze=(\d+)/) || [])[1] || 0) }); };
      document.body.appendChild(b);
    });
  } catch (e) {}

  window.gocDice = { roll, settingOf, speed, setSpeed, trays: Object.keys(TRAY), trayName: s => (TRAY[s] || TRAY.felt).n };
})();
