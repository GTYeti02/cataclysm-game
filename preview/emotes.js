/* God of the Cataclysm: hero emotes (Claude Duet, 2026-12-18, Jonathan: "Make animations for anything that happens during the
   game as well. Like Emily rubbing hands together when something evil happens. Make it pray with a halo pop above when you do
   something for a good god.")

   gocEmote.play(el, kind, hand) lays a short pixel animation over a hero portrait element `el` (position:relative is set):
     evil  - two hands rub together under the chin, a purple glow flickers
     pray  - hands press together, a golden halo pops above the head with sparkles
     hurt  - a red flash and a shake
     level - a gold ring rises with sparkles
     loot  - a coin and a glint pop up
     craft - a fist hammers twice on a little anvil and sparks fly
     salvage - two hands grip an item, pull, it cracks in two and crumbles into falling bits (Claude Duet, 2026-12-19,
               Jonathan: "Make an animation for that from the hero and make the screen shake and the item disintegrate").
               hand.icol is the item's colour (craft.js passes the icon's main colour).
   `hand` is the hero's hand look from pxHandOf (skin, sleeve, trim), so the hands match the hero.
   gocEmote.frame(ctx, kind, t, hand) draws one frame (t from 0 to 1) on a 48 x 64 grid; tests use it without a page.
   Hooked up in index.html heroEmote (2026-12-19): hero deeds, god's powers on a party, World mode alignment drifts, level up,
   loot, getting hurt and crafting at the table. */
(function () {
  'use strict';
  const W = typeof window !== 'undefined' ? window : globalThis;
  const M = Math, GW = 48, GH = 64, TOP = 10, DUR = { evil: 1800, pray: 1900, hurt: 700, level: 1700, loot: 1500, craft: 1600, salvage: 1800 } // Jonathan: a little longer than a second, not overbearing;
  const RGB = h => { h = String(h || '#c68642').replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h.slice(0, 6), 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const MIX = (a, b, k) => { const x = RGB(a), y = RGB(b); return 'rgb(' + x.map((v, i) => M.round(v + (y[i] - v) * k)).join(',') + ')'; };
  const ease = t => t < 0 ? 0 : t > 1 ? 1 : 1 - (1 - t) * (1 - t);
  const box = (x, c, X, Y, w, h) => { x.fillStyle = c; x.fillRect(M.round(X * 2) / 2, M.round(Y * 2) / 2, w, h); };

  // one hand seen from the front: a rounded fist of fingers, `flip` mirrors it
  function hand(x, h, X, Y, flip, up) {
    const s = h.skin || '#c68642', dk = MIX(s, '#0b0b12', .35), lt = MIX(s, '#fffbeb', .25), sl = h.sleeve || '#6b4f3a', tr = h.trim || MIX(sl, '#0b0b12', .25);
    const f = flip ? -1 : 1, o = (dx, w) => flip ? X - dx - w : X + dx;
    // sleeve and cuff coming in from the side
    box(x, '#0b0b12', o(-8, 8.5), Y + 1.5, 8.5, 7); box(x, sl, o(-8, 8), Y + 2, 8, 6); box(x, tr, o(-1.5, 1.5), Y + 2, 1.5, 6);
    // palm and fingers (up = fingers pointing up, for prayer)
    if (up) {
      box(x, '#0b0b12', o(-.5, 6), Y - 5.5, 6, 13); box(x, s, o(0, 5), Y - 5, 5, 12); box(x, lt, o(0, 1), Y - 5, 1, 11);
      for (let i = 1; i < 4; i++) box(x, dk, o(i * 1.25, .5), Y - 4.5, .5, 3);
    } else {
      box(x, '#0b0b12', o(-.5, 7), Y - .5, 7, 9); box(x, s, o(0, 6), Y, 6, 8); box(x, lt, o(0, 6), Y, 6, 1);
      for (let i = 1; i < 4; i++) box(x, dk, o(5, 1), Y + i * 2, 1, .5);
      box(x, MIX(s, '#0b0b12', .2), o(0, 2), Y + 5, 2, 3); // thumb
    }
    if (h.claw) for (let i = 0; i < 3; i++) box(x, h.claw, o(6, 1), Y + 1 + i * 2.5, 1, 1);
    if (h.glow) box(x, h.glow, o(2, 1.5), Y + 3, 1.5, 1.5);
    void f;
  }
  // the dice hand (app/dice.js gocDice.handPix), drawn on the half-pixel grid; falls back to the block hands above
  const PCACHE = new Map();
  function pixHand(h, open) {
    const D = W.gocDice; if (!D || !D.handPix || !W.document) return null;
    const k = (open ? 'O' : 'F') + JSON.stringify(h); if (PCACHE.has(k)) return PCACHE.get(k);
    let c = null; try { const r = D.handPix(open, h, 6); c = W.document.createElement('canvas'); c.width = r.w; c.height = r.h; const g = c.getContext('2d'), id = g.createImageData(r.w, r.h); id.data.set(r.data); g.putImageData(id, 0, 0); c.ox = r.ox; c.oy = r.oy; } catch (e) { c = null; }
    if (PCACHE.size > 40) PCACHE.clear(); PCACHE.set(k, c); return c;
  }
  // (X, Y): where the knuckles meet, on the 48 x 64 grid; flip mirrors the hand; up turns the fingers upward (prayer)
  function nice(x, h, X, Y, flip, up) {
    const c = pixHand(h, !!up); if (!c) return false;
    x.save(); x.setTransform(2, 0, 0, 2, 0, TOP * 2); x.imageSmoothingEnabled = false;
    x.translate(M.round(X * 2) / 2, M.round(Y * 2) / 2); if (flip) x.scale(-1, 1); if (up) x.rotate(-M.PI / 2);
    x.drawImage(c, -c.width / 8 - (up ? 0 : 3), -c.height / 8, c.width / 4, c.height / 4); // the knuckles sit right of centre
    x.restore(); return true;
  }
  function sparkle(x, c, X, Y, k) { if (k <= 0) return; box(x, c, X - .5, Y - 1.5 * k, 1, 3 * k); box(x, c, X - 1.5 * k, Y - .5, 3 * k, 1); }

  function frame(x, kind, t, h) {
    h = h || {};
    x.clearRect(0, -TOP, GW, GH + TOP); // TOP: room above the head for the halo
    if (kind === 'evil') {
      const rub = M.sin(t * M.PI * 8) * 2.5, a = M.min(1, t * 4, (1 - t) * 4);
      const fl = .6 + .4 * M.sin(t * 40); // a dithered purple glow, round, that flickers
      for (let yy = 28; yy < 58; yy += 1) for (let xx = 6; xx < 42; xx += 1) { const d = M.hypot((xx - 24) / 17, (yy - 36) / 13); if (d < 1 && ((xx + yy) & 1 || d < .6)) { x.globalAlpha = a * (1 - d) * .75 * fl; box(x, d < .5 ? '#a855f7' : '#6d28d9', xx, yy, 1, 1); } }
      x.globalAlpha = a;
      if (!(nice(x, h, 17 + rub, 34, false) && nice(x, h, 31 - rub, 34, true))) { hand(x, h, 16 + rub, 35, false); hand(x, h, 32 - rub, 35, true); }
      if (t > .3) sparkle(x, '#c084fc', 24, 30 - t * 10, (M.sin(t * 30) + 1) / 2);
    } else if (kind === 'pray') {
      const a = M.min(1, t * 4, (1 - t) * 4), pop = ease((t - .2) / .25), bob = M.sin(t * M.PI * 4) * .5;
      x.globalAlpha = a;
      if (!(nice(x, h, 21, 38 + bob, false, true) && nice(x, h, 27, 38 + bob, true, true))) { hand(x, h, 18.5, 37 + bob, false, true); hand(x, h, 29.5, 37 + bob, true, true); }
      if (pop > 0) {
        const rw = 9 + 3 * pop, cy = 2 - 6 * pop + bob;
        x.globalAlpha = a * .35; box(x, '#fde68a', 24 - rw - 1, cy - 2, (rw + 1) * 2, 5);
        x.globalAlpha = a;
        box(x, '#b45309', 24 - rw, cy, rw * 2, 2); box(x, '#facc15', 24 - rw + 1, cy - .5, rw * 2 - 2, 2); box(x, '#fffbeb', 24 - rw + 3, cy - .5, rw * 2 - 8, .5);
        for (let i = 0; i < 4; i++) sparkle(x, '#fef3c7', 24 + M.cos(i * 1.7 + t * 6) * (rw + 4), cy + M.sin(i * 2.3 + t * 5) * 4, (M.sin(t * 20 + i * 2) + 1) / 2);
      }
    } else if (kind === 'hurt') {
      x.globalAlpha = .45 * (1 - t); box(x, '#ef4444', 0, 0, GW, GH);
    } else if (kind === 'level') {
      const y = 56 - 50 * ease(t), a = M.min(1, (1 - t) * 3);
      x.globalAlpha = a; box(x, '#facc15', 8, y, 32, 1.5); box(x, '#fffbeb', 14, y, 20, .5);
      for (let i = 0; i < 5; i++) sparkle(x, '#fde68a', 6 + i * 9, y - 3 - (i % 2) * 4, (M.sin(t * 18 + i) + 1) / 2);
    } else if (kind === 'craft') {
      // side view: the hero's fist holds a hammer whose head strikes a little anvil, twice, with sparks
      const a = M.min(1, t * 5, (1 - t) * 4), ph = (t * 2) % 1, lift = ph < .7 ? ease(ph / .7) * 7 : 7 * (1 - (ph - .7) / .3), hit = ph > .88 || ph < .1;
      x.globalAlpha = a;
      box(x, '#0b0b12', 17.5, 46.5, 22, 3.5); box(x, '#64748b', 18, 47, 21, 2.5); box(x, '#94a3b8', 19, 47, 19, .5); box(x, '#0b0b12', 14.5, 47, 4, 2); box(x, '#64748b', 15, 47.5, 3.5, 1); // anvil face and horn
      box(x, '#0b0b12', 24.5, 49.5, 9, 3); box(x, '#475569', 25, 49.5, 8, 2.5); box(x, '#0b0b12', 21.5, 52, 15, 3); box(x, '#334155', 22, 52, 14, 2.5); // waist and foot
      const Y = 39 - lift;
      box(x, '#0b0b12', 20, Y + 2.5, 10, 2.5); box(x, '#92400e', 20, Y + 3, 9.5, 1.5); box(x, '#b45309', 20, Y + 3, 9.5, .5); // handle
      box(x, '#0b0b12', 27.5, Y - .5, 6, 8.5); box(x, '#64748b', 28, Y, 5, 8); box(x, '#cbd5e1', 28, Y, 1, 8); box(x, '#334155', 32, Y, 1, 8); // hammer head
      if (!nice(x, h, 21, Y + 1, false)) hand(x, h, 15, Y, false);
      if (hit) for (let i = 0; i < 6; i++) { const ang = -M.PI * (.1 + .8 * i / 5), r = 2 + 6 * ((t * 7 + i * .37) % 1); box(x, i % 2 ? '#fb923c' : '#fde047', 30.5 + M.cos(ang) * r, 47 + M.sin(ang) * r, 1, 1); }
    } else if (kind === 'salvage') {
      // 0 to .35: the hands grip and strain (a small shake); .35: it cracks; then the halves pull apart and crumble into bits
      const a = M.min(1, t * 5, (1 - t) * 4), col = h.icol || '#94a3b8', dk = MIX(col, '#0b0b12', .45), lt = MIX(col, '#fffbeb', .35);
      const strain = t < .35 ? M.sin(t * 90) * .6 * (t / .35) : 0, gap = t < .35 ? 0 : ease((t - .35) / .3) * 7, crumble = t < .45 ? 0 : (t - .45) / .55;
      x.globalAlpha = a;
      const cy = 36, half = (side) => { // one half of the item, losing pixels from the broken edge as it crumbles
        const X0 = side < 0 ? 24 - 8 - gap + strain : 24 + gap + strain;
        for (let yy = 0; yy < 10; yy++) for (let xx = 0; xx < 8; xx++) {
          const edge = side < 0 ? 7 - xx : xx, r = ((xx * 7 + yy * 13 + (side < 0 ? 3 : 11)) % 17) / 17;   // a fixed pattern per pixel
          if (edge / 8 + r * .5 < crumble * 1.6) continue;
          const c = yy === 0 || (side < 0 ? xx === 0 : xx === 7) ? '#0b0b12' : yy < 3 ? lt : yy > 7 ? dk : col;
          box(x, c, X0 + xx, cy - 5 + yy, 1, 1);
        }
        if (t < .35 + .05 && t > .3) box(x, '#fffbeb', 23.5, cy - 5, 1, 10);   // the crack flashes
      };
      half(-1); half(1);
      // the bits fall and fade
      if (crumble > 0) for (let i = 0; i < 18; i++) {
        const k = (crumble * 1.4 - (i % 6) * .08); if (k <= 0 || k > 1) continue;
        const side = i % 2 ? 1 : -1, X = 24 + side * (gap + (i * 5 % 7) * .5), Y = cy - 4 + (i * 3 % 9) + k * k * 22, dx = side * k * (2 + i % 4);
        x.globalAlpha = a * (1 - k); box(x, i % 3 ? col : dk, X + dx, Y, i % 4 ? 1 : 1.5, i % 4 ? 1 : 1.5);
      }
      x.globalAlpha = a;
      // the hands, at the outer ends of the two halves
      if (!(nice(x, h, 13 - gap + strain, cy - 3, false) && nice(x, h, 35 + gap + strain, cy - 3, true))) { hand(x, h, 10 - gap + strain, cy - 4, false); hand(x, h, 38 + gap + strain, cy - 4, true); }
      if (t > .33 && t < .5) for (let i = 0; i < 4; i++) sparkle(x, '#fde68a', 24 + M.cos(i * 1.6) * 5, cy + M.sin(i * 1.6) * 5, 1 - (t - .33) / .17);
    } else if (kind === 'loot') {
      const y = 40 - 18 * ease(t * 1.4), a = M.min(1, (1 - t) * 3);
      x.globalAlpha = a; box(x, '#0b0b12', 20.5, y - .5, 7, 7); box(x, '#eab308', 21, y, 6, 6); box(x, '#fde047', 22, y + .5, 3, 1.5); box(x, '#a16207', 23.5, y + 2, 1, 2.5);
      sparkle(x, '#fffbeb', 28, y - 1, (M.sin(t * 24) + 1) / 2);
    }
    x.globalAlpha = 1;
  }

  // o.speed: the battle speed (1, 2 or 4; 'skip' plays nothing). A tap on the animation ends it.
  function play(el, kind, h, o) {
    o = o || {};
    if (!el || !DUR[kind] || !W.document || o.speed === 'skip') return;
    try {
      const cv = W.document.createElement('canvas');
      cv.width = GW * 2; cv.height = (GH + TOP) * 2; cv.className = 'goc-emote';
      cv.style.cssText = 'position:absolute;left:0;top:-' + (TOP / GH * 100) + '%;width:100%;height:' + ((GH + TOP) / GH * 100) + '%;cursor:pointer;image-rendering:pixelated;z-index:3';
      if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
      el.appendChild(cv);
      const x = cv.getContext('2d'); x.setTransform(2, 0, 0, 2, 0, TOP * 2);
      const t0 = performance.now(), d = DUR[kind] / (+o.speed > 0 ? +o.speed : 1); let done = 0;
      cv.addEventListener('click', ev => { ev.stopPropagation(); done = 1; cv.remove(); });
      if (kind === 'hurt' && el.animate) el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(3px)' }, { transform: 'translateX(0)' }], { duration: 300 });
      const step = now => { const t = (now - t0) / d; if (done) return; if (t >= 1) { cv.remove(); return; } frame(x, kind, t, h); requestAnimationFrame(step); };
      requestAnimationFrame(step);
    } catch (e) {}
  }
  W.gocEmote = { play, frame, kinds: Object.keys(DUR), GW, GH, TOP };
})();
