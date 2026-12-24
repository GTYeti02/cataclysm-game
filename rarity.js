/* God of the Cataclysm: item rarity colours (Claude Duet, 2026-12-22).
   Jonathan: "Maybe a color scale for how rare an item is too". The scale players know from other RPGs:
     0 Junk grey · 1 Common plain · 2 Uncommon green · 3 Rare blue · 4 Very rare purple · 5 Legendary orange ·
     6 Divine red with a gold glow (god drops and divine relics, which only gods drop).
   Rarity comes from app/qol.js rarity() (the item's words, +1/+2/+3, magic words) and app/craft.js isGodItem().
   Colours use light-dark() so both themes read; high contrast (html.hc) gets deeper/brighter shades and a wider bar,
   and the item sheet always names the rarity in words, so colour is never the only sign.
   window.gocRarity:
     of(text) -> 0..6     name(r)     cls(text) -> 'rar3' (class for a tile)     pill(r) -> HTML label
     nameHTML(text, label) -> escaped label in the item's colour     lootHTML(line) -> a "💰 Loot" line with each item coloured
   Owned by Claude Duet. */
(function () {
  'use strict';
  const NAMES = ['Junk', 'Common', 'Uncommon', 'Rare', 'Very rare', 'Legendary', 'Divine'];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DIV = /\bartifact\b|divine relic|god-?forged|godslay|dropped by (?:a |the )?god|slain god/i;
  function of(t) {
    let s = String(t || ''); if (!s) return 1;
    try { if (window.gocQuality) s = gocQuality.base(s); } catch (e) {} // Claude Duet, 2026-12-22 (content batch 2): crafting quality isn't rarity; a Masterwork common sword stays Common in colour (its star pill shows the quality)
    try { if (window.gocBench && gocBench.isGodItem && gocBench.isGodItem(s)) return 6; } catch (e) {}
    if (DIV.test(s)) return 6;
    try { if (window.gocQoL && gocQoL.rarity) return Math.max(0, Math.min(5, gocQoL.rarity(s) | 0)); } catch (e) {}
    if (/legendary/i.test(s)) return 5; if (/very rare|\+3\b/i.test(s)) return 4; if (/\brare\b|\+2\b/i.test(s)) return 3; if (/uncommon|\+1\b/i.test(s)) return 2;
    return 1;
  }
  const name = r => NAMES[Math.max(0, Math.min(6, r | 0))];
  const cls = t => 'rar' + of(t);
  const pill = r => `<span class="rarpill rar${r | 0}">${esc(name(r))}</span>`;
  const nameHTML = (t, label) => `<span class="rarn rar${of(t)}">${esc(label == null ? t : label)}</span>`;
  // "Mira gains Flaming Longsword +1. Juno gains Rations ×2." -> each item in its colour
  function lootHTML(line) {
    return String(line || '').split(/(?<=\.)\s+/).map(p => { const m = p.match(/^(.+? gains )(.+?)(\s×\d+)?(\.?)$/); return m ? esc(m[1]) + nameHTML(m[2]) + esc((m[3] || '') + m[4]) : esc(p); }).join(' ');
  }
  function css() {
    if (document.getElementById('rarcss')) return;
    const st = document.createElement('style'); st.id = 'rarcss';
    st.textContent = `:root{--rar0:light-dark(#6b7280,#9ca3af);--rar1:var(--ink);--rar2:light-dark(#15803d,#4ade80);--rar3:light-dark(#1d4ed8,#60a5fa);--rar4:light-dark(#7e22ce,#c084fc);--rar5:light-dark(#c2410c,#fb923c);--rar6:light-dark(#b91c1c,#f87171)}
html.hc{--rar0:light-dark(#374151,#d1d5db);--rar2:light-dark(#14532d,#86efac);--rar3:light-dark(#1e3a8a,#93c5fd);--rar4:light-dark(#581c87,#d8b4fe);--rar5:light-dark(#7c2d12,#fdba74);--rar6:light-dark(#7f1d1d,#fca5a5)}
.rar0{--rc:var(--rar0)}.rar1{--rc:var(--rar1)}.rar2{--rc:var(--rar2)}.rar3{--rc:var(--rar3)}.rar4{--rc:var(--rar4)}.rar5{--rc:var(--rar5)}.rar6{--rc:var(--rar6)}
.invt.rar0 .invn{color:var(--rc)}
.invt.rar2,.invt.rar3,.invt.rar4,.invt.rar5,.invt.rar6{border-color:var(--rc);box-shadow:inset 0 -3px 0 var(--rc),0 0 10px -4px var(--rc)}
.invt.rar2 .invn,.invt.rar3 .invn,.invt.rar4 .invn,.invt.rar5 .invn,.invt.rar6 .invn{color:var(--rc);font-weight:600}
.invt.rar5{box-shadow:inset 0 -3px 0 var(--rc),0 0 12px -3px var(--rc)}
.invt.rar6{box-shadow:inset 0 -3px 0 var(--rc),0 0 0 1px #fbbf2499,0 0 14px -2px #fbbf24}
html.hc .invt.rar2,html.hc .invt.rar3,html.hc .invt.rar4,html.hc .invt.rar5,html.hc .invt.rar6{border-width:2px;box-shadow:inset 0 -5px 0 var(--rc)}
.rarn{color:var(--rc);font-weight:600}.rarn.rar1{font-weight:inherit}.rarn.rar6{text-shadow:0 0 6px #fbbf2488}
.invsheet h3.rarh{color:var(--rc)}.invsheet h3.rarh.rar1{color:inherit}
.rarpill{display:inline-block;font:700 11px/1 var(--bf,system-ui);padding:3px 7px;border-radius:999px;color:var(--rc);border:1.5px solid var(--rc);background:color-mix(in srgb,var(--rc) 12%,transparent);vertical-align:1px}
.rarpill.rar1{color:var(--mute);border-color:var(--line)}
.rarkey{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0 0}
.rardrop{position:fixed;left:50%;top:22%;transform:translateX(-50%);z-index:9000;display:flex;flex-direction:column;align-items:center;gap:2px;padding:10px 18px;border-radius:14px;background:#0b0f18ee;border:2px solid var(--rc);box-shadow:0 0 18px -2px var(--rc);color:#fff;text-align:center;width:max-content;max-width:86vw;animation:rardin 1.6s ease-out both;cursor:pointer}
.rardrop .rardn{font:800 16px/1.2 var(--hf,system-ui);color:var(--rc);filter:brightness(1.35)}.rardrop .rardr{font:600 11px/1 var(--bf,system-ui);color:#cbd5e1;letter-spacing:.06em;text-transform:uppercase}
.rardrop.big{animation:rardbig 2.4s ease-out both;padding:14px 22px}.rardrop .rardh{white-space:nowrap;font:900 20px/1 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.08em;color:#ffd23f;text-shadow:2px 2px 0 #000,0 0 12px #ffd23f99}.rardrop.rar6 .rardh{color:#ff6b6b;text-shadow:2px 2px 0 #000,0 0 14px #fbbf24}
.rardrop i{position:absolute;left:50%;top:50%;width:6px;height:6px;background:var(--rc);box-shadow:0 0 6px var(--rc);transform:rotate(var(--a)) translateY(0);animation:rardsp .9s ease-out var(--d) both;pointer-events:none}
@keyframes rardin{0%{opacity:0;transform:translate(-50%,12px) scale(.85)}12%{opacity:1;transform:translate(-50%,0) scale(1.04)}20%{transform:translate(-50%,0) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-10px)}}
@keyframes rardbig{0%{opacity:0;transform:translate(-50%,0) scale(2)}10%{opacity:1;transform:translate(-50%,0) scale(1)}85%{opacity:1}100%{opacity:0}}
@keyframes rardsp{0%{opacity:1;transform:rotate(var(--a)) translateY(0)}100%{opacity:0;transform:rotate(var(--a)) translateY(-70px)}}
html.hc .rardrop{background:#000;border-width:3px}`;
    document.head.appendChild(st);
  }
  /* a loot flourish (Claude Duet, 2026-12-22, batch 4): rare and better drops pop up in their colour for about 1.6 s;
     legendary and divine drops get a banner and a burst of sparks for about 2.4 s. Common drops stay quiet so it is
     never overbearing. Off with the animations switch (goc-fx) or reduced motion; a tap dismisses it. */
  const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches || localStorage.getItem('goc-fx') === 'off'; } catch (e) { return false; } };
  let busy = 0;
  function drop(items) {
    try {
      if (calm() || !document.body) return;
      const best = (items || []).map(t => ({ t: String(t), r: of(t) })).filter(x => x.r >= 3).sort((a, b) => b.r - a.r)[0];
      if (!best || Date.now() < busy) return;
      const big = best.r >= 5, ms = big ? 2400 : 1600; busy = Date.now() + ms;
      const el = document.createElement('div'); el.className = 'rardrop rar' + best.r + (big ? ' big' : ''); el.setAttribute('role', 'status');
      el.innerHTML = (big ? `<b class="rardh">${best.r === 6 ? 'DIVINE DROP!' : 'LEGENDARY DROP!'}</b>` : '') + `<span class="rardn">✨ ${esc(best.t.replace(/\s*\(.*$/, ''))}</span><span class="rardr">${esc(name(best.r))}</span>` + (big ? Array.from({ length: 12 }, (_, i) => `<i style="--a:${i * 30}deg;--d:${(i % 3) * 60}ms"></i>`).join('') : '');
      el.addEventListener('click', () => el.remove());
      document.body.appendChild(el); setTimeout(() => el.remove(), ms);
      try { if (big && navigator.vibrate) navigator.vibrate([20, 30, 40]); } catch (e) {}
    } catch (e) {}
  }
  if (document.head) css(); else document.addEventListener('DOMContentLoaded', css);
  window.gocRarity = { of, name, cls, pill, nameHTML, lootHTML, drop, NAMES, key: () => `<div class="rarkey" aria-label="Rarity colours">${NAMES.map((n, i) => pill(i)).join('')}</div>` };
})();
