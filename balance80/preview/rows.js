/* Fight rows and enemy intent (Claude Duet, 2026-12-21).
   Jonathan picked "Fight positioning" from the research list: front and back rows for heroes and foes, and a sign of what
   each foe means to do next.

   The rules (5e 2014 in spirit, kept simple enough to read at a glance):
   - Every hero and every foe stands in the front row or the back row.
   - A melee attack reaches only the other side's front row while anyone there is still standing. Once that row falls,
     the back row is open. Ranged attacks and spells reach anyone.
   - A melee hero in the back row steps up to the front to swing (moving up is free, like walking up in 5e).
   - Moving from the front row to the back while a foe is in melee gives that foe a parting swing (an opportunity attack).
   - "Protect an ally" puts the hero in the front row, and foes in melee go for them this round.
   - Foes pick their row from their stat block: shooters and casters stand back, everyone else in front. A flying foe swoops
     over the line onto the back row, and a foe with a long reach can hit the back row from the front.
   - Every foe shows its plan for its next turn (icon, target, rough damage). It follows that plan unless the target is
     gone, hidden or out of reach by then, which is what makes swapping rows or protecting worth doing.

   Used by app/tabledm.js (no-AI fights: a few hooks marked "Claude Duet, 2026-12-21 (rows)"), app/fusion.js (techniques
   reach like the hero does), app/scene.js (rows and plan badges in the battle scene), app/auto.js (Autoplay pulls a badly
   hurt hero back) and app/index.html (the BATTLE ROWS prompt line, the AI DM's "intents" and the Rows chip).
   Works without a page too (the balance harness runs it in node). */
(function () {
  'use strict';
  const W = typeof window !== 'undefined' ? window : globalThis;
  const HASDOC = typeof document !== 'undefined';
  const RANGED_W = /\b(?:bows?|longbow|shortbow|crossbow|bolt-?thrower|slings?|pistols?|rifles?|guns?|shotgun|carbine|blaster|launcher|musket|revolver|darts?|blowgun|javelins?|throwing|chakrams?|shuriken|needler|railgun|repeater|hand cannon|scattergun)\b/i;
  const MELEE_CANTRIP = /^(?:Shocking Grasp|Primal Savagery|Booming Blade|Green-Flame Blade|Sword Burst)$/i;
  const CASTER = /wizard|sorcerer|warlock|cleric|druid|bard/i;
  const ICON = { melee: '⚔️', ranged: '🏹', spell: '✨', dive: '🦅', reach: '🔱' };
  const VERB = { melee: 'attacks', ranged: 'shoots at', spell: 'casts at', dive: 'swoops on', reach: 'lunges at' };
  const BACKNAME = /\b(?:archer|sniper|gunner|shooter|marksman|slinger|crossbowman|rifleman|mage|witch|shaman|priest(?:ess)?|acolyte|sorcer\w*|warlock|necromancer|hexer|oracle|seer|turret|caster|channeler|summoner|bombardier|spitter)\b/i;

  /* ---------- who fights how ---------- */
  function heroRanged(c, cantrip) {
    c = c || {};
    const k = String(c.cls || ''), w = String(c.wield || '').replace(/\s*\(.*$/, '');
    if (CASTER.test(k)) return !MELEE_CANTRIP.test(String(cantrip || ''));
    if (w) return RANGED_W.test(w);
    const first = String(c.inv || '').split(';')[0];
    if (first && RANGED_W.test(first)) return true;
    return /\branger\b|artificer/i.test(k);
  }
  function defaultRow(c, cantrip) { return heroRanged(c, cantrip) ? 'back' : 'front'; }

  // A foe's kit from its stat block text (m.raw from the books); falls back to its name.
  function kitOf(m) {
    if (!m) return { row: 'front', style: 'melee' };
    if (m.kit) return m.kit;
    const x = String(m.raw || '');
    let kit;
    if (x) {
      const melee = /Melee (?:Weapon|Spell) Attack|Melee or Ranged/i.test(x);
      const rangedW = /Ranged Weapon Attack|Melee or Ranged/i.test(x), rangedS = /Ranged Spell Attack/i.test(x);
      const caster = /\*\*(?:Innate )?Spellcasting/i.test(x);
      // a fast flyer (fly 40 ft or more) swoops over the line; a long reach (15 ft or more) hits over it. Ordinary Large
      // creatures with reach 10 ft and slow flyers fight in the front like everyone else.
      const fly = +((x.match(/KV Speed[^\n]*\bfly (\d+)/i) || [])[1] || 0) >= 40;
      const reach = /reach (?:1[5-9]|[2-9]\d) ft/i.test(x);
      const first = (x.match(/(Melee or Ranged|Melee|Ranged) (?:Weapon|Spell) Attack/i) || [])[1] || '';
      let row = 'front', style = 'melee';
      if ((rangedW || rangedS || caster) && (!melee || /^Ranged$/i.test(first))) { row = 'back'; style = rangedW ? 'ranged' : 'spell'; }
      if (style === 'melee' && fly) style = 'dive';
      else if (style === 'melee' && reach) style = 'reach';
      kit = { row, style };
    } else {
      const nm = String(m.base || m.name || '');
      kit = BACKNAME.test(nm) ? { row: 'back', style: /mage|witch|shaman|priest|acolyte|sorcer|warlock|necro|hexer|oracle|seer|caster|channel|summon/i.test(nm) ? 'spell' : 'ranged' } : { row: 'front', style: 'melee' };
    }
    try { Object.defineProperty(m, 'kit', { value: kit, enumerable: true, writable: true, configurable: true }); } catch (e) {}
    return kit;
  }

  /* ---------- rows ---------- */
  const rowOf = (cb, n) => ((cb && cb.rows) || {})[n] === 'back' ? 'back' : 'front';
  const up = list => (list || []).filter(u => u && u.hp > 0);
  function frontOf(cb, list) { const u = up(list), f = u.filter(x => rowOf(cb, x.name) === 'front'); return f.length ? f : u; }
  function readPrompt(prompt) {
    const m = String(prompt || '').match(/(?:^|\n)BATTLE ROWS[^:\n]*:\s*([^\n]+)/);
    const out = {};
    if (!m) return out;
    for (const part of m[1].split(';')) { const mm = part.trim().match(/^(.+?)\s+(front|back)$/i); if (mm) out[mm[1].trim()] = mm[2].toLowerCase(); }
    return out;
  }
  function avgDmg(m) {
    let t = 0;
    String((m && m.dmg) || '1d6+1').replace(/\s/g, '').replace(/(\d+)d(\d+)|([+-]\d+)/g, (_, n, d, k) => { t += n ? (+n * (+d + 1)) / 2 : +k; return ''; });
    return Math.max(1, Math.round(t * Math.max(1, (m && m.attacks) || 1)));
  }
  const nameList = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || '';

  /* A foe's style this fight: melee, ranged, spell, dive (flying melee) or reach. */
  const styleOf = m => kitOf(m).style;
  function foeReach(cb, m, heroes) { return styleOf(m) === 'melee' ? frontOf(cb, heroes) : up(heroes); }
  function choose(cb, m, heroes) {
    const s = styleOf(m), pool = foeReach(cb, m, heroes);
    if (!pool.length) return null;
    const back = h => rowOf(cb, h.name) === 'back';
    /* Claude Duet, 2026-12-26 (80% tuning): foes spread out. Each hero another foe already means to hit counts as 12 more hit points, so a
       pack no longer piles every blow onto the weakest hero (tester 2: every foe went for the 10 hit point hero, a wipe one fight and a
       walkover the next). */
    const taken = h => Object.entries(cb.intent || {}).filter(([k, v]) => k !== m.name && v && v.t === h.name).length * 12;
    const score = h => (s === 'ranged' || s === 'spell' ? (+h.ac || 10) * 3 + h.hp * 0.5 - (back(h) ? 5 : 0)
      : s === 'dive' ? h.hp - (back(h) ? 40 : 0) : h.hp) + taken(h);
    return pool.slice().sort((a, b) => score(a) - score(b) || String(a.name).localeCompare(String(b.name)))[0];
  }

  /* Fight start. cb is st.combat; enc lines up with cb.pack (the stat blocks the pack was made from). */
  function begin(cb, chars, prompt, enc, ctx) {
    if (!cb) return;
    const want = readPrompt(prompt), keep = (ctx && ctx.keep) || {}, cant = (ctx && ctx.cantrip) || (() => '');
    cb.rows = {};
    for (const c of chars || []) cb.rows[c.name] = want[c.name] || keep[c.name] || defaultRow(c, cant(c));
    (cb.pack || []).forEach((m, i) => { if (enc && enc[i] && enc[i].raw && !m.kit) m.raw = enc[i].raw; kitOf(m); delete m.raw; cb.rows[m.name] = m.kit.row; });
    // a back row of foes needs a front: if every foe is a shooter, the nearest stands in front
    const fp = (cb.pack || []).filter(m => cb.rows[m.name] === 'front');
    if (!fp.length && (cb.pack || []).length > 1) cb.rows[cb.pack[0].name] = 'front';
    cb.said = {};
    plan(cb, chars);
  }

  /* Start of a round (the heroes' rolls are in). Applies row moves the player asked for, from the Rows sheet (the
     BATTLE ROWS line) or in words ("Vex moves to the back row", "I protect Vex"). Moving back past a foe in melee
     gives it a parting swing. ctx: { said, actions, dice, tools, sg, heroAC, lines, changes } */
  async function round(cb, chars, prompt, ctx) {
    if (!cb || !cb.rows) return;
    cb.said = {};
    const lines = ctx.lines, want = readPrompt(prompt), said = String(ctx.said || '').toLowerCase();
    const actor = (((ctx.actions || [])[0] || {}).who) || ((chars.find(c => c.human && c.hp > 0) || chars.find(c => c.hp > 0) || {}).name);
    if (actor && /\brows?\b|\b(?:front|back) ?line\b/.test(said)) {
      if (/\bswap\b|\bswitch\b/.test(said)) want[actor] = rowOf(cb, actor) === 'back' ? 'front' : 'back';
      else if (/\bback\b/.test(said)) want[actor] = 'back';
      else if (/\bfront\b/.test(said)) want[actor] = 'front';
    }
    const protect = /\bprotect\b|\bguard\b|\bshield (?:an ally|them|her|him)\b|\bcover (?:me|them|her|him)\b/.test(said);
    if (protect && actor) want[actor] = 'front';
    for (const c of chars) {
      const w = want[c.name];
      if (!w || w === rowOf(cb, c.name) || c.hp <= 0) { if (w && c.hp <= 0) cb.rows[c.name] = w; continue; }
      cb.rows[c.name] = w;
      if (w === 'front') { lines.push(c.name + ' steps up to the front row.'); continue; }
      const pack = cb.pack || [];
      const sw = up(pack).find(m => cb.rows[m.name] === 'front' && /melee|reach|dive/.test(styleOf(m)) && !((cb.stunned || {})[m.name]));
      if (!sw || !ctx.dice) { lines.push(c.name + ' pulls back to the back row.'); continue; }
      const atk = await ctx.dice(ctx.tools, '1d20' + ctx.sg(+sw.atk || 3), sw.name + ' parting swing');
      const ac = ctx.heroAC ? ctx.heroAC(c) : (+c.ac || 10);
      if (atk.total >= ac) {
        const d = await ctx.dice(ctx.tools, sw.dmg || '1d6+1', sw.name + ' damage');
        const hit = Math.max(1, d.total); c.hp -= hit;
        ctx.changes.push({ who: c.name, hp: -hit, addCondition: c.hp <= 0 ? 'unconscious' : '' });
        lines.push(c.name + ' pulls back to the back row, and ' + sw.name + ' gets a parting swing in for ' + hit + (c.hp <= 0 ? '. ' + c.name + ' goes down.' : '.'));
      } else lines.push(c.name + ' pulls back to the back row, slipping ' + sw.name + "'s parting swing (" + atk.total + ' vs AC ' + ac + ').');
    }
    if (protect && actor && chars.some(c => c.name === actor && c.hp > 0)) {
      cb.guard = actor;
      lines.push(actor + ' plants themselves in front of the others: foes in melee go for ' + actor + ' this round.');
    }
  }

  /* The target of one hero attack. Returns the foe, or null to keep the Table DM's own pick. */
  function heroTarget(cb, c, pack, actText, cantrip, lines) {
    if (!cb || !cb.rows || !c) return null;
    const living = up(pack);
    if (!living.length) return null;
    const ranged = heroRanged(c, cantrip);
    const pool = ranged ? living : frontOf(cb, living);
    const txt = String(actText || '').toLowerCase();
    const named = living.filter(m => txt.includes(String(m.name).toLowerCase())).sort((a, b) => b.name.length - a.name.length)[0];
    if (named && pool.includes(named)) return named;
    const tgt = pool.slice().sort((a, b) => a.hp - b.hp)[0];
    const k = c.name + '>' + (named && named.name);
    if (named && !cb.said[k]) { cb.said[k] = 1; lines.push(c.name + " can't reach " + named.name + ' past the front line, so strikes ' + tgt.name + ' instead.'); }
    return tgt;
  }
  /* After the rolls are read: a melee hero in the back row holds back while someone stands in the front row (their rolls
     are dropped); with nobody standing in front, they step up and fight. Returns how many held back. */
  function holdBack(cb, chars, attackRolls, cantrip, lines) {
    if (!cb || !cb.rows) return 0;
    const front = (chars || []).some(c => c.hp > 0 && rowOf(cb, c.name) === 'front');
    let n = 0;
    for (const c of chars || []) {
      if (c.hp <= 0 || rowOf(cb, c.name) !== 'back' || heroRanged(c, cantrip ? cantrip(c) : '') || !attackRolls.some(r => r.who === c.name)) continue;
      if (!front) { cb.rows[c.name] = 'front'; lines.push(c.name + ' steps up to the front row to fight.'); continue; }
      for (let i = attackRolls.length - 1; i >= 0; i--) if (attackRolls[i].who === c.name) attackRolls.splice(i, 1);
      n++; lines.push(c.name + ' holds back in the back row.');
    }
    return n;
  }
  /* The attack prompts for the next round: a melee hero holding back in the back row isn't asked to roll (in place). */
  function asks(cb, requests, chars, cantrip, lines) {
    if (!cb || !cb.rows || !Array.isArray(requests)) return requests;
    if (!(chars || []).some(c => c.hp > 0 && rowOf(cb, c.name) === 'front')) return requests;
    const held = (chars || []).filter(c => c.hp > 0 && rowOf(cb, c.name) === 'back' && !heroRanged(c, cantrip ? cantrip(c) : '')).map(c => c.name);
    if (!held.length) return requests;
    for (let i = requests.length - 1; i >= 0; i--) if (requests[i] && requests[i].roll === 'attack' && held.includes(requests[i].who)) requests.splice(i, 1);
    cb.held = cb.held || {};
    const fresh = held.filter(n => !cb.held[n]);
    fresh.forEach(n => { cb.held[n] = 1; });
    if (fresh.length && lines) lines.push(nameList(fresh) + (fresh.length > 1 ? ' hold' : ' holds') + ' back in the back row and won\'t swing until moved up.');
    return requests;
  }
  // Foes a hero's technique can reach (app/fusion.js): spells and ranged heroes reach anyone.
  function heroReach(cb, c, foes, spell, cantrip) {
    if (!cb || !cb.rows) return up(foes);
    if (spell || heroRanged(c, cantrip)) return up(foes);
    return rowOf(cb, c.name) === 'back' ? [] : frontOf(cb, foes);
  }

  /* The target of one foe swing: its declared plan when that still works, otherwise the best it can reach. */
  function foeTarget(cb, m, seen, lines) {
    if (!cb || !cb.rows) return null;
    const pool = foeReach(cb, m, seen), s = styleOf(m);
    if (!pool.length) return null;
    const it = (cb.intent || {})[m.name];
    const want = it && up(seen).find(h => h.name === it.t);
    if (cb.guard && s !== 'ranged' && s !== 'spell') {
      const g = pool.find(h => h.name === cb.guard);
      if (g) {
        if (want && want !== g && !cb.said[m.name]) { cb.said[m.name] = 1; lines.push(m.name + ' turns from ' + want.name + ' to ' + g.name + '.'); }
        return g;
      }
    }
    if (want && pool.includes(want)) return want;
    const alt = choose(cb, m, seen);
    if (want && alt && alt !== want && !cb.said[m.name]) { cb.said[m.name] = 1; lines.push(m.name + " can't reach " + want.name + (rowOf(cb, want.name) === 'back' ? ' in the back row' : '') + ' and goes for ' + alt.name + '.'); }
    return alt;
  }
  // true when this swing is a melee blow (for Armor of Agathys and the like)
  const meleeBlow = m => !/ranged|spell/.test(styleOf(m));

  /* End of a round: each foe still up picks its next move. */
  function plan(cb, chars) {
    if (!cb || !cb.rows) return;
    cb.intent = {};
    const seen = up(chars).filter(c => !(cb.hidden || {})[c.name]);
    const vis = seen.length ? seen : up(chars);
    for (const m of up(cb.pack)) {
      const t = choose(cb, m, vis);
      if (t) cb.intent[m.name] = { k: styleOf(m), t: t.name, d: avgDmg(m) };
    }
    cb.guard = null;
  }

  /* Battle map spots from rows (16 x 10 grid): heroes front x5, back x2; foes front x7, back x10. */
  function layout(cb, chars, pack, pos) {
    const out = pos || {};
    if (!cb || !cb.rows) return out;
    const place = (list, xf, xb) => {
      const f = list.filter(u => rowOf(cb, u.name) === 'front'), b = list.filter(u => rowOf(cb, u.name) === 'back');
      f.forEach((u, i) => { out[u.name] = [xf, Math.min(9, 1 + i * 2)]; });
      b.forEach((u, i) => { out[u.name] = [xb, Math.min(9, 2 + i * 2)]; });
    };
    place(chars || [], 5, 2); place(pack || [], 7, 10);
    return out;
  }

  function intentText(m, it) { return it ? m + ' ' + VERB[it.k] + ' ' + it.t + ' next (about ' + it.d + ')' : ''; }
  /* What the page keeps: rows for everyone and each living foe's plan. */
  function out(cb) {
    if (!cb || !cb.rows) return {};
    const intents = {};
    for (const m of up(cb.pack)) { const it = (cb.intent || {})[m.name]; if (it) intents[m.name] = { k: it.k, t: it.t, d: it.d }; }
    return { rows: Object.assign({}, cb.rows), intents };
  }

  /* ---------- World, Pantheon and DM-mode clashes (tabledm.js clash) ---------- */
  function clashRows(chars, pack, cantrip) {
    const cb = { rows: {} };
    for (const c of chars || []) cb.rows[c.name] = c.row === 'back' || c.row === 'front' ? c.row : defaultRow(c, cantrip ? cantrip(c) : '');
    for (const m of pack || []) cb.rows[m.name] = kitOf(m).row;
    if (!(pack || []).some(m => cb.rows[m.name] === 'front') && (pack || []).length) cb.rows[pack[0].name] = 'front';
    return cb;
  }
  function clashFoe(cb, c, pack, cantrip) {
    const pool = heroRanged(c, cantrip) ? up(pack) : frontOf(cb, pack);
    return pool.slice().sort((a, b) => a.hp - b.hp)[0] || null;
  }
  function clashHero(cb, m, chars) { return choose(cb, m, chars); }

  /* ---------- the page ---------- */
  const H = () => W.gocHost || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  // The line the page adds to every DM prompt once the player has set rows (or the DM reported them).
  function promptLine(g) {
    const r = (g && g.rows) || {}, L = ((g && g.chars) || []).filter(c => r[c.name] === 'front' || r[c.name] === 'back').map(c => c.name + ' ' + r[c.name]);
    return L.length ? 'BATTLE ROWS (front or back, melee reaches only the front row while it stands): ' + L.join('; ') + '\n' : '';
  }
  // The AI DM can send "intents" as {name: "attacks Mira"}: read a kind from the words.
  function fromWords(s, heroes) {
    const t = String(s || ''), low = t.toLowerCase();
    const k = /\b(shoot|fires?|aims?|arrow|bolt|throws?|hurls?)\b/.test(low) ? 'ranged' : /\b(cast|spell|curse|hex|chant)/.test(low) ? 'spell' : /\b(swoop|dives?|flies)\b/.test(low) ? 'dive' : 'melee';
    const who = (heroes || []).map(c => c.name).filter(n => t.includes(n)).sort((a, b) => b.length - a.length)[0] || '';
    return { k, t: who, s: t.slice(0, 80) };
  }
  // Keep what the DM said about rows and plans on the game (index.html saves the patch with the rest).
  function take(g, o) {
    if (!g || !o) return {};
    const names = new Set((g.chars || []).map(c => c.name)), patch = {};
    if (o.rows && typeof o.rows === 'object') {
      const r = Object.assign({}, g.rows || {});
      for (const [k, v] of Object.entries(o.rows)) if (names.has(k) && (v === 'front' || v === 'back')) r[k] = v;
      patch.rows = r;
      const fr = {};
      for (const [k, v] of Object.entries(o.rows)) if (!names.has(k) && (v === 'front' || v === 'back')) fr[k] = v;
      patch.foeRows = fr;
    }
    if (o.intents && typeof o.intents === 'object') {
      const it = {};
      for (const [k, v] of Object.entries(o.intents).slice(0, 12)) {
        if (typeof v === 'string') it[String(k).slice(0, 40)] = fromWords(v, g.chars);
        else if (v && typeof v === 'object') it[String(k).slice(0, 40)] = { k: ICON[v.k] ? v.k : 'melee', t: String(v.t || '').slice(0, 40), d: +v.d || 0 };
      }
      patch.intents = it;
    }
    if (o.endCombat) { patch.intents = {}; patch.foeRows = {}; }
    Object.assign(g, patch);
    return patch;
  }
  const short = n => String(n || '').split(/\s+/)[0].slice(0, 9);
  // The little plan badge over a foe in the battle scene.
  function badge(it) {
    if (!it) return '';
    return `<i class="gint k-${esc(it.k)}" title="${esc(it.s || ((VERB[it.k] || 'attacks') + ' ' + it.t + (it.d ? ', about ' + it.d + ' damage' : '')))}">${ICON[it.k] || ICON.melee}${it.t ? `<b>${esc(short(it.t))}</b>` : ''}</i>`;
  }
  // One line per foe for the Rows sheet and the battle map.
  function planList(g) {
    const it = (g && g.intents) || {}, L = Object.entries(it);
    if (!L.length) return '';
    return L.map(([m, v]) => `<div class="rwpl">${ICON[v.k] || ICON.melee} <b>${esc(m)}</b> ${esc(v.s || ((VERB[v.k] || 'attacks') + ' ' + (v.t || 'someone')))}${v.d && !v.s ? ` <span class="muted">(about ${v.d})</span>` : ''}</div>`).join('');
  }

  /* The Rows sheet: Front or Back for each hero, the rule in two lines, and what the foes plan. */
  function sheetHTML() {
    const g = H().G && H().G();
    if (!g) return '<p class="muted">Start or load a game to set rows.</p>';
    const fight = (g.init || []).length > 0, r = g.rows || {};
    const row = c => {
      const cur = r[c.name] === 'back' || r[c.name] === 'front' ? r[c.name] : defaultRow(c, '');
      return `<div class="rwh"><span class="rwn">${esc(c.name)} <span class="muted">${esc(c.cls || '')}${c.hp <= 0 ? ' · down' : ''}</span></span><span class="rwseg" role="group" aria-label="${esc(c.name)} row"><button class="chip${cur === 'front' ? ' pri' : ''}" data-rows="set" data-n="${esc(c.name)}" data-v="front" aria-pressed="${cur === 'front'}">🛡️ Front</button><button class="chip${cur === 'back' ? ' pri' : ''}" data-rows="set" data-n="${esc(c.name)}" data-v="back" aria-pressed="${cur === 'back'}">🏹 Back</button></span></div>`;
    };
    const pl = planList(g);
    return `<h3 style="margin:0 0 6px">⇅ Battle rows</h3>
      <p class="muted rwsm">Foes in melee can only reach your front row while someone there is standing. Shooters, casters, fast flyers and long reaches get the back too. A melee hero in the back row holds back (no attack) until the front row falls or you move them up.${fight ? ' <b>Moving back mid-fight gives a foe in melee a parting swing.</b>' : ''}</p>
      ${(g.chars || []).map(row).join('')}
      ${pl ? `<h4 class="rwh4">What the foes will do next</h4>${pl}` : ''}
      <p class="muted rwsm" style="margin-top:8px">${fight ? 'Changes happen at the start of the next round.' : 'Your rows carry into the next fight.'}</p>`;
  }
  function sheetEl() { let p = document.getElementById('rwPop'); if (!p) { p = document.createElement('div'); p.id = 'rwPop'; document.body.appendChild(p); } return p; }
  function draw() { const p = sheetEl(); p.innerHTML = `<div class="qolback" data-rows="close"></div><div class="invsheet qolsheet rwSheet" role="dialog" aria-label="Battle rows"><button class="chip qolx" data-rows="close" aria-label="Close">✕</button>${sheetHTML()}</div>`; }
  function open() { css(); draw(); }
  function close() { const p = HASDOC && document.getElementById('rwPop'); if (p) p.innerHTML = ''; }
  async function setRow(n, v) {
    const h = H(), g = h.G && h.G(); if (!g) return;
    const r = Object.assign({}, g.rows || {});
    for (const c of g.chars || []) if (!(r[c.name] === 'front' || r[c.name] === 'back')) r[c.name] = defaultRow(c, '');
    r[n] = v;
    try { if (h.saveGame) await h.saveGame({ rows: r }); else g.rows = r; } catch (e) { g.rows = r; }
    try { const el = document.getElementById('cmap'); if (el && h.render) h.render(); } catch (e) {}
  }
  if (HASDOC) document.addEventListener('click', async ev => {
    const b = ev.target.closest && ev.target.closest('[data-rows]'); if (!b) return;
    const a = b.dataset.rows;
    if (a === 'close') return close();
    if (a === 'open') return open();
    if (a === 'set') { await setRow(b.dataset.n, b.dataset.v); draw(); }
  });

  /* Autoplay (app/auto.js): before it acts in a fight, pull a badly hurt front-liner back when a foe plans to hit them
     and someone else can hold the front; send a healthy melee hero up when the front is empty. Returns a note or ''. */
  async function autoTurn(g) {
    if (!g || !(g.init || []).length) return '';
    const live = (g.chars || []).filter(c => c.hp > 0); if (live.length < 2) return '';
    const r = Object.assign({}, g.rows || {}), it = g.intents || {}, rowO = c => r[c.name] === 'back' ? 'back' : r[c.name] === 'front' ? 'front' : defaultRow(c, '');
    const hit = n => Object.values(it).filter(v => v.t === n).reduce((s, v) => s + (+v.d || 4), 0);
    let note = '';
    for (const c of live) {
      const max = c.maxhp || c.max || c.hp;
      if (rowO(c) === 'front' && c.hp <= Math.max(hit(c.name), max * 0.25) && hit(c.name) > 0 && live.some(o => o !== c && rowO(o) === 'front' && o.hp > (o.maxhp || o.max || o.hp) * 0.5)) {
        r[c.name] = 'back'; note = c.name + ' pulls back to the back row.'; break;
      }
    }
    if (!note && !live.some(c => rowO(c) === 'front')) {
      const tank = live.filter(c => !heroRanged(c, '')).sort((a, b) => b.hp - a.hp)[0];
      if (tank) { r[tank.name] = 'front'; note = tank.name + ' steps up to hold the front.'; }
    }
    if (note) { try { await H().saveGame({ rows: r }); } catch (e) { g.rows = r; } }
    return note;
  }

  function css() {
    if (!HASDOC || document.getElementById('rwcss')) return;
    const s = document.createElement('style'); s.id = 'rwcss';
    s.textContent = `.rwsm{font-size:12.5px;margin:2px 0 8px}.rwh{display:flex;align-items:center;gap:8px;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line,#2c3a40)}.rwn{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rwseg{display:flex;gap:4px;flex:none}.rwseg .chip{min-height:36px}.rwh4{margin:12px 0 4px}.rwpl{font-size:13px;padding:2px 0}
.gint{position:absolute;left:50%;top:-4px;transform:translate(-50%,-100%);display:flex;align-items:center;gap:2px;font:700 10px/1 ui-monospace,Menlo,Consolas,monospace;font-style:normal;color:#fff;background:#0009;border:1px solid #f87171;border-radius:8px;padding:2px 4px;white-space:nowrap;max-width:calc(var(--uw,48px) + 24px);overflow:hidden;z-index:2;pointer-events:auto;animation:gintin .5s ease-out}
.gint b{font-weight:700;overflow:hidden;text-overflow:ellipsis}.gint.k-ranged{border-color:#fb923c}.gint.k-spell{border-color:#c084fc}.gint.k-dive{border-color:#38bdf8}.gint.k-reach{border-color:#facc15}
.gu.down .gint{display:none}@keyframes gintin{0%{opacity:0;transform:translate(-50%,-60%)}100%{opacity:1;transform:translate(-50%,-100%)}}
.gscs .gu.rwback{transform:translateY(-14px) scale(.9);transform-origin:50% 100%}.gscs .gu{transition:transform .6s ease,opacity .4s,filter .4s}.gscs .gu.rwmove .gsp{animation:rwglow 1.5s ease-out}
@keyframes rwglow{0%{filter:drop-shadow(0 0 0 #facc15)}30%{filter:drop-shadow(0 0 6px #facc15)}100%{filter:none}}
.gscs .rwgap{flex:0 0 10px}
.gscs .gu.tgt .gnm{color:#fca5a5}
@media (prefers-reduced-motion:reduce){.gint,.gscs .gu.rwmove .gsp{animation:none!important}.gscs .gu{transition:none}}`;
    document.head.appendChild(s);
  }
  if (HASDOC) css();

  W.gocRows = { ICON, VERB, heroRanged, defaultRow, kitOf, readPrompt, begin, round, heroTarget, holdBack, asks, heroReach, foeTarget, meleeBlow, plan, layout, out, intentText, avgDmg, rowOf, frontOf,
    clashRows, clashFoe, clashHero, promptLine, take, badge, planList, open, close, autoTurn, css };
})();
