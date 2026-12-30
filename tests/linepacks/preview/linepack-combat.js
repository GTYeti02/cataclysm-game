/* Claude Duet, 2026-12-29: Table DM line pack, combat moments, for both ages.
   Format: Grok's NOTES.md entry "Table DM line pack FORMAT" (Dec 28, 8:20 PM CT). Data only; app/tabledm.js
   (Grok's) picks and builds the lines. Pools shared by both ages are age-neutral; {scene} is the age's own pool.
   Narration stays neutral: what happens is described, never judged. Check with: node tools/lines/check-packs.js */
(function () {
  var W = (window.GOC_LINES = window.GOC_LINES || { T: {}, P: {} });
  W.T = W.T || {}; W.P = W.P || {};

  /* Surroundings, one sentence, fit any combat moment and any element (no sparks or frost untagged). */
  var SCENE = {
    T: ['A loose sheet of tin bangs in the wind.', 'Somewhere close, a generator coughs.', 'Grit hisses across cracked concrete.', 'A dead sign creaks on one hinge.',
      'Old neon buzzes overhead, half of it dark.', 'Rust flakes drift down like brown snow.', 'Far off, a siren winds up and fails.', 'The smell of burnt oil hangs low.',
      'A pipe somewhere drips in slow ticks.', 'Static crawls across a dead screen nearby.', 'A drone whines past the rooftops and fades.', 'Ash sifts down through a hole in the roof.',
      'The ruins throw the noise back twice.', 'A rusted cart rolls a few feet and stops.', 'Wind moans through the ribs of a gutted bus.', 'A cracked speaker mutters half a word.',
      'Somewhere a chain swings and clinks.', 'The air tastes of copper and smoke.', 'A rat bolts along the gutter.', 'Pigeons burst from a broken window.',
      'Fumes curl off a puddle the color of tea.', 'A car alarm chirps once, decades too late.', 'The overpass above groans under its own weight.', 'A tarp snaps loose and flaps away.',
      'Cables sway between leaning poles.', 'A distant hammer rings on steel, then stops.', 'Dust shakes down from the girders.', 'A dying streetlamp picks everything out in pulses.',
      'Faint current hums up through the soles of every boot.', 'Gray laundry still hangs on a line above, forgotten for years.', 'Radio hiss spits from a pocket somewhere.',
      'A vending machine glows a sickly blue in the gloom.', 'Oily water ripples in a pothole.', 'Smoke from a barrel stove leans with the wind.', 'Gravel skitters down a heap of rubble.',
      'A scrap-crow watches from a lamppost, head tilted.',
      { t: 'Sparks skitter off bare metal.', el: 'fire' }, { t: 'Frost spiders across a broken windshield.', el: 'cold' }, { t: 'Every bulb on the block pops at once.', el: 'lightning' },
      { t: 'A drain hisses where the runoff pools.', el: 'acid' }, { t: 'A sour green haze hangs at knee height.', el: 'poison' }, { t: 'The nearest screen shows a face that is not there.', el: 'psychic' },
      { t: 'Shadows under the overpass deepen a shade.', el: 'necrotic' }, { t: 'For a moment the rust looks almost gold.', el: 'radiant' }, { t: 'Car windows ripple and crack in a ring.', el: 'force' },
      { t: 'Shutters rattle down the whole street.', el: 'thunder' }],
    P: ['Mist rolls low between the trees.', 'Qi stirs in the air like heat over stone.', 'A spirit bird calls once and goes quiet.', 'Moss-heavy branches creak overhead.',
      'Pale fungus glows along a fallen trunk.', 'Wind combs through the tall grass.', 'A river mutters somewhere below.', 'Old roots knot the ground like ropes.',
      'Leaves spin down from the canopy.', 'A shrine bell, far off, rings without a hand.', 'The smell of wet earth rises.', 'Somewhere close, the small noises stop all at once.',
      'Spores drift in a slow gold haze.', 'A cracked stone marker leans beside the path.', 'Something small bolts off through the ferns.', 'The trees seem to lean in to watch.',
      'Mountain wind carries the scent of pine.', 'A tattered talisman flutters on a branch.', 'Stone steps, half swallowed by vines, climb into the fog.', 'Somewhere a waterfall roars without pause.',
      'Petals from a wild plum tree scatter.', 'The ley-light under the soil pulses once.', 'Frogs croak from a hidden pond.', 'Thick vines sway though there is no breeze.',
      'Clouds drag their shadows across the slope.', 'A deer bolts through the undergrowth.', 'The air smells of rain that has not come.', 'Lantern moths circle in the half-light.',
      'A sunken wall peeks through the moss.', 'Overhead, a hawk turns lazy circles.', 'Reeds hiss along the bank.', 'Crows shift on a dead branch.',
      'Roots beneath the ground creak like old doors.', 'A spirit wisp flickers at the edge of sight.', 'Dew drips from the leaves in a slow patter.', 'A carp leaps in a nearby stream.',
      { t: 'Embers drift up into the canopy.', el: 'fire' }, { t: 'Frost creeps up the grass blades.', el: 'cold' }, { t: 'The air smells of a coming storm.', el: 'lightning' },
      { t: 'Leaves curl and blacken where droplets fall.', el: 'acid' }, { t: 'Nearby blossoms wilt in a breath.', el: 'poison' }, { t: 'Birdsong stops mid-note.', el: 'psychic' },
      { t: 'The moss underfoot grays and dies.', el: 'necrotic' }, { t: 'Sunlight finds a gap in the leaves.', el: 'radiant' }, { t: 'Saplings bend flat in a ring.', el: 'force' },
      { t: 'The echo rolls down the valley like a drum.', el: 'thunder' }]
  };

  function add(name, shapes, pools) {
    ['T', 'P'].forEach(function (a) {
      var m = { shapes: shapes.slice() }, k;
      for (k in pools) m[k] = (pools[k] && pools[k].T) ? pools[k][a].slice() : pools[k].slice();
      if (!m.scene) m.scene = SCENE[a].slice();
      W[a][name] = m;
    });
  }

  var LEAD = ['In one clean motion', 'Without a wasted step', 'Low and fast', 'Before the dust settles', 'Quick as a breath', 'Straight down the middle',
    'From the blind side', 'On the backswing', 'With a short grunt', 'Timing it just right', 'Through a gap in the guard', 'Reading the feint',
    'At full stretch', 'With real weight behind it', 'Off a half step', 'Square and steady', 'Out of nowhere', 'Under the reach', 'Through the dust',
    'Right on the count', 'Patient until now', 'Seeing the opening first', 'All in', 'Like it was rehearsed'];

  add('hit', [
    '{lead}, {hero} {hverb} {foe} {where}. {close}',
    '{impact} {where}, and {foe} {react} {after}. {close}',
    '{impact} {where}. {foe} {react} {after} as {hero} {follow}.',
    '{hero} {hverb} {foe} {where}. {close}',
    '{scene} {impact}, and {foe} {react}.'
  ], {
    lead: LEAD,
    hverb: ['catches', 'clips', 'tags', 'rocks', 'finds', 'jolts', 'stings', 'batters', 'rattles', 'nails', 'staggers', 'hammers', 'jars', 'rakes',
      'punishes', 'smacks', 'thumps', 'buffets', 'lashes', 'slams', 'belts', 'cracks', 'wallops', 'clobbers',
      { t: 'puts a shot into', weapon: 'ranged' }, { t: 'drills', weapon: 'ranged' }, { t: 'pins', weapon: 'ranged' }, { t: 'carves into', weapon: 'melee' },
      { t: 'cleaves into', weapon: 'melee' }, { t: 'opens a long cut on', weapon: 'melee' }, { t: 'drives a knee into', weapon: 'unarmed' }, { t: 'plants a fist on', weapon: 'unarmed' },
      { t: 'blasts', weapon: 'spell' }, { t: 'dents', foe: 'construct' }, { t: 'splits old bone on', foe: 'undead' }],
    where: ['high on one side', 'square in the middle', 'low and hard', 'right where it counts', 'on the near side', 'mid-stride', 'mid-lunge', 'off-center',
      'at an ugly angle', 'full on', 'on the way in', 'on the rebound', 'dead center', 'from above', 'from below', 'clean through the guard', 'past a late block',
      'hard enough to echo', 'with a crack heard across the field', 'just as the gap opens', 'before any defense forms', 'while still turning', 'twice in a heartbeat', 'flush'],
    close: ['That one will leave a mark.', 'The count shifts a little.', 'Every bit of it was earned.', 'Breathing gets harder on the receiving end.', 'Small wins add up.',
      'Pressure builds.', 'Nobody misses that sound.', 'Pain arrives a beat later.', 'The gap between them narrows.', 'A clean piece of work.', 'Ground is gained.',
      'The fight tilts by an inch.', 'There is more where that came from.', 'Hurt has a way of slowing things down.', 'A trade worth making.', 'The rhythm belongs to the attacker now.',
      'Not deep, but it tells.', 'Enough to change the mood.', 'Somebody felt that.', 'Damage done.', 'It goes in the ledger.', 'Something has to give.', 'A message, plainly sent.', 'Noted, by everyone.'],
    impact: ['The blow lands', 'The strike connects', 'The attack gets in', 'Contact comes', 'The hit arrives', 'It goes in', 'It thuds home', 'The shot finds flesh or plate',
      'It lands true', 'It smashes in', 'Force meets target', 'The force goes in', 'Impact comes', 'It cracks in', 'It bites', 'It hammers in',
      'The second motion lands', 'It strikes home', 'The contact is solid', 'It slams in', 'It crunches in', 'It drives in', 'It connects', 'Weight carries through'],
    react: ['reels', 'gives ground', 'lurches sideways', 'shudders', 'sags', 'recoils', 'wavers', 'stumbles', 'flinches', 'buckles', 'skids back', 'pitches forward',
      'jerks away', 'goes briefly still', 'lets out a sound', 'hunches low', 'slews around', 'rocks back', 'drops lower', 'twists away too late', 'loses rhythm',
      'folds a little', 'backs off a pace', 'spins half around'],
    after: ['for a long breath', 'and comes back slower', 'before steadying', 'but stays standing', 'and has to reset', 'for half a heartbeat', 'and the guard drops',
      'with a hiss', 'and keeps distance', 'and does not like it', 'once the pain lands', 'in plain view of everyone', 'and the next move comes late', 'just enough to matter',
      'and circles wider', 'harder than expected', 'with nowhere good to go', 'all at once', 'for the first time this fight', 'and the whole field sees it', 'despite itself',
      'and slows', 'then rallies', 'and spits'],
    follow: ['presses in', 'steps through', 'resets the stance', 'reads the next move', 'keeps up the pressure', 'circles to the open side', 'pulls back to strike again',
      'holds position', 'shifts weight forward', 'stays close', 'measures the distance', 'lets out a breath', 'drives forward', 'cuts the angle', 'takes the space given',
      'follows up hard', 'sets up another', 'watches for the counter', 'squares up again', 'keeps moving', 'does not let up', 'grins', 'waits, coiled', 'checks the footing']
  });

  add('miss', [
    '{lead}, {hero} {mverb}, but {foe} {dodge} {after}. {close}',
    '{attempt} {wide}, and {foe} {dodge} {after}. {close}',
    '{attempt} {wide} as {foe} {dodge}. {close}',
    '{hero} {mverb}. {foe} {wide2}. {close}',
    '{attempt} {wide}. {scene}'
  ], {
    lead: ['A hair too early', 'A breath too late', 'Overcommitted', 'Rushing it', 'Off balance', 'Reaching too far', 'Telegraphing it', 'With bad footing',
      'Fighting the glare', 'Half blind with dust', 'Guessing wrong', 'Swinging on instinct', 'Pressed for room', 'With a stiff arm', 'Distracted for a blink',
      'Aiming for the gap', 'Trusting luck', 'On a slick patch', 'With the wrong foot forward', 'Wanting it too much', 'Too eager', 'Tired already', 'Testing the guard', 'Hoping for a fluke'],
    mverb: ['commits', 'goes for it', 'lets fly', 'takes the shot', 'lunges', 'swings', 'strikes', 'tries the high line', 'tries the low line', 'feints, then commits',
      'goes straight in', 'tries an angle', 'snaps an attack out', 'drives forward', 'aims for the middle', 'reaches out', 'chops down', 'jabs', 'sweeps across',
      'goes all in', 'pushes the attack', 'throws everything forward', 'risks the move', 'makes the attempt',
      { t: 'looses a shot', weapon: 'ranged' }, { t: 'fires', weapon: 'ranged' }, { t: 'swipes with the blade', weapon: 'melee' }, { t: 'throws a punch', weapon: 'unarmed' }, { t: 'casts', weapon: 'spell' }],
    dodge: ['slips aside', 'ducks under', 'twists clear', 'steps back', 'drops flat', 'sways out of reach', 'turns it away', 'is already elsewhere', 'rolls clear',
      'takes it on the guard', 'bats it aside', 'reads it coming', 'jinks left', 'jinks right', 'gives a step', 'skips back', 'hunkers down', 'bends away',
      'shifts just enough', 'darts sideways', 'weaves', 'flinches out of line', 'sidesteps', 'stays a step ahead'],
    attempt: ['The blow', 'The strike', 'The swing', 'The attack', 'The lunge', 'The attempt', 'The effort', 'The move', 'That try', 'The thrust', 'The cut', 'The opening move',
      'The follow-up', 'The gamble', 'The play', 'The jab', 'The sweep', 'The first try', 'The counter', 'The chop', 'The snap attack', 'The reach', 'The high line', 'The low line'],
    wide: ['goes wide', 'falls short', 'whistles past', 'glances off', 'slides away', 'misses by a hair', 'sails over', 'skids off', 'cuts empty air', 'goes astray',
      'veers off', 'scrapes past', 'lands on nothing', 'drifts wide', 'clatters aside', 'goes nowhere', 'flies long', 'turns aside', 'stops short', 'passes harmlessly',
      'meets only dust', 'whiffs', 'comes up empty', 'never arrives'],
    after: ['with room to spare', 'by a finger width', 'and looks bored about it', 'without even blinking', 'at the last instant', 'like it was expected',
      'too easily', 'and resets at once', 'and counters the space', 'with an ugly grin', 'and waits', 'and circles', 'just barely', 'and holds ground',
      'almost lazily', 'in a single motion', 'by instinct alone', 'and the moment is gone', 'without a scratch', 'and comes back ready', 'and stays calm',
      'with a snort', 'as if dancing', 'quick as thought'],
    wide2: ['is not there anymore', 'saw it coming', 'barely needs to move', 'lets it pass', 'stays unbothered', 'takes nothing from it', 'never feels it',
      'answers with a step back', 'is faster this time', 'gives no opening', 'reads it plainly', 'keeps its footing', 'stays out of reach', 'just leans away',
      'waits it out', 'watches it sail by', 'steps around it', 'shifts and smiles', 'is not fooled', 'does not flinch', 'had already moved', 'holds steady', 'slides off the line', 'turns side-on'],
    close: ['No harm done.', 'The opening closes.', 'Nothing lands.', 'The chance slips away.', 'Close is not enough.', 'A near thing.', 'The guard holds.',
      'Not this time.', 'The moment passes.', 'Try again.', 'Wasted motion.', 'The dice say no.', 'That will sting the pride.', 'Breath spent for nothing.',
      'Next one, maybe.', 'A lesson in patience.', 'Reset and go again.', 'The fight goes on unchanged.', 'Steady hands next time.', 'Momentum stalls.',
      'Somewhere, someone winces.', 'It happens.', 'Air takes the damage.', 'All of that, for nothing.']
  });

  add('nat20', [
    '{cheer} {lead}, {hero} {hverb} {foe} {where}. {close}',
    '{cheer} {feel} {hero} {perfect}, and {foe} {react}. {scene}',
    '{feel} {cheer} {foe} {react} {after}. {close}',
    '{cheer} {hero} {perfect}. {close}'
  ], {
    cheer: ['The die comes up perfect.', 'Twenty on the die.', 'A perfect roll.', 'The top face, clean.', 'Nothing beats that roll.', 'The best number there is.',
      'The table would roar at this.', 'Fortune leans all the way in.', 'Luck and skill meet.', 'The die settles on twenty.', 'Twenty, plain as day.', 'The roll of the session.',
      'There it is: twenty.', 'Maximum.', 'The dice pick a favorite.', 'Every face but one would do less.', 'That roll gets remembered.', 'The highest mark.',
      'A roll for the story.', 'The die lands just right.', 'Twenty, and everyone sees it.', 'Perfect.', 'Destiny shows up.', 'A rare one.'],
    lead: LEAD,
    hverb: ['catches', 'rocks', 'hammers', 'smashes', 'punishes', 'wrecks', 'crushes', 'rattles', 'floors', 'devastates', 'staggers', 'blindsides', 'ruins', 'buries a blow in',
      'tears through', 'breaks', 'jolts', 'mauls', 'stuns', 'shatters the guard of', 'flattens', 'clobbers', 'lays open', 'demolishes',
      { t: 'puts a perfect shot through', weapon: 'ranged' }, { t: 'drives steel deep into', weapon: 'melee' }, { t: 'unleashes the spell full into', weapon: 'spell' }],
    where: ['dead center', 'right through the guard', 'where nothing protects', 'in the one weak spot', 'square and clean', 'at the perfect angle', 'with everything behind it',
      'before any defense forms', 'in the exact place it hurts most', 'high and hard', 'full on', 'with a sound like a thunderclap', 'clean through', 'from the blind side',
      'at the worst possible moment for it', 'on the single opening', 'flush', 'in one clean line', 'down to the core', 'like a hammer on an anvil', 'and through',
      'with a crack that silences the field', 'in a blur', 'without mercy or hesitation'],
    feel: ['Time seems to slow.', 'For a heartbeat, the world holds still.', 'Everything goes quiet.', 'The noise of the fight drops away.', 'Every eye turns.',
      'Even the wind stops.', 'The moment stretches.', 'It all happens slowly, then at once.', 'The air tightens.', 'Breath catches across the field.',
      'Nobody moves.', 'Instinct takes over.', 'The opening is there, wide as a door.', 'There is no doubt in it.', 'It feels inevitable.', 'Muscle memory sings.',
      'The body knows before the mind.', 'Focus narrows to a single point.', 'The angle is perfect.', 'There is only the target.', 'Clarity, sudden and total.',
      'The whole fight leans on this.', 'A hush.', 'The pieces fall into place.'],
    perfect: ['moves like it was rehearsed for years', 'finds the only gap', 'strikes without a single wasted motion', 'makes it look easy', 'lands the textbook blow',
      'puts everything into one stroke', 'threads the needle', 'reads the foe completely', 'hits the mark exactly', 'becomes the weapon', 'lets fly with total certainty',
      'commits and is rewarded', 'turns skill into ruin', 'delivers', 'chooses the perfect moment', 'makes it count', 'ends the doubt', 'shows what practice is for',
      'leaves no room for luck', 'strikes like a falling star', 'goes all in and wins', 'flows straight through', 'never hesitates', 'answers every question at once'],
    react: ['is rocked to the core', 'reels badly', 'nearly leaves the ground', 'staggers hard', 'buckles', 'is thrown off balance', 'crumples halfway', 'shudders all over',
      'drops to one side', 'is knocked flat for a moment', 'gasps', 'goes rigid', 'spins away', 'skids back hard', 'loses all footing', 'folds', 'jerks like a puppet',
      'never saw it coming', 'cannot believe it', 'reels in shock', 'is torn open', 'howls', 'goes down to one knee', 'tumbles'],
    after: ['and the fight changes shape', 'and everything after is different', 'in front of everyone', 'with nowhere to hide', 'and has no answer', 'and knows it',
      'and the guard is gone', 'all at once', 'harder than anything before', 'as the dust jumps', 'and the whole battle turns', 'with a sound nobody forgets',
      'and stays shaken', 'and does not recover fast', 'as if struck by lightning', 'beyond any doubt', 'and the tide turns', 'into a sudden quiet',
      'like a wall coming down', 'for a long, long moment', 'with a crash', 'and hope drains away', 'and the story writes itself', 'completely'],
    close: ['A moment to remember.', 'That is how legends start.', 'Skill and luck, both at once.', 'Nobody forgets that one.', 'The story gets told tonight.', 'Glorious.',
      'Brilliant.', 'Few blows land so well.', 'The dice remember favorites.', 'Some rolls are worth waiting for.', 'That is the one.', 'Stunning.',
      'A blow for the songs.', 'What a strike.', 'The kind of moment people retell.', 'Fortune smiled wide.', 'Flawless.', 'Exactly right.',
      'Everyone saw it.', 'Unforgettable.', 'The table holds its breath.', 'Textbook.', 'Mastery.', 'Earned and lucky both.']
  });

  add('nat1', [
    '{groan} {lead}, {hero} {botch}. {scene} {close}',
    '{groan} {botch2} {mess}, and {foe} {notice}. {close}',
    '{lead}, {hero} {botch}. {botch2} {mess}. {close}',
    '{groan} {botch2} {mess}.'
  ], {
    groan: ['One on the die.', 'The lowest face.', 'A one, staring up.', 'The die betrays.', 'A lonely pip.', 'Not the number anyone wants.', 'The worst roll.',
      'Fortune turns away.', 'The dice have jokes.', 'A one.', 'Bad luck, plain and simple.', 'The die says no, loudly.', 'Oops.', 'There goes the plan.',
      'Not the roll anyone hoped for.', 'Everyone winces at the roll.', 'Nothing could be worse.', 'The bottom of the barrel.', 'Luck takes a holiday.', 'A rough roll.',
      'The die lands wrong.', 'Ouch, the dice.', 'Single pip.', 'Of all the times.'],
    lead: ['Reaching too far', 'In a rush', 'With a slipping grip', 'On loose footing', 'Looking the wrong way', 'Mid-step', 'Overconfident', 'Distracted',
      'Already tired', 'Trying to be fancy', 'Swinging wild', 'Misjudging the distance', 'Squinting into glare', 'Tangled in a strap', 'With sweat in both eyes',
      'Too eager by half', 'Fumbling for position', 'Stumbling on debris', 'With the wrong footing', 'Off rhythm', 'Rushing the shot', 'Trying too hard', 'Half turned', 'With cold hands'],
    botch: ['nearly drops the weapon', 'trips over nothing', 'spins halfway around', 'loses balance completely', 'stumbles forward', 'overreaches badly',
      'gets tangled up', 'slips and lands hard', 'swings at empty air', 'staggers sideways', 'goes the wrong way entirely', 'catches a heel', 'hits the ground knees first',
      'lurches into the open', 'flails', 'nearly falls flat', 'goes sprawling', 'fumbles the grip', 'ends up facing the wrong way', 'loses track of the target',
      'collides with nothing at all', 'wobbles dangerously', 'skids on loose grit', 'drops guard completely'],
    botch2: ['The swing', 'The attempt', 'The attack', 'The plan', 'The move', 'The strike', 'The lunge', 'The shot', 'The whole effort', 'The footwork', 'The timing',
      'The grip', 'Every bit of it', 'The approach', 'The angle', 'The follow-through', 'The aim', 'The stance', 'The setup', 'The rush', 'The gamble', 'The play', 'The motion', 'The opening'],
    mess: ['falls apart', 'goes horribly wrong', 'unravels', 'collapses into a mess', 'comes undone', 'turns into a stumble', 'goes sideways', 'ends in a tangle',
      'misses by a mile', 'becomes a comedy', 'fails completely', 'crumbles', 'goes nowhere useful', 'turns clumsy', 'leaves everything open', 'lands in the dirt',
      'flops', 'backfires', 'leaves a gap wide enough to walk through', 'gets away from its owner', 'ends badly', 'implodes', 'goes to pieces', 'goes astray'],
    notice: ['looks almost amused', 'takes note', 'sees the opening', 'steps closer', 'does not waste the gift', 'grins', 'pauses to watch', 'shifts in', 'circles to take advantage',
      'laughs', 'sizes up the gap', 'lunges toward it', 'is ready to pounce', 'watches closely', 'tilts its head', 'leans in', 'smells weakness', 'presses closer', 'waits for the next mistake',
      'takes a step forward', 'savors it', 'marks the slip', 'stays patient', 'eyes the gap'],
    close: ['Shake it off.', 'Everyone has those days.', 'That could have gone better.', 'Not the finest hour.', 'Regroup and try again.', 'The dice are cruel.',
      'A moment best forgotten.', 'Recovery starts now.', 'Painful to watch.', 'Breathe, then fix it.', 'Pride stings more than the fall.', 'It happens to legends too.',
      'Bad luck passes.', 'Somebody will mention this later.', 'Get up, get going.', 'Embarrassing, not fatal.', 'Laugh it off later.', 'Nothing broken but pride.',
      'The fight goes on regardless.', 'The next one will be kinder.', 'Lesson learned.', 'Dust off and reset.', 'Not ideal.', 'Unlucky.']
  });

  add('boss', [
    '{last} {hero} {final}, and {foe} {fall} {end}. {aftermath2}',
    '{last} {foe} {fall} {end}, and {aftermath}. {close}',
    '{foe} {fall} {end}. {scene} {close}',
    '{scene} {last} {hero} {final}. {aftermath2} {close}',
    '{foe} {fall}. {aftermath2}',
    '{scene} {aftermath2} {close}'
  ], {
    fall: ['falls', 'crashes down', 'topples', 'collapses', 'is brought low', 'goes down hard', 'crumbles', 'sinks into the dirt', 'drops', 'is beaten',
      'folds in on itself', 'gives way', 'sags and falls', 'stops moving', 'staggers and falls', 'is finished', 'goes still', 'hits the ground with a boom', 'comes down like a wall',
      'keels over', 'slumps', 'buckles and falls', 'pitches forward and lies still', 'goes down for good'],
    end: ['with a roar that cuts off short', 'in a cloud of dust', 'never to rise', 'with one last shudder', 'in a heap', 'like a felled tree', 'after a long, terrible moment',
      'without another sound', 'all at once', 'with the whole ground shaking', 'in pieces', 'like a struck bell', 'as the strength runs out', 'with a long, low groan',
      'into a sudden quiet', 'face first', 'in a spray of grit', 'slowly, then all at once', 'at the heroes\u2019 feet', 'for the final time', 'like a dropped anchor',
      'in front of everyone', 'without ceremony', 'once and for all'],
    last: ['One last blow.', 'It ends here.', 'At long last.', 'After everything,', 'Finally.', 'The last strike lands.', 'Enough.', 'That does it.', 'All of it comes to this.',
      'With nothing left to give,', 'Against all of it,', 'In the end,', 'The end comes fast.', 'The final roll lands.', 'It takes one more.', 'That is the one.', 'No more tricks.',
      'And then,', 'The long fight closes.', 'Done at last.', 'This is it.', 'At the very end,', 'When it counts,', 'Then it is over.'],
    final: ['lands the final blow', 'finishes it', 'brings it down', 'ends it', 'drives the last strike home', 'answers the last question', 'closes the book',
      'takes the shot that matters', 'puts everything into one more swing', 'stands over the end of it', 'delivers the end', 'makes the killing stroke', 'calls it',
      'strikes the last time', 'sees it through', 'finishes the job', 'puts it down', 'breaks the last of it', 'commits fully, one more time', 'does what had to be done',
      'steps in and finishes', 'seizes the moment', 'pays the debt in full', 'writes the ending'],
    aftermath: ['the ground stops shaking', 'silence rolls out across the field', 'the dust settles slowly', 'every echo dies away', 'the air goes still',
      'the pressure lifts all at once', 'breath comes back', 'the whole place seems to exhale', 'nothing moves for a long while', 'the danger drains away',
      'hands finally lower', 'the field belongs to the living', 'the noise fades to nothing', 'hearts slow down', 'the dread lifts', 'quiet takes over',
      'the strain lets go', 'the moment hangs', 'shoulders drop', 'the world seems larger', 'everyone looks at everyone', 'the weight is gone',
      'the battle is over', 'a long breath goes round'],
    aftermath2: ['Silence settles.', 'The dust drifts down.', 'Nobody speaks.', 'The echoes roll away.', 'Breath comes back.', 'The air feels different.',
      'Everything is very quiet.', 'Somewhere, something lets go.', 'Hands shake now that it is over.', 'The field belongs to the living.', 'The pressure lifts.',
      'Hearts hammer on.', 'It is done.', 'Stillness.', 'A long breath, finally.', 'The weight lifts.', 'Nobody quite believes it.', 'The world settles back into place.',
      'Quiet falls like a blanket.', 'There is no more threat here.', 'Everyone stands a little taller.', 'Calm returns.', 'The danger is gone.', 'Over.'],
    close: ['A victory worth remembering.', 'The tale will grow with every telling.', 'Hard won.', 'A great foe is gone.', 'This will be told for years.', 'The day belongs to the victors.',
      'Earned in full.', 'The legend grows.', 'Few could have done it.', 'What a fight.', 'A mighty foe has fallen.', 'Every scar was worth it.', 'Proof of what this group can do.',
      'History, made today.', 'The strong fall too.', 'Nothing stands forever.', 'Triumph.', 'The impossible, done.', 'Worth every drop of sweat.', 'Remember this day.',
      'Bards will want this one.', 'The road ahead looks smaller now.', 'A turning point.', 'Victory, plain and total.']
  });

  add('open', [
    '{tension} {party} {ready} {how2}. {close}',
    '{tension} {party} {ready}. {scene} {close}',
    '{scene} {party} {ready} {how2}.',
    '{party} {ready} {how2}. {tension} {close}',
    '{party} {ready}. {tension}',
    '{tension} {close}'
  ], {
    how2: ['without a word', 'in a heartbeat', 'shoulder to shoulder', 'back to back', 'with steady hands', 'on instinct', 'quickly', 'without hurry',
      'in silence', 'with a shared look', 'at once', 'eyes forward', 'grim and ready', 'with practiced ease', 'out of habit', 'before anyone speaks',
      'while the dust settles', 'feet wide', 'weapons low', 'in a tight knot', 'all business', 'with a grunt', 'breathing slow', 'without being told'],
    tension: ['The air goes tight.', 'Everyone tenses.', 'A hush falls.', 'Breath catches.', 'Nobody speaks.', 'Knuckles whiten.', 'Weapons come up.', 'Steel comes out.',
      'The moment snaps.', 'Dust kicks up.', 'Eyes narrow.', 'Feet find their stance.', 'There is no backing down now.', 'Time to fight.', 'Talking is over.',
      'The quiet breaks.', 'Hearts kick hard.', 'Nerves sing.', 'Here we go.', 'It starts.', 'No more waiting.', 'Trouble, right on time.', 'The waiting ends.', 'Hands drift toward weapons.'],
    appear: ['shows itself', 'comes into view', 'steps out', 'bursts out', 'rises up', 'lunges into the open', 'blocks the way', 'charges', 'drops from above', 'emerges',
      'is suddenly there', 'closes in', 'cuts off the retreat', 'circles into sight', 'looms', 'stalks forward', 'barrels in', 'unfolds from hiding', 'creeps closer',
      'answers the noise', 'pushes through', 'squares off', 'comes hunting', 'makes a move'],
    at: ['from the shadows', 'without warning', 'from behind cover', 'across the open ground', 'out of the gloom', 'from the far side', 'without a sound', 'too close for comfort',
      'from an unexpected angle', 'at a run', 'with a clatter', 'in silence', 'from higher ground', 'out of the dust', 'from the left flank', 'from the right flank',
      'at the worst moment', 'faster than expected', 'all at once', 'in plain sight', 'with deadly purpose', 'out of nowhere', 'between the heroes and the exit', 'slowly'],
    party: ['The party', 'The group', 'The company', 'The little band', 'The crew', 'The band', 'The fellowship', 'The outfit', 'The team', 'The column',
      'Everyone', 'Each of them', 'The whole party', 'The expedition', 'The squad', 'The troop', 'The warband', 'The gang', 'The patrol', 'The line',
      'The lot of them', 'The little company', 'The party, as one,', 'The whole crew'],
    ready: ['spreads out', 'closes ranks', 'draws weapons', 'takes positions', 'braces', 'finds footing', 'forms a line', 'sets for the clash', 'falls into stance',
      'checks the angles', 'shifts to meet it', 'squares up', 'holds steady', 'readies everything', 'stands ready', 'goes quiet and still', 'plants feet', 'raises guard',
      'trades a look', 'gets low', 'takes a breath', 'locks in', 'turns to face it', 'makes ready'],
    close: ['The first blow will tell.', 'Someone will bleed for this ground.', 'Every breath counts from here.', 'Let the dice decide.', 'This ends one way or another.',
      'Nobody plans to give an inch.', 'Courage is about to be spent.', 'The reckoning starts.', 'The odds are about to be tested.', 'No one looks away.', 'Ready or not.',
      'No retreat now.', 'Stakes, high.', 'Roll for it.', 'Fight.', 'Here it comes.', 'One side walks away.', 'Hold fast.', 'Steel decides now.', 'Make it count.',
      'Survive this.', 'All in.', 'Blood will settle it.', 'Time to earn the next meal.']
  });

  add('flee', [
    '{hero} {go} {how}, {foe} {chase}. {scene} {close}',
    '{turn} {hero} {go} {how}. {close}',
    '{turn} {hero} {go} {how}, {foe} {chase}. {close}',
    '{turn} {foe} {chase} as {hero} {go}. {close}',
    '{hero} {go}. {scene}',
    '{turn} {close}'
  ], {
    turn: ['Enough.', 'No more of this.', 'Time to go.', 'Discretion wins.', 'Not today.', 'Live to fight later.', 'Retreat.', 'Out, now.', 'This fight is lost.',
      'Run.', 'The smart move.', 'Survival first.', 'Better alive.', 'Leave it.', 'Pride can wait.', 'Another day.', 'Fall back.', 'Get clear.', 'Break off.',
      'Run for it.', 'Wrong fight.', 'Too much.', 'Exit, now.', 'Back off.'],
    go: ['breaks away', 'turns and runs', 'scrambles clear', 'bolts', 'falls back fast', 'slips out', 'backpedals and goes', 'dives for cover', 'sprints for the exit',
      'disengages', 'pulls out', 'takes off', 'retreats', 'runs flat out', 'gets out', 'flees', 'withdraws', 'ducks away', 'vanishes into cover', 'scarpers', 'makes a break',
      'clears out', 'beats a retreat', 'dashes off'],
    how: ['in a hurry', 'low and fast', 'without looking back', 'through the dust', 'in a zigzag', 'with lungs burning', 'at a dead run', 'scattering debris', 'faster than ever',
      'heart pounding', 'one step ahead', 'by a narrow margin', 'in a blur', 'with everything left', 'half stumbling', 'for the far side', 'toward cover',
      'through a gap', 'into the haze', 'out of reach', 'breathing hard', 'flat out', 'clutching wounds', 'not stopping'],
    chase: ['snapping at the heels', 'right behind', 'giving chase', 'lunging after', 'roaring in pursuit', 'too slow to follow', 'staying put', 'letting it happen',
      'howling behind', 'closing the gap', 'falling behind', 'hesitating', 'watching it go', 'grabbing at nothing', 'losing the trail', 'stopping short', 'losing interest',
      'stumbling after', 'cutting across', 'not far behind', 'held back', 'baffled', 'too late', 'one reach short'],
    close: ['Alive is what counts.', 'Breath first, pride later.', 'The run pays off.', 'Live and learn.', 'No shame in breathing.', 'Close call.', 'That was too near.',
      'Safe, for now.', 'The danger stays behind.', 'Escape.', 'A clean getaway, almost.', 'Another time.', 'Lungs burn, but they work.', 'Out of reach.', 'Free, barely.',
      'The fight is someone else\u2019s now.', 'Heart still racing.', 'Not quite free yet.', 'Every step counts.', 'Running works.', 'Gone.', 'Clear.', 'Away.', 'Out.']
  });
  add('down', [
    '{foe} {stand}, and {hero} {drop} {how}, {body}. {close}',
    '{scene} {hero} {drop} {how}, {body}. {close}',
    '{hero} {drop} {how}, {body}. {scene} {body2}',
    '{hero} {drop}. {body2}',
    '{foe} {stand}, and {hero} {drop}. {close}',
    '{scene} {body2}'
  ], {
    drop: ['drops', 'goes down', 'falls', 'collapses', 'crumples', 'sinks', 'hits the ground', 'folds', 'topples', 'slumps', 'buckles', 'falls hard',
      'goes over', 'pitches forward', 'slides down', 'keels over', 'staggers and falls', 'drops like a stone', 'goes limp', 'is knocked flat', 'tumbles',
      'spins and falls', 'gives out', 'sags to the ground'],
    how: ['without a sound', 'all at once', 'in a heap', 'face first', 'onto one side', 'in the dust', 'mid-step', 'with a grunt', 'slowly, then fast', 'and lies still',
      'with a weapon still in hand', 'out of the fight', 'beyond reach for now', 'against the rubble', 'among the debris', 'like a cut puppet', 'hard enough to bounce',
      'with eyes still open', 'on the spot', 'right where the blow landed', 'in plain view', 'with a gasp', 'in a spray of grit', 'flat on the back'],
    stand: ['looms over the fallen', 'lets out a sound', 'presses the advantage', 'turns away, satisfied', 'pulls back', 'scores the blow that matters', 'stands tall',
      'watches', 'finds its mark', 'swings once more', 'shoves forward', 'grinds in', 'does not let up', 'strikes hard', 'circles closer', 'breaks through', 'smashes the guard aside',
      'lands the heavy one', 'roars', 'surges in', 'hammers down', 'wins the exchange', 'catches the opening', 'drives through'],
    body: ['breath ragged', 'blood on the lips', 'vision going gray', 'fingers twitching', 'chest barely moving', 'the world tilting away', 'every sound far off',
      'cold creeping in', 'a hand still reaching', 'the light fading', 'eyes fluttering', 'one leg twisted under', 'a weapon skittering away', 'the pain going distant',
      'thoughts scattering', 'heartbeat loud and slow', 'grip slack', 'ears ringing', 'mouth full of dust', 'strength draining out', 'a last thought half formed',
      'shivering', 'senses dimming', 'too still'],
    body2: ['Breath comes ragged.', 'Vision goes gray.', 'Every sound seems far off.', 'Cold creeps in.', 'The light fades a little.', 'Fingers twitch.', 'The world tilts away.',
      'Allies, now is the time.', 'Someone needs to act fast.', 'The dice will decide the rest.', 'Death saves begin.', 'Hang on.', 'Stay with us.', 'Help, quickly.',
      'The next turn matters.', 'There is still time.', 'Not gone yet.', 'Hope hangs on the party.', 'The fight just got harder.', 'This is grave.', 'Hold on.',
      'Help has to come soon.', 'All eyes turn.', 'Danger, real and close.'],
    close: ['Death saves will tell the tale.', 'The party must act fast.', 'The fight just got harder.', 'Hope rests on the dice.', 'Someone needs to reach them.',
      'The danger is real now.', 'Every second counts.', 'Hold on.', 'Help has to come.', 'Not finished yet.', 'The numbers just shifted.', 'Breathe, if possible.',
      'The tide turns ugly.', 'A healer would help.', 'Stakes, higher.', 'Stay with us.', 'Time is short.', 'Bad, but not over.', 'Rally.', 'The line just broke.',
      'Fight harder.', 'Close the gap, fast.', 'One down.', 'Ugly turn.']
  });

  add('save', [
    '{dark} {hero} {cling} {while}, {inner}. {close}',
    '{scene} {dark} {hero} {cling} {while}. {close}',
    '{hero} {cling}, {inner}. {scene} {close}',
    '{hero} {cling}. {close}',
    '{dark} {hero} {cling}, {inner}.',
    '{dark} {close}'
  ], {
    cling: ['clings to life', 'fights for breath', 'hovers at the edge', 'holds on', 'hangs on by a thread', 'battles the darkness', 'claws at consciousness',
      'refuses to let go', 'endures', 'drifts, then pulls back', 'keeps breathing', 'struggles on', 'wrestles with fate', 'lingers', 'stays, somehow', 'grips the world',
      'holds the line inside', 'fights the cold', 'breathes, shallow and slow', 'stubbornly stays', 'will not go quietly', 'teeters', 'stays tethered', 'keeps fighting'],
    while: ['as the dice decide', 'while allies fight on', 'as the battle rages nearby', 'while the fight continues', 'as fate turns', 'while hope flickers',
      'as the moments pass', 'while friends call out', 'as the world swims', 'while the struggle goes on', 'as each breath comes slow', 'while the dice fall',
      'as the noise fades in and out', 'while blood soaks the dirt', 'as shadows close in', 'while time stretches', 'against the odds', 'for one more heartbeat',
      'through the haze', 'as voices blur', 'while the field spins', 'in silence', 'with gritted teeth', 'on stubbornness alone'],
    dark: ['Darkness presses in.', 'The edges go black.', 'Everything feels far away.', 'Sound turns to a hum.', 'The cold is patient.', 'The pull is strong.',
      'Something calls from the dark.', 'Pain comes in waves.', 'The world shrinks.', 'Breath rattles.', 'A heartbeat skips.', 'Light flickers behind the eyes.',
      'Memory drifts loose.', 'Faces swim.', 'Weight settles on the chest.', 'Time slows.', 'Silence creeps up.', 'The ground feels soft.', 'Strength ebbs.',
      'The fight sounds distant.', 'A voice says rest.', 'Gray mist rolls in.', 'Everything aches.', 'The dark waits.'],
    inner: ['every breath a choice', 'thinking of home', 'jaw clenched', 'refusing the dark', 'one breath at a time', 'clinging to a name', 'counting heartbeats',
      'hearing friends call', 'too stubborn to stop', 'remembering a promise', 'teeth gritted', 'holding a single thought', 'grasping at the light', 'feeling the ground',
      'anchored by pain', 'listening for a voice', 'fists closed tight', 'trembling', 'unwilling to leave', 'staring up', 'focused on the next breath', 'barely there',
      'hanging in between', 'holding on for the others'],
    close: ['Every roll counts.', 'The outcome hangs in the balance.', 'Fate is watching.', 'Nothing is certain.', 'The dice will decide.', 'Hope remains.',
      'It could go either way.', 'All eyes turn to the dice.', 'Life hangs by a thread.', 'The next breath matters.', 'Fortune, be kind.', 'Not yet.',
      'Still here.', 'One more.', 'Hold.', 'Again.', 'Keep going.', 'Stay.', 'Breathe.', 'The thread holds, for now.', 'Count it out.', 'One step from the edge.',
      'Tense.', 'Wait for it.']
  });

  add('death', [
    '{hush} {hero} {go} {how}, {last}. {close}',
    '{scene} {hush} {hero} {go} {how}. {close}',
    '{hero} {go} {how}, {last}. {scene} {close}',
    '{hush} {hero} {go}.',
    '{hero} {go}, {last}.',
    '{hush} {close}'
  ], {
    go: ['breathes a last breath', 'goes still', 'slips away', 'falls silent', 'passes on', 'lets go at last', 'is gone', 'fades', 'grows cold', 'stops moving',
      'breathes out and does not breathe in', 'leaves this world', 'goes quiet for good', 'dies', 'is lost', 'sinks away', 'drifts off', 'crosses over', 'is taken',
      'finds an end', 'stops', 'closes both eyes', 'falls away', 'passes beyond reach'],
    how: ['quietly', 'without a word', 'in the dust', 'with one hand open', 'between one heartbeat and the next', 'far from home', 'among friends', 'mid-breath',
      'with eyes on the sky', 'softly', 'in the middle of the fight', 'with no last words', 'where the blow landed', 'all at once', 'slowly', 'on bare ground',
      'with a faint sigh', 'too soon', 'without fear', 'with the weapon still close', 'under an open sky', 'peacefully, at the end', 'with a last look around', 'in silence'],
    hush: ['Silence falls.', 'The fight seems to pause.', 'Everything stops for a heartbeat.', 'A hush spreads.', 'Nobody breathes.', 'Time stands still.',
      'The world goes quiet.', 'Even the foes hesitate.', 'A cry goes up.', 'Someone shouts a name.', 'The noise fades.', 'Hearts drop.', 'It is over for one of them.',
      'No more saves.', 'The last roll fails.', 'The dice are final.', 'Fate decides.', 'The line is cut.', 'The struggle ends.', 'The edge gives way.', 'It ends here.',
      'Grief, sudden and heavy.', 'The thread snaps.', 'A beat of nothing.'],
    last: ['and the party feels it', 'and silence settles over the group', 'and the world seems dimmer', 'and the loss cuts deep', 'and quiet grief spreads',
      'and the cost is plain', 'and the battle feels heavier', 'and the others close ranks', 'and the story turns', 'leaving a gap in the line', 'leaving friends behind',
      'leaving a name to remember', 'and the field goes still', 'and something changes', 'never to rise again', 'leaving a story unfinished', 'and the dice fall silent',
      'and the fight goes on without them', 'gone for good', 'past all help', 'beyond any healing', 'and the others carry on', 'with the tale cut short', 'and that is all'],
    close: ['The fallen will be remembered.', 'A heavy price.', 'Rest now.', 'Gone, but not forgotten.', 'The tale grows darker.', 'Mourn later; fight now.',
      'The price of battle.', 'Remember the name.', 'Farewell.', 'The road goes on, one fewer.', 'The wastes take another.', 'Peace, at last.', 'A life spent.',
      'Gone.', 'The end of one story.', 'A seat stays empty tonight.', 'Carry the memory.', 'Every road ends somewhere.', 'Lost.', 'That one hurts everyone.',
      'The world is smaller now.', 'No more pain.', 'Over.', 'Somewhere, a candle gutters.']
  });

  add('heal', [
    '{warm} {hero} {gets} {how}, {body}. {close}',
    '{scene} {warm} {hero} {gets} {how}, {body}.',
    '{hero} {gets} {how}, {body}. {scene} {close}',
    '{warm} {hero} {gets}. {close}',
    '{hero} {gets} {how}.',
    '{warm} {close}'
  ], {
    gets: ['steadies', 'breathes easier', 'finds strength again', 'straightens up', 'feels the pain ebb', 'comes back from the edge', 'stands taller', 'gets a second wind',
      'recovers', 'rallies', 'shakes off the worst of it', 'feels whole again', 'is patched up', 'pulls together', 'feels the wounds close', 'regains footing',
      'is back on both feet', 'flexes stiff fingers', 'blinks the haze away', 'takes a full breath', 'stops shaking', 'rises', 'braces again', 'mends'],
    how: ['in a hurry', 'just in time', 'with a grateful nod', 'all at once', 'bit by bit', 'enough to fight on', 'mid-battle', 'with a sharp gasp', 'under fire',
      'with color returning', 'faster than expected', 'right on time', 'despite the chaos', 'with a long exhale', 'without a word', 'gratefully', 'in a rush of warmth',
      'quickly', 'as the bleeding slows', 'for now', 'more than expected', 'with a grimace', 'with a crooked smile', 'in the nick of time'],
    warm: ['Warmth spreads.', 'Relief comes fast.', 'Strength flows back.', 'The pain recedes.', 'Wounds knit.', 'Color returns.', 'Breath deepens.', 'The shaking stops.',
      'A weight lifts.', 'The world comes back into focus.', 'Bleeding slows.', 'Bandages hold.', 'It works.', 'Help arrives.', 'The worst passes.', 'Life surges.',
      'Fresh energy rushes in.', 'The ache dulls.', 'Clarity returns.', 'Steady hands help.', 'A small mercy.', 'Just enough.', 'Good timing.', 'Better.'],
    body: ['jaw set', 'eyes clearing', 'grip firm again', 'breath steady', 'shoulders loosening', 'ready to go', 'cuts closing', 'bruises fading',
      'strength in the legs again', 'heart slowing down', 'focus sharpening', 'weapon raised', 'stance restored', 'pain fading to a dull throb', 'standing straighter',
      'nerves settling', 'hands steady', 'balance returning', 'mind clear', 'grinning', 'in the fight once more', 'renewed', 'fit to fight', 'whole enough'],
    close: ['In it still.', 'Not out yet.', 'One more round, then.', 'The fight goes on.', 'Good as new, nearly.', 'Ready.', 'Tough to keep down.', 'That helps.',
      'Time bought.', 'Life returns.', 'The line holds.', 'Recovered.', 'Fighting fit.', 'Upright.', 'Steady now.', 'Ready for more.', 'The healer earns their keep.',
      'Welcome back.', 'Saved.', 'Good.', 'Still standing.', 'Onward.', 'Patched, not done.', 'Another chance.']
  });

  add('spell', [
    '{hero} {cast} {surge} of {el} {at} {foe}. {scene} {close}',
    '{gather} {hero} {cast} {surge} of {el} {at} {foe}. {close}',
    '{gather} {surge2} {fly} {at} {foe}. {close}',
    '{hero} {cast} {el} {at} {foe}. {close}',
    '{scene} {gather} {surge2} {fly} {at} {foe}.',
    '{gather} {surge2} {fly} {at} {foe}. {scene} {close}'
  ], {
    cast: ['looses', 'hurls', 'calls up', 'sends', 'unleashes', 'throws', 'channels', 'releases', 'pours out', 'flings', 'summons', 'shapes', 'directs', 'lets go',
      'focuses', 'pulls up', 'snaps out', 'casts', 'conjures', 'aims', 'spits out', 'drives', 'launches', 'whips out'],
    surge: ['a surge', 'a bolt', 'a wave', 'a lance', 'a burst', 'a torrent', 'a ribbon', 'a flare', 'a spike', 'a column', 'a pulse', 'a gout', 'a stream', 'a blast',
      'a spray', 'a shard', 'a whip', 'a ring', 'a sheet', 'a knot', 'a rush', 'a shock', 'a shower', 'a ball'],
    at: ['straight at', 'into', 'across', 'over', 'around', 'right through', 'at', 'toward', 'down onto', 'against', 'past the guard of', 'upon', 'squarely at',
      'low at', 'high over', 'in an arc toward', 'flat against', 'into the face of', 'onto', 'through the cover of', 'directly at', 'in a line to', 'curving toward', 'deep into'],
    gather: ['Old words hiss out.', 'The air thickens.', 'Hands trace a sharp pattern.', 'Power gathers fast.', 'Eyes glow for a heartbeat.', 'A syllable cracks like a whip.',
      'Fingers snap.', 'Energy coils and leaps.', 'The spell takes shape.', 'Focus narrows.', 'The pattern locks in.', 'A breath, a word, a gesture.', 'Something answers the call.',
      'The air hums.', 'Hair stands on end.', 'Shadows lean away.', 'The weave tightens.', 'A low chant rises.', 'Fingertips burn.', 'The world bends a little.',
      'Something listens and obeys.', 'A sign is drawn in the air.', 'Raw power wakes.', 'The cast is clean.'],
    surge2: ['The magic', 'The spell', 'The power', 'The working', 'The force of it', 'The charm', 'The release', 'The cast', 'The burst', 'The conjured force', 'Everything called up',
      'The energy', 'The whole of it', 'Raw power', 'The incantation', 'The arcane strike', 'The weave', 'The answer', 'The flare', 'The pulse', 'The bolt', 'The wave',
      'The blast', 'The current'],
    fly: ['streaks', 'roars', 'arcs', 'cuts', 'lances', 'blooms', 'crashes', 'snakes', 'lashes', 'thunders', 'flows', 'sweeps', 'spirals', 'whips', 'rolls', 'darts',
      'surges', 'howls', 'shrieks', 'hisses', 'rushes', 'barrels', 'leaps', 'races'],
    close: ['The air smells of it after.', 'Magic answers.', 'The spell does its work.', 'Spent and felt.', 'There is no mistaking that.', 'Raw and real.',
      'The weave holds.', 'Felt across the field.', 'Arcane, and loud.', 'A good cast.', 'Magic, plainly.', 'The cost is paid.', 'Everyone feels it.', 'Done.',
      'It has a voice.', 'Heads turn at it.', 'The working finishes.', 'Spellcraft.', 'It lands.', 'A shimmer hangs.', 'Reality settles back.', 'Clean.', 'Sharp.', 'Felt.']
  });

  add('foehit', [
    '{lead} {foe} {strike} {hero} {where}, and {hero2}. {close}',
    '{lead} {foe} {strike} {hero} {where}, {after}. {close}',
    '{foe} {strike} {hero} {where}, {after}.',
    '{foe} {strike} {hero}. {close}',
    '{foe} {strike} {hero} {where}. {scene}'
  ], {
    lead: ['Too fast to stop,', 'Without warning,', 'Low and mean,', 'With brute force,', 'Faster than it looks,', 'In one savage motion,', 'Seeing an opening,',
      'Out of the dust,', 'With a snarl,', 'Patient until now,', 'From the side,', 'Breaking through,', 'Answering in kind,', 'Relentless,', 'Without pause,',
      'All at once,', 'Unbothered,', 'With ugly timing,', 'Like a hammer,', 'Viciously,', 'Coldly,', 'Wildly,', 'In a rush,', 'Off a feint,'],
    strike: ['catches', 'clips', 'hammers', 'rakes', 'slams', 'batters', 'finds', 'rocks', 'smashes', 'mauls', 'jolts', 'staggers', 'gores', 'bludgeons', 'tags',
      'lashes', 'cuts', 'pummels', 'bites', 'crushes', 'wallops', 'strikes', 'stings', 'savages'],
    where: ['across the ribs', 'high on the shoulder', 'square in the chest', 'on the arm', 'low on the leg', 'in the side', 'right through the guard', 'hard',
      'full on', 'off-center', 'along the back', 'at the hip', 'on the collarbone', 'just under the guard', 'twice in quick succession', 'mid-step', 'at close range',
      'flush', 'with a crunch', 'from behind', 'from above', 'on the knee', 'across the jaw', 'deep'],
    hero2: ['breath leaves in a rush', 'the world spins a little', 'teeth rattle', 'a knee nearly gives', 'pain flares white', 'armor groans', 'blood runs',
      'feet slide back', 'the guard breaks', 'vision blurs', 'an ugly bruise blooms', 'the shield arm goes numb', 'the weapon nearly slips', 'the stance falters',
      'a grunt escapes', 'ribs complain', 'the ground comes up fast', 'balance goes', 'the blow echoes in the skull', 'the strap snaps', 'sweat stings the eyes',
      'focus wavers', 'the next breath hurts', 'everything shakes'],
    after: ['driving the breath out', 'sending pain flaring', 'knocking the guard wide', 'leaving a mark', 'spinning the defender halfway round', 'forcing a step back',
      'drawing blood', 'rattling bones', 'making the next breath hurt', 'forcing a stagger', 'denting armor', 'opening a cut', 'pressing in', 'without mercy',
      'hard enough to hear', 'with ugly force', 'still coming', 'in full view of the party', 'too hard to shrug off', 'then backing off to wait', 'snarling',
      'circling again', 'with a wet crack', 'and does not stop'],
    close: ['That hurts.', 'Painful.', 'The fight turns ugly.', 'The heroes feel that.', 'Hold the line.', 'Grit through it.', 'A heavy blow.', 'That will bruise.',
      'Not good.', 'Breathe through it.', 'The foe means business.', 'Danger.', 'Ouch.', 'Brutal.', 'Watch out.', 'Keep standing.', 'Brace.', 'Respect that reach.',
      'The pressure mounts.', 'One more like that is trouble.', 'Bleeding now.', 'Tough.', 'Rough exchange.', 'Rattled.']
  });

  add('foemiss', [
    '{lead} {foe} {attack} {hero}, but it {fails}. {close}',
    '{scene} {lead} {foe} {attack} {hero}, but it {fails}. {close}',
    '{lead} {foe} {attack} {hero}, who {avoid}. {close}',
    '{foe} {attack} {hero}, who {avoid}. {close}',
    '{foe} {attack} {hero}, but it {fails}.'
  ], {
    lead: ['With a lunge,', 'Wildly,', 'Too eager,', 'Overreaching,', 'With a snarl,', 'Off balance,', 'Clumsily,', 'In a rush,', 'Furiously,', 'From the side,',
      'Desperate,', 'Low and fast,', 'Heavily,', 'In one wide arc,', 'Without care,', 'Bellowing,', 'Hungrily,', 'Recklessly,', 'Out of rhythm,', 'Blindly,',
      'With full weight,', 'Like a storm,', 'Coldly,', 'Hissing,'],
    attack: ['lunges at', 'swings for', 'strikes at', 'snaps at', 'rushes', 'claws at', 'bites at', 'goes for', 'slashes at', 'hurls itself at', 'jabs at', 'charges',
      'lashes at', 'swipes at', 'sweeps toward', 'stabs at', 'drives at', 'leaps at', 'reaches for', 'barrels toward', 'chops at', 'hammers at', 'thrusts at', 'pounces on'],
    avoid: ['slips aside', 'ducks under', 'twists clear', 'steps back', 'turns it on armor', 'blocks hard', 'sidesteps', 'rolls away', 'bats it aside', 'is already gone',
      'sways out of reach', 'jumps back', 'drops low', 'leans away', 'catches it on the guard', 'deflects', 'parries', 'shifts just enough', 'weaves', 'dances clear',
      'shoulders it off', 'gives ground and survives', 'reads it coming', 'stays untouched'],
    fails: ['comes to nothing', 'goes wide', 'misses by a hair', 'finds empty air', 'falls short', 'glances off', 'skids past', 'passes harmlessly', 'whiffs', 'flies long',
      'stops short', 'goes nowhere', 'sails past', 'turns aside', 'misses badly', 'scrapes harmlessly', 'never lands', 'cuts only dust', 'thuds into nothing', 'skims by',
      'falls away', 'veers off', 'clatters off', 'meets nothing', 'hits only the ground', 'overshoots', 'wastes itself', 'swings through smoke'],
    close: ['Close.', 'Not this time.', 'The guard holds.', 'A near thing.', 'Untouched.', 'Breathe.', 'Lucky.', 'Well read.', 'Good footwork.', 'Nothing lands.', 'Safe.',
      'Too slow.', 'Missed.', 'Clean defense.', 'Still standing.', 'That was close.', 'Phew.', 'Steady.', 'No harm.', 'The opening is there now.', 'Counter, maybe.',
      'Smooth.', 'Easy.', 'Saved.', 'Not a scratch.', 'Denied.', 'Wide open now.', 'Held.']
  });
})();
