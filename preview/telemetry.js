/* Tester reports (Claude Duet, 2026-12-13). Phone version only: build_standalone.py loads this right after gate.js.
   Three kinds of report, all tagged with the tester's invite name (window.gocTester.slug) and a session id:
   1. Feedback: the 💬 Feedback sheet calls gocTel.feedback(); it carries the tester's note plus the open game
      (the save itself, the last log lines and stats events), so the bug can be loaded and replayed.
   2. Crash reports: uncaught errors, rejected promises, console.error calls and files that fail to load.
   3. Play stats (testers can turn these off): games started, heroes picked, deaths and what killed them, downs,
      level-ups, where people stop playing, session length, screens visited and which buttons get used.
   Where reports go: telemetry.json {"endpoint": "<collector URL>"} (tools/feedback/README.md). The collector is
   a Google Apps Script web app that writes to Jonathan's Google Sheet; any endpoint that accepts the same JSON POST
   works (swap it in telemetry.json, no code change). With no endpoint, reports wait in this browser (capped)
   and go out once one is set.
   Never sent: the AI key, invite codes, anything typed outside the game, contacts, location.
   Owner: Claude Duet. Other files only call window.gocTel; ask in NOTES.md before changing the event shape,
   because the collector's sheets read these field names. */
(function(){
'use strict';
const Q='goc-tel-q',OPT='goc-tel-stats',ACK='goc-tel-ack',LAST='goc-tel-last',SEEN='goc-tel-seen';
const T0=Date.now(),SID=T0.toString(36)+Math.random().toString(36).slice(2,6);
const MAXQ=400,ERRCAP=25,FBCAP=400000;
let cfg={endpoint:'',build:null},cfgLoaded=false,sending=false,errN=0;
const errSeen=new Map(),use={},screens={};let lastClick='',scrKey='',scrAt=Date.now();
const ls={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}},del(k){try{localStorage.removeItem(k)}catch(e){}}};
const cut=(s,n)=>{s=String(s==null?'':s);return s.length>n?s.slice(0,n)+'…':s};
const H=()=>window.gocHost||null;
const Sx=()=>{try{return H()&&H().S}catch(e){return null}};
const Gx=()=>{try{const s=Sx();return s&&s.game}catch(e){return null}};

/* ---------- who, where, which build ---------- */
function who(){const t=window.gocTester;return t?{id:t.slug,role:t.owner?'owner':'tester'}:{id:null,role:'none'}}
const channel=()=>/\/preview\//.test(location.pathname)?'preview':'testers';
function device(){const u=navigator.userAgent||'';
 const os=/iPhone|iPod/.test(u)?'iPhone':/iPad/.test(u)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)?'iPad':/Android/.test(u)?'Android':/Windows/.test(u)?'Windows':/Mac/.test(u)?'Mac':/CrOS/.test(u)?'ChromeOS':/Linux/.test(u)?'Linux':'other';
 const br=/SamsungBrowser/.test(u)?'Samsung':/EdgA?\//.test(u)?'Edge':/Firefox|FxiOS/.test(u)?'Firefox':/CriOS|Chrome\//.test(u)?'Chrome':/Safari\//.test(u)?'Safari':'other';
 const ver=(u.match(/(?:OS |Android |Windows NT |Mac OS X )([\d._]+)/)||[])[1]||'';
 return{os,osv:ver.replace(/_/g,'.'),browser:br,w:innerWidth,h:innerHeight,dpr:devicePixelRatio||1,touch:navigator.maxTouchPoints>0,
  installed:!!(matchMedia('(display-mode: standalone)').matches||navigator.standalone),lang:navigator.language||'',mem:navigator.deviceMemory||null,
  net:(navigator.connection||{}).effectiveType||null}}
function aiName(){try{return window.gocAIName?window.gocAIName():null}catch(e){return null}}
function screen(){const S=Sx();if(!S)return'loading';const g=S.game;if(g)return(g.type==='god'?'god':'game')+':'+(S.tab||S.mt||'story');return'menu:'+(S.menu||'home')}
function gameCtx(g){g=g||Gx();if(!g)return null;let mode='CORE';try{mode=H().gmode(g)}catch(e){mode=g.mode||'CORE'}
 return{id:g.id,world:g.world,mode,type:g.type||'party',dm:g.dm&&g.dm.type,solo:!!g.hero,style:g.style||null,turn:g.turnNo||0,
  scene:cut(g.scene||'',160),floor:g.dive?g.dive.floor:null,town:g.town&&(g.town.name||g.town.id)||null,ai:aiName()}}
function heroOf(c){return{name:cut(c.name,40),cls:c.cls,race:c.race,sub:c.sub||null,lv:c.level,hp:c.hp,maxhp:c.maxhp,ac:c.ac,ai:c.ctrl==='ai'}}
function recentLog(n,w){const S=Sx();return((S&&S.log)||[]).slice(-n).map(e=>({k:e.k,who:cut(e.who,40),text:cut(e.text,w||240)}))}

/* ---------- the queue ---------- */
function load(){try{return JSON.parse(ls.get(Q)||'[]')}catch(e){return[]}}
function store(q){if(q.length>MAXQ){const keep=q.filter(e=>e.type==='feedback'||e.cat==='crash');const rest=q.filter(e=>!(e.type==='feedback'||e.cat==='crash'));q=keep.slice(-150).concat(rest.slice(-(MAXQ-Math.min(150,keep.length))))}
 let s=JSON.stringify(q);while(s.length>1500000&&q.length>1){q.shift();s=JSON.stringify(q)}ls.set(Q,s)}
const statsOn=()=>ls.get(OPT)!=='off';
const acked=()=>!!ls.get(ACK);
function make(type,cat,data,full){const w=who();
 const e={type,cat,ts:new Date().toISOString(),sid:SID,tester:w.id,role:w.role,channel:channel(),build:cfg.build,screen:screen(),data:data||{}};
 if(full)e.dev=device();else{const d=device();e.dev={os:d.os,browser:d.browser,installed:d.installed}}
 return e}
function add(type,cat,data,full){if(cat==='stats'&&!statsOn())return null;const e=make(type,cat,data,full);const q=load();q.push(e);store(q);return e}
/* stats wait until the tester has seen the notice; feedback and crash reports always go */
function ready(e){return e.cat!=='stats'||acked()}
async function flush(beacon){if(!cfg.endpoint||sending)return false;let q=load();const out=q.filter(ready).slice(0,beacon?25:60);if(!out.length)return true;
 const body=JSON.stringify({app:'goc',v:1,events:out});const drop=()=>{const ids=new Set(out.map(e=>e.ts+e.sid+e.type));store(load().filter(e=>!ids.has(e.ts+e.sid+e.type)))};
 if(beacon&&navigator.sendBeacon&&body.length<60000){try{if(navigator.sendBeacon(cfg.endpoint,new Blob([body],{type:'text/plain;charset=utf-8'}))){drop();return true}}catch(e){}}
 sending=true;try{await fetch(cfg.endpoint,{method:'POST',mode:'no-cors',headers:{'Content-Type':'text/plain;charset=utf-8'},body,keepalive:body.length<60000});drop();return true}
 catch(e){return false}finally{sending=false}}

/* ---------- config: telemetry.json next to the page (written by build_standalone.py) ---------- */
async function loadCfg(){try{const r=await fetch('telemetry.json',{cache:'no-store'});if(r.ok){const j=await r.json();cfg={endpoint:String(j.endpoint||'').trim(),build:j.build||null}}}catch(e){}
 if(cfg.endpoint&&!/^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)[:/])/.test(cfg.endpoint))cfg.endpoint=''; /* https only; localhost for tests */cfgLoaded=true}

/* ---------- 2. crash reports ---------- */
function crash(kind,msg,stack,src,late){if(!window.gocTester){if(!late)setTimeout(()=>crash(kind,msg,stack,src,true),4000);return}const key=kind+'|'+cut(msg,160)+'|'+(src||'');const n=(errSeen.get(key)||0)+1;errSeen.set(key,n);
 if(n>1||errN>=ERRCAP)return;errN++;const g=Gx();
 add(kind,'crash',{msg:cut(msg,500),stack:cut(stack||'',2500),src:cut(src||'',300),lastClick,up:Math.round((Date.now()-T0)/1000),game:gameCtx(g),log:g?recentLog(10,200):[]},true);
 flush();if(kind==='crash')toast()}
window.addEventListener('error',e=>{const t=e.target;
 if(t&&t!==window&&(t.src||t.href)){const src=t.src||t.href;if(/\/art\//.test(src)||/\.(js|json|css)(\?|$)/.test(src))crash('load_error','A file did not load: '+(t.tagName||'').toLowerCase(),'',src.replace(location.origin,''));return}
 crash('crash',e.message||'Script error',e.error&&e.error.stack,(e.filename||'').replace(location.origin,'')+':'+(e.lineno||0)+':'+(e.colno||0))},true);
window.addEventListener('unhandledrejection',e=>{const r=e.reason||{};crash('crash','Unhandled promise: '+(r.message||String(r)),r.stack,'')});
const ce=console.error.bind(console);console.error=function(...a){try{crash('console',a.map(x=>x&&x.message?x.message:typeof x==='string'?x:(()=>{try{return JSON.stringify(x)}catch(e){return String(x)}})()).join(' '),(a.find(x=>x&&x.stack)||{}).stack,'')}catch(e){}return ce(...a)};
let toasted=false;
function toast(){if(toasted||!document.body)return;toasted=true;const d=document.createElement('div');d.id='telToast';d.setAttribute('role','status');
 d.innerHTML='<span>Something went wrong, and a report was sent. Tell Jonathan what you were doing?</span><button data-tel="fb">💬 Tell him</button><button data-tel="x" aria-label="Close">✕</button>';
 document.body.appendChild(d);setTimeout(()=>d.remove(),15000)}

/* ---------- 3. play stats ---------- */
let curG=null,heroes={},logN=0,gAt=0,turnAt=0,evN=0,lastCtx=null;
function partyRows(g){return(g.chars||[]).map(heroOf)}
function watch(){const S=Sx();if(!S)return;const g=S.game;
 // screens: seconds per screen
 const k=screen();if(k!==scrKey){if(scrKey)screens[scrKey]=(screens[scrKey]||0)+Math.round((Date.now()-scrAt)/1000);scrKey=k;scrAt=Date.now()}
 if(!g||g.type==='god'){if(curG&&(!g||g.id!==curG))leave('closed');if(g&&g.type==='god'&&curG!==g.id){curG=g.id;gAt=Date.now();add('game_open','stats',{game:gameCtx(g)})}return}
 if(g.id!==curG){if(curG)leave('switched');curG=g.id;gAt=Date.now();turnAt=g.turnNo||0;lastCtx=gameCtx(g);logN=(S.log||[]).length;evN=((g.stats||{}).ev||[]).length;heroes={};
  (g.chars||[]).forEach(c=>{heroes[c.name]={lv:c.level,hp:c.hp,dead:(c.conds||[]).some(x=>/^dead$/i.test(x))}});
  const isNew=Date.now()-(g.created||0)<120000,ctx=gameCtx(g);
  add(isNew?'game_new':'game_open','stats',{game:ctx,party:partyRows(g)});
  if(isNew)(g.chars||[]).forEach(c=>add('pick','stats',{cls:c.cls,race:c.race,sub:c.sub||null,lv:c.level,ai:c.ctrl==='ai',world:g.world,mode:ctx.mode,solo:!!g.hero}));
  return}
 const ctx=gameCtx(g);lastCtx=ctx;
 for(const c of g.chars||[]){const h=heroes[c.name]||(heroes[c.name]={lv:c.level,hp:c.hp,dead:false});const dead=(c.conds||[]).some(x=>/^dead$/i.test(x));
  if(dead&&!h.dead){add('death','stats',{...heroOf(c),world:g.world,mode:ctx.mode,turn:ctx.turn,scene:ctx.scene,floor:ctx.floor,cause:causeOf(c.name),mins:Math.round((Date.now()-gAt)/60000),log:recentLog(8,200)})}
  else if(c.hp<=0&&h.hp>0&&!dead){add('down','stats',{...heroOf(c),world:g.world,mode:ctx.mode,turn:ctx.turn,scene:ctx.scene,floor:ctx.floor,cause:causeOf(c.name)})}
  if(c.level>h.lv)add('level_up','stats',{...heroOf(c),from:h.lv,world:g.world,mode:ctx.mode,turn:ctx.turn,mins:Math.round((Date.now()-gAt)/60000)});
  h.lv=c.level;h.hp=c.hp;h.dead=dead}
 const ev=(g.stats||{}).ev||[];if(ev.length<evN)evN=0;evN=ev.length;logN=(S.log||[]).length;
 if(g.dive&&g.dive.floor&&g.dive.floor!==heroes.__floor){if(heroes.__floor)add('dive_floor','stats',{floor:g.dive.floor,world:g.world,turn:ctx.turn,party:partyRows(g).map(h=>h.cls+' '+h.lv+(h.hp<=0?' (down)':''))});heroes.__floor=g.dive.floor}}
/* what downed or killed a hero: the latest log line that names them and reads like a hit */
function causeOf(name){const L=recentLog(14,400).reverse();const hit=/hits|strikes|bites|claws|slams|stabs|shoots|blasts|burns|damage|slashes|crushes|smashes|attacks/i;
 for(const e of L){if(e.text.includes(name)&&hit.test(e.text)){const m=e.text.match(/(?:^|\.\s+|\n)([A-Z][\w' -]{1,40}?)\s+(?:hits|strikes|bites|claws|slams|stabs|shoots|blasts|burns|slashes|crushes|smashes|attacks)/);return cut(m?m[1]:e.text,120)}}
 const f=L.find(e=>e.text.includes(name));return f?cut(f.text,120):''}
function leave(why){const c=lastCtx||{};add('game_leave','stats',{why,mins:Math.round((Date.now()-gAt)/60000),turnsPlayed:Math.max(0,(c.turn||0)-turnAt),game:c,lastScreen:scrKey});curG=null;heroes={};lastCtx=null}
/* where they stopped: saved on every pause, sent with the next session if the app was killed */
function snapshot(){const g=Gx();return{at:new Date().toISOString(),screen:screen(),game:gameCtx(g),party:g?partyRows(g).map(h=>({cls:h.cls,lv:h.lv,hp:h.hp,maxhp:h.maxhp})):null,mins:Math.round((Date.now()-T0)/60000)}}
function pause(why){const k=screen();screens[k]=(screens[k]||0)+Math.round((Date.now()-scrAt)/1000);scrAt=Date.now();
 const snap=snapshot();ls.set(LAST,JSON.stringify(snap));
 add('pause','stats',{why,...snap,use:{...use},screens:{...screens}});for(const x in use)delete use[x];for(const x in screens)delete screens[x];flush(true)}
document.addEventListener('click',e=>{const b=e.target&&e.target.closest&&e.target.closest('button,[role=button],.chip,a[data-mt],summary');if(!b)return;
 if(b.closest('#telNote,#telToast')){const a=b.dataset.tel;if(a)telAct(a,b);return}
 let lab=b.id?'#'+b.id:'';const txt=(b.getAttribute('aria-label')||b.textContent||'').replace(/\s+/g,' ').trim();
 if(!lab||/^#(send|ok|go)$/.test(lab))lab=(lab?lab+' ':'')+txt.replace(/\d+/g,'#').slice(0,30);if(!lab)return;
 lastClick=cut(lab,40);use[lastClick]=(use[lastClick]||0)+1},true);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')pause('hidden');else{scrAt=Date.now();flush()}});
window.addEventListener('pagehide',()=>{if(document.visibilityState!=='hidden')pause('closed')});
window.addEventListener('online',()=>flush());

/* ---------- the notice and the opt-out ---------- */
const css='#telNote{position:fixed;left:10px;right:10px;bottom:calc(70px + env(safe-area-inset-bottom));z-index:9990;max-width:460px;margin:0 auto;background:#152027;color:#e8eef0;border:1px solid #2c3b44;border-radius:14px;padding:14px 16px;font:14.5px/1.45 system-ui;box-shadow:0 8px 30px #0008}'+
 '#telNote h3{margin:0 0 6px;font-size:16px}#telNote ul{margin:4px 0 8px;padding-left:18px}#telNote p{margin:6px 0}#telNote .tr{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}'+
 '#telNote button,#telToast button{min-height:44px;border-radius:10px;border:1px solid #2c3b44;background:#1d2a32;color:inherit;font-weight:600;padding:0 14px;cursor:pointer}#telNote .pri{background:#2fb5b0;border-color:#2fb5b0;color:#04201f;flex:1}'+
 '#telToast{position:fixed;left:10px;right:10px;top:calc(52px + env(safe-area-inset-top));z-index:9991;max-width:460px;margin:0 auto;display:flex;gap:8px;align-items:center;background:#3b2a12;color:#f3e7d3;border-radius:12px;padding:8px 10px;font:14px/1.4 system-ui;box-shadow:0 6px 20px #0008}#telToast span{flex:1}#telToast button{background:#0003;border-color:#0004}';
function noteHTML(){return'<h3>📊 Help test the game</h3><p>While you play, this test version sends Jonathan:</p><ul>'+
 '<li><b>Crash and error reports</b>, so bugs get fixed.</li>'+
 '<li><b>Play stats:</b> heroes picked, deaths and what caused them, levels, which buttons and screens you use, and where you stop playing.</li>'+
 '<li><b>Anything you send with 💬 Feedback</b>, with your current game attached.</li></ul>'+
 '<p style="font-size:13px;opacity:.8">Reports carry your invite name, your device type and screen size. Not your AI key, not anything you type outside the game, no contacts and no location. You can change this any time in 💬 Feedback.</p>'+
 '<div class="tr"><button class="pri" data-tel="on">Keep stats on</button><button data-tel="off">Turn stats off</button></div>'}
function showNote(){if(document.getElementById('telNote')||acked()||!window.gocTester||!document.body)return;
 const T=window.gocTester;if(ls.get('goc-welcomed')!==T.slug&&document.querySelector('.welcomebox'))return; // after the welcome card
 if(document.getElementById('gocLock'))return;const d=document.createElement('div');d.id='telNote';d.setAttribute('role','dialog');d.setAttribute('aria-label','What this test version sends');d.innerHTML=noteHTML();document.body.appendChild(d)}
function setStats(on){ls.set(OPT,on?'on':'off');ls.set(ACK,new Date().toISOString());if(!on){store(load().filter(e=>e.cat!=='stats'))}else flush()}
function telAct(a){if(a==='on'||a==='off'){setStats(a==='on');const n=document.getElementById('telNote');if(n)n.remove()}
 else if(a==='fb'){const t=document.getElementById('telToast');if(t)t.remove();try{window.fbOpen&&window.fbOpen()}catch(e){}}
 else if(a==='x'){const t=document.getElementById('telToast');if(t)t.remove()}}

/* ---------- 1. feedback ---------- */
function gameDump(){const g=Gx(),S=Sx();if(!g)return null;let save;try{save=JSON.parse(JSON.stringify(g))}catch(e){save=null}
 return{ctx:gameCtx(g),party:partyRows(g),log:recentLog(60,600),stats:((g.stats||{}).ev||[]).slice(-200),save}}
/* kind, text, attach: from the Feedback sheet. Resolves 'sent', 'queued' (offline or no collector yet) or 'off'. */
async function feedback(o){o=o||{};const d={kind:cut(o.kind||'Feedback',60),text:cut(o.text||'',4000),lastClick,up:Math.round((Date.now()-T0)/60000),errors:[...errSeen.keys()].slice(0,15),
 settings:{fx:ls.get('goc-fx'),qol:cut(ls.get('goc-qol')||'',300),auto:cut(ls.get('goc-auto')||'',300),ai:aiName(),stats:statsOn()}};
 if(o.attach!==false){let gd=gameDump();if(gd){let s=JSON.stringify(gd);if(s.length>FBCAP){gd.save=null;gd.saveDropped=true;s=JSON.stringify(gd)}if(s.length>FBCAP)gd.log=gd.log.slice(-20);d.game=gd}}
 const e=make('feedback','feedback',d,true);if(!cfgLoaded)await loadCfg();
 if(cfg.endpoint){try{await fetch(cfg.endpoint,{method:'POST',mode:'no-cors',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({app:'goc',v:1,events:[e]})});flush();return'sent'}catch(x){}}
 /* offline or no collector yet: keep it on the phone (without the full save if that would not fit) and send it later */
 const q=load();if(JSON.stringify(e).length>200000&&e.data.game){e.data.game.save=null;e.data.game.saveDropped='kept offline'}q.push(e);store(q);return'queued'}


/* ---------- replay (owner links only): load a tester's attached game from a Feedback report ---------- */
/* Paste the report from the sheet's Details cell or its Drive file; it becomes a new local game "Replay: …". */
function replayLoad(txt){let j;try{j=JSON.parse(String(txt).trim().replace(/^'/,''))}catch(e){return'That is not a report (it should start with {).'}
 const d=j.data||j,gd=d.game||{},save=gd.save;if(!save||!save.chars)return'This report has no game attached.';
 const S=Sx(),uid=(S&&S.uid)||'local',id=Date.now().toString(36)+'rp',g=JSON.parse(JSON.stringify(save));const old=g.owner;
 g.id=id;g.owner=uid;g.title='Replay: '+(j.tester||'tester')+' – '+cut(d.kind||'feedback',30);g.updated=Date.now();
 (g.chars||[]).forEach(c=>{if(c.ctrl!=='ai')c.ctrl=uid});if(g.dm&&g.dm.uid===old)g.dm.uid=uid;
 let o={};try{o=JSON.parse(ls.get('ct-store')||'{}')}catch(e){}o['games/'+id]=g;
 (gd.log||[]).forEach((e,i)=>{o['games/'+id+'/log/r'+i]={ts:Date.now()-((gd.log.length-i)*1000),k:e.k,who:e.who||'',text:e.text||'',by:uid}});
 try{localStorage.setItem('ct-store',JSON.stringify(o))}catch(e){return'Not enough room on this device to load it.'}
 setTimeout(()=>location.reload(),600);return'Loaded. Opening the game list…'}
function replayUI(){if(!(window.gocTester&&window.gocTester.owner))return;let pop=document.getElementById('invPop');if(!pop){pop=document.createElement('div');pop.id='invPop';document.body.appendChild(pop)}
 pop.innerHTML='<div class="invsheet" role="dialog" aria-label="Load a tester report"><button class="invx" data-fb="close" aria-label="Close">✕</button><h3 style="margin:0 44px 8px 0">🔁 Load a tester\'s game</h3><label for="rpText">Paste the report (the Details cell or the Drive file)</label><textarea id="rpText" rows="6" placeholder="{&quot;kind&quot;:…}"></textarea><button class="pri" id="rpGo" style="width:100%;min-height:48px;margin-top:8px">Load it as a new game</button><p class="muted" id="rpMsg" role="status" style="font-size:13px"></p></div>';
 pop.querySelector('#rpGo').onclick=()=>{pop.querySelector('#rpMsg').textContent=replayLoad(pop.querySelector('#rpText').value)}}

/* ---------- start ---------- */
function start(){const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
 loadCfg().then(()=>{if(!window.gocTester)return;let prev=null;try{prev=JSON.parse(ls.get(LAST)||'null')}catch(e){}
  const first=!ls.get(SEEN);ls.set(SEEN,ls.get(SEEN)||new Date().toISOString());
  add('session','stats',{first,since:ls.get(SEEN),prev,stats:statsOn(),ai:aiName(),release:ls.get('goc-seen-release')},true);flush()});
 setInterval(()=>{if(document.visibilityState!=='visible')return;try{watch()}catch(e){}if(acked()||!window.gocTester)return;showNote()},2500);
 setInterval(()=>{if(document.visibilityState==='visible')flush()},45000)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start);else start();
window.gocTel={feedback,replayUI,replayLoad,statsOn,setStats,ready:()=>!!cfg.endpoint,queued:()=>load().length,flush,_watch:watch,_cfg:()=>cfg};
})();
