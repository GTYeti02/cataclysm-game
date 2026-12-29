/* Claude Duet, 2026-12-29: Table DM line pack, townsfolk names and traits for each age.
   Grok's format: npcNames (array per age) and npcTraits (short trait phrases); the per-game seed picks a set,
   so each playthrough's townsfolk differ. Names are built from first names x family names, plus nicknames. Original names only. */
(function () {
  var W = (window.GOC_LINES = window.GOC_LINES || { T: {}, P: {} });
  W.T = W.T || {}; W.P = W.P || {};
  function mix(first, last, extra) {
    var out = [], i, j;
    for (i = 0; i < first.length; i++) for (j = 0; j < last.length; j++) if ((i * 7 + j * 3) % 2 === 0) out.push(first[i] + ' ' + last[j]);
    return out.concat(extra);
  }
  W.T.npcNames = mix(
    ['Juno', 'Dex', 'Mara', 'Tobin', 'Rhea', 'Cass', 'Orrin', 'Zel', 'Pike', 'Wren', 'Hollis', 'Vida', 'Quill', 'Saffi', 'Bram', 'Nell', 'Ezra', 'Tamsin', 'Gage', 'Lark',
      'Roan', 'Ivy', 'Cutter', 'Della', 'Fenn', 'Kit', 'Marlo', 'Petra', 'Silas', 'Tova', 'Ash', 'Briar', 'Colt', 'Dina', 'Emmet', 'Faye', 'Gus', 'Hana', 'Jory', 'Lio'],
    ['Calloway', 'Voss', 'Kettering', 'Drummond', 'Pell', 'Ashgrove', 'Rourke', 'Tanner', 'Holloway', 'Quint', 'Barrow', 'Steele', 'Marsh', 'Okafor', 'Reyes', 'Lund', 'Sato',
      'Brandt', 'Novak', 'Ferro', 'Kade', 'Whitlock', 'Mercer', 'Strand', 'Vale', 'Hask', 'Corran', 'Dunmore', 'Tallis', 'Wyck'],
    ['Auntie Cog', 'Rivet', 'Sprocket', 'Old Fuse', 'Static Sal', 'Tinwhistle', 'Grease Mags', 'Two-Bolt', 'Patch', 'Mother Volt', 'Lugnut', 'Skip', 'Cinder', 'Doc Wrench',
      'Glim', 'Hex', 'Bellows', 'Cable Jo', 'Spark-Eye', 'Ma Rust', 'Copperhead Lin', 'Ducts', 'Fizz', 'Brother Ohm', 'Gauge', 'Nix', 'Ratchet', 'Smokey Pell', 'Tally', 'Wick']);
  W.P.npcNames = mix(
    ['Lan', 'Shu', 'Mei', 'Kesu', 'Tavi', 'Yorin', 'Ahn', 'Sora', 'Hoshi', 'Rin', 'Daro', 'Quan', 'Lio', 'Neve', 'Tamsa', 'Jin', 'Kaya', 'Bao', 'Ilsa', 'Tor',
      'Weylin', 'Suri', 'Haro', 'Yeva', 'Oren', 'Pema', 'Corin', 'Ysa', 'Feng', 'Mira', 'Taro', 'Elin', 'Kiro', 'Asha', 'Ren', 'Liu', 'Vesh', 'Nami', 'Odo', 'Sela'],
    ['Yuhe', 'of the Ford', 'Ashbrook', 'Stonevale', 'Ironleaf', 'Mosswater', 'Highpine', 'Reedmere', 'Cloudstep', 'Emberfall', 'Willowmere', 'Fernhollow', 'Duskwind', 'Brightriver',
      'Thornfield', 'Mistvale', 'Greycrane', 'Silverroot', 'Stillpond', 'Redmaple', 'Hollowell', 'Jadebrook', 'Kestrel', 'Larkspur', 'Nightbloom', 'Oakhart', 'Pinecrest', 'Rainward', 'Saltmere', 'Tallgrass'],
    ['Elder Shu', 'Brother Kesu', 'Sister Wren', 'Old Tavi', 'Granny Moss', 'Master Haro', 'Little Bao', 'Auntie Fern', 'Uncle Stone', 'the Hermit of Ninefold Peak', 'Teacher Lan',
      'Lady Amberleaf', 'Mother Rootweave', 'Fisher Daro', 'Smith Ironjaw', 'Herbalist Quan', 'Monk Yorin', 'Ferryman Odo', 'Old Grey Crane', 'Pill-Seller Suri', 'Gatekeeper Tor',
      'Widow Reedmere', 'Brother Ember', 'Sister Mist', 'Hunter Kiro', 'Scribe Asha', 'Potter Ren', 'Silk-Weaver Nami', 'Abbot Feng', 'Lantern-Keeper Sela']);

  var TRAITS = ['speaks in a whisper', 'never meets anyone\u2019s eyes', 'laughs at their own jokes', 'counts everything twice', 'hums old songs', 'distrusts strangers',
    'talks too fast', 'is missing two fingers', 'collects odd trinkets', 'owes money to half the town', 'knows everyone\u2019s business', 'keeps a pet on one shoulder',
    'quotes proverbs constantly', 'is half deaf and shouts', 'chews something constantly', 'has a nervous laugh', 'wears far too many layers', 'is fiercely proud of their work',
    'answers questions with questions', 'is always eating', 'is always tired', 'cannot sit still', 'speaks very slowly', 'is grumpy until fed', 'loves gossip', 'hates gossip',
    'is superstitious about everything', 'is surprisingly kind', 'drives a hard bargain', 'is easily flattered', 'is secretly afraid of the dark', 'tells tall tales',
    'is fiercely loyal to the town', 'wants to leave town someday', 'is mourning someone', 'is newly in love', 'is a terrible liar', 'is a very good liar', 'has a booming voice',
    'squints at everything', 'smells of smoke', 'writes everything down', 'sings while working', 'is suspicious of magic', 'is in awe of travelers', 'is bored of travelers',
    'remembers the old days', 'has big plans', 'is quick to anger', 'is slow to trust and slow to forget'];
  W.T.npcTraits = TRAITS.concat(['tinkers with a gadget while talking', 'has a mechanical eye that whirs', 'smells of engine oil', 'keeps a radio on at all hours', 'worships a machine god quietly',
    'wears goggles on the forehead', 'hoards batteries', 'distrusts anything with a screen', 'has a prosthetic arm that squeaks', 'trades in favors, not coin', 'counts in fuel cells',
    'remembers the last working train', 'mutters about the Grid', 'wears a gas mask around the neck', 'is proud of a working wristwatch']);
  W.P.npcTraits = TRAITS.concat(['meditates between customers', 'can sense qi and stares at yours', 'quotes old sect masters', 'keeps a spirit sparrow', 'brews tea for everyone',
    'is stuck in the first realm and bitter about it', 'bows to everyone, even children', 'carries a broken sword everywhere', 'reads fortunes in tea leaves', 'smells of incense',
    'was once a sect disciple', 'collects pressed flowers', 'speaks to the trees', 'has eyes that glow faintly', 'wears a jade charm for luck']);
})();
