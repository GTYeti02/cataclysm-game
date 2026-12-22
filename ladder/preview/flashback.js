/* Flashbacks (Claude Duet, 2026-12-22). Jonathan asked to keep building the list in "What God of the Cataclysm needs next";
   this is "Flashbacks for heists" under Story and world: spend something now to have prepared earlier.
   What lives here (window.gocFlashback):
   - The ⏪ Flashback chip in Quick tools opens a sheet: pick a hero and what they did earlier. Once per scene, never in a
     fight. It costs that hero stress (app/stress.js), more for bigger plans, so it pays off but isn't free.
   - Four kinds: "We scouted this place" (the whole party +2 on their next check), "I brought the right thing" (that hero
     +3 on their next check), "We planned the way out" (the adventure's danger clock -1), and "I know someone here" (that
     hero +2 on their next check that talks to people). Bonuses use the banked edge c.ckEdge that app/checks.js spends on the
     next check (the talk bonus waits in c.fbTalk until a talking check).
   - The hero may add a line of what they did; it goes in the story as "⏪ Flashback". The AI DM gets a FLASHBACK line after
     SCENE on its next turn so it can weave it in; the Table DM shows the story line and the bonus does the rest.
   The only hooks: the script tag in app/index.html and one line in app/checks.js (edge) for the talk bonus. */
(function () {
  'use strict';
  const W = window;
  const H = () => W.gocHost || {};
  const G = () => { try { return H().G(); } catch (e) { return null; } };
  const S = () => H().S || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const isDown = c => { try { return H().isDownC ? H().isDownC(c) : (+c.hp || 0) <= 0; } catch (e) { return (+c.hp || 0) <= 0; } };
  function active(g) { return !!(g && g.type !== 'god' && Array.isArray(g.chars) && g.chars.length); }
  const heroes = g => (g.chars || []).filter(c => c && c.name && !isDown(c));
  const fight = g => (g.init || []).length > 0;
  const sceneOf = g => String(g.scene || '');
  const used = g => g.fbScene === sceneOf(g);
  const danger = () => { try { return (W.gocClocks ? W.gocClocks.list() : []).find(k => k.kind === 'danger' && k.fill > 0 && k.fill < k.size) || null; } catch (e) { return null; } };
  const TALK = /persuasion|deception|intimidation|insight|performance/i;

  const KINDS = {
    scout: { icon: '🔭', name: 'We scouted this place', cost: 8, say: 'Everyone gets +2 on their next check.', done: h => `${h} remembers the scouting trip: everyone knows the layout. The whole party gets +2 on their next check.` },
    tool: { icon: '🧰', name: 'I brought the right thing', cost: 5, say: 'This hero gets +3 on their next check.', done: h => `${h} packed exactly what this calls for. +3 on their next check.` },
    route: { icon: '🗺️', name: 'We planned the way out', cost: 10, say: 'The danger clock goes back one step.', done: h => `${h} worked out the routes before you came. The danger clock goes back a step.` },
    contact: { icon: '🤝', name: 'I know someone here', cost: 5, say: 'This hero gets +2 on their next check talking to people.', done: h => `${h} has a friend here from long ago. +2 on their next Persuasion, Deception, Intimidation, Insight or Performance check.` }
  };

  // the talk bonus for app/checks.js (spent when used)
  function mod(c, p) {
    if (!c || !+c.fbTalk) return 0;
    if (!TALK.test(String((p && p.roll) || ''))) return 0;
    const n = +c.fbTalk; c.fbTalk = 0; return n;
  }

  let pending = '';
  async function use(kind, name, what) {
    const g = G(), k = KINDS[kind]; if (!active(g) || !k || fight(g) || used(g)) return false;
    const c = heroes(g).find(h => h.name === name); if (!c) return false;
    if (kind === 'route' && !danger()) return false;
    if (kind === 'scout') for (const h of heroes(g)) h.ckEdge = Math.max(+h.ckEdge || 0, 2);
    if (kind === 'tool') c.ckEdge = Math.max(+c.ckEdge || 0, 3);
    if (kind === 'contact') c.fbTalk = 2;
    let clockLine = '';
    if (kind === 'route') { const d = danger(); try { clockLine = W.gocClocks.tick(d.id, -1, ''); } catch (e) {} }
    let stress = [];
    try { if (W.gocStress) stress = W.gocStress.add(c, k.cost, 'a flashback'); } catch (e) {}
    g.fbScene = sceneOf(g);
    const note = String(what || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    pending = `${c.name} — ${k.name}${note ? ': ' + note : ''}`;
    try { await H().saveGame({ chars: g.chars, fbScene: g.fbScene, clocks: g.clocks }); } catch (e) {}
    const msg = `${k.icon} ${k.done(c.name)}${note ? ` (${note})` : ''} It costs ${c.name} ${k.cost} stress.${stress.length ? ' ' + stress.join(' ') : ''}${clockLine ? ' ' + clockLine : ''}`;
    try { await H().post('sys', '⏪ Flashback', msg); } catch (e) {}
    chip();
    return true;
  }

  /* ---------- the prompt line ---------- */
  function wrap(fn) {
    if (typeof fn !== 'function' || fn.flashback) return fn;
    const w = async function () {
      try {
        const m = arguments[0] && arguments[0][0];
        if (pending && m && typeof m.content === 'string' && m.content.includes('STORY SO FAR:') && active(G())) {
          const ln = `FLASHBACK (just happened; show it in a line or two as something the hero did earlier, then carry on): ${pending}\n`;
          pending = '';
          const t = m.content.replace(/\nSCENE: [^\n]*\n/, x => x + ln);
          if (t !== m.content) { const a = Array.from(arguments); a[0] = [Object.assign({}, m, { content: t })].concat(a[0].slice(1)); return await fn.apply(this, a); }
        }
      } catch (e) {}
      return fn.apply(this, arguments);
    };
    w.flashback = true; return w;
  }
  function hook() {
    const s = S(); if (!s || s.__flashback) return !!(s && s.__flashback);
    if (typeof s.sample !== 'function') return false;
    const d = Object.getOwnPropertyDescriptor(s, 'sample');
    try {
      if (d && d.get) { let last = null, wrapped = null; Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { const f = d.get.call(s); if (f !== last) { last = f; wrapped = wrap(f); } return wrapped; }, set(v) { if (d.set) d.set.call(s, v); } }); }
      else { let fn = wrap(s.sample); Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { return fn; }, set(v) { fn = wrap(v); } }); }
    } catch (e) { return false; }
    s.__flashback = true; return true;
  }
  (function tryHook(n) { if (hook() || n > 200) return; setTimeout(() => tryHook(n + 1), 100); })(0);

  /* ---------- the chip and sheet ---------- */
  function chip() {
    const g = G(), bar = document.querySelector('.optchips ~ [role="toolbar"], [aria-label="Quick tools"]');
    const old = document.getElementById('fbChip');
    if (!bar || !active(g) || fight(g) || !heroes(g).length) { if (old) old.remove(); return; }
    const off = used(g), t = '⏪ Flashback';
    if (old && old.parentNode === bar) { if (old.disabled !== off) { old.disabled = off; old.title = off ? 'Used in this scene. One flashback per scene.' : 'Say what you prepared earlier'; } return; }
    if (old) old.remove();
    const b = document.createElement('button'); b.id = 'fbChip'; b.className = 'chip'; b.type = 'button'; b.textContent = t; b.setAttribute('data-fb', 'open');
    b.disabled = off; b.title = off ? 'Used in this scene. One flashback per scene.' : 'Say what you prepared earlier';
    bar.appendChild(b);
  }
  function sheet() {
    const g = G(); if (!active(g) || fight(g) || used(g)) return;
    const hs = heroes(g), sel = document.querySelector('select[aria-label="Acting character"]'), first = (sel && sel.value) || (hs[0] && hs[0].name);
    const d = danger();
    const row = (k, v) => `<label class="fbKind"><input type="radio" name="fbk" value="${k}"${k === 'tool' ? ' checked' : ''}${k === 'route' && !d ? ' disabled' : ''}> <span>${v.icon} <b>${esc(v.name)}</b><br><span class="muted">${esc(v.say)}${k === 'route' && !d ? ' (no danger clock to turn back here)' : ''} Costs ${v.cost} stress.</span></span></label>`;
    const el = document.createElement('div'); el.id = 'fbPop'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Flashback');
    el.innerHTML = `<div class="fbBox"><b>⏪ Flashback</b><p>Say what a hero did before this moment. It works right away, but the strain costs them stress. One flashback per scene.</p>
      <label class="fbRow">Who <select id="fbWho">${hs.map(h => `<option${h.name === first ? ' selected' : ''}>${esc(h.name)}</option>`).join('')}</select></label>
      <div class="fbKinds">${Object.entries(KINDS).map(([k, v]) => row(k, v)).join('')}</div>
      <label class="fbRow fbCol">What did they do? <span class="muted">(optional, shows in the story)</span><input id="fbWhat" maxlength="200" placeholder="Bribed the gate guard last night"></label>
      <div class="fbBtns"><button class="pri" data-fb="go">Flash back</button><button data-fb="close">Cancel</button></div></div>`;
    document.body.appendChild(el);
  }
  document.addEventListener('click', async ev => {
    const b = ev.target.closest && ev.target.closest('[data-fb]'); if (!b) return;
    const k = b.getAttribute('data-fb'), pop = document.getElementById('fbPop');
    if (k === 'open') { if (!pop) sheet(); return; }
    if (k === 'close') { if (pop) pop.remove(); return; }
    if (k === 'go' && pop) {
      const who = pop.querySelector('#fbWho').value, kind = (pop.querySelector('input[name="fbk"]:checked') || {}).value, what = pop.querySelector('#fbWhat').value;
      pop.remove(); await use(kind, who, what);
    }
  });
  let tmr = 0;
  const mo = new MutationObserver(() => { if (tmr) return; tmr = setTimeout(() => { tmr = 0; try { chip(); } catch (e) {} }, 300); });
  (function start() { if (document.body) mo.observe(document.body, { childList: true, subtree: true }); else setTimeout(start, 100); })();

  const css = document.createElement('style');
  css.textContent = `#fbPop{position:fixed;inset:0;z-index:9000;display:flex;align-items:flex-end;justify-content:center;background:rgba(0,0,0,.35)}
#fbPop .fbBox{width:min(460px,94vw);max-height:84vh;overflow:auto;margin:0 0 8vh;padding:14px 16px;border-radius:14px;background:var(--panel,#fff);color:var(--ink,#111);border:1px solid var(--line,#999);box-shadow:0 8px 30px rgba(0,0,0,.3)}
#fbPop p{font-size:13.5px;margin:6px 0 10px}.fbRow{display:flex;justify-content:space-between;align-items:center;gap:8px;margin:8px 0;font-size:13.5px}.fbRow select{min-height:36px;max-width:60%}
.fbCol{flex-direction:column;align-items:stretch}.fbCol input{min-height:38px;font-size:14px}.fbKinds{display:flex;flex-direction:column;gap:6px}
.fbKind{display:flex;gap:8px;align-items:flex-start;font-size:13.5px;padding:6px 8px;border:1px solid var(--line,#ccd);border-radius:10px}.fbKind input{flex:none;width:auto;min-width:0;margin-top:4px}
.fbBtns{display:flex;gap:8px;margin-top:10px}.fbBtns button{min-height:40px;padding:6px 14px}#fbChip:disabled{opacity:.5}`;
  (document.head || document.documentElement).appendChild(css);

  W.gocFlashback = { use, mod, KINDS };
})();
