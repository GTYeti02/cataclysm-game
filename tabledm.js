/* Table DM — on-device Dungeon Master for God of the Cataclysm.
   Plays every mode from the book JSON in data/ and real dice, with no server
   and no API key. If the player later saves an AI key (standalone AI settings),
   the page can prefer that model; this file stays the fallback.
   Book text is read, never rewritten. */
(function () {
  const cache = {};
  const GM = { T: { CORE: 'TG', ASC: 'RM', DIVE: 'GS' }, P: { CORE: 'PG', ASC: 'SE', DIVE: 'TK' } };
  const PG = { T: 'TP', P: 'PP' };

  function d(n) {
    if (window.crypto && crypto.getRandomValues) {
      const a = new Uint32Array(1);
      crypto.getRandomValues(a);
      return 1 + (a[0] % n);
    }
    return 1 + Math.floor(Math.random() * n);
  }
  function localRoll(expr) {
    const e = String(expr || '1d20').replace(/\s/g, '').toLowerCase();
    let tot = 0;
    const parts = [];
    const re = /([+-]?)(\d*)d(\d+)|([+-]?)(\d+)/g;
    let m;
    while ((m = re.exec(e))) {
      if (m[3]) {
        const n = Math.min(+(m[2] || 1), 40);
        const f = +m[3];
        const sgn = m[1] === '-' ? -1 : 1;
        const rs = [];
        for (let i = 0; i < n; i++) rs.push(d(Math.max(1, f)));
        const s = rs.reduce((a, b) => a + b, 0);
        tot += sgn * s;
        parts.push((sgn < 0 ? '-' : '') + n + 'd' + f + '[' + rs.join(',') + ']');
      } else if (m[5]) {
        const v = (m[4] === '-' ? -1 : 1) * +m[5];
        tot += v;
        parts.push((v >= 0 ? '+' : '') + v);
      }
    }
    if (!parts.length) { tot = d(20); parts.push('1d20[' + tot + ']'); }
    return { total: tot, detail: parts.join('') };
  }
  async function dice(tools, expr, label) {
    const t = (tools || []).find(x => x && x.name === 'roll_dice');
    if (t && t.execute) {
      try {
        const r = await t.execute({ expr, label });
        if (r && typeof r.total === 'number') return r;
      } catch (e) {}
    }
    const r = localRoll(expr);
    return r;
  }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function mod(v) { return Math.floor(((+v || 10) - 10) / 2); }
  function prof(l) { return 2 + Math.floor(((+l || 1) - 1) / 4); }
  function sg(n) { n = +n || 0; return (n >= 0 ? '+' : '') + n; }
  function forPlayers(x, n) {
  let raw = String(x || '').split(/The truth\s*:/i)[0].split(/\b(?:GM note|For the GM|Don't tell|Do not tell)\b/i)[0];
  const clean = prose(raw, 500);
  const bits = clean.split(/(?<=[.!?])\s+/).filter(s => s && !/stat block|statistics|secretly|use the .+ statistics|A short adventure for|characters should reach|ready for the .+ dungeon/i.test(s));
  return words(bits.join(' '), n || 80);
}
function placeFrom(text, fallback) {
  const known = ['Dimwater', 'Brightgate', 'Last Light', 'Rustport', 'Axiom', 'the Rift Fields', 'the Glow', 'Jade River Town', 'the Thousand Peaks', 'Heavenly Sword Peak', 'the Sacred Tree', 'Blood Moon Valley', 'the Mall at Midnight', 'the Paddies of the Blood Moon'];
  const hay = String(text || '');
  for (const p of known) if (hay.includes(p)) return p;
  const m = hay.match(/\b([A-Z][A-Za-z'’.-]+(?: [A-Z][A-Za-z'’.-]+){0,3}) is (?:a|an|the)\b/);
  return (m && m[1]) || fallback;
}
function words(s, n) {
    const w = String(s || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    if (w.length <= n) return w.join(' ');
    return w.slice(0, n).join(' ') + '…';
  }
  function prose(x, n) {
    let t = String(x || '')
      .replace(/^(KV|HP|ABIL|SUB|LORE|IMG|TITLE|SUBTITLE|COVERIMG) .+$/gm, '')
      .replace(/^#{1,6} /gm, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/\*/g, '')
      .replace(/^>\s?/gm, '')
      .replace(/^[\s]*[-*]\s+/gm, '')
      .replace(/\|/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return words(t, n || 80);
  }
  function section(prompt, start, end) {
    const i = prompt.indexOf(start);
    if (i < 0) return '';
    const rest = prompt.slice(i + start.length);
    if (!end) return rest;
    const j = rest.indexOf(end);
    return j < 0 ? rest : rest.slice(0, j);
  }
  async function loadBook(k) {
    if (cache[k]) return cache[k];
    const r = await fetch('data/' + k + '.json');
    if (!r.ok) throw new Error('book ' + k);
    cache[k] = await r.json();
    return cache[k];
  }
  function worldOf(p) { return /Primal Age/.test(p) ? 'P' : 'T'; }
  function modeOf(p) {
    if (/Dungeon Dive/.test(p)) return 'DIVE';
    if (/Ascension/.test(p)) return 'ASC';
    return 'CORE';
  }
  function crNum(cr) {
    const s = String(cr || '');
    const f = s.match(/(\d+)\s*\/\s*(\d+)/);
    if (f) return +f[1] / +f[2];
    const n = s.match(/(\d+(?:\.\d+)?)/);
    return n ? +n[1] : 1;
  }
  function parseMon(sec) {
    const x = sec.x || '';
    const name = String(sec.s || '').replace(/^\d+\.\s*/, '').trim();
    if (!name || !/KV Challenge/.test(x)) return null;
    const ac = +((x.match(/KV Armor Class \| (\d+)/) || [])[1] || 12);
    const hpM = x.match(/^HP (\d+)d(\d+)(?:\s*[+]\s*(\d+))?/m);
    let hp = 8;
    if (hpM) hp = Math.floor(+hpM[1] * (+hpM[2] + 1) / 2) + (+hpM[3] || 0);
    const atk = x.match(/([+-]\d+) to hit/);
    const dmg = x.match(/Hit:\s*\d+\s*\(([^)]+)\)/);
    const cr = (x.match(/KV Challenge \| ([^\n]+)/) || [])[1] || '1';
    const lore = (x.match(/^LORE (.+)$/m) || [])[1] || '';
    return {
      name, ac, hp: Math.max(1, hp), atk: atk ? +atk[1] : 3,
      dmg: dmg ? dmg[1].replace(/−/g, '-').replace(/\s/g, '') : '1d6+1',
      cr, lore: prose(lore, 28)
    };
  }
  async function bestiary(world, mode) {
    const keys = [GM[world][mode], GM[world].CORE].filter((k, i, a) => k && a.indexOf(k) === i);
    const out = [];
    for (const k of keys) {
      try {
        const b = await loadBook(k);
        for (const s of b) {
          const m = parseMon(s);
          if (m && m.hp < 200) out.push(m);
        }
      } catch (e) {}
    }
    if (out.length) return out;
    return world === 'P'
      ? [
          { name: 'Spirit Rat', ac: 12, hp: 7, atk: 4, dmg: '1d4+2', cr: '1/8', lore: 'A lean spirit beast that nests in shrine eaves.' },
          { name: 'Outer Disciple', ac: 13, hp: 11, atk: 4, dmg: '1d6+2', cr: '1/4', lore: 'A sect student with more pride than training.' }
        ]
      : [
          { name: 'Mutant Rat', ac: 12, hp: 7, atk: 4, dmg: '1d4+2', cr: '1/8', lore: 'A radiation-swollen rat from the service tunnels.' },
          { name: 'Tin Soldier', ac: 16, hp: 16, atk: 4, dmg: '1d8+2', cr: '1/2', lore: 'A rusted security drone that still follows its last order.' }
        ];
  }
  function pickFoe(mons, level, solo) {
    const target = Math.max(0.125, solo ? Math.max(0.125, level / 4) : Math.min(level, 1 + level / 2));
    let pool = mons.filter(m => {
      const c = crNum(m.cr);
      return c <= target + 0.6 && c + 0.15 >= Math.min(target, 0.25) && m.hp <= (solo ? 18 + level * 6 : 14 + level * 10);
    });
    if (!pool.length) pool = mons.filter(m => m.hp <= 12 + level * 8 && crNum(m.cr) <= target + 1);
    return pick(pool.length ? pool : mons);
  }
  async function itemNames(world) {
    try {
      const b = await loadBook(GM[world].CORE);
      const sec = b.find(s => /Weapons by Rarity/.test(s.s));
      if (!sec) return null;
      const names = [];
      for (const line of sec.x.split('\n')) {
        if (!line.startsWith('| ') || /d12|Uncommon/.test(line)) continue;
        const cells = line.slice(2).split('|').map(c => c.trim()).filter(Boolean);
        if (cells[1]) names.push(cells[1]);
      }
      return names.length ? names : null;
    } catch (e) { return null; }
  }
  async function adventureBeats(world, mode, title) {
    const key = String(title || '').split('(')[0].replace(/^Floor 1:\s*/, '').replace(/^Free play:.*$/, '').trim();
    const books = [GM[world][mode], GM[world].CORE, mode === 'DIVE' ? null : GM[world].DIVE].filter((k, i, a) => k && a.indexOf(k) === i);
    let hits = [];
    for (const bk of books) {
      try {
        const data = await loadBook(bk);
        const found = data.filter(s => {
          const hay = (s.c + ' ' + s.s);
          if (!key) return false;
          return hay.toLowerCase().includes(key.toLowerCase().slice(0, 28));
        });
        if (found.length > hits.length) hits = found;
      } catch (e) {}
    }
    if (!hits.length) {
      try {
        const data = await loadBook(GM[world].CORE);
        hits = data.filter(s => s.c === 'Events' || /Starter Adventure/.test(s.c)).slice(0, 8);
      } catch (e) {}
    }
    return hits.map(s => ({ title: s.s, chapter: s.c, text: s.x || '' }));
  }
  function choicesFrom(text) {
    text = String(text || '').split(/The truth\s*:/i)[0];
    const opts = [];
    const re = /\*\*([^*]{3,48})\*\*/g;
    let m;
    while ((m = re.exec(text || ''))) {
      let t = m[1].replace(/\.$/, '').trim();
      if (/^DC |^If the |^Level up|^What's next/i.test(t)) continue;
      if (t.length > 42) t = t.slice(0, 40);
      const line = /investigate|search|ask|talk|go|head|check/i.test(t) ? t : 'Look into ' + t;
      if (!opts.includes(line)) opts.push(line);
      if (opts.length >= 3) break;
    }
    const fall = ['Look around carefully', 'Ask who is in charge', 'Ready a weapon and move'];
    while (opts.length < 3) opts.push(fall[opts.length]);
    return opts.slice(0, 3);
  }
  function parseSheets(block) {
    const out = [];
    const re = /^(.+?) \((.+?), level (\d+), ([^)]+)\) HP (\d+)\/(\d+), AC (\d+);([^\n]*)/gm;
    let m;
    while ((m = re.exec(block || ''))) {
      const stats = {};
      const sm = m[8].match(/\b(STR|DEX|CON|INT|WIS|CHA)\s+(\d+)/gi) || [];
      for (const p of sm) {
        const mm = p.match(/(STR|DEX|CON|INT|WIS|CHA)\s+(\d+)/i);
        if (mm) stats[mm[1].toLowerCase()] = +mm[2];
      }
      const id = m[2].split('—')[0].trim().split(/\s+/);
      out.push({
        name: m[1].trim(),
        race: id[0] || 'Human',
        cls: id.slice(1).join(' ') || 'Fighter',
        level: +m[3],
        tier: m[4],
        hp: +m[5],
        max: +m[6],
        ac: +m[7],
        stats: Object.assign({ str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, stats)
      });
    }
    return out;
  }
  function sheetBlock(prompt, label) {
    const i = prompt.indexOf(label);
    if (i < 0) return '';
    return prompt.slice(i, i + 4000);
  }
  const QUIP = {
    Fighter: ['checks the ground and calls the angle', 'steps in front of the others with a weapon up'],
    Barbarian: ['rolls a shoulder and grins at the danger', 'sniffs the air like a fight is close'],
    Paladin: ['sets an oath under their breath', 'puts themselves between the weak and the dark'],
    Rogue: ['slips to the shadow of the nearest wall', 'pockets a loose scrap and watches the exits'],
    Ranger: ['reads the tracks and the wind', 'nocks a shot but does not loose it yet'],
    Monk: ['settles into a quiet stance', 'breathes once and moves without noise'],
    Cleric: ['touches a charm and whispers a ward', 'asks, softly, who here is hurt'],
    Druid: ['listens to whatever still grows in this place', 'marks the wind the way a hunter marks a trail'],
    Bard: ['hums a bar that makes the silence feel smaller', 'tries a joke that is only half a joke'],
    Wizard: ['turns a page that is not a book', 'names the danger before anyone else sees it'],
    Sorcerer: ['lets a little power leak, then shuts it down', 'feels the old surge itch under the skin'],
    Warlock: ['glances at a patron only they can hear', 'speaks a bargain they do not finish'],
    Artificer: ['taps a tool against a dead panel', 'mutters which piece is still good'],
    'Sinful One': ['lets the sin warm their hands and keeps it leashed', 'smiles like the price is already paid'],
    Gorger: ['eyes anything that used to be alive', 'swallows hunger and stays with the group'],
    Player: ['checks a status only they can see', 'names the quest out loud so the System hears it'],
    Cultivator: ['cycles a breath of qi and does not rush', 'bows, just enough, to the place itself']
  };
  function actLine(c, scene, loot, story) {
    const q = QUIP[c.cls] || QUIP.Fighter;
    const bit = pick(q);
    if (loot) return c.name + ' ' + bit + ' at ' + scene + ', already looking for the next thing worth fighting or taking.';
    if (story) return c.name + ' ' + bit + ', and speaks their mind about ' + scene + ' instead of rushing the moment.';
    return c.name + ' ' + bit + ' while the party holds at ' + scene + '.';
  }
  function placesOf(prompt) {
    const m = prompt.match(/always report "location" as one of these, optionally with a detail after a colon\): ([^.]*)/);
    if (!m) return [];
    return m[1].split(';').map(s => s.trim()).filter(Boolean);
  }
  function snapPlace(places, cur) {
    const c = String(cur || '').split(':')[0].trim();
    if (!places.length) return c || 'the wilds';
    const hit = places.find(p => p.toLowerCase() === c.toLowerCase());
    return hit || places[0];
  }
  function nextPlace(places, cur) {
    if (places.length < 2) return snapPlace(places, cur);
    const i = places.findIndex(p => p.toLowerCase() === String(cur).toLowerCase());
    return places[(i + 1 + places.length) % places.length];
  }
  function askBlob(prompt) {
    const a = (prompt.split('BEFORE any of these happen:')[1] || '').split('When you ask')[0];
    return {
      rewards: /magic items|treasure over 100|Titles, sponsors/i.test(a),
      deaths: /character's death|permanent injury|curse/i.test(a),
      moral: /moral choice|betrayal|oath/i.test(a),
      quests: /final success or failure of a quest/i.test(a),
      text: a
    };
  }
  function dangerOf(prompt) {
    if (/DANGER: BRUTAL/.test(prompt)) return 'brutal';
    if (/DANGER: GENTLE/.test(prompt)) return 'gentle';
    return 'deadly';
  }
  function styleOf(prompt) {
    if (/PLAY STYLE: ENCOUNTERS AND LOOT/.test(prompt)) return 'loot';
    if (/PLAY STYLE: STORY AND ROLEPLAY/.test(prompt)) return 'story';
    return 'balanced';
  }
  function prevStory(prompt) {
    const m = prompt.match(/STORY SO FAR: ([^\n]+)/);
    const t = m ? m[1] : '';
    if (!t || /just setting out/i.test(t)) return '';
    return t;
  }
  function summarize(prev, add) {
    return words(((prev ? prev.replace(/…$/, '') + ' ' : '') + add).trim(), 70);
  }
  function loadStates() {
    try { return JSON.parse(localStorage.getItem('goc-tdm-state') || '{}'); } catch (e) { return {}; }
  }
  function saveStates(o) {
    const keys = Object.keys(o);
    if (keys.length > 16) keys.slice(0, keys.length - 16).forEach(k => delete o[k]);
    try { localStorage.setItem('goc-tdm-state', JSON.stringify(o)); } catch (e) {}
  }
  function partyKey(names, adv) { return names.slice().sort().join('|') + '|' + (adv || ''); }

  function godParty(prompt) {
    const chars = parseSheets(sheetBlock(prompt, 'YOUR PARTY:'));
    const scene = ((prompt.match(/\nSCENE: ([^\n]+)/) || [])[1] || 'the wilds').replace(/^—$/, 'the wilds');
    const goal0 = (prompt.match(/CURRENT GOAL: ([^\n]+)/) || [])[1] || '';
    const st = styleOf(prompt);
    const quest = (prompt.match(/THE GREAT QUEST every party has heard of: ([^\n]+)/) || [])[1] || '';
    const actions = (chars.length ? chars : [{ name: 'The scout', cls: 'Fighter' }]).slice(0, 8).map(c => ({
      who: c.name,
      text: actLine(c, scene.split(':')[0], st === 'loot', st === 'story')
    }));
    let goal = goal0 && !/none yet/i.test(goal0) ? goal0 : (quest ? words(quest, 12) : (st === 'loot' ? 'Clear the next danger and take the prize' : 'Find out what is wrong here'));
    return { actions, goal: words(goal, 14) };
  }
  function tableParty(prompt) {
    const chars = parseSheets(sheetBlock(prompt, 'YOU CONTROL:'));
    const scene = ((prompt.match(/\nSCENE: ([^\n]+)/) || [])[1] || 'the scene').replace(/^—$/, 'the scene');
    const hero = (prompt.match(/companions of the main character, ([^.]+)/) || [])[1];
    const recentLines = section(prompt, 'RECENT LOG:', '').split('\n').map(l => l.trim()).filter(l => l && !/^(DM|NOTE|ROLL|ACHIEVEMENT):/.test(l));
    const human = recentLines.length ? recentLines[recentLines.length - 1].replace(/^[^:]+:\s*/, '') : '';
    const actions = chars.map(c => ({
      who: c.name,
      text: (hero
        ? c.name + ' stays with ' + hero + ' and ' + (QUIP[c.cls] ? pick(QUIP[c.cls]) : 'watches their lead')
        : c.name + ' ' + pick(QUIP[c.cls] || QUIP.Fighter)) + (human ? ', following: ' + words(human, 14) : ' at ' + scene.split(':')[0]) + '.'
    }));
    return { actions };
  }
  function designParty(prompt) {
    const n = Math.max(1, Math.min(8, +((prompt.match(/party of (\d+)/) || [])[1] || 4)));
    const world = worldOf(prompt);
    const races = ((prompt.match(/world's races \(([^)]+)\)/) || [])[1] || '').split(',').map(s => s.trim()).filter(Boolean);
    const classes = ((prompt.match(/"cls":one of (.+?),"sub"/) || [])[1] || 'Fighter/Cleric/Rogue/Wizard').split('/').map(s => s.trim()).filter(Boolean);
    const bgs = ((prompt.match(/"bg":one of (.+?),"notes"/) || [])[1] || '').split('/').map(s => s.trim()).filter(Boolean);
    const names = world === 'P'
      ? ['Lin Yue', 'Bai Feng', 'Shu Lan', 'Mei Hua', 'Zhao Wen', 'Xiao Lu', 'Hei Shan', 'Qing Yi']
      : ['Vex', 'Rook', 'Nyx', 'Brand', 'Sable', 'Cinder', 'Patch', 'Echo'];
    const notes = ['Keeps a spare plan.', 'Talks to strangers first.', 'Counts every coin.', 'Sleeps with a weapon in reach.', 'Won\'t leave a debt unpaid.', 'Laughs when afraid.', 'Writes everything down.', 'Trusts the quiet one.'];
    const party = [];
    for (let i = 0; i < n; i++) {
      party.push({
        name: names[i % names.length],
        race: races[i % Math.max(1, races.length)] || 'Human',
        cls: classes[i % classes.length],
        sub: '',
        bg: bgs[i % Math.max(1, bgs.length)] || 'Scavenger',
        notes: notes[i % notes.length]
      });
    }
    return { party };
  }
  function subgod(prompt) {
    const name = (prompt.match(/You are ([^,]+),/) || [])[1] || 'The watcher';
    const al = (prompt.match(/a ([A-Za-z ]+?) god of/) || [])[1] || 'watchful';
    const parties = [...prompt.matchAll(/^- ([^(\n]{2,40}) \(/g)].map(m => m[1].trim()).filter((v, i, a) => a.indexOf(v) === i).slice(0, 6);
    const factions = [...prompt.matchAll(/^- ([^(\n:]{3,48}) \([^)\n]*power/g)].map(m => m[1].trim()).slice(0, 4);
    const tone = /Evil/.test(al)
      ? 'I praise what is sharp and hungry, and I do not hurry to save the soft.'
      : /Good/.test(al)
        ? 'I mark who still protects someone else, and I want them to last.'
        : 'I keep the count and I do not take a side before the hour demands it.';
    const report = words(name + ' speaks from above the roads. ' + (parties.length ? 'Still walking: ' + parties.join(', ') + '. ' : 'No company is on the road. ') + (factions.length ? 'The powers stirring are ' + factions.join(', ') + '. ' : '') + tone + ' Nothing has ended. The next turn will show who meant their oath.', 150);
    const quest = parties[0] ? { party: parties[0], text: 'A sign in the sky: go where the rumor is loudest before dawn.' } : null;
    return { headline: words(name + ' reports from the sky', 12), report, quest };
  }
  function epilogue(prompt) {
    const block = (prompt.split('Parties:\n')[1] || '').split('\nRecent')[0];
    const lines = block.split('\n').map(l => l.trim()).filter(Boolean).slice(0, 8);
    const bits = lines.map(l => {
      const i = l.indexOf(':');
      if (i < 1) return l;
      return l.slice(0, i) + ' — ' + words(l.slice(i + 1), 28);
    });
    const quest = (prompt.match(/The great quest was: ([^.]+)/) || [])[1] || '';
    return words('When the dust settled, the world kept the dents these companies had made in it. ' + (quest ? 'The great quest, ' + quest + ', did not belong to any one banner. ' : '') + bits.join(' ') + ' A road is already wearing itself in past the Veil, and the next band to walk it will hear these names still spoken.', 220);
  }

  async function clash(chars, mon, tools, flags) {
    const changes = [];
    const lines = [];
    let hits = 0;
    for (const c of chars) {
      if (c.hp <= 0) continue;
      const bonus = mod(Math.max(c.stats.str, c.stats.dex)) + prof(c.level);
      const hit = await dice(tools, '1d20' + sg(bonus), c.name + ' attack');
      const total = hit.total;
      if (total >= mon.ac) {
        hits++;
        const dmg = await dice(tools, '1d8' + sg(mod(Math.max(c.stats.str, c.stats.dex))), c.name + ' damage');
        mon.hp -= Math.max(1, dmg.total);
        lines.push(c.name + ' hits ' + mon.name + ' (' + total + ' vs AC ' + mon.ac + ', ' + dmg.total + ' damage).');
      } else lines.push(c.name + ' misses ' + mon.name + ' (' + total + ' vs AC ' + mon.ac + ').');
    }
    const swings = Math.max(1, Math.ceil(chars.filter(c => c.hp > 0).length / 2));
    for (let i = 0; i < swings && mon.hp > 0; i++) {
      const c = chars.filter(x => x.hp > 0)[i % chars.length];
      if (!c) break;
      const atk = await dice(tools, '1d20' + sg(mon.atk), mon.name + ' attack');
      if (atk.total >= c.ac) {
        const dmg = await dice(tools, mon.dmg || '1d6+1', mon.name + ' damage');
        let delta = -Math.max(1, dmg.total);
        const would = c.hp + delta;
        if (would <= 0 && (flags.gentle || flags.gatedDeaths)) {
          delta = Math.max(delta, 1 - c.hp);
          if (flags.gatedDeaths) flags.deathName = c.name;
        }
        c.hp = Math.max(flags.gentle || flags.gatedDeaths ? 1 : 0, c.hp + delta);
        changes.push({ who: c.name, hp: delta, addCondition: c.hp <= 0 ? 'unconscious' : '' });
        lines.push(mon.name + ' strikes ' + c.name + ' for ' + Math.abs(delta) + '.');
      } else lines.push(mon.name + ' misses ' + c.name + ' (' + atk.total + ' vs AC ' + c.ac + ').');
    }
    return { changes: changes.filter(x => x.hp || x.addCondition), lines, hits, dead: mon.hp <= 0 };
  }

  async function godDM(prompt, tools) {
    const world = worldOf(prompt);
    const mode = modeOf(prompt);
    const style = styleOf(prompt);
    const danger = dangerOf(prompt);
    const gated = askBlob(prompt);
    const opening = /Open this party's story/.test(prompt);
    const ruling = (prompt.match(/GOD'S RULING TO CARRY OUT NOW: ([^\n]+)/) || [])[1] || '';
    const already = /^(THE GOD ANSWERED|DIVINE INTERVENTION)/.test(ruling);
    const places = placesOf(prompt);
    const scene0 = ((prompt.match(/\nSCENE: ([^\n]+)/) || [])[1] || '').replace(/^—$/, '');
    const here = snapPlace(places, scene0);
    const chars = parseSheets(sheetBlock(prompt, 'PARTY "'));
    const partyName = (prompt.match(/PARTY "([^"]+)"/) || prompt.match(/the party "([^"]+)"/) || [])[1] || 'The party';
    const quest = (prompt.match(/THE GREAT QUEST every party has heard of: ([^\n]+)/) || [])[1] || '';
    const goal0 = (prompt.match(/\nGOAL: ([^\n]+)/) || [])[1] || '';
    const events = [...prompt.matchAll(/^- \[([^\]]+)\] ([^:\n]+) at ([^:\n]+):/g)].map(m => ({ id: m[1], title: m[2].trim(), location: m[3].trim() }));
    const others = [...prompt.matchAll(/^- (.+?) \((?:allied|friendly|neutral|rival|hostile)\): at ([^;\n]+)/g)].map(m => ({ name: m[1].trim(), at: m[2].trim() }));
    const solo = chars.length <= 1;
    const mons = await bestiary(world, mode);
    const level = chars.length ? Math.round(chars.reduce((a, c) => a + c.level, 0) / chars.length) : 1;
    const foe = pickFoe(mons, level, solo);
    const items = (await itemNames(world)) || (world === 'P'
      ? ['Spirit-Cut Jian', 'Herb-Guard Staff', 'Crane Feather Fan']
      : ['Scrapblade', 'Static Javelin', 'Ember Hatchet', 'Rustfang Dagger']);

    let location = here;
    let goal = goal0 && goal0 !== '—' ? goal0 : (quest ? words(quest, 12) : 'Survive and learn the lay of this land');
    let decision = null;
    let loot = [];
    let changes = [];
    let major = null;
    let joinEvent = null;
    let meet = [];
    let headline = '';
    let narration = '';
    const narrBits = [];

    if (ruling) {
      narrBits.push(already
        ? 'The sky has already answered. ' + chars.map(c => c.name).slice(0, 3).join(', ') + ' feel it in their teeth: ' + words(ruling, 28)
        : 'They carry out the ruling without argument: ' + words(ruling, 30));
      if (!already && /heal|bless|save|restore/i.test(ruling)) {
        chars.forEach(c => {
          const g = Math.max(1, Math.ceil(c.max / 2));
          changes.push({ who: c.name, hp: g, removeCondition: 'unconscious' });
        });
      } else if (!already && /curse|smite|punish|hurt|wound/i.test(ruling)) {
        chars.forEach(c => changes.push({ who: c.name, hp: -Math.max(1, Math.ceil(c.max / 5)), addCondition: 'cursed' }));
      }
    }

    const forceFight = /DANGER CHECK/.test(prompt) || style === 'loot';
    const walker = /THE TOMB WALKER IS PASSING/.test(prompt);
    let kind = 'travel';
    if (opening) kind = 'open';
    else if (walker) kind = 'walker';
    else if (/FACE TO FACE|crossover scene/.test(prompt)) kind = 'meet';
    else if (forceFight && !ruling) kind = 'fight';
    else if (ruling) kind = 'ruling';
    else {
      const n = (section(prompt, 'RECENT EVENTS:', '') || '').split('\n').filter(Boolean).length;
      kind = ['travel', 'fight', 'clue', style === 'story' ? 'social' : 'fight', 'loot'][n % 5];
    }

    if (kind === 'open') {
      const hook = foe.lore || 'The road smells of old fire.';
      narration = partyName + ' set out at ' + here + '. ' + (quest ? 'Everyone has heard the same charge: ' + words(quest, 22) + '. ' : '') + hook + ' ' + (chars[0] ? chars[0].name : 'The lead') + ' takes the first step, and the rest follow.';
      headline = partyName + ' set out from ' + here;
      goal = quest ? words(quest, 12) : 'Learn what hunts ' + here;
    } else if (kind === 'walker') {
      const dc = 12;
      const c = chars[0];
      const bonus = c ? mod(c.stats.dex) + prof(c.level) : 2;
      const roll = await dice(tools, '1d20' + sg(bonus), (c ? c.name : 'The party') + ' Dexterity save');
      if (roll.total >= dc) {
        narration = 'The Tomb Walker\'s shadow crosses ' + here + '. They take the Scar, the outer rush, and hold (save ' + roll.total + ' vs DC ' + dc + '). A relic-mark burns onto a scrap of bone in ' + (c ? c.name : 'the leader') + '\'s hand. The sarcophagus is still walking.';
        if (gated.rewards) {
          decision = { kind: 'reward', question: partyName + ' earned a Relic Mark in the Tomb Walker\'s Rush. What do you allow?', options: ['The mark stays and will open a relic later', 'The mark fades to a story', 'A rival party sees the mark and wants it'] };
        } else loot.push({ who: c ? c.name : chars[0] && chars[0].name, item: 'Relic Mark (a bone token from the Rush)' });
      } else {
        const dmg = await dice(tools, '1d8+1', 'Tomb Walker hazard');
        if (c) changes.push({ who: c.name, hp: -dmg.total });
        narration = 'The Tomb Walker strides through ' + here + '. The Scar bucks. A save of ' + roll.total + ' fails against DC ' + dc + ', and the tremor throws ' + (c ? c.name : 'someone') + ' for ' + dmg.total + ' damage. The sarcophagus does not slow down.';
      }
      headline = 'The Tomb Walker crosses ' + here;
      major = { title: 'The Tomb Walker passes ' + partyName };
    } else if (kind === 'meet') {
      const other = others[0];
      narration = partyName + ' come face to face with ' + (other ? other.name : 'another company') + ' at ' + here + '. Weapons stay half-drawn. They trade names, a warning, and one true sentence about ' + (quest ? words(quest, 10) : 'the road') + '. Neither side bows.';
      if (other) meet = [other.name];
      headline = partyName + ' meet ' + (other ? other.name : 'strangers');
      location = here;
    } else if (kind === 'fight' || kind === 'ruling' && /monster|fight|attack/i.test(ruling)) {
      const flags = { gentle: danger === 'gentle', gatedDeaths: gated.deaths, deathName: '' };
      const res = await clash(chars.length ? chars : [{ name: 'The hero', hp: 10, max: 10, ac: 14, level: 1, stats: { str: 14, dex: 14 } }], foe, tools, flags);
      changes = changes.concat(res.changes);
      const won = res.dead || res.hits > 0;
      narration = (foe.lore ? foe.lore + ' ' : '') + partyName + ' clash with ' + foe.name + ' at ' + here + '. ' + res.lines.join(' ') + (won ? ' The foe breaks and does not rise.' : ' They drive it off, bleeding.');
      headline = partyName + (won ? ' defeat ' : ' survive ') + foe.name;
      if (won) {
        const purse = 8 + d(12);
        const who = (chars[0] || {}).name;
        if (who) loot.push({ who, item: purse + ' gp' });
        if (style === 'loot' && d(4) === 1) {
          const item = pick(items);
          if (gated.rewards) {
            decision = { kind: 'reward', question: partyName + ' found ' + item + ' on ' + foe.name + '. Do you let them keep it?', options: ['They keep it', 'It crumbles to scrap', 'A rival company claims it first'] };
          } else if (who) loot.push({ who, item: item + ' (uncommon)' });
        } else if (who && d(3) === 1) loot.push({ who, item: 'potion of healing' });
        major = style === 'loot' ? null : { title: partyName + ' slay ' + foe.name };
      }
      if (flags.deathName && !decision) {
        decision = { kind: 'failure', question: flags.deathName + ' is one blow from death. What do you do?', options: ['Spare them at 1 hit point', 'Let the dice stand', 'Take them, but mark them cursed'] };
      }
      const wiped = danger === 'brutal' && chars.length && chars.every(c => c.hp <= 0);
      if (wiped) narration += ' The whole company is down.';
      location = here + ': the fight';
      goal = won ? 'Press the advantage' : 'Bind wounds and move';
      const out = packGod({ narration, headline, location, goal, changes, loot, decision, major, joinEvent, meet, partyName, prompt, chars, wiped: wiped ? [partyName] : [] });
      return out;
    } else if (kind === 'clue' || kind === 'social') {
      const npc = world === 'P' ? 'an outer disciple' : 'a holdfast watchman';
      narration = 'At ' + here + ', ' + partyName + ' corner ' + npc + '. ' + (quest ? 'The talk bends toward ' + words(quest, 16) + '. ' : '') + (chars[0] ? chars[0].name : 'Someone') + ' gets one solid fact: the trouble has a direction, and it is not behind them. Nobody draws.';
      headline = partyName + ' learn a rumor at ' + here;
      if (gated.moral && d(3) === 1) {
        decision = { kind: 'big', question: partyName + ' are asked to betray a local contact to buy a clearer path. What is your ruling?', options: ['They keep faith and walk away', 'They sell the contact', 'They pretend to agree and warn the contact'] };
        narration += ' The ask is ugly, and they wait on you.';
      }
      if (events[0] && d(2) === 1) {
        joinEvent = events[0].id;
        location = events[0].location;
        narration += ' On the way out they hear of ' + events[0].title + ' and turn toward it.';
      }
    } else if (kind === 'loot') {
      const who = (chars[0] || {}).name;
      const purse = 10 + d(20);
      narration = partyName + ' crack a cache at ' + here + ': wiring, old coin, and a sealed tin. Inside, ' + purse + ' gp and nothing that bites. They do not linger.';
      if (who) loot.push({ who, item: purse + ' gp' });
      if (style !== 'story' && who && d(3) === 1) {
        const item = pick(items);
        if (gated.rewards) decision = { kind: 'reward', question: 'The cache also held ' + item + '. May ' + partyName + ' claim it?', options: ['Yes, it is theirs', 'No, it is claimed by the place', 'Yes, but it is cursed until they atone'] };
        else loot.push({ who, item: item + ' (uncommon)' });
      }
      headline = partyName + ' loot a cache at ' + here;
    } else {
      const nxt = nextPlace(places, here);
      const same = others.find(o => o.at.toLowerCase().startsWith(nxt.toLowerCase()));
      narration = partyName + ' leave ' + here + ' and make for ' + nxt + '. The travel is dusty and specific: one argument, one shared canteen, one moment where ' + ((chars[0] || {}).name || 'the lead') + ' almost turns back. They arrive with the quest still in their mouths' + (quest ? ' (' + words(quest, 12) + ')' : '') + '.';
      location = nxt;
      headline = partyName + ' reach ' + nxt;
      if (same) meet = [same.name];
      if (!same && events[0] && events[0].location.toLowerCase() === nxt.toLowerCase()) joinEvent = events[0].id;
    }

    if (!narration) narration = partyName + ' hold their ground at ' + location + ' and wait for the next true thing.';
    if (ruling && kind !== 'open') narration = narrBits.join(' ') + ' ' + narration;
    return packGod({ narration, headline: headline || words(narration, 12), location, goal, changes, loot, decision, major, joinEvent, meet, partyName, prompt, chars, wiped: [] });
  }
  function packGod(o) {
    const summary = summarize(prevStory(o.prompt), o.headline + '.');
    return {
      headline: words(o.headline, 18),
      narration: words(o.narration, 170),
      changes: (o.changes || []).filter(c => c && c.who),
      levelUp: [],
      loot: (o.loot || []).filter(x => x && x.who && x.item),
      achievement: null,
      location: String(o.location || 'the wilds').slice(0, 60),
      goal: words(o.goal || 'Press on', 14),
      meet: o.meet || [],
      joinEvent: o.joinEvent || null,
      relations: [],
      contract: null,
      contractDone: null,
      crossGate: null,
      alignShift: null,
      foundGuild: null,
      decision: o.decision,
      major: o.major,
      wiped: o.wiped || [],
      scene: String(o.location || '').split(':')[0].slice(0, 40),
      summary
    };
  }

  async function factionTurn(prompt, tools) {
    const line = (prompt.match(/YOUR FACTION: (.+)/) || [])[1] || '';
    const name = (line.match(/^(.+?)\. Goal:/) || [])[1] || (prompt.match(/faction game master for ([^\n]+?) in a shared/) || [])[1] || 'The faction';
    const goal = (line.match(/Goal: (.+?)\. Power/) || [])[1] || 'grow stronger';
    const power = +((line.match(/Power (\d+)\/10/) || [])[1] || 4);
    const home = (line.match(/Home: (.+?)\. Public/) || [])[1] || 'their seat';
    const clock = +((line.match(/clock (\d+)\/6/) || [])[1] || 0);
    const plot0 = (line.match(/Secret plot: (.+) \(clock/) || [])[1] || 'a quiet grab for ' + goal;
    const rivals = [...prompt.matchAll(/^- (.+?): power (\d+)\/10, home/g)].map(m => ({ name: m[1].replace(/ \(YOU\)$/, '').trim(), power: +m[2] })).filter(f => f.name !== name);
    const parties = [...prompt.matchAll(/^- (.+?) \((?:allied|friendly|neutral|rival|hostile)\): at /g)].map(m => m[1].trim());
    const target = (rivals[0] && rivals[0].name) || parties[0] || null;
    const tPower = (rivals[0] && rivals[0].power) || 3;
    const favor = /THE GOD HAS CALLED IN A FAVOR/.test(prompt);
    let favorObj = null;
    let clockNext = clock;
    let powerDelta = 0;
    let targetPowerDelta = 0;
    let decision = null;
    let partyHook = null;
    let contract = null;
    const roll = await dice(tools, '1d20+' + power, name + ' power');
    const opp = await dice(tools, '1d20+' + tPower, (target || 'the field') + ' power');
    const win = roll.total >= opp.total;
    if (favor) {
      const dc = +((prompt.match(/difficulty DC (\d+)/) || [])[1] || 15);
      const fr = await dice(tools, '1d20+' + power, name + ' favor');
      const triesLeft = +((prompt.match(/(\d+) faction turn\(s\) left/) || [])[1] || 2);
      const ok = fr.total >= dc;
      favorObj = { choice: 'obey', result: ok ? 'done' : (triesLeft <= 1 ? 'failed' : 'progress'), why: ok ? 'The roll cleared DC ' + dc + '.' : 'The work continues (rolled ' + fr.total + ' vs DC ' + dc + ').' };
    }
    if (win) {
      clockNext = Math.min(6, clock + (d(2)));
      powerDelta = d(3) === 1 ? 1 : 0;
      if (target && rivals[0] && target === rivals[0].name) targetPowerDelta = -1;
    } else clockNext = clock;
    const moves = ['send agents', 'buy a rumor', 'lean on a debtor', 'move a cache', 'preach in the market'];
    const move = pick(moves);
    let publicT = name + ' ' + move + ' out of ' + home + (target ? ', and the move is aimed at ' + target : '') + '. ' + (win ? 'It lands.' : 'It is noticed and blunted.');
    let secret = 'The real work serves ' + words(goal, 12) + '. The plot (' + words(plot0, 12) + ') ' + (win ? 'ticks forward.' : 'stalls.') + ' Clock ' + clockNext + ' of 6.';
    if (clockNext >= 6) {
      decision = { kind: 'big', question: name + '\'s secret plot comes to a head: ' + words(plot0, 18) + '. How does it end?', options: ['It succeeds, and the world changes', 'It fails at the last moment', 'It is exposed, and the faction is shamed', 'You twist it into something else'] };
      publicT += ' Their scheme is suddenly too large to hide.';
    } else if (parties[0] && d(2) === 1) {
      partyHook = name + ' send a quiet offer to ' + parties[0] + ': coin for a favor that serves ' + words(goal, 8) + '.';
    }
    if (!decision && parties[0] && d(4) === 1) {
      contract = { party: parties[0], kind: 'job', task: words('Advance ' + goal, 10), pay: 50 + d(10) * 20, turns: 4 };
    }
    const places = placesOf(prompt);
    return {
      favor: favorObj,
      headline: words(name + (win ? ' gain ground' : ' are checked') + (target ? ' against ' + target : ''), 16),
      public: words(publicT, 60),
      secret: words(secret, 60),
      pub: words(win ? 'Winning, and loud about it' : 'Quiet, after a setback', 12),
      plot: words(plot0, 20),
      clock: clockNext,
      target,
      powerDelta,
      targetPowerDelta,
      expedition: null,
      contract,
      partyHook,
      relations: [],
      event: win && d(6) === 1 && places[0] ? { title: 'Trouble stirred by ' + name, location: places[0], desc: 'A rumor, a raid, or a preacher. People are choosing sides.' } : null,
      major: null,
      decision
    };
  }

  async function tableDM(prompt, tools) {
    const world = worldOf(prompt);
    const mode = modeOf(prompt);
    const opening = /Open the campaign with this adventure:/.test(prompt);
    const advName = opening ? ((prompt.match(/Open the campaign with this adventure: ([^.]+)/) || [])[1] || 'the road') : '';
    const chars = parseSheets(section(prompt, 'PARTY:\n', '\n\nRECENT'));
    const names = chars.map(c => c.name);
    const hero = /HERO MODE:/.test(prompt);
    const states = loadStates();
    const stamp = advName || ((prompt.match(/The party sets out: ([^\n.]+)/) || [])[1] || '');
    const base = (names.length ? names : ['party']).slice().sort().join('|');
    let key = partyKey(names.length ? names : ['party'], stamp || 'free');
    let st = states[key];
    if (!st && !stamp) {
      const hits = Object.keys(states).filter(k => k.startsWith(base + '|'));
      if (hits.length === 1) { key = hits[0]; st = states[key]; }
    }
    if (!st) st = { beat: 0, combat: null, adv: stamp };
    if (opening) { st.beat = 0; st.combat = null; st.adv = advName; st.phase = ''; }
    const beats = await adventureBeats(world, mode, st.adv || advName || ((prompt.match(/SCENE: ([^\n]+)/) || [])[1] || ''));
    const beat = beats.length ? beats[Math.min(st.beat, beats.length - 1)] : { title: 'The road', chapter: '', text: 'The wastes are open. Something nearby is already wrong.' };
    const recent = section(prompt, 'RECENT LOG:', '') || section(prompt, 'RECENT EVENTS:', '');
    const lastDm = recent.lastIndexOf('\nDM:');
    const tail = lastDm >= 0 ? recent.slice(lastDm) : recent;
    const actions = [...tail.matchAll(/^(?!DM:|ROLL:|NOTE:|ACHIEVEMENT:)([^:\n]{1,40}): ([^\n]+)/gm)].map(m => ({ who: m[1], text: m[2] }));
    const rolls = [...tail.matchAll(/^ROLL: ([^\n]+)/gm)].map(m => m[1]);
    const said = ((actions[0] && actions[0].text) || '').toLowerCase();
    const dive = mode === 'DIVE';
    let watches = st.watches != null ? st.watches : 6;
    const sceneName = placeFrom((beat && beat.text) + ' ' + (beats[0] && beats[0].text), (beat.title || 'the scene').replace(/^Part \d+:\s*/, '').replace(/^Starter Adventure:\s*/, '').slice(0, 42));
    const solo = chars.length <= 1 || hero && chars.length <= 2;

    function remember() { states[key] = st; saveStates(states); }

    if (opening || (!st.combat && st.phase !== 'check' && !actions.length && st.beat === 0 && !rolls.length)) {
      const narration = forPlayers(beats[0] ? beats[0].text : beat.text, 28) + ' ' + forPlayers((beats.find(b => /Background|Part 1|Arrival/.test(b.title)) || beats[1] || beat).text, 90);
      st.beat = Math.max(st.beat, 1);
      st.phase = '';
      remember();
      return finishTable({
        narration: narration || 'You arrive as the light fails, and someone in charge is already looking for help.',
        scene: sceneName,
        summary: words(narration, 40),
        options: choicesFrom((beats[1] || beat).text),
        chars, hero, dive, watches
      });
    }

    const mons = await bestiary(world, mode);
    const level = chars.length ? chars[0].level : 1;

    if (st.combat && rolls.length) {
      const foe = st.combat;
      const lines = [];
      let anyHit = false;
      for (const r of rolls) {
        const rm = r.match(/^([^:]+): ([^:]+): (\d+)/);
        if (!rm) continue;
        const who = rm[1].trim();
        const what = rm[2];
        const total = +rm[3];
        const c = chars.find(x => x.name === who);
        if (/attack/i.test(what)) {
          if (total >= foe.ac) {
            anyHit = true;
            const bonus = c ? mod(Math.max(c.stats.str, c.stats.dex)) : 2;
            const dmg = await dice(tools, '1d8' + sg(bonus), who + ' damage');
            foe.hp -= Math.max(1, dmg.total);
            lines.push(who + ' hits ' + foe.name + ' for ' + dmg.total + ' (rolled ' + total + ' vs AC ' + foe.ac + ').');
          } else lines.push(who + ' misses ' + foe.name + ' (' + total + ' vs AC ' + foe.ac + ').');
        }
      }
      const changes = [];
      if (foe.hp > 0) {
        const targets = chars.filter(c => c.hp > 0).slice(0, solo ? 1 : 2);
        for (const c of targets) {
          const atk = await dice(tools, '1d20' + sg(foe.atk), foe.name + ' attack');
          if (atk.total >= c.ac) {
            const dmg = await dice(tools, foe.dmg, foe.name + ' damage');
            const delta = -Math.max(1, dmg.total);
            c.hp += delta;
            changes.push({ who: c.name, hp: delta, addCondition: c.hp <= 0 ? 'unconscious' : '' });
            lines.push(foe.name + ' hits ' + c.name + ' for ' + Math.abs(delta) + '.');
          } else lines.push(foe.name + ' misses ' + c.name + '.');
        }
      }
      const dead = foe.hp <= 0;
      let loot = [];
      if (dead) {
        st.combat = null;
        st.beat = Math.min((beats.length || 1) - 1, st.beat + 1);
        const who = (chars.find(c => c.hp > 0) || chars[0] || {}).name;
        if (who) loot = [{ who, item: (6 + d(10)) + ' gp' }, { who, item: 'potion of healing' }];
      }
      st.phase = '';
      if (dive) watches = Math.max(0, watches - 1);
      st.watches = watches;
      remember();
      const nextBeat = beats[Math.min(st.beat, beats.length - 1)];
      return finishTable({
        narration: lines.join(' ') + (dead ? ' ' + foe.name + ' drops. ' + prose(nextBeat && nextBeat.text, 40) : ' ' + foe.name + ' is still up (' + Math.max(0, foe.hp) + ' hit points).'),
        scene: sceneName,
        summary: partyKey(names, '') && words((dead ? 'Defeated ' : 'Fighting ') + foe.name + ' during ' + (st.adv || sceneName), 30),
        options: dead ? choicesFrom(nextBeat && nextBeat.text) : ['Attack again', 'Fall back', 'Help the wounded'],
        changes, loot,
        endCombat: dead,
        combatants: dead ? null : undefined,
        chars, hero, dive, watches,
        requests: []
      });
    }

    if (/attack|fight|strike|charge|shoot|stab|smash|kill/.test(said) || (st.combat && /attack again/.test(said))) {
      const foe = st.combat || pickFoe(mons, level, solo || hero);
      st.combat = { name: foe.name, hp: foe.hp, max: foe.hp, ac: foe.ac, atk: foe.atk, dmg: foe.dmg };
      st.phase = 'attack';
      remember();
      const fighters = chars.filter(c => c.hp > 0);
      const requests = (fighters.length ? fighters : [{ name: names[0] || 'Hero' }]).slice(0, 6).map(c => ({
        who: c.name, roll: 'attack', dc: foe.ac, adv: null, reason: 'Against ' + foe.name + ' (AC ' + foe.ac + ').'
      }));
      return finishTable({
        narration: (foe.lore ? foe.lore + ' ' : '') + (hero ? 'You' : 'The party') + ' move on ' + foe.name + '. Roll to hit.',
        scene: sceneName,
        summary: 'Fighting ' + foe.name + ' at ' + sceneName + '.',
        options: ['Press the attack', 'Fall back', 'Protect an ally'],
        requests,
        combatants: [{ name: foe.name, init: foe.atk }],
        chars, hero, dive, watches
      });
    }

    if (st.phase === 'check' && rolls.length) {
      const ok = /success/.test(rolls.join(' '));
      st.phase = '';
      st.beat = Math.min((beats.length || 1) - 1, st.beat + (ok ? 1 : 0));
      if (dive) watches = Math.max(0, watches - 1);
      st.watches = watches;
      remember();
      const nb = beats[Math.min(st.beat, Math.max(0, beats.length - 1))];
      return finishTable({
        narration: ok
          ? 'That works. ' + forPlayers(nb ? nb.text : beat.text, 80)
          : 'That does not land cleanly. You come away with no solid fact, and whatever is in the dark has a little more time. Try another approach.',
        scene: (nb && nb.title || sceneName).replace(/^Part \d+:\s*/, '').slice(0, 48),
        summary: words((ok ? 'A step forward: ' : 'A setback: ') + (nb ? nb.title : sceneName), 30),
        options: choicesFrom(nb && nb.text),
        chars, hero, dive, watches
      });
    }

    if (/rest|sleep|camp|bind|heal/.test(said)) {
      const changes = chars.filter(c => c.hp < c.max).map(c => ({ who: c.name, hp: Math.max(1, Math.ceil((c.max - c.hp) / 2)), removeCondition: 'unconscious' }));
      st.phase = '';
      remember();
      return finishTable({
        narration: 'You take the quiet hour you can get. Wounds knit partway. The trouble you walked in with is still waiting when you stand up.',
        scene: sceneName, summary: 'Rested at ' + sceneName + '.',
        options: choicesFrom(beat.text), changes, chars, hero, dive, watches
      });
    }

    const dcMatch = (beat.text || '').match(/DC\s+(\d+)\s+([A-Za-z ]{3,24}?)(?:\s+check|\s+save|\))/i);
    const wantCheck = !rolls.length && (/search|look|investigate|ask|talk|sneak|persuade|climb|listen|check|open|follow/.test(said) || dcMatch);
    if (wantCheck) {
      const skill = dcMatch ? (dcMatch[2].trim() + (/save/i.test(beat.text.slice(dcMatch.index, dcMatch.index + 40)) ? ' save' : ' check')) : (/sneak|hide/.test(said) ? 'Stealth check' : /ask|talk|persuade/.test(said) ? 'Persuasion check' : /climb|force|break/.test(said) ? 'Athletics check' : 'Perception check');
      const dc = dcMatch ? +dcMatch[1] : 12;
      st.phase = 'check';
      st.check = { skill, dc };
      remember();
      const who = (actions[0] && chars.find(c => c.name === actions[0].who) && actions[0].who) || (chars[0] && chars[0].name) || 'Hero';
      return finishTable({
        narration: prose(beat.text, 50) + ' This calls for a ' + skill.toLowerCase() + ' (DC ' + dc + ').',
        scene: sceneName,
        summary: words(sceneName + ': a ' + skill + ' at DC ' + dc, 24),
        options: ['Try a different approach', 'Help with the check', 'Back away'],
        requests: [{ who, roll: skill, dc, adv: null, reason: 'DC ' + dc + '.' }],
        chars, hero, dive, watches
      });
    }

    st.beat = Math.min((beats.length || 1) - 1, st.beat + 1);
    if (dive) watches = Math.max(0, watches - 1);
    st.watches = watches;
    st.phase = '';
    remember();
    const nb = beats[Math.min(st.beat, Math.max(0, beats.length - 1))] || beat;
    const act = actions[0] ? actions[0].who + ' — ' + actions[0].text : 'You press on';
    let extra = '';
    let diveObj = null;
    if (dive && watches === 0) {
      extra = ' The timer hits zero. The floor groans and drops you toward the next one.';
      st.watches = 6;
      st.beat = 0;
      remember();
      const floor = +((prompt.match(/DIVE: floor (\d+)/) || [])[1] || 1) + 1;
      diveObj = { floor: Math.min(9, floor), watchesLeft: 6, watchesTotal: 6 };
    }
    return finishTable({
      narration: act + '. ' + forPlayers(nb.text, 90) + extra,
      scene: (nb.title || sceneName).replace(/^Part \d+:\s*/, '').slice(0, 48),
      summary: words(act + ' at ' + (nb.title || sceneName), 30),
      options: choicesFrom(nb.text),
      chars, hero, dive, watches: st.watches,
      diveObj
    });
  }
  function finishTable(o) {
    const names = (o.chars || []).map(c => c.name).join(', ');
    const summary = o.summary || words(o.narration, 30);
    const body = {
      narration: words(o.narration, 180),
      requests: o.requests || [],
      changes: (o.changes || []).filter(c => c && c.who && (c.hp || c.addCondition || c.removeCondition)),
      loot: o.loot || [],
      achievement: null,
      scene: o.scene || 'the wastes',
      summary: names ? words(names + '. ' + summary, 40) : words(summary, 40),
      options: (o.options || []).slice(0, 3)
    };
    if (o.combatants) body.combatants = o.combatants;
    if (o.endCombat) body.endCombat = true;
    if (o.dive && o.diveObj) body.dive = o.diveObj;
    else if (o.dive) body.dive = { floor: 1, watchesLeft: o.watches, watchesTotal: 6 };
    if ((o.chars || []).length && o.combatants) {
      const pos = {};
      o.chars.forEach((c, i) => { pos[c.name] = [2, Math.min(9, 1 + i * 2)]; });
      o.combatants.forEach((m, i) => { pos[m.name] = [12, Math.min(9, 2 + i * 2)]; });
      body.positions = pos;
    }
    return body;
  }

  async function respond(prompt, tools) {
    if (/Write the epilogue/.test(prompt)) return { text: epilogue(prompt) };
    let obj;
    if (/Design a balanced party/.test(prompt)) obj = designParty(prompt);
    else if (/You are playing the adventuring party/.test(prompt)) obj = godParty(prompt);
    else if (/You are playing player characters/.test(prompt)) obj = tableParty(prompt);
    else if (/faction game master/.test(prompt)) obj = await factionTurn(prompt, tools);
    else if (/serve as a sub-god/.test(prompt)) obj = subgod(prompt);
    else if (/shared world/.test(prompt) && /GOD MODE RULES|Dungeon Master for/.test(prompt)) obj = await godDM(prompt, tools);
    else if (/You are the Dungeon Master/.test(prompt)) obj = await tableDM(prompt, tools);
    else obj = { narration: 'The wind moves. Say what you do next.', options: ['Look around', 'Call out', 'Ready a weapon'], scene: 'the wastes', summary: 'The moment waits.' };
    if (obj && obj.favor === null) delete obj.favor;
    return { text: JSON.stringify(obj) };
  }

  window.gocTableDM = async function (messages, opts) {
    const users = (messages || []).filter(m => m && m.role === 'user').map(m => String(m.content || ''));
    const prompt = users.join('\n\n');
    const tools = opts && opts.tools;
    try { return await respond(prompt, tools); }
    catch (e) {
      return { text: JSON.stringify({ narration: 'The moment snags (' + (e && e.message ? e.message : 'error') + '). Say it again and the Table DM will pick it up.', options: ['Try again', 'Look around', 'Rest'], scene: 'the wastes', summary: 'A stumble, not an ending.' }) };
    }
  };
  /* Who runs the table. Saved in localStorage 'goc-ai' (p = 'none' for no AI).
     Claude artifact: Claude unless the player picked No AI.
     Standalone app: the player's own AI only when they picked a provider and saved a key (or a local AI). */
  window.gocPreferAI = function () {
    let c = {};
    try { c = JSON.parse(localStorage.getItem('goc-ai') || '{}') || {}; } catch (e) {}
    if (c.p === 'none') return false;
    if (!window.gocStandalone) return true;
    if (!c.p) return false;
    return c.p === 'local' || !!(c.key && String(c.key).length > 8);
  };
  ['TG', 'PG'].forEach(k => { loadBook(k).catch(() => {}); });
})();
