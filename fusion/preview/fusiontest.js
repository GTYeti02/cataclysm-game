/* TEST COPY ONLY (not in the game): ?fusiontest shows a small panel so a tester can reach fusion states quickly. */
(function(){if(!/fusiontest/.test(location.search))return;
const H=()=>window.gocHost,hero=()=>{const g=H().G();if(!g)return null;const w=(document.getElementById('who')||{}).value;return g.chars.find(c=>c.name===w)||g.chars[0]};
const act={master(){const c=hero();gocFusion.ensure(c);c.fu.k.forEach(id=>c.fu.u[id]=3);return 'mastered '+c.fu.k.length},
 learn(){const c=hero();c.level=(+c.level||1)+2;gocFusion.ensure(c);return 'level '+c.level+', knows '+c.fu.k.length},
 cat(){const c=hero(),g=H().G();c.inv=(c.inv?c.inv+'; ':'')+(g.world==='P'?'Harmony pill':'Fusion catalyst');return 'catalyst added'},
 shrine(){const g=H().G();g.scene=g.scene&&/Shrine/.test(g.scene)?(g.town&&g.town.name)||'Road':'Hillside Shrine';return 'scene: '+g.scene},
 wiz(){const c=hero();c.cls='Wizard';c.sub='School of Fusion';c.level=Math.max(6,+c.level||1);c.rc=Object.assign(c.rc||{},{cantrips:['Fire Bolt','Ray of Frost','Shocking Grasp'],spells1:['Burning Hands','Magic Missile','Thunderwave']});return 'now a School of Fusion wizard, level '+c.level}};
const p=document.createElement('div');p.style.cssText='position:fixed;left:4px;top:70px;z-index:99999;background:#222;color:#fff;font:11px sans-serif;padding:4px;border-radius:6px;opacity:.85';
p.innerHTML='TEST '+Object.keys(act).map(k=>`<button data-ft="${k}" style="font-size:11px;margin:1px">${k}</button>`).join('')+'<div id="ftOut"></div>';
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-ft]');if(!b)return;const r=act[b.dataset.ft]();try{await H().eqSave(hero())}catch(x){}document.getElementById('ftOut').textContent=r;});
document.addEventListener('keydown',async e=>{if(!e.altKey)return;const k={'1':'master','2':'learn','3':'cat','4':'shrine','5':'wiz'}[e.key];if(!k)return;const r=act[k]();try{await H().eqSave(hero())}catch(x){}const o=document.getElementById('ftOut');if(o)o.textContent=r;document.title='TEST '+r;});setInterval(()=>{if(!p.isConnected)document.body.appendChild(p)},800);})();
