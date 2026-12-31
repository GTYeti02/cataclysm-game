/* God of the Cataclysm: Tale codes (Claude Duet, 2026-12-24).
   From the research list Jonathan approved ("make-and-share adventures by code", in our own words; research thread name:
   Tale codes). A player writes a short tale (a title, who asks, the hook, up to five steps and a reward) and gets a code
   to send a friend. Pasting a code in any Single Player or Party game adds the tale there: the hook joins the story and
   the tale becomes an active quest on the Quests tab (app/quests.js), so the AI DM sees it in its QUESTS line and the
   player can follow it in any mode. No server: the whole tale lives in the code.
   Code: "TALE-" + base64url(deflate-raw(JSON)) where the browser can compress, else "TALE0-" + base64url(JSON).
   Limits: title 60, giver 40, hook 700, 5 steps of 100, reward 80 characters; codes over 4000 characters are refused.
   window.gocTales: encode(t), decode(code), clean(t), open(), close(). Owned by Claude Duet. */
(function () {
  'use strict';
  const H = () => window.gocHost || {};
  const G = () => { try { return H().S && H().S.game; } catch (e) { return null; } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cut = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  const LIM = { title: 60, giver: 40, hook: 700, step: 100, steps: 5, reward: 80 };

  function clean(t) {
    t = t && typeof t === 'object' ? t : {};
    const steps = (Array.isArray(t.steps) ? t.steps : []).map(s => cut(s, LIM.step)).filter(Boolean).slice(0, LIM.steps);
    const out = { v: 1, title: cut(t.title, LIM.title), giver: cut(t.giver, LIM.giver), hook: cut(t.hook, LIM.hook), steps, reward: cut(t.reward, LIM.reward), age: t.age === 'T' || t.age === 'P' ? t.age : '' };
    return out.title && (out.hook || steps.length) ? out : null;
  }
  const b64u = bytes => { let s = ''; bytes.forEach(b => { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const unb64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; };
  async function pipe(bytes, Stream, kind) {
    const s = new Blob([bytes]).stream().pipeThrough(new Stream(kind));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }
  async function encode(t) {
    const c = clean(t); if (!c) throw new Error('A tale needs a title and a hook or at least one step.');
    const raw = new TextEncoder().encode(JSON.stringify(c));
    if (typeof CompressionStream === 'function') { try { return 'TALE-' + b64u(await pipe(raw, CompressionStream, 'deflate-raw')); } catch (e) {} }
    return 'TALE0-' + b64u(raw);
  }
  async function decode(code) {
    code = String(code || '').replace(/\s+/g, '');
    if (code.length > 4000) throw new Error('That code is too long to be a tale code.');
    const m = code.match(/^(TALE0?)-([A-Za-z0-9_-]+)$/); if (!m) throw new Error('That does not look like a tale code. It starts with TALE-.');
    let bytes = unb64u(m[2]);
    if (m[1] === 'TALE') {
      if (typeof DecompressionStream !== 'function') throw new Error('This browser cannot open compressed tale codes.');
      bytes = await pipe(bytes, DecompressionStream, 'deflate-raw');
      if (bytes.length > 20000) throw new Error('That code is too long to be a tale code.');
    }
    const t = clean(JSON.parse(new TextDecoder().decode(bytes)));
    if (!t) throw new Error('That tale code is empty.');
    return t;
  }

  // ---------- the sheet ----------
  let mode = 'make', made = '', found = null, err = '';
  const form = {};
  function okGame(g) { return !!(g && g.type !== 'god' && Array.isArray(g.chars)); }
  function html() {
    const g = G();
    const tab = (k, l) => `<button type="button" class="chip${mode === k ? ' on' : ''}" data-tl="tab" data-v="${k}" aria-pressed="${mode === k}">${l}</button>`;
    let body = '';
    if (mode === 'make') {
      body = `<p class="muted tlSm">Write a short tale for a friend. They paste the code into their game and it becomes a quest there.</p>
      <label>Title<input data-tf="title" maxlength="${LIM.title}" value="${esc(form.title || '')}" placeholder="The Drowned Bell"></label>
      <label>Who asks<input data-tf="giver" maxlength="${LIM.giver}" value="${esc(form.giver || '')}" placeholder="A ferry keeper"></label>
      <label>The hook<textarea data-tf="hook" maxlength="${LIM.hook}" rows="4" placeholder="What has happened and why the heroes should care">${esc(form.hook || '')}</textarea></label>
      <label>Steps, one a line (up to ${LIM.steps})<textarea data-tf="steps" rows="4" placeholder="Find the bell&#10;Learn who sank it&#10;Ring it at dusk">${esc(form.steps || '')}</textarea></label>
      <label>Reward<input data-tf="reward" maxlength="${LIM.reward}" value="${esc(form.reward || '')}" placeholder="150 gp and a favour"></label>
      <div class="tlRow"><button type="button" class="chip" data-tl="make">🔖 Make the code</button></div>
      ${made ? `<label>Your tale code<textarea readonly rows="3" data-tl="code">${esc(made)}</textarea></label><div class="tlRow"><button type="button" class="chip" data-tl="copy">Copy the code</button></div>` : ''}`;
    } else {
      body = `<p class="muted tlSm">Paste a tale code a friend sent you. Its hook joins the story and it becomes a quest in this game.</p>
      <label>Tale code<textarea data-tl="paste" rows="3" placeholder="TALE-...">${esc(form.paste || '')}</textarea></label>
      <div class="tlRow"><button type="button" class="chip" data-tl="read">Read it</button></div>
      ${found ? `<div class="tlCard"><b>${esc(found.title)}</b>${found.giver ? ` <span class="muted">asked by ${esc(found.giver)}</span>` : ''}
        ${found.hook ? `<p>${esc(found.hook)}</p>` : ''}${found.steps.length ? `<ol>${found.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
        ${found.reward ? `<div class="muted">Reward: ${esc(found.reward)}</div>` : ''}
        <p class="muted tlSm">Written by another player. The DM plays it as a quest; it can't change your heroes or items by itself.</p>
        <div class="tlRow">${okGame(g) ? `<button type="button" class="chip" data-tl="add">➕ Add it to this game</button>` : '<span class="muted">Open a Single Player or Party game to add it.</span>'}</div></div>` : ''}`;
    }
    return `<div class="tlHead"><b>🔖 Tale codes</b><button type="button" class="chip" data-tl="close">Close</button></div>
      <div class="tlRow" role="group" aria-label="Make or play">${tab('make', 'Make a tale')}${tab('play', 'Play a tale')}</div>
      ${err ? `<p class="tlErr" role="alert">${esc(err)}</p>` : ''}${body}`;
  }
  function draw() {
    let d = document.getElementById('talePop');
    if (!d) {
      d = document.createElement('div'); d.id = 'talePop'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Tale codes');
      d.style.cssText = 'position:fixed;inset:0;z-index:60;background:#0008;display:flex;align-items:flex-end;justify-content:center';
      d.addEventListener('click', e => { if (e.target === d) close(); });
      document.body.appendChild(d);
    }
    d.innerHTML = `<div class="tlBox">${html()}</div>`;
  }
  function open() { err = ''; draw(); }
  function close() { const d = document.getElementById('talePop'); if (d) d.remove(); }
  async function add() {
    const g = G(); if (!okGame(g) || !found || !window.gocQuests) return;
    const t = found;
    const r = gocQuests.offer(g, { title: t.title, giver: t.giver || 'A tale from a friend', from: 'story', steps: t.steps, reward: t.reward, hook: t.hook }, { accept: true });
    if (r && r.q) g.questTrack = r.q.id;
    try { await H().saveGame({ quests: g.quests, questTrack: g.questTrack || '' }); } catch (e) {}
    const goals = t.steps.length ? ' Steps: ' + t.steps.join('; ') + '.' : '';
    try { await H().post('sys', '🔖 Tale', `${t.title}${t.giver ? ' (asked by ' + t.giver + ')' : ''}. ${t.hook}${goals}${t.reward ? ' Reward: ' + t.reward + '.' : ''}`); } catch (e) {}
    try { H().note && H().note(`🔖 "${t.title}" is on your Quests tab.`); } catch (e) {}
    found = null; form.paste = ''; close();
  }
  document.addEventListener('input', e => {
    const f = e.target.closest && e.target.closest('#talePop [data-tf]'); if (f) form[f.dataset.tf] = f.value;
    const p = e.target.closest && e.target.closest('#talePop [data-tl="paste"]'); if (p) form.paste = p.value;
  });
  document.addEventListener('click', async e => {
    const b = e.target.closest && e.target.closest('#talePop [data-tl], [data-tl="open"]'); if (!b) return;
    const k = b.dataset.tl; err = '';
    if (k === 'open') { open(); return; }
    if (k === 'close') { close(); return; }
    if (k === 'tab') { mode = b.dataset.v; draw(); return; }
    if (k === 'make') {
      const g = G();
      try { made = await encode({ title: form.title, giver: form.giver, hook: form.hook, steps: String(form.steps || '').split('\n'), reward: form.reward, age: g && g.world }); }
      catch (x) { made = ''; err = x.message; }
      draw(); return;
    }
    if (k === 'copy') { try { await navigator.clipboard.writeText(made); H().note && H().note('Tale code copied. Send it to a friend.'); } catch (x) { const t = document.querySelector('#talePop [data-tl="code"]'); if (t) { t.select(); } } return; }
    if (k === 'read') { try { found = await decode(form.paste); } catch (x) { found = null; err = x.message || 'That tale code could not be read.'; } draw(); return; }
    if (k === 'add') { await add(); return; }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.getElementById('talePop')) { e.stopPropagation(); close(); } }, true);
  // a chip in Quick tools outside fights, and one on the Home menu's tools row
  setInterval(() => {
    try {
      const g = G(), bar = document.querySelector('[role="toolbar"][aria-label="Quick tools"]');
      const want = !!(bar && okGame(g) && !(g.init || []).length);
      const old = document.getElementById('taleChip');
      if (!want) { if (old) old.remove(); return; }
      if (old && old.parentElement === bar) return;
      if (old) old.remove();
      bar.insertAdjacentHTML('beforeend', '<button type="button" class="chip" id="taleChip" data-tl="open" title="Make a tale for a friend, or play one they sent">🔖 Tales</button>');
    } catch (e) {}
  }, 1500);
  const css = document.createElement('style');
  css.textContent = `#talePop .tlBox{display:block;box-sizing:border-box;background:var(--panel,var(--bg,#fff));color:var(--ink,inherit);max-width:540px;width:100%;max-height:88vh;overflow:auto;border-radius:16px 16px 0 0;padding:14px;text-align:left}
#talePop .tlHead{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}#talePop .tlRow{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}
#talePop label{display:block;margin:8px 0;font-size:13.5px}#talePop input,#talePop textarea{display:block;width:100%;box-sizing:border-box;margin-top:3px;font:inherit;padding:8px;border-radius:8px;border:1px solid var(--line,#8886)}
#talePop .tlSm{font-size:12.5px;margin:4px 0}#talePop .tlErr{color:var(--bad,#c33);font-size:13px}#talePop .tlCard{border:1px solid var(--line,#8886);border-radius:12px;padding:10px;margin-top:8px}
#talePop .chip.on{outline:2px solid currentColor}`;
  document.head.appendChild(css);
  window.gocTales = { encode, decode, clean, open, close };
})();
