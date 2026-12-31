/* Hero cards (Claude Duet, 2026-12-22). Jonathan asked to keep building the list in "What God of the Cataclysm needs
   next"; this is the lighter "Playing with others" idea: share a hero card as a picture.
   What lives here (window.gocHeroCard):
   - card(c, g): draws a 1080 x 1350 picture of one hero: the pixel portrait, name, race and class, level, hit points and
     armor, the six ability scores, alignment, scars (app/legacy.js), a few of the hero's achievements, the run and age, and
     the player's gamer tag.
   - A 📸 Card chip on each hero in the Party tab opens the same Share / Save picture sheet as the invention cards
     (app/share.js, #shPop). Nothing here changes the game or the save. */
(function () {
  'use strict';
  const W = window;
  const H = () => W.gocHost || {};
  const G = () => { try { return H().G(); } catch (e) { return null; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const AGE = { P: { name: 'The Primal Age', a: '#0f2e24', b: '#05110d', glow: '#34d399' }, T: { name: 'The Machine Age', a: '#3a1d0e', b: '#120805', glow: '#fb923c' } };
  const AB = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
  const mod = n => { const m = Math.floor(((+n || 10) - 10) / 2); return (m >= 0 ? '+' : '') + m; };
  const tagOf = () => { try { if (W.gocTester && W.gocTester.tag) return W.gocTester.tag; } catch (e) {} try { const p = W.gocProfile && W.gocProfile.data; if (p && p.name) return p.name; } catch (e) {} return ''; };
  // the frame color follows the hero's level
  const frame = lv => lv >= 17 ? '#f59e0b' : lv >= 11 ? '#a855f7' : lv >= 5 ? '#3b82f6' : '#22c55e';

  // the portrait as the page already draws it (the Party tab's own SVG), serialized whole; the game's own drawing if not shown
  function svgURL(sv) {
    const k = sv.cloneNode(true);
    k.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); k.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
    k.setAttribute('width', '320'); k.setAttribute('height', '480');
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(k));
  }
  function load(url) { return new Promise(res => { if (!url) return res(null); const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = url; }); }
  async function portrait(c) {
    const tries = [];
    try { for (const cd of document.querySelectorAll('.pc2')) { const n = cd.querySelector('.pc2h .n'); const sv = n && n.textContent === c.name && cd.querySelector('svg'); if (sv) tries.push(() => svgURL(sv)); } } catch (e) {}
    tries.push(() => { const h = H(); return h.pxURL ? h.pxURL(h.pxOf(c)) : null; });
    tries.push(() => { const h = H(), d = document.createElement('div'); d.innerHTML = h.pxSVG(h.pxOf(c), 6); const sv = d.querySelector('svg'); return sv ? svgURL(sv) : null; });
    for (const t of tries) { let u = null; try { u = t(); } catch (e) { u = null; } const im = await load(u); if (im && im.width) return im; }
    return null;
  }
  function wrap(x, text, maxW, maxLines) {
    const words = String(text || '').split(/\s+/).filter(Boolean), lines = []; let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (x.measureText(t).width <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; } }
    if (cur) lines.push(cur);
    return lines.slice(0, maxLines);
  }

  async function card(c, g) {
    g = g || G() || {};
    const Wd = 1080, Ht = 1350, cv = document.createElement('canvas'); cv.width = Wd; cv.height = Ht;
    const x = cv.getContext('2d'), age = AGE[g.world] || AGE.T, lv = +c.level || 1, col = frame(lv);
    const fam = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) {}
    const bg = x.createLinearGradient(0, 0, 0, Ht); bg.addColorStop(0, age.a); bg.addColorStop(1, age.b); x.fillStyle = bg; x.fillRect(0, 0, Wd, Ht);
    const halo = x.createRadialGradient(Wd / 2, 400, 30, Wd / 2, 400, 380); halo.addColorStop(0, col + '66'); halo.addColorStop(1, col + '00'); x.fillStyle = halo; x.fillRect(0, 0, Wd, Ht);
    x.strokeStyle = col; x.lineWidth = 14; x.strokeRect(28, 28, Wd - 56, Ht - 56);
    x.strokeStyle = col + '55'; x.lineWidth = 3; x.strokeRect(54, 54, Wd - 108, Ht - 108);
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.fillStyle = age.glow; x.font = '700 40px ' + fam; x.fillText('HERO OF THE CATACLYSM', Wd / 2, 130);
    const im = await portrait(c);
    x.imageSmoothingEnabled = false;
    if (im) {
      x.fillStyle = 'rgba(0,0,0,.28)'; x.beginPath(); x.ellipse(Wd / 2, 668, 130, 14, 0, 0, Math.PI * 2); x.fill();
      x.drawImage(im, Wd / 2 - 168, 170, 336, 504);
    }
    // name and class
    let y = 760;
    x.fillStyle = '#ffffff'; let ns = 84; x.font = '800 ' + ns + 'px ' + fam;
    while (x.measureText(c.name || '').width > Wd - 180 && ns > 48) { ns -= 4; x.font = '800 ' + ns + 'px ' + fam; }
    x.shadowColor = col; x.shadowBlur = 24; x.fillText(c.name || 'Hero', Wd / 2, y); x.shadowBlur = 0;
    y += 56; x.fillStyle = '#e2e8f0'; x.font = '600 38px ' + fam;
    x.fillText(`Level ${lv} ${c.race || ''} ${c.cls || ''}`.replace(/\s+/g, ' ').trim(), Wd / 2, y);
    y += 46; x.fillStyle = '#cbd5e1'; x.font = '400 32px ' + fam;
    x.fillText([c.sub || '', c.align || '', 'HP ' + (+c.maxhp || 0), 'AC ' + (+c.ac || 0)].filter(Boolean).join(' · '), Wd / 2, y);
    // abilities
    y += 40; const bw = 140, gap = 14, x0 = (Wd - (bw * 6 + gap * 5)) / 2;
    AB.forEach((a, i) => {
      const bx = x0 + i * (bw + gap), v = (c.stats || {})[a];
      x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(bx, y, bw, 120); x.strokeStyle = col + '88'; x.lineWidth = 2; x.strokeRect(bx, y, bw, 120);
      x.fillStyle = age.glow; x.font = '700 28px ' + fam; x.fillText(a.toUpperCase(), bx + bw / 2, y + 36);
      x.fillStyle = '#ffffff'; x.font = '800 44px ' + fam; x.fillText(String(v == null ? '—' : v), bx + bw / 2, y + 82);
      x.fillStyle = '#cbd5e1'; x.font = '400 24px ' + fam; x.fillText(v == null ? '' : mod(v), bx + bw / 2, y + 110);
    });
    y += 168;
    // scars and achievements
    const bits = [];
    if ((c.scars || []).length) bits.push('Scars: ' + c.scars.join(', '));
    if ((c.ach || []).length) bits.push('Deeds: ' + c.ach.slice(-3).join(', ') + (c.ach.length > 3 ? ' and ' + (c.ach.length - 3) + ' more' : ''));
    x.fillStyle = '#e2e8f0'; x.font = '400 32px ' + fam;
    for (const b of bits) for (const l of wrap(x, b, Wd - 220, 2)) { x.fillText(l, Wd / 2, y); y += 42; }
    // footer
    x.fillStyle = col; x.fillRect(120, Ht - 250, Wd - 240, 3);
    const tag = tagOf();
    x.fillStyle = '#ffffff'; x.font = '700 40px ' + fam; x.fillText(tag ? 'Played by ' + tag : String(g.title || '').slice(0, 40), Wd / 2, Ht - 190);
    x.fillStyle = '#cbd5e1'; x.font = '400 32px ' + fam; x.fillText([tag ? String(g.title || '').slice(0, 36) : '', age.name].filter(Boolean).join(' · '), Wd / 2, Ht - 142);
    x.fillStyle = age.glow; x.font = '800 38px ' + fam; x.fillText('GOD OF THE CATACLYSM', Wd / 2, Ht - 84);
    return cv;
  }

  const blobOf = cv => new Promise(r => cv.toBlob(b => r(b), 'image/png'));
  const fileName = n => String(n || 'hero').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) + '-hero.png';
  async function open(name) {
    const g = G(); const c = g && (g.chars || []).find(h => h.name === name); if (!c) return;
    const old = document.getElementById('shPop'); if (old) old.remove();
    const box = document.createElement('div'); box.id = 'shPop'; box.className = 'shpop'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Hero card');
    box.innerHTML = `<div class="card shsheet"><div class="shhead"><b>📸 Hero card</b><button class="chip" data-sh="close" aria-label="Close">✕</button></div><p class="muted" style="margin:4px 0 8px">Drawing ${esc(c.name)}…</p></div>`;
    document.body.appendChild(box);
    const cv = await card(c, g), b = await blobOf(cv), url = URL.createObjectURL(b), file = new File([b], fileName(c.name), { type: 'image/png' });
    const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    box.querySelector('.shsheet').innerHTML = `<div class="shhead"><b>📸 ${esc(c.name)}</b><button class="chip" data-sh="close" aria-label="Close">✕</button></div>
      <img class="shimg" src="${url}" alt="Hero card for ${esc(c.name)}">
      <div class="row" style="gap:8px;margin-top:10px;justify-content:center">${canShare ? '<button class="pri" data-sh="share">Share</button>' : ''}<button class="${canShare ? '' : 'pri'}" data-sh="save">Save picture</button></div>
      <p class="muted" style="font-size:12.5px;text-align:center;margin:8px 0 0">${tagOf() ? '' : 'Pick a gamer tag on your profile to put your name on the card. '}Post it anywhere: the card says which game it is from.</p>`;
    box._save = () => { const a = document.createElement('a'); a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); };
    box._share = async () => { try { await navigator.share({ files: [file], title: c.name, text: 'Meet ' + c.name + ', my hero in God of the Cataclysm.' }); } catch (e) {} };
  }
  // the share sheet's close, share and save buttons are handled by app/share.js; this covers the case it isn't loaded
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-hc]'); if (t) { e.preventDefault(); open(t.getAttribute('data-hc')); return; }
    if (W.gocShare) return;
    const s = e.target.closest && e.target.closest('[data-sh]'), box = document.getElementById('shPop'); if (!s || !box) return;
    const a = s.dataset.sh; if (a === 'close') box.remove(); else if (a === 'share' && box._share) box._share(); else if (a === 'save' && box._save) box._save();
  });

  function deco() {
    const g = G(); if (!g || g.type === 'god' || !Array.isArray(g.chars)) return;
    for (const cd of document.querySelectorAll('.pc2')) {
      const n = cd.querySelector('.pc2h .n'); if (!n || cd.querySelector('.hcBtn')) continue;
      const c = g.chars.find(h => h.name === n.textContent); if (!c) continue;
      const b = document.createElement('button'); b.className = 'chip hcBtn'; b.type = 'button'; b.textContent = '📸 Card'; b.setAttribute('data-hc', c.name); b.setAttribute('aria-label', 'Share a picture card of ' + c.name);
      cd.querySelector('.pc2h').appendChild(b);
    }
  }
  let tmr = 0;
  const mo = new MutationObserver(() => { if (tmr) return; tmr = setTimeout(() => { tmr = 0; try { deco(); } catch (e) {} }, 300); });
  (function start() { if (document.body) mo.observe(document.body, { childList: true, subtree: true }); else setTimeout(start, 100); })();
  const css = document.createElement('style');
  css.textContent = '.hcBtn{padding:2px 8px;min-height:32px;font-size:12.5px}';
  (document.head || document.documentElement).appendChild(css);

  W.gocHeroCard = { card, open };
})();
