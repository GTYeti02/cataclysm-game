/* Claude Duet, 2026-12-16. Creation choices for the hero builder.
   Jonathan: "Splicekin doesn't have an option anywhere to pick what animal for animal template".
   Every race, subrace, variant, class and background line that says "choose" or "of your choice" at 1st level gets a
   picker here, and the pick is saved on the character as c.rc = { id: value | [values] }.
   Text comes from books/src/t_00c_races.md, p_00c_races.md, t_02c2_player.md, p_02c2_cultivator.md, p_02e_cultivation.md
   and the 2014 fifth edition rules for the standard races and classes. Change the books first, then this table.
   Companions and older heroes with no picks get random ones (auto), so every Splicekin has a template.
   Not here yet: spell and cantrip lists for full casters, the (a)/(b) starting equipment picks of every class, and
   level-up picks (Spawnling Evolution at 5th, 11th and 17th; a Cultivator's sect and Dao). */
(function () {
  'use strict';
  const LANG_STD = ['Dwarvish', 'Elvish', 'Giant', 'Gnomish', 'Goblin', 'Halfling', 'Orc', 'Abyssal', 'Celestial', 'Draconic', 'Deep Speech', 'Infernal', 'Primordial', 'Sylvan', 'Undercommon'];
  const LANG = { T: ['Binary', 'Scav', 'Ignan', 'Aquan', ...LANG_STD], P: ['Aquan', 'Ignan', ...LANG_STD] };
  const MARTIAL = ['Battleaxe', 'Flail', 'Glaive', 'Greataxe', 'Greatsword', 'Halberd', 'Lance', 'Longsword', 'Maul', 'Morningstar', 'Pike', 'Rapier', 'Scimitar', 'Shortsword', 'Trident', 'War pick', 'Warhammer', 'Whip', 'Hand crossbow', 'Heavy crossbow', 'Longbow'];
  const TOOLS = ["Alchemist's supplies", "Brewer's supplies", "Carpenter's tools", "Cook's utensils", 'Disguise kit', 'Forgery kit', "Herbalism kit", "Mason's tools", "Navigator's tools", "Poisoner's kit", "Smith's tools", "Thieves' tools", "Tinker's tools", 'Vehicles (land)', 'Gaming set', 'Musical instrument'];
  const SORC_CANTRIPS = ['Acid Splash', 'Chill Touch', 'Dancing Lights', 'Fire Bolt', 'Light', 'Mage Hand', 'Mending', 'Message', 'Minor Illusion', 'Poison Spray', 'Prestidigitation', 'Ray of Frost', 'Shocking Grasp', 'True Strike'];
  const WIZ_CANTRIPS = SORC_CANTRIPS;
  const GAMING = ['Dice set', 'Playing card set', 'Dragonchess set', 'Three-Dragon Ante set'];
  const TEMPLATES = [
    ['Feline', 'You have a climbing speed of 30 feet and take no damage from falls of 30 feet or less.'],
    ['Canine', 'You have advantage on Wisdom (Perception) checks that rely on smell, and on attack rolls against a creature if an ally is within 5 feet of it.'],
    ['Reptile', "Your AC is 13 + your Dexterity modifier while you aren't wearing armor, and you can hold your breath for 15 minutes."],
    ['Avian', 'You can glide: when you fall, you descend at 60 feet per round and can move 2 feet horizontally for every 1 foot you fall.']
  ];
  const STYLES = [
    ['Archery', '+2 to attack rolls with ranged weapons.'],
    ['Defense', '+1 to AC while you wear armor.'],
    ['Dueling', '+2 to damage with a one-handed melee weapon and no other weapon.'],
    ['Great Weapon Fighting', 'Reroll a 1 or 2 on a damage die for a two-handed melee weapon.'],
    ['Protection', 'With a shield, use your reaction to give an attacker disadvantage against an ally within 5 feet.'],
    ['Two-Weapon Fighting', 'Add your ability modifier to the damage of your off-hand attack.']
  ];
  const ELEMENTS = [['fire', ''], ['lightning', ''], ['cold', ''], ['acid', ''], ['poison', '']].map(([v]) => [v[0].toUpperCase() + v.slice(1), 'You have resistance to ' + v + ' damage.']);
  const ENEMIES = ['Aberrations', 'Beasts', 'Celestials', 'Constructs', 'Dragons', 'Elementals', 'Fey', 'Fiends', 'Giants', 'Monstrosities', 'Oozes', 'Plants', 'Undead', 'Humanoids (two kinds)'];
  const TERRAIN = ['Arctic', 'Coast', 'Desert', 'Forest', 'Grassland', 'Mountain', 'Swamp', 'Underdark'];
  const MORTAL = [
    ['Iron Skin Art', "Reaction, when you're hit: reduce the damage by 1d10 + your realm number."],
    ['Floating Step', 'Bonus action: Dash or Disengage, and jump twice as far this turn.'],
    ['Breaking Palm', 'An unarmed hit deals an extra 1d8 force damage and can push the foe 10 feet.'],
    ['Eagle Eye', 'Bonus action: see clearly up to 1 mile and gain advantage on sight-based Perception for 1 minute.'],
    ['Turtle Breath', 'Hold your breath for 1 hour, with advantage on saves against inhaled poisons.'],
    ['Thousand Leaves', 'Action: throw up to three small objects, 1d8 piercing each on a hit.'],
    ['Heart-Calming Mantra', 'Action: you or a creature you touch stops being frightened or charmed.']
  ];
  /* Races whose book says they speak "one other language of your choice" (t_00c_races.md, p_00c_races.md). */
  const LANG_RACES = ['Rustborn', 'Glowkin', 'Synth', 'Vatborn', 'Splicekin', 'Mycelid', 'Hollowborn', 'Beastblood'];
  const o = (list, desc) => list.map(x => Array.isArray(x) ? { v: x[0], t: x[1] || '' } : { v: x, t: desc || '' });
  const lang = (w, race) => ({ id: 'lang', grp: 'race', label: 'Extra language', help: race + 's speak one other language of your choice.', opts: o(LANG[w] || LANG.T) });

  /* Race variants: "Each race has two variants. A variant replaces one trait of the base race." */
  const VARS = {
    T: {
      Rustborn: [['Heavy Frame', 'Scrap Plating', 'You count as one size larger for carrying, and have advantage on Strength saves against being pushed or knocked prone.'], ['Collective Model', 'Tinkerer', "You have one Collective implant (it doesn't count against your capacity), but Collective agents can always find you."]],
      Glowkin: [['Bright Burner', 'Draw Out the Poison', 'Once per long rest, flare with light: creatures of your choice within 10 feet make a Constitution save or are blinded until the end of their next turn.'], ['Deep Glow', 'Inner Light', "You can see radiation and always know an area's exposure level. Darkvision 30 feet."]],
      Ashborn: [['Cinderblood', 'Forge-Born', 'You know the produce flame cantrip (Charisma).'], ['Smokeskin', 'Flare Up', 'Once per long rest, as a bonus action, wreathe yourself in smoke: heavily obscured until the end of your next turn.']],
      Scavkin: [['Packrunner', 'Scrounge', 'Walking speed 35 feet, and Dash as a bonus action (proficiency bonus times per long rest).'], ['Burrower', 'Keen Nose', 'A burrowing speed of 10 feet through loose earth and rubble.']],
      Synth: [['Combat Chassis', 'Original Programming', 'Proficient with medium armor and one martial weapon, and +1 AC while you wear armor.'], ['Companion Model', 'Firewall', 'Proficiency in Insight and Persuasion, and you always know if a creature you can see is lying about its feelings.']],
      Vatborn: [['Unfinished', 'Barcode', "No barcode, and advantage on saves against being frightened, but your hit point maximum doesn't gain the Engineered Body bonus."], ['Alpha Template', 'Accelerated Learning', "Once per long rest, command a vatborn with your template who isn't hostile to obey one simple instruction."]],
      Swarmkin: [['Combat Swarm', 'Shapeshift Face', 'As a bonus action, form your arms into blades (1d8 slashing, finesse).'], ['Healing Swarm', 'Swarm Body', 'Once per long rest, touch a creature to restore 1d8 hit points per two levels (minimum 1d8).']],
      Splicekin: [['Apex Splice', 'Lab Escapee', 'When you drop a creature to 0 hit points with your natural weapons, move up to half your speed without provoking opportunity attacks.'], ['Chimera', 'Natural Weapons', 'Choose a second Animal Template.']]
    },
    P: {
      Surgeborn: [['Ley Walker', 'Crystal Skin', 'Once per long rest on a ley line, cast misty step without a slot, and your speed increases by 5 feet there.'], ['Unstable', 'Leaking Magic', 'Roll twice on the Reality Warp table and choose. You also know one sorcerer cantrip.']],
      Mycelid: [['Bloom-Caller', 'Spore Speech', 'Once per long rest, release a 10-foot spore cloud for 1 minute; others in it have disadvantage on Perception.'], ['Rooted', 'Rebirth Spores', "While you stand on soil, you can't be knocked prone or moved against your will."]],
      Hollowborn: [['Gravecaller', 'Ghost Step', 'You know spare the dying, and once per long rest cast speak with dead without a slot (Wisdom).'], ['Deathless', "Death's Familiar", "You don't need to eat, drink or breathe, and have advantage on saves against disease."]],
      Tidecursed: [['Ichorblood', 'Deep Diver', 'Resistance to poison damage, and once per long rest spit a 15-foot line of slick ichor (difficult terrain for 1 minute).'], ['Reefbreaker', 'Slick Skin', 'Swimming speed 40 feet, and your unarmed strikes deal 1d6 slashing.']],
      Spawnling: [['Slime Spawn', 'Nimble Escape', 'You squeeze through spaces 1 inch wide and have resistance to acid damage.'], ['Pack Spawn', "Devourer's Gut", 'Advantage on attack rolls against a creature if an ally is within 5 feet of it.']],
      Rootborn: [['Thorned', 'Speech of Green Things', 'A creature that grapples you or hits you unarmed takes 1d4 piercing damage.'], ['Blossoming', 'Deep Roots', 'Once per long rest, release healing pollen: creatures of your choice within 10 feet regain 1d8 per two levels.']],
      Beastblood: [['Ancestral Form', 'Spirit Beast Kin', "Once per long rest, take your ancestor's animal form for 1 hour (a beast of CR 1 or lower that matches your bloodline)."], ['Thin Blood', 'Awaken the Blood', 'You look almost human: proficiency in two skills of your choice, and you can pass as human.']],
      Wyrmblood: [['Elder Blood', 'Waking Dragon', 'Your breath weapon is a 30-foot cone or a 60-foot line, your choice each time.'], ['Scaled', "Dragon's Pride", "While you aren't wearing armor, your AC equals 13 + your Dexterity modifier."]]
    }
  };
  const SUBRACE = {
    Elf: [['High elf', '+1 Intelligence. You know one wizard cantrip.', 'int'], ['Wood elf', '+1 Wisdom. Speed 35 feet, and you can hide in light natural cover.', 'wis']],
    Dwarf: [['Hill dwarf', '+1 Wisdom. Your hit point maximum increases by 1 at every level.', 'wis'], ['Mountain dwarf', '+1 Strength (the book gives +2). Proficiency with light and medium armor.', 'str']],
    Halfling: [['Lightfoot', '+1 Charisma. You can hide behind a creature larger than you.', 'cha'], ['Stout', '+1 Constitution. Advantage on saves against poison, and resistance to poison damage.', 'con']]
  };
  const BLOODLINE = [['Tiger', 'Strength +2, Constitution +1.', 'str', 'con'], ['Fox', 'Charisma +2, Dexterity +1.', 'cha', 'dex'], ['Crane', 'Wisdom +2, Dexterity +1.', 'wis', 'dex'], ['Wolf', 'Dexterity +2, Wisdom +1.', 'dex', 'wis']];

  /* All the picks this hero has, in order. skills: every skill name; has: skills the hero already has (for Expertise). */
  function defs(w, race, cls, rc, opt) {
    rc = rc || {}; opt = opt || {};
    const skills = opt.skills || [], out = [];
    const variant = rc.variant && rc.variant !== 'None' ? rc.variant : '';
    // race
    if (race === 'Splicekin') {
      out.push({ id: 'tpl', grp: 'race', label: 'Animal Template', help: 'Choose one template.', opts: o(TEMPLATES) });
      if (variant === 'Chimera') out.push({ id: 'tpl2', grp: 'race', label: 'Second Animal Template (Chimera)', help: 'Chimera replaces Natural Weapons with a second template.', opts: o(TEMPLATES.filter(t => t[0] !== rc.tpl)) });
      else out.push({ id: 'nat', grp: 'race', label: 'Natural Weapons', help: 'Your claws, fangs or talons deal 1d6 plus your Strength modifier. Choose the damage type.', opts: o([['Slashing', 'Claws or talons.'], ['Piercing', 'Fangs or talons.']]) });
    }
    if (race === 'Synth' && variant !== 'Combat Chassis') {
      out.push({ id: 'prog', grp: 'race', label: 'Original Programming: skill', help: 'Choose one skill. This was your original job.', opts: o(skills) });
      out.push({ id: 'progt', grp: 'race', label: 'Original Programming: tool', help: 'Choose one tool you are proficient with.', opts: o(TOOLS) });
    }
    if (race === 'Vatborn') out.push({ id: 'vweap', grp: 'race', label: 'Engineered Body: martial weapon', help: 'You are proficient with one martial weapon of your choice.', opts: o(MARTIAL) });
    if (race === 'Swarmkin') out.push({ id: 'size', grp: 'race', label: 'Size', help: 'Medium or Small, your choice.', opts: o([['Medium', ''], ['Small', 'Heavy weapons give you disadvantage.']]) });
    if (race === 'Surgeborn' && variant !== 'Unstable') out.push({ id: 'cantrip', grp: 'race', label: 'Leaking Magic: cantrip', help: 'You know one cantrip of your choice from the sorcerer list.', opts: o(SORC_CANTRIPS) });
    if (race === 'Beastblood') out.push({ id: 'blood', grp: 'race', label: 'Bloodline', help: 'Choose your bloodline. It sets your ability bonuses.', opts: o(BLOODLINE.map(b => [b[0], b[1]])) });
    if (race === 'Wyrmblood') out.push({ id: 'elem', grp: 'race', label: 'Draconic Element', help: 'Choose an element. You have resistance to that damage type.', opts: o(ELEMENTS) });
    if (SUBRACE[race]) {
      out.push({ id: 'subrace', grp: 'race', label: 'Subrace', help: 'Your subrace sets your +1 ability bonus.', opts: o(SUBRACE[race].map(s => [s[0], s[1]])) });
      if (rc.subrace === 'High elf') out.push({ id: 'wcantrip', grp: 'race', label: 'High elf cantrip', help: 'You know one cantrip of your choice from the wizard list (Intelligence).', opts: o(WIZ_CANTRIPS) });
    }
    if (race === 'Human' || LANG_RACES.includes(race) || /one other language of your choice/.test(opt.langText || '')) out.push(lang(w, race));
    const V = (VARS[w] || {})[race];
    if (V) {
      out.push({ id: 'variant', grp: 'race', label: 'Race variant (optional)', help: 'A variant replaces one trait of your race.', opts: [{ v: 'None', t: 'Keep every trait as written.' }, ...V.map(x => ({ v: x[0], t: 'Replaces ' + x[1] + '. ' + x[2] }))] });
      if (variant === 'Combat Chassis') out.push({ id: 'cweap', grp: 'race', label: 'Combat Chassis: martial weapon', help: 'You are proficient with one martial weapon.', opts: o(MARTIAL) });
      if (variant === 'Thin Blood') out.push({ id: 'thin', grp: 'race', n: 2, label: 'Thin Blood: two skills', help: 'You gain proficiency in two skills of your choice.', opts: o(skills) });
      if (variant === 'Unstable') out.push({ id: 'cantrip', grp: 'race', label: 'Unstable: sorcerer cantrip', help: 'You know one sorcerer cantrip.', opts: o(SORC_CANTRIPS) });
    }
    // class
    if (cls === 'Fighter') out.push({ id: 'style', grp: 'class', label: 'Fighting Style', help: 'Fighters adopt a style of fighting at 1st level.', opts: o(STYLES) });
    if (cls === 'Player') out.push({ id: 'style', grp: 'class', label: "Hunter's Style", help: 'You adopt a combat style.', opts: o(STYLES.filter(s => ['Archery', 'Defense', 'Dueling', 'Two-Weapon Fighting'].includes(s[0]))) });
    if (cls === 'Ranger') {
      out.push({ id: 'foe', grp: 'class', label: 'Favored Enemy', help: 'Advantage on Survival checks to track them and on Intelligence checks to recall facts about them.', opts: o(ENEMIES) });
      out.push({ id: 'terrain', grp: 'class', label: 'Natural Explorer', help: 'Your favored terrain: travel and foraging there are easier for your group.', opts: o(TERRAIN) });
    }
    if (cls === 'Cultivator') out.push({ id: 'manual', grp: 'class', label: 'Technique manual', help: 'You start with a Mortal-grade technique manual of your choice.', opts: o(MORTAL) });
    if (cls === 'Rogue') out.push({ id: 'exp', grp: 'skills', n: 2, label: 'Expertise', help: 'Choose two of your skills (or thieves\u2019 tools). Your proficiency bonus is doubled for them.', opts: o([...(opt.has || []), "Thieves' tools"]) });
    // background
    if (opt.bg === 'Pit Fighter') out.push({ id: 'game', grp: 'bg', label: 'Pit Fighter: gaming set', help: 'One type of gaming set.', opts: o(GAMING) });
    // keep only picks that still exist in the list
    return out;
  }
  const val = (rc, d) => rc && rc[d.id];
  const ok1 = (rc, d) => { const v = val(rc, d); if (d.id === 'variant' && !v) return true; /* optional: no pick means None */ return d.n ? Array.isArray(v) && v.length === d.n && v.every(x => d.opts.some(y => y.v === x)) : !!v && d.opts.some(y => y.v === v); };
  function missing(list, rc, grp) { return list.filter(d => (!grp || d.grp === grp) && !ok1(rc, d)); }
  function toggle(list, rc, id, v) {
    const d = list.find(x => x.id === id); if (!d) return rc;
    if (d.n) { const cur = Array.isArray(rc[id]) ? rc[id].slice() : []; const i = cur.indexOf(v); if (i >= 0) cur.splice(i, 1); else { cur.push(v); while (cur.length > d.n) cur.shift(); } rc[id] = cur; }
    else rc[id] = v;
    return rc;
  }
  function html(list, rc, grp, esc) {
    const L = list.filter(d => d.grp === grp); if (!L.length) return '';
    return '<div class="card hbch" style="margin-top:8px"><b>Your choices</b>' + L.map(d => {
      const v = val(rc, d) || (d.id === 'variant' ? 'None' : ''), sel = x => d.n ? (Array.isArray(v) && v.includes(x)) : v === x;
      const picked = d.n ? (Array.isArray(v) ? v : []) : (v ? [v] : []), info = picked.map(p => (d.opts.find(x => x.v === p) || {}).t).filter(Boolean);
      return '<div style="margin-top:10px"><div><b>' + esc(d.label) + '</b>' + (ok1(rc, d) ? ' \u2713' : '') + ' <span class="muted" style="font-size:13px">' + esc(d.help) + (d.n ? ' (' + (picked.length) + '/' + d.n + ')' : '') + '</span></div>' +
        '<div class="row" style="gap:6px;flex-wrap:wrap;margin-top:4px">' + d.opts.map(x => '<button class="chip ' + (sel(x.v) ? 'on' : '') + '" data-hbch="' + esc(d.id) + '" data-v="' + esc(x.v) + '" aria-pressed="' + sel(x.v) + '">' + esc(x.v) + '</button>').join('') + '</div>' +
        (info.length ? '<div class="muted" style="font-size:13px;margin-top:4px">' + info.map(esc).join('<br>') + '</div>' : '') + '</div>';
    }).join('') + '</div>';
  }
  const pickR = a => a[Math.floor(Math.random() * a.length)];
  /* Fill any missing pick at random (companions, quick heroes, older saves). */
  function auto(list, rc) {
    rc = rc || {};
    for (const d of list) {
      if (ok1(rc, d)) continue;
      if (d.id === 'variant') { rc.variant = 'None'; continue; }
      if (d.n) { const pool = d.opts.map(x => x.v).sort(() => Math.random() - .5); rc[d.id] = pool.slice(0, d.n); }
      else rc[d.id] = pickR(d.opts).v;
    }
    return rc;
  }
  /* Ability bonus a pick sets (Beastblood bloodline, standard subraces): {p2, p1} or null. */
  function asi(race, rc) {
    rc = rc || {};
    if (race === 'Beastblood' && rc.blood) { const b = BLOODLINE.find(x => x[0] === rc.blood); if (b) return { p2: b[2], p1: b[3] }; }
    if (SUBRACE[race] && rc.subrace) { const s = SUBRACE[race].find(x => x[0] === rc.subrace); if (s) return { p1: s[2] }; }
    return null;
  }
  const has = (rc, k, v) => !!rc && (rc[k] === v || (Array.isArray(rc[k]) && rc[k].includes(v)));
  const tpls = rc => rc ? [rc.tpl, rc.tpl2].filter(Boolean) : [];
  /* Skills the picks grant. */
  function skillsOf(c) {
    const rc = c.rc || {}, s = [];
    if (rc.prog) s.push(rc.prog);
    if (Array.isArray(rc.thin)) s.push(...rc.thin);
    if (rc.variant === 'Companion Model') s.push('Insight', 'Persuasion');
    return s;
  }
  /* Damage types the hero resists because of a pick. */
  function resist(c) {
    const rc = c.rc || {}, r = [];
    if (rc.elem) r.push(String(rc.elem).toLowerCase());
    if (rc.subrace === 'Stout' || rc.variant === 'Ichorblood') r.push('poison');
    if (rc.variant === 'Slime Spawn') r.push('acid');
    return r;
  }
  /* A natural AC from a pick (Reptile template, Scaled variant): {base, name} or null. */
  function natAC(c) {
    const rc = (c && c.rc) || {};
    if (tpls(rc).includes('Reptile')) return { base: 13, name: 'Reptile template' };
    if (rc.variant === 'Scaled') return { base: 13, name: 'Scaled' };
    return null;
  }
  /* Advantage on attacks when an ally is close (Canine template, Pack Spawn). */
  const packTactics = c => tpls((c && c.rc) || {}).includes('Canine') || ((c && c.rc) || {}).variant === 'Pack Spawn';
  /* Speed line for the sheet. base like "30 feet". */
  function speed(c, base) {
    const rc = (c && c.rc) || {}, T = tpls(rc), extra = [];
    let b = String(base || '30 feet');
    if (rc.subrace === 'Wood elf') b = b.replace(/^\d+/, '35');
    if (rc.variant === 'Packrunner') b = b.replace(/^\d+/, '35');
    if (T.includes('Feline')) extra.push('climb 30 feet');
    if (T.includes('Avian')) extra.push('glide');
    if (rc.variant === 'Burrower') extra.push('burrow 10 feet');
    if (rc.variant === 'Reefbreaker') extra.push('swim 40 feet');
    return b + (extra.length ? ', ' + extra.join(', ') : '');
  }
  /* The natural weapon item, for the pack (Splicekin without Chimera). */
  function natWeapon(c) {
    const rc = (c && c.rc) || {};
    if (c.race !== 'Splicekin' || rc.variant === 'Chimera' || !rc.nat) return '';
    return 'Natural weapons (1d6 ' + rc.nat.toLowerCase() + ', ' + (rc.nat === 'Piercing' ? 'fangs' : 'claws') + ')';
  }
  /* Lines for the sheet's Features & traits: [name, text]. */
  function lines(c) {
    const rc = (c && c.rc) || {}, w = c.world || 'T', L = [];
    const T = t => (TEMPLATES.find(x => x[0] === t) || [])[1] || '';
    if (rc.tpl) L.push(['Animal Template: ' + rc.tpl, T(rc.tpl)]);
    if (rc.tpl2) L.push(['Chimera: ' + rc.tpl2, T(rc.tpl2)]);
    if (rc.nat && rc.variant !== 'Chimera' && c.race === 'Splicekin') L.push(['Natural Weapons: ' + rc.nat, '1d6 ' + rc.nat.toLowerCase() + ' damage plus your Strength modifier. They are in your pack as Natural weapons.']);
    if (rc.prog) L.push(['Original Programming', rc.prog + (rc.progt ? ' and ' + rc.progt : '') + '. You are proficient with both.']);
    if (rc.vweap) L.push(['Engineered Body', 'Proficient with the ' + rc.vweap.toLowerCase() + ' and light armor.']);
    if (rc.size) L.push(['Size', rc.size + '.']);
    if (rc.cantrip) L.push(['Cantrip', rc.cantrip + ' (sorcerer list).']);
    if (rc.blood) L.push(['Bloodline: ' + rc.blood, (BLOODLINE.find(b => b[0] === rc.blood) || [])[1] || '']);
    if (rc.elem) L.push(['Draconic Element: ' + rc.elem, 'Resistance to ' + rc.elem.toLowerCase() + ' damage.']);
    if (rc.subrace) { const s = (SUBRACE[c.race] || []).find(x => x[0] === rc.subrace); L.push([rc.subrace, s ? s[1] : '']); }
    if (rc.wcantrip) L.push(['High elf cantrip', rc.wcantrip + ' (wizard list, Intelligence).']);
    if (rc.lang) L.push(['Extra language', rc.lang + '.']);
    if (rc.variant && rc.variant !== 'None') { const V = ((VARS[w] || {})[c.race] || []).find(x => x[0] === rc.variant); if (V) L.push(['Variant: ' + V[0], 'Replaces ' + V[1] + '. ' + V[2]]); }
    if (rc.cweap) L.push(['Combat Chassis weapon', rc.cweap + '.']);
    if (Array.isArray(rc.thin)) L.push(['Thin Blood skills', rc.thin.join(' and ') + '.']);
    if (rc.style) L.push([(c.cls === 'Player' ? "Hunter's Style: " : 'Fighting Style: ') + rc.style, (STYLES.find(s => s[0] === rc.style) || [])[1] || '']);
    if (rc.foe) L.push(['Favored Enemy: ' + rc.foe, 'Advantage on Survival checks to track them and Intelligence checks to recall facts about them.']);
    if (rc.terrain) L.push(['Natural Explorer: ' + rc.terrain, 'Travel and foraging in this terrain are easier for your group.']);
    if (rc.manual) L.push(['Technique: ' + rc.manual, (MORTAL.find(m => m[0] === rc.manual) || [])[1] || '']);
    if (Array.isArray(rc.exp)) L.push(['Expertise', rc.exp.join(' and ') + ': proficiency bonus doubled.']);
    if (rc.game) L.push(['Gaming set', rc.game + '.']);
    return L;
  }
  /* A short sentence for the DM's notes. */
  function note(c) { const L = lines(c); return L.length ? 'Choices: ' + L.map(x => x[0] + (/:/.test(x[0]) ? '' : ' (' + x[1].replace(/\.$/, '') + ')')).join('; ') + '.' : ''; }
  /* Put the picks into play on a new or loaded character: skills, pack items, notes. Safe to call twice. */
  function apply(c, w) {
    if (!c) return c;
    c.rc = c.rc || {};
    const add = skillsOf(c); if (add.length) c.skills = [...new Set([...(c.skills || []), ...add])];
    if (Array.isArray(c.rc.exp)) c.exp = c.rc.exp.slice();
    const r = resist(c); if (r.length) c.resist = [...new Set([...(c.resist || []), ...r])];
    const inv = String(c.inv || ''), items = [];
    const nw = natWeapon(c); if (nw && !/natural weapons/i.test(inv)) items.push(nw);
    if (c.rc.manual && !/technique manual/i.test(inv)) items.push('Technique manual: ' + c.rc.manual + ' (Mortal-grade)');
    if (c.rc.game && !/dice set|card set|dragonchess|dragon ante/i.test(inv)) items.push(c.rc.game);
    if (items.length) c.inv = [inv, ...items].filter(Boolean).join('; ');
    const n = note(c); if (n && !/Choices: /.test(c.notes || '')) c.notes = (c.notes ? c.notes + ' | ' : '') + n;
    return c;
  }
  window.gocChoices = { defs, missing, toggle, html, auto, asi, apply, lines, speed, natAC, resist, packTactics, natWeapon, skillsOf, ok: (list, rc, grp) => !missing(list, rc, grp).length, TEMPLATES };
})();
