/* Beastbinding (Claude Duet, 2026-12-23). Jonathan (Dec 23, on the research list): "As far as the others it just needs to be
   reworded or changed in a slight way to not be copyright" — taming monsters and fusing them, in this game's own words and
   rules, tied to the books' beast tamers (the Spirit Beast Tamer background and Beast Tamer feat in the Primal Age, the Beast
   Tamer Job in the Hunter's Handbook, Myriad Beast Valley).
   What lives here (window.gocBeasts):
   - After the party wins a fight, a hero with a Binding chip (Machine Age) or Binding talisman (Primal Age) can bind one beast
     from that fight: a beast, monstrosity, elemental, construct, plant, ooze or dragon of challenge up to half the hero's level
     (at least 1/2), never a god or a floor boss. Wisdom (Animal Handling) against DC 10 + twice its challenge, with advantage
     for a tamer (the background, feat, Job or sect, or a Ranger). The chip or talisman is used up either way.
   - Bound beasts sit in the party's roster (6 at most). One beast per hero can be at the hero's side: it grows a Bond step
     every 3 fights won at the hero's side (Bond 5 at most: +1 to hit and +5 hit points a step).
   - Beastfusing: two bound beasts and one more chip or talisman make one new beast with something of both (the better
     attack, the tougher hide, both elements, both ways of moving), one challenge step above the stronger, never above half
     the hero's level. The first fusion of a pair on this device carries a Firstforged mark with the hero's name.
   - A BOUND BEASTS line goes into the AI Dungeon Master's prompt so it can bring them into the story and the fights.
   Stat blocks come from the GM books (TG and GS, PG and TK), the same books the Codex reads. Saved as g.beasts.
   Nothing in app/tabledm.js: making the Table DM roll a bound beast's attacks is Builder's to wire (see NOTES.md). */
(function () {
  'use strict';
  const W = window;
  const H = () => W.gocHost || {};
  const G = () => { try { return H().G(); } catch (e) { return null; } };
  const S = () => H().S || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const nn = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const rnd = n => { const a = new Uint32Array(1); (W.crypto || crypto).getRandomValues(a); return 1 + a[0] % n; };
  const MAXR = 6, MAXBOND = 5;
  const BINDABLE = /\b(beast|monstrosity|elemental|construct|plant|ooze|dragon)\b/i;
  const GODCH = /ascendants|sovereigns|heavenly lords/i;
  const WORD = {
    T: { item: 'Binding chip', verb: 'contracts', icon: '🐾', place: 'roster', fuse: 'splices' },
    P: { item: 'Binding talisman', verb: 'binds', icon: '🐾', place: 'spirit-beast pouch', fuse: 'melds' }
  };
  const wd = g => WORD[g && g.world === 'P' ? 'P' : 'T'];
  const crN = s => { const t = String(s || '').trim().split(/\s/)[0]; if (/^\d+\/\d+$/.test(t)) { const [a, b] = t.split('/'); return +a / +b; } return +t || 0; };
  const crTxt = v => v === 0.125 ? '1/8' : v === 0.25 ? '1/4' : v === 0.5 ? '1/2' : String(v);
  const CRS = [0.125, 0.25, 0.5, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
  const crUp = v => CRS.find(x => x > v) || v;
  const avg = d => { const m = String(d || '').match(/(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?/); if (!m) return +d || 0; return +m[1] * (+m[2] + 1) / 2 + (m[3] ? (m[3] === '-' ? -1 : 1) * +m[4] : 0); };

  /* ---------- stat blocks from the GM books ---------- */
  function parseMon(sec) {
    const x = String(sec.x || ''), c = x.match(/KV Challenge \| ([^\n(—]*)/); if (!c) return null;
    const sub = (x.match(/^SUB ([^\n]*)/m) || [])[1] || '', lore = (x.match(/^LORE ([^\n]*)/m) || [])[1] || '';
    const ty = (sub.match(BINDABLE) || (sub + ' ' + lore).match(BINDABLE) || [])[1] || '';
    const hpd = (x.match(/^HP ([^\n]*)/m) || x.match(/KV Hit Points \| ([^\n]*)/) || [])[1] || '';
    const hp = Math.max(1, Math.round(/^\d+$/.test(hpd.trim()) ? +hpd.trim() : (+(hpd.match(/^(\d+)\s*\(/) || [])[1] || avg(hpd)) || 10));
    const ac = +((x.match(/KV Armor Class \| (\d+)/) || [])[1] || 12);
    const a = x.match(/\*\*([^*.]+)\.\*\*\s*(?:Melee|Ranged)[^:]*Attack:\s*\+(\d+) to hit[^.]*?\.?[^H]*Hit:\s*(\d+)\s*\(([^)]*)\)\s*([a-z]+) damage/i);
    const sp = (x.match(/KV Speed \| ([^\n]*)/) || [])[1] || '30 ft.';
    const imm = ((x.match(/KV Damage Immunities \| ([^\n]*)/) || [])[1] || '').split(/[,;]/)[0].trim();
    return {
      n: String(sec.s || '').replace(/^\d+\.\s*/, '').trim(), cr: crN(c[1]), ty: ty.toLowerCase(), size: ((sub.match(/^(Tiny|Small|Medium|Large|Huge|Gargantuan)/i) || [])[1] || '').toLowerCase(),
      ac, hp, atk: a ? +a[2] : Math.max(3, 2 + Math.ceil(crN(c[1]) / 2) + 2), an: a ? a[1].trim() : 'Bite', dmg: a ? a[4].replace(/\s+/g, ' ').trim() : '1d6', dt: a ? a[5].toLowerCase() : 'piercing',
      move: (sp.match(/(fly|swim|climb|burrow) \d+ ft\./g) || []).join(', '), imm, god: GODCH.test(sec.c || ''), floor: /nine floors/i.test(sec.c || '')
    };
  }
  const IDX = {}, READY = {};
  function index(w) {
    w = w === 'P' ? 'P' : 'T'; if (IDX[w]) return IDX[w];
    return (IDX[w] = (async () => {
      const m = new Map();
      for (const k of (w === 'P' ? ['PG', 'SE', 'TK'] : ['TG', 'RM', 'GS'])) {
        let b = []; try { b = (await H().book(k)) || []; } catch (e) { b = []; }
        for (const sec of b) { const s = parseMon(sec); if (s && s.n && !m.has(nn(s.n))) m.set(nn(s.n), s); }
      }
      READY[w] = m; return m;
    })().catch(() => new Map()));
  }
  const look = (idx, name) => { const b = nn(String(name || '').replace(/\s+\d+$/, '')); return idx.get(b) || idx.get(b.replace(/^the /, '')) || null; };

  /* ---------- rules ---------- */
  const lvl = c => Math.max(1, +(c && c.level) || 1);
  const crCap = c => Math.max(0.5, Math.floor(lvl(c) / 2));
  const pb = c => 2 + Math.floor((lvl(c) - 1) / 4);
  const wisMod = c => Math.floor(((+((c && c.stats) || {}).wis || 10) - 10) / 2);
  const handling = c => wisMod(c) + ((c && Array.isArray(c.skills) && c.skills.includes('Animal Handling')) ? pb(c) : 0);
  const tamer = c => { const t = [c && c.bg, c && c.sect, c && c.sub, c && c.cls, (c && c.feats || []).join(' '), (c && c.ach || []).join(' '), c && c.job].join(' '); return /beast tamer|myriad beast|ranger/i.test(t); };
  const bindDC = m => 10 + Math.round(2 * Math.max(0.5, m.cr));
  function canBind(c, m) {
    if (!m) return 'That one is not in the books.';
    if (m.god) return 'A god can\'t be bound.';
    if (m.floor) return 'A floor boss can\'t be bound.';
    if (!BINDABLE.test(m.ty)) return 'Only beasts and creatures like them can be bound, not ' + (m.ty || 'that kind of foe') + 's.';
    if (m.cr > crCap(c)) return c.name + ' can bind up to challenge ' + crTxt(crCap(c)) + ' (half their level).';
    return '';
  }
  function bondStats(b) { return { atk: b.atk + (b.bond || 0), hp: b.hp + 5 * (b.bond || 0), ac: b.ac + (b.bard ? 2 : 0) }; }
  const stat = b => { const s = bondStats(b); return `challenge ${crTxt(b.cr)}, AC ${s.ac}${b.bard ? ' (barding)' : ''}, ${s.hp} hit points, ${b.an} +${s.atk} to hit, ${b.dmg} ${b.dt}${b.el ? ' plus 1d6 ' + b.el : ''}${b.move ? ', ' + b.move : ''}${b.imm ? ', immune to ' + b.imm : ''}`; };
  // two bound beasts make one: a name from both, the better of each, one challenge step up (never above half the hero's level)
  function fuse(a, b, c) {
    const A = a.cr >= b.cr ? a : b, B = A === a ? b : a;
    const wA = String(A.n).split(/\s+/), wB = String(B.n).split(/\s+/);
    let n = wA[0] + ' ' + wB[wB.length - 1]; if (nn(n) === nn(A.n) || nn(n) === nn(B.n) || wA[0] === wB[wB.length - 1]) n = wB[0] + '-' + wA[wA.length - 1].toLowerCase();
    if (nn(n) === nn(A.n) || nn(n) === nn(B.n)) n = 'Twinned ' + A.n;
    const cr = Math.min(crCap(c), Math.max(crUp(A.cr), A.cr));
    const better = avg(A.dmg) >= avg(B.dmg) ? A : B, other = better === A ? B : A;
    const el = other.dt !== better.dt && !/^(slashing|piercing|bludgeoning)$/.test(other.dt) ? other.dt : (better.el || other.el || '');
    return {
      id: 'b' + Date.now().toString(36) + rnd(999), n, base: [...(A.base || [A.n]), ...(B.base || [B.n])].slice(0, 8), cr, ty: A.ty, size: A.size,
      ac: Math.max(A.ac, B.ac), hp: Math.round((A.hp + B.hp) * 0.6), atk: Math.max(A.atk, B.atk) + 1, an: better.an, dmg: better.dmg, dt: better.dt, el: el === better.dt ? '' : el,
      move: [...new Set([A.move, B.move].join(', ').split(', ').filter(Boolean))].join(', '), imm: A.imm || B.imm || '', bond: 0, bx: 0, fused: (Math.max(A.fused || 0, B.fused || 0)) + 1, owner: c.id
    };
  }
  const pairSig = (a, b) => [a.base || [a.n], b.base || [b.n]].map(x => x.join('+')).sort().join(' & ');

  /* ---------- the game state ---------- */
  const fight = g => (g.init || []).length > 0;
  const active = g => !!(g && g.type !== 'god' && Array.isArray(g.chars) && g.chars.length);
  const B = g => { g.beasts = g.beasts && typeof g.beasts === 'object' ? g.beasts : { r: [], done: {}, seen: 0 }; g.beasts.r = Array.isArray(g.beasts.r) ? g.beasts.r : []; g.beasts.done = g.beasts.done || {}; return g.beasts; };
  async function save(g) { try { await H().saveGame({ beasts: g.beasts, chars: g.chars }); } catch (e) {} chip(); }
  const wins = g => ((g.stats && g.stats.ev) || []).filter(e => e && e.t === 'win');
  const lastWin = g => { const w = wins(g); return w[w.length - 1] || null; };
  const heroes = g => (g.chars || []).filter(c => c && !c.dead && !(+c.hp <= 0 && c.hp !== undefined && c.dead));
  const itemOf = (g, c) => { try { return (H().gItems(c) || []).find(t => /^binding (chip|talisman)\b/i.test(String(t).replace(/^\d+\s+/, ''))) || ''; } catch (e) { return ''; } };
  // beast gear from c_03j: a lure gives advantage on one binding (used up), barding gives the hero's beast +2 AC while the hero carries it
  const gearOf = (c, re) => { try { return (H().gItems(c) || []).find(t => re.test(String(t).replace(/^\d+\s+/, ''))) || ''; } catch (e) { return ''; } };
  const LURE = /^(rift lure|beast-calling incense)\b/i, BARD = /^(riveted|lacquered) beast barding\b/i;
  function take(g, c) { const t = itemOf(g, c); if (!t) return false; try { return !!H().invTake1(c, t); } catch (e) { return false; } }
  // bond growth: fights won since we last looked, for each beast at a hero's side
  function grow(g) {
    const bs = B(g), L = wins(g), from = +bs.seen || 0; let msg = [];
    for (const e of L) if ((+e.ts || 0) > from) for (const b of bs.r) if (b.side && b.bond < MAXBOND) { b.bx = (b.bx || 0) + 1; if (b.bx >= 3) { b.bx = 0; b.bond++; bs.mb = Math.max(+bs.mb || 0, b.bond); msg.push(b.n + ' reaches Bond ' + b.bond); } }
    if (L.length) bs.seen = Math.max(from, +L[L.length - 1].ts || 0);
    return msg;
  }

  async function bind(foeName, heroId) {
    const g = G(); if (!active(g) || fight(g)) return 'Not now.';
    const bs = B(g), lw = lastWin(g); if (!lw) return 'Win a fight first.';
    const key = (lw.ts || 0) + ''; if (bs.done[key]) return 'The party has already tried to bind a beast from that fight.';
    const c = g.chars.find(x => x.id === heroId) || g.chars[0], idx = await index(g.world), m = look(idx, foeName);
    const why = canBind(c, m); if (why) return why;
    if (bs.r.length >= MAXR) return 'The ' + wd(g).place + ' is full (6 beasts). Release one first.';
    if (!take(g, c)) return c.name + ' needs a ' + wd(g).item + ' (craft one at the bench).';
    const lure = gearOf(c, LURE); if (lure) { try { H().invTake1(c, lure); } catch (e) {} }
    const dc = bindDC(m), adv = tamer(c) || !!lure, r1 = rnd(20), r2 = adv ? rnd(20) : 0, d = Math.max(r1, r2), tot = d + handling(c), ok = d === 20 || (d !== 1 && tot >= dc);
    bs.done[key] = 1;
    const rl = `Animal Handling ${adv ? '(advantage' + (lure ? ', lure' : '') + ') ' : ''}${d}${handling(c) >= 0 ? '+' : ''}${handling(c)} = ${tot} vs DC ${dc}`;
    let t;
    if (ok) {
      const b = Object.assign({ id: 'b' + Date.now().toString(36) + rnd(999), base: [m.n], bond: 0, bx: 0, fused: 0, owner: c.id, el: '' }, m);
      delete b.god; delete b.floor;
      if (!bs.r.some(x => x.side && x.owner === c.id)) b.side = true;
      bs.r.push(b); bs.nb = (+bs.nb || 0) + 1;
      t = `${c.name} ${wd(g).verb} the ${m.n} (${rl}). It joins the ${wd(g).place}${b.side ? ' and stays at ' + c.name + '\'s side' : ''}.`;
    } else t = `${c.name} tries to bind the ${m.n}, but it breaks free (${rl}). The ${wd(g).item.toLowerCase()} is spent.`;
    try { await H().post('sys', wd(g).icon + ' Beastbinding', t); } catch (e) {}
    await save(g); return t;
  }
  async function fuseNow(idA, idB, heroId) {
    const g = G(); if (!active(g) || fight(g)) return 'Not now.';
    const bs = B(g), a = bs.r.find(x => x.id === idA), b = bs.r.find(x => x.id === idB);
    if (!a || !b || a === b) return 'Pick two different beasts.';
    const c = g.chars.find(x => x.id === heroId) || g.chars[0];
    if (!take(g, c)) return c.name + ' needs a ' + wd(g).item + ' to fuse them.';
    const f = fuse(a, b, c), sig = pairSig(a, b);
    let ff = ''; try { const k = 'gocFF:' + g.world + ':' + sig; ff = localStorage.getItem(k) || ''; if (!ff) { ff = c.name; localStorage.setItem(k, ff); f.first = true; } } catch (e) {}
    f.ff = ff; f.side = !!(a.side || b.side);
    bs.r = bs.r.filter(x => x !== a && x !== b); bs.r.push(f); bs.nf = (+bs.nf || 0) + 1; if (f.first) bs.nff = (+bs.nff || 0) + 1;
    const t = `${c.name} ${wd(g).fuse} the ${a.n} and the ${b.n} into one beast: the ${f.n} (${stat(f)}).${f.first ? ' Firstforged by ' + c.name + '.' : ''}`;
    try { await H().post('sys', wd(g).icon + ' Beastfusing', t); } catch (e) {}
    try { W.dispatchEvent(new CustomEvent('goc:beast', { detail: { kind: 'fuse', name: f.n, first: !!f.first } })); } catch (e) {}
    await save(g); return t;
  }
  async function side(id) { const g = G(), bs = B(g), b = bs.r.find(x => x.id === id); if (!b) return; const on = !b.side; for (const x of bs.r) if (x.owner === b.owner) x.side = false; b.side = on; await save(g); }
  async function release(id) { const g = G(), bs = B(g); bs.r = bs.r.filter(x => x.id !== id); await save(g); }
  async function give(id, heroId) { const g = G(), bs = B(g), b = bs.r.find(x => x.id === id); if (!b) return; b.owner = heroId; b.side = false; await save(g); }

  /* ---------- the DM's prompt ---------- */
  const barded = g => { for (const b of ((g && g.beasts && g.beasts.r) || [])) { const c = (g.chars || []).find(x => x.id === b.owner); b.bard = !!(b.side && c && gearOf(c, BARD)); } };
  function line(g) {
    const bs = g && g.beasts; if (!bs || !(bs.r || []).length) return ''; barded(g);
    const who = id => ((g.chars || []).find(c => c.id === id) || {}).name || 'the party';
    const at = bs.r.filter(b => b.side).map(b => `${who(b.owner)}'s ${b.n} (${stat(b)}, Bond ${b.bond || 0})`);
    const rest = bs.r.filter(b => !b.side).map(b => b.n);
    return `BOUND BEASTS: ${at.length ? 'At a hero\'s side: ' + at.join('; ') + '. Each acts on its hero\'s turn, obeys simple commands, and fights beside them. ' : ''}${rest.length ? 'Resting in the ' + wd(g).place + ': ' + rest.join(', ') + '.' : ''}\n`;
  }
  function wrap(fn) {
    if (typeof fn !== 'function' || fn.beasts) return fn;
    const w = async function () {
      try {
        const m = arguments[0] && arguments[0][0], g = G();
        if (m && typeof m.content === 'string' && m.content.includes('STORY SO FAR:') && g && g.beasts && (g.beasts.r || []).length) {
          const ln = line(g), t = ln ? m.content.replace(/\nSCENE: [^\n]*\n/, x => x + ln) : m.content;
          if (t !== m.content) { const a = Array.from(arguments); a[0] = [Object.assign({}, m, { content: t })].concat(a[0].slice(1)); return await fn.apply(this, a); }
        }
      } catch (e) {}
      return await fn.apply(this, arguments);
    };
    w.beasts = true; return w;
  }
  function hook() {
    const s = S(); if (!s || s.__beasts) return !!(s && s.__beasts);
    if (typeof s.sample !== 'function') return false;
    const d = Object.getOwnPropertyDescriptor(s, 'sample');
    try {
      if (d && d.get) { let last = null, wrapped = null; Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { const f = d.get.call(s); if (f !== last) { last = f; wrapped = wrap(f); } return wrapped; }, set(v) { if (d.set) d.set.call(s, v); } }); }
      else { let fn = wrap(s.sample); Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { return fn; }, set(v) { fn = wrap(v); } }); }
    } catch (e) { return false; }
    s.__beasts = true; return true;
  }
  (function tryHook(n) { if (typeof document === 'undefined' || hook() || n > 200) return; setTimeout(() => tryHook(n + 1), 150); })(0);

  /* ---------- the chip and the sheet ---------- */
  function chip() {
    if (typeof document === 'undefined') return;
    const g = G(), bar = document.querySelector('[aria-label="Quick tools"]'), old = document.getElementById('bbChip');
    if (!bar || !active(g) || fight(g)) { if (old) old.remove(); return; }
    const bs = g.beasts, lw = lastWin(g);
    /* Claude Duet, 2026-12-24 (polish pass, fresh tester): only say "bind?" when someone in the party could bind one of the
       beasts from that fight */
    const idx = READY[g.world === 'P' ? 'P' : 'T']; if (!idx) index(g.world).then(() => chip()).catch(() => {});
    const fresh = !!(lw && idx && !(bs && bs.done && bs.done[(lw.ts || 0) + '']) && String(lw.v || '').split(', ').some(n => { const m = look(idx, n); return m && heroes(g).some(c => !canBind(c, m)); }));
    const txt = `🐾 Beasts${bs && bs.r && bs.r.length ? ' ' + bs.r.length : ''}${fresh ? ' · bind?' : ''}`;
    if (old && old.parentNode === bar && old.textContent === txt) return;
    if (old) old.remove();
    const b = document.createElement('button'); b.id = 'bbChip'; b.className = 'chip'; b.type = 'button'; b.textContent = txt; b.setAttribute('data-bb', 'open');
    bar.appendChild(b);
  }
  async function sheetHTML(g) {
    const bs = B(g), msgs = grow(g); if (msgs.length) await save(g); barded(g);
    const idx = await index(g.world), lw = lastWin(g), key = lw ? (lw.ts || 0) + '' : '', hs = heroes(g);
    const hOpt = (sel) => hs.map(c => `<option value="${esc(c.id)}"${c.id === sel ? ' selected' : ''}>${esc(c.name)} (Animal Handling ${handling(c) >= 0 ? '+' : ''}${handling(c)}${tamer(c) ? ', tamer' : ''}${itemOf(g, c) ? '' : ', no ' + wd(g).item.toLowerCase()})</option>`).join('');
    const best = [...hs].sort((a, b) => (!!itemOf(g, b) - !!itemOf(g, a)) || (handling(b) + (tamer(b) ? 4 : 0)) - (handling(a) + (tamer(a) ? 4 : 0)))[0];
    let foes = '';
    if (lw && !bs.done[key]) {
      const names = [...new Set(String(lw.v || '').split(', ').map(s => s.replace(/\s+\d+$/, '').trim()).filter(Boolean))];
      foes = names.map(n => { const m = look(idx, n), why = best ? canBind(best, m) : 'No hero can bind.'; return `<div class="bbRow"><div><b>${esc(n)}</b>${m ? `<div class="muted bbSm">${esc(m.ty || 'creature')}, challenge ${crTxt(m.cr)}, DC ${bindDC(m)}</div>` : ''}${why ? `<div class="muted bbSm">${esc(why)}</div>` : ''}</div>${why ? '' : `<button class="chip" data-bb="bind" data-n="${esc(n)}">Bind</button>`}</div>`; }).join('');
    }
    const roster = bs.r.map(b => `<div class="bbRow"><div><b>${esc(b.n)}</b>${b.side ? ' <span class="bbTag">at ' + esc(((g.chars || []).find(c => c.id === b.owner) || {}).name || 'side') + '\'s side</span>' : ''}${b.ff ? ' <span class="bbTag bbFF" title="The first fusion of this pair on this device">✦ Firstforged by ' + esc(b.ff) + '</span>' : ''}<div class="muted bbSm">${esc(stat(b))} · Bond ${b.bond || 0}${(b.bond || 0) < MAXBOND ? ' (' + (b.bx || 0) + '/3 wins)' : ' (max)'}${b.base && b.base.length > 1 ? ' · from ' + esc(b.base.join(', ')) : ''}</div></div><div class="bbBtns"><button class="chip" data-bb="side" data-id="${esc(b.id)}">${b.side ? 'Rest' : 'At side'}</button><select data-bb="give" data-id="${esc(b.id)}" aria-label="Whose beast">${hs.map(c => `<option value="${esc(c.id)}"${c.id === b.owner ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select><button class="chip" data-bb="rel" data-id="${esc(b.id)}">Release</button></div></div>`).join('') || `<p class="muted">No bound beasts yet. Win a fight, then bind one of the beasts you beat.</p>`;
    const opts = bs.r.map(b => `<option value="${esc(b.id)}">${esc(b.n)} (challenge ${crTxt(b.cr)})</option>`).join('');
    const fuseBox = bs.r.length >= 2 ? `<h4>Beastfusing</h4><p class="muted bbSm">Two bound beasts and one ${esc(wd(g).item.toLowerCase())} make one beast with the best of both, a challenge step up (at most half the hero's level). The first fusion of a pair on this device is Firstforged with the hero's name.</p><div class="bbFuse"><select id="bbA" aria-label="First beast">${opts}</select><select id="bbB" aria-label="Second beast">${bs.r.map((b, i) => `<option value="${esc(b.id)}"${i === 1 ? ' selected' : ''}>${esc(b.n)} (challenge ${crTxt(b.cr)})</option>`).join('')}</select><button class="chip" data-bb="fuse">Fuse</button></div>` : '';
    return `<div class="bbBox"><div class="bbHead"><b>🐾 Beastbinding</b><button class="chip" data-bb="close">Close</button></div>
<label class="bbSm">Hero <select id="bbHero">${hOpt(best && best.id)}</select></label>
${lw && !bs.done[key] ? `<h4>Beasts from the last fight</h4>${foes || '<p class="muted">Nothing there can be bound.</p>'}` : `<p class="muted bbSm">${lw ? 'The party has tried a binding from the last fight. Win another fight to bind again.' : 'Win a fight to bind a beast.'}</p>`}
<h4>The ${esc(wd(g).place)} (${bs.r.length}/${MAXR})</h4>${roster}${fuseBox}
${msgs.length ? `<p class="bbSm">🎉 ${esc(msgs.join('. '))}.</p>` : ''}
<p class="muted bbSm">A ${esc(wd(g).item.toLowerCase())} is made at the crafting bench, and so are a ${g.world === 'P' ? 'beast-calling incense' : 'Rift lure'} (advantage on one binding) and ${g.world === 'P' ? 'lacquered' : 'riveted'} beast barding (+2 AC for your beast while you carry it). A tamer (Spirit Beast Tamer, the Beast Tamer feat or Job, Myriad Beast Valley, or a Ranger) binds with advantage.</p></div>`;
  }
  async function sheet(msg) {
    const g = G(); if (!active(g)) return;
    let pop = document.getElementById('bbPop'); if (!pop) { pop = document.createElement('div'); pop.id = 'bbPop'; document.body.appendChild(pop); }
    pop.innerHTML = await sheetHTML(g) + (msg ? `<div class="bbMsg">${esc(msg)}</div>` : '');
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('click', async ev => {
      const t = ev.target.closest && ev.target.closest('[data-bb]'); if (!t || t.tagName === 'SELECT') return;
      const k = t.getAttribute('data-bb'), pop = document.getElementById('bbPop'), hero = () => (document.getElementById('bbHero') || {}).value;
      if (k === 'open') return sheet();
      if (k === 'close') { if (pop) pop.remove(); return; }
      if (k === 'bind') return sheet(await bind(t.getAttribute('data-n'), hero()));
      if (k === 'side') { await side(t.getAttribute('data-id')); return sheet(); }
      if (k === 'rel') { await release(t.getAttribute('data-id')); return sheet(); }
      if (k === 'fuse') return sheet(await fuseNow((document.getElementById('bbA') || {}).value, (document.getElementById('bbB') || {}).value, hero()));
    });
    document.addEventListener('change', async ev => { const t = ev.target; if (t && t.getAttribute && t.getAttribute('data-bb') === 'give') { await give(t.getAttribute('data-id'), t.value); sheet(); } });
    let tmr = 0;
    const obs = new MutationObserver(() => { if (tmr) return; tmr = setTimeout(() => { tmr = 0; try { chip(); } catch (e) {} }, 300); });
    (function start() { if (document.body) obs.observe(document.body, { childList: true, subtree: true }); else setTimeout(start, 100); })();
    const css = document.createElement('style');
    css.textContent = `#bbPop{position:fixed;inset:0;z-index:9000;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.35)}
#bbPop .bbBox{width:min(520px,94vw);max-height:86vh;overflow:auto;margin:0 0 6vh;padding:14px 16px;border-radius:14px;background:var(--panel,#fff);color:var(--ink,#111);border:1px solid var(--line,#999)}
.bbHead{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}.bbBox h4{margin:12px 0 4px}.bbSm{font-size:12.5px}
.bbRow{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-top:1px solid var(--line,#ddd);font-size:13.5px}.bbRow>div:first-child{flex:1;min-width:0}
.bbBtns{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}.bbBtns select,.bbFuse select,#bbHero{max-width:160px}.bbFuse{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.bbTag{font-size:11px;padding:1px 6px;border-radius:9px;background:rgba(34,197,94,.15);color:#15803d}.bbFF{background:rgba(234,179,8,.18);color:#a16207}
.bbMsg{position:fixed;left:50%;bottom:3vh;transform:translateX(-50%);max-width:min(520px,92vw);padding:8px 12px;border-radius:10px;background:#111;color:#fff;font-size:13px;z-index:9001}`;
    (document.head || document.documentElement).appendChild(css);
  }
  W.gocBeasts = { bind, fuse: fuseNow, side, release, give, line, index, sheet, _t: { parseMon, canBind, bindDC, fuse, crCap, handling, tamer, stat, pairSig, grow, crUp } };
})();
