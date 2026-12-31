/* God of the Cataclysm: procedural pixel-art monster sprites (Claude Duet, 2026-12-15).
   Draws every foe in the books, and any name a narrator invents, as a shaded pixel-art sprite with four frames
   (two idle, one attack, one hurt). Each sprite is built from shape primitives (ellipses, tapered capsules,
   polygons, bevelled boxes) on a small pixel grid, shaded from a top-left light with hue-shifted colour ramps,
   then given a dark selective outline, eyes and glowing accents. All art is original and drawn by code.
     gocSprites.foe(name)  -> {idle:[url,url], atk, hurt, w, h, size, plan, fly, mouth:[fx,fy], hand:[fx,fy]}
                              (cached; a trailing count like " 2" is ignored; sprites face left, toward the party;
                              mouth and hand are fractions of the box where a breath or a weapon strike starts)
     gocSprites.plan(name) -> the body plan used for a name
     gocSprites.test       -> helpers for tools/sprites/sheet.js
   Looks come from app/sprlooks.js (window.GOC_LOOKS, built by tools/sprites/build_looks.py); names not in it are
   classified from keywords. Nothing is drawn until a sprite is first asked for. No libraries. */
(function () {
  'use strict';
  const W = typeof window !== 'undefined' ? window : globalThis;
  const SZ = { T: 20, S: 26, M: 32, L: 40, H: 48, G: 56 };
  const hash = s => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const PI = Math.PI, cos = Math.cos, sin = Math.sin, flo = Math.floor, abs = Math.abs, sqrt = Math.sqrt, mn = Math.min, mx = Math.max;
  const has = (L, f) => L.f.indexOf(f) >= 0;

  /* ---------- colour ---------- */
  const rgb = h => { h = String(h || '#888').replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); const n = parseInt(h, 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  function hsl(c) {
    const r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, M = mx(r, g, b), m = mn(r, g, b), l = (M + m) / 2; let h = 0, s = 0;
    if (M !== m) { const d = M - m; s = l > .5 ? d / (2 - M - m) : d / (M + m); h = M === r ? (g - b) / d + (g < b ? 6 : 0) : M === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
    return [h, s, l];
  }
  function hrgb(h, s, l) {
    h = ((h % 360) + 360) % 360; s = s < 0 ? 0 : s > 1 ? 1 : s; l = l < 0 ? 0 : l > 1 ? 1 : l;
    const c = (1 - abs(2 * l - 1)) * s, x = c * (1 - abs((h / 60) % 2 - 1)), m = l - c / 2;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
  }
  const tow = (h, t, a) => { const d = ((t - h + 540) % 360) - 180; return h + Math.sign(d) * mn(abs(d), a); };
  // deep, shadow, base, light, highlight: shadows drift toward blue-violet, lights toward warm yellow
  function ramp(hex) {
    let [h, s, l] = hsl(rgb(hex)); if (s < .08) h = 225; l = mx(l, .16);
    return [hrgb(tow(h, 250, 28), s * .8 + .16, l * .44), hrgb(tow(h, 250, 14), s * .9 + .08, l * .7), hrgb(h, s, l),
      hrgb(tow(h, 55, 10), s * .92, l + (1 - l) * .26 + .03), hrgb(tow(h, 55, 18), s * .78, l + (1 - l) * .52 + .07)];
  }
  function eramp(hex) { const [h, s, l] = hsl(rgb(hex)); return [hrgb(tow(h, 300, 12), mn(1, s + .1), l * .42), hrgb(h, mn(1, s + .05), l * .72), hrgb(h, s, l), hrgb(tow(h, 60, 14), s * .85, l + (1 - l) * .45), hrgb(tow(h, 60, 20), s * .5, l + (1 - l) * .82)]; }
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t | 0, a[1] + (b[1] - a[1]) * t | 0, a[2] + (b[2] - a[2]) * t | 0];
  const shade = (hex, dh, ds, dl) => { const [h, s, l] = hsl(rgb(hex)); const c = hrgb(h + dh, s + ds, l + dl); return '#' + c.map(v => (v | 256).toString(16).slice(1)).join(''); };
  const OUT = [18, 12, 28];

  /* ---------- the pixel grid ---------- */
  const T0 = -.33, T1 = .18, T2 = .6, T3 = .88;
  const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const lit = (nx, ny, nz) => nx * -.55 + ny * -.62 + nz * .56;
  /* Claude Duet, 2026-12-18 (Jonathan: "Make the pixel sprites even high quality too for everything"): a sprite is drawn on a
     grid q times finer than its size class (Z art pixels, S = Z*q real pixels). Shapes, shading, outline, rim light and
     eyes all come out finer; plans still think in the 32-unit box and in Z, so nothing else changes. */
  const Q = 2;
  function G(Z, P, q) {
    q = q || 1; const S = Z * q;
    this.fq = q; this.Z = Z; this.S = S; this.k = S / 32; this.P = P; const n = S * S;
    this.m = new Uint8Array(n); this.v = new Float32Array(n); this.id = new Uint16Array(n); this.bg = new Uint8Array(n);
    this.n = 0; this.cur = 0; this.M = []; this.mc = {}; this.dc = []; this.es = Z >= 40 ? 2 : 1;
  }
  const GP = G.prototype;
  GP.mat = function (hex, o) {
    o = o || {}; const key = hex + '|' + (o.em ? 1 : 0) + '|' + (o.a || 1) + '|' + (o.no ? 1 : 0) + '|' + (o.fy || 0);
    if (this.mc[key]) return this.mc[key];
    this.M.push({ r: o.em ? eramp(hex) : ramp(hex), em: !!o.em, a: o.a || 1, no: !!o.no, fy: o.fy || 0, hx: String(hex || '').toLowerCase() });
    return (this.mc[key] = this.M.length);
  };
  GP.tf = function (x, y) {
    const P = this.P, S = this.S; let X = x * this.k, Y = y * this.k;
    if (P.br && Y < S * .64) Y += P.br;
    if (P.lean) X -= P.lean * (S - Y);
    if (P.sq !== 1) Y = S - 1.5 - (S - 1.5 - Y) * P.sq;
    return [X + P.dx, Y + P.dy];
  };
  GP.nid = function (o) { if (!(o && o.j)) this.cur = ++this.n; };
  GP.put = function (x, y, m, v, big) {
    if (x < 0 || y < 0 || x >= this.S || y >= this.S - 1) return;
    const i = y * this.S + x; this.m[i] = m; this.v[i] = v; this.id[i] = this.cur; this.bg[i] = big;
  };
  // ellipse with a domed normal; o.r rotation, o.b light bias, o.j joins the previous part (no line between)
  GP.e = function (cx, cy, rx, ry, m, o) {
    o = o || {}; this.nid(o);
    const [X, Y] = this.tf(cx, cy), RX = mx(.55, rx * this.k), RY = mx(.55, ry * this.k * this.P.sq), a = o.r || 0, co = cos(a), si = sin(a), R = mx(RX, RY) + 1, b = o.b || 0, big = RX * RY > 50 ? 1 : 0, em = this.M[m - 1].em, fl = o.f;
    for (let y = flo(Y - R); y <= Y + R; y++) for (let x = flo(X - R); x <= X + R; x++) {
      const px = x + .5 - X, py = y + .5 - Y, u = (px * co + py * si) / RX, w = (-px * si + py * co) / RY, d = u * u + w * w;
      if (d > 1) continue;
      this.put(x, y, m, (em ? 1 - sqrt(d) : fl != null ? fl - .25 * py / RY : lit(u * co - w * si, u * si + w * co, sqrt(1 - d)) - .2 * (y / this.S - .5)) + b, big);
    }
  };
  // tapered capsule with a cylindrical normal
  GP.c = function (x1, y1, x2, y2, r1, r2, m, o) {
    o = o || {}; this.nid(o);
    const [X1, Y1] = this.tf(x1, y1), [X2, Y2] = this.tf(x2, y2), k = this.k, R1 = mx(.5, r1 * k), R2 = mx(.5, r2 * k), dx = X2 - X1, dy = Y2 - Y1, L2 = dx * dx + dy * dy || 1e-6, b = o.b || 0, em = this.M[m - 1].em, R = mx(R1, R2) + 1;
    const big = R1 * sqrt(L2) > 40 ? 1 : 0;
    for (let y = flo(mn(Y1, Y2) - R); y <= mx(Y1, Y2) + R; y++) for (let x = flo(mn(X1, X2) - R); x <= mx(X1, X2) + R; x++) {
      const px = x + .5, py = y + .5; let t = ((px - X1) * dx + (py - Y1) * dy) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = px - X1 - dx * t, ey = py - Y1 - dy * t, r = R1 + (R2 - R1) * t, d = (ex * ex + ey * ey) / (r * r);
      if (d > 1) continue;
      this.put(x, y, m, (em ? 1 - sqrt(d) : lit(ex / r, ey / r, sqrt(1 - d)) - .2 * (y / this.S - .5)) + b, big);
    }
  };
  // polygon (flat array of points) with a top-left gradient; o.d base light
  GP.q = function (pts, m, o) {
    o = o || {}; this.nid(o); const P = [];
    for (let i = 0; i < pts.length; i += 2) P.push(this.tf(pts[i], pts[i + 1]));
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of P) { x0 = mn(x0, p[0]); x1 = mx(x1, p[0]); y0 = mn(y0, p[1]); y1 = mx(y1, p[1]); }
    const em = this.M[m - 1].em, d0 = o.d != null ? o.d : .42, gw = x1 - x0 || 1, gh = y1 - y0 || 1, b = o.b || 0, big = gw * gh > 90 ? 1 : 0;
    for (let y = flo(y0); y <= y1; y++) for (let x = flo(x0); x <= x1; x++) {
      const px = x + .5, py = y + .5; let ins = false;
      for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], c = P[j]; if ((a[1] > py) !== (c[1] > py) && px < (c[0] - a[0]) * (py - a[1]) / (c[1] - a[1]) + a[0]) ins = !ins; }
      if (ins) this.put(x, y, m, (em ? .3 : d0 - (py - y0) / gh * (o.g != null ? o.g : .55) - (px - x0) / gw * .2) + b, big);
    }
  };
  // bevelled box: lit top and left edges, dark bottom and right
  GP.r = function (x, y, w, h, m, o) {
    o = o || {}; this.nid(o);
    const [X, Y] = this.tf(x + w / 2, y + h / 2), W2 = w * this.k / 2, H2 = h * this.k * this.P.sq / 2, bv = o.bv || 1, b = o.b || 0, em = this.M[m - 1].em;
    const L = Math.round(X - W2), R = Math.round(X + W2), Tp = Math.round(Y - H2), B = Math.round(Y + H2);
    for (let yy = Tp; yy < B; yy++) for (let xx = L; xx < R; xx++) {
      const dt = yy - Tp, dl = xx - L, dr = R - 1 - xx, db = B - 1 - yy;
      const v = em ? (dt < bv || dl < bv ? .7 : .45) : dt < bv ? .8 : dl < bv ? .7 : db < bv ? -.4 : dr < bv ? -.2 : .45 - .3 * (yy - Tp) / (B - Tp);
      this.put(xx, yy, m, v + b, (R - L) * (B - Tp) > 80 ? 1 : 0);
    }
  };
  // one-pixel line (Bresenham) at a fixed light value
  GP.ln = function (x1, y1, x2, y2, m, o) {
    o = o || {}; this.nid(o); let [X1, Y1] = this.tf(x1, y1), [X2, Y2] = this.tf(x2, y2); X1 = flo(X1); Y1 = flo(Y1); X2 = flo(X2); Y2 = flo(Y2);
    const dx = abs(X2 - X1), dy = -abs(Y2 - Y1), sx = X1 < X2 ? 1 : -1, sy = Y1 < Y2 ? 1 : -1, v = o.v != null ? o.v : .4; let e = dx + dy;
    const bq = this.fq;
    for (let n = 0; n < 400; n++) { for (let a = 0; a < bq; a++) for (let b = 0; b < bq; b++) this.put(X1 + a, Y1 + b, m, v - (bq > 1 && (a || b) ? .12 : 0), 0); if (X1 === X2 && Y1 === Y2) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; X1 += sx; } if (e2 <= dx) { e += dx; Y1 += sy; } }
  };
  // decal: drawn after shading and outline (eyes, glints, sparks); size in real pixels
  // sizes are in art pixels (Z); on a finer grid a size of .5 is one real pixel (catchlights, glints)
  GP.d = function (x, y, col, s, s2) { const [X, Y] = this.tf(x, y), q = this.fq, w = s || this.es, h = s2 || s || this.es; this.dc.push([flo(X), flo(Y), mx(1, Math.round(w * q)), mx(1, Math.round(h * q)), typeof col === 'string' ? rgb(col) : col]); };
  GP.dp = function (X, Y, col) { this.dc.push([X, Y, 1, 1, typeof col === 'string' ? rgb(col) : col]); };

  GP.fin = function (L) {
    const S = this.S, n = S * S, m = this.m, v = this.v, id = this.id, M = this.M, lv = new Int8Array(n), out = new Uint8ClampedArray(n * 4);
    const at = (x, y) => x >= 0 && y >= 0 && x < S && y < S ? m[y * S + x] : 0;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; if (m[i] && !at(x - 1, y) && !at(x + 1, y) && !at(x, y - 1) && !at(x, y + 1)) m[i] = 0; }
    // soften the silhouette: trim the outer corner pixel of each solid block so bodies read a little rounder (Claude Duet, 2026-12-17)
    if (this.Z >= 26) {
      const m0 = m.slice(), a0 = (x, y) => x >= 0 && y >= 0 && x < S && y < S ? m0[y * S + x] : 0;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const i = y * S + x, k = m0[i]; if (!k || M[k - 1].em) continue;
        for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          if (a0(x + dx, y) || a0(x, y + dy) || a0(x + dx, y + dy)) continue;
          if (a0(x - dx, y) === k && a0(x, y - dy) === k && a0(x - dx, y - dy) === k && a0(x - 2 * dx, y) === k && a0(x, y - 2 * dy) === k && a0(x - 2 * dx, y - dy) === k && a0(x - dx, y - 2 * dy) === k) { m[i] = 0; break; }
        }
      }
    }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x; if (!m[i]) continue; const mt = M[m[i] - 1], s = v[i]; let l;
      if (mt.em) l = s > .55 ? 4 : s > .34 ? 3 : s > .14 ? 2 : 1;
      else if (this.fq > 1) {
        // finer grid: an ordered (Bayer 4x4) dither across every tone border, so shading reads as a smooth gradient
        const t = s + (BAY[(y & 3) * 4 + (x & 3)] - 7.5) / 16 * (this.bg[i] ? .11 : .07);
        l = t > T3 ? 4 : t > T2 ? 3 : t > T1 ? 2 : t > T0 ? 1 : 0;
      } else {
        l = s > T3 ? 4 : s > T2 ? 3 : s > T1 ? 2 : s > T0 ? 1 : 0;
        if (this.bg[i] && ((x + y) & 1)) { if (s < T1 && s > T1 - .07) l = 2; else if (s < T2 && s > T2 - .06) l = 3; }
      }
      lv[i] = l;
    }
    // rim light: the top-left edge of the silhouette catches the light
    for (let y = 1; y < S; y++) for (let x = 1; x < S; x++) { const i = y * S + x; if (m[i] && !M[m[i] - 1].em && (!m[i - S] || !m[i - 1]) && lv[i] < 4 && lv[i] > 0) lv[i]++; }
    // internal lines: a part drawn in front casts a dark edge onto the part behind it (darker below/right)
    const l2 = lv.slice();
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x; if (!m[i] || M[m[i] - 1].em) continue; let best = 9;
      for (const [dx, dy, dk] of [[-1, 0, 0], [0, -1, 0], [1, 0, 1], [0, 1, 1]]) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= S || yy >= S) continue; const j = yy * S + xx;
        if (m[j] && id[j] > id[i]) best = mn(best, dk ? mx(0, lv[i] - 1) : 0);
      }
      if (best < 9) l2[i] = mn(lv[i], best);
      // finer grid: the line gets a soft second pixel, so it keeps its weight and still bends smoothly
      else if (this.fq > 1) for (const [dx, dy] of [[2, 0], [0, 2], [1, 1]]) {
        const xx = x + dx, yy = y + dy; if (xx >= S || yy >= S) continue; const j = yy * S + xx;
        if (m[j] && id[j] > id[i] && m[y * S + x + (dx ? 1 : 0)] === m[i]) { l2[i] = mx(0, lv[i] - 1); break; }
      }
    }
    // lone off-level pixels take their neighbours' level
    for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) {
      const i = y * S + x; if (!m[i] || this.bg[i]) continue; const a = i - 1, b = i + 1, c = i - S, d = i + S;
      if (m[a] === m[i] && m[b] === m[i] && m[c] === m[i] && m[d] === m[i] && l2[a] === l2[b] && l2[b] === l2[c] && l2[c] === l2[d] && l2[a] !== l2[i] && id[a] === id[i] && id[b] === id[i]) l2[i] = l2[a];
    }
    // surface texture on the body colours: fur, scales, plates, feathers, stone, bark, cloth folds (Claude Duet, 2026-12-16)
    let tx = this.Z >= 26 ? texOf(L) : ''; if (tx === 'cloth' && this.Z < 32) tx = '';
    const q = this.fq, LINE = { metal: 1, chitin: 1, scale: 1, feather: 1, bark: 1, cloth: 1 };
    if (tx) {
      const hs = hash(L.name) & 255, body = [L.h, L.k, L.k2].filter(Boolean).map(c => String(c).toLowerCase());
      const rh = (x, y) => { let t = (x * 374761393 + y * 668265263 + hs * 2654435761) | 0; t = Math.imul(t ^ (t >>> 13), 1274126177); return ((t ^ (t >>> 16)) >>> 0) & 255; };
      const l3 = l2.slice();
      for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) {
        const i = y * S + x, mi = m[i]; if (!mi) continue; const mt = M[mi - 1];
        if (mt.em || mt.a < 1 || body.indexOf(mt.hx) < 0 || m[i - 1] !== mi || m[i + 1] !== mi || m[i - S] !== mi || m[i + S] !== mi || id[i - 1] !== id[i] || id[i - S] !== id[i]) continue;
        const l = l2[i]; if (l < 1 || l > 3) continue; let d = 0;
        const fx0 = x, fy0 = y, sx = x % q, sy = y % q; { x = (x / q) | 0; y = (y / q) | 0; }
        if (tx === 'fur') { if ((x + 2 * y + hs) % 7 === 0 && (y & 1)) d = -1; else if ((x + 2 * y + hs) % 7 === 6 && (y & 1) && l < 3) d = 1; }
        else if (tx === 'scale') { const row = (y / 3) | 0, cx = (x + (row & 1) * 2 + hs) % 4, cy = y % 3; if (cy === 2 && (cx === 1 || cx === 2)) d = -1; else if (cy === 1 && (cx === 0 || cx === 3)) d = -1; else if (cy === 0 && cx === 1 && l < 3) d = 1; }
        else if (tx === 'metal') { const px2 = (x + hs) % 8, py2 = (y + (hs >> 3)) % 7; if (px2 === 0 || py2 === 0) d = -1; else if (px2 === 2 && py2 === 2) d = 1; }
        else if (tx === 'chitin') { if (y % 4 === 0) d = -1; else if (y % 4 === 1 && (x + hs) % 5 === 0) d = 1; }
        else if (tx === 'feather') { const row = (y / 3) | 0, cx = (x + (row & 1) * 2 + hs) % 4; if (y % 3 === 2 && cx !== 0) d = -1; }
        else if (tx === 'stone') { const r0 = rh(x >> 1, y >> 1); if (r0 < 22 && ((x + y) & 1)) d = -1; else if (rh(x, y) > 246) d = 1; }
        else if (tx === 'bark') { if ((x * 3 + hs) % 5 === 0 && rh(x, y >> 2) > 60) d = -1; }
        else if (tx === 'flesh') { const r0 = rh(x, y); if (r0 < 10) d = -1; else if (r0 > 244 && l < 3) d = 1; }
        else if (tx === 'cloth') { if ((x + hs) % 6 === 0 && rh(x, y >> 2) > 120 && l > 1) d = -1; else if ((x + hs) % 6 === 2 && y % 5 === 0 && l === 2) d = 1; }
        x = fx0; y = fy0;
        // on the finer grid a groove is one real pixel thick and a glint is one real pixel, so texture reads finer
        if (q > 1) {
          if (tx === 'metal') { const a2 = (x + hs * q) % (8 * q), b2 = (y + (hs >> 3) * q) % (7 * q); d = a2 === 0 || b2 === 0 ? -1 : (a2 === 2 * q && b2 === 2 * q) ? 1 : 0; if (d < 0 && (a2 === 0) && b2 === 1) d = 0; }
          else if (tx === 'chitin') { const b2 = y % (4 * q); d = b2 === 0 ? -1 : (b2 === q && sx === 0 && ((x / q | 0) + hs) % 5 === 0) ? 1 : 0; }
          else if (d < 0) { if (LINE[tx] ? sy !== q - 1 : tx === 'fur' ? sx !== (sy + 1) % q : ((sx + sy) & 1)) d = 0; }
          else if (d > 0 && (sx || sy)) d = 0;
        }
        if (d) l3[i] = mx(0, mn(3, l + d));
      }
      l2.set(l3);
    }
    const fade = (mt, y) => { if (!mt.fy) return mt.a; const f = y / S; return f <= mt.fy ? mt.a : mt.a * mx(.18, 1 - (f - mt.fy) / (1 - mt.fy)); };
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, o = i * 4;
      if (m[i]) {
        const mt = M[m[i] - 1], c = mt.r[l2[i]]; let a = fade(mt, y); if (a < .5 && ((x + y) & 1)) a = 0;
        out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = a * 255;
      } else {
        let lt = 0, dk = 0;
        const r = at(x + 1, y), dn = at(x, y + 1), l = at(x - 1, y), up = at(x, y - 1);
        if (l && !M[l - 1].no) dk = l; else if (up && !M[up - 1].no) dk = up;
        if (r && !M[r - 1].no) lt = r; else if (dn && !M[dn - 1].no) lt = dn;
        const k = dk || lt; if (!k) continue; const mt = M[k - 1];
        const c = mt.em ? (dk ? mt.r[0] : mt.r[1]) : mix(mt.r[0], OUT, dk ? .72 : .3);
        let a = fade(mt, y); if (a < .5 && ((x + y) & 1)) a = 0;
        out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = a * 255;
      }
    }
    // finer grid: the outline on the shadow side (below and right) is two real pixels, so a sprite keeps its weight on a phone
    if (this.fq > 1) {
      const o0 = out.slice();
      for (let y = 1; y < S; y++) for (let x = 1; x < S; x++) {
        const i = y * S + x, o = i * 4; if (m[i] || o0[o + 3]) continue;
        for (const j of [i - 1, i - S]) {
          if (m[j] || !o0[j * 4 + 3]) continue; const jx = j % S, jy = (j / S) | 0, src = at(jx - 1, jy) || at(jx, jy - 1);
          if (!src || M[src - 1].no || M[src - 1].em) continue;
          const c = mix(M[src - 1].r[0], OUT, .86); out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = o0[j * 4 + 3]; break;
        }
      }
    }
    if (L) post(this, L, out, l2);
    for (const [X, Y, w, h, c] of this.dc) for (let y = Y; y < Y + h; y++) for (let x = X; x < X + w; x++) {
      if (x < 0 || y < 0 || x >= S || y >= S) continue; const o = (y * S + x) * 4; out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; out[o + 3] = 255;
    }
    if (this.P.h) for (let i = 0; i < n; i++) { const o = i * 4; if (!out[o + 3]) continue; out[o] = out[o] + (255 - out[o]) * .3; out[o + 1] = out[o + 1] * .84 + 22; out[o + 2] = out[o + 2] * .86 + 22; }
    return out;
  };
  // surface effects over the finished body: glowing cracks, circuit traces, rad spots, digital glitch rows
  function post(g, L, out, lv) {
    const S = g.S, Z = g.Z, q = g.fq, m = g.m, R = rng(hash(L.name) ^ 77), inner = i => m[i] && m[i - 1] && m[i + 1] && m[i - S] && m[i + S] && !g.M[m[i] - 1].em;
    let x0 = S, x1 = 0, y0 = S, y1 = 0;
    for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) if (m[y * S + x]) { x0 = mn(x0, x); x1 = mx(x1, x); y0 = mn(y0, y); y1 = mx(y1, y); }
    if (x1 <= x0) return;
    const A = eramp(L.a), set = (x, y, c) => { const i = y * S + x; if (x < 1 || y < 1 || x >= S - 1 || y >= S - 1 || !inner(i)) return false; const o = i * 4; out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; return true; };
    const pick = () => [x0 + flo((x1 - x0) * (.15 + R() * .7)), y0 + flo((y1 - y0) * (.2 + R() * .65))];
    if (has(L, 'cracks')) for (let n = 0; n < 2 + Z / 20; n++) { let [x, y] = pick(), dx = R() < .5 ? 1 : -1; for (let s = 0; s < (3 + Z / 10) * q; s++) { set(x, y, s % 3 ? A[3] : A[4]); if (R() < .5) x += dx; else y += R() < .7 ? 1 : -1; } }
    if (has(L, 'circuits')) for (let n = 0; n < 2 + Z / 16; n++) { let [x, y] = pick(); const hz = R() < .5, len = (2 + flo(R() * Z / 8)) * q; for (let s = 0; s < len; s++) { set(x, y, A[3]); if (s === flo(len / 2)) { if (hz) y += 1; else x += 1; set(x, y, A[3]); } else if (hz) x++; else y++; } set(x, y, A[4]); }
    if (has(L, 'spots')) for (let n = 0; n < 2 + Z / 14; n++) { const [x, y] = pick(); if (q > 1) { set(x, y, A[4]); set(x + 1, y, A[3]); set(x, y + 1, A[3]); set(x + 1, y + 1, A[2]); set(x + 2, y, A[2]); set(x, y + 2, A[2]); } else { set(x, y, A[3]); set(x + 1, y, A[2]); set(x, y + 1, A[2]); } }
    if (L.e === 'glitch' || has(L, 'glitch')) {
      const rows = 1 + (Z > 30 ? 1 : 0), cy = [196, 255, 248], mg = [255, 70, 200];
      for (let n = 0; n < rows * q; n++) {
        const y = y0 + flo((y1 - y0) * ((g.P.f * .31 + (n / q | 0) * .47 + R() * .2) % 1)) + n % q, sh = ((g.P.f + (n / q | 0)) % 2 ? 2 : -2) * q, row = out.slice(y * S * 4, (y + 1) * S * 4);
        for (let x = 0; x < S; x++) { const sx = x - sh, o = (y * S + x) * 4; if (sx < 0 || sx >= S) { out[o + 3] = 0; continue; } const p = sx * 4; out[o] = row[p]; out[o + 1] = row[p + 1]; out[o + 2] = row[p + 2]; out[o + 3] = row[p + 3]; if (out[o + 3] && (x === x0 + 1 || x % (5 * q) === 0)) { const c = (n / q | 0) ? mg : cy; out[o] = c[0]; out[o + 1] = c[1]; out[o + 2] = c[2]; } }
      }
    }
  }

  /* ---------- shared body parts ---------- */
  const MET = '#9aa2b4', DMET = '#555c6e', WOOD = '#7d5434', BONE = '#ddd3b8', GOLD = '#e0b03a', LEAF = '#4f9a3a';
  function eye(g, x, y, col, s) { g.d(x, y, col, s); if ((s || g.es) > 1) g.d(x, y, '#d8d4e8', 1); else if (g.fq > 1) g.d(x, y, '#d8d4e8', .5); } // dark eye with a one-pixel catchlight
  function glowEye(g, x, y, col) { const s = g.es; g.d(x, y, col, s); if (s > 1) g.d(x, y, '#ffffff', 1); else if (g.fq > 1) g.d(x, y, '#ffffff', .5); }
  // two horns from a head at (x,y) radius r; style 0 swept back, 1 forward, 2 ram curl, 3 antlers
  function horns(g, x, y, r, m, sty, far) {
    for (const side of far === false ? [0] : [1, 0]) {
      const o = { b: side ? -.35 : 0 }, bx = x + r * (side ? .55 : .05), by = y - r * .72;
      if (sty === 0) { g.c(bx, by, bx + r * .75, by - r * .85, r * .3, r * .2, m, o); g.c(bx + r * .75, by - r * .85, bx + r * .55, by - r * 1.55, r * .2, .3, m, { b: o.b, j: 1 }); }
      else if (sty === 1) g.c(bx, by, bx - r * .35, by - r * 1.3, r * .3, .3, m, o);
      else if (sty === 2) { g.c(bx, by, bx + r * 1, by - r * .45, r * .36, r * .28, m, o); g.c(bx + r, by - r * .45, bx + r * .75, by + r * .35, r * .28, .35, m, { b: o.b, j: 1 }); }
      else { g.ln(bx, by, bx + r * .4, by - r * 1.6, m, o); g.ln(bx + r * .2, by - r * .8, bx - r * .3, by - r * 1.3, m, { j: 1 }); g.ln(bx + r * .4, by - r * 1.6, bx + r * 1, by - r * 1.9, m, { j: 1 }); g.ln(bx + r * .3, by - r * 1.25, bx + r * .9, by - r * 1.2, m, { j: 1 }); }
    }
  }
  function crown(g, x, y, w) {
    const m = g.mat(GOLD); g.q([x - w, y, x - w, y - w * 1.1, x - w * .5, y - w * .55, x, y - w * 1.3, x + w * .5, y - w * .55, x + w, y - w * 1.1, x + w, y], m, { d: .7 });
    g.d(x, y - w * .45, '#ff3b5c', 1);
  }
  // wings rooted at (x,y), reaching up and back; kind bat | feather | bug | flame; up 1 raised .. 0 lowered
  function wing(g, x, y, s, m, kind, up, b, m2) {
    const o = { b: b || 0 };
    if (kind === 'bug') { g.e(x + s * .45, y - s * .35 * up - s * .05, s * .5, s * .22, m, { r: -.5 * up - .1, b: o.b }); g.e(x + s * .35, y + s * .05, s * .35, s * .16, m, { r: .25 - .2 * up, b: o.b }); return; }
    if (kind === 'feather' || kind === 'flame') {
      // an arm from the shoulder to the wrist and the tip, with feathers hanging back from it
      const wx = x + s * (.28 + .12 * (1 - up)), wy = y - s * (.12 + .48 * up), tx = x + s * (.55 + .3 * (1 - up)), ty = y - s * (.02 + .7 * up);
      const fx = .2 + .5 * up, fy = .95 - .2 * up, n = 6;
      for (let i = n - 1; i >= 0; i--) {
        const t = i / (n - 1), bx = t < .5 ? x + (wx - x) * t * 2 : wx + (tx - wx) * (t - .5) * 2, by = t < .5 ? y + (wy - y) * t * 2 : wy + (ty - wy) * (t - .5) * 2;
        const dx = fx + t * .55, dy = fy - t * .55 * up, l = s * (.26 + .26 * t) / sqrt(dx * dx + dy * dy);
        g.c(bx, by, bx + dx * l, by + dy * l, s * .1, s * .05, m, { b: o.b - t * .05 });
      }
      g.c(x, y, wx, wy, s * .14, s * .11, m2 || m, { b: o.b + .1 }); g.c(wx, wy, tx, ty, s * .11, s * .07, m2 || m, { b: o.b + .1, j: 1 });
      return;
    }
    const wx = x + s * .35, wy = y - s * (.25 + .5 * up), tx = x + s * .95, ty = y - s * (.05 + .6 * up), ex = x + s * .42, ey = y + s * (.12 - .1 * up);
    const s1x = x + s * .78, s1y = y + s * (.02 - .25 * up), s2x = x + s * .6, s2y = y + s * (.08 - .12 * up);
    g.q([x, y, wx, wy, tx, ty, tx - s * .07, ty + s * .14, s1x, s1y, s1x - s * .06, s1y + s * .1, s2x, s2y, s2x - s * .06, s2y + s * .08, ex, ey], m, Object.assign({ d: .3 }, o));
    g.ln(x, y, wx, wy, m2 || m, { v: .7 }); g.ln(wx, wy, tx, ty, m2 || m, { j: 1, v: .7 }); g.ln(wx, wy, s1x, s1y, m2 || m, { j: 1, v: .2 });
  }
  function flame(g, x, y, h, w, P, m1, m2, sw) {
    const f = (P.f + (sw || 0)) % 2 ? 1 : -1;
    g.q([x - w, y, x - w * .6, y - h * .5, x + f * w * .4, y - h, x + w * .5, y - h * .45, x + w, y], m1);
    g.q([x - w * .5, y, x - w * .2, y - h * .45, x - f * w * .15, y - h * .7, x + w * .4, y], m2, { j: 1 });
  }
  function tail(g, pts, r0, r1, m, b) {
    const n = pts.length / 2 - 1; for (let i = 0; i < n; i++) g.c(pts[i * 2], pts[i * 2 + 1], pts[i * 2 + 2], pts[i * 2 + 3], r0 + (r1 - r0) * i / n, r0 + (r1 - r0) * (i + 1) / n, m, { b: b || 0, j: i > 0 });
  }
  // smooth a path through control points (Catmull-Rom), k samples per span
  function cr(p, k) {
    const o = [], n = p.length / 2, P2 = i => [p[2 * mx(0, mn(n - 1, i))], p[2 * mx(0, mn(n - 1, i)) + 1]];
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < k; j++) {
      const t = j / k, [a, b] = P2(i - 1), [c, d] = P2(i), [e, f] = P2(i + 1), [g2, h] = P2(i + 2), t2 = t * t, t3 = t2 * t;
      o.push(.5 * (2 * c + (e - a) * t + (2 * a - 5 * c + 4 * e - g2) * t2 + (3 * c - a - 3 * e + g2) * t3), .5 * (2 * d + (f - b) * t + (2 * b - 5 * d + 4 * f - h) * t2 + (3 * d - b - 3 * f + h) * t3));
    }
    o.push(p[p.length - 2], p[p.length - 1]); return o;
  }
  function spikes(g, pts, h, m, n) {
    for (let i = 0; i < n; i++) { const t = (i + .5) / n, x = pts[0] + (pts[2] - pts[0]) * t, y = pts[1] + (pts[3] - pts[1]) * t - (pts[4] || 0) * sin(t * PI); g.q([x - h * .45, y + .5, x + h * .2, y - h, x + h * .5, y + .5], m, { d: .5 }); }
  }
  const DIR = a => [-cos(a * PI / 180), -sin(a * PI / 180)];
  // a weapon held at (hx,hy), angle in degrees (0 points left at the party, 90 points up); returns its business end
  function weapon(g, w, hx, hy, ang, L, P) {
    const [dx, dy] = DIR(ang), px = -dy, py = dx, at = t => [hx + dx * t, hy + dy * t], ME = g.mat(L.wm || MET), WD = g.mat(WOOD), DK = g.mat(DMET), A = g.mat(L.a, { em: 1 });
    const Q = (t1, t2, w1, w2, m, o) => { const [a, b] = at(t1), [c, d] = at(t2); g.q([a + px * w1, b + py * w1, c + px * w2, d + py * w2, c - px * w2, d - py * w2, a - px * w1, b - py * w1], m, o); };
    let tip = at(8);
    switch (w) {
      case 'sword': case 'blade': case 'cleaver': {
        const len = w === 'cleaver' ? 6 : 10, wd = w === 'cleaver' ? 1.9 : .95;
        g.c(...at(-1.5), ...at(.8), .55, .55, WD); Q(.8, len - 1.2, wd, wd * .85, ME, { d: .75 }); const [a, b] = at(len - 1.2), [c, d] = at(len + .6);
        g.q([a + px * wd * .85, b + py * wd * .85, c, d, a - px * wd * .85, b - py * wd * .85], ME, { d: .75, j: 1 }); g.c(...at(.8).map((v, i) => v + (i ? py : px) * 1.6), ...at(.8).map((v, i) => v - (i ? py : px) * 1.6), .5, .5, DK);
        tip = at(len); break;
      }
      case 'axe': case 'halberd': {
        const l = w === 'halberd' ? 15 : 9; g.c(...at(-3), ...at(l), .55, .5, WD); const [a, b] = at(l - 2.5), [c, d] = at(l);
        g.q([a, b, c, d, c + px * 3.4 + dx * .8, d + py * 3.4 + dy * .8, a + px * 3.2 - dx * 1.2, b + py * 3.2 - dy * 1.2], ME, { d: .7 }); tip = [c + px * 2, d + py * 2]; break;
      }
      case 'club': case 'hammer': {
        g.c(...at(-1.5), ...at(7), .6, w === 'club' ? 1.6 : .6, WD); if (w === 'hammer') { const [a, b] = at(7); g.r(a - 2, b - 1.6, 4, 3.2, ME); }
        else { const [a, b] = at(5.5); g.d(a + px * 1.6, b + py * 1.6, '#c8ccd6', 1); g.d(a - px * 1.6, b - py * 1.6, '#c8ccd6', 1); }
        tip = at(7.5); break;
      }
      case 'spear': case 'staff': {
        g.c(...at(-9), ...at(12), .5, .5, w === 'staff' ? WD : DK);
        if (w === 'spear') Q(12, 15.5, .9, .1, ME, { d: .75 }); else { const [a, b] = at(12.8); g.e(a, b, 1.7, 1.7, A); }
        tip = at(14); break;
      }
      case 'gun': case 'rifle': {
        const l = w === 'rifle' ? 9 : 5.5; g.c(...at(-1.2), ...at(2.5), 1.1, 1, DK); g.c(...at(2), ...at(l), .55, .55, ME, { j: 1 }); g.c(...at(-.2), ...at(-.2).map((v, i) => v + (i ? 1.6 : .3)), .55, .5, DK);
        tip = at(l + .5); if (P.a) { g.d(tip[0], tip[1], L.a, g.es + 1); g.d(tip[0] - 1, tip[1], '#ffffff', 1); } break;
      }
      case 'cannon': {
        g.c(...at(-3), ...at(6), 2.3, 1.9, DK); g.c(...at(6), ...at(7.2), 2.2, 2.2, ME, { j: 1 }); g.e(...at(7.3), .9, 1.2, A); tip = at(7.6); break;
      }
      case 'claw': { for (const s of [-1, 0, 1]) { const [a, b] = at(.6); g.ln(a + px * s * .9, b + py * s * .9, a + dx * 2.2 + px * s * 1.2, b + dy * 2.2 + py * s * 1.2, g.mat(BONE), { v: .8 }); } tip = at(2.5); break; }
      case 'orb': { const [a, b] = at(1.6); g.e(a, b, 1.5, 1.5, A); tip = [a, b]; if (P.a) g.d(a - 2, b, L.a, 1); break; }
      case 'whip': { g.c(...at(-1), ...at(1), .5, .5, WD); let [a, b] = at(1); for (let i = 0; i < 5; i++) { const na = a + dx * 2.2 + px * (i % 2 ? 1 : -1), nb = b + dy * 2.2 + py * (i % 2 ? 1 : -1) + 1; g.ln(a, b, na, nb, A, { j: 1 }); a = na; b = nb; } tip = [a, b]; break; }
      default: tip = at(1);
    }
    return tip;
  }

  /* ---------- body plans (drawn in a 32x32 space, floor at y=30.5, facing left) ---------- */
  const GOBSK = ['#7fa24a', '#6e9a46', '#93a84a', '#8a9a5a', '#6a8a52'];
  const SKIN = ['#e8b48c', '#c98d64', '#9a6644', '#f1c9a5', '#7b4c34', '#d9a27a'], HAIR = ['#2a2230', '#5a3a26', '#c9a050', '#1c1c24', '#8a3a28', '#dcdcdc', '#3a3a5a'];

  function humanoid(g, L, P, R) {
    const v = L.v || 'raider', A = g.mat(L.a, { em: 1 }), cl = g.mat(L.h), dk = g.mat(L.k2 || shade(L.h, -8, -.05, -.16));
    const und = { skeleton: 1, zombie: 1, ghoul: 1, jiangshi: 1, lich: 1, mummy: 1 }[v], skH = v === 'skeleton' || v === 'lich' ? BONE : v === 'zombie' || v === 'ghoul' ? '#8fa27a' : v === 'jiangshi' ? '#b8c4b0' : v === 'mummy' ? '#cbb994' : v === 'goblin' ? GOBSK[hash(L.name || '') % GOBSK.length] : L.k || SKIN[flo(R() * SKIN.length)];
    const sk = g.mat(skH), hair = g.mat(HAIR[flo(R() * HAIR.length)]), ME = g.mat(MET);
    const gob = v === 'goblin', thin = v === 'skeleton' || v === 'lich', robe = /monk|cultist|scholar|bride|lich|jiangshi|noble|mummy/.test(v) || has(L, 'robe');
    const armor = /soldier|knight/.test(v) || has(L, 'plates'), a = P.a, hy = (gob ? 11.5 : 8.6) + R() * .6, hx = 13.4 + (gob ? -1 : 0), hr = gob ? 4 : 3.6;
    const shY = hy + hr + 1.4, sw = (thin ? 3 : 4.3) + R() * .5 + (has(L, 'bulky') ? .8 : 0), hipY = 21;
    const reach = v === 'jiangshi' || v === 'zombie';
    const wp = L.w || (reach ? '' : v === 'scholar' || v === 'lich' || v === 'cultist' ? 'orb' : '');
    const lr = thin ? .9 : 1.75;
    // cape behind everything
    if (has(L, 'cape') || v === 'noble' || v === 'knight' || v === 'lich') g.q([16, shY - .5, 20, shY, 23 + (P.f % 2), 29.5, 18, 29.5], g.mat(L.k2 || shade(L.h, 10, 0, -.1)), { b: -.25 });
    // back arm
    const bsx = hx + 3.6, bhx = reach ? 6 : a ? bsx + 2.5 : bsx + 1.5, bhy = reach ? shY + 2 : a ? shY + 7 : 20;
    g.c(bsx, shY + 1, (bsx + bhx) / 2 + .8, (shY + bhy) / 2 + .5, lr, lr * .85, robe || armor ? cl : sk, { b: -.35 });
    g.c((bsx + bhx) / 2 + .8, (shY + bhy) / 2 + .5, bhx, bhy, lr * .85, lr * .8, sk, { b: -.35 });
    // legs
    const fk = a ? 11.6 : 13.2, bk = a ? 20 : 18.4, legM = und && v !== 'jiangshi' ? sk : dk;
    g.c(16.8, hipY, bk, 29.3, lr, lr * .85, legM, { b: -.3 }); g.e(bk - .9, 29.9, 2, 1, g.mat('#3a2e2a'), { b: -.3 });
    g.c(14.2, hipY, fk, 29.3, lr * 1.05, lr * .9, legM); g.e(fk - 1, 29.9, 2.1, 1.05, g.mat('#3a2e2a'));
    // torso
    if (thin) { g.c(15, shY, 15.8, hipY, .8, .8, sk); for (let i = 0; i < 3; i++) g.c(15.6 + i * .1 - 2.4, shY + 1.2 + i * 1.8, 15.8 + 1.6, shY + 1.2 + i * 1.8, .55, .55, sk, { j: i > 0 }); g.e(15.8, hipY, 2.4, 1.3, sk); }
    else { g.c(hx + 1.2, shY + 1, 15.6, hipY - 1.2, sw, sw * .82, armor ? ME : cl); g.e(15.6, hipY - .2, sw * .85, 1.9, dk, { j: 1 }); }
    if (robe) g.q([12.6 - (v === 'bride' ? 1.5 : 0), hipY - 3, 18.6, hipY - 3, 20.6 + (v === 'bride' ? 2 : 0), 29.8, 9.8 - (v === 'bride' ? 2 : 0) + (a ? -1 : 0), 29.8], cl, { d: .5 });
    if (!thin && !robe) g.ln(12, hipY - 1.6, 19, hipY - 1.6, g.mat('#3a2a22'), { v: .1 });
    if (has(L, 'rags') && !thin) { for (let i = 0; i < 3; i++) g.q([12.5 + i * 2.4, hipY - .5, 14.5 + i * 2.4, hipY - .5, 13.5 + i * 2.4 + (i % 2), hipY + 3.2], cl, { b: -.1 }); }
    if (armor) { g.e(hx - 1.2, shY + 1.4, 2.4, 1.9, ME); g.ln(hx - .5, shY + 4, 18, shY + 4, g.mat(DMET), { v: .1 }); }
    if (has(L, 'core')) { g.e(14.2, shY + 3.4, 1.5, 1.5, A); }
    // head
    g.e(hx, hy, hr, hr * 1.05, sk);
    if (!gob && !thin && !und) g.e(hx - hr + .2, hy + .9, .9, .9, sk, { j: 1 });
    if (gob) { g.q([hx + 2, hy - 1, hx + 8, hy - 3.6, hx + 2.6, hy + 1.6], sk, { b: -.1 }); g.q([hx - hr + 1, hy - .2, hx - hr - 3.6, hy - 2.8, hx - hr + .4, hy + 1.6], sk, { d: .5 }); g.d(hx - hr - 1.6, hy - 1.4, shade(skH, 0, 0, -.2), 1); }
    const eyeX = hx - hr * .5, eyeY = hy + .1, glow = has(L, 'glow') || und || /cultist|lich/.test(v);
    let hood = has(L, 'hood') || v === 'cultist' || v === 'assassin';
    if (thin) { g.d(eyeX - .3, eyeY - .4, '#1a0f1c', g.es + 1, g.es); g.d(hx - hr * .9, hy + hr * .55, '#3a3030', g.es, 1); }
    if (hood) { g.e(hx + .5, hy - .3, hr * 1.25, hr * 1.25, cl); g.e(hx - hr * .55, hy + .6, hr * .65, hr * .85, g.mat('#1d1824'), { j: 1, f: -.5 }); }
    else if (armor && v !== 'soldier' || has(L, 'helm')) { g.e(hx + .3, hy - .5, hr * 1.08, hr * .95, ME); g.ln(hx - hr, eyeY, hx + .2, eyeY, g.mat('#141018'), { v: -1 }); }
    else if (v === 'soldier') { g.e(hx + .4, hy - 1.4, hr * 1.1, hr * .7, ME); g.ln(hx - hr - .8, hy - 1.2, hx + hr, hy - 1.2, ME, { j: 1, v: .3 }); }
    else if (v === 'jiangshi' || has(L, 'hat')) { g.r(hx - hr * 1.15, hy - hr - .8, hr * 2.4, 1.4, g.mat('#2a2a3a')); g.e(hx + .2, hy - hr - 1.2, hr * .7, 1.4, g.mat('#2a2a3a'), { j: 1 }); if (v === 'jiangshi') g.r(hx - hr * .7, hy - hr * .5, 1.8, 4, g.mat('#e8d060'), { bv: 0 }); }
    else if (v === 'monk') g.e(hx + 1.2, hy - hr * .95, 1.4, 1.3, hair);
    else if (v === 'bride') { g.q([hx - hr * 1.1, hy - hr * .7, hx + hr * 1.1, hy - hr * 1.1, hx + hr * 2.4, hy + 9, hx + hr * .6, hy + 9], g.mat(L.k2 || '#e8e0f0', { a: .75 }), { b: -.1 }); }
    else if (!gob && (!und || v === 'zombie')) {
      const hs = flo(R() * 4); g.e(hx + .9, hy - 1.2, hr * .95, hr * .75, hair, { r: .3 });
      if (hs === 1) g.e(hx + hr * .75, hy + 1.4, hr * .5, hr * 1.15, hair, { j: 1 });
      else if (hs === 2) g.e(hx + hr * .6, hy - hr * .95, 1.5, 1.4, hair);
      else if (hs === 3) for (let i = 0; i < 3; i++) g.q([hx - 1.6 + i * 1.8, hy - hr * .7, hx - 1 + i * 1.8 + .8, hy - hr - 1.6, hx + .4 + i * 1.8, hy - hr * .7], hair, { j: 1 });
    }
    if (has(L, 'mask')) g.e(hx - hr * .45, hy + .2, hr * .55, hr * .75, g.mat(L.k2 || '#d8d0c8'), { j: 0 });
    if (has(L, 'horns')) horns(g, hx, hy, hr, g.mat(L.hc || '#3a3040'), flo(R() * 3));
    if (has(L, 'crown')) crown(g, hx + .4, hy - hr + .4, 2.4);
    if (has(L, 'flames')) { const f1 = g.mat('#ff7a2a', { em: 1 }), f2 = g.mat('#ffe070', { em: 1 }); flame(g, hx + .6, hy - hr + 1, 4.4, 2.6, P, f1, f2); flame(g, hx + 4.5, shY + 1, 3.2, 1.6, P, f1, f2, 1); }
    if (!thin) { if (glow || hood) glowEye(g, eyeX - (hood ? .3 : 0), eyeY, L.eye || L.a); else { eye(g, eyeX, eyeY, '#16121e'); } }
    else glowEye(g, eyeX, eyeY - .2, L.eye || L.a);
    // front arm and weapon
    const fsx = hx + .8, wps = { sword: [65, 172], blade: [65, 172], cleaver: [70, 160], axe: [72, 150], club: [70, 155], hammer: [72, 150], halberd: [90, 175], spear: [90, 178], staff: [92, 115], gun: [205, 180], rifle: [200, 180], cannon: [190, 180], orb: [0, 0], claw: [200, 175], whip: [200, 170] };
    const W2 = wps[wp], fhx = reach ? 4.5 : a ? (W2 && W2[1] > 170 ? 8.2 : 8.6) : 11, fhy = reach ? shY + 1.5 : a ? shY + 2.6 : 19.6;
    const ex = (fsx + fhx) / 2 + (a ? .6 : 1.3), ey = (shY + 1 + fhy) / 2 + (a ? -.2 : .8);
    g.c(fsx, shY + 1, ex, ey, lr * 1.05, lr * .9, robe || armor ? cl : sk);
    g.c(ex, ey, fhx, fhy, lr * .9, lr * .85, sk); g.e(fhx, fhy, lr * .8, lr * .8, sk, { j: 1 });
    let hand = [fhx - 1, fhy];
    if (W2) hand = weapon(g, wp, fhx, fhy, W2[a ? 1 : 0], L, P);
    if (a && (!wp || wp === 'orb')) { g.d(fhx - 2.5, fhy - .5, L.a, g.es + 1); hand = [fhx - 2.5, fhy]; }
    return { m: [hx - hr, hy + 1], h: hand };
  }

  function undead(g, L, P, R) { if (!L.v || !/skeleton|zombie|ghoul|jiangshi|lich|mummy|knight/.test(L.v)) L.v = /bone|skelet|lich/i.test(L.name) ? 'skeleton' : 'zombie'; if (L.v === 'knight') L.f.push('glow'); return humanoid(g, L, P, R); }

  function brute(g, L, P, R) {
    const v = L.v || 'ogre', B = g.mat(L.h), K = g.mat(L.k || shade(L.h, -10, -.08, -.14)), A = g.mat(L.a, { em: 1 }), a = P.a;
    const stone = /golem|stone|crystal|iron/.test(v), bw = 7.6 + R() * 1.2, hr = 3.3 + R() * .4, hx = (a ? 8.4 : 9.6) + R() * .6, hy = 8.6 + R() * .8;
    // back arm and back leg, in shadow
    g.c(21.5, 12.5, 24.4, 19, 3, 2.6, B, { b: -.38 }); g.c(24.4, 19, 23, 24.6, 2.6, 2.4, B, { b: -.38, j: 1 }); g.e(22.8, 25.2, 2.9, 2.6, K, { b: -.3, j: 1 });
    g.c(19.6, 22.5, a ? 22.5 : 20.8, 28.8, 3, 2.7, K, { b: -.3 }); g.e((a ? 22.5 : 20.8) - .6, 29.5, 3.2, 1.2, K, { b: -.3, j: 1 });
    // torso, hunched forward
    g.e(17.4, 15.6, bw, 7, B, { r: -.2 }); g.e(16.4, 21, bw * .8, 4.8, stone ? B : K, { j: !stone, b: stone ? -.06 : 0 });
    if (!stone) g.q([11.4, 21.2, 21.6, 21.2, 20.8, 26.6, 16.2, 25, 12.2, 26.6], g.mat(L.k2 || '#6a4a30'), { d: .35 });
    if (stone) g.e(15.2, 15.5, 1.9, 1.7, A);
    if (has(L, 'core')) g.e(15.5, 15.5, 2.2, 2.2, A);
    if (has(L, 'spikes')) spikes(g, [15, 8.8, 25, 12.5, 2], 2.4, g.mat(L.hc || BONE), 4);
    if (has(L, 'plates')) g.e(19, 10.5, 4, 2.6, g.mat(MET));
    g.c(14.2, 22.5, a ? 11.6 : 13.2, 28.8, 3.2, 2.9, K); g.e((a ? 11.6 : 13.2) - 1, 29.5, 3.4, 1.2, K, { j: 1 });
    // front arm and fist
    const sx = 13.8, sy = 13.4, ex = a ? 8.6 : 10.6, ey = a ? 13 : 19.6, fx = a ? 4.2 : 9.2, fy = a ? 15.4 : 25.2;
    g.e(sx, sy, 3.6, 3.2, B); g.c(sx, sy, ex, ey, 3.3, 2.8, B, { j: 1 }); g.c(ex, ey, fx, fy, 2.8, 2.6, B, { j: 1 }); g.e(fx, fy, 3, 2.7, stone ? B : K, { j: 1, b: .05 });
    // head, last, forward and low between the shoulders
    g.e(hx, hy, hr, hr * .95, B);
    g.e(hx - hr * .25, hy + hr * .55, hr * .9, hr * .5, stone ? K : K, { j: 1 });
    if (a && !stone) g.e(hx - hr * .55, hy + hr * .8, hr * .5, hr * .32, g.mat('#4a1420'));
    g.ln(hx - hr * .9, hy - hr * .35, hx + hr * .2, hy - hr * .35, g.mat(shade(L.h, -10, 0, -.25)), { v: -.6 });
    if (v === 'orc' || v === 'ogre' && R() < .5) { g.ln(hx - hr * .55, hy + hr * .55, hx - hr * .75, hy - .1, g.mat(BONE), { v: .8 }); }
    if (has(L, 'horns')) horns(g, hx, hy, hr, g.mat(L.hc || BONE), flo(R() * 3));
    if (has(L, 'crown')) crown(g, hx + .3, hy - hr + .6, 2.3);
    if (has(L, 'helm')) g.e(hx + .4, hy - 1.2, hr * 1.1, hr * .75, g.mat(MET));
    if (has(L, 'mask')) g.e(hx - hr * .3, hy + .3, hr * .75, hr * .8, g.mat(L.k2 || '#d84a3a'));
    glowEye(g, hx - hr * .55, hy - .1, stone || has(L, 'glow') ? L.a : L.eye || '#ffd84a');
    let hand = [fx - 2.5, fy];
    if (L.w) hand = weapon(g, L.w, fx, fy - .5, a ? 175 : 80, L, P);
    else if (a) { g.d(fx - 4, fy - 1, '#ffffff', 1); g.d(fx - 4, fy + 1, '#ffffff', 1); }
    return { m: [hx - hr, hy + 1], h: hand };
  }

  function ape(g, L, P, R) {
    const B = g.mat(L.h), K = g.mat(L.k || shade(L.h, 15, -.1, .14)), a = P.a, hr = 3.6;
    g.c(22, 15, 25, 22, 2.6, 2.4, B, { b: -.35 }); g.c(25, 22, 23.5, 29.2, 2.4, 2.2, B, { b: -.35, j: 1 });
    g.c(20.5, 21, 23, 29.2, 2.8, 2.4, B, { b: -.3 }); g.e(22, 29.8, 2.6, 1, B, { b: -.3, j: 1 });
    g.e(18.5, 17.5, 7.6, 6.4, B, { r: -.4 }); g.e(15.5, 20, 4, 4.2, K, { j: 1 });
    g.c(17, 22, a ? 14 : 16, 29.2, 2.6, 2.2, B); g.e((a ? 14 : 16) - 1, 29.8, 2.6, 1, B, { j: 1 });
    const hx = a ? 7.6 : 9, hy = a ? 11 : 12.2; g.e(hx, hy, hr, hr, B); g.e(hx - 1.3, hy + 1.4, 2.4, 1.9, K, { j: 1 }); g.c(hx - 3, hy - 1.6, hx + 1, hy - 2, .9, .9, B, { j: 1 });
    if (a) g.e(hx - 1.8, hy + 2.2, 1.4, 1, g.mat('#4a1420'));
    glowEye(g, hx - 1.8, hy - .9, has(L, 'glow') ? L.a : L.eye || '#ffcf40');
    if (has(L, 'crown')) crown(g, hx + .3, hy - hr + .5, 2.2);
    const fx = a ? 3.6 : 8.6, fy = a ? 15 : 29;
    g.c(13, 13, a ? 8.5 : 10, a ? 12 : 20, 2.9, 2.5, B); g.c(a ? 8.5 : 10, a ? 12 : 20, fx, fy - 1, 2.5, 2.3, B, { j: 1 }); g.e(fx, fy - 1.2, 2.5, 2, K, { j: 1 });
    return { m: [hx - hr, hy + 1], h: [fx - 2, fy - 1] };
  }

  // four-legged animals: variants bear boar cat deer horse lizard turtle wolf fox rat weasel hare
  function quad(g, L, P, R, o) {
    const B = g.mat(L.h), K = g.mat(L.k || shade(L.h, 12, -.12, .16)), A = g.mat(L.a, { em: 1 }), a = P.a, mouth = g.mat('#4a1424');
    const { bx, by, brx, bry, hr } = o; let { hx, hy } = o; if (a) { hx -= 1; hy += o.low ? 0 : .5; }
    const fl = 29.6, lr = o.lr, far = { b: -.38 };
    // tail
    if (o.tail === 'long') tail(g, [bx + brx * .8, by - bry * .3, bx + brx + 3, by - 2 - (P.f % 2), bx + brx + 4.5, by - 7 - (P.f % 2)], lr * .9, .5, B, -.1);
    else if (o.tail === 'bushy') { const ttx = bx + brx + 3, tty = by - 3 + (P.f % 2) * .6; g.c(bx + brx * .7, by - bry * .3, ttx, tty, 1.2, 2.3, B, { b: -.05 }); g.e(ttx + .8, tty - .6, 2.4, 1.7, B, { j: 1, r: -.6 }); g.e(ttx + 1.8, tty - 1.4, 1.2, .9, K, { j: 1 }); }
    else if (o.tail === 'ground') tail(g, [bx + brx * .6, by, bx + brx + 3, by + 2.5, 31, fl - 1.4], bry * .7, .6, B);
    else if (o.tail === 'thin') { g.ln(bx + brx, by, bx + brx + 3, by + 3, B, { v: .3 }); g.ln(bx + brx + 3, by + 3, bx + brx + 5, by + 1, B, { j: 1, v: .3 }); }
    else if (o.tail === 'stub') g.e(bx + brx, by - bry * .5, 1.4, 1.1, B);
    if (o.tails) for (let i = 0; i < o.tails; i++) { const t = (i - (o.tails - 1) / 2) * .5; g.c(bx + brx * .7, by - 1, bx + brx + 4 + t * 2, by - 6 - t * 4 + (P.f % 2) * .5, 1, 1.9, B, { b: -.1 * (i % 2) }); g.e(bx + brx + 4.5 + t * 2, by - 7.2 - t * 4 + (P.f % 2) * .5, 1.6, 1.2, K, { j: 1 }); }
    // far legs
    const leg = (x, front, ob) => {
      const ky = by + bry * .2 + (fl - by) * .45, fx = x + (a ? (front ? -2.5 : 2) : 0) * (o.long ? 1.4 : 1);
      if (o.splay) { g.c(x, by + bry * .3, x + (front ? -1.5 : 1.5), fl - .6, lr, lr * .9, B, ob); g.e(x + (front ? -2.2 : .9), fl, lr * 1.2, .9, K, Object.assign({ j: 1 }, ob)); return; }
      g.c(x, by, x + (front ? .3 : 1.2), ky, lr * (front ? 1.1 : 1.45), lr, B, ob);
      g.c(x + (front ? .3 : 1.2), ky, fx, fl - .3, lr, lr * .8, B, Object.assign({ j: 1 }, ob)); g.e(fx - .7, fl, lr * 1.15, .9, K, Object.assign({ j: 1 }, ob));
      if (g.Z >= 32 && !o.shell) { const cc = ob && ob.b ? '#a89c84' : '#e4dac0', tx = fx - .7 - lr * 1.15; g.d(tx - .2, fl + .3, cc, 1); if (g.Z >= 40) g.d(tx + lr * .7, fl + .5, cc, 1); } // toe claws
    };
    leg(bx + brx * .55, false, far); leg(bx - brx * .45, true, far);
    if (o.wings) wing(g, bx - 1, by - bry * .8, o.wings, g.mat(L.k2 || shade(L.h, -10, -.05, -.12)), 'bat', P.f % 2 ? .55 : 1, -.3, B);
    // body
    g.e(bx, by, brx, bry, B, { r: o.tilt || 0 });
    if (o.shell) { g.e(bx + .5, by - bry * .45, brx * 1.05, bry * 1.05, g.mat(L.k || shade(L.h, 20, 0, .05))); g.ln(bx - brx * .5, by - bry * .3, bx + brx * .6, by - bry * .3, g.mat(L.k || shade(L.h, 20, -.1, -.15)), { v: -.2, j: 1 }); g.ln(bx, by - bry * 1.4, bx, by - .2, g.mat(shade(L.h, 20, -.1, -.15)), { v: -.2, j: 1 }); }
    if (o.belly) g.e(bx - brx * .25, by + bry * .45, brx * .6, bry * .45, K, { j: 1 });
    if (o.stripes) for (let i = 0; i < 3; i++) g.ln(bx - brx * .2 + i * 2.6, by - bry + .6, bx + i * 2.6 + .6, by - bry + 3, g.mat(L.k2 || '#1a1420'), { v: 0 });
    if (o.spikes) spikes(g, [bx - brx * .6, by - bry * .9, bx + brx * .8, by - bry * .6, bry * .3], o.spikes, g.mat(L.hc || shade(L.h, 0, -.1, -.15)), 4 + (brx > 9 ? 1 : 0));
    leg(bx + brx * .6, false, {}); leg(bx - brx * .5, true, {});
    // neck and head(s)
    const heads = mn(L.n || 1, 3), H = [];
    const HO = [[0, 1], [2.4, -4.6], [6.6, -6.2]]; for (let i = heads - 1; i >= 0; i--) H.push([hx + HO[i][0], hy + HO[i][1], i ? -.28 : 0]);
    for (const [x, y, b] of H) {
      if (o.neck) g.c(bx - brx * .6, by - bry * .4, x + 1, y + 1, o.neck, o.neck * .85, B, { b });
      g.e(x, y, hr, hr * (o.hrY || .92), B, { b });
      const sl = o.snout || 1, sx = x - hr * (.55 + .35 * sl), sy = y + hr * .25;
      g.e(sx, sy, hr * .5 * sl + .5, hr * .48, o.mz ? K : B, { j: 1, b });
      if (a) { g.e(sx - .3, sy + hr * .6, hr * .45 * sl + .3, hr * .32, mouth, { b }); g.c(x - hr * .3, y + hr * .55, sx - hr * .3 * sl, sy + hr * .95, hr * .28, hr * .22, B, { b }); g.d(sx - hr * .3 * sl, sy + hr * .3, '#f2eee0', 1); g.d(sx, sy + hr * .3, '#f2eee0', 1); }
      else g.d(sx - hr * .45 * sl, sy - .3, '#1a1018', 1);
      if (o.ears === 'point') g.q([x + hr * .05, y - hr * .55, x + hr * .35, y - hr * 1.65, x + hr * .9, y - hr * .45], B, { b: b - .05, d: .5 });
      else if (o.ears === 'round') g.e(x + hr * .45, y - hr * .8, hr * .4, hr * .38, B, { b });
      else if (o.ears === 'long') g.e(x + hr * 1, y - hr * 1.5, hr * .35, hr * 1.2, B, { r: .5, b });
      if (o.tusk) g.c(sx - hr * .1, sy + hr * .35, sx - hr * .4, sy - hr * .55, .6, .4, g.mat(o.tusk), {});
      if (o.horn) horns(g, x, y, hr, g.mat(L.hc || (o.horn === 3 ? '#7ad08a' : BONE)), o.horn === 3 ? 3 : o.horn - 1, o.horn !== 1 ? undefined : false);
      if (has(L, 'horns') && !o.horn) horns(g, x, y, hr * .9, g.mat(L.hc || BONE), 0);
      if (has(L, 'crown')) crown(g, x + .3, y - hr + .5, 1.8);
      if (o.mane) g.e(x + hr * .7, y + hr * .3, hr * .55, hr * 1.1, g.mat(L.k2 || shade(L.h, 0, 0, -.18)), { j: 0 });
      glowEye(g, x - hr * .3, y - hr * .2, has(L, 'glow') || L.e ? L.eye || L.a : L.eye || '#ffd84a');
    }
    if (has(L, 'flames')) { const f1 = g.mat('#ff7a2a', { em: 1 }), f2 = g.mat('#ffe070', { em: 1 }); flame(g, bx - 1, by - bry + .6, 3.2, 1.8, P, f1, f2); flame(g, bx + 3, by - bry + .9, 2.6, 1.5, P, f1, f2, 1); }
    if (has(L, 'frost')) { const ic = g.mat('#bfeaff'); g.q([bx - 2, by - bry + .4, bx - 1, by - bry - 2.6, bx, by - bry + .4], ic, { d: .8 }); g.q([bx + 1.5, by - bry + .6, bx + 2.8, by - bry - 1.8, bx + 3.4, by - bry + .6], ic, { d: .8 }); }
    if (o.qilin) { // flame mane down the neck, flame tail tuft, glowing scales (Claude Duet, 2026-12-15)
      const f1 = g.mat(L.a, { em: 1 }), f2 = g.mat(L.e === 'fire' ? '#ffe070' : '#ffffff', { em: 1 }), [qx, qy] = H[H.length - 1];
      for (let i = 0; i < 4; i++) { const t = i / 3, mx2 = qx + hr * .7 + (bx - brx * .5 - qx - hr * .7) * t, my2 = qy - hr * .1 + (by - bry - qy + hr * .1) * t; flame(g, mx2, my2 + 1, 2.6, 1.3, P, f1, f2, i); }
      flame(g, bx + brx + 4.5, by - 6.5 - (P.f % 2), 3, 1.6, P, f1, f2, 1);
      for (let i = 0; i < 5; i++) g.d(bx - brx * .55 + i * 2.5, by - bry * .15 + (i % 2) * 1.3, L.a, 1);
    }
    const h0 = H[H.length - 1];
    return { m: [h0[0] - hr * (1 + .35 * (o.snout || 1)), h0[1] + hr * .4], h: [h0[0] - hr * 1.2, h0[1] + hr * .6] };
  }
  const QV = {
    bear: { bx: 18, by: 19, brx: 9.4, bry: 6.4, hx: 7.6, hy: 16.8, hr: 4.1, lr: 2.3, ears: 'round', tail: 'stub', snout: .9, mz: 1, belly: 1 },
    boar: { bx: 18, by: 20, brx: 9, bry: 5.7, hx: 7.2, hy: 19.4, hr: 4, lr: 1.7, ears: 'point', tail: 'thin', snout: 1.25, tusk: BONE, spikes: 2.4 },
    cat: { bx: 18, by: 20.2, brx: 8.8, bry: 4.4, hx: 7, hy: 15.8, hr: 3.6, lr: 1.55, ears: 'point', tail: 'long', snout: .7, mz: 1, neck: 2.4 },
    deer: { bx: 19, by: 17.5, brx: 7.4, bry: 4.2, hx: 7.5, hy: 8.8, hr: 2.8, lr: 1.15, ears: 'point', tail: 'stub', snout: 1.3, neck: 1.9, long: 1, horn: 4 },
    horse: { bx: 18.5, by: 17, brx: 8, bry: 4.6, hx: 7.5, hy: 8.6, hr: 2.9, lr: 1.35, ears: 'point', tail: 'long', snout: 1.5, neck: 2.3, long: 1, mane: 1 },
    lizard: { bx: 17, by: 23.5, brx: 8.8, bry: 3.8, hx: 6, hy: 22, hr: 3.2, lr: 1.6, tail: 'ground', snout: 1.7, splay: 1, spikes: 1.8, low: 1, hrY: .72 },
    turtle: { bx: 17.5, by: 22, brx: 9.4, bry: 5.6, hx: 5.4, hy: 22, hr: 2.8, lr: 1.9, tail: 'stub', snout: .8, shell: 1, neck: 1.6, splay: 1, low: 1 },
    wolf: { bx: 18.5, by: 19.2, brx: 8, bry: 4.5, hx: 7.5, hy: 14.5, hr: 3.4, lr: 1.45, ears: 'point', tail: 'bushy', snout: 1.4, neck: 2.6, mz: 1 },
    fox: { bx: 18.5, by: 20.5, brx: 7, bry: 3.9, hx: 8, hy: 16, hr: 3.2, lr: 1.2, ears: 'point', tail: 'bushy', snout: 1.35, neck: 2.2, mz: 1 },
    rat: { bx: 19, by: 23.5, brx: 7.6, bry: 5, hx: 10, hy: 22.5, hr: 3.4, lr: 1.1, ears: 'round', tail: 'thin', snout: 1.4, low: 1 },
    weasel: { bx: 19, by: 24, brx: 9, bry: 3.6, hx: 8.5, hy: 21, hr: 2.9, lr: 1, ears: 'round', tail: 'bushy', snout: 1.1, neck: 2, low: 1 },
    hare: { bx: 19, by: 22.5, brx: 6.6, bry: 5.4, hx: 11, hy: 16.5, hr: 3.2, lr: 1.3, ears: 'long', tail: 'stub', snout: .8, mz: 1, neck: 2.2 }
  };
  function beast(g, L, P, R) {
    const v = QV[L.v] ? L.v : 'bear', o = Object.assign({}, QV[v]);
    o.brx += (R() - .5) * 1.2; o.bry += (R() - .5) * .8; o.hy += (R() - .5);
    if (v === 'cat' && (R() < .6 || has(L, 'stripes'))) o.stripes = 1;
    if (v === 'deer' && /qilin|unicorn/i.test(L.name)) { o.horn = 2; o.tail = 'long'; o.mane = 1; if (/qilin/i.test(L.name)) { o.qilin = 1; o.bry += .6; o.lr += .2; } }
    if (has(L, 'spikes') && !o.spikes) o.spikes = 2;
    if (has(L, 'wings')) o.wings = 9;
    if (L.n > 1) o.n = L.n;
    if (has(L, 'tails')) o.tails = L.v === 'fox' ? 5 : 3;
    return quad(g, L, P, R, o);
  }
  function canine(g, L, P, R) { if (!/wolf|fox/.test(L.v)) L.v = /fox/i.test(L.name) ? 'fox' : 'wolf'; return beast(g, L, P, R); }
  function rodent(g, L, P, R) { if (!/rat|weasel|hare/.test(L.v)) L.v = /weasel|ferret|stoat|mink/i.test(L.name) ? 'weasel' : /hare|rabbit/i.test(L.name) ? 'hare' : 'rat'; return beast(g, L, P, R); }

  // a chain of tapered capsules along a path; breaks every `seg` steps to show segments
  function body(g, pts, r0, r1, m, seg, b) {
    const n = pts.length / 2 - 1; for (let i = 0; i < n; i++) g.c(pts[i * 2], pts[i * 2 + 1], pts[i * 2 + 2], pts[i * 2 + 3], r0 + (r1 - r0) * i / n, r0 + (r1 - r0) * (i + 1) / n, m, { j: i > 0 && !(seg && i % seg === 0), b: b || 0 });
  }
  function serpent(g, L, P, R) {
    const v = L.v || 'snake', B = g.mat(L.h), K = g.mat(L.k || shade(L.h, 18, -.1, .2)), a = P.a, w = P.f % 2 ? .6 : 0;
    if (v === 'worm') {
      const hx = a ? 6.5 : 8.5, hy = a ? 10.5 : 11.5, pts = [31, 30, 26, 29, 21, 26 + w, 16.5, 21, 13, 16, hx + 2.5, hy + 2];
      body(g, pts, 1.8, 5.4, B, 1);
      const mr = a ? 4.6 : 4; g.e(hx, hy, mr * .7, mr, B, { r: -.4 }); g.e(hx - 1.2, hy - .2, mr * .45, mr * .75, g.mat('#3a0c18'), { r: -.4 });
      for (let i = 0; i < 5; i++) { const t = -1.1 + i * .55; g.d(hx - 1.2 + cos(t) * mr * .55 - .4, hy + sin(t) * mr * .7, '#f4efe0', 1); }
      if (has(L, 'glow') || L.e) g.d(hx + 2.2, hy - 2.5, L.a, 1);
      return { m: [hx - 2, hy], h: [hx - 2, hy] };
    }
    if (v === 'eel') {
      const hx = a ? 4.5 : 6, hy = 13, pts = [hx + 2, hy, 11, 12 + w, 16, 15 - w, 21, 17 + w, 26, 15, 30, 12 - w];
      body(g, pts, 3, .8, B, 0); g.q([12, 10, 16, 9.5, 20, 13.5, 15, 13], K, { b: -.1 }); g.e(hx, hy, 3.2, 2.6, B);
      if (a) g.e(hx - 1.6, hy + 1.2, 1.8, 1, g.mat('#4a1424'));
      glowEye(g, hx - .8, hy - .8, L.eye || L.a); return { m: [hx - 3, hy + 1], h: [hx - 3, hy + 1] };
    }
    // coiled snake (hood for cobras); the head rises on the left
    const hx = a ? 5 : 7.5 + w * .5, hy = a ? 10.5 : 9.5;
    const pts = [29, 29.2, 24, 29.6, 17, 29.4, 11.5, 27.8, 11, 25, 15, 23.4, 21, 23.6, 24.5, 21.5, 22.5, 18.4, 17.5, 17.2, 13.2, 15.2, hx + 3.2, hy + 2.6];
    body(g, pts.slice(0, 14), .7, 3.1, B, 0); body(g, pts.slice(12), 3.1, 2.2, B, 0);
    g.c(19, 25.5, 15, 25.3, 1.3, 1.3, K, { j: 1 });
    if (has(L, 'hood')) g.e(hx + 3.2, hy + 3.2, 2.6, 4, B, { b: -.1 });
    g.e(hx, hy, 3.4, 2.4, B, { r: .15 }); g.e(hx - 2.3, hy + .6, 1.8, 1.4, B, { j: 1 });
    if (a) { g.e(hx - 2.3, hy + 2.3, 2, 1.1, g.mat('#4a1424')); g.d(hx - 3, hy + 1.6, '#f4efe0', 1); g.d(hx - 2, hy + 1.6, '#f4efe0', 1); }
    else if (P.f % 2 === 0) { g.d(hx - 5, hy + 1.2, '#e03050', 2, 1); g.d(hx - 6, hy + .4, '#e03050', 1); }
    if (has(L, 'horns')) horns(g, hx, hy, 2.6, g.mat(L.hc || BONE), 0);
    glowEye(g, hx - .8, hy - .9, L.eye || (L.e ? L.a : '#ffd040'));
    return { m: [hx - 4, hy + 1], h: [hx - 4, hy + 1] };
  }

  function dragon(g, L, P, R) {
    const v = L.v || 'winged', B = g.mat(L.h), K = g.mat(L.k || shade(L.h, 20, -.1, .18)), HC = g.mat(L.hc || BONE), a = P.a, mouth = g.mat('#4a1424'), up = P.f % 2 ? .5 : 1;
    const head = (x, y, r, b, horn) => {
      g.e(x, y, r, r * .8, B, { b }); g.e(x - r * 1.05, y + r * .3, r * .9, r * .42, B, { j: 1, b });
      if (a) { g.c(x - r * .2, y + r * .55, x - r * 1.8, y + r * 1.35, r * .32, r * .2, B, { b }); g.e(x - r * 1.2, y + r * .85, r * .7, r * .3, mouth, { b }); g.d(x - r * 1.6, y + r * .5, '#f4efe0', 1); }
      if (horn !== false) horns(g, x, y, r, HC, v === 'long' ? 3 : 0);
      g.d(x - r * 1.75, y + r * .05, '#140c14', 1);
      glowEye(g, x - r * .25, y - r * .2, L.eye || L.a);
    };
    if (v === 'long') {
      const w = P.f % 2 ? 1 : 0, hx = a ? 5.5 : 7, hy = a ? 9.5 : 9, pts = cr([31, 22 + w, 29, 16, 26, 12.5 - w * .5, 22.5, 14, 19.5, 19.5 + w * .5, 15.5, 20.5, 12.5, 16, hx + 3, hy + 1.5], 3);
      if (has(L, 'wings')) wing(g, 20, 15, 11, g.mat(L.k2 || shade(L.h, -10, 0, -.1)), 'bat', up, -.3, B);
      body(g, pts, .7, 3, B, 0); for (let q = 2; q < 20; q += 1) g.d(pts[q * 2] - .5, pts[q * 2 + 1] + 1.6, shade(L.h, 20, -.1, .22), 1);
      for (const q of [10, 16]) { const x = pts[q * 2], y = pts[q * 2 + 1]; g.c(x, y + 1, x - 1.6, y + 4, 1, .8, B); g.d(x - 2.6, y + 4.2, '#f4efe0', 1); }
      for (let q = 2; q < 18; q += 3) { const x = pts[q * 2], y = pts[q * 2 + 1]; g.q([x - 1, y - 1.6, x + .4, y - 4.2, x + 1.4, y - 1.4], g.mat(L.k2 || shade(L.h, 0, -.1, -.12)), { d: .5 }); }
      head(hx, hy, 3, 0, !/jiao|flood|carp/i.test(L.name));
      g.ln(hx - 4.5, hy + 1.6, hx - 6.5, hy + 4, g.mat(L.k2 || L.a), { v: .6 });
      return { m: [hx - 5.5, hy + 1.5], h: [hx - 5.5, hy + 1.5] };
    }
    if (v === 'hydra') {
      const n = mx(3, mn(L.n || 3, 7));
      tail(g, [24, 23, 29, 26, 31, 22], 2.6, .6, B);
      g.c(22, 22, 23, 29.3, 2.4, 2, B, { b: -.35 }); g.c(14, 22, 13, 29.3, 2.4, 2, B, { b: -.35 });
      g.e(19, 21, 8.4, 6.2, B); g.e(17, 24.5, 6, 3, K, { j: 1 });
      g.c(21, 23, 21.5, 29.3, 2.6, 2.2, B); g.c(14.5, 23, a ? 12 : 13.5, 29.3, 2.6, 2.2, B);
      const hs = []; for (let i = 0; i < n; i++) { const t = n === 1 ? .5 : i / (n - 1), an = (-168 + t * 118) * PI / 180, rr = (n > 4 ? 10.5 : 9.5) + (i % 2) * 2.6; hs.push([17 + cos(an) * rr - (a ? 1.4 : 0), 17.5 + sin(an) * rr, t]); }
      hs.sort((p, q) => q[2] - p[2]);
      for (const [x, y, t] of hs) { g.c(17, 18.5, x + 1.6, y + .9, 1.7, 1.15, B, { b: -.3 * t }); head(x, y, n > 4 ? 2 : 2.4, -.3 * t, false); }
      const hd = hs.reduce((p, q) => q[0] < p[0] ? q : p);
      return { m: [hd[0] - 3, hd[1] + 1], h: [hd[0] - 3, hd[1] + 1] };
    }
    const winged = v !== 'wyrm' && !(L.f.length && has(L, 'nowings')), hx = a ? 5 : 6.5, hy = a ? 10 : 9;
    if (winged) wing(g, 19, 14.5, 13, g.mat(L.k2 || shade(L.h, -8, 0, -.1)), 'bat', up, -.3, B);
    tail(g, [24, 20, 29, 23, 31, 28 - (P.f % 2), 27, 29.5], 2.6, .7, B);
    g.c(23, 20, 24.5, 25, 2.6, 2.2, B, { b: -.35 }); g.c(24.5, 25, 23, 29.4, 2.2, 1.6, B, { b: -.35, j: 1 }); g.c(13.5, 21, 12.5, 29.4, 1.8, 1.5, B, { b: -.35 });
    g.e(18, 19.5, 7.6, 5, B, { r: -.15 }); g.e(16, 22.6, 5.4, 2.4, K, { j: 1 });
    g.c(12.5, 17, hx + 2.5, hy + 1.6, 2.8, 1.8, B); g.c(12.8, 18.5, hx + 3, hy + 3, 1.5, 1, K, { j: 1 });
    spikes(g, [hx + 4, hy - 1, 26, 17, 0], 1.9, g.mat(L.k2 || shade(L.h, 0, -.1, -.15)), 5);
    if (winged) wing(g, 17, 15, 12, g.mat(L.k2 || shade(L.h, -8, 0, -.06)), 'bat', up * .85, 0, B);
    g.c(22, 21, 24, 25.5, 2.8, 2.3, B); g.c(24, 25.5, 22, 29.4, 2.3, 1.8, B, { j: 1 }); g.e(21, 29.7, 2.2, 1, K, { j: 1 });
    g.c(14.5, 21, a ? 10 : 12, 29.3, 2, 1.6, B); g.e((a ? 10 : 12) - 1, 29.7, 2, .9, K, { j: 1 });
    head(hx, hy, 3.2, 0);
    if (has(L, 'flames') || L.e === 'fire' && a) { const f1 = g.mat('#ff7a2a', { em: 1 }); g.e(hx - 6.5, hy + 2.5, 2, 1.3, f1); }
    return { m: [hx - 5.5, hy + 1.6], h: [hx - 5.5, hy + 1.6] };
  }

  function bird(g, L, P, R) {
    const v = L.v || 'crow', B = g.mat(L.h), K = g.mat(L.k || shade(L.h, 15, -.1, .18)), A = g.mat(L.a, { em: 1 }), a = P.a, up = P.f % 2 ? .25 : 1;
    const fire = v === 'phoenix', bat = v === 'bat', WK = fire ? g.mat(L.a, { em: 1 }) : bat ? g.mat(L.k2 || shade(L.h, -10, 0, -.12)) : B;
    const bx = 16.5, by = a ? 15 : 14.5, hx = a ? 7.8 : 9.5, hy = a ? 12.5 : 11.4, kind = bat ? 'bat' : fire ? 'flame' : 'feather';
    wing(g, bx + 1, by - 1.2, 14, WK, kind, up, -.32, K);
    // tail
    if (fire) { const f2 = g.mat('#ffe070', { em: 1 }); for (let i = 0; i < 3; i++) g.c(bx + 4, by + 1, 29 - i, by + 6 + i * 3 - (P.f % 2), 1.6, .6, i === 1 ? f2 : A); }
    else if (!bat) g.q([bx + 3.5, by, 29, by + 3.5 + (v === 'crane' ? 0 : 1.5), 28.5, by + 6, bx + 3, by + 3.4], v === 'crane' ? g.mat('#2a2430') : B, { d: .4 });
    // legs tucked
    g.ln(bx + 1, by + 3.5, bx + 3, by + 7, g.mat('#d0a040'), { v: .3 }); g.ln(bx - .5, by + 3.8, bx + 1, by + 7.4, g.mat('#d0a040'), { v: .4 });
    g.e(bx, by, 6.4, 4.2, B, { r: -.15 }); g.e(bx - 2, by + 1.5, 3.6, 2.4, K, { j: 1 });
    if (v === 'crane') g.c(bx - 4, by - 1, hx + 1.5, hy + 1, 1.3, 1, B);
    g.e(hx, hy, bat ? 2.7 : 3, bat ? 2.5 : 2.8, B);
    const bk = g.mat(v === 'crane' ? '#e05040' : fire ? '#ffd040' : '#e8c050');
    if (bat) { g.q([hx - .5, hy - 1.6, hx + .4, hy - 5, hx + 1.8, hy - 1.4], B, { d: .5 }); g.e(hx - 2.4, hy + .6, 1.3, 1, B, { j: 1 }); if (a) g.d(hx - 3, hy + 1.6, '#f4efe0', 1); }
    else if (a) { g.q([hx - 2, hy - .6, hx - 6.5, hy + .2, hx - 2, hy + .8], bk, { d: .7 }); g.q([hx - 2, hy + 1.1, hx - 5.5, hy + 2.6, hx - 2, hy + 2], bk, { d: .3 }); }
    else g.q([hx - 2, hy - .6, hx - (v === 'crane' ? 7 : 6), hy + .8, hx - 2, hy + 1.8], bk, { d: .6 });
    if (v === 'crane' || v === 'phoenix' || has(L, 'crest')) for (let i = 0; i < 3; i++) g.c(hx + .6, hy - 2, hx + 2 + i * 1.3, hy - 4.8 + i * .9, .55, .45, v === 'crane' ? g.mat('#e03040') : A, { j: i > 0 });
    if (has(L, 'crown')) crown(g, hx + .2, hy - 2.2, 1.8);
    wing(g, bx - 1, by - .8, 13, WK, kind, up * .9, 0, K);
    glowEye(g, hx - 1, hy - .5, L.eye || (fire || has(L, 'glow') ? '#fff4c0' : '#ffe14a'));
    return { m: [hx - 5, hy + .8], h: [hx - 4, hy + .8] };
  }

  function insect(g, L, P, R) {
    const v = L.v || 'beetle', B = g.mat(L.h), K = g.mat(L.k || shade(L.h, -15, 0, -.12)), A = g.mat(L.a, { em: 1 }), a = P.a, LG = g.mat(L.k2 || shade(L.h, -10, -.05, -.2));
    const legs = (pts, b) => { for (const [x, y, kx, ky, fx, fy] of pts) { g.ln(x, y, kx, ky, LG, { v: b ? -.3 : .4 }); g.ln(kx, ky, fx, fy, LG, { j: 1, v: b ? -.5 : .2 }); } };
    const eyes = (x, y, n) => { for (let i = 0; i < n; i++) g.d(x + (i % 2) * 1.4, y - (i >> 1) * 1.2, L.eye || L.a, 1); };
    if (v === 'spider') {
      const lift = a ? 7 : 0, w = P.f % 2 ? .6 : 0;
      legs([[15, 21, 11 - lift * .3, 14 - lift * .6, 6 - lift * .4, 29.5 - lift], [16, 21, 13, 14.5, 10, 29.6], [18, 21, 20, 13.5, 24, 29.6], [19, 21, 24, 14, 29, 29.4]], 1);
      g.e(22, 19 + w * .3, 6.6, 5.8, B); g.e(23, 17.5, 2.6, 2.2, A, {});
      g.e(13, 21.5, 4.2, 3.4, K);
      legs([[13, 22, 9 - lift * .4, 15.5 - lift * .5, 4 - lift * .3, 29.5 - lift * 1.1], [14.5, 22.5, 11.5, 16, 8, 29.7], [16, 22.5, 18.5, 16, 21.5, 29.8], [17, 22, 22, 16.5, 27, 29.6]], 0);
      g.c(10.2, 23, 9.2 - (a ? 1 : 0), 25.5, .8, .6, LG); eyes(10, 20.5, 4);
      return { m: [8.5, 24], h: [6, 22] };
    }
    if (v === 'centipede') {
      const w = P.f % 2 ? .7 : 0, hx = a ? 5 : 7, hy = a ? 8 : 9, pts = [30, 29, 25, 28.5 - w, 20, 27 + w, 15.5, 24, 13, 19, 11, 14, hx + 1.4, hy + 1.6];
      for (let i = 0; i < pts.length / 2 - 1; i++) { const x = pts[i * 2], y = pts[i * 2 + 1]; g.ln(x, y, x - 1.2, y + 3.4, LG, { v: -.2 }); g.ln(x, y, x + 1.8, y + 3, LG, { v: .2 }); }
      body(g, pts, 1.6, 2.6, B, 1);
      g.e(hx, hy, 2.6, 2.2, K); g.ln(hx - 1, hy - 1.5, hx - 4, hy - 4.5, LG, { v: .5 }); g.ln(hx - 2, hy + 1.6, hx - 3.6, hy + 3, g.mat(L.a), { v: .7 }); eyes(hx - 1.4, hy - .4, 1);
      return { m: [hx - 3, hy + 2], h: [hx - 3, hy + 2] };
    }
    if (v === 'mantis') {
      const ab = g.mat(L.h), sc = a ? [[12, 13, 5, 11, 2.5, 18]] : [[12, 13, 8, 18.5, 8.5, 11.5]];
      g.ln(16, 22, 13, 25, LG); g.ln(13, 25, 11.5, 29.6, LG, { j: 1 }); g.ln(18, 22, 22, 25, LG); g.ln(22, 25, 24, 29.6, LG, { j: 1 });
      wing(g, 15, 18, 10, g.mat('#c8e8f0', { a: .6 }), 'bug', .3, -.1);
      g.e(21, 23, 5.8, 2.8, ab, { r: .35 }); g.c(15, 21, 12, 13.5, 1.7, 1.4, ab);
      g.ln(15, 22, 14, 25.5, LG); g.ln(14, 25.5, 15.5, 29.6, LG, { j: 1 });
      for (const [sx, sy, ex, ey, tx, ty] of sc) { g.c(sx, sy, ex, ey, 1.2, .9, K); g.c(ex, ey, tx, ty, .9, .5, K, { j: 1 }); g.d(tx - .2, ty, '#f0f0e0', 1); }
      g.q([9, 8.5, 13.2, 7.5, 12.4, 12, 10, 11.5], B, { d: .6 }); g.ln(10.5, 8, 8, 4, LG, { v: .5 }); g.ln(12, 7.8, 13, 3.8, LG, { v: .3 });
      eyes(9.6, 9.2, 1); return { m: [9.5, 11], h: sc[0].slice(4) };
    }
    if (v === 'crab') { // wide shell, two pincers held up front, eyes on stalks (Claude Duet, 2026-12-15 redraw)
      const cx = 18, cy = 21.5, op = a ? 2.2 : .7, D = g.mat(L.k || shade(L.h, 10, 0, -.2));
      const claw = (sx, sy, px, py, s, an, ob) => {
        const u0 = cos(an), u1 = sin(an), n0 = sin(an), n1 = -cos(an), Q = (f, b) => [px + (u0 * f + n0 * b) * s, py + (u1 * f + n1 * b) * s];
        g.c(sx, sy, px - u0 * 2 * s, py - u1 * 2 * s, 1.4 * s, 1.15 * s, B, ob); g.e(px, py, 2.7 * s, 2.7 * s, B, ob);
        g.q([...Q(1.2, -1.6), ...Q(6, -1.3 - op), ...Q(5.4, -.1 - op * .25), ...Q(1.6, .1)], B, Object.assign({ j: 1, d: .7 }, ob));
        g.q([...Q(1.2, .7), ...Q(4.8, 1.4 + op * .5), ...Q(1.4, 2)], D, Object.assign({ j: 1, d: .4 }, ob));
        const t = Q(5.8, -1.2 - op); g.d(t[0], t[1], '#f4f0d8', 1);
      };
      for (let i = 0; i < 3; i++) { const x = cx + 2.5 + i * 2.4; g.c(x, cy + 1, x + 3.2, cy - 1 + i * .4, .9, .8, LG, { b: -.35 }); g.c(x + 3.2, cy - 1 + i * .4, x + 4.2, 29.8, .8, .45, LG, { b: -.35, j: 1 }); }
      claw(cx - 1, cy - 3, a ? 10 : 11.5, a ? cy - 11 : cy - 9.5, .75, PI + (a ? .7 : 1), { b: -.35 });
      g.e(cx, cy, 9.6, 5.2, B); g.e(cx - 1.2, cy - 2.3, 6.4, 2, B, { b: .28, j: 1 }); g.e(cx, cy + 3.1, 8, 1.7, D, { j: 1 });
      g.ln(cx - 8.6, cy + .2, cx - 6.4, cy + .6, D, { v: 0 }); g.e(cx + 6, cy - 1.6, 1.4, .9, B, { b: .2, j: 1 }); g.e(cx - 5.5, cy - 2.2, 1.1, .8, B, { b: .25, j: 1 });
      if (L.e || has(L, 'glow')) { g.d(cx + 1, cy - 1, L.a, 1); g.d(cx + 4, cy, L.a, 1); }
      g.ln(cx - 5, cy - 4, cx - 5.6, cy - 8.4, LG, { v: .3 }); g.ln(cx - 2.2, cy - 4.6, cx - 2.4, cy - 9, LG, { v: .2 });
      g.d(cx - 6.2, cy - 9.4, '#140c18', 2, 2); g.d(cx - 3, cy - 10, '#140c18', 2, 2); g.d(cx - 6.2, cy - 9.4, L.eye || '#ffe060', 1); g.d(cx - 3, cy - 10, L.eye || '#ffe060', 1);
      for (let i = 0; i < 3; i++) { const x = cx - 2 + i * 3; g.c(x, cy + 3, x + 2, cy + 5, 1, .9, LG); g.c(x + 2, cy + 5, x + 1, 29.8, .9, .5, LG, { j: 1 }); }
      const px = a ? 5 : 7, py = a ? cy - 7.5 : cy - 5.5; claw(cx - 6, cy, px, py, 1.05, PI + (a ? .35 : .65), {});
      return { m: [cx - 7, cy - 2], h: [px - 6, py - 1] };
    }
    if (v === 'scorpion') {
      const cx = 18, cy = 25, ty = P.f % 2 ? .6 : 0, clx = a ? 4.5 : 7, cly = a ? cy - 7 : cy - 3, open = a ? 1.6 : .4;
      legs([[cx + 2, cy, cx + 6, cy - 3, cx + 8.5, 29.7], [cx + 4, cy, cx + 9, cy - 2, cx + 11, 29.5]], 1);
      body(g, [cx + 6, cy, 28, cy - 3, 29, 14 + ty, 24.5, 9 + ty], 2, 1.2, B, 1); g.q([24.5, 8 + ty, 21, 9.5 + ty, 24, 10.5 + ty], g.mat(L.a), { d: .8 });
      g.e(cx, cy, 7, 3.4, B); g.e(cx - 1, cy + 2, 5, 1.6, K, { j: 1 });
      legs([[cx - 2, cy + 1, cx - 2, cy + 3, cx - 4, 29.7], [cx + 1, cy + 1.5, cx + 2.5, cy + 3.5, cx + 1, 29.8]], 0);
      g.c(cx - 5, cy - 1, clx + 3, cly + 1.5, 1.3, 1.2, B); g.e(clx + 1, cly, 3.2, 2.2, B, { r: -.3 }); g.c(clx - .5, cly - .6, clx - 3, cly - 1.2 - open, 1, .5, B, { j: 1 }); g.c(clx - .5, cly + 1, clx - 2.6, cly + 1.4 + open * .4, .8, .4, K);
      eyes(cx - 6, cy - 1.6, 2);
      return { m: [cx - 7, cy - 1], h: [clx - 3, cly] };
    }
    if (v === 'moth' || v === 'fly') {
      const up = P.f % 2 ? .3 : 1, wm = g.mat(L.k2 || L.h, v === 'fly' ? { a: .55 } : {});
      if (v === 'moth') { wing(g, 16, 14, 13, wm, 'bug', up, -.3); }
      g.c(14, 13, 23, 18, 2.8, 2, B); for (let i = 0; i < 3; i++) g.ln(17 + i * 2, 13.5 + i * 1.2, 16 + i * 2, 17 + i * 1.2, K, { v: 0 });
      g.e(11, 12, 2.6, 2.4, K); g.ln(10, 10, 7, 5, LG, { v: .5 }); g.ln(11, 10, 12, 5, LG, { v: .3 });
      wing(g, 15, 13, v === 'moth' ? 12 : 9, wm, 'bug', up * .9, 0);
      if (v === 'moth') { g.d(19.5, 10 - up * 3, L.a, 2, 2); }
      legs([[13, 15, 11, 18, 9.5, 20.5], [15, 16, 15, 19.5, 13.5, 21.5]], 0);
      eyes(9.5, 12, 1); return { m: [8.5, 13], h: [8.5, 13] };
    }
    // beetle, wasp, tick
    const wasp = v === 'wasp', bx = 19, by = wasp ? 18 : 22;
    legs([[17, by + 1, 15, by + 4, 13.5, 29.7], [21, by + 1, 23, by + 4, 25, 29.7]], 1);
    if (wasp) wing(g, 17, by - 3, 11, g.mat('#d0f0ff', { a: .55 }), 'bug', P.f % 2 ? .4 : 1, -.2);
    g.e(bx, by, wasp ? 6 : 7.6, wasp ? 4.4 : 5.2, B);
    if (!wasp) { g.ln(bx - 6, by - .5, bx + 7, by - .5, K, { v: -.3 }); g.d(bx - 3, by - 3.2, '#ffffff', 1); }
    else { for (let i = 0; i < 3; i++) g.ln(bx - 2 + i * 2.4, by - 4, bx - 2 + i * 2.4, by + 4, g.mat(L.k2 || '#2a2020'), { v: 0 }); g.q([bx + 5.6, by + 1.5, bx + 9, by + 4, bx + 5, by + 3.4], g.mat('#2a2020')); }
    g.e(bx - 7.5, by + (wasp ? 0 : .5), 3.2, 3, K);
    g.e(bx - 10.5, by + .5, 2.4, 2.2, B);
    if (has(L, 'horns')) g.c(bx - 11, by - .5, bx - 13.5, by - 5, .8, .4, K);
    legs([[bx - 7, by + 2, bx - 9.5, by + 4.5, bx - 11, 29.7], [bx - 5, by + 2, bx - 4.5, by + 5, bx - 6, 29.8], [bx - 1, by + 3, bx + 1.5, by + 6, bx + 3, 29.8]], 0);
    if (a) { g.ln(bx - 12, by + 1, bx - 14.5, by - .6, LG, { v: .5 }); g.ln(bx - 12, by + 2, bx - 14.5, by + 3.4, LG, { v: .2 }); }
    g.ln(bx - 11, by - 1, bx - 13, by - 4.5, LG, { v: .5 }); eyes(bx - 11.5, by, 1);
    if (wasp) wing(g, 16, by - 3, 10, g.mat('#d0f0ff', { a: .55 }), 'bug', P.f % 2 ? .35 : .9, 0);
    return { m: [bx - 13, by + 1], h: [bx - 13, by + 1] };
  }

  function swarm(g, L, P, R) {
    const v = L.v || 'bug', B = g.mat(L.h), A = g.mat(L.a, { em: 1 }), n = 6 + flo(g.Z / 8), W2 = g.mat(L.k2 || '#dfe8f0', { a: .7 });
    const r2 = rng(hash(L.name) + 5);
    if (v === 'bat') { // a few readable bats with scalloped wings, not a cloud of specks (Claude Duet, 2026-12-15 redraw)
      const spots = [[9, 10], [21.5, 8], [15, 16.5], [26, 15.5], [7, 22.5], [20.5, 23]], nb = mn(spots.length, 4 + flo(g.Z / 16));
      for (let i = 0; i < nb; i++) {
        const x = spots[i][0] + (r2() - .5) * 2 - (P.a ? 3 : 0), y = spots[i][1] + (r2() - .5) * 1.5 + ((P.f + i) % 2 ? .7 : -.5), s = 2 + r2() * .6, up = (i + P.f) % 2, wy = up ? -1.7 : .5;
        for (const d of [-1, 1]) g.q([x + d * .5 * s, y - .35 * s, x + d * 1.5 * s, y + (wy - .5) * s, x + d * 2.7 * s, y + wy * s, x + d * 2.3 * s, y + .75 * s, x + d * 1.6 * s, y + .35 * s, x + d * 1.05 * s, y + .85 * s, x + d * .5 * s, y + .55 * s], B, { d: d < 0 ? .32 : .12 });
        g.e(x, y + .1 * s, .55 * s, .7 * s, B); g.q([x - .5 * s, y - .35 * s, x - .45 * s, y - 1.05 * s, x - .1 * s, y - .45 * s], B, { j: 1 }); g.q([x + .5 * s, y - .35 * s, x + .45 * s, y - 1.05 * s, x + .1 * s, y - .45 * s], B, { j: 1 });
        g.d(x - .45 * s, y - .1 * s, L.eye || L.a || '#ff4040', 1); g.d(x + .25 * s, y - .1 * s, L.eye || L.a || '#ff4040', 1);
      }
      return { m: [6, 15], h: [6, 15] };
    }
    if (v === 'bird') { // a small flock of birds (pigeons, crows): body, head, beak, flapping wing (Claude Duet, 2026-12-25)
      const spots = [[10, 11], [22, 9], [15.5, 17], [26, 16.5], [8, 23], [20, 24]], nb = mn(spots.length, 4 + flo(g.Z / 16)), K = g.mat(L.k || shade(L.h, 0, 0, -.12)), Bk = g.mat(L.k2 || '#c8b070');
      for (let i = 0; i < nb; i++) {
        const x = spots[i][0] + (r2() - .5) * 2 - (P.a ? 3 : 0), y = spots[i][1] + (r2() - .5) * 1.5 + ((P.f + i) % 2 ? .6 : -.4), s = 1.9 + r2() * .5, up = (i + P.f) % 2;
        g.q([x + .9 * s, y - .1 * s, x + 2.3 * s, y - .5 * s, x + 2.2 * s, y + .45 * s], K, { d: .2 });
        g.e(x, y, 1.25 * s, .78 * s, B);
        g.q(up ? [x - .4 * s, y - .3 * s, x + .3 * s, y - 2.1 * s, x + 1.1 * s, y - .2 * s] : [x - .4 * s, y + .1 * s, x + .4 * s, y + 1.6 * s, x + 1.1 * s, y + .1 * s], K, { d: .25 });
        g.e(x - 1.15 * s, y - .5 * s, .55 * s, .55 * s, B);
        g.q([x - 1.6 * s, y - .6 * s, x - 2.3 * s, y - .35 * s, x - 1.6 * s, y - .2 * s], Bk, { j: 1 });
        g.d(x - 1.3 * s, y - .65 * s, L.eye || L.a || '#ff4040', 1);
      }
      return { m: [6, 11], h: [6, 11] };
    }
    if (v === 'roach') { // a few roaches that read as bugs: legs, a head and feelers, a split shell, spread out (Claude Duet, 2026-12-25)
      const spots = [[11, 12], [23, 11], [16.5, 18.5], [26, 19], [8, 24], [20, 25]], nb = mn(spots.length, 4 + flo(g.Z / 16));
      for (let i = 0; i < nb; i++) {
        const x = spots[i][0] + (r2() - .5) * 2 - (P.a ? 3 : 0), y = spots[i][1] + (r2() - .5) * 1.2, s = 1.9 + r2() * .5;
          const K = g.mat(shade(L.h, 0, 0, -.2)), st = (i + P.f) % 2 ? .35 : -.35;
          for (const lx of [-.7, 0, .7]) { g.ln(x + lx * s, y + .3 * s, x + (lx - .4 + st * .4) * s, y + 1.1 * s, K); g.ln(x + lx * s, y - .3 * s, x + (lx - .4 - st * .4) * s, y - 1.0 * s, K); }
          g.e(x, y, 1.25 * s, .62 * s, B); g.ln(x - .3 * s, y, x + 1.1 * s, y, K);
          g.e(x - 1.25 * s, y, .38 * s, .35 * s, K); g.ln(x - 1.5 * s, y - .15 * s, x - 2.4 * s, y - .8 * s + st * .3, K); g.ln(x - 1.5 * s, y + .1 * s, x - 2.5 * s, y + .2 * s - st * .3, K);
          if (L.e || has(L, 'glow')) g.d(x + .2, y - .2, L.a, 1);
      }
      return { m: [6, 17], h: [6, 17] };
    }
    for (let i = 0; i < n; i++) {
      const t = r2() * PI * 2, rr = sqrt(r2()), x = 16 + cos(t) * rr * 10 - (P.a ? 4 * (1 - rr) : 0), y = 17 + sin(t) * rr * 7.5 + ((P.f + i) % 2 ? .8 : -.4), s = 1.9 + r2() * .7;
      if (v === 'mote') { g.e(x, y, .9 * s, .9 * s, A); continue; }
      if (v === 'bat') continue;
      g.e(x, y, 1.1 * s, .75 * s, B); g.e(x + .5, y - .9 * s, .8 * s, .45 * s, W2, { r: (i + P.f) % 2 ? -.6 : .4 });
      if (L.e || has(L, 'glow')) g.d(x - .9, y, L.a, 1);
    }
    return { m: [6, 17], h: [6, 17] };
  }

  function ooze(g, L, P, R) {
    const v = L.v || 'slime', B = g.mat(L.h, { a: v === 'tar' ? 1 : .88 }), K = g.mat(L.k || shade(L.h, 10, 0, .12), { a: .9 }), A = g.mat(L.a, { em: 1 }), a = P.a, sq = P.f % 2 ? .5 : 0;
    const flat = v === 'pit', h = flat ? 6 : 9 + R() * 2 - sq + (a ? 1.5 : 0);
    g.e(16, 30 - h * .55, 12.5 + sq * .6, h * .72, B);
    if (!flat) g.e(15 - (a ? 1.5 : 0), 30 - h * 1.05, 7, h * .55, B, { j: 1 });
    if (a) g.c(10, 24 - h * .3, 3.5, 22 - h * .2, 3, 2, B, { j: 1 });
    for (let i = 0; i < 3; i++) g.c(8 + i * 7 + R() * 2, 28 - h * .9 + i % 2 * 2, 8.5 + i * 7, 30, .8, 1.2, K, { j: 1 });
    if (has(L, 'core')) g.e(17.5, 30 - h * .55, 2, 2, A);
    if (has(L, 'debris')) { g.r(20, 30 - h * .7, 2.6, 1.8, g.mat(DMET), {}); g.e(11, 30 - h * .4, 1.4, 1.2, g.mat(BONE)); }
    g.d(10, 30 - h * 1.3, '#ffffff', 1); g.d(11, 30 - h * 1.4, '#ffffff', 1); g.d(9, 30 - h * 1.05, '#ffffff', 1);
    const ey = 30 - h * 1.05, ex = 11 - (a ? 1.5 : 0);
    if (v !== 'pit') { g.d(ex, ey, '#140c18', g.es + 1, g.es + 1); g.d(ex + 3, ey, '#140c18', g.es + 1, g.es + 1); g.d(ex, ey, has(L, 'glow') ? L.a : '#ffffff', 1); g.d(ex + 3, ey, has(L, 'glow') ? L.a : '#ffffff', 1); }
    return { m: [ex - 2, ey + 2], h: [a ? 3 : 6, 22] };
  }

  function ghost(g, L, P, R) {
    const v = L.v || 'ghost', B = g.mat(L.h, { a: .82, fy: .5 }), K = g.mat(L.k || shade(L.h, 15, 0, -.14), { a: .82, fy: .5 }), A = g.mat(L.a, { em: 1 }), a = P.a, w = P.f % 2 ? 1 : 0;
    if (v === 'wisp') { g.e(16, 15, 4.5, 4.5, A); g.e(16, 15, 2.5, 2.5, g.mat('#ffffff', { em: 1 })); tail(g, [18, 18, 21, 22 + w, 19 + w, 26], 2.5, .5, g.mat(L.a, { em: 1, a: .7 })); return { m: [12, 15], h: [12, 15] }; }
    if (v === 'paper' || v === 'banner') {
      const pm = g.mat(L.h); g.q(v === 'paper' ? [11, 6 + w, 20, 5, 21, 26 - w, 12, 27] : [10, 4, 24, 4, 24, 26 + w, 17, 22, 10, 26 - w], pm, { d: .55 });
      for (let i = 0; i < 4; i++) g.d(14 + (i % 2) * 3, 14 + i * 2.6, L.a, 2, 1); glowEye(g, 13, 10, L.a); glowEye(g, 17, 10, L.a); g.d(14, 12.5, '#200810', 3, 1);
      if (v === 'banner') g.c(9.5, 2, 9.5, 30, .6, .6, g.mat(WOOD));
      return { m: [13, 12], h: [10, 14] };
    }
    const hx = a ? 11 : 13, hy = 9.5;
    tail(g, [hx + 1, hy + 4, hx + 5, 19, 20 + w, 25, 24 - w, 29], 5, 1, B);
    g.c(hx + 2, hy + 7, a ? 6 : 9, a ? 13 : 17, 1.5, 1, K, { b: -.2 }); g.e(a ? 5.5 : 8.5, a ? 13 : 17.5, 1.1, 1.1, K, { j: 1 });
    if (v === 'wraith' || has(L, 'hood')) { const cl = g.mat(L.k2 || '#2a2438', { fy: .5, a: .95 }); g.q([hx - 3, hy - 1, hx + 1, hy - 6, hx + 6, hy + 2, hx + 9, 26 + w, hx + 1, hy + 11], cl, { d: .4 }); g.e(hx, hy, 4, 4.4, cl); g.e(hx - 1.4, hy + .8, 2.4, 3, g.mat('#0e0a14'), { f: -.6 }); }
    else if (v === 'bride') { const vl = g.mat(L.k2 || '#c8203a', { fy: .5 }); g.e(hx, hy, 4, 4.2, B); g.q([hx - 3.6, hy - 2.8, hx + 3.8, hy - 4.3, hx + 9.6, hy + 15 + w, hx + 3, hy + 13], vl, { d: .5 }); g.e(hx + 1.8, hy + 2, 2.5, 4.5, g.mat('#1c1420'), { j: 0 }); }
    else g.e(hx, hy, 4.2, 4.6, B);
    if (v !== 'wraith' && !has(L, 'hood')) { g.d(hx - 2.6, hy - .4, '#120c1a', g.es + 1, g.es + 1); g.d(hx - .2, hy - .4, '#120c1a', g.es + 1, g.es + 1); g.d(hx - 2.2, hy + 2.4, '#120c1a', 2, a ? 3 : 2); }
    glowEye(g, hx - 2.4, hy, L.eye || L.a); glowEye(g, hx, hy, L.eye || L.a);
    g.c(hx, hy + 5, a ? 4 : 7, a ? 9.5 : 15, 1.4, 1, B); g.e(a ? 3.5 : 6.5, a ? 9.5 : 15.5, 1.2, 1.2, B, { j: 1 });
    if (has(L, 'chains')) g.ln(hx + 2, hy + 8, hx + 8, 27, g.mat('#9098a8'), { v: .5 });
    if (has(L, 'crown')) crown(g, hx + .2, hy - 4, 2.2);
    if (L.w) weapon(g, L.w, a ? 4 : 6.5, a ? 10 : 15.5, a ? 175 : 80, L, P);
    if (a) g.d(2, 9, L.a, 2, 1);
    return { m: [hx - 2, hy + 3], h: [a ? 3 : 6, a ? 9.5 : 15] };
  }

  function robot(g, L, P, R) {
    const v = L.v || 'bot', B = g.mat(L.h), K = g.mat(L.k || DMET), A = g.mat(L.a, { em: 1 }), J = g.mat(DMET), a = P.a, heavy = v === 'mech' || has(L, 'bulky');
    const tw = heavy ? 12 : 9 + R() * 1.5, th = heavy ? 9 : 7.5, tx = 16 - tw / 2 + 1, ty = heavy ? 11 : 12, hipY = ty + th + 1;
    // back arm and leg
    g.c(tx + tw - 1, ty + 2, tx + tw + 1.5, ty + 8, 1.3, 1.2, J, { b: -.35 }); g.r(tx + tw, ty + 7.5, 2.6, 3, K, { b: -.35 });
    if (v === 'tread') { g.r(9, 25, 15, 5, J); for (let i = 0; i < 4; i++) g.e(11 + i * 3.6, 27.5, 1.3, 1.3, K); g.r(13, hipY - 1, 7, 26 - hipY, K); }
    else {
      const kn = v === 'mech' ? 1 : 0;
      g.c(18.5, hipY, 19 + kn * 2, 25, 1.3, 1.2, J, { b: -.35 }); g.r(17 + kn * 2, 24.5, 3.4, 5.6, B, { b: -.35 }); g.r(16.5 + kn * 2, 29, 4.6, 1.5, K, { b: -.35 });
      g.c(14, hipY, (a ? 11 : 13) + kn * 2, 25, 1.4, 1.3, J); g.r((a ? 9.4 : 11.4) + kn * 2, 24.5, 3.6, 5.6, B); g.r((a ? 8.4 : 10.4) + kn * 2, 29, 5, 1.5, K);
    }
    g.r(13, hipY - 1.4, 7, 2.4, K);
    g.r(tx, ty, tw, th, B, { bv: 1 }); g.r(tx + 1.5, ty + th - 2.4, tw - 3, 1.2, K, {});
    if (v !== 'siren') g.e(tx + tw * .4, ty + th * .42, 1.6, 1.6, A);
    if (has(L, 'screens')) g.r(tx + 1.4, ty + 1.2, tw - 3, 3, g.mat(L.a, { em: 1 }));
    // head
    const hw = heavy ? 5.6 : 5.4, hh = heavy ? 4 : 4.4, hx = tx + tw * .32 - hw / 2 - (heavy ? 0 : 1), hy = ty - hh - .6;
    g.r(hx + 1.5, hy + hh - .3, 2.4, 1.4, J);
    if (v === 'siren') { g.e(hx + hw / 2, hy + 2, 2.8, 2.6, g.mat(P.f % 2 ? '#3a7aff' : '#ff3a4a', { em: 1 })); g.r(hx + .4, hy + 3.6, hw - .8, 1.6, B); }
    else if (v === 'android') { g.e(hx + hw / 2, hy + hh / 2, hw / 2 + .2, hh / 2 + .4, B); g.ln(hx + .4, hy + hh / 2, hx + hw / 2 + .5, hy + hh / 2, A, { v: .5 }); }
    else { g.r(hx, hy, hw, hh, B); g.r(hx - .3, hy + 1.4, hw * .62, 1.3, A); if (R() < .6) g.ln(hx + hw * .6, hy, hx + hw * .8, hy - 2.5, J, { v: .5 }); }
    if (has(L, 'crown')) crown(g, hx + hw / 2, hy - .2, 2.2);
    if (has(L, 'horns')) horns(g, hx + hw / 2, hy + hh / 2, 2.4, g.mat(L.hc || DMET), 1);
    // front arm
    const sx = tx + 1.2, sy = ty + 2, ex = a ? sx - 4 : sx - 1.2, ey = a ? sy + 1 : sy + 4.8, fx = a ? ex - 3.5 : ex - .4, fy = a ? ey : ey + 3.6;
    g.e(sx, sy, 2, 2, K); g.c(sx, sy, ex, ey, 1.3, 1.2, J); g.e(ex, ey, 1.2, 1.2, K, {}); g.c(ex, ey, fx, fy, 1.4, 1.4, B);
    let hand = [fx - 1.5, fy];
    if (L.w) hand = weapon(g, L.w, fx, fy, a ? 180 : ({ gun: 200, rifle: 200, cannon: 190 }[L.w] || 75), L, P);
    else { g.ln(fx - 1, fy + .5, fx - 2.4, fy + 1.8, J, { v: .5 }); g.ln(fx - .6, fy + 1, fx - 1.4, fy + 2.6, J, { v: .3 }); if (a) g.d(fx - 3, fy + 1, L.a, 2); }
    return { m: [hx, hy + 2], h: hand };
  }

  function drone(g, L, P, R) {
    const v = L.v || 'quad', B = g.mat(L.h), K = g.mat(L.k || DMET), A = g.mat(L.a, { em: 1 }), a = P.a, sp = P.f % 2;
    const cx = a ? 14.5 : 16, cy = 14;
    if (v === 'quad' || v === 'rotor') for (const s of [-1, 1]) { const rx = cx + s * 9, ry = cy - 5.5; g.ln(cx + s * 2, cy - 2, rx, ry + 1, K, { v: s < 0 ? .5 : -.1 }); g.r(rx - 1, ry, 2, 1.6, K); g.ln(rx - (sp ? 4 : 2), ry - 1, rx + (sp ? 4 : 2), ry - 1, g.mat('#c8d0dc', { a: .8 }), { v: .7 }); }
    if (v === 'spider') for (let i = 0; i < 3; i++) { const lx = cx - 5 + i * 5; g.ln(lx, cy + 3, lx - 2 + i, cy + 7, K, { v: .1 }); g.ln(lx - 2 + i, cy + 7, lx - 3 + i * 1.5, 29.5, K, { j: 1, v: 0 }); }
    if (v === 'sat') for (const s of [-1, 1]) { g.r(cx + s * 9 - 4, cy - 2.5, 8, 5, g.mat('#3a5aa8')); g.ln(cx + s * 9 - 4, cy, cx + s * 9 + 4, cy, g.mat('#8ab0ff'), { v: .6 }); }
    if (v === 'pod' || v === 'thruster') { g.e(cx + 1, cy + 6.5, 2, 2.6 + sp, g.mat('#5ad8ff', { em: 1 })); }
    if (v === 'pod') g.r(cx - 6, cy - 4, 12, 8, B); else g.e(cx, cy, 6, 5, B);
    g.r(cx - 3.5, cy + 3, 7, 1.6, K);
    g.e(cx - 3.6, cy, 2.6, 2.6, g.mat('#1a1e2a')); g.e(cx - 4, cy - .2, 1.4, 1.4, A);
    g.d(cx - 3, cy - 3, '#ffffff', 1);
    let hand = [cx - 6, cy];
    if (L.w) hand = weapon(g, L.w, cx - 1, cy + 4, a ? 180 : 195, L, P);
    if (has(L, 'circuits')) g.ln(cx + 1, cy - 3, cx + 4, cy - 3, A, { v: .5 });
    return { m: [cx - 6, cy], h: hand };
  }

  function vehicle(g, L, P, R) {
    const v = L.v || 'tank', B = g.mat(L.h), K = g.mat(L.k || shade(L.h, 0, -.05, -.15)), J = g.mat(DMET), A = g.mat(L.a, { em: 1 }), a = P.a, sp = P.f % 2;
    let gx = 6, gy = 13;
    if (v === 'walker') {
      g.c(21, 18, 25, 23, 2, 1.8, J, { b: -.35 }); g.c(25, 23, 22, 29.5, 1.8, 1.8, J, { b: -.35, j: 1 }); g.r(19.5, 28.6, 5, 2, K, { b: -.35 });
      g.r(9, 8, 16, 11, B); g.r(10, 17.5, 14, 2.4, K); g.r(11, 10, 6, 2.2, A);
      g.c(13, 18, 9.5, 23, 2.2, 2, J); g.c(9.5, 23, a ? 9 : 12, 29.5, 2, 2, J, { j: 1 }); g.r(a ? 6.5 : 9.5, 28.6, 5.4, 2, K);
      gx = 9; gy = 15;
    } else if (v === 'fortress') {
      g.r(3, 10, 27, 18, B); for (let i = 0; i < 5; i++) g.r(3 + i * 5.6, 7, 3.2, 3.4, B);
      g.r(6, 14, 4, 3, A); g.r(14, 14, 4, 3, A); g.r(22, 14, 4, 3, A); g.r(11, 21, 9, 7, K);
      g.r(4, 27.4, 25, 3, J); for (let i = 0; i < 6; i++) g.e(6 + i * 4.2, 29, 1.2, 1.2, K);
      gx = 4; gy = 12;
    } else {
      const hover = v === 'hover';
      if (hover) { g.e(10, 27.5, 2.6, 1.6 + sp * .4, g.mat('#5ad8ff', { em: 1 })); g.e(22, 27.5, 2.6, 1.6 + (1 - sp) * .4, g.mat('#5ad8ff', { em: 1 })); }
      else { g.r(4, 23.5, 25, 6.5, J); for (let i = 0; i < 5; i++) g.e(7 + i * 4.6, 26.8, 1.7, 1.7, K); for (let i = 0; i < 7; i++) g.d(5 + i * 3.6 + sp * 1.8, 23.5, '#2a2c34', 1); }
      g.q([3, 23.5, 6, 17, 27, 17, 30, 23.5, 28, 25.5, 5, 25.5], B, { d: .55 }); g.r(7, 19.5, 6, 1.4, K);
      g.e(19, 15.5, 6, 3.6, B); g.r(16, 13.4, 3, 1.6, A);
    }
    const rc = a ? 1.5 : 0;
    if (v !== 'fortress' || true) { g.c(gx + 8 + rc, gy + 2.2, gx - 4 + rc, gy + 2.2, 1.2, 1, J); g.r(gx - 5 + rc, gy + .8, 2, 2.8, K); }
    const tip = [gx - 5.5 + rc, gy + 2.2];
    if (a) { g.d(tip[0] - 2, tip[1] - 1, '#ffffff', 2); g.d(tip[0] - 3, tip[1] - 2, L.a, 1); g.d(tip[0] - 3, tip[1] + 1, L.a, 1); }
    if (has(L, 'crown')) crown(g, 19, 11.5, 2.2);
    if (has(L, 'spikes')) spikes(g, [6, 17, 27, 17, 0], 1.8, g.mat(DMET), 5);
    return { m: tip, h: tip };
  }

  function tower(g, L, P, R) {
    const v = L.v || 'spire', B = g.mat(L.h), K = g.mat(L.k || shade(L.h, 0, -.05, -.15)), J = g.mat(DMET), A = g.mat(L.a, { em: 1 }), a = P.a, sp = P.f % 2;
    if (v === 'chest') {
      const lid = a ? -5 : -1.2 - sp * .5;
      g.r(5, 18, 23, 12, B); g.r(5, 22, 23, 1.8, g.mat(GOLD)); g.r(15, 21, 3, 4, g.mat(GOLD));
      g.r(6.5, 18, 20, 1.2, g.mat('#3a0c18'));
      for (let i = 0; i < 6; i++) g.q([7 + i * 3.4, 18, 8.6 + i * 3.4, 20.2, 10 + i * 3.4, 18], g.mat('#f0ead8'), { d: .7 });
      g.q([5, 18 + lid * .3, 28, 18, 28, 13 + lid * .6, 5, 13 + lid], B, { d: .6 }); g.r(5, 15.5 + lid * .5, 23, 1.6, g.mat(GOLD));
      for (let i = 0; i < 5; i++) g.q([7.5 + i * 3.8, 18 + lid * .3 - .2, 9.2 + i * 3.8, 20.5, 10.8 + i * 3.8, 18 + lid * .3 - .2], g.mat('#f0ead8'), { d: .7 });
      if (a) g.c(9, 21, 3, 25, 1.4, 1, g.mat('#c03a5a'));
      glowEye(g, 9, 13.5 + lid * .9, L.a); glowEye(g, 13, 13.6 + lid * .8, L.a);
      return { m: [6, 19], h: [3, 25] };
    }
    if (v === 'screen') {
      g.r(14, 18, 4, 12, J); g.r(4, 4, 25, 15, B); g.r(6, 6, 21, 11, g.mat(L.a, { em: 1 }));
      for (let i = 0; i < 4; i++) g.r(8, 7.5 + i * 2.4, 8 + ((i * 7 + sp * 3) % 9), 1, g.mat('#ffffff', { em: 1 }));
      return { m: [6, 11], h: [5, 11] };
    }
    // spire: a tall stack of server blocks on legs with a single eye
    g.c(20, 24, 24, 29.6, 1.6, 1.4, J, { b: -.35 }); g.c(12, 24, 8, 29.6, 1.6, 1.4, J);
    for (let i = 0; i < 4; i++) { const w = 13 - i * 1.6, y = 22 - i * 5; g.r(16.5 - w / 2, y, w, 5, i % 2 ? K : B); for (let j = 0; j < 3; j++) g.d(16.5 - w / 2 + 1.5 + j * 1.6, y + 1.8, (i + j + sp) % 3 ? L.a : '#ffffff', 1); }
    g.e(16.5, 2.8, 2.2, 2.2, A);
    g.e(12.5, 14, 2.6, 2.6, g.mat('#141820')); glowEye(g, 12, 14, L.a);
    return { m: [10, 14], h: [10, 14] };
  }

  function plant(g, L, P, R) {
    const v = L.v || 'tree', B = g.mat(L.h), K = g.mat(L.k || WOOD), A = g.mat(L.a, { em: 1 }), a = P.a, sw = P.f % 2 ? .6 : 0;
    if (v === 'fungus') {
      const st = g.mat(L.k || '#e0d6c0');
      g.e(24, 27, 2.6, 2, B); g.c(24, 27, 24, 30, 1, 1, st);
      g.c(15, 18, 15.5, 30, 3.2, 3.8, st);
      g.e(15, 14 - (a ? 1 : 0), 11, 6, B); g.e(15, 17.2, 9, 1.6, g.mat(shade(L.h, 0, -.2, -.25)), { j: 1 });
      for (let i = 0; i < 5; i++) g.e(8 + i * 3.4 + R(), 11 + (i % 2) * 2, .9, .8, g.mat(L.k2 || '#f4ecd8'), { f: .7 });
      glowEye(g, 13, 21, L.eye || L.a); glowEye(g, 16, 21, L.eye || L.a);
      if (a) for (let i = 0; i < 4; i++) g.d(4 + i * 2, 10 + (i % 2) * 3, L.a, 1);
      return { m: [10, 18], h: [5, 14] };
    }
    if (v === 'flower') {
      const vm = g.mat(LEAF);
      g.c(18, 29.5, 16, 18, 1.4, 1.2, vm); g.q([17, 26, 23, 21, 26, 23, 19, 27], vm); g.q([16, 25, 9, 22, 8, 24, 15, 27], vm);
      const fx = a ? 9 : 12, fy = a ? 11 : 12 + sw;
      g.c(16, 18, fx + 1, fy + 2, 1.2, 1, vm);
      for (let i = 0; i < 6; i++) { const t = i / 6 * PI * 2; g.e(fx + cos(t) * 4.4, fy + sin(t) * 4.4, 2.6, 1.8, B, { r: t, b: sin(t) > 0 ? -.15 : 0 }); }
      g.e(fx, fy, 3, 3, g.mat('#4a1424')); for (let i = 0; i < 5; i++) { const t = i / 5 * PI * 2; g.d(fx + cos(t) * 2.2, fy + sin(t) * 2.2, '#f4efe0', 1); }
      if (has(L, 'glow') || L.e) g.d(fx, fy, L.a, 1);
      return { m: [fx - 1, fy], h: [fx - 3, fy] };
    }
    if (v === 'root') {
      g.c(16, 13, 16, 24, 5, 3.4, B); g.c(14, 22, a ? 10 : 12, 29.5, 1.3, .8, B); g.c(18, 22, 20, 29.5, 1.3, .8, B, { b: -.3 });
      g.c(13, 15, a ? 7 : 9, a ? 13 : 20, 1, .7, B); for (let i = 0; i < 3; i++) g.c(15 + i * 1.2, 8.5, 12 + i * 3, 2.5 + sw, .8, .5, g.mat(LEAF));
      eye(g, 13.5, 14, '#1a1208'); eye(g, 16, 14, '#1a1208'); g.d(14, 16.5, '#3a1810', 2, 1);
      return { m: [13, 16], h: [a ? 6 : 8.5, a ? 13 : 20] };
    }
    // walking tree; a dead one has no leaves
    const dead = v === 'dead' || has(L, 'dead'), LF = g.mat(L.k2 || LEAF);
    if (!dead) { g.e(20, 7, 7, 4.5, LF, { b: -.25 }); g.e(25, 11, 4, 3.4, LF, { b: -.25 }); }
    g.c(20, 13, 25, 7, 1.2, .6, K, { b: -.3 });
    g.c(17.5, 21, 20.5, 29.6, 2, 1.4, K, { b: -.3 }); g.c(15, 22, a ? 10 : 12, 29.6, 2.2, 1.5, K);
    g.c(16.5, 28, 16.5, 9, 4.4, 3.6, K); for (let i = 0; i < 3; i++) g.ln(14.5 + i * 2, 12 + i, 14.8 + i * 2, 26, g.mat(shade(L.k || WOOD, 0, 0, -.12)), { v: -.1 });
    if (!dead) { g.e(15, 5, 8, 5, LF); g.e(10, 8, 4.4, 3.6, LF, { j: 1 }); g.e(19, 3.5, 5, 3, LF, { j: 1 }); g.d(11, 3, '#c0f070', 1); g.d(15, 2, '#c0f070', 1); }
    else { g.c(16, 9, 12, 3, 1.4, .6, K); g.c(17, 9, 21, 2, 1.2, .5, K); }
    const hx = a ? 7 : 10, hy = a ? 12 : 17;
    g.c(14, 13, hx + 2, hy - 2, 1.8, 1.3, K); g.c(hx + 2, hy - 2, hx, hy, 1.3, 1, K, { j: 1 }); g.ln(hx, hy, hx - 2, hy + 2, K, { v: .1 }); g.ln(hx, hy, hx - 2.5, hy - .5, K, { v: .4 });
    if (has(L, 'flowers')) for (let i = 0; i < 3; i++) g.d(10 + i * 4, 5 + (i % 2) * 3, L.a, 1);
    g.e(14.2, 14, 1.4, 1.1, g.mat('#140a06'), { f: -.5 }); g.e(17.6, 14.2, 1.3, 1, g.mat('#140a06'), { f: -.5 });
    glowEye(g, 14, 14, L.eye || L.a); glowEye(g, 17.4, 14.2, L.eye || L.a); g.e(15.8, 18.5, 1.8, .8, g.mat('#140a06'), { f: -.5 });
    return { m: [15, 18.5], h: [hx - 2, hy] };
  }

  function elemental(g, L, P, R) {
    const e = L.v || L.e || 'stone', a = P.a, sp = P.f % 2, B = g.mat(L.h), A = g.mat(L.a, { em: 1 });
    const hx = a ? 9.5 : 11.5, hy = 8.5;
    if (e === 'fire' || e === 'radiant' || e === 'plasma') {
      const f1 = g.mat(L.h, { em: 1 }), f2 = g.mat(L.a, { em: 1 }), f3 = g.mat('#fff6c0', { em: 1 }), ax = a ? 4 : 8.5, ay = a ? 13 : 20.5, sw = sp ? 1 : -1;
      g.c(19, 14, 22.5, 19, 1.7, 1.4, f1, { b: -.45 }); flame(g, 22.6, 20, 3.4, 1.4, P, f1, f2, 1);
      g.q([10.5, 30, 12 + sw * .5, 26, 13.5, 21, 19.5, 21, 21 - sw * .5, 26, 22.5, 30, 20, 27.5, 18.5, 30, 16.5, 26.5, 14.5, 30, 13, 27.5], f1, { b: -.05 });
      g.q([13.5, 29, 15, 24, 18, 24, 19.5, 29, 16.5, 26.5], f2, { b: -.05 });
      g.e(16.2, 16.5, 5.2, 5.4, f1, { b: -.3 }); g.e(15.8, 17.4, 3.2, 3.6, f2, { b: -.25 }); g.e(15.6, 18, 1.6, 2, f3, { b: -.2 });
      flame(g, 19.5, 13, 5, 1.8, P, f1, f2); flame(g, hx + 1.2, hy + 1.2, 8, 3.4, P, f1, f2, 1); g.e(hx + 1, hy + 2.8, 3.4, 3.2, f1, { b: -.3 }); g.e(hx + .6, hy + 3.3, 2.2, 2, f2, { b: -.25 });
      g.c(13, 14, ax + 1, ay - 1, 1.8, 1.4, f1, { b: -.45 }); g.e(ax, ay - .5, 1.8, 1.8, f2, { b: -.2 }); flame(g, ax + .2, ay - 1.2, 3.6, 1.5, P, f2, f3, 1);
      g.d(hx - .6, hy + 2.4, '#3a0c06', g.es, g.es + 1); g.d(hx + 1.8, hy + 2.4, '#3a0c06', g.es, g.es + 1);
      return { m: [hx - 2, hy + 4], h: [ax - 1, ay - 2] };
    }
    if (e === 'storm' || e === 'lightning' || e === 'air' || e === 'smog') {
      const C = g.mat(L.h, { a: .92, fy: .78 }), D = g.mat(shade(L.h, 10, 0, -.15), { a: .92, fy: .78 }), ax = a ? 4 : 8, ay = a ? 11 : 16;
      for (let i = 5; i >= 0; i--) { const y = 13.5 + i * 3, x = 17 + sin(i * 1.3 + sp) * 1.6 + i * .5; g.e(x, y, 6.4 - i * .95, 2.2, i % 2 ? D : C, { b: -.05 * i }); }
      g.e(21, 9, 5.5, 3.8, D, { b: -.2 }); g.e(16, 9.5, 8.5, 4.8, C); g.e(10.5, 11, 4, 3, C, { j: 1 }); g.e(13, 6.5, 4.4, 3, C, { j: 1 });
      g.c(11, 12, ax + 1, ay, 2, 1.2, D); g.e(ax, ay, 1.8, 1.6, C, { j: 1 });
      if (e !== 'smog') { const bl = g.mat(L.a, { em: 1 }); let x = sp ? 18 : 14, y = 12; for (let i = 0; i < 4; i++) { const nx = x + (i % 2 ? 2.2 : -2.2), ny = y + 3.2; g.ln(x, y, nx, ny, bl, { j: i > 0 }); x = nx; y = ny; } }
      g.d(11, 9, '#1a1828', g.es + 1, g.es); g.d(14.5, 9, '#1a1828', g.es + 1, g.es); glowEye(g, 11, 9, L.eye || L.a); glowEye(g, 14.5, 9, L.eye || L.a);
      if (a) { g.d(ax - 3, ay - 1, L.a, 2); g.d(ax - 4, ay + 1, L.a, 1); }
      return { m: [10, 11], h: [ax - 2, ay] };
    }
    if (e === 'void' || e === 'shadow') {
      const C = g.mat(L.h, { a: .92 }); g.e(16, 17, 9, 10, C); g.e(16, 17, 5, 6, g.mat('#08060e'), { j: 1, f: -.6 });
      for (let i = 0; i < 6; i++) g.d(12 + (i * 37 + sp * 11) % 9, 12 + (i * 23 + sp * 7) % 11, i % 2 ? '#ffffff' : L.a, 1);
      for (let i = 0; i < 4; i++) { const t = i / 4 * PI * 2 + sp * .3; g.c(16 + cos(t) * 8, 17 + sin(t) * 9, 16 + cos(t + .6) * 13, 17 + sin(t + .6) * 12, 1.4, .5, C); }
      glowEye(g, 13, 14, L.a); glowEye(g, 16.5, 14, L.a);
      return { m: [12, 17], h: [7, 17] };
    }
    // stone, ice, junk, crystal, ash, glitch, water: chunky floating body parts
    const ice = e === 'ice' || e === 'frost' || e === 'crystal' || e === 'cold', junk = e === 'junk' || e === 'scrap';
    const chunk = (x, y, r, b) => {
      if (ice) g.q([x - r, y + r * .2, x - r * .4, y - r, x + r * .5, y - r * .8, x + r, y + r * .1, x + r * .3, y + r, x - r * .5, y + r * .8], B, { b, d: .62, g: .7 });
      else if (junk) { const s = flo(x * 7 + y * 3) % 3; if (s === 0) g.r(x - r, y - r * .8, r * 2, r * 1.6, B, { b }); else if (s === 1) g.e(x, y, r, r * .85, g.mat(DMET), { b }); else g.r(x - r * .9, y - r, r * 1.8, r * 2, g.mat(L.k || '#a0582c'), { b }); }
      else g.e(x, y, r, r * .85, B, { b, r: R() });
    };
    chunk(20, 26, 3.5, -.3); chunk(13, 26, 3.8, 0); chunk(22, 15, 3.4, -.3);
    chunk(16.5, 17.5, 6.6, 0); chunk(17, 22, 4.6, 0);
    chunk(hx + 1, hy + 1 + sp * .5, 3.8, 0);
    const fx = a ? 4.5 : 9, fy = a ? 13 : 21; chunk(11, 15, 3, 0); chunk(fx, fy, 3.2, 0);
    if (!ice) g.e(16.5, 17.5, 1.8, 1.8, A);
    glowEye(g, hx - .8, hy + .6, L.eye || L.a); glowEye(g, hx + 1.6, hy + .6, L.eye || L.a);
    if (ice) { g.d(14, 14, '#ffffff', 1); g.d(hx - 1, hy - 1.5, '#ffffff', 1); }
    if (has(L, 'crown')) crown(g, hx + 1, hy - 2.4, 2.2);
    return { m: [hx - 2, hy + 2], h: [fx - 2.5, fy] };
  }

  function aberration(g, L, P, R) {
    const v = L.v || 'eye', B = g.mat(L.h), K = g.mat(L.k || shade(L.h, 20, 0, -.14)), A = g.mat(L.a, { em: 1 }), a = P.a, sp = P.f % 2;
    const cx = 16.5, cy = 13.5, r = 7.6;
    const tent = n => { for (let i = 0; i < n; i++) { const x = cx - 6 + i * 12 / (n - 1), w = ((i + sp) % 2 ? 1.6 : -1.6); g.c(x, cy + 4, x + w, cy + 10, 1.6, 1.2, K, { b: i % 2 ? -.3 : 0 }); g.c(x + w, cy + 10, x - w * .6 - (a && i === 0 ? 5 : 0), 27 - (a && i === 0 ? 6 : 0), 1.2, .6, K, { j: 1, b: i % 2 ? -.3 : 0 }); } };
    if (v === 'maw') {
      tent(5); g.e(cx, cy, r + 1, r, B); const o = a ? 5 : 3.5;
      g.e(cx - 2, cy + 1, 5.5, o, g.mat('#2a0610')); for (let i = 0; i < 7; i++) { g.d(cx - 6.5 + i * 1.6, cy + 1 - o + .8, '#f4efe0', 1); g.d(cx - 6 + i * 1.6, cy + o, '#f4efe0', 1); }
      glowEye(g, cx - 1, cy - 5, L.a); glowEye(g, cx + 3, cy - 4.5, L.a); return { m: [cx - 6, cy + 1], h: [cx - 6, cy + 1] };
    }
    if (v === 'brain') {
      g.e(cx, cy + 9, 7, 3, g.mat(DMET)); g.e(cx, cy, 8.5, 8, g.mat('#bfe8ff', { a: .35 }));
      g.e(cx, cy + 1.5, 6, 5, B); for (let i = 0; i < 4; i++) g.ln(cx - 4 + i * 2.4, cy - 2.5, cx - 3 + i * 2, cy + 4, K, { v: 0 });
      g.d(cx - 5, cy - 5, '#ffffff', 1); g.d(cx - 4, cy - 6, '#ffffff', 1);
      for (let i = 0; i < 3; i++) g.r(cx - 12 + i * 10 + sp, 22 + (i % 2) * 3, 2.4, 2.4, g.mat(i % 2 ? '#e8e0f0' : L.a)); return { m: [cx - 7, cy], h: [cx - 7, cy] };
    }
    if (v === 'void') {
      const C = g.mat(L.h); g.e(cx, cy + 2, 11, 3, A, { r: -.15 }); g.e(cx, cy + 2, r, r, C); g.e(cx - 1, cy + 1, 4, 4, g.mat('#040308'), { j: 1, f: -.8 });
      for (let i = 0; i < 5; i++) g.d(cx - 6 + (i * 29 + sp * 5) % 13, cy - 5 + (i * 17) % 13, '#ffffff', 1);
      return { m: [cx - 5, cy], h: [cx - 5, cy] };
    }
    // floating eye on tentacles
    tent(4); g.e(cx, cy, r, r, B); g.q([cx - 4, cy - r + 1, cx - 2, cy - r - 2.5, cx, cy - r + .5], B, { j: 1 }); g.q([cx + 2, cy - r + .5, cx + 5, cy - r - 2, cx + 5, cy - r + 2], B, { j: 1 });
    const lid = a ? 4.6 : 3.6 + sp * .4; g.e(cx - 2, cy, 4.6, lid, g.mat('#f2ece4'));
    g.e(cx - 3.2, cy, 2.4, 2.4, A); g.e(cx - 3.6, cy, 1, 1.6, g.mat('#0a0610'), { f: -1 }); g.d(cx - 2.5, cy - 1.5, '#ffffff', 1);
    return { m: [cx - 5, cy], h: [cx - 5, cy] };
  }

  function fiend(g, L, P, R) {
    const v = L.v || 'demon', imp = v === 'imp', B = g.mat(L.h), K = g.mat(L.k || shade(L.h, -10, 0, -.14)), HC = g.mat(L.hc || '#2a2030'), a = P.a;
    const hx = a ? 11.2 : imp ? 12.5 : 13.2, hy = imp ? 11.5 : 7.8, hr = imp ? 4 : 3.5, shY = hy + hr + 1;
    if (has(L, 'wings') || imp) wing(g, 18, shY + 1, imp ? 10 : 13, g.mat(L.k2 || shade(L.h, -10, 0, -.18)), 'bat', P.f % 2 ? .5 : 1, -.25, K);
    tail(g, [18, 21, 23, 25, 27, 22 - (P.f % 2), 28, 18], 1, .5, B); g.q([26.5, 18, 28, 14.5, 29.5, 18.5, 28, 19.5], K, { d: .4 });
    g.c(18, shY + 1, 21, shY + 6, 1.6, 1.3, B, { b: -.35 }); g.c(21, shY + 6, 22, shY + 10, 1.3, 1, B, { b: -.35, j: 1 });
    const leg = (x, fwd, o) => { g.c(x, 21, x - 2.5 - fwd, 24.5, 2.2, 1.6, B, o); g.c(x - 2.5 - fwd, 24.5, x + .5 - fwd, 28.2, 1.4, 1, B, Object.assign({ j: 1 }, o)); g.c(x + .5 - fwd, 28.2, x - 1.8 - fwd, 29.9, 1, .8, K, Object.assign({ j: 1 }, o)); };
    leg(18.5, a ? -1.5 : 0, { b: -.3 });
    if (imp) { g.c(hx + 2.4, shY + 1.4, 16.5, 20.5, 3.8, 3.2, B); g.e(13.4 + (a ? -1 : 0), shY + 2.6, 2.4, 2, B, { j: 1, b: .08 }); g.e(16, 21, 3, 2, K, { j: 1 }); }
    else { // upright demon: broad chest, narrow waist, shoulder spikes, glowing runes (Claude Duet, 2026-12-15)
      const cx = 16 + (a ? -1 : 0);
      g.q([cx + 3.6, shY + .4, cx + 6.2, shY - 2.6, cx + 5.4, shY + 1.4], HC, { d: .5, b: -.2 });
      g.e(cx, shY + 3.4, 5.8, 4.2, B); g.c(cx, shY + 5, cx + .6, 20.6, 3.8, 3, B, { j: 1 });
      g.e(cx - 2, shY + 2.4, 2.8, 1.8, B, { j: 1, b: .14 }); g.e(cx + 1.6, shY + 2.6, 2.4, 1.6, B, { j: 1, b: .06 });
      for (let i = 0; i < 3; i++) g.ln(cx - 1.6, shY + 5.4 + i * 1.6, cx + 1.8, shY + 5.4 + i * 1.6, K, { v: 0, j: 1 });
      g.e(cx + .6, 21, 3.2, 1.9, K, { j: 1 });
      if (L.e || has(L, 'glow') || has(L, 'circuits')) { const A2 = g.mat(L.a, { em: 1 }); g.e(cx - .4, shY + 3.2, 1.1, 1.3, A2); g.d(cx - .9, shY + 2.8, '#ffffff', 1); }
      g.q([cx - 4.8, shY + 1, cx - 6.4, shY - 1.6, cx - 3.4, shY - .2], HC, { d: .5 });
    }
    leg(15.5, a ? 1.5 : 0, {});
    g.e(hx, hy, hr, hr * (imp ? 1 : 1.08), B); g.e(hx - hr * .7, hy + hr * .55, hr * (imp ? .55 : .72), hr * .45, B, { j: 1 });
    if (!imp) g.ln(hx - hr * .9, hy - hr * .35, hx + hr * .1, hy - hr * .15, K, { v: 0, j: 1 });
    horns(g, hx, hy, hr * (imp ? 1 : 1.3), HC, flo(R() * 3));
    if (has(L, 'crown')) crown(g, hx + .5, hy - hr + .3, 2.2);
    if (a) { g.e(hx - hr * .6, hy + hr * .65, hr * .4, hr * .3, g.mat('#2a0610')); g.d(hx - hr * .8, hy + hr * .4, '#f4efe0', 1); }
    glowEye(g, hx - hr * .45, hy - .2, L.eye || L.a);
    if (has(L, 'flames')) { const f1 = g.mat('#ff7a2a', { em: 1 }), f2 = g.mat('#ffe070', { em: 1 }); flame(g, hx + .5, hy - hr + .5, 4, 2.2, P, f1, f2); }
    const fhx = a ? 5 : 10, fhy = a ? shY + 1 : shY + 7;
    g.c(hx + .5, shY + 1, (hx + fhx) / 2 + .5, fhy - 2, 1.8, 1.5, B); g.c((hx + fhx) / 2 + .5, fhy - 2, fhx, fhy, 1.5, 1.2, B, { j: 1 });
    let hand = weapon(g, L.w || 'claw', fhx, fhy, a ? 185 : 250, L, P);
    if (a && L.e) g.d(fhx - 4, fhy - 1, L.a, g.es + 1);
    return { m: [hx - hr * 1.2, hy + 1], h: hand };
  }

  function fish(g, L, P, R) {
    const v = L.v || 'whale', B = g.mat(L.h), K = g.mat(L.k || shade(L.h, 15, -.1, .2)), F = g.mat(L.k2 || shade(L.h, -10, 0, -.12)), a = P.a, sp = P.f % 2;
    const cx = 17, cy = 15, rx = v === 'carp' ? 9.5 : 11.5, ry = v === 'carp' ? 5.6 : 6.4;
    g.q([cx + rx - 1.5, cy, 31, cy - 6 + sp * 1.5, 29, cy, 31, cy + 6 - sp, cx + rx - 1.5, cy + 1.5], F, { d: .4 });
    g.q([cx - 3, cy - ry + .8, cx + 1, cy - ry - 4, cx + 5, cy - ry + .6], F, { d: .5 });
    g.e(cx, cy, rx, ry, B); g.e(cx - 2, cy + ry * .45, rx * .78, ry * .5, K, { j: 1 });
    if (v === 'carp') for (let i = 0; i < 8; i++) g.d(cx - 4 + (i % 4) * 3, cy - 3 + (i >> 2) * 3, shade(L.h, 10, 0, .15), 1);
    if (has(L, 'spikes')) spikes(g, [cx - 6, cy - ry + .5, cx + 8, cy - ry + 1, 1.5], 2.2, F, 5);
    g.q([cx - 2, cy + 2, cx + 2, cy + 7 - sp, cx + 3.5, cy + 2.5], F, { d: .3 });
    const mx2 = cx - rx + 1.5;
    if (a) { g.e(mx2 + 1, cy + 1.6, 3.2, 1.8, g.mat('#3a0c18')); for (let i = 0; i < 3; i++) g.d(mx2 + i * 1.4, cy + .4, '#f4efe0', 1); }
    else g.ln(mx2, cy + 1.6, mx2 + 4, cy + 2.2, g.mat('#2a1420'), { v: -1 });
    if (v === 'carp') { g.ln(mx2, cy + 1.5, mx2 - 3, cy + 5, g.mat(L.k2 || GOLD), { v: .6 }); g.ln(mx2 + .5, cy + 1, mx2 - 3, cy - 1, g.mat(L.k2 || GOLD), { v: .6 }); }
    if (has(L, 'horns')) horns(g, cx - rx + 5, cy - 3, 3, g.mat(L.hc || BONE), 3);
    glowEye(g, cx - rx + 4, cy - 1.2, L.eye || (L.e ? L.a : '#f0e8c0'));
    if (has(L, 'crown')) crown(g, cx - rx + 5, cy - ry + 1, 2.2);
    return { m: [mx2 - 1, cy + 1.5], h: [mx2 - 1, cy + 1.5] };
  }

  const PLANS = { humanoid, undead, brute, ape, beast, canine, rodent, serpent, dragon, bird, insect, swarm, ooze, ghost, robot, drone, vehicle, tower, plant, elemental, aberration, fiend, fish };
  const FLY = { bird: 1, drone: 1, ghost: 1, aberration: 1, fish: 1, swarm: 1 };

  /* ---------- guessing a look from a bare name ---------- */
  const KW = [
    [/hydra/i, 'dragon', 'hydra'], [/\bjiao\b|flood dragon|serpent-dragon|lung\b|dragon carp/i, 'dragon', 'long'], [/wyrm(?!.*wing)/i, 'dragon', 'wyrm'], [/dragon|drake|wyvern/i, 'dragon'],
    [/(pigeon|crow|raven|sparrow|starling|bird)s? flock|flock of (pigeon|crow|raven|sparrow|starling|bird)s?/i, 'swarm', 'bird'], [/swarm|swarmlings|\bflock\b|cloud of/i, 'swarm'], [/mimic|treasure chest/i, 'tower', 'chest'], [/billboard|leaderboard|screen/i, 'tower', 'screen'], [/spire|server|tower\b|monolith|obelisk/i, 'tower'],
    [/satellite|orbital/i, 'drone', 'sat'], [/drone|\bprobe\b|camera/i, 'drone'], [/hover tank/i, 'vehicle', 'hover'], [/tank\b|tread|juggernaut|\bapc\b|warmother|war rig/i, 'vehicle'], [/fortress|bastion|walker\b|firewall/i, 'vehicle', 'walker'],
    [/mech\b|enforcer mech|exo/i, 'robot', 'mech'], [/robot|\bbot\b|android|droid|cyborg|automaton|construct|synth\b|unit\b|sentinel|sentry|mallcop|tin soldier|warden unit|ticker|clockwork/i, 'robot'],
    [/skeleton|bone\b|lich\b/i, 'undead', 'skeleton'], [/jiangshi|hopping corpse/i, 'undead', 'jiangshi'], [/zombie|ghoul|corpse|revenant|husk|feral hollow|undead|mummy|draugr|starving/i, 'undead', 'zombie'],
    [/wisp|lantern/i, 'ghost', 'wisp'], [/talisman ghost/i, 'ghost', 'paper'], [/banner/i, 'ghost', 'banner'], [/bride/i, 'ghost', 'bride'], [/wraith|reaper|spectre|specter|shade\b|phantom/i, 'ghost', 'wraith'], [/ghost|banshee|haunt|poltergeist|soul\b|static choir/i, 'ghost'], [/^(?!.*\b(bears?|rabbits?|apes?|fox(es)?|tigers?|wolf|wolves|banyan|tree)\b).*\bspirits?\b/i, 'ghost'],
    [/slime|ooze|\bblob|jelly|pudding|sludge|\bgoo\b|\btar\b/i, 'ooze'], [/quicksand|sinkhole/i, 'ooze', 'pit'],
    [/golem|colossus|titan|guardian puppet|stone guardian|warden puppet/i, 'brute', 'golem'], [/ogre|troll|giant\b|brute|hulk|behemoth|goliath|minotaur|cyclops|orc\b/i, 'brute', 'ogre'], [/crab/i, 'insect', 'crab'],
    [/elemental|tornado|storm\b|inferno|blaze\b/i, 'elemental'], [/\beye\b|beholder|orbital eye/i, 'aberration', 'eye'], [/\bmaw\b|devourer|tentacle|horror|aberration|abomination|lurker\b/i, 'aberration', 'maw'], [/brain/i, 'aberration', 'brain'], [/black hole|void\b(?!.*(knight|reaver))/i, 'aberration', 'void'],
    [/\bimps?\b|gremlin|glowfiend/i, 'fiend', 'imp'], [/demon|devil|fiend|succubus|rakshasa|daemon|archfiend/i, 'fiend'],
    [/\bapes?\b|gorilla|monkey|yeti|baboon/i, 'ape'], [/fox/i, 'canine', 'fox'], [/wolf|hound|\bdog\b|jackal|hyena|coyote|cerberus/i, 'canine', 'wolf'],
    [/weasel|ferret|stoat|mink/i, 'rodent', 'weasel'], [/\bhare\b|rabbit|bunny/i, 'rodent', 'hare'], [/\brats?\b|mouse|mice|rodent|vermin|scuttler/i, 'rodent', 'rat'],
    [/spider|tick\b/i, 'insect', 'spider'], [/centipede|millipede|crawler/i, 'insect', 'centipede'], [/mantis/i, 'insect', 'mantis'], [/scorpion/i, 'insect', 'scorpion'], [/crab|lobster/i, 'insect', 'crab'], [/moth\b|butterfly/i, 'insect', 'moth'], [/\bfly\b|mosquito|locust/i, 'insect', 'fly'], [/wasp|hornet|bee\b|queen xix/i, 'insect', 'wasp'], [/beetle|roach|\bbug\b|scarab|insect|\bants?\b|larva|grub/i, 'insect', 'beetle'],
    [/\beel\b|leech/i, 'serpent', 'eel'], [/worm|dune maw|sandworm/i, 'serpent', 'worm'], [/serpent|snake|python|viper|cobra|naga/i, 'serpent'],
    [/phoenix|firebird|sun-sovereign|golden crow/i, 'bird', 'phoenix'], [/crane/i, 'bird', 'crane'], [/\bbats?\b/i, 'bird', 'bat'], [/crow|raven|pigeon|sparrow|starling|gull|hawk|eagle|vulture|owl\b|bird|\broc\b|harpy|griffin/i, 'bird', 'crow'],
    [/whale|leviathan|shark|kraken/i, 'fish', 'whale'], [/carp|koi|fish/i, 'fish', 'carp'],
    [/\btoad\b|\bfrog\b/i, 'beast', 'lizard'], [/fung|mushroom|shroom|spore|mycel/i, 'plant', 'fungus'], [/lotus|flower|bloom|blossom/i, 'plant', 'flower'], [/ginseng|mandrake|sprout|root\b/i, 'plant', 'root'], [/deadwood|blight/i, 'plant', 'dead'], [/tree|treant|banyan|plant|vine|thorn|bramble|bark/i, 'plant', 'tree'],
    [/bear/i, 'beast', 'bear'], [/boar|\bpig\b|hog|tusk/i, 'beast', 'boar'], [/tiger|lion|panther|\bcat\b|leopard|lynx|predator/i, 'beast', 'cat'], [/deer|stag|elk|fawn|antler|qilin|unicorn/i, 'beast', 'deer'], [/horse|steed|mare|stallion|\bbull\b|\box\b|bison/i, 'beast', 'horse'],
    [/lizard|gator|alligator|crocodile|basilisk|salamander|stalker\b|toad|frog/i, 'beast', 'lizard'], [/tortoise|turtle/i, 'beast', 'turtle'], [/beast|mutant\b/i, 'beast', 'bear']
  ];
  const HV = [[/goblin|kobold|vatling/i, 'goblin'], [/skeleton/i, 'skeleton'], [/disciple|monk|cultivator|sect\b|abbot|physician|seer/i, 'monk'], [/cultist|priest|prophet|acolyte|choir|herald|fanatic/i, 'cultist'], [/knight|paladin|champion/i, 'knight'], [/soldier|guard|watch|trooper|warden|enforcer|agent|commander|veteran/i, 'soldier'], [/assassin|ninja|rogue|thief|executioner|stealer/i, 'assassin'], [/mage|wizard|sorcer|witch|shaman|sage|scholar|artificer|artisan/i, 'scholar'], [/master\b|elder|lord|king|queen|noble|emperor|duchess|ceo|mogul|young master/i, 'noble'], [/hunter|ranger|scaveng|runner|rider|sniper/i, 'hunter']];
  const COL = [[/blood|crimson|scarlet|\bred\b|ruby/i, '#b83a42'], [/jade|emerald|\bgreen\b/i, '#3f9a62'], [/ivory|white|pale|snow|silver/i, '#d6dbe4'], [/shadow|black|night|obsidian|\bdark\b|void/i, '#4a3c5c'], [/gold|golden|brass/i, '#d4a640'], [/rust/i, '#a65c34'], [/chrome|iron|steel|metal|scrap|tin\b/i, '#8a93a6'], [/glass|crystal|prism/i, '#8fd4e6'], [/bone/i, '#d8cfb4'], [/ash|grey|gray|stone|rock|granite|dust/i, '#837f88'], [/azure|\bblue\b|sapphire|sea\b|river/i, '#3f72bc'], [/purple|violet/i, '#7a50aa'], [/neon|holo/i, '#c040c8'], [/toxic|acid|sludge|plague|rot|blight/i, '#86a83a'], [/fire|flame|ember|cinder|magma|lava|sun\b|scorch|ash/i, '#d0602a'], [/ice|frost|winter|glacier|rime|snow/i, '#a6d2ea'], [/bronze|copper/i, '#b67a42'], [/sand|dune|desert/i, '#c8a46a'], [/storm|thunder|lightning|static/i, '#5c6c90'], [/radiat|\brad\b|glow|nuclear|reactor|meltdown/i, '#7aa83a']];
  const EL = [[/fire|flame|ember|cinder|magma|lava|blaze|burn|scorch|sun\b|phoenix|inferno|meltdown/i, 'fire', '#ff8a2a'], [/ice|frost|winter|glacier|rime|cold|snow/i, 'cold', '#8fe3ff'], [/thunder|lightning|storm|static|spark|tribulation|volt|surge/i, 'lightning', '#ffe24a'], [/toxic|acid|poison|venom|plague|sludge|blight|rot\b|gu\b/i, 'poison', '#a6f03a'], [/radiat|\brad\b|nuclear|reactor|gamma|glow/i, 'radiation', '#7dff5a'], [/glitch|digital|code|data|virus|hologram|holo|neon|net\b|server|pixel/i, 'glitch', '#3ff5e6'], [/void|shadow|abyss|black hole|rift/i, 'void', '#b85aff'], [/blood|crimson/i, 'blood', '#ff3a4a'], [/ghost|soul|spirit|grave|necro|death|hollow/i, 'necrotic', '#9cff8a'], [/holy|radiant|heaven|celestial|divine/i, 'radiant', '#fff0a0'], [/qi\b|jade|sect|cultivat/i, 'qi', '#6ff0c0'], [/psychic|mind|dream/i, 'psychic', '#ff6ad8']];
  const PDEF = { humanoid: '#6a5a7a', undead: '#8a8a70', brute: '#7a8a5a', ape: '#6a5a50', beast: '#7a6248', canine: '#6e6a72', rodent: '#7a6458', serpent: '#4a8a4a', dragon: '#9a3a32', bird: '#3a3848', insect: '#4a4258', swarm: '#3a3040', ooze: '#5cb83a', ghost: '#b8e8f4', robot: '#7f8ea6', drone: '#8a94a8', vehicle: '#6a7458', tower: '#5a6274', plant: '#4f8a3a', elemental: '#837f88', aberration: '#7a4a8a', fiend: '#a83a3a', fish: '#3a6a8a' };
  function guess(name) {
    const n = String(name); let p = 'humanoid', v = '';
    for (const [re, pl, vv] of KW) if (re.test(n)) { p = pl; v = vv || ''; break; }
    if (p === 'humanoid') for (const [re, vv] of HV) if (re.test(n)) { v = vv; break; }
    if (p === 'humanoid' && !v) v = 'raider';
    let h = PDEF[p]; for (const [re, c] of COL) if (re.test(n)) { h = c; break; }
    let e = '', a = '#ff4a3a'; for (const [re, el, c] of EL) if (re.test(n)) { e = el; a = c; break; }
    if (p === 'robot' || p === 'drone' || p === 'vehicle' || p === 'tower') { if (!e) a = '#ff4a3a'; }
    if (p === 'elemental' && e) v = { fire: 'fire', cold: 'ice', lightning: 'storm', void: 'void', glitch: 'junk', radiation: 'fire' }[e] || '';
    const f = []; if (/king|queen|lord|sovereign|tyrant|emperor|prime\b/i.test(n)) f.push('crown');
    if (/elder|alpha|warchief|matriarch|mother|king|queen|titan|colossus|ancient|great|behemoth|leviathan|elder/i.test(n)) f.push('big');
    const w = p === 'humanoid' ? ({ raider: 'club', soldier: 'spear', hunter: 'rifle', knight: 'sword', assassin: 'blade', monk: 'sword', goblin: 'blade', noble: 'sword' }[v] || '') : '';
    const s = /swarm/i.test(n) ? 'M' : f.indexOf('big') >= 0 ? (p === 'humanoid' ? 'M' : 'H') : p === 'rodent' || p === 'swarm' ? 'S' : /\b(tiny|scrap drone|spiderling|hatchling|wisp)\b/i.test(n) ? 'T' : /dragon|golem|giant|ogre|tank|treant|titan|wyrm|hydra/i.test(n) ? 'L' : 'M';
    return { p, v, s, h, a, e, f, w, fl: FLY[p] ? 1 : 0 };
  }
  function look(name) {
    const L0 = (W.GOC_LOOKS && W.GOC_LOOKS[name]) || guess(name), L = Object.assign({}, L0);
    L.name = name; L.f = (L.f || []).slice(); if (!PLANS[L.p]) L.p = 'humanoid';
    L.h = L.h || PDEF[L.p]; { const [hh, ss, ll] = hsl(rgb(L.h)); if (ll < .33) L.h = shade(L.h, 0, 0, .33 - ll); } L.a = L.a || '#ff4a3a'; L.s = SZ[L.s] ? L.s : 'M';
    if (L.fl == null) L.fl = FLY[L.p] ? 1 : 0;
    return L;
  }

  /* ---------- frames ---------- */
  let cv = null;
  function toURL(px, S) {
    try {
      if (!cv) cv = W.document.createElement('canvas'); cv.width = S; cv.height = S; const x = cv.getContext('2d');
      const im = x.createImageData(S, S); im.data.set(px); x.putImageData(im, 0, 0); return cv.toDataURL('image/png');
    } catch (e) { return ''; }
  }
  // f: 0 idle, 1 idle breathing, 2 attack, 3 hurt
  const TXP = { beast: 'fur', canine: 'fur', rodent: 'fur', ape: 'fur', brute: 'flesh', dragon: 'scale', serpent: 'scale', fish: 'scale', bird: 'feather', robot: 'metal', drone: 'metal', vehicle: 'metal', tower: 'metal', insect: 'chitin', fiend: 'flesh', aberration: 'flesh', plant: 'bark', elemental: 'stone', humanoid: 'cloth' };
  function texOf(L) {
    const v = L.v || '';
    if (L.p === 'beast' && /lizard|turtle/.test(v)) return 'scale';
    if (L.p === 'brute' && /golem/.test(v)) return 'stone';
    if (L.p === 'elemental' && !/stone|earth|golem|crystal/.test(v + ' ' + (L.e || ''))) return '';
    if (L.p === 'plant' && /flower|fungus/.test(v)) return '';
    if (L.p === 'undead') return /zombie|ghoul/.test(v) ? 'flesh' : '';
    return TXP[L.p] || '';
  }
  function render(L, f, q) {
    q = q || Q; const Z = SZ[L.s], fly = L.fl ? 1 : 0, hov = fly ? -Math.round(Z * .1) : 0;
    const P = { f, i: f < 2 ? f : 0, a: f === 2, h: f === 3, br: (!fly && f === 1 ? 1 : 0) * q, dx: (f === 2 ? -Math.round(Z * .04) : f === 3 ? Math.round(Z * .05) : 0) * q, dy: (hov + (fly && f === 1 ? 1 : 0)) * q, lean: f === 2 ? .07 : f === 3 ? -.06 : 0, sq: f === 3 ? .93 : 1 };
    const g = new G(Z, P, q), S = g.S, R = rng(hash(L.name)), anc = PLANS[L.p](g, L, P, R) || { m: [8, 14], h: [8, 16] };
    const px = g.fin(L);
    const fr = p => { const [X, Y] = g.tf(p[0], p[1]); return [Math.round(cl(X / S, 0, 1) * 100) / 100, Math.round(cl(Y / S, 0, 1) * 100) / 100]; };
    return { px, S, Z, q, m: fr(anc.m), h: fr(anc.h) };
  }
  const cl = (v, a, b) => v < a ? a : v > b ? b : v;
  const cache = {};
  const base = n => String(n || 'Foe').replace(/\s+\d+$/, '').trim() || 'Foe';
  function foe(name) {
    const b = base(name); if (cache[b]) return cache[b];
    const L = look(b), fr = [0, 1, 2, 3].map(f => render(L, f)), S = fr[0].S, Z = fr[0].Z;
    return (cache[b] = { idle: [toURL(fr[0].px, S), toURL(fr[1].px, S)], atk: toURL(fr[2].px, S), hurt: toURL(fr[3].px, S), w: Z, h: Z, size: L.s, plan: L.p, fly: !!L.fl, mouth: fr[2].m, hand: fr[2].h });
  }
  W.gocSprites = { foe, plan: n => look(base(n)).p, test: { look, guess, render, SZ, plans: Object.keys(PLANS) } };
})();
