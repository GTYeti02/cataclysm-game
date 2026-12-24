/* Settings and accessibility (Claude Duet, 2026-12-21). Jonathan asked to keep building the list in "What God of the Cataclysm
   needs next"; item 7 there: text size, high contrast, difficulty levels, a haptics switch, following the basic Game
   Accessibility Guidelines (readable text size, high contrast, a choice of difficulty, haptics toggle, settings remembered).

   What lives here (window.gocSettings):
   - Settings are per device, in localStorage 'goc-set': { text: 'n' | 'l' | 'xl', hc: bool, diff: 'story' | 'normal' | 'hard' |
     'deadly', haptic: bool }. Animations stay on the old 'goc-fx' key, so the More menu's button and this sheet agree.
   - Text size scales the whole page (Large 112%, Larger 125%). High contrast darkens muted text and lines and drops the
     background texture. Haptics off turns navigator.vibrate into a no-op.
   - Difficulty: the Table DM (app/tabledm.js, pickEncounter) multiplies each fight's XP budget by dmul(): Story 0.6, Normal 1,
     Hard 1.3, Deadly 1.6. The AI DM gets a DIFFICULTY line in its prompt (dmLine). New fights only; a fight already on keeps
     its foes.
   - The sheet opens from a ⚙️ Settings button in the More menu and on the Home menu (data-set="open"). */
(function () {
  'use strict';
  const W = window, KEY = 'goc-set';
  const DEF = { text: 'n', hc: false, diff: 'normal', haptic: true };
  const DIFF = {
    story: { n: 'Story', m: 0.6, d: 'Lighter fights. For the story first.' },
    normal: { n: 'Normal', m: 1, d: 'Fights as the books build them.' },
    hard: { n: 'Hard', m: 1.3, d: 'Bigger and tougher groups.' },
    deadly: { n: 'Deadly', m: 1.6, d: 'Fights that can end a run. Plan every turn.' }
  };
  const TEXT = { n: ['Normal', 1], l: ['Large', 1.12], xl: ['Larger', 1.25] };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  function cfg() { try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return Object.assign({}, DEF); } }
  function set(p) { const c = Object.assign(cfg(), p); try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {} apply(); return c; }
  const fxOff = () => { try { return localStorage.getItem('goc-fx') === 'off'; } catch (e) { return false; } };

  /* ---------- applying ---------- */
  const realVibrate = navigator.vibrate ? navigator.vibrate.bind(navigator) : null;
  function apply() {
    const c = cfg(), h = document.documentElement;
    const z = (TEXT[c.text] || TEXT.n)[1];
    h.classList.toggle('setTxt', z !== 1); h.style.setProperty('--setZoom', String(z));
    h.classList.toggle('hc', !!c.hc);
    try { if (realVibrate) navigator.vibrate = c.haptic ? realVibrate : () => false; } catch (e) {}
  }
  const dmul = () => (DIFF[cfg().diff] || DIFF.normal).m;
  function dmLine() {
    const c = cfg(); if (c.diff === 'normal' || !DIFF[c.diff]) return '';
    const d = DIFF[c.diff];
    return `DIFFICULTY: ${d.n}. ${c.diff === 'story' ? 'Use smaller, easier groups of foes than the books suggest and let the party recover between fights.' : c.diff === 'hard' ? 'Use larger, tougher groups of foes (about a third more XP than a medium fight).' : 'Use deadly groups of foes (about 60% more XP than a medium fight) and play them smart.'}\n`;
  }

  /* ---------- the sheet ---------- */
  function seg(key, cur, opts) {
    return `<div class="setSeg" role="group">${opts.map(([v, label]) => `<button class="chip${String(cur) === String(v) ? ' on' : ''}" data-set="${key}" data-v="${esc(v)}" aria-pressed="${String(cur) === String(v)}">${esc(label)}</button>`).join('')}</div>`;
  }
  function html() {
    const c = cfg(), d = DIFF[c.diff] || DIFF.normal;
    return `<h3>⚙️ Settings</h3><p class="muted setSm">These stay on this device.</p>
      <h4 class="setH">Text size</h4>${seg('text', c.text, Object.entries(TEXT).map(([k, v]) => [k, v[0]]))}
      <h4 class="setH">High contrast</h4>${seg('hc', c.hc ? 1 : 0, [[0, 'Off'], [1, 'On']])}<p class="muted setSm">Darker text and lines, no background pattern.</p>
      <h4 class="setH">Difficulty</h4>${seg('diff', c.diff, Object.entries(DIFF).map(([k, v]) => [k, v.n]))}<p class="muted setSm">${esc(d.d)} Changes new fights, with the Table DM or an AI.</p>
      <h4 class="setH">Animations</h4>${seg('fx', fxOff() ? 0 : 1, [[1, 'On'], [0, 'Off']])}
      <h4 class="setH">Vibration</h4>${seg('haptic', c.haptic ? 1 : 0, [[1, 'On'], [0, 'Off']])}<p class="muted setSm">The little buzz on rolls, crafting and level-ups, on phones that have it.</p>`;
  }
  function el() { let p = document.getElementById('setPop'); if (!p) { p = document.createElement('div'); p.id = 'setPop'; document.body.appendChild(p); } return p; }
  function draw() {
    const p = el(), sc = p.querySelector('.setSheet'), top = sc ? sc.scrollTop : 0;
    p.innerHTML = `<div class="qolback" data-set="close"></div><div class="invsheet qolsheet setSheet" role="dialog" aria-label="Settings"><button class="chip qolx" data-set="close" aria-label="Close">✕</button>${html()}</div>`;
    const n = p.querySelector('.setSheet'); if (n) n.scrollTop = top;
  }
  function open() { draw(); }
  function close() { const p = document.getElementById('setPop'); if (p) p.remove(); }
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-set]'); if (!b) return;
    const k = b.dataset.set, v = b.dataset.v;
    if (k === 'open') { ev.preventDefault(); open(); return; }
    if (k === 'close') { close(); return; }
    if (k === 'text' && TEXT[v]) set({ text: v });
    else if (k === 'hc') set({ hc: v === '1' });
    else if (k === 'diff' && DIFF[v]) set({ diff: v });
    else if (k === 'haptic') set({ haptic: v === '1' });
    else if (k === 'fx') { try { localStorage.setItem('goc-fx', v === '1' ? 'on' : 'off'); } catch (e) {} }
    else return;
    draw();
  });

  const css = document.createElement('style');
  css.textContent = `html.setTxt body{zoom:var(--setZoom)}
html.hc *{--mute:var(--ink)!important;--line:color-mix(in srgb,var(--ink) 55%,transparent)!important;--tex:none!important}
html.hc .muted,html.hc .mut{opacity:1!important;color:var(--ink)!important}
html.hc body{background-image:none!important}
.setSheet h3{margin:0 0 4px}.setH{margin:14px 0 6px}.setSm{font-size:12.5px;margin:4px 0 0}
.setSeg{display:flex;flex-wrap:wrap;gap:6px}.setSeg .chip{min-height:44px;min-width:64px}.setSeg .chip.on{background:var(--acc);color:var(--panel);border-color:var(--acc);font-weight:700}`;
  document.head.appendChild(css);
  apply();

  W.gocSettings = { cfg, set, apply, dmul, dmLine, open, close, DIFF };
})();
