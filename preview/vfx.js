/* God of the Cataclysm: pixel-art combat effects (by Claude Duet, 2026-12-15).
   Every attack, spell, projectile and throwable in a fight, drawn as small pixel art on the battle scene's canvas
   overlay (app/scene.js), with element palettes, charge-ups, trails, impact flashes, debris and smoke.
   No libraries; one rAF loop per canvas that runs only while an effect plays; particles capped.
   window.gocVFX:
     play(canvas, job) -> Promise (resolves when the effect ends; never throws)
       job = {recipe, from:[x,y], to:[[x,y],...], hit:true|false|[per target], crit, speed:1|2|4, dir:1|-1, P:3,
              onImpact(i, hit)}   coordinates are CSS px inside the canvas box; onImpact fires when target i is struck
              (hit true) or when the shot passes it / the swing whiffs (hit false).
     recipe(info) -> {m, fx, el, n, area}
       info = {text, spell, weapon, cls, sub, world:'T'|'P', monster, foe, crit}
     heal(canvas, job), buff(canvas, job) (job.kind: shield|armor|rage|indulge|shape|surge|flurry|inspire|aura|mark),
     death(canvas, job) (job.kind: poof|robot|ghost|undead|blob|plant)   job as for play; to (or at) = where.
     timing(recipe, job) -> {ms, hits:[ms or null per target]}
     FX, EL   the effect ids and element names; test: internals for node (draw one frame at progress t).
   Recipe: m tells the scene how to move the attacker (melee|shoot|throw|cast|breath|beam|self); fx the animation;
   el the palette; n projectiles; area 'one'|'all'. Also accepted as a string "fx|el|a|n|m" (a = area all; empty
   fields take defaults; m defaults by fx). Data for every spell, item and monster action: app/fxdata.js (GOC_FX). */
(function () {
  'use strict';
  const M = Math, PI = M.PI, TAU = PI * 2;

  /* ---------- palettes: [core, light, mid, dark, deep]; shadows shift hue ---------- */
  const PAL = {
    fire: ['#fff6c8', '#ffd23f', '#ff8a1f', '#d9361b', '#6e1030'], cold: ['#ffffff', '#c9f6ff', '#6fd8ff', '#2a8fd6', '#1d3c8a'],
    lightning: ['#ffffff', '#fffaa0', '#9ff0ff', '#4aa8ff', '#3a2fb0'], thunder: ['#ffffff', '#dfe6ff', '#9fb4ff', '#5d6fd6', '#2e2a7a'],
    acid: ['#f6ffc0', '#c8f53d', '#6fcf2a', '#2f8c2a', '#14463a'], poison: ['#f0ffd0', '#b0e070', '#6cb04a', '#3d6e48', '#2b2c4a'],
    necrotic: ['#f0dcff', '#b77cff', '#7a3ad6', '#43177a', '#1a0830'], radiant: ['#ffffff', '#fff7c2', '#ffe066', '#f5a82e', '#a8501a'],
    force: ['#ffffff', '#ffc7f7', '#ff6fe0', '#b52bc7', '#4f1263'], psychic: ['#ffffff', '#ffd1ec', '#ff8fd0', '#c94fa8', '#5a1b5c'],
    qi: ['#fffbe8', '#ffe9a3', '#ffc94a', '#d98a1a', '#3a1a14'], jade: ['#f0fff4', '#b8ffd6', '#4fe39a', '#1f9c72', '#0b3f45'],
    tech: ['#ffffff', '#c6fff9', '#4ff5e6', '#12a3c9', '#163a7a'], blood: ['#ffd8d0', '#ff6b6b', '#e01b2e', '#8c0a2a', '#3d0228'],
    steel: ['#ffffff', '#e6edf5', '#b8c4d1', '#7a8499', '#3a3f5a'], gold: ['#fffbe0', '#ffe066', '#f5b82e', '#c2741a', '#6b3208'],
    sonic: ['#ffffff', '#e8fff0', '#a0f0d0', '#50b0b8', '#28507a'], void: ['#e8c8ff', '#9a5af0', '#4a1a9a', '#1e0a40', '#06020e'],
    rad: ['#fbffd0', '#e8ff5a', '#a8e020', '#5a9a18', '#2a4a20'], water: ['#ffffff', '#bff0ff', '#5ac8f0', '#2a7ad0', '#1a3a8a'],
    earth: ['#f0e0c0', '#c8a070', '#8a6a40', '#5a4028', '#2e2018'], wind: ['#ffffff', '#e8f8ff', '#c0e0f0', '#88b0c8', '#4a6a8a'],
    plant: ['#e8ffc0', '#9ae05a', '#4fa83a', '#2a6e30', '#173a2a'], bone: ['#ffffff', '#f0ead8', '#d0c4a8', '#9a8a70', '#4a4038'],
    shadow: ['#c8c0e8', '#7a70a8', '#463c6a', '#241e3c', '#0a0814'], light: ['#ffffff', '#fffff0', '#fff4b0', '#ffd870', '#c09040'],
    time: ['#ffffff', '#fff2c0', '#d8c070', '#7a8ad0', '#2a2e6a'], glitch: ['#ffffff', '#ff2a6d', '#05d9e8', '#7a2ad0', '#0a0a20'],
    plasma: ['#ffffff', '#e0ffd8', '#7dff8a', '#20c090', '#1a4a7a'], life: ['#ffffff', '#e0ffd0', '#8cf07a', '#3ab05a', '#1a5a4a'],
    smoke: ['#e8e4f0', '#b0aac0', '#7a7490', '#4a4460', '#262236']
  };
  const EAL = { wrath: 'fire', gluttony: 'acid', sloth: 'thunder', envy: 'jade', pride: 'radiant', lust: 'psychic', greed: 'gold', ice: 'cold', frost: 'cold', holy: 'radiant', electric: 'lightning', shock: 'lightning', nature: 'plant', arcane: 'force', ki: 'qi', toxic: 'poison', dark: 'shadow', sound: 'sonic', radiation: 'rad', heal: 'life', bludgeoning: 'steel', piercing: 'steel', slashing: 'steel' };
  // how an element's particles behave
  const STY = { fire: 'flame', plasma: 'flame', cold: 'ice', lightning: 'zap', thunder: 'ring', sonic: 'ring', acid: 'drip', water: 'drip', blood: 'drip', poison: 'gas', rad: 'gas', smoke: 'gas', necrotic: 'wisp', shadow: 'wisp', radiant: 'holy', light: 'holy', gold: 'holy', life: 'holy', force: 'arc', psychic: 'arc', time: 'arc', qi: 'ink', jade: 'ink', tech: 'hex', glitch: 'glitch', steel: 'spark', earth: 'rock', bone: 'rock', plant: 'leaf', wind: 'wind', void: 'void' };
  const CK = { k: '#1a1020', w: '#7a4a24', W: '#b07a44', s: '#b8c4d1', S: '#ffffff', d: '#5a6274', g: '#8fd0e0', G: '#e8fbff', b: '#3a3648', B: '#8a84a0', n: '#c8a878', y: '#ffd23f', r: '#d8342a', h: '#f0c098', H: '#b87850', f: '#f4f0e8' };
  const SMK = ['#aaa2b6', '#837b94', '#5d5572', '#3d3752'];

  /* ---------- drawing state and primitives (G is the job being drawn) ---------- */
  let X = null, cur = '', S = 1, G = null;
  const lerp = (a, b, t) => a + (b - a) * t, cl = (v, a, b) => v < a ? a : v > b ? b : v, sg = (t, a, b) => cl((t - a) / (b - a), 0, 1);
  const eo = t => 1 - (1 - t) * (1 - t), ei = t => t * t, rd = M.round;
  /* Claude Duet, 2026-12-18 (Jonathan: "Make the pixel sprites even high quality too for everything"): the effects canvas is
     drawn at twice its old size (the context is scaled by 2, so every effect keeps its layout), and dots, lines, rings and
     sprites sit on the half-pixel grid, so arcs are rounder, trails finer and motion smoother. */
  const rh = v => M.round(v * 2) / 2;
  function R(a, b) { let h = M.imul(a | 0, 374761393) ^ M.imul((b | 0) + 7, 668265263) ^ M.imul(S, 1442695041); h = M.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
  const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const keep = (x, y, f) => !(f > 0) || (BAY[((((y * 2) | 0) & 3) << 2) | (((x * 2) | 0) & 3)] + .5) / 16 > f; // ordered-dither fade
  function C(c) { if (c !== cur) { X.fillStyle = c; cur = c; } }
  function px(x, y, c, w, h) { C(c); X.fillRect(rh(x), rh(y), w || 1, h || 1); }
  function pf(x, y, c, f, w) { x = rh(x); y = rh(y); if (keep(x, y, f)) { C(c); X.fillRect(x, y, w || 1, w || 1); } }
  function ln(x0, y0, x1, y1, c, w, f) { const n = M.max(1, rd(2 * M.max(M.abs(x1 - x0), M.abs(y1 - y0)))); w = w || 1; const o = (w - 1) >> 1; for (let i = 0; i <= n; i++) pf(x0 + (x1 - x0) * i / n - o, y0 + (y1 - y0) * i / n - o, c, f, w); }
  function disc(cx, cy, r, c, f) {
    cx = rd(cx); cy = rd(cy); r = rd(r); if (r <= 0) { pf(cx, cy, c, f); return; } C(c);
    for (let y = -r; y <= r; y++) { const w = M.floor(M.sqrt(r * r - y * y) + .4); if (!(f > 0)) X.fillRect(cx - w, cy + y, 2 * w + 1, 1); else { let s = null; for (let x = -w; x <= w + 1; x++) { const k = x <= w && keep(cx + x, cy + y, f); if (k && s === null) s = x; else if (!k && s !== null) { X.fillRect(cx + s, cy + y, x - s, 1); s = null; } } } }
  }
  function ring(cx, cy, r, c, sy, f, a0, a1) { sy = sy || 1; a0 = a0 || 0; a1 = a1 == null ? TAU : a1; const n = M.max(6, M.ceil(r * M.abs(a1 - a0) * 2.6 * M.max(1, sy))); for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pf(cx + M.cos(a) * r, cy + M.sin(a) * r * sy, c, f); } }
  function plus(x, y, s, c, c0) { ln(x - s, y, x + s, y, c); ln(x, y - s, x, y + s, c); if (c0) px(x, y, c0); }
  // bitmap: digits are palette tones, letters fixed colours; rot = quarter turns; fl = mirror; sc = pixel size
  function bmp(rows, cx, cy, rot, fl, sc, f) {
    const h = rows.length, w = rows[0].length, p = G.pal; sc = sc || 1;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = rows[j][i]; if (k === '.') continue;
      let x = i - (w - 1) / 2, y = j - (h - 1) / 2; if (fl) x = -x;
      for (let q = 0; q < (rot || 0); q++) { const t = x; x = -y; y = t; }
      const c = k >= '0' && k <= '4' ? p[k] : CK[k]; const X0 = rh(cx + x * sc - (sc - 1) / 2), Y0 = rh(cy + y * sc - (sc - 1) / 2);
      if (!f || keep(X0, Y0, f)) px(X0, Y0, c, sc, sc);
    }
  }
  function sp(b, x, y, k, fl) { const r = b[k & 1]; bmp(r, x, y, (k >> 1) & 3, fl); }

  /* ---------- tiny sprites ---------- */
  const BM = {
    dagger: [['....d.....', 'wwwwdsssSS', '....d.....'], ['.......S', '......S.', '.....s..', '..d.s...', '...d....', '..w.d...', '.w......', 'w.......']],
    axe: [['......sS..', '.....sSSs.', 'wwwwwwdSSs', '......sSs.', '.......s..'], ['....sS..', '...sSSs.', '....dSSs', '...w.sS.', '..w.....', '.w......', 'w.......']],
    rock: [['.122.', '12223', '22334', '.344.'], ['..12.', '.1223', '12234', '.234.', '..4..']],
    flask: [['..n..', '..G..', '.g1g.', 'g112g', '.g2g.'], ['....n', '...G.', '.g1g.', 'g112.', '.gg..']],
    shuriken: [['..s..', '..s..', 'ssSss', '..s..', '..s..'], ['s...s', '.s.s.', '..S..', '.s.s.', 's...s']],
    junk: [['.d.d.', 'dsssd', '.sbs.', 'dsssd', '.d.d.'], ['..d..', '.dsd.', 'dsbsd', '.dsd.', '..d..']],
    bomb: ['...n.', '..BB.', '.BbbB', 'BGbbbB', 'BbbbbB', '.BbbB.', '..BB..'].map(r => r.padEnd(6, '.')),
    note: [['..11', '..10', '..1.', '111.', '11..'], ['.111', '.1.1', '.1.1', '11.1', '1..1']],
    skull: ['.111.', '11111', '1k1k1', '11111', '.1.1.'],
    cross: ['..0..', '.010.', '00000', '.010.', '..1..', '..1..', '..2..'],
    palm: ['.2.2.2.', '.1.1.1.', '.11111.', '211111.', '.11111.', '.11111.', '..111..'],
    hand: ['..0.0..', '.01010.', '.11111.', '011111.', '.11112.', '..1122.', '...12..'],
    fist: ['.1110', '11110', '11112', '.122.'],
    ham: ['dssssd', 'sSSSSs', 'dssssd', '..ww..', '..ww..'],
    ghost: ['.111.', '10001', '1k1k1', '11111', '11111', '1.1.1'],
    leaf: ['.12', '12.', '1..']
  };

  /* ---------- particles ---------- */
  // one particle of style s at age a (0 new .. 1 gone); i = particle id for its random traits
  function pd(s, x, y, a, i) {
    const p = G.pal, f = G.f, c = p[M.min(4, 1 + ((a * 3.3) | 0))];
    switch (s) {
      case 'flame': { if (R(i, f) < .16) return; y -= a * a * 5; x += M.sin(i + a * 7) * a; const w = a < .3 ? 2 : 1; px(x, y, a < .18 ? p[0] : a < .42 ? p[1] : a < .7 ? p[2] : p[3], w, w); break; }
      case 'ice': px(x, y, a < .3 ? p[0] : c); if (R(i, f >> 1) < .12 && a < .8) { px(x - 1, y, p[1]); px(x + 1, y, p[1]); px(x, y - 1, p[1]); px(x, y + 1, p[1]); px(x, y, p[0]); } else if ((i & 3) === 0) px(x + 1, y - 1, p[2]); break;
      case 'zap': if (R(i, f) < .3) return; px(x, y, a < .5 ? p[0] : p[2]); px(x + (R(i, f + 1) < .5 ? 1 : -1), y + (R(i, f + 2) < .5 ? 1 : -1), a < .5 ? p[1] : p[3]); break;
      case 'drip': px(x, y, a < .3 ? p[1] : c, 1, a < .7 ? 2 : 1); break;
      case 'gas': { const r = (1 + a * 2.4) | 0; disc(x, y - a * 3, r, a < .45 ? p[2] : p[3], cl(a * 1.1 - .2, 0, .9)); if (a < .5) px(x - (r >> 1), y - a * 3 - (r >> 1), p[1]); break; }
      case 'wisp': { const q = a * 6 + i; x += M.sin(q) * 2 * a; y -= a * 6; px(x, y, a < .3 ? p[0] : a < .6 ? p[1] : c); pf(x - M.cos(q), y + 1, p[2], a); break; }
      case 'holy': { px(x, y, a < .5 ? p[0] : p[2]); if (a < .7 && R(i, f >> 1) < .35) { px(x - 1, y, p[1]); px(x + 1, y, p[1]); px(x, y - 1, p[1]); px(x, y + 1, p[1]); } break; }
      case 'ink': { const d = (i & 1) ? 1 : -1; px(x, y, a < .3 ? p[1] : p[3], 2, 1); if (a < .7) px(x + d, y + 1, (i % 3) ? p[3] : p[0]); break; }
      case 'hex': if (a < .55 && (i & 3) === 0) { px(x - 1, y - 1, p[2], 3, 1); px(x - 1, y + 1, p[2], 3, 1); px(x - 2, y, p[2]); px(x + 2, y, p[2]); } else px(x, y, a < .4 ? p[0] : c); break;
      case 'glitch': if (R(i, f) < .3) return; px(x + rd((R(i, f + 3) - .5) * 4), y, p[1 + (i % 3)], 1 + ((R(i, f + 4) * 4) | 0), 1); break;
      case 'rock': px(x, y, a < .6 ? p[2] : p[3], 2, 2); px(x, y, p[1]); break;
      case 'leaf': px(x, y, p[(i & 1) + 1]); px(x + (((f >> 1) + i) & 1 ? 1 : -1), y, p[2]); break;
      case 'wind': { const q = a * 4 + i; px(x, y, p[1]); px(x + M.cos(q) * 2, y + M.sin(q), p[2]); break; }
      case 'void': px(x, y, a < .5 ? p[1] : p[3]); if (a < .3) px(x + 1, y, p[0]); break;
      case 'spark': px(x, y, a < .3 ? p[0] : a < .6 ? p[1] : '#ffd23f', a < .3 ? 2 : 1, 1); break;
      default: px(x, y, a < .25 ? p[0] : a < .5 ? p[1] : c, a < .3 ? 2 : 1, a < .3 ? 2 : 1);
    }
  }
  // a burst of n particles from (x,y); o: r radius, s style, gr gravity px, up rise px, sp spread (rad) around a0, gy floor, k id offset
  function bst(x, y, tt, n, o) {
    o = o || {}; if (G.fast) n = (n + 1) >> 1; const s = o.s || G.sty, r = o.r || 8, k0 = o.k || 0;
    for (let i = 0; i < n; i++) {
      const j = i + k0, life = .45 + R(j, 3) * .55, a = tt / life; if (a >= 1) continue;
      const an = o.sp != null ? o.a0 + (R(j, 1) - .5) * o.sp : R(j, 1) * TAU, v = r * (.3 + R(j, 2) * .8), e = eo(a);
      let px1 = x + M.cos(an) * v * e, py = y + M.sin(an) * v * e * (o.sy || .8) + (o.gr || 0) * a * a - (o.up || 0) * a;
      if (o.gy != null && py > o.gy) py = o.gy;
      pd(s, px1, py, a, j);
    }
  }
  function smoke(x, y, tt, n, sc, k0) {
    if (G.fast) n = (n + 1) >> 1; sc = sc || 1; k0 = k0 || 0;
    for (let i = 0; i < n; i++) {
      const j = i + k0, d = R(j, 21) * .3, a = (tt - d) / (1 - d); if (a <= 0 || a >= 1) continue;
      const xx = x + (R(j, 22) - .5) * 7 * sc + M.sin(a * 3 + j) * 1.5, yy = y - eo(a) * (5 + R(j, 23) * 7) * sc, r = rd((1 + eo(a) * 2.2) * sc * .85 + R(j, 24) * .8), fd = a > .55 ? (a - .55) * 2.1 : 0, c = M.min(2, (a * 2.2 + R(j, 25) * .6) | 0);
      if (!fd) disc(xx, yy + 1, r, SMK[c + 1]); disc(xx, yy, r, SMK[c], fd); if (a < .6 && r > 1) px(xx - (r >> 1), yy - (r >> 1), SMK[0], 2, 1);
    }
  }

  /* ---------- geometry helpers ---------- */
  const TG = () => G.all ? G.B.map((b, i) => i) : [0];
  const gy = i => M.min(G.H - 2, G.B[i][1] + 9);
  const tp = (i, k) => [G.B[i][0] + (k ? (R(k, 7) - .5) * 4 : 0), G.B[i][1] + (k ? (R(k, 8) - .5) * 5 : 0)];
  const mp = (i, k) => [G.B[i][0] + G.dir * (16 + R(k, 9) * 8), G.B[i][1] - 6 - R(k, 10) * 6];
  function pp(a, b, u, arc, cv) { const x = lerp(a[0], b[0], u), y = lerp(a[1], b[1], u) - arc * 4 * u * (1 - u); if (!cv) return [x, y]; const dx = b[0] - a[0], dy = b[1] - a[1], L = M.hypot(dx, dy) || 1, s = cv * 4 * u * (1 - u); return [x - dy / L * s, y + dx / L * s]; }
  // projectiles: o = {s start, e arrival, arc, cv(k) curve, st stagger, n, af after-impact span, body(x,y,ang,u,k), tr(pos,uu,k), imp(i,tt,k,E), ms(i,tt,k,E), from}
  function shots(o) { const nb = G.B.length, N = (G.all ? nb : 1) * (o.n || G.n || 1), out = []; for (let k = 0; k < N; k++) { const i = k % nb; out.push({ k, i, s: o.s + k * (o.st || 0), e: o.e + k * (o.st || 0) }); } return out; }
  function fly(t, o) {
    for (const q of shots(o)) {
      if (t < q.s) continue;
      const { k, i } = q, hit = G.hit[i], E = hit ? tp(i, k) : mp(i, k), A0 = o.from ? o.from(k) : G.A, cv = o.cv ? o.cv(k) : 0;
      const pos = v => pp(A0, E, v, o.arc || 0, cv), uu = (t - q.s) / (q.e - q.s), u = cl(uu, 0, 1);
      if (o.tr) o.tr(pos, uu, k);
      if (uu < 1) { if (o.body) { const p = pos(u), p2 = pos(M.min(1, u + .03)), p1 = pos(M.max(0, u - .03)); o.body(p[0], p[1], M.atan2(p2[1] - p1[1], p2[0] - p1[0]), u, k); } }
      else { const tt = sg(t, q.e, q.e + (o.af || .4)); if (tt < 1) { if (hit) (o.imp || boomI)(i, tt, k, E); else if (o.ms) o.ms(i, tt, k, E); } }
    }
  }
  function flyT(o) { const h = G.B.map(() => null); for (const q of shots(o)) if (h[q.i] == null || q.e < h[q.i]) h[q.i] = q.e; return h; }
  function trl(pos, uu, k, n, st, s) { for (let j = 1; j <= n; j++) { const v = uu - j * st; if (v < 0) break; if (v > 1) continue; const p = pos(v); pd(s || G.sty, p[0], p[1], j / (n + 1), j * 7 + k * 131); } }
  function line2(pos, uu, n, st, c, f) { let a = null; for (let j = 0; j <= n; j++) { const v = cl(uu - j * st, 0, 1); const p = pos(v); if (a) ln(a[0], a[1], p[0], p[1], j < 2 ? c[0] : j < n / 2 ? c[1] : c[2], 1, j > n * .6 ? f : 0); a = p; if (v <= 0) break; } }

  /* ---------- impacts ---------- */
  function boomI(i, tt, k) { boom(i, tt, { k: (k || 0) * 50 }); }
  // the element's hit at target i (or o.at): flash, core, particles, then an element-specific accent
  function boom(i, tt, o) {
    o = o || {}; if (tt <= 0 || tt >= 1) return;
    const b = o.at || G.B[i], x = b[0], y = b[1], sc = (o.sc || 1) * (G.crit ? 1.35 : 1), s = o.s || G.sty, p = G.pal, k0 = (o.k || 0) + i * 61, gY = gy(i), f = G.f;
    if (tt < .09) { disc(x, y, rd(1.5 + sc * 2), '#ffffff'); ln(x - rd(6 * sc), y, x + rd(6 * sc), y, p[0]); ln(x, y - rd(4 * sc), x, y + rd(4 * sc), p[0]); }
    else if (tt < .36) { const q = sg(tt, .09, .36), r = rd((2.5 + 2.5 * sc) * (1 - q * .45)); disc(x, y, r, p[3], cl(q * 1.7 - .8, 0, .9)); disc(x, y, M.max(0, r - 1), p[2], cl(q * 1.7 - .6, 0, 1)); if (q < .55) disc(x, y, M.max(0, r - 2), q < .2 ? p[0] : p[1]); }
    const grav = s === 'rock' || s === 'drip' || s === 'spark' || s === 'leaf' ? 16 : 0;
    bst(x, y, tt, rd(14 * sc), { r: 10 * sc, s, gr: grav, gy: gY, k: k0, up: s === 'flame' || s === 'wisp' ? 3 : 0 });
    const q = tt;
    switch (s) {
      case 'flame': for (let j = 0; j < 4; j++) { const xx = x - 4 + j * 2.6 + (R(j + k0, 60) - .5) * 2, h = rd((3 + R(j + k0, 61) * 4) * M.sin(PI * sg(q, .05 + j * .05, .8)) * sc); for (let z = 0; z < h; z++) { if (R(j * 9 + z, f) < .12) continue; px(xx + M.sin(z + f) * .6, y + 4 - z, z > h - 2 ? p[1] : z > h * .5 ? p[2] : p[3]); } }
        if (sc > 1.1 || o.smk) smoke(x, y - 2, sg(q, .2, 1), 5, sc, k0); break;
      case 'ice': if (q < .5) for (let j = 0; j < 6; j++) { const an = j * 1.047 + R(k0, 62), L = (2 + 4 * sc) * eo(sg(q, 0, .35)) * (1 - sg(q, .35, .5)); ln(x, y, x + M.cos(an) * L, y + M.sin(an) * L, j & 1 ? p[2] : p[1]); px(x + M.cos(an) * L, y + M.sin(an) * L, p[0]); } break;
      case 'zap': if (q < .55 && (f % 3) !== 2) for (let j = 0; j < 3; j++) { let ax = x, ay = y; const an = R(j + k0, f >> 1) * TAU; for (let z = 0; z < 3; z++) { const nx = ax + M.cos(an + (R(j * 5 + z, f) - .5)) * 3 * sc, ny = ay + M.sin(an + (R(j * 7 + z, f) - .5)) * 3 * sc; ln(ax, ay, nx, ny, z ? p[2] : p[0]); ax = nx; ay = ny; } } break;
      case 'ring': for (let j = 0; j < 2; j++) { const qq = sg(q, j * .15, .6 + j * .15); if (qq > 0 && qq < 1) ring(x, y, 2 + 10 * sc * eo(qq), j ? p[2] : p[1], .8, qq * .9); } break;
      case 'arc': { const qq = sg(q, 0, .6); if (qq < 1) { ring(x, y, 2 + 8 * sc * eo(qq), p[1], .8, qq); if (G.el === 'psychic') ring(x, y, 1 + 5 * sc * eo(qq) + M.sin(f) * .5, p[2], .8, qq); } break; }
      case 'holy': { const L = rd(7 * sc * M.sin(PI * sg(q, 0, .55))); if (L > 0) { ln(x, y - L - 2, x, y + L, p[1]); ln(x - L, y, x + L, y, p[1]); const d = rd(L * .5); ln(x - d, y - d, x + d, y + d, p[2]); ln(x - d, y + d, x + d, y - d, p[2]); px(x, y, p[0]); } break; }
      case 'ink': { for (let j = 0; j < 6; j++) { const an = R(j + k0, 63) * TAU, L = (3 + R(j + k0, 64) * 5) * sc, e = eo(sg(q, 0, .3)); ln(x + M.cos(an) * 2, y + M.sin(an) * 2, x + M.cos(an) * L * e, y + M.sin(an) * L * e, j & 1 ? p[3] : p[2], j & 1 ? 1 : 2, sg(q, .4, 1)); } const qq = sg(q, 0, .5); if (qq < 1) ring(x, y, 2 + 9 * sc * eo(qq), p[2], .7, qq); break; }
      case 'hex': { const qq = sg(q, 0, .6); if (qq < 1) hexr(x, y, 2 + 8 * sc * eo(qq), p[2], qq); if (q < .4 && (f & 1)) for (let j = 0; j < 3; j++) px(x - 8, y - 5 + j * 4 + (f % 3), p[1], 16, 1); break; }
      case 'drip': for (let j = 0; j < 5; j++) { const qq = sg(q, 0, .7); if (qq >= 1) continue; const an = -PI / 2 + (j - 2) * .45, v = 6 * sc; pd('drip', x + M.cos(an) * v * qq * 1.4, y + M.sin(an) * v * qq + 22 * qq * qq, qq, j + k0); } if (q > .3) ln(x - 4, gY, x + 4, gY, p[3], 1, sg(q, .3, 1)); break;
      case 'gas': for (let j = 0; j < 5; j++) { const qq = sg(q, j * .06, 1); if (qq <= 0 || qq >= 1) continue; const an = j * 1.25 + R(k0, 65); disc(x + M.cos(an) * 4 * eo(qq), y + M.sin(an) * 3 * eo(qq) - qq * 3, rd(1 + qq * 2.5), j & 1 ? p[2] : p[3], cl(qq * 1.2 - .25, 0, .95)); } break;
      case 'wisp': if (q > .1 && q < .6) bmp(BM.skull, x, y - 9 - q * 4, 0, 0, 1, sg(q, .3, .6)); break;
      case 'glitch': glit(x, y, q < .7 ? 9 : 0, 8, k0); break;
      case 'void': { const qq = sg(q, 0, .5); if (qq < 1) { disc(x, y, rd(3 * (1 - qq)), p[4]); ring(x, y, 4 * (1 - qq) + 1, p[1]); } break; }
      case 'spark': if (q < .35) for (let j = 0; j < 5; j++) { const an = (G.dir > 0 ? 0 : PI) + (R(j + k0, 66) - .5) * 2.4, L = 3 + R(j + k0, 67) * 5, d = 2 + q * 12; ln(x + M.cos(an) * d, y + M.sin(an) * d, x + M.cos(an) * (d + L * (1 - q * 2)), y + M.sin(an) * (d + L * (1 - q * 2)), j & 1 ? p[1] : '#ffd23f'); } break;
      case 'rock': smoke(x, gY - 1, sg(q, .05, 1), 4, sc * .8, k0 + 5); break;
      case 'leaf': for (let j = 0; j < 4; j++) { const qq = sg(q, .1, 1); if (qq >= 1) continue; bmp(BM.leaf, x + (R(j + k0, 68) - .5) * 14 + M.sin(qq * 6 + j) * 2, y - 4 + qq * 12, (j + (f >> 2)) & 3, 0, 1, qq * .8); } break;
      case 'wind': for (let j = 0; j < 3; j++) ring(x, y, 3 + j * 3 + q * 4, p[1 + j], .6, sg(q, .2, 1), f * .3 + j * 2, f * .3 + j * 2 + 2.2); break;
    }
  }
  function hexr(x, y, r, c, f) { let a = null; for (let j = 0; j <= 6; j++) { const an = j * PI / 3 + PI / 6, b = [x + M.cos(an) * r, y + M.sin(an) * r * .85]; if (a) ln(a[0], a[1], b[0], b[1], c, 1, f); a = b; } }
  function glit(x, y, rx, n, k0) { const p = G.pal, f = G.f; for (let j = 0; j < n; j++) { if (R(j + k0, f) < .25) continue; const w = 2 + ((R(j, f + 9) * 6) | 0), xx = x + (R(j + k0, f + 1) - .5) * rx * 2, yy = y + (R(j + k0, f + 2) - .5) * rx * 2; px(xx - 1, yy, p[1], w, 1 + (j & 1)); px(xx + 1, yy, p[2], w, 1 + (j & 1)); if (j % 3 === 0) px(xx, yy, p[0], w - 1, 1); } }
  function whiff(x, y, tt) { if (tt <= 0 || tt >= 1) return; const p = G.pal; for (let j = 0; j < 3; j++) ln(x - G.dir * (2 + tt * 8), y - 3 + j * 3, x - G.dir * (6 + tt * 12), y - 3 + j * 3, p[3], 1, tt); smoke(x, y + 3, tt, 2, .5, 7); }
  // the anticipation glow at the caster's hand
  function chg(t, t1, sc) {
    if (G.fast || t > t1) return; const k = sg(t, 0, t1), a = G.A, p = G.pal; sc = sc || 1;
    for (let j = 0; j < 9; j++) { const ph = (k * 1.6 + R(j, 41)) % 1, an = R(j, 42) * TAU + k * 2, r = (2 + 9 * (1 - ph)) * sc; pd(G.sty, a[0] + M.cos(an) * r, a[1] + M.sin(an) * r * .8, 1 - ph, j + 300); }
    const r = rd(k * 2 * sc); disc(a[0], a[1], r + 1, p[3], .55); disc(a[0], a[1], r, p[2]); if (r > 1) disc(a[0], a[1], r - 1, p[1]); if (G.f & 1 || k > .7) px(a[0], a[1], p[0]);
  }
  function muzzle(t, t0, sc, pal) { const q = sg(t, t0, t0 + .12); if (q <= 0 || q >= 1) return; const a = G.A, d = G.dir, p = pal || PAL.fire, L = rd((4 - q * 3) * (sc || 1)); ln(a[0], a[1], a[0] + d * L * 1.6, a[1], p[1], 2); ln(a[0] + d * 2, a[1] - L, a[0] + d * 2, a[1] + L, p[2]); disc(a[0] + d, a[1], q < .5 ? 2 : 1, p[0]); }

  /* ---------- projectile bodies ---------- */
  function orbB(x, y, ang, u, k, r) {
    const p = G.pal, s = G.sty, f = G.f; r = r || 2; const bx = -M.cos(ang), by = -M.sin(ang);
    if (s === 'flame') for (let q = 1; q < 7; q++) { if (R(q + k * 9, f) < .22) continue; const w = q < 3 ? 2 : 1; px(x + bx * q * 1.2 - w / 2, y + by * q * 1.2 - q * .45 - ((R(q, f + 1) * 2) | 0), q < 2 ? p[1] : q < 4 ? p[2] : p[3], w, w); }
    if (s === 'ice') { ln(x - M.cos(ang) * 3, y - M.sin(ang) * 3, x + M.cos(ang) * 3, y + M.sin(ang) * 3, p[2], 2); ln(x, y, x + M.cos(ang) * 3, y + M.sin(ang) * 3, p[0]); return; }
    const rr = r + ((s === 'zap' || s === 'flame') && (f & 1) ? 1 : 0);
    disc(x, y, rr, p[3]); disc(x, y, rr - 1, p[2]); px(x - 1, y - 1, p[1], 2, 2); px(x - (rr > 2 ? 1 : 0), y - (rr > 2 ? 1 : 0), p[0]);
    if (s === 'zap' && (f % 3)) for (let j = 0; j < 2; j++) { const an = R(j, f) * TAU; ln(x + M.cos(an) * rr, y + M.sin(an) * rr, x + M.cos(an) * (rr + 3), y + M.sin(an) * (rr + 2), p[1]); }
    if (s === 'hex' && (f & 1)) { px(x - rr - 1, y, p[1], 1, 1); px(x + rr + 1, y, p[1]); }
    if (s === 'wisp') { px(x - 1, y, p[4]); px(x + 1, y, p[4]); }
    if (s === 'holy' && (f & 2)) plus(x, y, rr + 2, p[1], p[0]);
    if (s === 'arc' && (f & 1)) ring(x, y, rr + 1, p[1]);
  }
  function stick(x, y, ang, L, cs, c0) { const dx = M.cos(ang), dy = M.sin(ang); for (let j = 0; j < L; j++) px(x - dx * j, y - dy * j, j === 0 ? c0 : cs[M.min(cs.length - 1, j)]); }
  function arrowB(x, y, ang, L, magic) { const dx = M.cos(ang), dy = M.sin(ang), p = G.pal; ln(x - dx * (L - 1), y - dy * (L - 1), x - dx * 2, y - dy * 2, CK.W); ln(x - dx * (L - 2), y - dy * (L - 2), x - dx * (L - 3), y - dy * (L - 3), CK.w); px(x - dx, y - dy, CK.s); px(x, y, magic ? p[0] : CK.S); px(x - dx * L - dy, y - dy * L + dx, CK.f); px(x - dx * L + dy, y - dy * L - dx, CK.f); }

  /* ---------- effects ---------- */
  const D = {};
  const def = (id, d, m, ti, f) => { D[id] = { d, m, ti, f }; };
  const pj = (id, d, m, O, pre) => { D[id] = { d, m, ti: () => flyT(O()), f: t => { if (pre) pre(t); fly(t, O()); } }; };
  // melee on each target: fn(i, x, y, hit) at the target, or a little short of it on a miss
  function mel(t, ti, fn) { for (const i of TG()) { const h = G.hit[i], b = G.B[i], x = h ? b[0] : b[0] - G.dir * 7, y = h ? b[1] : b[1] - 2; fn(i, x, y, h); if (!h) whiff(x, y, sg(t, ti, ti + .4)); } }
  // a sweeping crescent arc: centre (cx,cy), radius r, angles a0->a1, lead and tail progress 0..1, thickness th
  function sweep(cx, cy, r, a0, a1, lead, tail, th, sy) {
    const p = G.pal, d = G.dir, n = M.ceil(r * M.abs(a1 - a0) * 1.4); sy = sy || 1; if (lead <= tail) return;
    for (let j = 0; j <= n; j++) {
      const q = j / n; if (q > lead || q < tail) continue; const a = lerp(a0, a1, q), rel = (lead - q) / M.max(.05, lead - tail);
      const w = M.max(1, rd(th * M.sin(PI * cl(q * 1.05 + .02, 0, 1)) * (1 - rel * .55)));
      for (let m = 0; m < w; m++) { const rr = r - m, x = cx + d * M.cos(a) * rr, y = cy + M.sin(a) * rr * sy; const c = rel < .1 || (m === 0 && rel < .45) ? p[0] : rel < .3 ? p[1] : rel < .65 ? p[2] : p[3]; pf(x, y, c, rel > .75 ? (rel - .75) * 3 : 0); }
    }
  }
  const MT = .44; // melee impact time

  // --- melee ---
  def('slash', 460, 'melee', MT, t => mel(t, MT, (i, x, y, h) => { const L = eo(sg(t, .24, MT)), T = sg(t, .34, .8); sweep(x - G.dir * 7, y, 11 * (G.crit ? 1.3 : 1), -1.35, 1.25, L, T, 4); if (h) boom(i, sg(t, MT, 1), { sc: .7, s: G.el === 'steel' ? 'spark' : G.sty }); }));
  def('cleave', 600, 'melee', .46, t => mel(t, .46, (i, x, y, h) => { const L = eo(sg(t, .2, .46)), T = sg(t, .32, .85); sweep(x - G.dir * 9, y - 2, 15 * (G.crit ? 1.2 : 1), -2.1, 1.35, L, T, 5); if (h) { boom(i, sg(t, .46, 1), { sc: 1, s: G.el === 'steel' ? 'spark' : G.sty }); crack(i, x, sg(t, .46, 1)); } }));
  function crack(i, x, q) { if (q <= 0 || q >= 1) return; const Y = gy(i), p = G.pal; let a = [x, Y]; for (let j = 1; j < 5; j++) { const b = [x + G.dir * j * 3 * eo(sg(q, 0, .3)), Y + ((j & 1) ? 1 : 0)]; ln(a[0], a[1], b[0], b[1], '#120c18', 1, sg(q, .5, 1)); a = b; } bst(x, Y - 1, q, 7, { s: 'rock', r: 6, gr: 18, gy: Y, sp: 2, a0: -PI / 2, up: 4, k: 70 }); smoke(x, Y - 1, q, 4, .8, 80); }
  def('thrust', 420, 'melee', .4, t => mel(t, .4, (i, x, y, h) => {
    const p = G.pal, d = G.dir, ex = eo(sg(t, .2, .4)) * (1 - sg(t, .55, .85)), tip = x - d * 14 + d * 20 * ex, fd = sg(t, .5, .9);
    if (ex > 0) { ln(x - d * 22, y, tip - d * 3, y, p[2], 1, fd); ln(tip - d * 3, y, tip, y, p[0]); px(tip - d, y - 1, p[1]); px(tip - d, y + 1, p[1]); for (let j = 0; j < 3; j++) if (t < .5) ln(tip - d * (8 + j * 3), y - 3 + j * 3, tip - d * (14 + j * 4), y - 3 + j * 3, p[3], 1, .4); }
    if (h) { const q = sg(t, .4, 1); boom(i, q, { sc: .6, s: G.el === 'steel' ? 'spark' : G.sty }); bst(x, y, q, 6, { r: 9, sp: .8, a0: d > 0 ? 0 : PI, k: 90 }); }
  }));
  def('stab', 420, 'melee', .34, t => mel(t, .34, (i, x, y, h) => {
    const p = G.pal, d = G.dir;
    for (let j = 0; j < 2; j++) { const s0 = .22 + j * .17, q = sg(t, s0, s0 + .12), r = sg(t, s0 + .12, s0 + .22), yy = y - 2 + j * 4; if (q > 0 && r < 1) { const tip = x - d * 8 + d * 9 * eo(q) - d * 4 * r; ln(tip - d * 5, yy, tip, yy, p[2], 1, r); px(tip, yy, p[0]); } if (h) boom(i, sg(t, s0 + .12, s0 + .5), { sc: .45, k: j * 33, at: [x, yy], s: G.el === 'steel' ? 'spark' : G.sty }); }
  }));
  def('smash', 560, 'melee', .42, t => mel(t, .42, (i, x, y, h) => {
    const q = sg(t, .18, .42), Y = h ? y - 3 : y; if (q > 0 && t < .6) { const hy = lerp(y - 18, Y, ei(q)); bmp(BM.ham, x - G.dir * 2, hy, 0, 0, 2, sg(t, .45, .6)); if (q < 1) for (let j = 0; j < 3; j++) ln(x - 3 + j * 3, hy - 4, x - 3 + j * 3, hy - 4 - 6 * q, G.pal[3], 1, .5); }
    if (h) { const r = sg(t, .42, 1); boom(i, r, { sc: .9, s: G.el === 'steel' ? 'spark' : G.sty }); shock(i, x, r, 1); }
  }));
  function shock(i, x, q, sc) { if (q <= 0 || q >= 1) return; const Y = gy(i), p = PAL.earth; for (let j = 0; j < 2; j++) { const qq = sg(q, j * .12, .7 + j * .12); if (qq > 0 && qq < 1) ring(x, Y, 3 + 13 * sc * eo(qq), j ? p[2] : p[1], .22, qq * .9); } bst(x, Y - 1, q, rd(8 * sc), { s: 'rock', r: 9 * sc, gr: 20, gy: Y, sp: 2.4, a0: -PI / 2, up: 5, k: 120 }); smoke(x, Y - 1, q, 5, .9 * sc, 130); }
  def('punch', 400, 'melee', .38, t => mel(t, .38, (i, x, y, h) => {
    const q = sg(t, .22, .38), p = G.pal, d = G.dir; if (q > 0 && t < .48) { const fx = x - d * (12 - 9 * eo(q)); bmp(BM.fist, fx, y, 0, d < 0, 1); for (let j = 0; j < 3; j++) ln(fx - d * (4 + j), y - 2 + j * 2, fx - d * (8 + j * 3), y - 2 + j * 2, p[3], 1, .3 + j * .2); }
    if (h) { const r = sg(t, .38, .85); if (r > 0 && r < 1) { const L = rd(6 * M.sin(PI * M.min(1, r * 1.6))); for (let j = 0; j < 8; j++) { const an = j * PI / 4 + .2, LL = j & 1 ? L * .6 : L; ln(x + M.cos(an) * 2, y + M.sin(an) * 2, x + M.cos(an) * (2 + LL), y + M.sin(an) * (2 + LL), j & 1 ? p[2] : p[1]); } if (r < .15) disc(x, y, 2, '#ffffff'); } boom(i, sg(t, .38, 1), { sc: .6, s: G.sty === 'spark' ? 'ring' : G.sty }); }
  }));
  def('palm', 600, 'melee', .42, t => mel(t, .42, (i, x, y, h) => {
    const q = sg(t, .15, .42), d = G.dir; if (q > 0 && t < .42) { bmp(BM.palm, x - d * (14 - 11 * eo(q)), y, 0, d < 0, 1); for (let j = 1; j < 4; j++) bmp(BM.palm, x - d * (14 - 11 * eo(q) + j * 3), y, 0, d < 0, 1, .3 + j * .2); }
    const r = sg(t, .42, .9); if (h && r > 0 && r < 1) { bmp(BM.palm, x, y, 0, d < 0, 2, r > .5 ? (r - .5) * 2 : 0); ring(x, y, 4 + 10 * eo(r), G.pal[1], .9, r); ring(x, y, 2 + 7 * eo(r), G.pal[2], .9, r * 1.2); }
    if (h) boom(i, sg(t, .42, 1), { sc: 1.1, s: 'ink' });
  }));
  def('claw', 460, 'melee', .4, t => mel(t, .4, (i, x, y, h) => {
    const p = G.pal, d = G.dir, dx = d * .6, dy = .8;
    for (let j = 0; j < 3; j++) { const s0 = .24 + j * .05, L = eo(sg(t, s0, s0 + .14)), T = sg(t, s0 + .12, s0 + .5); if (L <= T) continue; const cx = x + (j - 1) * 3.2 * dy * d, cy = y - (j - 1) * 3.2 * dx * d * .5; const a = [cx - dx * 8, cy - dy * 8]; for (let z = 0; z <= 16; z++) { const qq = z / 16; if (qq > L || qq < T) continue; const xx = a[0] + dx * 16 * qq, yy = a[1] + dy * 16 * qq, rel = (L - qq) / M.max(.05, L - T); px(xx, yy, rel < .2 ? p[0] : rel < .5 ? p[1] : p[2], z > 3 && z < 13 && rel < .6 ? 2 : 1, 1); } }
    if (h) { const q = sg(t, .4, 1); bst(x, y, q, 8, { s: 'drip', r: 7, gr: 18, gy: gy(i), k: 140 }); if (G.sty !== 'drip' && G.sty !== 'spark') boom(i, q, { sc: .6 }); }
  }));
  def('bite', 460, 'melee', .4, t => mel(t, .4, (i, x, y, h) => {
    const q = eo(sg(t, .12, .4)), o = sg(t, .55, .85), gap = rd(8 * (1 - q) + 1 + (h ? 0 : 3)); if (t > .1 && o < 1) { jaw(x, y - gap, -1, o + (1 - sg(t, .1, .2)) * .7); jaw(x, y + gap, 1, o + (1 - sg(t, .1, .2)) * .7); }
    if (h) { const r = sg(t, .4, 1); if (r > 0 && r < .12) ln(x - 8, y, x + 8, y, '#ffffff', 2); bst(x, y, r, 8, { s: 'drip', r: 6, gr: 16, gy: gy(i), k: 150 }); if (G.sty !== 'drip' && G.sty !== 'spark') boom(i, r, { sc: .7 }); }
  }));
  function jaw(x, y, s, f) { for (let j = -7; j <= 7; j++) { const yy = y - s * rd(j * j / 16); pf(x + j, yy - s, '#6a1830', f); pf(x + j, yy - s * 2, '#2a0812', f); if ((j + 9) % 3 === 0) { pf(x + j - 1, yy, '#d8d0c0', f); pf(x + j, yy, '#ffffff', f); pf(x + j + 1, yy, '#d8d0c0', f); pf(x + j, yy + s, '#ffffff', f); } else pf(x + j, yy, '#8a2a40', f); } }
  def('sting', 400, 'melee', .36, t => mel(t, .36, (i, x, y, h) => {
    const p = G.pal, d = G.dir, ex = eo(sg(t, .2, .36)) * (1 - sg(t, .5, .75)), tip = x - d * 12 + d * 12 * ex; if (ex > 0) { ln(tip - d * 6, y - 3, tip - d * 2, y - 1, CK.b); ln(tip - d * 2, y - 1, tip, y, p[1]); px(tip, y, p[0]); }
    if (h) { boom(i, sg(t, .36, 1), { sc: .6, s: G.sty === 'spark' ? 'gas' : G.sty }); bst(x, y, sg(t, .4, 1), 5, { s: 'drip', r: 4, gr: 14, gy: gy(i), k: 160 }); }
  }));
  def('lash', 520, 'melee', .42, t => { const p = G.pal; for (const i of TG()) { const h = G.hit[i], b = G.B[i], E = h ? b : [b[0] - G.dir * 6, b[1] - 6], A = G.A, rc = eo(sg(t, .12, .42)) * (1 - sg(t, .55, .9)); if (rc > 0) { let a = A; for (let j = 1; j <= 14; j++) { const s = j / 14 * rc, w = M.sin(s * 9 - t * 26) * 4.5 * s * (1 - s * .5), q = pp(A, E, s, 3); const bpt = [q[0], q[1] + w]; ln(a[0], a[1] + 1, bpt[0], bpt[1] + 1, p[4]); ln(a[0], a[1], bpt[0], bpt[1], j > 11 ? p[1] : p[2], j < 6 ? 2 : 1); if (j & 1) px(bpt[0], bpt[1] - 1, p[1]); a = bpt; } if (t > .36 && t < .5) { plus(a[0], a[1], 3, p[1], '#ffffff'); ring(a[0], a[1], 2 + (t - .36) * 40, p[0], 1, sg(t, .4, .5)); } } if (h) boom(i, sg(t, .42, 1), { sc: .7 }); else whiff(E[0], E[1], sg(t, .42, .8)); } });
  def('scythe', 560, 'melee', .44, t => mel(t, .44, (i, x, y, h) => { const L = eo(sg(t, .2, .44)), T = sg(t, .3, .8); for (let g = 2; g >= 0; g--) { const lag = g * .07; sweep(x - G.dir * 4, y + 1, 13 - g, -2.5, .9, L - lag, T, 2, .7); } if (h) boom(i, sg(t, .44, 1), { sc: .9 }); }));
  def('horn', 560, 'melee', .44, t => { const A = G.A; for (const i of TG()) { const h = G.hit[i], b = G.B[i], Y = gy(i), q = sg(t, 0, .44); for (let j = 0; j < 7; j++) { const s = j / 7; if (s > q) continue; smoke(lerp(A[0], b[0], s), M.min(G.H - 2, A[1] + 9), sg(t, s * .44, s * .44 + .5), 2, .6, j * 9); } if (q < 1) for (let j = 0; j < 3; j++) ln(lerp(A[0], b[0], q) - G.dir * (4 + j * 2), b[1] - 3 + j * 3, lerp(A[0], b[0], q) - G.dir * (10 + j * 4), b[1] - 3 + j * 3, G.pal[2], 1, .4); if (h) { const r = sg(t, .44, 1); boom(i, r, { sc: 1, s: 'spark' }); for (let j = 0; j < 3; j++) { const an = r * 9 + j * 2.1; if (r > .2 && r < .9) bmp(['.1.', '101', '.1.'], b[0] + M.cos(an) * 5, b[1] - 10 + M.sin(an) * 1.5, 0, 0); } shock(i, b[0], r, .6); } else whiff(b[0] - G.dir * 6, b[1], sg(t, .44, .8)); } });
  def('slam', 620, 'melee', .4, t => mel(t, .4, (i, x, y, h) => { const p = G.pal, q = sg(t, .15, .4); if (q > 0 && q < 1) for (let j = 0; j < 4; j++) ln(x - 6 + j * 4, y - 16 + q * 8, x - 6 + j * 4, y - 10 + q * 8, p[2], 1, .5); if (h) { const r = sg(t, .4, 1); boom(i, r, { sc: 1.1 }); shock(i, x, r, 1.4); } }));
  def('drain', 760, 'cast', .3, t => {
    const p = G.pal, A = G.O;
    for (const i of TG()) {
      const h = G.hit[i], b = G.B[i]; if (h) { boom(i, sg(t, .3, .7), { sc: .6 }); const tq = sg(t, .3, .9); if (tq > 0 && tq < 1) { let a = b; for (let z = 1; z <= 12; z++) { const P = pp(b, A, z / 12, 6), c = [P[0], P[1] + M.sin(z * 1.3 + t * 30) * 1.5]; ln(a[0], a[1], c[0], c[1], p[3], 1, .4 + tq * .5); a = c; } } for (let j = 0; j < 20; j++) { const s0 = .3 + R(j, 80) * .35, q = sg(t, s0, s0 + .3); if (q <= 0 || q >= 1) continue; const P = pp(b, A, eo(q), 5 + R(j, 81) * 6, (R(j, 82) - .5) * 14); pd(G.sty === 'spark' ? 'drip' : G.sty, P[0], P[1] + 1, q * .5, j + 200); px(P[0], P[1], q < .5 ? p[1] : p[0], q < .6 ? 2 : 1, q < .6 ? 2 : 1); } }
      else chg(t, .4);
    }
    const g = sg(t, .62, 1); if (g > 0 && g < 1 && G.hit[0]) { ring(A[0], A[1], 3 + g * 6, p[1], 1, g); disc(A[0], A[1], rd(2 * (1 - g)), p[0]); }
  });
  def('touch', 560, 'melee', .4, t => mel(t, .4, (i, x, y, h) => { const q = eo(sg(t, .1, .4)), r = sg(t, .4, 1); if (q > 0 && r < .45) { const hx = x - G.dir * (3 + 10 * (1 - q)), f = cl((1 - q) * .6 + r * 2.2, 0, .95); for (let j = 0; j < 5; j++) { const a = j * 1.25 + t * 14; pd(G.sty, hx + M.cos(a) * 9, y - 2 + M.sin(a) * 7, .3 + (j & 1) * .3, j + 990); } olb(BM.hand, hx, y - 2, G.dir < 0, f, 2); } if (h) boom(i, r, { sc: .9 }); }));
  function olb(b, x, y, fl, f, sc) { const s = G.pal; G.pal = [s[4], s[4], s[4], s[4], s[4]]; for (let j = 0; j < 4; j++) bmp(b, x + [1, -1, 0, 0][j], y + [0, 0, 1, -1][j], 0, fl, sc, f); G.pal = s; bmp(b, x, y, 0, fl, sc, f); }
  def('smite', 640, 'melee', .4, t => mel(t, .4, (i, x, y, h) => { const q = ei(sg(t, .1, .4)), p = G.pal; if (q > 0 && q < 1) { const cy = lerp(-6, y - 4, q); bmp(BM.cross, x, cy, 0, 0, 2); for (let j = 0; j < 3; j++) ln(x - 2 + j * 2, cy - 8, x - 2 + j * 2, cy - 14 - q * 6, p[2], 1, .5); } if (h) { const r = sg(t, .4, 1); boom(i, r, { sc: 1.6, s: 'holy' }); if (r > 0 && r < .5) for (let j = 0; j < 8; j++) { const an = j * PI / 4, L = 4 + 10 * eo(r * 2); ln(x + M.cos(an) * L * .5, y + M.sin(an) * L * .5, x + M.cos(an) * L, y + M.sin(an) * L, p[j & 1 ? 2 : 1], 1, r * 1.6); } } }));

  // --- shooting ---
  pj('arrow', 620, 'shoot', () => ({ s: .08, e: .5, arc: 5, af: .5, tr: (pos, uu, k) => { if (G.el !== 'steel') trl(pos, uu, k, 5, .04); }, body: (x, y, a) => arrowB(x, y, a, 6, G.el !== 'steel'), imp: (i, tt, k, E) => { if (tt < .6) arrowB(E[0] - G.dir * 2, E[1], G.dir > 0 ? .25 : PI - .25, 5); boom(i, tt, { sc: .6, s: G.el === 'steel' ? 'spark' : G.sty, k }); }, ms: (i, tt, k, E) => { if (tt < .7) arrowB(E[0] + G.dir * 10 * tt, E[1] + 8 * tt * tt, G.dir > 0 ? .3 + tt : PI - .3 - tt, 6); } }));
  pj('bolt', 460, 'shoot', () => ({ s: .06, e: .32, arc: 1, af: .55, tr: (pos, uu) => { for (let j = 1; j < 4; j++) { const p = pos(cl(uu - j * .08, 0, 1)); pf(p[0], p[1] - 2, G.pal[3], .5); pf(p[0], p[1] + 2, G.pal[3], .5); } }, body: (x, y, a) => { const dx = M.cos(a), dy = M.sin(a); ln(x - dx * 4, y - dy * 4, x - dx, y - dy, CK.w, 1); px(x - dx, y - dy, CK.s, 2, 1); px(x, y, '#ffffff'); px(x - dx * 4, y - dy * 4 - 1, CK.r); }, imp: (i, tt, k, E) => { if (tt < .6) stick(E[0] - G.dir * 2, E[1], G.dir > 0 ? 0 : PI, 4, [CK.s, CK.w, CK.w, CK.r], CK.s); boom(i, tt, { sc: .7, s: G.el === 'steel' ? 'spark' : G.sty, k }); } }));
  const BULC = ['#ffffff', '#fff3b0', '#ffd23f'];
  pj('bullet', 380, 'shoot', () => ({ s: .1, e: .24, af: .5, tr: (pos, uu) => { if (uu < 1.3) line2(pos, uu, 6, .05, G.el === 'steel' || G.el === 'gold' ? BULC : [G.pal[0], G.pal[1], G.pal[2]], .5); }, body: (x, y) => px(x, y, '#ffffff', 2, 1), imp: (i, tt, k) => boom(i, tt, { sc: .7, s: G.sty === 'zap' || G.sty === 'hex' ? G.sty : 'spark', k }), ms: (i, tt, k, E) => { if (tt < .25) plus(E[0] - G.dir * 10, E[1] + 6, 1, '#ffd23f', '#ffffff'); } }), t => { muzzle(t, .06, 1); casing(t, .08); smoke(G.A[0] + G.dir * 2, G.A[1], sg(t, .14, 1), 3, .5, 400); });
  function casing(t, t0) { const q = sg(t, t0, t0 + .6); if (q > 0 && q < 1) { const a = G.A; px(a[0] - G.dir * (2 + q * 7), a[1] - 2 - 8 * q + 18 * q * q, '#ffd23f'); } }
  pj('shotgun', 460, 'shoot', () => ({ s: .1, e: .26, n: 6, af: .45, tr: (pos, uu) => { if (uu < 1.2) line2(pos, uu, 3, .07, BULC, .5); }, body: (x, y) => px(x, y, '#ffffff'), imp: (i, tt, k) => { if (k < 2) boom(i, tt, { sc: .7, s: 'spark', k }); else bst(G.B[i][0] + (R(k, 7) - .5) * 6, G.B[i][1] + (R(k, 8) - .5) * 7, tt, 3, { s: 'spark', r: 4, k: k * 9 }); } }), t => { muzzle(t, .06, 1.5); casing(t, .3); smoke(G.A[0] + G.dir * 3, G.A[1], sg(t, .14, 1), 5, .7, 410); });
  def('laser', 520, 'shoot', .2, t => { const p = G.pal, A = G.A, q = sg(t, .18, .62), f = G.f; chg(t, .18, .6); for (const i of TG()) { const h = G.hit[i], E = h ? G.B[i] : [G.B[i][0] + G.dir * 40, G.B[i][1] - 7]; if (q > 0 && q < 1) { const fl = q > .8 ? (q - .8) * 4 : 0; ln(A[0], A[1] - 2, E[0], E[1] - 2, p[3], 1, .5 + fl * .5); ln(A[0], A[1] + 2, E[0], E[1] + 2, p[3], 1, .5 + fl * .5); ln(A[0], A[1] - 1, E[0], E[1] - 1, p[f & 1 ? 1 : 2], 1, fl); ln(A[0], A[1] + 1, E[0], E[1] + 1, p[f & 1 ? 2 : 1], 1, fl); ln(A[0], A[1], E[0], E[1], q < .85 ? p[0] : p[1], 1, fl); disc(A[0], A[1], 1 + (f & 1), p[1]); if (h) { disc(E[0], E[1], 1 + (f % 3 ? 1 : 2), p[1]); px(E[0], E[1], p[0]); } } if (h) bst(E[0], E[1], sg(t, .2, .9), 9, { s: G.sty === 'hex' ? 'spark' : G.sty, r: 7, gr: 8, k: i * 40, sp: 2, a0: G.dir > 0 ? PI : 0 }); } });
  pj('plasma', 620, 'shoot', () => ({ s: .2, e: .55, arc: 2, af: .45, tr: (pos, uu, k) => trl(pos, uu, k, 6, .03, 'gas'), body: (x, y, a, u) => { const r = 2 + (G.f % 3 === 0 ? 1 : 0); disc(x, y, r + 1, G.pal[3], .5); disc(x, y, r, G.pal[2]); disc(x, y, r - 1, G.pal[1]); px(x, y, G.pal[0]); }, imp: (i, tt, k) => { boom(i, tt, { sc: 1.1, k }); bst(G.B[i][0], G.B[i][1], tt, 6, { s: 'drip', r: 6, gr: 16, gy: gy(i), k: 170 }); } }), t => chg(t, .2, .8));
  const shell = (x, y) => { disc(x, y, 2, CK.B); disc(x, y, 1, CK.b); px(x - 1, y - 1, '#e8e4f0'); };
  pj('cannon', 820, 'shoot', () => ({ s: .1, e: .52, arc: 13, af: .48, body: shell, tr: (pos, uu, k) => { for (let j = 1; j < 5; j++) { const v = uu - j * .05; if (v < 0 || v > 1) continue; const p = pos(v); pf(p[0], p[1], SMK[1], j * .2); } }, imp: (i, tt) => explode(i, tt, 1.3) }), t => { muzzle(t, .06, 1.6); smoke(G.A[0] + G.dir * 3, G.A[1] - 1, sg(t, .1, .9), 6, .9, 420); });
  function explode(i, tt, sc, at) { const b = at || G.B[i], Y = M.min(gy(i), b[1] + 9); const save = G.pal, ss = G.sty; if (G.sty !== 'zap' && G.sty !== 'gas' && G.sty !== 'holy' && G.sty !== 'ice') { G.pal = PAL.fire; G.sty = 'flame'; kab(b[0], b[1], tt, sc, Y, i * 40); } else boom(i, tt, { sc: sc * 1.3, at: b, smk: 1 }); bst(b[0], b[1], tt, 6, { s: 'rock', r: 9 * sc, gr: 20, gy: Y, sp: 2.6, a0: -PI / 2, up: 6, k: 520 }); G.pal = save; G.sty = ss; }
  // kaboom: white flash, a lumpy fireball that cools from the outside in and rolls up into smoke, embers, ground ring
  function kab(x, y, tt, sc, Y, k0) {
    if (tt <= 0 || tt >= 1) return; const p = G.pal; sc *= G.crit ? 1.2 : 1; k0 = k0 || 0;
    if (tt < .07) { disc(x, y, rd(5 * sc), '#ffffff'); ring(x, y, rd(7 * sc), p[0], .8); return; }
    const g = sg(tt, .03, .4); if (g < 1) ring(x, Y, 4 + 13 * sc * eo(g), p[2], .22, g);
    const q = sg(tt, .05, .75);
    if (q < 1) for (let j = 0; j < 7; j++) {
      const an = R(j + k0, 11) * TAU, d = j ? (2 + R(j + k0, 12) * 3.5) * sc * eo(M.min(1, q * 2.5)) : 0, r0 = (j ? 2.5 + R(j + k0, 13) * 2 : 4.5) * sc, r = M.max(1, rd(r0 * (.55 + .7 * eo(M.min(1, q * 3))) * (1 - q * .35)));
      const cx = x + M.cos(an) * d, cy = y + M.sin(an) * d * .75 - q * q * 9 * sc, fd = q > .62 ? (q - .62) * 2.4 : 0, h = q + R(j + k0, 14) * .12;
      if (!fd) disc(cx, cy + 1, r, h < .5 ? p[4] : SMK[3]); disc(cx, cy, r, h < .36 ? p[2] : h < .56 ? p[3] : SMK[2], fd);
      if (h < .5 && r > 1) disc(cx - .5, cy - .5, r - 1, h < .26 ? p[1] : p[2], fd); if (h < .32 && r > 2) disc(cx - 1, cy - 1, r - 2, h < .14 ? p[0] : p[1]);
    }
    bst(x, y, tt, rd(12 * sc), { s: 'flame', r: 13 * sc, gr: 14, gy: Y, up: 2, k: k0 + 900 });
    smoke(x, y - 4 * sc, sg(tt, .35, 1), 7, sc, k0 + 940);
  }
  pj('missile', 860, 'shoot', () => ({ s: .1, e: .56, arc: 6, cv: () => 3, af: .44, body: (x, y, a, u, k) => { const dx = M.cos(a), dy = M.sin(a); ln(x - dx * 4, y - dy * 4, x - dx, y - dy, CK.s); px(x, y, CK.r); px(x - dx * 4 - dy, y - dy * 4 + dx, CK.d); px(x - dx * 4 + dy, y - dy * 4 - dx, CK.d); if (G.f & 1) px(x - dx * 6, y - dy * 6, '#ffd23f', 2, 1); px(x - dx * 5, y - dy * 5, '#ff8a1f'); }, tr: (pos, uu, k) => { for (let j = 2; j < 22; j++) { const v = uu - j * .03; if (v < 0) break; if (v > 1) continue; const p = pos(v), a = j / 22 + M.max(0, uu - 1) * 1.6; if (a < 1) { const r = rd(.6 + a * 2.6), c = M.min(2, (a * 3) | 0), fd = a > .55 ? (a - .55) * 2.2 : 0; disc(p[0] + M.sin(j) * a, p[1] - a * 4 + 1, r, SMK[c + 1], fd); disc(p[0] + M.sin(j) * a, p[1] - a * 4, r, SMK[c], fd); } } }, imp: (i, tt) => explode(i, tt, 1.2) }));
  pj('needle', 440, 'shoot', () => ({ s: .08, e: .3, n: 3, st: .08, af: .4, body: (x, y, a) => { const dx = M.cos(a), dy = M.sin(a); ln(x - dx * 3, y - dy * 3, x, y, CK.s); px(x, y, '#ffffff'); }, imp: (i, tt, k) => { bst(G.B[i][0], G.B[i][1], tt, 4, { s: G.el === 'steel' ? 'spark' : G.sty, r: 4, k: k * 20 }); if (G.sty === 'gas' || G.sty === 'drip') boom(i, sg(tt, 0, 1), { sc: .4, k }); } }));
  def('spark', 460, 'shoot', .22, t => { chg(t, .12, .5); for (const i of TG()) { const h = G.hit[i], E = h ? G.B[i] : mp(i, 0), q = sg(t, .12, .55); if (q > 0 && q < 1 && (G.f % 4) !== 3) { jag(G.A, E, 7, 6, q > .7 ? (q - .7) * 3 : 0, i * 5); if (G.f & 1) jag(G.A, E, 5, 8, .6, i * 5 + 40); } if (h) boom(i, sg(t, .22, 1), { sc: .8, s: G.sty === 'spark' ? 'zap' : G.sty }); } });
  // a jagged electric line from a to b: n segments, amp jitter; re-rolled every other frame
  function jag(a, b, n, amp, fd, k0) { const p = G.pal, f = G.f >> 1, k = k0 || 0; let c = a; for (let j = 1; j <= n; j++) { const s = j / n, e = j === n ? b : [lerp(a[0], b[0], s) + (R(j + k, f + 31) - .5) * amp, lerp(a[1], b[1], s) + (R(j + k, f + 37) - .5) * amp * 2]; ln(c[0], c[1] - 1, e[0], e[1] - 1, p[3], 1, .5); ln(c[0], c[1], e[0], e[1], p[0], 1, fd > .5 ? fd - .5 : 0); ln(c[0], c[1] + 1, e[0], e[1] + 1, p[2], 1, .3); if (j === 2 && R(k, f) < .5) ln(e[0], e[1], e[0] + (R(k, f + 5) - .3) * 8, e[1] + 6 * (R(k, f + 6) - .5), p[1]); c = e; } }
  pj('quills', 460, 'shoot', () => ({ s: .08, e: .36, n: 5, st: .02, cv: k => (k - 2) * 3, af: .4, body: (x, y, a) => { const dx = M.cos(a), dy = M.sin(a), B = PAL.bone; ln(x - dx * 5, y - dy * 5, x - dx, y - dy, B[3]); ln(x - dx * 3, y - dy * 3, x - dx, y - dy, B[1]); px(x, y, '#ffffff'); }, imp: (i, tt, k) => bst(G.B[i][0], G.B[i][1], tt, 3, { s: G.el === 'steel' ? 'spark' : G.sty, r: 5, k: k * 11 }) }));

  // --- throwing: the item shows raised for a beat, then spins through the air ---
  const raise = (t, s, b, k) => { if (t < s && !G.fast) { const q = sg(t, 0, s); sp(b, G.A[0] - G.dir * (1 + 3 * q), G.A[1] - 4 - 2 * q, k || 0, G.dir < 0); } };
  const spinB = (b, rate) => (x, y, a, u, k) => sp(b, x, y, (((u * rate) | 0) + k) & 7, G.dir < 0);
  pj('dagger', 560, 'throw', () => ({ s: .15, e: .48, arc: 5, af: .5, body: spinB(BM.dagger, 16), tr: (pos, uu) => { for (let j = 1; j < 3; j++) { const p = pos(cl(uu - j * .05, 0, 1)); pf(p[0], p[1], G.pal[3], .4 + j * .2); } }, imp: (i, tt, k) => boom(i, tt, { sc: .6, s: G.el === 'steel' ? 'spark' : G.sty, k }), ms: (i, tt, k, E) => { if (tt < .8) sp(BM.dagger, E[0] + G.dir * tt * 8, E[1] + 16 * tt * tt, ((tt * 10) | 0) & 7, G.dir < 0); } }), t => raise(t, .15, BM.dagger));
  pj('axe', 620, 'throw', () => ({ s: .16, e: .5, arc: 8, af: .5, body: spinB(BM.axe, 12), imp: (i, tt, k) => { boom(i, tt, { sc: .9, s: G.el === 'steel' ? 'spark' : G.sty, k }); }, ms: (i, tt, k, E) => { if (tt < .8) sp(BM.axe, E[0] + G.dir * tt * 8, E[1] + 16 * tt * tt, ((tt * 8) | 0) & 7, G.dir < 0); } }), t => raise(t, .16, BM.axe));
  pj('javelin', 660, 'throw', () => ({ s: .16, e: .52, arc: 9, af: .5, body: (x, y, a) => { const dx = M.cos(a), dy = M.sin(a); ln(x - dx * 9, y - dy * 9, x - dx * 2, y - dy * 2, CK.W); ln(x - dx, y - dy, x, y, G.el === 'steel' ? CK.s : G.pal[1]); px(x, y, '#ffffff'); }, imp: (i, tt, k, E) => { if (tt < .7) { const w = M.sin(tt * 40) * (1 - tt) * .3; stick(E[0] - G.dir * 2, E[1], (G.dir > 0 ? .35 : PI - .35) + w, 8, [CK.s, CK.W, CK.W, CK.W, CK.W, CK.w, CK.w, CK.w], CK.S); } boom(i, tt, { sc: .7, s: G.el === 'steel' ? 'spark' : G.sty, k }); } }), t => { if (t < .16 && !G.fast) { const a = G.A; ln(a[0] - G.dir * 6, a[1] - 3, a[0] + G.dir * 2, a[1] - 5, CK.W); } });
  pj('rock', 660, 'throw', () => ({ s: .14, e: .5, arc: 10, af: .5, body: (x, y, a, u, k) => { const s0 = G.pal; G.pal = PAL.earth; sp(BM.rock, x, y, ((u * 6) | 0) & 7); G.pal = s0; }, imp: (i, tt) => { const s0 = G.pal, st = G.sty; G.pal = PAL.earth; G.sty = 'rock'; boom(i, tt, { sc: 1 }); G.pal = s0; G.sty = st; if (s0 !== PAL.earth) boom(i, tt, { sc: .7 }); }, ms: (i, tt, k, E) => { if (tt < .5) bst(E[0], gy(i), tt, 5, { s: 'rock', r: 5, gr: 12, gy: gy(i), sp: 2, a0: -PI / 2, k: 600 }); } }), t => { const s0 = G.pal; G.pal = PAL.earth; raise(t, .14, BM.rock); G.pal = s0; });
  pj('bomb', 900, 'throw', () => ({ s: .14, e: .5, arc: 12, af: .5, body: bombB, imp: (i, tt, k, E) => { const b = [E[0] - G.dir * 4, gy(i) - 3]; if (tt < .18) bombB(b[0] + G.dir * 3 * tt / .18, b[1] - 4 * M.sin(PI * tt / .18)); else explode(i, sg(tt, .18, 1), 1.3, [E[0], E[1] + 2]); }, ms: (i, tt, k, E) => { if (tt < .3) bombB(E[0], E[1] + tt * 20); else explode(i, sg(tt, .3, 1), 1, [E[0] + G.dir * 4, gy(i) - 4]); } }), t => raise(t, .14, [BM.bomb, BM.bomb]));
  function bombB(x, y) { const s0 = G.pal; bmp(BM.bomb, x, y, 0); if (G.f & 1) { px(x, y - 3, '#ffffff'); px(x + 1, y - 4, '#ffd23f'); } else px(x - 1, y - 4, '#ff8a1f'); }
  // pass the impact time for the bomb: arrival + bounce
  D.bomb.ti = () => flyT({ s: .14, e: .5 }).map(v => v == null ? v : v + .09);
  pj('flask', 800, 'throw', () => ({ s: .14, e: .48, arc: 10, af: .52, body: spinB(BM.flask, 10), imp: (i, tt, k, E) => { shatter(E[0], E[1], tt); boom(i, tt, { sc: 1.1, smk: G.sty === 'flame' }); if (G.sty === 'flame') burn(i, sg(tt, .1, 1)); }, ms: (i, tt, k, E) => { const Y = gy(i); if (tt < .25) sp(BM.flask, E[0], E[1] + (Y - E[1]) * tt * 4, 2, 0); else { shatter(E[0], Y - 1, sg(tt, .25, 1)); bst(E[0], Y - 1, sg(tt, .25, 1), 6, { r: 6, gr: 6, gy: Y, k: 700 }); } } }), t => raise(t, .14, BM.flask));
  function shatter(x, y, tt) { for (let j = 0; j < 7; j++) { const life = .4 + R(j, 90) * .4, a = tt / life; if (a >= 1) continue; const an = -PI * R(j, 91), v = 4 + R(j, 92) * 7; px(x + M.cos(an) * v * a, y + M.sin(an) * v * a + 14 * a * a, j & 1 ? CK.G : CK.g); } }
  function burn(i, q) { tongues(G.B[i][0], gy(i), q, PAL.fire, 6, 2.4, 1); }
  // flickering flame tongues standing on the ground at Y: n tongues dx apart, height scale hs
  function tongues(x, Y, q, p, n, dx, hs, w) { if (q <= 0 || q >= 1) return; for (let j = 0; j < n; j++) { const xx = x - (n - 1) * dx / 2 + j * dx, h = rd((3 + R(j, 93) * 6) * hs * M.sin(PI * q) * (.7 + .3 * M.sin(G.f * .9 + j))); for (let z = 0; z < h; z++) if (R(j * 13 + z, G.f) > .12) px(xx + M.sin(z * .8 + G.f + j) * .7, Y - z, z > h - 2 ? p[0] : z > h * .6 ? p[1] : z > h * .3 ? p[2] : p[3], w || 1, 1); } }
  pj('net', 700, 'throw', () => ({ s: .14, e: .48, arc: 8, af: .52, body: (x, y, a, u) => netB(x, y, .6 + u * 1.6, 0), imp: (i, tt, k, E) => netB(E[0], E[1] + 1, 2, sg(tt, .5, 1)), ms: (i, tt, k, E) => { if (tt < .5) netB(E[0], E[1] + tt * 12, 2, tt * 2); } }));
  function netB(x, y, r, f) { const n = M.max(1, rd(r)), s = 3, E = n * s; for (let j = -E; j <= E; j += s) { const sg2 = rd(M.abs(j) / E * 1.5); ln(x - E, y + j + sg2, x + E, y + j + sg2, CK.n, 1, f); ln(x + j, y - E, x + j, y + E + sg2, CK.n, 1, f); for (let k = -E; k <= E; k += s) pf(x + j, y + k + sg2, CK.W, f); } }
  pj('shuriken', 420, 'throw', () => ({ s: .1, e: .34, arc: 1, af: .45, body: spinB(BM.shuriken, 20), imp: (i, tt, k) => boom(i, tt, { sc: .5, s: G.el === 'steel' ? 'spark' : G.sty, k }) }));
  pj('junk', 600, 'throw', () => ({ s: .14, e: .5, arc: 9, af: .5, body: spinB(BM.junk, 10), imp: (i, tt, k) => { boom(i, tt, { sc: .7, s: 'spark' }); bst(G.B[i][0], G.B[i][1], tt, 5, { s: 'rock', r: 6, gr: 16, gy: gy(i), k: 650 }); } }), t => raise(t, .14, BM.junk));

  // --- spells ---
  pj('orb', 720, 'cast', () => ({ s: .26, e: .6, arc: 3, af: .4, tr: (pos, uu, k) => trl(pos, uu, k, 8, .03), body: (x, y, a, u, k) => orbB(x, y, a, u, k, 3), imp: (i, tt, k) => boom(i, tt, { sc: 1.1, k }) }), t => chg(t, .26));
  pj('missiles', 820, 'cast', () => ({ s: .22, e: .58, n: G.n > 1 ? G.n : 3, st: .06, cv: k => (k & 1 ? 1 : -1) * (6 + (k >> 1) * 5), af: .38, tr: (pos, uu, k) => trl(pos, uu, k, 6, .035), body: (x, y, a) => { const dx = M.cos(a), dy = M.sin(a); disc(x, y, 2, G.pal[3], .5); disc(x, y, 1, G.pal[1]); px(x, y, G.pal[0]); px(x - dx * 3, y - dy * 3, G.pal[2], 2, 1); }, imp: (i, tt, k) => boom(i, tt, { sc: .55, k }) }), t => chg(t, .22));
  def('ray', 680, 'cast', () => G.B.map((b, i) => G.all || i < M.max(1, G.n) ? .3 + i * .08 : null), t => {
    chg(t, .2); const p = G.pal, A = G.A, n = M.max(1, G.n), nb = G.B.length;
    for (let k = 0; k < (G.all ? nb : n); k++) { const i = k % nb, s0 = .2 + k * .08, q = sg(t, s0, s0 + .34); const h = G.hit[i], b = G.B[i], E = h ? [b[0] + (k ? (R(k, 7) - .5) * 4 : 0), b[1] + (k ? (R(k, 8) - .5) * 4 : 0)] : [b[0] + G.dir * 30, b[1] - 8 - k * 2];
      if (q > 0 && q < 1) { const head = M.min(1, q * 3), fd = sg(q, .6, 1), P = [lerp(A[0], E[0], head), lerp(A[1], E[1], head)]; ln(A[0], A[1], P[0], P[1], p[2], 1, fd); ln(A[0], A[1] - 1, P[0], P[1] - 1, p[3], 1, .55 + fd * .4); ln(A[0], A[1] + 1, P[0], P[1] + 1, p[3], 1, .55 + fd * .4); if (q < .75) { const L = M.hypot(P[0] - A[0], P[1] - A[1]); for (let j = 0; j < 6; j++) { const s = (j / 6 + G.f * .03) % 1; pd(G.sty, lerp(A[0], P[0], s), lerp(A[1], P[1], s) + M.sin(j + G.f) * 1.2, .3 + .5 * fd, j + k * 17); } if (L > 2) ln(lerp(A[0], P[0], .2), lerp(A[1], P[1], .2), P[0], P[1], p[1], 1, .5 + fd); } }
      if (h) boom(i, sg(t, s0 + .1, s0 + .7), { sc: .8, k: k * 30 }); }
  });
  def('beam', 680, 'cast', .32, t => {
    const p = G.pal, f = G.f;
    if (G.m === 'beam' || G.m === 'breath') { // a thick lance from the attacker
      const A = G.A; chg(t, .2, 1.3); for (const i of TG()) { const h = G.hit[i], E = h ? G.B[i] : [G.B[i][0] + G.dir * 40, G.B[i][1] - 6], q = sg(t, .2, .75); if (q > 0 && q < 1) { const w = M.max(1, rd(4 * M.sin(PI * M.min(1, q * 1.3)))), head = M.min(1, q * 4), P = [lerp(A[0], E[0], head), lerp(A[1], E[1], head)]; for (let j = -w; j <= w; j++) { const c = M.abs(j) < w * .35 ? p[0] : M.abs(j) < w * .7 ? p[1] : M.abs(j) < w ? p[2] : p[3]; ln(A[0], A[1] + j, P[0], P[1] + j, c, 1, M.abs(j) === w && (f & 1) ? .5 : 0); } for (let j = 0; j < 5; j++) { const s = ((j / 5) + f * .08) % 1; ring(lerp(A[0], P[0], s), lerp(A[1], P[1], s), w + 1, p[1], 1.4, .4, -.6, .6); } disc(A[0], A[1], w + 1, p[1]); } if (h) boom(i, sg(t, .32, 1), { sc: 1.2 }); } return;
    }
    for (const i of TG()) { // a column from the sky
      const b = G.B[i], h = G.hit[i], x = h ? b[0] : b[0] - G.dir * 6, Y = gy(i), q = sg(t, .14, .8); chg(t, .14);
      if (q > 0 && q < 1) {
        const w = M.max(1, rd(4 * M.sin(PI * M.min(1, q * 1.25)))), top = -2, bot = lerp(-2, Y, M.min(1, q * 5));
        if (G.sty === 'zap') { if (f % 3 !== 2) { jag([x + 3, top], [x, bot], 6, 5, 0, i * 9); if (q < .5) jag([x - 2, top], [x, bot], 5, 6, .6, i * 9 + 4); } }
        else { for (let j = -w; j <= w; j++) { const aj = M.abs(j), c = aj < w * .3 ? p[0] : aj < w * .65 ? p[1] : aj < w ? p[2] : p[3]; ln(x + j, top, x + j, bot, c, 1, aj === w ? .5 : 0); } for (let j = 0; j < 6; j++) { const yy = (j * 9 + f * 3) % (Y + 2); px(x - w + ((j * 3) % (2 * w + 1)), yy, p[0], 1, 2); } }
        ring(x, Y, w + 3, p[2], .3, .3); ring(x, Y, w + 1, p[1], .3);
        bst(x, Y - 1, q, 8, { r: 6, up: 8, sp: 2.4, a0: -PI / 2, k: 220 + i * 9 });
      }
      if (h) boom(i, sg(t, .32, 1), { sc: 1 }); else whiff(x, b[1], sg(t, .32, .8));
    }
  });
  function cone0(t, t0, t1, spread, n, sc) { // particles pouring from the mouth toward the targets
    const A = G.A, C = cent(), ang = M.atan2(C[1] - A[1], C[0] - A[0]), L = M.max(...G.B.map(b => M.hypot(b[0] - A[0], b[1] - A[1]))) + 10, p = G.pal;
    if (G.fast) n = n >> 1;
    const z0 = L * sg(t, t1 - .05, t1 + .2), z1 = L * M.min(1, sg(t, t0, t0 + .16)), tn = M.tan(spread) * .3; // a solid tongue down the middle
    if (G.sty !== 'zap' && z1 > z0) for (let z = z0; z <= z1; z += 3) { const s = z / L, r = (1 + z * tn) * sc, wob = M.sin(z * .3 - G.f * 1.3) * s * 2, X1 = A[0] + M.cos(ang) * z - M.sin(ang) * wob, Y1 = A[1] + M.sin(ang) * z + M.cos(ang) * wob, ed = z > z1 - 8 || z < z0 + 6 ? .5 : 0, fl = G.sty === 'flame', kk = fl ? .6 : .85; if (fl && R(z | 0, G.f) < .22) continue; disc(X1, Y1, rd(r * kk), p[3], fl ? M.max(ed, .25) : ed); disc(X1, Y1, rd(r * kk * .65), p[2], ed); disc(X1, Y1, rd(r * .25), s < .25 ? p[0] : p[1], ed); }
    for (let j = 0; j < n; j++) { const b0 = t0 + (j / n) * (t1 - t0), life = .26 + R(j, 33) * .1, a = (t - b0) / life; if (a <= 0 || a >= 1) continue; const an = ang + (R(j, 32) - .5) * 2 * spread * M.min(1, .35 + a), d = L * M.pow(a, .85), x = A[0] + M.cos(an) * d, y = A[1] + M.sin(an) * d; if (G.sty === 'flame') { const r = rd((.6 + a * 1.9) * sc); if (R(j, G.f) < .9) disc(x, y - a * 3, r, a < .2 ? p[0] : a < .45 ? p[1] : a < .7 ? p[2] : p[3], a > .78 ? (a - .78) * 3.5 : 0); if (a > .8) smoke(x, y - 3, (a - .8) * 5, 1, .6, j); } else if (G.sty === 'gas') disc(x, y, rd((.8 + a * 2.4) * sc), a < .4 ? p[2] : p[3], cl(a - .35, 0, .9)); else { pd(G.sty, x, y, a * .8, j); if (a < .5 && j % 2) pd(G.sty, x + 1, y + 1, a, j + 900); } }
    const mq = sg(t, t0, t1); if (mq > 0 && mq < 1) disc(A[0] + G.dir, A[1], 1 + (G.f & 1), p[1]);
    return L;
  }
  const cent = () => { let x = 0, y = 0; for (const i of TG()) { x += G.B[i][0]; y += G.B[i][1]; } const n = TG().length; return [x / n, y / n]; };
  const reachT = (t0, span) => G.B.map((b, i) => G.all || i === 0 ? t0 + span * cl(M.hypot(b[0] - G.A[0], b[1] - G.A[1]) / (M.max(...G.B.map(c => M.hypot(c[0] - G.A[0], c[1] - G.A[1]))) + 10), 0, 1) : null);
  def('cone', 900, 'cast', () => reachT(.12, .28), t => { chg(t, .12, .8); cone0(t, .1, .62, .34, 90, 1); const ht = reachT(.12, .28); for (const i of TG()) if (G.hit[i]) boom(i, sg(t, ht[i], ht[i] + .5), { sc: .8, k: i * 13 }); });
  def('line', 720, 'cast', () => reachT(.18, .06), t => {
    chg(t, .16); const p = G.pal, A = G.A;
    if (G.sty !== 'zap') { cone0(t, .14, .6, .08, 50, .8); } else {
      const far = G.B.reduce((m, b) => M.abs(b[0] - A[0]) > M.abs(m[0] - A[0]) ? b : m, G.B[0]), dx = far[0] - A[0], dy = far[1] - A[1], L = M.hypot(dx, dy) || 1, E = [A[0] + dx / L * (L + 30), A[1] + dy / L * (L + 30)], q = sg(t, .16, .7);
      if (q > 0 && q < 1 && (G.f % 4) !== 3) { jag(A, E, 9, 5, q > .6 ? (q - .6) * 2.4 : 0, 0); if (q < .5) jag(A, [lerp(A[0], E[0], .6), lerp(A[1], E[1], .6) + 6], 4, 4, .5, 50); }
      if (q > 0 && q < .2) { disc(A[0], A[1], 3, p[1]); }
    }
    const ht = reachT(.18, .06); for (const i of TG()) if (G.hit[i]) boom(i, sg(t, ht[i], ht[i] + .5), { sc: 1, k: i * 13 });
  });
  def('burst', 1000, 'cast', () => G.B.map((b, i) => G.all || !i ? .48 : null), t => {
    chg(t, .2); const p = G.pal, A = G.A, C = G.all ? cent() : (G.hit[0] ? G.B[0] : mp(0, 0)), q = sg(t, .2, .46);
    if (q > 0 && q < 1) { const P = pp(A, C, q, 4); trl(v => pp(A, C, v, 4), q, 0, 6, .05); disc(P[0], P[1], 1, p[1]); px(P[0], P[1], p[0]); }
    const r = sg(t, .46, 1); if (r > 0 && r < 1) {
      const span = G.all ? M.max(...TG().map(i => M.abs(G.B[i][0] - C[0]))) : 0, R0 = cl(span + 9, 10, 22) * (G.crit ? 1.15 : 1);
      if (G.sty === 'flame') kab(C[0], C[1], r, R0 / 9, M.min(G.H - 2, C[1] + 10), 240);
      else { if (r < .05) disc(C[0], C[1], rd(R0 * .6), '#ffffff');
        else if (r < .6) { const k = sg(r, .05, .6), rr = R0 * (.55 + .45 * eo(k)); disc(C[0], C[1], rd(rr), p[3], cl(k * 2 - 1, 0, .9)); disc(C[0], C[1], rd(rr - 2), p[2], cl(k * 2 - .8, 0, 1)); disc(C[0], C[1], rd(rr * (.7 - k * .5)), p[1], cl(k * 2 - .6, 0, 1)); if (k < .35) disc(C[0], C[1], rd(rr * .35), p[0]); ring(C[0], C[1], rr + 1, p[1], .85, k); }
        bst(C[0], C[1], r, 22, { r: R0 * 1.25, gr: G.sty === 'rock' ? 10 : 0, k: 240 }); if (G.sty === 'rock' || G.sty === 'spark') smoke(C[0], C[1] - 2, sg(r, .25, 1), 10, 1.5, 260); }
      for (const i of TG()) if (G.hit[i]) boom(i, sg(r, .02, .7), { sc: .6, k: i * 17 });
    }
  });
  def('rain', 1000, 'cast', () => G.B.map((b, i) => G.all || !i ? .4 : null), t => {
    const p = G.pal, n = M.max(G.n, 3); if (!G.fast && t < .2) { disc(G.A[0], G.A[1] - 2, 1 + (G.f & 1), p[1]); }
    for (const i of TG()) for (let k = 0; k < n; k++) { const b = G.B[i], h = G.hit[i] && k === 0, s0 = .14 + k * .1 + i * .03, e0 = s0 + .26, E = h ? b : [b[0] + (R(k + i * 9, 5) - .5) * 18, gy(i) - 1], S0 = [E[0] - G.dir * 14 - 6, -6], pos = v => pp(S0, E, v, 0), uu = (t - s0) / (e0 - s0);
      if (uu > 0 && uu < 1) { trl(pos, uu, k, 8, .05); const P = pos(uu); orbB(P[0], P[1], M.atan2(E[1] - S0[1], E[0] - S0[0]), uu, k, 2); }
      else if (uu >= 1) { const tt = sg(t, e0, e0 + .45); if (G.sty === 'flame') kab(E[0], E[1], tt, h ? .9 : .6, gy(i), k * 31 + i * 7); else if (h) boom(i, tt, { sc: 1.1, smk: 1, k }); else boom(i, tt, { sc: .7, at: E, k: k * 7 }); } }
  });
  def('pillar', 820, 'cast', .32, t => {
    chg(t, .16); const p = G.pal, f = G.f;
    for (const i of TG()) { const b = G.B[i], h = G.hit[i], x = h ? b[0] : b[0] - G.dir * 7, Y = gy(i), up = eo(sg(t, .18, .36)), dn = sg(t, .6, 1), H = (Y - b[1] + 14) * up; if (t > .1 && t < .2) ring(x, Y, 4, p[2], .3);
      if (up > 0 && dn < 1) { const top = Y - H + dn * H * .3;
        if (G.sty === 'rock' || G.sty === 'ice') { for (let j = -1; j <= 1; j++) { const hh = (H - M.abs(j) * 5) * (1 - dn * .6), xx = x + j * 4; for (let z = 0; z < hh; z++) { const w = rd((1 - z / hh) * 2.2); ln(xx - w, Y - z, xx + w, Y - z, z > hh - 2 ? p[0] : (z & 3) ? p[2] : p[1]); px(xx + w, Y - z, p[3]); } } }
        else for (let z = rd(Y); z > top; z--) { const s = (Y - z) / H, w = rd(3.5 + 2 * M.sin(z * .7 + f * .9) * (G.sty === 'wind' ? 1 : .6) + 2 * (1 - s)), c = s > .85 ? p[1] : s > .5 ? p[2] : p[3]; if (R(z, f) < .1 && s > .7) continue; ln(x - w, z, x + w, z, c, 1, dn); px(x + (G.sty === 'wind' ? rd(M.sin(z * .6 + f) * w) : 0), z, p[0]); if (G.sty === 'wind' && (z + f) % 4 === 0) ln(x - w - 1, z, x + w + 1, z, p[1], 1, .5); }
        bst(x, top, sg(t, .25, .9), 6, { r: 5, up: 6, k: 280 + i * 5 }); }
      if (h) boom(i, sg(t, .32, 1), { sc: .8 }); }
  });
  def('ring', 720, 'cast', () => reachT(.14, .36), t => {
    const p = G.pal, A = G.O, C = cent(), ang = M.atan2(C[1] - A[1], C[0] - A[0]), L = M.max(...G.B.map(b => M.hypot(b[0] - A[0], b[1] - A[1]))) + 10;
    if (t < .18) disc(A[0], A[1], rd(2 + t * 18), p[1], t * 5);
    for (let j = 0; j < 3; j++) { const q = sg(t, .12 + j * .08, .62 + j * .08); if (q <= 0 || q >= 1) continue; const r = 4 + (L - 2) * eo(q), sp = G.all && TG().length > 1 ? 1.1 : .7; for (let w = 0; w < 2; w++) ring(A[0], A[1], r - w, w ? p[2 + j % 2] : p[1], .9, q * .9 + w * .2, ang - sp, ang + sp); if (j === 0) for (let k = 0; k < 6; k++) { const an = ang + (R(k, 44) - .5) * 2 * sp; pd(G.sty, A[0] + M.cos(an) * (r + 2), A[1] + M.sin(an) * (r + 2) * .9, q, k + 330); } }
    const ht = reachT(.14, .36); for (const i of TG()) if (G.hit[i]) boom(i, sg(t, ht[i], ht[i] + .45), { sc: .8, k: i * 7 });
  });
  def('cloud', 1000, 'cast', .36, t => {
    chg(t, .16); const p = G.pal, A = G.A;
    for (const i of TG()) { const b = G.B[i], h = G.hit[i], c = h ? b : [b[0] - G.dir * 6, b[1]], q = sg(t, .16, .36); if (q > 0 && q < 1) { const P = pp(A, c, q, 6); disc(P[0], P[1], 1, p[2]); px(P[0], P[1], p[1]); trl(v => pp(A, c, v, 6), q, i, 4, .06, 'gas'); }
      const r = sg(t, .34, 1); if (r > 0 && r < 1) { const n = G.fast ? 7 : 13; for (let j = 0; j < n; j++) { const d0 = R(j + i * 20, 50) * .2, a = sg(r, d0, 1); if (a <= 0) continue; const ox = (R(j + i * 20, 51) - .5) * 18, oy = (R(j + i * 20, 52) - .5) * 9 - 3, rr = rd((1.5 + R(j, 53) * 2) * (.5 + eo(M.min(1, a * 2.5)) * .6) + M.sin(G.f * .4 + j) * .4), fd = cl((a - .65) * 2.8, 0, .95); const xx = c[0] + ox * eo(M.min(1, a * 2)) + M.sin(a * 4 + j) * 1.5, yy = c[1] + oy - a * 3; disc(xx, yy + 1, rr, p[3], fd); disc(xx, yy, rr, j % 3 ? p[2] : p[3], fd); px(xx - rr + 1, yy - rr + 1, p[1], rr > 2 ? 2 : 1, 1); }
        if (r < .8) for (let j = 0; j < 4; j++) { const ph = (r * 2 + R(j, 54)) % 1; pd(G.sty === 'gas' ? 'holy' : G.sty, c[0] + (R(j, 55) - .5) * 14, c[1] + 4 - ph * 12, ph, j + 360); } }
      if (h) boom(i, sg(t, .36, .9), { sc: .5, s: 'gas' }); }
  });
  def('chain', 820, 'cast', () => G.B.map((b, i) => .2 + i * .13), t => {
    chg(t, .14); const p = G.pal; let a = G.A; const nb = G.B.length;
    for (let i = 0; i < nb; i++) { const s0 = .14 + i * .13, q = sg(t, s0, s0 + .32), b = G.hit[i] ? G.B[i] : mp(i, i); if (q > 0 && q < 1 && (G.f % 4) !== 3) { const head = M.min(1, q * 4), e = [lerp(a[0], b[0], head), lerp(a[1], b[1], head)]; const save = G.pal; G.pal = PAL[G.el === 'lightning' || G.sty !== 'zap' ? G.el : 'lightning'] || G.pal; jag(a, e, 5, 4, q > .7 ? (q - .7) * 3 : 0, i * 11); G.pal = save; }
      if (G.hit[i]) boom(i, sg(t, s0 + .06, s0 + .55), { sc: .8, s: G.sty === 'spark' ? 'zap' : G.sty, k: i * 9 }); a = b; if (!G.hit[i]) break; }
  });
  def('crescent', 720, 'cast', () => flyT({ s: .2, e: .5 }), t => {
    chg(t, .2); const p = G.pal, A = G.A, d = G.dir;
    fly(t, { s: .2, e: .5, af: .5, body: (x, y) => { for (let g = 3; g >= 0; g--) moon(x - d * g * 4, y, 7 - g * .5, g ? .25 + g * .2 : 0); for (let j = 0; j < 3; j++) { const xx = x - d * (6 + j * 5 + ((G.f + j) % 3)), yy = y + (R(j, G.f >> 1) - .5) * 10; ln(xx, yy, xx - d * 3, yy + 1, p[4]); } }, imp: (i, tt, k, E) => { if (tt < .4) { const L = rd(8 * eo(tt / .4)); ln(E[0] - L, E[1] - L, E[0] + L, E[1] + L, tt < .2 ? '#ffffff' : p[1], 1, sg(tt, .2, .4)); ln(E[0] - L, E[1] + L, E[0] + L, E[1] - L, tt < .2 ? '#ffffff' : p[1], 1, sg(tt, .2, .4)); } boom(i, tt, { sc: 1, s: 'ink' }); }, ms: (i, tt, k, E) => { if (tt < .5) moon(E[0] + d * tt * 30, E[1], 7, tt * 2); } });
  });
  function moon(x, y, r, f) { const p = G.pal, d = G.dir; for (let j = -10; j <= 10; j++) { const a = j / 10 * 1.35, th = M.max(1, rd(3 * M.cos(a))); for (let m = 0; m < th; m++) { const rr = r - m; pf(x + d * M.cos(a) * rr - d * 3, y + M.sin(a) * r * 1.15, m === 0 ? p[0] : m === 1 ? p[1] : p[2], f); } } }
  pj('shards', 720, 'cast', () => ({ s: .22, e: .5, n: G.n > 1 ? G.n : 3, st: .03, cv: k => (k - 1) * 4, af: .5, tr: (pos, uu, k) => trl(pos, uu, k, 4, .04, 'ice'), body: (x, y, a) => { const dx = M.cos(a), dy = M.sin(a); ln(x - dx * 7, y - dy * 7, x - dx, y - dy, G.pal[2], 2); ln(x - dx * 5 - dy, y - dy * 5 + dx, x - dx, y - dy, G.pal[1]); px(x, y, G.pal[0], 2, 1); px(x - dx * 7, y - dy * 7, G.pal[3], 2, 2); }, imp: (i, tt, k) => { if (k < (G.all ? G.B.length : 1)) boom(i, tt, { sc: 1.3, s: 'ice', k }); } }), t => chg(t, .22));
  pj('wisp', 820, 'cast', () => ({ s: .18, e: .58, n: 3, st: .04, cv: k => (k - 1) * 7, af: .42, tr: (pos, uu, k) => { for (let j = 1; j <= 7; j++) { const v = uu - j * .035; if (v < 0) break; if (v > 1) continue; const P = pos(v), w = M.sin(v * 14 + k * 2) * 2.5; pd('wisp', P[0], P[1] + w, j / 8, j + k * 40); } }, body: (x, y, a, u, k) => { const w = M.sin(u * 14 + k * 2) * 2.5; disc(x, y + w, 2, G.pal[3], .5); disc(x, y + w, 1, G.pal[1]); px(x, y + w, G.pal[0]); }, imp: (i, tt, k) => { if (!k || k === G.B.length) boom(i, tt, { sc: 1, s: 'wisp' }); else bst(G.B[i][0], G.B[i][1], tt, 5, { s: 'wisp', r: 6, k: k * 30 }); } }), t => chg(t, .18));
  pj('notes', 720, 'cast', () => ({ s: .1, e: .52, n: 3, st: .06, cv: k => (k - 1) * 5, af: .42, body: (x, y, a, u, k) => { const save = G.pal; bmp(BM.note[(k + ((u * 6) | 0)) & 1], x, y + M.sin(u * 12 + k) * 2.5, 0, 0); G.pal = save; }, tr: (pos, uu, k) => { const P = pos(cl(uu - .08, 0, 1)); if (uu < 1) pf(P[0], P[1], G.pal[2], .5); }, imp: (i, tt, k) => { if (!k) { boom(i, tt, { sc: .9, s: 'arc' }); for (let j = 0; j < 3; j++) { const q = sg(tt, 0, .7); if (q < 1) bmp(BM.note[j & 1], G.B[i][0] + (j - 1) * 6 * eo(q), G.B[i][1] - 6 - 8 * q, 0, 0, 1, q); } } } }), t => { if (t < .12 && !G.fast) bmp(BM.note[0], G.A[0], G.A[1] - 6 - t * 20, 0, 0); });
  def('mind', 720, 'cast', .44, t => {
    const p = G.pal, A = [G.A[0], G.A[1] - 3];
    for (const i of TG()) { const b = G.B[i], h = G.hit[i], E = h ? [b[0], b[1] - 3] : mp(i, 0), ang = M.atan2(E[1] - A[1], E[0] - A[0]);
      for (let j = 0; j < 3; j++) { const q = sg(t, .08 + j * .08, .44 + j * .08); if (q <= 0 || q >= 1) continue; const P = pp(A, E, q, 0), r = 2 + q * 4; for (let w = 0; w < 2; w++) ring(P[0] - M.cos(ang) * (r + w), P[1] - M.sin(ang) * (r + w), r + w, w ? p[3] : p[j % 2 + 1], 1, w ? .5 : 0, ang - .9, ang + .9); }
      const r = sg(t, .44, 1); if (h && r > 0 && r < 1) { for (let j = 0; j < 10; j++) { const a = j * .6 + r * 10, rr = 1 + j * .7 * (1 - r * .3); pf(E[0] + M.cos(a) * rr, E[1] - 5 + M.sin(a) * rr * .5, j < 4 ? p[0] : p[2], r); } boom(i, r, { sc: .8, s: 'arc' }); } }
  });
  def('vines', 820, 'cast', .38, t => {
    chg(t, .14); const p = G.pal;
    for (const i of TG()) { const b = G.B[i], h = G.hit[i], x = h ? b[0] : b[0] - G.dir * 7, Y = gy(i), g = eo(sg(t, .14, .4)) * (1 - sg(t, .75, 1)), tight = sg(t, .36, .5), H0 = Y - b[1] + 6;
      if (t > .08 && t < .9) ring(x, Y, 7, p[3], .3, .5);
      for (let k = 0; k < 4; k++) { const bx = x + (k - 1.5) * 4.5, hh = H0 * g * (.75 + R(k + i, 56) * .35); let a = [bx, Y]; for (let z = 1; z <= hh; z++) { const s = z / H0, ox = M.sin(z * .55 + k * 2) * 2 * (1 - tight * .6) - (bx - x) * s * (h ? .45 + tight * .4 : .2); const c = [bx + ox, Y - z]; ln(a[0], a[1], c[0], c[1], z > hh - 2 ? p[1] : p[2]); px(c[0] + 1, c[1], p[3]); if (z % 4 === 2) bmp(BM.leaf, c[0] + ((k + z) & 1 ? 2 : -2), c[1], (k + z) & 1 ? 0 : 1, (k + z) & 1, 1); if (z % 5 === 0) px(c[0] - 1, c[1], p[0]); a = c; } }
      if (h) boom(i, sg(t, .38, .9), { sc: .7 }); }
  });
  def('glitch', 760, 'cast', .38, t => {
    const p = G.pal, A = G.A;
    for (const i of TG()) { const b = G.B[i], h = G.hit[i], E = h ? b : mp(i, 0);
      for (let j = 0; j < 8; j++) { const s0 = .06 + j * .03, q = sg(t, s0, s0 + .24); if (q <= 0 || q >= 1) continue; const P = pp(A, E, q, 0); px(P[0] + (R(j, G.f) - .5) * 6, P[1] + (R(j, G.f + 1) - .5) * 6, p[1 + j % 3], 2, 2); }
      const r = sg(t, .36, .92); if (h && r > 0 && r < 1) { glit(b[0], b[1], 8 * (1 - r * .3), 14, i * 30); if ((G.f & 3) === 0) { px(b[0] - 9, b[1] - 4 + (G.f % 7), p[2], 18, 1); px(b[0] - 7, b[1] + 3 - (G.f % 5), p[1], 14, 1); } if (r < .12) { px(b[0] - 6, b[1] - 8, p[1], 3, 16); px(b[0] + 3, b[1] - 8, p[2], 3, 16); } } }
  });
  def('summon', 820, 'cast', .45, t => {
    chg(t, .16); const p = G.pal, f = G.f;
    for (const i of TG()) { const b = G.B[i], h = G.hit[i], x = h ? b[0] : b[0] - G.dir * 7, Y = gy(i), o = eo(sg(t, .14, .4)) * (1 - sg(t, .72, 1)), rx = 10 * o;
      if (o > 0) { ring(x, Y, rx, p[1], .32); ring(x, Y, rx - 2, p[2], .32, .4); for (let j = 0; j < 6; j++) { const a = j * 1.047 + t * 9; px(x + M.cos(a) * rx * .7, Y + M.sin(a) * rx * .22, p[0]); } }
      const s = sg(t, .36, .7); if (s > 0 && s < 1) { const w = rd(3 * M.sin(PI * s)); for (let j = -w; j <= w; j++) ln(x + j, Y, x + j, Y - 22 * eo(s), M.abs(j) < w * .5 ? p[0] : p[2], 1, M.abs(j) === w ? .5 : 0); bst(x, Y - 4, s, 10, { r: 8, up: 6, sp: 2.4, a0: -PI / 2, k: 380 + i * 7 }); }
      const w2 = sg(t, .3, .55); if (w2 > 0 && w2 < 1) { const yy = lerp(Y - 26, b[1] - 2, ei(w2)); ln(x, yy - 6, x, yy + 4, p[1], 2); ln(x - 2, yy - 3, x + 2, yy - 3, p[2]); px(x, yy + 4, p[0]); }
      if (h) boom(i, sg(t, .45, 1), { sc: .9 }); }
  });
  def('time', 820, 'cast', .45, t => {
    chg(t, .14); const p = G.pal;
    for (const i of TG()) { const b = G.B[i], h = G.hit[i], x = h ? b[0] : b[0] - G.dir * 7, y = b[1], o = eo(sg(t, .14, .35)), fd = sg(t, .7, 1); if (o <= 0 || fd >= 1) continue; const r = 3 + 6 * o;
      ring(x, y, r, p[2], 1, fd); ring(x, y, r + 1, p[3], 1, .5 + fd * .5); for (let j = 0; j < 12; j++) { const a = j * PI / 6; pf(x + M.cos(a) * (r - 1), y + M.sin(a) * (r - 1), j % 3 ? p[1] : p[0], fd); }
      const spin = t < .45 ? t * 30 : .45 * 30 + M.sin((t - .45) * 60) * .3 * (1 - fd); ln(x, y, x + M.cos(spin) * (r - 2), y + M.sin(spin) * (r - 2), p[0], 1, fd); ln(x, y, x + M.cos(spin / 12) * (r - 4), y + M.sin(spin / 12) * (r - 4), p[1], 1, fd);
      if (h && t > .45 && t < .55) { ring(x, y, r + 3, '#ffffff'); }
      if (h) bst(x, y, sg(t, .45, 1), 8, { s: 'holy', r: 10, k: 400 }); }
  });
  def('void', 920, 'cast', .55, t => {
    chg(t, .15); const p = G.pal;
    for (const i of TG()) { const b = G.B[i], h = G.hit[i], x = h ? b[0] : b[0] - G.dir * 6, y = b[1], g = eo(sg(t, .15, .45)), sh = sg(t, .68, .78), r = rd(5 * g * (1 - sh)) * (G.crit ? 1.3 : 1);
      for (let j = 0; j < 18; j++) { const ph = (t * 1.8 + R(j, 57)) % 1; if (t < .15 || t > .72) continue; const a = R(j, 58) * TAU + ph * 4, d = 15 * (1 - ph) + r; pd(j % 3 ? 'void' : 'arc', x + M.cos(a) * d, y + M.sin(a) * d * .7, 1 - ph, j + 420); }
      if (r > 0) { disc(x, y, r + 1, p[1]); disc(x, y, r, p[4]); ring(x, y, r + 2 + (G.f & 1), p[2], .7, .5); px(x - r, y - 1, p[0]); }
      if (h) boom(i, sg(t, .76, 1), { sc: 1.2, s: 'arc' }); }
  });
  def('aura', 1000, 'cast', () => G.B.map((b, i) => G.all || !i ? .55 + i * .05 : null), t => {
    const p = G.pal, A = G.O, n = 6, nb = G.B.length;
    for (let k = 0; k < n; k++) { const ph = k / n * TAU + t * 9, r = 12 * eo(sg(t, 0, .3)), o = [A[0] + M.cos(ph) * r, A[1] + 2 + M.sin(ph) * r * .4];
      const i = k % nb, go = (G.all || i === 0) ? sg(t, .45 + i * .05, .62 + i * .05) : 0, E = G.hit[i] ? G.B[i] : mp(i, k), P = go > 0 ? pp(o, E, ei(go), 6) : o;
      if (go < 1 && t < .95) { bmp(BM.ghost, P[0], P[1], 0, G.dir < 0, 1, M.sin(ph) < -.4 && go === 0 ? .5 : 0); pd('wisp', P[0] - G.dir * 2, P[1] + 2, .4, k + G.f); } }
    if (t < .45) ring(A[0], A[1] + 4, 13 * eo(sg(t, 0, .3)), p[2], .35, .5);
    for (const i of TG()) if (G.hit[i]) boom(i, sg(t, .62 + i * .05, 1), { sc: .8 });
  });

  // --- buffs, heals and deaths: drawn at each "to" (or at the caster) ---
  function each(fn) { G.B.forEach((b, i) => fn(i, b[0], b[1])); }
  def('heal', 720, 'self', .4, t => { const p = G.pal, A = G.O; each((i, x, y) => {
    if (G.from && M.abs(A[0] - x) > 6) { const q = sg(t, 0, .35); if (q > 0 && q < 1) for (let j = 0; j < 4; j++) { const P = pp(A, [x, y], sg(q, j * .08, 1), 6, (j - 1.5) * 3); pd('holy', P[0], P[1], .2, j); } }
    const r = sg(t, .3, 1); if (r <= 0 || r >= 1) return; const Y = gy(i);
    const cw = rd(3 * M.sin(PI * M.min(1, r * 1.4))); for (let j = -cw; j <= cw; j++) ln(x + j, Y, x + j, Y - 26, M.abs(j) < cw * .4 ? p[1] : p[2], 1, .5 + M.abs(j) / (cw + 1) * .35 + r * .2);
    ring(x, Y, 7 + 3 * r, p[2], .3, r); ring(x, Y, 5 + 2 * r, p[1], .3, r * 1.3); for (let j = 0; j < 12; j++) { const ph = sg(r, R(j, 70) * .4, 1); if (ph <= 0 || ph >= 1) continue; const xx = x + (R(j, 71) - .5) * 14, yy = Y - 2 - ph * 22; if (j % 3 === 0) { plus(xx, yy, ph < .6 ? 2 : 1, p[2], p[0]); } else pd('holy', xx + M.sin(ph * 6 + j) * 1.5, yy, ph, j + 500); }
    for (let j = 0; j < 8; j++) { const a = j * .8 + r * 8, yy = Y - r * 16 + j; pf(x + M.cos(a) * 6, yy, p[1], r); }
    if (r < .2) disc(x, y, 3, p[1], r * 4); });
  });
  def('shield', 620, 'self', .25, t => { const p = G.pal; each((i, x, y) => { const q = sg(t, .05, .3), fd = sg(t, .6, 1); if (q <= 0 || fd >= 1) return; const rx = 10 * eo(q); for (let j = 0; j < 4; j++) ring(x + G.dir * 2, y, rx + j * .01, j ? p[2] : p[1], 1.25, fd + j * .2, -1.2, 1.2); for (let j = -2; j <= 2; j++) hexr(x + G.dir * (rx - 2), y + j * 5, 2, p[2], .4 + fd * .6); if (t > .25 && t < .33) ring(x + G.dir * 2, y, rx + 1, '#ffffff', 1.25, 0, -1.2, 1.2); }); });
  def('armor', 700, 'self', .3, t => { const p = G.pal; each((i, x, y) => { const Y = gy(i), q = sg(t, .05, .7), fd = sg(t, .7, 1); if (fd >= 1) return; const yy = lerp(Y, y - 12, q); ring(x, yy, 8, p[1], .3, fd); ring(x, yy + 3, 8, p[2], .3, .5 + fd * .5); for (let j = 0; j < 8; j++) { const a = j * .785 + t * 6; pf(x + M.cos(a) * 8, yy + M.sin(a) * 2.4, p[0], fd); } bst(x, y, sg(t, .3, 1), 8, { s: 'holy', r: 10, k: 520 }); }); });
  def('rage', 760, 'self', .3, t => { const p = G.pal; each((i, x, y) => { const Y = gy(i), q = sg(t, 0, 1), g = M.sin(PI * q); tongues(x, Y, q, p, 6, 2.6, 2.3, 2); for (let j = 0; j < 14; j++) { const ph = (q * 2.6 + R(j, 72)) % 1; if (q > .8 && ph > .4) continue; const sd = j & 1 ? 1 : -1, xx = x + sd * (4 + R(j, 73) * 4) * (1 - ph * .5), yy = Y - 1 - ph * 22 * (.6 + g * .5); pd('flame', xx, yy, ph, j + 540); } for (let j = 0; j < 2; j++) { const r = sg(t, .15 + j * .2, .5 + j * .2); if (r > 0 && r < 1) ring(x, y, 4 + 12 * eo(r), p[j + 1], .9, r); } if (t > .15 && t < .24) disc(x, y - 4, 4, '#ffffff', .3); if (t > .2 && t < .7 && (G.f & 2)) { plus(x + 6, y - 9, 1, p[1], p[0]); plus(x - 5, y - 11, 1, p[1], p[0]); } smoke(x, y - 8, sg(t, .4, 1), 4, .6, 560); }); });
  def('indulge', 800, 'self', .3, t => { const p = G.pal; each((i, x, y) => { const Y = gy(i); tongues(x, Y, sg(t, .1, 1), p, 5, 3, 1.4, 2); for (let j = 0; j < 26; j++) { const ph = (t * 1.5 + R(j, 74)) % 1, a = j * .9 + ph * 8, r = 10 * (1 - ph * .6); if (t > .85 && ph > .4) continue; pd(G.sty, x + M.cos(a) * r, Y - 2 - ph * 20 + M.sin(a) * r * .3, ph, j + 580); } const r = sg(t, .1, .5); if (r > 0 && r < 1) { ring(x, Y, 4 + 8 * r, p[2], .3, r); ring(x, y, 3 + 9 * eo(r), p[1], 1, r); } }); });
  def('shape', 700, 'self', .3, t => { each((i, x, y) => { const s0 = G.pal, st = G.sty; smoke(x, y + 2, sg(t, 0, .9), 12, 1.4, 600); G.pal = PAL.plant; for (let j = 0; j < 8; j++) { const q = sg(t, .1, 1); if (q <= 0 || q >= 1) continue; const a = R(j, 75) * TAU; bmp(BM.leaf, x + M.cos(a) * 12 * eo(q), y + M.sin(a) * 6 * eo(q) + 6 * q * q, (j + (G.f >> 2)) & 3, 0, 1, q * .8); } G.pal = s0; G.sty = st; if (t > .2 && t < .28) disc(x, y, 5, '#ffffff', .3); }); });
  def('surge', 600, 'self', .2, t => { const p = G.pal; each((i, x, y) => { const q = sg(t, .05, .5); if (q > 0 && q < 1) { for (let j = 0; j < 10; j++) { const a = j * .628, L = 4 + 12 * eo(q); ln(x + M.cos(a) * (2 + 8 * q), y + M.sin(a) * (2 + 8 * q) * .8, x + M.cos(a) * L, y + M.sin(a) * L * .8, j & 1 ? p[1] : p[2], 1, q); } if (q < .2) disc(x, y, 4, '#ffffff'); } for (let j = 0; j < 4; j++) { const r = sg(t, .3 + j * .08, .7 + j * .08); if (r > 0 && r < 1) ln(x - G.dir * (6 + j * 3), y - 6 + j * 4, x - G.dir * (14 + j * 3) , y - 6 + j * 4, p[3], 1, r); } }); });
  def('flurry', 620, 'self', .25, t => { const p = G.pal; each((i, x, y) => { for (let j = 0; j < 6; j++) { const q = sg(t, .06 + j * .1, .26 + j * .1); if (q <= 0 || q >= 1) continue; const ox = x + G.dir * (4 + (j & 1) * 4), oy = y - 6 + ((j * 5) % 11); olb(BM.fist, ox + G.dir * q * 5, oy, G.dir < 0, q > .6 ? (q - .6) * 2 : 0); if (q > .45) { plus(ox + G.dir * 9, oy, rd(3 * (1 - q) + 1), p[1], '#ffffff'); ring(ox + G.dir * 9, oy, 2 + q * 4, p[2], 1, q); } } }); });
  def('inspire', 760, 'self', .5, t => { const A = G.O; each((i, x, y) => { for (let j = 0; j < 3; j++) { const q = sg(t, .05 + j * .1, .5 + j * .1); if (q <= 0 || q >= 1) continue; const P = M.abs(A[0] - x) > 6 ? pp(A, [x, y - 8], q, 8, (j - 1) * 3) : [x + (j - 1) * 5, y - 4 - q * 14]; bmp(BM.note[j & 1], P[0], P[1] + M.sin(q * 10 + j) * 2, 0, 0, 1, q > .8 ? (q - .8) * 4 : 0); } bst(x, y - 6, sg(t, .5, 1), 8, { s: 'holy', r: 9, k: 620 }); }); });
  def('mark', 640, 'self', .3, t => { const p = G.pal; each((i, x, y) => { const q = eo(sg(t, .05, .35)), fd = sg(t, .7, 1); if (fd >= 1 || q <= 0) return; const r = 12 - 6 * q; ring(x, y, r, p[2], 1, fd); for (let j = 0; j < 4; j++) { const a = j * PI / 2 + q; ln(x + M.cos(a) * (r - 2), y + M.sin(a) * (r - 2), x + M.cos(a) * (r + 2), y + M.sin(a) * (r + 2), p[1], 1, fd); } if (q > .9) { px(x - 2, y - 10, p[1], 5, 1); px(x - 1, y - 11, p[0], 3, 3); px(x, y - 10, p[4]); } }); });
  def('death', 760, 'self', .1, t => { const k = G.kind || 'poof'; each((i, x, y) => {
    const Y = gy(i);
    if (k === 'robot') { const s0 = G.pal; G.pal = PAL.fire; boom(i, sg(t, 0, .5), { sc: 1, s: 'flame' }); G.pal = PAL.steel; bst(x, y, sg(t, 0, .9), 10, { s: 'rock', r: 10, gr: 22, gy: Y, sp: 2.6, a0: -PI / 2, up: 6, k: 640 }); G.pal = s0; for (let j = 0; j < 4; j++) if (R(j, G.f) < .4 && t < .7) plus(x + (R(j, G.f + 3) - .5) * 12, y + (R(j, G.f + 4) - .5) * 10, 1, '#9ff0ff', '#ffffff'); smoke(x, y - 2, sg(t, .1, 1), 8, 1.2, 660); return; }
    if (k === 'blob') { const s0 = G.pal; bst(x, y + 3, sg(t, 0, .8), 12, { s: 'drip', r: 10, gr: 14, gy: Y, sp: 2.6, a0: -PI / 2, up: 4, k: 680 }); ln(x - 8 * eo(sg(t, 0, .4)), Y, x + 8 * eo(sg(t, 0, .4)), Y, G.pal[3], 1, sg(t, .5, 1)); return; }
    smoke(x, y + 3, sg(t, 0, .9), 10, 1.3, 700); if (k === 'undead') bst(x, y, sg(t, 0, .8), 8, { s: 'rock', r: 9, gr: 18, gy: Y, k: 720 }); if (k === 'plant') bst(x, y, sg(t, 0, .9), 8, { s: 'leaf', r: 10, gr: 10, gy: Y, k: 730 });
    const w = sg(t, .2, 1); if (w > 0 && w < 1 && k !== 'undead') { const yy = y - 6 - w * 18, xx = x + M.sin(w * 8) * 2, s0 = G.pal; G.pal = k === 'robot' ? PAL.tech : PAL.cold; bmp(BM.ghost, xx, yy, 0, G.dir > 0, 1, w > .5 ? (w - .5) * 2 : 0); G.pal = s0; }
    if (t < .08) disc(x, y, 4, '#ffffff'); }); });

  /* ---------- recipes ---------- */
  const MOT = {}; // the default motion of each fx
  for (const k in D) MOT[k] = D[k].m;
  const FXA = { whip: 'lash', charge: 'horn', shell: 'cannon', rocket: 'missile', grenade: 'bomb', potion: 'flask', vial: 'flask', oil: 'flask', boulder: 'rock', meteor: 'rain', shockwave: 'ring', wave: 'crescent', roots: 'vines', trophy: 'junk', fireball: 'burst', zap: 'spark', guardians: 'aura', fang: 'bite', jab: 'thrust', kick: 'punch', ward: 'shield' };
  function dec(s) { if (!s) return null; if (typeof s === 'object') return norm(s); const a = String(s).split('|'); return norm({ fx: a[0], el: a[1], area: a[2] === 'a' ? 'all' : 'one', n: +a[3] || 1, m: a[4] || '' }); }
  function norm(r) {
    let fx = String(r.fx || 'slash'), m = r.m || '', el = r.el || 'steel';
    if (fx === 'oil') el = r.el || 'fire'; fx = FXA[fx] || fx;
    if (fx === 'bolt' && (m === 'cast' || m === 'self')) fx = 'orb';
    if (fx === 'dagger' && m === 'melee') fx = 'stab'; if (fx === 'axe' && m === 'melee') fx = 'cleave';
    if (!D[fx]) fx = m === 'shoot' ? 'bullet' : m === 'throw' ? 'junk' : m === 'cast' ? 'orb' : 'slash';
    el = PAL[el] ? el : (EAL[el] || 'force');
    return { m: m || MOT[fx], fx, el, n: M.max(1, r.n | 0 || 1), area: r.area === 'all' || r.area === 'a' ? 'all' : 'one' };
  }
  const ELK = [[/\b(fire|flame|burn|ember|ash|ashen|inferno|magma|lava|blaz|scorch|hell|immolat|pyro|napalm|incendi|cinder|molten|wrath|solar|sun ?fire|flambé)/i, 'fire'], [/(frost|\bice|icy|cold|snow|cryo|freez|chill|glaci|rime|hail|winter)/i, 'cold'], [/(lightning|storm|shock|volt|static|electr|spark|tesla|\barc\b|zap|galvan|thunderbolt|tribulation|rail)/i, 'lightning'], [/(thunder|boom|sonic|shatter|quake|shriek|scream|roar|howl|wail)/i, 'thunder'], [/(acid|corros|caustic|bile)/i, 'acid'], [/(poison|venom|toxi|plague|blight|spore|miasma|stink|sedativ)/i, 'poison'], [/(necro|death|grave|soul|wither|decay|vampir|drain|lich|ghoul|zombie|wraith|ghost|spectr|haunt|funeral|corpse|starv|yin\b)/i, 'necrotic'], [/(radiant|holy|sacred|divine|celestial|angel|saint|\bsun|dawn|smite|bless|halo)/i, 'radiant'], [/(psychic|mind|psion|dream|nightmare|mock|whisper|madness|terror|dread|compuls)/i, 'psychic'], [/(void|rift|abyss|gravity|black hole|star-?eater|starless|null)/i, 'void'], [/(glitch|code|data|virus|hack|corrupt|rewrite|overwrite|logic)/i, 'glitch'], [/plasma/i, 'plasma'], [/(\brad\b|radiat|nuclear|atomic|gamma|irradi|uranium|fallout)/i, 'rad'], [/(laser|neon|cyber|robot|drone|tech|mech|android|synth|holo|nano|turret|sentry|directive)/i, 'tech'], [/(\bqi\b|\bki\b|palm|dao\b|cultiv|sword intent|golden|lotus)/i, 'qi'], [/(jade|spirit|primal|fox)/i, 'jade'], [/(blood|crimson|gore|sanguin|leech)/i, 'blood'], [/(water|tide|wave|aqua|hydro|drown|ocean|river)/i, 'water'], [/(wind|gale|cyclone|tornado|gust)/i, 'wind'], [/(earth|stone|rock|boulder|seismic|sand|mud|golem|crystal)/i, 'earth'], [/(vine|thorn|root|plant|briar|bramble|leaf|razorleaf|tree|flower|bloom|sap\b|branch)/i, 'plant'], [/(shadow|dark|night|umbra|gloom|shade|eclipse)/i, 'shadow'], [/(\btime|tempor|chrono|clock|hour)/i, 'time'], [/(gold|greed|coin|treasure)/i, 'gold'], [/(force|arcane|eldritch|magic)/i, 'force'], [/bone|skelet/i, 'bone']];
  const elOf = (s, d) => { for (const [re, e] of ELK) if (re.test(s)) return e; return d; };
  const WK = [[/shotgun|scattergun|blunderbuss/, 'shotgun|steel'], [/plasma/, 'plasma|plasma'], [/laser|ray ?gun|blaster|beam rifle|lascannon/, 'laser|tech'], [/rocket|missile|bazooka|launcher|\brpg\b/, 'missile|fire'], [/cannon|mortar|artillery/, 'cannon|fire'], [/flare gun/, 'bullet|fire'], [/harpoon/, 'bolt|steel'], [/arc (?:pistol|rifle)|tesla|taser|stun gun/, 'spark|lightning'], [/pistol|revolver|rifle|\bgun\b|smg|carbine|musket|sniper|firearm|handgun|repeater rifle/, 'bullet|gold'], [/crossbow|repeater|ballista/, 'bolt|steel'], [/\bbow\b|longbow|shortbow/, 'arrow|steel'], [/sling/, 'rock|earth||1|shoot'], [/dart|blowgun|needle/, 'needle|steel'], [/javelin/, 'javelin|steel'], [/\bnet\b/, 'net|steel'], [/grenade|bomb|explosive|dynamite/, 'bomb|fire'], [/flask|vial|potion|holy water|alchemist/, 'flask|fire'], [/shuriken|throwing star/, 'shuriken|steel'], [/scythe|sickle/, 'scythe|steel'], [/whip|lash/, 'lash|earth'], [/greatsword|great sword|claymore|zweihander|greataxe|battleaxe|\baxe|halberd|glaive|cleaver|executioner|guandao/, 'cleave|steel'], [/maul|warhammer|hammer|mace|club|morningstar|flail|wrench|pipe|crowbar|\bbat\b|cudgel|sledge|staff|baton|tonfa/, 'smash|steel'], [/spear|pike|lance|trident|rapier|estoc|\bqiang\b/, 'thrust|steel'], [/dagger|knife|dirk|shiv|stiletto|kunai|\bsai\b|tanto|scalpel/, 'stab|steel'], [/claw|talon/, 'claw|blood'], [/fist|knuckle|gauntlet|unarmed|cestus|punch|hand wraps/, 'punch|steel'], [/katana|sword|blade|saber|sabre|scimitar|machete|cutlass|\bdao\b|\bjian\b|chainsaw/, 'slash|steel']];
  const TK = [[/oil|alchemist|molotov|incendiar|napalm|pipe bomb|firebomb/, 'flask|fire'], [/acid/, 'flask|acid'], [/holy water/, 'flask|radiant'], [/potion|elixir/, 'flask|life'], [/poison|venom/, 'flask|poison'], [/smoke/, 'bomb|smoke'], [/shock grenade|stun|emp/, 'bomb|lightning'], [/grenade|bomb|explosive|dynamite|charge/, 'bomb|fire'], [/\bnet\b|web/, 'net|steel'], [/dagger|knife|kunai/, 'dagger|steel'], [/axe|hatchet|hammer|tomahawk/, 'axe|steel'], [/javelin|spear|trident|harpoon/, 'javelin|steel'], [/rock|stone|boulder|brick|rubble|chunk/, 'rock|earth'], [/shuriken|star/, 'shuriken|steel'], [/dart|needle/, 'needle|steel||1|throw'], [/flask|vial|bottle/, 'flask|fire']];
  const CLS = [[/wizard|sorcerer/i, 'orb|fire'], [/warlock/i, 'orb|force'], [/cleric/i, 'beam|radiant'], [/druid/i, 'orb|jade'], [/bard/i, 'notes|psychic'], [/cultivator/i, 'palm|qi'], [/gorger/i, 'bite|necrotic'], [/artificer/i, 'spark|tech'], [/monk/i, 'punch|steel'], [/paladin/i, 'slash|steel'], [/ranger/i, 'arrow|steel'], [/rogue/i, 'stab|steel'], [/barbarian/i, 'cleave|steel'], [/fighter/i, 'slash|steel']];
  const MK = [[/dragon|drake|wyrm|wyvern/, 'bite|blood'], [/robot|drone|\bbot\b|turret|sentry|mech|android|synth|cyborg|automaton|droid/, 'laser|tech'], [/hound|wolf|dog|jackal|hyena|\brats?\b|\bbat\b|shark|croc|gator|snake|serpent|viper|lizard|bear|tiger|lion|\bcat\b|boar|fox|beast/, 'bite|blood'], [/spider|scorpion|wasp|\bbee\b|hornet|mantis|centipede|beetle|\bant\b|tick|mosquito|\bfly\b|moth/, 'sting|poison'], [/ghost|wraith|spirit|specter|spectre|phantom|banshee|shade|wisp|bride/, 'touch|necrotic'], [/zombie|ghoul|corpse|husk|jiangshi|mummy|walker|revenant/, 'claw|necrotic'], [/skeleton|bone/, 'slash|bone'], [/slime|ooze|blob|jelly|pudding|swarm/, 'slam|acid'], [/golem|ogre|troll|giant|brute|hulk|behemoth|juggernaut|minotaur|titan/, 'smash|earth'], [/plant|vine|treant|thorn|shroom|fungus|tree/, 'lash|plant'], [/archer|sniper|gunner|shooter|rifle|marksman/, 'bullet|gold'], [/mage|witch|shaman|cultist|priest|sorcer|warlock|wizard|necromancer|oracle|caster/, 'orb|force'], [/goblin|kobold|\bimp\b|gremlin/, 'stab|steel'], [/bird|crow|raven|hawk|vulture|owl|harpy/, 'claw|blood']];
  const pick = (L, s) => { for (const [re, r] of L) if (re.test(s)) return r; return null; };
  let spRe = null, spMap = null;
  function spellRe() { const D2 = (window.GOC_FX || {}).s || {}; if (spRe && spMap === D2) return spRe; spMap = D2; const ks = Object.keys(D2).filter(k => k.length > 3).sort((a, b) => b.length - a.length).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); spRe = ks.length ? new RegExp('\\b(' + ks.join('|') + ')\\b') : /$^/; return spRe; }
  function spell(name) { const D2 = (window.GOC_FX || {}).s || {}; const n = String(name || '').trim(); if (!n) return null; if (D2[n]) return dec(D2[n]); const lk = n.toLowerCase(); for (const k in D2) if (k.toLowerCase() === lk) return dec(D2[k]); return null; }
  function guessSpell(n) { const s = n.toLowerCase(), el = elOf(s, 'force'); const fx = /ray|beam/.test(s) ? 'ray' : /cone|breath|spray|hands/.test(s) ? 'cone' : /ball|burst|explos|nova/.test(s) ? 'burst' : /storm|rain|meteor|fall/.test(s) ? 'rain' : /wave|pulse|ring|quake/.test(s) ? 'ring' : /cloud|fog|mist/.test(s) ? 'cloud' : /chain/.test(s) ? 'chain' : /lance|pillar|column|strike/.test(s) ? 'beam' : /touch|grasp|hand/.test(s) ? 'touch' : /whip|lash/.test(s) ? 'lash' : /heal|cure|mend|restor/.test(s) ? 'heal' : /shield|ward|barrier|armor|aegis/.test(s) ? 'shield' : /missile|dart|arrow/.test(s) ? 'missiles' : /mind|psych/.test(s) ? 'mind' : 'orb'; return norm({ fx, el: fx === 'heal' ? 'life' : el, m: 'cast' }); }
  function wsel(list, rnd) { const N = list.filter(a => a[2] >= 2), Sp = list.filter(a => a[2] < 2); const L = Sp.length && (!N.length || rnd() < .2) ? Sp : N; let tot = 0; for (const a of L) tot += a[2]; let r = rnd() * tot; for (const a of L) { r -= a[2]; if (r <= 0) return a; } return L[L.length - 1]; }
  function monster(name, text, rnd) {
    const base = mbase(name), L = monAct(name);
    if (L && L.length) { const named = L.find(a => a[0] && new RegExp('\\b' + a[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(text)); const a = named || wsel(L, rnd); const r = dec(a[1]); r.act = a[0]; return r; }
    const s = base.toLowerCase(), r0 = pick(MK, s) || 'slash|steel', r = dec(r0), e = elOf(s, null);
    if (e && r.fx !== 'laser') r.el = e;
    if (/dragon|drake|wyrm/.test(s) && rnd() < .2) return norm({ fx: 'cone', el: e || 'fire', area: 'all', m: 'breath' });
    return r;
  }
  const mbase = n => String(n || '').replace(/\s+(?:\d+|[A-Z])$/, '').replace(/^the /i, '').trim();
  function monAct(name) { const D2 = (window.GOC_FX || {}).m || {}, base = mbase(name); let L = D2[base]; if (!L) { const lk = base.toLowerCase(); for (const k in D2) if (k.toLowerCase() === lk || lk.endsWith(' ' + k.toLowerCase())) { L = D2[k]; break; } } return L; }
  /* Claude Duet, 2026-12-22 (Jonathan: "an animation for every attack (skill attack, spells, melee, ranged, etc)"): a
     technique from app/fusion.js (tags, kind hit/aoe/drain/heal/ward, damage type) gets a body-fitting animation instead
     of the generic magic orb: claws claw, palms palm, kicks and jabs punch, shivs stab, lunges thrust, snares lash, shots
     fly, howls ring out, and the colour follows the damage type or the technique's tags. */
  const TECH_EL = { fire: 'fire', cold: 'cold', lightning: 'lightning', thunder: 'thunder', acid: 'acid', poison: 'poison', necrotic: 'necrotic', radiant: 'radiant', force: 'force', psychic: 'psychic' };
  const TAG_EL = [['qi', 'qi'], ['jade', 'jade'], ['frost', 'cold'], ['storm', 'lightning'], ['venom', 'poison'], ['rot', 'acid'], ['shadow', 'shadow'], ['blood', 'blood'], ['beast', 'blood'], ['light', 'light'], ['sound', 'sonic'], ['fire', 'fire'], ['tech', 'tech'], ['spirit', 'jade'], ['wild', 'plant'], ['earth', 'earth'], ['water', 'water'], ['wind', 'wind'], ['void', 'void'], ['rift', 'void'], ['time', 'time'], ['metal', 'steel']];
  const TECH_FX = [[/claw|talon|rake|tiger/, 'claw'], [/bite|fang|maw|devour|gorge/, 'bite'], [/palm/, 'palm'], [/kick|fist|punch|jab|uppercut|knuckle|elbow|knee|blow\b/, 'punch'],
    [/shiv|stab|backstab|dagger|knife/, 'stab'], [/lunge|thrust|spear|pierce|lance/, 'thrust'], [/lash|whip|snare|chain|wire|tendril/, 'lash'], [/sting|stinger/, 'sting'],
    [/cleave|axe|reap|scythe/, 'cleave'], [/swing|smash|slam|hammer|crush|quake|stomp|charge|ram|bash|trip|shove|sweep/, 'smash'], [/lightning|spark|static|tribulation|thunderbolt/, 'spark'], [/lantern|ghost|wisp|spirit flame/, 'wisp'], [/pull|magnet/, 'beam'], [/crescent|sword qi|wave of/, 'crescent'],
    [/sword|blade|edge|slash|cut/, 'slash'], [/vine|root|bind|thorn|bramble/, 'vines'], [/needle|dart/, 'needle'], [/shuriken|star/, 'shuriken'],
    [/molotov|cocktail|toss|throw|grenade|bomb|splash/, 'flask'], [/headshot|snipe|shot|bullet|round/, 'bullet'], [/arrow|volley|bow/, 'arrow'], [/beam|ray|laser/, 'ray'],
    [/howl|wail|riff|beat|song|chant|roar|scream/, 'notes'], [/whisper|rot|mind|brain/, 'mind'], [/drain|leech|siphon|hunger/, 'drain'], [/brand|smite|judg/, 'smite'], [/touch|grip|grasp/, 'touch']];
  function techRec(t, world) {
    try {
      const n = String(t.n || '').toLowerCase(), tags = (t.tags || []).join(' '), kind = t.kind || 'hit';
      let el = TECH_EL[String(t.type || '').toLowerCase()] || ''; if (!el) { const te = TAG_EL.find(x => (' ' + tags + ' ').includes(' ' + x[0] + ' ')); el = te ? te[1] : (world === 'P' ? 'qi' : 'steel'); }
      if (kind === 'heal') return norm({ fx: 'heal', el: 'life', m: 'cast' });
      if (kind === 'ward') return norm({ fx: 'shield', el, m: 'self', area: 'all' });
      const hit = TECH_FX.find(x => x[0].test(n));
      if (kind === 'aoe') {
        const fx = /notes/.test(hit ? hit[1] : '') || /sound/.test(tags) ? 'ring' : /storm/.test(tags) ? 'chain' : /venom|acid|rot|spore|smoke/.test(tags + n) ? 'cloud' : /frost|ice/.test(tags + n) ? 'shards' : /quake|stomp|earth/.test(tags + n) ? 'ring' : /rain|meteor|storm|fall/.test(n) ? 'rain' : 'burst';
        return norm({ fx, el, area: 'all', m: 'cast' });
      }
      let fx = hit ? hit[1] : /ranged/.test(tags) ? (world === 'T' ? 'bullet' : 'arrow') : /beast/.test(tags) ? 'claw' : /blade/.test(tags) ? 'slash' : /strike/.test(tags) ? 'punch' : /sound/.test(tags) ? 'notes' : /mind/.test(tags) ? 'mind' : /trick/.test(tags) ? 'lash' : 'orb';
      if (kind === 'drain' && !hit) fx = 'drain';
      return norm({ fx, el });
    } catch (e) { return null; }
  }
  function recipe(info) {
    try {
      info = info || {};
      if (info.tech) { const tr = techRec(info.tech, info.world); if (tr) return tr; } const text = String(info.text || ''), rnd = info.rng || M.random, w = String(info.weapon || '').toLowerCase(), cls = String(info.cls || '');
      // a named spell or power
      let sn = info.spell || (text.match(/\bcasts ([A-Z][\w'’ -]+?)(?= \(|:|\.|,| on | at | and |$)/) || [])[1] || (text.match(/\b(?:calls down|answers with|uses) ([A-Z][\w'’ -]+?)(?=:|\.|,| and | to |$)/) || [])[1] || '';
      let r = null; if (info.monster || info.foe) { const L = monAct(info.monster || info.foe); const a = L && L.find(a => a[0] && text.toLowerCase().includes(a[0].toLowerCase())); if (a) { r = dec(a[1]); r.act = a[0]; return r; } }
      r = sn && spell(sn); if (!r) { const m = text.match(spellRe()); if (m) r = spell(m[1]); }
      if (r) return r;
      if (/\b(throws|hurls|tosses|lobs|flings|pitches)\b/i.test(text)) { const o = text.split(/\b(?:throws|hurls|tosses|lobs|flings|pitches)\b/i)[1].toLowerCase(); return dec(pick(TK, o) || (w && pick(TK, w)) || 'junk|steel||1|throw'); }
      if (/\bbreath|breathes|exhales\b/i.test(text)) return norm({ fx: /line/i.test(text) ? 'line' : 'cone', el: elOf(text + ' ' + (info.monster || ''), 'fire'), area: 'all', m: 'breath' });
      if (sn) return guessSpell(sn);
      if (info.monster || info.foe) return monster(info.monster || info.who || '', text, rnd);
      const crit = info.crit || /critical/i.test(text);
      if (/paladin/i.test(cls) && crit) return dec('smite|radiant');
      if (/sinful/i.test(cls)) { const sin = (String(info.sub || '') + ' ' + text).toLowerCase().match(/wrath|gluttony|sloth|envy|pride|lust|greed/); const base = (w && pick(WK, w)) || 'cleave|steel'; const r2 = dec(base); r2.el = sin ? EAL[sin[0]] : 'blood'; return r2; }
      if (/cultivator/i.test(cls) && !w) return dec(crit || rnd() < .3 ? 'crescent|qi' : 'palm|qi');
      if (w && !/wizard|sorcerer|warlock|cleric|druid|bard/i.test(cls)) { const I = (window.GOC_FX || {}).i || {}, key = w.replace(/^\+\d\s*/, '').replace(/^(fine|masterwork|exquisite)\s+/i, '').replace(/\s*\(.*$/, '').trim(); let ir = I[key] || I[key.replace(/s$/, '')]; let r2 = ir ? dec(ir) : (pick(WK, key) ? dec(pick(WK, key)) : null); if (r2) { if (/^\+\d/.test(w) && r2.el === 'steel') r2.el = info.world === 'P' ? 'jade' : 'force'; return r2; } }
      const c = pick(CLS, cls); if (c) return dec(c);
      return dec(info.world === 'T' && rnd() < .3 ? 'bullet|gold' : 'slash|steel');
    } catch (e) { return norm({ fx: 'slash', el: 'steel' }); }
  }

  /* ---------- jobs ---------- */
  function mkG(rec, geo) {
    const r = typeof rec === 'string' ? dec(rec) : norm(rec || {}), el = r.el, O = geo.from || geo.to && geo.to[0] || [10, 10];
    let B = (geo.to && geo.to.length ? geo.to : [O]).map(b => [b[0], b[1]]); const dir = geo.dir || (B[0][0] >= O[0] ? 1 : -1);
    const hit = B.map((b, i) => Array.isArray(geo.hit) ? geo.hit[i] !== false : geo.hit !== false);
    const fast = (geo.speed || 1) >= 4, d = D[r.fx];
    return { r, fx: r.fx, m: r.m, el, pal: PAL[el], sty: STY[el] || 'spark', n: r.n, all: r.area === 'all', O, A: [O[0] + dir * 5, O[1] - 1], B, hit, crit: !!geo.crit, dir, W: geo.W || 120, H: geo.H || 46, fast, seed: geo.seed || 1, D: d.d, kind: geo.kind, from: !!geo.from && !!geo.to, f: 0 };
  }
  const T0 = g => g.fast ? M.min(.3, typeof D[g.fx].ti === 'number' ? D[g.fx].ti * .7 : .2) : 0; // speed 4 skips the wind-up
  function drawG(ctx, g, t) {
    X = ctx; cur = ''; G = g; S = g.seed | 0; const tt = g.fast ? T0(g) + t * (1 - T0(g)) : t; g.f = M.floor(tt * g.D / 42);
    try { D[g.fx].f(tt); } catch (e) { if (g.strict) { G = null; throw e; } /* a broken frame is skipped */ }
    G = null;
  }
  function hitsOf(g) { G = g; S = g.seed | 0; let h; try { const ti = D[g.fx].ti; h = typeof ti === 'function' ? ti() : g.B.map((b, i) => g.all || i === 0 ? ti : null); } catch (e) { h = g.B.map(() => .45); } G = null; const t0 = T0(g); return h.map(v => v == null ? null : g.fast ? cl((v - t0) / (1 - t0), 0, 1) : v); }
  function durOf(g, speed, slow) { const s = speed >= 4 ? 4 : speed >= 2 ? 2 : 1; return g.fast ? M.max(110, g.D * (1 - T0(g)) / 3) : g.D / s * M.max(1, M.min(4, +slow || 1)); } // Claude Duet, 2026-12-22: slow = 1 to 4 (longer fights, slow motion for big moments)
  function timing(rec, job) { job = job || {}; const P = job.P || 3, g = mkG(rec, scale(job, P)), ms = durOf(g, job.speed || 1, job.slow); return { ms, hits: hitsOf(g).map(v => v == null ? null : rd(v * ms)) }; }
  function scale(job, P) { const s = v => v && [v[0] / P, v[1] / P]; return { from: s(job.from || job.at), to: (job.to || (job.at ? [job.at] : [])).map(s), hit: job.hit, crit: job.crit, speed: job.speed, dir: job.dir, seed: job.seed || ((M.random() * 1e9) | 0), kind: job.kind }; }

  const RUN = typeof WeakMap === 'function' ? new WeakMap() : new Map();
  function play(canvas, job) {
    return new Promise(res => {
      let done = false; const fin = () => { if (!done) { done = true; res(); } };
      try {
        job = job || {}; const P = job.P || 3, geo = scale(job, P), sp = job.speed || 1;
        let ctx = null, st = canvas && RUN.get(canvas);
        if (!st && canvas && canvas.getContext) { ctx = canvas.getContext('2d'); if (ctx) { st = { ctx, jobs: [], raf: 0 }; RUN.set(canvas, st); } }
        if (st && !st.jobs.length) { const w = canvas.clientWidth || (canvas.getBoundingClientRect && canvas.getBoundingClientRect().width) || (st.hd ? canvas.width / 2 : canvas.width) * P, h = canvas.clientHeight || (canvas.getBoundingClientRect && canvas.getBoundingClientRect().height) || (st.hd ? canvas.height / 2 : canvas.height) * P; canvas.width = 2 * M.max(40, rd(w / P)); canvas.height = 2 * M.max(20, rd(h / P)); st.ctx.imageSmoothingEnabled = false; st.ctx.setTransform(2, 0, 0, 2, 0, 0); st.hd = 1; }
        geo.W = canvas ? canvas.width / 2 : 120; geo.H = canvas ? canvas.height / 2 : 46;
        const g = mkG(job.recipe || 'slash|steel', geo), ms = durOf(g, sp, job.slow), hits = hitsOf(g), fired = hits.map(v => v == null);
        const imp = t => { hits.forEach((v, i) => { if (!fired[i] && t >= v) { fired[i] = true; try { job.onImpact && job.onImpact(i, g.hit[i]); } catch (e) {} } }); };
        const J = { g, ms, t0: 0, imp, fin, end: () => { imp(2); fin(); } };
        const safety = setTimeout(() => { J.end(); if (st) { const k = st.jobs.indexOf(J); if (k >= 0) st.jobs.splice(k, 1); } }, ms + 600);
        J.fin = () => { clearTimeout(safety); fin(); };
        if (!st || typeof requestAnimationFrame !== 'function') { setTimeout(() => imp(2), ms * (hits.find(v => v != null) || .5)); setTimeout(J.end, ms); return; }
        st.jobs.push(J);
        if (!st.raf) { const loop = now => { st.raf = 0; try { const c = st.ctx; c.clearRect(0, 0, canvas.width, canvas.height); for (const j of st.jobs.slice()) { if (!j.t0) j.t0 = now; const t = (now - j.t0) / j.ms; if (t >= 1) { st.jobs.splice(st.jobs.indexOf(j), 1); j.imp(2); j.fin(); continue; } drawG(c, j.g, t); j.imp(t); } if (st.jobs.length) st.raf = requestAnimationFrame(loop); else c.clearRect(0, 0, canvas.width, canvas.height); } catch (e) { st.jobs.splice(0).forEach(j => { j.imp(2); j.fin(); }); } }; st.raf = requestAnimationFrame(loop); }
      } catch (e) { fin(); }
    });
  }
  const kindJob = (fx, job, el) => Object.assign({}, job, { recipe: norm({ fx, el: job.el || el, m: 'self', area: 'all' }), to: job.to || (job.at ? [job.at] : [job.from]), from: job.from || job.at || (job.to && job.to[0]) });
  function heal(canvas, job) { return play(canvas, kindJob('heal', job || {}, 'life')); }
  /* Claude Duet, 2026-12-22 (Jonathan: "different colors for buffs"): each buff its own colour, matching the badges in scene.js */
  const BUFF_EL = { shield: 'water', armor: 'steel', rage: 'blood', indulge: 'fire', shape: 'plant', surge: 'lightning', flurry: 'qi', inspire: 'psychic', aura: 'radiant', guardians: 'radiant', mark: 'necrotic' };
  // a tap on the scene hurries what is playing on that canvas: the rest of each effect plays in about a quarter second
  function hurry(canvas) { try { const st = canvas && RUN.get(canvas), now = (typeof performance !== 'undefined' ? performance.now() : Date.now()); if (!st) return; for (const j of st.jobs) { if (!j.t0) continue; const t = M.min(1, (now - j.t0) / j.ms), n = M.min(j.ms, 260); j.ms = n; j.t0 = now - t * n; } } catch (e) {} }
  function buff(canvas, job) { job = job || {}; let k = String(job.kind || 'aura').toLowerCase(); k = { 'mage armor': 'armor', 'wild shape': 'shape', 'action surge': 'surge', 'spirit guardians': 'aura', guardians: 'aura', inspiration: 'inspire', hex: 'mark', "hunter's mark": 'mark', sin: 'indulge', qi: 'indulge' }[k] || k; if (!D[k]) k = 'aura'; const el = job.el || (job.sin ? EAL[job.sin] : '') || BUFF_EL[k]; return play(canvas, kindJob(k, Object.assign({}, job, { el }), el)); }
  function death(canvas, job) { job = job || {}; return play(canvas, Object.assign(kindJob('death', job, job.kind === 'robot' ? 'steel' : job.kind === 'ghost' ? 'necrotic' : 'smoke'), { kind: job.kind || 'poof' })); }

  const FXL = Object.keys(D);
  window.gocVFX = {
    play, recipe, techRec, heal, buff, death, timing, hurry, FX: FXL, EL: Object.keys(PAL),
    test: { draw: (ctx, rec, t, geo) => { const g = mkG(rec, geo || {}); g.D = D[g.fx].d; g.strict = !!(geo && geo.strict); drawG(ctx, g, t); return g; }, hits: (rec, geo) => hitsOf(mkG(rec, geo || {})), mkG, dec, norm, elOf, PAL, STY, D }
  };
})();
