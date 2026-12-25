/* A town move for each class (Claude Duet, 2026-12-22). Jonathan asked to keep building the list in "What God of the
   Cataclysm needs next"; this is "A town move for each class" under Story and world: steal, duel, inquire or help a
   townsperson, built on the alignment work.
   What lives here (window.gocTownMove):
   - In town, outside a fight and not in the Dive, the 🏘️ Town moves chip in Quick tools opens a sheet with one move per
     standing hero, picked by class:
       Pickpocket (rogues and scavengers): Sleight of Hand DC 13. Win 2d6 x 5 gp. Caught: the town watch's clock fills a
       step (app/clocks.js) and it counts as stealing for alignment. Win or lose, it leans the hero toward evil and chaos.
       Duel a local champion (fighters, barbarians, paladins, monks, Gorgers): Athletics DC 13. Win 3d6 gp and some calm
       (-5 stress). Lose 1d4 hit points (never below 1).
       Ask around (wizards, clerics, bards, sorcerers, warlocks, artificers): Investigation DC 12. The rumors give the
       whole party +1 on their next check.
       Help a townsperson (everyone else: rangers, druids and the rest): Persuasion DC 12. They thank you with a small
       tip and -10 stress, and it counts as helping for alignment.
   - Each hero gets one move per town visit (c.tmAt = town and day). Rolls go through the page's own doRoll, so the dice,
     odds, success at a cost and Push all work as for any check.
   The hooks: the script tag in app/index.html and heroDeed added to window.gocHost there. Nothing in app/tabledm.js. */
(function () {
  'use strict';
  const W = window;
  const H = () => W.gocHost || {};
  const G = () => { try { return H().G(); } catch (e) { return null; } };
  const S = () => H().S || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const rnd = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return 1 + a[0] % n; };
  const isDown = c => { try { return H().isDownC ? H().isDownC(c) : (+c.hp || 0) <= 0; } catch (e) { return (+c.hp || 0) <= 0; } };
  function active(g) { return !!(g && g.type !== 'god' && Array.isArray(g.chars) && g.chars.length); }
  const townName = g => (g.town && g.town.name) || (g.startArea && g.startArea.name) || '';
  const inTown = g => { const t = townName(g); return !!t && g.scene === t; };
  const isDive = g => { try { return H().gmode && H().gmode(g) === 'DIVE'; } catch (e) { return false; } };
  const fight = g => (g.init || []).length > 0;
  const stamp = g => townName(g) + '|' + ((g.wt && g.wt.day) || g.ckDay || 1);
  const can = g => active(g) && inTown(g) && !fight(g) && !isDive(g);
  const mine = c => !c.ctrl || c.ctrl === 'ai' || c.ctrl === S().uid;

  const MOVES = {
    steal: { icon: '🫳', name: 'Pickpocket', roll: 'Sleight of Hand check', dc: 13, say: 'Lift a fat purse. Caught, the watch takes note. Leans toward evil.' },
    duel: { icon: '⚔️', name: 'Duel a local champion', roll: 'Athletics check', dc: 13, say: 'A friendly bout for a prize. Lose and it hurts.' },
    ask: { icon: '🗣️', name: 'Ask around', roll: 'Investigation check', dc: 12, say: 'Rumors give the whole party +1 on their next check.' },
    help: { icon: '🤲', name: 'Help a townsperson', roll: 'Persuasion check', dc: 12, say: 'A small tip and some peace of mind. Leans toward good.' }
  };
  function moveOf(c) {
    const k = String(c.cls || '') + ' ' + String(c.sub || '');
    if (/rogue|thief|scav|shadow|assassin|ninja|swindler|runner/i.test(k)) return 'steal';
    if (/fight|barbar|paladin|warrior|knight|gorger|blade|monk|brawl|berserk|soldier/i.test(k)) return 'duel';
    if (/wizard|cleric|bard|sorcer|warlock|artific|scholar|tinker|engineer|priest|mage|witch/i.test(k)) return 'ask';
    return 'help';
  }

  function coins(c, cp) { try { const h = H(); c.inv = h.purseSet(c.inv, h.purseCp(c.inv) + cp); return h.cpTxt(cp); } catch (e) { return ''; } }
  function lastRoll(p) {
    const L = S().log || [];
    for (let i = L.length - 1; i >= 0 && i > L.length - 12; i--) { const e = L[i]; if (e && e.k === 'roll' && e.who === p.who && String(e.text).startsWith(p.roll)) return String(e.text); }
    return '';
  }
  async function deed(c, kind) { try { const m = H().heroDeed ? H().heroDeed(c, kind) : ''; if (m) await H().post('sys', '⚖️ Alignment', m); } catch (e) {} }

  async function go(name) {
    const g = G(); if (!can(g)) return false;
    const c = (g.chars || []).find(h => h.name === name); if (!c || isDown(c) || !mine(c) || c.tmAt === stamp(g)) return false;
    const k = moveOf(c), M = MOVES[k];
    c.tmAt = stamp(g);
    const p = { id: 'tm' + Date.now(), who: c.name, roll: M.roll, dc: M.dc, reason: M.name };
    try { await H().doRoll(p, null, true); } catch (e) { return false; }
    const t = lastRoll(p), ok = /success/.test(t) || / at a cost/.test(t), great = /critical success|brilliantly/.test(t);
    const lines = [];
    if (k === 'steal') {
      if (ok) { const got = coins(c, (rnd(6) + rnd(6)) * 5 * 100 * (great ? 2 : 1)); lines.push(`${c.name} lifts a purse in the crowd: ${got}.`); }
      else { lines.push(`${c.name} is caught with a hand in someone's pocket and slips away under shouts.`); try { W.gocClocks && W.gocClocks.saw({ deed: { who: c.name, kind: 'steal' } }); } catch (e) {} }
    } else if (k === 'duel') {
      if (ok) { const got = coins(c, (rnd(6) + rnd(6) + rnd(6)) * 100 * (great ? 2 : 1)); try { W.gocStress && W.gocStress.add(c, -5, ''); } catch (e) {} lines.push(`${c.name} wins the bout to cheers and takes the prize: ${got}.`); }
      else { const n = rnd(4); c.hp = Math.max(1, (+c.hp || 1) - n); lines.push(`${c.name} loses the bout and limps off, ${n} hit points the worse for it.`); }
    } else if (k === 'ask') {
      if (ok) { for (const h of g.chars) if (!isDown(h)) h.ckEdge = Math.max(+h.ckEdge || 0, great ? 2 : 1); lines.push(`${c.name} buys a few drinks and listens. What they hear gives the whole party +${great ? 2 : 1} on their next check.`); }
      else lines.push(`${c.name} asks around, but nobody says anything useful today.`);
    } else {
      if (ok) { const got = coins(c, rnd(6) * 2 * 100); try { W.gocStress && W.gocStress.add(c, -10, ''); } catch (e) {} lines.push(`${c.name} helps a townsperson with their trouble. They press ${got} on them in thanks, and it feels good.`); }
      else lines.push(`${c.name} tries to help a townsperson, but it doesn't work out. They thank them for trying.`);
    }
    try { await H().saveGame({ chars: g.chars, clocks: g.clocks }); } catch (e) {}
    try { await H().post('sys', '🏘️ Town', lines.join(' ')); } catch (e) {}
    if (k === 'steal') await deed(c, 'steal');
    if (k === 'help' && ok) await deed(c, 'help');
    chip();
    return true;
  }

  /* ---------- the chip and sheet ---------- */
  function left(g) { return (g.chars || []).filter(c => !isDown(c) && mine(c) && c.tmAt !== stamp(g)); }
  function chip() {
    const g = G(), bar = document.querySelector('.optchips ~ [role="toolbar"], [aria-label="Quick tools"]');
    const old = document.getElementById('tmChip');
    if (!bar || !can(g) || !left(g).length) { if (old) old.remove(); return; }
    if (old && old.parentNode === bar) return;
    if (old) old.remove();
    const b = document.createElement('button'); b.id = 'tmChip'; b.className = 'chip'; b.type = 'button'; b.textContent = '🏘️ Town moves'; b.setAttribute('data-tm', 'open');
    bar.appendChild(b);
  }
  function sheet() {
    const g = G(); if (!can(g)) return;
    const L = (g.chars || []).filter(c => !isDown(c) && mine(c));
    const row = c => { const M = MOVES[moveOf(c)], done = c.tmAt === stamp(g); let odds = ''; try { if (W.gocOdds) odds = W.gocOdds.badge({ roll: M.roll, dc: M.dc }, c); } catch (e) {}
      return `<div class="tmRow"><div><b>${esc(c.name)}</b> <span class="muted">${esc(c.cls || '')}</span><br>${M.icon} ${esc(M.name)} <span class="muted">· ${esc(M.roll.replace(' check', ''))} DC ${M.dc}</span><br><span class="muted">${esc(M.say)}</span></div>${done ? '<span class="muted">Done today</span>' : `<div class="tmGo">${odds}<button class="chip pri" data-tm="go" data-n="${esc(c.name)}">Go</button></div>`}</div>`; };
    const el = document.createElement('div'); el.id = 'tmPop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Town moves');
    el.innerHTML = `<div class="tmBox"><b>🏘️ Town moves in ${esc(townName(g))}</b><p>Each hero has a move that fits their class, once per visit each day.</p>${L.map(row).join('')}<div class="tmBtns"><button data-tm="close">Close</button></div></div>`;
    document.body.appendChild(el);
  }
  document.addEventListener('click', async ev => {
    const b = ev.target.closest && ev.target.closest('[data-tm]'); if (!b) return;
    const k = b.getAttribute('data-tm'), pop = document.getElementById('tmPop');
    if (k === 'open') { if (!pop) sheet(); return; }
    if (k === 'close') { if (pop) pop.remove(); return; }
    if (k === 'go') { if (pop) pop.remove(); await go(b.getAttribute('data-n')); }
  });
  let tmr = 0;
  const mo = new MutationObserver(() => { if (tmr) return; tmr = setTimeout(() => { tmr = 0; try { chip(); } catch (e) {} }, 300); });
  (function start() { if (document.body) mo.observe(document.body, { childList: true, subtree: true }); else setTimeout(start, 100); })();

  const css = document.createElement('style');
  css.textContent = `#tmPop{position:fixed;inset:0;z-index:9000;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.35)}
#tmPop .tmBox{width:min(460px,94vw);max-height:84vh;overflow:auto;margin:0 0 8vh;padding:14px 16px;border-radius:14px;background:var(--panel,#fff);color:var(--ink,#111);border:1px solid var(--line,#999);box-shadow:0 8px 30px rgba(0,0,0,.3)}
#tmPop p{font-size:13.5px;margin:6px 0 10px}.tmRow{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-top:1px solid var(--line,#ddd);font-size:13.5px}
.tmGo{display:flex;flex-direction:column;align-items:flex-end;gap:4px}.tmGo .chip{min-height:40px;min-width:64px}.tmBtns{display:flex;gap:8px;margin-top:10px}.tmBtns button{min-height:40px;padding:6px 14px}`;
  (document.head || document.documentElement).appendChild(css);

  W.gocTownMove = { go, moveOf, MOVES };
})();
