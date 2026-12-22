/* Odds before every roll (Claude Duet, 2026-12-22). From the market research Jonathan asked for ("God of the Cataclysm: market
   research and pitches", pitch 8; Grok's "show the odds on every check"). Players who never played tabletop can't read
   "d20 +5 vs AC 14" at a glance, so every roll that is waiting shows its chance of working, worked out from the same
   modifier the roll uses (rollMod in index.html) and the DC or AC the DM set.

   What lives here (window.gocOdds):
   - chance(p, c): 0 to 1, or null when the roll has no DC or AC to beat. Attacks: a natural 20 always hits and a natural 1
     always misses. Checks and saves: the total must reach the DC. Death saves: 10 or more. Advantage and disadvantage
     count both dice.
   - badge(p, c): the small "65% to hit" label beside a waiting roll's button, coloured green, amber or red.
   Nothing here changes a roll; it only reads the request. */
(function () {
  'use strict';
  const W = window;
  const ATK = /attack|to hit|strike/i, DS = /death sav/i;
  function chance(p, c) {
    if (!p) return null;
    const ds = DS.test(p.roll || '');
    if (!p.dc && !ds) return null;
    let m = 0; try { if (c && W.rollMod) m = +W.rollMod(c, p.roll) || 0; } catch (e) {}
    const atk = ATK.test(p.roll || ''), dc = ds ? 10 : +p.dc;
    let n = 0;
    for (let nat = 1; nat <= 20; nat++) {
      const ok = ds ? nat >= 10 : atk ? (nat === 20 || (nat !== 1 && nat + m >= dc)) : nat + m >= dc;
      if (ok) n++;
    }
    const one = n / 20;
    return p.adv === 'adv' ? 1 - (1 - one) * (1 - one) : p.adv === 'dis' ? one * one : one;
  }
  function badge(p, c) {
    const q = chance(p, c); if (q == null) return '';
    const pct = Math.round(q * 100), atk = ATK.test(p.roll || ''), ds = DS.test(p.roll || '');
    const word = atk ? 'to hit' : ds ? 'to hold on' : 'to succeed';
    const tone = pct >= 65 ? 'good' : pct >= 35 ? 'mid' : 'bad';
    let m = 0; try { if (c && W.rollMod) m = +W.rollMod(c, p.roll) || 0; } catch (e) {}
    const how = ds ? 'd20, 10 or more' : 'd20 ' + (m >= 0 ? '+' : '') + m + (atk ? ' vs AC ' : ' vs DC ') + p.dc + (p.adv === 'adv' ? ', advantage' : p.adv === 'dis' ? ', disadvantage' : '');
    return `<span class="odds ${tone}" title="Chance ${word}: ${how}" aria-label="${pct} percent chance ${word}">${pct}% ${word}</span>`;
  }
  const css = document.createElement('style');
  css.textContent = '.odds{display:inline-block;font-size:12.5px;font-weight:700;padding:2px 8px;border-radius:999px;margin-right:6px;white-space:nowrap;border:1px solid currentColor}.odds.good{color:#15803d}.odds.mid{color:#b45309}.odds.bad{color:#b91c1c}[data-theme=dark] .odds.good,.dark .odds.good{color:#4ade80}';
  document.head.appendChild(css);
  W.gocOdds = { chance, badge };
})();
