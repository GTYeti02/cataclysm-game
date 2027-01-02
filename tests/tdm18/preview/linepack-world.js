/* Claude Duet, 2026-12-29: Table DM line pack, moments outside fights (God, town, travel, quests, rest, talk), both ages.
   Format: Grok's NOTES.md entry of Dec 28, 8:20 PM CT (nested {pool} one level deep agreed Dec 29, 9:15 AM CT).
   Data only. Narration stays neutral: the DM describes, never judges. Check with: node tools/lines/check-packs.js */
(function () {
  var W = (window.GOC_LINES = window.GOC_LINES || { T: {}, P: {} });
  W.T = W.T || {}; W.P = W.P || {};
  function add(name, shapes, pools) {
    ['T', 'P'].forEach(function (a) {
      var m = { shapes: shapes.slice() }, k;
      for (k in pools) m[k] = (pools[k] && pools[k].T) ? pools[k][a].slice() : pools[k].slice();
      W[a][name] = m;
    });
  }

  /* ---------- shared age pools ---------- */
  var TOWN = {
    T: ['Generators thud behind the stalls.', 'Neon tubes stutter over the market lane.', 'Someone is welding two stalls down.', 'Kids chase a rolling hubcap past the gate.',
      'The smell of fried roots and engine grease hangs over everything.', 'A loudspeaker crackles out a curfew notice nobody reads.', 'Tarps snap over the lane in the wind.',
      'A guard on the wall taps a rifle against the rail.', 'Fuel cells hum in a locked cage by the door.', 'Gutted shipping crates serve as shopfronts.', 'Water ration tags hang from every belt.',
      'A broken screen above the square plays the same ten seconds of an old advert.', 'Scrap wind chimes clatter in a doorway.', 'Ash dusts the counter no matter how often it gets wiped.',
      'A dog with a metal leg trots past.', 'Wires sag between rooftops, strung with patched lights.', 'The gate creaks shut behind a salvage cart.', 'A preacher of some machine god mutters at the corner.',
      'Steam leaks from a pipe that nobody owns.', 'Barter talk rattles through the market like hail.', 'An old radio plays songs from before the fall.', 'Boots ring on the steel walkway.',
      'Somebody is selling hot water by the cup.', 'Rust-red banners mark the holdfast\u2019s colors.'],
    P: ['Paper lanterns sway over the market lane.', 'Incense drifts from a roadside shrine.', 'A sect disciple strides past with a sword on each hip.', 'Children practice stances in the square.',
      'Steam rises from a dumpling stall.', 'Herb bundles hang drying from every eave.', 'A gong sounds from the hill temple.', 'Spirit-beast pelts hang outside the tanner\u2019s.',
      'Moss grows thick on the old stone walls.', 'A cart of glowing mushrooms rattles by.', 'An elder sits under a tree, eyes closed, breathing slow.', 'Wind bells ring from the gatehouse.',
      'The street smells of ink, rain and frying oil.', 'A notice board flutters with sect recruitment posters.', 'Roots have split the paving and nobody minds.', 'Fishermen haul a net of silver carp.',
      'A pill-seller hawks remedies from a lacquered box.', 'Two cultivators bow stiffly at the crossroads.', 'A tea house spills laughter into the lane.', 'The river runs clear past the washing steps.',
      'Fireflies gather above the rooftops at dusk.', 'A tame crane picks through the gutter.', 'Talismans are pasted over every doorway.', 'Stone guardians flank the gate, worn smooth by hands.']
  };
  var ROAD = {
    T: ['The road is cracked asphalt and weeds.', 'Burned-out cars line the shoulder.', 'Power pylons march away, every cable cut.', 'A billboard peels in long strips overhead.',
      'Dust devils spin across the flats.', 'The overpass ahead has lost its middle.', 'A drone circles far off, then loses interest.', 'Old road signs point to towns that are gone.',
      'Tire tracks cut fresh across the old lane lines.', 'The wind carries a smell of chemicals.', 'A rail line runs beside the road, rails stripped.', 'Rubble heaps rise like small hills.',
      'Shadows of dead towers fall long across the road.', 'A gas station stands gutted, pumps ripped out.', 'The ground hums near a buried cable.', 'Crows pick over a wrecked truck.',
      'The sky is a dull copper.', 'A fence of welded car doors marks someone\u2019s territory.', 'Puddles shine with an oily rainbow.', 'An old bus stop shelters nothing but rust.',
      'Mile markers count down to nowhere.', 'A tunnel mouth yawns in the hillside.', 'Glass glitters in the ditches.', 'Static whispers from a roadside speaker.'],
    P: ['The path winds between moss-covered boulders.', 'Old stone steps climb into the mist.', 'Giant ferns arch over the trail.', 'A spirit stream crosses the path, humming faintly.',
      'Wildflowers glow softly at the edges of the road.', 'The trail passes a toppled statue grown over with roots.', 'Bird calls echo through the canopy.', 'A rope bridge sways over a gorge.',
      'Cliffs rise on one side, carved with faded sutras.', 'Mushrooms the size of tables crowd a clearing.', 'The wind smells of pine and rain.', 'A waystation shrine stands half buried in ivy.',
      'Deer tracks cross the mud.', 'The road follows a river bright with ley-light.', 'Mountain peaks hide in cloud.', 'Bamboo groves whisper along the path.',
      'A ruined pagoda leans over the valley.', 'Vines hang like curtains across the trail.', 'Qi thickens in the air near a ley spring.', 'Moss softens every footstep.',
      'An old sect boundary stone marks the way.', 'Fog pools in the hollows.', 'Petals drift down from flowering trees.', 'The sound of a distant waterfall follows the road.']
  };
  var CAMP = {
    T: ['The fire burns low in a cut-down oil drum.', 'Scrap sheets lean together into a windbreak.', 'A battered lantern hisses on a hook.', 'Somebody rigs a tripwire of old cable.',
      'Ration tins warm by the coals.', 'The ruins creak and settle around the camp.', 'A radio hisses with nothing on it.', 'Stars show faintly through the haze.',
      'The wind rattles loose metal somewhere close.', 'Boots come off for the first time all day.', 'A gutted van makes a fair roof.', 'Coffee that is mostly chicory bubbles in a can.',
      'Blankets smell of smoke and engine oil.', 'Distant lights move on the horizon, then go out.', 'Gear gets checked twice over.', 'Someone hums an old song under their breath.'],
    P: ['The fire crackles under an old cedar.', 'A spirit lamp glows soft blue by the bedrolls.', 'Night insects sing in the grass.', 'The moon rises over the ridge.',
      'Herbal tea steeps in a clay pot.', 'Fireflies drift around the camp.', 'Somewhere a night bird calls.', 'The stars are thick and bright.',
      'Warding talismans are pinned to nearby trunks.', 'The river murmurs close by.', 'Moss makes a soft bed.', 'Qi settles as the fire burns down.',
      'Leaves rustle overhead.', 'Someone meditates by the flames.', 'Rice cooks in a battered pot.', 'Wind sighs through the pines.']
  };
  var DIVINE = {
    T: ['Every screen in sight flickers at once.', 'Static fills the air.', 'Dead machines whir to life for a heartbeat.', 'The ground hums like a reactor.', 'Neon bleeds into the clouds.',
      'Every radio in the region speaks the same word.', 'Power surges through the old lines.', 'The sky flickers like a failing screen.', 'Sirens wail, then cut out together.', 'A voice crackles through every speaker.',
      'Old circuits glow behind cracked walls.', 'The air smells of ozone.', 'Machines everywhere stop and listen.', 'A pulse rolls out across the wastes.', 'Light floods the ruins.', 'Distant engines roar and fall silent.',
      'Satellite dishes on every roof swing to point the same way.', 'Lights come on in towers dark for a century.', 'A hum rises from the ground, deep as a power plant.', 'Every compass needle spins.',
      'Drones drop from the sky and hover, waiting.', 'Code scrolls across every cracked screen.', 'The wind carries a hiss of feedback.', 'Rust lifts from the metal like a cloud.'],
    P: ['Thunder rolls across a clear sky.', 'The mountains seem to bow.', 'Qi rushes like a river through the air.', 'Every bell in the region rings at once.', 'Clouds part like a curtain.',
      'The trees fall silent.', 'Spirit lights rise from the earth.', 'A great wind sweeps the land.', 'The rivers pause in their beds.', 'Stars appear in the daylight.',
      'Petals fall from every tree at once.', 'The ground hums with deep qi.', 'Beasts across the valley lift their heads.', 'An eye seems to open in the sky.', 'Light pours down like water.', 'The world holds its breath.']
  };

  /* ---------- God ---------- */
  add('ruling', [
    '{sign} {god} {weighs} {hero} and {speak}: {verdict} {close}',
    '{god} {speak} {mood}: {verdict} {sign} {close}',
    '{sign} The word of {god} {lands} {hero} {mood}: {verdict} {close}',
    '{god} {weighs} {hero} and {speak}: {verdict}',
    '{verdict} {sign}'
  ], {
    sign: DIVINE,
    speak: ['speaks', 'gives judgment', 'answers', 'rules', 'decides', 'pronounces', 'makes it known', 'declares', 'lets the verdict fall', 'answers the call',
      'turns attention here', 'breaks the silence', 'renders a decision', 'makes the will plain', 'settles it', 'responds', 'issues a decree', 'gives an answer',
      'lets it be known', 'hands down the ruling', 'chooses', 'replies', 'deigns to answer', 'makes a ruling'],
    lands: ['falls upon', 'settles over', 'reaches', 'finds', 'comes down on', 'rolls over', 'touches', 'presses on', 'arrives for', 'descends on', 'rings out over', 'washes over',
      'wraps around', 'circles', 'weighs on', 'singles out', 'turns toward', 'calls out', 'catches', 'names', 'marks', 'looks upon', 'judges', 'answers'],
    mood: ['without anger', 'softly', 'in a voice that shakes the ground', 'without a trace of doubt', 'slowly', 'in a whisper heard everywhere', 'coolly',
      'with something like amusement', 'flatly', 'in many voices at once', 'with ancient patience', 'like rolling thunder', 'plainly', 'without hurry',
      'in a tone that brooks no question', 'gently', 'with cold precision', 'warmly', 'curtly', 'from everywhere at once', 'like a struck bell', 'evenly', 'at length', 'in one word'],
    weighs: ['weighs', 'considers', 'studies', 'measures', 'looks long at', 'judges', 'turns attention to', 'regards', 'sizes up', 'examines', 'peers at', 'notices',
      'watches', 'tests', 'listens to', 'reads', 'searches', 'sees through', 'contemplates', 'turns to', 'eyes', 'gauges', 'takes the measure of', 'inspects'],
    verdict: ['so it will be.', 'the matter is closed.', 'what was asked is given.', 'the scales tip.', 'the outcome is set.', 'the deed stands.', 'the choice is honored.',
      'nothing will change it now.', 'the world bends to fit.', 'the request is heard.', 'the price is set.', 'it is done.', 'the path is chosen.', 'the decision holds.',
      'mortals must live with it.', 'the balance shifts.', 'fate takes a new shape.', 'the answer is final.', 'there is no appeal.', 'the ruling stands.',
      'the world will remember.', 'consequence follows.', 'let it unfold.', 'thus it is written.'],
    close: ['Mortals feel it in their bones.', 'The world moves on, changed.', 'Nobody argues with a god.', 'The story turns here.', 'What follows belongs to the living.',
      'The heavens go quiet again.', 'Every faction takes note.', 'Somewhere, someone pays for it.', 'Somewhere, someone gains from it.', 'The air settles.', 'That is that.',
      'Power has spoken.', 'All that remains is to see what comes of it.', 'The wheel turns.', 'Ripples spread outward.', 'Nothing is quite the same.', 'Divine will is plain now.',
      'The world adjusts.', 'Even the wind waits.', 'It cannot be undone.', 'The die is cast.', 'Silence returns.', 'Watch what grows from it.', 'History bends.']
  });

  add('judgment', [
    '{sign} {god} {looks} {hero} {how}. {verdict} {close}',
    '{sign} {hero} {stands} as {god} {looks} the mortal {how}. {verdict} {close}',
    '{god} {looks} {hero}. {verdict} {close}',
    '{hero} {stands}. {verdict} {sign}',
    '{verdict} {close}'
  ], {
    sign: DIVINE,
    looks: ['weighs', 'judges', 'looks into', 'measures', 'sees all of', 'reads the deeds of', 'turns to', 'studies', 'examines', 'considers', 'takes the measure of',
      'tests', 'sifts', 'looks through', 'holds up', 'examines the heart of', 'stares down', 'gazes upon', 'searches', 'peers into', 'lays bare', 'calls forth', 'confronts', 'beholds'],
    how: ['without blinking', 'for a long moment', 'in silence', 'with interest', 'coldly', 'thoroughly', 'deeply', 'from every side', 'down to the bone', 'all at once',
      'patiently', 'with ancient eyes', 'without mercy or favor', 'calmly', 'in full', 'one deed at a time', 'bit by bit', 'from first breath to now', 'carefully', 'utterly',
      'quietly', 'plainly', 'with total attention', 'unhurried'],
    stands: ['stands still', 'waits', 'holds ground', 'looks up', 'does not flinch', 'kneels', 'stands tall', 'breathes slowly', 'meets the gaze', 'keeps silent',
      'braces', 'stands firm', 'bows the head', 'stays upright', 'waits for it', 'holds steady', 'stands bare', 'offers no excuse', 'says nothing', 'stands ready',
      'lifts the chin', 'stands open', 'trembles but stays', 'lets it come'],
    verdict: ['Every deed is counted, the dark and the bright alike.', 'The deeds are what they are.', 'Nothing is hidden.', 'The weight is measured.', 'A verdict forms.',
      'Every choice is seen.', 'The scales do not lie.', 'The past stands as it was.', 'The record is complete.', 'All of it is known.', 'Choices have weight.',
      'There is no pretending here.', 'The truth stands plain.', 'The tally is made.', 'Judgment is rendered.', 'It is weighed and settled.', 'The account closes.',
      'The soul is read.', 'The past answers for itself.', 'It is seen as it is.', 'Nothing more needs saying.', 'The mark is made.', 'A path is confirmed.', 'So the deeds declare.'],
    close: ['What comes next follows from it.', 'Mortals live with what gods decide.', 'The world will reflect it.', 'There is no appeal.', 'It is final.', 'Consequence follows.',
      'The path ahead is set.', 'Remember this.', 'Nothing is erased.', 'The world takes note.', 'All will see it.', 'Let it be.', 'So it stands.', 'Onward, then.',
      'The god turns away.', 'Silence follows.', 'The moment passes.', 'It is written.', 'Witnesses whisper.', 'Change begins.', 'Power has noticed.', 'Fate shifts.',
      'Mark it well.', 'The story goes on.']
  });

  add('curse', [
    '{sign} {god} {lays} {curse} on {hero}. {feel} {close}',
    '{sign} {god} {lays} {curse} on {hero}, {result}. {close}',
    '{sign} {hero} {feel2} as {curse} {settles}. {close}',
    '{curse} {settles}. {hero} {feel2}.',
    '{feel} {close}'
  ], {
    sign: DIVINE,
    lays: ['lays', 'brands', 'drops', 'places', 'casts', 'binds', 'seals', 'sets', 'presses', 'stamps', 'pours', 'hangs', 'weaves', 'speaks', 'heaps', 'brings down',
      'visits', 'unleashes', 'inflicts', 'burns', 'sends', 'loosens', 'calls down', 'lets fall'],
    curse: ['a curse', 'a heavy mark', 'a shadow', 'a burden', 'a blight', 'a doom', 'a hex', 'misfortune', 'a weight', 'a sign of displeasure', 'ill luck', 'a sigil of wrath',
      'a cold mark', 'a binding', 'a creeping rot', 'a hunger', 'bad fortune', 'a sorrow', 'a gnawing doubt', 'a sickness', 'a spell of ruin', 'an omen', 'a black thread', 'a fading'],
    settles: ['settles', 'takes hold', 'sinks in', 'clings', 'spreads', 'tightens', 'lands', 'seeps in', 'coils', 'roots deep', 'burrows', 'closes', 'sticks', 'grips',
      'wraps tight', 'lingers', 'bites', 'blooms', 'stays', 'binds fast', 'nests', 'creeps in', 'falls', 'grows'],
    feel: ['A chill runs through the bones.', 'Light seems dimmer.', 'Strength drains.', 'Every step feels heavier.', 'Luck turns sour.', 'Shadows lean closer.',
      'The skin crawls.', 'Breath comes harder.', 'Something is wrong now.', 'The world turns cold.', 'Food tastes of ash.', 'Dreams go dark.', 'Pain lingers longer.',
      'Animals shy away.', 'The mark aches.', 'Hope thins.', 'Fortune frowns.', 'Wounds heal slower.', 'Nerves fray.', 'Whispers follow.', 'Every coin feels lighter.',
      'Old wounds throb.', 'The air grows thick.', 'Sleep will not come easy.'],
    feel2: ['shudders', 'goes pale', 'staggers', 'gasps', 'feels it land', 'stiffens', 'sways', 'clutches the chest', 'grits teeth', 'freezes', 'reels', 'blinks hard',
      'shivers', 'sinks to a knee', 'goes cold', 'stumbles', 'winces', 'groans', 'feels lighter, emptier', 'grows still', 'tenses', 'flinches', 'feels the weight', 'falters'],
    result: ['and the world grows colder', 'and luck turns away', 'and strength ebbs', 'and the air goes heavy', 'and shadows gather', 'and nothing feels right',
      'and the mark burns', 'and the path darkens', 'and fortune sours', 'and every step drags', 'and dreams turn grim', 'and the hand shakes', 'and pain deepens',
      'and hope dims', 'and friends notice', 'and the body weakens', 'and the spirit wilts', 'and the road narrows', 'and silence follows', 'and the price begins',
      'and doubt creeps in', 'and the days grow long', 'and every coin weighs more', 'and the gods watch'],
    close: ['Gods do not forget.', 'The price is set.', 'Bear it.', 'It will not lift easily.', 'There may be a way to break it.', 'Live with it, or find a cure.',
      'The mark remains.', 'So it is.', 'Endure.', 'Divine wrath is patient.', 'A heavy road ahead.', 'Others will notice the mark.', 'It lingers.', 'Some debts are paid slowly.',
      'Carry it well.', 'Fate tightens.', 'The world shifts against them.', 'It is done.', 'Heaven has spoken.', 'Darkness stays close.', 'The weight is real.',
      'Every step costs more now.', 'The curse holds.', 'Time will tell.']
  });

  add('blessing', [
    '{sign} {god} {grants} {gift} to {hero}. {feel} {close}',
    '{sign} {god} {grants} {gift} to {hero}, {result}. {close}',
    '{sign} {hero} {feel2} as {gift} {settles}. {close}',
    '{gift} {settles}. {hero} {feel2}.',
    '{feel} {close}'
  ], {
    sign: DIVINE,
    grants: ['grants', 'gives', 'bestows', 'sends', 'hands', 'imparts', 'offers', 'lends', 'confers', 'accords', 'presents', 'entrusts', 'awards', 'brings', 'allots', 'offers up',
      'gifts', 'extends', 'sends down', 'gives back', 'passes down', 'passes', 'delivers', 'yields'],
    gift: ['a blessing', 'favor', 'strength', 'good fortune', 'a spark of power', 'grace', 'a sign of favor', 'protection', 'vigor', 'clarity', 'luck', 'a warm light',
      'a boon', 'resolve', 'a ward', 'a second wind', 'a mark of favor', 'divine fire', 'a gift', 'renewal', 'courage', 'endurance', 'insight', 'a quiet strength'],
    settles: ['settles', 'takes hold', 'sinks in', 'glows', 'spreads', 'blooms', 'lands', 'flows in', 'wraps close', 'roots deep', 'kindles', 'fills every limb', 'stays',
      'rises', 'warms', 'shines', 'lingers', 'builds', 'answers', 'grows', 'sparks', 'shimmers', 'lifts', 'comes'],
    feel: ['Warmth floods through.', 'Breath comes easy.', 'Wounds ache less.', 'The world looks sharper.', 'Every step feels lighter.', 'Fear loosens its grip.',
      'Strength hums in the hands.', 'Luck feels close.', 'The heart steadies.', 'Fatigue melts.', 'Light seems kinder.', 'Old pain fades.', 'Focus sharpens.',
      'The spirit lifts.', 'Skin tingles.', 'Hope rises.', 'Muscles loosen.', 'Doubt quiets.', 'The air tastes sweet.', 'The mark glows.', 'Fortune smiles.',
      'Hands stop shaking.', 'Sleep will come easy tonight.', 'Courage burns.'],
    feel2: ['straightens', 'breathes deep', 'smiles', 'glows faintly', 'feels it land', 'stands taller', 'laughs', 'closes both eyes', 'steadies', 'feels lighter',
      'kneels', 'looks up', 'trembles', 'sighs', 'brightens', 'flexes a hand', 'grins', 'tears up', 'goes still', 'blinks', 'feels whole', 'feels the warmth', 'exhales', 'rises'],
    result: ['and the world feels warmer', 'and luck turns close', 'and strength flows', 'and the air brightens', 'and doubt fades', 'and everything feels possible',
      'and the mark glows', 'and the path clears', 'and fortune smiles', 'and every step quickens', 'and dreams turn bright', 'and the hands steady', 'and pain fades',
      'and hope rises', 'and friends notice', 'and the body mends', 'and the spirit soars', 'and the road opens', 'and calm follows', 'and the gift begins',
      'and courage grows', 'and the days grow lighter', 'and coins seem to find their way', 'and the gods watch'],
    close: ['Gods remember their favorites.', 'Use it well.', 'Favor is fleeting.', 'A rare gift.', 'Power given can be taken back.', 'Spend it wisely.', 'The mark remains.',
      'So it is.', 'A good day.', 'Divine favor is real.', 'An easier road ahead.', 'Others will notice the glow.', 'It lingers.', 'Every boon has a reason.',
      'Carry it well.', 'Fate loosens.', 'The world leans in.', 'It is done.', 'Heaven has spoken.', 'Light stays close.', 'The gift is real.', 'Every step costs less now.',
      'The blessing holds.', 'Time will tell.']
  });
  /* ---------- Town ---------- */
  var MANNER = ['with a quick smile', 'without much interest', 'with a slow nod', 'warily', 'with a tired grin', 'brightly', 'with narrowed eyes', 'not unkindly',
    'with practiced ease', 'like an old friend', 'with a grunt', 'cheerfully', 'over a pair of cracked spectacles', 'with a shrewd look', 'between bites of a meal',
    'without looking up at first', 'with a wink', 'carefully', 'with open curiosity', 'flatly', 'in a low voice', 'with a crooked smile', 'briskly', 'politely'];
  var SHOPACT = ['looks up from the counter', 'wipes both hands on an apron', 'sets down a half-mended lamp', 'leans on the counter', 'waves the party in',
    'puts away a ledger', 'straightens a row of jars', 'steps out from the back', 'stubs out a pipe', 'pushes a stool aside', 'peers over the shelves',
    'swings both feet off the counter', 'stops sweeping', 'tucks a pencil behind one ear', 'closes a heavy book', 'raises a hand in greeting', 'shoos a cat off the scales',
    'rises from a stool', 'lowers a loupe', 'pockets a few coins', 'finishes counting stock', 'nods toward the shelves', 'brushes dust off the till', 'puts down a cup of tea'];
  add('shopGreet', [
    '{scene} {npc} {act} {how}. "{greet} {pitch}"',
    '{npc} {act} {how}. "{greet} {pitch}" {close}',
    '"{greet}" {npc} {act} {how}. "{pitch}" {scene}',
    '"{greet} {pitch}" {npc} {act}.',
    '{scene} "{greet} Welcome to {town}." {npc} {act}.'
  ], {
    scene: TOWN, act: SHOPACT, how: MANNER,
    greet: ['In you come.', 'Mind the step.', 'Buying or selling?', 'Well, look who it is.', 'Door sticks; give it a shove.', 'Take your time.',
      'Back again?', 'You look like you need something.', 'Haven\u2019t seen you before.', 'Wipe your boots.', 'Customers. Good.', 'What can I do for you?',
      'Close the door behind you.', 'Out of the wind, quick.', 'Early birds, eh?', 'Late, but I\u2019m still open.', 'Travelers, by the look.', 'Have a look around.',
      'Don\u2019t touch the red jars.', 'Coin first, questions after.', 'Ah, finally, someone with money.', 'Shop\u2019s open.', 'Good day.', 'Hello there.'],
    pitch: {
      T: ['Fresh cells, charged this morning.', 'Everything here works, mostly.', 'Best salvage this side of the Heap.', 'Clean water, real ammunition, no rust.',
        'Prices are fair, for these days.', 'I trade in parts, food and favors.', 'Filters, fuses, fixings, the lot.', 'If it hums, I can sell it to you.',
        'Got a crate of old-world tins in yesterday.', 'Rifle rounds by the box, if you\u2019re quick.', 'Med-patches, the good kind.', 'I don\u2019t sell junk, whatever they say.',
        'Batteries tested on the spot.', 'Tools that still turn.', 'Everything salvaged honest, more or less.', 'Spare parts for anything with a motor.',
        'Rations that won\u2019t kill you.', 'Fuel, if the price is right.', 'Got a working torch or two.', 'Goggles, gloves, good boots.', 'Ask about the scrap-iron specials.',
        'Wire by the yard, tape by the roll.', 'Gear that goes bang, and kits to fix it.', 'Nothing here glows unless it should.'],
      P: ['Pills fresh from the furnace.', 'Herbs gathered at dawn on the high slopes.', 'Talismans drawn by a real master.', 'Spirit-beast cores, cleaned and graded.',
        'Prices are fair, for these days.', 'Manuals, if you can read them.', 'Silk, salves and sword oil.', 'Everything here has qi in it, somewhere.',
        'Tea that clears the meridians.', 'Bows strung with spirit-silk.', 'Remedies the Hundred Herbs folk would envy.', 'I don\u2019t sell fakes, whatever they say.',
        'Charms tested on the spot.', 'Blades from the mountain forges.', 'Everything gathered honest, more or less.', 'Healing roots and burning ones.',
        'Dried rations for the long road.', 'Lamp oil from moon-moths.', 'Incense for any altar.', 'Sandals, cloaks, good rope.', 'Ask about the river jade.',
        'Needles of real bronze.', 'These wares bless, or bite.', 'Nothing here is cursed unless you ask.']
    },
    close: ['The shop smells of dust and old trade.', 'A bell above the door is still swinging.', 'Shelves sag under goods of every kind.', 'Prices are chalked on a board.',
      'The counter is scarred from years of haggling.', 'Somewhere in the back, something ticks.', 'Every corner is stacked to the roof.', 'Light falls through a dirty window.',
      'A sign says no credit, no refunds.', 'The floor creaks.', 'Goods hang from hooks overhead.', 'A scale waits on the counter.', 'It is warmer in here.',
      'A ledger lies open beside the till.', 'Locked cases glint at the back.', 'Somewhere a kettle starts to whistle.', 'Old coins are nailed above the door for luck.',
      'Boxes are stamped with marks from far away.', 'A guard dog sleeps under the counter.', 'The air is thick with odd smells.', 'Every price is negotiable, apparently.',
      'The place is cramped but tidy.', 'A curtain hides the back room.', 'Lamp light flickers over the stock.']
  });

  var COINS = ['counts the coins', 'bites a coin', 'weighs the coins', 'sweeps the coins away', 'stacks the coins neatly', 'checks each coin', 'pockets the money',
    'drops the coins in a tin', 'rings a coin on the counter', 'tallies the payment', 'takes the money', 'tucks the coins away'];
  add('shopBuy', [
    '{scene} {npc} {hand} {item} {how}. "{price}. {sayBuy}" {close}',
    '{npc} {coins} {how} and {hand2} {item} across. "{sayBuy}" {close}',
    '"{price} for {item}," {npc} {says} {how}, {gesture}. "{sayBuy}" {close}',
    '{scene} {item} changes hands for {price}.',
    '{npc} {hand} {item}. "{sayBuy}"',
    '{scene} "{sayBuy}" {npc} {coins}.'
  ], {
    scene: TOWN, how: MANNER, coins: COINS.concat(['clinks the coins together', 'sorts the coins by size', 'holds a coin to the light', 'nods at the payment',
      'checks the coins twice', 'scrapes the coins into a drawer', 'jingles the purse', 'flips one coin, catches it', 'counts under the breath', 'snaps the cashbox shut',
      'slides the coins off the edge', 'whistles at the sum']),
    hand: ['wraps up', 'passes over', 'sets down', 'slides across', 'hands over', 'bundles up', 'pulls down', 'fetches', 'boxes up', 'ties up', 'hands across',
      'lifts down', 'parcels up', 'unhooks', 'brings out', 'unlocks and hands over', 'drags out', 'digs out', 'shows off', 'polishes', 'dusts off', 'turns over', 'presents', 'offers'],
    hand2: ['slides', 'pushes', 'passes', 'hands', 'nudges', 'sets', 'tosses', 'turns', 'lays', 'eases', 'shoves', 'walks'],
    says: ['says', 'announces', 'quotes', 'states', 'calls out', 'mutters', 'declares', 'offers', 'answers', 'grins', 'shrugs', 'notes'],
    gesture: ['tapping the counter', 'holding out a palm', 'eyeing the purse', 'not budging', 'pointing at the price board', 'already reaching for wrapping',
      'drumming fingers', 'leaning closer', 'arms folded', 'one brow raised', 'waiting', 'smiling', 'with a nod at the shelf', 'chin up', 'patient as stone',
      'tapping a ledger', 'shrugging', 'eyes on the coins', 'hand out', 'all business', 'not unfriendly', 'firm about it', 'friendly enough', 'quick about it'],
    sayBuy: ['Pleasure doing business.', 'Good choice.', 'That\u2019ll serve you well.', 'Come back alive and buy more.', 'No refunds, mind.', 'You got the last one.',
      'Treat it well.', 'Fair trade.', 'That\u2019s that.', 'Tell your friends.', 'Careful, it\u2019s heavier than it looks.', 'I\u2019d have taken less, but don\u2019t tell anyone.',
      'You won\u2019t regret it.', 'Use it in good health.', 'A sound purchase.', 'Mind how you carry it.', 'That one\u2019s a favorite.', 'Lucky you came today.',
      'Bring it back if it breaks; I\u2019ll laugh.', 'Off you go.', 'Anything else?', 'Sold.', 'Spend wisely out there.', 'Hope it saves your life.'],
    close: ['The deal is done.', 'Coins clink into the till.', 'The shelf looks a little emptier.', 'Trade, the oldest magic.', 'Both sides look satisfied.',
      'The ledger gets a new line.', 'A fair exchange.', 'Purse lighter, pack heavier.', 'Commerce survives anything.', 'The shopkeeper hums, pleased.', 'Business is good today.',
      'Another sale.', 'Done.', 'It goes in the pack.', 'The bell over the door jingles.', 'Supplies secured.', 'Ready for the road.', 'Money well spent, maybe.',
      'A handshake seals it.', 'No haggling needed.', 'The price was right.', 'Simple as that.', 'Bought and paid for.', 'Now it\u2019s yours.']
  });

  add('shopSell', [
    '{scene} {npc} {look} {item} {how}. "{offer} {price}." {close}',
    '{npc} {look} {item}, {judge}. "{offer} {price}. {sayEnd}"',
    '"{price} for {item}," {npc} {says} {how}, {judge}. "{sayEnd}" {close}',
    '{npc} {look} {item}. "{offer} {price}." {close}',
    '{scene} {npc} {look} {item}, {judge}. "{offer} {price}. {sayEnd}"',
    '{scene} "{offer} {price}," says {npc}.'
  ], {
    scene: TOWN, how: MANNER,
    look: ['turns over', 'squints at', 'weighs', 'inspects', 'sniffs', 'taps', 'holds up to the light', 'tests', 'pokes at', 'shakes', 'examines', 'studies', 'prods',
      'looks over', 'peers at', 'turns around', 'hefts', 'checks', 'flips', 'tugs at', 'runs a thumb over', 'measures', 'considers', 'eyes'],
    judge: ['frowning', 'lips pursed', 'clicking the tongue', 'humming', 'unimpressed', 'pleasantly surprised', 'doing sums', 'one eye shut', 'slowly', 'carefully',
      'muttering a figure', 'brows up', 'nodding a little', 'with a sniff', 'not giving much away', 'hiding a smile', 'tapping a tooth', 'sighing', 'thinking',
      'stone-faced', 'scratching the chin', 'grudgingly', 'interested', 'pretending not to care'],
    says: ['says', 'offers', 'decides', 'states', 'counters', 'declares', 'answers', 'grunts', 'quotes', 'announces', 'proposes', 'settles on'],
    offer: ['I can do', 'Best I can offer is', 'Seen better. I\u2019ll give', 'Not bad. Say', 'Hm. Call it', 'Worth maybe', 'Fair price is', 'Tell you what:',
      'I\u2019ll go as high as', 'Times are hard. I\u2019ll give', 'Take it or leave it:', 'Final offer,', 'For you,', 'Market rate is', 'I\u2019ll pay', 'Let\u2019s say',
      'Hmm. Maybe', 'I could part with', 'All right:', 'Gut says', 'Honest number:', 'Can\u2019t go past', 'Today only,', 'My ledger says'],
    sayEnd: ['Take it or leave it.', 'That\u2019s honest.', 'Nobody else will pay more.', 'I\u2019m doing you a favor.', 'Deal?', 'Don\u2019t haggle, I\u2019m tired.',
      'That\u2019s more than fair.', 'Shake on it?', 'Up to you.', 'Coin\u2019s ready when you are.', 'Hard times, low prices.', 'I have three of these already.',
      'Clean it next time.', 'Where\u2019d you find this, anyway?', 'Don\u2019t tell me the story.', 'I won\u2019t ask.', 'Fine work, that.', 'Somebody will want it.',
      'Could be worse.', 'That\u2019s my number.', 'Well?', 'It\u2019s a fair number.', 'Ask anyone.', 'Done thinking.'],
    close: ['The coins wait on the counter.', 'The decision is the seller\u2019s.', 'A fair offer, by market standards.', 'Haggling is an option.', 'The shopkeeper waits.',
      'The scale tips.', 'Trade goes on.', 'Silence while sums are done.', 'Somewhere a clock ticks.', 'Coins glint.', 'The ledger is ready.', 'An honest number, probably.',
      'A deal is close.', 'The till stands open.', 'Hands hover over the coins.', 'Negotiations begin.', 'The price hangs in the air.', 'Take the money or walk.',
      'Buyer meets seller.', 'All quite civil.', 'Everyone has a price.', 'The counter waits.', 'Choices.', 'It is a market, after all.']
  });

  add('shopNoMoney', [
    '{npc} {look} the coins, then {item}, {how}. "{refuse} {sayEnd}" {close}',
    '{scene} {npc} {shake}. "{refuse} {sayEnd}"',
    '"{refuse}" {npc} {shake} {how}. "{sayEnd}" {scene}',
    '{npc} {shake}. "{refuse}"',
    '{scene} {npc} {look} the coins {how}. "{refuse}" {close}',
    '"{refuse} {sayEnd}" {npc} {shake}.'
  ], {
    scene: TOWN, how: MANNER,
    look: ['glances at', 'counts', 'eyes', 'sizes up', 'frowns at', 'squints at', 'looks from', 'regards', 'considers', 'stares at', 'studies', 'peers at'],
    shake: ['shakes a head', 'sighs', 'pushes the coins back', 'taps the price board', 'folds both arms', 'puts the item back on the shelf', 'clicks the tongue',
      'spreads both hands', 'shrugs', 'chuckles', 'winces in sympathy', 'snorts', 'leans back', 'raps the counter', 'points at the sign', 'holds firm', 'laughs softly',
      'looks almost sorry', 'pulls the item closer', 'shakes the empty purse back', 'grimaces', 'whistles low', 'raises one brow', 'gives a slow nod'],
    refuse: ['That won\u2019t cover it.', 'Short, friend.', 'Not enough there.', 'Come back with more coin.', 'I don\u2019t run a charity.', 'Half of that, maybe, but not this.',
      'Nice try.', 'You\u2019re a fair way off.', 'Not even close.', 'Count again.', 'I have a family to feed.', 'Can\u2019t do it.', 'No credit, sorry.', 'Too little.',
      'That purse is light.', 'Bring something to trade, then.', 'Come back when the hunting\u2019s been good.', 'Can\u2019t give it away.', 'Not for that.',
      'You\u2019ll need more.', 'That\u2019s a no.', 'I\u2019ll hold it a day, no longer.', 'Hard times all round.', 'Sorry.'],
    sayEnd: ['Try selling something first.', 'Jobs on the board pay well.', 'I\u2019ll be here.', 'Those are the rules.', 'Nothing personal.', 'Maybe next time.',
      'Prices are what they are.', 'Trade me something useful.', 'Work a job, come back.', 'It\u2019ll keep.', 'Don\u2019t look at me like that.', 'It\u2019s just how it goes.',
      'Can\u2019t eat sympathy.', 'Plenty else on the shelves.', 'Something cheaper, maybe?', 'Have a look at the bargain bin.', 'Times are hard.', 'Off you go.',
      'Come back richer.', 'I believe in you.', 'Good luck out there.', 'I mean it kindly.', 'That\u2019s trade.', 'Ask the others.'],
    close: ['The item goes back on the shelf.', 'Some things wait for better days.', 'The purse is too light.', 'Coin talks.', 'No deal today.', 'The shopkeeper won\u2019t budge.',
      'Money is tight.', 'Another day, perhaps.', 'Empty pockets, full wishes.', 'Trade has rules.', 'Not this time.', 'Earn more, buy more.', 'The road teaches thrift.',
      'Nothing changes hands.', 'The counter stays between them.', 'A firm no.', 'Short of coin.', 'Patience.', 'Back to work, then.', 'Fortune elsewhere.', 'The till stays shut.',
      'No sale.', 'Want and means part ways.', 'Maybe later.']
  });

  add('rumor', [
    '{npc} {lean} {how}. "{heard} {dest}. {detail}" {close}',
    '{scene} {npc} {lean}. "{heard} {dest}. {detail}"',
    '"{heard} {dest}," {npc} {says} {how}. "{detail}" {close}',
    '"{heard} {dest}. {detail}"',
    '{scene} "{heard} {dest}," {npc} {says} {how}. "{detail}"',
    '{npc} {lean} {how}. "{heard} {dest}." {scene}',
    '{scene} {close}'
  ], {
    scene: TOWN, how: MANNER,
    lean: ['leans in', 'lowers the voice', 'glances around first', 'beckons closer', 'taps the side of the nose', 'pours another cup', 'drops the voice to a whisper',
      'nods toward the door', 'scratches a cheek', 'checks the doorway', 'wipes the counter', 'looks over a shoulder', 'shifts closer', 'pauses mid-task', 'tilts the head',
      'closes the shutters', 'sits down heavily', 'rubs both hands together', 'drums on the table', 'puts down a broom', 'leans back', 'stops sweeping', 'sets down a mug', 'motions to a stool'],
    says: ['says', 'mutters', 'whispers', 'murmurs', 'confides', 'admits', 'claims', 'swears', 'adds', 'insists', 'offers', 'tells'],
    heard: ['Word is, there\u2019s trouble out at', 'They say something stirs near', 'Caravans won\u2019t go near', 'A hunter came back half mad from', 'Lights were seen over',
      'Folk keep vanishing around', 'There\u2019s coin to be had at', 'Strange tracks lead toward', 'A trader swears there\u2019s treasure at', 'Nobody comes back the same from',
      'Smoke\u2019s been rising over', 'Heard a scream, faint, from the direction of', 'Something big moved in at', 'Old folk say never camp near', 'Somebody\u2019s paying good money for news of',
      'The guard\u2019s doubled since the trouble at', 'Scavengers fight over scraps near', 'A faction is digging at', 'The beasts are restless around', 'Ghost stories keep coming out of',
      'There\u2019s a reward posted for whatever lives at', 'Prices doubled after what happened at', 'Two parties left for', 'Funny noises at night from'],
    detail: {
      T: ['Something with too many legs, they say.', 'Drones circling, low and slow.', 'The old reactor\u2019s humming again.', 'Raiders, maybe. Or worse.', 'Somebody found a working vault door.',
        'A machine that talks, they swear.', 'Fuel cells lying around like apples.', 'The ground glows green at night.', 'A whole convoy, gone.', 'Scrap-priests building something.',
        'Guns going off, then nothing.', 'A signal on every radio, just numbers.', 'Wreckers with new rifles.', 'Hounds bigger than horses.', 'An old-world cache, untouched.',
        'Metal that heals itself.', 'Someone\u2019s selling maps, but they\u2019re fakes.', 'The sky flickers there.', 'They pay double for scrap from that place.', 'Mutants trading, peaceful as you like.',
        'A god\u2019s shrine, freshly lit.', 'Bodies, all in a neat line.', 'Tracks of something on treads.', 'Lights in a tower nobody can climb.'],
      P: ['A spirit beast that speaks.', 'Mist that eats sound.', 'An old sect master\u2019s tomb, open.', 'Bandits, maybe. Or demons.', 'Someone found a ley spring.',
        'A tree that bleeds red sap.', 'Herbs worth a fortune, growing wild.', 'Ghost lights over the marsh.', 'A whole caravan, gone.', 'A sect recruiting by force.',
        'Bells ringing, then nothing.', 'A voice in every dream, the same words.', 'Shadow Sect folk in new masks.', 'Wolves bigger than oxen.', 'A sealed cave, untouched.',
        'Water that flows uphill.', 'Someone\u2019s selling manuals, but they\u2019re fakes.', 'The stars move wrong there.', 'They pay double for herbs from that place.', 'Beastfolk trading, peaceful as you like.',
        'A god\u2019s shrine, freshly lit.', 'Footprints that stop dead.', 'Tracks of something huge and slow.', 'Lights in a pagoda nobody can climb.']
    },
    close: ['Make of that what you will.', 'Could be nothing.', 'Rumors are cheap; truth costs.', 'The tale changes with every telling.', 'Worth looking into, maybe.',
      'Nobody knows the half of it.', 'Folk talk.', 'Gossip, or a lead.', 'Something to chew on.', 'Take it with salt.', 'The rumor hangs in the air.',
      'Maybe it\u2019s true.', 'News travels oddly out here.', 'A little truth, a lot of telling.', 'Interesting.', 'A lead, at least.', 'People believe stranger things.',
      'The story spreads.', 'Who knows.', 'Ears perk up nearby.', 'Others nod as if they heard it too.', 'Somebody always knows something.', 'Noted.', 'Food for thought.']
  });
  /* ---------- Travel ---------- */
  var PARTY = ['the party', 'the group', 'the company', 'the little band', 'the crew', 'the band', 'the fellowship', 'the outfit', 'the team', 'the column',
    'everyone', 'each of them', 'the whole party', 'the expedition', 'the squad', 'the troop', 'the warband', 'the gang', 'the patrol', 'the lot of them'];
  var PACE = ['at a steady pace', 'in single file', 'without hurry', 'at a brisk clip', 'two by two', 'with heads down', 'watchfully', 'in silence', 'swapping stories',
    'at first light', 'under a heavy sky', 'with packs creaking', 'on sore feet', 'in good spirits', 'with weapons close', 'quietly', 'in a loose line', 'warily',
    'at a hard march', 'slow and careful', 'eyes on the horizon', 'in no great hurry', 'half asleep', 'with purpose'];
  add('depart', [
    '{party} {leave} {town} {pace}, {toward} {dest}. {road} {close}',
    '{gate} {party} {leave} {town} {pace}. {close}',
    '{road} {party} {set} for {dest} {pace}. {close}',
    '{party} {set} for {dest}. {road}',
    '{gate} {party} {set} for {dest} {pace}, {last}.',
    '{gate} {road} {close}'
  ], {
    party: PARTY, pace: PACE, road: ROAD,
    leave: ['leaves', 'heads out of', 'walks out of', 'slips out of', 'marches out of', 'says goodbye to', 'puts behind them', 'turns away from', 'files out of', 'departs',
      'pushes out from', 'quits', 'leaves behind', 'rides out of', 'wanders out of', 'strides out of', 'sets off from', 'bids farewell to', 'exits', 'steps out of'],
    set: ['sets out', 'heads off', 'leaves', 'starts', 'strikes out', 'turns', 'pushes on', 'sets a course', 'marches off', 'starts walking', 'takes the road',
      'aims', 'steers', 'heads west', 'moves off', 'heads east', 'sallies out', 'gets going', 'tramps off', 'swings round'],
    toward: ['bound for', 'heading toward', 'on the way to', 'aiming for', 'making for', 'on the long road to', 'pointed at', 'set on reaching', 'with eyes on',
      'tracking toward', 'on course for', 'turned toward', 'walking toward', 'going for', 'drawn toward', 'the road leading to', 'en route to', 'steering for', 'off to', 'out toward'],
    gate: ['The gate grinds open.', 'Guards wave them through.', 'A few locals watch them go.', 'The town falls behind.', 'Somebody shouts good luck.', 'Dogs bark them off.',
      'Morning light spills over the walls.', 'The last houses thin out.', 'The noise of town fades.', 'A child runs alongside, then stops.', 'Packs are hitched higher.',
      'Boots meet open road.', 'No one looks back.', 'Somebody looks back once.', 'The gate thuds shut.', 'Smoke from the town shrinks behind.', 'Market chatter dies away.',
      'The road opens up.', 'A guard tips a hat.', 'Supplies clank in the packs.'],
    last: ['last view of town fading', 'the road long ahead', 'supplies checked twice', 'maps folded away', 'hope in every step', 'quiet for a mile', 'weapons loose in sheaths',
      'water skins full', 'the sun climbing', 'wind at their backs', 'clouds gathering', 'nobody talking much', 'jokes flying', 'eyes sharp', 'a long day ahead',
      'the unknown waiting', 'packs heavy', 'spirits high', 'nerves taut', 'one step at a time'],
    close: ['The road waits.', 'Adventure calls.', 'Every journey starts this way.', 'Miles to go.', 'Out into the wild again.', 'No turning back.', 'The world is wide.',
      'Trouble likes the road too.', 'Stay sharp.', 'Onward.', 'The wilds swallow them.', 'Distance grows.', 'Into the unknown.', 'The horizon pulls.', 'A long way off.',
      'Feet find a rhythm.', 'Safe travels, maybe.', 'Gone from the walls.', 'The open road.', 'Here goes.']
  });

  add('travel', [
    '{party} {move} {pace} {through}. {road} {close}',
    '{time} {party} {move} {pace}, {feel}. {close}',
    '{road} {time} {party} {move} toward {dest}, {feel}.',
    '{party} {move} toward {dest}. {road}',
    '{road} {close}'
  ], {
    party: PARTY, pace: PACE, road: ROAD,
    move: ['presses on', 'trudges on', 'keeps walking', 'makes good time', 'picks a way forward', 'follows the road', 'pushes ahead', 'marches on', 'covers ground', 'winds onward',
      'carries on', 'keeps a steady line', 'climbs', 'descends', 'skirts the worst ground', 'pushes through', 'treks on', 'continues', 'ranges forward', 'travels on'],
    through: ['through the long afternoon', 'across open ground', 'over broken country', 'past old ruins', 'along a dry riverbed', 'over a low ridge', 'through tangled ground',
      'past landmarks long forgotten', 'into the next valley', 'under a pale sun', 'through the haze', 'between the hills', 'along the old road', 'past empty homesteads',
      'down a long slope', 'across a dead field', 'beside a quiet stream', 'through a narrow pass', 'around a sinkhole', 'over rough stones'],
    time: ['Hours pass.', 'Morning wears on.', 'The sun climbs.', 'By midday,', 'Afternoon stretches.', 'Evening creeps close.', 'A day goes by.', 'Miles slide past.',
      'Time blurs.', 'The light shifts.', 'The road unwinds.', 'Shadows lengthen.', 'Dawn comes gray.', 'Noon is hot and still.', 'Later,', 'By dusk,', 'Mile after mile,',
      'The second day,', 'Some hours later,', 'Before long,'],
    feel: ['legs aching', 'spirits holding', 'eyes on every shadow', 'talking little', 'singing softly', 'swapping old jokes', 'sweating hard', 'water rationed', 'boots wearing thin',
      'watchful', 'tired but steady', 'alert for trouble', 'counting the miles', 'scanning the horizon', 'trading the lead', 'stopping only for water', 'hungry',
      'breathing dust', 'saying nothing', 'thinking of food'],
    close: ['The destination draws closer.', 'Still a way to go.', 'Nothing troubles them, for now.', 'The road is quiet.', 'Steady progress.', 'So far, so good.',
      'Travel is its own labor.', 'The land is vast.', 'Feet ache, but they go.', 'Progress.', 'Closer now.', 'Onward still.', 'Nothing stirs.', 'Peace, of a kind.',
      'Distance shrinks.', 'The way goes on.', 'Uneventful, mercifully.', 'Another mile.', 'The world rolls by.', 'Weary and on course.']
  });

  add('travelEvent', [
    '{time} {party} {notice} {thing}. {react} {close}',
    '{party} {notice} {thing} {where}. {react}',
    '{road} {time} {party} {notice} {thing} {where}. {react}',
    '{thing2} {where}. {react} {close}',
    '{thing2}. {react}'
  ], {
    party: PARTY, road: ROAD,
    time: ['Hours pass.', 'Around midday,', 'Later,', 'At a bend in the road,', 'Near dusk,', 'Without warning,', 'After a long climb,', 'At a crossroads,', 'By chance,',
      'Out of nowhere,', 'Just past a ridge,', 'Midway,', 'Toward evening,', 'Early on,', 'Close to camp,', 'At a river crossing,', 'Halfway there,', 'On the second morning,', 'In a hollow,', 'Rounding a hill,'],
    notice: ['spots', 'comes upon', 'stumbles on', 'finds', 'hears', 'notices', 'sees', 'runs into', 'catches sight of', 'smells', 'stops at', 'passes', 'happens on',
      'is startled by', 'discovers', 'meets', 'crosses', 'is drawn to', 'halts at', 'glimpses'],
    thing: {
      T: ['a wrecked convoy', 'fresh tire tracks', 'an abandoned scavenger camp', 'a freshly downed drone', 'a stash of rusted tins', 'a lone trader with a cart', 'a radio tower blinking',
        'a body in old armor', 'a warning sign in fresh paint', 'a sinkhole full of cars', 'a crater still smoking', 'a rusted vault hatch', 'a pack of feral dogs', 'a broken robot begging for parts',
        'a raider lookout post', 'a crashed aircraft', 'a fuel drum with a working tap', 'a shrine of circuit boards', 'a field of glass', 'a chained gate with no wall'],
      P: ['a broken caravan', 'fresh claw marks', 'an abandoned hermit\u2019s hut', 'a freshly killed spirit beast', 'a stash of dried herbs', 'a lone peddler with a mule', 'a shrine lantern burning',
        'a body in sect robes', 'a warning talisman on a tree', 'a ley spring bubbling', 'a crater still steaming', 'a sealed cave door', 'a pack of wild boars', 'a fox spirit asking for food',
        'a bandit lookout post', 'a fallen pagoda bell', 'a herb patch glowing faintly', 'a shrine of carved antlers', 'a field of black flowers', 'a stone gate with no wall']
    },
    thing2: {
      T: ['Smoke rises from a wreck', 'A drone buzzes low', 'Gunshots echo', 'A siren starts', 'Dust kicks up from vehicles', 'A signal flare goes up', 'Something clanks in the ruins',
        'A radio crackles with a voice', 'Tracks cross the road', 'Rain starts, warm and oily', 'The ground shakes', 'A light blinks on a hill', 'Engines rumble', 'A dog howls',
        'Glass glints oddly', 'A wind of ash blows in', 'Footprints lead away', 'A loud crash sounds', 'Lightning flickers without thunder', 'A voice calls for help'],
      P: ['Smoke rises from a clearing', 'A great bird circles low', 'A roar echoes', 'Temple bells start ringing', 'Birds burst from the trees', 'A signal arrow whistles up', 'Something moves in the bamboo',
        'A flute plays somewhere', 'Tracks cross the path', 'Rain starts, warm and heavy', 'The ground shakes', 'A light glows on a peak', 'Hooves drum', 'A wolf howls',
        'Mist glows oddly', 'A wind of petals blows in', 'Footprints lead away', 'A tree crashes down', 'Qi surges without warning', 'A voice calls for help']
    },
    where: ['up ahead', 'off the road', 'in a ditch', 'on a hilltop', 'half hidden', 'by the roadside', 'across a gully', 'near a fork', 'in the distance', 'close by',
      'beyond a rise', 'under an overhang', 'down a slope', 'in a hollow', 'out in the open', 'behind some rocks', 'on the far bank', 'at the edge of sight', 'just off the trail', 'in plain view'],
    react: ['Hands move to weapons.', 'Everyone stops.', 'It could be trouble or opportunity.', 'A choice waits.', 'Curiosity tugs.', 'Caution says wait.', 'Nobody moves at first.',
      'Eyes meet.', 'Somebody swears softly.', 'Worth a look, maybe.', 'The party slows.', 'Instinct prickles.', 'Ears strain.', 'Breath held.', 'A decision is needed.',
      'Interesting.', 'This could change the day.', 'The road holds surprises.', 'Danger, or loot.', 'Nothing is ever simple.'],
    close: ['Worth a look, maybe.', 'Investigate or move on.', 'The choice is the party\u2019s.', 'Fortune or folly waits.', 'Careful.', 'Stay sharp.', 'Every detour costs time.',
      'Opportunity rarely knocks twice.', 'Trouble finds travelers.', 'Decide.', 'The road tests everyone.', 'Something is up.', 'Keep eyes open.', 'Mind the trap.',
      'Could be nothing.', 'Could be everything.', 'Quiet now.', 'Watch closely.', 'Approach, or not.', 'The wilds are never empty.']
  });

  add('arrive', [
    '{party} {reach} {dest} {pace}. {first} {close}',
    '{time} {party} {reach} {dest}. {first} {close}',
    '{first} {party} {reach} {dest} {pace}, {feel}.',
    '{party} {reach} {dest}. {first}',
    '{time} {party} {reach} {dest}, {feel}. {first} {close}',
    '{first} {close}'
  ], {
    party: PARTY, pace: PACE,
    reach: ['reaches', 'arrives at', 'makes it to', 'comes to', 'finally sees', 'stumbles into', 'tops a rise above', 'walks into', 'rolls into', 'finds', 'ends the road at',
      'gets to', 'comes within sight of', 'enters', 'pulls up at', 'limps into', 'marches into', 'crests the hill over', 'drifts into', 'stands at the edge of'],
    time: ['At last,', 'Finally,', 'By evening,', 'Days later,', 'As the sun sets,', 'Near noon,', 'Before dawn,', 'After the long road,', 'Weary,', 'On time,',
      'Sooner than expected,', 'Later than planned,', 'In the rain,', 'At first light,', 'With dusk falling,', 'Footsore,', 'With relief,', 'At length,', 'Out of the haze,', 'Just as planned,'],
    first: ['The place is quieter than expected.', 'Something feels off.', 'Smoke rises in a thin line.', 'Nobody comes out to meet them.', 'It looks just like the stories.',
      'It looks nothing like the stories.', 'Signs of a recent struggle are everywhere.', 'The air smells strange.', 'Eyes seem to watch from somewhere.', 'It is bigger than expected.',
      'It is smaller than expected.', 'Old warnings mark the approach.', 'Birds go quiet.', 'Wind whistles through it.', 'Something glints in the distance.', 'Shadows pool in odd places.',
      'Fresh tracks lead the same way.', 'Voices carry from somewhere ahead.', 'Lamps flicker on one by one.', 'Dogs start barking.'],
    feel: ['weapons ready', 'tired to the bone', 'curious', 'on edge', 'relieved', 'wary', 'hungry', 'quiet', 'thirsty', 'alert', 'hopeful', 'grim', 'excited', 'uneasy',
      'battered but whole', 'ready for anything', 'eyes wide', 'packs heavy', 'boots muddy', 'nerves humming'],
    close: ['The journey is done; the work begins.', 'Here, then.', 'Arrived.', 'Time to see what waits.', 'Destination reached.', 'Now the real trouble starts.',
      'The road ends here.', 'Look around.', 'Careful steps from here.', 'Journey over, for now.', 'This is the place.', 'Eyes open.', 'Made it.', 'Safe, for now.', 'Let\u2019s see.',
      'Explore, or rest first.', 'Every place has secrets.', 'No turning back now.', 'The wait is over.', 'Here at last.']
  });

  /* ---------- Quests ---------- */
  add('questOffer', [
    '{npc} {act} {how}. "{need} {dest}. {pay}" {close}',
    '"{need} {dest}," {npc} {says} {how}. "{pay}" {close}',
    '{npc} {act}. "{need} {dest}. {pay}" {close}',
    '{npc}: "{need} {dest}. {pay}"',
    '{npc} {act} {how}. "{need} {dest}. {pay} {extra}"',
    '{npc}: "{pay} {extra}" {close}'
  ], {
    how: MANNER,
    act: ['unrolls a worn map', 'slides a note across the table', 'beckons the party closer', 'taps a mark on the map', 'clears a space on the table', 'pulls up a stool',
      'checks no one is listening', 'sets down a purse', 'looks the party over', 'counts out a few coins', 'pins a notice to the board', 'lights a lamp', 'steeples both hands',
      'lowers a hood', 'shuts the door', 'pours drinks for everyone', 'clears the throat', 'leans across the counter', 'points out the window', 'hands over a sealed letter',
      'sizes up the weapons', 'paces', 'sits heavily', 'brushes dust off a ledger'],
    says: ['says', 'explains', 'asks', 'begins', 'offers', 'mutters', 'admits', 'proposes', 'pleads', 'states', 'confides', 'insists'],
    need: ['I need someone to go out to', 'Something has to be done about', 'I want what\u2019s waiting at', 'Clear the trouble at', 'Find out what happened at',
      'Bring back what was lost at', 'There\u2019s a debt to settle at', 'Escort my people safely to', 'Somebody has to scout', 'Deal with whatever lives at',
      'Recover a package from', 'I\u2019m paying for news from', 'Get me proof of what\u2019s at', 'Find my partner; last seen at', 'Burn out the nest at',
      'Make the road safe past', 'Carry this message to', 'Take something back from those at', 'There\u2019s a rival to remove at', 'Hunt the beast near',
      'Retrieve the relic hidden at', 'Make an example of the crew at', 'Protect the camp at', 'I want a claim staked at'],
    pay: ['The pay is good.', 'Some now, the rest when you\u2019re back.', 'I can\u2019t pay much, but I\u2019ll owe you.', 'Name a fair price.', 'The reward will be worth it.',
      'Coin, and a favor besides.', 'You keep whatever else you find.', 'There\u2019s gear in it for you.', 'I\u2019ll make it worth the walk.', 'My people will remember.',
      'Do it quick and I\u2019ll double it.', 'No questions asked, either way.', 'Payment on proof.', 'Nobody else will take it.', 'Others tried; they didn\u2019t come back.',
      'It has to be done soon.', 'Before the next full moon.', 'Quietly, if you can.', 'Loudly, if you must.', 'You look capable.', 'I\u2019ve heard about you.',
      'It\u2019s dangerous, I won\u2019t lie.', 'Easy work, mostly.', 'Your terms, within reason.'],
    extra: ['Don\u2019t tell the guards.', 'Watch the roads.', 'Bring a light.', 'Trust nobody there.', 'Keep it between us.', 'Mind the locals.', 'Keep your head down.',
      'Avoid the east side.', 'There may be others after it.', 'Don\u2019t open what you find.', 'Come back, at least.', 'Take extra water.', 'Burn the evidence.', 'No witnesses, if you can help it.',
      'Leave no one hurt, if you can.', 'Do it however you like.', 'Fast is better than clean.', 'Clean is better than fast.', 'I\u2019ll know if you lie.', 'Good luck.',
      'Night is safer.', 'Day is safer.', 'Watch the sky.', 'Count your arrows.'],
    close: ['The offer hangs in the air.', 'A job, if the party wants it.', 'Take it or leave it.', 'The choice is theirs.', 'Coin and danger, as always.', 'Another task on the pile.',
      'It could be a good payday.', 'Or a trap.', 'The work is honest, or close enough.', 'Opportunity knocks.', 'A path opens.', 'The map waits.', 'Decide.', 'A job\u2019s a job.',
      'Others watch to see the answer.', 'Every job tells a story.', 'Trouble pays.', 'A deal on the table.', 'The road calls again.', 'Accept, or walk away.']
  });

  add('questProgress', [
    '{qtime} {sign} {step} {dest} {feel}. {next} {close}',
    '{sign} {step} {dest} {feel}. {next} {close}',
    '{qtime} {step} {dest} {feel}. {sign} {close}',
    '{step} {dest}. {next}',
    '{sign} {next}',
    '{sign} {next} {close}'
  ], {
    qtime: ['Days pass in the search.', 'The hours blur.', 'It takes some asking around.', 'Patience pays off.', 'Legwork, mostly.', 'The weather turns, but the work goes on.',
      'A long night of digging follows.', 'Doors get knocked on.', 'Coins change hands for answers.', 'Old maps come out.', 'The party splits up to search, then regroups.',
      'Nobody sleeps much.', 'Questions get asked in three towns.', 'A bribe opens a mouth.', 'Luck helps, a little.', 'Someone remembers something.', 'The trail twists twice.',
      'It is slow going.', 'Footwork, and more footwork.', 'Notes get compared by the fire.'],
    step: ['One more piece falls into place on the way to', 'Each step brings the party closer to', 'The trail grows warmer toward', 'Signs point clearly to', 'Another lead points to',
      'The job leads on toward', 'Clues pile up about', 'The path narrows down to', 'The truth seems to wait at', 'Everything comes back to', 'The search turns toward',
      'The trail runs straight to', 'A new piece of the puzzle points to', 'The answers lie at', 'Halfway there, the way to', 'A witness points them toward',
      'Fresh evidence leads to', 'The map makes sense now: it is', 'A guide points the way to', 'All roads seem to lead to'],
    feel: ['as the stakes rise', 'with fresh urgency', 'and the end feels close', 'with nerves tightening', 'with careful feet', 'faster now', 'as time runs short',
      'with growing confidence', 'despite the setbacks', 'as the danger builds', 'slowly but surely', 'with renewed hope', 'as questions multiply', 'as the pieces fit',
      'with a sense of dread', 'in good order', 'against the odds', 'with grim focus', 'as rumors swirl', 'more clearly now'],
    sign: ['A torn scrap of cloth hangs on a branch.', 'Fresh tracks are found.', 'A witness talks, at last.', 'A clue turns up.', 'The trail goes cold, then warm again.',
      'A note in a hurried hand is found.', 'Blood on a stone, still wet.', 'A dropped token tells a story.', 'A rival party was here first.', 'Someone is following too.',
      'The locals go quiet when asked.', 'A map mark matches.', 'A door that should be locked stands open.', 'Smoke rises ahead.', 'A broken seal lies in the dirt.',
      'A body, recently dead.', 'Voices are heard ahead.', 'A buried cache is uncovered.', 'An old warning is decoded.', 'The pieces start to fit.'],
    next: ['The next step is plain.', 'More work waits ahead.', 'It is not over yet.', 'The end is in sight.', 'Keep going.', 'Further in.', 'There is more to uncover.',
      'The job is half done.', 'A choice will come soon.', 'Danger grows nearer.', 'Push on.', 'Follow it through.', 'Almost there.', 'Questions remain.', 'Stay on it.',
      'The finish line nears.', 'Press forward.', 'Now for the hard part.', 'One more stretch.', 'Close in.'],
    close: ['Progress.', 'Good work, so far.', 'The quest moves forward.', 'Steady.', 'Things are moving.', 'Getting there.', 'Onward.', 'Each clue counts.', 'Not far now.',
      'The trail holds.', 'Patience pays.', 'Mark it down.', 'Keep the momentum.', 'Done with this part.', 'On track.', 'Forward.', 'So far, so good.', 'The puzzle shrinks.',
      'Closer.', 'Good.']
  });

  add('questDone', [
    '{npc} {take} {how}. "{thanks} {pay} {extra}" {close}',
    '"{thanks}" {npc} {take}. "{pay}" {close}',
    '{npc} {take} {how}. "{thanks}" {close}',
    '{npc}: "{thanks} {pay}"',
    '{npc} {take} {how}. "{pay} {extra}" {close}'
  ], {
    how: MANNER,
    take: ['takes the news in', 'counts out the reward', 'listens to the whole story', 'lets out a long breath', 'clasps hands with each of them', 'pours a round', 'sets down the purse',
      'reads the proof', 'examines what was brought', 'sits back', 'closes the ledger', 'unlocks a strongbox', 'stands', 'whistles', 'pockets the proof', 'nods slowly',
      'turns the item over', 'hands over a heavy pouch', 'signs the paper', 'checks the details', 'claps the nearest hero on the shoulder', 'laughs', 'goes quiet', 'bows'],
    thanks: ['Well done.', 'I didn\u2019t think you\u2019d manage it.', 'You came back.', 'That\u2019s that, then.', 'You\u2019ve earned this.', 'A promise kept.',
      'Better than I hoped.', 'Exactly as asked.', 'Quick work.', 'I owe you.', 'No questions; I don\u2019t want to know.', 'Tell me all of it later.', 'It\u2019s done, then.',
      'Hard work, I can tell.', 'Good to see you alive.', 'Messy, but done.', 'Clean job.', 'The town will talk about this.', 'Nobody needs to know how.', 'I\u2019m impressed.',
      'You did what you said.', 'Right.', 'All square.', 'Thank you.'],
    pay: ['Here\u2019s what we agreed.', 'Your pay, counted twice.', 'A little extra for the trouble.', 'Not as much as you deserve, but it\u2019s yours.', 'Coin, as promised.',
      'Take this too; I insist.', 'Every coin, as agreed.', 'More work if you want it.', 'Spend it well.', 'Don\u2019t drink it all at once.', 'Your share, and then some.',
      'Fair pay for the work.', 'I keep my word.', 'Bring me more jobs like this.', 'A bonus, for speed.', 'Count it if you like.', 'Payment, in full.', 'Plus a meal on the house.',
      'And my thanks.', 'Paid.', 'The reward, as posted.', 'Gear and coin, both.', 'Enough to get you to the next town.', 'Here.'],
    extra: ['Come back sometime.', 'I\u2019ll spread the word.', 'There may be more trouble soon.', 'Watch your backs.', 'Ask for me again.', 'People will hear about this.',
      'Don\u2019t mention my name.', 'Now get some rest.', 'The next round\u2019s on me.', 'Safe travels.', 'I\u2019ll remember this.', 'Others will want your help.',
      'Keep this quiet.', 'Shout it from the rooftops.', 'You have a friend here.', 'Mind who you tell.', 'There\u2019s more where that came from.', 'Go well.', 'Off you go.', 'Rest up.'],
    close: ['The job is done.', 'Another task closed.', 'Reputation grows.', 'Coin in hand.', 'A good day\u2019s work.', 'The ledger is square.', 'Word will travel.',
      'Done and paid.', 'Success.', 'The story spreads.', 'Earned.', 'Quest complete.', 'Settled.', 'All accounted for.', 'The town breathes easier.', 'Debts paid.',
      'Mission over.', 'Finished.', 'That is the end of it.', 'A tale to tell.']
  });

  /* ---------- Rest ---------- */
  add('restShort', [
    '{time} {hero} {sit} {how}, {doing}. {camp} {close}',
    '{time} {hero} {sit} {how}. {doing2} {camp} {close}',
    '{camp} {hero} {sit} {how}, {doing}.',
    '{hero} {sit}. {close}',
    '{time} {hero} {sit}, {doing}. {close}',
    '{doing2} {camp} {close}'
  ], {
    camp: CAMP,
    time: ['For a few minutes,', 'Briefly,', 'For an hour,', 'While the others keep watch,', 'Grateful for the pause,', 'At last,', 'With the danger past,', 'Between fights,',
      'Taking the chance,', 'While it\u2019s quiet,', 'Before moving on,', 'For a breather,', 'Catching a moment,', 'While there\u2019s time,', 'Just for a bit,', 'With a groan,'],
    sit: ['sits down hard', 'leans against a wall', 'drops onto a rock', 'stretches out', 'kneels to rest', 'slumps for a moment', 'sinks down', 'takes a seat', 'lies back',
      'leans on a weapon', 'settles in', 'crouches low', 'rests against a tree', 'sprawls out', 'eases down', 'perches on a ledge'],
    how: ['with a sigh', 'gratefully', 'stiffly', 'carefully', 'heavily', 'slowly', 'with relief', 'wincing', 'quietly', 'gingerly', 'in silence', 'with a grunt', 'tiredly', 'easily', 'warily', 'loosely'],
    doing: ['binding a cut', 'catching breath', 'checking gear', 'sipping water', 'rubbing sore feet', 'wiping a blade clean', 'eating a strip of jerky', 'eyes closed', 'stretching a stiff arm',
      'counting supplies', 'humming', 'tightening straps', 'retying a boot', 'letting the heart slow', 'mending a strap', 'chewing on a ration'],
    doing2: ['Breath slows.', 'Aches ease a little.', 'Wounds get bandaged.', 'Water goes round.', 'Gear gets checked.', 'Muscles loosen.', 'Hands stop shaking.', 'Few words pass.',
      'Someone cracks a joke.', 'The quiet helps.', 'Strength trickles back.', 'Food is shared.', 'Eyes close for a moment.', 'The pain dulls.', 'A canteen makes the rounds.', 'Weapons are cleaned.'],
    close: ['Ready to go again, mostly.', 'A short rest does wonders.', 'Strength returns.', 'Better.', 'On their feet soon enough.', 'Breather taken.', 'Not quite fresh, but close.',
      'Time to move.', 'Enough rest.', 'Recovered, a little.', 'The road waits.', 'Back on the clock.', 'Rested.', 'Feeling it less.', 'Good enough.', 'Up and on.']
  });

  add('restLong', [
    '{time} {party} {bed} {town} {how}. {night} {morning}',
    '{party} {bed} {town} {how}. {night} {close}',
    '{night} {morning} {close}',
    '{party} {bed} {town}. {morning}',
    '{night} {party} {wake} {how}. {morning} {close}'
  ], {
    party: PARTY,
    time: ['As night falls,', 'After a long day,', 'With the work done,', 'At last,', 'Late in the evening,', 'When the lamps are lit,', 'Exhausted,', 'Gratefully,',
      'Under a full moon,', 'With full bellies,', 'After a hot meal,', 'Once the gates close,', 'As the town quiets,', 'Before midnight,', 'Bone-tired,', 'Early tonight,'],
    bed: ['beds down in', 'finds rooms in', 'takes shelter in', 'rests in', 'sleeps soundly in', 'turns in at an inn in', 'finds a quiet corner of', 'pays for beds in',
      'collapses into bunks in', 'spends the night in', 'rents a loft in', 'gets a roof over their heads in', 'sleeps behind the walls of', 'shares a room in', 'stays the night in', 'settles in for the night in'],
    how: ['with relief', 'gladly', 'deeply', 'early', 'late', 'like the dead', 'in comfort', 'in shifts', 'wrapped in blankets', 'with weapons close', 'by the hearth',
      'to the sound of rain', 'under thin covers', 'in borrowed beds', 'without a care', 'dreamlessly'],
    night: ['The night passes quietly.', 'Rain drums on the roof.', 'Someone snores loudly.', 'Dreams come and go.', 'The fire burns down to embers.', 'Distant noises drift in from the street.',
      'Sleep comes fast.', 'Sleep comes slow.', 'Nothing disturbs them.', 'A dog barks once, far off.', 'Wind rattles the shutters.', 'The town hums low.', 'Hours slip past.',
      'Someone talks in their sleep.', 'Stars wheel overhead.', 'Peace, for once.'],
    morning: ['Morning comes bright.', 'Dawn finds them rested.', 'They wake refreshed.', 'Breakfast smells drift up.', 'Wounds have closed overnight.', 'Spells and strength return.',
      'Everyone feels whole again.', 'The aches are gone.', 'Fresh as new.', 'Ready for anything.', 'The world looks kinder.', 'Light spills through the window.',
      'Roosters crow somewhere.', 'Energy is back.', 'A new day starts.', 'Full strength.'],
    wake: ['wakes', 'rises', 'stirs', 'gets up', 'comes round', 'sits up', 'stretches awake', 'blinks awake', 'yawns awake', 'rolls out of bed', 'climbs out of bunks', 'pulls on boots',
      'gathers for breakfast', 'stumbles downstairs', 'wakes refreshed', 'gears up'],
    close: ['A full rest, well earned.', 'Strength restored.', 'Ready for the road.', 'Aches eased.', 'A new day.', 'Back on even footing.', 'Spirits high.', 'Rested.', 'Good as new.',
      'The world can wait no longer.', 'Time to move.', 'Back to it.', 'Refreshed.', 'Onward.', 'Ready.', 'New strength, new day.']
  });

  add('camp', [
    '{time} {party} {make} {place} {how}. {camp} {close}',
    '{party} {make} {place} {how}. {camp} {night}',
    '{camp} {night} {close}',
    '{party} {make} {place}. {camp}',
    '{camp} {party} {watch}. {night} {close}'
  ], {
    party: PARTY, camp: CAMP,
    time: ['As the light fails,', 'With dusk falling,', 'Too tired to go on,', 'Before full dark,', 'With the road behind them,', 'At day\u2019s end,', 'In the last light,', 'Finally,',
      'Late,', 'Wearily,', 'After a long march,', 'When the stars come out,', 'Under a darkening sky,', 'With legs done for,', 'As cold sets in,', 'Before the rain,'],
    make: ['makes camp at', 'pitches camp at', 'settles in at', 'beds down at', 'finds shelter at', 'stops for the night at', 'clears a space at', 'builds a fire at',
      'sets watches at', 'hunkers down at', 'sets up camp at', 'rolls out bedrolls at', 'halts at', 'digs in at', 'shelters at', 'takes refuge at'],
    how: ['quietly', 'quickly', 'carefully', 'gratefully', 'in silence', 'out of habit', 'with practiced ease', 'with little talk', 'wearily', 'watchfully', 'in good spirits',
      'with weapons close', 'without a fire', 'with a small fire', 'under cover', 'in a tight ring'],
    watch: ['sets a rotation of watches', 'huddles near the fire', 'shares a meager meal', 'trades stories in low voices', 'checks the perimeter', 'cleans gear', 'counts supplies',
      'listens to the dark', 'tends wounds', 'eats in silence', 'passes a flask around', 'settles in', 'draws lots for first watch', 'banks the fire', 'stretches out', 'talks of home'],
    night: ['The night is long.', 'Sounds drift out of the dark.', 'Nothing comes, for now.', 'Sleep comes in snatches.', 'Stars wheel slowly overhead.', 'Something howls far away.',
      'The cold bites.', 'The fire pops.', 'Dreams are restless.', 'Watches change quietly.', 'Dawn feels far off.', 'The dark presses close.', 'A quiet night.', 'Wind tugs at the bedrolls.',
      'Eyes glint beyond the light, then vanish.', 'Hours crawl.'],
    close: ['Morning will come.', 'Rest where you can.', 'The wild keeps its own hours.', 'Sleep lightly.', 'Tomorrow, more road.', 'Safe enough.', 'Every camp is a risk.', 'Rest.',
      'Dawn will tell.', 'Stay close to the fire.', 'The night passes.', 'Quiet, for now.', 'Keep the watch.', 'Out here, sleep is earned.', 'Still breathing.', 'Until morning.']
  });

  /* ---------- Talk ---------- */
  var SAYHOW = ['after a moment', 'at length', 'without hurry', 'finally', 'quietly', 'under the breath', 'with a glance around', 'eventually', 'for a while', 'briefly',
    'in the end', 'all at once', 'out loud', 'for a heartbeat', 'a little too long', 'carefully', 'without looking up', 'over one shoulder', 'into a cup', 'before answering',
    'with care', 'again', 'once more', 'just slightly'];
  var TALKACT = ['looks up', 'pauses', 'turns', 'nods', 'squints', 'smiles', 'folds both arms', 'tilts the head', 'sets something down', 'steps closer', 'leans on a post',
    'shifts weight', 'wipes both hands', 'raises a brow', 'glances around', 'stops walking', 'straightens', 'sizes them up', 'scratches the chin', 'crosses the street',
    'lowers a basket', 'pushes back a hood', 'puts down a tool', 'blinks'];
  add('talkGreet', [
    '{npc} {act} {how}. "{hello} {more}" {trait}',
    '"{hello}" {npc} {act} {how}. "{more}" {trait}',
    '{npc} {act}. "{hello} {more}"',
    '{npc}: "{hello} {more}"',
    '{scene} {npc} {act} {how}, {trait2}. "{hello}"'
  ], {
    scene: TOWN,
    act: TALKACT, how: MANNER,
    hello: ['Well met.', 'Hello there.', 'Strangers, eh?', 'Don\u2019t see many new faces.', 'You\u2019re a long way from home.', 'Can I help you?', 'Evening.', 'Morning.',
      'What brings you here?', 'You look like trouble.', 'You look like you need a meal.', 'Back again?', 'Hey, you.', 'Oh. It\u2019s you.', 'Greetings.', 'Ho there.',
      'Didn\u2019t hear you coming.', 'Careful where you step.', 'Peace, friends.', 'Ah, travelers.', 'You lost?', 'Mind your weapons in town.', 'Something you need?', 'Hm?'],
    more: ['Name\u2019s on the sign.', 'Speak your piece.', 'I\u2019ve got a minute.', 'Make it quick.', 'Sit, if you like.', 'Ask what you want.', 'Not many come this way.',
      'Times are strange.', 'Watch yourself around here.', 'News travels fast.', 'Heard about you.', 'I don\u2019t bite.', 'Long road?', 'Rough day?', 'You buying or talking?',
      'Don\u2019t mind the mess.', 'I know most folk here.', 'Ask around about me.', 'Friendly faces are rare.', 'Trouble follows travelers.', 'I\u2019m listening.',
      'Go on, then.', 'Keep your voice down.', 'Nice weather, for once.'],
    trait: ['The voice is barely above a whisper.', 'A pipe juts from the corner of the mouth.', 'One eye is clouded white.', 'A scar runs the length of one arm.',
      'Rings glint on every finger.', 'The accent is from somewhere far off.', 'There is ink on every fingertip.', 'A small animal peeks from a pocket.', 'The grip of a hidden blade shows.',
      'Every word comes out precise.', 'Laughter comes easy.', 'Nothing seems to surprise this one.', 'The clothes are patched but clean.', 'A charm hangs at the throat.',
      'The stare is direct and unblinking.', 'The hands never stop moving.', 'The face is weathered and kind.', 'A limp slows every step.', 'The voice booms.', 'An old wound seems to ache in the cold.',
      'The words come slow and careful.', 'Grease darkens every knuckle.', 'The eyes keep flicking to the door.', 'A song is half hummed between words.'],
    trait2: ['voice soft', 'pipe in mouth', 'one eye clouded', 'scarred arm folded', 'rings glinting', 'accent thick', 'inky fingers drumming', 'pet peeking from a pocket',
      'hand near a blade', 'words precise', 'laughing easily', 'unsurprised', 'patched coat buttoned', 'charm swinging', 'gaze unblinking', 'hands busy', 'kind-faced',
      'favoring one leg', 'voice booming', 'shoulders hunched', 'slow to speak', 'greasy-knuckled', 'glancing at the door', 'humming']
  });

  add('talkReply', [
    '{npc} {think} {how}. "{answer} {more}" {close}',
    '"{answer}" {npc} {think} {how}. "{more}" {close}',
    '{npc} {think}, then: "{answer} {more}" {close}',
    '{npc}: "{answer} {more}"',
    '{scene} {npc} {think} {how}. "{answer} {more}"'
  ], {
    scene: TOWN,
    how: SAYHOW,
    think: ['considers that', 'thinks it over', 'chews on the question', 'snorts', 'shrugs', 'laughs', 'frowns', 'hums', 'scratches the head', 'looks away for a moment', 'nods slowly',
      'shakes the head', 'smiles', 'sighs', 'counts on fingers', 'goes quiet', 'leans back', 'glances at the sky', 'rubs the neck', 'squints', 'taps a foot', 'grimaces', 'chuckles', 'stares'],
    answer: ['Can\u2019t say I know.', 'Ask the next town over.', 'That\u2019s a long story.', 'I\u2019ve heard things.', 'Nobody talks about that.', 'Could go either way.',
      'You\u2019re not the first to ask.', 'I\u2019d stay away, if I were you.', 'Depends who\u2019s asking.', 'Sure, why not.', 'It\u2019s complicated.', 'That\u2019s above my station.',
      'I know a little.', 'Plenty, if you\u2019re buying.', 'Honestly? No idea.', 'Funny you should ask.', 'Not here.', 'Ask me tomorrow.', 'That I can tell you.',
      'Let me think.', 'I\u2019ve seen worse.', 'Same as always.', 'Trouble, mostly.', 'Who wants to know?'],
    more: ['Folk say all sorts.', 'Don\u2019t quote me.', 'Take that for what it\u2019s worth.', 'Could be wrong.', 'That\u2019s all I\u2019ve got.', 'Talk to the elder.',
      'Rumor has it, anyway.', 'Watch the roads.', 'Trust your gut.', 'The guards might know.', 'Keep it quiet.', 'Things change fast out here.', 'Never liked it, myself.',
      'Others know more.', 'Times are odd.', 'Your choice, of course.', 'I\u2019d bet on it.', 'Not my business, really.', 'Ask nicely and they\u2019ll tell you.', 'Best I can do.',
      'Buy me a drink and I\u2019ll remember more.', 'You didn\u2019t hear it from me.', 'Go see for yourself.', 'That\u2019s the truth.'],
    close: ['The conversation drifts.', 'Others nearby pretend not to listen.', 'It is something, at least.', 'A useful word, maybe.', 'Talk is cheap here.', 'The answer hangs there.',
      'More questions than answers.', 'People talk.', 'Noted.', 'Interesting.', 'Hard to tell if it\u2019s true.', 'Honest enough.', 'That will have to do.', 'Clues come from odd places.',
      'Something to think about.', 'Fair enough.', 'Hm.', 'Worth remembering.', 'A small piece of the puzzle.', 'So it goes.', 'Fine.', 'Odd answer.', 'Telling.', 'Good to know.']
  });

  add('talkFarewell', [
    '{npc} {act} {how}. "{bye} {wish}" {close}',
    '"{bye}" {npc} {act} {how}. "{wish}" {close}',
    '{npc} {act}. "{bye}" {close}',
    '{npc}: "{bye} {wish}"',
    '{scene} {npc} {act} {how}. "{bye} {wish}"'
  ], {
    scene: TOWN,
    how: SAYHOW,
    act: ['waves', 'nods', 'turns back to work', 'tips a hat', 'raises a hand', 'bows', 'grins', 'watches them go', 'goes back inside', 'shrugs', 'salutes lazily', 'calls after them',
      'returns to the stall', 'lights a pipe', 'turns away', 'claps a shoulder', 'stays put', 'mutters something', 'smiles faintly', 'sighs', 'picks up a broom', 'sits back down', 'nods once', 'winks'],
    bye: ['Safe roads.', 'Take care.', 'Don\u2019t be strangers.', 'Good luck.', 'Off you go.', 'Come back alive.', 'Mind yourselves.', 'Go well.', 'See you around.', 'Farewell.',
      'Watch your backs.', 'Until next time.', 'Be seeing you.', 'Don\u2019t die out there.', 'Luck go with you.', 'Right, then.', 'That\u2019s all I\u2019ve got.', 'Bye now.',
      'Stay out of trouble.', 'Mind the gate.', 'Keep your heads down.', 'Away with you.', 'Later.', 'Go on.'],
    wish: ['May the road be kind.', 'Bring back stories.', 'Spend your coin here next time.', 'The gods are watching, so they say.', 'Drink clean water.', 'Sleep with one eye open.',
      'Remember who helped you.', 'Tell no one I said so.', 'Keep your boots dry.', 'Don\u2019t trust the next town.', 'Mind the weather.', 'Stay together.', 'Count your arrows.',
      'Eat while you can.', 'I\u2019ll light a candle.', 'Make some noise out there.', 'Keep it quiet out there.', 'Come back richer.', 'You\u2019ll do fine.', 'Or don\u2019t; your call.',
      'Watch the sky.', 'Trust each other.', 'Don\u2019t pet the wildlife.', 'Return the favor someday.'],
    close: ['And that is that.', 'The conversation ends.', 'They part ways.', 'Back to the road.', 'Goodbyes are short out here.', 'The moment passes.', 'On to the next thing.',
      'A friendly enough parting.', 'Doors close behind them.', 'The town moves on.', 'Another face to remember.', 'Footsteps fade.', 'Done talking.', 'Parting words.',
      'Off, then.', 'Moving on.', 'Business elsewhere.', 'The street swallows them.', 'Quiet returns.', 'Onward.', 'Gone.', 'A nod is enough.', 'Paths split.', 'Time to go.']
  });

  add('talkRefuse', [
    '{npc} {act} {how}. "{no} {why}" {close}',
    '"{no}" {npc} {act} {how}. "{why}" {close}',
    '{npc} {act}. "{no}" {close}',
    '{npc}: "{no} {why}"',
    '{scene} {npc} {act} {how}. "{no} {why}"'
  ], {
    scene: TOWN,
    how: SAYHOW,
    act: ['shakes the head', 'turns away', 'folds both arms', 'steps back', 'scowls', 'holds up a hand', 'looks away', 'snorts', 'goes cold', 'shuts the shutters', 'spits',
      'laughs, without humor', 'stares hard', 'clams up', 'backs off', 'waves them off', 'crosses both arms tighter', 'points to the door', 'pretends not to hear', 'sighs',
      'gets busy with something else', 'glares', 'shrugs', 'lowers the voice'],
    no: ['No.', 'Not a chance.', 'I don\u2019t talk to strangers.', 'Forget it.', 'Not for any price.', 'You\u2019ve got the wrong person.', 'Ask someone else.', 'That\u2019s none of your business.',
      'I said no.', 'Move along.', 'Can\u2019t help you.', 'Won\u2019t help you.', 'I know nothing.', 'Not today.', 'You don\u2019t want to know.', 'Leave it be.', 'No deal.',
      'Wrong door.', 'Absolutely not.', 'Go away.', 'Not my problem.', 'Try somewhere else.', 'Not happening.', 'Nope.'],
    why: ['It\u2019s not safe to talk.', 'People are watching.', 'I have a family.', 'Last person who asked never came back.', 'I don\u2019t trust you.', 'I owe someone.',
      'That\u2019s above my head.', 'They\u2019d have my hide.', 'Some things stay buried.', 'Ask the guards.', 'I\u2019m busy.', 'Not with you looking like that.',
      'Prove yourselves first.', 'Bring me something worth it.', 'I don\u2019t know you.', 'Coin won\u2019t fix this.', 'Maybe if you\u2019d asked nicer.', 'It\u2019s bad luck to say.',
      'The gods are listening.', 'I\u2019ve said too much already.', 'I like breathing.', 'Come back when you\u2019ve earned it.', 'Rules.', 'No reason I owe you.'],
    close: ['A wall goes up.', 'No luck here.', 'That door is shut.', 'Another way, then.', 'Some people won\u2019t budge.', 'Persuasion might help.', 'Or a threat, if that is the party\u2019s style.',
      'Coin might change things.', 'Time to try elsewhere.', 'A dead end, for now.', 'Others watch the exchange.', 'The silence is an answer.', 'Nothing doing.', 'Frosty.',
      'Fair enough.', 'Not today.', 'Rebuffed.', 'Stonewalled.', 'Closed.', 'That went nowhere.', 'Keep looking.', 'Others may talk.', 'Hmph.', 'Moving on.']
  });
  /* ---------- Reputation (Jonathan, Dec 29: "if you have insane evil alignment reputation npcs fear you and so forth") ----------
     Every fragment below carries rep (Grok: rep is required context; levels dread, feared, wary, known, trusted, admired, revered, wild, orderly).
     NPCs react to a hero's name; the narration itself stays neutral. */
  var REP = {
    dread: {
      act: ['goes white and backs against the wall', 'drops everything and bows low', 'stops breathing for a moment', 'pulls a child behind them', 'can\u2019t stop the hands from shaking',
        'kneels without being asked', 'stammers, eyes on the floor', 'looks for a way out and finds none'],
      say: ['Whatever you want. Just take it.', 'Please. We\u2019ve done nothing to you.', 'Your name\u2019s been whispered here for weeks.', 'We heard what happened at the last town.',
        'No charge. None at all.', 'Tell me what pleases you and it\u2019s done.', 'Nobody here will cross you. I swear it.', 'Gods keep us. It\u2019s really you.'],
      crowd: ['Doors slam up and down the street.', 'The market empties in a heartbeat.', 'Mothers pull children indoors.', 'The guards find somewhere else to stand.',
        'Even the dogs go quiet.', 'Prayers are muttered behind shutters.', 'A path clears ahead.', 'Nobody dares look up.'],
      close: ['Fear does the talking here.', 'The whole town holds its breath.', 'A name can be a weapon.', 'Terror opens every door.', 'The stories went ahead.',
        'Silence follows like a shadow.', 'Nobody will forget this visit.', 'Obedience, born of dread.']
    },
    feared: {
      act: ['flinches at the name', 'keeps a counter between them', 'swallows hard', 'stands very still', 'forces a thin smile', 'speaks too quickly', 'won\u2019t turn their back',
        'glances at the door and back'],
      say: ['We don\u2019t want trouble here.', 'Whatever you need, quickly.', 'I\u2019ve heard about you.', 'Prices are, uh, flexible today.', 'You\u2019ll be moving on soon, yes?',
        'Please keep your weapons sheathed.', 'No offense meant, none at all.', 'We\u2019ll do as you ask.'],
      crowd: ['Talk dies down in passing.', 'Shutters close a little.', 'People step aside.', 'A guard pretends to be busy.', 'Children are hushed.', 'Somebody slips away to warn others.',
        'Eyes follow every move.', 'Laughter stops in the tavern.'],
      close: ['Respect, or something like it.', 'Fear has its uses.', 'The town is careful around this one.', 'Reputation walks in first.', 'Nobody wants to be next.',
        'Everyone counts the minutes until the visit ends.', 'Wary politeness all round.', 'Power, felt plainly.']
    },
    wary: {
      act: ['looks them over slowly', 'keeps one hand near a cudgel', 'narrows the eyes', 'answers carefully', 'doesn\u2019t offer a seat', 'counts the coins twice', 'watches every hand movement',
        'stays polite and short'],
      say: ['Heard some stories about you.', 'Cash up front.', 'No trouble in my place.', 'Mind yourself here.', 'What do you want?', 'Make it quick.', 'I\u2019ll be watching.',
        'You\u2019re the one they talk about, eh?'],
      crowd: ['A few people whisper.', 'Somebody points.', 'Conversations lower.', 'A guard takes note.', 'Folk keep their distance.', 'A merchant covers the good stock.',
        'Glances, then looking away.', 'Someone spits, quietly.'],
      close: ['Trust is thin here.', 'The town keeps an eye open.', 'Rumors travel fast.', 'Not welcome, not refused.', 'A careful reception.', 'Reputation precedes.', 'Cool and cautious.', 'Noted.']
    },
    known: {
      act: ['nods in recognition', 'looks up with mild interest', 'tips a hat', 'gives a half smile', 'squints, then remembers', 'waves', 'says the name like a question', 'shrugs in a friendly way'],
      say: ['Oh, you\u2019re that one.', 'Heard your name somewhere.', 'Back again?', 'Travelers, eh?', 'What brings you round?', 'Hello there.', 'You look familiar.', 'Good to see a face I know.'],
      crowd: ['A few people nod.', 'Life goes on around them.', 'Nobody much notices.', 'A child stares, curious.', 'The town hums along.', 'A dog trots up to sniff.', 'Someone says hello.', 'Business as usual.'],
      close: ['Known, if not famous.', 'Just another face, mostly.', 'The name rings a small bell.', 'Ordinary welcome.', 'Nothing special.', 'Fame is a long road.', 'A start.', 'Plain reception.']
    },
    trusted: {
      act: ['smiles warmly', 'clasps hands warmly', 'waves them over', 'pours a drink without asking', 'relaxes visibly', 'calls out by name', 'pulls up a stool', 'laughs in welcome'],
      say: ['Good to see you.', 'Your credit\u2019s good here.', 'Thanks for last time.', 'Need anything? Just ask.', 'Pull up a seat.', 'You\u2019re always welcome.', 'We could use folk like you.',
        'I told them you\u2019d come back.'],
      crowd: ['People wave.', 'A vendor saves the best stock.', 'Kids run up to say hello.', 'Someone offers food.', 'Guards nod in greeting.', 'Talk turns friendly.', 'Doors open.',
        'An old woman blesses them in passing.'],
      close: ['Trust, earned.', 'A friendly town.', 'Good deeds remembered.', 'Welcome, plainly.', 'A safe place.', 'Goodwill flows.', 'The town is glad.', 'Friends here.']
    },
    admired: {
      act: ['beams', 'stands a little straighter', 'calls the others over', 'bows with real respect', 'grins from ear to ear', 'can hardly hide the excitement', 'offers the best seat', 'shakes hands twice'],
      say: ['The stories don\u2019t do you justice.', 'It\u2019s an honor.', 'Anything for you, no charge.', 'My kids talk about you.', 'Sign my wall?', 'We\u2019re lucky you came.',
        'Tell us what happened out there.', 'You\u2019re the reason we sleep easy.'],
      crowd: ['A small crowd gathers.', 'Someone starts a cheer.', 'Children copy that walk.', 'Folk crowd the door to look.', 'Musicians strike up a tune.', 'Gifts appear from nowhere.',
        'Names are whispered with pride.', 'A drink is raised.'],
      close: ['Admiration, everywhere.', 'Heroes are rare.', 'The town lights up.', 'Fame, the good kind.', 'Every door opens.', 'Songs will follow.', 'Warmth all round.', 'Celebrated.']
    },
    revered: {
      act: ['falls to one knee', 'weeps openly', 'touches a sleeve for luck', 'presses a holy token forward', 'can barely speak', 'bows to the ground',
        'lights a candle at once', 'whispers a blessing'],
      say: ['Blessed be the day you came.', 'We pray for you every night.', 'Take whatever you need; it\u2019s yours.', 'They say the gods walk with you.', 'Please, bless my child.',
        'Stay, and be our guest forever.', 'Your name is spoken in the shrine.', 'We built a little altar, you know.'],
      crowd: ['The whole town turns out.', 'Flowers are thrown along the path.', 'People kneel in the street.', 'Bells ring.', 'Children are held up to see.', 'Candles burn in every window.',
        'Gifts pile at the door.', 'Hymns rise from somewhere.'],
      close: ['Worship, nearly.', 'Legend made flesh.', 'The town is transformed.', 'Reverence, total.', 'A living saint, to them.', 'Awe fills the street.', 'Devotion.', 'Beyond fame.']
    },
    wild: {
      act: ['laughs nervously', 'checks the valuables', 'grins like a fellow rogue', 'can\u2019t tell what\u2019s coming', 'eyes the exits', 'raises both hands in mock surrender', 'shakes their head, amused', 'braces for anything'],
      say: ['Please don\u2019t burn anything this time.', 'Never know what you\u2019ll do next.', 'Last time was something.', 'Rules don\u2019t mean much to you, eh?', 'Make it interesting, at least.',
        'Whatever you\u2019re planning, leave me out.', 'Some say you\u2019re mad.', 'Never a dull day with you.'],
      crowd: ['People brace for chaos.', 'Cheers and groans, both.', 'The guards trade looks.', 'A betting pool starts.', 'Someone hides the fireworks.', 'Excited whispers.', 'Shopkeepers lock up.',
        'Kids follow, hoping for trouble.'],
      close: ['Anything could happen.', 'Chaos has a reputation too.', 'The town holds on tight.', 'Unpredictable, and known for it.', 'Wild stories follow.', 'Expect the unexpected.', 'Nobody is bored.', 'Trouble, maybe.']
    },
    orderly: {
      act: ['straightens up', 'checks the papers twice', 'nods crisply', 'salutes', 'speaks formally', 'offers a fair price at once', 'stands at attention', 'follows every rule to the letter'],
      say: ['Everything in order, I trust.', 'You keep your word; so do I.', 'A pleasure to deal with someone reliable.', 'The magistrate speaks well of you.', 'Contracts are ready.',
        'We know where we stand with you.', 'Fair dealing, as always.', 'Your oath is good here.'],
      crowd: ['Guards nod respectfully.', 'Clerks hurry to help.', 'Folk line up neatly.', 'Officials appear.', 'Papers are stamped quickly.', 'People mind their manners.', 'A herald announces the name.',
        'Lines straighten.'],
      close: ['Law and reliability.', 'A name that means a promise.', 'The law approves.', 'Reliable, and known for it.', 'Trust in the rules.', 'Proper welcome.', 'Tidy.', 'Respect for the law.']
    }
  };
  function tagged(part) {
    var out = [], lvl;
    for (lvl in REP) REP[lvl][part].forEach(function (t) { out.push({ t: t, rep: lvl }); });
    return out;
  }
  add('repGreet', [
    '{npc} sees {hero} and {act}. "{say}" {close}',
    '{scene} {npc} {act}. "{say}"',
    '"{say}" {npc} {act}. {crowd}',
    '{crowd} {npc} {act}. "{say}" {close}'
  ], { scene: TOWN, act: tagged('act'), say: tagged('say'), crowd: tagged('crowd'), close: tagged('close') });
  add('repReact', [
    '{crowd} {close}',
    '{scene} {crowd}',
    'In {town}, {hero} is recognized. {crowd} {close}',
    '{crowd} {npc} {act}. {close}',
    '{scene} {crowd} {npc} {act}. {close}'
  ], { scene: TOWN, act: tagged('act'), crowd: tagged('crowd'), close: tagged('close') });
})();
