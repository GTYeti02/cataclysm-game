/* God of the Cataclysm: the battle scene (Claude Duet, 2026-12-13).
   Jonathan asked for the battle grid to give way to a small pixel scene: the party on the left, the enemies on the
   right, and pixel animations for who attacks whom, with the story feed doing the telling.
   index.html calls:
     gocScene.fill(el, data)     draw or update the scene; data = {gid, turn, party:[{n,hp,max,img,svg}], foes:[{n}], log}
     gocScene.log(entries, ctx)  new log entries -> attack, heal and knock-down animations (ctx is index.html's fxCtx())
     gocScene.active()           true while the scene is on screen (app/fx.js then skips its own pop-up)
   Foe hit points come from the Table DM's saved fight (read only) and, failing that, from the narration.
   Owned by Claude Duet. Enemy sprites are original 16x16 pixel figures, coloured per family. */
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hash = s => { let h = 7; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h); };
  const spd = () => { try { const v = +(window.gocSpeed && window.gocSpeed()); return v >= 1 ? v : 1; } catch (e) { return 1; } };
  const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches || localStorage.getItem('goc-fx') === 'off'; } catch (e) { return false; } };

  /* ---------- enemy sprites ---------- */
  // a body, b shade, c light, e eye, k cloth or core, w metal. Each figure faces the party (left).
  const T = {
    goblin: ['................', '................', '.....cccccc.....', '..a.caaaaaac.a..', '..aaeaaaaeaaaa..', '...aaaaaaaaaa...', '....abbbbbba....', '.....aaaaaa.....', '...kkkkkkkkkk...', '..akkkkkkkkkka..', '.wa.kkkkkkkk.a..', 'w...kkkbbkkk....', '....bbb..bbb....', '....aaa..aaa....', '...aaaa..aaaa...', '................'],
    raider: ['.....kkkkkk.....', '....kkkkkkkk....', '.....caaaac.....', '.....eaaaea.....', '.....aabbaa.....', '......aaaa......', '...kkkkkkkkkk...', '..akkkwwkkkkka..', '.wa.kkkwwkkk.a..', 'w...kkkkkkkk.a..', 'w...kkkbbkkk....', '....bbb..bbb....', '....kkk..kkk....', '....aaa..aaa....', '...aaaa..aaaa...', '................'],
    brute: ['....cccccccc....', '...caaaaaaaac...', '...aaeaaaaeaa...', '...aaaaaaaaaa...', '...abbbbbbbba...', '.aaaaaaaaaaaaaa.', 'aacaaaaaaaaaacaa', 'aaaaakkkkkkaaaaa', 'aa..akkkkkka..aa', 'aa..akkkkkka..aa', 'wa..aaaaaaaa..aa', 'ww..aaa..aaa....', 'w...aaa..aaa....', '....aaa..aaa....', '...bbbb..bbbb...', '................'],
    beast: ['................', '................', '................', '.cc.............', 'caaa............', 'aeaac...........', 'aaaaaaccccccc...', '.bbaaaaaaaaaaac.', '...aaaaaaaaaaaaa', '...aaaaaaaaaa..a', '...aa..aa.aa.aa.', '...aa..aa.aa.aa.', '...bb..bb.bb.bb.', '................', '................', '................'],
    rat: ['................', '................', '................', '................', '................', '................', '................', '..cc............', '.caaa...........', 'eaaaaacccc......', 'aaaaaaaaaaac....', '.baaaaaaaaaa..b.', '..aaaaaaaaaab.b.', '..ab.ab..ab.bb..', '................', '................'],
    robot: ['.....wwwwww.....', '.....wccccw.....', '....wweccewww...', '.....wwwwww.....', '......wkkw......', '...wwwwwwwwww...', '..wwcwwkkwwcww..', '..ww.wwkkww.ww..', '..ww.wwwwww.ww..', '..ke.wwwwww.ek..', '.....ww..ww.....', '.....ww..ww.....', '.....ww..ww.....', '....www..www....', '................', '................'],
    blob: ['................', '................', '................', '................', '................', '......cccc......', '....ccaaaacc....', '...caaaaaaaac...', '..caaeaaaaeaac..', '..aaaaaaaaaaaa..', '.aaaaabbbbaaaaa.', '.aaaaaaaaaaaaaa.', 'aaaaaaaaaaaaaaaa', 'abbbbbbbbbbbbbba', '.bbbbbbbbbbbbbb.', '................'],
    ghost: ['................', '.....cccccc.....', '....caaaaaac....', '...caaaaaaaac...', '...aaeeaaeeaa...', '...aaeeaaeeaa...', '...aaaaaaaaaa...', '...aaabbbbaaa...', '..aaaaaaaaaaaa..', '..aaaaaaaaaaaa..', '.aaaaaaaaaaaaaa.', '.aaaaaaaaaaaaaa.', '.aaa.aaaa.aaaa..', '.aa...aa...aa...', '.a.....a....a...', '................'],
    undead: ['................', '.....cccccc.....', '....cccccccc....', '....cebccbec....', '....cccccccc....', '.....cbcbcb.....', '......cccc......', '...cccccccccc...', '..c.cbcbcbc.c...', '..c.cccccccc.w..', '..c..cbcbc...w..', '.....cc..cc..w..', '.....c....c.....', '.....c....c.....', '....cc....cc....', '................'],
    bug: ['................', '................', '................', '................', '.b..........b...', '..b..aaaaa.b....', '...baaaaaaab....', '.bbaaaaaaaaabb..', 'b..aeaeaaaaaa.b.', '..baaaaaaaaab...', '.b..aaaaaaa..b..', 'b....bbbbb....b.', '................', '................', '................', '................'],
    drake: ['................', '..c.............', '.ccc.......c....', 'caaac.....cac...', 'aeaaaa...caaac..', 'aaaaaac.caaaaac.', '.bbaaaaaaaaaaac.', '...aaaaaaaaaaaaa', '....aaaaaaaaa..a', '....aaaaaaaa...a', '.....aa..aa.....', '.....aa..aa.....', '....bbb.bbb.....', '................', '................', '................'],
    plant: ['................', '......cccc......', '....ccaaaacc....', '...caaeaaeaac...', '...aaaaaaaaaa...', '....abbbbbba....', '.c...aaaaaa...c.', '.ac...akka...ca.', '..aa..akka..aa..', '...aaaakkaaaa...', '......akka......', '......akka......', '.....aakkaa.....', '....bbbbbbbb....', '...bbbbbbbbbb...', '................']
  };
  // [a, b, c, e, k, w] per family, with a second and third colouring picked by name.
  const PAL = {
    goblin: [['#5f9e3a', '#3b6b22', '#8fd062', '#ffd23f', '#6b4a2a', '#c0c8d0'], ['#8a7a3a', '#5c4f22', '#b8a862', '#ff5a3a', '#3a3a6b', '#c0c8d0'], ['#3a8a7a', '#22584c', '#62c0ac', '#fff3b0', '#6b2a2a', '#c0c8d0']],
    raider: [['#c98f6b', '#8a5a3a', '#e8b896', '#111111', '#7a2a2a', '#c0c8d0'], ['#8a5a3a', '#5a3a22', '#b07c5c', '#111111', '#2a4a6b', '#d0d8e0'], ['#e0b090', '#a07050', '#f5d0b0', '#111111', '#3a3a3a', '#c0c8d0']],
    brute: [['#7a8a5a', '#4f5c3a', '#a8b87c', '#ff3b3b', '#6b4a2a', '#8a8a8a'], ['#8a6a8a', '#5c445c', '#b896b8', '#ffd23f', '#3a2a22', '#8a8a8a'], ['#9a9aa8', '#6b6b78', '#c8c8d4', '#4ff5e6', '#3a3a4a', '#7a7a8a']],
    beast: [['#7a6a5a', '#4f443a', '#a89888', '#ff3b3b', '#000000', '#000000'], ['#5a5a66', '#3a3a44', '#8a8a96', '#ffd23f', '#000000', '#000000'], ['#a0703a', '#6b4a22', '#c89a62', '#ff8a1f', '#000000', '#000000']],
    rat: [['#7a6a6a', '#4f4444', '#a89696', '#ff3b3b', '#000000', '#000000'], ['#5a4a3a', '#3a2f22', '#8a7a62', '#ffd23f', '#000000', '#000000']],
    robot: [['#7f93a8', '#4a5a6b', '#c6d4e0', '#4ff5e6', '#ff3b3b', '#7f93a8'], ['#a8927f', '#6b5a4a', '#e0d0c0', '#ffd23f', '#4ff5e6', '#a8927f'], ['#5a6b5a', '#3a4a3a', '#8aa88a', '#ff3b3b', '#ffd23f', '#5a6b5a']],
    blob: [['#5ccf2a', '#2a8c1c', '#b8f53d', '#0f4210', '#000000', '#000000'], ['#b07cff', '#7a3ad6', '#e7d1ff', '#150622', '#000000', '#000000'], ['#ff8a5c', '#c94a2a', '#ffc4a8', '#3d0208', '#000000', '#000000']],
    ghost: [['#c9f6ff', '#6fd8ff', '#ffffff', '#123f7a', '#000000', '#000000'], ['#e7d1ff', '#b07cff', '#ffffff', '#3f1673', '#000000', '#000000'], ['#b8ffcf', '#4fe39a', '#effff2', '#0b4a33', '#000000', '#000000']],
    undead: [['#d8d0b8', '#8a8270', '#e8e0c8', '#ff3b3b', '#000000', '#8a8a8a'], ['#c8d0c0', '#7a8a78', '#e0e8d8', '#4ff5e6', '#000000', '#8a8a8a']],
    bug: [['#3a3a4a', '#1a1a22', '#6b6b7a', '#ff3b3b', '#000000', '#000000'], ['#6b4a22', '#3a2810', '#a0703a', '#ffd23f', '#000000', '#000000'], ['#2a6b3a', '#123322', '#4fb34a', '#ff8a1f', '#000000', '#000000']],
    drake: [['#c94a2a', '#7a2a14', '#ff8a5c', '#ffd23f', '#000000', '#000000'], ['#2a7a8a', '#14485a', '#5cc8d8', '#ffd23f', '#000000', '#000000'], ['#5a8a2a', '#345a14', '#8ac85c', '#ff3b3b', '#000000', '#000000']],
    plant: [['#4fb34a', '#2a6e3a', '#9ae67a', '#ff3b3b', '#6b4a2a', '#000000'], ['#8a5ab0', '#5a3a7a', '#c49ae6', '#ffd23f', '#4a3a22', '#000000']]
  };
  const FAMILY = [
    [/drake|dragon|wyrm|wyvern|lizard|salamander|basilisk/i, 'drake'],
    [/robot|drone|\bbot\b|mech|construct|turret|sentry|android|machine|automaton|droid/i, 'robot'],
    [/golem|ogre|troll|\bgiant\b(?! (?:spider|rat|beetle|centipede|wasp))|brute|hulk|behemoth|juggernaut|minotaur/i, 'brute'],
    [/skeleton|zombie|ghoul|undead|lich|mummy|bone|corpse|revenant|husk|walker|jiangshi|hollow/i, 'undead'],
    [/ghost|spirit|wraith|specter|spectre|shade|phantom|wisp|soul|banshee|haunt|bride|weeping/i, 'ghost'],
    [/slime|ooze|blob|jelly|pudding|swarm|mold|sludge/i, 'blob'],
    [/\brats?\b|mouse|mice\b|vermin|ferret|weasel|\bbats?\b/i, 'rat'],
    [/spider|beetle|scorpion|centipede|insect|\bbug|wasp|\bants?\b|mantis|crawler|\bticks?\b|leech|roach|locust|mosquito|\bfly\b|flies\b|hornet|moth\b|moths\b|\bworms?\b|grub|larva/i, 'bug'],
    [/wolf|hound|dog|boar|beast|bear|\bcats?\b|panther|tiger|\bapes?\b|serpent|snake|crab|hyena|jackal|stag|horse|bull|\box\b|lion|tusk|crow|raven|hawk|vulture|owl\b|bird|fox\b|rabbit|hare\b/i, 'beast'],
    [/plant|vine|shroom|mushroom|fungus|treant|thorn|blight|bloom|root|herb/i, 'plant'],
    [/goblin|kobold|\bimps?\b|gremlin|sprite|\bhob/i, 'goblin']
  ];
  const famOf = n => { const s = String(n || '').replace(/\s+\d+$/, ''); for (const [re, f] of FAMILY) if (re.test(s)) return f; return 'raider'; };
  const OUT = '#0b0b12', mon = {};
  function foeURL(name) {
    const base = String(name || 'Foe').replace(/\s+\d+$/, '');
    if (mon[base] !== undefined) return mon[base];
    let url = null;
    try {
      const f = famOf(base), rows = T[f], pals = PAL[f], pal = pals[hash(base) % pals.length], K = { a: 0, b: 1, c: 2, e: 3, k: 4, w: 5 };
      const cv = document.createElement('canvas'); cv.width = 18; cv.height = 18; const x = cv.getContext('2d');
      const at = (i, j) => j >= 0 && j < 16 && i >= 0 && i < 16 && rows[j][i] !== '.';
      for (let j = -1; j <= 16; j++) for (let i = -1; i <= 16; i++) {
        if (at(i, j)) { x.fillStyle = pal[K[rows[j][i]]] || pal[0]; x.fillRect(i + 1, j + 1, 1, 1); }
        else if (at(i - 1, j) || at(i + 1, j) || at(i, j - 1) || at(i, j + 1)) { x.fillStyle = OUT; x.fillRect(i + 1, j + 1, 1, 1); }
      }
      url = cv.toDataURL('image/png');
    } catch (e) { url = null; }
    mon[base] = url; return url;
  }

  /* ---------- styles ---------- */
  function css() {
    if (document.getElementById('gsccss')) return;
    const st = document.createElement('style'); st.id = 'gsccss';
    st.textContent = `.gsc{margin:4px 8px 2px;border:1px solid var(--line);border-radius:14px;background:radial-gradient(ellipse at 50% 135%,#3a2a4a 0%,#141a26 62%,#0d111a 100%);overflow:hidden;position:relative}
.gsch{display:flex;align-items:center;gap:6px;padding:2px 4px 0 10px;font-size:13px;color:#cbd5e1}.gsch b{color:#fff;font-weight:700}.gsch .gscl{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gsch button{background:none;border:none;color:#cbd5e1;font-size:15px;min-width:36px;min-height:36px;border-radius:10px;padding:0 6px}.gsch button[aria-pressed=true]{color:#facc15}
.gscf{position:relative;height:clamp(118px,17vh,170px);display:flex;align-items:flex-end;justify-content:space-between;padding:0 8px 6px}
.gscf::after{content:'';position:absolute;left:0;right:0;bottom:0;height:22px;background:repeating-linear-gradient(90deg,#ffffff08 0 6px,#0000 6px 12px),linear-gradient(#0000,#00000055);pointer-events:none}
.gscs{display:flex;align-items:flex-end;gap:4px;max-width:47%;position:relative;z-index:1}.gscs.r{flex-direction:row-reverse}
.gu{position:relative;display:flex;flex-direction:column;align-items:center;width:var(--uw,54px);flex:0 1 var(--uw,54px);min-width:22px;transition:opacity .4s,filter .4s}
.gu .gsp{position:relative;width:100%;display:flex;justify-content:center;align-items:flex-end;height:calc(var(--uw,54px)*1.5)}
.gu .gsp img,.gu .gsp svg{width:100%;height:100%;object-fit:contain;object-position:bottom;image-rendering:pixelated;image-rendering:crisp-edges;filter:drop-shadow(0 2px 0 #0009)}
.gu.foe .gsp{height:var(--uw,54px)}.gu.foe.big .gsp{height:calc(var(--uw,54px)*1.25)}
.gu .gsp svg rect:first-of-type{display:none}
.gu .ghp{width:88%;height:5px;border-radius:3px;background:#0008;margin-top:3px;overflow:hidden;box-shadow:0 0 0 1px #0006}.gu .ghp b{display:block;height:100%;background:#4ade80;transition:width .5s}.gu.foe .ghp b{background:#f87171}.gu .ghp b.lo{background:#facc15}.gu .ghp b.cr{background:#ef4444}
.gu .gnm{font-size:10.5px;line-height:1.15;color:#e2e8f0;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px}
.gu.now .gnm{color:#facc15;font-weight:700}.gu.now::before{content:'';position:absolute;top:-9px;left:50%;margin-left:-5px;border:5px solid transparent;border-top:7px solid #facc15;animation:gscbob 1s ease-in-out infinite}
@keyframes gscbob{50%{transform:translateY(3px)}}
.gu.down{opacity:.45;filter:grayscale(1)}.gu.down .gsp{transform:scale(.8) rotate(-90deg);transform-origin:50% 75%}.gu.foe.down{opacity:.22}.gu.foe.down .gsp{transform:scale(.8) rotate(90deg)}.gu.down::before{display:none}
.gu .gfl{position:absolute;left:50%;top:10%;transform:translateX(-50%);font:900 15px/1 ui-monospace,Menlo,Consolas,monospace;color:#ff6b6b;text-shadow:2px 2px 0 #000,-1px -1px 0 #000;pointer-events:none;white-space:nowrap;z-index:4;animation:gscfl 1s ease-out forwards}
.gu .gfl.miss{color:#9fb4ff}.gu .gfl.crit{color:#ffd23f;font-size:18px}.gu .gfl.heal{color:#4ade80}
@keyframes gscfl{0%{opacity:0;transform:translate(-50%,6px) scale(1.6)}15%{opacity:1;transform:translate(-50%,0) scale(1)}100%{opacity:0;transform:translate(-50%,-26px)}}
.gu.flash .gsp{animation:gscflash .32s steps(2)}@keyframes gscflash{50%{filter:brightness(3) saturate(0)}}
.gu.shake{animation:gscsh .3s steps(4)}@keyframes gscsh{25%{transform:translateX(-3px)}50%{transform:translateX(3px)}75%{transform:translateX(-2px)}}
.gscc{position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated;image-rendering:crisp-edges;pointer-events:none;z-index:3}
.gscmsg{position:absolute;left:0;right:0;top:4px;text-align:center;font:800 12px/1.2 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.06em;color:#fff;text-shadow:1px 1px 0 #000;z-index:4;pointer-events:none;opacity:0;transition:opacity .2s}.gscmsg.on{opacity:1}
.gsc.mini .gscf{height:64px}.gsc.mini .gnm{display:none}
@media (min-width:900px){.gscf{height:170px}.gscs{gap:10px}}
@media (prefers-reduced-motion:reduce){.gu.now::before,.gu .gfl{animation:none}}`;
    document.head.appendChild(st);
  }

  /* ---------- foe hit points ---------- */
  const maxSeen = {};
  function tdmHP(names) {
    const out = {};
    try {
      const o = JSON.parse(localStorage.getItem('goc-tdm-state') || '{}'); let best = null, bestN = 0;
      for (const k in o) { const pack = o[k] && o[k].combat && o[k].combat.pack; if (!Array.isArray(pack)) continue; const n = pack.filter(m => names.includes(m.name)).length; if (n > bestN) { bestN = n; best = pack; } }
      if (best) for (const m of best) out[m.name] = { hp: Math.max(0, +m.hp || 0), max: +m.max || 0 };
    } catch (e) {}
    return out;
  }
  function logHP(names, log) {
    const out = {};
    for (const e of (log || []).slice(-60)) {
      if (e.k !== 'dm') continue; const t = String(e.text || '');
      for (const n of names) {
        const q = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const m = t.match(new RegExp(q + ' still has (\\d+) hit points?'));
        if (m) out[n] = { hp: +m[1] };
        if (new RegExp(q + ' (drops|falls|is defeated|is slain|dies|collapses)').test(t) || new RegExp(q + '[^.]* (?:are|lie) (?:both |all )?(?:down|dead|defeated)\\b').test(t)) out[n] = { hp: 0 };
      }
    }
    return out;
  }

  /* ---------- the scene ---------- */
  let root = null, key = '', last = null, fightAt = 0, holdT = 0;
  function unitHTML(u, foe, size) {
    const pic = foe ? (foeURL(u.n) ? `<img src="${foeURL(u.n)}" alt="">` : '') : (u.img ? `<img src="${esc(u.img)}" alt="">` : (u.svg || ''));
    return `<div class="gu ${foe ? 'foe' : 'pc'}${foe && famOf(u.n) === 'brute' ? ' big' : ''}" data-gu="${esc(u.n)}" style="--uw:${size}px" title="${esc(u.n)}"><div class="gsp">${pic}</div><i class="ghp"><b></b></i><span class="gnm">${esc(u.n)}</span></div>`;
  }
  function sizeFor(n, foe) { const w = (root && root.clientWidth) || 360, side = w * 0.46; return Math.max(22, Math.min(foe ? 58 : 54, Math.floor(side / Math.max(1, n)) - 4)); }
  function fill(el, d) {
    if (!el || !d) return;
    css();
    const names = d.party.map(u => u.n).concat(['|'], d.foes.map(u => u.n)).join(',') + '|' + (d.gid || '');
    if (!root || !el.contains(root) || key !== names) {
      el.innerHTML = `<div class="gsc${d.mini ? ' mini' : ''}" id="gscene" role="img" aria-label="Battle: ${esc(d.party.map(u => u.n).join(', '))} against ${esc(d.foes.map(u => u.n).join(', '))}"><div class="gsch"><span class="gscl">⚔️ <span class="gsct"></span></span><button data-gscdice aria-label="Show dice rolls in the story" title="Show dice rolls in the story">🎲</button><button data-gscgrid aria-label="Show the battle grid" title="Show the battle grid">▦</button><button data-gscmini aria-label="Make the scene smaller" title="Make the scene smaller">▾</button></div><div class="gscf"><div class="gscs l"></div><canvas class="gscc"></canvas><div class="gscmsg"></div><div class="gscs r"></div></div></div>`;
      root = el.querySelector('.gsc'); key = names;
      root.querySelector('.gscs.l').innerHTML = d.party.map(u => unitHTML(u, false, sizeFor(d.party.length, false))).join('');
      root.querySelector('.gscs.r').innerHTML = d.foes.map(u => unitHTML(u, true, sizeFor(d.foes.length, true))).join('');
    }
    root.classList.toggle('mini', !!d.mini);
    const fh = Object.assign({}, logHP(d.foes.map(u => u.n), d.log), tdmHP(d.foes.map(u => u.n)));
    const set = (u, foe) => {
      const box = root.querySelector(`.gu[data-gu="${CSS.escape(u.n)}"]`); if (!box) return;
      let hp = u.hp, max = u.max;
      if (foe) { const h = fh[u.n]; const k = (d.gid || '') + '|' + u.n; if (h && h.max) maxSeen[k] = h.max; if (h && h.hp > (maxSeen[k] || 0)) maxSeen[k] = h.hp; hp = h ? h.hp : null; max = maxSeen[k] || null; }
      const pct = hp == null || !max ? 100 : Math.max(0, Math.min(100, Math.round(100 * hp / max)));
      const b = box.querySelector('.ghp b'); b.style.width = pct + '%'; b.className = pct <= 25 ? 'cr' : pct <= 50 ? 'lo' : '';
      box.classList.toggle('down', hp != null && hp <= 0); box.classList.toggle('now', d.turn === u.n);
      box.title = u.n + (hp != null ? ': ' + Math.max(0, hp) + (max ? '/' + max : '') + ' HP' : '');
    };
    d.party.forEach(u => set(u, false)); d.foes.forEach(u => set(u, true));
    const t = root.querySelector('.gsct'); const txt = d.turn ? `<b>${esc(d.turn)}</b>'s turn` : 'Battle';
    if (t.innerHTML !== txt) t.innerHTML = txt;
    const db = root.querySelector('[data-gscdice]'); db.setAttribute('aria-pressed', d.dice ? 'true' : 'false');
    const mb = root.querySelector('[data-gscmini]'); mb.textContent = d.mini ? '▸' : '▾'; mb.setAttribute('aria-label', d.mini ? 'Make the scene bigger' : 'Make the scene smaller');
    last = d; fightAt = Date.now(); if (holdT) { clearTimeout(holdT); holdT = 0; }
  }
  /* The fight can end in the same update as its last blows. hold() keeps the scene up, marked "Battle over",
     until those blows have played, then hands the slot back (done() re-renders it). */
  function hold(el, done) {
    try {
      if (!root || !el || !el.contains(root) || !last) return false;
      const k = spd(), min = 1600 / k, cap = 9000 / k, since = Date.now() - fightAt;
      if (since > cap || (since > min && !busy && !queue.length)) { root = null; key = ''; return false; }
      const t = root.querySelector('.gsct'); if (t && t.textContent !== 'Battle over') t.textContent = 'Battle over';
      root.querySelectorAll('.gu.now').forEach(u => u.classList.remove('now'));
      if (!holdT) holdT = setTimeout(function tick() { holdT = 0; const s = Date.now() - fightAt; if (s > cap || (s > min && !busy && !queue.length)) { root = null; key = ''; try { done && done(); } catch (e) {} } else holdT = setTimeout(tick, 300); }, 300);
      return true;
    } catch (e) { return false; }
  }
  /* the host says whether this game's fights use the scene (so app/fx.js keeps its pop-up away) */
  function owns() { try { return active() || !!(window.gocScene.on && window.gocScene.on()); } catch (e) { return false; } }
  async function ready() { for (let i = 0; i < 10 && !active(); i++) await wait(100); return active(); }
  function active() { try { return !!(root && document.body.contains(root) && root.offsetParent !== null && document.visibilityState !== 'hidden'); } catch (e) { return false; } }

  /* ---------- reading the story for animations ---------- */
  const seen = {};
  function eventsOf(text, names) {
    const out = [], esc2 = n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const N = names.slice().sort((a, b) => b.length - a.length).map(esc2).join('|');
    if (!N) return out;
    const sents = String(text || '').split(/(?<=[.!?])\s+/);
    const reAtk = new RegExp('^(' + N + ")(?:'s ([A-Z][\\w' -]{1,30}?))? (hits|lands a critical hit on|critically hits|crits|misses|strikes|answers with [\\w ]+?:) (?:the )?(" + N + ')?(?:.*?\\bfor (\\d+))?', '');
    const reHeal = new RegExp('(' + N + ')(?: regains |: \\1 regains | catches a Second Wind and regains )(\\d+)');
    const reDrop = new RegExp('^(' + N + ') (drops|falls|is defeated|is slain|dies|collapses)');
    for (const s of sents) {
      let m = s.match(reAtk);
      if (m) {
        const verb = m[3];
        if (/^answers/.test(verb)) continue;
        out.push({ k: 'atk', who: m[1], spell: m[2] || '', target: m[4] || null, hit: verb !== 'misses', crit: /critical|crit/.test(verb), dmg: m[5] ? +m[5] : null, text: s });
        continue;
      }
      m = s.match(reHeal); if (m) { out.push({ k: 'heal', who: m[1], amt: +m[2] }); continue; }
      m = s.match(reDrop); if (m) { out.push({ k: 'drop', who: m[1] }); continue; }
      if (/ (?:are|lie) (?:both |all )?(?:down|dead|defeated)\b/.test(s)) names.filter(n => s.includes(n)).forEach(n => out.push({ k: 'drop', who: n }));
    }
    return out;
  }

  /* ---------- animation ---------- */
  const queue = []; let busy = false;
  const wait = ms => new Promise(r => setTimeout(r, ms));
  function unit(n) { return n && root ? root.querySelector(`.gu[data-gu="${CSS.escape(n)}"]`) : null; }
  function centre(el) { const a = el.querySelector('.gsp').getBoundingClientRect(), f = root.querySelector('.gscf').getBoundingClientRect(); return [a.left - f.left + a.width / 2, a.top - f.top + a.height * 0.5]; }
  function pop(el, text, cls) { const s = document.createElement('span'); s.className = 'gfl ' + (cls || ''); s.textContent = text; el.appendChild(s); setTimeout(() => s.remove(), 1100); }
  function bump(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), 400); }
  const P = 3;
  function canvas() { const cv = root.querySelector('.gscc'), r = cv.getBoundingClientRect(); cv.width = Math.max(40, Math.round(r.width / P)); cv.height = Math.max(20, Math.round(r.height / P)); const x = cv.getContext('2d'); x.imageSmoothingEnabled = false; return [cv, x]; }
  function frames(ms, draw) {
    return new Promise(res => {
      const [cv, x] = canvas(), t0 = performance.now();
      const step = now => { const t = Math.min(1, (now - t0) / ms); x.clearRect(0, 0, cv.width, cv.height); try { draw(x, t); } catch (e) {} if (t < 1 && root) requestAnimationFrame(step); else { x.clearRect(0, 0, cv.width, cv.height); res(); } };
      requestAnimationFrame(step);
    });
  }
  const px = (x, X, Y, c, w, h) => { x.fillStyle = c; x.fillRect(Math.round(X), Math.round(Y), w || 1, h || 1); };
  const FXP = { fire: ['#fff3b0', '#ffd23f', '#ff8a1f', '#e0341b'], cold: ['#ffffff', '#c9f6ff', '#6fd8ff', '#2a8fd6'], steel: ['#ffffff', '#e6edf5', '#b8c4d1', '#7a8899'], blood: ['#ffd0d0', '#ff6b6b', '#e01b2e', '#8c0a1a'], gold: ['#fffbe0', '#ffe066', '#f5b82e', '#c2841a'], force: ['#ffffff', '#ffc7f7', '#ff6fe0', '#b52bc7'] };
  function styleOf(ctx, a) {
    try { if (window.gocFX && gocFX.test && gocFX.test.style) { const s = gocFX.test.style(ctx || {}, a.who, (a.spell ? a.spell + ' ' : '') + a.text); if (s) return s; } } catch (e) {}
    return a.spell ? { type: 'spell', pal: FXP.force, shape: 'orb' } : { type: 'melee', pal: FXP.steel };
  }
  async function playAtk(ctx, a) {
    const A = unit(a.who);
    let B = unit(a.target);
    if (!B && last) { const other = last.party.some(u => u.n === a.who) ? last.foes : last.party; const o = other.find(u => { const el = unit(u.n); return el && !el.classList.contains('down'); }); B = o ? unit(o.n) : null; }
    if (!A || !B) return;
    const sp = spd(), fast = sp >= 4, k = 1 / sp;
    const pa = centre(A), pb = centre(B), st = styleOf(ctx, a), pal = (st.pal && st.pal.length ? st.pal : FXP.steel);
    const msg = root.querySelector('.gscmsg');
    if (!fast) { msg.textContent = (a.spell ? a.who + ': ' + a.spell : a.who + ' → ' + (B.dataset.gu || '')); msg.classList.add('on'); }
    const dx = pb[0] - pa[0];
    if (st.type === 'melee' && !fast) {
      const g = A.querySelector('.gsp'); g.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${Math.round(dx * 0.42)}px)` }, { transform: 'translateX(0)' }], { duration: 420 * k, easing: 'ease-in-out' });
      await wait(200 * k);
      await frames(220 * k, (x, t) => { const cx = pb[0] / P, cy = pb[1] / P, n = 12; for (let i = 0; i < n * t; i++) { const ang = -2.2 + i * 2.6 / n; px(x, cx - (dx > 0 ? 3 : -3) + Math.cos(ang) * 8 * (dx > 0 ? 1 : -1), cy + Math.sin(ang) * 8, pal[i > n * t - 3 ? 0 : 2], 2, 1); } });
    } else if (!fast) {
      const hist = [], ms = st.type === 'proj' && st.kind === 'bullet' ? 200 : 420;
      if (st.type === 'proj') { A.querySelector('.gsp').animate([{ transform: 'translateX(0)' }, { transform: `translateX(${dx > 0 ? -4 : 4}px)` }, { transform: 'translateX(0)' }], { duration: 200 * k }); }
      const end = a.hit ? pb : [pb[0] + (dx > 0 ? 18 : -18), pb[1] - 14];
      await frames(ms * k, (x, t) => {
        const X = (pa[0] + (end[0] - pa[0]) * t) / P, Y = (pa[1] + (end[1] - pa[1]) * t) / P - Math.sin(t * Math.PI) * (st.kind === 'arrow' ? 5 : st.shape === 'glob' ? 8 : 2);
        hist.push([X, Y]); if (hist.length > 8) hist.shift();
        hist.forEach((q, i) => px(x, q[0], q[1], pal[Math.min(pal.length - 1, 3 - Math.floor(i / 3))] || pal[0], 1, 1));
        if (st.type === 'spell') { px(x, X - 2, Y - 1, pal[2] || pal[0], 4, 3); px(x, X - 1, Y - 2, pal[1] || pal[0], 3, 5); px(x, X, Y - 1, pal[0], 1, 1); }
        else if (st.kind === 'bullet') { px(x, X - 4, Y, pal[1] || '#fff', 4, 1); px(x, X, Y, '#ffffff', 1, 1); }
        else { px(x, X - 3, Y, '#c2a070', 4, 1); px(x, X + (dx > 0 ? 1 : -2), Y - 1, '#e6edf5', 2, 3); }
      });
    }
    if (a.hit) {
      bump(B, 'flash'); if (a.crit) bump(root, 'shake'); bump(B, 'shake');
      pop(B, a.crit ? 'CRIT' + (a.dmg ? ' -' + a.dmg : '!') : a.dmg ? '-' + a.dmg : 'HIT', a.crit ? 'crit' : '');
      if (!fast) await frames(260 * k, (x, t) => { const cx = pb[0] / P, cy = pb[1] / P, n = a.crit ? 20 : 12, R = (a.crit ? 12 : 8) * t; for (let i = 0; i < n; i++) { const ang = i * 6.283 / n; px(x, cx + Math.cos(ang) * R, cy + Math.sin(ang) * R * .8, (a.crit ? FXP.gold : pal)[Math.min(3, Math.floor(t * 4))] || pal[0], t < .5 ? 2 : 1, t < .5 ? 2 : 1); } });
    } else {
      B.querySelector('.gsp').animate([{ transform: 'translate(0,0)' }, { transform: `translate(${dx > 0 ? 10 : -10}px,-6px)` }, { transform: 'translate(0,0)' }], { duration: 320 * k });
      pop(B, 'MISS', 'miss');
    }
    await wait((fast ? 120 : 260) * k);
    msg.classList.remove('on');
  }
  async function pump() { if (busy) return; busy = true; try { while (queue.length) { const j = queue.shift(); try { await j(); } catch (e) {} } } finally { busy = false; } }
  function push(j) { if (queue.length > 8) queue.splice(0, queue.length - 6); queue.push(j); pump(); }

  window.gocScene = {
    fill, active, owns, hold, famOf,
    log(entries, ctx) {
      try {
        if (!ctx || !ctx.gid || !Array.isArray(entries) || !entries.length) return;
        const newest = entries[entries.length - 1].ts || 0;
        if (!(ctx.gid in seen)) { seen[ctx.gid] = newest; return; }
        const fresh = entries.filter(e => (e.ts || 0) > seen[ctx.gid]); seen[ctx.gid] = Math.max(seen[ctx.gid], newest);
        if (!fresh.length || calm() || !owns()) return;
        const names = last ? last.party.map(u => u.n).concat(last.foes.map(u => u.n)) : [];
        const evs = []; fresh.filter(e => e.k === 'dm').forEach(e => eventsOf(e.text, names).forEach(v => evs.push(v)));
        for (const v of evs.slice(-10)) {
          if (v.k === 'atk') push(async () => { if (await ready()) await playAtk(ctx, v); });
          else if (v.k === 'heal') push(async () => { await ready(); const u = unit(v.who); if (u) { pop(u, '+' + v.amt, 'heal'); await wait(300 / spd()); } });
          else if (v.k === 'drop') push(async () => { await ready(); const u = unit(v.who); if (u) { u.classList.add('down'); await wait(250 / spd()); } });
        }
      } catch (e) {}
    },
    test: { eventsOf, famOf }
  };
})();
