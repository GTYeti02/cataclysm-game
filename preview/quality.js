/* God of the Cataclysm: crafting quality tiers (Claude Duet, 2026-12-22, content batch 2).
   Jonathan: "At a higher crafting skill you can make a better quality of the same item. Make quality tiers with rarity colors too."
   Four tiers of the same item, each shown with its own star pill in the rarity colours, apart from the item's rarity:
     Standard (no mark) · ★ Fine (green) · ★★ Masterwork (blue) · ★★★ Exquisite (purple)
   How a crafter gets them (craft.js qualityOf): beat the DC by 5 → Fine; by 10 at crafting level 8+ → Masterwork;
   by 15 at crafting level 14+ → Exquisite. A lower tier is always possible when the higher one's level isn't reached.
   What they do: weapons Fine +1 attack, Masterwork "+1", Exquisite "+2" (attack and damage, read from the name like any +N);
   armor and shields Fine/Masterwork/Exquisite are fitted (no Strength need, no Stealth disadvantage), Masterwork "+1",
   Exquisite "+2" AC; healing or damage items heal or hurt 2 / 4 / 6 more.
   Rarity: a well-made common sword stays Common in colour (rarity.js asks base() first), so it never looks like a rare drop;
   the quality pill sits beside the rarity pill instead.
   window.gocQuality:
     tier(text) -> 0..3   name(tier)   base(text) -> the item without its quality word and the +N that quality gave
     pill(text) -> HTML star pill (or '')   badge(text) -> small star for an inventory tile (or '')
     useBonus(text) -> 0/2/4/6   fitted(text) -> bool   nextHint(level) -> what the crafter's next quality step needs
   Owned by Claude Duet. */
(function () {
  'use strict';
  const W = typeof window !== 'undefined' ? window : globalThis;
  const NAMES = ['', 'Fine', 'Masterwork', 'Exquisite'];
  const STARS = ['', '★', '★★', '★★★'];
  const PLUS = [0, 0, 1, 2];           // what quality itself adds to a weapon's or armor's name
  const USE = [0, 2, 4, 6];            // extra healing or damage on a consumable
  const LV = [0, 3, 8, 14];            // crafting level each tier needs (Claude Duet, 2026-12-26, polish: Fine from level 3, was 1)
  const BY = [0, 5, 10, 15];           // how far over the DC the check must land
  const RE = /^(fine|masterwork|exquisite)\s+/i;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function tier(t) { const m = RE.exec(String(t || '').trim()); return m ? NAMES.findIndex(n => n.toLowerCase() === m[1].toLowerCase()) : 0; }
  // "Masterwork Longsword +1 (1d8 slashing) ×2" -> "Longsword (1d8 slashing) ×2"
  function base(t) {
    const s = String(t || ''), q = tier(s.trim()); if (!q) return s;
    let r = s.trim().replace(RE, '');
    if (PLUS[q]) r = r.replace(new RegExp('\\s\\+' + PLUS[q] + '(?=\\s*(?:\\(|×|$))'), '');
    return r;
  }
  const name = q => NAMES[q | 0] || '';
  const pill = t => { const q = tier(t); return q ? `<span class="qpill q${q}" title="${NAMES[q]} quality">${STARS[q]} ${NAMES[q]}</span>` : ''; };
  const badge = t => { const q = tier(t); return q ? `<span class="qbadge q${q}" title="${NAMES[q]} quality" aria-label="${NAMES[q]} quality">${STARS[q]}</span>` : ''; };
  const useBonus = t => USE[tier(t)];
  const fitted = t => tier(t) > 0;
  // the next quality step a crafter can reach, in plain words (for the crafting table's hints)
  function nextHint(lv) {
    lv = lv | 0;
    if (lv < LV[1]) return 'At crafting level ' + LV[1] + ', beating a recipe\'s DC by 5 makes a ★ Fine item.';
    if (lv < LV[2]) return 'Beat a recipe\'s DC by 5 for a ★ Fine item. At crafting level ' + LV[2] + ', beating it by 10 makes ★★ Masterwork.';
    if (lv < LV[3]) return 'Beat the DC by 10 for ★★ Masterwork. At crafting level ' + LV[3] + ', beating it by 15 makes ★★★ Exquisite.';
    return 'Beat the DC by 15 for ★★★ Exquisite, the best a crafter can make.';
  }
  // what one tier does, by kind ('weapon' | 'armor' | 'use')
  function effect(q, kind) {
    if (!q) return '';
    if (kind === 'weapon') return q === 1 ? '+1 to attack rolls.' : '+' + PLUS[q] + ' to attack and damage.';
    if (kind === 'armor') return q === 1 ? 'fitted, so no Strength need and no Stealth disadvantage.' : '+' + PLUS[q] + ' to AC, and fitted like a glove.';
    return 'it heals or hurts ' + USE[q] + ' more.';
  }
  function css() {
    if (!W.document || document.getElementById('qualcss')) return;
    const st = document.createElement('style'); st.id = 'qualcss';
    st.textContent = `.qpill{display:inline-block;font-size:11px;font-weight:700;padding:1px 7px;border-radius:99px;border:1px solid var(--qc);color:var(--qc);background:color-mix(in srgb,var(--qc) 12%,transparent);letter-spacing:.02em;white-space:nowrap}
.q1{--qc:var(--rar2,#16a34a)}.q2{--qc:var(--rar3,#2563eb)}.q3{--qc:var(--rar4,#9333ea)}
.qbadge{position:absolute;left:3px;top:2px;font-size:10px;line-height:1;color:var(--qc);text-shadow:0 0 2px var(--bg,#000)}
.invt{position:relative}
.bnqual{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:4px 0 2px;font-size:12px}
.bnqual .qpill.off{opacity:.4;filter:grayscale(.6)}
.skhint{font-size:12px;margin:4px 0 6px;padding:6px 8px;border-radius:8px;background:color-mix(in srgb,var(--acc2,#888) 10%,transparent)}
.skhint b{font-weight:700}.skhint ul{margin:4px 0 0;padding-left:18px}`;
    document.head.appendChild(st);
  }
  if (W.document) { if (document.head) css(); else document.addEventListener('DOMContentLoaded', css); }
  W.gocQuality = { tier, name, base, pill, badge, useBonus, fitted, nextHint, effect, NAMES, STARS, PLUS, USE, LV, BY, RE };
})();
