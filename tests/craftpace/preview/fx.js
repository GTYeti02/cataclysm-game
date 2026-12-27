/* God of the Cataclysm: pixel-art combat and equip animations (Claude, 2026-12-12).
   Owned by Claude. index.html calls two hooks and passes everything it needs, so this file never reaches into the
   sprite code (Claude Duet owns the HD sprites; whatever pxSVG draws is what appears here):
     gocFX.log(entries, ctx)          new log entries -> attack / spell / projectile animations
     gocFX.equip(ctx, item, slot, on) equip or unequip flourish
   ctx = {chars, sprite(c), weapon(c), kind(t), cls(c), magic(t), icon(t)}
   Motifs follow Grok's art: Sin weapons by sin colour, Cultivator qi in gold, Machine Age tech in neon cyan,
   Primal spirits in jade. Effects are drawn on a low-resolution canvas and scaled up with crisp pixels. */
(function () {
  'use strict';
  const P = 3;                                   // screen pixels per art pixel
  const reduce = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches || localStorage.getItem('goc-fx') === 'off' || (window.gocSpeed && +window.gocSpeed() >= 4) || !!(window.gocScene && window.gocScene.active()); } catch (e) { return false; } }; // Claude Duet, 2026-12-13: the battle scene (app/scene.js) animates fights in place, so no pop-up while it shows
  const seen = {}; let started = {};             // per game: newest timestamp already shown
  const queue = []; let busy = false;

  /* ---------- palettes ---------- */
  const FX = {
    fire: ['#fff3b0', '#ffd23f', '#ff8a1f', '#e0341b', '#7a1408'],
    cold: ['#ffffff', '#c9f6ff', '#6fd8ff', '#2a8fd6', '#123f7a'],
    lightning: ['#ffffff', '#fdfd96', '#b5f2ff', '#58c7ff', '#2b4ad1'],
    necrotic: ['#e7d1ff', '#b07cff', '#7a3ad6', '#3f1673', '#150622'],
    radiant: ['#ffffff', '#fff7c2', '#ffe066', '#f5b82e', '#a8641a'],
    acid: ['#f3ffb0', '#b8f53d', '#5ccf2a', '#2a8c1c', '#0f4210'],
    poison: ['#e6ffd0', '#9ae67a', '#4fb34a', '#2a6e3a', '#123322'],
    force: ['#ffffff', '#ffc7f7', '#ff6fe0', '#b52bc7', '#4f1263'],
    psychic: ['#ffffff', '#ffd1ec', '#ff8fd0', '#d14fa0', '#5c1b4a'],
    thunder: ['#ffffff', '#d9e3ff', '#9fb4ff', '#5d6fd6', '#26307a'],
    qi: ['#fffbe0', '#ffe9a3', '#ffcf4a', '#e09a1a', '#7a4a0a'],
    tech: ['#ffffff', '#c6fff9', '#4ff5e6', '#12b3c9', '#0a4f66'],
    jade: ['#effff2', '#b8ffcf', '#4fe39a', '#1f9c66', '#0b4a33'],
    blood: ['#ffd0d0', '#ff6b6b', '#e01b2e', '#8c0a1a', '#3d0208'],
    steel: ['#ffffff', '#e6edf5', '#b8c4d1', '#7a8899', '#3a4452'],
    gold: ['#fffbe0', '#ffe066', '#f5b82e', '#c2841a', '#6b4208']
  };
  const SIN = { wrath: 'fire', gluttony: 'acid', sloth: 'thunder', envy: 'jade', pride: 'radiant', lust: 'psychic', greed: 'gold' };
  const SPELLS = [
    [/fire ?bolt|fireball|scorching|burning hands|flame|inferno|hellish|immolat|fire/i, 'fire', 'orb'],
    [/ray of frost|ice|frost|cold|cone of cold|ice spear|ice knife/i, 'cold', 'shards'],
    [/lightning|shocking|witch ?bolt|call lightning|chain lightning|storm/i, 'lightning', 'zap'],
    [/chill touch|toll the dead|necrotic|blight|inflict|vampiric|finger of death/i, 'necrotic', 'wisp'],
    [/sacred flame|guiding bolt|radiant|dawn|sunbeam|smite/i, 'radiant', 'beam'],
    [/acid|melf/i, 'acid', 'glob'],
    [/poison|toxic|venom/i, 'poison', 'cloud'],
    [/eldritch blast|magic missile|force|arcane/i, 'force', 'missiles'],
    [/vicious mockery|psychic|mind/i, 'psychic', 'waves'],
    [/thunder|shatter|booming/i, 'thunder', 'rings'],
    [/qi|palm|sword intent|dao|cultivat/i, 'qi', 'crescent']
  ];
  const CLASS_SPELL = { Wizard: ['force', 'missiles'], Sorcerer: ['fire', 'orb'], Warlock: ['force', 'missiles'], Cleric: ['radiant', 'beam'], Druid: ['jade', 'glob'], Bard: ['psychic', 'waves'], Cultivator: ['qi', 'crescent'], Gorger: ['necrotic', 'wisp'], Artificer: ['tech', 'zap'] };

  /* ---------- tiny pixel bitmaps ('.' = empty, digits index the palette) ---------- */
  const ARROW = ['......2.', '1111.212', '......2.'];
  const BOLT = ['.....2', '111122', '.....2'];
  const DAGGER = ['..3.', '.33.', '.22.', '.11.', '.1..'];
  const FOES = {
    beast: ['......2222..', '.....233332.', '2...23314332', '22.233333332', '.2233333332.', '..23333332..', '..2.2..2.2..', '..2.2..2.2..'],
    robot: ['...222222...', '...244442...', '...241142...', '...222222...', '..22333322..', '.2.233332.2.', '.2.233332.2.', '...22..22...', '...22..22...'],
    blob: ['....2222....', '..22333322..', '.2331331332.', '.2333333332.', '233333333332', '233333333332', '.2222222222.'],
    ghost: ['...222222...', '..23333332..', '.2314334132.', '.2333333332.', '.2333333332.', '.2332332332.', '.22.22.22.2.'],
    humanoid: ['....2222....', '...233332...', '...213312...', '....2332....', '..22333322..', '.2.233332.2.', '...233332...', '...22..22...', '...2....2...']
  };
  const FOEPAL = [['#1b1b1b', '#3a2a22', '#8a5a3a', '#ff3b3b'], ['#111', '#2b3440', '#7f93a8', '#4ff5e6'], ['#0d2a14', '#1f6b2e', '#5ccf2a', '#fff3b0'], ['#1a0e2a', '#4a2a7a', '#b07cff', '#ffffff'], ['#1a1a1a', '#4a1a1a', '#a33a3a', '#ffd23f'], ['#10202a', '#24506b', '#5fa8d3', '#ff8a1f']];
  const foeKind = n => /robot|drone|bot\b|mech|construct|turret|sentry|android|machine|golem/i.test(n) ? 'robot' : /wolf|hound|dog|rat|boar|spider|beast|bear|cat|lizard|serpent|snake|crab|wyrm|drake|scorpion|ape|tiger/i.test(n) ? 'beast' : /slime|ooze|blob|jelly|pudding|swarm/i.test(n) ? 'blob' : /ghost|spirit|wraith|specter|spectre|shade|phantom|wisp|soul/i.test(n) ? 'ghost' : 'humanoid';
  const hash = s => { let h = 7; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h); };

  /* ---------- DOM ---------- */
  let box, cv, cx, W, H;
  function stage() {
    if (box && document.body.contains(box)) return;
    box = document.createElement('div'); box.className = 'gfx'; box.setAttribute('aria-hidden', 'true');
    box.innerHTML = '<canvas></canvas><div class="gfxa"></div><div class="gfxb"></div><div class="gfxt"></div>';
    document.body.appendChild(box); cv = box.querySelector('canvas'); cx = cv.getContext('2d');
    if (!document.getElementById('gfxcss')) {
      const st = document.createElement('style'); st.id = 'gfxcss';
      st.textContent = `.gfx{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 64px);transform:translateX(-50%) translateY(-8px);width:min(440px,calc(100vw - 16px));height:156px;z-index:9000;pointer-events:none;opacity:0;transition:opacity .15s,transform .15s;border-radius:14px;overflow:hidden;background:radial-gradient(ellipse at 50% 120%,#2a1a3a 0%,#0b0b16 70%);box-shadow:0 10px 30px #0009,inset 0 0 0 2px #ffffff18}
.gfx.on{opacity:1;transform:translateX(-50%) translateY(0)}
.gfx canvas{position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated;image-rendering:crisp-edges;z-index:3}
.gfx .gfxa,.gfx .gfxb{position:absolute;bottom:12px;width:84px;height:120px;display:flex;align-items:flex-end;justify-content:center;z-index:2}
.gfx .gfxa{left:12px}.gfx .gfxb{right:12px}
.gfx .gfxa svg,.gfx .gfxb svg,.gfx .gfxa canvas,.gfx .gfxb canvas{max-width:100%;max-height:100%;image-rendering:pixelated;filter:drop-shadow(0 3px 0 #0008)}
.gfx .gfxb.flip svg{transform:scaleX(-1)}.gfx .gfxfoe{position:absolute;bottom:0;left:50%;transform:translateX(-50%)}.gfx .gfxb.flip .gfxfoe{transform:translateX(-50%) scaleX(-1)}
.gfx .lunge{animation:gfxlunge .32s ease-in-out}.gfx .recoil{animation:gfxrecoil .3s ease-out}.gfx .dodge{animation:gfxdodge .35s ease-out}.gfx .flash{animation:gfxflash .3s steps(2)}
@keyframes gfxlunge{50%{transform:translateX(34px)}}@keyframes gfxrecoil{30%{transform:translateX(10px)}}@keyframes gfxdodge{40%{transform:translate(14px,-8px)}}
@keyframes gfxflash{0%,100%{filter:none}50%{filter:brightness(3) saturate(0)}}
.gfx .gfxt{position:absolute;left:0;right:0;top:10px;text-align:center;z-index:4;font:900 13px/1.2 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.08em;color:#fff;text-shadow:2px 2px 0 #000,-1px -1px 0 #000;text-transform:uppercase}
.gfx .gfxt b{display:inline-block;font-size:20px;animation:gfxpop .35s steps(3)}
.gfx .gfxt b.crit{color:#ffd23f}.gfx .gfxt b.miss{color:#9fb4ff}.gfx .gfxt b.hit{color:#ff6b6b}.gfx .gfxt b.eq{color:#4ff5e6}
@keyframes gfxpop{from{transform:scale(2.2)}}
.gfx.shake{animation:gfxshake .3s steps(4)}@keyframes gfxshake{25%{margin-left:-4px}50%{margin-left:4px}75%{margin-left:-2px}}
.gfx.eqmode{height:170px}.gfx.eqmode .gfxa{left:50%;transform:translateX(-50%);width:96px;height:134px}
.gfxitem{position:absolute;left:50%;top:-40px;transform:translateX(-50%);z-index:4;width:40px;height:40px}.gfxitem svg{width:40px;height:40px}`;
      document.head.appendChild(st);
    }
  }
  function size() { const r = box.getBoundingClientRect(); W = Math.max(60, Math.round(r.width / P)); H = Math.max(30, Math.round(r.height / P)); cv.width = W; cv.height = H; cx.imageSmoothingEnabled = false; }
  const px = (x, y, c, w, h) => { cx.fillStyle = c; cx.fillRect(Math.round(x), Math.round(y), w || 1, h || 1); };
  function bitmap(rows, x, y, pal, flip, s) { s = s || 1; rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const k = r[flip ? r.length - 1 - i : i]; if (k !== '.') px(x + i * s, y + j * s, pal[+k] || pal[pal.length - 1], s, s); } }); }
  function foeCanvas(name) {
    const rows = FOES[foeKind(name)], pal = FOEPAL[hash(name) % FOEPAL.length];
    const c = document.createElement('canvas'); c.width = rows[0].length; c.height = rows.length; const k = c.getContext('2d');
    rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] !== '.') { k.fillStyle = pal[+r[i] - 1] || pal[0]; k.fillRect(i, j, 1, 1); } });
    c.style.width = (rows[0].length * 7) + 'px'; c.style.height = (rows.length * 7) + 'px'; c.className = 'gfxfoe'; return c;
  }
  function spriteInto(el, ctx, name, flip) {
    el.innerHTML = ''; el.classList.toggle('flip', !!flip);
    const c = (ctx.chars || []).find(x => x.name === name);
    if (c && ctx.sprite) { try { el.innerHTML = ctx.sprite(c); return c; } catch (e) {} }
    try { if (typeof window.pxMonsterSVG === 'function') { const m = window.pxMonsterSVG(name || 'foe'); if (m) { el.innerHTML = m; return null; } } } catch (e) {}   // Claude Duet's bigger foes, when present
    el.appendChild(foeCanvas(name || 'foe')); return null;
  }
  /* battle speed from qol.js (QoL thread): 1, 2 or 4. Animations run that much faster; at 4x they are skipped. */
  const spd = () => { try { const v = +(window.gocSpeed && window.gocSpeed()); return v >= 1 ? v : 1; } catch (e) { return 1; } };
  const sleep = ms => new Promise(r => setTimeout(r, ms / spd()));
  const frames = (ms0, f) => new Promise(res => { const ms = ms0 / spd(); const t0 = performance.now(); const step = now => { const t = Math.min(1, (now - t0) / ms); cx.clearRect(0, 0, W, H); f(t); if (t < 1) requestAnimationFrame(step); else res(); }; requestAnimationFrame(step); });
  const lerp = (a, b, t) => a + (b - a) * t;

  /* ---------- effects (all in art pixels) ---------- */
  function burst(x, y, pal, t, big) { const n = big ? 26 : 14, R = (big ? 16 : 10) * t; for (let i = 0; i < n; i++) { const a = i * 6.283 / n + (i % 3) * .2; const r = R * (0.6 + (i % 4) * .15); px(x + Math.cos(a) * r, y + Math.sin(a) * r * .8, pal[Math.min(pal.length - 1, Math.floor(t * 4) + (i % 2))], t < .5 ? 2 : 1, t < .5 ? 2 : 1); } if (t < .35) px(x - 2, y - 2, pal[0], 5, 5); }
  function trail(pts, pal) { pts.forEach((p, i) => px(p[0], p[1], pal[Math.min(pal.length - 1, 1 + Math.floor((pts.length - i) / 2))], 1, 1)); }
  const path = (a, b, t, arc) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - Math.sin(t * Math.PI) * (arc || 0)];

  async function animProjectile(kind, pal, A, B, hit) {
    const end = hit ? B : [B[0] + 14, B[1] - 6];
    const hist = [];
    await frames(kind === 'bullet' ? 220 : 520, t => {
      const p = path(A, end, t, kind === 'arrow' ? 6 : kind === 'thrown' ? 4 : 0); hist.push(p); if (hist.length > 8) hist.shift();
      if (kind === 'bullet') { if (t < .25) burst(A[0] + 2, A[1], FX.fire, t * 4, false); px(p[0] - 6, p[1], pal[1], 6, 1); px(p[0], p[1], pal[0], 2, 1); }
      else if (kind === 'arrow') { trail(hist, FX.steel); bitmap(ARROW, p[0] - 4, p[1] - 1, ['#000', '#c2a070', '#e6edf5', '#e6edf5']); }
      else if (kind === 'bolt') { trail(hist, FX.steel); bitmap(BOLT, p[0] - 3, p[1] - 1, ['#000', '#8a6a4a', '#d0d8e0']); }
      else { const fr = Math.floor(t * 12) % 4; cx.save(); cx.translate(Math.round(p[0]), Math.round(p[1])); cx.rotate(fr * Math.PI / 2); bitmap(DAGGER, -2, -2, ['#000', '#5a3a22', '#c0c8d0', '#ffffff']); cx.restore(); }
    });
  }
  async function animSpell(shape, pal, A, B, hit) {
    const end = hit ? B : [B[0] + 14, B[1] - 8];
    if (shape === 'zap') { for (let k = 0; k < 3; k++) await frames(110, () => { let x = A[0], y = A[1]; const n = 7; for (let i = 1; i <= n; i++) { const nx = lerp(A[0], end[0], i / n), ny = lerp(A[1], end[1], i / n) + (i < n ? (Math.random() * 10 - 5) : 0); const steps = Math.max(1, Math.abs(nx - x)); for (let s = 0; s <= steps; s++) px(lerp(x, nx, s / steps), lerp(y, ny, s / steps), k % 2 ? pal[0] : pal[2], 1, 2); x = nx; y = ny; } }); return; }
    if (shape === 'beam') { await frames(520, t => { const w = Math.max(1, Math.round(6 * Math.sin(t * Math.PI))); for (let y = 0; y < end[1] + 6; y++) px(end[0] - w / 2, y, pal[y % 3 === 0 ? 0 : 2], w, 1); if (t > .4) burst(end[0], end[1], pal, (t - .4) / .6, false); }); return; }
    if (shape === 'rings') { await frames(560, t => { for (let k = 0; k < 3; k++) { const r = (t * 1.4 - k * .2) * (end[0] - A[0]); if (r <= 0) continue; for (let a = -0.9; a <= 0.9; a += .06) px(A[0] + Math.cos(a) * r, A[1] + Math.sin(a) * r * .8, pal[1 + k], 1, 1); } }); return; }
    if (shape === 'waves') { await frames(560, t => { for (let k = 0; k < 4; k++) { const x = lerp(A[0], end[0], Math.min(1, t * 1.3 - k * .12)); for (let a = -1; a <= 1; a += .25) px(x + Math.abs(a) * 3, A[1] + a * 6 + (end[1] - A[1]) * t, pal[1 + (k % 3)], 1, 1); } }); return; }
    if (shape === 'cloud') { await frames(620, t => { for (let i = 0; i < 18; i++) { const a = i * 2.4, r = 3 + (i % 5) * 2 * t; px(end[0] + Math.cos(a) * r, end[1] + Math.sin(a) * r * .6 - t * 4, pal[1 + (i % 3)], 2, 2); } }); return; }
    if (shape === 'missiles') { await frames(560, t => { for (let k = 0; k < 3; k++) { const tt = Math.max(0, Math.min(1, t * 1.3 - k * .12)); const p = [lerp(A[0], end[0], tt), lerp(A[1], end[1], tt) + Math.sin(tt * Math.PI) * (k - 1) * 10]; px(p[0] - 1, p[1] - 1, pal[1], 3, 3); px(p[0], p[1], pal[0], 1, 1); px(p[0] - 3, p[1], pal[3], 2, 1); } }); return; }
    if (shape === 'crescent') { await frames(480, t => { const p = path(A, end, t, 2); for (let a = -1.2; a <= 1.2; a += .12) { px(p[0] + Math.cos(a) * 6, p[1] + Math.sin(a) * 7, pal[Math.abs(a) > .9 ? 3 : 1], 1, 1); px(p[0] + Math.cos(a) * 5, p[1] + Math.sin(a) * 6, pal[0], 1, 1); } }); return; }
    // orb, shards, wisp, glob: a travelling head with a particle trail
    const hist = [];
    await frames(560, t => {
      const p = path(A, end, t, shape === 'glob' ? 10 : 2); hist.push([p[0] + (Math.random() * 2 - 1), p[1] + (Math.random() * 2 - 1)]); if (hist.length > 10) hist.shift();
      hist.forEach((q, i) => px(q[0], q[1], pal[Math.min(4, 4 - Math.floor(i / 3))], i > 6 ? 2 : 1, i > 6 ? 2 : 1));
      if (shape === 'shards') { for (let k = -1; k <= 1; k++) { px(p[0] - 3, p[1] + k * 3, pal[2], 4, 1); px(p[0] + 1, p[1] + k * 3, pal[0], 1, 1); } }
      else if (shape === 'wisp') { px(p[0] - 2, p[1] - 2, pal[2], 4, 4); px(p[0] - 1, p[1] - 1, pal[0], 1, 1); px(p[0] + 1, p[1] - 1, pal[0], 1, 1); }
      else { const r = shape === 'glob' ? 2 : 3; px(p[0] - r, p[1] - r + 1, pal[3], r * 2, r * 2 - 2); px(p[0] - r + 1, p[1] - r, pal[2], r * 2 - 2, r * 2); px(p[0] - 1, p[1] - 1, pal[0], 2, 2); }
    });
  }
  async function animMelee(pal, B, hit, big) {
    await frames(300, t => { const n = 14; for (let i = 0; i < n * t; i++) { const a = -2.2 + i * 2.6 / n; const r = big ? 14 : 11; px(B[0] - 6 + Math.cos(a) * r, B[1] + Math.sin(a) * r, pal[i > n * t - 3 ? 0 : 2], 2, 1); } });
    if (!hit) return;
  }

  /* ---------- deciding what an attack looks like ---------- */
  function style(ctx, who, text) {
    const c = (ctx.chars || []).find(x => x.name === who), t = String(text || '');
    for (const [re, el, sh] of SPELLS) if (re.test(t)) return { type: 'spell', pal: FX[el], shape: sh };
    if (!c) return { type: 'melee', pal: FX.blood };                      // a foe: claws and blades in red
    const cls = (ctx.cls && ctx.cls(c)) || c.cls || '';
    if (/Sinful/i.test(cls)) { const s = Object.keys(SIN).find(k => new RegExp(k, 'i').test(c.sub || '')); if (s) return { type: 'melee', pal: FX[SIN[s]], big: true }; }
    const wpn = (ctx.weapon && ctx.weapon(c)) || '', k = (ctx.kind && ctx.kind(wpn)) || '';
    if (/thrown|throw/i.test(t) || (/dagger|javelin|handaxe|dart/i.test(wpn) && /ranged/i.test(t))) return { type: 'proj', kind: 'thrown' };
    if (k === 'gun' || /pistol|rifle|revolver|shotgun|gun|blaster/i.test(wpn + ' ' + t)) return { type: 'proj', kind: 'bullet', pal: c.world === 'P' ? FX.qi : FX.tech };
    if (k === 'xbow' || /crossbow/i.test(wpn)) return { type: 'proj', kind: 'bolt' };
    if (k === 'bow' || /\bbow\b|longbow|shortbow/i.test(wpn)) return { type: 'proj', kind: 'arrow' };
    if (CLASS_SPELL[cls] && (!wpn || /staff|orb|wand|rod|focus|book|lute|holy|symbol/i.test(wpn + ' ' + k))) { const [el, sh] = CLASS_SPELL[cls]; return { type: 'spell', pal: FX[el], shape: sh }; }
    return { type: 'melee', pal: (ctx.magic && wpn && ctx.magic(wpn)) ? FX.force : c.world === 'P' ? FX.jade : FX.steel, big: k === 'bigsword' || /great|maul|halberd/i.test(wpn) };
  }

  async function playAttack(ctx, a) {
    stage(); box.classList.remove('eqmode'); const A_el = box.querySelector('.gfxa'), B_el = box.querySelector('.gfxb'), T = box.querySelector('.gfxt');
    spriteInto(A_el, ctx, a.who, false); spriteInto(B_el, ctx, a.target || (ctx.foe && ctx.foe()) || 'Foe', true); T.innerHTML = '';
    box.classList.add('on'); size(); await sleep(140);
    const A = [20, H - 22], B = [W - 20, H - 16];
    const st = style(ctx, a.who, a.text);
    if (st.type === 'melee') { A_el.classList.remove('lunge'); void A_el.offsetWidth; A_el.classList.add('lunge'); await sleep(150); await animMelee(st.pal, B, a.hit, st.big || a.crit); }
    else if (st.type === 'proj') { A_el.classList.remove('recoil'); void A_el.offsetWidth; A_el.classList.add('recoil'); await animProjectile(st.kind, st.pal || FX.steel, [A[0] + 10, A[1] - 6], [B[0] - 6, B[1] - 6], a.hit); }
    else { await animSpell(st.shape, st.pal, [A[0] + 10, A[1] - 8], [B[0] - 4, B[1] - 6], a.hit); }
    const fx = st.pal || FX.blood;
    if (a.hit) {
      B_el.classList.remove('flash'); void B_el.offsetWidth; B_el.classList.add('flash');
      if (a.crit) { box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); }
      T.innerHTML = a.crit ? `<b class="crit">Critical!</b>${a.dmg ? ' ' + a.dmg : ''}` : `<b class="hit">${a.dmg ? '-' + a.dmg : 'Hit'}</b>`;
      await frames(a.crit ? 520 : 380, t => burst(B[0] - 4, B[1] - 8, a.crit ? FX.gold : fx, t, a.crit));
    } else {
      B_el.classList.remove('dodge'); void B_el.offsetWidth; B_el.classList.add('dodge'); T.innerHTML = '<b class="miss">Miss</b>'; await sleep(380);
    }
    await sleep(320); cx.clearRect(0, 0, W, H); box.classList.remove('on'); await sleep(170);
  }

  async function playEquip(ctx, it) {
    stage(); box.classList.add('eqmode'); const A_el = box.querySelector('.gfxa'), B_el = box.querySelector('.gfxb'), T = box.querySelector('.gfxt');
    B_el.innerHTML = ''; A_el.innerHTML = ''; try { A_el.innerHTML = ctx.sprite(it.c); } catch (e) {}
    const ic = document.createElement('div'); ic.className = 'gfxitem'; try { ic.innerHTML = ctx.icon ? ctx.icon(it.item) : ''; } catch (e) {} A_el.appendChild(ic);
    T.innerHTML = `<b class="eq">${it.on ? 'Equipped' : 'Unequipped'}</b><br>${esc(it.name)}`;
    box.classList.add('on'); size(); const mag = ctx.magic && ctx.magic(it.item), pal = mag ? FX.force : it.c.world === 'P' ? FX.qi : FX.tech;
    const C = [W / 2, H - 26];
    ic.animate(it.on ? [{ transform: 'translate(-50%,0) scale(1.4)', opacity: 1 }, { transform: 'translate(-50%,70px) scale(.5)', opacity: 0 }] : [{ transform: 'translate(-50%,70px) scale(.5)', opacity: 0 }, { transform: 'translate(-50%,-10px) scale(1.2)', opacity: 1 }], { duration: 520 / spd(), easing: 'ease-in', fill: 'forwards' });
    await frames(820, t => {
      const tt = it.on ? Math.max(0, (t - .45) / .55) : t;
      for (let i = 0; i < 16; i++) { const a = i * .3927 + t * 3, r = 6 + tt * 18; if (tt > 0) px(C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r * .55, pal[(i + Math.floor(t * 8)) % 4], i % 4 ? 1 : 2, i % 4 ? 1 : 2); }
      if (it.on && tt > 0 && tt < .5) { for (let y = 0; y < H; y += 2) px(C[0] - 8, y, pal[1] + '66', 16, 1); }
    });
    await sleep(420); cx.clearRect(0, 0, W, H); box.classList.remove('on'); await sleep(170); box.classList.remove('eqmode');
  }
  const esc = s => String(s || '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  async function pump() { if (busy) return; busy = true; try { while (queue.length) { const job = queue.shift(); try { await job(); } catch (e) { /* never let an animation break the game */ } } } finally { busy = false; } }
  function push(job) { if (queue.length >= 5) queue.splice(0, queue.length - 4); queue.push(job); pump(); }

  /* ---------- reading attacks out of the log ---------- */
  const NAME = "[A-Z][\\w'’-]*(?: [A-Z0-9][\\w'’-]*){0,4}";
  const RE_TABLE = new RegExp('(' + NAME + ') (hits|misses|crits|critically hits) (?:the )?(' + NAME + ')(?: with (?:a |an |the |their |her |his )?([\\w\' -]{2,40}?))? \\((\\d+)(?: \\(nat 20\\))? vs AC (\\d+)(?:, (\\d+))?', 'g');
  function attacksOf(e) {
    const out = [], t = String(e.text || '');
    if (e.k === 'roll' && /vs AC/.test(t)) {
      const hit = / — (hit|critical hit!)/.test(t), crit = /critical hit/.test(t);
      out.push({ who: e.who, target: null, hit, crit, text: t.split(':')[0], dmg: null });
    }
    let m; RE_TABLE.lastIndex = 0;
    while ((m = RE_TABLE.exec(t)) && out.length < 4) out.push({ who: m[1], target: m[3], hit: m[2] !== 'misses', crit: /crit/.test(m[2]) || /nat 20/.test(m[0]), text: (m[4] || '') + ' ' + t.slice(0, m.index).split(/[.!?]\s+/).slice(-3).filter(x => x.trim().startsWith(m[1])).join(' '), dmg: m[7] || null });
    return out;
  }

  window.gocFX = {
    log(entries, ctx) {
      try {
        if (!ctx || !ctx.gid || !Array.isArray(entries) || !entries.length) return;
        const newest = entries[entries.length - 1].ts || 0;
        if (!(ctx.gid in seen)) { seen[ctx.gid] = newest; return; }          // first look at a game: show nothing old
        const fresh = entries.filter(e => (e.ts || 0) > seen[ctx.gid]); seen[ctx.gid] = Math.max(seen[ctx.gid], newest);
        if (reduce() || (window.gocScene && window.gocScene.owns && window.gocScene.owns()) || document.visibilityState === 'hidden') return; // Claude Duet: the battle scene tells this game's fights
        const atks = []; fresh.forEach(e => attacksOf(e).forEach(a => atks.push(a)));
        atks.slice(-4).forEach(a => push(() => playAttack(ctx, a)));
      } catch (e) {}
    },
    equip(ctx, item, slot, on) { try { if (reduce() || !ctx || !ctx.c) return; push(() => playEquip(ctx, { c: ctx.c, item, slot, on, name: ctx.name || item })); } catch (e) {} },
    test: { attacksOf, style }                                              // for the test harness
  };
})();
