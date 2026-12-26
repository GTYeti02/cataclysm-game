/* God of the Cataclysm: Foe sheets (Claude Duet, 2026-12-24).
   From the research list Jonathan approved ("enemy sheets you can open in a fight", in our own words): during a fight a
   📜 Foes chip in Quick tools opens a sheet with every foe's hit points, armour class, attack, damage, what it means to do
   next, which row it stands in, its challenge rating and Rift tier, and how often this device has met and beaten its kind.
   Reads only: the Table DM's saved fight (localStorage 'goc-tdm-state', combat.pack: name, base, hp, max, ac, atk, dmg, dt,
   attacks, cr), g.init, g.chars, g.intents, g.foeRows / g.rows, and gocRifts.tierOf for the tier colour.
   Keeps: localStorage 'goc-foes' { base: { seen, won } }.
   window.gocFoes: pack(g), open(), close(), _tick. Owned by Claude Duet. */
(function () {
  'use strict';
  const H = () => window.gocHost || {};
  const G = () => { try { return H().S && H().S.game; } catch (e) { return null; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const crNum = c => { c = String(c == null ? '' : c).trim(); if (/^\d+\/\d+$/.test(c)) { const [a, b] = c.split('/'); return a / b; } const n = parseFloat(c); return isFinite(n) ? n : NaN; };
  const crText = c => { const n = crNum(c); return !isFinite(n) ? '?' : n === 0.125 ? '1/8' : n === 0.25 ? '1/4' : n === 0.5 ? '1/2' : String(n); };
  const baseOf = m => String((m && (m.base || m.name)) || '').replace(/\s+\d+$/, '');
  function book() { try { return JSON.parse(localStorage.getItem('goc-foes') || '{}') || {}; } catch (e) { return {}; } }
  function saveBook(b) { try { localStorage.setItem('goc-foes', JSON.stringify(b)); } catch (e) {} }

  function foeNames(g) {
    const pcs = new Set((g && g.chars || []).map(c => c.name));
    return (g && g.init || []).filter(x => x && !x.pc && !pcs.has(x.name)).map(x => x.name);
  }
  // The Table DM keeps one saved fight per game; pick the one that matches this party and these foes.
  function pack(g) {
    if (!g) return [];
    const names = foeNames(g); if (!names.length) return [];
    const party = (g.chars || []).map(c => c.name);
    let o = {}; try { o = JSON.parse(localStorage.getItem('goc-tdm-state') || '{}') || {}; } catch (e) {}
    let best = null, bestScore = -1;
    for (const k in o) {
      const cb = o[k] && o[k].combat, p = cb && cb.pack; if (!Array.isArray(p)) continue;
      const hit = p.filter(m => names.includes(m.name)).length;
      const ours = party.length && cb.rows && party.every(n => cb.rows[n]) ? 100 : 0;
      const score = hit ? hit + ours : -1;
      if (score > bestScore) { best = p; bestScore = score; }
    }
    const byName = {}; (best || []).forEach(m => { byName[m.name] = m; });
    return names.map(n => byName[n] || { name: n });
  }

  function card(g, m, b) {
    const hp = +m.hp, max = +m.max || +m.hp, has = isFinite(hp) && max > 0;
    const pct = has ? Math.max(0, Math.min(100, Math.round(100 * hp / max))) : 0;
    const tier = window.gocRifts && isFinite(crNum(m.cr)) ? gocRifts.tierOf(crNum(m.cr)) : null;
    const it = (g.intents || {})[m.name], row = Object.assign({}, g.foeRows || {}, g.rows || {})[m.name];
    const k = b[baseOf(m)] || {};
    const atk = m.atk != null ? `+${+m.atk} to hit` : '';
    const dmg = m.dmg ? `${esc(m.dmg)}${m.dt ? ' ' + esc(m.dt) : ''}${+m.attacks > 1 ? `, ${+m.attacks} attacks a turn` : ''}` : '';
    return `<div class="fsCard${tier ? ' rar' + tier.r : ''}" style="border:2px solid var(--rc,var(--line,#8884));border-radius:12px;padding:10px;margin:8px 0">
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><b>${esc(m.name)}</b>
        <span class="muted" style="font-size:.85em">${m.cr != null ? 'CR ' + esc(crText(m.cr)) : ''}${tier ? ` · <span style="color:var(--rc)">${esc(tier.n)} rift</span>` : ''}</span></div>
      ${has ? `<div aria-label="${esc(m.name)}: ${hp} of ${max} hit points" style="margin:6px 0"><div style="height:8px;border-radius:4px;background:#8883;overflow:hidden"><div style="height:100%;width:${pct}%;background:${hp <= 0 ? '#888' : pct <= 30 ? 'var(--bad,#c33)' : 'var(--good,#3a3)'}"></div></div>
        <div style="font-size:.85em">${hp <= 0 ? 'Down' : `${hp} / ${max} hit points`}</div></div>` : ''}
      <div style="font-size:.9em;display:flex;flex-wrap:wrap;gap:4px 14px">
        ${m.ac != null ? `<span>🛡️ AC ${+m.ac}</span>` : ''}${atk ? `<span>⚔️ ${atk}</span>` : ''}${dmg ? `<span>💥 ${dmg}</span>` : ''}${row ? `<span>📍 ${row === 'back' ? 'Back row' : 'Front row'}</span>` : ''}
      </div>
      ${it && it.t ? `<div style="font-size:.9em;margin-top:4px">Next: ${esc(((window.gocRows && gocRows.VERB && gocRows.VERB[it.k]) || 'goes for') + ' ' + it.t)}${it.d ? ' (about ' + esc(it.d) + ')' : ''}</div>` : ''}
      <div class="muted" style="font-size:.8em;margin-top:4px">${k.seen ? `Met ${k.seen} time${k.seen === 1 ? '' : 's'}, beaten ${k.won || 0}` : 'First time you meet this kind'}</div>
    </div>`;
  }
  function open(keep) {
    const g = G(); close(); if (!g) return;
    const p = pack(g), b = book();
    const d = document.createElement('div');
    d.id = 'foePop'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Foe sheets');
    d.style.cssText = 'position:fixed;inset:0;z-index:60;background:#0008;display:flex;align-items:flex-end;justify-content:center';
    d.innerHTML = `<div class="fsBox" style="display:block;position:relative;box-sizing:border-box;background:var(--panel,var(--bg,#fff));color:var(--ink,inherit);max-width:520px;width:100%;max-height:85vh;overflow:auto;border-radius:16px 16px 0 0;padding:14px;text-align:left">
      <div style="display:flex;justify-content:space-between;align-items:center"><b>📜 Foe sheets</b><button type="button" class="chip" data-foe="close">Close</button></div>
      ${p.length ? p.map(m => card(g, m, b)).join('') : '<p class="muted">No foes in this fight.</p>'}
      <p class="muted" style="font-size:.8em">What the Table DM knows about each foe right now. A foe's next move can change if the fight does.</p></div>`;
    d.addEventListener('click', e => { if (e.target === d || (e.target.closest && e.target.closest('[data-foe="close"]'))) close(); });
    document.body.appendChild(d);
    const btn = d.querySelector('[data-foe="close"]'); if (btn && !keep) btn.focus();
  }
  function close() { const d = document.getElementById('foePop'); if (d) d.remove(); }

  let lastKey = '', lastPack = [];
  function chip() {
    const bar = document.querySelector('[role="toolbar"][aria-label="Quick tools"]');
    const fight = !!foeNames(G()).length;
    const old = document.getElementById('foeChip');
    if (!fight || !bar) { if (old) old.remove(); return; }
    if (old && old.parentElement === bar) return;
    if (old) old.remove();
    bar.insertAdjacentHTML('afterbegin', '<button type="button" class="chip" id="foeChip" title="Foe sheets: hit points, armour, attacks and next moves">📜 Foes</button>');
    document.getElementById('foeChip').addEventListener('click', () => open());
  }
  function tick() {
    try {
      const g = G(), names = foeNames(g);
      if (names.length) {
        const key = (g.id || '') + '|' + names.join(',');
        if (key !== lastKey) { // a new fight: count each kind once as met (not again when the page reloads mid-fight)
          let seenKey = ''; try { seenKey = localStorage.getItem('goc-foes-last') || ''; } catch (e) {}
          if (seenKey === key) { lastKey = key; } else {
          try { localStorage.setItem('goc-foes-last', key); } catch (e) {}
          const b = book(); const kinds = new Set(names.map(n => n.replace(/\s+\d+$/, '')));
          kinds.forEach(k => { b[k] = b[k] || { seen: 0, won: 0 }; b[k].seen++; }); saveBook(b); lastKey = key;
        } }
        const p = pack(g); if (p.some(m => m.hp != null)) lastPack = p;
      } else if (lastKey) {
        const up = (g && g.chars || []).some(c => c && !c.dead && (+c.hp || 0) > 0);
        if (up && lastPack.length) { const b = book(); new Set(lastPack.map(baseOf)).forEach(k => { b[k] = b[k] || { seen: 1, won: 0 }; b[k].won++; }); saveBook(b); }
        lastKey = ''; lastPack = []; close(); try { localStorage.removeItem('goc-foes-last'); } catch (e) {}
      }
      chip();
      const pop = document.getElementById('foePop'); // keep an open sheet current
      if (pop && names.length) { const y = pop.firstElementChild.scrollTop; open(true); const n = document.getElementById('foePop'); if (n) n.firstElementChild.scrollTop = y; }
    } catch (e) {}
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('foePop')) { e.stopPropagation(); close(); } }, true);
  window.gocFoes = { pack, open, close, _tick: tick };
  setInterval(tick, 1500);
})();
