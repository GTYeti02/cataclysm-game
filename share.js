/* Share cards (Claude Duet, 2026-12-22). From the market research Jonathan asked for ("God of the Cataclysm: market research
   and pitches", pitch 3, with Grok's Run Recap idea): each invention made with Combine on the crafting table can become a
   picture to post or send. It shows the invention's pixel icon, name, how rare it is, what went into it, what it does, the
   hero who made it and the player's gamer tag.

   What lives here (window.gocShare):
   - card(o): draws the picture (1080 x 1350, a phone-friendly portrait) and returns a canvas. o = {name, note, tier, mats,
     hero, world, tag}.
   - open(o): a sheet with the picture, Share (the phone's share sheet, where it has one) and Save picture.
   - A 📸 Share card button appears in the crafting table's message after a new invention, and a 📸 on each row of
     Journal > My inventions (craft.js). Nothing here changes the game or the save. */
(function () {
  'use strict';
  const W = window;
  const H = () => W.gocHost || {};
  const G = () => { try { return H().G(); } catch (e) { return null; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const TIER = [['Odd', '#94a3b8'], ['Uncommon', '#22c55e'], ['Rare', '#3b82f6'], ['Very rare', '#a855f7'], ['Legendary', '#f59e0b']];
  const AGE = { P: { name: 'The Primal Age', a: '#0f2e24', b: '#05110d', glow: '#34d399' }, T: { name: 'The Machine Age', a: '#3a1d0e', b: '#120805', glow: '#fb923c' } };

  function tagOf() {
    try { if (W.gocTester && W.gocTester.tag) return W.gocTester.tag; } catch (e) {}
    try { const p = W.gocProfile && W.gocProfile.data; if (p && p.name) return p.name; } catch (e) {}
    return '';
  }
  function iconImg(name) {
    return new Promise(res => {
      try {
        let svg = W.invIcon(W.invPic ? W.invPic(name) : W.invCat(name), 0, 480);
        svg = svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
        const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null);
        im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      } catch (e) { res(null); }
    });
  }
  function wrap(x, text, maxW, maxLines) {
    const words = String(text || '').split(/\s+/).filter(Boolean), lines = []; let cur = '';
    for (const w of words) { const t = cur ? cur + ' ' + w : w; if (x.measureText(t).width <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; } }
    if (cur) lines.push(cur);
    if (lines.length > maxLines) { const cut = lines.slice(0, maxLines); let last = cut[maxLines - 1]; while (last && x.measureText(last + '…').width > maxW) last = last.replace(/\s*\S+$/, ''); cut[maxLines - 1] = last + '…'; return cut; }
    return lines;
  }
  function fit(x, text, maxW, size, min, weight, fam) { let s = size; do { x.font = weight + ' ' + s + 'px ' + fam; if (x.measureText(text).width <= maxW) break; s -= 4; } while (s > min); return s; }

  async function card(o) {
    const Wd = 1080, Ht = 1350, cv = document.createElement('canvas'); cv.width = Wd; cv.height = Ht;
    const x = cv.getContext('2d'), age = AGE[o.world] || AGE.T, t = TIER[Math.max(0, Math.min(4, +o.tier || 0))];
    const fam = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) {}
    // background and frame
    const bg = x.createLinearGradient(0, 0, 0, Ht); bg.addColorStop(0, age.a); bg.addColorStop(1, age.b); x.fillStyle = bg; x.fillRect(0, 0, Wd, Ht);
    const halo = x.createRadialGradient(Wd / 2, 470, 40, Wd / 2, 470, 420); halo.addColorStop(0, t[1] + '66'); halo.addColorStop(1, t[1] + '00'); x.fillStyle = halo; x.fillRect(0, 0, Wd, Ht);
    x.strokeStyle = t[1]; x.lineWidth = 14; x.strokeRect(28, 28, Wd - 56, Ht - 56);
    x.strokeStyle = t[1] + '55'; x.lineWidth = 3; x.strokeRect(54, 54, Wd - 108, Ht - 108);
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    // header
    x.fillStyle = age.glow; x.font = '700 40px ' + fam; x.fillText('NEW INVENTION', Wd / 2, 140);
    x.fillStyle = t[1]; x.font = '700 34px ' + fam; x.fillText(t[0].toUpperCase(), Wd / 2, 190);
    // Claude Duet, 2026-12-22 (polish): measure the words first, then size the icon to the room left, so a long name
    // is never cut off and a long note never runs into the footer.
    const W2 = Wd - 180;
    let ns = 84, nameLines = [];
    for (; ns >= 48; ns -= 4) { x.font = '800 ' + ns + 'px ' + fam; nameLines = wrap(x, o.name, W2, 9); if (nameLines.length <= (ns > 64 ? 2 : 3)) break; }
    if (nameLines.length > 3) { x.font = '800 ' + ns + 'px ' + fam; nameLines = wrap(x, o.name, W2, 3); }
    const mats = (o.mats || []).map(m => m.qty + ' ' + m.name).join(' + ');
    x.font = '600 36px ' + fam; const matLines = mats ? wrap(x, 'Made from ' + mats, Wd - 200, 2) : [];
    const note = String(o.note || '').replace(/^[^:]*invention:\s*/i, '');
    x.font = '400 32px ' + fam; const noteLines = note ? wrap(x, note.charAt(0).toUpperCase() + note.slice(1), Wd - 220, 3) : [];
    const textH = nameLines.length * (ns + 10) + matLines.length * 50 + (noteLines.length ? 26 + noteLines.length * 42 : 0);
    const top = 220, bottom = Ht - 300, iconH = Math.max(220, Math.min(440, bottom - top - textH - 70));
    const iconW = Math.round(iconH * 480 / 440);
    // the icon
    const im = await iconImg(o.name);
    x.imageSmoothingEnabled = false;
    if (im) x.drawImage(im, Wd / 2 - iconW / 2, top + 20, iconW, iconH); else { x.font = Math.round(iconH * 0.5) + 'px ' + fam; x.fillText('🛠️', Wd / 2, top + 20 + iconH * 0.7); }
    // name
    let y = top + 20 + iconH + 40 + ns * 0.8;
    x.fillStyle = '#ffffff'; x.font = '800 ' + ns + 'px ' + fam; x.shadowColor = t[1]; x.shadowBlur = 24;
    for (const l of nameLines) { x.fillText(l, Wd / 2, y); y += ns + 10; }
    x.shadowBlur = 0;
    // made from
    if (matLines.length) { x.fillStyle = '#e2e8f0'; x.font = '600 36px ' + fam; for (const l of matLines) { y += 6; x.fillText(l, Wd / 2, y + 30); y += 44; } }
    // what it does
    if (noteLines.length) { y += 26; x.fillStyle = '#cbd5e1'; x.font = '400 32px ' + fam; for (const l of noteLines) { x.fillText(l, Wd / 2, y + 28); y += 42; } }
    // footer
    x.fillStyle = t[1]; x.fillRect(120, Ht - 250, Wd - 240, 3);
    x.fillStyle = '#ffffff'; x.font = '700 40px ' + fam;
    const tag = o.tag || tagOf();
    const by = tag ? 'Invented by ' + tag : 'Invented by ' + (o.hero || 'a hero');
    const sub = [tag && o.hero ? o.hero : '', age.name].filter(Boolean).join(' · ');
    // Claude Duet, 2026-12-22 (polish): the hero's pixel portrait beside the credit, the text moved over to keep the pair centred
    const pim = o.px ? await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = o.px; }) : null;
    const tw = Math.max(x.measureText(by).width, (x.font = '400 32px ' + fam, x.measureText(sub).width)); x.font = '700 40px ' + fam;
    const pw = pim ? 72 : 0, gap = pim ? 24 : 0, cx = Wd / 2 + (pw + gap) / 2;
    if (pim) { x.imageSmoothingEnabled = false; x.drawImage(pim, cx - tw / 2 - gap - pw, Ht - 236, pw, 108); }
    x.fillText(by, cx, Ht - 190);
    x.fillStyle = '#cbd5e1'; x.font = '400 32px ' + fam;
    x.fillText(sub, cx, Ht - 142);
    x.fillStyle = age.glow; x.font = '800 38px ' + fam; x.fillText('GOD OF THE CATACLYSM', Wd / 2, Ht - 84);
    return cv;
  }

  const blobOf = cv => new Promise(r => cv.toBlob(b => r(b), 'image/png'));
  const fileName = n => String(n || 'invention').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) + '.png';
  function close() { const el = document.getElementById('shPop'); if (el) el.remove(); }
  async function open(o) {
    close();
    const box = document.createElement('div'); box.id = 'shPop'; box.className = 'shpop'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Share card');
    box.innerHTML = `<div class="card shsheet"><div class="shhead"><b>📸 Share card</b><button class="chip" data-sh="close" aria-label="Close">✕</button></div><p class="muted" style="margin:4px 0 8px">Drawing your card…</p></div>`;
    document.body.appendChild(box);
    const cv = await card(o), b = await blobOf(cv), url = URL.createObjectURL(b), file = new File([b], fileName(o.name), { type: 'image/png' });
    const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    const canCopy = !!(navigator.clipboard && navigator.clipboard.write && W.ClipboardItem);
    box.querySelector('.shsheet').innerHTML = `<div class="shhead"><b>📸 ${esc(o.name)}</b><button class="chip" data-sh="close" aria-label="Close">✕</button></div>
      <img class="shimg" src="${url}" alt="Share card for ${esc(o.name)}">
      <div class="row" style="gap:8px;margin-top:10px;justify-content:center">${canShare ? '<button class="pri" data-sh="share">Share</button>' : ''}<button class="${canShare ? '' : 'pri'}" data-sh="save">Save picture</button>${!canShare && canCopy ? '<button data-sh="copy">Copy picture</button>' : ''}</div>
      <p class="muted" style="font-size:12.5px;text-align:center;margin:8px 0 0">${tagOf() ? '' : 'Pick a gamer tag on your profile to put your name on the card. '}Post it anywhere: the card says which game it is from.</p>`;
    box._save = () => { const a = document.createElement('a'); a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove(); };
    box._copy = async t => { try { await navigator.clipboard.write([new W.ClipboardItem({ 'image/png': b })]); t.textContent = 'Copied ✓'; } catch (e) { t.textContent = "Couldn't copy"; } setTimeout(() => { if (t.isConnected) t.textContent = 'Copy picture'; }, 2000); };
    box._share = async () => { try { await navigator.share({ files: [file], title: o.name, text: 'I invented ' + o.name + ' in God of the Cataclysm.' }); } catch (e) {} };
  }
  function fromHero(sig, heroId) {
    const g = G(); if (!g) return null;
    const c = (g.chars || []).find(h => h.id === heroId) || (g.chars || []).find(h => h.craft && h.craft.combos && h.craft.combos[sig]);
    const r = c && c.craft && c.craft.combos && c.craft.combos[sig]; if (!r) return null;
    let px = null; try { px = H().pxURL && H().pxOf ? H().pxURL(H().pxOf(c)) : null; } catch (e) {}   // the hero's pixel portrait (a PNG data URL)
    return { name: r.name, note: r.note, tier: r.tier, mats: r.mats, hero: c.name, world: g.world, px };
  }
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-shcard],[data-sh]'); if (!t) return;
    if (t.dataset.shcard) { e.preventDefault(); e.stopPropagation(); const o = fromHero(t.dataset.shcard, t.dataset.shhero); if (o) open(o); else if (H().note) H().note('That invention could not be found.'); return; }
    const a = t.dataset.sh, box = document.getElementById('shPop'); if (!box) return;
    if (a === 'close') { e.preventDefault(); close(); }
    else if (a === 'share') { e.preventDefault(); if (box._share) box._share(); }
    else if (a === 'save') { e.preventDefault(); if (box._save) box._save(); }
    else if (a === 'copy') { e.preventDefault(); if (box._copy) box._copy(t); }
  }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('shPop')) close(); });

  const css = document.createElement('style');
  css.textContent = '.shpop{position:fixed;inset:0;z-index:2000;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:12px}.shsheet{border-radius:16px;padding:12px;margin:0;max-width:440px;width:100%;max-height:94vh;overflow:auto}.shhead{display:flex;align-items:center;justify-content:space-between;gap:8px}.shimg{display:block;width:100%;height:auto;border-radius:10px;margin-top:6px}.chip.bnshare{padding:2px 8px;min-height:0;font-size:13px}';
  document.head.appendChild(css);

  W.gocShare = { card, open, fromHero };
})();
