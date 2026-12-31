/* God of the Cataclysm: quests (Claude Duet, 2026-12-21, Jonathan: "a quest tab for each mode that quests get issued or
   signed up for based on what's happening in the game"; "Start the quests tab").

   Who does what (NOTES.md plan, 2026-12-19): Claude owns how quests are saved, the Quests tab and the map markers; Grok
   (Builder) owns the Table DM side (app/tabledm.js): which quests get offered, their steps, and when they end.

   Save data: game.quests, one list per saved game, so each mode's game keeps its own quests.
     { id, title, giver, from, state, steps: [{ t, done }], reward, area, level, hook, chapter, party, at, turn, ended }
     state: offered | active | done | failed | declined
     from:  board | npc | rumor | map | event | faction | sponsor | patron | dm | story (where the offer came from)
     party: a party id, only in World and Pantheon games (each party keeps its own quests)
   game.questTrack: the id of the active quest the map arrow points to (the newest active one if unset).

   The DM hook. Any DM reply (the Table DM, the AI DM, and in World/Pantheon each party's DM) may carry an optional
   "quest" field. The page applies it with gocQuests.apply(game, reply.quest, {party}) and posts what changed:
     "quest": {
       "offer":  { "title", "giver", "from", "steps": ["first step", ...], "reward", "area", "level", "hook" },
       "accept": "title or id",            (an AI party agreeing; a human party accepts with a tap in the Quests tab)
       "step":   { "quest": "title or id", "done": "step text or 0-based index", "next": "a new step to add" },
       "done":   "title or id"  or  { "quest", "note" },
       "fail":   "title or id"  or  { "quest", "note" }
     }
   Each key may also hold a list. Quests are matched by id, then by title (case and "The" ignored, a 24-letter prefix
   is enough). The quest's reward is text only: the DM still hands out coins, items and XP through "loot" and "changes".
   Every turn the page sends a QUESTS line in the DM prompt (gocQuests.line), so the DM knows what is open:
     QUESTS: active "False Maps at Bonefire" (id q-ab12cd; from Lisbet Vane; at Bonefire; next: Find the mapmaker) | offered "..."
   A starting area's quest board (gocTown.starterTown(...).board) shows in the tab: players sign up with a tap, a human
   DM offers a job to the party with a tap. Signing up does not start the adventure; "Take the job now" sends
   "Take the job: <title>" as the party's action, which the Table DM already understands. */
(function () {
  'use strict';
  const W = window;
  const H = () => W.gocHost || {};
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nn = s => String(s || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const bare = s => nn(s).replace(/^(the|a|an) /, '');
  const clip = (s, n) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : s; };
  const rid = () => 'q-' + Math.random().toString(36).slice(2, 8);
  const STATES = ['offered', 'active', 'done', 'failed', 'declined'];
  const FROM = { board: 'Quest board', npc: 'Asked in town', rumor: 'A rumor', map: 'A hidden map', event: 'World event', faction: 'A faction', sponsor: 'A Sponsor', patron: 'A Patron', dm: 'The Dungeon Master', story: 'The story' };
  const LABEL = { offered: '📨 Offered', active: '📌 In progress', done: '✅ Done', failed: '❌ Failed', declined: '✋ Turned down' };
  const MAX = 60;

  /* ---------- the save data ---------- */
  function all(g) { if (!g) return []; if (!Array.isArray(g.quests)) g.quests = []; return g.quests; }
  function fromOf(x) {
    const k = nn(x);
    if (FROM[k]) return k;
    if (/board|posted|notice|job/.test(k)) return 'board';
    if (/rumou?r/.test(k)) return 'rumor';
    if (/hidden map|treasure map|\bmap\b/.test(k)) return 'map';
    if (/event|veil|walker/.test(k)) return 'event';
    if (/faction|guild|sect|order|council/.test(k)) return 'faction';
    if (/sponsor/.test(k)) return 'sponsor';
    if (/patron/.test(k)) return 'patron';
    if (/npc|town|asked|local|villager|merchant|elder/.test(k)) return 'npc';
    return k ? 'story' : 'dm';
  }
  function stepsOf(a) {
    const L = Array.isArray(a) ? a : a ? [a] : [];
    return L.map(s => typeof s === 'string' ? { t: clip(s, 140), done: false } : s && (s.t || s.text) ? { t: clip(s.t || s.text, 140), done: !!s.done } : null).filter(Boolean).slice(0, 12);
  }
  function norm(q, g) {
    q = q || {};
    const turn = g ? (g.turnNo || 0) : 0;
    const out = {
      id: String(q.id || rid()).slice(0, 24),
      title: clip(q.title || q.name || 'A job', 80),
      giver: clip(q.giver || '', 200),
      from: fromOf(q.from || q.source),
      state: STATES.includes(q.state) ? q.state : 'offered',
      steps: stepsOf(q.steps),
      reward: clip(q.reward || '', 120),
      area: clip(q.area || q.where || q.location || '', 60),
      level: clip(q.level || '', 30),
      hook: clip(q.hook || q.pitch || q.desc || '', 300),
      chapter: clip(q.chapter || '', 60),
      at: +q.at || Date.now(),
      turn: q.turn != null ? +q.turn || 0 : turn
    };
    if (q.party) out.party = String(q.party).slice(0, 40);
    if (q.ended) out.ended = +q.ended || 0;
    if (q.note) out.note = clip(q.note, 160);
    return out;
  }
  function find(g, key, party) {
    if (key && typeof key === 'object') key = key.quest || key.id || key.title || '';
    const k = String(key || '').trim();
    if (!k) return null;
    const L = all(g).filter(q => !party || !q.party || q.party === party);
    const byId = L.find(q => q.id === k);
    if (byId) return byId;
    const b = bare(k);
    if (!b) return null;
    const live = q => q.state === 'active' || q.state === 'offered';
    const hit = q => { const t = bare(q.title); return t === b || (b.length >= 8 && (t.startsWith(b.slice(0, 24)) || b.startsWith(t.slice(0, 24)))); };
    return L.filter(live).find(hit) || L.slice().reverse().find(hit) || null;
  }
  function trim(g) {
    const L = all(g);
    if (L.length <= MAX) return;
    const keep = L.filter(q => q.state === 'active' || q.state === 'offered');
    const old = L.filter(q => !(q.state === 'active' || q.state === 'offered')).slice(-(MAX - keep.length));
    g.quests = L.filter(q => keep.includes(q) || old.includes(q));
  }

  /* ---------- changes (each returns a line for the story feed, or '') ---------- */
  function offer(g, q, opt) {
    opt = opt || {};
    const party = opt.party || q.party || '';
    const have = find(g, q.title, party);
    if (have && (have.state === 'active' || have.state === 'offered')) {
      // the same job offered again: fill in anything new, say nothing
      const n = norm(q, g);
      for (const k of ['giver', 'reward', 'area', 'level', 'hook']) if (!have[k] && n[k]) have[k] = n[k];
      if (!have.steps.length && n.steps.length) have.steps = n.steps;
      return { q: have, line: '' };
    }
    const n = norm(Object.assign({}, q, { party: party || undefined, state: opt.accept ? 'active' : 'offered' }), g);
    all(g).push(n);
    trim(g);
    if (opt.accept && !g.questTrack) g.questTrack = n.id;
    const gv = n.giver.split(/,| — | - |\(|;|\.\s/)[0].trim().replace(/^(A|An|The)\s/, m => m.toLowerCase()); // "from a Mycelid exile"
    const who = gv ? ' from ' + gv : '';
    return { q: n, line: opt.accept ? '📌 New quest: ' + n.title + who + '.' : '📨 Quest offered' + who + ': ' + n.title + (opt.ai ? '.' : '. Open 📌 Quests to take it or turn it down.') };
  }
  function setState(g, key, state, opt) {
    opt = opt || {};
    const q = find(g, key, opt.party);
    if (!q) return { q: null, line: '' };
    if (q.state === state) return { q, line: '' };
    const was = q.state;
    q.state = state;
    if (state === 'done' || state === 'failed' || state === 'declined') q.ended = Date.now();
    if (opt.note) q.note = clip(opt.note, 160);
    if (state === 'done') q.steps.forEach(s => { s.done = true; });
    if (state === 'active' && !g.questTrack) g.questTrack = q.id;
    if (g.questTrack === q.id && state !== 'active') g.questTrack = '';
    const L = {
      active: (was === 'offered' ? '📌 Quest taken: ' : '📌 Quest back on: ') + q.title + '.',
      done: '✅ Quest complete: ' + q.title + '.' + (q.reward ? ' Reward: ' + q.reward + '.' : ''),
      failed: '❌ Quest failed: ' + q.title + '.' + (q.note ? ' ' + q.note : ''),
      declined: '✋ Turned down: ' + q.title + '.'
    };
    return { q, line: L[state] || '' };
  }
  const accept = (g, k, o) => setState(g, k, 'active', o);
  const decline = (g, k, o) => setState(g, k, 'declined', o);
  const done = (g, k, o) => setState(g, k, 'done', o);
  const fail = (g, k, o) => setState(g, k, 'failed', o);
  function step(g, s, opt) {
    opt = opt || {};
    if (!s) return { q: null, line: '' };
    const q = find(g, s.quest || s.id || s.title, opt.party) || (all(g).filter(x => x.state === 'active' && (!opt.party || x.party === opt.party)).length === 1 ? all(g).find(x => x.state === 'active' && (!opt.party || x.party === opt.party)) : null);
    if (!q) return { q: null, line: '' };
    if (q.state === 'offered') q.state = 'active';
    const out = [];
    if (s.done != null && s.done !== false) {
      let st = null;
      if (typeof s.done === 'number' || /^\d+$/.test(String(s.done))) st = q.steps[+s.done] || null;
      else { const b = bare(s.done); st = q.steps.find(x => !x.done && (bare(x.t) === b || (b.length >= 6 && bare(x.t).includes(b.slice(0, 30))) || (bare(x.t).length >= 6 && b.includes(bare(x.t).slice(0, 30))))) || null; }
      if (!st && typeof s.done === 'string' && s.done.trim()) { st = { t: clip(s.done, 140), done: false }; q.steps.push(st); }
      if (st && !st.done) { st.done = true; out.push('✔️ ' + q.title + ': ' + st.t.replace(/\.$/, '') + '.'); }
    }
    if (s.next) {
      const t = clip(s.next, 140);
      if (!q.steps.some(x => !x.done && bare(x.t) === bare(t))) { q.steps.push({ t, done: false }); out.push('📌 ' + q.title + ', next: ' + t.replace(/\.$/, '') + '.'); }
    }
    if (q.steps.length > 12) q.steps = q.steps.slice(-12);
    return { q, line: out.join(' ') };
  }
  // apply a DM reply's "quest" field; returns the lines to post
  function apply(g, f, opt) {
    opt = opt || {};
    if (!g || !f) return [];
    const lines = [];
    const each = (v, fn) => { for (const x of (Array.isArray(v) ? v : [v])) { if (x == null || x === false) continue; try { const r = fn(x); if (r && r.line) lines.push(r.line); } catch (e) {} } };
    if (Array.isArray(f)) { for (const x of f) lines.push(...apply(g, x && x.do ? { [x.do]: x } : x, opt)); return lines; }
    if (typeof f !== 'object') return lines;
    /* Claude Duet, 2026-12-23 (playtest round 9): "Take the job" posted "Quest offered ... Open Quests to take it or turn it down."
       and "Quest taken" one line apart, because the DM offered and accepted it in the same reply. Taken at once now: one line. */
    const takenNow = new Set((Array.isArray(f.accept) ? f.accept : f.accept ? [f.accept] : []).map(a => bare(typeof a === 'string' ? a : (a && (a.quest || a.title || a.id)) || '')).filter(Boolean));
    each(f.offer, x => offer(g, typeof x === 'string' ? { title: x } : x, { party: opt.party, ai: opt.ai, accept: !!(opt.ai && !(x && x.accept === false)) || takenNow.has(bare(typeof x === 'string' ? x : (x && x.title) || '')) }));
    each(f.accept, x => accept(g, x, { party: opt.party }));
    each(f.step, x => step(g, typeof x === 'string' ? { done: x } : x, { party: opt.party }));
    each(f.done, x => done(g, x, { party: opt.party, note: x && x.note }));
    each(f.fail, x => fail(g, x, { party: opt.party, note: x && x.note }));
    return lines;
  }

  /* ---------- reading ---------- */
  const live = q => q.state === 'active' || q.state === 'offered';
  function list(g, party) { return all(g).filter(q => !party || q.party === party); }
  function nextStep(q) { const s = (q.steps || []).find(x => !x.done); return s ? s.t : ''; }
  function tracked(g, party) {
    const act = list(g, party).filter(q => q.state === 'active');
    return act.find(q => q.id === g.questTrack) || act[act.length - 1] || null;
  }
  // the QUESTS line for the DM prompt ('' when there are none)
  function line(g, party) {
    const L = list(g, party).filter(live);
    if (!L.length) return '';
    const one = q => q.state + ' "' + q.title + '" (id ' + q.id + (q.giver ? '; from ' + clip(q.giver, 40) : '') + (q.area ? '; at ' + q.area : '') + (q.state === 'active' && nextStep(q) ? '; next: ' + nextStep(q) : '') + ')';
    return 'QUESTS: ' + L.slice(-8).map(one).join(' | ');
  }
  // places to mark on the map
  function markers(g, party) {
    const t = tracked(g, party);
    return list(g, party).filter(q => live(q) && q.area).map(q => ({ id: q.id, title: q.title, area: q.area, state: q.state, tracked: !!t && t.id === q.id }));
  }
  function count(g, party) { const L = list(g, party); return { offered: L.filter(q => q.state === 'offered').length, active: L.filter(q => q.state === 'active').length }; }

  /* ---------- the starting area's quest board (from the books) ---------- */
  const BOARD = {}, ASK = {};
  function boardKey(g) { const h = H(); const m = h.gmode ? h.gmode(g) : g.mode; return (g.world || 'T') + '|' + m + '|' + ((g.startArea && g.startArea.id) || ''); }
  function board(g) {
    if (!g || (H().isGod && H().isGod(g))) return null;
    const k = boardKey(g);
    if (BOARD[k]) return BOARD[k];
    if (!ASK[k] && W.gocTown && W.gocTown.starterTown) {
      ASK[k] = 1;
      const h = H(), m = h.gmode ? h.gmode(g) : g.mode;
      W.gocTown.starterTown(g.world, m, (g.startArea && g.startArea.id) || undefined).then(t => {
        BOARD[k] = { town: t ? t.name : '', jobs: t && Array.isArray(t.board) ? t.board : [] };
        refresh();
      }).catch(() => { BOARD[k] = { town: '', jobs: [] }; });
    }
    return null;
  }

  /* ---------- the Quests tab ---------- */
  function card(q, g, who) {
    const st = LABEL[q.state] || q.state;
    const isT = q.state === 'active' && (tracked(g, q.party) || {}).id === q.id;
    const steps = (q.steps || []).length ? `<ol class="qx-steps">${q.steps.map(s => `<li class="${s.done ? 'done' : ''}">${s.done ? '✔️ ' : ''}${esc(s.t)}</li>`).join('')}</ol>` : '';
    const lv = String(q.level || '').replace(/\.$/, '');
    /* Claude Duet, 2026-12-22 (playtest): "From A woodcutter" reads "From a woodcutter" */
    const meta = [q.giver ? 'From ' + esc(q.giver.split(/(?<=[.!?])\s/)[0].replace(/^(A|An|The)\s/, m => m.toLowerCase())) : esc(FROM[q.from] || ''), q.area ? '📍 ' + esc(q.area) : '', lv ? (/^\d/.test(lv) ? 'Levels ' : 'Level ') + esc(lv) : ''].filter(Boolean).join(' · ');
    let btns = '';
    if (who !== 'view') {
      if (q.state === 'offered' && who === 'player') btns = `<button class="chip pri" data-qx="accept" data-qid="${esc(q.id)}">Take it</button><button class="chip" data-qx="decline" data-qid="${esc(q.id)}">Turn down</button>`;
      if (q.state === 'offered' && who === 'dm') btns = `<span class="muted" style="font-size:13px">Waiting for the party.</span><button class="chip" data-qx="withdraw" data-qid="${esc(q.id)}">Withdraw</button>`;
      if (q.state === 'active') btns = (isT ? `<span class="tag">🧭 ${q.area ? 'Following on the map' : 'Following'}</span>` : `<button class="chip" data-qx="track" data-qid="${esc(q.id)}">🧭 Show on map</button>`)
        + (q.from === 'board' && who === 'player' && !(q.steps || []).some(x => x && x.done) ? `<button class="chip" data-qx="go" data-qid="${esc(q.id)}">Take the job now</button>` : '')   // Claude Duet, 2026-12-26 (Grok's runs 1 and 2): the button stayed after setting out and after "Part 1 done"
        + (who === 'dm' ? `<button class="chip" data-qx="done" data-qid="${esc(q.id)}">✅ Done</button><button class="chip" data-qx="fail" data-qid="${esc(q.id)}">❌ Failed</button>` : '');
    }
    return `<div class="card qx ${q.state} ${isT ? 'trk' : ''}"><div class="row" style="gap:6px;flex-wrap:nowrap"><b style="flex:1;font-family:var(--hf)">${esc(q.title)}</b><span class="tag">${st}</span></div>${meta ? `<div class="muted qx-meta">${meta}</div>` : ''}${q.hook ? `<p class="qx-hook">${esc(q.hook)}</p>` : ''}${steps}${q.reward ? `<div class="qx-rw">🎁 ${esc(q.reward)}</div>` : ''}${q.note ? `<div class="muted qx-meta">${esc(q.note)}</div>` : ''}${btns ? `<div class="row qx-btns">${btns}</div>` : ''}</div>`;
  }
  const G0 = () => { const h = H(); return h.G ? h.G() : null; };
  function html(g, opt) {
    opt = opt || {};
    if (!g) return '';
    const h = H();
    const who = opt.who || (h.isDM && h.isDM() ? 'dm' : 'player');
    const L = list(g, opt.party);
    const off = L.filter(q => q.state === 'offered'), act = L.filter(q => q.state === 'active'), past = L.filter(q => !live(q)).slice().reverse();
    let out = '';
    const god = !!opt.party;
    if (god && !L.length) return '<p class="muted" style="margin:4px 0 0">No quests yet.</p>';
    if (off.length) out += `<h3 class="qx-h">${god ? 'Offered' : 'Offered to you'}</h3>${off.map(q => card(q, g, who)).join('')}`;
    out += `<h3 class="qx-h">In progress</h3>` + (act.length ? act.map(q => card(q, g, who)).join('') : god ? '<p class="muted">No quests yet.</p>' : `<p class="muted">No quest yet. Jobs come from the quest board, people in town, rumors, hidden maps${h.gmode && h.gmode(g) === 'DIVE' ? ', Sponsors and Patrons' : ''} and what happens in the story. When someone offers you one, it shows here.</p>`);
    if (!opt.party && !(h.isGod && h.isGod(g))) {
      const b = board(g);
      if (!b) out += `<p class="muted">Reading the quest board…</p>`;
      else {
        const open = b.jobs.filter(j => !all(g).some(q => bare(q.title) === bare(j.title)));
        if (open.length) out += `<h3 class="qx-h">On the board in ${esc(b.town || 'town')}</h3>` + open.map((j, i) => `<div class="card qx board"><div class="row" style="gap:6px;flex-wrap:nowrap"><b style="flex:1;font-family:var(--hf)">${esc(j.title)}</b>${j.level ? `<span class="tag">Levels ${esc(String(j.level).replace(/\.$/, ''))}</span>` : ''}</div>${j.giver ? `<div class="muted qx-meta">From ${esc(String(j.giver).replace(/^(A|An|The)\s/, m => m.toLowerCase()))}</div>` : ''}<p class="qx-hook">${esc(j.hook || j.pitch || '')}</p><div class="row qx-btns"><button class="chip ${who === 'dm' ? '' : 'pri'}" data-qx="${who === 'dm' ? 'offerjob' : 'signup'}" data-qjob="${i}">${who === 'dm' ? '📨 Offer to the party' : '✍️ Sign up'}</button></div></div>`).join('');
      }
    }
    if (who === 'dm' && !opt.party) out += `<details class="card qx-new"><summary>📨 Offer a quest of your own</summary><label for="qxT">Quest</label><input id="qxT" maxlength="80" placeholder="Clear the rats from the grain store"><div class="grid2"><div><label for="qxG">Who offers it</label><input id="qxG" maxlength="60" placeholder="Old Wren"></div><div><label for="qxA">Where</label><input id="qxA" maxlength="60" placeholder="a place on the map"></div></div><label for="qxS">Steps, one a line</label><textarea id="qxS" rows="2" placeholder="Find the grain store&#10;Deal with what lives there"></textarea><label for="qxR">Reward</label><input id="qxR" maxlength="120" placeholder="50 gp and a sack of flour"><button class="pri" data-qx="new" style="margin-top:8px">Offer to the party</button></details>`;
    if (past.length) out += `<details class="qx-past"><summary>Finished and turned down (${past.length})</summary>${past.slice(0, 20).map(q => card(q, g, 'view')).join('')}</details>`;
    return `<div class="qx-tab">${out}</div>`;
  }
  // a short strip for the top of the Map tab: the tracked quest and a way to the Quests tab
  function mapStrip(g, party) {
    const t = tracked(g, party), c = count(g, party);
    if (!t && !c.offered) return '';
    return `<div class="qx-strip">${t ? `<span>🧭 <b>${esc(t.title)}</b>${nextStep(t) ? ' · ' + esc(clip(nextStep(t), 60)) : ''}${t.area ? '' : ' <span class="muted">(no place on the map yet)</span>'}</span>` : '<span></span>'}<button class="chip" data-qx="open">📌 Quests${c.offered ? ' (' + c.offered + ' new)' : ''}</button></div>`;
  }

  /* ---------- taps ---------- */
  function refresh() {
    const h = H();
    try { if (h.fillW) { h.fillW('quests'); h.fillW('map'); } } catch (e) {}
    try { if (h.render) h.render(); } catch (e) {}
  }
  async function save(g, lines) {
    const h = H();
    try { await h.saveGame({ quests: g.quests, questTrack: g.questTrack || '' }); } catch (e) {}
    for (const l of (lines || []).filter(Boolean)) { try { await h.post('sys', '📌 Quests', l); } catch (e) {} }
    refresh();
  }
  function open() {
    const h = H(), S = h.S;
    if (!S) return;
    if (h.isGod && h.isGod(G0())) { S.gt = 'quests'; S.gm = 'quests'; }
    else if (h.desk && h.desk()) S.ta = 'quests'; else S.mt = 'quests';
    S.dashKey = null;
    refresh();
  }
  async function tap(t) {
    const h = H(), g = G0();
    if (!g) return;
    const a = t.dataset.qx, id = t.dataset.qid;
    if (a === 'open') return open();
    if (a === 'track') { g.questTrack = id; await save(g); const q = find(g, id); if (q && q.area && !(h.isGod && h.isGod(g))) { const S = h.S; if (h.desk && h.desk()) S.ta = 'map'; else S.mt = 'map'; S.dashKey = null; refresh(); } return; }
    if (a === 'accept') return save(g, [accept(g, id).line]);
    if (a === 'decline') return save(g, [decline(g, id).line]);
    if (a === 'withdraw') { const q = find(g, id); if (q) { g.quests = all(g).filter(x => x !== q); } return save(g, q ? ['The offer of ' + q.title + ' is withdrawn.'] : []); }
    if (a === 'done') return save(g, [done(g, id).line]);
    if (a === 'fail') return save(g, [fail(g, id).line]);
    if (a === 'signup' || a === 'offerjob') {
      const b = board(g), j = b && b.jobs[+t.dataset.qjob];
      if (!j) return;
      const town = b.town || '';
      const r = offer(g, { title: j.title, giver: j.giver, hook: j.hook || j.pitch, level: j.level, chapter: j.chapter, from: 'board', steps: a === 'signup' ? ['Set out on the job'] : [] /* Claude Duet, 2026-12-26 (fresh tester): "Leave The Green Room and take on the job" read wrong when the party signed up from Floor 1; this works anywhere */ }, { accept: a === 'signup' });
      return save(g, [r.line]);
    }
    if (a === 'go') {
      const q = find(g, id), S = h.S;
      if (!q || !S || S.busy) return;
      if (g.dm && g.dm.type === 'ai') {
        const who = (document.getElementById('who') || {}).value || S.who || ((g.chars || []).find(c => c.human) || (g.chars || [])[0] || {}).name;
        if (!who) return;
        S.who = who; S.chain = 0;
        if (h.desk && !h.desk()) { S.mt = 'story'; S.dashKey = null; }
        await h.post('act', who, 'Take the job: ' + q.title);
        try { if (h.aiChars && h.aiChars().length) await h.aiParty(); } catch (e) {}
        await h.aiDM();
        await jobBegun(q.title);
      } else { const el = document.getElementById('act'); if (el) { el.value = 'Take the job: ' + q.title; el.focus(); } }
      return;
    }
    if (a === 'new') {
      const v = x => ((document.getElementById(x) || {}).value || '').trim();
      if (!v('qxT')) { try { h.note('Give the quest a name first.'); } catch (e) {} return; }
      const r = offer(g, { title: v('qxT'), giver: v('qxG'), area: v('qxA'), reward: v('qxR'), steps: v('qxS').split('\n').map(s => s.trim()).filter(Boolean), from: 'dm' }, {});
      return save(g, [r.line]);
    }
  }
  /* Claude Duet, 2026-12-22 (playtest round 6): a board job's first step, "Leave <town> and take on the job", stayed
     unchecked after the party set out on it (the DM never sends a step for it). Once the job's turn has run, tick it. */
  async function jobBegun(title) {
    const h = W.gocHost || {}, S = h.S || {};
    for (let i = 0; i < 300 && S.busy; i++) await new Promise(r => setTimeout(r, 100));
    const g = h.G && h.G(); if (!g) return;
    const q = find(g, title); if (!q || q.state !== 'active') return;
    const st = (q.steps || []).find(x => !x.done && /^(leave .* and take on the job|set out on the job)$/i.test(x.t));
    if (!st) return;
    const r = step(g, { quest: q.id, done: st.t });
    await save(g, r && r.line ? [r.line] : []);
  }
  document.addEventListener('click', ev => {
    const b = ev.target && ev.target.closest && ev.target.closest('.optchips button');
    const m = b && /^take the job: (.+)$/i.exec((b.textContent || '').trim());
    if (m) setTimeout(() => jobBegun(m[1]).catch(() => {}), 300);
  }, true);
  document.addEventListener('click', ev => {
    const t = ev.target && ev.target.closest && ev.target.closest('[data-qx]');
    if (!t) return;
    ev.preventDefault();
    tap(t).catch(() => {});
  });

  const CSS = `.qx-tab h3.qx-h{margin:10px 0 6px;font-size:15px}.qx-tab h3.qx-h:first-child{margin-top:0}
.qx{margin-bottom:8px}.qx.trk{box-shadow:inset 3px 0 0 var(--acc)}.qx.offered{border-color:var(--acc)}.qx.done,.qx.failed,.qx.declined{opacity:.8}
.qx-meta{font-size:13px;margin-top:2px}.qx-hook{margin:6px 0;font-size:14px}.qx-steps{margin:6px 0 4px;padding-left:22px;font-size:14px}.qx-steps li.done{opacity:.65;text-decoration:line-through}
.qx-rw{font-size:13.5px;margin-top:4px}.qx-btns{gap:6px;margin-top:8px;flex-wrap:wrap}.qx-past summary,.qx-new summary{cursor:pointer;font-weight:600;padding:4px 0}
.qx-strip{display:flex;align-items:center;gap:8px;margin:0 0 6px;font-size:13.5px}.qx-strip>span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`;
  try { const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); } catch (e) {}

  W.gocQuests = { all, list, find, offer, accept, decline, done, fail, step, apply, line, markers, tracked, nextStep, count, html, mapStrip, open, board, norm, FROM, STATES };
})();
