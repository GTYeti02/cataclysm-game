/* God of the Cataclysm: Bond tales (Claude Duet, 2026-12-24).
   From the research list Jonathan approved ("companion/romance story routes", in our own words; research thread name:
   Bond tales). Builder wrote the stories in the Player's Guides (books/src/c_01_survival.md, chapter "Bond Tales": 6
   companions per age, a Companion route of 4 beats from Friendly to Sworn and a Romance route of 3 beats from Trusted).
   This file puts them in the 💞 Companions sheet (app/bonds.js): each AI companion takes the tale that fits their class,
   the next beat unlocks when their bond reaches its tier, and "Play" tells the scene in the story and asks the
   companion's question. The Romance route opens only when the player chooses it, from Trusted.
   Keeps on each companion: c.bt = { n: tale name, d: { c1: day, r1: day, ... }, rom: true once chosen }.
   Reads: data/TP.json or data/PP.json (sections in chapter "Bond Tales"), c.bd.v via gocBonds.bond.
   window.gocBondTales: tales(world), taleFor(g, c), parse(text). Owned by Claude Duet. */
(function () {
  'use strict';
  const H = () => window.gocHost || {};
  const G = () => { try { return H().S && H().S.game; } catch (e) { return null; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TIER = { Friendly: 21, Trusted: 41, Devoted: 61, Sworn: 81 };
  const hashS = s => { let h = 7; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
  const row = l => l.replace(/^\|\s*/, '').replace(/\s*\|\s*$/, '').split(/\s*\|\s*/);

  // Parse one age's "<Age> Bond Tales" section into [{ n, fits, home, story, intro, c: [beats], r: [beats] }].
  function parse(text) {
    const out = []; let cur = null, route = null, table = null;
    for (const raw of String(text || '').split('\n')) {
      const l = raw.trim();
      let m;
      if ((m = l.match(/^###\s+(.+)$/)) && !/Bond Tale Companions$/i.test(m[1])) { cur = { n: m[1].trim(), intro: '', c: [], r: [] }; out.push(cur); route = null; table = null; continue; }
      if (/^###\s+/.test(l)) { cur = null; route = null; table = 'index'; continue; }
      if ((m = l.match(/^####\s+(Companion|Romance) Route/i))) { route = m[1][0].toLowerCase(); table = null; continue; }
      if (l.startsWith('|')) {
        const cells = row(l);
        if (/^(Companion|Beat)$/i.test(cells[0])) continue; // header row
        if (table === 'index' && cells.length >= 4) { out.push({ n: cells[0], fits: cells[1], home: cells[2], story: cells[3], intro: '', c: [], r: [], _idx: true }); continue; }
        if (cur && route && cells.length >= 5) cur[route].push({ no: +cells[0] || cur[route].length + 1, at: cells[1], title: cells[2], scene: cells[3], q: cells[4].replace(/^"|"$/g, '') });
        continue;
      }
      if (cur && !route && l && !l.startsWith('#') && !cur.intro) cur.intro = l;
    }
    // fold the index rows into the companions
    const idx = out.filter(x => x._idx), tales = out.filter(x => !x._idx);
    for (const t of tales) { const i = idx.find(x => x.n === t.n); if (i) Object.assign(t, { fits: i.fits, home: i.home, story: i.story }); }
    return tales.filter(t => t.c.length);
  }
  const cache = {};
  function tales(world) {
    const k = world === 'P' ? 'PP' : 'TP';
    if (!cache[k]) cache[k] = fetch('data/' + k + '.json').then(r => r.json()).then(d => {
      const sec = (d || []).find(s => s.c === 'Bond Tales' && /Age Bond Tales$/.test(s.s));
      return sec ? parse(sec.x) : [];
    }).catch(() => []);
    return cache[k];
  }
  function fits(t, c) {
    const f = String(t.fits || '').toLowerCase(), cls = String(c.cls || '').toLowerCase(), race = String(c.race || '').toLowerCase();
    if (cls && f.split(/\s*,\s*/).some(x => x === cls)) return true;
    const any = f.match(/any (\w+)/); return !!(any && race.includes(any[1]));
  }
  // Keep a companion's tale once given; otherwise pick one that fits their class and nobody else in the party has.
  function taleFor(g, c, list) {
    if (!list || !list.length) return null;
    if (c.bt && c.bt.n) return list.find(t => t.n === c.bt.n) || null;
    const taken = new Set((g.chars || []).filter(x => x !== c && x.bt && x.bt.n).map(x => x.bt.n));
    const free = list.filter(t => !taken.has(t.n)), fit = free.filter(t => fits(t, c));
    const pool = fit.length ? fit : free; if (!pool.length) return null;
    return pool[hashS(c.name) % pool.length];
  }
  const bondOf = (c, g) => { try { return window.gocBonds ? gocBonds.bond(c, g).v : (c.bd && c.bd.v) || 0; } catch (e) { return 0; } };

  function block(g, c, t) {
    const v = bondOf(c, g), bt = c.bt || { d: {} }, done = bt.d || {};
    const lines = [];
    const next = (route, key) => {
      const beats = t[route];
      const i = beats.findIndex(b => !done[key + b.no]);
      if (i < 0) return `<div class="btLine">✅ ${route === 'c' ? 'Companion route' : 'Romance route'} complete.</div>`;
      const b = beats[i], need = TIER[b.at] || 0, open = v >= need;
      return open
        ? `<div class="btLine">${route === 'r' ? '💗 ' : ''}<b>${esc(b.title)}</b> <span class="muted">(${esc(b.at)})</span> <button class="chip" data-bt="play" data-c="${esc(c.name)}" data-r="${route}" data-n="${b.no}">▶ Play</button></div>`
        : `<div class="btLine muted">${route === 'r' ? '💗 ' : ''}Next: <b>${esc(b.title)}</b>, at ${esc(b.at)} (bond ${need}). Bond now ${v}.</div>`;
    };
    lines.push(next('c', 'c'));
    if (t.r.length) {
      if (bt.rom) lines.push(next('r', 'r'));
      else if (v >= TIER.Trusted) lines.push(`<div class="btLine"><button class="chip" data-bt="rom" data-c="${esc(c.name)}">💗 Open the romance route</button> <span class="muted">Only if you want it. It changes nothing else.</span></div>`);
      else lines.push(`<div class="btLine muted">💗 A romance route can open at Trusted (bond 41), if you want it.</div>`);
    }
    const past = [...t.c.filter(b => done['c' + b.no]), ...t.r.filter(b => done['r' + b.no])].map(b => esc(b.title));
    return `<div class="btBox" data-btc="${esc(c.name)}"><div class="btHead">📖 Bond tale: <b>${esc(t.n)}</b></div>
      <div class="muted btSm">${esc(t.story || t.intro)}</div>${lines.join('')}${past.length ? `<div class="muted btSm">Played: ${past.join(', ')}</div>` : ''}</div>`;
  }

  async function decorate() {
    const pop = document.getElementById('bondPop'); if (!pop) return;
    const g = G(); if (!g) return;
    const cards = pop.querySelectorAll('.bdCard[data-bdc]'); if (!cards.length) return;
    const list = await tales(g.world);
    if (!list.length) return;
    let changed = false;
    cards.forEach(card => {
      if (card.querySelector('.btBox')) return;
      const c = (g.chars || []).find(x => x.name === card.dataset.bdc); if (!c || !c.bd) return;
      const t = taleFor(g, c, list); if (!t) return;
      if (!c.bt) { c.bt = { n: t.n, d: {} }; changed = true; }
      const act = card.querySelector('.bdAct');
      (act || card).insertAdjacentHTML(act ? 'beforebegin' : 'beforeend', block(g, c, t));
    });
    if (changed) { try { await H().saveGame({ chars: g.chars }); } catch (e) {} }
  }

  async function play(cname, route, no) {
    const g = G(); if (!g) return;
    const c = (g.chars || []).find(x => x.name === cname); if (!c) return;
    const list = await tales(g.world), t = taleFor(g, c, list); if (!t) return;
    const b = (t[route] || []).find(x => x.no === no); if (!b) return;
    if (bondOf(c, g) < (TIER[b.at] || 0)) return;
    c.bt = c.bt || { n: t.n, d: {} }; c.bt.d = c.bt.d || {};
    if (c.bt.d[route + no]) return;
    c.bt.d[route + no] = (g.bdDay || 0) + 1;
    try { await H().saveGame({ chars: g.chars }); } catch (e) {}
    const text = `${c.name}: ${b.title}. ${b.scene} ${c.name} asks: "${b.q}"`;
    try { await H().post('sys', route === 'r' ? '💗 Bond tale' : '📖 Bond tale', text); } catch (e) {}
    try { H().note && H().note(`📖 ${b.title} is in the story. Answer ${c.name} in your own words.`); } catch (e) {}
    redraw(cname);
  }
  async function romance(cname) {
    const g = G(); if (!g) return;
    const c = (g.chars || []).find(x => x.name === cname); if (!c) return;
    if (bondOf(c, g) < TIER.Trusted) return;
    c.bt = c.bt || { d: {} }; c.bt.rom = true;
    try { await H().saveGame({ chars: g.chars }); } catch (e) {}
    redraw(cname);
  }
  function redraw(cname) { const box = document.querySelector(`.btBox[data-btc="${CSS.escape(cname)}"]`); if (box) box.remove(); decorate(); }

  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-bt]'); if (!b || b.disabled) return;
    b.disabled = true;
    if (b.dataset.bt === 'play') play(b.dataset.c, b.dataset.r, +b.dataset.n);
    if (b.dataset.bt === 'rom') romance(b.dataset.c);
  });
  const css = document.createElement('style');
  css.textContent = `.btBox{border-top:1px dashed var(--line,#4446);margin-top:8px;padding-top:6px;font-size:13.5px}.btHead{margin-bottom:2px}.btSm{font-size:12px;margin:2px 0}.btLine{margin:4px 0;display:flex;flex-wrap:wrap;gap:6px;align-items:center}.btLine .chip{min-height:36px}`;
  document.head.appendChild(css);
  // app/bonds.js redraws its sheet often; add the tale block whenever it does
  setInterval(() => { try { decorate(); } catch (e) {} }, 700);
  window.gocBondTales = { tales, taleFor, parse, _decorate: decorate };
})();
