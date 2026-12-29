/* Skill fusion (Claude Duet, 2026-12-20). Jonathan: "What do you think about the same way crafting is done we do it for skills?
   Like you can combine two skills if they have synergy to make a more unique skill/feature?", then "Build it", then
   "Means we will also need more skills than traditional dnd so we can fuse more", and "The wizard school of fusion I want to
   essentially be the same thing but with magic".

   What lives here (window.gocFusion):
   - TECH: the techniques, our own skills on top of the 5e class features, for both ages. Each has synergy tags.
   - Learning by play: a hero starts with two (one from their class), learns one more each level, can train one in each town,
     and using a technique can teach a related one (an insight).
   - Loadout slots: 1 at 1st level, 2 at 3rd, 3 at 7th, 4 at 11th, 5 at 15th, 6 at 19th. A fused technique takes two slots.
   - Fusion: two techniques that share a tag (or a known pairing) fuse into a new one. Both must be mastered (used 3 times).
     The same pair always makes the same technique. A fusion of a fusion (tier 3 and up) needs a shrine or a Fusion catalyst
     (Machine Age) / Harmony pill (Primal Age), both craftable (books/src/c_03b_more_recipes.md).
   - School of Fusion wizards weave two known spells that share a tag into a fused spell, by the same rules.
   - In no-AI fights (app/tabledm.js calls gocFusion.turn at the start of each hero's turn) a slotted technique is used once a
     fight, one a turn. The AI DM sees them on the character sheet line (sheetLine).
   - Codex: discovered fusions are kept in the player profile (P.fu) and in this browser; profile.js shows them in a Fusions tab.
   Per hero, c.fu = { k: [known ids], u: {id: uses}, eq: [slotted ids], fz: {id: fused technique}, fs: {id: fused spell},
   lv: last level seen, tr: [places trained], ins: insights }. Ids of fused things start with 'x:'. */
(function () {
  'use strict';
  const W = window;
  const H = () => W.gocHost || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const seeded = str => { let h = 2166136261 >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; };
  const rng = seed => { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
  const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const MASTER = 3;

  /* ---------- the techniques ----------
     name | world (T Machine, P Primal, B both) | tags | effect | who learns it from their class (* = anyone, by training or insight)
     effect: hit:dice:type (one foe, attack roll), aoe:dice:type (every foe, save for half), drain:dice:type (hit, heal half),
     heal:dice (the most hurt ally), ward:dice (heal yourself; a guard). A +rider adds a side effect: slow, stun, blind, push, mark,
     fear, adv (your next attack has advantage). Dice grow by one die every 5 levels. */
  const RAW = `
Scrap Swing|T|metal strike|hit:1d8:bludgeoning+push|Fighter,Barbarian,Pit Fighter
Rebar Lunge|T|metal blade swift|hit:1d8:piercing|Fighter,Ranger
Overclock|T|tech swift|ward:1d6+adv|Artificer,Fighter,Player
Spark Jab|T|storm tech strike|hit:1d6:lightning+stun|Artificer,Monk
Static Field|T|storm tech|aoe:1d4:lightning+slow|Artificer,Sorcerer,Wizard
Rad Burst|T|venom fire|aoe:1d6:poison|Sorcerer,Warlock,Glowkin
Glow Mend|T|light heal tech|heal:1d8|Cleric,Artificer
Patch Job|T|tech heal|heal:1d6|Artificer,Player,*
Smoke Screen|T|stealth trick|ward:1d4+blind|Rogue,Ranger,*
Gutter Shiv|T|blade stealth|hit:1d8:piercing+adv|Rogue
Wire Snare|T|trick metal|hit:1d4:slashing+slow|Ranger,Rogue
Drone Ping|T|tech mind ranged|hit:1d6:force+mark|Artificer,Ranger
Feedback Howl|T|sound storm|aoe:1d6:thunder+fear|Bard,Sorcerer
Brain Rot Riff|T|sound mind trick|hit:1d6:psychic+stun|Bard
Breakdown Beat|T|sound strike|hit:1d8:thunder+push|Bard,Monk
Chem Splash|T|acid trick|hit:1d8:acid|Artificer,Alchemist,*
Molotov Toss|T|fire ranged|aoe:1d6:fire|Fighter,Rogue,*
Junk Shield|T|metal guard|ward:1d8|Fighter,Paladin,Artificer
Rust Bite|T|acid metal rot|hit:1d6:acid+slow|Rustborn,Druid
Hollow Whisper|T|shadow mind|hit:1d6:psychic+fear|Warlock,Hollowborn
Grid Lock|T|tech storm guard|ward:1d6+stun|Paladin,Artificer
Neon Brand|T|light fire|hit:1d8:radiant+mark|Paladin,Cleric
Synth Reflex|T|tech swift guard|ward:1d6+adv|Synth,Monk,Rogue
Vat Regrowth|T|blood heal wild|ward:1d8|Vatborn,Druid,Barbarian
Splice Claw|T|beast blade|hit:1d8:slashing|Splicekin,Barbarian,Druid
Spore Cloud|T|rot venom|aoe:1d4:poison+blind|Mycelid,Druid
Fungal Knit|T|rot heal wild|heal:1d6|Mycelid,Druid,Cleric
Tempest Charge|T|storm rage strike|hit:1d10:lightning|Barbarian
Glow Rage|T|light rage fire|ward:1d6+adv|Barbarian
Rift Lash|T|void force|hit:1d8:force+push|Warlock,Wizard
Rift Step|T|void swift stealth|ward:1d4+adv|Warlock,Wizard,Rogue
Cataclysm Spark|T|void fire storm|hit:1d8:fire|Wizard,Sorcerer
Code Cant|T|tech mind|hit:1d6:psychic+stun|Wizard,Artificer
Bullet Hymn|T|holy sound ranged|hit:1d8:radiant|Cleric,Paladin
Scavenger's Eye|T|trick mind ranged|ward:1d4+mark|Ranger,Rogue,*
Tire Iron Spin|T|metal strike swift|aoe:1d6:bludgeoning|Fighter,Pit Fighter
Crowd Roar|T|sound rage|ward:1d6+fear|Pit Fighter,Bard
Pit Clinch|T|shove strike|hit:1d6:bludgeoning+stun|Pit Fighter,Monk,Fighter
Sin Flare|T|blood fire rage|hit:1d8:fire|Sinful One
Gluttonous Bite|T|blood beast|drain:1d6:necrotic|Gorger,Sinful One
Essence Gorge|T|blood rot|drain:1d8:necrotic|Gorger
Pain Feast|T|blood shadow|drain:1d6:necrotic|Warlock,Sinful One
Ghost Static|T|shadow storm spirit|hit:1d6:lightning+fear|Warlock,Wizard
Old World Prayer|T|holy heal|heal:1d8|Cleric,Paladin
Ballistic Arc|T|ranged metal|hit:1d10:piercing|Ranger,Fighter,Player
Ricochet|T|ranged metal trick|hit:1d6:piercing+mark|Ranger,Player
Respawn Grit|T|guard heal|ward:1d8|Player,Fighter
Combo Chain|T|strike swift|hit:1d6:bludgeoning+adv|Player,Monk
Headshot|T|ranged stealth|hit:1d10:piercing|Player,Ranger,Rogue
Loot Sense|T|trick mind|ward:1d4+mark|Player,Rogue,*
Mag Pull|T|metal force|hit:1d6:force+push|Artificer,Wizard
Coolant Spray|T|frost tech|aoe:1d4:cold+slow|Artificer,*
Freezer Burn|T|frost acid|hit:1d8:cold|Sorcerer,Artificer
Floodlight|T|light trick|aoe:1d4:radiant+blind|Cleric,Artificer
Siren Wail|T|sound fear|aoe:1d4:thunder+fear|Bard,*
Tremor Stomp|T|stone shove|aoe:1d6:bludgeoning+push|Barbarian,Fighter
Cinder Palm|P|fire qi strike|hit:1d8:fire|Monk,Cultivator
Frost Lotus Step|P|frost qi swift|ward:1d6+slow|Monk,Cultivator
Thunder Fist|P|storm qi strike|hit:1d8:thunder+push|Monk,Cultivator,Fighter
Jade Skin|P|stone guard qi|ward:1d8|Cultivator,Monk,Fighter
Iron Skin Art|P|metal guard|ward:1d8|Cultivator,Fighter,Barbarian
Sword Qi Wave|P|blade qi ranged|hit:1d8:force|Cultivator,Fighter
Flying Sword|P|blade qi swift ranged|hit:1d10:slashing|Cultivator
Cloud Step|P|wind swift|ward:1d4+adv|Monk,Cultivator,Rogue
Wind Blade|P|wind blade|hit:1d8:slashing|Druid,Ranger,Cultivator
Gale Palm|P|wind shove qi|hit:1d6:bludgeoning+push|Monk
River Flow|P|water heal qi|heal:1d8|Cleric,Druid,Cultivator
Tide Crash|P|water shove|aoe:1d6:bludgeoning+push|Druid,Sorcerer
Mist Veil|P|water stealth trick|ward:1d4+blind|Rogue,Druid,*
Spirit Beast Roar|P|beast sound fear|aoe:1d4:thunder+fear|Barbarian,Druid
Tiger Claw|P|beast blade strike|hit:1d8:slashing|Monk,Barbarian,Beastblood
Crane Kick|P|beast swift strike|hit:1d6:bludgeoning+adv|Monk
Serpent Fang|P|beast venom|hit:1d6:poison+slow|Rogue,Ranger,Monk
Wolf Pack Call|P|beast wild|hit:1d6:piercing+mark|Ranger,Druid
Bamboo Snare|P|wild trick|hit:1d4:piercing+slow|Ranger,Rogue
Thorn Lash|P|wild blade|hit:1d6:piercing+slow|Druid
Root Bind|P|wild stone|hit:1d4:bludgeoning+stun|Druid
Herb Poultice|P|wild heal|heal:1d6|Druid,Cleric,*
Pill Furnace Flame|P|fire heal|heal:1d6|Alchemist,Cultivator,*
Talisman Fire|P|fire trick ranged|hit:1d8:fire|Wizard,Cultivator,*
Talisman Ward|P|holy guard trick|ward:1d6|Cleric,Wizard,Paladin
Ghost Lantern|P|spirit light|hit:1d6:radiant+fear|Cleric,Warlock
Hungry Ghost Grip|P|spirit shadow|drain:1d6:necrotic|Warlock
Ancestor's Voice|P|spirit sound holy|heal:1d6|Cleric,Bard,Paladin
Spirit Severing|P|spirit blade|hit:1d8:force+stun|Paladin,Cultivator
Blood Moon Edge|P|blood blade shadow|drain:1d8:necrotic|Sinful One,Warlock
Demonic Hunger|P|blood rage|drain:1d6:necrotic|Gorger,Sinful One
Heaven Thunder|P|storm holy|aoe:1d6:lightning|Cleric,Sorcerer
Tribulation Lightning|P|storm qi|hit:1d10:lightning|Cultivator,Sorcerer
Earth Dragon Stomp|P|stone qi shove|aoe:1d6:bludgeoning+push|Cultivator,Barbarian
Mountain Stance|P|stone guard|ward:1d8|Fighter,Paladin,Monk
Falling Petal|P|wind blade swift|aoe:1d4:slashing|Monk,Rogue,Bard
Pipa Strike|P|sound blade|hit:1d6:thunder+stun|Bard
Zither Shield|P|sound guard|ward:1d6|Bard
Drunken Sway|P|trick swift|ward:1d6+adv|Monk,Bard
Poison Needle|P|venom stealth ranged|hit:1d6:poison+slow|Rogue
Shadow Step|P|shadow stealth swift|ward:1d4+adv|Rogue,Monk,Warlock
Backstab|P|blade stealth|hit:1d10:piercing|Rogue
Pressure Point|P|qi strike trick|hit:1d6:bludgeoning+stun|Monk
Inner Fire|P|fire qi rage|ward:1d6+adv|Barbarian,Cultivator
Lotus Meditation|P|qi heal mind|ward:1d8|Monk,Cultivator,Cleric
Soul Sense|P|spirit mind|ward:1d4+mark|Cultivator,Cleric,*
Ice Needle Rain|P|frost ranged|aoe:1d4:cold|Sorcerer,Wizard,Cultivator
Phoenix Ember|P|fire holy heal|heal:1d8|Cleric,Paladin
Formation Seal|P|force trick guard|ward:1d6+stun|Wizard
Array Burst|P|force qi|aoe:1d6:force|Wizard,Cultivator
Toad Venom Spit|P|venom beast ranged|hit:1d6:poison|Druid,Rogue
Quick Draw|B|blade swift|hit:1d8:slashing+adv|Fighter,Rogue,Ranger
Cleave|B|blade strike rage|aoe:1d6:slashing|Barbarian,Fighter
Shield Bash|B|guard shove|hit:1d6:bludgeoning+stun|Fighter,Paladin
Brace|B|guard|ward:1d8|*
Second Breath|B|heal guard|ward:1d6|Fighter,*
Taunt|B|mind sound|ward:1d4+mark|Fighter,Paladin,Bard
Feint|B|trick strike|hit:1d6:slashing+adv|Rogue,Fighter,Bard
Disarm|B|trick shove|hit:1d4:bludgeoning+stun|Fighter,Monk,*
Trip|B|shove swift|hit:1d4:bludgeoning+slow|Monk,Fighter,*
Sprint|B|swift|ward:1d4+adv|*
Hide in Plain Sight|B|stealth|ward:1d4+adv|Rogue,Ranger,*
Hunter's Mark|B|ranged mark wild|hit:1d6:piercing+mark|Ranger
Volley|B|ranged swift|aoe:1d6:piercing|Ranger,Fighter
Field Dressing|B|heal|heal:1d6|*
Battle Hymn|B|song sound holy|heal:1d6|Bard,Cleric
Inspiring Shout|B|sound guard|ward:1d6+adv|Bard,Paladin,Fighter
Fear Mask|B|shadow fear trick|ward:1d4+fear|Warlock,Rogue
Smite|B|holy strike light|hit:1d8:radiant|Paladin
Lay On Hands|B|holy heal|heal:1d8|Paladin
Turn the Dead|B|holy light fear|aoe:1d6:radiant+fear|Cleric
Wild Bite|B|beast wild|hit:1d6:piercing|Druid,Ranger
Bark Skin|B|wild guard|ward:1d8|Druid
Hex|B|shadow mind|hit:1d6:necrotic+mark|Warlock
Arcane Bolt|B|force ranged|hit:1d8:force|Wizard,Sorcerer
Blink|B|force swift stealth|ward:1d4+adv|Wizard,Sorcerer
Mind Spike|B|mind|hit:1d8:psychic|Wizard,Sorcerer,Warlock
Rage Roar|B|rage sound|ward:1d6+fear|Barbarian
Reckless Swing|B|rage strike|hit:1d10:slashing|Barbarian
Stunning Blow|B|strike qi|hit:1d6:bludgeoning+stun|Monk
Deflect|B|guard swift|ward:1d6|Monk,Rogue
Firebrand Throw|B|fire ranged|hit:1d6:fire|*
Venom Coat|B|venom blade|hit:1d6:poison|Rogue,Ranger,*
Frost Grip|B|frost strike|hit:1d6:cold+slow|Sorcerer,Druid
Storm Call|B|storm wild|aoe:1d6:lightning|Druid,Sorcerer
Arc Welder Slash|T|fire metal blade|hit:1d8:fire|Artificer,Fighter
Signal Jam|T|tech sound trick|aoe:1d4:thunder+blind|Artificer,Bard,Rogue
Magnet Boots|T|metal guard swift|ward:1d6+adv|Artificer,Fighter,*
Hazmat Seal|T|tech guard heal|ward:1d8|Artificer,Cleric
Stim Shot|T|tech heal swift|heal:1d6|Artificer,Player,*
Chain Whip|T|metal blade shove|hit:1d6:slashing+push|Pit Fighter,Fighter,Rogue
Neon Strobe|T|light sound trick|aoe:1d4:radiant+blind|Bard,Cleric
Grave Signal|T|shadow tech spirit|hit:1d6:necrotic+fear|Warlock,Wizard
Rad Fang|T|venom beast|hit:1d6:poison+slow|Splicekin,Druid,Ranger
Static Cling|T|storm trick|hit:1d4:lightning+slow|Sorcerer,Artificer,*
Dropkick|T|strike swift shove|hit:1d8:bludgeoning+push|Pit Fighter,Monk,Player
Ash Storm|T|fire void|aoe:1d6:fire+blind|Sorcerer,Wizard
Junkyard Dog|T|beast metal|hit:1d6:piercing+mark|Ranger,Druid
Last Stand|T|guard rage|ward:1d8+fear|Fighter,Barbarian,Paladin
Peach Blossom Palm|P|wild qi heal|heal:1d8|Monk,Cultivator,Druid
Crimson Lotus Kick|P|fire strike qi|hit:1d8:fire+push|Monk,Cultivator
Willow Sway|P|wind guard swift|ward:1d6+adv|Monk,Rogue,Bard
Snow Crane Wing|P|frost wind beast|aoe:1d4:cold+slow|Monk,Druid,Cultivator
Iron Sleeve|P|metal guard strike|hit:1d6:bludgeoning+stun|Monk,Fighter
Bell of Clarity|P|sound holy mind|heal:1d6|Cleric,Bard,Monk
Fox Illusion|P|spirit trick stealth|ward:1d4+blind|Rogue,Bard,Warlock
Dragon Whisker Whip|P|water blade swift|hit:1d8:slashing+slow|Cultivator,Rogue,Ranger
Golden Bell Shield|P|metal guard qi|ward:1d8|Monk,Cultivator,Paladin
Earth Pulse|P|stone qi|aoe:1d6:thunder+slow|Cultivator,Druid
Moon Reflection|P|water light spirit|hit:1d8:radiant+blind|Cleric,Sorcerer,Cultivator
Venom Lotus|P|venom wild|aoe:1d4:poison+slow|Druid,Rogue,Alchemist
Blood Oath Strike|P|blood blade|drain:1d8:necrotic|Sinful One,Paladin,Gorger
Hundred Step Pursuit|P|swift qi|ward:1d4+adv|Monk,Cultivator,Ranger
Riposte|B|blade guard swift|hit:1d6:piercing+adv|Fighter,Rogue,Bard
Rally|B|sound heal guard|heal:1d6|Paladin,Bard,Fighter
Shatter Strike|B|strike stone force|hit:1d10:bludgeoning|Barbarian,Fighter,Monk
Poison Cloud Flask|B|venom trick ranged|aoe:1d4:poison+blind|Rogue,Alchemist,*
Star Read|B|mind light|ward:1d4+mark|Cleric,Wizard,Druid
Bloodletting|B|blood blade|drain:1d6:necrotic|Rogue,Warlock,*
Overcharge Slam|T|storm strike metal|hit:1d10:lightning+push|Fighter,Barbarian,Artificer
Riot Line|T|guard shove metal|ward:1d6+stun|Fighter,Paladin
Organ Drone|T|sound shadow|aoe:1d6:thunder+fear|Bard,Warlock
Tusk Charge|T|beast strike shove|hit:1d8:piercing+push|Barbarian,Splicekin,Druid
Traffic Jam|T|tech trick shove|aoe:1d4:bludgeoning+slow|Artificer,Rogue
Backup Restore|T|tech heal mind|heal:1d8|Artificer,Cleric,Wizard
Pigeon Swarm Call|T|beast ranged trick|aoe:1d4:piercing+blind|Ranger,Druid
Data Siphon|T|tech shadow mind|drain:1d6:necrotic|Warlock,Wizard
Kite String Cut|P|wind blade trick|hit:1d6:slashing+adv|Rogue,Ranger,Monk
Stone Lion Roar|P|stone sound holy|aoe:1d4:thunder+fear|Paladin,Cleric,Monk
Ink Brush Strike|P|shadow blade swift|hit:1d8:slashing+blind|Monk,Rogue,Cultivator
Hundred Fists|P|strike qi swift|hit:1d10:bludgeoning|Monk,Cultivator
Banyan Root Grip|P|wild stone|hit:1d6:bludgeoning+slow|Druid,Cultivator
Black Sun Flame|P|fire shadow qi|aoe:1d6:fire|Sorcerer,Cultivator,Warlock
Rebirth Ember|P|fire heal holy|heal:1d8|Cleric,Cultivator,Paladin
Temple Guardian Stance|P|stone guard holy|ward:1d8|Paladin,Monk,Cultivator
Pommel Strike|B|strike blade|hit:1d6:bludgeoning+stun|Fighter,Paladin
Smoke Bomb|B|stealth trick|ward:1d4+blind|Rogue,*
Second Wind Shout|B|sound heal rage|heal:1d6|Barbarian,Fighter
Rain of Arrows|B|ranged swift|aoe:1d6:piercing|Ranger,Fighter
`;
  const KEYW = { T: 'T', P: 'P', B: 'B' };
  const TECH = {};
  for (const line of RAW.trim().split('\n')) {
    const [n, w, tags, eff, who] = line.split('|');
    const [base, rider] = eff.split('+'), [kind, dice, type] = base.split(':');
    const id = slug(n);
    TECH[id] = { id, n, w: KEYW[w] || 'B', tags: tags.split(' '), kind, dice, type: type || '', rider: rider ? [rider] : [], who: who.split(','), tier: 1 };
  }
  const ALL = Object.values(TECH);

  /* known pairings: always fuse, even with no shared tag, and have their own names. The Codex shows them as silhouettes. */
  const LEGEND = [
    ['shadow-step', 'backstab', 'Shadow Strike', 'P'], ['hide-in-plain-sight', 'backstab', 'Unseen Strike', 'B'],
    ['cinder-palm', 'frost-lotus-step', 'Steam Dragon Palm', 'P'], ['thunder-fist', 'cloud-step', 'Thunderclap Flash', 'P'],
    ['jade-skin', 'mountain-stance', 'Unmoving Jade Mountain', 'P'], ['flying-sword', 'sword-qi-wave', 'Ten Thousand Swords Return', 'P'],
    ['river-flow', 'lotus-meditation', 'Clear Spring Heart', 'P'], ['tiger-claw', 'crane-kick', 'Tiger and Crane Form', 'P'],
    ['ghost-lantern', 'ancestor-s-voice', 'Lantern of the Ancestors', 'P'], ['tribulation-lightning', 'heaven-thunder', 'Nine Heavens Tribulation', 'P'],
    ['blood-moon-edge', 'demonic-hunger', 'Crimson Moon Devourer', 'P'], ['talisman-fire', 'formation-seal', 'Burning Array', 'P'],
    ['spark-jab', 'overclock', 'Redline Uppercut', 'T'], ['static-field', 'grid-lock', 'Blackout Grid', 'T'],
    ['rad-burst', 'spore-cloud', 'Ashfall Bloom', 'T'], ['glow-mend', 'old-world-prayer', 'Last Light Litany', 'T'],
    ['feedback-howl', 'siren-wail', 'Wall of Noise', 'T'], ['headshot', 'scavenger-s-eye', 'One Shot, One Scrap', 'T'],
    ['rift-lash', 'rift-step', 'Rift Reaver', 'T'], ['gluttonous-bite', 'essence-gorge', 'Endless Maw', 'T'],
    ['junk-shield', 'scrap-swing', 'Dumpster Bulwark', 'T'], ['molotov-toss', 'chem-splash', 'Napalm Cocktail', 'T'],
    ['smite', 'lay-on-hands', 'Oath of Dawn', 'B'], ['cleave', 'reckless-swing', 'Red Harvest', 'B'],
    ['quick-draw', 'feint', 'Thousand Cuts', 'B'], ['arcane-bolt', 'blink', 'Phase Bolt', 'B'], ['battle-hymn', 'inspiring-shout', 'Anthem of the Last Stand', 'B'],
    /* Claude Duet, 2026-12-22 (more content, batch 3): 31 more technique pairings and 20 named spell weaves for School of Fusion
       (Jonathan: "more ... skill fusions, spell fusions"). A spell pairing keeps its name and counts as a known pairing. */
    ['arc-welder-slash', 'scrap-swing', 'Hot Iron Haymaker', 'T'], ['signal-jam', 'brain-rot-riff', 'Dead Air', 'T'],
    ['stim-shot', 'patch-job', 'Combat Medic Protocol', 'T'], ['chain-whip', 'dropkick', 'Cage Match Finisher', 'T'],
    ['neon-strobe', 'floodlight', 'Rave of the Last City', 'T'], ['grave-signal', 'hollow-whisper', 'Voices on the Dead Line', 'T'],
    ['rad-fang', 'splice-claw', 'Mutant Frenzy', 'T'], ['static-cling', 'spark-jab', 'Lightning Rod', 'T'],
    ['magnet-boots', 'mag-pull', 'Lodestone Stride', 'T'], ['last-stand', 'respawn-grit', 'One More Life', 'T'],
    ['junkyard-dog', 'drone-ping', 'Hunter-Killer Pack', 'T'], ['ash-storm', 'cataclysm-spark', 'Day of Two Fires', 'T'],
    ['hazmat-seal', 'junk-shield', 'Clean Room Bulwark', 'T'],
    ['peach-blossom-palm', 'river-flow', 'Spring of Peach Blossoms', 'P'], ['crimson-lotus-kick', 'cinder-palm', 'Burning Lotus Heaven Kick', 'P'],
    ['willow-sway', 'drunken-sway', 'Drunken Willow', 'P'], ['snow-crane-wing', 'crane-kick', 'White Crane Spreads Winter', 'P'],
    ['golden-bell-shield', 'iron-skin-art', 'Golden Bell Iron Body', 'P'], ['fox-illusion', 'mist-veil', 'Nine-Tailed Mirage', 'P'],
    ['dragon-whisker-whip', 'tide-crash', "Dragon King's Lash", 'P'], ['moon-reflection', 'ghost-lantern', 'Moon over the Lantern Lake', 'P'],
    ['earth-pulse', 'earth-dragon-stomp', 'Earth Dragon Awakens', 'P'], ['venom-lotus', 'serpent-fang', 'Five Poisons Lotus', 'P'],
    ['hundred-step-pursuit', 'cloud-step', 'Hundred Clouds Step', 'P'], ['blood-oath-strike', 'blood-moon-edge', 'Oath of the Blood Moon', 'P'],
    ['bell-of-clarity', 'zither-shield', 'Temple Bell at Dawn', 'P'], ['iron-sleeve', 'pressure-point', 'Hidden Iron Sleeve', 'P'],
    ['riposte', 'deflect', 'Perfect Counter', 'B'], ['rally', 'battle-hymn', 'Banner of the Unbroken', 'B'],
    ['shatter-strike', 'stunning-blow', 'Breaking Point', 'B'], ['poison-cloud-flask', 'venom-coat', "Plague Doctor's Gift", 'B'],
    ['star-read', 'mind-spike', 'Read the Stars', 'B'], ['bloodletting', 'hex', 'Bleeding Curse', 'B'],
    ['s:fire-bolt', 's:ray-of-frost', 'Kiss of Ice and Ember', 'B'], ['s:fire-bolt', 's:shocking-grasp', 'Plasma Lance', 'B'],
    ['s:burning-hands', 's:thunderwave', 'Thunderclap Inferno', 'B'], ['s:magic-missile', 's:chromatic-orb', 'Prism Barrage', 'B'],
    ['s:witch-bolt', 's:arcane-spark', 'Chain of Ruin', 'B'], ['s:acid-splash', 's:poison-spray', 'Rotting Rain', 'B'],
    ['s:chill-touch', 's:ray-of-frost', 'Grave Frost', 'B'], ['s:shield', 's:mage-armor', 'Unbreakable Ward', 'B'],
    ['s:false-life', 's:chill-touch', 'Stolen Breath', 'B'], ['s:sleep', 's:color-spray', 'Lullaby of Lights', 'B'],
    ['s:poison-spray', 's:grease', 'Swamp of Mist', 'B'], ['s:water-whip', 's:ray-of-frost', 'Glacier Lash', 'B'],
    ['s:earthen-grasp', 's:grease', 'Quicksand Grip', 'B'], ['s:blazing-shield', 's:burning-hands', 'Phoenix Mantle', 'B'],
    ['s:hideous-laughter', 's:thunderwave', 'Last Laugh', 'B'], ['s:magic-missile', 's:witch-bolt', 'Seeking Storm', 'B'],
    ['s:static-touch', 's:holo-decoy', 'Ghost in the Machine', 'T'], ['s:static-touch', 's:arcane-spark', 'Overload Arc', 'T'],
    ['s:qi-bolt', 's:paper-talisman', 'Talisman Thunderbolt', 'P'], ['s:qi-bolt', 's:water-whip', "Dragon's Pearl Strike", 'P'],
    /* Claude Duet, 2026-12-22 (content round 2): 20 more technique pairings and 10 more spell weaves */
    ['overcharge-slam', 'tempest-charge', 'Thunder Rush', 'T'], ['riot-line', 'junk-shield', 'Hold the Line', 'T'],
    ['organ-drone', 'feedback-howl', 'Requiem in Static', 'T'], ['tusk-charge', 'splice-claw', 'Mammoth Rampage', 'T'],
    ['traffic-jam', 'wire-snare', 'Gridlock', 'T'], ['backup-restore', 'glow-mend', 'System Restore', 'T'],
    ['pigeon-swarm-call', 'drone-ping', 'Eyes in the Sky', 'T'], ['data-siphon', 'code-cant', 'Corrupted Archive', 'T'],
    ['kite-string-cut', 'wind-blade', 'Severed Kite String', 'P'], ['stone-lion-roar', 'spirit-beast-roar', 'Guardian Lions Roar', 'P'],
    ['ink-brush-strike', 'shadow-step', 'Brushstroke Assassin', 'P'], ['hundred-fists', 'thunder-fist', 'Hundred Thunder Fists', 'P'],
    ['banyan-root-grip', 'root-bind', 'Thousand Roots Bind', 'P'], ['black-sun-flame', 'cinder-palm', 'Eclipse Palm', 'P'],
    ['rebirth-ember', 'phoenix-ember', 'Phoenix Reborn', 'P'], ['temple-guardian-stance', 'mountain-stance', 'Gate of the Unmoving Temple', 'P'],
    ['pommel-strike', 'shield-bash', 'Ringing Blow', 'B'], ['smoke-bomb', 'hide-in-plain-sight', 'Vanishing Act', 'B'],
    ['second-wind-shout', 'rage-roar', 'Unbroken Roar', 'B'], ['rain-of-arrows', 'volley', 'Sky Full of Arrows', 'B'],
    ['s:fire-bolt', 's:magic-missile', 'Burning Darts', 'B'], ['s:shocking-grasp', 's:thunderwave', 'Storm Palm', 'B'],
    ['s:ray-of-frost', 's:thunderwave', 'Shattering Cold', 'B'], ['s:acid-splash', 's:grease', 'Acid Slick', 'B'],
    ['s:chromatic-orb', 's:witch-bolt', 'Prismatic Tether', 'B'], ['s:color-spray', 's:chromatic-orb', 'Rainbow Fog', 'B'],
    ['s:false-life', 's:shield', 'Iron Will', 'B'], ['s:poison-spray', 's:fog-cloud', 'Choking Mist', 'B'],
    ['s:earthen-grasp', 's:water-whip', 'Mudslide Grip', 'B'], ['s:sleep', 's:hideous-laughter', 'Laughing Dreams', 'B']
  ];
  const pairKey = (a, b) => [a, b].sort().join('+');
  /* Claude Duet, 2026-12-23 (Jonathan: "School of fusion can later in higher levels fuse 3 spells together"): named triple
     weaves (a named woven spell plus one more spell, 10th level) and grand weaves (two named woven spells, 14th level). */
  const WV = (a, b) => 'x:s:' + pairKey(a, b);
  const WEAVE3 = [
    [WV('s:fire-bolt', 's:ray-of-frost'), 's:shocking-grasp', 'Three Heavens Bolt'],
    [WV('s:fire-bolt', 's:shocking-grasp'), 's:thunderwave', 'Thunderhead Lance'],
    [WV('s:burning-hands', 's:thunderwave'), 's:shocking-grasp', 'Stormfire Cataclysm'],
    [WV('s:magic-missile', 's:chromatic-orb'), 's:witch-bolt', 'Prism Chain Barrage'],
    [WV('s:acid-splash', 's:poison-spray'), 's:chill-touch', 'Plague of the Grave'],
    [WV('s:chill-touch', 's:ray-of-frost'), 's:false-life', "Winter's Hunger"],
    [WV('s:shield', 's:mage-armor'), 's:false-life', 'Living Bastion'],
    [WV('s:sleep', 's:color-spray'), 's:hideous-laughter', "Fool's Dreamlight"],
    [WV('s:water-whip', 's:ray-of-frost'), 's:chill-touch', 'Drowned Grave Tide'],
    [WV('s:fire-bolt', 's:magic-missile'), 's:chromatic-orb', 'Meteor Swarm Darts'],
    [WV('s:static-touch', 's:arcane-spark'), 's:shocking-grasp', 'Grid Collapse', 'T'],
    [WV('s:qi-bolt', 's:paper-talisman'), 's:shocking-grasp', 'Nine Talisman Thunder', 'P'],
    [WV('s:fire-bolt', 's:ray-of-frost'), WV('s:fire-bolt', 's:shocking-grasp'), 'Elemental Apocalypse'],
    [WV('s:shield', 's:mage-armor'), WV('s:false-life', 's:shield'), 'Citadel of the Self'],
    [WV('s:acid-splash', 's:poison-spray'), WV('s:poison-spray', 's:fog-cloud'), 'Black Rain of the Marsh'],
    [WV('s:burning-hands', 's:thunderwave'), WV('s:shocking-grasp', 's:thunderwave'), 'Sky-Splitting Roar']
  ];
  for (const [a, b, n, w] of WEAVE3) LEGEND.push([a, b, n, w || 'B']);
  const LEG = {}; for (const [a, b, n, w] of LEGEND) LEG[pairKey(a, b)] = { n, w };

  /* ---------- naming a fusion by its tags ---------- */
  const WORD = {
    fire: ['Cinder', 'Ember', 'Pyre', 'Ashen', 'Blazing'], frost: ['Rime', 'Frost', 'Glacial', 'Winter'], storm: ['Thunder', 'Storm', 'Arc', 'Static'],
    acid: ['Caustic', 'Corroding'], venom: ['Venom', 'Blight', 'Toxic'], shadow: ['Shadow', 'Dusk', 'Umbral'], light: ['Radiant', 'Dawn', 'Glow'],
    force: ['Shatter', 'Force', 'Rending'], blood: ['Crimson', 'Blood', 'Sanguine'], beast: ['Fang', 'Feral', 'Wild Beast'], wild: ['Thorn', 'Verdant', 'Root'],
    stone: ['Stone', 'Granite', 'Mountain'], water: ['Tide', 'River', 'Mist'], wind: ['Gale', 'Cyclone', 'Sky'], metal: ['Iron', 'Steel', 'Scrap'],
    tech: ['Circuit', 'Overdrive', 'Servo'], spirit: ['Spirit', 'Soul', 'Ghost'], qi: ['Qi', 'Meridian', 'Dao'], mind: ['Mind', 'Dream', 'Psychic'],
    sound: ['Echo', 'Resonant', 'Howling'], swift: ['Flash', 'Swift', 'Blur'], strike: ['Crushing', 'Hammer', 'Breaker'], blade: ['Razor', 'Edge', 'Sword'],
    guard: ['Bulwark', 'Aegis', 'Warden'], heal: ['Mending', 'Living', 'Renewing'], stealth: ['Silent', 'Hidden', 'Veiled'], shove: ['Quake', 'Ram', 'Driving'],
    ranged: ['Far', 'Arcing', 'Hunting'], trick: ['Twisting', 'Cunning', 'Mirror'], rage: ['Fury', 'Berserk', 'Wrath'], void: ['Rift', 'Void', 'Hollow'],
    rot: ['Rot', 'Spore', 'Decay'], song: ['Hymn', 'Ballad'], holy: ['Sacred', 'Hallowed', 'Divine'], fear: ['Dread', 'Terror'], mark: ['Marked']
  };
  const NOUN = { hit: ['Strike', 'Fang', 'Lance', 'Fist', 'Bolt', 'Talon', 'Edge'], aoe: ['Nova', 'Tempest', 'Wave', 'Bloom', 'Burst', 'Cascade'],
    drain: ['Feast', 'Leech', 'Hunger', 'Siphon'], heal: ['Grace', 'Mending', 'Breath', 'Spring'], ward: ['Mantle', 'Shell', 'Stance', 'Veil', 'Bastion'] };
  const KIND = { hit: 1, ward: 0, heal: 0, drain: 2, aoe: 3 };
  const dieOf = s => { const m = String(s || '').match(/(\d*)d(\d+)/); return m ? { n: +(m[1] || 1), f: +m[2] } : { n: 1, f: 6 }; };

  /* opposite or kindred elements also have synergy (fire and frost make steam, light and shadow make twilight) */
  const KIN = [['fire', 'frost'], ['fire', 'storm'], ['frost', 'storm'], ['acid', 'venom'], ['light', 'shadow'], ['water', 'storm'], ['wind', 'fire'],
    ['stone', 'metal'], ['blood', 'shadow'], ['beast', 'wild'], ['sound', 'mind'], ['holy', 'light'], ['spirit', 'shadow'], ['qi', 'spirit'],
    ['tech', 'storm'], ['void', 'force'], ['water', 'frost'], ['wind', 'swift'], ['rot', 'venom'], ['blade', 'swift'], ['guard', 'heal']];
  function synergy(A, B) {
    const shared = A.tags.filter(t => B.tags.includes(t));
    if (shared.length) return shared;
    for (const [x, y] of KIN) { if (A.tags.includes(x) && B.tags.includes(y)) return [x, y]; if (A.tags.includes(y) && B.tags.includes(x)) return [y, x]; }
    return [];
  }
  function fuseTech(A, B, world, attempt) {
    if (String(A.id) > String(B.id)) [A, B] = [B, A]; // the same pair always gives the same result, whichever is picked first
    const key = pairKey(A.id, B.id), leg = LEG[key], shared = synergy(A, B);
    if (!leg && !shared.length) return null;
    const r = rng(seeded(key + '|' + (world || '') + (attempt ? '|' + attempt : '')));
    const pick = a => a[Math.floor(r() * a.length)];
    // what it does: the stronger shape of the two (an area beats a drain beats a hit beats a guard or a heal)
    let kind = KIND[A.kind] >= KIND[B.kind] ? A.kind : B.kind;
    if ((A.kind === 'heal' || B.kind === 'heal') && (A.kind === 'hit' || B.kind === 'hit')) kind = 'drain';
    if ((A.kind === 'heal' && B.kind === 'ward') || (A.kind === 'ward' && B.kind === 'heal')) kind = 'heal';
    const da = dieOf(A.dice), db = dieOf(B.dice), tier = Math.max(A.tier || 1, B.tier || 1) + 1;
    const dice = Math.min(8, da.n + db.n + (tier >= 3 ? 1 : 0)) + 'd' + Math.max(da.f, db.f);
    const dmgT = (KIND[A.kind] >= KIND[B.kind] ? A.type : B.type) || A.type || B.type || '';
    const TT = { fire: 'fire', frost: 'cold', storm: 'lightning', acid: 'acid', venom: 'poison', shadow: 'necrotic', light: 'radiant', sound: 'thunder', mind: 'psychic', force: 'force' }, st0 = shared.find(t => TT[t]);
    const type = (kind === 'heal' || kind === 'ward') ? '' : (st0 ? TT[st0] : dmgT || 'force');
    const rider = [...new Set([...A.rider, ...B.rider])].slice(0, 2);
    const tags = [...new Set([...shared, ...A.tags.filter(t => !shared.includes(t)).slice(0, 1), ...B.tags.filter(t => !shared.includes(t)).slice(0, 1)])].slice(0, 4);
    const lead = st0 || shared[0] || pick(A.tags), second = (shared[1] || pick(B.tags.filter(t => t !== lead).concat(lead)));
    const n = leg ? leg.n : (pick(WORD[lead] || ['Fused']) + ' ' + (second !== lead && WORD[second] && r() < .45 ? pick(WORD[second]) + ' ' : '') + pick(NOUN[kind] || NOUN.hit));
    const nm = !attempt && !leg && A.tier === 1 && B.tier === 1 && !A.spell ? uniqueName(world, key) : '';
    return { id: 'x:' + key, n: nm || n, w: leg ? leg.w : (A.w === B.w ? A.w : A.w === 'B' ? B.w : A.w), tags, kind, dice, type, rider, tier, from: [A.id, B.id], legend: !!leg };
  }

  /* Every pair of techniques in an age gets its own name: a name two pairs would share is drawn again for the later pair. */
  const NAMES = {}, FORM = ['Second Form', 'Third Form', 'Fourth Form', 'Hidden Form', 'Reversed Form', 'Final Form'];
  function uniqueName(world, key) {
    const w = world === 'P' ? 'P' : 'T';
    if (!NAMES[w]) {
      const T = {}, taken = new Set(LEGEND.map(x => x[2])), L = ALL.filter(t => fitsWorld(t, w)).sort((a, b) => a.id < b.id ? -1 : 1);
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
        const k = pairKey(L[i].id, L[j].id); if (LEG[k]) continue;
        let r = fuseTech(L[i], L[j], w, 1); if (!r) continue;
        for (let a = 2; taken.has(r.n) && a < 40; a++) r = fuseTech(L[i], L[j], w, a);
        let nm = r.n; for (let f = 0; taken.has(nm); f++) nm = r.n + ', ' + FORM[f % FORM.length] + (f >= FORM.length ? ' ' + (Math.floor(f / FORM.length) + 1) : '');
        taken.add(nm); T[k] = nm;
      }
      NAMES[w] = T;
    }
    return NAMES[w][key] || '';
  }

  /* ---------- spells (School of Fusion) ---------- */
  const DTYPES = ['fire', 'cold', 'lightning', 'acid', 'poison', 'necrotic', 'radiant', 'force', 'thunder', 'psychic'];
  const T2TAG = { cold: 'frost', lightning: 'storm', poison: 'venom', necrotic: 'shadow', radiant: 'light', thunder: 'sound', psychic: 'mind' };
  function spellTech(name) {
    const C = W.gocChoices, row = C && C.SP && C.SP[name];
    const txt = String((row && row[0]) || name).toLowerCase(), tags = [];
    let type = '';
    for (const t of DTYPES) if (new RegExp('\\b' + t + '\\b').test(txt)) { tags.push(T2TAG[t] || t); type = type || t; }
    if (/\bregains?\b|\brestores?\b|\bheals?\b|\bhealing\b/.test(txt)) tags.push('heal'); // Claude Duet, 2026-12-20: Sleep ("hit points of creatures") was tagged heal and wove into a healing spell
    if (/save|cone|sphere|each creature|radius|cube|line\b/.test(txt)) tags.push('area');
    if (/slow|speed/.test(txt)) tags.push('slow');
    if (/advantage|disadvantage|frighten|charm|sleep|illusion|invisible/.test(txt)) tags.push('trick');
    if (/^attack:/.test(txt)) tags.push('attack');
    if (/mage armor|\bac\b|shield|ward/.test(txt)) tags.push('guard');
    if (!tags.length) tags.push('arcane');
    const m = txt.match(/(\d+)d(\d+)/), dice = m ? m[1] + 'd' + m[2] : '1d6';
    const kind = tags.includes('heal') && !type ? 'heal' : tags.includes('area') && type ? 'aoe' : type ? 'hit' : tags.includes('guard') ? 'ward' : 'hit';
    const rider = tags.includes('slow') ? ['slow'] : tags.includes('trick') ? ['adv'] : [];
    const dmgless = !m && !type; // Claude Duet, 2026-12-22 (combination simulation): Dancing Lights, Guidance and the like deal no damage
    return { id: 's:' + slug(name), n: name, w: 'B', tags: [...new Set(tags)], kind, dice, type: type || (kind === 'hit' || kind === 'aoe' ? 'force' : ''), rider, tier: 1, spell: true, dmgless };
  }
  /* Claude Duet, 2026-12-22 (combination simulation, Jonathan: "Simulate every combination in the game"): 638 of the 905 weaves
     were 2d6 force "Shatter" bolts made from two spells that deal no damage (Dancing Lights + Druidcraft), and three weaves
     dealt 5d10 at weave level 2. Now two damage-free spells weave only into a heal or a ward, a damage-free spell adds its
     tags and riders but no dice, and a weave's dice are trimmed to a 2nd-level spell's (at most 18 on average, like 4d8). */
  const avgDice = d => { const m = String(d || '').match(/(\d*)d(\d+)/); return m ? (+(m[1] || 1)) * (+m[2] + 1) / 2 : 0; };
  const spellCount = t => !t ? 1 : t.count || (/^x:s:/.test(t.id || '') ? 2 : 1); // how many spells are woven into t
  function fuseSpell(A, B, world) {
    if (A && B && String(A.id) > String(B.id)) [A, B] = [B, A]; // Claude Duet, 2026-12-24 (polish pass): the same two spells weave the same way in either order
    const f = fuseTech(A, B, world); if (!f) return null;
    if (A.dmgless && B.dmgless && f.kind !== 'heal' && f.kind !== 'ward') {
      // Claude Duet, 2026-12-23: a named weave of two guarding spells (Living Bastion, Citadel of the Self) stays a guard
      if (!LEG[pairKey(A.id, B.id)]) return null;
      f.kind = A.kind === 'heal' || B.kind === 'heal' ? 'heal' : 'ward'; f.type = '';
    }
    // Claude Duet, 2026-12-23: a woven spell has no dmgless field (undefined), which counted as different from false
    if (!!A.dmgless !== !!B.dmgless) { const dm = A.dmgless ? B : A; f.dice = dm.dice; if (f.kind !== 'heal' && f.kind !== 'ward') { f.type = dm.type || f.type; if (KIND[dm.kind] < KIND[f.kind]) f.kind = dm.kind; } }
    /* Claude Duet, 2026-12-23 (Jonathan: "School of fusion can later in higher levels fuse 3 spells together?"): a woven spell
       woven with one more spell is a triple weave (10th level), two woven spells together a grand weave (14th). The cap grows
       with the spell level of the weave: a 2nd-level spell's 18 average, a 3rd-level spell's 27 (Fireball's 8d6 is 28), a
       4th-level spell's 33. */
    /* Claude Duet, 2026-12-23 (balance sim: Acid Splash + (Acid Splash + Chill Touch) in 982 cases): a spell can't go into the same
       weave twice, unless the result is a named weave. */
    const leaves = t => Array.isArray(t.leaves) ? t.leaves : /^x:s:/.test(t.id || '') ? String(t.id).slice(4).split('+').map(x => x.replace(/^(x:s:)+/, '')) : [t.id];
    if (leaves(A).some(x => leaves(B).includes(x)) && !LEG[pairKey(A.id, B.id)]) return null;
    const nSp = spellCount(A) + spellCount(B), capAvg = nSp >= 4 ? 33 : nSp === 3 ? 27 : 18;
    { const m = String(f.dice).match(/(\d*)d(\d+)/); if (m) { let n = +(m[1] || 1); const fc = +m[2]; while (n > 1 && avgDice(n + 'd' + fc) > capAvg) n--; f.dice = n + 'd' + fc; } }
    const r = rng(seeded('spell|' + f.id));
    const NS = { hit: ['Bolt', 'Ray', 'Lance', 'Spear'], aoe: ['Storm', 'Nova', 'Maelstrom', 'Cataclysm'], drain: ['Siphon', 'Hunger'], heal: ['Benediction', 'Renewal'], ward: ['Aegis', 'Ward', 'Bulwark'] };
    const EW = f.type && (WORD[T2TAG[f.type] || f.type] || []), elem = (EW && EW.length && EW[Math.floor(r() * EW.length)]) || 'Arcane' /* Claude Duet, 2026-12-22: any of the element's words, not always the first ("Shatter" named 204 weaves) */, el2 = A.type && B.type && A.type !== B.type ? (WORD[T2TAG[B.type] || B.type] || [''])[0] : '';
    const ty = [A.type, B.type].filter(Boolean).sort().join('+'), MIX = { 'cold+fire': 'Frostfire', 'fire+lightning': 'Plasma', 'cold+lightning': 'Glacial Storm', 'acid+poison': 'Venomous', 'necrotic+radiant': 'Twilight', 'fire+force': 'Searing', 'force+lightning': 'Arc', 'cold+force': 'Shatterfrost', 'fire+thunder': 'Thunderflame', 'lightning+thunder': 'Tempest' };
    const sleg = LEG[pairKey(A.id, B.id)]; // Claude Duet, 2026-12-22: a named spell weave keeps its name
    /* Claude Duet, 2026-12-23 (balance sim: "Shatter Lance" named 576 triple weaves): a triple weave is Greater and a grand weave
       Grand, each with its own nouns */
    const NS3 = { hit: ['Comet', 'Javelin', 'Spire', 'Meteor'], aoe: ['Tempest', 'Deluge', 'Inferno', 'Upheaval'], drain: ['Devourer', 'Famine', 'Maw'], heal: ['Rebirth', 'Sanctuary', 'Wellspring'], ward: ['Citadel', 'Rampart', 'Sanctum'] };
    const NS4 = { hit: ['Annihilation', 'Starfall', 'Judgment', 'Skybreaker'], aoe: ['Apocalypse', 'Armageddon', 'Worldstorm', 'Ruin'], drain: ['Abyss', 'Eclipse', 'Oblivion'], heal: ['Resurrection', 'Genesis', 'Eternity'], ward: ['Fortress', 'Dominion', 'Bastille'] };
    const NL = (nSp >= 4 ? NS4 : nSp === 3 ? NS3 : NS)[f.kind] || NS.hit;
    f.n = sleg ? sleg.n : (nSp >= 4 ? 'Grand ' : nSp === 3 ? 'Greater ' : '') + (MIX[ty] || (el2 && el2 !== elem ? elem + ' ' + el2 : elem)) + ' ' + NL[Math.floor(r() * NL.length)];
    if (sleg && nSp >= 3 && (A.kind === 'ward' || B.kind === 'ward') && (A.dmgless || B.dmgless)) { const wd = dieOf((A.kind === 'ward' ? A : B).dice); f.kind = 'ward'; f.type = ''; f.dice = (wd.n + nSp - 2) + 'd' + wd.f; } // a named guarding triple stays a guard, one die stronger per extra spell
    f.id = 'x:s:' + pairKey(A.id, B.id); f.leaves = [...leaves(A), ...leaves(B)]; f.spell = true; f.legend = !!sleg; f.count = nSp; f.dmgless = f.kind === 'heal' || f.kind === 'ward';
    f.lvl = Math.max(A.lvl || 0, B.lvl || 0) + 1;
    return f;
  }
  const fusionWizard = c => !!c && /wizard/i.test(c.cls || '') && /fusion/i.test(c.sub || '') && (+c.level || 1) >= 2;
  const weaveMax = c => fusionWizard(c) ? 1 + Math.floor(((+c.level || 1) - 2) / 4) : 0;
  function spellsOf(c) {
    const rc = (c && c.rc) || {};
    const L = [...(Array.isArray(rc.cantrips) ? rc.cantrips.map(n => [n, 0]) : []), ...(Array.isArray(rc.spells1) ? rc.spells1.map(n => [n, 1]) : [])];
    return L.map(([n, l]) => Object.assign(spellTech(n), { lvl: l }));
  }

  /* ---------- a hero's techniques ---------- */
  const lvOf = c => Math.max(1, +(c && c.level) || 1);
  const slots = c => { const l = lvOf(c); return l >= 19 ? 6 : l >= 15 ? 5 : l >= 11 ? 4 : l >= 7 ? 3 : l >= 3 ? 2 : 1; };
  const worldOf = () => { const g = H().G && H().G(); return (g && g.world) === 'P' ? 'P' : 'T'; };
  const fitsWorld = (t, w) => t.w === 'B' || t.w === w;
  const classFits = (t, c) => t.who.some(k => k === '*' || new RegExp('\\b' + k + '\\b', 'i').test((c.cls || '') + ' ' + (c.race || '')));
  function get(c, id) { const F = c.fu || {}; if (/^s:/.test(id || '')) return spellsOf(c).find(t => t.id === id) || null; return TECH[id] || (F.fz || {})[id] || (F.fs || {})[id] || null; }
  function pool(c, w) { return ALL.filter(t => fitsWorld(t, w)); }
  function learnOne(c, w, r, pref) {
    const F = c.fu, known = new Set(F.k);
    let L = pool(c, w).filter(t => !known.has(t.id));
    const cl = L.filter(t => classFits(t, c) && !t.who.includes('*'));
    if (pref === 'class' && cl.length) L = cl;
    else if (pref && pref !== 'class') { const tg = L.filter(t => t.tags.includes(pref)); if (tg.length) L = tg; }
    if (!L.length) return null;
    const t = L[Math.floor(r() * L.length)]; F.k.push(t.id); return t;
  }
  /* Makes sure c.fu exists and catches up on levels gained since it was last seen. Returns techniques newly learned. */
  function ensure(c, w) {
    if (!c) return [];
    w = w || worldOf();
    const F = c.fu && typeof c.fu === 'object' ? c.fu : (c.fu = {});
    F.k = Array.isArray(F.k) ? F.k : []; F.u = F.u && typeof F.u === 'object' ? F.u : {}; F.eq = Array.isArray(F.eq) ? F.eq : [];
    F.fz = F.fz && typeof F.fz === 'object' ? F.fz : {}; F.fs = F.fs && typeof F.fs === 'object' ? F.fs : {}; F.tr = Array.isArray(F.tr) ? F.tr : [];
    const out = [], r = rng(seeded((c.name || '') + '|' + (c.id || '') + '|' + (F.k.length)));
    if (!F.k.length) { const a = learnOne(c, w, r, 'class'); const b = learnOne(c, w, r, a ? a.tags[0] : null); [a, b].forEach(t => t && out.push(t)); F.lv = 1; }
    while ((F.lv || 1) < lvOf(c)) { F.lv = (F.lv || 1) + 1; const t = learnOne(c, w, r, F.lv % 2 ? 'class' : null); if (t) out.push(t); }
    F.eq = F.eq.filter(id => get(c, id) && !/^x:s:/.test(id));
    for (const t of out) if (!F.eq.includes(t.id) && used(c) + 1 <= slots(c)) F.eq.push(t.id); // a new technique fills a free slot
    if (!F.eq.length || c.ctrl === 'ai') autoSlot(c);
    if (c.ctrl === 'ai') autoFuse(c, w);
    return out;
  }
  const cost = (c, id) => { const t = get(c, id); return t && t.tier > 1 ? Math.min(2, t.tier) : 1; };
  const used = c => (c.fu.eq || []).reduce((s, id) => s + cost(c, id), 0);
  function autoSlot(c) {
    const F = c.fu, cap = slots(c);
    const rank = id => { const t = get(c, id); return (t.tier || 1) * 10 + (F.u[id] || 0) + (t.kind === 'aoe' ? 2 : t.kind === 'hit' || t.kind === 'drain' ? 1 : 0); };
    const cand = [...Object.keys(F.fz), ...F.k].filter(id => get(c, id)).sort((a, b) => rank(b) - rank(a));
    F.eq = []; let n = 0;
    for (const id of cand) {
      if (F.eq.some(x => (get(c, x).from || []).includes(id))) continue; // its fusion is already slotted
      const k = cost(c, id); if (n + k <= cap) { F.eq.push(id); n += k; }
    }
  }
  const mastered = (c, id) => (c.fu.u[id] || 0) >= MASTER;
  const atShrine = g => /shrine|temple|altar|chapel|sanctum|monastery|pagoda/i.test(String((g && g.scene) || ''));
  const CATALYST = /fusion catalyst|harmony pill/i;
  function hasCatalyst(c) { return CATALYST.test(String(c.inv || '')); }
  /* Can c fuse ids a and b? Returns {ok, why, res} */
  function check(c, a, b, g) {
    g = g || (H().G && H().G());
    const w = (g && g.world) || worldOf();
    if (!a || !b || a === b) return { ok: false, why: 'Pick two different techniques.' };
    const A = get(c, a), B = get(c, b);
    if (!A || !B) return { ok: false, why: 'Pick two techniques this hero knows.' };
    const spell = !!(A.spell || B.spell);
    if (spell && !(A.spell && B.spell)) return { ok: false, why: 'Spells fuse with spells, techniques with techniques.' };
    const res = spell ? fuseSpell(A, B, w) : fuseTech(A, B, w);
    if (!res) return { ok: false, why: A.n + ' and ' + B.n + ' have no synergy (no tag in common and no kindred elements), so they would only fizzle.' };
    const have = spell ? c.fu.fs[res.id] : c.fu.fz[res.id];
    if (have) return { ok: false, why: 'Already fused: ' + have.n + '.', res };
    if (spell) {
      if (!fusionWizard(c)) return { ok: false, why: 'Only a School of Fusion wizard (2nd level and up) can weave spells together.', res };
      const nW = spellCount(A) + spellCount(B);
      if (nW >= 4 && (+c.level || 1) < 14) return { ok: false, why: 'Weaving two woven spells together (four spells in one) opens at 14th level.', res };
      if (nW === 3 && (+c.level || 1) < 10) return { ok: false, why: 'Weaving a third spell into a woven spell opens at 10th level.', res };
      if (Object.keys(c.fu.fs).length >= weaveMax(c)) return { ok: false, why: 'Room for ' + weaveMax(c) + ' woven spell' + (weaveMax(c) > 1 ? 's' : '') + ' at this level (one more at 6th, 10th, 14th and 18th).', res };
    } else {
      const miss = [A, B].filter(t => !mastered(c, t.id) && t.tier === 1);
      if (miss.length) return { ok: false, why: 'Use ' + miss.map(t => t.n + ' (' + (c.fu.u[t.id] || 0) + '/' + MASTER + ')').join(' and ') + ' a few more times first.', res };
    }
    if (res.tier >= 3 && !atShrine(g) && !hasCatalyst(c)) return { ok: false, why: 'A fusion this deep needs a shrine, or a ' + (w === 'P' ? 'Harmony pill' : 'Fusion catalyst') + ' (craftable).', res, needShrine: true };
    if (g && (g.init || []).length) return { ok: false, why: 'Not in the middle of a fight. Fuse once this one is over.', res };
    return { ok: true, res, usesCatalyst: res.tier >= 3 && !atShrine(g) };
  }
  function fuse(c, a, b) {
    const k = check(c, a, b); if (!k.ok) return k;
    const res = k.res;
    if (k.usesCatalyst) { const H0 = H(); const parts = String(c.inv || '').split(/;\s*/); const i = parts.findIndex(x => CATALYST.test(x)); if (i >= 0) { const m = parts[i].match(/[×x]\s*(\d+)\s*$/); if (m && +m[1] > 1) parts[i] = parts[i].replace(/[×x]\s*\d+\s*$/, '×' + (+m[1] - 1)); else parts.splice(i, 1); c.inv = H0.invNorm ? H0.invNorm(parts.join('; ')) : parts.join('; '); } }
    (res.spell ? c.fu.fs : c.fu.fz)[res.id] = res;
    c.fu.u[res.id] = c.fu.u[res.id] || 0;
    // the cost: the fused technique takes the slots of the two it came from
    if (!res.spell) c.fu.eq = c.fu.eq.filter(id => !res.from.includes(id));
    if (!res.spell && cost(c, res.id) <= slots(c)) { while (c.fu.eq.length && used(c) + cost(c, res.id) > slots(c)) c.fu.eq.pop(); c.fu.eq.unshift(res.id); }
    record(c, res);
    return { ok: true, res };
  }
  function autoFuse(c, w) {
    const ids = c.fu.k.filter(id => mastered(c, id));
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
      const k = check(c, ids[i], ids[j]); if (k.ok && k.res.tier < 3) { fuse(c, ids[i], ids[j]); autoSlot(c); return; }
    }
  }

  /* ---------- discovered fusions: the Codex ---------- */
  const LS = 'goc-fusions';
  function book() { try { return JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch (e) { return {}; } }
  function record(c, res) {
    const at = Date.now(), from = res.from.map(id => (get(c, id) || { n: id }).n);
    const e = { n: res.n, from, tier: res.tier, w: res.w, kind: res.kind, spell: !!res.spell, legend: !!res.legend, count: res.count || 0, hero: c.name, at }; // Claude Duet, 2026-12-23: count = spells woven in
    try { const b = book(); if (!b[res.n]) { b[res.n] = e; localStorage.setItem(LS, JSON.stringify(b)); } } catch (e2) {}
    try { const P = W.gocProfile && W.gocProfile.data; if (P) { P.fu = P.fu || {}; if (!P.fu[res.n]) P.fu[res.n] = e; } } catch (e3) {}
    try { W.dispatchEvent(new CustomEvent('goc:fusion', { detail: e })); } catch (e4) {}
  }
  function discovered(P) { return Object.assign({}, book(), (P && P.fu) || {}); }

  /* ---------- words ---------- */
  /* O is the target: "it" for one foe, "them" for every foe, "the nearest foe" for a heal or ward (which has no target of its own). */
  const RIDER = { slow: 'slows O', stun: 'can stun O', blind: 'blinds O', push: 'knocks O back', mark: 'marks O for the party', fear: 'frightens O', adv: 'gives your next attack advantage' };
  const RIDER_F = Object.assign({}, RIDER, { adv: 'opens the way for the next blow' });
  const riders = (t, R) => { const o = t.kind === 'aoe' ? 'them' : (t.kind === 'heal' || t.kind === 'ward') ? 'the nearest foe' : 'it'; return t.rider.map(x => R[x]).filter(Boolean).map(w => w.replace('O', o)); };
  function effText(t, c) {
    const dn = scaled(t.dice, c), r = riders(t, RIDER);
    const base = t.kind === 'hit' ? dn + ' ' + t.type + ' to one foe' : t.kind === 'aoe' ? dn + ' ' + t.type + ' to every foe (save for half)' : t.kind === 'drain' ? dn + ' ' + t.type + ' to one foe, and you heal half' : t.kind === 'heal' ? 'heals the most hurt ally ' + dn : 'shields you: regain ' + dn;
    return base + (r.length ? '; ' + r.join(', ') : '') + '.';
  }
  function scaled(dice, c) { const d = dieOf(dice); return (d.n + Math.floor((lvOf(c) - 1) / 5)) + 'd' + d.f; }
  function sheetLine(c) {
    try {
      const L = c && c.fu ? [...(c.fu.eq || []), ...Object.keys(c.fu.fs || {})] : [];
      if (!L.length) return '';
      return '; TECHNIQUES (each once a fight): ' + L.map(id => { const t = get(c, id); return t ? t.n + (t.tier > 1 ? ' [fused]' : '') + ' (' + effText(t, c).replace(/\.$/, '') + ')' : ''; }).filter(Boolean).join(', ');
    } catch (e) { return ''; }
  }

  /* ---------- in a fight (no-AI Table DM) ----------
     ctx: { c (the parsed sheet), living() -> foes still up, chars, dice, tools, lines, changes, fx (this fight), rnd (this round), mod, prof, sg, slotsLeft, spendSlot, reach(t) -> foes this technique can reach (app/rows.js) }
     Uses one slotted technique (or woven spell) a turn, each once a fight. Counts uses on the real hero (g.chars). */
  const PEND = {};
  /* Put pending fight edits (use counts, techniques learned by insight) on the game's current characters. Returns true if any changed. */
  function keep(g) {
    let any = false;
    for (const c of (g && g.chars) || []) {
      const pd = PEND[c.name]; if (!pd) continue; delete PEND[c.name];
      const F = c.fu && typeof c.fu === 'object' ? c.fu : (c.fu = {}); F.u = F.u && typeof F.u === 'object' ? F.u : {}; F.k = Array.isArray(F.k) ? F.k : [];
      for (const id in pd.u) F.u[id] = Math.max(F.u[id] || 0, pd.u[id]);
      for (const id of pd.k) if (!F.k.includes(id)) F.k.push(id);
      any = true;
    }
    return any;
  }
  async function turn(ctx) {
    try {
      const g = H().G && H().G(); if (!g) return;
      const c = ctx.c, real = (g.chars || []).find(x => x.name === c.name); if (!real) return;
      ensure(real, g.world);
      const F = real.fu, n = c.name, fx = ctx.fx, foes = ctx.living();
      const pool0 = [...F.eq, ...Object.keys(F.fs)];
      if (!foes.length || !pool0.length) return;
      const rnd = ctx.rnd || {}; if (rnd[n + ':fu']) return;
      /* Claude Duet, 2026-12-26 (80% tuning): techniques and woven spells are a free extra each turn, so a hero now gets one a fight, two
         from 5th level and three from 11th. Fresh testers at 1st-2nd level saw foes die before they could act from free Ricochet and
         Static Field damage, and never dropped below full hit points. */
      const fuCap = 1 + ((c.level | 0) >= 11 ? 2 : (c.level | 0) >= 5 ? 1 : 0);
      if ((fx[n + ':fuN'] || 0) >= fuCap) return;
      const hurt = (ctx.chars || []).filter(x => x.hp > 0 && x.hp < (x.max || x.maxhp || x.hp) * 0.5).sort((a, b) => a.hp - b.hp)[0];
      /* Claude Duet, 2026-12-26 (80% tuning, Jonathan's "Try all balance fixes"): a healing technique (Rebirth Ember, Field Dressing and the
         rest) heals once a rest, not once every fight; fresh tester 2's Rebirth Ember healed 5-6 every fight. */
      const healSpent = ctx.useCount && ctx.useCount(c, 'fuheal') >= 1;
      const ready = pool0.map(id => get(real, id)).filter(t => t && !fx[n + ':fu:' + t.id] && !(t.kind === 'heal' && healSpent) && (!t.spell || t.lvl === 0 || !ctx.slotsLeft || ctx.slotsLeft(c) >= 2));
      if (!ready.length) return;
      const score = t => t.kind === 'heal' ? (hurt ? 9 : -1) : t.kind === 'ward' ? (c.hp < (c.max || c.maxhp || 99) * .6 ? 7 : -1) : t.kind === 'aoe' ? (foes.length > 1 ? 6 + foes.length : 3) : t.kind === 'drain' ? (c.hp < (c.max || 99) ? 5 : 4) : 4;
      const t = ready.sort((a, b) => score(b) - score(a) || (b.tier - a.tier))[0];
      if (score(t) < 0) return;
      // Claude Duet, 2026-12-21 (rows): a single-target technique reaches like the hero does (melee: the front row only)
      const reach = ctx.reach ? (ctx.reach(t) || []) : foes;
      if (!/^(heal|ward|aoe)$/.test(t.kind) && !reach.length) return;
      fx[n + ':fu:' + t.id] = true; rnd[n + ':fu'] = true; fx[n + ':fuN'] = (fx[n + ':fuN'] || 0) + 1;
      if (t.spell && t.lvl > 0 && ctx.spendSlot) ctx.spendSlot(c);
      F.u[t.id] = (F.u[t.id] || 0) + 1;
      /* Claude Duet, 2026-12-21 (playtest): use counts stayed at 1 and "has mastered" showed twice. The game copy is reloaded
         from storage while the DM works, so these edits were lost. Keep them as pending notes; keep() puts them on the saved copy. */
      const pd = PEND[c.name] || (PEND[c.name] = { u: {}, k: [] }); pd.u[t.id] = Math.max(pd.u[t.id] || 0, F.u[t.id]);
      const s = c.stats || {}, md = ctx.mod, best = Math.max(md(s.str), md(s.dex), md(s.int), md(s.wis), md(s.cha));
      const dn = scaled(t.dice, c), label = n + ' ' + t.n, rid = riders(t, RIDER_F);
      const heal = async (who, d) => { const max = who.max || who.maxhp || who.hp; const r = await ctx.dice(ctx.tools, d + ctx.sg(Math.max(0, best)), label); const now = Math.min(max, who.hp + Math.max(1, r.total)); const got = now - who.hp; if (got > 0) { ctx.changes.push({ who: who.name, hp: got }); who.hp = now; } return got; };
      const tag = (t.tier > 1 ? '✨ ' : '') + (t.spell ? 'weaves ' : 'uses ');
      /* Claude Duet, 2026-12-24 (polish pass, fresh tester): "I tapped Roll for my attack and the log says Vesk uses Rad Burst".
         A slotted technique fires by itself on top of the attack, so for the player's own hero the line now says it's a bonus move. */
      const pre = c.human || real.human || (real.ctrl && real.ctrl !== 'ai') ? 'Bonus move: ' : '';
      if (t.kind === 'heal' && ctx.useOne) ctx.useOne(c, 'fuheal');
      if (t.kind === 'heal') { const got = await heal(hurt || c, dn); ctx.lines.push(pre + n + ' ' + tag + t.n + ': ' + (hurt || c).name + ' regains ' + got + ' hit points.'); }
      else if (t.kind === 'ward') { const got = await heal(c, dn); ctx.lines.push(pre + n + ' ' + tag + t.n + (got ? ' and steadies, regaining ' + got + ' hit points' : '') + (rid.length ? '; it ' + rid.join(' and ') : '') + '.'); }
      else if (t.kind === 'aoe') {
        const dmg = await ctx.dice(ctx.tools, dn, label), dc = 8 + ctx.prof(c.level) + Math.max(0, best), hit = [];
        const failed = new Set();
        /* Claude Duet, 2026-12-21 (playtest): a foe that makes its save takes half and shrugs off the rider ("takes 0 ... It frightens them" read wrong). */
        for (const m of foes) { const sv = await ctx.dice(ctx.tools, '1d20' + ctx.sg(md(m.dex || 10)), m.name + ' save'); const ok = sv.total >= dc, dealt = ok ? Math.floor(dmg.total / 2) : dmg.total; if (!ok) failed.add(m); m.hp -= dealt; hit.push({ m: m.name, d: dealt }); }
        /* Claude Duet, 2026-12-20 (playtest): "Static Field (lightning): Scrapcrab 1. It slows them." Say the damage, and slow only the foes still up (the fight already says who drops). */
        /* Claude Duet, 2026-12-24 (playtest round 9): Turn the Dead frightened Scrap Drones and Rift Goblins. Its holy light still
           burns every foe in the area, but only the dead and fiends are turned (frightened). */
        const deadOnly = /\bturn the dead\b/i.test(t.n);
        const deadish = m => /\b(undead|fiend)\b/i.test((String(m.raw || '').match(/^\*?(?:tiny|small|medium|large|huge|gargantuan)[^\n,]*,/im) || [''])[0]) || /\b(undead|ghosts?|zombies?|skeletons?|wraiths?|lich|ghouls?|revenants?|mumm(?:y|ies)|vampires?|spect(?:er|re)s?|wights?|banshees?|shades?|phantoms?|demons?|devils?|fiends?|corpses?)\b/i.test(String(m.name || '') + ' ' + String(m.lore || ''));
        const upF = foes.filter(m => m.hp > 0 && failed.has(m) && (!deadOnly || deadish(m))), who2 = upF.length === 1 ? upF[0].name : upF.length === foes.length ? 'them' : upF.map(m => m.name).join(' and ');
        const and = L => L.length > 1 ? L.slice(0, -1).join(', ') + ' and ' + L[L.length - 1] : L[0];
        const grp = []; for (const h of hit) { const gg = grp.find(x => x.d === h.d); if (gg) gg.n.push(h.m); else grp.push({ d: h.d, n: [h.m] }); }
        const hl = and(grp.map(x => x.d > 0 ? and(x.n) + (x.n.length > 1 ? ' take ' + x.d + ' ' + t.type + ' damage each' : ' takes ' + x.d + ' ' + t.type + ' damage') : and(x.n) + (x.n.length > 1 ? ' shrug it off' : ' shrugs it off')));
        ctx.lines.push(pre + n + ' ' + tag + t.n + ': ' + hl + (rid.length && upF.length ? '. It ' + rid.map(x => x.replace(/\bthem\b/, who2)).join(' and ') : '') + '.');
      } else {
        const m = reach.slice().sort((a, b) => a.hp - b.hp)[0];
        const atk = await ctx.dice(ctx.tools, '1d20' + ctx.sg(ctx.prof(c.level) + best), label + ' attack');
        if (atk.total >= (+m.ac || 12)) {
          const dmg = await ctx.dice(ctx.tools, dn + ctx.sg(Math.max(0, best)), label); m.hp -= dmg.total;
          let tail = '';
          if (t.kind === 'drain') { const half = Math.max(1, Math.floor(dmg.total / 2)), max = c.max || c.maxhp || c.hp, now = Math.min(max, c.hp + half); if (now > c.hp) { ctx.changes.push({ who: n, hp: now - c.hp }); tail = ', and ' + n + ' drinks in ' + (now - c.hp) + ' hit points'; c.hp = now; } }
          ctx.lines.push(pre + n + ' ' + tag + t.n + ' on ' + m.name + ' for ' + dmg.total + ' ' + t.type + tail + (rid.length && m.hp > 0 ? ' and ' + rid.join(' and ') : '') + '.'); // "for 5 bludgeoning and can stun it"
        } else ctx.lines.push(pre + n + ' ' + tag + t.n + ', but ' + m.name + ' slips it.');
      }
      if ((F.u[t.id] || 0) === MASTER && t.tier === 1) ctx.lines.push(n + ' has mastered ' + t.n + ': it can be fused now.');
      // an insight: using a technique can teach a related one
      if (t.tier === 1 && !t.spell && Math.random() < 0.12) { const nt = learnOne(real, g.world === 'P' ? 'P' : 'T', Math.random, t.tags[Math.floor(Math.random() * t.tags.length)]); if (nt) { (PEND[c.name] || (PEND[c.name] = { u: {}, k: [] })).k.push(nt.id); } if (nt) ctx.lines.push('Insight: using ' + t.n + ' teaches ' + n + ' a new technique, ' + nt.n + '.'); }
    } catch (e) { /* never break a fight */ }
  }

  /* ---------- the sheet ---------- */
  const UI = { a: '', b: '', fusing: null, msg: '' };
  function heroNow() {
    const h = H(), g = h.G && h.G(); if (!g) return null;
    const mine = (g.chars || []).filter(x => x.ctrl === h.S.uid);
    const w = (document.getElementById('who') || {}).value || h.S.who;
    return mine.find(x => x.name === w) || mine.find(x => x.hero) || mine[0] || (g.chars || [])[0] || null;
  }
  function trainOffer(c, g) {
    const place = String(g.scene || ''), town = g.town && g.town.name;
    if (!place || (town && place !== town && !/town|village|city|market|camp|hold|depot|pavilion|hermitage|sect|lobby/i.test(place))) return null;
    if (c.fu.tr.includes(place)) return { place, done: true, L: [] };
    const r = rng(seeded(place + '|' + c.name)), known = new Set(c.fu.k), L = pool(c, g.world === 'P' ? 'P' : 'T').filter(t => !known.has(t.id));
    const out = []; while (out.length < 3 && L.length) out.push(L.splice(Math.floor(r() * L.length), 1)[0]);
    return { place, L: out };
  }
  const chip = t => `<span class="fuTag">${esc(t)}</span>`;
  function card(c, t, extra) {
    const u = c.fu.u[t.id] || 0, m = t.tier > 1 || t.spell || u >= MASTER;
    return `<div class="fuCard${t.tier > 1 ? ' fuX' : ''}${t.legend ? ' fuL' : ''}" data-fuid="${esc(t.id)}"><div class="fuTop"><b>${t.tier > 1 ? '✨ ' : t.spell ? '🔮 ' : ''}${esc(t.n)}</b>${t.tier > 1 ? ` <span class="tag">tier ${t.tier}</span>` : ''}<span class="fuU muted">${t.tier > 1 ? '' : m ? '★ mastered' : u + '/' + MASTER + ' uses'}</span></div>${!m ? `<div class="fuMb" role="progressbar" aria-valuenow="${u}" aria-valuemin="0" aria-valuemax="${MASTER}" aria-label="Uses toward mastery"><i style="width:${Math.round(100 * u / MASTER)}%"></i></div>` : ''}
      <div class="fuE">${esc(effText(t, c))}</div><div class="fuTags">${t.tags.map(chip).join('')}${t.from ? `<span class="muted fuFrom">from ${esc(t.from.map(id => (get(c, id) || { n: id }).n).join(' + '))}</span>` : ''}</div>${extra || ''}</div>`;
  }
  function html() {
    const h = H(), g = h.G && h.G(), c = heroNow();
    if (!g || !c) return '<h3 style="margin:0 0 6px">✨ Techniques</h3><p class="muted">Start or load a game to see your hero\'s techniques.</p>';
    const fresh = ensure(c, g.world);
    const F = c.fu, cap = slots(c), eq = new Set(F.eq);
    const known = F.k.map(id => TECH[id]).filter(Boolean), fz = Object.values(F.fz), fs = Object.values(F.fs);
    const all = [...fz, ...known];
    const sel = (id, v, L) => `<select id="${id}"><option value="">Choose…</option>${L.map(t => `<option value="${esc(t.id)}" ${v === t.id ? 'selected' : ''}>${esc(t.n)}${t.tier > 1 ? ' ✨' : t.spell ? '' : (F.u[t.id] || 0) >= MASTER ? ' ★' : ' (' + (F.u[t.id] || 0) + '/' + MASTER + ')'}</option>`).join('')}</select>`;
    const isSpell = /^s:|^x:s:/.test(UI.a || '') || /^s:|^x:s:/.test(UI.b || '');
    const k = UI.a && UI.b ? check(c, UI.a, UI.b, g) : null;
    const known0 = k && k.res && (k.ok || discovered(W.gocProfile && W.gocProfile.data)[k.res.n] || k.res.spell);
    const prev = k && k.res ? (known0 ? card(c, k.res, '') : `<div class="fuCard fuX"><div class="fuTop"><b>✨ ???</b> <span class="tag">tier ${k.res.tier}</span></div><div class="fuE muted">Something ${k.res.kind === 'aoe' ? 'that hits every foe' : k.res.kind === 'drain' ? 'that hurts and heals' : k.res.kind === 'heal' ? 'that heals' : k.res.kind === 'ward' ? 'that guards' : 'that strikes hard'}. Master both to find out.</div><div class="fuTags">${k.res.tags.map(chip).join('')}</div></div>`) : '';
    const tr = trainOffer(c, g);
    const spells = fusionWizard(c) ? spellsOf(c) : [];
    const spellAll = [...fs, ...spells];
    const eqHTML = F.eq.map(id => get(c, id)).filter(Boolean).map(t => card(c, t, `<button class="chip" data-fu="un" data-v="${esc(t.id)}">Take out</button>`)).join('') || '<p class="muted">Nothing slotted.</p>';
    return `<h3 style="margin:0 0 2px">✨ Techniques: ${esc(c.name)}</h3>
      <p class="muted fuSm" style="margin:0 0 8px">Slotted techniques are used in fights, each once a fight. Use one ${MASTER} times to master it; two mastered techniques that share a tag can be fused. A fused technique takes two slots.</p>
      <details class="skhint fuSm" style="margin:0 0 8px"><summary><b>💡 How to master techniques faster</b></summary><ul><li>Only slotted techniques get used in fights, so slot the ones you are still learning and swap mastered ones out.</li><li>A slotted technique is used at most once a fight, so many short fights master them as fast as long ones.</li><li>Two mastered techniques that share a tag can be fused; the preview shows ✨ ??? until you have mastered both.</li><li>Fusing two fused techniques away from a shrine uses a ${g.world === 'P' ? 'Harmony pill' : 'Fusion catalyst'}, which you can craft.</li></ul></details>
      ${fresh.length ? `<div class="card fuNew">New: ${fresh.map(t => '<b>' + esc(t.n) + '</b>').join(', ')}</div>` : ''}
      ${UI.msg ? `<div class="card fuNew">${UI.msg}</div>` : ''}
      <h4 class="fuH">Slotted <span class="muted">${used(c)} of ${cap} slots</span></h4>${eqHTML}
      <h4 class="fuH">🧪 Fuse two techniques</h4>
      <div class="fuPick">${sel('fuA', isSpell ? '' : UI.a, all)}<span class="fuPlus">+</span>${sel('fuB', isSpell ? '' : UI.b, all)}</div>
      ${k && !isSpell ? `${prev ? `<div class="fuPrev"><div class="muted fuSm">${k.ok ? 'This makes:' : 'Would make:'}</div>${prev}</div>` : ''}${k.ok ? `<button class="pri" data-fu="go">Fuse them${k.usesCatalyst ? ' (uses a ' + (g.world === 'P' ? 'Harmony pill' : 'Fusion catalyst') + ')' : ''}</button>` : `<p class="muted fuSm">${esc(k.why)}</p>`}` : ''}
      <div id="fuAnim"></div>
      ${fusionWizard(c) ? `<h4 class="fuH">🔮 School of Fusion: weave spells <span class="muted">${fs.length} of ${weaveMax(c)}</span></h4>
        <p class="muted fuSm" style="margin:0 0 6px">Two spells you know that share a tag (an element, healing, an area) become one woven spell, cast once a fight with a spell slot one level above the higher of the two (two cantrips take a 1st-level slot). At 10th level you can weave a third spell into a woven spell, and at 14th two woven spells into one: they hit harder (up to a 3rd- and 4th-level spell) and need a shrine or a ${g.world === 'P' ? 'Harmony pill' : 'Fusion catalyst'}.</p>
        <div class="fuPick">${sel('fuSA', isSpell ? UI.a : '', spellAll)}<span class="fuPlus">+</span>${sel('fuSB', isSpell ? UI.b : '', spellAll)}</div>
        ${k && isSpell ? `${prev ? `<div class="fuPrev">${prev}</div>` : ''}${k.ok ? '<button class="pri" data-fu="go">Weave them</button>' : `<p class="muted fuSm">${esc(k.why)}</p>`}` : ''}
        ${fs.map(t => card(c, t, '<div class="muted fuSm">Ready in every fight; needs no technique slot.</div>')).join('')}` : ''}
      <h4 class="fuH">Fused</h4>${fz.length ? fz.map(t => card(c, t, eq.has(t.id) ? '' : `<button class="chip" data-fu="eq" data-v="${esc(t.id)}">Slot it (2)</button>`)).join('') : '<p class="muted fuSm">None yet. Your discoveries go in the Codex.</p>'}
      ${tr ? `<h4 class="fuH">🏯 Train at ${esc(tr.place)}</h4>${tr.done ? '<p class="muted fuSm">You trained here already. Each place teaches once.</p>' : tr.L.map(t => card(c, t, `<button class="chip" data-fu="train" data-v="${esc(t.id)}">Learn this</button>`)).join('')}` : ''}
      <h4 class="fuH">Known <span class="muted">${known.length}</span></h4>${known.map(t => card(c, t, eq.has(t.id) ? '' : `<button class="chip" data-fu="eq" data-v="${esc(t.id)}">Slot it</button>`)).join('')}`;
  }
  function sheetEl() {
    let p = document.getElementById('fuPop');
    if (!p) { p = document.createElement('div'); p.id = 'fuPop'; document.body.appendChild(p); }
    return p;
  }
  function draw() {
    const p = sheetEl(), sc = p.querySelector('.fuSheet'), top = sc ? sc.scrollTop : 0;
    p.innerHTML = `<div class="qolback" data-fu="close"></div><div class="invsheet qolsheet fuSheet" role="dialog" aria-label="Techniques"><button class="chip qolx" data-fu="close" aria-label="Close">✕</button>${html()}</div>`;
    const s2 = p.querySelector('.fuSheet'); if (s2) s2.scrollTop = top;
  }
  function open() { UI.a = UI.b = UI.msg = ''; draw(); }
  function close() { const p = document.getElementById('fuPop'); if (p) p.innerHTML = ''; }
  async function save(c) { try { if (H().eqSave) await H().eqSave(c); } catch (e) {} }
  function animate(A, B, R) {
    // about 1.7 s: the two cards slide together, flash, and the new one rises (Jonathan: animations ~1.5-2 s, not overbearing)
    const el = document.getElementById('fuAnim'); if (!el) return Promise.resolve();
    el.innerHTML = `<div class="fuStage"><div class="fuMini fuLeft">${esc(A)}</div><div class="fuMini fuRight">${esc(B)}</div><div class="fuFlash"></div><div class="fuMini fuOut">✨ ${esc(R)}</div></div>`;
    return new Promise(r => setTimeout(r, 1750));
  }
  document.addEventListener('change', ev => {
    const t = ev.target; if (!t || !t.id || !/^fu(A|B|SA|SB)$/.test(t.id)) return;
    const spell = /^fuS/.test(t.id), v = t.value;
    if (/A$/.test(t.id)) UI.a = v; else UI.b = v;
    if (spell !== (/^s:|^x:s:/.test(UI.a || '') || /^s:|^x:s:/.test(UI.b || ''))) { if (/A$/.test(t.id)) UI.b = ''; else UI.a = ''; }
    UI.msg = ''; draw();
  });
  document.addEventListener('click', async ev => {
    const b = ev.target.closest && ev.target.closest('[data-fu]'); if (!b) return;
    const a = b.dataset.fu, v = b.dataset.v, c = heroNow();
    if (a === 'close') return close();
    if (a === 'open') return open();
    if (!c) return;
    ensure(c);
    if (a === 'un') { c.fu.eq = c.fu.eq.filter(x => x !== v); UI.msg = ''; await save(c); return draw(); }
    if (a === 'eq') {
      const k = cost(c, v), t = get(c, v);
      if (used(c) + k > slots(c)) { UI.msg = 'No room: ' + esc(t.n) + ' needs ' + k + ' slot' + (k > 1 ? 's' : '') + '. Take something out first.'; return draw(); }
      c.fu.eq.push(v); UI.msg = ''; await save(c); return draw();
    }
    if (a === 'train') {
      const g = H().G(), tr = trainOffer(c, g); if (!tr || tr.done || !tr.L.some(t => t.id === v)) return;
      c.fu.k.push(v); c.fu.tr.push(tr.place); if (used(c) + 1 <= slots(c)) c.fu.eq.push(v);
      UI.msg = 'Learned <b>' + esc(TECH[v].n) + '</b> at ' + esc(tr.place) + '.'; await save(c); return draw();
    }
    if (a === 'go') {
      if (UI.fusing) return;
      const A = get(c, UI.a), B = get(c, UI.b), k = check(c, UI.a, UI.b); if (!k.ok) return draw();
      UI.fusing = true; b.disabled = true;
      await animate(A.n, B.n, k.res.n);
      const r = fuse(c, UI.a, UI.b); UI.fusing = null;
      UI.msg = !r.ok ? esc(r.why || '') : r.res.spell ? `Wove <b>${esc(A.n)}</b> and <b>${esc(B.n)}</b> into <b>${esc(r.res.n)}</b>. It is ready in every fight and uses a spell slot.` : `${r.res.legend ? '🌟 A known pairing! ' : ''}Fused <b>${esc(A.n)}</b> and <b>${esc(B.n)}</b> into <b>${esc(r.res.n)}</b>.${c.fu.eq.includes(r.res.id) ? ' It is slotted.' : ' Make room to slot it (2 slots).'}`;
      UI.a = UI.b = ''; await save(c); draw(); const sh = document.querySelector('#fuPop .fuSheet'); if (sh) sh.scrollTop = 0; return;
    }
  });

  /* ---------- Codex tab (profile.js calls this) ---------- */
  const an = w => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w;
  function codexHTML(P) {
    const D = discovered(P), L = Object.values(D).sort((a, b) => (b.tier - a.tier) || a.n.localeCompare(b.n));
    const seen = new Set(L.map(e => e.n)), locked = LEGEND.filter(([, , n], i, A) => !seen.has(n) && A.findIndex(x => x[2] === n) === i);
    const row = e => `<div class="pfcxr"><span class="pfcxri">${e.spell ? '🔮' : e.legend ? '🌟' : '✨'}</span><div><b>${esc(e.n)}</b> <span class="tag">tier ${e.tier}</span><div class="muted pfsm">${esc((e.from || []).join(' + '))}${e.hero ? ' · first by ' + esc(e.hero) : ''}</div></div></div>`;
    return `<div class="card"><div class="pfgrid"><div class="pfbig"><b>${L.length}</b><span>Fusions found</span></div><div class="pfbig"><b>${L.filter(e => e.legend).length} / ${new Set(LEGEND.map(x => x[2])).size}</b><span>Known pairings</span></div></div>
      <p class="muted pfsm" style="margin-bottom:0">Every technique and spell your heroes have fused, in every run. The same two always make the same fusion, so a find here is a recipe for your next hero.</p></div>
      ${L.length ? `<div class="card pfcxl">${L.map(row).join('')}</div>` : '<div class="card"><p class="muted" style="margin:0">No fusions yet. Master two techniques that share a tag, then fuse them from ✨ Techniques.</p></div>'}
      ${locked.length ? `<h3 class="pfgh">🔒 Known pairings not found yet <span class="muted">${locked.length}</span></h3><div class="card pfcxl">${locked.map(([a, b, n, w]) => `<div class="pfcxr locked"><span class="pfcxri">🔒</span><div><b>??? ${'·'.repeat(Math.min(6, n.split(' ').length + 2))}</b><div class="muted pfsm">${w === 'T' ? 'Machine Age' : w === 'P' ? 'Primal Age' : 'Both ages'} · ${an(TECH[a] ? TECH[a].tags[0] : '')} technique with ${an(TECH[b] ? TECH[b].tags[0] : '')} one</div></div></div>`).join('')}</div>` : ''}`;
  }

  const css = document.createElement('style');
  css.textContent = `.fuSm{font-size:12.5px}.fuH{margin:12px 0 4px}.fuCard{border:1px solid var(--line,#2c3a40);border-radius:10px;padding:8px 10px;margin:6px 0;background:rgba(255,255,255,.02)}
  .fuCard.fuX{border-color:#c9a2ff;box-shadow:0 0 0 1px rgba(201,162,255,.25) inset}.fuCard.fuL{border-color:#f4c76a}.fuTop{display:flex;gap:6px;align-items:baseline;flex-wrap:wrap}.fuU{margin-left:auto;font-size:12px}.fuMb{height:5px;border-radius:99px;background:var(--line);overflow:hidden;margin:4px 0 2px}.fuMb i{display:block;height:100%;background:#c9a2ff}
  .fuE{font-size:13px;margin:3px 0}.fuTags{display:flex;gap:4px;flex-wrap:wrap;align-items:center}.fuTag{font-size:11px;padding:1px 7px;border-radius:9px;background:rgba(90,150,210,.16);border:1px solid rgba(90,150,210,.35)}
  .fuFrom{font-size:11.5px}.fuCard .chip{margin-top:6px}.fuPick{display:flex;gap:6px;align-items:center}.fuPick select{flex:1;min-width:0}.fuPlus{font-weight:700}.fuPrev{margin:6px 0}.fuNew{border-color:#c9a2ff}
  .fuStage{position:relative;height:74px;margin:8px 0;overflow:hidden}.fuMini{position:absolute;top:22px;padding:6px 10px;border-radius:9px;border:1px solid #9fd3ff;background:#13232b;color:#eaf6ff;font-size:13px;white-space:nowrap;max-width:46%;overflow:hidden;text-overflow:ellipsis}
  .fuLeft{left:0;animation:fuL 1.1s ease-in forwards}.fuRight{right:0;animation:fuR 1.1s ease-in forwards}.fuOut{left:50%;transform:translateX(-50%) scale(.4);opacity:0;border-color:#c9a2ff;max-width:90%;animation:fuO .7s 1s ease-out forwards}
  .fuFlash{position:absolute;left:50%;top:50%;width:10px;height:10px;margin:-5px;border-radius:50%;background:#e9d8ff;opacity:0;animation:fuF .5s .85s ease-out}
  @keyframes fuL{to{left:calc(50% - 60px);opacity:.2}}@keyframes fuR{to{right:calc(50% - 60px);opacity:.2}}@keyframes fuF{0%{opacity:.9;transform:scale(1)}100%{opacity:0;transform:scale(14)}}@keyframes fuO{to{opacity:1;transform:translateX(-50%) scale(1)}}
  @media (prefers-reduced-motion:reduce){.fuLeft,.fuRight,.fuOut,.fuFlash{animation-duration:.01s;animation-delay:0s}}`;
  (document.head || document.documentElement).appendChild(css);

  W.gocFusion = { TECH, LEGEND, keep, ensure, check, fuse, get, slots, used, turn, sheetLine, effText, codexHTML, discovered, open, close, fuseTech, fuseSpell, spellTech, spellsOf, fusionWizard, weaveMax, count: () => ALL.length, byWorld: w => ALL.filter(t => fitsWorld(t, w)).length };
})();
