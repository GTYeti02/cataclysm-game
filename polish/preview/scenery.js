/* Claude Duet, 2026-12-22 (Jonathan: "I want better backgrounds for every theme and interface").
   app/scenery.js (Claude-owned): a pixel-art backdrop behind every screen, drawn in code.
   One fixed layer under the app, picked by world (Machine Age / Primal Age), by where you are
   (home menu, on the road, the Dungeon Dive, the god modes) and by day or night in the story.
   It replaces the faint pattern while it shows. High contrast turns it off (plain background),
   and with animations off nothing in it moves. Nothing here changes play. */
(function () {
  'use strict';
  const W = window, D = document, R = D.documentElement;
  const VW = 240; let VH = 160; // drawn small and scaled up, so every block reads as a pixel

  /* a small seeded random, so a scene looks the same every time */
  function rnd(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  const R2 = n => Math.round(n);
  const rect = (x, y, w, h, c, o) => `<rect x="${R2(x)}" y="${R2(y)}" width="${R2(w)}" height="${R2(h)}" fill="${c}"${o ? ` opacity="${o}"` : ''}/>`;

  /* a stepped ridge: columns `step` wide, heights from smoothed noise */
  function ridge(seed, base, amp, step, c, rough) {
    const r = rnd(seed); let h = amp * r(), out = `<path fill="${c}" d="M0 ${VH}`;
    for (let x = 0; x <= VW; x += step) {
      h += (r() - .5) * amp * (rough || .5); h = Math.max(0, Math.min(amp, h));
      const y = R2(base - h); out += `L${x} ${y}L${x + step} ${y}`;
    }
    return out + `L${VW} ${VH}Z"/>`;
  }
  /* sharp peaks for the Primal mountains */
  function peaks(seed, base, amp, n, c) {
    const r = rnd(seed); let d = `M0 ${VH}L0 ${base}`; const w = VW / n;
    for (let i = 0; i < n; i++) {
      const x0 = i * w, top = base - amp * (.45 + .55 * r()), px = x0 + w * (.3 + .4 * r());
      for (let x = x0; x <= px; x += 2) d += `L${R2(x)} ${R2(base - (base - top) * ((x - x0) / (px - x0 || 1)))}`;
      for (let x = px; x <= x0 + w; x += 2) d += `L${R2(x)} ${R2(top + (base - top) * ((x - px) / (x0 + w - px || 1)))}`;
    }
    return `<path fill="${c}" d="${d}L${VW} ${base}L${VW} ${VH}Z"/>`;
  }
  function stars(seed, n, c, top) {
    const r = rnd(seed); let s = '';
    for (let i = 0; i < n; i++) { const big = r() < .12; s += `<rect class="tw" style="animation-delay:${(r() * 4).toFixed(1)}s" x="${R2(r() * VW)}" y="${R2(r() * (top || 70))}" width="${big ? 2 : 1}" height="${big ? 2 : 1}" fill="${c}"/>`; }
    return s;
  }
  /* city blocks with lit windows */
  function skyline(seed, base, minH, maxH, c, win, lit) {
    const r = rnd(seed); let s = '', x = -2;
    while (x < VW) {
      const w = 8 + R2(r() * 14), h = minH + R2(r() * (maxH - minH)), top = base - h;
      s += rect(x, top, w, h + 2, c);
      if (r() < .35) s += rect(x + R2(w / 2), top - 6, 1, 6, c); // antenna
      if (r() < .25) s += rect(x + 1, top - 2, w - 2, 2, c);
      for (let wy = top + 3; wy < base - 3; wy += 4) for (let wx = x + 2; wx < x + w - 2; wx += 3) if (r() < lit) s += rect(wx, wy, 1, 2, win);
      x += w + R2(r() * 3);
    }
    return s;
  }
  function pines(seed, base, n, c, size) {
    const r = rnd(seed); let s = '';
    for (let i = 0; i < n; i++) {
      const x = R2(r() * VW), h = (size || 14) * (.6 + .6 * r());
      for (let y = 0; y < h; y += 2) { const w = Math.max(1, R2((y / h) * h * .55)); s += rect(x - R2(w / 2), base - h + y, w, 2, c); }
      s += rect(x - 1, base, 2, 3, c);
    }
    return s;
  }
  function clouds(seed, n, c, y0, y1, cls) {
    const r = rnd(seed); let s = '';
    for (let i = 0; i < n; i++) {
      const x = R2(r() * VW), y = R2(y0 + r() * (y1 - y0)), w = 18 + R2(r() * 26);
      s += `<g class="${cls || 'dr'}" style="animation-duration:${60 + R2(r() * 60)}s">${rect(x, y, w, 2, c)}${rect(x + 4, y - 2, w - 10, 2, c)}${rect(x + 8, y - 4, Math.max(4, w - 20), 2, c)}</g>`;
    }
    return s;
  }
  let SKN = 0, TOP = '#000';
  const sky = (id, a, b) => (id = 'scnSky' + (++SKN), TOP = a, `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="${VW}" height="${VH}" fill="url(#${id})"/>`);
  const L = (l, d) => `light-dark(${l},${d})`;

  /* ---------- the scenes ---------- */
  const SC = {
    'T-home': n => sky('sk', n ? '#0b1026' : L('#9fd3e0', '#10243a'), n ? '#3b1d4a' : L('#f7d9b0', '#3a2440'))
      + (n ? stars(7, 60, '#e2f3ff') : '') + `<circle cx="190" cy="34" r="12" fill="${n ? '#e6edf5' : L('#ffe3a3', '#f59e8b')}" opacity="${n ? .9 : .45}"/>`
      + skyline(11, 118, 20, 62, L('#7d9aa6', '#1c3340'), n ? '#ffd166' : L('#cfe7ee', '#ffd166'), n ? .4 : .15)
      + skyline(23, 132, 10, 38, L('#56707c', '#122631'), n ? '#7ef0ff' : L('#e7f3f6', '#7ef0ff'), n ? .3 : .1)
      + `<g class="dr" style="animation-duration:70s">${rect(40, 50, 4, 1, '#334')}${rect(41, 49, 2, 1, '#334')}${rect(42, 51, 1, 1, '#f43')}</g>`
      + ridge(5, 146, 12, 4, L('#3c4f58', '#0a161d'), .9) + rect(0, 150, VW, 10, L('#2f3e45', '#070f14')),
    'T-road': n => sky('sk', n ? '#0a0f24' : L('#bfe0e8', '#13263a'), n ? '#2a1b33' : L('#f3e2c4', '#30243a'))
      + (n ? stars(17, 50, '#dbeafe') : `<circle cx="60" cy="30" r="10" fill="${L('#fff1c1', '#f6a37f')}" opacity=".45"/>`)
      + skyline(31, 104, 8, 30, L('#a5bcc4', '#1d3140'), '#ffd166', n ? .25 : 0)
      + ridge(37, 122, 18, 6, L('#c9a77a', '#3a2c24'), .6) + ridge(41, 138, 10, 4, L('#a8865c', '#271d17'), .7)
      + (() => { let s = ''; for (let x = 8; x < VW; x += 46) s += rect(x, 96, 2, 42, L('#5b4b3e', '#120d0a')) + rect(x - 6, 96, 14, 2, L('#5b4b3e', '#120d0a')); return s + `<path d="M0 98 Q23 106 46 98 T92 98 T138 98 T184 98 T230 98" stroke="${L('#5b4b3e', '#120d0a')}" stroke-width="1" fill="none"/>`; })()
      + rect(0, 146, VW, 14, L('#7a5f43', '#140f0c')) + rect(0, 150, VW, 1, L('#e9d38a', '#584622')),
    'T-depths': () => sky('sk', L('#e3eaec', '#05080b'), L('#c9d4d8', '#0b1418'))
      + (() => { let s = ''; const c = L('#a8b7be', '#14232b'), g = L('#3fb6c9', '#2ee6ff');
        for (let i = 0; i < 5; i++) { const w = 220 - i * 40, h = 150 - i * 26, x = (VW - w) / 2, y = 160 - h; s += `<path fill="none" stroke="${c}" stroke-width="${6 - i}" d="M${x} 160V${y + 20}Q${x} ${y} ${x + 20} ${y}H${x + w - 20}Q${x + w} ${y} ${x + w} ${y + 20}V160"/>`; s += `<rect class="tw" style="animation-delay:${i * .7}s" x="${x + 6}" y="${y + 28}" width="3" height="2" fill="${g}"/><rect class="tw" style="animation-delay:${i * .5 + .3}s" x="${x + w - 9}" y="${y + 28}" width="3" height="2" fill="${g}"/>`; }
        for (let k = 0; k < 6; k++) s += `<path fill="none" stroke="${L('#b3c0c6', '#0e1a20')}" stroke-width="1" d="M${20 + k * 40} 0Q${30 + k * 40} 24 ${16 + k * 40} 40"/>`;
        return s; })() + rect(0, 150, VW, 10, L('#9fadb3', '#03070a')),
    'T-cosmos': () => sky('sk', L('#e8e6f6', '#05060f'), L('#d4cdee', '#160a2a')) + stars(51, 110, L('#a5a0d8', '#e8f1ff'), VH)
      + `<ellipse cx="170" cy="60" rx="70" ry="16" fill="none" stroke="#7c3aed" stroke-width="2" opacity=".5"/><circle cx="170" cy="60" r="18" fill="${L('#b9b2e6', '#1e1b4b')}"/><circle cx="170" cy="60" r="18" fill="none" stroke="#22d3ee" stroke-width="1.5" opacity=".8"/><ellipse class="dr" style="animation-duration:90s" cx="60" cy="110" rx="50" ry="10" fill="#be185d" opacity=".18"/>`,
    'P-home': n => sky('sk', n ? '#0c1020' : L('#d9eef0', '#122236'), n ? '#26203a' : L('#fbe3c8', '#3a2b3f'))
      + (n ? stars(9, 60, '#fdf6e3') : '') + `<circle cx="178" cy="36" r="13" fill="${n ? '#f8f1d8' : L('#f97316', '#fca5a5')}" opacity="${n ? .95 : .55}"/>`
      + clouds(13, 5, L('#ffffff', '#3b3550'), 30, 70)
      + peaks(3, 108, 70, 5, L('#a9c3c6', '#22323e')) + peaks(19, 124, 44, 7, L('#7fa0a3', '#18252e'))
      + (() => { const c = L('#4b5d5a', '#0e171c'); let s = ''; const x = 54, b = 124; // pagoda
        s += rect(x - 3, b - 30, 6, 30, c); for (let i = 0; i < 4; i++) { const w = 22 - i * 4, y = b - 8 - i * 8; s += rect(x - w / 2, y, w, 2, c) + rect(x - w / 2 - 2, y + 1, 2, 1, c) + rect(x + w / 2, y + 1, 2, 1, c); }
        return s + rect(x, b - 42, 1, 8, c); })()
      + pines(29, 140, 14, L('#3f5a4c', '#0b1612'), 16) + rect(0, 146, VW, 14, L('#4d6a55', '#08110d')),
    'P-road': n => sky('sk', n ? '#0b1020' : L('#e4f1e6', '#142433'), n ? '#1f2433' : L('#f6ead2', '#33293a'))
      + (n ? stars(21, 45, '#fdf6e3') : '') + clouds(27, 4, L('#ffffff', '#3b3550'), 24, 60)
      + peaks(33, 100, 50, 6, L('#b8cdbf', '#203029'))
      + (() => { let s = ''; for (let i = 0; i < 5; i++) { const y = 108 + i * 8; s += ridge(40 + i, y, 4, 8, i % 2 ? L('#8fb46f', '#1c2b16') : L('#a7c785', '#22331b'), .3) + rect(0, y + 1, VW, 1, L('#c8e0ef', '#2a4a5c'), .6); } return s; })()
      + (() => { let s = ''; const r = rnd(47); for (let i = 0; i < 10; i++) { const x = R2(r() * VW), h = 30 + R2(r() * 20); s += rect(x, 150 - h, 2, h, L('#4f7a3e', '#0d1a0b')); for (let y = 150 - h; y < 150; y += 7) s += rect(x - 3, y, 3, 1, L('#4f7a3e', '#0d1a0b')) + rect(x + 2, y + 3, 3, 1, L('#4f7a3e', '#0d1a0b')); } return s; })()
      + rect(0, 150, VW, 10, L('#5a6e3d', '#0a1307')),
    'P-depths': () => sky('sk', L('#ece5dc', '#07060a'), L('#d6cbbd', '#120d0c'))
      + (() => { let s = ''; const r = rnd(61), c = L('#c2b29f', '#1d1712');
        for (let x = 0; x < VW; x += 6) { const h = 6 + R2(r() * 22); for (let y = 0; y < h; y += 2) s += rect(x + R2(y / 6), y, Math.max(1, 6 - R2(y / 4)), 2, c); }
        for (let i = 0; i < 6; i++) { const x = 20 + R2(r() * 200), y = 40 + R2(r() * 60); s += `<g class="tw" style="animation-delay:${(i * .6).toFixed(1)}s">${rect(x, y, 3, 4, '#fb923c')}${rect(x + 1, y - 2, 1, 2, '#7c2d12')}${rect(x - 1, y + 4, 5, 1, '#fde68a', .6)}</g>`; }
        for (let i = 0; i < 4; i++) s += `<path fill="none" stroke="${L('#b8a28c', '#2a1d14')}" stroke-width="1.5" d="M${30 + i * 55} 0q-6 30 4 52"/>`;
        return s; })() + ridge(67, 152, 14, 4, L('#ad9a86', '#0b0807'), .8),
    'P-cosmos': () => sky('sk', L('#f2ecf6', '#070614'), L('#e0d2ea', '#1d1030')) + stars(71, 100, L('#c9a96a', '#fdf6e3'), VH)
      + `<path d="M30 110 q30 -40 60 -10 t60 -20 t60 10" fill="none" stroke="#fbbf24" stroke-width="1.5" opacity=".55"/><circle cx="185" cy="50" r="14" fill="#fef3c7" opacity=".85"/>` + clouds(77, 4, L('#d8ccf5', '#4c1d95'), 110, 150)
  };

  /* ---------- battle backdrops (Claude Duet, 2026-12-23) ----------
     The battle scene (app/scene.js) draws a strip of land behind the fighters, picked from where the fight is:
     the scene's name, the Dungeon Master's last lines and the weather. 240 x 90, dark and quiet so the fighters stay clear. */
  const TERR = [
    ['sky', /\b(sky|skies|cloud sea|clouds|heaven|heavens|void|astral|cosmos|star ?field|floating)\b/i],
    ['cave', /\b(caves?|cavern|tunnels?|mines?|underground|crypts?|tombs?|catacombs?|dungeon|vaults?|bunkers?|sewers?|depths|grotto|lair|burrow|pit)\b/i],
    ['snow', /\b(snow|snowy|ice|icy|frozen|frost|glacier|tundra|winter|blizzard|sleet)\b/i],
    ['water', /\b(swamps?|marsh|bog|fen|river|lake|coast|shore|sea|ocean|harbou?r|docks?|beach|flood(ed)?|waterfall|lagoon|delta|wharf|pier|canal)\b/i],
    ['fields', /\b(padd(y|ies)|rice|terraces?|terraced|fields?|farms?|farmland|meadows?|grass(land)?|plains?|steppe|pasture|orchard)\b/i],
    ['forest', /\b(forests?|woods?|woodland|grove|jungle|bamboo|thicket|wilds|trees)\b/i],
    ['desert', /\b(deserts?|sand|sands|dunes?|wasteland|waste|badlands?|ash|scar|salt flats?|scrubland|crater)\b/i],
    ['temple', /\b(temples?|shrines?|monaster(y|ies)|pagoda|palace|sect|courtyard|hall|cathedral|chapel|church|altar|arena|tower)\b/i],
    ['city', /\b(city|cities|street|streets|alley|ruins?|market|town|village|rooftops?|factory|plant|station|highway|mall|suburb|camp|outpost|depot|gate|walls?)\b/i],
    ['mountain', /\b(mountains?|peaks?|cliffs?|pass|ridge|summit|crags?|hills?|canyon|gorge|valley|slopes?)\b/i]];
  function terrain(text) { const t = String(text || ''); for (const [k, re] of TERR) if (re.test(t)) return k; return null; }
  const SG = (a, b) => sky('sg', a, b);
  function moonOf(n, red, x, y) { return n || red ? `<circle cx="${x}" cy="${y}" r="7" fill="${red ? '#ef4444' : '#e5e7eb'}" opacity="${red ? .8 : .7}"/>` + (red ? `<circle cx="${x}" cy="${y}" r="11" fill="#ef4444" opacity=".15"/>` : '') : `<circle cx="${x}" cy="${y}" r="7" fill="#fcd34d" opacity=".45"/>`; }
  const ST = {
    fields: (w, n, red) => SG(n ? '#0b1020' : '#3f6488', n ? '#2a1f33' : '#9a8a70') + (n ? stars(81, 30, '#e5e7eb', 40) : '') + moonOf(n, red, 196, 18)
      + (w === 'P' ? peaks(83, 52, 22, 5, '#2b3a3a') + (() => { let s = ''; for (let i = 0; i < 5; i++) { const y = 54 + i * 7; s += ridge(85 + i, y, 3, 8, i % 2 ? '#284022' : '#2f4a27', .3) + rect(0, y + 1, VW, 1, red ? '#7f1d1d' : '#64748b', .55); } return s; })()
        + (() => { let s = ''; const r = rnd(87); for (let i = 0; i < 4; i++) { const x = 20 + R2(r() * 200), y = 60 + R2(r() * 14); s += rect(x, y, 1, 9, '#3f2d1d') + rect(x - 4, y + 2, 9, 1, '#3f2d1d') + rect(x - 1, y - 2, 3, 2, '#a16207'); } return s; })()
        : ridge(83, 54, 10, 6, '#2b3540', .6) + skyline(89, 56, 4, 14, '#232c36', '#fbbf24', n ? .2 : 0) + ridge(85, 66, 6, 6, '#34402a', .5)
        + (() => { let s = ''; for (let x = 14; x < VW; x += 52) s += rect(x, 40, 2, 30, '#1f2933') + rect(x - 6, 41, 14, 1, '#1f2933'); return s; })() + rect(0, 68, VW, 22, '#2a3322')),
    forest: (w, n) => SG(n ? '#081018' : '#2f5a62', n ? '#14261e' : '#6a8a70') + (n ? stars(91, 25, '#d1fae5', 30) : '') + moonOf(n, 0, 40, 16)
      + pines(93, 52, 18, '#163027', 22) + pines(95, 66, 14, '#0f2219', 28)
      + (w === 'P' ? (() => { let s = ''; const r = rnd(97); for (let i = 0; i < 12; i++) { const x = R2(r() * VW); s += rect(x, 10, 2, 70, '#1d3b24'); for (let y = 14; y < 78; y += 9) s += rect(x, y, 2, 1, '#2f5a35') + rect(x + 2, y - 1, 4, 1, '#2f5a35'); } return s; })()
        : (() => { let s = ''; const r = rnd(97); for (let i = 0; i < 5; i++) { const x = R2(r() * VW); s += rect(x, 30, 2, 46, '#2a1f17') + rect(x - 5, 38, 5, 1, '#2a1f17') + rect(x + 2, 34, 6, 1, '#2a1f17'); } return s + rect(150, 64, 22, 8, '#3b2f2a') + rect(154, 60, 12, 4, '#3b2f2a') + rect(152, 72, 4, 3, '#111') + rect(166, 72, 4, 3, '#111'); })())
      + rect(0, 76, VW, 14, '#0f1d14'),
    snow: (w, n) => SG(n ? '#0b1424' : '#4a5a72', n ? '#1f2a3d' : '#8ba0b8') + (n ? stars(101, 30, '#f8fafc', 40) : '') + moonOf(n, 0, 200, 16)
      + peaks(103, 56, 40, 5, '#b9c6d6') + peaks(105, 66, 24, 7, '#d6dee8')
      + (w === 'P' ? rect(30, 50, 2, 20, '#7c2d12') + rect(44, 50, 2, 20, '#7c2d12') + rect(26, 48, 24, 2, '#991b1b') + rect(28, 52, 20, 1, '#991b1b') : skyline(107, 70, 4, 12, '#5b6878', '#fde68a', n ? .2 : 0))
      + rect(0, 70, VW, 20, '#e2e8f0') + (() => { let s = ''; const r = rnd(109); for (let i = 0; i < 40; i++) s += `<rect class="sn" style="animation-delay:${(r() * 6).toFixed(1)}s" x="${R2(r() * VW)}" y="${R2(r() * 60)}" width="1" height="1" fill="#fff"/>`; return s; })(),
    mountain: (w, n) => SG(n ? '#0b1020' : '#46607e', n ? '#1f1b2e' : '#9a8a7a') + (n ? stars(111, 30, '#e5e7eb', 40) : '') + moonOf(n, 0, 60, 14)
      + peaks(113, 50, 40, 4, '#3d4656') + peaks(115, 64, 30, 6, '#2c3340') + ridge(117, 80, 8, 4, '#232831', .8)
      + (w === 'P' ? clouds(119, 3, '#94a3b8', 40, 52) : rect(170, 28, 2, 26, '#1f2937') + rect(166, 28, 10, 2, '#1f2937') + rect(170, 26, 2, 2, '#ef4444')),
    desert: (w, n) => SG(n ? '#120d1f' : '#6b3f2a', n ? '#3a2214' : '#c58a4a') + (n ? stars(121, 30, '#fde68a', 40) : '') + `<circle cx="180" cy="22" r="10" fill="${n ? '#e5e7eb' : '#fde68a'}" opacity=".6"/>`
      + ridge(123, 58, 12, 8, '#8a5a32', .5) + ridge(125, 70, 10, 6, '#a86f3c', .4)
      + (w === 'P' ? rect(40, 40, 6, 30, '#6b4226') + rect(70, 44, 6, 26, '#6b4226') + rect(40, 38, 36, 6, '#6b4226') : rect(30, 60, 26, 8, '#3f3a36') + rect(36, 55, 14, 5, '#3f3a36') + rect(140, 50, 2, 22, '#2a2522') + rect(136, 51, 10, 1, '#2a2522'))
      + rect(0, 78, VW, 12, '#7a4f2c'),
    water: (w, n) => SG(n ? '#071320' : '#33607a', n ? '#10263a' : '#7a9aa6') + (n ? stars(131, 30, '#e0f2fe', 34) : '') + moonOf(n, 0, 70, 14)
      + (w === 'P' ? peaks(133, 52, 24, 5, '#294250') + rect(150, 40, 3, 22, '#3b2a20') + rect(140, 38, 24, 3, '#5b3a24') : skyline(133, 58, 8, 26, '#1f3442', '#93c5fd', n ? .2 : .05))
      + rect(0, 58, VW, 32, '#1c4152') + (() => { let s = ''; const r = rnd(135); for (let i = 0; i < 26; i++) s += `<rect class="tw" style="animation-delay:${(r() * 4).toFixed(1)}s" x="${R2(r() * VW)}" y="${60 + R2(r() * 26)}" width="${3 + R2(r() * 6)}" height="1" fill="#7dd3fc" opacity=".5"/>`; for (let i = 0; i < 10; i++) { const x = R2(r() * VW); s += rect(x, 70, 1, 12, '#2f5233') + rect(x + 2, 72, 1, 10, '#2f5233'); } return s; })(),
    cave: (w, n, red) => SG('#0a0a10', '#1a1520') + (() => { let s = ''; const r = rnd(141), c = w === 'P' ? '#2a221c' : '#1e2328';
        for (let x = 0; x < VW; x += 6) { const h = 4 + R2(r() * 18); for (let y = 0; y < h; y += 2) s += rect(x + R2(y / 6), y, Math.max(1, 6 - R2(y / 4)), 2, c); }
        s += ridge(143, 60, 20, 6, w === 'P' ? '#231b16' : '#191d22', .8);
        for (let i = 0; i < 6; i++) { const x = 10 + R2(r() * 220), y = 46 + R2(r() * 24), cc = w === 'P' ? (red ? '#ef4444' : '#a78bfa') : '#22d3ee'; s += `<g class="tw" style="animation-delay:${(i * .7).toFixed(1)}s">${rect(x, y, 2, 4, cc)}${rect(x + 2, y + 1, 2, 3, cc, .7)}</g>`; }
        if (w === 'T') for (let k = 0; k < 4; k++) s += rect(0, 12 + k * 3, VW, 1, '#2b3238') + rect(30 + k * 60, 14, 2, 2, '#f59e0b');
        else for (let i = 0; i < 3; i++) { const x = 40 + i * 80; s += `<g class="tw" style="animation-delay:${i}s">${rect(x, 36, 3, 5, '#fb923c')}${rect(x + 1, 34, 1, 2, '#fde68a')}</g>` + rect(x + 1, 41, 1, 10, '#3b2a20'); }
        return s; })() + rect(0, 78, VW, 12, '#120f12'),
    temple: (w, n, red) => SG(n ? '#0b0f1e' : '#4a5a7a', n ? '#2a1a2a' : '#9a7a6a') + (n ? stars(151, 30, '#fde68a', 40) : '') + moonOf(n, red, 200, 16)
      + (w === 'P' ? (() => { let s = ''; const c = '#3a1f1f'; s += rect(20, 30, 2, 44, c) + rect(56, 30, 2, 44, c) + rect(14, 28, 50, 3, '#7f1d1d') + rect(18, 34, 42, 2, '#7f1d1d');
          const x = 150, b = 74; s += rect(x - 3, b - 40, 6, 40, '#2a2030'); for (let i = 0; i < 5; i++) { const ww = 34 - i * 6, y = b - 8 - i * 9; s += rect(x - ww / 2, y, ww, 2, '#4a2a2a') + rect(x - ww / 2 - 2, y + 1, 2, 1, '#4a2a2a') + rect(x + ww / 2, y + 1, 2, 1, '#4a2a2a'); }
          for (let i = 0; i < 4; i++) s += `<g class="tw" style="animation-delay:${i * .8}s">${rect(90 + i * 14, 50, 3, 4, '#f97316')}</g>`; return s; })()
        : (() => { let s = ''; const c = '#262b36'; s += rect(70, 22, 100, 54, c) + rect(110, 8, 20, 14, c) + rect(119, 2, 2, 6, c);
          for (let i = 0; i < 5; i++) s += rect(78 + i * 18, 34, 6, 14, '#f59e0b', .35) + rect(80 + i * 18, 36, 2, 10, '#fde68a', .4);
          s += `<circle cx="120" cy="16" r="4" fill="none" stroke="#f59e0b" stroke-width="1.5" opacity=".7"/>`; return s; })())
      + rect(0, 76, VW, 14, '#1d1a22') + rect(0, 76, VW, 1, '#3a3442'),
    city: (w, n, red) => SG(n ? '#090d1a' : '#425a78', n ? '#261a2c' : '#8a7a70') + (n ? stars(161, 26, '#e5e7eb', 30) : '') + moonOf(n, red, 30, 14)
      + (w === 'P' ? (() => { let s = ''; const r = rnd(163); for (let x = -4; x < VW; x += 30) { const h = 16 + R2(r() * 14), b = 74; s += rect(x + 3, b - h, 24, h, '#2a2228') + rect(x, b - h - 3, 30, 3, '#3a2a2a') + rect(x + 2, b - h - 5, 26, 2, '#3a2a2a'); if (r() < .6) s += `<g class="tw" style="animation-delay:${(r() * 3).toFixed(1)}s">${rect(x + 12, b - h + 4, 4, 5, '#f97316')}</g>`; } return s; })()
        : skyline(163, 60, 18, 46, '#1f2630', '#fbbf24', n ? .35 : .08) + skyline(165, 74, 8, 22, '#171c24', '#60a5fa', n ? .25 : .05) + rect(100, 50, 30, 3, '#3f3f46') + rect(104, 53, 2, 20, '#3f3f46'))
      + rect(0, 74, VW, 16, '#16181d'),
    sky: (w, n) => SG('#070614', '#241240') + stars(171, 70, '#f5f3ff', 90) + clouds(173, 5, '#4c1d95', 50, 80) + `<circle cx="190" cy="24" r="12" fill="${w === 'P' ? '#fef3c7' : '#22d3ee'}" opacity=".6"/>`
  };
  function stage(kind, w, n, red) { const o = VH; VH = 90; try { return `<svg viewBox="0 0 ${VW} 90" preserveAspectRatio="xMidYMax slice" shape-rendering="crispEdges">${(ST[kind] || ST.fields)(w === 'P' ? 'P' : 'T', !!n, !!red)}</svg>`; } finally { VH = o; } }

  /* ---------- where are we? ---------- */
  function dark() { const t = R.dataset.theme; if (t === 'dark') return true; if (t === 'light') return false; try { return !!(W.matchMedia && W.matchMedia('(prefers-color-scheme: dark)').matches); } catch (e) { return false; } }
  function now() {
    const H = W.gocHost; let g = null; try { g = H && H.G && H.G(); } catch (e) {}
    const w = R.dataset.world === 'P' ? 'P' : 'T';
    let s = 'home';
    if (g) s = g.type === 'god' ? 'cosmos' : (g.dive ? 'depths' : 'road');
    let n = false; try { n = !!(g && g.wt && W.gocDayNight && W.gocDayNight.isNight && W.gocDayNight.isNight(g.wt.hour)); } catch (e) {}
    if (!g) { const h = new Date().getHours(); n = h >= 20 || h < 6; }
    /* Claude Duet, 2026-12-24: a night sky under the light theme made the home menu's grey text hard to read; night shows in the dark theme only */
    if (n && !dark()) n = false;
    return { w, s, n };
  }
  let el = null, key = '';
  function draw() {
    if (!D.body) return;
    const hc = R.classList.contains('hc');
    if (hc) { if (el) el.hidden = true; off(); key = ''; return; }
    const { w, s, n } = now(), k = w + '-' + s + (n ? '-n' : '');
    if (k === key && el && !el.hidden) return;
    key = k;
    if (!el) { el = D.createElement('div'); el.id = 'gocScenery'; el.setAttribute('aria-hidden', 'true'); D.body.insertBefore(el, D.body.firstChild); }
    const f = SC[w + '-' + s] || SC[w + '-home'];
    el.hidden = false; el.dataset.k = k;
    el.innerHTML = `<svg viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="xMidYMax slice" shape-rendering="crispEdges">${f(n)}</svg>`;
    el.style.background = TOP; /* on a tall phone screen the land sits in the lower half and its sky colour fills the top */
    if (!R.classList.contains('scn')) R.classList.add('scn');
  }

  const css = D.createElement('style');
  css.textContent = `#gocScenery{position:fixed;inset:0;z-index:-1;pointer-events:none;overflow:hidden;opacity:.55}
#gocScenery svg{position:absolute;left:0;bottom:0;width:100%;height:max(48vh,66.7vw);display:block;image-rendering:pixelated}
html.scn body::before{opacity:0}
html.scn .pvstage{background:color-mix(in srgb,var(--panel) 90%,transparent)} /* Pantheon: hint and feed sat straight on the skyline */
:root[data-theme=dark] #gocScenery{opacity:.7}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]) #gocScenery{opacity:.7}}
#gocScenery .tw{animation:scnTw 4s steps(2) infinite}
#gocScenery .dr{animation:scnDr 80s linear infinite alternate}
@keyframes scnTw{50%{opacity:.25}}
@keyframes scnDr{to{transform:translateX(24px)}}
.gscbg .tw{animation:scnTw 4s steps(2) infinite}.gscbg .sn{animation:scnSn 6s linear infinite}
@keyframes scnSn{from{transform:translateY(-10px)}to{transform:translateY(70px)}}
@media (prefers-reduced-motion:reduce){.gscbg .tw,.gscbg .sn{animation:none}}
html.fxoff .gscbg .tw,html.fxoff .gscbg .sn{animation:none}
html.hc #gocScenery{display:none}
@media (prefers-reduced-motion:reduce){#gocScenery .tw,#gocScenery .dr{animation:none}}
html.fxoff #gocScenery .tw,html.fxoff #gocScenery .dr{animation:none}`;
  D.head.appendChild(css);

  function fxSync() { try { R.classList.toggle('fxoff', localStorage.getItem('goc-fx') === 'off'); } catch (e) {} }
  /* Claude Duet, 2026-12-24: classList.remove() rewrites the class attribute even when the class is absent, and the
     observer below then calls tick() again, forever: with High contrast on (or scenery off) the page froze on load.
     Touch the attribute only when something changes. */
  function off() { if (R.classList.contains('scn')) R.classList.remove('scn'); }
  function tick() { if (W.gocSceneryOff) { if (el) el.hidden = true; off(); return; } fxSync(); draw(); }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', tick); else tick();
  new MutationObserver(tick).observe(R, { attributes: true, attributeFilter: ['data-world', 'data-theme', 'class'] });
  setInterval(tick, 2500);
  W.gocScenery = { terrain, stage, kinds: Object.keys(ST), draw: () => { key = ''; draw(); }, scenes: Object.keys(SC), now, top: (k, n) => { (SC[k] || SC['T-home'])(!!n); return TOP; }, svg: (k, n) => `<svg viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="xMidYMax slice" shape-rendering="crispEdges">${(SC[k] || SC['T-home'])(!!n)}</svg>` };
})();
