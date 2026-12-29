/* Tester links: the phone version opens only from a personal invite link.
   Signed links (Claude, 2026-12-11): ?invite=first-last.t.<signature> (tester) or .o.<signature> (owner). The signature is
   ECDSA P-256 over "goc-invite-v2|slug|role". This file holds only PUBLIC keys, so reading it does not let anyone make a
   link; only whoever holds a matching private key can (books/build/invite.py keygen, or the owner's phone).
   Old links (?invite=first-last.<10 hex>[.o]) use a shared secret that is visible in this file, so anyone technical can
   forge them. They keep working only while LEGACY is true; turn it off with `invite.py legacy off` once real keys exist.
   A link can be switched off by listing its name in invites.json ("revoked").
   Limit: this check runs on the phone and the game files are on public GitHub Pages, so it keeps the game from spreading
   and stops forged links, but it cannot hide the files from someone who reads the public repo directly. */
(function(){
const K='goc-invite';
const KEYS=[/* public keys {x,y,label}; added by `invite.py keygen` or from the owner's phone */];
const LEGACY=true;
const SECRET=LEGACY?'4ea71a1e271659c3ced46a3c':'';
window.gocInviteKeys=KEYS.map(k=>({x:k.x,y:k.y,label:k.label||''}));window.gocInviteLegacy=LEGACY;
async function sig(slug,role){if(!SECRET)return'';const b=new TextEncoder().encode(SECRET+'|'+slug+'|'+role);const h=await crypto.subtle.digest('SHA-256',b);return[...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,10)}
window.gocInviteSig=sig;
function b64u(t){t=t.replace(/-/g,'+').replace(/_/g,'/');while(t.length%4)t+='=';const s=atob(t),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u}
async function signedOk(slug,role,sg){const data=new TextEncoder().encode('goc-invite-v2|'+slug+'|'+role);let raw;try{raw=b64u(sg)}catch(e){return false}if(raw.length!==64)return false;
 for(const k of KEYS){try{const key=await crypto.subtle.importKey('jwk',{kty:'EC',crv:'P-256',x:k.x,y:k.y,ext:true},{name:'ECDSA',namedCurve:'P-256'},false,['verify']);if(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,raw,data))return true}catch(e){}}return false}
window.gocInviteVerify=signedOk;
const css=document.createElement('style');css.textContent='html.gocgate body>*:not(#gocLock){display:none!important}#gocLock{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:24px;background:#0e171c;color:#e8eef0;font:16px/1.5 system-ui;text-align:center;z-index:99999}#gocLock h1{font-size:24px;margin:0 0 8px}';
document.head.appendChild(css);document.documentElement.classList.add('gocgate');
function lock(msg){const show=()=>{let d=document.getElementById('gocLock');if(!d){d=document.createElement('div');d.id='gocLock';document.body.appendChild(d)}
 d.innerHTML='<div style="max-width:420px;width:100%"><h1>God of the Cataclysm</h1><p>'+msg+'</p><label for="gocInv" style="display:block;text-align:left;font-size:14px;margin:18px 0 6px">Paste your invite link</label><input id="gocInv" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://…?invite=…" style="width:100%;box-sizing:border-box;padding:12px;border-radius:10px;border:1px solid #2c3b44;background:#152027;color:#e8eef0;font-size:16px"><button id="gocGo" style="width:100%;margin-top:10px;min-height:48px;border-radius:10px;border:0;background:#2fb5b0;color:#04201f;font-weight:700;font-size:16px">Open the game</button><p style="font-size:13px;opacity:.7;margin-top:14px">On iPhone the home-screen app keeps its own storage, so paste your link here once and it will remember you.</p></div>';
 d.querySelector('#gocGo').onclick=()=>{const v=d.querySelector('#gocInv').value.trim(),m=v.match(/invite=([^&#\s]+)/),c=m?decodeURIComponent(m[1]):v;if(!c)return;location.replace(location.pathname+'?invite='+encodeURIComponent(c))}};
 if(document.body)show();else document.addEventListener('DOMContentLoaded',show)}
/* Gamer tags (Claude Duet, 2026-12-19) */
const TK='goc-tag';
function tagOk(t){t=String(t||'').normalize('NFC').replace(/\s+/g,' ').trim();if(t.length<2||t.length>24)return'';if(!/^[\p{L}\p{N} ._'\-]+$/u.test(t)||!/[\p{L}\p{N}]/u.test(t))return'';return t}
window.gocTagOk=tagOk;
window.gocSetTag=t=>{const v=tagOk(t),T=window.gocTester;if(!v)return'';try{localStorage.setItem(TK,v)}catch(e){}if(T){T.tag=v;T.name=v}try{dispatchEvent(new CustomEvent('goc-tester'))}catch(e){}return v};
function open_(){document.documentElement.classList.remove('gocgate');const l=document.getElementById('gocLock');if(l)l.remove();try{dispatchEvent(new CustomEvent('goc-tester'))}catch(e){}}
function askTag(pre){const show=()=>{let d=document.getElementById('gocLock');if(!d){d=document.createElement('div');d.id='gocLock';document.body.appendChild(d)}
 d.innerHTML='<form id="gocTagF" style="max-width:420px;width:100%" autocomplete="off"><h1>God of the Cataclysm</h1><p>Pick a gamer tag. It\'s the name the game shows for you, on your profile and on any feedback you send.</p><label for="gocTag" style="display:block;text-align:left;font-size:14px;margin:18px 0 6px">Gamer tag</label><input id="gocTag" maxlength="24" autocomplete="nickname" autocapitalize="off" spellcheck="false" placeholder="2 to 24 letters or numbers" style="width:100%;box-sizing:border-box;padding:12px;border-radius:10px;border:1px solid #2c3b44;background:#152027;color:#e8eef0;font-size:16px"><p id="gocTagE" role="alert" style="color:#fca5a5;font-size:14px;min-height:20px;margin:6px 0 0;text-align:left"></p><button id="gocTagGo" type="submit" style="width:100%;margin-top:4px;min-height:48px;border-radius:10px;border:0;background:#2fb5b0;color:#04201f;font-weight:700;font-size:16px">Start playing</button><p style="font-size:13px;opacity:.7;margin-top:14px">Letters, numbers, spaces, and . _ - \' only. You can change it later on your profile.</p></form>';
 const i=d.querySelector('#gocTag');if(pre)i.value=pre;setTimeout(()=>{try{i.focus()}catch(e){}},50);
 d.querySelector('#gocTagF').onsubmit=ev=>{ev.preventDefault();const v=tagOk(i.value);if(!v){d.querySelector('#gocTagE').textContent=i.value.trim().length<2?'Type at least 2 characters.':i.value.trim().length>24?'Keep it to 24 characters.':'Use letters, numbers, spaces, and . _ - \' only.';return}window.gocSetTag(v);open_()}};
 if(document.body)show();else document.addEventListener('DOMContentLoaded',show)}
(async()=>{try{
 const u=new URL(location.href),p=u.searchParams.get('invite');let code=p||localStorage.getItem(K)||'';
 if(!code){lock('This game is in private testing. Open it from the invite link you were sent, or paste that link below.');return}
 const bad=()=>{localStorage.removeItem(K);lock('That invite link is not valid. Ask for a new one.')};
 let m=code.match(/^([a-z0-9-]{2,60})\.([to])\.([A-Za-z0-9_-]{86})$/),role;
 if(m){role=m[2]==='o'?'owner':'tester';if(!(await signedOk(m[1],role,m[3]))){bad();return}}
 else{m=code.match(/^([a-z0-9-]{2,60})\.([0-9a-f]{10})(\.o)?$/);if(!m||!LEGACY){bad();return}role=m[3]?'owner':'tester';if(await sig(m[1],role)!==m[2]){bad();return}}
 let rev=[];try{const r=await fetch('invites.json',{cache:'no-store'});if(r.ok)rev=((await r.json()).revoked||[]).map(x=>String(x).toLowerCase())}catch(e){}
 if(rev.includes(m[1])){localStorage.removeItem(K);lock('This invite link has been switched off. Ask for a new one if you should still have access.');return}
 if(/\/preview\//.test(location.pathname)&&role!=='owner'){lock('This is the private preview build. <a style="color:#2fb5b0" href="'+location.pathname.replace(/preview\/.*$/,'')+'">Open the game</a> instead.');return}
 localStorage.setItem(K,code);const link=m[1].split('-').map(w=>w.charAt(0).toUpperCase()+w.slice(1)).join(' ');let tag='';try{tag=tagOk(localStorage.getItem(TK)||'')}catch(e){}
 window.gocTester={slug:m[1],link,tag,name:tag||link,owner:role==='owner',signed:!/^[a-z0-9-]+\.[0-9a-f]{10}/.test(code)};
 /* Claude Duet, 2026-12-26 (fresh testers 3 and 4): a ?profile= save opened with the owner's link (to reach the preview) greeted every tester as the owner ("Welcome back, Rust Queen! This is your owner view"). In a profile the game shows a tester's view under the profile's own name; the link still opens the build. */
 if(window.gocProfileName){const T=window.gocTester;T.owner=false;T.profile=true;if(!T.tag){T.tag=String(window.gocProfileName).slice(0,24);T.name=T.tag}}
 if(p){u.searchParams.delete('invite');history.replaceState(null,'',u.pathname+(u.search||'')+u.hash)}
 /* Gamer tags (Claude Duet, 2026-12-19): a tester picks a gamer tag the first time the game opens on a device; the game shows that.
    The link keeps its own name (first/last, or a server name for a shared link), which only the owner sees: in "Links you've made",
    and next to the tag on feedback and game logs, so he knows which link to switch off. Owner links skip the question
    (?tagtest asks anyway, to try it). */
 if((!tag&&role!=='owner')||u.searchParams.has('tagtest')){askTag(tag||(role==='owner'?link:''));return}
 open_();
}catch(e){lock('Could not check your invite ('+e.message+'). Try again.')}})();
})();
