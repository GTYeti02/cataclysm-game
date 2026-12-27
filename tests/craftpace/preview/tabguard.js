/* One game, one tab (Claude Duet, 2026-12-25, polish pass).
   Fresh testers 2 and 3 saw saves roll back: floors and fights vanished, and once a tap on Roll replayed a finished fight with
   new loot. The games live in one localStorage key, and a tab writes its whole copy of a game on every turn, so a second tab
   with an older copy of the same game wrote the older story back over the newer one.
   What lives here (window.gocTabGuard):
   - Tabs on the same site talk over a BroadcastChannel. The tab where a game was opened or played last holds it. Any other
     tab with the same game open shows a cover: "This game is open in another tab", with "Play here" (this tab takes the game
     and reloads it from the save) and "Home menu".
   - When another tab writes the save (the browser's storage event), this tab's open views re-read it, so a tab that is only
     watching never keeps an old copy.
   Nothing changes in app/tabledm.js. The only hook in app/index.html is the script tag. */
(function () {
  'use strict';
  const W = window, D = document;
  const H = () => W.gocHost || {};
  const S = () => H().S || {};
  const me = Math.random().toString(36).slice(2) + Date.now().toString(36);
  let ch = null; try { ch = new BroadcastChannel('goc-tabs' + (W.gocProfileName ? ':' + W.gocProfileName : '')); } catch (e) { ch = null; }
  let held = '', lockedOn = '', lastGid = '';

  const gidNow = () => { try { const s = S(); return s.gid && H().G && H().G() ? String(s.gid) : ''; } catch (e) { return ''; } };
  const say = m => { try { if (ch) ch.postMessage(Object.assign({ tab: me, at: Date.now() }, m)); } catch (e) {} };
  const reload = () => { try { if (typeof LS !== 'undefined' && LS.subs) LS.subs.forEach(f => { try { f(); } catch (e) {} }); } catch (e) {} };

  function claim(gid) { if (!gid) return; held = gid; say({ t: 'mine', gid }); }
  function cover(on) {
    let el = D.getElementById('tabGuard');
    if (!on) { if (el) el.remove(); lockedOn = ''; return; }
    if (el) return;
    el = D.createElement('div'); el.id = 'tabGuard';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(8,10,16,.86);display:flex;align-items:center;justify-content:center;padding:20px';
    el.innerHTML = '<div style="max-width:360px;background:var(--panel,#1b1f2a);color:var(--ink,#e8ecf4);border:1px solid var(--line,#333a4a);border-radius:14px;padding:18px;text-align:center">'
      + '<b style="font-size:17px">This game is open in another tab</b>'
      + '<p style="margin:8px 0 14px;font-size:14px;line-height:1.4">Playing it in two tabs at once makes one tab save over the other, and turns go missing. Keep playing in the other tab, or move the game here.</p>'
      + '<div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><button class="pri" data-tg="here">Play here</button><button data-tg="home">Home menu</button></div></div>';
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-tg]'); if (!b) return;
      const g = lockedOn; cover(false);
      if (b.dataset.tg === 'here') { reload(); claim(g); }
      else { try { const hb = D.querySelector('[data-mm="home"]'); if (hb) hb.click(); else if (W.home) W.home(); } catch (x) {} }
    });
    D.body.appendChild(el);
  }

  if (ch) ch.onmessage = ev => {
    const m = ev.data || {}; if (!m || m.tab === me) return;
    const gid = gidNow();
    if (m.t === 'mine' && gid && m.gid === gid) { held = ''; lockedOn = gid; cover(true); }
    if (m.t === 'who' && gid && m.gid === gid && held === gid) say({ t: 'mine', gid });
  };

  // a game opened here takes it from any other tab; playing a turn here takes it back
  setInterval(() => {
    const gid = gidNow();
    if (gid !== lastGid) { lastGid = gid; if (lockedOn && lockedOn !== gid) cover(false); if (gid) claim(gid); }
  }, 700);
  D.addEventListener('click', e => {
    if (e.target.closest && e.target.closest('#tabGuard')) return;
    const gid = gidNow(); if (gid && !lockedOn && held !== gid) claim(gid);
  }, true);

  // another tab wrote the save: re-read it so this tab never holds an old copy
  // (only when the game open here changed, so other games played in other tabs don't redraw this one)
  const mineOf = (json, gid) => { try { const o = JSON.parse(json || '{}'), out = {}; for (const k of Object.keys(o)) if (k.includes(gid)) out[k] = o[k]; return JSON.stringify(out); } catch (e) { return ''; } };
  W.addEventListener('storage', e => {
    const k = String(e.key || ''), want = W.gocProfileName ? 'prof:' + W.gocProfileName + ':ct-store' : 'ct-store';
    if (k !== want) return;
    const gid = gidNow(); if (!gid) return;
    if (mineOf(e.oldValue, gid) !== mineOf(e.newValue, gid)) reload();
  });

  W.gocTabGuard = { tab: me, held: () => held, locked: () => !!lockedOn };
})();
