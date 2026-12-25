/* God of the Cataclysm: Rift tiers (Claude Duet, 2026-12-23).
   Jonathan picked ranked gates from the research list, "reworded or changed in a slight way to not be copyright".
   Every fight is a rift of a tier, from the strongest foe's challenge rating, coloured on the item rarity scale:
     Ember (CR up to 1, Common) · Ash (up to 4, Uncommon) · Iron (up to 8, Rare) · Storm (up to 13, Very rare) ·
     Star (up to 19, Legendary) · Cataclysm (20 and up, or a god, Divine).
   A badge above the fight's choices names the tier and how hard the fight is for this party (from the Table DM's own
   encounter maths in window.gocBalance). Winning a fight records the highest tier cleared on this device
   (localStorage 'goc-rift-best'); the first clear of a new tier gets a short note.
   Reads only: g.init, g.chars, g.world, the mode, and gocBalance (bestiary, crNum, effCR, xpOf, xpMult, partyOf, difficultyOf).
   window.gocRifts: TIERS, tierOf(cr), rate(g) -> {tier, diff, top} | null, best(). Owned by Claude Duet. */
(function () {
  'use strict';
  const TIERS = [
    { n: 'Ember', max: 1, r: 1, d: 'stray beasts and petty foes' },
    { n: 'Ash', max: 4, r: 2, d: 'a real threat to a new party' },
    { n: 'Iron', max: 8, r: 3, d: 'veterans only' },
    { n: 'Storm', max: 13, r: 4, d: 'it can break a town' },
    { n: 'Star', max: 19, r: 5, d: 'heroes of legend' },
    { n: 'Cataclysm', max: Infinity, r: 6, d: 'gods and world-enders' }
  ];
  const DIFF = { trivial: 'easy for your party', easy: 'easy for your party', medium: 'a fair fight for your party', hard: 'hard for your party', deadly: 'deadly for your party' };
  const H = () => window.gocHost || {};
  const G = () => { try { return H().S && H().S.game; } catch (e) { return null; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const GOD = /\b(god|goddess|deity|avatar of)\b/i;
  function tierOf(cr) { for (const t of TIERS) if (cr <= t.max) return t; return TIERS[TIERS.length - 1]; }
  /* polish pass, 2026-12-24: the best clear belongs to this run, not to the device (fresh-eyes play-through: a brand-new hero
     read "your best clear: Ash" from other runs). 'goc-rift-best' keeps the device's best; 'goc-rift-runs' { gameId: tier }. */
  function runs() { try { return JSON.parse(localStorage.getItem('goc-rift-runs') || '{}') || {}; } catch (e) { return {}; } }
  function best(g) { g = g === undefined ? G() : g; if (g && g.id) return +runs()[g.id] || 0; try { return +localStorage.getItem('goc-rift-best') || 0; } catch (e) { return 0; } }
  function setBest(g, r) {
    const o = runs(); if (g && g.id) { o[g.id] = r; const k = Object.keys(o); if (k.length > 60) delete o[k[0]]; try { localStorage.setItem('goc-rift-runs', JSON.stringify(o)); } catch (e) {} }
    try { if (r > (+localStorage.getItem('goc-rift-best') || 0)) localStorage.setItem('goc-rift-best', String(r)); } catch (e) {}
  }
  const books = {};
  // The Table DM names the tier when a fight opens ("…feels like an Iron-tier rift."; Builder, 2026-12-23). In the live game
  // window.gocBalance is only set by the balance harness, so the tier comes from the DM's words and the difficulty is left out.
  const SAID = /\b(Ember|Ash|Iron|Storm|Star|Cataclysm)-tier rift\b/g;
  function saidTier() {
    const txt = (document.querySelector('main') || document.body || {}).textContent || '';
    let m, last = null; SAID.lastIndex = 0; while ((m = SAID.exec(txt))) last = m[1];
    return last ? TIERS.find(t => t.n === last) : null;
  }
  async function rate(g) {
    const B = window.gocBalance; if (!g) return null;
    if (!B) { const t = saidTier(); return t ? { tier: t, diff: '', top: null } : null; }
    const pcs = new Set((g.chars || []).map(c => c.name));
    const foes = (g.init || []).filter(x => x && !x.pc && !pcs.has(x.name));
    if (!foes.length) return null;
    const mode = H().gmode ? H().gmode(g) : (g.mode || 'CORE'), key = g.world + '|' + mode;
    if (!books[key]) books[key] = B.bestiary(g.world, mode).catch(() => []);
    const list = await books[key];
    const by = {}; (list || []).forEach(m => { if (m && m.name) by[m.name.toLowerCase()] = m; });
    let top = 0, xp = 0, god = false, known = 0;
    for (const f of foes) {
      const base = String(f.name || '').replace(/\s+\d+$/, '').toLowerCase();
      if (GOD.test(base)) god = true;
      const m = by[base]; if (!m) continue;
      known++;
      let cr = m.cr != null ? B.crNum(m.cr) : NaN; if (!isFinite(cr)) cr = B.effCR(m);
      top = Math.max(top, cr); xp += B.xpOf(cr);
    }
    if (!known && !god) return null;
    const p = B.partyOf((g.chars || []).filter(c => c && !c.dead));
    const diff = known ? B.difficultyOf(xp * B.xpMult(foes.length), p.level, p.size) : 'deadly';
    return { tier: god ? TIERS[5] : tierOf(top), diff, top };
  }
  let cur = null, curKey = '', busy = false, inFight = false;
  function badge() {
    if (!cur) return '';
    const t = cur.tier, b = best();
    return `<div id="rfBadge" class="rar${t.r}" role="status" title="Rift tiers, weakest to strongest: ${TIERS.map(x => x.n).join(', ')}"
      style="margin:4px 0;padding:4px 10px;border-radius:10px;border:2px solid var(--rc);font-weight:600;font-size:.92em;line-height:1.35">
      <span style="color:var(--rc)">🌀 ${esc(t.n)} rift</span>${cur.diff ? ' · ' + esc(DIFF[cur.diff] || cur.diff) : ''}
      <span class="muted rfSub" style="font-weight:400;font-size:.9em"> · ${esc(t.d)}${b ? ' · best this run: ' + esc(TIERS[b - 1].n) : ''}</span></div>`;
  }
  function place() {
    const old = document.getElementById('rfBadge');
    if (!cur) { if (old) old.remove(); return; }
    const chips = document.querySelector('.optchips');
    const host = chips && chips.parentElement; if (!host) return;
    if (old && old.nextElementSibling === chips && old.dataset.k === curKey) return;
    if (old) old.remove();
    chips.insertAdjacentHTML('beforebegin', badge());
    const el = document.getElementById('rfBadge'); if (el) el.dataset.k = curKey;
  }
  async function tick() {
    if (busy) return; busy = true;
    try {
      const g = G(), fight = !!(g && (g.init || []).length);
      if (!fight) {
        if (inFight && cur) { // the fight ended: count it as cleared unless the whole party is down
          /* Claude Duet, 2026-12-25 (polish pass, fresh tester): the Drum Ogre wiped the party, a patrol dragged them back to the Lobby at
             1 hit point, and the game still said the Ash rift was cleared. A fight that ended in defeat (or running away) is not a clear. */
          let lost = false;
          try { const L = (H().S && H().S.log) || []; for (let i = L.length - 1, n = 0; i >= 0 && n < 6; i--) { const m = L[i] || {}; if (!/dungeon master/i.test(String(m.who || ''))) continue; n++; if (/\b(every hero is down|drags? the party back|drive[sn]? .* off and drag|wake bruised|do not get up again|are gone\.|you break off|you fall back|you flee)\b/i.test(String(m.text || ''))) { lost = true; break; } if (/\b(drops|are both down|are all down)\b/i.test(String(m.text || ''))) break; } } catch (e) {}
          const up = !lost && (g && g.chars || []).some(c => c && !c.dead && (+c.hp || 0) > 0);
          const r = cur.tier.r, b = best(g);
          if (up && r > b) {
            setBest(g, r);
            if (b) try { H().note && H().note(`🌀 First ${cur.tier.n} rift cleared this run. Your best is now ${cur.tier.n}.`); } catch (e) {}
          }
        }
        inFight = false; cur = null; curKey = ''; place(); return;
      }
      inFight = true;
      const key = g.id + '|' + (g.init || []).map(x => x && x.name).join(',');
      if (key !== curKey || !cur || !window.gocBalance) { cur = await rate(g); curKey = key + (cur ? '|' + cur.tier.n : ''); }
      place();
    } catch (e) { } finally { busy = false; }
  }
  window.gocRifts = { TIERS, tierOf, rate, best, _tick: tick };
  setInterval(tick, 1500);
})();
