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
.rarkey{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0 0}`;
    document.head.appendChild(st);
  }
  if (document.head) css(); else document.addEventListener('DOMContentLoaded', css);
  window.gocRarity = { of, name, cls, pill, nameHTML, lootHTML, NAMES, key: () => `<div class="rarkey" aria-label="Rarity colours">${NAMES.map((n, i) => pill(i)).join('')}</div>` };
})();
