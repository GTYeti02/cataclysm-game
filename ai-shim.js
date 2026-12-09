/* God of the Cataclysm — standalone AI connector.
   Stands in for the Claude artifact runtime: the game asks for 'sample' (AI), 'tts' (voice) and 'downloads'.
   You bring your own AI key (Grok by default). Keys stay in this browser's localStorage and go only to the provider you pick. */
(function(){
const LSK='goc-ai';
const PRESETS={
  none:{name:'No AI (Table DM)',kind:'none',url:'',model:'-',keyHint:'(not needed)',help:'The Table DM runs every mode from the books and real dice. No key, no cost.'},
  grok:{name:'Grok (xAI)',kind:'openai',url:'https://api.x.ai/v1/chat/completions',model:'grok-4',keyHint:'xai-…',help:'Make a key at console.x.ai'},
  claude:{name:'Claude (Anthropic)',kind:'anthropic',url:'https://api.anthropic.com/v1/messages',model:'claude-sonnet-5-5',keyHint:'sk-ant-…',help:'Make a key at console.anthropic.com'},
  openai:{name:'OpenAI',kind:'openai',url:'https://api.openai.com/v1/chat/completions',model:'',keyHint:'sk-…',help:'Make a key at platform.openai.com'},
  openrouter:{name:'OpenRouter (many models)',kind:'openai',url:'https://openrouter.ai/api/v1/chat/completions',model:'x-ai/grok-4',keyHint:'sk-or-…',help:'Make a key at openrouter.ai'},
  local:{name:'Local AI (Ollama, LM Studio)',kind:'openai',url:'http://localhost:11434/v1/chat/completions',model:'llama3.1',keyHint:'(usually none)',help:'Run a local server that speaks the OpenAI chat format'}};
function cfg(){try{return Object.assign({p:'none',url:'',model:'',key:''},JSON.parse(localStorage.getItem(LSK)||'{}'))}catch(e){return{p:'none',url:'',model:'',key:''}}}
function save(c){try{localStorage.setItem(LSK,JSON.stringify(c))}catch(e){}}
function eff(){const c=cfg(),P=PRESETS[c.p]||PRESETS.grok;return{kind:P.kind,url:c.url||P.url,model:c.model||P.model,key:c.key,name:P.name,p:c.p}}
const err=(code,msg)=>Object.assign(new Error(msg),{code});
async function post(url,headers,body){let r;try{r=await fetch(url,{method:'POST',headers:Object.assign({'content-type':'application/json'},headers),body:JSON.stringify(body)})}catch(e){throw err('network','Could not reach the AI ('+e.message+'). Check your connection, or the provider may block browser calls.')}
  if(r.status===429)throw err('rate_limited','The AI is busy (rate limited).');
  if(r.status===401||r.status===403){openSettings('That key was refused. Check it and try again.');throw err('not_granted','The AI key was refused.')}
  const t=await r.text();if(!r.ok)throw err('api',`AI error ${r.status}: ${t.slice(0,300)}`);return JSON.parse(t)}
async function sampleOpenAI(E,messages,tools){const msgs=messages.map(m=>({role:m.role,content:String(m.content)}));const T=(tools||[]).map(t=>({type:'function',function:{name:t.name,description:t.description,parameters:t.inputSchema||{type:'object',properties:{}}}}));
  for(let round=0;round<10;round++){const body={model:E.model,messages:msgs};if(T.length)body.tools=T;
    const h=E.key?{authorization:'Bearer '+E.key}:{};const j=await post(E.url,h,body);const m=(j.choices&&j.choices[0]&&j.choices[0].message)||{};
    if(m.tool_calls&&m.tool_calls.length&&T.length){msgs.push({role:'assistant',content:m.content||'',tool_calls:m.tool_calls});
      for(const tc of m.tool_calls){const tool=tools.find(x=>x.name===tc.function.name);let out;try{const args=JSON.parse(tc.function.arguments||'{}');out=tool?await tool.execute(args):{error:'unknown tool'}}catch(e){out={error:String(e.message||e)}}msgs.push({role:'tool',tool_call_id:tc.id,content:JSON.stringify(out).slice(0,12000)})}continue}
    return{text:m.content||''}}
  return{text:''}}
async function sampleAnthropic(E,messages,tools){const msgs=messages.map(m=>({role:m.role,content:String(m.content)}));const T=(tools||[]).map(t=>({name:t.name,description:t.description,input_schema:t.inputSchema||{type:'object',properties:{}}}));
  const h={'x-api-key':E.key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'};
  for(let round=0;round<10;round++){const body={model:E.model,max_tokens:4096,messages:msgs};if(T.length)body.tools=T;const j=await post(E.url,h,body);const blocks=j.content||[];
    const uses=blocks.filter(b=>b.type==='tool_use');if(uses.length&&T.length){msgs.push({role:'assistant',content:blocks});const res=[];
      for(const u of uses){const tool=tools.find(x=>x.name===u.name);let out;try{out=tool?await tool.execute(u.input||{}):{error:'unknown tool'}}catch(e){out={error:String(e.message||e)}}res.push({type:'tool_result',tool_use_id:u.id,content:JSON.stringify(out).slice(0,12000)})}
      msgs.push({role:'user',content:res});continue}
    return{text:blocks.filter(b=>b.type==='text').map(b=>b.text).join('\n')}}
  return{text:''}}
const sample=async(messages,opts)=>{const E=eff();if(E.kind==='none')throw err('not_granted','No AI chosen; the Table DM is playing.');if(!E.model){openSettings('Pick a model name for '+E.name+'.');throw err('not_granted','No AI model chosen.')}if(!E.key&&E.p!=='local'){openSettings('Add your AI key to play. The game needs an AI to be the Dungeon Master.');throw err('not_granted','No AI key yet.')}
  return E.kind==='anthropic'?sampleAnthropic(E,messages,opts&&opts.tools):sampleOpenAI(E,messages,opts&&opts.tools)};
const tts={speak:(text,o)=>new Promise((res,rej)=>{try{const u=new SpeechSynthesisUtterance(text);const vs=speechSynthesis.getVoices();const pick={glassy:/Daniel|Google UK|Alex/i,rounded:/Samantha|Google US|Karen/i,airy:/Moira|Tessa|Fiona/i}[o&&o.voice];const v=pick&&vs.find(x=>pick.test(x.name));if(v)u.voice=v;u.onend=res;u.onerror=res;speechSynthesis.cancel();speechSynthesis.speak(u)}catch(e){rej(e)}})};
const downloads={save:async({filename,data})=>{const b=new Blob([data],{type:'application/octet-stream'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=filename||'download.txt';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},2000);return true}};
window.claude={use:async cap=>{if(cap==='sample')return sample;if(cap==='tts')return'speechSynthesis' in window?tts:null;if(cap==='downloads')return downloads;return null}};
/* ---------- settings panel ---------- */
function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function openSettings(msg){let d=document.getElementById('aiset');if(!d){d=document.createElement('div');d.id='aiset';document.body.appendChild(d)}const c=cfg();
  const P=PRESETS[c.p]||PRESETS.none;
  d.innerHTML=`<div class="aiset-bg"><div class="aiset" role="dialog" aria-label="AI settings"><h2>AI settings</h2>${msg?`<p class="aiset-msg">${esc(msg)}</p>`:''}
  <p>Play with no AI (the Table DM runs the books and dice), or connect your own AI to be the Dungeon Master. Paste your own key. It stays on this device and is sent only to that provider; you pay them for what you use.</p>
  <label>AI provider<select id="ai-p">${Object.entries(PRESETS).map(([k,v])=>`<option value="${k}" ${k===c.p?'selected':''}>${esc(v.name)}</option>`).join('')}</select></label>
  <label>API key<input id="ai-k" type="password" autocomplete="off" placeholder="${esc(P.keyHint)}" value="${esc(c.key)}"></label><p class="aiset-help">${esc(P.help)}</p>
  <label>Model<input id="ai-m" placeholder="${esc(P.model||'model name')}" value="${esc(c.model)}"></label>
  <details><summary>Advanced</summary><label>Endpoint URL<input id="ai-u" placeholder="${esc(P.url)}" value="${esc(c.url)}"></label></details>
  <div class="aiset-row"><button id="ai-test">Test</button><button id="ai-save" class="pri">Save</button><button id="ai-close">Close</button></div><p id="ai-out" class="aiset-help"></p></div></div>`;
  d.querySelector('#ai-p').onchange=e=>{const x=cfg();x.p=e.target.value;if(x.p!=='none')x.lastP=x.p;x.model='';x.url='';save(x);openSettings(msg)};
  const read=()=>{const x=cfg();x.key=d.querySelector('#ai-k').value.trim();x.model=d.querySelector('#ai-m').value.trim();x.url=d.querySelector('#ai-u').value.trim();return x};
  d.querySelector('#ai-save').onclick=()=>{save(read());d.innerHTML='';if(window.render)try{render()}catch(e){}else location.reload()};d.querySelector('#ai-close').onclick=()=>{d.innerHTML=''};
  d.querySelector('#ai-test').onclick=async()=>{save(read());const o=d.querySelector('#ai-out');o.textContent='Testing…';try{const r=await sample([{role:'user',content:'Reply with the single word: ready'}],{});o.textContent='Works: '+String(r.text).slice(0,60)}catch(e){o.textContent='Not working yet: '+e.message}}}
window.goc_openAI=openSettings;window.gocStandalone=true;window.gocAIName=()=>{const c=cfg();return(PRESETS[c.p]||PRESETS.none).name};
const css=`#aibtn{position:fixed;right:10px;top:calc(6px + env(safe-area-inset-top));z-index:9998;border-radius:99px;padding:8px 12px;border:1px solid #fff3;background:#111a;color:#fff;font:600 13px system-ui;backdrop-filter:blur(6px)}
.aiset-bg{position:fixed;inset:0;z-index:9999;background:#0009;display:flex;align-items:center;justify-content:center;padding:16px}.aiset{background:#152027;color:#e8eef0;border-radius:14px;padding:18px;max-width:440px;width:100%;max-height:90vh;overflow:auto;font:15px/1.5 system-ui}
.aiset h2{margin:0 0 8px}.aiset label{display:block;margin:10px 0 2px;font-weight:600;font-size:13px}.aiset input,.aiset select{width:100%;box-sizing:border-box;padding:10px;border-radius:8px;border:1px solid #2c3b44;background:#0e171c;color:inherit;font-size:16px;margin-top:4px}
.aiset-row{display:flex;gap:8px;margin-top:14px;flex-wrap:wrap}.aiset-row button{flex:1;min-height:44px;border-radius:10px;border:1px solid #2c3b44;background:#1d2a32;color:inherit;font-weight:600}.aiset-row .pri{background:#2fb5b0;border-color:#2fb5b0;color:#04201f}
.aiset-help{font-size:12.5px;opacity:.75;margin:4px 0}.aiset-msg{background:#3b2a12;border-radius:8px;padding:8px}`;
function boot(){const s=document.createElement('style');s.textContent=css;document.head.appendChild(s)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
