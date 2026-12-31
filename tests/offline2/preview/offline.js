/* Offline play (Claude Duet, 2026-12-31, Jonathan: "Make it work offline"). Registers sw.js for this build folder, then
   has it save every picture and the fonts in small batches while the game is open online, with a small progress note.
   The core game (page, scripts, book data) is saved by the worker itself before it takes over.
   AI settings shows the state (window.gocOfflineText). ?offlinetest=1 / ?offlinetest=0 turns the worker's network-off
   test mode on or off (see standalone-src/sw.js). */
(function(){
if(!('serviceWorker' in navigator))return;
if(!(location.protocol==='https:'||location.hostname==='localhost'||location.hostname==='127.0.0.1'))return;
const FONT_CSS=(document.querySelector('link[rel="stylesheet"][href^="https://fonts.googleapis.com/"]')||{}).href;
const ST={state:'starting',done:0,total:0,left:0};window.gocOffline=ST;
window.gocOfflineText=()=>ST.sim?`Offline test mode is on: the game acts as if there were no internet. Saved: ${ST.done} of ${ST.total} pictures, ${ST.fonts||0} font files.`:
  ST.state==='ready'?'Offline play: ready. Everything is saved on this device.':
  ST.state==='saving'?`Offline play: saving pictures, ${ST.done} of ${ST.total}. Keep the game open on Wi-Fi.`:
  ST.state==='partial'?`Offline play: ${ST.left} pictures still to save. They save next time the game is open online; the game itself already works offline.`:
  ST.state==='nocore'?'Offline play: not ready yet. Open the game once with internet.':'Offline play: checking…';
let pill=null,hideT=0;
function show(text,ok,stay){if(!document.body)return;if(!pill){pill=document.createElement('div');pill.id='gocOffPill';pill.setAttribute('role','status');
  pill.style.cssText='position:fixed;left:50%;transform:translateX(-50%);bottom:calc(84px + env(safe-area-inset-bottom));z-index:9997;max-width:min(92vw,420px);padding:8px 14px;border-radius:99px;font:600 13px/1.35 system-ui;color:#e8eef0;background:#152027ee;border:1px solid #2c3b44;box-shadow:0 4px 14px #0007;text-align:center;cursor:pointer';
  pill.onclick=()=>{pill.style.display='none'};document.body.appendChild(pill)}
  pill.textContent=text;pill.style.borderColor=ok?'#2fb5b0':'#2c3b44';pill.style.display='block';clearTimeout(hideT);if(!stay)hideT=setTimeout(()=>{if(pill)pill.style.display='none'},6000)}
const ask=(w,msg,ms)=>new Promise((res,rej)=>{const ch=new MessageChannel();const t=setTimeout(()=>rej(new Error('no answer')),ms||60000);ch.port1.onmessage=e=>{clearTimeout(t);res(e.data)};w.postMessage(msg,[ch.port2])});
const worker=async()=>{const r=await navigator.serviceWorker.ready;return r.active};
async function sync(){
  const w=await worker();if(!w)return;
  let s=await ask(w,{type:'goc-status'},20000);ST.sim=!!s.sim;ST.fonts=s.fonts;ST.total=s.total;ST.left=s.missing.length;ST.done=s.total-s.missing.length;
  if(ST.sim){ST.state='ready';show('Offline test mode: no internet in this game',true);return}
  if(!s.core){ST.state='nocore';return}
  if(!navigator.onLine){ST.state=s.missing.length?'partial':'ready';if(!s.missing.length)show('Playing offline',true);return}
  /* the page's Google Fonts: the style sheet and its latin font files (about 10) */
  if(FONT_CSS&&(s.fonts||0)<6){try{const f=await ask(w,{type:'goc-fonts',css:FONT_CSS},60000);if(f)ST.fonts=f.ok}catch(e){}}
  if(!s.missing.length){ST.state='ready';return}
  ST.state='saving';const list=s.missing.slice();let bad=0;
  while(list.length){
    if(!navigator.onLine)break;
    show(`Saving the game for offline play: ${ST.done} of ${ST.total} pictures`,false,true);
    const part=list.splice(0,16);let r;try{r=await ask(w,{type:'goc-art',list:part},120000)}catch(e){r={ok:0,bad:part.length}}
    ST.done+=r.ok||0;bad+=r.bad||0;ST.left=ST.total-ST.done;if(bad>40)break;
  }
  ST.left=ST.total-ST.done;
  if(!ST.left){ST.state='ready';show('✓ Ready to play offline',true)}
  else{ST.state='partial';show(`Offline save paused with ${ST.left} pictures left. It finishes next time the game is open online.`,false)}
}
/* A line in the ⚙️ Settings sheet, added here like sound.js does, so the page's own files stay as they are. */
let hookQ=false;
function hook(){hookQ=false;const ss=document.querySelector('#setPop .setSheet');if(!ss)return;let p=ss.querySelector('#gocOffSet');
  if(!p){ss.insertAdjacentHTML('beforeend','<h4 class="setH">Offline play</h4><p class="muted" id="gocOffSet" style="margin:4px 0 0"></p>');p=ss.querySelector('#gocOffSet')}
  const t=window.gocOfflineText();if(p.textContent!==t)p.textContent=t}
try{new MutationObserver(()=>{if(!hookQ){hookQ=true;requestAnimationFrame(hook)}}).observe(document.documentElement,{childList:true,subtree:true})}catch(e){}
function start(){
  try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist().catch(()=>{})}catch(e){}
  const q=new URLSearchParams(location.search),sim=q.get('offlinetest');
  navigator.serviceWorker.register('sw.js').then(async reg=>{
    if(sim==='1'||sim==='0'){const w=await worker();if(w)try{await ask(w,{type:'goc-sim',on:sim==='1'},10000)}catch(e){}}
    reg.update().catch(()=>{});
    setTimeout(()=>sync().catch(()=>{}),1500);
  }).catch(()=>{ST.state='nocore'});
}
if(document.readyState==='complete')start();else addEventListener('load',start);
})();
