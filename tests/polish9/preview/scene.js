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
.gscbg{position:absolute;inset:0;pointer-events:none;opacity:.8}.gscbg svg{position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated}.gscbg::after{content:'';position:absolute;inset:0;background:linear-gradient(#0d111ae0 0,#0d111a40 34%,#0d111a26 70%,#0d111a80 100%)}.gscbg[data-n="0"]::after{background:linear-gradient(#0d111aa6 0,#0d111a1f 34%,#0d111a14 70%,#0d111a73 100%)}.gsch{position:relative;z-index:1}html.hc .gscbg{display:none}
.gscf{position:relative;height:clamp(118px,17vh,170px);display:flex;align-items:flex-end;justify-content:space-between;padding:0 8px 6px}
.gscf::after{content:'';position:absolute;left:0;right:0;bottom:0;height:22px;background:repeating-linear-gradient(90deg,#ffffff08 0 6px,#0000 6px 12px),linear-gradient(#0000,#00000055);pointer-events:none}
.gscs{display:flex;align-items:flex-end;gap:4px;max-width:47%;position:relative;z-index:1}.gscs.r{flex-direction:row-reverse}
.gu{position:relative;display:flex;flex-direction:column;align-items:center;width:var(--uw,54px);flex:0 1 var(--uw,54px);min-width:22px;transition:opacity .4s,filter .4s}
.gu .gsp{position:relative;width:100%;display:flex;justify-content:center;align-items:flex-end;height:calc(var(--uw,54px)*1.5)}
.gu .gsp img,.gu .gsp svg{width:100%;height:100%;object-fit:contain;object-position:bottom;image-rendering:pixelated;image-rendering:crisp-edges;filter:drop-shadow(0 2px 0 #0009)}
.gu.foe.big .gsp{height:calc(var(--uw,54px)*1.25)}
.gu.foe .gsp{height:var(--uw,54px)}.gu.foe .gsp img{position:absolute;left:0;bottom:0}.gu.foe .gsp .gf1,.gu.foe .gsp .gfa,.gu.foe .gsp .gfh{visibility:hidden}
.gu.foe .gsp .gf0{animation:gscidle0 1.1s steps(1) infinite var(--gd,0s)}.gu.foe .gsp .gf1{animation:gscidle 1.1s steps(1) infinite var(--gd,0s)}@keyframes gscidle{0%{visibility:hidden}50%{visibility:visible}}@keyframes gscidle0{0%{visibility:visible}50%{visibility:hidden}}
.gu.foe[data-pose=atk] .gsp img,.gu.foe[data-pose=hurt] .gsp img{visibility:hidden!important;animation:none}.gu.foe[data-pose=atk] .gsp .gfa{visibility:visible!important}.gu.foe[data-pose=hurt] .gsp .gfh{visibility:visible!important}
.gu.pc .gsp>img,.gu.pc .gsp>svg{animation:gscbreath 1.6s steps(2) infinite}@keyframes gscbreath{50%{transform:translateY(1px)}}
.gu.down .gsp img,.gu.down .gsp svg{animation:none!important}

.gu .gsp svg rect:first-of-type{display:none}
.gu .ghp{width:88%;height:5px;border-radius:3px;background:#0008;margin-top:3px;overflow:hidden;box-shadow:0 0 0 1px #0006}.gu .ghp b{display:block;height:100%;background:#4ade80;transition:width .5s}.gu.foe .ghp b{background:#f87171}.gu .ghp b.lo{background:#facc15}.gu .ghp b.cr{background:#ef4444}
.gu .gnm{font-size:10.5px;line-height:1.15;color:#e2e8f0;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px}
.gu.now .gnm{color:#facc15;font-weight:700}.gu.now::before{content:'';position:absolute;top:-9px;left:50%;margin-left:-5px;border:5px solid transparent;border-top:7px solid #facc15;animation:gscbob 1s ease-in-out infinite}
@keyframes gscbob{50%{transform:translateY(3px)}}
.gu.down{opacity:.45;filter:grayscale(1)}.gu.down .gsp{transform:scale(.8) rotate(-90deg);transform-origin:50% 75%}.gu.foe.down{opacity:.22}.gu.foe.down .gsp{transform:scale(.8) rotate(90deg)}.gu.down::before{display:none}
.gu .gfl{position:absolute;left:50%;top:10%;transform:translateX(-50%);font:900 15px/1 ui-monospace,Menlo,Consolas,monospace;color:#ff6b6b;text-shadow:2px 2px 0 #000,-1px -1px 0 #000;pointer-events:none;white-space:nowrap;z-index:4;animation:gscfl 1.4s ease-out forwards}
.gscs.r{gap:8px}.gscs.r .gu .gint{max-width:calc(var(--uw,48px) + 22px)}.gscs.r .gu .gnm{max-width:calc(var(--uw,48px) + 18px)}.gscs.r .gu:nth-child(even) .gint{top:-20px}/* Claude Duet, 2026-12-24: side-by-side foes' intent badges no longer cover each other */
.gu .gfl.miss{color:#9fb4ff}.gu .gfl.crit{color:#ffd23f;font-size:18px}.gu .gfl.heal{color:#4ade80}
@keyframes gscfl{0%{opacity:0;transform:translate(-50%,6px) scale(1.6)}15%{opacity:1;transform:translate(-50%,0) scale(1)}70%{opacity:1;transform:translate(-50%,-18px)}100%{opacity:0;transform:translate(-50%,-26px)}}
.gu.flash .gsp{animation:gscflash .32s steps(2)}@keyframes gscflash{50%{filter:brightness(3) saturate(0)}}
.gu.shake{animation:gscsh .3s steps(4)}@keyframes gscsh{25%{transform:translateX(-3px)}50%{transform:translateX(3px)}75%{transform:translateX(-2px)}}
.gscc{position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated;image-rendering:crisp-edges;pointer-events:none;z-index:3}
.gscmsg{position:absolute;left:0;right:0;top:4px;text-align:center;font:800 12px/1.2 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.06em;color:#fff;text-shadow:1px 1px 0 #000;z-index:4;pointer-events:none;opacity:0;transition:opacity .2s}.gscmsg.on{opacity:1}
.gsc.mini .gscf{height:64px}.gsc.mini .gnm{display:none}
@media (min-width:900px){.gscf{height:170px}.gscs{gap:10px}}

.gu .gbfs{position:absolute;top:-2px;right:-4px;display:flex;flex-direction:column;gap:1px;z-index:2;pointer-events:none}
.gu .gbf{font-size:10px;line-height:1;width:15px;height:15px;display:grid;place-items:center;border-radius:50%;background:#0b0f18d9;box-shadow:0 0 0 1.5px var(--bfc),0 0 6px var(--bfc)}
.gu.buffed .gsp img,.gu.buffed .gsp svg{filter:drop-shadow(0 2px 0 #0009) drop-shadow(0 0 3px var(--bfc))}
html.hc .gu .gbf{box-shadow:0 0 0 2.5px var(--bfc);background:#000}
.gsc.walkin .gscs.l .gu{animation:gscinL var(--wd,1.6s) cubic-bezier(.25,.6,.35,1) both;animation-delay:calc(var(--wi,0) * .12s)}
.gsc.walkin .gscs.r .gu{animation:gscinR var(--wd,1.6s) cubic-bezier(.25,.6,.35,1) both;animation-delay:calc(var(--wi,0) * .12s)}
.gsc.walkin .gu .gsp{animation:gscstep .22s steps(2) 7}
@keyframes gscinL{0%{transform:translateX(calc(-1 * min(16vw,96px)));opacity:.55}10%{opacity:1}100%{transform:none}}
@keyframes gscinR{0%{transform:translateX(min(16vw,96px));opacity:.55}10%{opacity:1}100%{transform:none}}
@keyframes gscstep{50%{transform:translateY(-3px)}}
.gsc.slowmo::before{content:'';position:absolute;inset:0;background:radial-gradient(ellipse at 50% 55%,#0000 45%,#000b 100%);z-index:4;pointer-events:none;animation:gscvig .4s ease-out both}
@keyframes gscvig{from{opacity:0}}
.gsbig{position:absolute;left:0;right:0;top:34%;text-align:center;font:900 22px/1 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.08em;color:#ffd23f;text-shadow:2px 2px 0 #000,-2px -2px 0 #000,2px -2px 0 #000,-2px 2px 0 #000,0 0 14px #ffd23f99;z-index:5;pointer-events:none;animation:gsbigin .55s cubic-bezier(.2,1.6,.4,1) both}
.gsbig::after{content:'tap to skip';display:block;margin-top:4px;font:600 10px/1.2 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.04em;color:#cbd5e1;text-shadow:1px 1px 0 #000}
.gsbig[data-k=n1]{color:#9fb4ff;text-shadow:2px 2px 0 #000,-2px -2px 0 #000,2px -2px 0 #000,-2px 2px 0 #000,0 0 14px #9fb4ff99}
.gsbig[data-k=down]{color:#ff6b6b;font-size:18px;text-shadow:2px 2px 0 #000,-2px -2px 0 #000,2px -2px 0 #000,-2px 2px 0 #000,0 0 14px #ff6b6b99}
.gsbig[data-k=boss]{color:#ff9a1f;font-size:26px;text-shadow:2px 2px 0 #000,-2px -2px 0 #000,2px -2px 0 #000,-2px 2px 0 #000,0 0 18px #ff9a1fcc}
.gsc.mini .gsbig{top:8%;font-size:15px}.gsc.mini .gsbig::after{display:none}
@keyframes gsbigin{0%{opacity:0;transform:scale(2.4)}100%{opacity:1;transform:scale(1)}}
@media (prefers-reduced-motion:reduce){.gsbig,.gsc.walkin .gu,.gsc.walkin .gu .gsp,.gu .gfl,.gu .gsp img,.gu .gsp svg{animation:none!important}}`;
    document.head.appendChild(st);
  }

  /* ---------- foe hit points ---------- */
  const maxSeen = {};
  function tdmHP(names, party) {
    const out = {};
    try {
      const o = JSON.parse(localStorage.getItem('goc-tdm-state') || '{}'); let best = null, bestN = 0;
      /* Claude Duet, 2026-12-21: two games in one browser can fight foes with the same names ("E-Rank Hunter 1"), and the
         other game's dead foe showed as down here. A fight that lists this party in its rows (app/rows.js) wins. */
      for (const k in o) { const cb = o[k] && o[k].combat, pack = cb && cb.pack; if (!Array.isArray(pack)) continue; const ours = party && party.length && cb.rows && party.every(n => cb.rows[n]); const n = pack.filter(m => names.includes(m.name)).length + (ours ? 100 : 0); if (n > bestN) { bestN = n; best = pack; } }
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
  let root = null, key = '', last = null, fightAt = 0, holdT = 0, holdAt = 0;
  /* Claude Duet, 2026-12-15: foes come from app/sprites.js (shaded pixel sprites for every creature in the books, with
     two idle frames, an attack frame and a hurt frame); the old 16x16 figures above stay as the fallback. */
  const foeSpr = n => { try { return window.gocSprites && gocSprites.foe ? gocSprites.foe(String(n || 'Foe').replace(/\s+\d+$/, '')) : null; } catch (e) { return null; } };
  // Claude Duet, 2026-12-24 (polish pass): heroes go by first name under their sprite, as on the HP chips above the scene,
  // so a phone shows "Gideon" and not "Gideon ..."; the full name stays in the tooltip. Two heroes with one first name keep both words.
  function shortN(n) { const f = String(n || '').split(/\s+/)[0]; try { const ps = (last ? last.party : []).filter(u => String(u.n).split(/\s+/)[0] === f); if (ps.length > 1) return n; } catch (e) {} return f || n; }
  // and numbered foes by their last word and number ("Rat 2", not "Glitc..." twice)
  function shortF(n) { const m = String(n || '').match(/^(.*\s)?(\S+)\s+(\d+)$/); return m && String(n).length > 10 ? m[2] + ' ' + m[3] : n; }
  function unitHTML(u, foe, size) {
    let pic = '', w = size;
    if (foe) {
      const sp = foeSpr(u.n);
      if (sp && sp.idle && sp.idle[0]) {
        pic = `<img class="gf0" src="${sp.idle[0]}" alt=""><img class="gf1" src="${sp.idle[1] || sp.idle[0]}" alt=""><img class="gfa" src="${sp.atk || sp.idle[0]}" alt=""><img class="gfh" src="${sp.hurt || sp.idle[0]}" alt="">`;
      } else if (foeURL(u.n)) pic = `<img src="${foeURL(u.n)}" alt="">`;
    } else pic = u.img ? `<img src="${esc(u.img)}" alt="">` : (u.svg || '');
    return `<div class="gu ${foe ? 'foe' : 'pc'}${foe && !foeSpr(u.n) && famOf(u.n) === 'brute' ? ' big' : ''}" data-gu="${esc(u.n)}" style="--uw:${w}px;--gd:-${((hash(u.n) % 7) * 0.13).toFixed(2)}s" title="${esc(u.n)}"><div class="gsp">${pic}</div><i class="ghp"><b></b></i><span class="gnm">${esc(foe ? shortF(u.n) : shortN(u.n))}</span></div>`;
  }
  function sizeFor(n, foe) { const w = (root && root.clientWidth) || 360, side = w * 0.46; return Math.max(22, Math.min(foe ? 58 : 54, Math.floor(side / Math.max(1, n)) - 4)); }
  // foes scale with their size class (Tiny 20 art px up to Gargantuan 56; Medium 32 is the base), then shrink to fit their half
  const FOEUP = { humanoid: 1.55, undead: 1.55, fiend: 1.3, ape: 1.2, ghost: 1.2, robot: 1.15 };
  function foeSizes(foes) {
    const w = (root && root.clientWidth) || 360, side = w * 0.47, base = Math.min(46, Math.max(26, w / 9));
    /* Claude Duet, 2026-12-24 (Jonathan: "Want higher quality pixel sprites"): a person-shaped foe fills about two thirds of its
       square box while a hero fills a 2:3 box, so bandits and ghouls stood half a hero's height. Upright plans now scale up to match. */
    let ws = foes.map(u => { const sp = foeSpr(u.n), pf = sp && FOEUP[sp.plan] || 1; return Math.round(base * Math.min(1.9, Math.max(.7, (sp && sp.w ? sp.w / 32 : 1) * pf))); });
    const tot = ws.reduce((a, b) => a + b + 4, 0); if (tot > side) ws = ws.map(x => Math.max(20, Math.floor(x * side / tot)));
    return ws;
  }
  function fill(el, d) {
    if (!el || !d) return;
    css();
    const names = d.party.map(u => u.n).concat(['|'], d.foes.map(u => u.n)).join(',') + '|' + (d.gid || '');
    if (!root || !el.contains(root) || key !== names) {
      el.innerHTML = `<div class="gsc${d.mini ? ' mini' : ''}" id="gscene" role="img" aria-label="Battle: ${esc(d.party.map(u => u.n).join(', '))} against ${esc(d.foes.map(u => u.n).join(', '))}"><div class="gscbg" aria-hidden="true"></div><div class="gsch"><span class="gscl">⚔️ <span class="gsct"></span></span>${window.gocRows ? '<button data-rows="open" aria-label="Battle rows: who stands in front and what the foes will do" title="Battle rows">⇅</button>' : ''}<button data-gscdice aria-label="Show dice rolls in the story" title="Show dice rolls in the story">🎲</button><button data-gscgrid aria-label="Show the battle grid" title="Show the battle grid">▦</button><button data-gscmini aria-label="Make the scene smaller" title="Make the scene smaller">▾</button></div><div class="gscf"><div class="gscs l"></div><canvas class="gscc"></canvas><div class="gscmsg"></div><div class="gscs r"></div></div></div>`;
      root = el.querySelector('.gsc'); key = names;
      root.addEventListener('click', e => { if (e.target.closest('button')) return; if (big) skipBig(); if (root && root.classList.contains('walkin')) { root.classList.remove('walkin'); walkUntil = 0; } });
      root.querySelector('.gscs.l').innerHTML = d.party.map(u => unitHTML(u, false, sizeFor(d.party.length, false))).join('');
      const fs = foeSizes(d.foes); root.querySelector('.gscs.r').innerHTML = d.foes.map((u, i) => unitHTML(u, true, fs[i])).join('');
      /* Claude Duet, 2026-12-22 (Jonathan: "walking in combat when the combat screen pops up"): the party walks in from the
         left and the foes from the right, about 1.6 s, once per fight; not at 4x speed or with animations off. */
      // Claude Duet, 2026-12-26 (fresh testers 1 and 4: the foes were missing from the picture for the first seconds of a fight): the walk-in now starts a short step off and half seen, not off the stage and invisible
      if (!walked[names] && !calm() && spd() < 4 && !(d.log || []).some(e => e.k === 'dm' && / (hits|misses|strikes) /.test(e.text || '') && Date.now() - (e.ts || 0) > 60000)) {
        walked[names] = 1; const r0 = root;
        r0.style.setProperty('--wd', (1.6 / spd()).toFixed(2) + 's');
        r0.querySelectorAll('.gscs').forEach(sd => [...sd.children].forEach((u, i) => u.style.setProperty('--wi', i)));
        const wms = (1900 + 120 * Math.max(d.party.length, d.foes.length)) / spd(); walkUntil = Date.now() + wms - 300;
        r0.classList.add('walkin'); setTimeout(() => r0.classList.remove('walkin'), wms);
      }
    }
    root.classList.toggle('mini', !!d.mini);
    /* Claude Duet, 2026-12-23 (Jonathan: "I want better backgrounds for every theme and interface"): the land behind the
       fighters, from where the fight is (the scene's name first, then the DM's last lines, the weather, the start area); app/scenery.js draws it */
    try {
      const bg = root.querySelector('.gscbg'), S = window.gocScenery;
      if (bg && S && S.stage && !window.gocSceneryOff) {
        let g = null; try { g = window.gocHost && window.gocHost.G && window.gocHost.G(); } catch (e) {}
        const sc = String((g && g.scene) || ''), dm = (d.log || []).filter(e => e.k === 'dm').slice(-3).map(e => e.text || '').join(' '), wx = String((g && g.wt && g.wt.weather) || ''), sa = (g && g.startArea) || {};
        const kind = S.terrain(sc) || S.terrain(dm) || (/snow|blizzard|sleet/.test(wx) ? 'snow' : '') || S.terrain((sa.name || '') + ' ' + (sa.climate || '')) || (/cold/.test(sa.climate || '') ? 'snow' : 'fields');
        let n = false; try { n = !!(g && g.wt && window.gocDayNight && window.gocDayNight.isNight(g.wt.hour)); } catch (e) {}
        const w = (g && g.world) === 'P' || document.documentElement.dataset.world === 'P' ? 'P' : 'T', red = /\b(red|blood|crimson) moon\b/i.test(sc + ' ' + dm);
        const bk = kind + w + (n ? 1 : 0) + (red ? 1 : 0);
        if (bg.dataset.k !== bk) { bg.dataset.k = bk; bg.dataset.kind = kind; bg.dataset.n = n ? '1' : '0'; bg.innerHTML = S.stage(kind, w, n, red); }
      }
    } catch (e) {}
    const fh = Object.assign({}, logHP(d.foes.map(u => u.n), d.log), tdmHP(d.foes.map(u => u.n), d.party.map(u => u.n)));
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
    rowsDraw(d);
    const t = root.querySelector('.gsct'); const txt = d.turn ? `<b>${esc(d.turn)}</b>'s turn` : 'Battle';
    if (t.innerHTML !== txt) t.innerHTML = txt;
    const db = root.querySelector('[data-gscdice]'); db.setAttribute('aria-pressed', d.dice ? 'true' : 'false');
    const mb = root.querySelector('[data-gscmini]'); mb.textContent = d.mini ? '▸' : '▾'; mb.setAttribute('aria-label', d.mini ? 'Make the scene bigger' : 'Make the scene smaller');
    last = d; fightAt = Date.now(); holdAt = 0; if (holdT) { clearTimeout(holdT); holdT = 0; }
  }
  /* Claude Duet, 2026-12-21 (fight rows, app/rows.js): each side stands in a front row (nearest the middle) and a back row
     (a step behind, a little higher and smaller). A hero who changes row glows for 1.5 s. Every foe still up wears a small
     badge with its next move: ⚔️ melee, 🏹 shot, ✨ spell, 🦅 swoop, 🔱 long reach, and its target's name; that hero's
     name turns red. */
  const rowWas = {};
  function rowsDraw(d) {
    if (!root || !window.gocRows) return;
    const R = d.rows || {}, I = d.intents || {}, side = (sel, units) => {
      const box = root.querySelector(sel); if (!box) return;
      const els = units.map(u => unit(u.n)).filter(Boolean);
      const back = els.filter(e => R[e.dataset.gu] === 'back'), front = els.filter(e => R[e.dataset.gu] !== 'back');
      [...back, ...front].forEach(e => { if (e.parentNode !== box || box.lastElementChild !== e) box.appendChild(e); });
      for (const e of els) {
        const n = e.dataset.gu, r = R[n] === 'back' ? 'back' : 'front', k = (d.gid || '') + '|' + n;
        e.classList.toggle('rwback', r === 'back' && Object.keys(R).length > 0);
        if (rowWas[k] && rowWas[k] !== r && !calm()) { e.classList.remove('rwmove'); void e.offsetWidth; e.classList.add('rwmove'); setTimeout(() => e.classList.remove('rwmove'), 1600); }
        rowWas[k] = r;
      }
    };
    side('.gscs.l', d.party); side('.gscs.r', d.foes);
    const aimed = new Set(Object.values(I).map(v => v && v.t).filter(Boolean));
    for (const u of d.party) { const e = unit(u.n); if (e) e.classList.toggle('tgt', aimed.has(u.n)); }
    for (const u of d.foes) {
      const e = unit(u.n); if (!e) continue;
      const it = I[u.n], key = it && !e.classList.contains('down') ? [it.k, it.t, it.d, it.s].join('|') : '';
      const old = e.querySelector('.gint');
      if ((old ? old.dataset.k : '') === key) continue;
      if (old) old.remove();
      if (key) { e.insertAdjacentHTML('afterbegin', gocRows.badge(it)); const b = e.querySelector('.gint'); if (b) b.dataset.k = key; }
    }
  }
  /* The fight can end in the same update as its last blows. hold() keeps the scene up, marked "Battle over",
     until those blows have played, then hands the slot back (done() re-renders it). */
  const walked = {}; let walkUntil = 0;
  function hold(el, done) {
    try {
      if (!root || !el || !el.contains(root) || !last) return false;
      const k = spd(), min = 1600 * slowOf(null) / k, cap = 24000 / k, since = Date.now() - (holdAt || (holdAt = Date.now())); // Claude Duet, 2026-12-24: timed from when the fight ended, not from the last update, so a fight that ends in one roll still waits for its blows to be read from the log and played. 2026-12-22: room for the longer animations and slow motion; it still closes as soon as the queue is empty
      if (since > cap || (since > min && !busy && !queue.length)) { delete walked[key]; root = null; key = ''; return false; }
      const t = root.querySelector('.gsct'), over = () => { if (t && t.textContent !== 'Battle over' && !busy && !queue.length) t.textContent = 'Battle over'; }; over(); // Claude Duet, 2026-12-24: says so only after the last blows have played
      root.querySelectorAll('.gint').forEach(b => b.remove()); // 2026-12-25 (fresh play-through): no "attacks Cinder" tag on a foe once the fight is over
      root.querySelectorAll('.gu.now').forEach(u => u.classList.remove('now'));
      // Claude Duet, 2026-12-26 (Grok's run 1: header 4/12 HP, held scene 1/12): heroes show their hit points as they are now
      try {
        const g = window.gocHost && window.gocHost.G && window.gocHost.G();
        for (const c of (g && g.chars) || []) {
          const u = root.querySelector(`.gu.pc[data-gu="${String(c.name).replace(/"/g, '\\"')}"]`); if (!u) continue;
          const pct = Math.max(0, Math.min(100, Math.round(100 * (+c.hp || 0) / Math.max(1, +c.maxhp || 1)))), b = u.querySelector('.ghp b');
          if (b) { b.style.width = pct + '%'; b.className = pct <= 25 ? 'cr' : pct <= 50 ? 'lo' : ''; }
          u.classList.toggle('down', (+c.hp || 0) <= 0); u.title = c.name + ': ' + Math.max(0, +c.hp || 0) + '/' + (+c.maxhp || 0) + ' HP';
        }
      } catch (e) {}
      /* Claude Duet, 2026-12-25 (polish pass, fresh tester): after the Ember Weasel dropped, the held scene still showed it at full
         hit points. Once the fight is over, a foe the story says dropped, fell or fled is shown as down. */
      try {
        const said = (last.log || []).filter(e => e && e.k === 'dm').slice(-4).map(e => String(e.text || '')).join(' ');
        const won = /\bare (both|all) down\b/i.test(said);
        root.querySelectorAll('.gu.foe').forEach(u => {
          const n = u.dataset.gu || '', esc2 = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const gone = new RegExp(esc2 + '\\s+(drops|falls|is down|dies|is dead|flees|goes down)\\b|' + esc2 + '[^.]{0,30}, and it drops', 'i').test(said) || (won && new RegExp(esc2 + '[^.]*are (both|all) down', 'i').test(said));
          if (gone && !u.classList.contains('down')) { u.classList.add('down'); const b = u.querySelector('.ghp b'); if (b) { b.style.width = '0%'; b.className = 'cr'; } }
        });
      } catch (e) {}
      if (!holdT) holdT = setTimeout(function tick() { holdT = 0; const s = Date.now() - holdAt; if (s > cap || (s > min && !busy && !queue.length)) { delete walked[key]; root = null; key = ''; try { done && done(); } catch (e) {} } else { over(); holdT = setTimeout(tick, 300); } }, 300);
      return true;
    } catch (e) { return false; }
  }
  /* the host says whether this game's fights use the scene (so app/fx.js keeps its pop-up away) */
  function owns() { try { return active() || !!(window.gocScene.on && window.gocScene.on()); } catch (e) { return false; } }
  async function ready() { for (let i = 0; i < 10 && !active(); i++) await wait(100); for (let i = 0; i < 40 && Date.now() < walkUntil; i++) await wait(100); return active(); }
  function active() { try { return !!(root && document.body.contains(root) && root.offsetParent !== null && document.visibilityState !== 'hidden'); } catch (e) { return false; } }

  /* ---------- reading the story for animations ----------
     Claude Duet, 2026-12-15 (every attack, spell, projectile and throwable animated): besides plain hits and misses this
     reads the Table DM's area spells, heals, class powers, Hellish Rebuke, Spirit Guardians and drops, and a looser
     pass catches an AI narrator's free sentences ("Mira hurls a javelin at the Scrap Drone"). */
  const ATKV = 'hits|lands a critical hit on|critically hits|crits|misses|strikes|answers with [\\w ]+?:';
  const FREEV = /\b(slash(?:es)?|stabs?|shoots?|fires?|blasts?|hurls?|throws?|tosses|lobs|swings?|smash(?:es)?|bites?|claws?|rakes?|lunges?|breathes|spits?|sprays?|casts?|unleash(?:es)?|launch(?:es)?|cleaves?|slams?|punch(?:es)?|kicks?|zaps?|strikes?|hits?|attacks?|charges?|gores?|stings?|lashes|whips?|drains?|sends?|looses?|lets? fly)\b/i;
  function eventsOf(text, names) {
    const out = [], esc2 = n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const N = names.slice().sort((a, b) => b.length - a.length).map(esc2).join('|');
    if (!N) return out;
    const sents = String(text || '').split(/(?<=[.!?])\s+(?=[A-Z0-9"'])/);
    const reAtk = new RegExp('^(' + N + ")(?:'s ([A-Z][\\w' -]{1,30}?))? (" + ATKV + ') (?:the )?(' + N + ')?(?:.*?\\bfor (\\d+))?', '');
    const reArea = new RegExp('^(' + N + ') casts ([A-Z][\\w\' -]{1,30}?) \\(DC \\d+\\): (.+)$');
    const reUse = new RegExp('^(' + N + ") uses ([A-Z][\\w' ]{1,30}?)(?: on (" + N + '): \\3| and) regains (\\d+)');
    const reHeal = new RegExp('(' + N + ')(?: regains |: \\1 regains | catches a Second Wind and regains | spends 1 Essence to Gorge and regains )(\\d+)');
    const reDrop = new RegExp('^(' + N + ') (drops|falls|is defeated|is slain|dies|collapses)');
    const reRebuke = new RegExp('^(' + N + ') answers with ([A-Z][\\w\' ]+?): (\\d+)');
    const reTear = /^Spirit Guardians tear at the foes: (.+)$/;
    // techniques and woven spells from app/fusion.js (Claude Duet, 2026-12-22): "N uses Tiger Claw on M for 11 slashing",
    // "N uses T, but M slips it", "N uses T: A takes 6 fire damage, B and C take 3 fire damage each", "N uses T and steadies"
    const TV = "(?:✨ )?(?:uses|weaves) ([A-Z][\\w'’ -]{1,40}?)";
    const reTech = new RegExp('^(' + N + ') ' + TV + ' on (' + N + ') for (\\d+)');
    const reTechMiss = new RegExp('^(' + N + ') ' + TV + ', but (' + N + ') slips it');
    const reTechAoe = new RegExp('^(' + N + ') ' + TV + ': (.+? (?:takes?|shrugs?|shrug) .+)$');
    const reTechWard = new RegExp('^(' + N + ') ' + TV + ' and steadies');
    const BUFF = [[/flies into a Rage/, 'rage'], [/Indulges their sin/, 'indulge'], [/has Mage Armor up/, 'armor'], [/uses Wild Shape/, 'shape'], [/uses Action Surge/, 'surge'], [/Flurry of Blows/, 'flurry'], [/Glutton's Surge/, 'surge'], [/calls down Spirit Guardians/, 'aura'], [/Cutting Words/, 'inspire'], [/Bardic Inspiration gives/, 'inspire'], [/bends the odds/, 'inspire']];
    const listT = s => { const r = []; for (const part of String(s).replace(/\.$/, '').split(/;\s*/)) { const m = part.match(new RegExp('^(' + N + ') (\\d+)')); if (m) r.push({ n: m[1], dmg: +m[2], drop: /drops/.test(part) }); } return r; };
    for (const s0 of sents) {
      const s = s0.trim(); let m;
      if ((m = s.match(reArea))) { out.push({ k: 'atk', who: m[1], spell: m[2], targets: listT(m[3]), hit: true, text: s }); continue; }
      if ((m = s.match(reTear))) { out.push({ k: 'atk', who: '', spell: 'Spirit Guardians', targets: listT(m[1]), hit: true, text: s }); continue; }
      if ((m = s.match(reRebuke))) { out.push({ k: 'atk', who: m[1], spell: m[2], target: '@last', hit: true, dmg: +m[3], text: s }); const dr = s.match(new RegExp('and (' + N + ') drops')); if (dr) out.push({ k: 'drop', who: dr[1] }); continue; }
      if ((m = s.match(reTech))) { out.push({ k: 'atk', who: m[1], spell: m[2], tech: 1, target: m[3], hit: true, dmg: +m[4], text: s }); continue; }
      if ((m = s.match(reTechMiss))) { out.push({ k: 'atk', who: m[1], spell: m[2], tech: 1, target: m[3], hit: false, text: s }); continue; }
      if ((m = s.match(reTechAoe))) { const cl = m[3], tg = names.filter(n => n !== m[1] && cl.includes(n)).map(n => { const d = cl.slice(cl.indexOf(n)).match(/takes? (\d+)/); return { n, dmg: d ? +d[1] : 0 }; }); if (tg.length) { out.push({ k: 'atk', who: m[1], spell: m[2], tech: 1, targets: tg, hit: true, text: s }); continue; } }
      if ((m = s.match(reTechWard))) { out.push({ k: 'buff', who: m[1], kind: 'shield', tech: m[2] }); continue; }
      if ((m = s.match(/^(.+?) casts Shield:/)) && names.includes(m[1])) { out.push({ k: 'buff', who: m[1], kind: 'shield' }); continue; }
      m = s.match(reAtk);
      if (m) {
        const verb = m[3];
        if (/^answers/.test(verb)) continue;
        out.push({ k: 'atk', who: m[1], spell: m[2] || '', target: m[4] || null, hit: verb !== 'misses', crit: /critical|crit/.test(verb), dmg: m[5] ? +m[5] : null, text: s });
        if (/, and it drops/.test(s) && m[4]) out.push({ k: 'drop', who: m[4] });
        continue;
      }
      if ((m = s.match(reUse))) { out.push({ k: 'heal', who: m[1], target: m[3] || m[1], amt: +m[4], spell: m[2] }); continue; }
      m = s.match(reHeal); if (m) { out.push({ k: 'heal', who: m[1], target: m[1], amt: +m[2] }); continue; }
      m = s.match(reDrop); if (m) { out.push({ k: 'drop', who: m[1] }); continue; }
      const bf = BUFF.find(b => b[0].test(s));
      if (bf) { const w = names.find(n => s.startsWith(n)); if (w) { const t = bf[1] === 'inspire' ? (names.find(n => n !== w && s.includes(n)) || w) : w; out.push({ k: 'buff', who: t, kind: bf[1] }); continue; } }
      if (/ (?:are|lie) (?:both |all )?(?:down|dead|defeated)\b/.test(s)) { names.filter(n => s.includes(n)).forEach(n => out.push({ k: 'drop', who: n })); continue; }
      // an AI narrator's free sentence: an actor first, an attack verb, then a target
      if (FREEV.test(s) && !/\b(?:rest|heals?|shops?|buys?|travels?)\b/i.test(s)) {
        const at = names.map(n => ({ n, i: s.indexOf(n) })).filter(o => o.i >= 0).sort((a, b) => a.i - b.i);
        if (at.length >= 2 && at[0].i < 40 && at[1].n !== at[0].n) {
          const vm = s.slice(at[0].i, at[1].i).match(FREEV);
          if (vm) {
            const dm = s.match(/\b(?:for|deals?|dealing|takes?)\s+(\d+)\b/);
            out.push({ k: 'atk', who: at[0].n, spell: (s.match(/\b(?:casts|unleashes|calls down|channels)\s+(?:a |an |the )?([A-Z][\w' -]{2,30}?)(?=[ ,.!]|$)/) || [])[1] || '', target: at[1].n, hit: !/\bmiss(?:es|ed)?\b|\bdodges?\b|glances|goes wide|falls short/i.test(s), crit: /critical|crit\b/i.test(s), dmg: dm ? +dm[1] : null, text: s, free: true });
          }
        }
      }
    }
    return out;
  }

  /* ---------- animation ---------- */
  const seen = {};
  const queue = []; let busy = false;
  const wait = ms => new Promise(r => setTimeout(r, ms));

  /* Claude Duet, 2026-12-22 (Jonathan: "Make the fight animations longer. Maybe slow it down if it's a critical or
     legendary moment. Like a natural 20 or natural 1 and maybe the killing blow on a boss"). Every fight animation now
     plays 1.4x longer at 1x speed. Big moments play 2.5x slower with a banner and a short hold: a natural 20 or critical
     hit, a natural 1 (a miss whose total still beat the AC, or a hero's own die), the blow that drops a boss or the last
     foe, and a hero going down. 2x battle speed halves both, 4x has no slow motion, animations off plays nothing (calm()),
     and a tap on the scene hurries a slow moment along. */
  const TEMPO = 1.4, SLOWMO = 2.5, HOLD = 650;
  let big = null;
  const slowOf = b => spd() >= 4 ? 1 : b ? (b.skip ? 1 : SLOWMO) : TEMPO;
  const tw = (ms, b) => wait(b && b.skip ? Math.min(ms, 60) : ms * slowOf(b) / spd());
  const BOSSN = /\b(boss|god|goddess|king|queen|lord|tyrant|titan|dragon|wyrm|lich|guardian|avatar|warlord|overlord|matriarch|patriarch|prime|emperor|empress|sovereign|herald|colossus|behemoth|leviathan|demon prince|archdevil|the walker)\b/i;
  function isBossU(n) { const u = unit(n); return !!(u && u.classList.contains('foe') && (u.classList.contains('big') || BOSSN.test(n))); }
  function natOf(who) { try { const g = window.gocNat; return g && g.who === who && Date.now() - g.at < 45000 ? g.v : 0; } catch (e) { return 0; } }
  function bigOf(a, targets) {
    if (spd() >= 4) return null;
    const txt = String(a.text || ''), nat = natOf(a.who);
    let b = null;
    if (a.hit !== false && (a.crit || nat === 20)) b = { k: 'n20', t: nat === 20 || /natural 20/i.test(txt) ? 'NATURAL 20!' : 'CRITICAL HIT!' };
    else if (a.hit === false) { const m = txt.match(/\((\d+) vs AC (\d+)/); if (nat === 1 || /natural 1\b|fumbles?/i.test(txt) || (m && +m[1] >= +m[2])) b = { k: 'n1', t: 'NATURAL 1' }; }
    const kill = a.kills && targets.find(t => t.n === a.kills);
    if (kill) {
      const foe = isFoe(kill.n), others = foe && last ? last.foes.map(u => unit(u.n)).filter(u => u && u.dataset.gu !== kill.n && !u.classList.contains('down')) : [];
      if (foe && isBossU(kill.n)) b = { k: 'boss', t: 'BOSS DOWN!' };
      // Claude Duet, 2026-12-27 (fresh tester 4: the slow "FINISHING BLOW" played for an ordinary moth): the last ordinary foe falls at normal speed; Jonathan keeps the slow moments for natural 20s and 1s and boss kills
      else if (!foe) b = { k: 'down', t: kill.n.toUpperCase() + ' IS DOWN' };
    }
    if (b && nat && window.gocNat) window.gocNat = null; // one die, one slow moment
    return b;
  }
  function bigOn(b) {
    if (!b || !root) return; big = b;
    let el = root.querySelector('.gsbig'); if (!el) { el = document.createElement('div'); el.className = 'gsbig'; el.setAttribute('aria-live', 'polite'); root.querySelector('.gscf').appendChild(el); }
    el.textContent = b.t; el.dataset.k = b.k; root.classList.add('slowmo'); root.dataset.big = b.k;
    try { if (navigator.vibrate && (b.k === 'n20' || b.k === 'boss')) navigator.vibrate([30, 40, 60]); } catch (e) {}
  }
  async function dropEv(n) {
    const u = unit(n); if (!u || u.classList.contains('down')) return;
    const b = !isFoe(n) && spd() < 4 ? { k: 'down', t: n.toUpperCase() + ' IS DOWN' } : null;
    bigOn(b); await dropFx(n, b); if (b && !b.skip) await wait(HOLD / spd()); if (b) bigOff();
  }
  /* buff badges (Jonathan: "different colors for buffs"): a coloured glow and a small icon on whoever has it; the colours
     match the buff's effect in app/vfx.js (BUFF_EL). Short ones fade after a few seconds, the rest last the fight. */
  const BADGE = { shield: ['🛡️', '#5ac8f0', 'Shield'], armor: ['🪖', '#b8c4d1', 'Mage Armor', 1], rage: ['💢', '#ff4d5e', 'Rage', 1], indulge: ['🔥', '#ff8a1f', 'Indulging their sin', 1],
    shape: ['🐾', '#7ddc5a', 'Wild Shape', 1], surge: ['⚡', '#fff36b', 'Action Surge'], flurry: ['👊', '#ffb83d', 'Flurry of Blows'], inspire: ['🎵', '#ff8fd0', 'Inspired'],
    aura: ['✨', '#ffe9a0', 'Spirit Guardians', 1], mark: ['🎯', '#b77cff', 'Marked', 1] };
  function badge(U, kind) {
    try {
      const k = BADGE[kind] ? kind : 'aura', [ic, col, name, keep] = BADGE[k];
      let row = U.querySelector('.gbfs'); if (!row) { row = document.createElement('span'); row.className = 'gbfs'; U.appendChild(row); }
      let b = row.querySelector(`[data-k="${k}"]`); if (!b) { b = document.createElement('span'); b.className = 'gbf'; b.dataset.k = k; b.textContent = ic; row.appendChild(b); }
      b.style.setProperty('--bfc', col); b.title = name; b.setAttribute('aria-label', name); U.style.setProperty('--bfc', col); U.classList.add('buffed');
      clearTimeout(b._t);
      if (!keep) b._t = setTimeout(() => { b.remove(); const l = row.lastElementChild; if (!l) U.classList.remove('buffed'); else U.style.setProperty('--bfc', l.style.getPropertyValue('--bfc')); }, 6000 * slowOf(null) / spd());
    } catch (e) {}
  }
  function bigOff() { big = null; if (!root) return; root.classList.remove('slowmo'); delete root.dataset.big; const el = root.querySelector('.gsbig'); if (el) el.remove(); }
  function skipBig() { if (!big || big.skip) return; big.skip = true; try { const V = VFX(), c = canv(); if (V && V.hurry && c) V.hurry(c); } catch (e) {} bigOff(); }
  function unit(n) { return n && root ? root.querySelector(`.gu[data-gu="${CSS.escape(n)}"]`) : null; }
  const living = u => u && !u.classList.contains('down');
  function rel(el, fx, fy) { const a = el.querySelector('.gsp').getBoundingClientRect(), f = root.querySelector('.gscf').getBoundingClientRect(); return [a.left - f.left + a.width * fx, a.top - f.top + a.height * fy]; }
  function centre(el) { return rel(el, .5, .5); }
  function pop(el, text, cls) { const s = document.createElement('span'); s.className = 'gfl ' + (cls || ''); s.textContent = text; el.appendChild(s); setTimeout(() => s.remove(), 1500); }
  function bump(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), 400); }
  function pose(el, p, ms) { if (!el) return; el.dataset.pose = p; clearTimeout(el._pt); el._pt = setTimeout(() => { el.dataset.pose = ''; }, ms); }
  const isFoe = n => !!(last && last.foes.some(u => u.n === n));
  const sideOf = n => !last ? [] : (isFoe(n) ? last.foes : last.party);
  const otherOf = n => !last ? [] : (isFoe(n) ? last.party : last.foes);
  function charOf(ctx, n) { try { return ((ctx && ctx.chars) || []).find(c => c.name === n) || null; } catch (e) { return null; } }
  const VFX = () => window.gocVFX && window.gocVFX.play ? window.gocVFX : null;
  const canv = () => root && root.querySelector('.gscc');
  // where a unit's attack leaves from: a foe's mouth (breath, bite) or hand; a hero's leading side
  function launch(el, n, rec) {
    if (isFoe(n)) { const sp = foeSpr(n); if (sp) { const a = rec && /breath|bite/.test(rec.m + rec.fx) ? sp.mouth : sp.hand; if (a) return rel(el, a[0], a[1]); } return rel(el, .3, .45); }
    return rel(el, .72, .5);
  }
  function recOf(ctx, a) {
    const V = VFX(); if (!V) return null;
    const c = charOf(ctx, a.who), foe = isFoe(a.who);
    let weapon = ''; try { weapon = c ? ((ctx.weapon && ctx.weapon(c)) || c.wield || '') : ''; } catch (e) {}
    let tech = null;
    try { const F = window.gocFusion; if (F && a.spell && (a.tech || !foe)) { const id = a.spell.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); tech = (F.TECH || {})[id] || (c && c.fu ? Object.values(Object.assign({}, c.fu.fz || {})).find(t => t && t.n === a.spell) : null) || null; } } catch (e) {}
    try { return V.recipe({ tech, text: a.text || '', spell: a.spell || '', weapon, cls: c ? c.cls : '', sub: c ? c.sub || '' : '', world: (last && last.world) || '', monster: foe ? a.who.replace(/\s+\d+$/, '') : '', foe, crit: !!a.crit }); } catch (e) { return null; }
  }
  function hitFx(el, hit, crit, dmg, foe) {
    if (!el) return;
    if (hit) { bump(el, 'flash'); bump(el, 'shake'); if (crit) bump(root, 'shake'); if (foe) pose(el, 'hurt', 360); pop(el, crit ? 'CRIT' + (dmg ? ' -' + dmg : '!') : dmg ? '-' + dmg : 'HIT', crit ? 'crit' : ''); }
    else { const g = el.querySelector('.gsp'); g.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${foe ? 10 : -10}px,-6px)` }, { transform: 'translate(0,0)' }], { duration: 320 / spd() }); pop(el, 'MISS', 'miss'); }
  }
  // the attacker's body: lunge for melee, kick back for shots, wind up for throws, rise and glow for spells
  function move(A, rec, dx, ms, hitAt) {
    if (!A || !A.animate) return;
    const g = A.querySelector('.gsp'), m = (rec && rec.m) || 'melee', foe = A.classList.contains('foe');
    pose(A, 'atk', Math.max(300, hitAt + 160));
    try {
      if (m === 'melee') g.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-Math.sign(dx) * 3}px)`, offset: .18 }, { transform: `translateX(${Math.round(dx * 0.42)}px)`, offset: Math.min(.85, Math.max(.3, hitAt / Math.max(1, hitAt + 240))) }, { transform: 'translateX(0)' }], { duration: hitAt + 240, easing: 'ease-in-out' });
      else if (m === 'shoot' || m === 'beam') g.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-Math.sign(dx) * 4}px)`, offset: .3 }, { transform: 'translateX(0)' }], { duration: Math.min(ms, 380) });
      else if (m === 'throw') g.animate([{ transform: 'translateX(0) rotate(0)' }, { transform: `translateX(${-Math.sign(dx) * 4}px) rotate(${-Math.sign(dx) * 8}deg)`, offset: .35 }, { transform: `translateX(${Math.sign(dx) * 5}px) rotate(${Math.sign(dx) * 6}deg)`, offset: .55 }, { transform: 'translateX(0) rotate(0)' }], { duration: Math.min(ms, 520) });
      else if (m === 'cast') g.animate([{ transform: 'translateY(0)', filter: 'none' }, { transform: 'translateY(-4px)', filter: 'brightness(1.6) drop-shadow(0 0 4px #fff8)', offset: .4 }, { transform: 'translateY(0)', filter: 'none' }], { duration: Math.min(ms, 640) });
      else if (m === 'breath') g.animate([{ transform: 'translateX(0) scale(1)' }, { transform: `translateX(${-Math.sign(dx) * 3}px) scale(1.06,.94)`, offset: .25 }, { transform: `translateX(${Math.sign(dx) * 3}px) scale(.96,1.04)`, offset: .5 }, { transform: 'translateX(0) scale(1)' }], { duration: Math.min(ms, 800) });
    } catch (e) {}
    if (foe) {} // the attack frame comes from pose()
  }
  async function playAtk(ctx, a, prev) {
    const V = VFX(), sp = spd(), fast = sp >= 4;
    // who strikes and whom
    let A = unit(a.who);
    let targets = [];
    if (a.targets && a.targets.length) targets = a.targets.map(t => ({ el: unit(t.n), dmg: t.dmg, drop: t.drop, n: t.n })).filter(t => t.el);
    else if (a.target === '@last') { const t = prev && prev.who ? unit(prev.who) : null; if (t) targets = [{ el: t, dmg: a.dmg, n: prev.who }]; }
    else { const B = unit(a.target); if (B) targets = [{ el: B, dmg: a.dmg, n: a.target }]; }
    if (!A && a.spell === 'Spirit Guardians') { const pc = (last ? last.party : []).map(u => unit(u.n)).find(living); A = pc || null; }
    if (!targets.length && A && last) { const o = otherOf(a.who).map(u => unit(u.n)).find(living); if (o) targets = [{ el: o, dmg: a.dmg, n: o.dataset.gu }]; }
    if (!A || !targets.length) return;
    const msg = root.querySelector('.gscmsg'), rec = recOf(ctx, a), b = bigOf(a, targets), sl = slowOf(b);
    bigOn(b);
    if (!fast) { msg.textContent = a.spell ? (a.who ? a.who + ': ' : '') + a.spell : a.who + ' → ' + (targets.length > 1 ? targets.length + ' foes' : targets[0].n || ''); msg.classList.add('on'); }
    const pa = launch(A, a.who, rec), pts = targets.map(t => centre(t.el)), dx = pts[0][0] - pa[0];
    // area spells hit every listed target; a single strike can miss
    const hits = targets.map(() => a.hit !== false);
    const fe = isFoe(targets[0].n);
    if (V && rec && canv()) {
      let tm = null; try { tm = V.timing(rec, { from: pa, to: pts, speed: sp, slow: sl }); } catch (e) {}
      const first = tm && tm.hits && tm.hits.find(v => v != null);
      move(A, rec, dx, tm ? tm.ms : 500, first != null ? first : 260);
      await V.play(canv(), { recipe: rec, from: pa, to: pts, hit: hits, crit: !!a.crit, speed: sp, slow: sl, dir: dx >= 0 ? 1 : -1,
        onImpact: (i, h) => { const t = targets[i]; if (t) hitFx(t.el, h, a.crit, t.dmg, fe); } });
    } else {
      move(A, { m: 'melee' }, dx, 420 * sl / sp, 200 * sl / sp); await wait(260 * sl / sp); targets.forEach((t, i) => hitFx(t.el, hits[i], a.crit, t.dmg, fe));
    }
    for (const t of targets) if (t.drop || (a.kills === t.n && b)) await dropFx(t.n, b);
    if (b && !b.skip) await wait(HOLD / sp);
    await tw(fast ? 80 : 160, b);
    bigOff(); msg.classList.remove('on');
  }
  function deathKind(n) {
    if (!isFoe(n)) return '';
    const p = (window.gocSprites && gocSprites.plan) ? gocSprites.plan(n.replace(/\s+\d+$/, '')) : famOf(n);
    return /robot|drone|vehicle|tower/.test(p) ? 'robot' : /ghost/.test(p) ? 'ghost' : /undead/.test(p) ? 'undead' : /ooze|blob/.test(p) ? 'blob' : /plant/.test(p) ? 'plant' : 'poof';
  }
  async function dropFx(n, b) {
    const u = unit(n); if (!u || u.classList.contains('down')) return;
    const V = VFX(), k = deathKind(n);
    if (V && V.death && k && canv() && spd() < 4) { const p = centre(u); V.death(canv(), { kind: k, at: p, speed: spd(), slow: slowOf(b) }); await tw(180, b); }
    u.classList.add('down'); await tw(220, b);
  }
  async function playHeal(v) {
    const T = unit(v.target || v.who), H = unit(v.who) || T, V = VFX(); if (!T) return;
    if (V && V.heal && canv() && spd() < 4) {
      if (H && H !== T) { const r = recOf({}, { who: v.who, spell: v.spell || 'Healing Word', text: '' }); if (r && r.m === 'cast') move(H, r, 0, 500, 200); }
      await V.heal(canv(), { from: H ? centre(H) : centre(T), to: [centre(T)], speed: spd(), slow: slowOf(null) });
    }
    pop(T, '+' + v.amt, 'heal'); T.classList.remove('down'); await tw(200, null);
  }
  async function playBuff(ctx, v) {
    const U = unit(v.who), V = VFX(); if (!U || !V || !V.buff || !canv() || spd() >= 4) return;
    const c = charOf(ctx, v.who), sin = c && /sinful/i.test(c.cls || '') ? ((String(c.sub || '').match(/wrath|gluttony|sloth|envy|pride|lust|greed/i) || [])[0] || '').toLowerCase() : '';
    await V.buff(canv(), { kind: v.kind, at: centre(U), to: [centre(U)], sin: sin || undefined, speed: spd(), slow: slowOf(null) });
    badge(U, v.kind);
  }
  async function pump() { if (busy) return; busy = true; try { while (queue.length) { const j = queue.shift(); try { await j(); } catch (e) {} } } finally { busy = false; } }
  function push(j) { if (queue.length > 10) queue.splice(0, queue.length - 8); queue.push(j); pump(); }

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
        let prev = null;
        // the blow just before a drop of its own target is the killing blow (for slow motion)
        evs.forEach((v, i) => { const d = evs[i + 1]; if (v.k === 'atk' && d && d.k === 'drop' && (d.who === v.target || (v.targets || []).some(t => t.n === d.who && t.drop))) v.kills = d.who; });
        for (const v of evs.slice(-14)) {
          if (v.k === 'atk') { const p = prev; push(async () => { if (await ready()) await playAtk(ctx, v, p); }); prev = v; }
          else if (v.k === 'heal') push(async () => { await ready(); await playHeal(v); });
          else if (v.k === 'buff') push(async () => { if (await ready()) await playBuff(ctx, v); });
          else if (v.k === 'drop') push(async () => { await ready(); await dropEv(v.who); });
        }
      } catch (e) {}
    },
    test: { eventsOf, famOf }
  };
})();
