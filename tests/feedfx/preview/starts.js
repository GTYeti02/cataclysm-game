/* Story starts (Claude Duet, 2026-12-16, at Jonathan's request: "multiple starting points that are randomized so it's not
   the same start of the story every time").
   Every new game still opens in its mode's hub town from the books (Mossgate, Guild Row, the Outer Court, the Lobby, the
   Gate Hall), a safe haven with no fight on the first turn. What changes is the opening scene: where in town the party
   begins, how they got there and who they meet first. One start is picked per new game, seeded by the game's id, and the
   start used last on this device is skipped so two new games in a row don't open the same way.

   For playtests: ?start=<id> (or localStorage goc-start) forces a start; ?startseed=<text> (or localStorage goc-start-seed)
   replaces the game id as the seed and turns off the "skip the last one" rule, so a run can be repeated exactly.

   Text tokens:
     {who} / {Who}      every hero's name ("Ada, Bo and Cy"), or "the party"
     {party} / {Party}  the one hero's name in a solo game, otherwise "the party" (always takes a singular verb)
     {party's}          possessive of {party}
     {one|many}         first form for a solo hero (or "the party"), second for a group of named heroes: "{wakes|wake}"
     {town} {trouble} {adv} {desc} and the world words below ({kin}, {cart}, ...).
   Names and places come from the starter-town chapters in books/src (t_06e, p_06e, a_t_g06, a_p_g06, d_g05). Original text. */
(function () {
  'use strict';
  const W = window;
  /* Words that differ between the two ages in a shared hub (Mossgate is in both Classic books). */
  const WORDS = {
    T: { kin: 'Splicekin', cart: 'salvage truck', bellpost: 'a rusted signal arm', stop: 'old train platform', store: 'old ticket hall', rigs: 'six painted war-rigs', wild: 'the wastes' },
    P: { kin: 'Mycelid', cart: 'ox cart', bellpost: 'a cracked stone post', stop: 'ruined waystation', store: 'old gatehouse', rigs: 'six painted wagons', wild: 'the wilds' }
  };
  /* job: what {adv} becomes when no adventure was picked (the Pantheon's opening turn). */
  const HUBS = {
    'mossgate': { job: 'the trouble out past the Sink Gate' },
    'guild-row': { job: 'a clear past the East Gate' },
    'outer-court': { job: 'a low mission past the Outer Gate' },
    'lobby': { job: 'Floor 1, the Mall at Midnight' },
    'gate-hall': { job: 'Floor 1, the Paddies of the Blood Moon' },
    'any': { job: 'work out on the road' },
    /* Claude Duet, 2026-12-19: the new starting areas */
    'frostline-depot': { job: 'the trouble in the freezer vaults' }, 'glasspan': { job: 'the people the jingle names' },
    'frostfang-hold': { job: 'the vanished snow-hares on the high slopes' }, 'reedwater-stilts': { job: 'the sweet water in the marsh' },
    'coldstore-commons': { job: 'a clear past the North Gate' }, 'underpass-market': { job: 'the sealed Gate under the vent' },
    'cloud-sea-pavilion': { job: 'a low mission on the snowfields' }, 'lotus-lake-hermitage': { job: 'the black lotus on the far shore' },
    'loading-dock': { job: 'Floor 1, the Mall at Midnight' }, 'green-room': { job: 'Floor 1, the Mall at Midnight' },
    'snow-gate-shrine': { job: 'Floor 1, the Paddies of the Blood Moon' }, 'rain-pavilion': { job: 'Floor 1, the Paddies of the Blood Moon' }
  };
  const STARTS = {
    'mossgate': [
      { id: 'mg-last-rail', title: 'The bell at the last rail',
        text: `{Who} {walks|walk} out of the Rootwood and into {town} as dusk comes on. A bell on {bellpost} rings once when {who} {crosses|cross} the last threshold. Children point, and a woman on a ladder waves {party} toward the lamps. Nobody here carries a weapon, and nobody looks worried. The whole village is talking about one thing: {trouble} At the top of the Council Board under the water tower, a notice asks for help with {adv}.` },
      { id: 'mg-wreck', title: 'Pulled from the wreck',
        text: `The {cart} {who} {was|were} riding hit a root on the road from Bonefire and went over. {Who} {wakes|wake} on {a bunk|bunks} in the Bell Rail Bunkhouse in {town}, bruised but whole, with the gear stacked by the stove. Cookmother Berrit ladles stew and says the night watch carried everyone in off the road. {town} is a safe haven: nothing hostile comes inside while the dusk bell rings. Over the stew the talk is all of one thing: {trouble} Someone has pinned a notice about {adv} by the bunkhouse door.` },
      { id: 'mg-caravan', title: 'Paid off at the platform',
        text: `Mama Odessa's caravan of {rigs} pulls up beside the {stop} at {town}, and she pays {who} off for guarding the road: a handshake, a few coins and a warning. "This place is safe," she says, "as long as that bell keeps ringing." The caravan rolls on toward Bonefire without its guards. Nearby, Council Speaker Ilka Brandt is pinning a fresh notice to the Council Board, tired and fair, and the Council pays on time. The notice is about {adv}.` },
      { id: 'mg-sink-gate', title: 'Counted in at the Sink Gate',
        text: `It is full dark when {who} {reaches|reach} {town}, and the Root Council keeps the gate shut until the dusk bell has rung. Dorrin Pike, the night watcher, looks down from the roof of the Sink Gate, counts {party} twice and lets everyone in. A {kin} villager in a nightshirt walks past with closed eyes, humming three notes, and Pike turns them gently back toward bed. "Twelve tonight," he says. "One more every night." He nods at the board: the Council is paying for {adv}.` },
      { id: 'mg-shrine', title: 'A rumor for a sweet',
        text: `{Who} {stops|stop} to rest at the Last Rail Shrine on the edge of {town}, where travelers leave a coin for luck and nobody ever starts a fight. Maisy Quill, the twelve-year-old bell-ringer, sits down beside {party} and offers a rumor for a sweet: the sleepwalkers all hum the same three notes, and the village bell is tuned a half step off from them. {trouble} The rumor and the Council Board point the same way: {adv}.` },
      { id: 'mg-bad-map', title: 'The map that led nowhere',
        text: `{Who} came to {town} following a map bought in Bonefire, and the map ends at the water tower instead of a treasure. Under the tower a young relic runner named Pell stares at {party's} map and goes pale. "That's one of Gristle's," Pell says. "Not mine. A buyer died following one like it." {town} is safe, at least, and the Council Board behind Pell has honest work, paid on time: {adv}.` },
      { id: 'mg-greenhouse', title: 'Waking in the greenhouse',
        text: `{Who} {wakes|wake} under a glass roof full of glowing mushrooms. A road fever took hold two days out of {town}, and travelers carried everyone the rest of the way. Thirteen-Who-Left, the {kin} healer, speaks in a soft chorus of voices: "The fever is gone. Rest, eat, and pay what you can." Through the glass, villagers talk about the trouble: {trouble} The healer has a favor to ask, and it starts with {adv}.` },
      { id: 'mg-store', title: 'Out of the rain at Ashby\'s',
        text: `Rain drives {who} into Ashby's Store in {town}, built into the {store} and full of rope, lanterns and dry boots. Wren Ashby, a soft-spoken lumberjack, lights the stove and asks where {party} is headed. He knows every path through the Rootwood. His sister followed a lamp down into the Rootwood Sink and never came back, and he will guide anyone who brings her home. The board across the way lists {adv}.` }
    ],
    'guild-row': [
      { id: 'gr-scoreboard', title: 'Under the Scoreboard',
        text: `{Who} {walks|walk} onto Guild Row in Last Light under a sky of humming wires. Over the biggest hall, a screen the size of a barn wall scrolls the Scoreboard: names, ranks, and a red line that says DAILY QUESTS RESET IN 04:12:09. When {party} looks up, the screen blinks, and a Status Window blinks back. Hunters argue over loot at folding tables. The talk on the Row: {trouble} The Daily Board has {adv} waiting.` },
      { id: 'gr-license', title: 'A fresh license',
        text: `{Who} {stands|stand} in line at the front desk of the Hunters' Guild Hall with {an unstamped Hunter license|unstamped Hunter licenses}. Guildmaster Rhea Okonkwo-Vance stamps {it|them} herself, dry, tired and exact. "E-Rank. Don't die on camera, and don't take a clear the night clerk won't seal." No faction may make war inside these walls, so this is the safest street in Last Light. Behind her, the Daily Board lights up with {adv}.` },
      { id: 'gr-pix', title: 'On someone else\'s stream',
        text: `A camera drone buzzes into {party's} face outside the Low Rank Bunks on Guild Row. Behind it is Pix, a teenage D-Rank streamer and leader of the Glitch Gang: annoying, lucky and secretly kind. She asks if {party} wants to be on her stream. She needs a team for her first honest clear, and the Scoreboard has already noticed. {trouble} The Guild board lists {adv}.` },
      { id: 'gr-forge', title: 'Waking to the hammer',
        text: `{Who} {wakes|wake} in the Low Rank Bunks to the sound of hammering. Ozzie Kwan's forge is wedged between two guild halls next door, and the best smith in Last Light is already at work. He looks {party} over and makes an offer: a free repair for a first-time customer who brings back one rare scrap from a Rift. Over the street the Scoreboard counts down to the daily reset, and the Daily Board shows {adv}.` },
      { id: 'gr-closing-time', title: 'A name on the daily',
        text: `It is closing time at the Guild Hall bar when {who} {comes|come} in off the road. In the corner, a retired SSS-Rank Hunter named Mara Vex drinks alone and watches the Scoreboard. At the bottom of the screen a daily quest has {party's} name on it before anyone accepted it. "It does that now," Mara says, and goes back to her glass. Guild Row is safe: the Hunter Code forbids skills against civilians. The daily on the screen is {adv}.` },
      { id: 'gr-clinic', title: 'Spat out of the Tutorial',
        text: `{Who} came out of a Tutorial Gate an hour ago and {is|are} still blinking away the light. At the White Lotus Clinic, a shipping container painted white, Selene Duval checks {party} over and writes everything down. "Healthy, broke, E-Rank," she says, and the Status Window agrees. Last Light keeps one law: no war inside the walls. On the way out, the clinic's screen shows the Daily Board: {adv}.` }
    ],
    'outer-court': [
      { id: 'oc-steps', title: 'Nine hundred steps',
        text: `{Who} {climbs|climb} the last of nine hundred steps out of the mist and into the Outer Court, a courtyard of red lacquer and gray stone. A gong rings the hour. Outer disciples sweep, haul water and carry boulders. At the foot of the stair an old man ladles noodles and pretends not to see {party}. The Laws of the Peaks forbid killing in these courtyards. The jade board by the gate lists missions in neat brush strokes, and one of them is {adv}.` },
      { id: 'oc-noodles', title: 'A question about noodles',
        text: `Before the climb, {who} {sits|sit} down at a steaming cart at the foot of the mountain. Old Man Kesh fills {a bowl|the bowls} and asks one question about noodles. The disciples hauling water whisper that he is the First Teacher, dead for a century. Up the stair, the Outer Court is safe under the sect's laws. The talk there: {trouble} The jade board at the gate lists {adv}.` },
      { id: 'oc-boulders', title: 'Dawn in the Boulder Yard',
        text: `{Who} {arrives|arrive} at dawn, just as the Iron Bone novices start the boulder-carry up the mountain. Spectators bet on who will fail. One novice drops his stone, picks it up and tries again, and Abbot Iron Bell, who has never lost a fight and never started one, quietly nods. {trouble} The Gate Steward is already chalking new missions on the jade board, and one of them is {adv}.` },
      { id: 'oc-ledger', title: 'Written into the ledger',
        text: `Master Yu, the Gate Steward, has no sense of humor and a very large ledger. He writes {party's} name in it, hands over {a guest token|guest tokens} for the Outer Court Dormitory and points at the jade board without looking up. "The low missions must be taken before the season ends. Nobody kills anyone inside these walls." {trouble} The first mission on the board is {adv}.` },
      { id: 'oc-infirmary', title: 'Qi-sick in the Herb Hall',
        text: `{Who} {wakes|wake} in the Herb Hall Infirmary, still dizzy from a gust of wild qi on the mountain path. An apprentice of Grandmother Ming checks {party's} pulse and pours a bitter tea. "You will live. Grandmother says she may have work for someone she can trust." Outside, the Outer Court is safe and busy. {trouble} The apprentice mentions {adv}.` },
      { id: 'oc-young-master', title: 'Beneath his notice',
        text: `Young Master Lin Hao of the Heavenly Sword sect blocks {party's} path across the Outer Court, decides {party} is beneath his notice and says so. Then Master Yu clears his throat from the gate. The Laws of the Peaks forbid fights in the courtyard, so Lin Hao only smiles. "After your first mission, if you live." The jade board behind him lists {adv}.` }
    ],
    'lobby': [
      { id: 'lb-welcome', title: 'Welcome, contestants',
        text: `The Scoreboard's light fades, and {who} {is|are} standing on polished marble under a glittering atrium. Gold letters scroll across a wall of screens: WELCOME, CONTESTANTS. A seven-foot hologram in a perfect suit glides over with a microphone. "Champs! The timer does not start until you walk out of those doors. Shop, rest, make friends. Then make us a show." {trouble} On the Sponsor Slate, the first contract is {adv}.` },
      { id: 'lb-safe-room', title: 'Waking in the food court',
        text: `{Who} {wakes|wake} in the Food Court Safe Room with no memory of the trip down. Patty, a cheerful robot cashier who has worked the same shift for 150 years, slides a tray across. "Free for contestants! Would you like a receipt?" The Lobby is safe and no timer runs until the atrium doors open. Patty wants one receipt in her drawer that is not a scream. The Sponsor Slate across the hall shows {adv}.` },
      { id: 'lb-clank', title: 'How to fall without dying',
        text: `{Who} {lands|land} in the Lobby in the middle of a class. Sergeant Clank, a staff drill-bot, is teaching contestants how to fall without dying, and {party} is volunteered first. "Good! Again!" The Host's hologram watches from the balcony and writes something down. Nothing can attack anyone in here until the timer starts. Clank has a bounty and no authority to offer it, and the Sponsor Slate lists {adv}.` },
      { id: 'lb-odds', title: 'Odds on the newcomers',
        text: `The light drops {who} at the Welcome Desk, and before the Host finishes the picture, a bookmaker named Lucky Bao is already offering odds on {party's} first floor. She is cheerful and already cheating, and she wants a cut. Old Drummer Bo plays the broken piano. The Lobby is safe and the timer has not started. Lucky Bao taps the Sponsor Slate: {adv}.` },
      { id: 'lb-mailbox', title: 'Fan mail for a stranger',
        text: `{Who} {arrives|arrive} beside the Mailbox Wall, where sponsor gifts and fan mail drop in. One slot is stuffed with letters for a contestant from last season who walked out of Floor 1 and was never seen again. The Janitor mops past and asks, quietly, what {party} thinks the season is for. The Lobby is safe until the timer starts. {trouble} The Sponsor Slate lists {adv}.` },
      { id: 'lb-name', title: 'Name yourselves, champs',
        text: `"Champs!" The Host's hologram swoops down the instant {who} {appears|appear} on the marble. "Give the folks at home a name before the ten-minute clock does!" A counter on the wall starts ticking, though nothing here can hurt anyone and the Floor 1 timer won't start until the atrium doors open. DJ Mouse, a retired contestant on the staff, rolls her eyes. {trouble} The first contract on the Sponsor Slate is {adv}.` }
    ],
    'gate-hall': [
      { id: 'gh-crane', title: 'More ants for the staircase',
        text: `The pillar of golden light fades and {who} {stands|stand} in a red-lacquered courtyard under gold-tipped eaves. Incense curls from bronze burners. A white crane as tall as a house, robed as an imperial examiner, lowers its brush. "More ants for the staircase. Welcome, welcome. The incense is not yet lit." {trouble} On the Patron Slates, the first contract is {adv}.` },
      { id: 'gh-bow', title: 'Bow to the Ledger',
        text: `{Who} {lands|land} in front of the Registry Desk, where the Crane is recording names and realms. It writes down who bows and who does not, and it is watching {party}. "Little ant. Your name, your realm." The Gate Hall is safe until the incense is lit at the red gate. {trouble} The Crane's brush points at the Patron Slates: {adv}.` },
      { id: 'gh-tea', title: 'Tea with a ghost',
        text: `{Who} {wakes|wake} on {a cushion|cushions} in Grandmother Tian's Tea House. The tea is warm and grants a little strength. Grandmother Tian is definitely a ghost and definitely does not want to talk about it. She wants one receipt in her box that is not a scream. Nothing can attack anyone in the Gate Hall until the incense burns. Through the paper screens, the Patron Slates show {adv}.` },
      { id: 'gh-general', title: 'Falling practice',
        text: `{Who} {arrives|arrive} in the middle of a lesson. Retired General Shi, on the Tower's staff, is teaching challengers how to fall without dying, and {party} is next. "Roll, don't reach!" Old Drummer Bo keeps time at the pavilion door. The Gate Hall is safe until the red gate opens. The general has a bounty and no authority to offer it, and the Patron Slates list {adv}.` },
      { id: 'gh-rival', title: 'Not alone in the light',
        text: `Another challenger came down in the same pillar of light as {who}: Wen Jie, who brushes off her robe and sizes {party} up. "Bring me to the shrine alive and I'll owe you," she says, half joking. Lucky Bao is already taking bets on {both of you|all of you}. The incense is not yet lit, and nothing here can strike anyone. {trouble} The Patron Slates list {adv}.` },
      { id: 'gh-sweeper', title: 'The Sweeper\'s question',
        text: `{Who} {appears|appear} at the foot of the Sweeper's Stair, where a monk in gray is sweeping a floor that is already clean. He has swept every floor of the Tower and knows a stair the Crane never mentions. He asks quietly what {party} thinks the Tower is for. The Gate Hall is safe until the incense burns. {trouble} The Patron Slates show {adv}.` }
    ],
    /* Claude Duet, 2026-12-19 (starting areas): two opening scenes for each new starting town in books/src. */
    'frostline-depot': [
      { id: 'fd-lamps', title: 'Into the lamp ring',
        text: `Snow blows sideways across the pass until {who} {reaches|reach} the container wall of {town}. Warden-Captain Iselde Marr checks {party's} hands for frost-rot, nods once and points at the heat lamps. Quartermaster Hesk is already holding out a bowl of soup and a price list for winter wraps. Nobody fights inside the wall. {trouble} On the Shift Board, in red chalk, the depot asks for help with {adv}.` },
      { id: 'fd-crane', title: 'Lifted off the pass',
        text: `{Who} {wakes|wake} wrapped in blankets on the floor of the crane cab, with Tomas "Two Gloves" Brekk humming at the levers. He spotted {party} in a drift on the pass and lifted everyone in with the hook. "Lucky I was looking," he says. Below, Sister Ama Ollo is waiting with hot tea and questions. {town} is safe behind its wall. {trouble} Brekk nods at the Shift Board: {adv}.` }
    ],
    'glasspan': [
      { id: 'gp-shade', title: 'Out of the noon sun',
        text: `{Who} {staggers|stagger} into the shade of the billboards at {town} at high noon, boots hot from the glass. Dela Saint-Crow sells {party} water by the cup and shade by the hour, and the Hat Kid sells one hat. A jingle plays from a speaker nobody owns. The market keeps a truce under the Neon Prophet's sign. {trouble} The Billboard Board has a slip pinned with a bottle cap: {adv}.` },
      { id: 'gp-named', title: 'The jingle says a name',
        text: `{Who} {arrives|arrive} in {town} just as the jingle from the dead speakers stops, and a recorded voice says a name. Across the market, a trader puts down her scale and walks out onto the open glass. Sheriff Coyle Banner runs after her shouting. Doc Vashti looks at {party} and says, "You. You have legs. Help him." Inside the ring of signs nobody may start a fight. The Billboard Board lists {adv}.` }
    ],
    'frostfang-hold': [
      { id: 'ff-hound', title: 'Sniffed by Brannoch',
        text: `The trail climbs out of the pines and into snow, and {who} {reaches|reach} the antler gate of {town} at dusk. Brannoch, a grey hound as big as a pony, sniffs {party}, decides everyone is a guest, and lies back down. Kesra of the Drum beats the hour, and nothing crosses the antler line while she does. {trouble} On the Antler Board, a strip of red cloth marks {adv}.` },
      { id: 'ff-hearth', title: 'Thawing at the Long Hearth',
        text: `{Who} {wakes|wake} on a bench at the Long Hearth with frost still melting out of their furs. Huntmaster Orrin Tal's hunters found {party} on the high trail and carried everyone in. Old Mother Rusk is measuring {party} for wraps without asking. {town} is safe while the drum sounds. {trouble} The Huntmaster wants help with {adv}.` }
    ],
    'reedwater-stilts': [
      { id: 'rw-ladder', title: 'Up the ladder in the rain',
        text: `Rain hisses on the reeds as {who} {climbs|climb} the last ladder into {town}, forty huts on poles above the marsh. A woman in a reed raincoat hands {party} a cup of hot ginger tea before asking names. The frogs under the floors are silent, and the villagers keep glancing down. Nothing hostile climbs the poles. {trouble} On the Lantern Pole, a lit lantern holds a slip about {adv}.` },
      { id: 'rw-ferry', title: 'Poled across by the twins',
        text: `Pell and Pip, the ferry twins, pole {who} across the last deep channel to {town} for a copper and a story. On the way they point out a footprint in the mud bigger than their boat. Herbalist Wen Shu waits on the landing with a jar of sweet marsh water and a worried face. The village is a safe haven. {trouble} The Lantern Pole has a slip for {adv}.` }
    ],
    'coldstore-commons': [
      { id: 'cc-bay', title: 'Gloves on, weapons sheathed',
        text: `{Who} {walks|walk} into {town} on the north side of Last Light, where an ice Gate broke six years ago and the cold never left. Bay Boss Petra Lund assigns {party} a tent and a heater coil and points at the sign: GLOVES ON, WEAPONS SHEATHED. The Hunter Code holds here. {trouble} On the Bay Screen, in blue letters, the Scoreboard offers {adv}.` },
      { id: 'cc-watch', title: 'A watch in Warehouse Six',
        text: `{Who} {arrives|arrive} at {town} at shift change, and Hunter Sigrid Holm, a C-Rank Synth who never leaves, asks {party} to stand one watch with her outside Warehouse Six. Frost has crept another bay closer to the tents. Nils "Clipboard" Varga rates the new arrivals on his clipboard. The Commons is Guild ground and safe. The Bay Screen lists {adv}.` }
    ],
    'underpass-market': [
      { id: 'um-market', title: 'Buy something',
        text: `The highway overhead blocks the sky, and the reactor vent under the road keeps {town} warm at midnight. A bored Guild Hunter glances at {party's} empty license slot and says, "Welcome to the Underpass. Buy something." Madam Okafor waves a skill card from her stall. The Hunter Code holds between the pillars. {trouble} The Clear Wall has a Guild sticker on {adv}.` },
      { id: 'um-stream', title: 'A stream that won\'t end',
        text: `{Who} {wakes|wake} in a capsule in {town} to the sound of a crowd gathered around a phone. A streamer went live inside the sealed Gate under the vent grate, and the stream is still running. Pix pushes through and grabs {party's} arm. "You. New. Nobody's watching you yet. Perfect." Nobody may fight in the market. The Clear Wall lists {adv}.` }
    ],
    'cloud-sea-pavilion': [
      { id: 'cs-forms', title: 'Frost in the air',
        text: `{Who} {climbs|climb} out of the clouds onto a ledge of snow, and {town} floats ahead like a boat on white water. Disciples practice sword forms on the terrace, each cut leaving frost hanging in the air. Steward Bai Ning writes {party's} name in her ledger and assigns a guest mat. Killing is forbidden on these terraces. {trouble} The Snow Mission Board has {adv} carved in frost.` },
      { id: 'cs-spring', title: 'Thawed in the warm spring',
        text: `{Who} {wakes|wake} in the warm spring of the infirmary at {town}, half frozen from the climb. Physician Gu Lan checks {party's} pulse and pours a bitter tea. "You were nearly cloud," she says. Little Sister Mei watches from the door and says the humming sword below is counting. The pavilion is safe under the Laws of the Peaks. The Snow Mission Board lists {adv}.` }
    ],
    'lotus-lake-hermitage': [
      { id: 'll-plank', title: 'Mind the third plank',
        text: `Mist lies on the lake so thick that {town} seems to stand on cloud. An old woman fishing from the walkway says, without looking up, "Guests? Mind the third plank." {Who} {does|do}, mostly. The air smells of ginseng and a pill furnace roars somewhere. The Hundred Herbs' formation keeps beasts off the walkways. {trouble} A slip floats under a lotus leaf on the Lotus Board: {adv}.` },
      { id: 'll-furnace', title: 'The furnace that blew',
        text: `{Who} {arrives|arrive} at {town} the morning a pill furnace explodes. Alchemist Shen Yuqi stumbles out of the smoke, eyebrows gone, and asks {party} to hold a jar very still. Around the blast, the lotus is blooming black. Hermit Elder Qiao watches with her arms folded. The hermitage is a safe haven. The Lotus Board offers {adv}.` }
    ],
    'loading-dock': [
      { id: 'ld-late', title: 'Late arrivals',
        text: `The freight lift drops the last few feet with a bang, and {who} {steps|step} onto a loading dock as cold as a meat locker. A sign reads LATE ARRIVALS: PLEASE WAIT TO BE PROCESSED. A forklift drives over by itself and plays a laugh track. Dockmaster Grubb checks {party} off on the clipboard bolted to his arm. No timer runs until the bay doors open. {trouble} The Shipping Manifest lists {adv}.` },
      { id: 'ld-crate', title: 'A crate with your name',
        text: `{Who} {wakes|wake} on a pallet in the Loading Dock, wrapped in packing film, beside a crate that is ticking. The label names a contestant who has not arrived yet. Nurse Tilly unwraps {party} and says late arrivals always score high. The Host's face crackles on a dock monitor, very excited about a bonus challenge. Nothing can attack anyone here. The Shipping Manifest lists {adv}.` }
    ],
    'green-room': [
      { id: 'gn-couch', title: 'Two minutes, champs',
        text: `{Who} {comes|come} to on a velvet couch under a ring of makeup lights. Mirrors already have {party's} names written on them in lipstick, and a wall screen plays the arrival on loop with dramatic music. Stage Manager Quinn taps her watch. "Two minutes, champs. Or two hours. The timer doesn't start until you walk out there." {trouble} The Cue Cards list {adv}.` },
      { id: 'gn-card', title: 'A changed card',
        text: `{Who} {arrives|arrive} in the Green Room just as Wardrobe Mistress Velvet finds a contestant card that was rewritten overnight. The name on it is {party's}. Doc Sparkle goes pale under her glitter. The Writer swears it is not his handwriting. Nothing can hurt anyone backstage before the stage door opens. {trouble} On the Cue Cards board: {adv}.` }
    ],
    'snow-gate-shrine': [
      { id: 'sg-snow', title: 'Late through the Snow Gate',
        text: `The pillar of light sets {who} down in snow up to the knees at the Snow Gate Shrine. Prayer flags snap in the wind, and a bronze drum hangs from a frozen beam. Brother Hale keeps sweeping. "Late. Good. Fewer people to push." Through the iron gate the paddies steam red under a red moon. No incense burns until the gate opens. {trouble} A prayer flag on the line names {adv}.` },
      { id: 'sg-drum', title: 'The drum beats once',
        text: `{Who} {arrives|arrive} at the Snow Gate Shrine just as the bronze drum beats once by itself. Healer Su-Yin drops her bowl. Gao the Wrestler, a huge Wyrmblood challenger, says that is the sound that called his name, and asks {party} to come with him when he answers it. The shrine is safe until the incense is lit. The prayer flags list {adv}.` }
    ],
    'rain-pavilion': [
      { id: 'rp-tag', title: 'Please wait to be called',
        text: `Rain drums on green tile as {who} {appears|appear} in the Rain Pavilion of Waiting. Clerk Ah-Fen hands {party} a numbered wooden tag without looking up. "Please wait to be called. The rain will not stop. It never does." Across the flooded paddies the moon is red. No incense burns until someone rings the far bell. {trouble} The Tag Board lists {adv}.` },
      { id: 'rp-lantern', title: 'A lantern that will not go out',
        text: `{Who} {wakes|wake} on a straw mat in the Rain Pavilion of Waiting. Sister Lan is lighting a lantern for {party}, beside three that will not go out though their challengers are gone. Old Turtle at the rail says he hooked a numbered tag last night, and it was warm. Nothing can strike anyone here until the far bell rings. The Tag Board lists {adv}.` }
    ],
    'any': [
      { id: 'any-road', title: 'Off the road',
        text: `{Who} {reaches|reach} {town} at the end of a long road. {desc} It is a safe place to rest and resupply. The talk in town: {trouble} Word is also going around about {adv}.` },
      { id: 'any-wake', title: 'A bed by the fire',
        text: `{Who} {wakes|wake} in {a borrowed bed|borrowed beds} in {town}, with no clear memory of the last mile. {desc} Nobody here means harm, and the locals are glad of new faces. {trouble} By breakfast, everyone is talking about {adv}.` },
      { id: 'any-market', title: 'Market day',
        text: `It is market day in {town} when {who} {arrives|arrive}. {desc} Traders shout prices and children run between the stalls. It is a safe place to rest and resupply. {trouble} A notice by the well asks for help with {adv}.` }
    ]
  };

  function hash(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function hubId(town) {
    const id = town && town.id ? String(town.id) : '';
    if (STARTS[id]) return id;
    const n = String(town && town.name || '').toLowerCase();
    return /mossgate/.test(n) ? 'mossgate' : /guild row/.test(n) ? 'guild-row' : /outer court/.test(n) ? 'outer-court' : /lobby/.test(n) ? 'lobby' : /gate hall/.test(n) ? 'gate-hall' : 'any';
  }
  function list(world, town) { return (STARTS[hubId(town)] || STARTS.any).filter(s => !s.w || s.w === world); }
  function urlOrStore(param, key) {
    try { const q = new URLSearchParams(W.location.search).get(param); if (q) return q; } catch (e) {}
    try { return W.localStorage.getItem(key) || ''; } catch (e) { return ''; }
  }
  /* pick(world, town, seedKey, {avoid: [ids], remember: true}) -> start */
  function pick(world, town, seedKey, opts) {
    opts = opts || {};
    const P = list(world, town);
    if (!P.length) return null;
    const force = opts.force || api.force || urlOrStore('start', 'goc-start');
    if (force) { const f = P.find(s => s.id === force); if (f) return f; }
    const seed = opts.seed || api.seed || urlOrStore('startseed', 'goc-start-seed');
    let i = hash(seed || seedKey || Math.random()) % P.length;
    if (!seed) {
      const lk = 'goc-start-last:' + world + ':' + hubId(town);
      let last = '';
      try { last = W.localStorage.getItem(lk) || ''; } catch (e) {}
      const skip = new Set([last].concat(opts.avoid || []).filter(Boolean));
      for (let n = 0; n < P.length && skip.has(P[i].id); n++) i = (i + 1) % P.length;
      if (opts.remember !== false) { try { W.localStorage.setItem(lk, P[i].id); } catch (e) {} }
    }
    return P[i];
  }
  function sentence(t) { t = String(t || '').trim(); return t && !/[.!?"]$/.test(t) ? t + '.' : t; }
  function cap(t) { return t ? t[0].toUpperCase() + t.slice(1) : t; }
  /* render(start, {world, town, names, adv}) -> narration text */
  /* The adventure menu labels carry level notes ("Lights Out in Dimwater (level 1)") and a
     "Free play: surprise us" choice. Story text wants just the name, or the hub's own job. */
  function cleanAdv(a) {
    a = String(a || '').replace(/\s*·.*$/, '').replace(/\s*\([^)]*\)\s*$/, '').trim();
    if (!a || /^free play/i.test(a)) return '';
    return a.replace(/^(A|The) /, m => m.toLowerCase()); /* Claude Duet, 2026-12-19: "help with the Goblin Warrens" */
  }

  function render(start, ctx) {
    ctx = ctx || {};
    const names = (ctx.names || []).filter(Boolean);
    const solo = names.length <= 1;
    const who = names.length ? (names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0]) : 'the party';
    const party = solo && names.length ? names[0] : 'the party';
    const town = ctx.town || {};
    const hub = hubId(town);
    const words = Object.assign({}, WORDS[ctx.world] || WORDS.T, {
      town: town.name || 'town', trouble: sentence(town.trouble || ''), desc: sentence(town.desc || ''),
      adv: cleanAdv(ctx.adv) || (HUBS[hub] || HUBS.any).job,
      who, Who: cap(who), party, Party: cap(party), "party's": party + "'s"
    });
    let seen = 0;
    let out = String(start.text)
      .replace(/\{([^{}|]*)\|([^{}|]*)\}/g, (m, a, b) => (solo ? a : b))
      .replace(/\{([A-Za-z']+)\}/g, (m, k) => {
        /* A group is named once; after that it is "they", so four names don't repeat. */
        if ((k === 'who' || k === 'Who') && names.length > 1) { seen++; if (seen > 1) return k === 'Who' ? 'They' : 'they'; }
        return k in words ? words[k] : m;
      });
    out = out.replace(/\s+/g, ' ').replace(/\.\./g, '.').replace(/ \./g, '.').trim();
    return out.replace(/(^|[.!?]\s+)(the party)\b/g, (m, a, b) => a + 'The party');
  }
  /* The line the page puts in the DM prompt; app/tabledm.js reads the text after the bar. */
  function promptLine(start, text) { return 'STORY START: ' + start.id + ' (' + start.title + ') | ' + text; }
  /* ---------- Starting areas (Claude Duet, 2026-12-19) ----------
     Jonathan: "at the start of the game don't give options like what it normally does for where to start. Make multiple
     starting areas that is randomized that way it's never the same game being played." Then "Add both": lean the roll toward
     places that fit the heroes, and keep a short start code that replays the exact opening.
     Every Starter Town section in the books is a starting area (window.gocTown.startTowns, from app/tabledm.js), with
     KV Climate (cold, hot, wet, temperate, indoor) and KV Draws ("classes; peoples; backgrounds").
     roll(world, mode, heroes, {code, level}) -> { area: {id, name, climate, region, hub}, start: {id, title}, adv, code, fromCode, codeNote }
       - area: weighted random. Each area weighs 2, plus up to 4 for fit (class 2, people 4/3, background 2/3, averaged over the
         party; the main hero counts double). The area used last on this device weighs half, so repeats are rarer.
       - start: one of that area's opening scenes (STARTS above), skipping the one used last there on this device.
       - adv: the opening adventure, from the area's KV Opening (or the mode's list for the hubs), only ones the party's level fits.
     The code is 6 letters, like MC2K0Q: world (M or P), mode (C, A or D), area, scene and adventure (0-9, A-Z), and a check
     letter. roll() with that code returns the same opening. ?startcode=MC2K0Q (or localStorage goc-start-code) forces one. */
  const ADV_BASE = {
    T: ['Lights Out in Dimwater (level 1)', 'The Goblin Warrens (levels 1–3)', 'The Red Gate (levels 5–7)', 'A Rift Break in town', 'Free play: surprise us'],
    P: ['The Outer Disciple\'s Trial (level 1)', 'The Spirit Herb Valley (levels 1–3)', 'The Walker Wakes (levels 5–7)', 'The Tournament of a Hundred Peaks', 'Free play: surprise us']
  };
  function normMode(m) { m = String(m || 'CORE'); return /dive/i.test(m) ? 'DIVE' : /asc/i.test(m) ? 'ASC' : 'CORE'; }
  function normWorld(w) { return /^p/i.test(String(w || 'T')) ? 'P' : 'T'; }
  /* The adventures a new game can open with, in the same words as the old Begin menu (the page and the DM prompt use them). */
  function advList(world, mode) {
    world = normWorld(world); mode = normMode(mode);
    const lead = mode === 'ASC' ? [world === 'T' ? 'The Tutorial That Never Ended (level 1)' : 'The Pagoda of Nine Regrets (level 3)']
      : mode === 'DIVE' ? [world === 'T' ? 'Floor 1: The Mall at Midnight' : 'Floor 1: The Paddies of the Blood Moon'] : [];
    return lead.concat(ADV_BASE[world]);
  }
  function advNeed(a) { const m = /levels? (\d+)/.exec(a || ''); return m ? +m[1] : 1; }
  const B36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const MCH = { CORE: 'C', ASC: 'A', DIVE: 'D' };
  function encode(world, mode, t, s, a) {
    const body = (normWorld(world) === 'P' ? 'P' : 'M') + MCH[normMode(mode)] + B36[t % 36] + B36[s % 36] + B36[a % 36];
    return body + B36[hash('goc:' + body) % 36];
  }
  function decode(code) {
    const c = String(code || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
    if (c.length !== 6 || !/^[MP][CAD]/.test(c)) return null;
    if (B36[hash('goc:' + c.slice(0, 5)) % 36] !== c[5]) return null;
    const ix = ch => B36.indexOf(ch);
    return { world: c[0] === 'P' ? 'P' : 'T', mode: { C: 'CORE', A: 'ASC', D: 'DIVE' }[c[1]], t: ix(c[2]), s: ix(c[3]), a: ix(c[4]), code: c };
  }
  const low = s => String(s || '').toLowerCase().trim();
  /* How well a starting area fits the heroes: 0 to 6. */
  function fitScore(area, heroes) {
    const d = (area && area.draws) || [], cls = (d[0] || []).map(low), race = (d[1] || []).map(low), bg = (d[2] || []).map(low);
    let tot = 0, wt = 0;
    for (const h of heroes || []) {
      if (!h) continue;
      const w = h.hero ? 2 : 1, r = low(h.race);
      const m = (cls.includes(low(h.cls)) ? 3 : 0) + (race.some(x => x && (r === x || r.startsWith(x + ' ') || r.includes(x))) ? 2 : 0) + (bg.includes(low(h.bg)) ? 1 : 0);
      tot += m * w; wt += w;
    }
    return wt ? tot / wt : 0;
  }
  function store(k, v) { try { if (v === undefined) return W.localStorage.getItem(k) || ''; W.localStorage.setItem(k, v); } catch (e) {} return ''; }
  async function roll(world, mode, heroes, opts) {
    opts = opts || {};
    world = normWorld(world); mode = normMode(mode);
    const T = W.gocTown;
    let areas = [];
    try { areas = T && T.startTowns ? await T.startTowns(world, mode) : []; } catch (e) { areas = []; }
    if (!areas.length) { try { const h = T && T.starterTown ? await T.starterTown(world, mode) : null; if (h) areas = [h]; } catch (e) {} }
    if (!areas.length) return null;
    const advs = advList(world, mode);
    const top = Math.max(1, +opts.level || 0, ...(heroes || []).map(h => +(h && h.level) || 1));
    const code = opts.code || urlOrStore('startcode', 'goc-start-code');
    const d = code ? decode(code) : null;
    let codeNote = '';
    if (code && !d) codeNote = 'That start code does not look right, so this start was rolled.';
    else if (d && (d.world !== world || d.mode !== mode)) codeNote = 'That start code is for a ' + (d.world === 'P' ? 'Primal Age' : 'Machine Age') + ' ' + ({ CORE: 'Classic', ASC: 'Ascension', DIVE: 'Dungeon Dive' })[d.mode] + ' game, so this start was rolled.';
    const use = d && !codeNote && d.t < areas.length ? d : null;
    if (d && !codeNote && !use) codeNote = 'That start code names a starting area this version does not have, so this start was rolled.';
    const rnd = opts.rand || Math.random;
    let ti;
    const lastA = store('goc-area-last:' + world + mode);
    const weights = areas.map(a => (2 + fitScore(a, heroes) * 2 / 3) * (a.id === lastA && areas.length > 1 ? 0.5 : 1));
    if (use) ti = use.t;
    else {
      let r = rnd() * weights.reduce((x, y) => x + y, 0);
      ti = 0;
      for (let i = 0; i < areas.length; i++) { r -= weights[i]; if (r < 0) { ti = i; break; } }
    }
    const area = areas[ti];
    const P = list(world, area);
    let si = 0;
    if (use && use.s < P.length) si = use.s;
    else if (P.length) {
      const lastS = store('goc-start-last:' + world + ':' + hubId(area));
      si = Math.floor(rnd() * P.length);
      if (P.length > 1 && P[si].id === lastS) si = (si + 1) % P.length;
    }
    let ai = 0;
    /* Claude Duet, 2026-12-21: a start code's adventure must still suit the party's level (Grok note: PC0023 forced The Walker Wakes at level 1). */
    const codeAdvOk = use && use.a < advs.length && advNeed(advs[use.a]) <= top;
    if (use && use.a < advs.length && !codeAdvOk) codeNote = 'That start code\'s adventure (' + advs[use.a].replace(/\s*\(.*$/, '') + ') is for higher levels, so the adventure was rolled to suit your party.';
    if (codeAdvOk) ai = use.a;
    else {
      const named = (area.opening || []).map(o => advs.findIndex(a => low(a).startsWith(low(o)))).filter(i => i >= 0);
      /* Claude Duet, 2026-12-21 (playtest): a Dungeon Dive game rolled "The Tournament of a Hundred Peaks" at the Gate Hall. A Dive opens on its Floor 1 unless the area names an opening. */
      const diveF = normMode(mode) === 'DIVE' ? advs.findIndex(a => /^floor 1:/i.test(a)) : -1;
      const pool = (named.length ? named : diveF >= 0 ? [diveF] : advs.map((a, i) => i).filter(i => !/^free play|^the red gate|^the walker wakes/i.test(advs[i])))
        .filter(i => advNeed(advs[i]) <= top);
      const fits = pool.length ? pool : advs.map((a, i) => i).filter(i => advNeed(advs[i]) <= top && !/^free play/i.test(advs[i]));
      ai = fits.length ? fits[Math.floor(rnd() * fits.length)] : advs.length - 1;
    }
    if (!use && opts.remember !== false) {
      store('goc-area-last:' + world + mode, area.id);
      if (P[si]) store('goc-start-last:' + world + ':' + hubId(area), P[si].id);
    }
    return {
      area: { id: area.id, name: area.name, climate: area.climate || 'temperate', region: area.region || '', hub: ti === 0 },
      start: P[si] ? { id: P[si].id, title: P[si].title } : null,
      adv: advs[ai], code: encode(world, mode, ti, si, ai), fromCode: !!use, codeNote,
      weights: areas.map((a, i) => ({ id: a.id, w: Math.round(weights[i] * 10) / 10 }))
    };
  }
  /* The story start for a rolled opening (the same object pick() returns). */
  function startOf(world, area, id) { return list(world, area).find(s => s.id === id) || null; }

  const api = { pick, render, list, hubId, promptLine, hash, all: STARTS, force: '', seed: '', roll, advList, encode, decode, fitScore, startOf };
  W.gocStarts = api;
})();
