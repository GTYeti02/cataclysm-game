/* Companion bonds (Claude Duet, 2026-12-20). Jonathan asked to keep building the list in "What God of the Cataclysm needs next";
   item 6 there: companions with a bond meter, gifts you craft, talks by the fire, and companions who can leave.

   What lives here (window.gocBonds):
   - Every AI companion of the main hero has a bond from -100 to 100 (c.bd = { v, log: [[day, change, why]], g: day of the last
     gift, t: day of the last talk, w: warnings given }). A new companion starts at 10, or 20 when they share the hero's
     good or evil side.
   - What moves it: the hero's deeds (the same deed kinds that move alignment; a good companion likes mercy and hates theft,
     an evil one the other way round), winning a fight together (+2), a gift (once a day each), a talk (once a day each).
   - Gifts: any item from the hero's pack. Each companion loves and likes some kinds of things (from their class), and
     everyone loves a keepsake (new recipes in books/src/c_03b_more_recipes.md, "Keepsakes"). Something the hero crafted
     counts half again. Nothing here comes only from a god, so the crafting rule holds.
   - A day is counted when the story has the party camp, sleep or wake at dawn (g.bdDay).
   - Tiers: Wary -49 to -20, Neutral -19 to 20, Friendly 21+, Trusted 41+ (tends the hero's wounds after a won fight),
     Devoted 61+ (makes the hero a small material once a day after a talk), Sworn 81+ (once a day, pulls a fallen hero back
     up to 1 hit point). At -20 and -40 the companion warns the hero; at -50 they leave (g.parted) and can be won back with
     a gift they love or like.
   - The AI DM sees each bond on the character sheet line (sheetLine), so it can play the companion warmer or colder.
   The page hooks: one line in app/qol.js (the 💞 Companions chip) and one in app/index.html (sheetLine). Every DM reply
   (AI or Table DM) passes through S.sample, which this file wraps the same way qol.js does, without touching tabledm.js. */
(function () {
  'use strict';
  const W = window;
  const H = () => W.gocHost || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const G = () => { try { return H().G(); } catch (e) { return null; } };
  const S = () => H().S || {};
  const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches || localStorage.getItem('goc-fx') === 'off'; } catch (e) { return false; } };

  /* ---------- who ---------- */
  function hero(g) {
    if (!g || !Array.isArray(g.chars)) return null;
    const uid = S().uid, mine = g.chars.filter(c => c.ctrl === uid);
    return mine.find(c => c.name === g.hero) || mine[0] || null;
  }
  function active(g) { return !!(g && g.type !== 'god' && Array.isArray(g.chars) && hero(g)); }
  function companions(g) { const h = hero(g); return h ? g.chars.filter(c => c !== h && c.ctrl === 'ai') : []; }
  const isDown = c => { try { return H().isDownC ? H().isDownC(c) : (+c.hp || 0) <= 0; } catch (e) { return (+c.hp || 0) <= 0; } };

  /* ---------- alignment ---------- */
  function axes(c) {
    const a = String(c.align || (String(c.notes || '').match(/\b(Lawful|Neutral|Chaotic|True) (Good|Neutral|Evil)\b/) || [''])[0] || '');
    return { ge: /Good/.test(a) ? 1 : /Evil/.test(a) ? -1 : 0, lc: /Lawful/.test(a) ? 1 : /Chaotic/.test(a) ? -1 : 0 };
  }
  // the same deed kinds and nudges the page uses for alignment (DEEDAL in index.html): [good/evil, law/chaos]
  const DEED = { steal: [-1, -1], threat: [-1, 0], con: [0, -1], slaver: [-3, 0], pact: [-1, 0], vandal: [0, -1], slander: [-1, 0], sabotage: [-1, -1], betray: [-1, -1], kill: [-2, 0], arson: [-1, -1], assault: [-1, -1], mercy: [1, 0], help: [1, 0], law: [0, 1] };
  const DEEDW = { steal: 'stealing', threat: 'the threats', con: 'the con', slaver: 'the slaving', pact: 'the dark pact', vandal: 'the vandalism', slander: 'the lies', sabotage: 'the sabotage', betray: 'the betrayal', kill: 'the killing', arson: 'the fire', assault: 'the assault', mercy: 'the mercy you showed', help: 'helping people', law: 'keeping the law' };

  /* ---------- the bond ---------- */
  const TIERS = [[81, 'Sworn'], [61, 'Devoted'], [41, 'Trusted'], [21, 'Friendly'], [-19, 'Neutral'], [-49, 'Wary'], [-100, 'Leaving']];
  const tierOf = v => (TIERS.find(t => v >= t[0]) || TIERS[TIERS.length - 1])[1];
  const PERK = {
    Leaving: 'Ready to walk away.',
    Wary: 'Keeps their distance. At -50 they leave.',
    Neutral: 'Travels with you, for now.',
    Friendly: 'Warms up to you and shares what they think.',
    Trusted: 'Tends your wounds after a fight you win.',
    Devoted: 'Also makes you something small after a talk, once a day.',
    Sworn: 'Also, once a day, pulls you back up when you fall.'
  };
  const NEXT = { Wary: [-19, 'Neutral'], Neutral: [21, 'Friendly'], Friendly: [41, 'Trusted'], Trusted: [61, 'Devoted'], Devoted: [81, 'Sworn'] };
  function bd(c, g) {
    if (!c.bd || typeof c.bd !== 'object') {
      const h = hero(g || G()), a = axes(c), b = h ? axes(h) : { ge: 0 };
      c.bd = { v: a.ge && a.ge === b.ge ? 20 : 10, log: [], g: -1, t: -1, w: 0 };
    }
    if (!Array.isArray(c.bd.log)) c.bd.log = [];
    return c.bd;
  }
  const day = g => (g && +g.bdDay) || 0;
  function shift(c, n, why, g) {
    n = Math.round(n); if (!n) return '';
    const b = bd(c, g), was = b.v; b.v = clamp(was + n, -100, 100);
    b.log.unshift([day(g), b.v - was, why]); b.log = b.log.slice(0, 8);
    const t0 = tierOf(was), t1 = tierOf(b.v);
    let line = `${c.name} ${n > 0 ? 'approves' : 'disapproves'} (${n > 0 ? '+' : ''}${b.v - was}): ${why}.`;
    if (t0 !== t1 && t1 !== 'Leaving') line += ` ${c.name} is now ${t1}.`;
    if (b.v <= -40 && b.w < 2) { b.w = 2; line += ` ${c.name}: "One more like that and I walk."`; }
    else if (b.v <= -20 && b.w < 1) { b.w = 1; line += ` ${c.name}: "Keep this up and I'm gone."`; }
    if (b.v > -20) b.w = 0;
    return line;
  }

  /* ---------- likes ---------- */
  const KIND = [
    ['keepsake', /keepsake|locket|bone charm|stitched charm/i],
    ['weapon', /sword|blade|rapier|jian\b|\bdao\b|scimitar|javelin|trident|sickle|lance|chakram|nunchaku|tonfa|guandao|axe|hammer|mace|spear|bow|crossbow|rifle|pistol|gun|dagger|knife|club|staff|glaive|halberd|whip|sling|cannon|launcher|saber|katana|flail|maul|\bpick(axe)?\b/i],
    ['armor', /armor|armour|mail|plate|helm|shield|vest|brigandine|robe of|cuirass|gauntlet|bracer/i],
    ['medicine', /potion|stim|medkit|med-?kit|healing|elixir|tonic|antidote|salve|bandage|pill|serum|draught/i],
    ['food', /stew|jerky|kebab|bread|soup|tea|brew|wine|ale|rice|bun|meal|ration|cake|dumpling|broth|cup\b|meat|fish/i],
    ['lore', /book|scroll|tome|blueprint|manual|map|journal|codex|sutra|manuscript|diagram|notes?\b/i],
    ['trinket', /ring|amulet|charm|talisman|pendant|necklace|bracelet|earring|idol|figurine|gem|jade|pearl|crystal|token/i],
    ['tech', /circuit|cell|battery|wire|drone|chip|lens|coupling|scanner|device|gadget|implant|gizmo|module|servo|tech/i],
    ['wild', /herb|root|moss|core|pelt|hide|fang|bone|feather|ginseng|flower|seed|resin|leaf|mushroom|beast/i],
    ['music', /lute|drum|flute|horn|fiddle|guitar|harp|pipe|song|instrument|zither|bell/i]
  ];
  const kindOf = item => (KIND.find(k => k[1].test(String(item))) || ['other'])[0];
  const LIKE = [ // [class pattern, loves, likes]
    [/Barbarian|Pit Fighter|Gorger/i, ['weapon'], ['food', 'wild']],
    [/Fighter|Paladin/i, ['weapon', 'armor'], ['food']],
    [/Rogue|Sinful/i, ['trinket'], ['tech', 'weapon']],
    [/Ranger|Hunter/i, ['wild'], ['food', 'weapon']],
    [/Druid/i, ['wild'], ['food', 'medicine']],
    [/Cleric/i, ['medicine'], ['trinket', 'lore']],
    [/Monk|Cultivator/i, ['medicine'], ['lore', 'wild']],
    [/Wizard/i, ['lore'], ['trinket', 'tech']],
    [/Artificer|Player/i, ['tech'], ['lore', 'weapon']],
    [/Sorcerer|Warlock/i, ['trinket'], ['lore', 'medicine']],
    [/Bard/i, ['music', 'food'], ['trinket']]
  ];
  function likes(c) { const r = LIKE.find(l => l[0].test(c.cls || '')) || [null, ['food'], ['trinket']]; return { love: ['keepsake', ...r[1]], like: r[2] }; }
  const KNAME = { keepsake: 'keepsakes', weapon: 'weapons', armor: 'armor', medicine: 'medicine', food: 'food and drink', lore: 'books and scrolls', trinket: 'trinkets', tech: 'tech parts', wild: 'herbs and beast parts', music: 'music', other: 'odds and ends' };
  function crafted(h, item) {
    try { const m = (h.craft && h.craft.made) || {}; const n = String((H().invParse ? H().invParse(item).name : item) || '').toLowerCase(); return Object.keys(m).some(k => k.toLowerCase() === n); } catch (e) { return false; }
  }
  function giftValue(c, h, item) {
    const k = kindOf(item), L = likes(c), a = axes(c);
    let v = L.love.includes(k) ? (k === 'keepsake' ? 12 : 10) : L.like.includes(k) ? 6 : 2, how = L.love.includes(k) ? 'loves' : L.like.includes(k) ? 'likes' : 'takes';
    if ((a.ge > 0 && /poison|cursed|skull|blood|slave/i.test(item)) || (a.ge < 0 && /holy|blessed|sacred|prayer/i.test(item))) { v = -4; how = 'dislikes'; }
    if (v > 0 && crafted(h, item)) v = Math.round(v * 1.5);
    return { v, how, k, made: v > 0 && crafted(h, item) };
  }

  /* ---------- talks ---------- */
  const TALK = {
    Wary: ['"Say what you came to say."', '"I\'m still here. Don\'t read anything into it."', '"You want to talk? Talk about what you did back there."'],
    Neutral: ['"Long road today. Feet hurt."', '"I keep wondering what this place looked like before."', '"Watch the dark past the firelight. Something was following us."'],
    Friendly: ['"You fight better than you snore. That\'s something."', '"I had a home once. Maybe I\'ll tell you about it."', '"Pass the pot. Your turn to cook tomorrow."'],
    Trusted: ['"If it goes bad tomorrow, I\'ve got your left side."', '"I don\'t tell many people this, but I was scared back there."', '"You\'re the first one I\'ve trusted since it all fell."'],
    Devoted: ['"I made you something. Don\'t make a face."', '"Whatever we\'re walking toward, I\'m walking with you."', '"When this is over, I want to see you build something good."'],
    Sworn: ['"Where you go, I go. That\'s the end of it."', '"They\'ll have to go through me first. They always will."', '"You gave me a reason. I won\'t forget it."']
  };
  const MATS = {
    T: ['Scrap bundle', 'Rubber seal', 'Copper wire spool', 'Glass lens', 'Cloth scraps', 'Tough hide', 'Sinew cord', 'Circuit board'],
    P: ['Spirit-herb bundle', 'Beast-hide strip', 'Beast bone', 'Hemp cloth', 'Iron ore', 'River jade pebble', 'Bamboo-silk thread', 'Talisman paper']
  };
  const pick = (L, s) => L[Math.abs(s) % L.length];
  const hashS = s => { let h = 7; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h); };

  /* ---------- actions (from the sheet) ---------- */
  async function save(g) { try { await H().saveGame({ chars: g.chars, bdDay: g.bdDay || 0, parted: g.parted || [] }); } catch (e) {} }
  async function post(text) { try { await H().post('sys', '💞 Bonds', text); } catch (e) {} }
  async function gift(cname, item) {
    const g = G(); if (!active(g)) return { ok: false, why: 'No hero here.' };
    const h = hero(g), parted = (g.parted || []).find(c => c.name === cname), c = parted || companions(g).find(x => x.name === cname);
    if (!c) return { ok: false, why: 'They are not with you.' };
    const b = bd(c, g);
    if (!parted && b.g === day(g)) return { ok: false, why: c.name + ' already took a gift today. Try again after the party rests.' };
    const items = H().gItems(h);
    if (!items.includes(item)) return { ok: false, why: 'That is not in your pack any more.' };
    const gv = giftValue(c, h, item);
    if (parted && gv.v < 6) return { ok: false, why: c.name + ' wants more than that before they come back.' };
    H().invTake1(h, item);
    const one = H().invParse ? H().invParse(item).name : item;
    c.inv = H().invAdd(c.inv, one);
    b.g = day(g);
    let line;
    if (parted) {
      b.v = -25; b.w = 1; b.log.unshift([day(g), 0, 'took your gift and came back']);
      g.parted = g.parted.filter(x => x !== c); g.chars.push(c);
      line = `${c.name} turns the ${one} over in their hands, then nods. "Fine. Once more." ${c.name} rejoins the party (Wary).`;
    } else line = shift(c, gv.v, `${gv.how} the ${one}${gv.made ? ' (you made it)' : ''}`, g);
    await save(g); await post(line); refresh(c.name, gv.v > 0);
    return { ok: true, line };
  }
  async function talk(cname) {
    const g = G(); if (!active(g)) return { ok: false };
    const c = companions(g).find(x => x.name === cname); if (!c) return { ok: false };
    const b = bd(c, g);
    if (b.t === day(g)) return { ok: false, why: 'You already talked with ' + c.name + ' today.' };
    b.t = day(g);
    const tier = tierOf(b.v), say = pick(TALK[tier] || TALK.Neutral, hashS(c.name) + day(g));
    let line = `${c.name}: ${say} ` + shift(c, b.v <= -20 ? 1 : 2, 'a talk by the fire', g);
    if (b.v >= 61) {
      const m = pick(MATS[g.world === 'P' ? 'P' : 'T'], hashS(c.name + ':' + day(g)));
      const h = hero(g); h.inv = H().invAdd(h.inv, m); line += ` ${c.name} gives you a ${m}.`;
    }
    await save(g); await post(line); refresh(c.name, true);
    return { ok: true, line };
  }

  /* ---------- the DM's turns ---------- */
  let pend = null; // what the latest DM reply said: { deed, endCombat, rest }
  const REST = /\b(long rest|makes? camp|made camp|camp(s|ed)? (for|through) the night|settle[sd]? in for the night|sleep(s)? through the night|bed(s)? down for the night|at dawn|next morning|wake(s)? at first light|wakes? rested|long rest behind|rest(s|ed)? until morning|They camp on)\b/i;
  let seenDeed = [];
  function saw(o) {
    if (!o || typeof o !== 'object') return;
    const p = pend || { deeds: [], end: false, rest: false };
    /* Claude Duet, 2026-12-29 (tester 3): one bandage and its check paid Krait's "+4 helping people" three times, because the
       check's follow-up replies carry the same deed. A deed counts once per action: same hero and kind inside 60 seconds is the same deed. */
    if (o.deed && o.deed.who && DEED[o.deed.kind]) {
      const dk = o.deed.who + '|' + o.deed.kind, now = Date.now();
      seenDeed = seenDeed.filter(x => now - x.t < 60000);
      if (!p.deeds.some(d => d.who === o.deed.who && d.kind === o.deed.kind) && !seenDeed.some(x => x.k === dk)) { p.deeds.push({ who: o.deed.who, kind: o.deed.kind }); seenDeed.push({ k: dk, t: now }); }
    }
    if ((o.endCombat || (o.combat && o.combat.end)) && !o.defeat && !/\b(break off|flee|fled|retreat|escape)/i.test(String(o.narration || '') + ' ' + String(o.summary || ''))) p.end = true; // Claude Duet, 2026-12-29 (tester 3): Fall back gave +2 closer
    if (typeof o.narration === 'string' && REST.test(o.narration)) p.rest = true;
    pend = p; afterTurn();
  }
  function wrap(fn) {
    if (typeof fn !== 'function' || fn.bonds) return fn;
    const w = async function () {
      const r = await fn.apply(this, arguments);
      try {
        const t = r && r.text, g = G();
        if (typeof t === 'string' && /"narration"/.test(t) && active(g) && companions(g).length + (g.parted || []).length) {
          const a = t.indexOf('{'), b = t.lastIndexOf('}'); saw(JSON.parse(t.slice(a, b + 1)));
        }
      } catch (e) {}
      return r;
    };
    w.bonds = true; return w;
  }
  function hook() {
    const s = S(); if (!s || s.__bonds) return !!s.__bonds;
    if (typeof s.sample !== 'function') return false;
    const d = Object.getOwnPropertyDescriptor(s, 'sample');
    if (d && d.get) { // qol.js keeps S.sample behind a getter: wrap what it hands out, pass sets through to it
      let last = null, wrapped = null;
      try {
        Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { const f = d.get.call(s); if (f !== last) { last = f; wrapped = wrap(f); } return wrapped; }, set(v) { d.set ? d.set.call(s, v) : null; } });
      } catch (e) { return false; }
    } else {
      let fn = wrap(s.sample);
      try { Object.defineProperty(s, 'sample', { configurable: true, enumerable: true, get() { return fn; }, set(v) { fn = wrap(v); } }); } catch (e) { return false; }
    }
    s.__bonds = true; return true;
  }
  let afterP = null;
  function afterTurn() {
    if (afterP) return;
    afterP = (async () => {
      await wait(60);
      for (let i = 0; i < 900 && S().busy; i++) await wait(100);
      await wait(60);
      afterP = null;
      const p = pend; pend = null;
      const g = G(); if (!p || !active(g)) return;
      const h = hero(g), lines = [];
      let changed = false;
      if (p.rest) { g.bdDay = day(g) + 1; changed = true; }
      for (const d of p.deeds) {
        const n = DEED[d.kind];
        for (const c of companions(g)) {
          if (c.name === d.who || isDown(c)) continue;
          const a = axes(c), v = clamp(4 * n[0] * a.ge + 2 * n[1] * a.lc, -10, 10);
          const who = d.who === h.name ? '' : ` (${d.who})`;
          const l = shift(c, v, DEEDW[d.kind] + who, g); if (l) { lines.push(l); changed = true; }
        }
      }
      const inFight = (g.init || []).length > 0;
      if (p.end && !inFight && g.chars.some(c => !isDown(c))) {
        const up = companions(g).filter(c => !isDown(c));
        for (const c of up) { const l = shift(c, 2, 'won a fight at your side', g); if (l) changed = true; }
        if (up.length) lines.push(`${up.length > 1 ? up.slice(0, -1).map(c => c.name).join(', ') + ' and ' + up[up.length - 1].name : up[0].name} ${up.length > 1 ? 'feel' : 'feels'} closer after the fight (+2).`);
        const tender = up.filter(c => bd(c, g).v >= 41).sort((a, b) => bd(b, g).v - bd(a, g).v)[0];
        if (tender && !isDown(h) && h.hp < h.maxhp) {
          const n = Math.min(h.maxhp - h.hp, 1 + Math.floor(Math.random() * 4) + (tierOf(bd(tender, g).v) === 'Sworn' ? 3 : tierOf(bd(tender, g).v) === 'Devoted' ? 2 : 1));
          h.hp += n; lines.push(`${tender.name} binds your wounds (+${n} HP).`); changed = true;
        }
      }
      // Sworn: once a day, a companion pulls the fallen hero back up
      if (isDown(h) && !(h.conds || []).some(k => /^dead$/i.test(k))) {
        const sw = companions(g).find(c => !isDown(c) && bd(c, g).v >= 81 && bd(c, g).s !== day(g));
        if (sw) {
          bd(sw, g).s = day(g); h.hp = 1; h.conds = (h.conds || []).filter(k => !/unconscious|stable|dying|down/i.test(k));
          if (h.ds) h.ds = { s: 0, f: 0 };
          lines.push(`${sw.name} will not give up, keeps working at the wound after the first try fails, and brings ${h.name} round: "Not today." ${h.name} is up with 1 HP.`); changed = true; // Claude Duet, 2026-12-31 (tester 3, entry 87): the story is told by name, not "you"
          /* Claude Duet, 2026-12-30 (tester 3): the old line read as a contradiction right after a failed try to stop the bleeding.
             Claude Duet, 2026-12-30 (tester 3, entries 67-68): an earlier edit left this comment on the same line as "changed = true",
             so the rescue was never saved: the line showed every turn while the hero stayed at 0 HP. */
        }
      }
      // at -50 a companion leaves, once the fight is over
      if (!inFight) for (const c of companions(g).slice()) {
        if (bd(c, g).v > -50) continue;
        g.parted = (g.parted || []).filter(x => x.name !== c.name).concat([c]); g.chars = g.chars.filter(x => x !== c);
        if (Array.isArray(g.init)) g.init = g.init.filter(x => x.name !== c.name);
        lines.push(`${c.name} packs up and leaves the party: "I'm done." A gift they love or like might bring them back (💞 Companions).`); changed = true;
      }
      if (changed) { await save(g); try { await H().saveGame({ init: g.init || [] }); } catch (e) {} }
      if (lines.length) await post(lines.join('\n'));
      if (document.getElementById('bondPop')) draw();
    })();
  }

  /* ---------- AI DM sheet line ---------- */
  function sheetLine(c) {
    try {
      const g = G(); if (!active(g) || c.ctrl !== 'ai' || c === hero(g)) return '';
      const b = bd(c, g); return `; bond with ${hero(g).name}: ${tierOf(b.v)} (${b.v}, play them ${b.v >= 41 ? 'warm and loyal' : b.v >= 21 ? 'friendly' : b.v <= -20 ? 'cold and close to leaving' : 'guarded'})`;
    } catch (e) { return ''; }
  }

  /* ---------- the sheet ---------- */
  let sel = {}, flash = null;
  function bar(v) { const p = (v + 100) / 2; return `<div class="bdBar" role="meter" aria-valuemin="-100" aria-valuemax="100" aria-valuenow="${v}" aria-label="Bond"><i style="width:${p}%;background:${v >= 41 ? '#e0569a' : v >= 21 ? '#d98ad8' : v <= -20 ? '#c0504d' : '#8a8fa8'}"></i><b class="bdZero"></b></div>`; }
  function card(g, h, c, parted) {
    const b = bd(c, g), tier = parted ? 'Left the party' : tierOf(b.v), L = likes(c), nx = NEXT[tierOf(b.v)];
    const items = H().gItems(h).filter(t => !(H().COINRE && H().COINRE.test(t)));
    const giftDone = !parted && b.g === day(g), talkDone = b.t === day(g);
    const opts = items.map(t => { const gv = giftValue(c, h, t); return `<option value="${esc(t)}"${sel[c.name] === t ? ' selected' : ''}>${esc(t)} · ${gv.how}${gv.made ? ' ✦' : ''}</option>`; }).join('');
    const log = b.log.slice(0, 3).map(r => `<li>${r[1] > 0 ? '+' + r[1] : r[1] || '·'} ${esc(r[2])}</li>`).join('');
    return `<div class="bdCard${flash === c.name ? ' bdFlash' : ''}" data-bdc="${esc(c.name)}">
      <div class="bdTop"><b>${esc(c.name)}</b> <span class="muted">${esc(c.race || '')} ${esc(c.cls || '')}</span><span class="bdTier">${esc(tier)} · ${b.v}</span></div>
      ${bar(b.v)}
      <div class="bdPerk">${esc(parted ? 'They left you. A gift they love or like can bring them back.' : PERK[tierOf(b.v)])}${nx && !parted ? ` <span class="muted">${esc(nx[1])} at ${nx[0]}.</span>` : ''}</div>
      <div class="muted bdLikes">Loves ${esc(L.love.map(k => KNAME[k]).join(', '))}. Likes ${esc(L.like.map(k => KNAME[k]).join(', '))}.</div>
      ${log ? `<ul class="bdLog">${log}</ul>` : ''}
      <div class="bdAct">${items.length ? `<select data-bdsel="${esc(c.name)}" aria-label="Gift for ${esc(c.name)}">${opts}</select><button class="chip" data-bd="gift" data-v="${esc(c.name)}"${giftDone ? ' disabled' : ''}>🎁 ${giftDone ? 'Gift given today' : parted ? 'Make amends' : 'Give'}</button>` : '<span class="muted">Nothing in your pack to give.</span>'}
      ${parted ? '' : `<button class="chip" data-bd="talk" data-v="${esc(c.name)}"${talkDone ? ' disabled' : ''}>💬 ${talkDone ? 'Talked today' : 'Talk'}</button>`}</div>
      <span class="bdHeart" aria-hidden="true">💞</span></div>`;
  }
  function html() {
    const g = G();
    if (!active(g)) return '<h3>💞 Companions</h3><p class="muted">Bonds are for a hero with companions.</p>';
    const h = hero(g), cs = companions(g), gone = g.parted || [];
    return `<h3>💞 Companions</h3><p class="muted bdSm">Day ${day(g) + 1}. One gift and one talk with each companion a day; a new day starts when the party camps or rests. Your deeds and fights move their bonds too. ✦ = you made it (counts half again).</p>
      ${cs.length ? cs.map(c => card(g, h, c, false)).join('') : '<p class="muted">No companions travel with you.</p>'}
      ${gone.length ? `<h4 class="bdH">Left the party</h4>${gone.map(c => card(g, h, c, true)).join('')}` : ''}`;
  }
  function el() { let p = document.getElementById('bondPop'); if (!p) { p = document.createElement('div'); p.id = 'bondPop'; document.body.appendChild(p); } return p; }
  function draw() {
    const p = el(), sc = p.querySelector('.bdSheet'), top = sc ? sc.scrollTop : 0;
    p.innerHTML = `<div class="qolback" data-bd="close"></div><div class="invsheet qolsheet bdSheet" role="dialog" aria-label="Companions"><button class="chip qolx" data-bd="close" aria-label="Close">✕</button>${html()}</div>`;
    const n = p.querySelector('.bdSheet'); if (n) n.scrollTop = top;
  }
  function open() { sel = {}; draw(); }
  function close() { const p = document.getElementById('bondPop'); if (p) p.remove(); }
  function refresh(name, up) {
    if (!document.getElementById('bondPop')) return;
    flash = up && !calm() ? name : null; draw();
    if (flash) setTimeout(() => { flash = null; const c = document.querySelector('.bdFlash'); if (c) c.classList.remove('bdFlash'); }, 1700);
  }
  document.addEventListener('change', ev => { const s = ev.target.closest && ev.target.closest('[data-bdsel]'); if (s) sel[s.dataset.bdsel] = s.value; });
  document.addEventListener('click', async ev => {
    const b = ev.target.closest && ev.target.closest('[data-bd]'); if (!b) return;
    const k = b.dataset.bd;
    if (k === 'open') { ev.preventDefault(); open(); return; }
    if (k === 'close') { close(); return; }
    if (b.disabled) return;
    if (k === 'gift') {
      const s = document.querySelector(`[data-bdsel="${CSS.escape(b.dataset.v)}"]`), item = s && s.value;
      if (!item) return; b.disabled = true;
      const r = await gift(b.dataset.v, item); if (!r.ok) { try { H().note(r.why); } catch (e) {} draw(); }
    }
    if (k === 'talk') { b.disabled = true; const r = await talk(b.dataset.v); if (!r.ok && r.why) { try { H().note(r.why); } catch (e) {} draw(); } }
  });

  const css = document.createElement('style');
  css.textContent = `.bdSheet h3{margin:0 0 4px}.bdSm{font-size:12.5px;margin:0 0 8px}.bdH{margin:14px 0 6px}
.bdCard{position:relative;border:1px solid var(--line,#444);border-radius:12px;padding:10px 12px;margin:8px 0;background:var(--panel2,rgba(255,255,255,.03))}
.bdTop{display:flex;gap:6px;align-items:baseline;flex-wrap:wrap}.bdTier{margin-left:auto;font-weight:700;font-size:13px}
.bdBar{position:relative;height:10px;border-radius:6px;background:rgba(128,128,128,.25);margin:6px 0;overflow:hidden}.bdBar i{display:block;height:100%;border-radius:6px;transition:width .6s ease}
.bdZero{position:absolute;left:50%;top:0;bottom:0;width:2px;background:rgba(255,255,255,.5)}
.bdPerk{font-size:13.5px}.bdLikes{font-size:12px;margin-top:2px}.bdLog{margin:6px 0 0;padding-left:18px;font-size:12px;opacity:.85}
.bdAct{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px}.bdAct select{flex:1 1 180px;min-width:0;min-height:40px}.bdAct .chip{min-height:40px}
.bdHeart{position:absolute;left:58%;top:6px;font-size:22px;opacity:0;pointer-events:none}
.bdFlash .bdHeart{animation:bdPop 1.6s ease-out}
.bdFlash{animation:bdGlow 1.6s ease-out}
@keyframes bdPop{0%{opacity:0;transform:translateY(8px) scale(.6)}20%{opacity:1;transform:translateY(0) scale(1.15)}70%{opacity:1;transform:translateY(-14px) scale(1)}100%{opacity:0;transform:translateY(-26px) scale(.9)}}
@keyframes bdGlow{0%{box-shadow:0 0 0 0 rgba(224,86,154,.0)}25%{box-shadow:0 0 0 3px rgba(224,86,154,.55)}100%{box-shadow:0 0 0 0 rgba(224,86,154,0)}}
@media (prefers-reduced-motion: reduce){.bdFlash,.bdFlash .bdHeart{animation:none}}`;
  document.head.appendChild(css);

  // hook S.sample once the page is up (qol.js wraps it first)
  (function tryHook(n) { if (hook() || n > 200) return; setTimeout(() => tryHook(n + 1), 100); })(0);

  W.gocBonds = { open, close, gift, talk, sheetLine, tierOf, giftValue, likes, kindOf, bond: (c, g) => bd(c, g || G()), companions: () => companions(G()), hero: () => hero(G()), saw, _shift: shift, _axes: axes };
})();
