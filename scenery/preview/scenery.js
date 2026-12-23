/* Claude Duet, 2026-12-22 (Jonathan: "I want better backgrounds for every theme and interface").
   app/scenery.js (Claude-owned): a pixel-art backdrop behind every screen, drawn in code.
   One fixed layer under the app, picked by world (Machine Age / Primal Age), by where you are
   (home menu, on the road, the Dungeon Dive, the god modes) and by day or night in the story.
   It replaces the faint pattern while it shows. High contrast turns it off (plain background),
   and with animations off nothing in it moves. Nothing here changes play. */
(function () {
  'use strict';
  const W = window, D = document, R = D.documentElement;
  const VW = 240, VH = 160; // drawn small and scaled up, so every block reads as a pixel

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
      + (n ? stars(7, 60, '#e2f3ff') : '') + `<circle cx="190" cy="34" r="12" fill="${n ? '#e6edf5' : L('#ffe3a3', '#f59e8b')}" opacity=".9"/>`
      + skyline(11, 118, 20, 62, L('#7d9aa6', '#1c3340'), n ? '#ffd166' : L('#cfe7ee', '#ffd166'), n ? .4 : .15)
      + skyline(23, 132, 10, 38, L('#56707c', '#122631'), n ? '#7ef0ff' : L('#e7f3f6', '#7ef0ff'), n ? .3 : .1)
      + `<g class="dr" style="animation-duration:70s">${rect(40, 50, 4, 1, '#334')}${rect(41, 49, 2, 1, '#334')}${rect(42, 51, 1, 1, '#f43')}</g>`
      + ridge(5, 146, 12, 4, L('#3c4f58', '#0a161d'), .9) + rect(0, 150, VW, 10, L('#2f3e45', '#070f14')),
    'T-road': n => sky('sk', n ? '#0a0f24' : L('#bfe0e8', '#13263a'), n ? '#2a1b33' : L('#f3e2c4', '#30243a'))
      + (n ? stars(17, 50, '#dbeafe') : `<circle cx="60" cy="30" r="10" fill="${L('#fff1c1', '#f6a37f')}" opacity=".85"/>`)
      + skyline(31, 104, 8, 30, L('#a5bcc4', '#1d3140'), '#ffd166', n ? .25 : 0)
      + ridge(37, 122, 18, 6, L('#c9a77a', '#3a2c24'), .6) + ridge(41, 138, 10, 4, L('#a8865c', '#271d17'), .7)
      + (() => { let s = ''; for (let x = 8; x < VW; x += 46) s += rect(x, 96, 2, 42, L('#5b4b3e', '#120d0a')) + rect(x - 6, 96, 14, 2, L('#5b4b3e', '#120d0a')); return s + `<path d="M0 98 Q23 106 46 98 T92 98 T138 98 T184 98 T230 98" stroke="${L('#5b4b3e', '#120d0a')}" stroke-width="1" fill="none"/>`; })()
      + rect(0, 146, VW, 14, L('#7a5f43', '#140f0c')) + rect(0, 150, VW, 1, L('#e9d38a', '#584622')),
    'T-depths': () => sky('sk', L('#4a5961', '#05080b'), L('#2d383d', '#0b1418'))
      + (() => { let s = ''; const c = L('#6b7d86', '#14232b'), g = L('#89f0ff', '#2ee6ff');
        for (let i = 0; i < 5; i++) { const w = 220 - i * 40, h = 150 - i * 26, x = (VW - w) / 2, y = 160 - h; s += `<path fill="none" stroke="${c}" stroke-width="${6 - i}" d="M${x} 160V${y + 20}Q${x} ${y} ${x + 20} ${y}H${x + w - 20}Q${x + w} ${y} ${x + w} ${y + 20}V160"/>`; s += `<rect class="tw" style="animation-delay:${i * .7}s" x="${x + 6}" y="${y + 28}" width="3" height="2" fill="${g}"/><rect class="tw" style="animation-delay:${i * .5 + .3}s" x="${x + w - 9}" y="${y + 28}" width="3" height="2" fill="${g}"/>`; }
        for (let k = 0; k < 6; k++) s += `<path fill="none" stroke="${L('#3b4a52', '#0e1a20')}" stroke-width="1" d="M${20 + k * 40} 0Q${30 + k * 40} 24 ${16 + k * 40} 40"/>`;
        return s; })() + rect(0, 150, VW, 10, L('#26323a', '#03070a')),
    'T-cosmos': () => sky('sk', '#05060f', '#160a2a') + stars(51, 110, '#e8f1ff', VH)
      + `<ellipse cx="170" cy="60" rx="70" ry="16" fill="none" stroke="#7c3aed" stroke-width="2" opacity=".5"/><circle cx="170" cy="60" r="18" fill="#1e1b4b"/><circle cx="170" cy="60" r="18" fill="none" stroke="#22d3ee" stroke-width="1.5" opacity=".8"/><ellipse class="dr" style="animation-duration:90s" cx="60" cy="110" rx="50" ry="10" fill="#be185d" opacity=".18"/>`,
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
    'P-depths': () => sky('sk', L('#5a5048', '#07060a'), L('#3a332c', '#120d0c'))
      + (() => { let s = ''; const r = rnd(61), c = L('#7a6c5e', '#1d1712');
        for (let x = 0; x < VW; x += 6) { const h = 6 + R2(r() * 22); for (let y = 0; y < h; y += 2) s += rect(x + R2(y / 6), y, Math.max(1, 6 - R2(y / 4)), 2, c); }
        for (let i = 0; i < 6; i++) { const x = 20 + R2(r() * 200), y = 40 + R2(r() * 60); s += `<g class="tw" style="animation-delay:${(i * .6).toFixed(1)}s">${rect(x, y, 3, 4, '#fb923c')}${rect(x + 1, y - 2, 1, 2, '#7c2d12')}${rect(x - 1, y + 4, 5, 1, '#fde68a', .6)}</g>`; }
        for (let i = 0; i < 4; i++) s += `<path fill="none" stroke="${L('#5b4636', '#2a1d14')}" stroke-width="1.5" d="M${30 + i * 55} 0q-6 30 4 52"/>`;
        return s; })() + ridge(67, 152, 14, 4, L('#4a3f36', '#0b0807'), .8),
    'P-cosmos': () => sky('sk', '#070614', '#1d1030') + stars(71, 100, '#fdf6e3', VH)
      + `<path d="M30 110 q30 -40 60 -10 t60 -20 t60 10" fill="none" stroke="#fbbf24" stroke-width="1.5" opacity=".55"/><circle cx="185" cy="50" r="14" fill="#fef3c7" opacity=".85"/>` + clouds(77, 4, '#4c1d95', 110, 150)
  };

  /* ---------- where are we? ---------- */
  function now() {
    const H = W.gocHost; let g = null; try { g = H && H.G && H.G(); } catch (e) {}
    const w = R.dataset.world === 'P' ? 'P' : 'T';
    let s = 'home';
    if (g) s = g.type === 'god' ? 'cosmos' : (g.dive ? 'depths' : 'road');
    let n = false; try { n = !!(g && g.wt && W.gocDayNight && W.gocDayNight.isNight && W.gocDayNight.isNight(g.wt.hour)); } catch (e) {}
    if (!g) { const h = new Date().getHours(); n = h >= 20 || h < 6; }
    return { w, s, n };
  }
  let el = null, key = '';
  function draw() {
    if (!D.body) return;
    const hc = R.classList.contains('hc');
    if (hc) { if (el) el.hidden = true; R.classList.remove('scn'); key = ''; return; }
    const { w, s, n } = now(), k = w + '-' + s + (n ? '-n' : '');
    if (k === key && el && !el.hidden) return;
    key = k;
    if (!el) { el = D.createElement('div'); el.id = 'gocScenery'; el.setAttribute('aria-hidden', 'true'); D.body.insertBefore(el, D.body.firstChild); }
    const f = SC[w + '-' + s] || SC[w + '-home'];
    el.hidden = false; el.dataset.k = k;
    el.innerHTML = `<svg viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="xMidYMax slice" shape-rendering="crispEdges">${f(n)}</svg>`;
    el.style.background = TOP; /* on a tall phone screen the land sits in the lower half and its sky colour fills the top */
    R.classList.add('scn');
  }

  const css = D.createElement('style');
  css.textContent = `#gocScenery{position:fixed;inset:0;z-index:-1;pointer-events:none;overflow:hidden;opacity:.55}
#gocScenery svg{position:absolute;left:0;bottom:0;width:100%;height:max(48vh,66.7vw);display:block;image-rendering:pixelated}
html.scn body::before{opacity:0}
:root[data-theme=dark] #gocScenery{opacity:.7}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]) #gocScenery{opacity:.7}}
#gocScenery .tw{animation:scnTw 4s steps(2) infinite}
#gocScenery .dr{animation:scnDr 80s linear infinite alternate}
@keyframes scnTw{50%{opacity:.25}}
@keyframes scnDr{to{transform:translateX(24px)}}
html.hc #gocScenery{display:none}
@media (prefers-reduced-motion:reduce){#gocScenery .tw,#gocScenery .dr{animation:none}}
html.fxoff #gocScenery .tw,html.fxoff #gocScenery .dr{animation:none}`;
  D.head.appendChild(css);

  function fxSync() { try { R.classList.toggle('fxoff', localStorage.getItem('goc-fx') === 'off'); } catch (e) {} }
  function tick() { if (W.gocSceneryOff) { if (el) el.hidden = true; R.classList.remove('scn'); return; } fxSync(); draw(); }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', tick); else tick();
  new MutationObserver(tick).observe(R, { attributes: true, attributeFilter: ['data-world', 'class'] });
  setInterval(tick, 2500);
  W.gocScenery = { draw: () => { key = ''; draw(); }, scenes: Object.keys(SC), now, top: (k, n) => { (SC[k] || SC['T-home'])(!!n); return TOP; }, svg: (k, n) => `<svg viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="xMidYMax slice" shape-rendering="crispEdges">${(SC[k] || SC['T-home'])(!!n)}</svg>` };
})();
