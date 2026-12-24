/* God of the Cataclysm: the fusion table (Claude Duet, 2026-12-23).
   Jonathan: "School of fusion can later in higher levels fuse 3 spells together? Make sure this is included too and there is a
   table of all the combinations", "Weapons can also be fused with another weapon or multiple other weapons too", "Need
   combinations up to combining 16 items", "Include weapons and ammo too".
   A searchable table in My profile > Codex > 📋 Fusion table, for either age:
     - how grid fusion works (the rules in app/craft.js invent(), so a player can predict any mix from 2 squares to a full grid)
     - every named item fusion from the books (Grand Fusions, Item Fusions, Trophy Craft), with the squares each needs
     - every named technique pairing and spell weave (2, 3 and 4 spells) from app/fusion.js LEGEND
   Read-only: it changes nothing in a game. window.gocFusionTable = { html(), rows(world) }. Owned by Claude Duet. */
(function () {
  'use strict';
  const W = window;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nn = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const UI = { w: 'T', q: '', open: { rules: true } };
  const PB = { T: ['TP', 'HH', 'GD'], P: ['PP', 'CC', 'TN'] };
  const SECT = /^(grand fusions|item fusions|trophy craft|more trophy craft|trophy pairings|field fusions|sect fusions|full-grid fusions)$/i;
  const DATA = {};
  async function loadBook(k) {
    try { const h = W.gocHost; if (h && h.book) { const b = await h.book(k); if (b) return b; } } catch (e) {}
    const r = await fetch('data/' + k + '.json', { cache: 'no-cache' }); if (!r.ok) throw new Error('book ' + k); return r.json();
  }
  // the item-recipe rows of the fusion sections, for one age
  async function itemRows(w) {
    const out = [], seen = new Set();
    for (const k of PB[w]) {
      let b; try { b = await loadBook(k); } catch (e) { continue; }
      for (const sec of b || []) {
        if (!SECT.test(String(sec.s || '').trim())) continue;
        const x = String(sec.x || ''); let world = 'B';
        for (const line of x.split('\n')) {
          if (/^@@T/.test(line)) { world = 'T'; continue; } if (/^@@P/.test(line)) { world = 'P'; continue; } if (/^@@\s*$/.test(line)) { world = 'B'; continue; }
          if (world !== 'B' && world !== w) continue;
          const c = line.replace(/^\|/, '').replace(/\|\s*$/, '').split('|').map(s => s.trim());
          if (c.length < 6 || /^recipe$/i.test(c[0]) || !/^\d/.test(c[1])) continue;
          const m = c[0].match(/^(.+?)\s*\((.*)\)\s*$/), name = m ? m[1] : c[0], note = m ? m[2] : '';
          const key = nn(name); if (seen.has(key)) continue; seen.add(key);
          const mats = c[1].split(';').map(s => s.trim()).filter(Boolean), units = mats.reduce((s, p) => s + (+((p.match(/^(\d+)/) || [])[1] || 1)), 0);
          out.push({ kind: String(sec.s).trim(), name, note, mats: mats.join(' + '), units, check: c[2] + ' DC ' + c[3], hours: c[4], value: c[5] });
        }
      }
    }
    return out.sort((a, b) => a.units - b.units || a.name.localeCompare(b.name));
  }
  const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  function spellName(id) {
    const SP = (W.gocChoices && W.gocChoices.SP) || {};
    const k = Object.keys(SP).find(n => 's:' + slug(n) === id); return k || id.replace(/^s:/, '').replace(/-/g, ' ');
  }
  // a LEGEND id as the names that go in: technique, spell or woven spell (x:s:a+b)
  function parts(id) {
    if (/^x:s:/.test(id)) { const m = id.slice(4).match(/^(s:[^+]+)\+(s:[^+]+)$/); return m ? [spellName(m[1]), spellName(m[2])] : [id]; }
    if (/^s:/.test(id)) return [spellName(id)];
    const F = W.gocFusion, t = F && F.TECH && F.TECH[id]; return [t ? t.n : id];
  }
  function legendRows(w) {
    const F = W.gocFusion; if (!F || !F.LEGEND) return { tech: [], spell: [] };
    const tech = [], spell = [];
    for (const [a, b, n, ww] of F.LEGEND) {
      if (ww !== 'B' && ww !== w) continue;
      const P = parts(a).concat(parts(b));
      if (/^(s:|x:s:)/.test(a) || /^(s:|x:s:)/.test(b)) spell.push({ name: n, from: P, count: P.length });
      else tech.push({ name: n, from: P });
    }
    tech.sort((x, y) => x.name.localeCompare(y.name)); spell.sort((x, y) => x.count - y.count || x.name.localeCompare(y.name));
    return { tech, spell };
  }
  async function rows(w) {
    if (!DATA[w]) DATA[w] = { busy: true };
    const d = DATA[w]; if (d.items) return d;
    try { d.items = await itemRows(w); } catch (e) { d.items = []; d.err = true; }
    Object.assign(d, legendRows(w)); d.busy = false; return d;
  }
  const RULES = [
    ['Any mix makes something', 'Put two or more things on the crafting grid and combine them. A mix that matches a recipe makes that recipe; any other mix makes an invention, and the same mix always makes the same invention.'],
    ['What comes out', 'Weapons win when they are at least a third of the finished things on the grid, or when any ammunition goes in with them (a loaded weapon). Ammunition alone or mostly makes better ammunition. Otherwise the finished thing there is most of decides (a sword in a pile of potions makes a potion). Materials and odd stuff never decide; they add power. Only materials makes a charm.'],
    ['Reforging', 'Two of the same finished thing, from a sword or a potion to a tool, a trophy piece or a lantern (plus any materials), fuse into one a quality step above the lower of the two: Fine, then Masterwork (crafting level 8), then Exquisite (14). Tools give +1 to +3 to checks, and anything with uses a day gets 1 to 3 more. Three or more of the same weapon forge together instead.'],
    ['Firstforged', 'The first hero on your device to make a new mix gets a Firstforged mark: their name goes on it in the crafting line and their journal of inventions. Beasts fused for the first time get one too.'],
    ['Element chains', 'Two elements in a weapon or ammunition that react make a named chain with a small effect on a hit and no extra dice: fire and cold, Thermal shock (AC -1); fire and poison, Toxic smoke (1d4 poison around the target); lightning and acid, Arc (1d4 lightning jumps to another foe); lightning and thunder, Thunderclap (deafened); cold and force, Shatter (crits on 19 or 20); radiant and necrotic, Eclipse (advantage on your next attack); fire and force, Detonation (1d4 fire around the target); psychic and thunder, Dread chord (frightened); cold and lightning, Supercharge (stunned on a failed save, once a turn); acid and poison, Corrosion (resistance to them ends).'],
    ['Several weapons', 'The best weapon is the base. Two more weapons add one damage die (one at most).'],
    ['Elements', 'Each thing brings elements from its name (fire from fuel or embers, cold from frost, lightning from batteries and copper, and so on). Elements that count: 1 for 2 to 3 things, 2 for 4 to 7, 3 for 8 to 11, 4 for 12 or more, but no more than the tier allows (2 for odd and uncommon, 3 rare, 4 very rare and up). On a weapon or ammunition the extra elemental damage stays within 1d6 at odd and uncommon, 2d6 rare, 3d6 very rare and 4d6 legendary, shared among the elements. On armor, shields, gems and drinks each element is another resistance.'],
    ['Effects on a hit', 'A weapon or ammunition gets one effect for every 5 things on the grid, plus one when ammunition went in, at most 2: burning (fire), slowed (cold), no reactions (lightning), -1 AC (acid), poisoned (poison), glowing (radiant), no healing (necrotic), disadvantage (psychic), pushed (thunder), knocked prone (force).'],
    ['Tier and size', 'What everything is worth together sets the tier: odd, uncommon (100 gp), rare (1,000), very rare (6,000), legendary (30,000), never above very rare with a god\'s relic. Big mixes get a name to match: Great (6 or more), Grand (9 or more), Paragon (16 or more). Bigger mixes take longer and have a higher DC.'],
    ['Grid size', 'Crafting level sets the grid: 3 × 3 at first, 3 × 4 at 3, 4 × 4 at 6, 4 × 5 at 9, 5 × 5 at 12, 5 × 6 at 15 and 6 × 6 at 18, so a full grid holds up to 36 things.'],
    ['Techniques', 'Two mastered techniques that share a tag fuse into one. Fusing two fused techniques needs a shrine or a crafted catalyst.'],
    ['Spell weaves (School of Fusion)', 'Two spells that share a tag weave into one (2nd level). At 10th level a third spell can be woven into a woven spell, and at 14th two woven spells into one (four spells). A weave hits as hard as a 2nd-level spell, a three-spell weave as a 3rd-level spell, a four-spell weave as a 4th-level spell.']
  ];
  const match = (q, ...t) => !q || nn(t.join(' ')).includes(q);
  function body(d) {
    const q = nn(UI.q), w = UI.w;
    if (!d || d.busy) return '<p class="muted">Opening the books…</p>';
    const items = d.items.filter(r => match(q, r.name, r.note, r.mats, r.kind));
    const tech = d.tech.filter(r => match(q, r.name, r.from.join(' ')));
    const spell = d.spell.filter(r => match(q, r.name, r.from.join(' ')));
    const rules = RULES.filter(([h, t]) => match(q, h, t));
    const sec = (id, title, n, inner) => `<details class="card fxtsec" ${UI.open[id] || q ? 'open' : ''} data-fxt-sec="${id}"><summary><b>${title}</b> <span class="muted">${n}</span></summary>${inner}</details>`;
    const byU = {}; for (const r of items) (byU[r.units] = byU[r.units] || []).push(r);
    const itemHTML = Object.keys(byU).sort((a, b) => a - b).map(u => `<h4 class="fxth">${u} square${u > 1 ? 's' : ''}</h4>` + byU[u].map(r => `<div class="fxtr"><b>${esc(r.name)}</b> <span class="tag">${esc(r.kind)}</span><div class="fxtm">${esc(r.mats)}</div><div class="muted pfsm">${esc(r.note)}</div><div class="muted pfsm">${esc(r.check)} · ${esc(r.hours)} h · ${esc(r.value)}</div></div>`).join('')).join('');
    const pairHTML = L => L.map(r => `<div class="fxtr"><b>${esc(r.name)}</b>${r.count > 2 ? ` <span class="tag">${r.count} spells</span>` : ''}<div class="fxtm">${esc(r.from.join(' + '))}</div></div>`).join('');
    return (rules.length ? sec('rules', '🧪 How grid fusion works', '', `<ul class="fxtul">${rules.map(([h, t]) => `<li><b>${esc(h)}.</b> ${esc(t)}</li>`).join('')}</ul>`) : '')
      + sec('items', '🛠️ Named item fusions', items.length, items.length ? itemHTML : `<p class="muted pfsm">${d.err ? 'The books did not load. Open a game once, then look again.' : 'Nothing matches.'}</p>`)
      + sec('spell', '🔮 Named spell weaves (2, 3 and 4 spells)', spell.length, spell.length ? pairHTML(spell) : '<p class="muted pfsm">Nothing matches.</p>')
      + sec('tech', '✨ Named technique pairings', tech.length, tech.length ? pairHTML(tech) : '<p class="muted pfsm">Nothing matches.</p>')
      + `<p class="muted pfsm">${w === 'T' ? 'Machine Age' : 'Primal Age'}: any other pair of techniques that share a tag, and any other mix on the grid, still makes something by the rules above.</p>`;
  }
  function html() {
    const w = UI.w, d = DATA[w];
    if (!d || !d.items) rows(w).then(() => { const el = document.getElementById('fxtBody'); if (el) el.innerHTML = body(DATA[w]); });
    return `<div class="card"><p class="muted pfsm" style="margin:0 0 8px">Every named fusion in the game, and the rules for everything else. Search by name, item, element or spell.</p>
      <div class="fxtbar"><input id="fxtQ" type="search" placeholder="Search: arrows, fire, Fire Bolt…" value="${esc(UI.q)}" aria-label="Search the fusion table">
      <button class="chip${w === 'T' ? ' pri' : ''}" data-fxt="w" data-v="T" aria-pressed="${w === 'T'}">⚙️ Machine Age</button><button class="chip${w === 'P' ? ' pri' : ''}" data-fxt="w" data-v="P" aria-pressed="${w === 'P'}">🏯 Primal Age</button></div></div>
      <div id="fxtBody">${body(d)}</div>`;
  }
  function redraw() { const el = document.getElementById('fxtBody'); if (el) el.innerHTML = body(DATA[UI.w]); }
  if (W.document) {
    document.addEventListener('input', e => { if (e.target && e.target.id === 'fxtQ') { UI.q = e.target.value; redraw(); } });
    document.addEventListener('click', e => {
      const b = e.target && e.target.closest && e.target.closest('[data-fxt]'); if (!b) return;
      if (b.dataset.fxt === 'w') { UI.w = b.dataset.v === 'P' ? 'P' : 'T'; document.querySelectorAll('[data-fxt="w"]').forEach(x => { const on = x.dataset.v === UI.w; x.classList.toggle('pri', on); x.setAttribute('aria-pressed', on); }); const el = document.getElementById('fxtBody'); if (el) el.innerHTML = body(DATA[UI.w]); rows(UI.w).then(redraw); }
    });
    document.addEventListener('toggle', e => { const s = e.target; if (s && s.dataset && s.dataset.fxtSec) UI.open[s.dataset.fxtSec] = s.open; }, true);
    const st = document.createElement('style'); st.id = 'fxtcss';
    st.textContent = `.fxtbar{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.fxtbar input{flex:1 1 180px;min-height:40px}
.fxtsec>summary{cursor:pointer;min-height:36px;display:flex;align-items:center;gap:6px}.fxth{margin:10px 0 4px;font-size:13px;color:var(--muted,#888)}
.fxtr{padding:6px 0;border-top:1px solid var(--line,#2c3a40)}.fxtr:first-child{border-top:0}.fxtm{font-size:13px;margin:2px 0}.fxtul{margin:6px 0 0;padding-left:18px}.fxtul li{margin:4px 0;font-size:13.5px}`;
    (document.head || document.documentElement).appendChild(st);
  }
  W.gocFusionTable = { html, rows, RULES, ui: UI };
})();
