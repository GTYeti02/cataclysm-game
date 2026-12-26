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
  const ENEMIES = ['Aberrations', 'Beasts', 'Celestials', 'Constructs', 'Dragons', 'Elementals', 'Fey', 'Fiends', 'Giants', 'Monstrosities', 'Oozes', 'Plants', 'Undead', 'Humanoids (people of any kind)'];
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
  /* Claude Duet, 2026-12-17 (hero choices, part 2): cantrips, 1st-level spells and starting gear picked at hero creation.
     SP: every spell a hero can pick, [short rules text, classes, age (T, P or both)]. ATK: attack cantrips, [die, type]. */
  const SP = {
    // cantrips
    'Acid Splash': ['Attack: 1d6 acid to one or two creatures standing together (Dex save).', 'Sorcerer Wizard Artificer'],
    'Chill Touch': ['Attack: 1d8 necrotic, 120 feet. The target can\u2019t regain hit points until your next turn.', 'Sorcerer Warlock Wizard'],
    'Dancing Lights': ['Up to four floating lights you can move.', 'Bard Sorcerer Wizard'],
    'Druidcraft': ['Small nature tricks: predict the weather, make a flower bloom.', 'Druid'],
    'Eldritch Blast': ['Attack: 1d10 force beam, 120 feet. More beams at 5th, 11th and 17th level.', 'Warlock'],
    'Fire Bolt': ['Attack: 1d10 fire, 120 feet.', 'Sorcerer Wizard Artificer'],
    'Guidance': ['A touched ally adds 1d4 to one ability check.', 'Cleric Druid'],
    'Light': ['An object shines like a torch for an hour.', 'Bard Cleric Sorcerer Wizard Artificer'],
    'Mage Hand': ['A floating hand that can lift 10 pounds.', 'Bard Sorcerer Warlock Wizard Artificer'],
    'Mending': ['Repairs a small break or tear.', 'Bard Cleric Druid Sorcerer Wizard Artificer'],
    'Message': ['Whisper to a creature 120 feet away; it can answer.', 'Bard Sorcerer Wizard Artificer'],
    'Minor Illusion': ['A sound or a small still image.', 'Bard Sorcerer Warlock Wizard'],
    'Poison Spray': ['Attack: 1d12 poison, 10 feet (Con save).', 'Druid Sorcerer Warlock Wizard Artificer'],
    'Prestidigitation': ['Small magic tricks: clean, warm, flavor, spark.', 'Bard Sorcerer Warlock Wizard Artificer'],
    'Produce Flame': ['Attack: 1d8 fire, thrown 30 feet. Also a light in your hand.', 'Druid'],
    'Ray of Frost': ['Attack: 1d8 cold, 60 feet. Slows the target 10 feet.', 'Sorcerer Wizard Artificer'],
    'Resistance': ['A touched ally adds 1d4 to one saving throw.', 'Cleric Druid'],
    'Sacred Flame': ['Attack: 1d8 radiant, 60 feet (Dex save, cover doesn\u2019t help).', 'Cleric'],
    'Shillelagh': ['Your club or staff hits with your Wisdom and deals 1d8.', 'Druid'],
    'Shocking Grasp': ['Attack: 1d8 lightning, touch. Advantage against metal armor; no reactions for the target.', 'Sorcerer Wizard Artificer'],
    'Spare the Dying': ['Stabilizes a dying creature you touch.', 'Cleric'],
    'Thaumaturgy': ['Booming voice, flickering flames, trembling ground.', 'Cleric'],
    'Thorn Whip': ['Attack: 1d6 piercing, 30 feet, and pull the target 10 feet.', 'Druid'],
    'True Strike': ['Advantage on your next attack against one target.', 'Bard Sorcerer Warlock Wizard'],
    'Vicious Mockery': ['Attack: 1d4 psychic (Wis save) and the target has disadvantage on its next attack.', 'Bard'],
    'Arcane Spark': ['Attack: 1d8 lightning, 60 feet. Advantage against metal armor.', 'Sorcerer Wizard Artificer'],
    'Chilling Breath': ['Attack: 1d6 cold in a 15-foot cone (Con save) and slows foes 10 feet.', 'Druid Sorcerer Warlock Wizard'],
    'Flicker': ['Bonus action: advantage on Stealth, and the first attack against you has disadvantage.', 'Bard Sorcerer Warlock Wizard'],
    'Soothe': ['A willing creature adds 1d4 to a Wisdom save and resists psychic damage.', 'Bard Cleric Druid'],
    'Static Touch': ['Attack: 1d10 lightning, touch. A construct loses its reactions.', 'Sorcerer Wizard Artificer', 'T'],
    'Ping': ['Learn where every construct, machine and implant within 60 feet is.', 'Bard Wizard Artificer', 'T'],
    'Qi Bolt': ['Attack: 1d10 force, 60 feet. A target with Qi Points loses 1.', 'Cleric Druid Sorcerer Warlock Wizard', 'P'],
    'Lotus Step': ['Bonus action: walk on water and jump twice as far this turn.', 'Bard Druid Sorcerer Wizard', 'P'],
    // 1st-level spells
    'Alarm': ['A ward that warns you when something enters an area.', 'Wizard'],
    'Animal Friendship': ['A beast becomes friendly to you for a day.', 'Bard'],
    'Armor of Agathys': ['5 temporary hit points; a creature that hits you takes 5 cold.', 'Warlock'],
    'Bane': ['Up to three foes subtract 1d4 from attacks and saves.', 'Bard'],
    'Burning Hands': ['Damage: 3d6 fire in a 15-foot cone (Dex save).', 'Sorcerer Wizard'],
    'Charm Person': ['A humanoid treats you as a friend for an hour.', 'Bard Sorcerer Warlock Wizard'],
    'Chromatic Orb': ['Damage: 3d8 of a type you choose, 90 feet.', 'Sorcerer Wizard'],
    'Color Spray': ['Blinds weak creatures for a round.', 'Sorcerer Wizard'],
    'Comprehend Languages': ['Understand any spoken or written language for an hour.', 'Bard Sorcerer Warlock Wizard'],
    'Cure Wounds': ['Heal: a touched creature regains 1d8 plus your modifier.', 'Bard Artificer'],
    'Detect Magic': ['Sense magic within 30 feet.', 'Bard Sorcerer Wizard Artificer'],
    'Disguise Self': ['Change how you look for an hour.', 'Bard Sorcerer Wizard Artificer'],
    'Dissonant Whispers': ['Damage: 3d6 psychic (Wis save); the target runs from you.', 'Bard'],
    'Expeditious Retreat': ['Dash as a bonus action for 10 minutes.', 'Sorcerer Warlock Wizard Artificer'],
    'Faerie Fire': ['Outlined creatures give advantage to attacks against them.', 'Bard Artificer'],
    'False Life': ['Gain 1d4 + 4 temporary hit points.', 'Sorcerer Wizard Artificer'],
    'Feather Fall': ['Up to five falling creatures drift down safely.', 'Bard Sorcerer Wizard Artificer'],
    'Find Familiar': ['A spirit animal that scouts and helps you.', 'Wizard'],
    'Fog Cloud': ['A 20-foot sphere of thick fog.', 'Sorcerer Wizard'],
    'Grease': ['Slippery ground; creatures there may fall prone.', 'Wizard Artificer'],
    'Healing Word': ['Heal: bonus action, a creature within 60 feet regains 1d4 plus your modifier.', 'Bard'],
    'Hellish Rebuke': ['Reaction: the creature that hurt you takes 2d10 fire (Dex save).', 'Warlock'],
    'Heroism': ['A touched ally is immune to fear and gains temporary hit points each turn.', 'Bard'],
    'Hex': ['Your hits on the cursed target deal an extra 1d6 necrotic.', 'Warlock'],
    'Hideous Laughter': ['A creature falls prone, laughing, and can\u2019t act (Wis save).', 'Bard Wizard'],
    'Identify': ['Learn what a magic item does.', 'Bard Wizard Artificer'],
    'Illusory Script': ['Write a message only chosen readers can see.', 'Bard Warlock Wizard'],
    'Jump': ['A creature\u2019s jump distance triples for a minute.', 'Sorcerer Wizard Artificer'],
    'Longstrider': ['A creature\u2019s speed rises by 10 feet for an hour.', 'Bard Wizard Artificer'],
    'Mage Armor': ['Your AC becomes 13 + Dex for 8 hours when you wear no armor.', 'Sorcerer Wizard'],
    'Magic Missile': ['Damage: three darts of 1d4 + 1 force that never miss.', 'Sorcerer Wizard'],
    'Protection from Evil and Good': ['Fiends, undead and others have disadvantage against one ally.', 'Warlock Wizard'],
    'Shield': ['Reaction: +5 AC until your next turn.', 'Sorcerer Wizard'],
    'Silent Image': ['A moving illusion up to 15 feet across.', 'Bard Sorcerer Wizard'],
    'Sleep': ['Puts 5d8 hit points of creatures to sleep.', 'Bard Sorcerer Wizard'],
    'Speak with Animals': ['Talk with beasts for 10 minutes.', 'Bard'],
    'Thunderwave': ['Damage: 2d8 thunder in a 15-foot cube and a push (Con save).', 'Bard Sorcerer Wizard'],
    'Unseen Servant': ['An invisible helper does simple chores.', 'Bard Warlock Wizard'],
    'Witch Bolt': ['Damage: 1d12 lightning, then 1d12 each turn you keep it up.', 'Sorcerer Warlock Wizard'],
    'Blazing Shield': ['Reaction: resist fire and burn attackers for 2d6.', 'Sorcerer Wizard'],
    'Earthen Grasp': ['A hand of earth restrains a creature and deals 1d6 a turn.', 'Wizard Artificer'],
    'Echoing Strike': ['Your next hit deals 1d6 thunder, and 1d6 more next turn.', 'Bard'],
    'Water Whip': ['Damage: 3d6 bludgeoning and pull or knock prone (Str save).', 'Sorcerer Wizard'],
    'Holo Decoy': ['A hologram of you draws attacks away.', 'Bard Sorcerer Wizard Artificer', 'T'],
    'Overclock': ['A touched machine or creature moves faster for a minute.', 'Sorcerer Wizard Artificer', 'T'],
    'Paper Talisman': ['A paper ward that blocks one spell or curse.', 'Wizard', 'P']
  };
  const CANTRIP_NAMES = ['Acid Splash', 'Chill Touch', 'Dancing Lights', 'Druidcraft', 'Eldritch Blast', 'Fire Bolt', 'Guidance', 'Light', 'Mage Hand', 'Mending', 'Message', 'Minor Illusion', 'Poison Spray', 'Prestidigitation', 'Produce Flame', 'Ray of Frost', 'Resistance', 'Sacred Flame', 'Shillelagh', 'Shocking Grasp', 'Spare the Dying', 'Thaumaturgy', 'Thorn Whip', 'True Strike', 'Vicious Mockery', 'Arcane Spark', 'Chilling Breath', 'Flicker', 'Soothe', 'Static Touch', 'Ping', 'Qi Bolt', 'Lotus Step'];
  const ATK = { 'Eldritch Blast': ['d10', 'force'], 'Fire Bolt': ['d10', 'fire'], 'Static Touch': ['d10', 'lightning'], 'Qi Bolt': ['d10', 'force'], 'Poison Spray': ['d12', 'poison'], 'Ray of Frost': ['d8', 'cold'], 'Chill Touch': ['d8', 'necrotic'], 'Shocking Grasp': ['d8', 'lightning'], 'Sacred Flame': ['d8', 'radiant'], 'Produce Flame': ['d8', 'fire'], 'Arcane Spark': ['d8', 'lightning'], 'Acid Splash': ['d6', 'acid'], 'Thorn Whip': ['d6', 'piercing'], 'Chilling Breath': ['d6', 'cold'], 'Vicious Mockery': ['d4', 'psychic'] };
  /* 1st-level damage spells: what a 1st- or 2nd-level caster opens a fight with. */
  const SP1DMG = { 'Chromatic Orb': '3d8', 'Magic Missile': '3d4+3', 'Burning Hands': '3d6', 'Water Whip': '3d6', 'Thunderwave': '2d8', 'Witch Bolt': '1d12', 'Dissonant Whispers': '3d6' };
  const CANTRIP_N = { Bard: 2, Cleric: 3, Druid: 2, Sorcerer: 4, Warlock: 2, Wizard: 3, Artificer: 2 };
  const SPELL1_N = { Bard: 4, Sorcerer: 2, Warlock: 2, Wizard: 6 };
  const spList = (w, cls, cantrip) => Object.keys(SP).filter(n => CANTRIP_NAMES.includes(n) === !!cantrip && SP[n][1].split(' ').includes(cls) && (!SP[n][2] || SP[n][2] === w)).map(n => [n, SP[n][0]]);
  /* What the random fill (companions, quick heroes) picks first, so an auto hero can still fight and heal. */
  const SP_PREF = { cantrips: { Bard: [['Vicious Mockery']], Cleric: [['Sacred Flame', 'Qi Bolt']], Druid: [['Produce Flame', 'Thorn Whip', 'Poison Spray', 'Chilling Breath', 'Qi Bolt']], Sorcerer: [['Fire Bolt', 'Ray of Frost', 'Arcane Spark', 'Static Touch', 'Qi Bolt']], Warlock: [['Eldritch Blast']], Wizard: [['Fire Bolt', 'Ray of Frost', 'Arcane Spark', 'Static Touch', 'Qi Bolt']], Artificer: [['Fire Bolt', 'Ray of Frost', 'Arcane Spark', 'Static Touch']] },
    spells1: { Bard: [['Healing Word', 'Cure Wounds'], ['Dissonant Whispers', 'Thunderwave']], Sorcerer: [['Mage Armor'], ['Chromatic Orb', 'Magic Missile', 'Burning Hands']], Warlock: [['Hex']], Wizard: [['Mage Armor'], ['Chromatic Orb', 'Magic Missile', 'Burning Hands'], ['Shield']] } };
  /* Starting gear (a)/(b) picks. Each option: [name, text, patch]; patch rm lists kit keys to drop, add lists [key, stats] to add.
     ac marks a pick that can change armor or shield, so the hero's starting AC is worked out from the kit. */
  const GEAR = {
    Barbarian: [{ id: 'gw', label: 'Starting weapon', opts: [['Greataxe', '1d12 slashing, heavy.', {}], ['Greatsword', '2d6 slashing, heavy.', { rm: ['greataxe'], add: [['greatsword', '2d6 slashing, heavy']] }], ['Maul', '2d6 bludgeoning, heavy.', { rm: ['greataxe'], add: [['maul', '2d6 bludgeoning, heavy']] }]] }],
    Bard: [{ id: 'gw', label: 'Starting weapon', opts: [['Rapier', '1d8 piercing, finesse.', {}], ['Longsword', '1d8 slashing, versatile 1d10.', { rm: ['rapier'], add: [['longsword', '1d8 slashing, versatile 1d10']] }]] }],
    Cleric: [{ id: 'garm', label: 'Starting armor', ac: 1, opts: [['Scale mail', 'AC 14 + Dex (max 2), with your shield +2.', {}], ['Leather armor', 'AC 11 + Dex, with your shield +2. Quieter, better for high Dex.', { rm: ['scale mail'], add: [['leather armor', 'AC 11 + Dex']] }]] },
      { id: 'grng', label: 'Second weapon', opts: [['Light crossbow', '1d8 piercing, range 80/320.', {}], ['Spear', '1d6 piercing, thrown 20/60.', { rm: ['light crossbow'], add: [['spear', '1d6 piercing, thrown 20/60, versatile 1d8']] }]] }],
    Druid: [{ id: 'gw', label: 'Starting weapon', opts: [['Scimitar', '1d6 slashing, finesse.', {}], ['Quarterstaff', '1d6 bludgeoning, versatile 1d8.', { rm: ['scimitar'], add: [['quarterstaff', '1d6, versatile 1d8']] }]] }],
    Fighter: [{ id: 'garm', label: 'Starting armor', ac: 1, opts: [['Chain mail', 'AC 16. Heavy: Stealth at disadvantage.', {}], ['Leather armor and longbow', 'AC 11 + Dex, and a longbow (1d8, 150/600). Best for a Dex fighter.', { rm: ['chain mail'], add: [['leather armor', 'AC 11 + Dex'], ['longbow', '1d8, 150/600, 20 arrows']] }]] },
      { id: 'gwpn', label: 'Starting weapons', ac: 1, opts: [['Longsword and shield', '1d8 slashing and +2 AC.', {}], ['Greatsword', '2d6 slashing, two hands, no shield.', { rm: ['longsword', 'shield'], add: [['greatsword', '2d6 slashing, heavy']] }], ['Two shortswords', '1d6 piercing each, for two-weapon fighting, no shield.', { rm: ['longsword', 'shield'], add: [['shortsword', '×2, 1d6 piercing, light']] }]] },
      { id: 'grng', label: 'Ranged or thrown', opts: [['Light crossbow', '1d8 piercing, range 80/320.', {}], ['Two handaxes', '1d6 slashing, thrown 20/60.', { rm: ['light crossbow'], add: [['handaxe', '×2, 1d6, thrown 20/60']] }]] }],
    Monk: [{ id: 'gw', label: 'Starting weapon', opts: [['Shortsword', '1d6 piercing.', {}], ['Spear', '1d6 piercing, thrown 20/60, versatile 1d8.', { rm: ['shortsword'], add: [['spear', '1d6 piercing, thrown 20/60, versatile 1d8']] }]] }],
    Paladin: [{ id: 'gwpn', label: 'Starting weapons', ac: 1, opts: [['Longsword and shield', '1d8 slashing and +2 AC.', {}], ['Greatsword', '2d6 slashing, two hands, no shield.', { rm: ['longsword', 'shield'], add: [['greatsword', '2d6 slashing, heavy']] }]] },
      { id: 'grng', label: 'Second weapon', opts: [['Five javelins', '1d6 piercing, thrown 30/120.', {}], ['Mace', '1d6 bludgeoning.', { rm: ['javelin'], add: [['mace', '1d6 bludgeoning']] }]] }],
    Ranger: [{ id: 'garm', label: 'Starting armor', ac: 1, opts: [['Scale mail', 'AC 14 + Dex (max 2). Stealth at disadvantage.', {}], ['Leather armor', 'AC 11 + Dex. Quiet, better for high Dex.', { rm: ['scale mail'], add: [['leather armor', 'AC 11 + Dex']] }]] }],
    Rogue: [{ id: 'gw', label: 'Starting weapon', opts: [['Rapier', '1d8 piercing, finesse.', {}], ['Shortsword', '1d6 piercing, finesse, light.', { rm: ['rapier'], add: [['shortsword', '1d6 piercing, finesse, light']] }]] }],
    Sorcerer: [{ id: 'grng', label: 'Starting weapon', opts: [['Light crossbow', '1d8 piercing, range 80/320.', {}], ['Quarterstaff', '1d6 bludgeoning, versatile 1d8.', { rm: ['light crossbow'], add: [['quarterstaff', '1d6, versatile 1d8']] }]] }],
    Warlock: [{ id: 'grng', label: 'Starting weapon', opts: [['Light crossbow', '1d8 piercing, range 80/320.', {}], ['Spear', '1d6 piercing, thrown 20/60.', { rm: ['light crossbow'], add: [['spear', '1d6 piercing, thrown 20/60, versatile 1d8']] }]] }],
    Wizard: [{ id: 'gw', label: 'Starting weapon', opts: [['Quarterstaff', '1d6 bludgeoning, versatile 1d8.', {}], ['Dagger', '1d4 piercing, finesse, thrown.', { rm: ['quarterstaff'], add: [['dagger', '1d4, finesse, thrown']] }]] }],
    'Sinful One': [{ id: 'garm', label: 'Starting armor', ac: 1, opts: [['Scale mail', 'AC 14 + Dex (max 2).', {}], ['Leather armor and shield', 'AC 11 + Dex, +2 for the shield.', { rm: ['scale mail'], add: [['leather armor', 'AC 11 + Dex'], ['shield', '+2 AC']] }]] },
      { id: 'gwpn', label: 'Starting weapons', opts: [['Longsword', '1d8 slashing, versatile 1d10.', {}], ['Two spears', '1d6 piercing each, thrown 20/60.', { rm: ['longsword'], add: [['spear', '×2, 1d6 piercing, thrown 20/60, versatile 1d8']] }]] },
      { id: 'gpack', label: 'Pack', opts: [["Priest's pack", 'Candles, alms box, incense, vestments, rations.', {}], ["Explorer's pack", 'Bedroll, rope, torches, rations, waterskin.', { rm: ["priest's pack"], add: [["explorer's pack"]] }]] }],
    Gorger: [{ id: 'garm', label: 'Starting armor', ac: 1, opts: [['Hide armor and shield', 'AC 12 + Dex (max 2), +2 for the shield.', {}], ['Scale mail', 'AC 14 + Dex (max 2), hands free for a big weapon.', { rm: ['hide armor', 'shield'], add: [['scale mail', 'AC 14 + Dex, max 2']] }]] },
      { id: 'gwpn', label: 'Starting weapon', opts: [['Battleaxe', '1d8 slashing, versatile 1d10.', {}], ['Two handaxes', '1d6 slashing, thrown 20/60.', { rm: ['battleaxe'], add: [['handaxe', '×2, 1d6, thrown 20/60']] }]] }],
    Cultivator: [{ id: 'gwpn', label: 'Starting weapon', opts: [['Quarterstaff', '1d6 bludgeoning, versatile 1d8.', {}], ['Longsword', '1d8 slashing, versatile 1d10.', { rm: ['quarterstaff'], add: [['longsword', '1d8 slashing, versatile 1d10']] }], ['Spear', '1d6 piercing, thrown 20/60.', { rm: ['quarterstaff'], add: [['spear', '1d6 piercing, thrown 20/60, versatile 1d8']] }]] },
      /* Claude Duet, 2026-12-18: the book's second pick (p_02c2_cultivator.md, Equipment) */
      { id: 'gpack', label: 'Pack', opts: [["Traveler's pack and a Qi Gathering Pill", 'Bedroll, rope, rations, and a pill that helps you gather qi.', {}], ['Sect robe and 10 spirit stones', 'Your sect\u2019s robe and a pouch of 10 low-grade spirit stones.', { rm: ["explorer's pack", 'Qi Gathering Pill', 'low-grade spirit stone ×5'], add: [['sect robe (common clothes)'], ['low-grade spirit stone ×10']] }]] }],
    /* Claude Duet, 2026-12-18: the Player's picks (t_02c2_player.md, Equipment) */
    Player: [{ id: 'gw', label: 'Starting weapons', opts: [['Shortsword and shortbow', '1d6 piercing each; the bow shoots 80/320.', {}], ['Two simple weapons: spear and handaxe', '1d6 each, both can be thrown 20/60.', { rm: ['shortsword', 'shortbow'], add: [['spear', '1d6 piercing, thrown 20/60, versatile 1d8'], ['handaxe', '1d6 slashing, thrown 20/60']] }]] },
      { id: 'garm', label: 'Starting armor', opts: [['Leather armor', 'AC 11 + Dex.', {}], ["Hunters' Guild jacket and E-rank license", 'Counts as leather armor (AC 11 + Dex), and the Guild knows your name.', { rm: ['leather armor'], add: [["Hunters' Guild jacket", 'AC 11 + Dex, counts as leather armor'], ['E-rank Hunter license']] }]] }],
    /* Claude Duet, 2026-12-18: the Artificer's weapon pick (two simple weapons) */
    Artificer: [{ id: 'gw', label: 'Starting weapons', opts: [['Light hammer and dagger', '1d4 each, both light and thrown.', {}], ['Handaxe and spear', '1d6 each, thrown 20/60.', { rm: ['light hammer', 'dagger'], add: [['handaxe', '1d6 slashing, thrown 20/60'], ['spear', '1d6 piercing, thrown 20/60, versatile 1d8']] }]] }]
  };
  /* Starting packs that fit each age (Claude Duet, 2026-12-19, Jonathan: "make starting equipment more catered to the feel
     of the game. Not standard starting equipment for dnd"). A D&D pack in a class kit opens into these items instead.
     Each item keeps the book item it is made from in brackets, so the crafting table's recipe for it is found
     (Waterskin, Tinderbox, Backpack ...): starting gear is gear you can make more of. Rations are food, not crafted. */
  const WPACK = {
    T: {
      base: ['Scav duffel (backpack)', 'Spark lighter (tinderbox)', 'Canteen (waterskin)', 'Jerky strips (rations) ×5'],
      "explorer's pack": ['Bedroll', 'Rope, hempen (50 feet)', 'Road flare (torch) ×3', 'Dented mess tin (mess kit)'],
      "dungeoneer's pack": ['Crowbar', 'Rope, hempen (50 feet)', 'Road flare (torch) ×3', 'Pitons ×5'],
      "priest's pack": ['Blanket', 'Candle ×5', 'Patched vestments (common clothes)', 'Prayer cards (paper) ×5'],
      "burglar's pack": ['Crowbar', 'Ball bearings', 'Hooded lantern', 'Oil (flask) ×2', 'Rope, hempen (50 feet)'],
      "scholar's pack": ['Notebook (paper) ×10', 'Ink', 'Candle ×5', 'Magnifying glass'],
      "entertainer's pack": ['Bedroll', 'Stage clothes (fine clothes)', 'Candle ×5', 'Disguise kit'],
      "diplomat's pack": ['Clean suit (fine clothes)', 'Notebook (paper) ×5', 'Ink', 'Lamp']
    },
    P: {
      base: ['Travel bundle (backpack)', 'Flint and steel (tinderbox)', 'Gourd canteen (waterskin)', 'Rice cakes (rations) ×5'],
      "explorer's pack": ['Reed mat (bedroll)', 'Rope, hempen (50 feet)', 'Pine torch (torch) ×3', 'Clay bowl and chopsticks (mess kit)'],
      "dungeoneer's pack": ['Iron pry bar (crowbar)', 'Rope, hempen (50 feet)', 'Pine torch (torch) ×3', 'Pitons ×5'],
      "priest's pack": ['Blanket', 'Incense stick (candle) ×5', 'Plain robe (common clothes)', 'Blank talisman paper (paper) ×5'],
      "burglar's pack": ['Iron pry bar (crowbar)', 'Ball bearings', 'Paper lantern (hooded lantern)', 'Oil (flask) ×2', 'Rope, hempen (50 feet)'],
      "scholar's pack": ['Bamboo slips (paper) ×10', 'Ink', 'Incense stick (candle) ×5', 'Calligrapher\u2019s brush (calligrapher\u2019s supplies)'],
      "entertainer's pack": ['Reed mat (bedroll)', 'Silk costume (fine clothes)', 'Incense stick (candle) ×5', 'Disguise kit'],
      "diplomat's pack": ['Silk robe (fine clothes)', 'Bamboo slips (paper) ×5', 'Ink', 'Lamp']
    }
  };
  /* Where the hero starts changes what is packed. tag: cold, hot, wet, toxic, dark (anything else: nothing extra).
     The random start sets it (window.gocStartTag, see NOTES.md); with no tag the kit is the plain one. */
  const CLIMATE = {
    T: { cold: ['Fur wraps (blanket)', 'Thermal layers (traveler\u2019s clothes)'], hot: ['Canteen (waterskin)', 'Sun hood (common clothes)'], wet: ['Tarp (tent)', 'Rubber boots (common clothes)'], toxic: ['Gas mask', 'Anti-radiation pill'], dark: ['Working flashlight', 'Road flare (torch) ×2'] },
    P: { cold: ['Quilted coat (blanket)', 'Fur-lined robe (traveler\u2019s clothes)'], hot: ['Gourd canteen (waterskin)', 'Bamboo hat (common clothes)'], wet: ['Oiled-paper umbrella (tent)', 'Straw cape (common clothes)'], toxic: ['Purification tablet ×2', 'Antitoxin'], dark: ['Paper lantern (hooded lantern)', 'Pine torch (torch) ×2'] }
  };
  const CLIMN = { cold: 'a cold start', hot: 'a hot, dry start', wet: 'a wet start', toxic: 'a poisoned or irradiated start', dark: 'a start underground' };
  function climateTag(t) { t = String(t || '').toLowerCase(); return /cold|snow|ice|frozen|frost|winter|tundra|mountain/.test(t) ? 'cold' : /hot|desert|sand|dune|ash|burn|dry/.test(t) ? 'hot' : /wet|swamp|marsh|bog|rain|river|coast|sea|lake|flood|tide/.test(t) ? 'wet' : /toxic|rad|poison|spore|plague|blight|chem/.test(t) ? 'toxic' : /dark|cave|under|tunnel|sewer|mine|deep|crypt/.test(t) ? 'dark' : ''; }
  /* The world kit: the class kit's packs opened into world items, then the start-area extras. List of strings. */
  function worldKit(w, list, tag) {
    const W = WPACK[w] || WPACK.T, out = [];
    let packed = false;
    for (const t of list) {
      const k = String(t).toLowerCase().replace(/\s*\(.*$/, '').trim();
      if (W[k]) { if (!packed) out.push(...W.base); packed = true; out.push(...W[k]); } else out.push(t);
    }
    const ct = climateTag(tag), C = (CLIMATE[w] || CLIMATE.T)[ct];
    if (C) out.push(...C);
    return out;
  }
  /* The class kit with the gear picks applied: [[key, stats], ...]. */
  function kit(cls, rc, base) {
    let K = (base || []).map(x => x.slice());
    for (const g of (GEAR[cls] || [])) {
      const o = g.opts.find(x => x[0] === (rc || {})[g.id]); const p = o && o[2]; if (!p) continue;
      if (p.rm) K = K.filter(x => !p.rm.includes(x[0]));
      if (p.add) K.push(...p.add.map(x => x.slice()));
    }
    return K;
  }
  /* Starting AC from the kit when a gear pick changed armor or shield; null otherwise (the class's usual AC stands). */
  const ARM = { 'chain mail': [16, 0], 'scale mail': [14, 2], 'leather armor': [11, 99], 'studded leather': [12, 99], 'hide armor': [12, 2] };
  function kitAC(cls, rc, base, dex) {
    if (!(GEAR[cls] || []).some(g => g.ac && (rc || {})[g.id] && g.opts[0][0] !== rc[g.id])) return null;
    const K = kit(cls, rc, base), a = K.find(x => ARM[x[0]]), dx = Math.floor(((+dex || 10) - 10) / 2);
    return (a ? ARM[a[0]][0] + Math.min(dx, ARM[a[0]][1]) : 10 + dx) + (K.some(x => x[0] === 'shield') ? 2 : 0);
  }
  /* The attack cantrip a caster uses in fights: the strongest attack cantrip picked, or '' when none was picked. */
  const dieN = d => +String(d).slice(1);
  function atkCantrip(c) {
    const L = ((c && c.rc) || {}).cantrips; if (!Array.isArray(L)) return '';
    return L.filter(n => ATK[n]).sort((a, b) => dieN(ATK[b][0]) - dieN(ATK[a][0]))[0] || '';
  }
  /* Does the hero know this spell? Heroes made before spell picks (no list) know their class's usual spells. */
  function knows(c, sp) { const rc = (c && c.rc) || {}, L = [...(Array.isArray(rc.spells1) ? rc.spells1 : []), ...(Array.isArray(rc.cantrips) ? rc.cantrips : [])]; return !Array.isArray(rc.spells1) || L.includes(sp); }
  /* The 1st-level damage spell a low-level caster opens with: [name, dice] or null. */
  const avg = e => { const m = String(e).match(/^(\d+)d(\d+)(?:\+(\d+))?/); return m ? m[1] * (+m[2] + 1) / 2 + (+m[3] || 0) : 0; };
  function sp1Dmg(c) { const L = ((c && c.rc) || {}).spells1; if (!Array.isArray(L)) return undefined; const n = L.filter(x => SP1DMG[x]).sort((a, b) => avg(SP1DMG[b]) - avg(SP1DMG[a]))[0]; return n ? [n, SP1DMG[n]] : null; }
  const o = (list, desc) => list.map(x => Array.isArray(x) ? { v: x[0], t: x[1] || '' } : { v: x, t: desc || '' });
  const SECTS = [
    ['Heavenly Sword Sect', 'Sword masters of the highest peak. Key ability Constitution. 3rd: all swords, Sword Wave, Flying Sword. Later: Sword Intent, Ten Thousand Swords, Sword Saint.'],
    ['Blood Moon Sect', 'Feared demonic arts. Key ability Constitution. 3rd: spend hit points as qi, Devouring Palm. Later: Demonic Aura, Heavenly Demon Form. Orthodox sects distrust you.'],
    ['Hundred Herbs Sect', 'Healers, alchemists and poisoners. Key ability Constitution. 3rd: Pill Furnace, Healing Needles. Later: Master Alchemist, Poison Needles, Divine Physician.'],
    ['Iron Bone Monastery', 'Body cultivators. Key ability Constitution. 3rd: more hit points, resist bludgeoning unarmored, Iron Body Rebuke. Later: Copper Skin, Golden Body.'],
    ['Myriad Beast Valley', 'You bond a spirit beast. Key ability Wisdom. 3rd: a spirit beast companion that shares your qi. Later: Beast Tongue, Beast Fusion, the beast tide.'],
    ['Pavilion of Heavenly Fortune', 'Fate readers and gamblers. Key ability Wisdom. 3rd: Insight, fate dice, Read the Threads. Later: Turn of Fortune, Cut the Thread.']
  ];
  const lang = (w, race) => ({ id: 'lang', grp: 'mine', label: 'Extra language', help: race + 's speak one other language of your choice.', opts: o(LANG[w] || LANG.T) });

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
      out.push({ id: 'prog', grp: 'mine', label: 'Original Programming: skill', help: 'Choose one skill. This was your original job.', opts: o(skills) });
      out.push({ id: 'progt', grp: 'mine', label: 'Original Programming: tool', help: 'Choose one tool you are proficient with.', opts: o(TOOLS) });
    }
    if (race === 'Vatborn') out.push({ id: 'vweap', grp: 'mine', label: 'Engineered Body: martial weapon', help: 'You are proficient with one martial weapon of your choice.', opts: o(MARTIAL) });
    if (race === 'Swarmkin') out.push({ id: 'size', grp: 'race', label: 'Size', help: 'Medium or Small, your choice.', opts: o([['Medium', ''], ['Small', 'Heavy weapons give you disadvantage.']]) });
    if (race === 'Surgeborn' && variant !== 'Unstable') out.push({ id: 'cantrip', grp: 'mine', label: 'Leaking Magic: cantrip', help: 'You know one cantrip of your choice from the sorcerer list.', opts: o(SORC_CANTRIPS) });
    if (race === 'Beastblood') out.push({ id: 'blood', grp: 'race', label: 'Bloodline', help: 'Choose your bloodline. It sets your ability bonuses.', opts: o(BLOODLINE.map(b => [b[0], b[1]])) });
    if (race === 'Wyrmblood') out.push({ id: 'elem', grp: 'race', label: 'Draconic Element', help: 'Choose an element. You have resistance to that damage type.', opts: o(ELEMENTS) });
    if (SUBRACE[race]) {
      out.push({ id: 'subrace', grp: 'race', label: 'Subrace', help: 'Your subrace sets your +1 ability bonus.', opts: o(SUBRACE[race].map(s => [s[0], s[1]])) });
      if (rc.subrace === 'High elf') out.push({ id: 'wcantrip', grp: 'mine', label: 'High elf cantrip', help: 'You know one cantrip of your choice from the wizard list (Intelligence).', opts: o(WIZ_CANTRIPS) });
    }
    if (race === 'Human' || LANG_RACES.includes(race) || /one other language of your choice/.test(opt.langText || '')) out.push(lang(w, race));
    const V = (VARS[w] || {})[race];
    if (V) {
      out.push({ id: 'variant', grp: 'race', def: 'None', label: 'Race variant (optional)', help: 'A variant replaces one trait of your race.', opts: [{ v: 'None', t: 'Keep every trait as written.' }, ...V.map(x => ({ v: x[0], t: 'Replaces ' + x[1] + '. ' + x[2] }))] });
      if (variant === 'Combat Chassis') out.push({ id: 'cweap', grp: 'mine', label: 'Combat Chassis: martial weapon', help: 'You are proficient with one martial weapon.', opts: o(MARTIAL) });
      if (variant === 'Thin Blood') out.push({ id: 'thin', grp: 'mine', n: 2, label: 'Thin Blood: two skills', help: 'You gain proficiency in two skills of your choice.', opts: o(skills) });
      if (variant === 'Unstable') out.push({ id: 'cantrip', grp: 'mine', label: 'Unstable: sorcerer cantrip', help: 'You know one sorcerer cantrip.', opts: o(SORC_CANTRIPS) });
    }
    // class
    if (cls === 'Fighter') out.push({ id: 'style', grp: 'class', label: 'Fighting Style', help: 'Fighters adopt a style of fighting at 1st level.', opts: o(STYLES) });
    if (cls === 'Player') out.push({ id: 'style', grp: 'class', label: "Hunter's Style", help: 'You adopt a combat style.', opts: o(STYLES.filter(s => ['Archery', 'Defense', 'Dueling', 'Two-Weapon Fighting'].includes(s[0]))) });
    if (cls === 'Ranger') {
      out.push({ id: 'foe', grp: 'class', label: 'Favored Enemy', help: 'Advantage on Survival checks to track them and on Intelligence checks to recall facts about them.', opts: o(ENEMIES) });
      out.push({ id: 'terrain', grp: 'class', label: 'Natural Explorer', help: 'Your favored terrain: travel and foraging there are easier for your group.', opts: o(TERRAIN) });
    }
    /* Claude Duet, 2026-12-18 (Jonathan: a "My choices" page with "the Cultivator sect and anything of that sort"). A Cultivator picks a sect when made; its features
       start at 3rd level (books/src/p_02c2_cultivator.md, a_p_01_sects.md), when the sect becomes the subclass. */
    if (cls === 'Cultivator') out.push({ id: 'sect', grp: 'class', label: 'Sect', help: 'The sect that trains you. Its powers start at 3rd level, when you become a full disciple.', opts: o(SECTS) });
    if (cls === 'Cultivator') out.push({ id: 'manual', grp: 'class', label: 'Technique manual', help: 'You start with a Mortal-grade technique manual of your choice.', opts: o(MORTAL) });
    if (cls === 'Rogue') out.push({ id: 'exp', grp: 'skills', n: 2, label: 'Expertise', help: 'Choose two of your skills (or thieves\u2019 tools). Your proficiency bonus is doubled for them.', opts: o([...(opt.has || []), "Thieves' tools"]) });
    // background
    /* Claude Duet, 2026-12-17: spells and starting gear (gear picks start on option (a), so they never block Next). */
    if (CANTRIP_N[cls]) { const cl = spList(w, cls, 1), need = /Cleric|Druid|Sorcerer|Warlock|Wizard/.test(cls) ? cl.map(x => x[0]).filter(x => ATK[x]) : null;
      out.push({ id: 'cantrips', grp: 'class', n: CANTRIP_N[cls], label: 'Cantrips', help: 'Spells you can cast at will.' + (need ? ' Pick at least one attack cantrip (it says Attack); in fights you use the strongest one.' : ''), opts: o(cl), pref: SP_PREF.cantrips[cls], need }); }
    if (SPELL1_N[cls]) out.push({ id: 'spells1', grp: 'class', n: SPELL1_N[cls], label: cls === 'Wizard' ? 'Spellbook: 1st-level spells' : '1st-level spells known', help: cls === 'Wizard' ? 'The spells written in your spellbook.' : 'The spells you know. You learn more as you level up.', opts: o(spList(w, cls, 0)), pref: SP_PREF.spells1[cls] });
    for (const g of (GEAR[cls] || [])) out.push({ id: g.id, grp: 'gear', label: g.label, help: 'Starting equipment: pick one.', def: g.opts[0][0], opts: o(g.opts.map(x => [x[0], x[1]])) });
    /* Claude Duet, 2026-12-18 (playtest): a background whose tools read "X or Y" (Outer Disciple) never asked which. */
    if (opt.bgTools && / or /.test(opt.bgTools)) out.push({ id: 'bgtool', grp: 'bg', label: opt.bg + ': tool', help: 'Your background gives one of these tools.', def: opt.bgTools.split(/,? or |, /)[0].trim().replace(/^./, c => c.toUpperCase()), opts: o(opt.bgTools.split(/,? or |, /).map(x => x.trim()).filter(Boolean).map(x => x[0].toUpperCase() + x.slice(1))) });
    if (opt.bg === 'Pit Fighter') out.push({ id: 'game', grp: 'bg', label: 'Pit Fighter: gaming set', help: 'One type of gaming set.', opts: o(GAMING) });
    // keep only picks that still exist in the list
    return out;
  }
  const val = (rc, d) => rc && rc[d.id];
  const ok1 = (rc, d) => { const v = val(rc, d); if (d.def && !v) return true; /* optional: no pick means the default (None, or gear option (a)) */ return d.n ? Array.isArray(v) && v.length === d.n && v.every(x => d.opts.some(y => y.v === x)) && (!d.need || v.some(x => d.need.includes(x))) : !!v && d.opts.some(y => y.v === v); };
  function missing(list, rc, grp) { return list.filter(d => (!grp || d.grp === grp) && !ok1(rc, d)); }
  function toggle(list, rc, id, v) {
    const d = list.find(x => x.id === id); if (!d) return rc;
    if (d.n) { const cur = Array.isArray(rc[id]) ? rc[id].slice() : []; const i = cur.indexOf(v); if (i >= 0) cur.splice(i, 1); else { cur.push(v); while (cur.length > d.n) cur.shift(); } rc[id] = cur; }
    else rc[id] = v;
    return rc;
  }
  /* Claude Duet, 2026-12-18 (Jonathan said yes to "a short line under each pick saying what it changes in play"):
     every option that has rules text shows it under its name, as a small card, so a player sees what a pick does before
     tapping it. Options with no text (skills, tools, languages) stay as chips. */
  function html(list, rc, grp, esc, attr, title, head) {
    attr = attr || 'hbch';
    const L = list.filter(d => d.grp === grp); if (!L.length) return '';
    return '<div class="card hbch" style="margin-top:8px"><b>' + esc(title || 'Your choices') + '</b>' + (head || '') + L.map(d => {
      const v = val(rc, d) || d.def || '', sel = x => d.n ? (Array.isArray(v) && v.includes(x)) : v === x;
      const picked = d.n ? (Array.isArray(v) ? v : []) : (v ? [v] : []);
      const cards = d.opts.length && d.opts.every(x => x.t), btn = x => 'data-' + attr + '="' + esc(d.id) + '" data-v="' + esc(x.v) + '" aria-pressed="' + sel(x.v) + '"';
      const info = cards ? [] : picked.map(p => (d.opts.find(x => x.v === p) || {}).t).filter(Boolean);
      return '<div style="margin-top:10px"><div><b>' + esc(d.label) + '</b>' + (ok1(rc, d) ? ' \u2713' : '') + ' <span class="muted" style="font-size:13px">' + esc(d.help) + (d.n ? ' (' + (picked.length) + '/' + d.n + ')' : '') + '</span></div>' +
        (cards ? '<div class="hbopts">' + d.opts.map(x => '<button class="hbopt ' + (sel(x.v) ? 'on' : '') + '" ' + btn(x) + '><b>' + (sel(x.v) ? '\u2713 ' : '') + esc(x.v) + '</b><small>' + esc(x.t) + '</small></button>').join('') + '</div>'
          : '<div class="row" style="gap:6px;flex-wrap:wrap;margin-top:4px">' + d.opts.map(x => '<button class="chip ' + (sel(x.v) ? 'on' : '') + '" ' + btn(x) + '>' + esc(x.v) + '</button>').join('') + '</div>') +
        (info.length ? '<div class="muted" style="font-size:13px;margin-top:4px">' + info.map(esc).join('<br>') + '</div>' : '') + '</div>';
    }).join('') + '</div>';
  }
  /* Claude Duet, 2026-12-18 (Jonathan said yes to "one button per class that fills My choices with good picks"):
     quick() fills every pick still open with a sound choice: the gear default, attack cantrips before utility ones,
     the 1st-level spells most players take, a style and sect that suit the class. Picks already made stay. */
  const QPREF = ['Defense', 'Archery', 'Iron Skin Art', 'Humanoids (people of any kind)', 'Forest',
    'Eldritch Blast', 'Fire Bolt', 'Sacred Flame', 'Toll the Dead', 'Vicious Mockery', 'Produce Flame', 'Qi Bolt', 'Static Touch', 'Ray of Frost', 'Shillelagh', 'Chill Touch',
    'Guidance', 'Mage Hand', 'Light', 'Prestidigitation', 'Minor Illusion', 'Thaumaturgy', 'Spare the Dying', 'Druidcraft', 'Message', 'Mending',
    'Shield', 'Magic Missile', 'Healing Word', 'Cure Wounds', 'Bless', 'Guiding Bolt', 'Hex', "Hunter's Mark", 'Sleep', 'Mage Armor', 'Faerie Fire', 'Thunderwave',
    'Burning Hands', 'Dissonant Whispers', 'Armor of Agathys', 'Hellish Rebuke', 'Shield of Faith', 'Command', 'Entangle', 'Goodberry', 'Chromatic Orb', 'Absorb Elements',
    'Detect Magic', 'Find Familiar', 'Feather Fall', 'Charm Person', 'Identify',
    'Perception', 'Stealth', 'Athletics', 'Insight', 'Survival', 'Investigation', 'Persuasion', 'Arcana', 'Medicine',
    "Thieves' tools", 'Herbalism kit', "Smith's tools", "Tinker's tools", 'Draconic', 'Elvish', 'Dwarvish', 'Celestial'];
  function quick(list, rc, grps, ctx) {
    rc = rc || {}; ctx = ctx || {};
    const rank = v => { const i = QPREF.indexOf(v); return i < 0 ? 999 : i; }, pri = ctx.pri || [];
    for (const d of list) {
      if (grps && !grps.includes(d.grp)) continue;
      if (ok1(rc, d)) continue;
      if (d.def) { rc[d.id] = d.def; continue; }
      if (d.id === 'variant') { rc.variant = 'None'; continue; }
      let order = d.opts.map((x, i) => [x.v, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(x => x[0]);
      if (d.id === 'style' && pri[0] === 'dex') order = ['Archery', ...order];
      if (d.id === 'sect') { const key = pri[0] === 'wis' ? 'Wisdom' : 'Constitution'; order = [...d.opts.filter(x => (x.t || '').includes('Key ability ' + key)).map(x => x.v), ...order]; }
      order = [...new Set(order)].filter(x => d.opts.some(y => y.v === x));
      /* skip what another pick already gives (a race cantrip, a language), unless nothing else is left */
      const taken = new Set(Object.entries(rc).filter(([k]) => k !== d.id).flatMap(([, v]) => Array.isArray(v) ? v : [v]));
      order = [...order.filter(x => !taken.has(x)), ...order.filter(x => taken.has(x))];
      if (d.n) {
        const pick = [];
        if (d.need) { const a = order.find(x => d.need.includes(x)); if (a) pick.push(a); }
        if (d.id === 'cantrips') { const atk = order.filter(x => ATK[x]), util = order.filter(x => !ATK[x]); order = [...atk.slice(0, Math.max(1, Math.min(2, d.n - 1))), ...util, ...atk]; }
        for (const x of order) { if (pick.length >= d.n) break; if (!pick.includes(x)) pick.push(x); }
        rc[d.id] = pick;
      } else rc[d.id] = order[0];
    }
    return rc;
  }
  const pickR = a => a[Math.floor(Math.random() * a.length)];
  /* Fill any missing pick at random (companions, quick heroes, older saves). */
  function auto(list, rc) {
    rc = rc || {};
    for (const d of list) {
      if (ok1(rc, d)) continue;
      if (d.id === 'variant') { rc.variant = 'None'; continue; }
      if (d.n) {
        /* Claude Duet, 2026-12-25 (polish pass, fresh tester): "Quick build: fill my picks" replaced a cantrip the player had already
           chosen (Qi Bolt → Produce Flame and Shillelagh). Picks already made stay, and only the empty places are filled. */
        const all = d.opts.map(x => x.v), had = (Array.isArray(rc[d.id]) ? rc[d.id] : []).filter(x => all.includes(x)), first = had.slice();
        for (const g of (d.pref || [])) { const can = g.filter(x => all.includes(x) && !first.includes(x)); if (can.length && first.length < d.n) first.push(pickR(can)); }
        const pool = all.filter(x => !first.includes(x)).sort(() => Math.random() - .5); rc[d.id] = [...first, ...pool].slice(0, d.n);
      }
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
    /* Claude Duet, 2026-12-25 (polish pass, fresh tester 4): the Me sheet showed "30 ft (35 ft for Wolf)" to a Wolf-blood hero. A
       race line like "30 feet (35 feet for Wolf)" resolves to the hero's own bloodline, subrace or variant. */
    { const m = b.match(/^(\d+) feet \((\d+) feet for ([^)]+)\)/); if (m) { const mine = [rc.blood, rc.subrace, rc.variant].filter(Boolean).map(x => String(x).toLowerCase()); b = m[3].split(/,| or | and /).some(x => mine.some(y => y.includes(x.trim().toLowerCase()) || x.trim().toLowerCase().includes(y))) ? m[2] + ' feet' : m[1] + ' feet'; } }
    if (rc.subrace === 'Wood elf') b = b.replace(/^\d+/, '35');
    if (rc.variant === 'Packrunner') b = b.replace(/^\d+/, '35');
    if (T.includes('Feline')) extra.push('climb 30 feet');
    if (T.includes('Avian')) extra.push('glide');
    if (rc.variant === 'Burrower') extra.push('burrow 10 feet');
    if (rc.variant === 'Reefbreaker') extra.push('swim 40 feet');
    if ([11, 17].some(l => rc['evo' + l] === 'Feral' && evoStage(rc, l, 'Feral') === 2)) { b = b.replace(/^\d+/, m => String(+m + 10)); extra.push('climb ' + (b.match(/^\d+/) || ['40'])[0] + ' feet'); }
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
    if (rc.foe) L.push(['Favored Enemy: ' + String(rc.foe).replace('Humanoids (two kinds)', 'Humanoids (people of any kind)'), 'Advantage on Survival checks to track them and Intelligence checks to recall facts about them.']);
    if (rc.terrain) L.push(['Natural Explorer: ' + rc.terrain, 'Travel and foraging in this terrain are easier for your group.']);
    if (rc.sect) L.push(['Sect: ' + rc.sect, (SECTS.find(x => x[0] === rc.sect) || [])[1] || '']);
    if (rc.manual) L.push(['Technique: ' + rc.manual, (MORTAL.find(m => m[0] === rc.manual) || [])[1] || '']);
    if (Array.isArray(rc.exp)) L.push(['Expertise', rc.exp.join(' and ') + ': proficiency bonus doubled.']);
    if (rc.game) L.push(['Gaming set', rc.game + '.']);
    if (Array.isArray(rc.cantrips)) { const a = atkCantrip(c); L.push(['Cantrips', rc.cantrips.join(', ') + '.' + (a ? ' Attack cantrip in fights: ' + a + '.' : '')]); }
    if (Array.isArray(rc.spells1)) L.push([c.cls === 'Wizard' ? 'Spellbook (1st level)' : '1st-level spells', rc.spells1.join(', ') + '.']);
    L.push(...lvLines(c));
    return L;
  }
  /* Claude Duet, 2026-12-17 (hero choices, part 3): picks that come with a level up. Stored in c.rc like the creation picks;
     lvDefs lists the ones due by the hero's level, lvApply puts them into play once (rc.lvDone keeps what was applied). */
  const LV_STYLE = { Paladin: ['Defense', 'Dueling', 'Great Weapon Fighting', 'Protection'], Ranger: ['Archery', 'Defense', 'Dueling', 'Two-Weapon Fighting'], 'Sinful One': ['Defense', 'Dueling', 'Great Weapon Fighting', 'Two-Weapon Fighting'] };
  const EVO = {
    Brute: ['Your size becomes Medium and your Strength increases by 1. Your unarmed strikes deal 1d6.', 'Resistance to bludgeoning damage; you count as Large for grappling.', 'Your size becomes Large, Strength +2 (max 22), and your reach grows 5 feet.'],
    Sly: ['Proficiency in Stealth and Sleight of Hand (expertise if already proficient).', 'You see invisible creatures within 30 feet.', 'Turn invisible as an action until you attack or cast, once per short rest.'],
    Mystic: ['You learn two sorcerer cantrips (Charisma).', 'Cast misty step once per long rest without a slot.', 'Cast counterspell once per long rest without a slot.'],
    Feral: ['Your bite is a natural weapon (1d8 piercing); a hit heals you by your proficiency bonus once a turn.', 'Speed +10 feet, and you climb as fast as you walk.', 'A breath weapon: 30-foot cone, 8d6, Dexterity save, once per short rest.']
  };
  const PACTS = [['Pact of the Chain', 'A familiar of a special form serves you.'], ['Pact of the Blade', 'You summon a pact weapon and are proficient with it.'], ['Pact of the Tome', 'A Book of Shadows gives you three cantrips from any class.']];
  const CANT_LV = [4, 10];
  /* Claude Duet, 2026-12-18 (feats at Ability Score Increase levels). Feats come from the books only (books/src/00c_zoptions.md "Feats" and "Class Feats",
     a_p_02_cultivation.md and a_t_02_system.md "Ascension Feats", d_05_backgrounds.md "Dive Feats"). Most are locked behind an achievement: the hero
     must have it in c.ach. ab = the ability the feat raises by 1 (two or more: the player picks one), res = a damage resistance it gives.
     w: 'T' or 'P' for one world only; m: the play mode it needs (ASC, DIVE); tier: lowest Ascension tier (realm or rank); cls: the class it needs. */
  const AB6 = ['str', 'dex', 'con', 'int', 'wis', 'cha'], ABN6 = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
  const FEATS = [
    { n: 'Fallout Medic', w: 'T', ach: 'Medic!', ab: ['wis'], t: 'A healer\u2019s kit also gives 1 hit point when you stabilize, and can end poison or one level of radiation exhaustion.' },
    { n: 'Spirit Physician', w: 'P', ach: 'Physician!', ab: ['wis'], t: 'A healer\u2019s kit also gives 1 hit point when you stabilize, and can end poison or lower pill toxicity by 2.' },
    { n: 'Godsworn', ach: 'Pact Maker', t: 'Gain one god\u2019s or demon\u2019s Alliance Boon and its Curse; advantage bargaining with its followers.' },
    { n: 'Iron Stomach', ach: 'Cast-Iron Gut', ab: ['con'], t: 'Advantage on saves against poison and disease; you go twice as long without food.' },
    { n: 'Ley-Line Sensitive', ach: 'Ley Tapper', ab: ['int', 'wis', 'cha'], t: 'You always know the nearest ley line, and can recover a low spell slot resting on one.' },
    { n: 'Mutant', ach: 'Mutant and Proud', t: 'Gain one trait from the Gorger\u2019s Absorbed Traits table for good.' },
    { n: 'Rad-Hardened', w: 'T', ach: 'Glow Up', ab: ['con'], res: 'necrotic', t: 'Resistance to necrotic damage, and no exhaustion from radiation.' },
    { n: 'Relic Hunter', ach: 'Finders Keepers', ab: ['dex'], t: 'Advantage on saves against traps; an extra Relic Mark in the Tomb Walker\u2019s Rush.' },
    { n: 'Scrap Mechanic', w: 'T', ach: 'Grease Monkey', t: 'Tinker\u2019s tools proficiency (or expertise), repairs on a short rest, and a gadget once per long rest.' },
    { n: 'Formation Novice', w: 'P', ach: 'Array Breaker', t: 'Arcana proficiency (or expertise), advantage against formations, and a small trap formation once per long rest.' },
    { n: 'Sin-Touched', ach: 'Tempted', t: 'Indulge one sin for a minute once per long rest, gaining 1 Corruption each time.' },
    { n: 'Storm-Touched', ach: 'Storm Chaser', ab: ['con', 'cha'], res: 'lightning', t: 'Resistance to lightning, and a lightning jolt back at anyone who hits you in melee.' },
    { n: 'Tomb Runner', ach: 'Walked Away From the Walker', t: '+2 to saves against the Tomb Walker\u2019s hazards, and ignore one Strike per Rush.' },
    { n: 'Wrecker', w: 'T', ach: 'Wrecking Crew', ab: ['str', 'dex'], t: 'An extra 1d8 once a turn against constructs; advantage to sabotage machines.' },
    { n: 'Beast Slayer', w: 'P', ach: 'Beast Hunter', ab: ['str', 'dex'], t: 'An extra 1d8 once a turn against beasts and monstrosities; a second core when you harvest.' },
    { n: 'Implant Junkie', w: 'T', ach: 'More Machine Than Man', t: 'Two more implants than your limit; advantage against implant hacking and EMP.' },
    { n: 'Crowd Favorite', w: 'T', ach: 'Viral', ab: ['cha'], t: 'Once per long rest, a dramatic act gives you and nearby allies temporary hit points; 10% off with merchants.' },
    { n: 'Speedrunner', w: 'T', ach: 'Speedrun', t: '+10 feet speed, advantage on initiative, and +2d6 on your first hit against a foe that hasn\u2019t acted.' },
    { n: 'Beast Tamer', w: 'P', ach: 'Beast Friend', t: 'Advantage handling beasts; your spirit beast gets more hit points; calm a hostile beast once a day.' },
    { n: 'Sin Mastery', cls: 'Sinful One', ab: ['cha'], t: 'Indulge once per long rest with no Corruption; advantage on saves against your Compulsions.' },
    { n: 'Unrepentant Weapon', cls: 'Sinful One', t: 'Your Sin Weapon can take another base weapon of its kind, and it can be thrown and comes back.' },
    { n: 'Bottomless Gullet', cls: 'Gorger', ab: ['con'], t: 'Essence Max goes up by your proficiency bonus; Devour also heals you.' },
    { n: 'Refined Palate', cls: 'Gorger', t: 'Hold one more absorbed trait, and pick it from anything you devoured in the last day.' },
    { n: 'Ley-Bound Caster', caster: 1, ab: ['int', 'wis', 'cha'], t: 'Change a Cataclysm spell\u2019s damage to force; cast one of them (2nd level or lower) free once per long rest.' },
    { n: 'Iron Meridians', w: 'P', m: 'ASC', ach: 'Burned Meridians', ab: ['con'], res: 'force', t: 'Resistance to force damage; roll twice on Qi Deviation and choose.' },
    { n: 'Tribulation Survivor', w: 'P', m: 'ASC', ach: 'Struck by Heaven', ab: ['con'], res: 'lightning', t: 'Resistance to lightning; your Heavenly Tribulations deal 1 fewer die per wave.' },
    { n: 'Dual Cultivator', w: 'P', m: 'ASC', ach: 'Bound Hearts', t: 'Share Qi Points with one partner within 30 feet; more Insight when you meditate together.' },
    { n: 'Pill Glutton', w: 'P', m: 'ASC', ach: 'Walking Pharmacy', ab: ['con'], t: 'Maximum pill toxicity +3; healing and qi pills restore twice as much.' },
    { n: 'Deep Foundation', w: 'P', m: 'ASC', tier: 2, t: 'Maximum Qi Points +2, and regain 1 Qi Point on a short rest.' },
    { n: 'Manual Scholar', w: 'P', m: 'ASC', tier: 2, t: 'Learn one extra technique, and learn from manuals in half the time.' },
    { n: 'Hidden Realm', w: 'P', m: 'ASC', tier: 1, t: 'Show any realm you like to those who sense qi; a foe who underestimates you has disadvantage on its first attack.' },
    { n: 'Rift Diver', w: 'T', m: 'ASC', ach: 'Gate Crasher', ab: ['str', 'dex', 'con'], t: 'Sense Rifts within a mile; advantage against traps inside one, and an extra Mana Point on a short rest there.' },
    { n: 'Mana Well', w: 'T', m: 'ASC', tier: 1, t: 'Maximum Mana Points +2, and regain 1 Mana Point on a short rest.' },
    { n: 'Skill Hoarder', w: 'T', m: 'ASC', tier: 2, t: 'Learn one extra System skill, and learn from skill books in half the time.' },
    { n: 'Hidden Stats', w: 'T', m: 'ASC', tier: 1, t: 'Appraisal shows whatever stats you choose; advantage on saves against divination.' },
    { n: "Appraiser's Eye", w: 'T', m: 'ASC', tier: 2, t: 'Appraise as a bonus action, and learn one resistance, immunity or weakness too.' },
    { n: 'Combo Starter', w: 'T', m: 'ASC', tier: 3, t: 'A 2-Mana skill gives the next ally\u2019s attack on that target advantage.' },
    { n: 'Daily Grinder', w: 'T', m: 'ASC', ach: 'Grinder', ab: AB6, t: 'A finished daily quest also restores 2 Mana Points and grants inspiration.' },
    { n: 'Camera Ready', m: 'DIVE', ab: ['cha'], t: 'Your first dramatic act each session earns 1 extra Hype; advantage on Performance for the audience.' },
    { n: 'Clock Watcher', m: 'DIVE', t: 'You always know the floor\u2019s timer; in the final watch, +10 feet speed and Dash as a bonus action.' },
    { n: 'Box Opener', m: 'DIVE', t: 'Roll twice on a loot box\u2019s table and choose (three times once per floor).' },
    { n: 'Comeback Story', m: 'DIVE', t: 'Respawn at full hit points with 2 Hype; advantage against whatever last killed you.' },
    { n: 'Staff Favorite', m: 'DIVE', t: '15% off at the Lobby shops (the keeper you can visit in each Lobby), and a free healing potion once per floor.' },   // Claude Duet, 2026-12-25 (polish pass, fresh tester): nobody could find a "Dive Shop"
    { n: 'Trap Dancer', m: 'DIVE', t: 'Advantage on saves against traps, no damage on a successful half save, and Hype for dodging one.' }
  ];
  const CASTERS = ['Bard', 'Cleric', 'Druid', 'Paladin', 'Ranger', 'Sorcerer', 'Warlock', 'Wizard', 'Artificer'];
  const ASI_LV = { Fighter: [4, 6, 8, 12, 14, 16, 19], Rogue: [4, 8, 10, 12, 16, 19] };
  const ASI_OLD = [4, 8, 12, 16, 19];   /* the levels the old automatic increase used (rc.asiOld of them were applied before picks) */
  const norm = x => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const hasAch = (c, a) => (c.ach || []).some(x => norm(x).indexOf(norm(a)) >= 0);
  function featOK(f, w, c, opt) {
    if (f.w && f.w !== w) return false; if (f.m && f.m !== opt.mode) return false; if (f.tier && (+opt.tier || 0) < f.tier) return false;
    if (f.cls && f.cls !== c.cls) return false; if (f.caster && !CASTERS.includes(c.cls)) return false; if (f.ach && !hasAch(c, f.ach)) return false; return true;
  }
  /* The ASI levels still to pick for this hero (levels the old automatic increase already covered are left out). */
  function asiLevels(c) {
    const rc = c.rc || {}, L = ASI_LV[c.cls] || ASI_OLD, old = ASI_OLD.slice(0, +rc.asiOld || 0);
    return L.filter(l => l <= (+c.level || 1) && !old.includes(l));
  }
  const ASI2 = '+1 to two scores';
  const evoOrder = rc => [5, 11, 17].map(l => rc['evo' + l]).filter(Boolean);
  const evoStage = (rc, lv, path) => [5, 11, 17].filter(l => l < lv && rc['evo' + l] === path).length + 1;
  function lvDefs(w, c, opt) {
    c = c || {}; opt = opt || {};
    const rc = c.rc || {}, lv = +c.level || 1, cls = c.cls, out = [];
    if (LV_STYLE[cls] && lv >= 2) out.push({ id: 'style', grp: 'lv', lv: 2, label: 'Fighting Style (level 2)', help: 'You adopt a style of fighting.', opts: o(STYLES.filter(s => LV_STYLE[cls].includes(s[0]))) });
    if (SPELL1_N[cls] && lv >= 2 && Array.isArray(rc.spells1)) out.push({ id: 'sp2', grp: 'lv', lv: 2, n: cls === 'Wizard' ? 2 : 1, label: cls === 'Wizard' ? 'Spellbook: new spells (level 2)' : 'New spell (level 2)', help: cls === 'Wizard' ? 'Copy two more spells into your spellbook.' : 'You learn one more spell.', opts: o(spList(w, cls, 0).filter(x => !rc.spells1.includes(x[0]) || (rc.sp2 || []).includes(x[0]))) });
    if (cls === 'Warlock' && lv >= 3) out.push({ id: 'pact', grp: 'lv', lv: 3, label: 'Pact Boon (level 3)', help: 'Your patron grants a gift.', opts: o(PACTS) });
    if (cls === 'Bard' && lv >= 3) out.push({ id: 'exp3', grp: 'lv', lv: 3, n: 2, label: 'Expertise (level 3)', help: 'Two of your skills: proficiency bonus doubled.', opts: o((opt.has || c.skills || []).filter(x => !(c.exp || []).includes(x) || (rc.exp3 || []).includes(x))) });
    if (cls === 'Rogue' && lv >= 6) out.push({ id: 'exp6', grp: 'lv', lv: 6, n: 2, label: 'Expertise (level 6)', help: 'Two more skills (or thieves\u2019 tools): proficiency bonus doubled.', opts: o([...(opt.has || c.skills || []), "Thieves' tools"].filter(x => !(c.exp || []).includes(x) || (rc.exp6 || []).includes(x))) });
    if (cls === 'Bard' && lv >= 10) out.push({ id: 'exp10', grp: 'lv', lv: 10, n: 2, label: 'Expertise (level 10)', help: 'Two more skills: proficiency bonus doubled.', opts: o((opt.has || c.skills || []).filter(x => !(c.exp || []).includes(x) || (rc.exp10 || []).includes(x))) });
    if (cls === 'Ranger') for (const [k, l, wh] of [['foe6', 6, 'foe'], ['terrain6', 6, 'terrain'], ['terrain10', 10, 'terrain'], ['foe14', 14, 'foe']]) if (lv >= l) {
      const taken = ['foe', 'foe6', 'foe14', 'terrain', 'terrain6', 'terrain10'].filter(x => x !== k).map(x => rc[x]);
      out.push({ id: k, grp: 'lv', lv: l, label: (wh === 'foe' ? 'Another favored enemy' : 'Another favored terrain') + ' (level ' + l + ')', help: wh === 'foe' ? 'Advantage to track and recall facts about them.' : 'Travel and foraging there are easier.', opts: o((wh === 'foe' ? ENEMIES : TERRAIN).filter(x => !taken.includes(x))) });
    }
    if (CANTRIP_N[cls] && Array.isArray(rc.cantrips)) for (const l of CANT_LV) if (lv >= l) out.push({ id: 'cant' + l, grp: 'lv', lv: l, label: 'New cantrip (level ' + l + ')', help: 'You learn one more cantrip.', opts: o(spList(w, cls, 1).filter(x => !rc.cantrips.includes(x[0]) || rc['cant' + l] === x[0])) });
    /* Claude Duet, 2026-12-18: Ability Score Increase or a feat at each ASI level. */
    if (rc.asiOld != null) for (const l of asiLevels(c)) {
      const k = 'asi' + l, st = c.stats || {}, taken = asiLevels(c).filter(x => x !== l).map(x => rc['asi' + x]);
      const feats = FEATS.filter(f => featOK(f, w, c, opt) && (!taken.includes(f.n) || rc[k] === f.n));
      out.push({ id: k, grp: 'lv', lv: l, label: 'Level ' + l + ': Ability Score Increase or a feat', help: '+2 to one score, +1 to two, or a feat you have unlocked. No score goes above 20.' + (feats.length ? '' : ' Feats unlock through achievements (and some through your class or game mode).'),
        opts: [...AB6.filter(a => (st[a] || 10) < 20 || rc[k] === '+2 ' + ABN6[a]).map(a => ({ v: '+2 ' + ABN6[a], t: ABN6[a] + ' ' + (st[a] || 10) + ' \u2192 ' + Math.min(20, (st[a] || 10) + 2) + '.' })), { v: ASI2, t: 'Pick two abilities next.' }, ...feats.map(f => ({ v: f.n, t: 'Feat. ' + (f.ab ? (f.ab.length > 1 ? '+1 to ' + f.ab.map(a => ABN6[a]).join(' or ') + '. ' : '+1 ' + ABN6[f.ab[0]] + '. ') : '') + f.t }))] });
      if (rc[k] === ASI2) out.push({ id: k + 'b', grp: 'lv', lv: l, n: 2, label: 'Level ' + l + ': +1 to two scores', help: 'Pick two different abilities.', opts: AB6.filter(a => (st[a] || 10) < 20 || (rc[k + 'b'] || []).includes(ABN6[a])).map(a => ({ v: ABN6[a], t: ABN6[a] + ' ' + (st[a] || 10) + ' \u2192 ' + Math.min(20, (st[a] || 10) + 1) + '.' })) });
      const F = FEATS.find(f => f.n === rc[k]); if (F && F.ab && F.ab.length > 1) out.push({ id: k + 'f', grp: 'lv', lv: l, label: F.n + ': which ability +1', help: 'The feat raises one of these by 1.', opts: F.ab.map(a => ({ v: ABN6[a], t: ABN6[a] + ' ' + (st[a] || 10) + ' \u2192 ' + Math.min(20, (st[a] || 10) + 1) + '.' })) });
    }
    if (c.race === 'Spawnling') for (const l of [5, 11, 17]) if (lv >= l) {
      out.push({ id: 'evo' + l, grp: 'lv', lv: l, label: 'Evolution (level ' + l + ')', help: 'Choose a path. Taking a path again gives its next stage.', opts: Object.keys(EVO).filter(p => evoStage(rc, l, p) <= 3).map(p => ({ v: p, t: 'Stage ' + evoStage(rc, l, p) + ': ' + EVO[p][evoStage(rc, l, p) - 1] })) });
      if (rc['evo' + l] === 'Mystic' && evoStage(rc, l, 'Mystic') === 1) out.push({ id: 'evoC', grp: 'lv', lv: l, n: 2, label: 'Mystic: two sorcerer cantrips', help: 'Charisma is your spellcasting ability for them.', opts: o(spList(w, 'Sorcerer', 1)) });
      if (rc['evo' + l] === 'Feral' && evoStage(rc, l, 'Feral') === 3) out.push({ id: 'evoB', grp: 'lv', lv: l, label: 'Feral: breath weapon', help: 'The damage type of your breath.', opts: o(['Acid', 'Fire', 'Cold', 'Poison']) });
    }
    return out;
  }
  /* Put level picks into play: skills, expertise, Strength, cantrips and spells, pack items. Each applies once. */
  function lvApply(c) {
    if (!c) return c; const rc = c.rc = c.rc || {}, done = rc.lvDone = rc.lvDone || [];
    const once = (k, f) => { if (rc[k] != null && !done.includes(k + ':' + JSON.stringify(rc[k]))) { f(rc[k]); done.push(k + ':' + JSON.stringify(rc[k])); } };
    once('sp2', v => { rc.spells1 = [...new Set([...(rc.spells1 || []), ...v])]; });
    for (const l of CANT_LV) once('cant' + l, v => { rc.cantrips = [...new Set([...(rc.cantrips || []), v])]; });
    for (const k of ['exp3', 'exp6', 'exp10']) once(k, v => { c.exp = [...new Set([...(c.exp || []), ...v])]; });
    once('evoC', v => { rc.cantripsR = [...new Set([...(rc.cantripsR || []), ...v])]; });
    for (const l of [5, 11, 17]) once('evo' + l, p => {
      const s = evoStage(rc, l, p), st = c.stats = c.stats || {};
      if (p === 'Brute' && s === 1) st.str = Math.min(20, (st.str || 10) + 1);
      if (p === 'Brute' && s === 3) st.str = Math.min(22, (st.str || 10) + 2);
      if (p === 'Brute' && s === 2) c.resist = [...new Set([...(c.resist || []), 'bludgeoning'])];
      if (p === 'Sly' && s === 1) for (const k of ['Stealth', 'Sleight of Hand']) { if ((c.skills || []).includes(k)) c.exp = [...new Set([...(c.exp || []), k])]; else c.skills = [...(c.skills || []), k]; }
      if (p === 'Feral' && s === 1 && !/bite \(1d8/i.test(c.inv || '')) c.inv = [c.inv, 'Natural weapon: bite (1d8 piercing)'].filter(Boolean).join('; ');
    });
    /* Claude Duet, 2026-12-18: ASI or feat. Applied only once the follow-up pick (two scores, or the feat's ability) is made. */
    if (rc.asiOld != null) for (const l of asiLevels(c)) {
      const k = 'asi' + l, v = rc[k]; if (v == null || done.some(x => x.indexOf(k + ':') === 0)) continue;
      const F = FEATS.find(f => f.n === v), byName = n => AB6.find(a => ABN6[a] === n);
      let up = [];
      if (v === ASI2) { const b = rc[k + 'b']; if (!Array.isArray(b) || b.length < 2) continue; up = b.map(byName).filter(Boolean).map(a => [a, 1]); }
      else if (F) { if (F.ab && F.ab.length > 1) { const a = byName(rc[k + 'f']); if (!a) continue; up = [[a, 1]]; } else if (F.ab) up = [[F.ab[0], 1]];
        c.feats = [...new Set([...(c.feats || []), F.n])]; if (F.res) c.resist = [...new Set([...(c.resist || []), F.res])]; }
      else { const a = byName(String(v).replace(/^\+2 /, '')); if (a) up = [[a, 2]]; }
      const st = c.stats = c.stats || {};
      for (const [a, n] of up) { const before = st[a] || 10; st[a] = Math.min(20, before + n);
        if (a === 'con' && c.maxhp != null) { const dm = Math.floor((st.con - 10) / 2) - Math.floor((before - 10) / 2), lvl = +c.level || 1; c.maxhp += dm * lvl; c.hp = Math.min(c.maxhp, (c.hp || 0) + dm * lvl); } }
      c.asi = (c.asi || 0) + 1; done.push(k + ':' + JSON.stringify(v));
    }
    for (const k of ['style', 'pact', 'foe6', 'terrain6', 'terrain10', 'foe14', 'evoB']) once(k, () => {});   /* nothing to add: marks them made */
    return c;
  }
  /* Level picks still to make, and a random fill for companions. */
  /* The level picks not yet put into play: what the level-up box shows (stays the same while the player picks). */
  const lvOpen = (w, c, opt) => { const done = ((c && c.rc) || {}).lvDone || []; return lvDefs(w, c, opt).filter(d => !done.some(x => x.indexOf(d.id + ':') === 0)); };
  const lvMissing = (w, c, opt) => missing(lvDefs(w, c, opt), (c && c.rc) || {}, 'lv');
  function lvAuto(w, c, opt) { c.rc = c.rc || {};
    /* Claude Duet, 2026-12-18: companions take +2 in the first of their class's key abilities (opt.pri, e.g. ['str','con','dex']) that is below 20, as the old automatic increase did. */
    for (const d of lvDefs(w, c, opt)) if (/^asi\d+$/.test(d.id) && c.rc[d.id] == null) { const st = c.stats || {}, pri = [...(opt && opt.pri || []), ...AB6], a = pri.find(x => (st[x] || 10) < 19) || pri.find(x => (st[x] || 10) < 20); c.rc[d.id] = a ? '+2 ' + ABN6[a] : ASI2; }
    for (let i = 0; i < 4 && lvMissing(w, c, opt).length; i++) auto(lvDefs(w, c, opt), c.rc); return lvApply(c); }
  function lvLines(c) {
    const rc = (c && c.rc) || {}, L = [];
    if (rc.pact) L.push([rc.pact, (PACTS.find(p => p[0] === rc.pact) || [])[1] || '']);
    const ev = evoOrder(rc); if (ev.length) L.push(['Evolution', [5, 11, 17].filter(l => rc['evo' + l]).map(l => rc['evo' + l] + ' stage ' + evoStage(rc, l, rc['evo' + l])).join(', ') + '.']);
    if (Array.isArray(rc.cantripsR)) L.push(['Mystic cantrips', rc.cantripsR.join(', ') + ' (Charisma).']);
    for (const f of (c.feats || [])) { const F = FEATS.find(x => x.n === f); if (F) L.push(['Feat: ' + F.n, F.t]); }
    if (rc.evoB) L.push(['Breath weapon', rc.evoB + ', 30-foot cone, 8d6, Dexterity save, once per short rest.']);
    for (const k of ['foe6', 'foe14']) if (rc[k]) L.push(['Favored Enemy: ' + rc[k], 'Advantage to track them and recall facts about them.']);
    for (const k of ['terrain6', 'terrain10']) if (rc[k]) L.push(['Natural Explorer: ' + rc[k], 'Travel and foraging here are easier for your group.']);
    return L;
  }
  /* A short sentence for the DM's notes. */
  function note(c) { const L = lines(c); return L.length ? 'Choices: ' + L.map(x => x[0] + (/:/.test(x[0]) ? '' : ' (' + x[1].replace(/\.$/, '') + ')')).join('; ') + '.' : ''; }
  /* Put the picks into play on a new or loaded character: skills, pack items, notes. Safe to call twice. */
  function apply(c, w) {
    if (!c) return c;
    c.rc = c.rc || {};
    const add = skillsOf(c); if (add.length) c.skills = [...new Set([...(c.skills || []), ...add])];
    if (Array.isArray(c.rc.exp)) c.exp = [...new Set([...c.rc.exp, ...(c.exp || [])])]; /* keep level-up expertise too */
    const r = resist(c); if (r.length) c.resist = [...new Set([...(c.resist || []), ...r])];
    const inv = String(c.inv || ''), items = [];
    const nw = natWeapon(c); if (nw && !/natural weapons/i.test(inv)) items.push(nw);
    if (c.rc.manual && !/technique manual/i.test(inv)) items.push('Technique manual: ' + c.rc.manual + ' (Mortal-grade)');
    if (c.rc.game && !/dice set|card set|dragonchess|dragon ante/i.test(inv)) items.push(c.rc.game);
    if (items.length) c.inv = [inv, ...items].filter(Boolean).join('; ');
    const n = note(c); if (n && !/Choices: /.test(c.notes || '')) c.notes = (c.notes ? c.notes + ' | ' : '') + n;
    return c;
  }
  window.gocChoices = { worldKit, climateTag, CLIMN, WPACK, CLIMATE, quick, FEATS, SECTS, asiLevels, lvDefs, lvOpen, lvApply, lvMissing, lvAuto, kit, kitAC, atkCantrip, knows, sp1Dmg, ATK, SP, GEAR, defs, missing, toggle, html, auto, asi, apply, lines, speed, natAC, resist, packTactics, natWeapon, skillsOf, ok: (list, rc, grp) => !missing(list, rc, grp).length, TEMPLATES };
})();
