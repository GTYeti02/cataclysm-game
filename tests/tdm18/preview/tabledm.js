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

  /* Grok (Builder), 2026-12-28 (variety batch 1, Jonathan: "I want millions of outcomes and don't want anyone to have
     identical games"): a combinatorial line builder for combat moments. Each moment has hand-written fragment pools
     (manner, detail, reaction, closer, plus age words for the Machine and Primal ages). A line is assembled from one
     fragment of each pool, so the number of distinct lines is the product of the pool sizes. The mechanical sentence
     ("Mira hits Scrap Drone for 7 (15 vs AC 12).") is kept as it is, because app/scene.js reads it to animate the blow;
     the built line follows it as its own sentence. Each game keeps its own seed, voice and no-repeat memory in
     localStorage 'goc-tdm-lines'. */
  const VL = (() => {
    const P = {
      open: {
        a: ['Steel comes out', 'Weapons come up', 'The air goes tight', 'Dust kicks up', 'Everyone tenses', 'Hands find hilts', 'The ground crunches underfoot', 'A hush falls', 'Breath catches', 'Eyes narrow', 'Shoulders square', 'Feet shift into stance', 'The moment snaps', 'Nobody speaks', 'Jaws clench', 'Cloaks are thrown back', 'Knuckles crack', 'The first step lands hard', 'Shadows shift', 'Hearts hammer', 'Grips tighten', 'The distance closes fast', 'A low growl rolls out', 'Boots scrape stone'],
        b: ['as the foe sizes up the party', 'while the party spreads out', 'as both sides take measure', 'with no room left to talk', 'as the trap springs shut', 'while weapons are weighed', 'as the first threat shows itself', 'with every exit watched', 'as the foe bares its teeth', 'while the party holds its ground', 'as the hunters become the hunted', 'with the way back cut off', 'as a challenge hangs in the air', 'while the foe circles wide', 'as the party forms a line', 'with blades catching the light', 'as the foe lunges forward', 'while shields lock together', 'as the quiet breaks', 'with danger on every side', 'as the foe rears up', 'while the party braces', 'as old grudges surface', 'with the fight now unavoidable'],
        c: ['There is no backing down now.', 'The fight is on.', 'Someone will bleed for this ground.', 'The first blow will tell.', 'Nobody plans to give an inch.', 'This ends one way or another.', 'The odds are about to be tested.', 'Every breath counts from here.', 'The party stands ready.', 'Let the dice decide.', 'Courage is about to be spent.', 'The reckoning begins.', 'No one looks away.', 'The stakes are plain.', 'Fortune favors the bold.', 'Now it comes down to nerve.', 'The next heartbeat brings violence.', 'Whoever hesitates pays.', 'The clash is seconds away.', 'All talk is finished.'],
        ageT: ['Rust drifts on the hot wind.', 'A generator coughs somewhere nearby.', 'Static prickles across the skin.', 'Old neon flickers overhead.', 'Scrap metal rattles underfoot.', 'The smell of oil hangs heavy.', 'A siren wails far off.', 'Cracked screens blink in the ruins.', 'Ash falls like gray snow.', 'Pipes groan in the walls.', 'A loose wire spits sparks.', 'The ground hums with buried machines.'],
        ageP: ['Spirit wind stirs the leaves.', 'Talismans flutter on a nearby post.', 'Qi hums faintly in the air.', 'Incense smoke curls from somewhere.', 'Bamboo creaks in the breeze.', 'A crane calls from the mist.', 'Lantern light sways across the ground.', 'Old prayer strips rustle overhead.', 'The scent of pine drifts in.', 'Stone lions watch from the path.', 'Petals scatter across the dirt.', 'Distant temple bells fall silent.']
      },
      hit: {
        a: ['The blow', 'The strike', 'The rush', 'The attack', 'The swing', 'The shot', 'The slash', 'The thrust', 'The impact', 'The assault', 'It', 'The stroke'],
        b: ['lands clean', 'lands hard', 'strikes true', 'connects solidly', 'finds its mark', 'bites deep', 'slams home', 'gets through', 'strikes square', 'lands flush', 'tears in', 'cracks home', 'punches through', 'slips past the guard', 'finds a gap', 'lands with force', 'connects cleanly', 'drives in', 'cuts true', 'hammers home', 'lands well', 'strikes home', 'breaks through', 'sinks in'],
        c: ['and the target reels', 'and the target staggers back', 'and the target grunts in pain', 'and the target flinches', 'and the target gives ground', 'and the target snarls', 'and the target rocks sideways', 'and the target buckles', 'and the target hisses', 'and the target loses its footing', 'and the target twists away', 'and the target winces', 'and the target stumbles', 'and the target recoils', 'and the target bares its teeth', 'and the target shakes it off slowly', 'and the target growls', 'and the target is driven back', 'and the target sways', 'and the target snarls in fury', 'and the target jerks', 'and the target falters', 'and the target spits in anger', 'and the target is rocked'],
        d: ['The party presses the advantage.', 'Momentum swings to the heroes.', 'That one hurt.', 'The target feels that.', 'A good hit.', 'The pressure builds.', 'The fight tilts a little.', 'Well struck.', 'The target is wearing down.', 'That leaves a mark.', 'The heroes keep pushing.', 'One step closer to victory.', 'The target will remember that.', 'A solid blow.', 'The line holds and pushes.', 'Damage is done.', 'The target looks less sure.', 'That opens the way.', 'The attack pays off.', 'A telling hit.', 'The target is on the back foot.', 'Good work.', 'The tide shifts.', 'That counts.'],
        ageT: ['Sparks fly.', 'Metal screeches.', 'Rust flakes off.', 'A servo whines.', 'Scrap rattles loose.', 'Oil spatters.', 'Static crackles.', 'A panel dents.', 'Bolts rattle.', 'Smoke curls up.', 'Wires snap.', 'Glass crunches.'],
        ageP: ['Qi ripples outward.', 'Leaves scatter.', 'Talisman paper tears.', 'Spirit light flickers.', 'Bamboo splinters.', 'Dust rises from the stones.', 'Petals swirl.', 'A charm cracks.', 'Incense smoke swirls.', 'The air hums with qi.', 'Silk tears.', 'Lantern light trembles.']
      },
      miss: {
        a: ['The blow', 'The strike', 'The swing', 'The attack', 'The shot', 'The cut', 'The thrust', 'The attempt', 'The lunge', 'The stroke', 'It', 'The slash'],
        b: ['goes wide', 'falls short', 'whistles past', 'glances off', 'slides wide', 'misses by a hair', 'sails past', 'skids off', 'swings through empty air', 'goes astray', 'cuts only air', 'veers off', 'slips past', 'falls away', 'scrapes past', 'passes harmlessly', 'lands on nothing', 'drifts wide', 'clatters aside', 'goes nowhere', 'whiffs', 'skims past', 'flies wide', 'turns aside'],
        c: ['as the target ducks', 'as the target sidesteps', 'as the target twists away', 'as the target leans back', 'as the target slips aside', 'as the target parries', 'as the target rolls clear', 'as the target jerks back', 'as the target weaves', 'as the target steps out of reach', 'as the target bats it aside', 'as the target ducks low', 'as the target sways clear', 'as the target turns away', 'as the target hops back', 'as the target shifts its weight', 'as the target drops low', 'as the target spins aside', 'as the target blocks', 'as the target dodges nimbly', 'as the target pulls back', 'as the target leans aside', 'as the target retreats a step', 'as the target evades'],
        d: ['No harm done.', 'Better luck next time.', 'A wasted swing.', 'The opening closes.', 'Nothing lands.', 'The chance slips away.', 'Close, but not close enough.', 'The target is untouched.', 'A near thing.', 'The attack comes to nothing.', 'Try again.', 'The guard holds.', 'Not this time.', 'The moment passes.', 'A clean miss.', 'No damage.', 'The target stays steady.', 'So close.', 'The swing finds nothing.', 'Luck holds for the target.', 'An empty strike.', 'The defense holds.', 'Nothing comes of it.', 'The target breathes easy.'],
        ageT: ['Sparks skip off the ground.', 'Scrap clatters.', 'A pipe rings.', 'Static pops.', 'Dust puffs up.', 'Metal scrapes.', 'A loose panel rattles.', 'Ash swirls.', 'Glass crunches underfoot.', 'A wire snaps loose.', 'Rust drifts down.', 'The echo rings off steel.'],
        ageP: ['Leaves swirl.', 'Bamboo sways.', 'Qi scatters.', 'Petals drift down.', 'Talismans flutter.', 'Dust lifts from the path.', 'A lantern sways.', 'Spirit mist curls.', 'Pebbles scatter.', 'Silk ripples.', 'Incense smoke parts.', 'The wind sighs.']
      },
      nat20: {
        a: ['Natural 20!', 'A natural 20!', 'Natural 20, perfect!', 'The die shows a natural 20!', 'Natural 20, a perfect roll!', 'A flawless natural 20!', 'Natural 20, yes!', 'The d20 lands on a natural 20!'],
        b: ['The blow lands perfectly', 'The strike is flawless', 'Everything lines up', 'The attack is perfect', 'The hit is devastating', 'The blow finds the perfect spot', 'The strike could not be better', 'Time seems to slow', 'The attack lands like thunder', 'The blow is a masterpiece', 'The strike is pure precision', 'The hit lands with stunning force', 'The attack is textbook perfect', 'The blow crashes home', 'The strike is unstoppable', 'The hit is a thing of beauty', 'The blow lands with perfect timing', 'The strike cuts deep and true,', 'The attack is legendary', 'The blow is simply perfect'],
        c: ['and the target never saw it coming', 'and the target is rocked to its core', 'and the target reels in shock', 'and the target staggers badly', 'and the target cries out', 'and the target is thrown off balance', 'and the target shudders', 'and the target is nearly lifted off its feet', 'and the target gasps', 'and the target buckles hard', 'and the target is stunned', 'and the target reels backward', 'and the target howls', 'and the target is driven to its knees', 'and the target reels, dazed', 'and the target is shaken to the bone', 'and the target stumbles badly', 'and the target reels from the impact', 'and the target is left reeling', 'and the target crumples inward'],
        d: ['A moment to remember.', 'That is how legends start.', 'The table would cheer for that.', 'Magnificent.', 'A blow for the stories.', 'Brilliantly done.', 'That was perfect.', 'A stunning strike.', 'Few hits land so well.', 'What a moment.', 'The fight turns on that blow.', 'Glorious.', 'A perfect strike.', 'That will be remembered.', 'Outstanding.', 'A heroic blow.', 'Pure skill.', 'A masterful hit.', 'Incredible.', 'That was something special.'],
        ageT: ['Sparks burst outward.', 'Metal shrieks.', 'A shockwave rattles the scrap.', 'Static flares bright.', 'Neon flickers wildly.', 'Bolts fly loose.', 'Smoke billows.', 'Steel rings like a bell.', 'A circuit blows.', 'Rust explodes outward.', 'The ground trembles.', 'Glass shatters nearby.'],
        ageP: ['Qi bursts outward.', 'Spirit light flares.', 'Leaves whirl in a sudden gust.', 'Talismans blaze.', 'The air rings like a temple bell.', 'Petals explode outward.', 'Bamboo cracks loudly.', 'A shockwave ripples through the mist.', 'Charms flare with light.', 'Stone trembles.', 'Incense smoke whirls.', 'Lanterns swing wildly.']
      },
      nat1: {
        a: ['Natural 1!', 'A natural 1!', 'Natural 1, oh no!', 'The die shows a natural 1!', 'Natural 1, a fumble!', 'A dreadful natural 1!', 'Natural 1, alas!', 'The d20 lands on a natural 1!'],
        b: ['The attack goes badly wrong', 'The swing is a fumble', 'The blow misses completely', 'The attack falls apart', 'The strike goes horribly wide', 'The blow is a disaster', 'The attack slips off course', 'The swing is clumsy', 'The strike fumbles badly', 'The attack goes awry', 'The blow is badly mistimed', 'The swing is wild', 'The attack stumbles', 'The strike is a mess', 'The blow goes embarrassingly wide', 'The attack loses all control', 'The swing is far too slow', 'The strike is thrown off', 'The attack is a blunder', 'The blow fumbles'],
        c: ['and the attacker stumbles', 'and the attacker nearly falls', 'and the attacker loses balance', 'and the attacker overextends', 'and the attacker spins halfway around', 'and the attacker curses', 'and the attacker slips', 'and the attacker is left wide open', 'and the attacker lurches forward', 'and the attacker trips', 'and the attacker wobbles', 'and the attacker grunts in frustration', 'and the attacker reels', 'and the attacker is caught off guard', 'and the attacker flails', 'and the attacker loses footing', 'and the attacker staggers', 'and the attacker swings too hard', 'and the attacker is embarrassed', 'and the attacker recovers awkwardly'],
        d: ['That could have gone better.', 'Everyone saw that.', 'A rough moment.', 'Shake it off.', 'Not the finest hour.', 'That was painful to watch.', 'Better luck next swing.', 'An unlucky roll.', 'The dice are cruel.', 'That went poorly.', 'A clumsy mistake.', 'Ouch.', 'The foe looks amused.', 'A moment to forget.', 'That was unfortunate.', 'Regroup and try again.', 'A bad break.', 'The dice have spoken.', 'Not ideal.', 'That one stings the pride.'],
        ageT: ['Scrap clatters loudly.', 'A pipe clangs.', 'Sparks spit.', 'Rust shakes loose.', 'A panel falls.', 'Static crackles.', 'Loose bolts scatter.', 'Metal groans.', 'Ash puffs up.', 'A wire snaps.', 'Glass crunches.', 'Something rattles in the ruins.'],
        ageP: ['A lantern wobbles.', 'Leaves scatter.', 'Bamboo rattles.', 'Talismans flutter wildly.', 'Petals scatter.', 'A charm falls.', 'Pebbles roll away.', 'Spirit mist swirls.', 'Silk snags.', 'Incense smoke puffs.', 'Stone scrapes.', 'The wind laughs.']
      },
      boss: {
        a: ['The boss', 'The great foe', 'The tyrant', 'The monster', 'The terror', 'The champion of the dark', 'The beast', 'The master of this place', 'The dread foe', 'The lord of this ground', 'The nightmare', 'The brute'],
        b: ['falls at last', 'crashes down', 'topples', 'collapses', 'is brought low', 'falls with a roar', 'goes down hard', 'crumbles', 'sinks to the ground', 'falls, never to rise,', 'is defeated', 'drops to its knees, then falls', 'falls like a felled tree', 'is finally beaten', 'topples with a crash', 'falls still', 'goes down at last', 'is laid low', 'falls heavily', 'collapses at last'],
        c: ['and the ground shakes', 'and the air goes still', 'and silence falls', 'and the echoes roll away', 'and dust billows up', 'and the fight drains out of the place', 'and the threat is ended', 'and the party can breathe again', 'and the darkness lifts', 'and the roar fades', 'and the battle is won', 'and the terror is over', 'and the land seems to sigh', 'and the danger passes', 'and the long fight ends', 'and the shadow lifts', 'and quiet returns', 'and the horror ends', 'and the struggle is over', 'and the weight lifts'],
        d: ['A victory worth remembering.', 'The heroes have done it.', 'That was a hard-won triumph.', 'The legend grows.', 'A great foe is gone.', 'The party stands victorious.', 'Well fought.', 'This will be told for years.', 'A triumph.', 'The day belongs to the heroes.', 'Victory.', 'A mighty foe has fallen.', 'The heroes earned this.', 'What a battle.', 'The impossible is done.', 'Glory to the victors.', 'A famous win.', 'The party has prevailed.', 'A triumph against the odds.', 'Remember this day.'],
        ageT: ['Alarms fall silent.', 'The machines wind down.', 'Sparks die out.', 'Neon flickers and fades.', 'Scrap settles.', 'The hum of engines stops.', 'Smoke drifts away.', 'Static fades.', 'Rust rains down.', 'The sirens stop.', 'Old screens go dark.', 'Metal groans and settles.'],
        ageP: ['Spirit wind settles.', 'The qi calms.', 'Lanterns steady.', 'Talismans stop fluttering.', 'Petals drift down gently.', 'Temple bells ring far away.', 'The mist clears.', 'Bamboo stills.', 'Incense smoke rises straight.', 'Crane calls return.', 'The shrine grows quiet.', 'Leaves settle softly.']
      },
      down: {
        a: ['The hero', 'The wounded hero', 'The fighter', 'The brave one', 'The stricken hero', 'The fallen hero'],
        b: ['drops to the ground', 'falls', 'collapses', 'goes down', 'crumples', 'sinks to the ground', 'falls hard', 'drops heavily', 'falls to the dirt', 'goes down hard', 'collapses in a heap', 'falls to the ground'],
        c: ['and lies still', 'and lies motionless', 'and gasps for breath', 'and the world goes dim', 'and struggles to breathe', 'and clutches the wound', 'and the weapon slips away', 'and vision blurs', 'and the fight fades', 'and darkness creeps in', 'and breath comes ragged', 'and strength gives out'],
        d: ['Death saves will tell the tale.', 'The party must act fast.', 'Allies, take note.', 'The fight just got harder.', 'Hang on.', 'Hope rests on the dice.', 'Someone needs to help.', 'The danger is real.', 'Stay with us.', 'The next rolls matter.', 'Hold on.', 'This is grave.'],
        ageT: ['Sparks fade nearby.', 'Scrap settles around them.', 'Static hums low.', 'Ash drifts down.', 'A siren wails far off.', 'Neon flickers overhead.', 'Oil pools on the ground.', 'Metal groans.'],
        ageP: ['Petals settle nearby.', 'Spirit mist gathers.', 'Lantern light dims.', 'Leaves drift down.', 'Qi flickers faintly.', 'Incense smoke thins.', 'Talismans hang still.', 'The wind goes quiet.']
      },
      save: {
        a: ['The fallen hero', 'The downed hero', 'The dying hero', 'The stricken hero', 'The wounded hero', 'The hero on the ground'],
        b: ['clings to life', 'fights for breath', 'hovers between life and death', 'struggles on', 'hangs on', 'battles the darkness', 'clutches at life', 'wrestles with fate', 'holds on', 'fights the dark', 'lingers on the edge', 'endures'],
        c: ['as the dice decide', 'while allies fight on', 'as the battle rages nearby', 'while the fight continues', 'as fate turns', 'while hope flickers', 'as the moments pass', 'while friends call out', 'as the world swims', 'while the struggle goes on', 'as breath comes slow', 'while the dice fall'],
        d: ['Every roll counts.', 'The outcome hangs in the balance.', 'Fate is watching.', 'Nothing is certain.', 'The dice will decide.', 'Hope remains.', 'It could go either way.', 'The moment is tense.', 'All eyes turn to the dice.', 'Life hangs by a thread.', 'The next breath matters.', 'Fortune, be kind.'],
        ageT: ['Static crackles softly.', 'A generator hums.', 'Neon flickers.', 'Ash drifts.', 'Sparks fade.', 'Metal ticks as it cools.', 'A siren moans far off.', 'Scrap settles.'],
        ageP: ['Spirit mist drifts.', 'Incense smoke curls.', 'Lantern light wavers.', 'Petals fall slowly.', 'Qi hums faintly.', 'Leaves drift down.', 'Talismans stir.', 'Temple bells are silent.']
      },
      death: {
        a: ['The hero', 'The fallen hero', 'The brave hero', 'The lost hero', 'The stricken hero', 'The valiant hero'],
        b: ['breathes a last breath', 'goes still', 'slips away', 'falls silent', 'passes on', 'lets go at last', 'breathes no more', 'is gone', 'lies still', 'fades away', 'passes beyond', 'grows cold'],
        c: ['and the fight feels heavier', 'and silence falls over the party', 'and grief settles in', 'and the party feels the loss', 'and the world seems dimmer', 'and allies cry out', 'and the battle pauses for a heartbeat', 'and sorrow takes hold', 'and the loss cuts deep', 'and the party mourns', 'and quiet grief spreads', 'and the cost is plain'],
        d: ['The fallen will be remembered.', 'A heavy price.', 'Rest now.', 'The loss will not be forgotten.', 'Gone, but not forgotten.', 'A sad day.', 'The tale grows darker.', 'Mourn, then fight on.', 'A hero is lost.', 'The price of battle.', 'Remember the fallen.', 'Farewell.'],
        ageT: ['Neon flickers and dims.', 'A siren fades.', 'Ash falls softly.', 'Static goes quiet.', 'Machines hum a low dirge.', 'Sparks die out.', 'Rust drifts down.', 'Old screens go dark.'],
        ageP: ['Incense smoke rises.', 'Petals fall softly.', 'Temple bells toll far away.', 'Spirit mist gathers.', 'Lantern light dims.', 'Leaves drift down.', 'Qi fades quietly.', 'The wind sighs.']
      }
    };
    const VOICES = ['grim', 'wry', 'vivid', 'terse', 'warm', 'epic'];
    const KEY = 'goc-tdm-lines';
    let log = null, stats = null;
    let mem = null, cur = null, ctx = { game: '', world: 'T', opening: false };
    const load = () => { if (mem) return mem; try { mem = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { mem = {}; } return mem; };
    const save = () => { try { const ks = Object.keys(mem.games || {}); if (ks.length > 12) ks.sort((a, b) => (mem.games[a].t || 0) - (mem.games[b].t || 0)).slice(0, ks.length - 12).forEach(k => delete mem.games[k]); localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) {} };
    const rnd32 = () => { try { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] >>> 0; } catch (e) { return Math.floor(Math.random() * 4294967296) >>> 0; } };
    function fresh(g) {
      const all = load(); all.games = all.games || {};
      const used = new Set(Object.values(all.games).map(x => x.seed));
      let seed = rnd32(); while (used.has(seed)) seed = rnd32();
      const old = all.games[g];
      all.games[g] = { seed, n: 0, voice: VOICES[seed % VOICES.length], recent: [], frag: {}, t: Date.now(), games: ((old && old.games) || 0) + 1 };
      return all.games[g];
    }
    function game() {
      const all = load(); all.games = all.games || {};
      const g = ctx.game || 'party';
      let s = all.games[g];
      if (!s || ctx.opening) { s = fresh(g); ctx.opening = false; }
      s.t = Date.now();
      return s;
    }
    function next(s) { // mulberry32 stepped by a saved counter, so a game never restarts its sequence
      let a = (s.seed + Math.imul(s.n++, 0x6D2B79F5)) >>> 0;
      a = Math.imul(a ^ (a >>> 15), a | 1); a ^= a + Math.imul(a ^ (a >>> 7), a | 61);
      return ((a ^ (a >>> 14)) >>> 0) / 4294967296;
    }
    /* Grok (Builder), 2026-12-29 (variety batch 2): shapes, line packs, slots, nested pools, tags, repeat rules. */
    const ENGINE_SLOTS = ['hero', 'foe', 'weapon', 'el', 'place', 'god', 'npc', 'item', 'price', 'town', 'dest'];
    const TAGS = ['el', 'weapon', 'foe', 'voice', 'danger', 'rep'];
    const STOP = new Set(['that', 'with', 'from', 'this', 'they', 'them', 'their', 'there', 'then', 'than', 'into', 'onto', 'over', 'under', 'have', 'been', 'were', 'will', 'would', 'what', 'when', 'while', 'your', 'yours', 'here', 'some', 'more', 'most', 'only', 'just', 'also', 'very', 'each', 'both', 'does', 'about', 'after', 'before', 'again', 'still', 'away', 'back', 'down', 'through', 'around', 'every', 'nothing', 'something', 'another', 'other', 'these', 'those', 'where', 'which', 'whose', 'itself', 'himself', 'herself']);
    const BASE_SHAPES = {
      open: ['{a} {b}. {age} {c}'],
      hit: ['{a} {b} {c}. {age} {d}'], miss: ['{a} {b} {c}. {age} {d}'],
      nat20: ['{a} {b} {c}. {age} {d}'], nat1: ['{a} {b} {c}. {age} {d}'],
      boss: ['{a} {b} {c}. {age} {d}'], down: ['{a} {b} {c}. {age} {d}'],
      save: ['{a} {b} {c}. {age} {d}'], death: ['{a} {b} {c}. {age} {d}']
    };
    /* Extra built-in shapes reuse the batch 1 pools in a different order, so the rhythm changes. */
    const EXTRA_SHAPES = {
      hit: ['{a} {b} {c}. {d} {age}', '{age} {a} {b} {c}. {d}', '{d} {a} {b} {c}. {age}', '{a} {b} {c}. {age} {d}', '{d} {age} {a} {b} {c}.'],
      miss: ['{a} {b} {c}. {d} {age}', '{age} {a} {b} {c}. {d}', '{d} {a} {b} {c}. {age}', '{d} {age} {a} {b} {c}.', '{age} {d} {a} {b} {c}.'],
      nat20: ['{a} {b} {c}. {d} {age}', '{a} {d} {b} {c}. {age}'],
      nat1: ['{a} {b} {c}. {d} {age}', '{a} {d} {b} {c}. {age}'],
      boss: ['{a} {b} {c}. {d} {age}', '{age} {a} {b} {c}. {d}', '{d} {a} {b} {c}. {age}'],
      open: ['{age} {a} {b}. {c}', '{a} {b}. {c} {age}'],
      down: ['{a} {b} {c}. {d} {age}', '{age} {a} {b} {c}. {d}'],
      save: ['{a} {b} {c}. {d} {age}', '{age} {a} {b} {c}. {d}'],
      death: ['{a} {b} {c}. {d} {age}', '{age} {a} {b} {c}. {d}']
    };
    let merged = null, mergedSrc = null;
    const fragText = f => typeof f === 'string' ? f : String((f && f.t) || '');
    const fragTags = f => (f && typeof f === 'object') ? f : null;
    function packFor(world) {
      try { const g = (typeof window !== 'undefined' && window.GOC_LINES) || null; return g && g[world] && typeof g[world] === 'object' ? g[world] : null; } catch (e) { return null; }
    }
    function moments() {
      const world = ctx.world === 'P' ? 'P' : 'T';
      const pack = packFor(world);
      const src = world + '|' + (pack ? 'pack' : 'none');
      if (merged && mergedSrc === src && merged.pack === pack) return merged.m;
      const out = {};
      for (const [k, p] of Object.entries(P)) {
        const m = { shapes: (BASE_SHAPES[k] || []).concat(EXTRA_SHAPES[k] || []) };
        for (const [pk, pv] of Object.entries(p)) if (Array.isArray(pv)) m[pk] = pv.slice();
        out[k] = m;
      }
      if (pack) for (const [k, pm] of Object.entries(pack)) {
        if (!pm || typeof pm !== 'object' || Array.isArray(pm)) continue;
        const m = out[k] || (out[k] = { shapes: [] });
        if (Array.isArray(pm.shapes)) { const ps = pm.shapes.filter(x => typeof x === 'string'); m.shapes = m.shapes.concat(ps); m.packShapes = (m.packShapes || []).concat(ps); }
        for (const [pk, pv] of Object.entries(pm)) {
          if (pk === 'shapes' || !Array.isArray(pv)) continue;
          m[pk] = (m[pk] || []).concat(pv);
        }
      }
      merged = { m: out, pack }; mergedSrc = src;
      return out;
    }
    function poolOf(m, name) {
      if (name === 'age') return ctx.world === 'P' ? m.ageP : m.ageT;
      return m[name];
    }
    function fits(f, c, repMoment) {
      const t = fragTags(f);
      if (repMoment) return !!(t && t.rep != null && c.rep != null && String(t.rep) === String(c.rep));
      if (!t) return true;
      for (const k of TAGS) {
        if (k === 'rep' || t[k] == null) continue;
        const want = [].concat(t[k]).map(String);
        const have = c[k] == null ? null : String(c[k]);
        if (!have || !want.includes(have)) return false;
      }
      return true;
    }
    function candidates(pool, c, repMoment, voice) {
      const ok = [];
      pool.forEach((f, i) => { if (fits(f, c, repMoment)) ok.push(i); });
      if (!repMoment && voice) {
        const voiced = ok.filter(i => { const t = fragTags(pool[i]); return t && t.voice != null && [].concat(t.voice).map(String).includes(voice); });
        if (voiced.length) return { list: ok, prefer: voiced };
      }
      return { list: ok, prefer: null };
    }
    function expand(text, m, c, s, used, depth, repMoment, voice, noAge, texts) {
      let missing = false;
      const out = String(text).replace(/\{([A-Za-z0-9_]+)\}/g, (all, name) => {
        if (ENGINE_SLOTS.includes(name)) {
          const v = c[name];
          if (v == null || v === '') { missing = true; return ''; }
          // Grok (Builder), 2027-01-02 (batch 17): "sends radiant flat against..." -> "sends radiant energy at..."
          if (name === 'el' && /^(radiant|necrotic|force|psychic|thunder)$/i.test(String(v))) return String(v) + ' energy';
          return String(v);
        }
        if (name === 'age' && noAge) return '';
        const pool = poolOf(m, name);
        if (!Array.isArray(pool) || !pool.length) { missing = true; return ''; }
        const cand = candidates(pool, c, repMoment, voice);
        if (!cand.list.length) { missing = true; return ''; }
        let i;
        if (cand.prefer && next(s) < 0.7) i = cand.prefer[Math.floor(next(s) * cand.prefer.length)];
        else i = cand.list[Math.floor(next(s) * cand.list.length)];
        used.push(name + ':' + i);
        let t = fragText(pool[i]);
        if (depth < 2 && /\{[A-Za-z0-9_]+\}/.test(t)) {
          const inner = expand(t, m, c, s, used, depth + 1, repMoment, voice, noAge, texts);
          if (inner.missing) missing = true;
          t = inner.text;
        } else if (depth >= 2) t = t.replace(/\{[A-Za-z0-9_]+\}/g, '');
        if (texts) { const n = normFrag(t); if (n) texts.push(n); }
        return t;
      });
      return { text: out, missing };
    }
    /* Grok (Builder), 2026-12-29 (variety batch 3): fragment memory per pool is min(20, floor(pool size / 3)). */
    function memLen(m, pn) {
      const pool = poolOf(m, pn);
      const size = Array.isArray(pool) ? pool.length : 0;
      return Math.min(20, Math.floor(size / 3));
    }
    const ENGINE_RE = /\{(hero|foe|weapon|el|place|god|npc|item|price|town|dest)\}/;
    function framingShape(sh, m, depth) {
      if (ENGINE_RE.test(sh)) return false;
      if ((depth || 0) > 2) return true;
      for (const mm of sh.matchAll(/\{([A-Za-z0-9_]+)\}/g)) {
        const pool = poolOf(m, mm[1]);
        if (!Array.isArray(pool)) return false;
        for (const f of pool) if (!framingShape(fragText(f), m, (depth || 0) + 1)) return false;
      }
      return true;
    }
    /* Grok (Builder), 2026-12-29 (variety batch 4): fragments remembered across moments by their full text. */
    const normFrag = t => String(t || '').toLowerCase().replace(/[^a-z0-9']+/g, ' ').trim();
    function targetName(n) {
      const t = String(n || '').trim();
      if (!t || /^(you|your|it|they|them)$/i.test(t)) return '';
      if (/^(the|a|an) /i.test(t)) return t.replace(/^\S+/, w => w.toLowerCase());
      if (/^[a-z]/.test(t)) return 'the ' + t;
      return t;
    }
    const WEATHER_WORD = /\b(rain|raining|rainy|storm|thunder|snow|snowing|fog|mist|drizzle|sun|sunny|clear sky|downpour)/i;
    function weatherFits(text, w) {
      const t = text.toLowerCase(), wet = /rain|storm|drizzle|downpour/.test(w), dry = /clear|sun/.test(w);
      if (wet && /has not come|no rain|clear sky|sunny|dry/.test(t)) return false;
      if (dry && /\b(rain|raining|downpour|drizzle|storm)\b/.test(t)) return false;
      return true;
    }
    function tidy(t) {
      t = t.replace(/\s+/g, ' ').replace(/\s+([.,!?;:])/g, '$1').replace(/,\s*\./g, '.').replace(/\.\s*\./g, '.').trim();
      return t.replace(/(^|[.!?]["'”’]?\s+)([a-z])/g, (m, a, b) => a + b.toUpperCase());
    }
    function doubled(text) {
      const seen = new Set();
      for (const w of text.toLowerCase().match(/[a-z']+/g) || []) {
        const x = w.replace(/'s$/, '');
        if (x.length < 4 || STOP.has(x)) continue;
        if (seen.has(x)) return true;
        seen.add(x);
      }
      return false;
    }
    /* Grok (Builder), 2026-12-30 (batch 8): a generated quote always follows its speaker, and quotes from one speaker are joined. */
    function b8QuoteOrder(text) {
      let t = String(text || '').trim();
      if (/^["“]/.test(t)) {
        const m = t.match(/^["“]([^"”]+)["”]\s*,?\s*([^"“.!?]+?)(?:[.!?](?=\s|$)|\s*$)/);
        if (m && m[2].trim()) {
          const rest = t.slice(m[0].length).trim();
          t = m[2].trim().replace(/,$/, '') + '. "' + m[1] + '"' + (rest ? ' ' + rest : '');
        }
      }
      // "The guard nods. "Hm?" "Go on."" -> one quote
      t = t.replace(/(["“][^"”]+)["”]\s+["“]([^"”]+["”])/, '$1 $2');
      return t;
    }
    function line(moment, extra) {
      /* Grok (Builder), 2026-12-30 (batch 8): keep townsfolk chatter out of fights and shops, and keep direct replies whole. */
      if (ctx.b8Fight && /^(talk|rep|rumor|shop)/.test(moment)) return '';
      if (ctx.b8Shop && /^(talk|rep|rumor)/.test(moment)) return '';
      if (ctx.b8Talk || ctx.b8TownRest) return '';
      if (ctx.b8CleanShop && moment !== 'shopNoMoney') return '';
      let out = b8Line(moment, extra);
      if (out && (ctx.b8Fight || /^(hit|miss|nat20|nat1|foehit|foemiss|spell|open|boss|death|down|flee|save)$/.test(moment))) out = b9DoubleAs(out);
      return out && /["“]/.test(out) ? b8QuoteOrder(out) : out;
    }
    function b8Line(moment, extra) {
      const all = moments();
      const m = all[moment];
      if (!m || !Array.isArray(m.shapes) || !m.shapes.length) return '';
      const s = game();
      const c = Object.assign({}, ctx.slots || {}, extra || {});
      if (!c.voice) c.voice = s.voice;
      const repMoment = moment === 'repGreet' || moment === 'repReact';
      if (repMoment && (c.rep == null || c.rep === '')) return '';
      const recentFrags = s.frag2 || (s.frag2 = {});
      let best = null, bestScore = Infinity, tries = 0, rejected = 0;
      const cross = new Set((s.fragText4 || []).flat());
      const replyNorm = normFrag(ctx.replyText || '');
      const spellish = c.weapon === 'spell' || moment === 'spell';
      const MELEE_WORD = /\b(lunge|lunges|swing|swings|slash|slashes|blade|sword|axe|chop|chops|thrust|jab|jabs)\b/i;
      const target = targetName((extra && extra.target) || ((moment === 'foehit' || moment === 'foemiss') ? c.hero : c.foe));
      let shapes = m.shapes;
      const packShapes = m.packShapes || [];
      if (moment === 'rumor' && c.bookRumor) {
        // after a book rumor only slot-free framing shapes, never a second rumor
        shapes = shapes.filter(sh => framingShape(sh, m));
        if (!shapes.length) return '';
      }
      if (/^shop(Buy|Sell|Greet|NoMoney)$/.test(moment) && !c.npc) shapes = shapes.filter(sh => !/"/.test(sh));
      if (moment === 'repReact' && (s.repShape5 || 0) > 0) { const alt = shapes.filter(sh => !/^In \{town\}/.test(sh)); if (alt.length) shapes = alt; }
      const builtIn = shapes.filter(sh => !packShapes.includes(sh));
      const packHere = shapes.filter(sh => packShapes.includes(sh));
      const elKnown = !!(extra && extra.elKnown);
      for (let k = 0; k < 24; k++) {
        tries++;
        let shape, fromPack = false;
        if (packHere.length && (!builtIn.length || next(s) < 0.8)) { shape = packHere[Math.floor(next(s) * packHere.length)]; fromPack = true; }
        else { const pool = builtIn.length ? builtIn : shapes; shape = pool[Math.floor(next(s) * pool.length)]; fromPack = packShapes.includes(shape); }
        const used = [], texts = [];
        const b = expand(shape, m, c, s, used, 0, repMoment, s.voice, !fromPack && (elKnown || packShapes.length > 0) && /\{age\}/.test(shape), texts);
        if (b.missing) { rejected++; continue; }
        const built = !fromPack && target ? b.text.replace(/\bthe target\b/gi, () => target) : b.text;
        const text = tidy(built);
        if (!text) { rejected++; continue; }
        // Grok (Builder), 2026-12-31 (batch 14): joined fragments can repeat a word ("carries on on sore feet").
        if (/\b(on|in|at|to|the|of|with|through|into|from|over|for)\s+\1\b/i.test(text)) { rejected++; continue; }
        if (spellish && MELEE_WORD.test(text)) { rejected++; continue; }
        if (moment === 'spell' && /\b(flat against|in a line to|through the cover of|The working|Felt\.|Spent and felt\.|Raw and real\.|The air smells of it after\.)/i.test(text)) { rejected++; continue; }
        if (moment === 'spell' && c.saved17) { rejected++; continue; }
        if (ctx.killReply && /\b(stays standing|backs off|still standing|stands firm|keeps fighting|on its feet)\b/i.test(text)) { rejected++; continue; }
        if (/^(miss|foemiss|nat1)$/.test(moment) && /\b(hammers|slams|crashes|smashes)\b/i.test(text)) { rejected++; continue; }
        // Grok (Builder), 2027-01-02 (batch 18): reject broken line-pack combinations without changing the packs.
        if (/\b(?:locks in feet wide|no room left to talk|Weight carries through|It cracks in with a crack|Magic, plainly|Distance shrinks|Arcane, and loud|(?:The low line|The high line|The reach|The snap attack) (?:slides away|goes wide|falls short))\b/i.test(text)
          || /\bsnakes curving\b|\{[A-Za-z0-9_]+\}|\bundefined\b|\bnull\b/.test(text)) { rejected++; continue; }
        if (/^(hit|nat20|foehit|spell)$/.test(moment) && /\b(?:The dice say no|No harm done|Nothing lands|Wasted motion|All of that, for nothing|The chance slips away|does not flinch|just leans away)\b/i.test(text)) { rejected++; continue; }
        if (c.technique18 && text.includes(c.technique18)) { rejected++; continue; }
        if (spellish && /^(miss|foemiss)$/.test(moment) && /\b(?:The blow|The swing|The lunge|The thrust|The cut|The chop|The jab|swings|lunges|chops down|jabs)\b/.test(text)) { rejected++; continue; }
        if (moment === 'spell' && c.animalSpell18) { rejected++; continue; }
        if (c.beast18 && /^(foehit|foemiss)$/.test(moment) && (/\b(?:chops? at|thrusts? at|blade|sword)\b/i.test(text) || (!c.claws18 && /\bclaws? at\b/i.test(text)))) { rejected++; continue; }
        if (WEATHER_WORD.test(text)) { rejected++; continue; }
        if (!/^shop/.test(moment) && /\b(shopkeeper|merchant|keeper)\b|\bSold\b|"/.test(text) && /\bshopkeeper\b|\bSold\b/.test(text)) { rejected++; continue; }
        let score = 0;
        if (replyNorm) for (const sent of text.split(/(?<=[.!?])\s+/)) {
          const n = normFrag(sent);
          if (n.split(' ').length >= 2 && (' ' + replyNorm + ' ').includes(' ' + n + ' ')) { score += 6; break; }
        }
        if (doubled(text)) score += 4;
        if ((s.recent || []).includes(text)) score += 8;
        for (const u of used) {
          const pn = u.split(':')[0];
          const key = moment + '|' + pn;
          const mem = memLen(m, pn);
          if (mem > 0 && (recentFrags[key] || []).slice(-mem).includes(u)) score += 1;
        }
        const inLine = new Set();
        for (const t of texts) {
          if (cross.has(t) || inLine.has(t)) score += 1;
          inLine.add(t);
        }
        if (score === 0) { best = { text, used, texts }; bestScore = 0; break; }
        rejected++;
        if (score < bestScore) { bestScore = score; best = { text, used, texts }; }
      }
      if (stats) stats({ moment, tries, rejected, ok: bestScore === 0 });
      if (!best) return '';
      s.recent = s.recent || [];
      s.recent.push(best.text); if (s.recent.length > 80) s.recent.shift();
      for (const u of best.used) {
        const key = moment + '|' + u.split(':')[0];
        const fr = recentFrags[key] = recentFrags[key] || [];
        fr.push(u); while (fr.length > 20) fr.shift();
      }
      if (moment === 'repReact') s.repShape5 = /\bis recognized\b/i.test(best.text) ? 3 : Math.max(0, (s.repShape5 || 0) - 1);
      s.fragText4 = s.fragText4 || [];
      s.fragText4.push((best.texts || []).concat(best.text.split(/(?<=[.!?])\s+/).map(normFrag).filter(x => x.split(' ').length >= 3)));
      while (s.fragText4.length > 30) s.fragText4.shift();
      if (log) log({ moment, text: best.text });
      return best.text;
    }
    /* Find combat sentences and follow each with a built line. Mechanical text is never changed. */

    const SPELL_EL = [
      [/\b(sacred flame|radiant|guiding bolt|moonbeam|sunbeam|holy)\b/i, 'radiant'],
      [/\b(fire bolt|fireball|burning hands|scorching ray|produce flame|flame|fire|hellish rebuke|immolation)\b/i, 'fire'],
      [/\b(ray of frost|frost|ice|cold|sleet|freez\w*)\b/i, 'cold'],
      [/\b(lightning|shocking grasp|shock|storm)\b/i, 'lightning'],
      [/\b(acid|corros\w*|vitriol)\b/i, 'acid'],
      [/\b(poison|venom|toxic)\b/i, 'poison'],
      [/\b(necrotic|chill touch|toll the dead|blight|vampiric|inflict wounds)\b/i, 'necrotic'],
      [/\b(radiant|sacred flame|guiding bolt|moonbeam|sunbeam|holy)\b/i, 'radiant'],
      [/\b(psychic|vicious mockery|dissonant|mind)\b/i, 'psychic'],
      [/\b(thunder|sonic)\b/i, 'thunder'],
      [/\b(force|eldritch blast|magic missile)\b/i, 'force']
    ];
    const spellEl = name => { for (const [re, el] of SPELL_EL) if (re.test(name)) return el; return null; };
    const cleanName = n => String(n || '').replace(/^(?:the|a|an) /i, '').replace(/[.,!?;:]+$/, '').trim();
    const NOT_FOE = /^(You|Your|Yours|The|A|An|Natural|Roll|Every|Company|It|Its|They|He|She|His|Her|Their|This|That|There|Then|But|And|With|From|Into|On|At|In|Of|To|For|As|By|So|If|When|While|No|Not|Now|One|Two|Three|Both|All|Each|Some)$/;
    function withArt(x) {
      /* Grok (Builder), 2026-12-30 (batch 7): "a bolts (20)" -> "some bolts". Drop the pack-size suffix; plurals take "some". */
      const t = String(x || '').trim().replace(/[.!,]+$/, '').replace(/\s*\(\d+\)\s*$/, '');
      if (!t) return '';
      if (/^(?:a|an|the|some|\d+)\b/i.test(t)) return t.replace(/^\w/, w => w.toLowerCase());
      const last = t.split(/\s+/).pop() || '';
      if (/^[a-z-]*[^su]s$/i.test(last) && !/(ness|ics)$/i.test(last)) return 'some ' + t;
      return (/^[aeiou]/i.test(t) ? 'an ' : 'a ') + t;
    }
    function slotsFrom(s, heroes) {
      s = String(s || '').replace(/^(?:Bonus move|Reaction):\s*/i, ''); // Grok (Builder), 2027-01-02 (batch 17): "Bonus" was read as the foe's name
      const c = {};
      const hs = heroes.filter(h => s.includes(h)).sort((a, b) => s.indexOf(a) - s.indexOf(b));
      if (hs[0]) c.hero = hs[0];
      const names = [...s.matchAll(/\b([A-Z][\w'-]+(?: [A-Z][\w'-]+)*)\b/g)].map(m => m[1]).filter(n => !heroes.includes(n) && !NOT_FOE.test(n));
      if (names.length) c.foe = names.find(n => n !== c.hero) || names[0];
      // "You fight Ash Wolf at the old ford."
      const fm = s.match(/\bfights? (?:the )?(.+?)(?: at | near | in | on |\.|,|$)/);
      if (fm) { const f = cleanName(fm[1].split(/,? and |, /)[0]); if (f && !/^(You|Your)$/i.test(f)) c.foe = f; }
      // "Mira casts Frost Bolt at Rust Hound." the foe is the name after "at", never the spell
      const cm = s.match(/\bcasts? (.+?) (?:at|toward|towards|against) (?:the )?(.+?)(?:[.!,;]|$| for | and )/);
      if (cm) {
        const f = cleanName(cm[2]);
        if (f) c.foe = f;
        const se = spellEl(cm[1]);
        if (se) { c.el = se; c.elKnown = true; }
        c.weapon = 'spell';
      } else if (/\bcasts?\b/i.test(s)) {
        const sp = (s.match(/\bcasts? (.+?)(?:[.!,]|$)/) || [])[1];
        const tk = s.match(/\b([A-Z][\w'-]*(?: [A-Z\d][\w'-]*)*) takes \d+/);
        if (tk && !heroes.includes(tk[1])) c.foe = tk[1]; else if (c.foe && sp && cleanName(c.foe).includes(cleanName(sp))) delete c.foe;
        const se = sp && spellEl(sp);
        if (se) { c.el = se; c.elKnown = true; }
        if (c.foe && sp && c.foe === cleanName(sp)) delete c.foe;
        c.weapon = 'spell';
      }
      const poss = s.match(/\b([A-Z][\w'-]*(?: [A-Z][\w'-]*)*)'s ([A-Z][A-Za-z]+(?: [A-Z][A-Za-z]+)*) (misses|hits|lands a critical hit on)\s+(.+?)(?=\s*\(|\s+for\s|[.!?]|$)/);
      if (poss) { c.foe = poss[4].trim(); c.weapon = 'spell'; const pe = spellEl(poss[2]); if (pe) { c.el = pe; c.elKnown = true; } }
      if (c.foe && /'s /.test(c.foe)) delete c.foe;
      if (c.foe && /\b(thunderwave|sacred flame|fire bolt|produce flame|eldritch blast|catapult|burning hands|magic missile|vicious mockery|ray of frost|shocking grasp|chill touch|guiding bolt|cure wounds|healing word)\b/i.test(c.foe)) {
        const real = s.match(/\b(?:at|on|hits|misses)\s+(?:the\s+)?([A-Z][\w'-]*(?: [A-Z\d][\w'-]*)*)/);
        if (real && !/\b(thunderwave|flame|bolt|blast|catapult)\b/i.test(real[1])) c.foe = real[1];
        else delete c.foe;
      }
      const el = (s.match(/\b(fire|cold|lightning|acid|poison|necrotic|radiant|force|psychic|thunder)\b/i) || [])[1];
      if (el && !c.elKnown) { c.el = el.toLowerCase(); c.elKnown = true; }
      if (ctx.slots) { const own = Object.assign({}, c); Object.assign(c, ctx.slots, own); }
      // shop slots
      const money = '(\\d+(?:\\.\\d+)?\\s*(?:gp|sp|cp|gold|silver|copper)\\b)';
      let bm = s.match(new RegExp('\\b(?:you buy|buys|bought)\\s+(.+?)\\s+for\\s+' + money, 'i'));
      let km = s.match(new RegExp('^(.+?) sets (.+?) on the counter and waits for ' + money, 'i'));
      if (!bm && km) { c.npc = cleanName(km[1]) || c.npc; bm = [km[0], km[2], km[3]]; }
      if (bm) { c.item = withArt(bm[1]); c.price = bm[2].replace(/\s+/g, ' '); }
      let sm = s.match(new RegExp('\\b(?:you sell|sells|sold)\\s+(.+?)\\s+for\\s+' + money, 'i'));
      km = s.match(new RegExp('^(.+?) looks (?:the |a |an )?(.+?) over and counts out ' + money, 'i'));
      if (!sm && km) { c.npc = cleanName(km[1]) || c.npc; sm = [km[0], km[2], km[3]]; }
      if (sm) { c.item = withArt(sm[1]); c.price = sm[2].replace(/\s+/g, ' '); }
      const wm = s.match(/^([^.;:]{1,40}?) at .+? (?:shows you the wares|sells)\b/); // Claude Duet, 2026-12-29: a quest board line with "who sells" in it was taken for a shopkeeper's name
      if (wm) { c.npc = cleanName(wm[1]) || c.npc; try { game().keeper = c.npc; } catch (e) {} }
      else if (/\b(?:you buy|buys|bought|you sell|sells|sold)\b/i.test(s) || /on the counter and waits for|over and counts out/.test(s)) { try { const k = game().keeper; if (k) c.npc = k; } catch (e) {} }
      return c;
    }
    function hasMoment(k) { const m = moments()[k]; return !!(m && Array.isArray(m.shapes) && m.shapes.length); }
    function extraMoment(s, heroes) {
      const heroStarts = heroes.some(h => s.startsWith(h));
      if (/\bregains \d+/i.test(s)) return 'heal';
      if (/\b(falls back|fall back|flees|flee|breaks off|retreats?)\b/i.test(s)) return 'flee';
      if (/\bcasts\b/i.test(s) && !/regains/i.test(s)) return 'spell';
      if (/\bstrikes\b/i.test(s) && /\bfor \d+/.test(s) && !heroStarts) return 'foehit';
      if (/\bmisses\b/i.test(s) && !heroStarts && heroes.some(h => s.includes(h))) return 'foemiss';
      if (/\b(curse|cursed)\b/i.test(s)) return 'curse';
      if (/\b(bless|blessing|blessed)\b/i.test(s)) return 'blessing';
      if (/\b(judgment|judgement)\b/i.test(s)) return 'judgment';
      if (/\b(the god|divine|ruling)\b/i.test(s) && /\b(answers|rules|decrees|grants|ruling)\b/i.test(s)) return 'ruling';
      if (/\bnot enough (gold|coin|money)|can't afford|cannot afford|too poor\b/i.test(s)) return 'shopNoMoney';
      if (/\b(buys|you buy|bought)\b/i.test(s) || /\bsets .+ on the counter and waits for\b/i.test(s)) return 'shopBuy';
      if (/\b(you sell)\b/i.test(s) || /\blooks .+ over and counts out\b/i.test(s)) return 'shopSell';
      if (/\b(shop|merchant|stall|keeper)\b/i.test(s) && /\b(welcome|greets?|browse)\b/i.test(s)) return 'shopGreet';
      if (/\b(rumou?r|word is|talk in town)\b/i.test(s)) return 'rumor';
      if (/\b(sets out|set out|leaves town|head out)\b/i.test(s)) return 'depart';
      if (/\b(arrives?|reached|you are back inside)\b/i.test(s)) return 'arrive';
      if (/\b(on the road|travels?|journey|makes? for)\b/i.test(s)) return 'travel';
      if (/\b(quest board|job posted|new job|contract offered)\b/i.test(s)) return 'questOffer';
      if (/\b(quest complete|job is done|contract is done|settles their job)\b/i.test(s)) return 'questDone';
      if (/\b(short rest|bind wounds|quiet hour|catch your breath)\b/i.test(s)) return 'restShort';
      if (/\b(night's rest|long rest|wakes rested|rest in)\b/i.test(s)) return 'restLong';
      if (/\bcamp\b/i.test(s)) return 'camp';
      return null;
    }
    /* Grok (Builder), 2026-12-29 (variety batch 3): talk and reputation moments, only when a pack supplies them. */
    function talkAfter(s, moment, sl, heroes, g, out, bud) {
      if (bud.n <= 0) return;
      const act = String(ctx.action || '');
      const push = (m) => {
        if (bud.n <= 0 || !hasMoment(m)) return false;
        const l = line(m, sl);
        if (!l) return false;
        out.push(l); bud.n--; ctx.talkBeat = true; return true;
      };
      const shopEnter = moment === 'shopGreet' || /\b(shows you the wares|spreads wares)\b/i.test(s);
      const talkAct = /\b(talk|speak|ask|greet|chat|tell)\b/i.test(act) && !/\b(rumou?rs?|news|gossip|ask around)\b/i.test(act);
      const named = act.match(/\b(?:talk to|speak (?:to|with)|ask|tell|greet)\s+(?:the\s+)?([A-Za-z][\w'-]*(?:\s+[A-Z][\w'-]*)?)/);
      if (named && !/^(about|for|if|what|where|who|them|him|her)$/i.test(named[1])) {
        /* Claude Duet, 2026-12-29 (Grok out): "greet the shrine keeper" named the speaker "Shrine". A lowercase role keeps its words. */
        const roleW = /^[a-z]/.test(named[1]) && act.match(/\b(?:talk to|speak (?:to|with)|ask|tell|greet)\s+the\s+([a-z][\w'-]*(?:\s+(?:keeper|master|mistress|elder|kid|woman|man|guard|smith|priest|hunter|merchant|trader|girl|boy|child|captain|chief|steward|clerk|guide|scout|cook))?)\b/);
        sl = Object.assign({}, sl, { npc: roleW ? 'The ' + roleW[1] : named[1].replace(/\b\w/g, ch => ch.toUpperCase()) });
      }
      if (ctx.talkBeat) return;
      if (globalThis.GOC_TDM_FIGHT || globalThis.GOC_TDM_KNOWN) return; // Claude Duet, 2026-12-29: talk lines are for townsfolk, not a foe in a fight (a rat said "Strangers, eh?")
      const leave = /\b(leave|goodbye|farewell|bye|walk away)\b/i.test(act) || moment === 'depart';
      const rs = String(s || '').replace(/[’‘]/g, "'");
      /* Grok (Builder), 2026-12-29 (batch 6): only a refusal in the DM's reply counts. "Mossgate will not forget this" is not one. */
      const refused = /\b(?:refuses?|refused|declines?|declined)\b(?!\s+(?:into|toward|towards|down|slowly|gradually)\b)/i.test(rs)
        || /\b(?:says?|said|answers?|answered|replies|replied)\s*[,:]?\s*["“']?no\b/i.test(rs)
        || /\b(?:shakes?|shook)\s+(?:his|her|their|the)\s+head\b/i.test(rs)
        || /\b(?:won't|will not|wouldn't|would not)\s+(?:talk|speak|tell|answer|listen|help|assist|join|agree|accept|allow|deal|trade|sell|share|say|cooperate|budge|let\s+(?:you|us|him|her|them)|do\s+(?:it|that)|open)\b/i.test(rs)
        || /(?:^|["“]\s*)(?:no|nope|absolutely not|not a chance|forget it|go away|get out)(?:[.!,]|["”]|$)/i.test(rs)
        || /\b(?:none of your business|(?:don't|do not|doesn't|does not) talk to strangers|can't help you|turns? (?:you|them) away)\b/i.test(rs);
      const place = String(sl.place || sl.town || '');
      const townish = moment && /^(shop|rumor|arrive|rest|quest|depart)/.test(moment) || /\b(town|market|shop|street|square|tavern|gate)\b/i.test(s + ' ' + place);
      if (leave && g.talk) { push('talkFarewell'); g.talk = ''; return; }
      if (refused && (talkAct || shopEnter || (g.talk && /\b(offer|help|agree|accept|persuade|answer|reply|say)\b/i.test(act)))) { push('talkRefuse'); return; }
      const ra = act.replace(/[’‘]/g, "'");
      const agree = !/\b(?:won't|will not|don't|do not|can't|cannot|never|refuse|not)\b/i.test(ra) && (
        /(?:\b(?:will|can|could|want to|would like to|here to|come to|happy to|ready to|glad to)|'ll)\s+(?:\w+\s+)?(?:help|assist|aid|lend)\b/i.test(ra)
        || /\boffer(?:s|ed|ing)?\b.*\b(?:help|aid|assistance|hand)\b/i.test(ra)
        || /\boffer(?:s|ed|ing)?\s+(?:the\s+)?[\w'-]+(?:\s+[\w'-]+)?\s+(?:to\s+)?(?:help|assist)/i.test(ra)
        || /\b(?:help|assist|aid)\s+you\b/i.test(ra)
        || /\b(?:i|we)\s+(?:agree|accept)\b|\bcount (?:me|us) in\b|\btell\b.*\b(?:yes|agreed)\b/i.test(ra));
      if (agree && !shopEnter && !leave && (talkAct || g.talk || /\boffer/i.test(ra))) {
        let who = sl.npc;
        if (!named) {
          const m2 = act.match(/\b(?:help|assist|aid)\s+(?:the\s+)?([A-Za-z][\w'-]*(?:\s+[A-Z][\w'-]*)?)/);
          if (m2 && !/^(you|him|her|them|us|me|out|with|here)$/i.test(m2[1])) who = m2[1].replace(/\b\w/g, ch => ch.toUpperCase());
        }
        who = who || 'The listener';
        const warm = [
          ' nods with a grateful smile. "Thank you. You have no idea how much that means to me."',
          ' smiles with relief. "You would do that for us? Thank you, truly."',
          ' smiles warmly. "That is very kind of you. I am glad you are on our side."',
          ' lets out a relieved breath. "I was hoping someone would say yes. Thank you, friend."',
          ' clasps your hand. "Your help is a blessing. I will remember this kindness."'
        ];
        const l = who + warm[Math.floor(next(game()) * warm.length)];
        if (!ctx.b8Fight && !ctx.b8Shop && !ctx.b8Talk && !ctx.b8TownRest) out.push(l);
        bud.n--; ctx.talkBeat = true; g.talk = who;
        if (log) log({ moment: 'talkReply', text: l });
        return;
      }
      if (talkAct || shopEnter) {
        if (g.talk && !shopEnter) push('talkReply');
        else { push('talkGreet'); g.talk = sl.npc || 'npc'; }
      } else if (g.talk && moment && /^talk/.test(moment) === false && /\b(says|answers|replies|tells)\b/i.test(s)) {
        push('talkReply');
      }
      // reputation: first line in a town or shop, then while walking through town. Skipped until rep context exists.
      if (sl.rep == null && ctx.slots && ctx.slots.rep) sl = Object.assign({}, sl, { rep: ctx.slots.rep }); // Claude Duet, 2026-12-29 (Grok out)
      /* Claude Duet, 2026-12-29 (tester 3): "Dex Ferro beams. Folk crowd the door" played at a boss out in the wastes. Town
         reputation lines need a town scene with no fight in it. */
      const wild = /\b(roll to hit|close in|closes in|boss|lair|attacks?|strikes?|tunnels?|wastes?|ruins?|dungeon|floor \d|the road|on the road|camp)\b/i.test(s);
      /* Claude Duet, 2027-01-01 (tester 3, entry 96): "We camp for the night" out on the road brought Dex Ferro of Glasspan to ask for a
         blessing. A rest line counted as a town turn. Townsfolk greet the party only when the scene is the town itself. */
      const cs = ctx.slots || {}, tnm = String(cs.town || '').toLowerCase(), pnm = String(cs.place || '').toLowerCase();
      const inTownNow = !tnm || !pnm || pnm === tnm || pnm.startsWith(tnm) || tnm.startsWith(pnm) || moment === 'arrive';
      if (sl.rep != null && sl.rep !== '' && townish && !wild && inTownNow) {
        const key = place || 'town';
        if (g.repAt !== key) { if (push('repGreet')) g.repAt = key; }
        else if (/\b(walk|wander|through|street|square|stroll)\b/i.test(act + ' ' + s)) push('repReact');
      }
    }
    function decorate(text, o) {
      if (!text || typeof text !== 'string') return text;
      // Grok (Builder), 2026-12-31 (batch 10): the local map reply mentions the road, which drew travel lines, greetings and songs.
      if (/^The local map shows:/.test(text)) return text;
      const heroes = (((o && o.chars) || []).map(c => c && c.name).filter(Boolean)).concat(ctx.heroes || []);
      text = text.replace(/\. Natural (20|1)\./g, ', a natural $1.');
      ctx.replyText = text;
      ctx.killReply = /\b(is down|drops|dies|is dead|falls|slain|killed|is killed)\b/i.test(text);
      ctx.weather = ctx.weather || '';
      const replyFailed = /\bhas no\b|\bcan't afford\b|\bcannot afford\b|\bnot enough\b|\bnothing to sell\b|\bpurse is short\b|\bdon't have\b|\bdo not have\b/i.test(text);
      let opened = false; ctx.talkBeat = false;
      const parts = text.split(/(?<=[.!?])\s+/);
      /* Claude Duet, 2026-12-29 (Jonathan: "Fix them"; agreed in NOTES): a part that is only a dice detail, like "(8 vs AC 12)", stays with the sentence before it, so the built line comes after the numbers. */
      for (let i = parts.length - 1; i > 0; i--) if (/^\([^()]*\)[.!?]?$/.test(parts[i])) { parts[i - 1] += ' ' + parts[i]; parts.splice(i, 1); }
      /* Grok (Builder), 2027-01-02 (batch 17): "(Bai Ling: 0 successes, 1 failure.)" ends inside the brackets, so it ran into the
         next hero's attack. The flavor then named Bai Ling and turned the next hero's miss into a foe's miss. */
      for (let i = parts.length - 1; i >= 0; i--) {
        const dm17 = parts[i].match(/^(\([^()]*\b\d+ successe?s?, \d+ failures?\.?\))\s+(.+)$/s);
        if (dm17) {
          if (i > 0) { parts[i - 1] += ' ' + dm17[1]; parts[i] = dm17[2]; }
          else parts.splice(i, 1, dm17[1], dm17[2]);
        } else if (i > 0 && /^\([^()]*\b\d+ successe?s?, \d+ failures?\.?\)$/.test(parts[i])) {
          parts[i - 1] += ' ' + parts[i]; parts.splice(i, 1);
        }
      }
      const out = [];
      const bud = { n: 6 }; // at most six built lines per reply, so replies stay short and under the word caps
      let budget = 6;
      const add = (s, moment, extra) => {
        out.push(s);
        // Grok (Builder), 2026-12-30: departure flavor after "sets out" described leaving a place the party had already left.
        if (moment === 'depart') return;
        if (/You keep to the shadows of .+ for a while\. Nobody here is hunting you/.test(text) && /^(travel|depart|arrive)$/.test(moment)) return;

        if (budget > 0) { const l = line(moment, extra); if (l) { out.push(l); budget--; } }
      };
      const bossy = /\b(boss|tyrant|dragon|wyrm|lich|matriarch|patriarch|warlord|overlord|colossus|behemoth|leviathan|sovereign|king|queen|lord)\b/i;
      for (let i = 0; i < parts.length; i++) {
        const s = parts[i];
        let moment = null;
        if (/\bnatural 20 on a death save\b/i.test(s)) moment = 'save';
        else if (/\bdeath saves?\b/i.test(s) && !/never rolled/i.test(s)) moment = 'save';
        else if (/\bhas died\.|\bdies\.|\bis dead\./i.test(s) && heroes.some(h => s.startsWith(h))) moment = 'death';
        else if (/\blands a critical hit on\b|\bcritical hit\b|\ba natural 20\b/i.test(s)) moment = 'nat20';
        else if (/\bnatural 1\b/i.test(s)) moment = 'nat1';
        else if (/\bnatural 20\b/i.test(s)) moment = 'nat20';
        else if (/\bmisses\b/i.test(s) && /\(|misses .+\.$/.test(s)) moment = (!heroes.some(h => s.startsWith(h)) && heroes.some(h => s.includes(h))) ? 'foemiss' : 'miss';
        else if (/\bstrikes\b/i.test(s) && /\bfor \d+/.test(s) && !heroes.some(h => s.startsWith(h))) moment = 'foehit';
        else if (/\bhits\b|\bstrikes\b/i.test(s) && /\bfor \d+|\(\d+ vs AC/i.test(s)) moment = 'hit';
        else if (/\b(close in|closes in)\.$/.test(s) || /The first round is yours\.$/.test(s)) moment = 'open';
        else if (/\b(steps? out to meet you|comes? into view|emerges? from cover ahead|squares? up to the party|sizes? up the party|circles, looking for an opening|bares? (?:its|their) teeth and waits for the first move|spread out in front of you|fan out, ready to strike|bare their teeth and wait for the first move)\.$/.test(s)) moment = 'open'; // Grok (Builder), 2026-12-30 (batch 7): varied opening lines still get the opening beat
        else if (/ fight .+ at [^.]+\.$/.test(s) && s.length < 140) moment = 'open';
        else if (/\b(floor boss is down|boss (falls|is down|drops))\b/i.test(s) || (/\bdrops\.$|\bare (both|all) down\.$/.test(s) && bossy.test(s))) moment = 'boss';
        if (!moment) moment = extraMoment(s, heroes);
        /* Claude Duet, 2026-12-30 (tester 3): a foe's natural 20 on Krait was told as Krait's triumph ("Krait answers every question at
           once, and Wire Wraith is knocked flat"). The crit and fumble packs are written for heroes, so a foe's roll uses the foe lines. */
        if ((moment === 'nat20' || moment === 'nat1') && !heroes.some(h => s.startsWith(h)) && heroes.some(h => s.includes(h))) moment = moment === 'nat20' ? 'foehit' : 'foemiss';
        if (moment === 'rumor' && / passes on a rumor: /.test(text)) moment = null;
        if (moment === 'rumor' && /["”]/.test(text) && /\b(none of your business|refuses?|won't|will not|says no)\b/i.test(text)) moment = null;
        if (replyFailed && /^(shopBuy|shopSell|shopGreet)$/.test(moment || '')) moment = /can't afford|cannot afford|not enough|purse is short/i.test(text) ? 'shopNoMoney' : null;
        /* Grok (Builder), 2027-01-01 (batch 16): a foe that "hits" a hero got the hero's hit flavor, reversing who struck whom. */
        if (moment === 'hit' && !heroes.some(h => s.startsWith(h))) {
          const hm16 = s.match(/\b(?:hits|strikes)\s+(.+)/i);
          if (hm16 && heroes.some(h => hm16[1].startsWith(h))) moment = hasMoment('foehit') ? 'foehit' : null;
        }
        /* Grok (Builder), 2027-01-01 (batch 16): dropping an ordinary foe with a spell read as a boss victory while other foes still stood. */
        if (/^(hit|nat20|spell|foehit)$/.test(moment || '') && /\b(drops|dies|is down|falls|slain|killed)\b/i.test(s) && hasMoment('boss')) {
          const cs16 = Array.isArray(o && o.combatants) ? o.combatants : [];
          const bosses16 = cs16.filter(m => m && (m.boss || m.rankUp));
          const isBoss16 = bossy.test(s) || bosses16.some(m => m.name && (s.includes(m.name) || (m.base && s.includes(m.base)))) || /\bThe boss is down\.|\bThe boss drops\./.test(text);
          if (isBoss16) moment = 'boss';
          else if (moment === 'spell') moment = null;
        }
        // Grok (Builder), 2027-01-01 (batch 16): healing an ally who was still standing said "Bandages hold. Welcome back."
        if (moment === 'heal' && /\b(?:Healing Word|Cure Wounds|Lay on Hands)\b/i.test(s)) moment = null;
        /* Grok (Builder), 2027-01-02 (batch 17): the same holds when the spell and the regained hit points are separate sentences. */
        if (moment === 'heal' && i > 0 && /\b(?:Healing Word|Cure Wounds|Mass Cure Wounds|Mass Healing Word|Prayer of Healing|Healing Spirit|Heal)\b/i.test(parts[i - 1]) && /\b(?:casts?|uses?|prepares?|channels?)\b/i.test(parts[i - 1])) moment = null;
        /* Grok (Builder), 2027-01-02 (batch 17): a spell or technique that missed, or that the foe avoided, gets miss flavor, never hit flavor. */
        const miss17 = /\bmiss(?:es|ed)?\b|\bfails to (?:hit|land)\b/i.test(s);
        const none17 = /\b(?:makes?|succeeds? on)\s+(?:an?\s+)?(?:(?:Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)\s+)?(?:saving throw|save)\b.*\b(?:takes? no damage|avoids?|dodges?|unharmed)\b|\bslips it\b/i.test(s);
        if ((miss17 || none17) && /^(hit|spell|foehit|nat20)?$/.test(String(moment || '')) && !/\b(?:takes?|for)\s+[1-9]\d*\b/i.test(s)) {
          const prefix17 = s.replace(/^Bonus move:\s*/i, '');
          const heroStart17 = heroes.some(h => prefix17.startsWith(h));
          if (!heroStart17 && heroes.some(h => s.includes(h)) && miss17) moment = hasMoment('foemiss') ? 'foemiss' : 'miss';
          else moment = 'miss';
        } else if (!moment && i + 0 >= 0 && heroes.some(h => s.startsWith(h)) && /\blands a blow on .+ for \d+|\bcatches .+ with a solid strike for \d+|\bdrives an attack home against .+ for \d+/i.test(s)) moment = 'hit';
        /* Claude Duet, 2027-01-01 (tester 3, entry 95): "Every hero is down. Darkness closes in." read "closes in." as a fight opening
           and added "No more waiting. Roll for it." A turn where the party went down, or darkness and the like "close in", opens nothing. */
        if (moment === 'open' && (/\bEvery hero is down\b|\bwhole (?:band|company|party) is down\b/.test(text) || /^(?:The )?(?:darkness|dark|night|shadows?|silence|cold|the world|the edges?|everything)\b/i.test(s))) moment = null;
        if (moment === 'down' && /\bEvery hero is down\b|\bwhole (?:band|company|party) is down\b/.test(text)) moment = null; // Claude Duet, 2027-01-01 (tester 3 entry 98)
        if (moment === 'open' && opened) moment = null;
        if (moment === 'open') opened = true;
        if (moment === 'foehit' && !hasMoment('foehit')) moment = 'hit';
        if (moment === 'foemiss' && !hasMoment('foemiss')) moment = 'miss';
        if (moment) {
          const sl = slotsFrom(s, heroes);
          /* Grok (Builder), 2027-01-02 (batch 17): the hero who starts an attack is the one its flavor names. */
          if (/^(hit|miss|nat20|nat1|spell)$/.test(moment)) {
            const start17 = s.replace(/^Bonus move:\s*/i, '');
            const actor17 = heroes.filter(h => start17 === h || start17.startsWith(h + ' ') || start17.startsWith(h + "'")).sort((a, b) => b.length - a.length)[0];
            if (actor17) sl.hero = actor17;
          }
          // Grok (Builder), 2027-01-02 (batch 18): take the dodging foe from "Ye Jun uses Feint, but Iron-Backed Boar 1 slips it."
          const slip18 = s.match(/\buses? (.+?)(?: on .+?)?, but (.+?) slips it\b/i);
          if (slip18) {
            sl.foe = cleanName(slip18[2].replace(/\s+\d+$/, ''));
            sl.technique18 = slip18[1].trim();
          }
          if (moment === 'heal') {
            const recipient18 = heroes.slice().sort((a, b) => b.length - a.length).find(h => {
              const at = s.indexOf(h + ' regains ');
              return at >= 0;
            });
            if (recipient18) sl.hero = recipient18;
          }
          if (moment === 'spell' && /\b(?:Vicious Mockery|Dissonant Whispers)\b/i.test(s)) sl.animalSpell18 = true;
          if (/^(foehit|foemiss)$/.test(moment) && /\b(?:boar|rabbit|crow|wolf|wolves|rat|bear|hound|dog|fox|serpent|snake|spider|beast|swarm|deer|hawk|bat)s?\b/i.test(s)) {
            sl.beast18 = true;
            sl.claws18 = /\b(?:bear|wolf|wolves|cat|tiger|fox|spider)\b/i.test(s);
          }
          if (moment === 'spell' && /makes a (?:Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) save/.test(s) && !/fails a /.test(s)) {
            out.push(s); continue;
          }
          const g = game();
          // remember the foe named when the fight opens, for "The boss drops."
          const op = s.match(/\bfights? (?:the )?(.+?) at /);
          if (moment === 'open' && op) g.foe = cleanName(op[1].split(/,? and |, /)[0]);
          if (moment === 'boss' && (!sl.foe || /^(The|A|An)$/.test(sl.foe) || /\bboss\b/i.test(sl.foe))) {
            const named = (s.match(/\b([A-Z][\w'-]+(?: [A-Z][\w'-]+)*)\b/g) || []).map(cleanName).find(n => n && !NOT_FOE.test(n) && !heroes.includes(n) && !/boss/i.test(n));
            if (named) sl.foe = named; else if (g.foe) sl.foe = g.foe; else delete sl.foe;
          }
          if (moment === 'rumor') {
            sl.bookRumor = true;
            const here = [sl.town, sl.place, g.town].filter(Boolean).map(x => String(x).toLowerCase());
            const cand = (s.match(/\b(?:from|near|at|toward|towards|beyond|outside) (?:the )?([A-Z][\w'-]+(?: [A-Z][\w'-]+)*)/g) || []).map(x => cleanName(x.replace(/^\S+ (?:the )?/i, '')));
            const other = cand.find(n => n && !here.includes(n.toLowerCase()) && !heroes.includes(n));
            if (other) sl.dest = other; else if (sl.dest && here.includes(String(sl.dest).toLowerCase())) delete sl.dest;
            else if (!sl.dest || here.includes(String(sl.dest).toLowerCase())) delete sl.dest;
          }
          if (/^(depart|travel|arrive|questOffer|questProgress)$/.test(moment)) {
            const here = [sl.town, sl.place].filter(Boolean).map(x => String(x).toLowerCase());
            if (sl.dest && here.includes(String(sl.dest).toLowerCase())) delete sl.dest;
          }
          if (/^(hit|miss|nat20|nat1|foehit|foemiss)$/.test(moment)) {
            // the one struck or missed: the hero when a foe attacks, otherwise the foe
            const am = s.match(/^(.*?)\s+(?:lands a critical hit on|hits|strikes|misses)\s+(.+?)(?=\s+for\s|\s*\(|,|[.!?]+$|$)/);
            if (am) {
              let who = am[2].trim();
              const attacker = am[1].trim();
              const foeAttack = !heroes.some(h => attacker === h || attacker.startsWith(h + "'s ") || attacker.startsWith(h + ' ')) && heroes.some(h => who === h || who.startsWith(h));
              if (foeAttack) who = heroes.filter(h => who === h || who.startsWith(h)).sort((a, b) => b.length - a.length)[0];
              if (who) sl.target = who;
            } else if (moment === 'foehit' || moment === 'foemiss') sl.target = sl.hero || '';
            else if (moment === 'nat20' && sl.hero && !heroes.some(h => s.startsWith(h)) && /\b(?:strikes|hits)\b/i.test(s)) sl.target = sl.hero;
          }
          if (/^(hit|miss|nat20|nat1|spell)$/.test(moment) && (/'s [A-Z][a-z]+(?: [A-Z][a-z]+)* (?:misses|hits|lands)/.test(s) || /\b(?:sacred flame|fire bolt|eldritch blast|produce flame|vicious mockery|ray of frost|shocking grasp|chill touch|toll the dead|guiding bolt|poison spray|acid splash|frostbite|thunderwave|burning hands|magic missile)\b/i.test(s) || /\bcasts?\b/i.test(s))) {
            sl.weapon = 'spell';
            const se = spellEl(s);
            if (se) { sl.el = se; sl.elKnown = true; }
            const fm = s.match(/\b(?:misses|hits|lands a critical hit on)\s+(.+?)(?=\s*\(|\s+for\s|[.!?]|$)/i);
            if (fm) sl.foe = fm[1].trim();
          }
          if (moment) add(s, moment, sl); else out.push(s);
          bud.n = budget; talkAfter(s, moment, sl, heroes, g, out, bud); budget = bud.n;
        } else {
          out.push(s);
          bud.n = budget; talkAfter(s, null, slotsFrom(s, heroes), heroes, game(), out, bud); budget = bud.n;
        }
        // a hero knocked unconscious by the blow just described
        /* Claude Duet, 2027-01-01 (tester 3, entry 95): "Rix Tallow falls" came after Rix's own attack, before the blow that dropped
           Rix. A foe's blow is a 'foehit' moment, so only the hero's own attacks matched. The fall now follows a blow that lands on
           the hero, never one the hero strikes. */
        if ((moment === 'hit' || moment === 'foehit') && o && Array.isArray(o.changes)) {
          const down = o.changes.find(c => {
            if (!(c && c.addCondition === 'unconscious' && heroes.includes(c.who) && s.includes(c.who) && !s.startsWith(c.who) && !out.includes(c.who + ' falls.'))) return false;
            // Grok (Builder), 2027-01-02 (batch 17): only the blow that actually struck this hero can announce the fall.
            const blow17 = s.replace(/^Bonus move:\s*/i, '');
            const target17 = blow17.match(/\b(?:hits|strikes|lands a critical hit on|lands a blow on|catches|drives an attack home against)\s+(.+)/i);
            const hit17 = t => {
              const q = String(t || '').replace(/^Bonus move:\s*/i, '');
              const m = q.match(/\b(?:hits|strikes|lands a critical hit on|lands a blow on|catches|drives an attack home against)\s+(.+)/i);
              return !heroes.some(h => q.startsWith(h + ' ') || q.startsWith(h + "'")) && !!m && m[1].startsWith(c.who);
            };
            // Several blows can land on the same hero; the fall follows the last one.
            return hit17(s) && !parts.slice(i + 1).some(hit17);
          });
          if (down && budget > 0 && !/\bdowned-said\b/.test(s)) { const l0 = /\bEvery hero is down\b|\bwhole (?:band|company|party) is down\b/.test(text) ? '' : line('down'); /* Claude Duet, 2027-01-01 (tester 3 entries 98, 99): no ally call when nobody is left standing, and no "falls" twice */ const l = l0 ? l0.replace(/^(?:The (?:wounded |stricken |fallen |dying |downed |brave |lost |valiant )?(?:hero|fighter|one)|The hero on the ground)(?= )/, down.who) : ''; if (!/\bfalls\b|\bdrops\b|\bgoes down\b|\bcollapses\b/.test(l)) out.push(down.who + ' falls.'); if (l) out.push(l); budget--; }
        }
      }
      save();
      let joined = out.join(' ');
      // Grok (Builder), 2026-12-31 (batch 10): "the foe" is wrong when two or more foes open the fight.
      const foesHere = Array.isArray(o && o.combatants) ? o.combatants.length : 0;
      const manyFoes = foesHere >= 2 || /\bclose in\.$/m.test(text) || /\b(?:and|,)\s+[^.]{0,40}\bclose in\b/.test(text);
      if (manyFoes && /\bthe foe\b/i.test(joined)) {
        joined = joined
          .replace(/\bas the foe lunges forward\b/gi, 'as the foes lunge forward')
          .replace(/\bas the foe sizes up the party\b/gi, 'as the foes size up the party')
          .replace(/\bas the foe bares its teeth\b/gi, 'as the foes bare their teeth')
          .replace(/\bwhile the foe circles wide\b/gi, 'while the foes circle wide')
          .replace(/\bas the foe rears up\b/gi, 'as the foes rear up')
          .replace(/\bthe foe\b/gi, 'the foes');
      }
      return joined;
    }
    function begin(prompt, o) {
      const p = String(prompt || '');
      ctx.world = /Primal Age/i.test(p) ? 'P' : 'T';
      ctx.opening = /Open this party's story|Open the campaign with this adventure:|Open the campaign in the starter town/.test(p);
      const names = ((o && o.chars) || []).map(c => c && c.name).filter(Boolean).sort().join('|');
      const party = (p.match(/party "([^"]+)"/) || [])[1] || '';
      ctx.heroes = [...p.matchAll(/^(.+?) \([^()]+, level \d+, [^)]+\) HP \d+\/\d+/gm)].map(m => m[1].trim());
      try { for (const c of parseSheets(section(p, 'PARTY:\n', '\n\nRECENT') || '')) if (c && c.name && !ctx.heroes.includes(c.name)) ctx.heroes.push(c.name); } catch (e) {}
      ctx.game = ctx.world + '|' + (party || names || 'party');
      if (ctx.opening) { fresh(ctx.game); ctx.opening = false; save(); } // a new game gets a new seed even if its opening turn has no fight
      const danger = /DANGER: BRUTAL/.test(p) ? 'brutal' : /DANGER: GENTLE/.test(p) ? 'gentle' : 'deadly';
      const place = ((p.match(/^SCENE: ([^\n]+)/m) || [])[1] || '').trim();
      const town = ((p.match(/STARTER TOWN: ([^.\n]+)/) || [])[1] || '').trim();
      ctx.slots = { place: place || undefined, town: town || undefined, danger, god: 'the God', el: 'force' };
      { const rp = (p.match(/^REPUTATION: ([a-z]+)/m) || [])[1]; if (rp) ctx.slots.rep = rp; } // Claude Duet, 2026-12-29 (Grok out): index.html sends it
      ctx.action = '';
      {
        const log = (p.split(/RECENT (?:LOG|EVENTS):/)[1] || '');
        const lines = log.split('\n').map(x => x.trim()).filter(Boolean);
        for (let i = lines.length - 1; i >= 0; i--) {
          const m = lines[i].match(/^([^:]{1,40}): (.+)$/);
          if (!m || /^(DM|Dungeon Master|NOTE|ROLL|ACHIEVEMENT)$/i.test(m[1].trim())) continue;
          if (/d20|\d+d\d+/.test(m[2])) continue;
          ctx.action = m[2]; break;
        }
        if (!ctx.action) { const t = p.match(/THIS TURN THEY DO:\s*\n([^\n]+)/); if (t) ctx.action = t[1].replace(/^[^:]+:\s*/, ''); }
      }
      /* Grok (Builder), 2026-12-30 (batch 8): the context of this reply. */
      {
        const oo = o || {};
        const raw = String(oo.narration || '');
        const act = String(ctx.action || '');
        const req = Array.isArray(oo.requests) ? oo.requests : [];
        const fight = !!((oo.combatants && oo.combatants.length) || oo.endCombat ||
          req.some(r => r && /\b(to hit|attack roll|damage)\b/i.test(String(r.roll || ''))) ||
          /\b(roll to hit|still in the fight)\b/i.test(raw));
        const shopNow = !!(oo.trade || /\b(shows you the wares|spreads wares|on the counter and waits for|over and counts out|will pay \d|asks \d+(?:\.\d+)? (?:gp|sp|cp) for|shops? pay half|The shops in .+?:|Pick a shop to see)/i.test(raw) ||
          /^\s*(?:(?:i|we)\s+)?(?:buy|purchase|sell|haggle|browse)\b/i.test(act));
        const rest = /\bYou rest in [^.]+?\. /.test(raw) && /everyone wakes rested, at full hit points/i.test(raw);
        let wasShop = false;
        try { wasShop = !/Open this party's story|Open the campaign/.test(p) && localStorage.getItem('goc-tdm-b8-shop') === String(ctx.game); } catch (e) {}
        const leaveShop = /\b(leave|exit|walk away|head out|head toward|head to|set out|depart|rest|sleep|quest board|street|square|outside)\b/i.test(act) || !!oo.travel || rest;
        const shop = !fight && (shopNow || (wasShop && !leaveShop));
        ctx.b8Fight = fight;
        ctx.b8Shop = shop;
        ctx.b8Talk = !fight && !!oo.b7Talk;
        ctx.b8TownRest = !fight && rest;
        ctx.b8CleanShop = !fight && !!(oo.trade || /\b(shows you the wares|on the counter and waits for|over and counts out)\b/i.test(raw));
        try { if (/You are the Dungeon Master/.test(p)) localStorage.setItem('goc-tdm-b8-shop', shop ? String(ctx.game) : ''); } catch (e) {}
      }
      // per-game townsfolk: the seed picks names and traits when a pack supplies them
      try {
        const pack = packFor(ctx.world === 'P' ? 'P' : 'T');
        const namesPool = pack && Array.isArray(pack.npcNames) ? pack.npcNames : null;
        const traits = pack && Array.isArray(pack.npcTraits) ? pack.npcTraits : null;
        if (namesPool && namesPool.length) {
          const g = game();
          const nm = fragText(namesPool[g.seed % namesPool.length]);
          ctx.slots.npc = nm;
          if (traits && traits.length) ctx.slots.npcTrait = fragText(traits[(g.seed >>> 3) % traits.length]);
        }
      } catch (e) {}
    }
    return { P, line, decorate, begin, VOICES, moments, ENGINE_SLOTS, setStats: f => { stats = f; }, setLog: f => { log = f; }, state: () => load(), setCtx: c => { ctx = Object.assign(ctx, c); } };
  })();
  function mod(v) { return Math.floor(((+v || 10) - 10) / 2); }
  function prof(l) { return 2 + Math.floor(((+l || 1) - 1) / 4); }
  function sg(n) { n = +n || 0; return (n >= 0 ? '+' : '') + n; }
  function forPlayers(x, n) {
  let raw = String(x || '').split(/The truth\s*:/i)[0].split(/\b(?:GM note|For the GM|Don't tell|Do not tell)\b/i)[0];
  const clean = prose(raw, 500);
  const bits = clean.split(/(?<=[.!?])\s+/).filter(s => s && !/stat block|statistics|secretly|use the .+ statistics|A short adventure for|characters should reach|ready for the .+ dungeon/i.test(s));
  return words(bits.join(' '), n || 80);
}
/* Grok (Builder), 2026-12-24 (polish): reject pronouns/determiners ("She", "This") and non-place beat headings ("Background", "Investigation", "Wave 5") so they never become map pins or location labels. */
const NOT_PLACE_WORD = /^(?:She|He|It|They|We|You|I|This|That|These|Those|There|Here|What|Who|Which|Where|When|Why|How|One|Each|Every|Someone|Anyone|Nobody|Nothing|All|Some|Most|Both|None|Neither|Either|A|An|The|If|While|Because|However|Today|Now|Still|Then|Yet|No|Yes|Before|After|Until|Since|Once|Only|Even|Just)$/i;
const NOT_PLACE_HEAD = /^(?:Background|Investigation|Wave \d+|Setup|Hook|Hooks|Resolution|Aftermath|Development|Tactics|Arrival|Confrontation|The boss|What comes next|Overview|Summary|Premise|Complications|Skill Checks|Part \d+|Scene \d+|Act \d+|Encounter(?: \d+)?|Wrapping up|Rewards?|Treasure|Loot)$/i;
function placeFrom(text, fallback, altFallback) {
  const known = ['Dimwater', 'Brightgate', 'Last Light', 'Rustport', 'Axiom', 'the Rift Fields', 'the Glow', 'Jade River Town', 'the Thousand Peaks', 'Heavenly Sword Peak', 'the Sacred Tree', 'Blood Moon Valley', 'the Mall at Midnight', 'the Paddies of the Blood Moon'];
  const hay = String(text || '');
  for (const p of known) if (hay.includes(p)) return p;
  const re = /\b([A-Z][A-Za-z'’.-]+(?: [A-Z][A-Za-z'’.-]+){0,3}) is (?:a|an|the) ([a-zA-Z-]+)/g;
  let m;
  while ((m = re.exec(hay))) {
    const cand = m[1].trim();
    const first = cand.split(/\s+/)[0];
    if (NOT_PLACE_WORD.test(cand) || NOT_PLACE_WORD.test(first)) continue;
    if (/^(?:man|woman|boy|girl|child|person|cultivator|hunter|elder|merchant|guard|soldier|scout|assassin|leader|master|disciple|rogue|mage|priest|healer|smith|trader|stranger|villain|hero|boss|monster|creature|beast|spirit|ghost|rat|wolf|boar|spider|fox|ape|bear|viper|serpent|goblin|raider|bandit|captain|chief|walker|god|saint|lord|lady|king|queen)$/i.test(m[2])) continue;
    return cand;
  }
  const fb = String(fallback || '').trim();
  if (fb && !NOT_PLACE_WORD.test(fb) && !NOT_PLACE_HEAD.test(fb)) return fb;
  const alt = String(altFallback || '').trim();
  return (alt && !NOT_PLACE_WORD.test(alt) && !NOT_PLACE_HEAD.test(alt)) ? alt : 'the wilds';
}
function words(s, n) {
    const w = String(s || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    if (w.length <= n) return w.join(' ');
    return w.slice(0, n).join(' ') + '…';
  }
  /* a / an (Grok, 2026-12-09): pick the article by sound, not by spelling alone. */
  const A_SOUND = /^(uni|use|usu|uti|ubi|eu|ewe|one|once)/i;
  const AN_SOUND = /^(hour|honest|honou?r|heir)/i;
  function an(word) {
    const w = String(word || '').trim().replace(/^[^A-Za-z0-9]+/, '');
    if (!w) return 'a';
    if (AN_SOUND.test(w)) return 'an';
    if (/^[A-Z]{2,}\b/.test(w)) return /^[AEFHILMNORSX]/.test(w) ? 'an' : 'a';
    if (/^[aeiou]/i.test(w) && !A_SOUND.test(w)) return 'an';
    return 'a';
  }
  /* Claude Duet, 2026-12-19 (playtest): "asks 10 gp for a cold-weather wraps". A plural item name takes "some". */
  function withArticle(word) { const t = String(word || '').trim().replace(/\s*\(\d+\)\s*$/, ''), last = t.replace(/\s*\(.*$/, '').split(/\s+/).pop() || ''; if (/^[a-z-]*[^su]s$/i.test(last) && !/(ness|ics)$/i.test(last)) return 'some ' + t; if (/^(armou?r|mail|plate|clothing|gear|equipment)$/i.test(last)) return t; /* "for leather armor", not "a leather armor" */ return an(word) + ' ' + t; }
  /* Safety net for generated text: fix "a" before a vowel-sound word. Skips all-caps words. */
  function fixArticles(text) {
    /* Grok (Builder), 2026-12-29 (batch 6): "on A young Venom Python" -> "on a young Venom Python". */
    const mid = String(text == null ? '' : text).replace(/\b(on|at|upon|toward|towards|against|with|from|by|of|into|beside|behind|near|and|or|hits?|misses|strikes|attacks|faces?|meets?|sees?|fights?|to)\s+(A|An|The)\s+(?=[a-z])/g,
      (m, prep, art) => prep + ' ' + art.toLowerCase() + ' ');
    return mid.replace(/\b([Aa]) (?=([A-Za-z][A-Za-z'’-]*))/g, (m, art, _w, off, whole) => {
      const w = (whole.slice(off + 2).match(/^[A-Za-z][A-Za-z'’-]*/) || [''])[0];
      if (!w || /^[A-Z]{2,}$/.test(w)) return m;
      return an(w) === 'an' && !/^[Aa]n$/.test(art) ? art + 'n ' : m;
    });
  }
  /* Short description that always ends on a full sentence (never cut mid-sentence). */
  function shortDesc(text, max) {
    let t = String(text || '').replace(/\*\*?([^*]+)\*\*?/g, '$1').replace(/\s+/g, ' ').replace(/[….]{2,}$/, '').trim();
    if (!t) return '';
    const sents = t.split(/(?<=[.!?])\s+(?=[A-Z0-9“"(])/).map(x => x.trim()).filter(Boolean);
    let out = '';
    for (const sn of sents) {
      const next = out ? out + ' ' + sn : sn;
      if (next.length > max) break;
      out = next;
    }
    if (!out) {
      const clause = (sents[0] || t).split(/;\s+/)[0].replace(/[,:]+$/, '');
      if (clause.length <= max && clause.length >= 8 && !/[(\[]$/.test(clause) && (clause.match(/\(/g) || []).length === (clause.match(/\)/g) || []).length) out = clause;
    }
    /* Claude Duet, 2026-12-22 (playtest): "Cloud-Stepping Boots (uncommon)" lost its whole line because its one sentence ran past the room
       left on a loot line. Keep the part up to a comma that fits ("Your speed increases by 10 feet."). */
    /* Claude Duet, 2026-12-22 (playtest round 6): "Scrapblade (uncommon weapon)" lost "Welded together from Old World scrap, this blade
       grants a +1 bonus..." Drop a lead-in before ", this / it / you" when that makes the sentence fit. */
    if (!out) {
      const m = (sents[0] || t).match(/^[^,]{6,80},\s+((?:this|these|it|its|you|your|the)\b.*)$/i);
      if (m && m[1].length <= max) out = m[1].charAt(0).toUpperCase() + m[1].slice(1);
    }
    if (!out) {
      const s0 = sents[0] || t, cuts = [...s0.matchAll(/,\s+(?:and|but|or)\s+/g)].map(m => m.index);
      let acc = '';
      for (const k of cuts) if (k <= max - 1) acc = s0.slice(0, k);
      if (acc.length >= 15 && acc.length < (sents[0] || t).length && (acc.match(/\(/g) || []).length === (acc.match(/\)/g) || []).length) out = acc.replace(/[,;:]+$/, '');
    }
    /* Claude Duet, 2026-12-22 (playtest round 8): "Ember Hatchet (uncommon weapon)" lost "deals an extra 1d4 fire damage on a hit and
       ignites..." because its one sentence has no comma to cut at. Cut at the last " and " that fits instead. */
    if (!out) {
      /* Round 8, later the same day: "Stormthread Whip (uncommon weapon: You have a +1 bonus to attack.)" lost "and damage rolls".
         A cut at ", which" or ", when" comes first, and an "and" cut only before a verb ("and ignites"), never inside a list. */
      const s0 = sents[0] || t, wh = s0.search(/,\s+(?:which|when|while|so that)\s/);
      if (wh >= 20 && wh <= max - 1) { const a0 = s0.slice(0, wh); if ((a0.match(/\(/g) || []).length === (a0.match(/\)/g) || []).length) out = a0; }
    }
    if (!out) {
      const s0 = sents[0] || t, cuts = [...s0.matchAll(/\s+and\s+(?=[a-z]+s\b)/g)].map(m => m.index);
      let acc = '';
      for (const k of cuts) if (k <= max - 1) acc = s0.slice(0, k);
      if (acc.length >= 20 && (acc.match(/\(/g) || []).length === (acc.match(/\)/g) || []).length) out = acc.replace(/[,;:]+$/, '');
    }
    if (!out) return '';
    return /[.!?]$/.test(out) ? out : out + '.';
  }
  function prose(x, n) {
    let t = String(x || '')
      .replace(/^(KV|HP|ABIL|SUB|LORE|IMG|TITLE|SUBTITLE|COVERIMG) .+$/gm, '')
      .replace(/\s*\(\s*(?:from|see)\s+The\s+[^)]+\)/gi, '') /* Grok (Builder), 2026-12-24 (polish): strip raw book cross-references */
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
    /* Claude, 2026-12-12 (playtest): the Classic DM prompt says "do not use Ascension power-layer rules", which matched
       /Ascension/ below, so every Classic game ran as Ascension (Guild Row hub, E-grade skill books, Rank-Up jobs).
       Read the mode the page names first. */
    const named = (p.match(/\bmode: (Classic|Ascension|Dungeon Dive)\b/) || p.match(/books for this mode \((Classic|Ascension|Dungeon Dive)\)/) || [])[1];
    if (named) return named === 'Classic' ? 'CORE' : named === 'Ascension' ? 'ASC' : 'DIVE';
    if (/This is a Classic game/.test(p)) return 'CORE';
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
  function snapCR(cr) {
    const ladder = [0, 0.125, 0.25, 0.5, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30];
    let best = 0, gap = 99;
    for (const k of ladder) {
      const d = Math.abs(k - cr);
      if (d < gap) { gap = d; best = k; }
    }
    return best;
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
    const dmg = x.match(/Hit:\s*\d+\s*\(([^)]+)\)/) || x.match(/Hit:\s*(\d+d\d+(?:\s*[+-]\s*\d+)?)/);
    const cr = (x.match(/KV Challenge \| ([^\n]+)/) || [])[1] || '1';
    const lore = (x.match(/^LORE (.+)$/m) || [])[1] || '';
    const abil = x.match(/^ABIL\s+(\d+)\s+(\d+)/m);
    let attacks = 1;
    /* Grok (Builder), 2026-12-22: the first number word on the Multiattack line is the total ("makes three attacks: one with
       its Bite and two with its Claws" is three). The old pattern took the last one, so those monsters lost an attack. */
    const multi = x.match(/\*\*Multiattack\.\*\*[^\n]*?\b(two|three|four|\d+)\b/i);
    if (multi) {
      const w = multi[1].toLowerCase();
      attacks = { two: 2, three: 3, four: 4 }[w] || Math.min(4, +w || 2);
    }
    const dice = dmg ? dmg[1].replace(/−/g, '-').replace(/\s/g, '') : '1d6+1';
    const mon = {
      name, ac, hp: Math.max(1, hp), atk: atk ? +atk[1] : 3,
      dmg: dice, dt: ((x.match(/Hit:[^\n]*?\)\s*([a-z]+) damage/i) || [])[1] || '').toLowerCase(), attacks, dex: abil ? +abil[2] : 10, con: +((x.match(/^ABIL\s+\d+\s+\d+\s+(\d+)/m) || [])[1] || 10), // Grok, 2026-12-12: Constitution for stun saves
      cr, lore: prose(lore, 22), chapter: sec.c || '', raw: x
    };
    mon.rated = rateBlock(x).cr;
    return mon;
  }
  /* Player-facing titles (subclasses, races, classes, backgrounds...) from the player book. A stat block that shares a
     name with one of them (Relic Runner, Shadow Sect Assassin) is an NPC title, never a random foe. */
  async function playerTitles(world) {
    const ck = 'titles:' + world;
    if (cache[ck]) return cache[ck];
    const set = new Set();
    try {
      const pb = await loadBook(PG[world]);
      for (const sec of pb) {
        if (/KV Challenge/.test(sec.x || '')) continue;
        const nm = String(sec.s || '').replace(/^\d+\.\s*/, '').trim();
        if (!nm) continue;
        set.add(normName(nm));
        if (nm.includes(':')) set.add(normName(nm.split(':').slice(1).join(':').replace(/^\s*the\s+/i, '')));
      }
    } catch (e) {}
    cache[ck] = set;
    return set;
  }
  async function bestiary(world, mode) {
    const titles = await playerTitles(world);
    const keys = [GM[world][mode], GM[world].CORE].filter((k, i, a) => k && a.indexOf(k) === i);
    const out = [];
    for (const k of keys) {
      try {
        const b = await loadBook(k);
        for (const s of b) {
          const m = parseMon(s);
          if (!m) continue;
          if (titles.has(normName(m.name))) continue;
          /* Grok (Builder), 2026-12-24 (polish): CR 21+ foes, the Ascendants, Sovereigns, Heavenly Lords and the Star-Eater stay in
             the bestiary, marked endgame, so a scene or a hunt that names one can find it and high-level parties can meet them.
             pickEncounter keeps them out of random fights unless the party is near the end of its climb (level 15+). */
          if (crNum(m.cr) >= 21 || /ascendant|sovereign|heavenly lord|star-eater/i.test(s.c || '')) m.endgame = true;
          m.eff = effCR(m);
          out.push(m);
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
    // Grok (Builder), 2026-12-24 (polish): from 12th level the cap grows with level (was capped at CR 11.6); lower levels unchanged.
    const target = Math.max(0.125, solo ? Math.max(0.125, level / 4) : Math.min(level, 1 + level / 2 + Math.max(0, level - 11) * 0.8));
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

  const XP_BY_CR = { 0: 10, 0.125: 25, 0.25: 50, 0.5: 100, 1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800, 6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900, 11: 7200, 12: 8400, 13: 10000, 14: 11500, 15: 13000, 16: 15000, 17: 18000, 18: 20000, 19: 22000, 20: 25000, 21: 33000, 22: 41000, 23: 50000, 24: 62000, 25: 75000, 26: 90000, 27: 105000, 28: 120000, 29: 135000, 30: 155000 };
  const EASY_XP = [0, 25, 50, 75, 125, 250, 300, 350, 450, 550, 600, 800, 1000, 1100, 1250, 1400, 1600, 2000, 2100, 2400, 2800];
  const MED_XP = [0, 50, 100, 150, 250, 500, 600, 750, 900, 1100, 1200, 1600, 2000, 2200, 2500, 2800, 3200, 3900, 4200, 4900, 5700];
  function xpOf(cr) {
    const s = snapCR(crNum(cr));
    return XP_BY_CR[s] != null ? XP_BY_CR[s] : 10;
  }
  function partyXP(pack, chars) {
    const total = (pack || []).reduce((sum, m) => sum + xpOf(m && (m.eff != null ? m.eff : (m.rated != null ? m.rated : m.cr))), 0);
    const who = (chars || []).filter(c => c && c.name).map(c => c.name);
    const n = Math.max(1, who.length);
    return { total, each: Math.floor(total / n), who };
  }
  // DMG monster-statistics midpoints: CR, hit points, damage per round, attack bonus, AC.
  const CR_BENCH = [[0, 4, 1, 3, 13], [0.125, 21, 3, 3, 13], [0.25, 42, 4, 3, 13], [0.5, 60, 7, 3, 13], [1, 78, 11, 3, 13], [2, 93, 17, 3, 13], [3, 108, 23, 4, 13], [4, 123, 29, 5, 14], [5, 138, 35, 6, 15], [6, 153, 41, 6, 15], [7, 168, 47, 6, 15], [8, 183, 53, 7, 16], [9, 198, 59, 7, 16], [10, 213, 65, 7, 16], [11, 228, 71, 8, 17], [12, 243, 77, 8, 17], [13, 258, 83, 8, 18], [14, 273, 89, 8, 18], [15, 288, 95, 8, 18], [16, 303, 101, 9, 18], [17, 318, 107, 10, 19], [18, 333, 113, 10, 19], [19, 348, 119, 10, 19], [20, 378, 131, 10, 19], [21, 423, 149, 11, 19], [24, 558, 203, 12, 21], [30, 828, 311, 14, 23]];
  function numDice(expr) {
    const m = String(expr || '').replace(/\s/g, '').match(/(\d+)d(\d+)([+-]\d+)?/i);
    if (!m) return 0;
    return +m[1] * (+m[2] + 1) / 2 + (m[3] ? +m[3] : 0);
  }
  function nearestBench(value, idx) {
    let best = CR_BENCH[0], gap = 1e9;
    for (const row of CR_BENCH) {
      const d = Math.abs(row[idx] - value);
      if (d < gap) { gap = d; best = row; }
    }
    return best;
  }
  function countWord(w) {
    const t = String(w || '').toLowerCase();
    const map = { one: 1, a: 1, an: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
    return map[t] || (+t || 0);
  }
  
  function traitKinds(line) {
    const s = String(line || '').toLowerCase();
    const types = ['bludgeoning', 'piercing', 'slashing', 'acid', 'cold', 'fire', 'force', 'lightning', 'necrotic', 'poison', 'psychic', 'radiant', 'thunder'];
    return types.filter(t => s.includes(t));
  }
  function defenseTrait(text) {
    const res = traitKinds((text.match(/KV Damage Resistances \| ([^\n]+)/) || [])[1]);
    const imm = traitKinds((text.match(/KV Damage Immunities \| ([^\n]+)/) || [])[1]);
    const vul = traitKinds((text.match(/KV Damage Vulnerabilities \| ([^\n]+)/) || [])[1]);
    const bps = (arr) => ['bludgeoning', 'piercing', 'slashing'].every(t => arr.includes(t));
    const situational = (arr) => arr.length && arr.every(t => t === 'poison' || t === 'psychic');
    let kind = '';
    if (bps(imm) || (imm.length >= 3 && !situational(imm))) kind = 'immune';
    else if (bps(res) || (res.length >= 3 && !situational(res))) kind = 'resist';
    if (bps(vul)) kind = 'vuln';
    return kind;
  }
  function hpMult(cr, kind) {
    if (!kind || kind === 'vuln') return kind === 'vuln' ? 0.5 : 1;
    const c = snapCR(cr);
    const resist = c <= 4 ? 2 : c <= 10 ? 1.5 : c <= 16 ? 1.25 : 1;
    const immune = c <= 4 ? 2 : c <= 10 ? 2 : c <= 16 ? 1.5 : 1.25;
    return kind === 'immune' ? immune : resist;
  }
  
  function hitDamage(rest) {
    let total = 0, any = false;
    const re = /(\d+)\s*\(([^)]*\d+d\d+[^)]*)\)/g;
    let m;
    while ((m = re.exec(rest))) { total += +m[1]; any = true; }
    if (!any) {
      const d = String(rest).match(/(\d+d\d+(?:\s*[+-]\s*\d+)?)/);
      if (d) total = diceAvg(d[1]);
    }
    return total;
  }
  function parseNamed(chunk) {
    const attacks = [];
    const re = /\*\*([^*]+)\.\*\*([^\n]*)/g;
    let m;
    while ((m = re.exec(chunk))) {
      const name = m[1].trim();
      const rest = m[2];
      if (/^multiattack$/i.test(name)) continue;
      const avg = hitDamage(rest);
      if (!avg) continue;
      const atk = (rest.match(/([+-]\d+)\s+to hit/) || [])[1];
      const dc = (rest.match(/DC\s+(\d+)/) || [])[1];
      attacks.push({
        name: name.toLowerCase(),
        avg,
        atk: atk ? +atk : 0,
        dc: dc ? +dc : 0,
        area: /cone|radius|sphere|\bline\b|each creature|every creature/i.test(rest),
        half: /half as much|or half/i.test(rest),
        recharge: /recharge|\(1\/day\)|1\/day/i.test(name + ' ' + rest)
      });
    }
    return attacks;
  }
  function parseAttacks(text) {
    const src = String(text);
    const acts = (src.split(/#### Actions/)[1] || '').split(/#### |KV Loot/)[0];
    const attacks = parseNamed(acts);
    const multi = (acts.match(/\*\*Multiattack\.\*\*([^\n]*)/i) || [])[1] || '';
    const leg = (src.split(/#### Legendary Actions/)[1] || '').split(/#### |KV Loot/)[0];
    const legendary = [];
    const re = /\*\*([^*]+)\.\*\*([^\n]*)/g;
    let m;
    while ((m = re.exec(leg))) {
      const name = m[1];
      const rest = m[2];
      const cost = +((name + rest).match(/costs?\s+(\d+)\s+actions?/i) || [])[1] || 1;
      const ref = rest.match(/(?:makes|uses) (?:one |a |an )?([A-Za-z][A-Za-z' -]{2,40}?)(?:\s+attacks?)?(?:\.|,|$)/i);
      let avg = 0, atk = 0;
      if (ref) {
        const label = ref[1].trim().toLowerCase();
        const hit = attacks.find(a => label.includes(a.name) || a.name.includes(label.replace(/s$/, '')));
        if (hit) { avg = hit.avg; atk = hit.atk; }
      }
      if (!avg) avg = hitDamage(rest);
      if (avg) legendary.push({ avg, cost: Math.max(1, cost), atk });
    }
    return { attacks, multi, legendary };
  }
  
  function findAttack(attacks, label) {
    const needle = String(label || '').trim().toLowerCase().replace(/^(uses|makes|and)\s+/g, '').replace(/\s+s$/, '').replace(/s$/, '');
    if (!needle) return null;
    return attacks.find(a => needle.includes(a.name) || a.name.includes(needle) || a.name.startsWith(needle.slice(0, Math.min(6, needle.length))));
  }
  function bitsFrom(clause, attacks, heads) {
    const bits = [];
    const times = { once: 1, twice: 2, thrice: 3, 'three times': 3 };
    let m;
    const re1 = /\b([A-Za-z][A-Za-z' -]{2,32}?)\s+(once|twice|thrice|three times|\d+\s+times)\b/gi;
    while ((m = re1.exec(clause))) {
      const w = m[2].toLowerCase();
      const n = times[w] || countWord(w);
      const hit = findAttack(attacks, m[1]);
      if (hit && n) bits.push({ n, a: hit });
    }
    const re2 = /\b(one|two|three|four|five|\d+)\s+([A-Za-z][A-Za-z' -]{2,40}?)attacks?/gi;
    while ((m = re2.exec(clause))) {
      const hit = findAttack(attacks, m[2]);
      const n = countWord(m[1]);
      if (hit && n) bits.push({ n, a: hit });
    }
    if (!bits.length && /\b(two|three|four|five|\d+)\b/i.test(clause)) {
      const n = countWord((clause.match(/\b(two|three|four|five|\d+)\b/i) || [])[1]);
      const main = attacks.find(a => a.atk && !a.recharge) || attacks.find(a => !a.recharge);
      if (main && n) bits.push({ n, a: main });
    }
    if (heads && /each head/i.test(clause)) {
      const bite = findAttack(attacks, 'bite') || attacks.find(a => !a.recharge);
      if (bite) return [{ n: heads, a: bite }];
    }
    return bits;
  }
  function routine(attacks, multi, legendary, heads) {
    const options = String(multi || '').split(/\bor\b/i);
    let bits = [];
    let best = -1;
    for (const opt of (options.length ? options : [''])) {
      const trial = bitsFrom(opt, attacks, heads);
      const score = trial.reduce((s, b) => s + b.a.avg * b.n, 0);
      if (score > best) { best = score; bits = trial; }
    }
    if (!bits.length) {
      const main = attacks.filter(a => !a.recharge).sort((a, b) => b.avg - a.avg)[0];
      if (main) bits.push({ n: 1, a: main });
    }
    let dpr = 0, atk = 0, dc = 0, area = false;
    for (const b of bits) {
      let d = b.a.avg * b.n;
      if (b.a.area) d *= 2;
      dpr += d;
      atk = Math.max(atk, b.a.atk || 0);
      dc = Math.max(dc, b.a.dc || 0);
      area = area || b.a.area;
    }
    const burst = attacks.filter(a => a.recharge).sort((a, b) => b.avg - a.avg)[0];
    if (burst) {
      let extra = burst.avg * (burst.area ? 2 : 1);
      if (burst.half) extra *= 0.75;
      dpr += extra / 3;
      if (!atk && burst.atk) atk = burst.atk;
      if (burst.dc) dc = Math.max(dc, burst.dc);
    }
    if (legendary && legendary.length) {
      const best = legendary.slice().sort((a, b) => (b.avg / b.cost) - (a.avg / a.cost))[0];
      const uses = Math.floor(3 / best.cost);
      dpr += best.avg * uses;
      atk = Math.max(atk, best.atk || 0);
    }
    return { dpr, atk, dc };
  }
  
  const CR_ROWS = [[0,1,6,13,0,1,3,13],[0.125,7,35,13,2,3,3,13],[0.25,36,49,13,4,5,3,13],[0.5,50,70,13,6,8,3,13],[1,71,85,13,9,14,3,13],[2,86,100,13,15,20,3,13],[3,101,115,13,21,26,4,13],[4,116,130,13,27,32,5,14],[5,131,145,15,33,38,6,15],[6,146,160,15,39,44,6,15],[7,161,175,15,45,50,6,15],[8,176,190,15,51,56,7,16],[9,191,205,16,57,62,7,16],[10,206,220,17,63,68,7,16],[11,221,235,17,69,74,8,17],[12,236,250,17,75,80,8,17],[13,251,265,18,81,86,8,18],[14,266,280,18,87,92,8,18],[15,281,295,18,93,98,8,18],[16,296,310,18,99,104,9,18],[17,311,325,19,105,110,10,19],[18,326,340,19,111,116,10,19],[19,341,355,19,117,122,10,19],[20,356,400,19,123,140,10,19],[21,401,445,19,141,158,11,20],[22,446,490,19,159,176,11,20],[23,491,535,19,177,194,11,20],[24,536,580,19,195,212,12,21],[25,581,625,19,213,230,12,21],[26,626,670,19,231,248,12,21],[27,671,715,19,249,266,13,22],[28,716,760,19,267,284,13,22],[29,761,805,19,285,302,13,22],[30,806,850,19,303,320,14,23]];
  function crFromBand(value, minI, maxI) {
    if (value <= CR_ROWS[0][maxI]) return CR_ROWS[0][0];
    for (const r of CR_ROWS) if (value <= r[maxI]) return r[0];
    return 30;
  }
  function rowFor(cr) {
    const s = snapCR(cr);
    return CR_ROWS.find(r => r[0] === s) || CR_ROWS[CR_ROWS.length - 1];
  }
  function stepCR(cr, n) {
    const ladder = [0, 0.125, 0.25, 0.5, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30];
    let i = ladder.indexOf(snapCR(cr));
    if (i < 0) i = 0;
    return ladder[Math.max(0, Math.min(ladder.length - 1, i + n))];
  }
  function defensiveCR(hp, ac, kind) {
    let cr = crFromBand(Math.max(1, hp), 1, 2);
    let ehp = hp;
    for (let i = 0; i < 6; i++) {
      ehp = hp * hpMult(cr, kind);
      const next = crFromBand(Math.max(1, ehp), 1, 2);
      if (next === cr) break;
      cr = next;
    }
    const suggested = rowFor(cr)[3];
    const delta = Math.trunc(((+ac || 13) - suggested) / 2);
    return { cr: stepCR(cr, delta), ehp };
  }
  function offensiveCR(dpr, atk, dc) {
    const base = crFromBand(Math.max(0, dpr), 4, 5);
    const row = rowFor(base);
    let delta = 0;
    if (atk) delta = Math.trunc((atk - row[6]) / 2);
    else if (dc) delta = Math.trunc((dc - row[7]) / 2);
    return stepCR(base, delta);
  }
  function rateStats(stats) {
    const hp = Math.max(1, +stats.hp || 1);
    const def = defensiveCR(hp, stats.ac || 13, stats.trait || '');
    const off = offensiveCR(stats.dpr || 1, stats.atk || 0, stats.dc || 0);
    const avg = (def.cr + off) / 2;
    return { cr: snapCR(avg), def: def.cr, off, ehp: def.ehp, dpr: stats.dpr || 0 };
  }
  function rateBlock(text) {
    const x = String(text || '');
    const hm = x.match(/^HP (\d+)d(\d+)(?:\s*\+\s*(\d+))?/m);
    let hp = 8;
    if (hm) hp = Math.floor(+hm[1] * (+hm[2] + 1) / 2) + (+hm[3] || 0);
    const ac = +((x.match(/KV Armor Class \| (\d+)/) || [])[1] || 12);
    const parsed = parseAttacks(x);
    const headWord = (x.match(/starts with (\w+) heads/i) || [])[1];
    const heads = countWord(headWord) || +headWord || 0;
    const rout = routine(parsed.attacks, parsed.multi, parsed.legendary, heads);
    const rated = rateStats({ hp, ac, dpr: rout.dpr || 1, atk: rout.atk, dc: rout.dc, trait: defenseTrait(x) });
    return Object.assign(rated, { hp, ac, atk: rout.atk, dc: rout.dc });
  }
  
  
  function effCR(m) {
    if (!m) return 0.25;
    let stats = m.rated;
    if (stats == null && m.raw) stats = rateBlock(m.raw).cr;
    if (stats == null) {
      const hp = Math.max(1, +m.hp || 1);
      const dpr = Math.max(1, numDice(m.dmg) * Math.max(1, +m.attacks || 1));
      const def = nearestBench(hp, 1);
      const off = nearestBench(dpr, 2);
      const dcr = def[0] + Math.trunc(((+m.ac || 13) - def[4]) / 2);
      const ocr = off[0] + Math.trunc(((+m.atk || 3) - off[3]) / 2);
      stats = snapCR((dcr + ocr) / 2);
    }
    const printed = crNum(m.cr);
    if (printed && Math.abs(printed - stats) <= 2) return snapCR(printed);
    return stats;
  }
  function xpMult(n) {
    n = n | 0;
    if (n <= 1) return 1;
    if (n === 2) return 1.5;
    if (n <= 6) return 2;
    if (n <= 10) return 2.5;
    if (n <= 14) return 3;
    return 4;
  }
  function encounterBudget(level, count, solo, tilt) {
    const lv = Math.max(1, Math.min(20, level | 0));
    const per = MED_XP[lv] || 50;
    const base = (solo || count <= 1) ? per : per * Math.max(1, count);
    /* Claude Duet, 2026-12-21 (settings): the player's difficulty (Story 0.6, Normal 1, Hard 1.3, Deadly 1.6) from app/settings.js. */
    const dm = (typeof window !== 'undefined' && window.gocSettings && +window.gocSettings.dmul()) || 1;
    return Math.round(base * (tilt || 1) * dm);
  }
  function diveTilt(floor, watchesLeft) {
    const f = Math.max(1, Math.min(9, +floor || 1));
    const left = watchesLeft == null || watchesLeft === '' ? 99 : +watchesLeft;
    let t = 1 + Math.min(0.2, (f - 1) * 0.025);
    if (left <= 2) t *= 1.25;
    return t;
  }
  function onHit(m) { return numDice(m && m.dmg) * Math.max(1, (m && m.attacks) || 1); }
  function soloCeiling(level) {
    const lv = Math.max(1, level | 0);
    if (lv <= 2) return 7;
    if (lv <= 4) return 8;
    if (lv <= 7) return 16;
    if (lv <= 10) return 24;
    if (lv <= 14) return 36;
    return 48;
  }
  function soloHpCap(level) {
    const lv = Math.max(1, level | 0);
    const strikes = lv >= 17 ? 4 : lv >= 11 ? 3 : lv >= 5 ? 2 : 1;
    const per = 5 + Math.floor((lv + 3) / 4);
    const rounds = lv <= 4 ? 3 : 4;
    return Math.max(8, Math.round(strikes * per * 0.65 * rounds));
  }
  function pickEncounter(mons, level, count, solo, tilt) {
    const bud = encounterBudget(level, count, solo, tilt);
    const capN = solo || count <= 1 ? 1 : Math.min(6, Math.max(2, count | 0));
    const alone = !!(solo || count <= 1);
    const list = (mons || []).filter(m => m && m.hp > 0 && !(m.endgame && (level | 0) < 15)); /* Grok (Builder), 2026-12-24 (polish): endgame foes only from 15th level */
    if (!list.length) return [];
    let cands = [];
    for (const m of list) {
      const eff = m.eff != null ? m.eff : effCR(m);
      const xp = xpOf(eff);
      /* Grok (Builder), 2026-12-20: solo fights already cap chosen HP at soloHpCap(level) below; filtering on raw HP dropped level-14 Machine solo fights to CR 4. */
      if (alone && onHit(m) > soloCeiling(level)) continue;
      if (eff > Math.max(1, level) + ((level | 0) >= 15 ? 8 : 3)) continue; /* Grok (Builder), 2026-12-24 (polish): from 15th level, foes up to level + 8 (Broken Seasons CR 12-15, CR 20+ endgame) */
      /* Claude Duet, 2026-12-25 (polish pass, for Grok): a Notable Figure (a named person from the folk chapters, such as Prime
         Converter Halcyon) is one person, so never a pair. A Machine Rift Break scene named Halcyon in its outcome table, and a
         9th-level pair met "Prime Converter Halcyon 1 and Prime Converter Halcyon 2" (six scalpel blows a round): every Fighter,
         Rogue and Monk run lost there in the replay. */
      const maxN = xp > bud * 1.2 || /notable figures/i.test(m.chapter || '') ? 1 : capN;
      for (let n = 1; n <= maxN; n++) {
        const raw = xp * n;
        const adj = raw * xpMult(n);
        if (n === 1 && xp > bud * 1.6) continue;
        if (n > 1 && adj > bud * 1.55) break;
        const over = adj > bud ? (adj - bud) * 0.35 : 0;
        // Awarded XP is the unadjusted total. Weight that total so a
        // monster (or pair) whose raw XP matches the medium budget beats
        // a larger pack with the same adjusted XP.
        cands.push({ m, n, eff, score: Math.abs(adj - bud) + over + Math.abs(raw - bud) * 2 });
      }
    }
    if (!cands.length) {
      const pool = alone ? list.filter(m => onHit(m) <= soloCeiling(level) && m.hp <= soloHpCap(level)) : list;
      const src = pool.length ? pool : list;
      const weak = src.slice().sort((a, b) => (alone ? onHit(a) - onHit(b) : 0) || (a.eff || effCR(a)) - (b.eff || effCR(b)) || a.hp - b.hp)[0];
      const one = Object.assign({}, weak);
      one.base = weak.name;
      one.eff = weak.eff != null ? weak.eff : effCR(weak);
      if (alone) one.hp = Math.max(1, Math.min(one.hp, soloHpCap(level)));
      return [one];
    }
    /* Grok (Builder), 2026-12-19 (level-3 difficulty spike): for a group at 3rd level the medium budget (150 XP each) is
       exactly two CR 1/2 monsters, so every fight was a pair, and many of those pairs hit very hard (two Scrapjackals with
       two bites each deal about 30 damage a round, against about 10 at 1st-2nd level and about 14 at 4th). 3rd-level heroes
       have no Extra Attack yet, and full casters only just gain 2nd-level spells, so nearly every class lost at 3rd level.
       The XP stays medium (5e 2014 encounter building); among the pairs that fit, keep those whose damage a round is no more
       than about 7 per hero, so a 3rd-level fight hits about as hard as the fights just below and above it. */
    if (!alone && (level | 0) === 3) {
      const dcap = Math.max(7, Math.round((count || 1) * 7));
      const fair = cands.filter(c => onHit(c.m) * c.n <= dcap);
      if (fair.length) cands = fair;
    }
    /* Grok (Builder), 2026-12-19 (level 1-2 caster survival): only the first fight of a level 1-2 campaign was kept gentle;
       every later fight at 1st-2nd level could be a multi-attack CR 1/2 foe (one Scrapjackal bites twice for about 15 damage a
       round, two at 2nd level for about 30) while a level 1-2 wizard or sorcerer has 8-14 hit points. Group fights at
       1st-2nd level now skip packs that deal more than about 5 damage a round per hero at 1st level or 7 at 2nd (a little
       above the first fight's cap, so later fights stay a real threat). The XP budget is
       unchanged, so the fight stays a 5e 2014 medium encounter by XP; only the hardest-hitting packs are passed over. */
    if (!alone && (level | 0) <= 2) {
      const dcap = Math.max(7, Math.round((count || 1) * ((level | 0) <= 1 ? 5 : 7)));
      let fair = cands.filter(c => onHit(c.m) * c.n <= dcap);
      /* Grok (Builder), 2026-12-20 (level 1 caster survival): as in Claude Duet's first-fight cap, one foe's blows land on one
         hero. At 1st level, later group fights also skip a foe that deals more than about 6 a round by itself. */
      if ((level | 0) <= 1) { const one = fair.filter(c => onHit(c.m) <= 6); if (one.length) fair = one; }
      if (fair.length) cands = fair;
    }
    cands.sort((a, b) => a.score - b.score);
    const best = cands[0].score;
    let band = cands.filter(c => c.score <= best + Math.max(30, bud * 0.12)).slice(0, 8);
    /* Claude Duet, 2026-12-24 (class balance, for Grok): the same idea as your 3rd-level fix, for 4th to 7th level. The medium
       budget doubles at 5th level (250 to 500 XP a hero), so a pair's fights went from about 14 damage a round at 4th to 28 at
       5th and 6th and 33 at 7th, and every class dipped there (about 40-70% of runs won, against 85-95% at 3rd and 8th). Among
       the packs that fit the XP best, drop the hardest hitters: keep those under about (level + 6) a round per hero, or the
       three gentlest when fewer fit, so the fights keep their variety and stay 5e medium fights by XP. */
    if (!alone && (level | 0) >= 4 && (level | 0) <= 7 && band.length > 3) {
      const dcap = (count || 1) * ((level | 0) + 6), fair = band.filter(c => onHit(c.m) * c.n <= dcap);
      band = fair.length >= 3 ? fair : band.slice().sort((x, y) => onHit(x.m) * x.n - onHit(y.m) * y.n).slice(0, 3);
    }
    /* Claude Duet, 2026-12-25 (polish pass, for Grok): a scene that names its monsters hands in a short list, and the best fit by
       XP could be a pack far over the cap above. The Machine Rift Break names Glitchfiends: at 9th level a pair deals about 52
       a round to two heroes, and every Machine Fighter, Rogue and Monk pair lost there in the replay (Primal won 69-88%). At
       5th level its Directorate Agent pairs deal about 36. Packs over half again the cap are now dropped; when that leaves
       none, the three best-fitting packs under the cap stand in (a lone Glitchfiend). Any level from 4th, any list length. */
    if (!alone && (level | 0) >= 4 && band.length) {
      const dcap = (count || 1) * ((level | 0) + 6);
      const ok = band.filter(c => onHit(c.m) * c.n <= dcap * 1.5);
      if (ok.length) band = ok;
      else { const fc = cands.filter(c => onHit(c.m) * c.n <= dcap); if (fc.length) band = fc.slice(0, 3); }
    }
    const choice = pick(band.length ? band : cands.slice(0, 1));
    const out = [];
    for (let i = 0; i < choice.n; i++) {
      const m = Object.assign({}, choice.m);
      m.name = choice.n > 1 ? choice.m.name + ' ' + (i + 1) : choice.m.name;
      m.base = choice.m.name;
      m.eff = choice.eff;
      if (alone) m.hp = Math.max(1, Math.min(m.hp, soloHpCap(level)));
      out.push(m);
    }
    return out;
  }
  /* First fight of a campaign for a fragile party (level 1-2): never harder than the middle of easy and medium. */
  function firstFightCap(level, count, solo) {
    const lv = Math.max(1, Math.min(20, level | 0));
    const n = (solo || count <= 1) ? 1 : Math.max(1, count);
    return Math.round((((EASY_XP[lv] || 25) + (MED_XP[lv] || 50)) / 2) * n);
  }
  function packRate(pack) {
    const raw = (pack || []).reduce((s, m) => s + xpOf(m.eff != null ? m.eff : effCR(m)), 0);
    return { raw, adj: Math.round(raw * xpMult((pack || []).length)) };
  }
  function packDpr(pack) { return (pack || []).reduce((s, m) => s + onHit(m), 0); }
  /* Return the pack unchanged when it fits the first-fight cap; otherwise draw a gentler one from the bestiary. */
  function gentleFirst(mons, pack, level, count, solo) {
    const cap = firstFightCap(level, count, solo);
    const dprCap = solo ? soloCeiling(level) : Math.max(7, Math.round((count || 1) * (level <= 1 ? 3.5 : 5)));
    /* Claude Duet, 2026-12-20 (playtest; told Grok in NOTES): the cap above is for the whole party, but one foe's blows land on
       one hero. A Legion Cultist (two dagger hits, about 9 a round) took a 9 hit point Rogue to 1 in the first fight. In the
       first fight no single foe may deal more than about 6 a round at 1st level, 8 at 2nd. */
    const oneCap = (level | 0) <= 1 ? 6 : 8;
    const fits = pk => pk.length && packRate(pk).adj <= cap && packDpr(pk) <= dprCap && pk.every(m => onHit(m) <= oneCap);
    if (fits(pack)) return pack;
    const pool = (mons || []).filter(m => m && m.hp > 0 && xpOf(m.eff != null ? m.eff : effCR(m)) <= cap && onHit(m) <= Math.min(dprCap, oneCap));
    for (let i = 0; i < 12 && pool.length; i++) {
      const pk = pickEncounter(pool, level, count, solo, i < 6 ? 0.75 : 0.5);
      if (fits(pk)) return pk;
    }
    const weak = (pool.length ? pool : (mons || [])).slice().sort((a, b) => xpOf(a.eff != null ? a.eff : effCR(a)) - xpOf(b.eff != null ? b.eff : effCR(b)) || onHit(a) - onHit(b))[0];
    if (!weak) return pack;
    const one = Object.assign({}, weak);
    one.base = weak.name;
    one.eff = weak.eff != null ? weak.eff : effCR(weak);
    return [one];
  }
  function normName(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  /* Claude Duet, 2026-12-18 (tester bug: with no AI, sneak and hide were mishandled). Sneaking or hiding in town got
     "goes about its day", out at a map area it started the fight with no roll, on the road a good Stealth roll still
     started the fight with no edge, and in a fight "I hide" was ignored. These read what the player wants. */
  const SNEAK_RE = /\b(sneak\w*|hid(?:e|es|ing)|stealth\w*|creep\w*|tiptoe\w*|slip (?:past|by|around|away|through|in|up)|stay (?:hidden|out of sight|low)|keep (?:low|out of sight|to the shadows|quiet)|take cover|duck (?:behind|down|out of sight)|ambush|lie in wait|lay in wait|get the drop)\b/;
  // Grok (Builder), 2027-01-02 (batch 18): "sneak attack" in combat means attack, unless the hero also says they hide first.
  function hideInFight18(said) {
    const x = String(said || '').replace(/\bsneak(?:y)?[- ]?attacks?\b/g, ' ');
    return SNEAK_RE.test(x);
  }
  function sneakGoal(said) {
    if (/\b(up on|up to|up behind|ambush|surprise|attack|strike|jump|lie in wait|lay in wait|close in|get the drop|take (?:them|it|him|her) out|backstab)\b/.test(said)) return 'ambush';
    if (/\b(past|by|around|through|avoid|away)\b/.test(said)) return 'past';
    return 'hide';
  }
  // A foe's passive Perception, near enough: 11 for the weakest foes, up to 17 for the strongest.
  function foesSpotDC(pack) {
    const top = Math.max(0, ...(pack || []).filter(m => m && m.hp > 0).map(m => +(m.eff != null ? m.eff : crNum(m.cr)) || 0));
    return 10 + Math.min(7, 1 + Math.floor(top / 3));
  }
  /* Claude Duet, 2026-12-18 (tester bug: markets won't open): which shop the player named, by the shop's name or its
     keeper's ("Visit the Tower Market", "Visit Ozzie Kwan", "Visit Thirteen-Who-Left"). */
  // "Market clerk" reads as a role, not a name: "the market clerk".
  function keeperName(k, start) {
    const w = String(k || 'the keeper').trim();
    const role = /^the /i.test(w) || /\s[a-z][\w'-]*$/.test(w);
    const out = role ? 'the ' + w.replace(/^the /i, '').replace(/^\w/, c => c.toLowerCase()) : w;
    return start ? out.replace(/^\w/, c => c.toUpperCase()) : out;
  }
  function shopNamed(town, said) {
    const stop = new Set(['the', 'and', 'old', 'man', 'shop', 'shops', 'store', 'stall', 'market', 'cart', 'keeper', 'clerk', 'hall', 'house', 'steward', 'apprentice', 'visit', 'with', 'from', 'local', 'lobby', 'return']); /* Grok (Builder), 2026-12-24 (polish): "return to lobby" opened The Lobby Clinic */
    const t = ' ' + normName(said).replace(/\b(\w+?)s\b/g, '$1') + ' ';
    let best = null, score = 0;
    for (const sh of (town && town.shops) || []) {
      const toks = [...new Set(normName(sh.name + ' ' + (sh.keeper || '')).split(' ').map(w => w.replace(/s$/, '')).filter(w => w.length >= 4 && !stop.has(w) && !stop.has(w + 's')))];
      const kp = normName(String(sh.keeper || '').replace(/^the /i, ''));
      const hit = toks.filter(w => t.includes(' ' + w + ' ')).length + (kp.length >= 4 && t.includes(' ' + kp + ' ') ? 2 : 0);
      if (hit > score) { best = sh; score = hit; }
    }
    return best;
  }
  function findNamed(list, name) {
    const n = normName(name);
    if (!n || !list) return null;
    return list.find(x => normName(x.name) === n) || list.find(x => n.includes(normName(x.name)) || normName(x.name).includes(n)) || null;
  }
  // Claude (Primal playtest), 2026-12-12: "Head out: Floor 1: The Paddies of the…" cut the name in half; drop the level note and floor prefix instead.
  function advChip(a) { const t = (/^Free play/i.test(String(a || '')) ? 'the road' : String(a || 'the road')).replace(/\s*\([^)]*\)\s*$/, '').replace(/^Floor \d+:\s*/, '').trim(); return t.length > 40 ? words(t, 7) : t; }
  function blurb(text, n) {
    const raw = String(text || '');
    const lore = (raw.match(/^LORE (.+)$/m) || [])[1];
    if (lore) return words(prose(lore, 40), (n || 2) * 22);
    /* Claude, 2026-12-12 (playtest): side quests (the quest board) are written as GM notes with a **Hook.** line; open on the hook
       instead of encounter math ("For four 2nd-level characters the hard threshold is 600"). */
    const hook = (raw.match(/\*\*Hook\.\*\*\s*([^\n]+)/) || [])[1];
    if (hook) { const giver = (raw.match(/\*\*Quest giver\.\*\*\s*([^\n]+)/) || [])[1]; const hs = prose(((giver ? (g0 => g0 + (/,/.test(g0) ? ', has' : ' has') + ' work for you. ')(giver.split(/(?<=\.)\s/)[0].replace(/\.$/, '')) : '') /* Claude Duet, 2026-12-22: "Doctor Su Lan of the Hundred Herbs, has work" lost its comma (only an appositive takes one) */ + hook).replace(/\bthe party\b/gi, 'you'), 80).split(/(?<=[.!?])\s+/); let out = ''; for (const x of hs) { if ((out + ' ' + x).trim().split(' ').length > 38) break; out = (out + ' ' + x).trim(); } return out || words(hs.join(' '), 38); }
    // Claude (Primal playtest), 2026-12-12: field labels ("**Premise.**") leaked into the story as "Premise. Every spring...".
    /* Grok (Builder), 2026-12-24 (polish): also strip Read-aloud. and section labels, plus GM/XP-math notes. */
    let t = raw.replace(/\*\*(?:Premise|Hooks?|Setting|Overview|Summary|Background|Read-aloud|Setup|Encounter|Development|Conclusion|Outcome|Aftermath)[.:]\*\*\s*/gi, '').replace(/^\s*Read-aloud[.:]\s*/gmi, '').split(/The truth\s*:/i)[0].split(/\b(?:GM note|For the GM|Don't tell|Do not tell)\b/i)[0];
    // Claude (Primal playtest), 2026-12-12: cutting at "the truth:" left half a sentence ("At midnight, Ash reveals")
    // that ran into the next line ("Ash reveals This calls for a strength check"). Drop the unfinished sentence.
    if (t.length < raw.length) t = t.replace(/[^.!?\n]*$/, '');
    const lines = t.split('\n').filter(line => {
      const s = line.trim();
      if (!s) return false;
      if (/^(KV|HP|ABIL|SUB|LORE|IMG|TITLE|#{1,6}\s)/.test(s)) return false;
      if (/^\|/.test(s)) return false;
      if (/^\*\*(?:Levels?|Duration)\b/i.test(s)) return false; // Claude (Primal playtest), 2026-12-12
      if (/^[-*]\s+\*\*(?:Lair Actions|Regional Effects)/i.test(s)) return false;
      if (/A short adventure for|characters should reach|ready for the/i.test(s)) return false;
      return true;
    });
    const quote = lines.filter(l => /^>/.test(l.trim())).map(l => l.replace(/^>\s?/, ''));
    const flavor = (quote.length ? quote : lines.filter(l => !/^[-*\d]/.test(l.trim()))).join(' ');
    let clean = prose(flavor || lines.join(' '), 200);
    // Claude (Primal playtest), 2026-12-12: also drop encounter stat lines ("Two Thunder Wolves (CR 1, 200 XP each).")
    const sents = clean.split(/(?<=[.!?])\s+/).filter(s => s && !/DC\s+\d+|saving throw|to hit|stat block|\(CR \d|XP each|\d+ XP\b|Adjusted XP|Creature XP|Total XP|Encounter XP|XP budget|XP threshold|Lair Actions|Regional Effects|KV |\bthe GM\b|\bGMs?\b|one or two sessions|into the campaign|^Read-aloud[.:]/i.test(s)); // Claude (Primal playtest), 2026-12-12: GM-facing lines ("Events are set-piece adventures the GM can drop...") read out to players
    /* Claude, 2026-12-12 (playtest): GM-facing lines reached players ("Let them choose where to go; each location gives a
       clue.", "If the characters return the core, the power comes back on", "(use Collective Convert statistics, with 22
       hit points)"). Drop instructions and spoilers, and speak to the party as "you". */
    /* Claude Duet, 2026-12-19 (playtest): "Choose or roll." (a note to the GM about a table) reached players. */
    /* Grok (Builder), 2026-12-24 (polish batch 4): also strip tactical, morale, XP-multiplier and dual-outcome ("either ... or ...") GM lines. */
    const forPlayers = s => !/^\s*(?:choose|pick|roll)(?: one)?(?: or (?:choose|pick|roll))?(?: (?:one|below|a result))?[.!:]?\s*$|\b(?:choose or roll|roll or choose|roll on (?:the|this) table)\b/i.test(s) && !/\b(let them|let the (?:players|characters|party)|threshold|(?:easy|medium|hard|deadly) encounter|\d+(?:st|nd|rd|th)-level characters|the players|if the (?:characters|party|players)|when the (?:characters|party|players)|unless the (?:characters|party)|should the (?:characters|party)|the GM|the DM|game master|statistics|hit points\)|for their own reasons|each location gives|a clue|award|experience points|XP\b|run this|this encounter|this adventure|this scene|multiplier|×\s*\d+(?:\.\d+)?|morale|tactics|do not chase|don't chase|fight(?:s)? to the death|breaks? and runs?|flees? if|retreats? if|if reduced to|when reduced to|focuses? on|targets? the)\b/i.test(s) && !/\beither\b[^.!?]+\bor\b/i.test(s);
    const toYou = s => s.replace(/\([^)]*\bstatistics\b[^)]*\)\s*/gi, '').replace(/\bthe characters'/gi, 'your').replace(/\bthe characters\b/gi, 'you').replace(/(^|[.!?]["”’)]?\s+)(you|your)\b/g, (m, a, w) => a + w[0].toUpperCase() + w.slice(1)) /* Claude Duet, 2026-12-14: "Saltwind. your crew takes the job" */.replace(/\byou (is|was|has)\b/g, (m, v) => 'you ' + ({ is: 'are', was: 'were', has: 'have' })[v]);
    const pool = sents.length ? sents : clean.split(/(?<=[.!?])\s+/);
    /* Claude Duet, 2026-12-22 (playtest round 8): "Wire is a frightened young man ... (use Collective Convert statistics, with 22 hit
       points)." was dropped whole for its GM note, so the scene opened on "He isn't a villain" with nobody named. Drop only the note. */
    const shown = pool.map(s => s.replace(/\s*\([^)]*\bstatistics\b[^)]*\)/gi, '')).filter(forPlayers).map(toYou);
    /* Grok (Builder), 2026-12-24 (polish batch 4): return '' instead of falling back to unfiltered GM text. */
    if (!shown.length) return '';
    const take = shown.slice(0, n || 2).join(' ');
    // Claude, 2026-12-12 (playtest): taking only the first sentence of a quoted speech left it open ("Gate's open. Scrapjackal closes in.").
    let said1 = words(take, (n || 2) * 28);
    /* Claude Duet, 2026-12-19 (playtest): a cut sentence ran into the next line ("It's… Glitch Rat 1 and Glitch Rat 2 close in"). End on the last whole sentence. */
    if (/…$/.test(said1)) { const cut = said1.slice(0, -1).match(/^.*[.!?]["”’)]?(?=\s)/); if (cut && cut[0].length >= 20) said1 = cut[0]; else { const c2 = said1.slice(0, -1).replace(/\s*\([^)]*$/, ''); if (c2.length >= 20 && c2.length < said1.length - 1) said1 = c2.replace(/[,;:\s]+$/, '') + '.'; } }
    if ((said1.match(/"/g) || []).length % 2) said1 += '"';
    if ((said1.match(/“/g) || []).length > (said1.match(/”/g) || []).length) said1 += '”';
    return said1;
  }
  function ruleSentence(text) {
    const raw = String(text || '');
    // Claude (Primal playtest), 2026-12-12: "Constitution save DC 13 or poisoned" read as an "or poisoned check", and
    // "DC 14 Wisdom (Survival) check" was missed. Only a real ability or skill counts now, in either word order.
    const AB = 'Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma';
    const SKL = 'Acrobatics|Athletics|Animal Handling|Arcana|Deception|History|Insight|Intimidation|Investigation|Medicine|Nature|Perception|Performance|Persuasion|Religion|Sleight of Hand|Stealth|Survival';
    const found = [];
    const pa = new RegExp('DC\\s+(\\d+)\\s+(?:(' + AB + ')\\s*)?(?:\\((' + SKL + ')\\)\\s*|(' + SKL + ')\\s+)?(check|save|saving throw)', 'i');
    const pb = new RegExp('\\b(' + AB + ')\\s*(?:\\((' + SKL + ')\\)\\s*)?(check|save|saving throw)s?,?\\s*\\(?DC\\s+(\\d+)', 'i');
    let ma = raw.match(pa), mb = raw.match(pb);
    if (ma && !(ma[2] || ma[3] || ma[4])) ma = null;
    if (ma) found.push({ index: ma.index, len: ma[0].length, dc: +ma[1], ab: ma[2], sk: ma[3] || ma[4], kind: ma[5] });
    if (mb) found.push({ index: mb.index, len: mb[0].length, dc: +mb[4], ab: mb[1], sk: mb[2], kind: mb[3] });
    if (!found.length) return null;
    found.sort((a, b) => a.index - b.index);
    const F = found[0], cap = x => x.replace(/\b\w/g, c => c.toUpperCase());
    const m = { index: F.index, 0: raw.substr(F.index, F.len), 1: F.dc, 2: F.sk ? cap(F.sk.toLowerCase()) : cap(F.ab.toLowerCase()) };
    const idx = m.index;
    const start = Math.max(raw.lastIndexOf('.', idx), raw.lastIndexOf('\n', idx));
    let end = raw.indexOf('.', idx + m[0].length);
    if (end < 0) end = Math.min(raw.length, idx + 180);
    let sentence = prose(raw.slice(start + 1, end + 1), 40);
    if (sentence.split(' ').length < 14 && end > 0) {
      const nxt = raw.slice(end + 1).split(/(?<=[.!?])\s+/)[0] || '';
      if (nxt && !/^(Level up|What's next)/i.test(nxt)) sentence = words(sentence + ' ' + prose(nxt, 30), 40);
    }
    const skill = String(m[2]).replace(/\s+/g, ' ').trim();
    const save = /save|saving/i.test(F.kind) && !F.sk;
    return { dc: +m[1], roll: skill + (save ? ' save' : ' check'), sentence };
  }
  function gearRows(text) {
    const out = [];
    for (const line of String(text || '').split('\n')) {
      if (!/^\s*\|/.test(line)) continue;
      const cells = line.split('|').map(s => s.trim()).filter(Boolean);
      if (cells.length < 2) continue;
      if (/^(item|implant|d\d+|cost|effect)$/i.test(cells[0])) continue;
      out.push({ name: cells[0].replace(/\*\*/g, ''), effect: shortDesc((cells[cells.length - 1] || '').replace(/\*\*/g, ''), 150) });
    }
    return out;
  }
  function rarityKey(meta) {
    const s = String(meta || '').toLowerCase();
    if (s.includes('legendary') || s.includes('artifact')) return 'legendary';
    if (s.includes('very rare')) return 'veryrare';
    if (s.includes('uncommon')) return 'uncommon';
    if (s.includes('rare')) return 'rare';
    return '';
  }
  function parseItems(book) {
    const items = { weapon: { uncommon: [], rare: [], veryrare: [], legendary: [] }, wondrous: { uncommon: [], rare: [], veryrare: [], legendary: [] }, relic: [] };
    let relic = false;
    for (const sec of book || []) {
      if (sec.c !== 'Magic Items' && !/Old World Tech|Spirit Artifacts|Surge Mutations/.test(sec.c + ' ' + sec.s)) continue;
      relic = /Divine Relics/.test(sec.s);
      for (const line of String(sec.x || '').split('\n')) {
        if (/^##\s+Divine Relics/.test(line)) relic = true;
        else if (/^##\s+/.test(line)) relic = false;
        const m = line.match(/^\*\*([^*]+)\*\*\s+[—-]\s+\*([^*]+)\*\.?\s*(.*)$/);
        if (!m) continue;
        const rar = rarityKey(m[2]);
        if (!rar) continue;
        const kind = /weapon/i.test(m[2]) ? 'weapon' : 'wondrous';
        const stat = shortDesc(prose(m[3], 400), 400); // Claude Duet, 2026-12-22 (playtest round 8): 150 kept "Glowstick Mace"'s flavour line and lost the rules sentence after it; itemLine fits the line
        const row = { name: m[1].trim(), stat, rarity: rar, relic };
        if (relic) items.relic.push(row);
        else if (items[kind][rar]) items[kind][rar].push(row);
      }
    }
    return items;
  }
  function cleanDice(s) {
    const m = String(s || '').replace(/−/g, '-').match(/(\d+)\s*d\s*(\d+)(?:\s*([+-])\s*(\d+))?/i);
    if (!m) return '';
    return m[1] + 'd' + m[2] + (m[4] ? m[3] + m[4] : '');
  }
  function realmLevel(n) {
    n = +n || 1;
    return n <= 1 ? 1 : n * 2 - 1;
  }
  function actionGate(text) {
    const t = String(text || '');
    let minLevel = 0, maxLevel = 0, summonCR = 0;
    const lower = t.match(/(\d+)(?:st|nd|rd|th)\s+level\s+or\s+lower/i);
    if (lower) maxLevel = +lower[1];
    const higher = t.match(/(\d+)(?:st|nd|rd|th)\s+level\s+or\s+higher/i);
    if (higher) minLevel = +higher[1];
    const realm = t.match(/(\d+)(?:st|nd|rd|th)\s+realm\s+or\s+higher/i);
    if (realm) {
      const lv = realmLevel(+realm[1]);
      if (/isn'?t|not a|unless/i.test(t)) maxLevel = maxLevel || Math.max(1, lv - 1);
      else minLevel = minLevel || lv;
    }
    const cr = t.match(/\bCR\s+(\d+\s*\/\s*\d+|\d+(?:\.\d+)?)/i);
    if (cr) summonCR = crNum(cr[1]);
    return { minLevel, maxLevel, summonCR, summonMax: /CR\s+[\d./]+\s+or\s+lower/i.test(t) };
  }
  function challengeOf(book, godName) {
    const n = normName(godName);
    if (!n) return 0;
    for (const s of book || []) {
      if (!/KV Challenge/.test(s.x || '')) continue;
      const name = normName(String(s.s || '').replace(/^\d+\.\s*/, ''));
      if (name === n) return crNum((s.x.match(/KV Challenge \| ([^\n]+)/) || [])[1] || '');
    }
    return 0;
  }
  function parseLairBlock(text, dc) {
    const src = String(text || '');
    const chunk = (src.split(/Regional Effects/)[0].split(/Lair Actions/)[1] || '');
    const actions = [];
    const bookDC = dc || 13;
    for (const line of chunk.split('\n')) {
      const t = line.replace(/^[\s>*-]+/, '').replace(/\*\*/g, '').trim();
      if (t.length < 16 || /^Lair Actions/.test(t)) continue;
      const saveM = t.match(/\(([A-Za-z]+)\)|\b(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)\b/i);
      const ability = saveM ? (saveM[1] || saveM[2]) : '';
      const needsSave = /save|succeed/i.test(t) && ability;
      const harmful = /\bdamage\b|\b(take|takes|taking)\b/i.test(t);
      const dmgM = harmful ? (t.match(/\(([^)]*\d+d\d+[^)]*)\)/) || t.match(/(\d+d\d+(?:\s*[+-]\s*\d+)?)/)) : null;
      const dmg = dmgM ? cleanDice(dmgM[1] || '') : '';
      const condM = t.match(/\b(stunned|prone|poisoned|restrained|blinded|frightened|paralyzed|unconscious|petrified|deafened)\b/i);
      actions.push({
        text: t,
        bookText: t,
        summary: blurb(t, 1),
        save: needsSave ? ability[0].toUpperCase() + ability.slice(1).toLowerCase() + ' save' : '',
        dc: bookDC,
        bookDC,
        dmg,
        bookDmg: dmg,
        half: /half/i.test(t),
        condition: /exhaustion/i.test(t) ? 'exhaustion' : (condM ? condM[1].toLowerCase() : ''),
        gate: actionGate(t)
      });
    }
    return actions;
  }
  function parseLairs(book) {
    const out = [];
    for (const s of book || []) {
      if (s.c !== 'Divine Lairs') continue;
      const m = String(s.s || '').match(/^(.+?)\s+[—-]\s+(.+?)\s+\(DC\s+(\d+)\)/);
      if (!m) continue;
      const actions = parseLairBlock(s.x, +m[3]);
      if (actions.length) out.push({
        god: m[1].trim(), place: m[2].trim(), dc: +m[3], bookDC: +m[3],
        writtenCR: challengeOf(book, m[1].trim()), actions
      });
    }
    return out;
  }
  // 5e (2014) save: 8 + proficiency + a small bonus from the book's DC.
  // A god's Challenge rating is the level the lair is written for; at that
  // level (never past 17, since the books' gods sit above 20) the book's DC stands.
  function fullEffectLevel(lair) {
    const cr = lair && +lair.writtenCR || 0;
    if (cr >= 1) return Math.min(17, Math.max(1, Math.round(cr)));
    return 17;
  }
  function lairTierBonus(bookDC) {
    const dc = +bookDC || 13;
    if (dc >= 25) return 3;
    if (dc >= 23) return 2;
    return 1;
  }
  function scaledSaveDC(bookDC, level, lair) {
    const lv = Math.max(1, Math.min(20, Math.round(+level || 1)));
    const book = Math.max(10, +bookDC || 13);
    const fullAt = fullEffectLevel(lair);
    if (lv >= fullAt) return book;
    const scaled = 8 + prof(lv) + lairTierBonus(book);
    const rampFrom = Math.max(13, fullAt - 4);
    if (lv >= rampFrom && scaled < book) {
      const t = (lv - (rampFrom - 1)) / (fullAt - (rampFrom - 1));
      return Math.min(book, Math.round(scaled + (book - scaled) * Math.min(1, t) * 0.55));
    }
    return Math.min(book, scaled);
  }
  function scaleDice(expr, level, fullAt) {
    const lv = Math.max(1, Math.min(20, Math.round(+level || 1)));
    const cap = Math.max(1, fullAt || 17);
    const raw = String(expr || '').replace(/\s/g, '');
    const m = raw.match(/^(\d+)d(\d+)([+-]\d+)?$/i);
    if (!m) return String(expr || '');
    const n = +m[1], die = +m[2], flat = m[3] ? +m[3] : 0;
    const bare = n + 'd' + die + (flat ? (flat > 0 ? '+' : '') + flat : '');
    if (lv >= cap) return bare;
    if (lv <= 2) return '1d' + Math.min(die, 6);
    if (lv <= 4) return '1d' + Math.min(die, 8);
    const frac = lv <= 8 ? 0.5 : lv <= 12 ? 0.67 : (lv / cap);
    const nn = Math.max(1, Math.min(n, Math.round(n * frac)));
    const f = Math.round(flat * frac);
    return nn + 'd' + die + (f ? (f > 0 ? '+' : '') + f : '');
  }
  function crForParty(level) {
    const lv = Math.max(1, Math.round(+level || 1));
    if (lv <= 2) return 0.25;
    if (lv <= 4) return 0.5;
    if (lv <= 7) return 1;
    if (lv <= 10) return 2;
    if (lv <= 13) return 4;
    if (lv <= 16) return 6;
    return 8;
  }
  function crText(n) {
    if (n <= 0.25) return '1/4';
    if (n <= 0.5) return '1/2';
    return String(Math.max(1, Math.round(n)));
  }
  function scaledHit(book, level, fullAt) {
    const lv = Math.max(1, Math.min(20, Math.round(+level || 1)));
    const cap = fullAt || 17;
    const n = Math.abs(+book || 0);
    if (lv >= cap) return n;
    const low = prof(lv) + 2;
    const t = (lv - 1) / Math.max(1, cap - 1);
    return Math.min(n, Math.max(low, Math.round(low + (n - (prof(1) + 2)) * t)));
  }
  function diceAvg(expr) {
    const m = String(expr || '').replace(/\s/g, '').match(/^(\d+)d(\d+)([+-]\d+)?$/i);
    if (!m) return '';
    return String(Math.max(1, Math.floor(+m[1] * (+m[2] + 1) / 2 + (m[3] ? +m[3] : 0))));
  }
  function presentLairText(text, dc, bookDmg, dmg, fromCond, toCond, level, fullAt, summonCR, summonLabel) {
    let t = String(text || '');
    t = t.replace(/\b(\d+)\s*\((\d+\s*d\s*\d+(?:\s*[+-]\s*\d+)?)\)/gi, (all, avg, dice) => {
      const scaled = scaleDice(cleanDice(dice), level, fullAt);
      const show = diceAvg(scaled);
      return (show || avg) + ' (' + scaled + ')';
    });
    if (bookDmg && dmg) {
      const src = String(bookDmg).replace(/\s/g, '');
      const loose = src.replace(/([+-])/g, '\\s*$1\\s*');
      t = t.replace(new RegExp(loose, 'g'), dmg);
    }
    t = t.replace(/\bDC\s+\d+/gi, 'DC ' + dc);
    t = t.replace(/([+-])(\d+)\s+to hit/g, (a, s, num) => {
      const hit = scaledHit(+num, level, fullAt);
      return (s === '-' && hit ? '-' : '+') + hit + ' to hit';
    });
    if (fromCond && toCond && fromCond !== toCond) t = t.replace(new RegExp('\\b' + fromCond + '\\b', 'i'), toCond);
    if (summonLabel && summonCR) t = t.replace(/\bCR\s+\d+\s*\/\s*\d+|\bCR\s+\d+(?:\.\d+)?/i, 'CR ' + summonLabel);
    return t;
  }
  function scaleLairAction(act, lair, level) {
    if (!act) return null;
    const lv = Math.max(1, Math.min(20, Math.round(+level || (lair && lair.level) || 1)));
    const fullAt = fullEffectLevel(lair);
    const gate = act.gate || actionGate(act.bookText || act.text);
    if (gate.maxLevel && lv > gate.maxLevel) return null;
    if (gate.minLevel && lv < gate.minLevel) return null;
    const bookDmg = act.bookDmg || '';
    const pureSummon = !!(gate.summonCR && !act.save && !bookDmg && !act.condition);
    if (pureSummon && !gate.summonMax && lv + 4 < gate.summonCR) return null;
    const bookDC = act.bookDC || act.dc || (lair && (lair.bookDC || lair.dc)) || 13;
    const dc = scaledSaveDC(bookDC, lv, lair);
    const dmg = bookDmg ? scaleDice(bookDmg, lv, fullAt) : '';
    const bookCond = act.condition || '';
    let condition = bookCond;
    if (lv < 5 && /^(stunned|paralyzed|unconscious|petrified)$/.test(condition)) condition = 'prone';
    let summonLabel = '';
    if (gate.summonCR) {
      const fit = lv >= fullAt ? gate.summonCR : Math.min(gate.summonCR, crForParty(lv));
      if (fit + 0.01 < gate.summonCR) summonLabel = crText(fit);
    }
    const text = presentLairText(act.bookText || act.text, dc, bookDmg, dmg, bookCond, condition, lv, fullAt, gate.summonCR, summonLabel);
    let summary = blurb(text, 1);
    if (!summary || summary.length < 8) summary = words(text, 22);
    if (act.save && !new RegExp('DC\\s+' + dc + '\\b').test(summary)) {
      const extra = 'DC ' + dc + (dmg && summary.indexOf(dmg) < 0 ? ', ' + dmg : '');
      summary = summary.replace(/[.\s…]+$/, '') + ' (' + extra + ').';
    }
    return { text, summary, save: act.save || '', dc, dmg, half: !!act.half, condition, bookDC, bookDmg };
  }
  function bindLair(found, level) {
    if (!found) return null;
    const lv = Math.max(1, Math.min(20, Math.round(+(level == null ? found.level : level) || 1)));
    const bookDC = found.bookDC || found.dc || 13;
    return {
      god: found.god,
      place: found.place,
      bookDC,
      dc: scaledSaveDC(bookDC, lv, found),
      writtenCR: found.writtenCR || 0,
      level: lv,
      actions: found.actions
    };
  }
  function lairFor(cat, foe, text, level) {
    const lairs = (cat && cat.lairs) || [];
    const hay = ((foe && (foe.base || foe.name)) + ' ' + (text || '')).toLowerCase();
    const named = lairs.find(l => hay.includes(l.god.toLowerCase()) || hay.includes(l.place.toLowerCase()));
    if (named) return bindLair(named, level);
    if (/Lair Actions/.test(text || '')) {
      const actions = parseLairBlock(text, 14);
      if (actions.length) return bindLair({ god: (foe && foe.name) || 'the place', place: 'its lair', dc: 14, bookDC: 14, writtenCR: 0, actions }, level);
    }
    return null;
  }
  function parseEvents(book) {
    const out = [];
    for (const s of book || []) {
      if (s.c !== 'Events' || s.s === 'Events' || /Running a|How to|Rules for/.test(s.s)) continue;
      out.push({ name: s.s, text: blurb(s.x, 2) });
    }
    return out;
  }
  function parseFactions(book) {
    const skip = /^(Factions of the Wastes|Renown|Faction Relations|Faction Turns)$/;
    const out = [];
    for (const s of book || []) {
      if (s.c !== 'Factions of the Wastes' || skip.test(s.s)) continue;
      const x = s.x || '';
      const hooks = [];
      for (const line of x.split('\n')) {
        const h = line.match(/^\|\s*\d+\s*\|\s*(.+)$/);
        if (h && /Hook/.test(x.slice(Math.max(0, x.indexOf(line) - 80), x.indexOf(line)))) hooks.push(h[1].replace(/\*\*/g, '').trim());
      }
      out.push({
        name: s.s,
        agenda: ((x.match(/KV Agenda \| ([^\n]+)/) || [])[1] || '').trim(),
        home: ((x.match(/KV Headquarters \| ([^\n]+)/) || [])[1] || '').trim(),
        enemies: ((x.match(/KV Enemies \| ([^\n]+)/) || [])[1] || '').trim(),
        goals: blurb((x.split(/\*\*Goals\.\*\*/)[1] || '').split(/\n## |\n\*\*/)[0], 1),
        hook: hooks[0] || ''
      });
    }
    return out;
  }
  function parseSettlements(book) {
    const sec = (book || []).find(s => s.s === 'New Settlements');
    if (!sec) return [];
    return sec.x.split(/^### /m).slice(1).map(p => {
      const name = p.split('\n')[0].trim();
      const region = ((p.match(/KV Region \| ([^\n]+)/) || [])[1] || '').trim();
      const trouble = ((p.match(/\*\*Trouble\.\*\*\s*([^\n]+)/) || [])[1] || '').trim();
      const described = ((p.match(/\*\*Description\.\*\*\s*([^\n]+)/) || [])[1] || '').trim();
      const desc = (described.split(/(?<=[.!?])\s+/)[0] || '').trim();
      return { name, region, trouble: words(trouble, 22), desc: desc || blurb(p, 1) };
    }).filter(s => s.name);
  }
  function parseGods(book) {
    const out = [];
    for (const s of book || []) {
      if (!/Ascendant|Sovereign|Heavenly Lord/.test(s.c)) continue;
      if (!/KV Challenge/.test(s.x || '')) continue;
      const name = String(s.s || '').replace(/^\d+\.\s*/, '').trim();
      const title = ((s.x.match(/^SUB (.+)$/m) || [])[1] || '').trim();
      const align = ((s.x.match(/KV Challenge \| [^\n]*—\s*([^\n]+)/) || [])[1] || '').trim();
      const domains = ((s.x.match(/KV Domains \| ([^\n]+)/) || [])[1] || '').trim();
      const lore = blurb(s.x, 1);
      if (name) out.push({ name, title, align, domains, lore });
    }
    return out;
  }
  function parseQuestHooks(book) {
    const quests = [];
    const rumors = [];
    for (const s of book || []) {
      const title = String(s.s || '').trim();
      const x = s.x || '';
      const chapter = String(s.c || '');
      if (/Rumor Table/i.test(title)) {
        for (const line of x.split('\n')) {
          const h = line.match(/^\|\s*(\d+)\s*\|\s*(.+?)\s*\|?\s*$/);
          if (h && +h[1] >= 1 && +h[1] <= 20) rumors.push({ n: +h[1], text: h[2].replace(/\*\*/g, '').trim() });
        }
        continue;
      }
      if (!/Side Quest|Quest Line/i.test(chapter)) continue;
      if (!/\*\*Hook\.\*\*/.test(x)) continue;
      const level = ((x.match(/\*\*Level\.\*\*\s*([^\n]+)/) || [])[1] || '').trim();
      const giver = ((x.match(/\*\*Quest giver\.\*\*\s*([^\n]+)/) || [])[1] || '').trim();
      const hook = ((x.match(/\*\*Hook\.\*\*\s*([^\n]+)/) || [])[1] || '').trim();
      /* Claude Duet, 2026-12-30 (tester 3, entry 68): the notice's pay ("**Gold.** Dot pays 60 gp ...") was never paid. */
      const payM = (x.match(/\*\*Gold\.\*\*[^\n]*?(\d[\d,]*)\s*gp/) || [])[1];
      const pay = payM ? +payM.replace(/,/g, '') : 0;
      if (title && hook) quests.push({ title, level, giver, hook, chapter, pay });
    }
    return { quests, rumors };
  }
  /* ---------- Starter towns, local maps, travel and hidden maps (Grok, 2026-12-09) ----------
     Content lives in books/src (Starter Town, Local Map and Travel Encounters chapters of each
     GM book: TG/PG Classic, RM/SE Ascension, GS/TK Dungeon Dive). Nothing here is rewritten. */
  const MODE_ALIAS = { core: 'CORE', classic: 'CORE', asc: 'ASC', ascension: 'ASC', dive: 'DIVE', 'dungeon dive': 'DIVE' };
  const PLAYER_BOOK = { T: { CORE: 'TP', ASC: 'HH', DIVE: 'GD' }, P: { CORE: 'PP', ASC: 'CC', DIVE: 'TN' } };
  function normMode(m) { const k = String(m || 'CORE'); return MODE_ALIAS[k.toLowerCase()] || (['CORE', 'ASC', 'DIVE'].includes(k) ? k : 'CORE'); }
  function normWorld(w) { return /^p/i.test(String(w || 'T')) ? 'P' : 'T'; }
  const EASY_T = [0, 25, 50, 75, 125, 250, 300, 350, 450, 550, 600, 800, 1000, 1100, 1250, 1400, 1600, 2000, 2100, 2400, 2800];
  const HARD_T = [0, 75, 150, 225, 375, 750, 900, 1100, 1400, 1600, 1900, 2400, 3000, 3400, 3800, 4300, 4800, 5900, 6300, 7300, 8500];
  const DEADLY_T = [0, 100, 200, 400, 500, 1100, 1400, 1700, 2100, 2400, 2800, 3600, 4500, 5100, 5700, 6400, 7200, 8800, 9500, 10900, 12700];
  /* Hidden-map treasure cap: the Challenge 0-4 hoard (2d6 x 10 gp coins, 1d4 fuel cells or spirit stones,
     and at most 1d4 stim-packs with a gas mask), the same tier rollHoard uses below CR 5. */
  const MAP_BUDGET = { coins: 120 + 40, goods: 4 * 50 + 30, total: 160 + 230 };
  const TRAVEL_BASE = { road: 19, open: 18, wild: 17, deep: 16, floor: 18 };
  const TRAVEL_TILT = { road: 0.75, open: 0.9, wild: 1, deep: 1.1, floor: 1 };
  function threshold(table, level, size) { return (table[Math.max(1, Math.min(20, level | 0))] || 0) * Math.max(1, size | 0); }
  function difficultyOf(adj, level, size) {
    if (adj >= threshold(DEADLY_T, level, size)) return 'deadly';
    if (adj >= threshold(HARD_T, level, size)) return 'hard';
    if (adj >= threshold(MED_XP, level, size)) return 'medium';
    if (adj >= threshold(EASY_T, level, size)) return 'easy';
    return 'trivial';
  }
  function priceGp(s) {
    const m = String(s || '').match(/(\d[\d,]*(?:\.\d+)?)\s*(pp|gp|sp|cp)\b/i);
    if (!m) return null;
    const n = +m[1].replace(/,/g, '');
    return n * ({ pp: 10, gp: 1, sp: 0.1, cp: 0.01 }[m[2].toLowerCase()]);
  }
  function partyOf(party) {
    if (Array.isArray(party)) {
      const cs = party.filter(Boolean);
      const lv = cs.length ? Math.round(cs.reduce((a, c) => a + (+c.level || 1), 0) / cs.length) : 1;
      return { level: Math.max(1, lv), size: Math.max(1, cs.length), names: cs.map(c => c.name).filter(Boolean) };
    }
    const p = party || {};
    return { level: Math.max(1, +p.level || 1), size: Math.max(1, +p.size || 1), names: p.names || [] };
  }
  function kvOf(x, key) { return ((String(x || '').match(new RegExp('^KV ' + key + ' \\| ([^\\n]+)', 'm')) || [])[1] || '').trim(); }
  function boldOf(x, key) { return ((String(x || '').match(new RegExp('\\*\\*' + key + '\\.\\*\\*\\s*([^\\n]+)')) || [])[1] || '').trim(); }
  function subsOf(x) {
    const parts = String(x || '').split(/\n### /);
    const out = { _head: parts[0] };
    parts.slice(1).forEach(p => { const nl = p.indexOf('\n'); out[(nl < 0 ? p : p.slice(0, nl)).trim()] = nl < 0 ? '' : p.slice(nl + 1); });
    return out;
  }
  function bullets(text) { return String(text || '').split('\n').filter(l => /^- /.test(l)).map(l => l.slice(2).trim()); }
  function parseStarterTownSec(sec) {
    const x = sec.x || '';
    const subs = subsOf(x);
    const read = boldOf(x, 'Read-aloud');
    const rows = (text, re) => bullets(text).map(l => l.match(re)).filter(Boolean);
    const shops = [];
    let cur = null;
    for (const line of String(subs.Shops || '').split('\n')) {
      const h = line.match(/^\*\*(.+?)\*\* \((.+?)\)\s*$/);
      if (h) { cur = { id: normName(h[1]).replace(/ /g, '-'), name: h[1], keeper: h[2], items: [] }; shops.push(cur); continue; }
      const r = line.match(/^\| (.+?) \| (.+?)\s*$/);
      if (r && cur && r[1] !== 'Item') cur.items.push({ name: r[1].trim(), price: r[2].trim(), gp: priceGp(r[2]) });
    }
    /* Grok (Builder), 2026-12-24 (polish): ensure every Dive Lobby shop stocks torches and rations so players can restock after Floor 2. */
    /* Grok (Builder), 2026-12-26 (hand-played run 3): only towns named Lobby or Gate Hall got torches, so the Green Room and the
       Loading Dock sold none ("Nobody in The Green Room sells torches"), and later floor Lobbies reuse the starting area's shops. */
    if (shops.length && (/lobby|gate hall/i.test(String(sec.s || '')) || /dungeon dive/i.test(kvOf(x, 'Mode')))) {
      const s0 = shops[0];
      if (!s0.items.some(i => /torch/i.test(i.name))) s0.items.push({ name: 'Torch (×10)', price: '1 gp', gp: 1 });
      if (!s0.items.some(i => /ration/i.test(i.name))) s0.items.push({ name: 'Rations (1 day)', price: '5 sp', gp: 0.5 });
    }
    const town = {
      id: kvOf(x, 'Id'), name: sec.s, mode: kvOf(x, 'Mode'), levels: kvOf(x, 'Levels'), region: kvOf(x, 'Region'),
      /* Claude Duet, 2026-12-19 (starting areas): climate (cold, hot, wet, temperate, indoor) for packing, what the place
         draws ("classes; peoples; backgrounds") for the weighted roll, and its opening adventures. */
      climate: kvOf(x, 'Climate') || 'temperate', draws: kvOf(x, 'Draws').split(';').map(p => p.split(',').map(s => s.trim()).filter(Boolean)),
      opening: kvOf(x, 'Opening').split(';').map(s => s.trim()).filter(Boolean),
      intro: read, desc: (read.split(/(?<=[.!?])\s+/)[0] || read).trim(),
      safe: boldOf(x, 'Safe zone'), merchants: boldOf(x, 'Merchants').replace(/\.$/, ''), trouble: boldOf(x, 'Trouble'),
      safeZone: true,
      locations: rows(subs.Locations, /^\*\*(.+?)\*\* \((.+?)\) — (.+)$/).map(m => ({ name: m[1], type: m[2], text: m[3] })),
      shops,
      npcs: rows(subs.People, /^\*\*(.+?)\*\* — (.+?) Hook: (.+)$/).map(m => ({ name: m[1], role: m[2], hook: m[3] })),
      board: rows(subs['Quest Board'], /^\*\*(.+?)\*\* — (.+)$/).map(m => ({ title: m[1], pitch: m[2] })),
      rumors: bullets(subs.Rumors),
      exits: rows(subs.Exits, /^\*\*(.+?)\*\* — (.+)$/).map(m => ({ name: m[1], text: m[2] }))
    };
    town.promptLine = 'STARTER TOWN: ' + town.name + '. ' + town.desc + ' Merchants: ' + (town.merchants || 'a trader') + '. Trouble: ' + (town.trouble || 'none known');
    return town;
  }
  function parseLootPiece(piece) {
    const p = String(piece || '').trim();
    let m = p.match(/^(\d[\d,]*)\s*gp$/i);
    if (m) { const n = +m[1].replace(/,/g, ''); return { kind: 'coin', name: 'gp', qty: n, each: 1, gp: n, row: n + ' gp' }; }
    m = p.match(/^(?:(\d+)\s*[×x]\s*)?(.+?)\s*\((\d[\d,]*)\s*gp(?:\s*each)?\)$/);
    if (!m) return null;
    const qty = +(m[1] || 1), name = m[2].trim(), each = +m[3].replace(/,/g, '');
    const cell = /fuel cell|spirit stone/i.test(name);
    const plural = /(moss|resin|thread|paper|salve)$/i.test(name) ? 'portions of ' + name.toLowerCase()
      : /s$/i.test(name) ? name.toLowerCase() : name.toLowerCase() + 's';
    const row = qty > 1 ? qty + ' ' + plural : (cell ? '1 ' + name : name);
    return { kind: cell ? 'cell' : 'good', name, qty, each, gp: qty * each, row };
  }
  function parseHiddenMap(text) {
    const spots = [];
    for (const line of String(text || '').split('\n')) {
      const m = line.match(/^\| (.+?) \| (\d+) \| (.+?) \| (.+)$/);
      if (!m || m[1] === 'Spot') continue;
      const items = m[4].split(';').map(parseLootPiece).filter(Boolean);
      const ab = m[3].match(/^(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)(?: \(([^)]+)\))?\s*(.*)$/);
      spots.push({
        name: m[1].trim(), dc: +m[2], check: m[3].trim(), ability: ab ? ab[1] : '', skill: ab && ab[2] || '', task: ab ? ab[3] : '',
        items, rows: items.map(i => i.row),
        value: items.reduce((a, i) => a + i.gp, 0),
        coins: items.filter(i => i.kind !== 'good').reduce((a, i) => a + i.gp, 0),
        goods: items.filter(i => i.kind === 'good').reduce((a, i) => a + i.gp, 0)
      });
    }
    return spots;
  }
  function parseAreas(book) {
    const out = [];
    for (const s of book || []) {
      if (!/^Local Map/.test(s.c || '') || s.s === s.c) continue;
      const x = s.x || '';
      const subs = subsOf(x);
      const hmKey = Object.keys(subs).find(k => /^Hidden Map:/.test(k));
      const lv = kvOf(x, 'Levels').match(/(\d+)\D+(\d+)/) || [];
      const dist = kvOf(x, 'Distance').match(/(\d+)\s*(hour|day)/i) || [];
      out.push({
        id: kvOf(x, 'Id'), name: s.s, hours: dist[1] ? +dist[1] * (/day/i.test(dist[2]) ? 8 : 1) : 1,
        distance: kvOf(x, 'Distance'), terrain: kvOf(x, 'Terrain'), travel: kvOf(x, 'Travel') || 'wild',
        band: [+lv[1] || 1, +lv[2] || +lv[1] || 1],
        enemies: kvOf(x, 'Enemies').split(';').map(e => e.trim().match(/^(\d+)\s+(.+)$/)).filter(Boolean).map(m => ({ count: +m[1], name: m[2].trim() })),
        boss: kvOf(x, 'Boss'), desc: boldOf(x, 'Description'), bossNote: boldOf(x, 'Boss'),
        hiddenMap: hmKey ? { name: hmKey.replace(/^Hidden Map:\s*/, ''), spots: parseHiddenMap(subs[hmKey]) } : null
      });
    }
    return out;
  }
  function parseTravelBook(book) {
    const t = { base: Object.assign({}, TRAVEL_BASE), table: [] };
    for (const s of book || []) {
      if (!/^Travel Encounters/.test(s.c || '') || s.s === s.c) continue;
      for (const line of String(s.x || '').split('\n')) {
        let m = line.match(/^\| (Road|Open|Wild|Deep|Floor) \| (\d+)\+ \|/);
        if (m) { t.base[m[1].toLowerCase()] = +m[2]; continue; }
        m = line.match(/^\| (\d+) \| (combat|trader|rumor|weather|omen|discovery) \| (.+?) \| (.+?) \| (.+?)\s*$/);
        if (!m) continue;
        const e = { n: +m[1], type: m[2], title: m[3], text: m[4], detail: m[5] };
        const foes = m[5].match(/^foes: (.+)$/);
        if (foes) e.foes = foes[1].split(',').map(f => f.trim()).filter(Boolean);
        const chk = m[5].match(/DC (\d+) (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)(?: \(([^)]+)\))?/);
        if (chk) e.check = { dc: +chk[1], ability: chk[2], skill: chk[3] || '' };
        const fnd = m[5].match(/find: (\d+) gp/);
        if (fnd) e.findGp = +fnd[1];
        if (/rest:/.test(m[5])) e.rest = true;
        if (/trade:/.test(m[5])) e.trade = true;
        t.table.push(e);
      }
    }
    return t;
  }
  async function geoBooks(world, mode) {
    const keys = [GM[world][mode], GM[world].CORE].filter((k, i, a) => k && a.indexOf(k) === i);
    const out = {};
    for (const k of keys) { try { out[k] = await loadBook(k); } catch (e) { out[k] = []; } }
    return { keys, books: out };
  }
  async function geo(world, mode) {
    world = normWorld(world); mode = normMode(mode);
    const ck = 'geo:' + world + mode;
    if (cache[ck]) return pickTown(cache[ck]);
    const gb = await geoBooks(world, mode);
    const own = gb.books[GM[world][mode]] || [];
    /* Claude Duet, 2026-12-19 (Jonathan: "Make multiple starting areas that is randomized"): every Starter Town section is a
       starting area. towns[0] is the book's hub; the page rolls one per game and names it in a START AREA line. */
    const towns = own.map(s => /^Starter Town/.test(s.c || '') && s.s !== s.c ? parseStarterTownSec(s) : null).filter(Boolean);
    const town = towns[0] || null;
    const areas = parseAreas(own);
    let travel = parseTravelBook(own);
    if (!travel.table.length) travel = parseTravelBook(gb.books[GM[world].CORE] || []);
    let qbooks = own.concat(gb.books[GM[world].CORE] || []);
    try { qbooks = qbooks.concat(await loadBook(PLAYER_BOOK[world][mode])); } catch (e) {}
    const hooks = parseQuestHooks(qbooks);
    /* Grok (Builder), 2026-12-24 (polish batch 5): strip raw *...* markdown asterisks from quest board fields. */
    const stripMd = t => String(t || '').replace(/\*+([^*]+)\*+/g, '$1').trim();
    for (const tw of towns) {
      tw.board = tw.board.map(b => {
        const q = hooks.quests.find(x => x.title === b.title) || null;
        return Object.assign({}, b, { pitch: stripMd(b.pitch) }, q ? { level: q.level, giver: stripMd(q.giver), hook: stripMd(q.hook), chapter: q.chapter, pay: q.pay || 0 } : {});
      });
    }
    /* Grok (Builder), 2026-12-22: the 12 hunting side quests (books/src/c_g06_hunt_quests.md, "Side Quests: Hunts on the Long
       Road") go on every Classic and Ascension starter town board of their age, so starterTown(...).board, the Quests tab and
       "Take the job: <title>" all find them. The Dive Lobbies keep their own boards. */
    if (mode !== 'DIVE') {
      const hunts = hooks.quests.filter(q => /Hunts (?:on the Long Road|of the Broken Seasons)/i.test(q.chapter || '')); /* Grok (Builder), 2026-12-24 (polish): the 12 Broken Seasons hunts too */
      for (const tw of towns) for (const q of hunts) {
        if (!tw.board.some(b => b.title === q.title)) tw.board.push({ title: q.title, pitch: stripMd(q.hook), level: q.level, giver: stripMd(q.giver), hook: stripMd(q.hook), chapter: q.chapter, hunt: true, pay: q.pay || 0 });
      }
    }
    const modeRumors = [];
    for (const k of gb.keys) {
      const sub = parseQuestHooks(gb.books[k] || []);
      sub.rumors.forEach(r => modeRumors.push(r.text));
    }
    try { parseQuestHooks(await loadBook(PLAYER_BOOK[world][mode])).rumors.forEach(r => modeRumors.push(r.text)); } catch (e) {}
    const g = { world, mode, town, towns, areas, allAreas: areas, travel, rumors: modeRumors, quests: hooks.quests };
    cache[ck] = g;
    return pickTown(g);
  }
  /* Claude Duet, 2026-12-19 (starting areas): the game's starting area is the town for shops, rumors, the quest board and
     travel. useTown(world, mode, id) is set from the page's START AREA line at the top of each turn; unknown ids keep the hub. */
  const CUR_TOWN = {};
  function townFind(towns, key) {
    const k = normName(key);
    return k ? (towns || []).find(t => t.id === key || normName(t.id) === k || normName(t.name) === k) || null : null;
  }
  function pickTown(g) {
    if (g.towns && g.towns.length) g.town = townFind(g.towns, CUR_TOWN[g.world + g.mode]) || g.towns[0];
    /* Grok (Builder), 2026-12-24 (polish): Reedwater Stilts is a wet marsh town; omit Frostfang Hold's snow/ice areas from its local map. */
    if (g.allAreas) {
      const wet = g.town && g.town.id === 'reedwater-stilts';
      const scoped = wet ? g.allAreas.filter(a => !/\b(ice|snow|frost)\b/i.test(a.terrain || '')) : g.allAreas;
      g.areas = scoped.length >= 4 ? scoped : g.allAreas;
    }
    return g;
  }
  function useTown(world, mode, id) { CUR_TOWN[normWorld(world) + normMode(mode)] = id || ''; }
  function startAreaOf(prompt) { return ((String(prompt || '').match(/^START AREA: ([a-z0-9-]+)/m) || [])[1] || ''); }
  function areaOf(g, id) {
    const n = normName(id);
    return (g.areas || []).find(a => a.id === id) || (g.areas || []).find(a => normName(a.name) === n) || null;
  }
  async function starterTown(world, mode, pick) {
    const g = await geo(world, mode);
    const t = (pick && townFind(g.towns, pick)) || g.town; /* Claude Duet, 2026-12-19: pick = a starting area's id */
    return t ? Object.assign({ world: g.world, bookMode: g.mode }, t) : null;
  }
  async function startTowns(world, mode) {
    const g = await geo(world, mode);
    return (g.towns || []).map(t => Object.assign({ world: g.world, bookMode: g.mode }, t));
  }
  function areaSummary(a, mons, level) {
    const lookup = nm => findNamed(mons, nm);
    const foes = a.enemies.map(e => { const m = lookup(e.name); return { name: e.name, count: e.count, cr: m ? m.eff : null, xp: m ? xpOf(m.eff) : null }; });
    const bm = lookup(a.boss);
    return Object.assign({}, a, { foes, bossInfo: bm ? { name: a.boss, cr: bm.eff, xp: xpOf(bm.eff), hp: bm.hp, ac: bm.ac } : { name: a.boss }, hiddenMap: undefined, hasHiddenMap: !!a.hiddenMap });
  }
  async function localMap(world, mode, party) {
    const g = await geo(world, mode);
    const mons = await bestiary(g.world, g.mode);
    const P = party ? partyOf(party) : null;
    const areas = g.areas.map(a => {
      const s = areaSummary(a, mons);
      if (P) s.fit = P.level < a.band[0] ? 'below' : P.level > a.band[1] ? 'above' : 'in';
      return s;
    }).sort((a, b) => a.hours - b.hours);
    return { world: g.world, mode: g.mode, town: g.town ? { id: g.town.id, name: g.town.name } : null, areas, travel: { base: g.travel.base, table: g.travel.table.map(e => ({ n: e.n, type: e.type, title: e.title })) } };
  }
  function rosterOf(a, mons) {
    const out = [];
    for (const e of a.enemies) { const m = findNamed(mons, e.name); if (m) out.push(m); }
    return out;
  }
  async function areaFight(world, mode, areaId, party, opts) {
    const g = await geo(world, mode);
    const a = areaOf(g, areaId);
    if (!a) return null;
    const P = partyOf(party);
    const mons = await bestiary(g.world, g.mode);
    const roster = rosterOf(a, mons);
    const solo = P.size <= 1;
    const tilt = g.mode === 'DIVE' ? diveTilt(1, 6) : 1;
    const bud = encounterBudget(P.level, P.size, solo, tilt);
    const boss = !!(opts && opts.boss);
    let pack = [];
    let weakened = false;
    if (boss) {
      const bm = findNamed(mons, a.boss);
      if (!bm) return null;
      const eff = bm.eff != null ? bm.eff : effCR(bm);
      const b0 = Object.assign({}, bm, { eff, base: bm.name, boss: true });
      const full = xpOf(eff);
      let hp = b0.hp;
      if (solo) hp = Math.min(hp, soloHpCap(P.level));
      const hard = bud * 1.5;
      if (full > hard) hp = Math.max(Math.ceil(b0.hp * 0.5), Math.ceil(Math.min(hp, b0.hp * hard / full)));
      weakened = hp < b0.hp;
      b0.hp = hp;
      pack = [b0];
      const minions = roster.filter(m => (m.eff != null ? m.eff : effCR(m)) <= eff / 2).sort((x, y) => (x.eff || 0) - (y.eff || 0));
      const mm = minions[0];
      if (mm && !solo) {
        const bossXp = full * (hp / bm.hp);
        for (let n = 1; n <= 3; n++) {
          const adj = (bossXp + n * xpOf(mm.eff)) * xpMult(1 + n);
          if (adj > bud * 1.4) break;
          pack = [b0].concat(Array.from({ length: n }, (_, i) => Object.assign({}, mm, { name: mm.name + ' ' + (i + 1), base: mm.name, eff: mm.eff })));
        }
      }
    } else {
      pack = pickEncounter(roster.length ? roster : mons, P.level, P.size, solo, tilt);
    }
    const raw = pack.reduce((s, m, i) => s + xpOf(m.eff != null ? m.eff : effCR(m)) * (m.boss && weakened ? (m.hp / (findNamed(mons, a.boss) || m).hp) : 1), 0);
    const adj = raw * xpMult(pack.length);
    return {
      area: a.id, areaName: a.name, boss, weakened, party: P,
      pack, foes: pack.map(m => ({ name: m.name, base: m.base || m.name, cr: m.eff, hp: m.hp, ac: m.ac })),
      xp: Math.round(raw), adjXp: Math.round(adj), difficulty: difficultyOf(adj, P.level, P.size),
      band: a.band, fit: P.level < a.band[0] ? 'below' : P.level > a.band[1] ? 'above' : 'in'
    };
  }
  async function travelLeg(world, mode, from, to, party, tools) {
    const g = await geo(world, mode);
    const P = partyOf(party);
    const isTown = x => !x || /^town$/i.test(x) || (g.town && (x === g.town.id || normName(x) === normName(g.town.name)));
    const fa = isTown(from) ? null : areaOf(g, from);
    const ta = isTown(to) ? null : areaOf(g, to);
    const res = { world: g.world, mode: g.mode, from: fa ? fa.id : 'town', to: ta ? ta.id : 'town', hours: 0, watches: 0, rolls: [], encounter: null, safe: false };
    if (!fa && !ta) { res.safe = true; res.note = 'Travel inside town is safe. No rolls.'; return res; }
    const wild = ta || fa;
    res.hours = fa && ta ? Math.max(1, Math.abs(fa.hours - ta.hours)) : wild.hours;
    res.watches = Math.max(1, Math.ceil(res.hours / 4));
    res.terrain = wild.travel;
    const base = (g.travel.base[wild.travel] || TRAVEL_BASE.wild) + (res.hours <= 2 ? 1 : 0);
    res.dc = base;
    for (let i = 1; i <= res.watches; i++) {
      const r = await dice(tools, '1d20', 'travel watch ' + i);
      const hit = r.total >= base;
      res.rolls.push({ watch: i, d20: r.total, dc: base, encounter: hit });
      if (hit) { res.encounter = await travelEncounter(g, wild, P, tools); break; }
    }
    return res;
  }
  async function travelEncounter(g, wild, P, tools) {
    const table = g.travel.table;
    if (!table.length) return null;
    const r = await dice(tools, '1d' + table.length, 'travel encounter');
    const e = table[Math.max(0, Math.min(table.length - 1, r.total - 1))];
    const out = { n: e.n, kind: e.type, title: e.title, text: e.text };
    if (e.type === 'combat') {
      const mons = await bestiary(g.world, g.mode);
      const roster = (e.foes || []).map(nm => findNamed(mons, nm)).filter(Boolean);
      const solo = P.size <= 1;
      const tilt = (TRAVEL_TILT[wild.travel] || 1) * (g.mode === 'DIVE' ? diveTilt(1, 6) : 1);
      let pack = pickEncounter(roster.length ? roster : mons, P.level, P.size, solo, tilt);
      let adj = 0;
      const rate = pk => { const rw = pk.reduce((s, m) => s + xpOf(m.eff != null ? m.eff : effCR(m)), 0); return Math.round(rw * xpMult(pk.length)); };
      adj = rate(pack);
      // never hand a tiny party a deadly road fight: try the roster again, then the whole bestiary, then let them slip past
      for (let tries = 0; tries < 6 && difficultyOf(adj, P.level, P.size) === 'deadly'; tries++) {
        pack = pickEncounter(tries < 3 && roster.length ? roster : mons, P.level, P.size, solo, 0.5);
        adj = rate(pack);
      }
      if (difficultyOf(adj, P.level, P.size) === 'deadly') {
        out.kind = 'skill';
        out.text += ' The party is small, so they spot it first. DC ' + (10 + Math.min(5, P.level)) + ' Dexterity (Stealth) to slip past; on a fail it is a scrap, not a slaughter.';
        out.check = { dc: 10 + Math.min(5, P.level), ability: 'Dexterity', skill: 'Stealth' };
        out.avoided = pack.map(m => m.name);
        return out;
      }
      const raw = pack.reduce((s, m) => s + xpOf(m.eff != null ? m.eff : effCR(m)), 0);
      out.pack = pack;
      out.foes = pack.map(m => ({ name: m.name, base: m.base || m.name, cr: m.eff, hp: m.hp, ac: m.ac }));
      out.xp = raw;
      out.adjXp = Math.round(raw * xpMult(pack.length));
      out.difficulty = difficultyOf(out.adjXp, P.level, P.size);
    } else {
      if (e.check) out.check = e.check;
      if (e.findGp) out.findGp = e.findGp;
      if (e.rest) out.rest = true;
      if (e.trade) out.trade = true;
      if (e.type === 'rumor' && g.rumors.length) out.rumor = pick(g.rumors);
    }
    return out;
  }
  async function bossMapDrop(world, mode, areaId) {
    const g = await geo(world, mode);
    const a = areaOf(g, areaId);
    if (!a || !a.hiddenMap) return null;
    const spots = a.hiddenMap.spots.map((s, i) => Object.assign({ id: a.id + '#' + (i + 1) }, s));
    return {
      area: a.id, areaName: a.name, name: a.hiddenMap.name, band: a.band, spots,
      value: spots.reduce((x, s) => x + s.value, 0),
      coins: spots.reduce((x, s) => x + s.coins, 0), goods: spots.reduce((x, s) => x + s.goods, 0),
      budget: MAP_BUDGET
    };
  }
  function harvestSpot(spot, total) {
    const ok = total >= spot.dc;
    return { ok, dc: spot.dc, total, rows: ok ? spot.rows.slice() : [] };
  }
  function shopMatch(town, text, shopName) {
    const t = normName(text);
    if (!t || !town) return null;
    let best = null;
    for (const shop of town.shops) {
      if (shopName && normName(shop.name) !== normName(shopName)) continue;
      for (const it of shop.items) {
        const n = normName(it.name.replace(/\([^)]*\)/g, ''));
        if (!n || it.gp == null) continue;
        const head = normName(it.name.split(/[,(]/)[0]); // Claude (Primal playtest), 2026-12-12: "buy rope" missed "Rope, hempen (50 feet)"
        const tail = normName(it.name.replace(/\([^)]*\)/g, '').split(',')[0]).split(' ').pop() || ''; // Claude Duet, 2026-12-18: "buy noodles" found nothing next to "Bowl of noodles"
        /* Claude Duet, 2026-12-20 (playtest): "sell leather armor" priced Studded leather armor (any "...armor" matched on its
           last word, and the longest name won). A whole-name match now beats a head-word match, which beats a last-word one. */
        const sc = t.includes(n) || n.split(' ').every(w => t.includes(w.replace(/s$/, ''))) ? 3 : n.includes(t) ? 2.5 : (head.length >= 4 && new RegExp('\\b' + head.replace(/s$/, '') + 's?\\b').test(t)) ? 2 : (tail.length >= 5 && new RegExp('\\b' + tail.replace(/s$/, '') + 's?\\b').test(t)) ? 1 : 0;
        if (sc) {
          if (!best || sc > best.sc || (sc === best.sc && n.length > best.n.length)) best = { n, shop, item: it, sc };
        }
      }
    }
    return best ? { shop: best.shop, item: best.item } : null;
  }
  async function shopQuote(world, mode, text, action, qty) {
    const g = await geo(world, mode);
    const hit = shopMatch(g.town, text);
    if (!hit) return null;
    const q = Math.max(1, qty | 0 || 1);
    const sell = action === 'sell';
    const unit = sell ? Math.floor(hit.item.gp * 50) / 100 : hit.item.gp;
    return { action: sell ? 'sell' : 'buy', shop: hit.shop.name, keeper: hit.shop.keeper, item: hit.item.name, qty: q, unitGp: unit, totalGp: Math.round(unit * q * 100) / 100, priceText: hit.item.price };
  }
  async function townRumor(world, mode, tools) {
    const g = await geo(world, mode);
    const local = (g.town && g.town.rumors) || [];
    const pool = g.rumors.length ? g.rumors : [];
    const useTable = pool.length && (!local.length || (await dice(tools, '1d4', 'rumor source')).total > 1);
    return useTable ? pick(pool) : (local.length ? pick(local) : '');
  }
  function fmtGp(n) {
    if (n >= 1 || n === 0) return (Math.round(n * 100) / 100) + ' gp';
    if (n >= 0.1) return Math.round(n * 10) + ' sp';
    return Math.round(n * 100) + ' cp';
  }
  async function catalog(world) {
    const key = 'cat:' + world;
    if (cache[key]) return cache[key];
    const empty = { lairs: [], events: [], factions: [], settlements: [], gods: [], items: parseItems([]), gear: [], implants: [], quests: [], rumors: [] };
    try {
      const gm = await loadBook(GM[world].CORE);
      let pg = [];
      try { pg = await loadBook(PG[world]); } catch (e) {}
      const gearSec = (pg || []).find(s => /Old World Technology|Gear/.test(s.s));
      const impSec = (pg || []).find(s => s.s === 'Implants');
      let more = [];
      for (const code of [GM[world].ASC, GM[world].DIVE]) {
        try { more = more.concat(await loadBook(code)); } catch (e) {}
      }
      const hooks = parseQuestHooks(gm.concat(pg || [], more));
      const cat = {
        lairs: parseLairs(gm),
        events: parseEvents(gm),
        factions: parseFactions(gm),
        settlements: parseSettlements(gm),
        gods: parseGods(gm),
        items: parseItems(gm.concat(pg || [])),
        gear: gearRows(gearSec && gearSec.x),
        implants: gearRows(impSec && impSec.x),
        quests: hooks.quests,
        rumors: hooks.rumors
      };
      cache[key] = cat;
      return cat;
    } catch (e) {
      cache[key] = empty;
      return empty;
    }
  }
  function itemLine(row, tag) {
    if (!row) return '';
    // The description is already a whole sentence (shortDesc); if it is empty, the line is just the name and tag.
    // Claude, 2026-12-12 (playtest): the page keeps 120 characters of a loot line, so a 150-character description was cut
    // mid-sentence ("It deals double.") and lost its closing bracket. Fit the description to what the page keeps.
    const room = 118 - (row.name + ' (' + tag + ': )').length;
    /* Claude Duet, 2026-12-19 (playtest): "Earth Wyrm Fang (uncommon weapon: This dagger is a polished tooth from an Earth
       Wyrm.)" kept the flavour sentence and lost what it does (extra 1d4 acid). Put the sentences that say what it does first. */
    const rules = x => /\d+d\d+|[+-]\d|\bdamage\b|\bAC\b|advantage|resistan|bonus|regain|heal|saving throw|\bcharges?\b|once per|per day/i.test(x);
    /* Claude Duet, 2026-12-22 (playtest round 6): "Qi-Gathering Gourd (uncommon: You can spend them as your own...)" moved the
       rules sentence ahead of the one that says what "them" is (4 Qi Points). A sentence that leans on the one before it
       (them, they, these, those) stays joined to it. */
    const sents = String(row.stat || '').split(/(?<=[.!?])\s+/).filter(Boolean).reduce((a, x) => { if (a.length && /^(?:\S+\s+){0,4}(?:them|they|these|those)\b/i.test(x)) a[a.length - 1] += ' ' + x; else a.push(x); return a; }, []);
    const statTxt = sents.some(rules) ? [...sents.filter(rules), ...sents.filter(x => !rules(x))].join(' ') : row.stat;
    const stat = row.stat && room >= 20 ? shortDesc(statTxt, room) : '';
    return row.name + ' (' + tag + (stat ? ': ' + stat : '') + ')';
  }
  async function rollHoard(world, cr, tools, seen, pace) {
    // Claude (Primal playtest), 2026-12-12: Primal hoards handed out Machine Age stim-packs and gas masks. The Primal books
    // sell Blood Clotting Pills and herbal salves (p_06e_starter_town.md) for the same job.
    const primal = normWorld(world) === 'P';
    const healName = primal ? 'Blood Clotting Pills' : 'Stim-Pack'; // Claude, 2026-12-12: one item name, count as ×n (was "1 stim-packs")
    const maskName = primal ? 'Herbal salve' : 'Gas mask';
    const cat = await catalog(world);
    const c = crNum(cr);
    /* Grok (Builder), 2026-12-25 (early loot and gold pace, Jonathan: "Give it to Grok"): an ordinary won fight pays pocket
       money, not a full treasure hoard. By challenge: 2d6 gp at CR 0-4, 2d6 x 10 at 5-10, 2d6 x 25 at 11-16, 2d6 x 100 at 17+.
       Then a d10 for one item: 1-6 nothing, 7-8 one piece of gear, 9 one healing item, 10 one uncommon magic item only if the
       party is level 3 or higher (otherwise a healing item). Bosses, quest finales, loot boxes and caches keep the full hoard. */
    if (pace && pace.pocket) {
      const mult = c < 5 ? 1 : c < 11 ? 10 : c < 17 ? 25 : 100;
      const coins = Math.max(1, (await dice(tools, '2d6', 'pocket money')).total) * mult;
      const d10 = (await dice(tools, '1d10', 'pocket item')).total;
      const items = [];
      const cat0 = await catalog(world);
      if (d10 >= 7 && d10 <= 8) {
        const g = cat0.gear && cat0.gear.length ? pick(cat0.gear) : null;
        if (g) {
          const qm = String(g.name).match(/\s*\(×\s*(\d+)\)\s*$/), nm = qm ? String(g.name).slice(0, qm.index) : g.name;
          const pn = String(nm).match(/^(.*?)\s*\(([^()]+)\)\s*$/);
          items.push({ item: itemLine({ name: pn ? pn[1] : nm, stat: '' }, primal ? 'gear' : 'tech') + (qm ? ' ×' + qm[1] : ''), rarity: 'tech', needsGod: false });
        }
      } else if (d10 === 9 || (d10 === 10 && !(+pace.level >= 3))) {
        items.push({ item: healName, rarity: 'tech', needsGod: false });
      } else if (d10 === 10 && pace.beast) {
        /* Grok (Builder), 2026-12-28 (Batch B, loot pace): beasts (moths, rats, wolves, hounds) carry no weapons or magic, so an
           ordinary beast fight never drops an uncommon weapon. It leaves a healing item instead. */
        items.push({ item: healName, rarity: 'tech', needsGod: false });
      } else if (d10 === 10 && (await dice(tools, '1d4', 'rare find')).total !== 1) {
        /* Grok (Builder), 2026-12-28 (Batch B, loot pace): ordinary non-boss fights keep magic drops rare: the d10=10 uncommon
           item (level 3+) now comes only one time in four, about 2.5% of ordinary fights. */
        items.push({ item: healName, rarity: 'tech', needsGod: false });
      } else if (d10 === 10) {
        const kind = (await dice(tools, '1d2', 'magic item kind')).total === 1 ? 'weapon' : 'wondrous';
        const src0 = ((cat0.items || {})[kind] || {}).uncommon || [];
        const fresh = Array.isArray(seen) ? src0.filter(x => x && x.name && !seen.includes(x.name)) : src0;
        const w = (fresh.length ? fresh : src0).length ? pick(fresh.length ? fresh : src0) : null;
        if (w) {
          if (w.name && Array.isArray(seen) && !seen.includes(w.name)) seen.push(w.name);
          items.push({ item: itemLine(w, kind === 'weapon' ? 'uncommon weapon' : 'uncommon'), rarity: 'uncommon', needsGod: false });
        } else items.push({ item: healName, rarity: 'tech', needsGod: false });
      }
      const rank0 = { tech: 1, uncommon: 2 };
      let rarity = '';
      for (const it of items) if ((rank0[it.rarity] || 0) >= (rank0[rarity] || 0)) rarity = it.rarity;
      return { coins, items, item: items.map(it => it.item).join(' and '), rarity, needsGod: false, pocket: true };
    }
    const tier = c < 5 ? 0 : c < 11 ? 1 : c < 17 ? 2 : 3;
    /* Grok (Builder), 2026-12-28 (Batch B): a Dive floor boss before Floor 8 does not drop a Divine Relic (Floor 6's CR 14 boss
       rolled on the CR 11-16 hoard, which gives a relic on 9-10). It drops a very rare item instead. */
    const relicOk = !(pace && pace.diveFloor && pace.diveFloor < 8);
    const spec = [[2, 6, 10], [4, 6, 25], [4, 6, 100], [6, 6, 250]][tier];
    let coins = Math.max(1, (await dice(tools, spec[0] + 'd' + spec[1], 'coins')).total) * spec[2];
    const roll = (await dice(tools, '1d10', 'hoard table')).total;
    const W = cat.items.weapon, U = cat.items.wondrous;
    const bag = (kind, rar) => {
      const src = kind === 'weapon' ? W[rar] : U[rar];
      if (!src || !src.length) return null;
      /* Grok (Builder), 2026-12-24 (polish batch 5): prefer magic items not yet dropped this run to avoid duplicate uncommon drops. */
      const fresh = Array.isArray(seen) ? src.filter(x => x && x.name && !seen.includes(x.name)) : src;
      const chosen = pick(fresh.length ? fresh : src);
      if (chosen && chosen.name && Array.isArray(seen) && !seen.includes(chosen.name)) seen.push(chosen.name);
      return chosen;
    };
    const gear = () => (cat.gear && cat.gear.length ? pick(cat.gear) : null);
    const implant = () => (cat.implants && cat.implants.length ? pick(cat.implants) : null);
    const items = [];
    const add = (text, rarity) => {
      const item = String(text || '').trim();
      if (!item) return;
      const needsGod = rarity === 'rare' || rarity === 'veryrare' || rarity === 'legendary' || rarity === 'relic';
      items.push({ item, rarity: rarity || '', needsGod });
    };
    const stack = (n, text, rarity) => add((n > 1 ? n + ' ' : '') + text, rarity);
    const tech = () => {
      const g = gear();
      /* Claude Duet, 2026-12-21 (playtest): Primal loot read "Candle (×10) (tech: 1 gp.)". Say gear in the Primal Age, write the count as ×n, and drop a description that is only a price. */
      if (g) { const qm = String(g.name).match(/\s*\(×\s*(\d+)\)\s*$/), nm = qm ? String(g.name).slice(0, qm.index) : g.name, ef = /^\s*[\d.,]+\s*(gp|sp|cp|scrip|spirit stones?)\.?\s*$/i.test(g.effect || '') ? '' : g.effect; /* Claude Duet, 2026-12-22 (playtest round 6): "Holy symbol (prayer beads) (gear)" read as two brackets, and the pack
           split it into "Holy symbol" with a note of "prayer beads) (gear". The bracket in the name moves into the description. */
        const pn = String(nm).match(/^(.*?)\s*\(([^()]+)\)\s*$/), nm2 = pn ? pn[1] : nm, ef2 = pn ? (pn[2].charAt(0).toUpperCase() + pn[2].slice(1) + '.' + (ef ? ' ' + ef : '')) : ef;
        return { item: itemLine({ name: nm2, stat: ef2 }, primal ? 'gear' : 'tech') + (qm ? ' ×' + qm[1] : ''), rarity: 'tech' }; } // the count goes last, so the pack stacks it ("Candle (gear) ×10")
      const w = bag('wondrous', 'uncommon');
      return w ? { item: itemLine(w, 'uncommon'), rarity: 'uncommon' } : { item: '', rarity: '' };
    };
    if (tier === 0) {
      if (roll <= 3) { /* coins only */ }
      else if (roll <= 5) { const t = tech(); add(t.item, t.rarity); }
      else if (roll <= 7) {
        const n = (await dice(tools, '1d4', 'stim-packs')).total;
        add(healName + (n > 1 ? ' ×' + n : ''), 'tech');
        add(maskName, 'tech');
      } else if (roll <= 9) add(itemLine(bag('weapon', 'uncommon'), 'uncommon weapon'), 'uncommon');
      else add(itemLine(bag('wondrous', 'uncommon'), 'uncommon'), 'uncommon');
    } else if (tier === 1) {
      /* Grok (Builder), 2026-12-20: mirror PR #20 hoard tables (trade goods on low rolls for 80%/90% magic curve; Primal talismans instead of implants). */
      if (roll <= 2) {
        coins += Math.max(1, (await dice(tools, '4d6', 'trade goods')).total) * 50;
      } else if (roll <= 4) {
        const n = (await dice(tools, '1d4', 'stim-packs')).total;
        add(itemLine(bag('weapon', 'uncommon'), 'uncommon weapon'), 'uncommon');
        add(healName + (n > 1 ? ' ×' + n : ''), 'tech');
      } else if (roll <= 6) {
        add(itemLine(bag('wondrous', 'uncommon'), 'uncommon'), 'uncommon');
        if (primal) { const t = tech(); if (t.item) add(t.item, t.rarity); }
        else { const im = implant(); if (im) add(itemLine({ name: im.name, stat: im.effect }, 'implant'), 'uncommon'); }
      } else if (roll <= 8) add(itemLine(bag('weapon', 'rare'), 'rare weapon'), 'rare');
      else if (roll === 9) add(itemLine(bag('wondrous', 'rare'), 'rare'), 'rare');
      else {
        const r = relicOk && cat.items.relic && cat.items.relic.length ? pick(cat.items.relic) : null;
        if (r) add(itemLine(r, 'Divine Relic, Dormant'), 'relic');
        else if (!relicOk) add(itemLine(bag('weapon', 'veryrare') || bag('wondrous', 'rare'), 'very rare'), 'veryrare');
        else add(itemLine(bag('weapon', 'legendary'), 'legendary weapon'), 'legendary');
      }
    } else if (tier === 2) {
      if (roll === 1) {
        coins += Math.max(1, (await dice(tools, '4d6', 'trade goods')).total) * 250;
      } else if (roll === 2) add(itemLine(bag('weapon', 'rare'), 'rare weapon'), 'rare');
      else if (roll <= 4) add(itemLine(bag('wondrous', 'rare'), 'rare'), 'rare');
      else if (roll <= 6) add(itemLine(bag('weapon', 'veryrare'), 'very rare weapon'), 'veryrare');
      else if (roll <= 8) add(itemLine(bag('wondrous', 'veryrare'), 'very rare'), 'veryrare');
      else {
        const r = relicOk && cat.items.relic && cat.items.relic.length ? pick(cat.items.relic) : null;
        if (r) add(itemLine(r, 'Divine Relic, Dormant'), 'relic');
        else if (!relicOk) add(itemLine(bag('wondrous', 'veryrare') || bag('wondrous', 'rare'), 'very rare'), 'veryrare');
        else add(itemLine(bag('wondrous', 'rare'), 'rare'), 'rare');
      }
    } else {
      if (roll <= 3) add(itemLine(bag('weapon', 'veryrare'), 'very rare weapon'), 'veryrare');
      else if (roll <= 6) add(itemLine(bag('weapon', 'legendary'), 'legendary weapon'), 'legendary');
      else if (roll <= 8) add(itemLine(bag('wondrous', 'legendary'), 'legendary'), 'legendary');
      else {
        const r = relicOk && cat.items.relic && cat.items.relic.length ? pick(cat.items.relic) : null;
        if (r) add(itemLine(r, 'Divine Relic'), 'relic');
        else if (!relicOk) add(itemLine(bag('weapon', 'veryrare') || bag('weapon', 'rare'), 'very rare weapon'), 'veryrare');
        else add(itemLine(bag('weapon', 'legendary'), 'legendary weapon'), 'legendary');
      }
    }
    const rank = { '': 0, tech: 1, uncommon: 2, rare: 3, veryrare: 4, legendary: 5, relic: 6 };
    let rarity = '';
    for (const it of items) if ((rank[it.rarity] || 0) >= (rank[rarity] || 0)) rarity = it.rarity;
    const needsGod = items.some(it => it.needsGod);
    const item = items.map(it => it.item).join(' and ');
    return { coins, items, item, rarity, needsGod };
  }
  function takeHoard(loot, coinWho, itemWho, hoard, gate) {
    const held = [];
    if (coinWho) loot.push({ who: coinWho, item: hoard.coins + ' gp' });
    for (const it of hoard.items || []) {
      if (!it || !it.item || !itemWho) continue;
      if (gate && it.needsGod) held.push(it.item);
      /* Grok (Builder), 2026-12-27 (tester 4): healing drops all went to the companion (itemWho is the other standing member), where
         they sat unused. Healing items now go to the same hero as the coins: the human hero when up. */
      else if (coinWho && /^(?:\d+\s+)?(?:stim-?packs?|healing potions?|potions? of (?:greater )?healing|blood clotting pills?|healing salves?|herbal salves?|old world painkillers?)\b/i.test(String(it.item).trim())) loot.push({ who: coinWho, item: it.item });
      else loot.push({ who: itemWho, item: it.item });
    }
    return held;
  }
  function readPositions(prompt) {
    const m = String(prompt || '').match(/MAP POSITIONS[^:\n]*:\s*([^\n]+)/);
    const pos = {};
    if (!m) return pos;
    for (const part of m[1].split(';')) {
      const mm = part.trim().match(/^(.+?)\s+(\d+)\s*,\s*(\d+)\s*$/);
      if (mm) pos[mm[1].trim()] = [+mm[2], +mm[3]];
    }
    return pos;
  }
  function cheb(a, b) { return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])); }
  function stepToward(from, to, n) {
    let x = from[0], y = from[1];
    for (let i = 0; i < n && cheb([x, y], to) > 1; i++) {
      const nx = Math.max(0, Math.min(15, x + Math.sign(to[0] - x)));
      const ny = Math.max(0, Math.min(9, y + Math.sign(to[1] - y)));
      if (nx === x && ny === y) break;
      x = nx; y = ny;
    }
    return [x, y];
  }
  function pickTarget(chars, pos, from) {
    const live = (chars || []).filter(c => c && c.hp > 0);
    if (!live.length) return null;
    if (from && pos) {
      let best = null, bd = 99, bhp = 1e9;
      for (const c of live) {
        const p = pos[c.name];
        if (!p) continue;
        const dd = cheb(from, p);
        if (dd < bd || (dd === bd && c.hp < bhp)) { best = c; bd = dd; bhp = c.hp; }
      }
      if (best) return best;
    }
    return live.slice().sort((a, b) => a.hp - b.hp || String(a.name).localeCompare(b.name))[0];
  }
  function layoutOf(chars, pack, prompt, prev) {
    const pos = Object.assign({}, prev || {}, readPositions(prompt));
    (chars || []).forEach((c, i) => { if (!pos[c.name]) pos[c.name] = [2, Math.min(8, 1 + i * 2)]; });
    (pack || []).forEach((m, i) => { if (!pos[m.name]) pos[m.name] = [7, Math.min(8, 1 + (i % 4) * 2)]; });
    return pos;
  }
  function parseRollLine(line) {
    const named = String(line || '').match(/^([^:]+): ([^:]+): (\d+)/);
    // Claude, 2026-12-12: keep the natural d20 so a critical hit can double its damage dice.
    const dm = String(line || '').match(/\(d20 (\d+)(?:\/(\d+) (advantage|disadvantage))?/) || [];
    const nat = dm[2] ? (dm[3] === 'advantage' ? Math.max(+dm[1], +dm[2]) : Math.min(+dm[1], +dm[2])) : (+dm[1] || 0);
    const crit = /critical hit/i.test(String(line || '')) || nat === 20, fumble = nat === 1;
    if (named && !/attack|save|check|roll/i.test(named[1])) return { who: named[1].trim(), what: named[2].trim(), total: +named[3], crit, fumble };
    const bare = String(line || '').match(/^([^:]+): (\d+)/);
    if (bare) return { who: '', what: bare[1].trim(), total: +bare[2], crit, fumble };
    return null;
  }
  function attachRolls(rows, chars, asked) {
    const need = rows.filter(r => r && !r.who);
    if (!need.length) return rows;
    const order = (asked && asked.length ? asked.map(a => a.who) : (chars || []).map(c => c.name));
    const ai = [], human = [];
    for (const name of order) {
      const c = (chars || []).find(x => x.name === name);
      (c && c.human ? human : ai).push(name);
    }
    const seq = ai.concat(human);
    let i = 0;
    for (const r of rows) if (r && !r.who && seq[i]) r.who = seq[i++];
    return rows;
  }
  function nextLairAct(lair, last, level) {
    if (!lair || !lair.actions || !lair.actions.length) return null;
    const lv = level == null ? (lair.level || 1) : level;
    const n = lair.actions.length;
    const start = last == null ? -1 : last;
    for (let step = 1; step <= n; step++) {
      const i = (start + step) % n;
      const act = scaleLairAction(lair.actions[i], lair, lv);
      if (act) return { i, act };
    }
    return null;
  }

  /* Grok, 2026-12-12 (Dive rooms): a lower-floor room from the encounter table is a fight, a trap, a contest (a check, and
     the foe comes only if it fails) or a scene (a merchant, an offer, a hidden room: no fight unless the party starts one).
     Rows name monsters the world's bestiary may not have (zombies, bandits, helmed horrors, a mimic); ROOM_ALIAS maps them
     to the nearest stat block the world has, in order, so a room no longer falls back to a random monster from the floor. */
  const ROOM_ALIAS = [
    [/\bmimic\b/i, ['Mimic', 'The Mimic King', 'Glitch Doppelganger', 'Fox Spirit']],
    [/\bbandit captain\b/i, ['Bandit Captain', 'Blood Moon Cultivator', 'Shadow Sect Assassin', 'Cartel Raider']],
    [/\bbandits?\b(?! captain)/i, ['Bandit', 'Relic Runner', 'Cartel Raider', 'Sect Disciple (Outer)']],
    [/\bzombies?\b/i, ['Zombie', 'Gorethorn Zombie', 'Jiangshi', 'Feral Hollow']],
    [/\bmasked dancers?\b/i, ['Masked Dancer', 'Sect Disciple (Outer)', 'Feral Hollow', 'Talisman Ghost']],
    [/\b(?:paper servants?|animated armou?r)\b/i, ['Animated Armor', 'Stone Guardian Puppet', 'Tin Soldier', 'Talisman Ghost']],
    [/\b(?:stone soldiers?|helmed horrors?|gate knights?)\b/i, ['Helmed Horror', 'Gate Knight', 'Rift Shadow Knight', 'Inheritance Warden Puppet', 'Stone Guardian Puppet', 'Tin Soldier']],
    [/\b(?:quippers?|poison fish|eel swarm)\b/i, ['Swarm of Quippers', 'Oilback Eel', 'Scrapcrab', 'Toxifly Swarm', 'Blood Bat Swarm', 'Glass Moth Swarm']],
    [/\b(?:ochre jelly|black pudding|the dish attacks|the ink attacks)\b/i, ['Ochre Jelly', 'Black Pudding', 'Sludge Hydra', 'Blightspore Fungus', 'Nanite Swarmlings']],
    [/\bgate spawn\b/i, ['Gate Spawn', 'Rift Spawn']]
  ];
  function diveRoom(text, mons, fl) {
    const t = String(text || ''), low = t.toLowerCase(), foes = [];
    for (const [re, names] of ROOM_ALIAS) {
      if (!re.test(t)) continue;
      for (const n of names) { const m = findNamed(mons, n); if (m) { if (!foes.includes(m.name)) foes.push(m.name); break; } }
    }
    for (const m of mons || []) if (String(m.name || '').length > 4 && low.includes(String(m.name).toLowerCase()) && !foes.includes(m.name)) foes.push(m.name);
    const AB = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
    const sv = t.match(/DC (\d+) (Str|Dex|Con|Int|Wis|Cha)[a-z]* sav(?:e|ing throw)\b(?: or ([^.;)]*))?/i);
    if (sv) {
      const dm = t.match(/(\d+d\d+)/), tail = String(sv[3] || '');
      const cond = (tail.match(/\b(frightened|deafened|poisoned|blinded|stunned|restrained|prone)\b/i) || [])[1] || '';
      return { room: 'trap', save: AB[sv[2].toLowerCase().slice(0, 3)] + ' saving throw', dc: +sv[1], dmg: dm ? dm[1] : '', cond: cond.toLowerCase(), foes };
    }
    const ct = t.match(/DC (\d+) ([A-Za-z' ]+?) (?:contest |check )?or (?:the )?/);
    if (ct) {
      const k = ct[2].trim();
      const skill = /utensils|tools|supplies/i.test(k) ? 'Wisdom check' : /check$/i.test(k) ? k : k + ' check';
      return { room: 'contest', skill, dc: +ct[1], foes };
    }
    if (/\bmini-boss\b/i.test(t)) return { room: 'fight', foes, miniBoss: true };
    if (/\b(trap|formation)\b/i.test(t) && !/\bmimic\b/i.test(t)) {
      if (/\brewind/i.test(t)) return { room: 'scene', rewind: true, foes };
      return { room: 'trap', save: 'Dexterity saving throw', dc: fl >= 6 ? 16 : 14, dmg: fl >= 6 ? '6d10' : '4d6', cond: '', foes };
    }
    const fightWords = /\b(guard(?:ed|ing|s)?|swarms?|mimic|patrol(?:ling)?|attacks?|fighting over)\b|^\s*\d+\s/i;
    if (/\b(offers?|selling|sells|wants to recruit|vote|alliance|secret (?:door|alley)|hidden room|hiding|secretly|wall of scrolls|room of monitors|fighting a monster|sleeping)\b/i.test(t) && !fightWords.test(t))
      return { room: 'scene', foes };
    return foes.length ? { room: 'fight', foes } : { room: 'scene', foes };
  }
  async function adventureBeats(world, mode, title) {
    const key = String(title || '').split('(')[0].replace(/^Floor \d+:\s*/, '').replace(/^Free play:.*$/, '').trim();
    /* Claude, 2026-12-12 (overnight playtest): Dive floors 2 to 9 were one book section each, so every success replayed the
       floor's description and the floor never reached its boss. Now a floor is its description, three rooms from the book's
       encounter table for that depth (this world's column) and the floor boss, whose section follows the floor's. */
    const fl = mode === 'DIVE' ? +((String(title || '').match(/^Floor (\d+):/) || [])[1] || 0) : 0;
    /* Grok (Builder), 2026-12-26 (hand-played run 3): Floor 1 was left out, so it ran on random fights and never reached its
       floor boss (Mallcop Prime), though the Dive book gives every floor a boss. Floor 1 now gets the same rooms and boss. */
    if (fl >= 1) {
      try {
        const data = await loadBook(GM[world].DIVE);
        const i = data.findIndex(s => String(s.s || '').startsWith('Floor ' + fl + ':'));
        if (i >= 0) {
          const fs = data[i], bs = data[i + 1], bm = bs && parseMon(bs);
          /* Grok (Builder), 2026-12-28 (Batch B, Dive difficulty cliff): the floor section carries notes for the GM
             ("Suggested monsters. ... Veilwarden wardens."). The floor's first beat is that section, so a fight there read the
             GM note as the scene's monsters: Primal Floor 6 opened with three 45 HP Veilwarden Wardens (AC 17) and Floor 8 with
             four, while Floors 1-5 opened on their weak suggested foes. Drop the GM-only lines from the beat text. */
          const floorText = String(fs.x || '').split('\n').filter(l => !/^\s*(?:@[TP]\s*)?-?\s*\*\*(?:Suggested monsters|Safe room staff|Special rule)\.?\*\*/i.test(l)).join('\n');
          const out = [{ title: fs.s, chapter: fs.c, text: floorText }];
          const tName = fl === 1 ? 'Floor 1 Encounters' : fl === 2 ? 'Floor 2 Encounters' : fl <= 5 ? 'Floors 3 to 5 Encounters' : fl <= 8 ? 'Floors 6 to 8 Encounters' : '';
          const tab = tName ? data.find(s => s.s === tName) : null;
          const rows = tab ? String(tab.x || '').split('\n').filter(l => /^\|\s*\d+\s*\|/.test(l)).map(l => (l.split('|')[world === 'P' ? 3 : 2] || '').trim()).filter(Boolean) : [];
          let roomMons = [];
          try { roomMons = await bestiary(world, 'DIVE'); } catch (e) {}
          for (let k = 0; k < Math.min(3, rows.length); k++) {
            /* Claude Duet, 2026-12-22 (playtest round 8): "Rival challengers fighting a monster; help, watch, or loot." read like a note to the
               GM. A row that ends in a list of choices after a semicolon tells the party what they can do instead. */
            const tx = rows[(fl * 3 + k * 3) % rows.length].replace(/;\s*help, watch, or loot\.?$/i, '. You can help them, watch, or pick over what they leave.').replace(/[.]?$/, '.');
            out.push(Object.assign({ title: fs.s, chapter: fs.c, text: tx }, diveRoom(tx, roomMons, fl))); // Grok, 2026-12-12 (Dive rooms)
          }
          if (bm) out.push({ title: bs.s, chapter: fs.c, text: 'The floor boss waits ahead: ' + bs.s + '. ' + (String(bs.x || '').match(/^LORE (.+)$/m) || [])[1], boss: bs.s });
          return out;
        }
      } catch (e) {}
    }
    /* Claude, 2026-12-12 (playtest): Ascension quest boards list side quests written in the Ascension player books (HH, CC),
       so "Take the job: The Daily That Would Not Close" found nothing and fell back to the Classic opener, Dimwater. The Dive
       Lobby's board (The Receipt, The Beat They Owe) is written in the Dive player books (GD, TN) the same way. */
    /* Claude Duet, 2026-12-22 (playtest): Classic boards list side quests from the Classic player books too (Frostfang Hold's
       "Debt of the Root" is in the Primal player's guide), so Classic games search TP / PP as well. */
    const sideBook = ({ T: { ASC: 'HH', DIVE: 'GD', CORE: 'TP' }, P: { ASC: 'CC', DIVE: 'TN', CORE: 'PP' } }[world] || {})[mode];
    const books = [GM[world][mode], GM[world].CORE, mode === 'DIVE' ? null : GM[world].DIVE, sideBook].filter((k, i, a) => k && a.indexOf(k) === i);
    let hits = [];
    let fellBack = false;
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
    /* Claude Duet, 2026-12-22 (playtest round 7): the Machine opening "A Rift Break in town" matched no heading (the book's
       is "The Rift Break"), so it fell back to the first eight Events and every fight opened with another event's line
       ("Gate's open.", the Grand Prix, the Collective Census). Try once more without a leading article or "in town". */
    const key2 = key.replace(/^(?:a|an|the)\s+/i, '').replace(/\s+(?:in|at|near) (?:town|the town)$/i, '').trim().toLowerCase();
    if (!hits.length && key2 && key2 !== key.toLowerCase()) {
      for (const bk of books) {
        try {
          const data = await loadBook(bk);
          const found = data.filter(s => String(s.s || '').toLowerCase().replace(/^(?:a|an|the)\s+/, '') === key2);
          if (found.length > hits.length) hits = found;
        } catch (e) {}
      }
    }
    if (!hits.length) {
      try {
        const data = await loadBook(GM[world].CORE);
        hits = data.filter(s => (s.c === 'Events' || /Starter Adventure/.test(s.c)) && s.s !== s.c && !/the GM can drop/i.test(s.x || '')).slice(0, 8); // Claude (Primal playtest), 2026-12-12: skip the chapter's GM intro
        fellBack = true; /* Grok (Builder), 2026-12-26: these beats are stand-ins, not the party's adventure */
      } catch (e) {}
    }
    // Claude (Primal playtest), 2026-12-12: an event like the Tournament of a Hundred Peaks is one book section with
    // ### parts inside, so every beat was the same section and every action replayed its opening line. Split it.
    if (hits.length === 1 && /\n###\s/.test(hits[0].x || '')) {
      const s0 = hits[0], parts = String(s0.x).split(/\n(?=###\s)/);
      const out = [{ title: s0.s, chapter: s0.c, text: parts[0] }];
      for (const pt of parts.slice(1)) {
        const t = (pt.match(/^###\s+(.+)/) || [])[1] || s0.s;
        if (/^(Prizes|Rewards?|Treasure|Loot)\b/i.test(t)) continue;
        /* Grok (Builder), 2026-12-23: a side quest's "Complications" part became a beat, so "Cut the rest of the nets." (a GM choice
           in that list) read as the scene, and "Skill Checks" read out its rules line. Both are notes for the GM, not scenes. */
        if (/^(Complications|Skill Checks|Consequences|Aftermath|Resolution|Outcome|What Changes|What Happens Next|Ending|Lasting Change)\b/i.test(t) && /Side Quest|Quest Line/i.test(String(s0.c || ''))) continue;
        out.push({ title: t.trim(), chapter: s0.c, text: pt.replace(/^###[^\n]*\n?/, '') });
        /* Claude Duet, 2026-12-22 (playtest round 7): The Rift Break runs as five waves in a table, but the job ended after one
           fight. Each wave row is a beat of its own now ("Wave 3: Siege ..."). */
        if (/^\|\s*Wave\s*\|/im.test(pt)) for (const ln of pt.split('\n')) { const w = ln.match(/^\|\s*(\d+)\s*\|\s*([^|]+?)\s*(?:\|\s*([^|]*?)\s*)?\|?\s*$/); if (w) out.push({ title: 'Wave ' + w[1], chapter: s0.c, text: 'Wave ' + w[1] + ': ' + w[2].replace(/\s*\([^)]*\)/g, '').replace(/[.]?$/, '.') + (w[3] ? ' ' + w[3].replace(/[.]?$/, '.') : '') }); }
      }
      if (fellBack) for (const b of out) b.fellBack = true;
      return out;
    }
    // Claude (Primal playtest), 2026-12-12: a short dungeon like The Spirit Herb Valley is one section with numbered
    // **Key Locations.** and a **Boss.**, so every action replayed its premise. Walk its locations in order, then the boss.
    if (hits.length === 1 && /\*\*Key Locations\.?\*\*/i.test(hits[0].x || '')) {
      const s0 = hits[0], x = String(s0.x);
      const [head, rest] = x.split(/\*\*Key Locations\.?\*\*/i);
      const out = [{ title: s0.s, chapter: s0.c, text: head }];
      const re = /^\s*\d+\.\s*\*\*([^*]+?)\.?\*\*\s*(.*)$/gm;
      let m;
      const boss = (x.match(/\*\*Boss\.?\*\*\s*([^\n]+)/i) || [])[1];
      /* Claude Duet, 2027-01-02 (tester 3, entry 100): The Goblin Warrens' last room, "The Boss Room. The exit only opens when the
         boss falls.", was a beat of its own before the boss, so its fight brought back the Rift Goblin Shaman at full hit points, and
         the job then ran one beat past the Goblin Chief. A room named for the boss is the boss's own scene now. */
      let bossRoom = '';
      while ((m = re.exec(rest || ''))) {
        if (boss && /\bboss\b/i.test(m[1])) { bossRoom = m[1].trim() + '. ' + m[2].trim() + ' '; continue; }
        out.push({ title: m[1].trim(), chapter: s0.c, text: m[2].trim() });
      }
      if (boss) {
        /* Grok (Builder), 2026-12-24 (polish batch 4): preserve boss alias, stat-block creature, and custom HP before stripping the GM note. */
        const bmName = (boss.match(/^(?:The\s+)?([A-Z][^(.,;]+?)(?=\s*\(|\s*,|\s*\.|$)/) || [])[1];
        const bmStat = (boss.match(/\(\s*(?:use|see)\s+(?:the\s+)?([^),.;]+?)(?:\s+statistics|\s+stat\s*block)?(?=\s*[,;)]|\s+with\b|\s+but\b)/i) || [])[1];
        const bmHp = +((boss.match(/\b(\d+)\s+hit\s+points\b/i) || [])[1] || 0);
        out.push({
          title: 'The boss',
          chapter: s0.c,
          text: bossRoom + boss.replace(/\s*\((?:use|see)\b[^)]*\)/gi, ''),
          /* Claude Duet, 2027-01-02 (tester 3, entry 100): "The Goblin Chief, with two Rift Goblins" put only the Chief on the board. */
          escort: (() => { const e = boss.match(/\bwith (two|three|four|\d+) ([A-Z][\w' -]+?)s\b/); if (!e) return undefined; const k = { two: 2, three: 3, four: 4 }[e[1].toLowerCase()] || +e[1]; return k > 0 && k <= 6 ? { n: k, name: e[2].trim() } : undefined; })(),
          boss: bmStat ? bmStat.trim() : (bmName ? bmName.trim() : undefined),
          bossAlias: bmName ? bmName.trim() : undefined,
          bossHp: bmHp || undefined,
          /* Claude Duet, 2027-01-02 (tester 3, entry 100): the Goblin Warrens job never paid. Its reward is in the dungeon's first
             hook ("The holdfast's elder offers 100 gp, ..."), not on a board notice, so the boss beat carries it for the finale. */
          ...(() => { const h = (x.match(/\*\*Hooks?\.?\*\*\s*\n?\s*-\s*([^\n]+)/i) || [])[1] || ''; const pm = h.match(/^(?:The\s+)?(.{2,60}?)\s+offers?\s+([\d,]+)\s*gp\b/i); return pm ? { pay: +pm[2].replace(/,/g, ''), payer: (/^the\b/i.test(h) ? 'The ' : '') + pm[1].trim() } : {}; })()
        });
      }
      const twist = (x.match(/\*\*Twist\.?\*\*\s*([^\n]+)/i) || [])[1];
      if (twist) out.push({ title: 'What comes next', chapter: s0.c, text: twist });
      if (out.length > 2) { if (fellBack) for (const b of out) b.fellBack = true; return out; }
    }
    return hits.map(s => ({ title: s.s, chapter: s.c, text: s.x || '', fellBack }));
  }
  /* Grok (Builder), 2026-12-27 (Run 5): a failed Perception check outside a fight said "That does not land cleanly. Try
     another approach.", which reads like a missed attack. Non-combat checks now fail in words that fit the skill. */
  function checkFailLine(skill) {
    const k = String(skill || '');
    if (/Perception|Investigation|Insight|Survival|Nature|History|Arcana|Religion/i.test(k)) return pick(['You look carefully, but nothing new shows itself. Try another approach.', 'Nothing stands out. Whatever is here stays hidden for now. Try another approach.']);
    if (/Persuasion|Deception|Intimidation|Performance/i.test(k)) return pick(['That does not win anyone over. Try another approach.', 'Your words do not land the way you hoped. Try another approach.']);
    if (/Athletics|Acrobatics|Sleight|Strength|Dexterity/i.test(k)) return 'You try, but it does not work. Try another approach.';
    if (/Stealth/i.test(k)) return 'You are not as quiet as you hoped. Try another approach.';
    return 'That does not work. Try another approach.';
  }
  function choicesFrom(text) {
    text = String(text || '').split(/The truth\s*:/i)[0];
    const opts = [];
    const re = /\*\*([^*]{3,48})\*\*/g;
    let m;
    while ((m = re.exec(text || ''))) {
      let t = m[1].replace(/\.$/, '').trim();
      if (/^DC |^If the |^Level up|^What's next/i.test(t)) continue;
      if (/^(Special rule|Suggested monsters|Timer|Boss)$|staff$/i.test(t)) continue; // Claude, 2026-12-12: floor headings are for the GM, not player choices
      // Claude (Primal playtest), 2026-12-12: book field labels became chips ("Look into Level:", "Look into Duration:")
      // and the encounter list gave away what was coming ("Look into Encounter: The Handoff").
      if (/:$/.test(t) || /^(Level|Levels|Duration|Premise|Hooks?|Setting|Overview|Summary|Background|Rewards?|Treasure|Encounters?|Encounter \d+|Part \d+|Scene \d+|Act \d+|Wrapping up|Aftermath|Running|Development|Tactics)\b/i.test(t)) continue;
      if (t.length > 42) t = t.slice(0, 40);
      const line = /investigate|search|ask|talk|go|head|check/i.test(t) ? t : 'Look into ' + t;
      if (!opts.includes(line)) opts.push(line);
      if (opts.length >= 3) break;
    }
    const fall = ['Look around carefully', 'Ask who is in charge', 'Ready a weapon and move'];
    while (opts.length < 3) opts.push(fall[opts.length]);
    return opts.slice(0, 3);
  }
  /* Grok (Builder), 2026-12-28: the wielded item's own brackets can hold ';' ("... plus 1d4 radiant; on a hit it glows ..."),
     which cut the item short. Read to the next equipped slot or a ';' outside brackets. */
  function equippedWield(line) {
    const s = String(line || ''), i = s.search(/EQUIPPED: wielding /);
    if (i < 0) return '';
    const rest = s.slice(i + 'EQUIPPED: wielding '.length);
    let d = 0;
    for (let k = 0; k < rest.length; k++) {
      const ch = rest[k];
      if (ch === '(' || ch === '[') d++;
      else if ((ch === ')' || ch === ']') && d > 0) d--;
      if (d) continue;
      if (ch === ';') return rest.slice(0, k).trim();
      if (ch === ',' && /^, (?:off hand|wearing|head|neck|cloak|hands|wrists|belt|feet|left ring|right ring) /.test(rest.slice(k))) return rest.slice(0, k).trim();
    }
    return rest.trim();
  }
  function gearEntries(g) { // inventory entries, ';' inside brackets kept
    const out = []; let d = 0, cur = '';
    for (const ch of String(g || '')) { if (ch === '(' || ch === '[') d++; else if ((ch === ')' || ch === ']') && d > 0) d--; if (ch === ';' && !d) { out.push(cur); cur = ''; } else cur += ch; }
    out.push(cur);
    return out.map(x => x.trim()).filter(Boolean);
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
      const id = m[2].split('—')[0].trim().replace(/^(male|female)\s+/i, '').split(/\s+/);  /* Claude: the page now writes 'female Elf Fighter' */
      out.push({
        name: m[1].trim(),
        race: id[0] || 'Human',
        cls: id.slice(1).join(' ') || 'Fighter',
        sub: (m[2].split('—')[1] || '').trim(), // Claude, 2026-12-12 (class powers): subclass, e.g. 'Sin of Wrath'
        level: +m[3],
        tier: m[4],
        hp: +m[5],
        max: +m[6],
        ac: +m[7],
        stats: Object.assign({ str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 }, stats),
        saves: ((m[8].match(/saves\s+([a-z/]+)/i) || [])[1] || '').toLowerCase().split('/').filter(Boolean),
        skills: ((m[8].match(/skills\s+([^;]*)/i) || [])[1] || '').toLowerCase(), // Claude Duet, 2026-12-13: for Medicine proficiency
        human: /played by a human/i.test(m[8]),
        gear: ((m[8].match(/;\s*gear:\s*(.*?)(?=;\s*EQUIPPED:|$)/) || [])[1] || ''), // Claude Duet, 2026-12-19: for "Sell something"
        dead: /;\s*conditions:[^;]*\bdead\b/i.test(m[8]), // Claude Duet, 2026-12-13 (merged-main playtest): a hero who died stays dead
        wield: equippedWield(m[8]), // Claude Duet, 2026-12-14 (crafting everything): Fine / Masterwork / +N weapons; Grok (Builder), 2026-12-28: keeps ';' inside the item's brackets
        notes: ((m[8].match(/;\s*notes:\s*(.*?)(?=;\s*(?:achievements|TECHNIQUES|BONDS|played by)|$)/i) || [])[1] || ''), // Grok (Builder), 2026-12-28: choices such as Fighting Style: Archery
        tech: ((m[8].match(/;\s*TECHNIQUES[^:]*:\s*(.*?)(?=;\s*(?:BONDS|played by)|$)/i) || [])[1] || '') // Grok (Builder), 2026-12-28: slotted techniques, for typed use in a fight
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
  // Grok (Builder), 2026-12-18: more lines per class so AI party replies in DM mode vary.
  const QUIP_MORE = {
    Fighter: ['sizes up the ground ahead', 'rolls a stiff shoulder and nods'],
    Barbarian: ['cracks a knuckle and waits', 'plants both feet and looks around'],
    Paladin: ['straightens and keeps a calm watch', 'rests a hand on a holy symbol'],
    Rogue: ['counts the exits without seeming to', 'flips a coin once and catches it'],
    Ranger: ['crouches to study the ground', 'listens for movement nearby'],
    Monk: ['stands loose and balanced', 'lets out a slow breath'],
    Cleric: ['murmurs a short prayer', 'checks the others with a glance'],
    Druid: ['crouches and touches the ground', 'watches a bird wheel overhead'],
    Bard: ['tunes a string under their breath', 'offers a grin to lighten the mood'],
    Wizard: ['traces a small sign in the air', 'murmurs a note to remember later'],
    Sorcerer: ['flexes fingers that tingle with power', 'squints at something only they sense'],
    Warlock: ['tilts their head as if listening', 'touches the mark of their pact'],
    Artificer: ['checks a gadget and frowns at it', 'sorts a pouch of small parts'],
    'Sinful One': ['lets a little of the sin show, then hides it', 'tastes the air and smirks'],
    Gorger: ['wipes their mouth and looks hungry', 'sniffs for something worth eating'],
    Player: ['glances at a quest marker only they see', 'rolls a shoulder and checks their gear'],
    Cultivator: ['steadies their breath and their qi', 'stands calm as still water']
  };
  function actLine(c, scene, loot, story) {
    const q = QUIP[c.cls] || QUIP.Fighter;
    const bit = pick(q);
    /* Claude (helper), 2026-12-14 (playtest round 2): the loot-style line ended the same way every turn. Vary the ending
       and never give the same character the same ending twice in a row. */
    if (loot) {
      const tails = ['already looking for the next thing worth fighting or taking', 'counting what the last fight was worth', 'one eye on the loot and one on the road', 'itching for the next door to kick in', 'weighing every shadow for trouble or treasure', 'listening for anything worth chasing'];
      const last = (actLine.last || (actLine.last = {}))[c.name];
      const tail = pick(tails.filter(t => t !== last)); actLine.last[c.name] = tail;
      return c.name + ' ' + bit + ' at ' + scene + ', ' + tail + '.';
    }
    if (story) return c.name + ' ' + bit + ', and speaks their mind about ' + scene + ' instead of rushing the moment.';
    return c.name + ' ' + bit + ' while the party holds at ' + scene + '.';
  }
  function placesOf(prompt) {
    const m = prompt.match(/always report "location" as one of these, optionally with a detail after a colon\): ([^.]*)/);
    if (!m) return [];
    return m[1].split(';').map(s => s.trim()).filter(Boolean);
  }
  /* Grok (Builder), 2026-12-27 (Run 4, World mode): faction moves, faction world events and sub-god reports named book
     settlements (Mossgate, Saltwind, Last Watch) that were not on the generated world's map. Use the world's own places. */
  const basePlace = s => String(s || '').split(':')[0].trim();
  const onMap = (places, name) => places.some(p => p.toLowerCase() === basePlace(name).toLowerCase());
  function subgodPlaces(prompt) {
    const listed = placesOf(prompt);
    if (listed.length) return listed;
    const out = [];
    const add = x => { const b = basePlace(x); if (b && !/^(unknown|none|—|-)$/i.test(b) && !out.some(p => p.toLowerCase() === b.toLowerCase())) out.push(b); };
    const parties = (prompt.split(/\nPARTIES:\n/)[1] || '').split(/\n(?:FACTIONS|OPEN EVENTS):/)[0];
    for (const m of parties.matchAll(/\bat ([^:\n]+?):/g)) add(m[1]);
    const events = (prompt.split('OPEN EVENTS:')[1] || '').split('\n')[0];
    if (!/^\s*none\s*$/i.test(events)) for (const e of events.split(';')) { const m = e.match(/\bat ([^;]+)$/); if (m) add(m[1]); }
    return out;
  }
  const endDot = s => String(s || '').replace(/[\s.]+$/, '');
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
  // Claude (Primal playtest), 2026-12-12: how a companion backs the hero, by what the hero is doing.
  function backLine(said, who) {
    const t = String(said || '').toLowerCase();
    const w = who || 'them';
    /* Claude Duet, 2027-01-01 (tester 3, entry 91): on "I surrender" the companion "follows Rix's lead" and then attacks in the
       same round. The companion keeps fighting, so the line says so. */
    if (/\b(?:i|we) (?:surrender|yield|give up)\b/.test(t)) return pick(['keeps a weapon up, not ready to give in yet', 'stays on guard beside ' + w + ' and keeps fighting', 'shakes their head and keeps fighting']);
    /* Claude Duet, 2026-12-29 (Grok out): "I don't kill them, I spare them" got "mutters that this had better be worth it". */
    if (/\b(spare|mercy|let (?:them|him|her|it) (?:go|live|flee)|lower (?:my|our|the) weapons?)\b/.test(t) && !/\b(?:don't|do not|never|won't)\s+spare\b/.test(t))
      return pick(['lowers their own weapon a moment after ' + w, 'steps back to give them room to go', 'nods at ' + w + ' and lets them pass']);
    if (/\b(kill|murder|stab|execute|torture|poison|sacrifice|burn|steal|rob|loot the shrine|threaten|extort|betray|lie|con|swindle)\b/.test(t)
      && !/\b(?:don't|do not|never|won't|will not|not)\s+(?:kill|murder|stab|execute|torture|poison|sacrifice|burn|steal|rob|threaten|betray|lie)\b/.test(t))
      return pick(['keeps watch while ' + w + ' does it', 'glances at ' + w + ', says nothing, and keeps a hand on their weapon', 'mutters that this had better be worth it, and covers ' + w + '\u2019s back']);
    if (/\b(attack|fight|charge|strike|shoot|hit)\b/.test(t)) return pick(['moves up beside ' + w + ', weapon ready', 'circles to flank while ' + w + ' goes in']);
    if (/\b(search|look|investigate|loot|scout|map|check)\b/.test(t)) return pick(['helps ' + w + ' search', 'watches the way they came while ' + w + ' looks around']);
    if (/\b(talk|ask|say|tell|persuade|visit|greet)\b/.test(t)) return pick(['lets ' + w + ' do the talking', 'stands a step behind ' + w + ' and listens']);
    if (/\b(rest|sleep|heal|bind|tend)\b/.test(t)) return pick(['takes first watch while ' + w + ' rests', 'settles nearby and keeps an eye out', 'checks the bedrolls and sits down']);
    return pick(['follows ' + w + '\u2019s lead', 'falls in step', 'nods and comes along', 'keeps pace']);
  }
  const b8QuoteMem = {};
  function b8LoadQuotes(game) {
    try {
      const m = JSON.parse(localStorage.getItem('goc-tdm-b8-quotes') || '{}');
      return m && m.game === game && Array.isArray(m.used) ? m.used : [];
    } catch (e) { return []; }
  }
  let b9ActionMem = null;
  let b11Current = null; // Grok (Builder), 2026-12-31 (batch 11): the DM's actual state for this turn.
  const B9_ACTIONS = {
    shop: ['looks over the goods on the counter', 'checks the price tags', 'studies a shelf of supplies', 'weighs a pouch of coins in one hand', 'steps aside to give the shopkeeper room', 'smooths a sleeve beside the counter', 'looks through the items on display', 'leans back to compare two price signs', 'straightens a strap beside the shop door', 'waits politely by the counter', 'looks over the supplies behind the counter', 'straightens the pack beside the counter'],
    town: ['watches the townsfolk pass by', 'nods to a passerby', 'takes in the buildings around the street', 'adjusts a sleeve and looks up at the rooftops', 'listens to the bustle of the street', 'steps aside for a passing cart', 'studies the signs above the nearby doors', 'stretches and rolls a shoulder', 'glances up at the smoke above the chimneys', 'pauses to hear a distant bell', 'folds their arms and enjoys the quiet', 'brushes a little dust from a coat'],
    road: ['keeps an eye on the road behind', 'crouches and touches the ground', 'looks for signs along the path', 'studies the way ahead', 'listens for movement in the distance', 'glances back the way they came', 'adjusts a strap and looks ahead', 'checks the horizon', 'marks the direction of the wind', 'scans the cover beside the trail', 'looks down to check the footing', 'pauses to take in the surrounding country'],
    fight: ['keeps a guard up', 'moves to cover the others', 'steps into a ready stance', 'watches the nearest foe', 'shifts footing and braces', 'keeps close enough to cover an ally', 'looks for an opening', 'turns to guard the flank', 'holds position and watches for a charge', 'moves out of the enemy\'s reach', 'steadies a breath and faces the enemy', 'checks where everyone is standing']
  };
  function b9PickAction(game, place, log) {
    if (!b9ActionMem || b9ActionMem.game !== game) {
      let stored = null;
      try { stored = JSON.parse(localStorage.getItem('goc-tdm-b9-actions') || 'null'); } catch (e) {}
      b9ActionMem = stored && stored.game === game && Array.isArray(stored.used) ? stored : { game, used: [] };
    }
    const used = b9ActionMem.used;
    const pool = B9_ACTIONS[place] || B9_ACTIONS.road;
    const last = used[used.length - 1];
    let fresh = pool.filter(x => !used.includes(x) && !log.some(l => l.includes(x)));
    let chosen;
    if (fresh.length) chosen = pick(fresh);
    else {
      // Once the whole pool has been heard, reuse the action that has gone longest without appearing.
      fresh = pool.filter(x => x !== last);
      chosen = fresh.slice().sort((a, b) => used.lastIndexOf(a) - used.lastIndexOf(b)).slice(0, 3);
      chosen = pick(chosen.length ? chosen : pool);
    }
    const at = used.indexOf(chosen);
    if (at >= 0) used.splice(at, 1);
    used.push(chosen);
    while (used.length > 80) used.shift();
    try { localStorage.setItem('goc-tdm-b9-actions', JSON.stringify(b9ActionMem)); } catch (e) {}
    return chosen;
  }
  function tableParty(prompt) {
    // Claude, 2026-12-12: read only the YOU CONTROL block. The 4000-character slice ran on into OTHER PARTY MEMBERS,
    // so the player's own hero counted as "mine" and a dice line ("hoard table: 1d10 = 3") got quoted as their words.
    const chars = parseSheets(section(prompt, 'YOU CONTROL:', '\nOTHER PARTY MEMBERS:') || sheetBlock(prompt, 'YOU CONTROL:')).filter(c => !c.dead); // Claude Duet, 2026-12-13: the dead don't speak
    const others = new Set(parseSheets(section(prompt, 'OTHER PARTY MEMBERS:', '\nRECENT LOG:')).map(c => c.name));
    const scene = ((prompt.match(/\nSCENE: ([^\n]+)/) || [])[1] || 'the scene').replace(/^—$/, 'the scene');
    // Claude, 2026-12-12: stop at the colon too, or the hero's name swallowed the prompt's instruction text
    // ("Juno stays with Ada: follow their lead, support their goals... and checks the ground").
    const hero = ((prompt.match(/companions of the main character, ([^.:]+)/) || [])[1] || '').trim() || undefined;
    // What another player just said: only a "Name: words" line from someone this AI does not control, never the DM's own question.
    const mine = new Set(chars.map(c => c.name));
    let human = '', humanWho = '';
    for (const l of section(prompt, 'RECENT LOG:', '').split('\n').map(l => l.trim()).reverse()) {
      const m = l.match(/^([^:]{1,40}): (.+)$/);
      if (!m || /^(DM|Dungeon Master|NOTE|ROLL|ACHIEVEMENT)\b/i.test(m[1].trim()) || mine.has(m[1])) continue; // Grok (Builder), 2026-12-18: DM mode logs the DM as Dungeon Master
      if (others.size && !others.has(m[1].trim())) continue; // only a real party member's words
      if (/\bd20\b|\d+d\d+|^(attack|save|check|initiative)\b/i.test(m[2])) continue; // a roll, not something said
      const said = m[2].replace(/[\s.!?"“”]+$/, '').trim();
      if (!said || /\?\s*$/.test(m[2]) || /what do (your|you)|what does/i.test(said)) continue;
      human = said; humanWho = m[1];
      break;
    }
    // Grok (Builder), 2026-12-18: in DM mode (no other player speaking) every reply ended "at the scene" and each class
    // had only two lines, so replies repeated. Now each character avoids repeating its own last line, and with no scene
    // named the reply reacts to the DM's latest narration instead of ending "at the scene".
    const logLines = section(prompt, 'RECENT LOG:', '').split('\n').map(l => l.trim());
    const lastOwn = {};
    for (const l of logLines) { const m = l.match(/^([^:]{1,40}): (.+)$/); if (m && mine.has(m[1].trim())) lastOwn[m[1].trim()] = m[2].trim(); }
    const dmLines = [];
    for (let i = logLines.length - 1; i >= 0 && dmLines.length < 3; i--) { const m = logLines[i].match(/^(?:DM|Dungeon Master(?: · [^:]+)?): (.+)$/i); if (m) dmLines.push(m[1]); }
    const dmLast = dmLines[0] || '';
    const dmRecent = dmLines.join(' ');
    /* Grok (Builder), 2026-12-24 (polish): in DM Mode, when the DM narrates combat/ambush/initiative (or an encounter is active), AI party members take real combat actions and rolls instead of idle lines. */
    const encLine = (prompt.match(/^(?:ENCOUNTER|FOES|INITIATIVE): ([^\n]+)/m) || [])[1] || '';
    const combatCtx = (dmRecent + ' ' + encLine).trim();
    /* Grok (Builder), 2026-12-25 (polish): pressing "AI party acts" again after the DM called for initiative rolled
       initiative again every time, because the DM's last line still said "initiative". Once the party has rolled since the
       DM's last line, the next press attacks. And once the DM's latest line says the fight is over, the party stops attacking. */
    let lastDmAt = -1;
    logLines.forEach((l, i) => { if (/^(?:DM|Dungeon Master(?: · [^:]+)?): /i.test(l)) lastDmAt = i; });
    const sinceDm = logLines.slice(lastDmAt + 1).join(' ');
    const rolledInit = /\brolls initiative\b/i.test(sinceDm);
    const foughtSince = /\b(attack roll|spell attack|channels healing)\b/i.test(sinceDm);
    const fightOver = /\b(?:fight|battle|combat)(?:'s| is| was)? (?:is |was )?(?:over|ended|done|won)\b|\b(?:fight|battle|combat) (?:ends|ended)\b|\b(?:is|are) (?:over|done)\b.{0,20}\b(?:fight|battle|combat)\b|\bno (?:more|longer) (?:enemies|foes|fighting)\b|\b(?:enemies|foes|monsters|goblins|raiders|bandits) (?:are |have been |lie |lay )?(?:defeated|dead|slain|driven off|routed)\b/i.test(dmLast);
    const askedInit = !hero && !human && /\b(roll (?:for )?initiative|initiative\b)/i.test(dmLast);
    const wantsInit = askedInit && !rolledInit;
    /* Grok (Builder), 2026-12-25 (polish): a calm line that only names creatures ("deal with the beasts raiding the stores")
       made the AI party attack before any fight, and after "the fight is over" the next line ("Search the bodies and see
       what the beasts carried") started the attacks again, because the last three DM lines were scanned for words like
       "beasts". Combat now follows the DM's lines in order: it starts only when a line calls for initiative or describes a
       fight starting, and it ends when a line says the fight is over. Lines in between leave it as it was. */
    const OVER_RE = /\b(?:fight|battle|combat)(?:'s| is| was)? (?:is |was )?(?:over|ended|done|won)\b|\b(?:fight|battle|combat) (?:ends|ended)\b|\b(?:is|are) (?:over|done)\b.{0,20}\b(?:fight|battle|combat)\b|\bno (?:more|longer) (?:enemies|foes|fighting)\b|\b(?:enemies|foes|monsters|goblins|raiders|bandits) (?:are |have been |lie |lay )?(?:defeated|dead|slain|driven off|routed)\b/i;
    const START_RE = /\binitiative\b|\broll to hit\b|\byour turn\b|\b(?:ambush(?:es|ed)?|attacks?|attacked|charges?|charged|lunges?|lunged|strikes?|leap(?:s|t)? out|spring(?:s)? (?:out|forth)|burst(?:s)? (?:out|in|through)|surround(?:s|ed)?|closes? in|closing in|opens? fire|draws? (?:a |their |its )?(?:weapons?|blades?|swords?))\b|\b(?:fight|battle|combat) (?:begins|starts|breaks out|erupts)\b|\b(?:monsters?|enem(?:y|ies)|foes?|raiders?|goblins?|wolves|wolf|beasts?|bandits?|cultists?|assassins?|undead|rats?|spiders?|hounds?|demons?)\b[^.!?]{0,60}\b(?:attack|attacks|ambush|charge|charges|lunge|lunges|leap|leaps|spring|burst|surround|close in|closes in|block|blocks|bar|bars|rush|rushes|strike|strikes|emerge|emerges|appear|appears)\b/i;
    let combatOn = false;
    for (const l of logLines) {
      const m = l.match(/^(?:DM|Dungeon Master(?: · [^:]+)?): (.+)$/i);
      if (!m) continue;
      if (OVER_RE.test(m[1])) combatOn = false;
      else if (START_RE.test(m[1])) combatOn = true;
    }
    if (encLine && !fightOver) combatOn = true;
    const inDmCombat = !hero && !human && (askedInit ? (rolledInit || foughtSince) && !fightOver : combatOn && !fightOver);
    if (wantsInit || inDmCombat) {
      const targetMatch = combatCtx.match(/\b(?:hostile |three |two |four |five |six |a |an |the )?(raiders?|goblins?|wolves?|bandits?|cultists?|assassins?|beasts?|monsters?|undead|scavengers?|guards?|soldiers?|rats?|spiders?|hounds?|demons?|foes?|enemies?)\b/i);
      const target = targetMatch ? 'the ' + targetMatch[1].toLowerCase() : 'the nearest foe';
      const wounded = chars.filter(c => c.max && c.hp > 0 && c.hp < c.max * 0.65).sort((a, b) => a.hp - b.hp)[0] || null;
      let healed = false;
    const actions = chars.map(c => {
        if (wantsInit) {
          const r = d(20), dexMod = mod(c.stats.dex), tot = r + dexMod;
          return { who: c.name, text: c.name + ' rolls initiative: ' + tot + ' (d20 ' + r + sg(dexMod) + '), readies for combat, and moves to engage ' + target + '.' };
        }
        const cls = String(c.cls || 'Fighter');
        if (!healed && wounded && /cleric|druid|bard|paladin/i.test(cls)) {
          healed = true;
          const hMod = /paladin|bard/i.test(cls) ? mod(c.stats.cha) : mod(c.stats.wis);
          const amt = Math.max(2, d(8) + Math.max(0, hMod));
          return { who: c.name, text: c.name + ' channels healing for ' + wounded.name + ' (+' + amt + ' HP) and keeps a guard up against ' + target + '.' };
        }
        const r = d(20), atk = attackBonus(c), tot = r + atk;
        const dmgExpr = strikeExpr(c);
        const dmg = localRoll(dmgExpr).total;
        const crit = r === 20 ? ' (critical!)' : r === 1 ? ' (fumble!)' : '';
        const isCaster = /wizard|sorcerer|warlock|cleric|druid|bard/i.test(cls);
        if (isCaster) {
          const sp = cantripOf(c) || 'a combat cantrip';
          return { who: c.name, text: c.name + ' casts ' + sp + ' at ' + target + ' — spell attack ' + tot + ' (1d20' + sg(atk) + ')' + crit + ', ' + dmg + ' damage (' + dmgExpr + ') on a hit.' };
        }
        const verb = /ranger|rogue|artificer/i.test(cls) ? 'lines up a shot at' : /monk|cultivator/i.test(cls) ? 'darts in and strikes' : 'charges in and strikes';
        return { who: c.name, text: c.name + ' ' + verb + ' ' + target + ' — attack roll ' + tot + ' (1d20' + sg(atk) + ')' + crit + ', ' + dmg + ' damage (' + dmgExpr + ') on a hit.' };
      });
      return { actions };
    }
    const DM_REACT = [
      [/\b(fight|attack|monsters?|enem(?:y|ies)|ambush|foes?|beasts?|blade|weapon)\b/i, [', watches for the next threat', ', keeps a hand near a weapon', ', checks the way out']],
      [/\b(merchant|shop|trade|trader|wares|sells?|buys?)\b/i, [', looks over what is for sale', ', keeps an eye on the prices', ', wonders what a fair price would be']],
      [/\b(door|gate|stairs?|tunnel|passage|path|road)\b/i, [', studies the way ahead', ', checks the way ahead for tracks', ', looks for another way through']],
      [/\b(says?|asks?|speaks?|tells?|voice|whispers?|shouts?)\b/i, [', listens closely', ', weighs what was just said', ', waits to hear more']]
    ];
    const react = () => { const hit = DM_REACT.find(x => x[0].test(dmLast)); return pick(hit ? hit[1] : [', waits to see what happens next', ', takes stock of the moment', ', glances around before moving', ', readies for whatever comes next']); };
    /* Grok (Builder), 2026-12-26 (hand-played run 2): a companion had only four stock phrases, so the same line came back
       every few turns. Add a few more, and avoid any phrase used in the companion's last three lines, not just the last one. */
    const QUIP_RUN2 = ['keeps an eye on the road behind', 'shifts their weight and waits', 'adjusts a strap and looks ahead', 'nods once and stays ready'];
    const recentOwn = {};
    for (const l of logLines) { const m = l.match(/^([^:]{1,40}): (.+)$/); if (m && mine.has(m[1].trim())) (recentOwn[m[1].trim()] || (recentOwn[m[1].trim()] = [])).push(m[2].trim()); }
    /* Grok (Builder), 2026-12-30 (batch 7): outside a fight, one companion speaks on roughly one action in three and a half.
       The pattern alternates gaps of three and four actions, and the speaker rotates. */
    const b7Turns = logLines.filter(l => /^(?:DM|Dungeon Master(?: · [^:]+)?): /i.test(l)).length;
    /* Grok (Builder), 2026-12-30 (batch 8): use the DM's actual last turn when it matches this log, and recognize every fight opening. */
    let b8Last = {};
    try { b8Last = JSON.parse(localStorage.getItem('goc-tdm-b8-last') || '{}') || {}; } catch (e) {}
    const b8Match = !!b8Last.text && dmLast.indexOf(b8Last.text) === 0;
    const b8FoeLines = dmLast;
    let b8CompanionFight = b8Match ? !!b8Last.fight :
      /\b(roll to hit|rolls? for initiative|close in|closes in|still in the fight|still has \d+ hit points|remains on its feet|initiative|attacks?|steps? out to meet you|comes? into view|emerges? from cover ahead|squares? up to the party|sizes? up the party|size up the party|circles, looking for an opening|spreads? out in front of you|fan out, ready to strike|spread out to surround you|waits? for the first move|first round is yours|vs AC)\b/i.test(b8FoeLines);
    if (/INITIATIVE ORDER/.test(prompt)) b8CompanionFight = true;
    // Grok (Builder), 2026-12-31 (batch 11): use the DM's actual combat state for this party, even if the shown log differs.
    const b11Party = !!b8Last.b11 && Array.isArray(b8Last.party) && chars.length > 0 && chars.every(c => b8Last.party.includes(c.name));
    const b11Known = b11Party || (b8Match && (b8Last.ended || b8Last.fight));
    if (b11Known) b8CompanionFight = !!b8Last.fight && !b8Last.ended;
    const b8Now = logLines.slice(lastDmAt + 1).map(l => l.match(/^([^:]{1,40}): (.+)$/)).filter(m => m && !mine.has(m[1].trim()) && !/^(DM|Dungeon Master|NOTE|ROLL|ACHIEVEMENT)\b/i.test(m[1].trim())).map(m => ({who:m[1].trim(),text:m[2]}));
    const b8Player = b8Now.filter(x => !hero || x.who === hero).pop();
    if (b8Player && /^(?:i |we )?(?:attack|strike|shoot|charge|lunge|fight)\b/i.test(b8Player.text)) b8CompanionFight = true;
    let b7Speaks = false, b7Start = 0;
    try {
      const bk = 'goc-tdm-chatter';
      const freshStart = /Open this party/.test(prompt);
      const mem = freshStart ? {} : JSON.parse(localStorage.getItem(bk) || '{}');
      const n = (mem.n | 0) + 1;
      b7Speaks = (n % 7) === 2 || (n % 7) === 5;
      b7Start = (mem.spoke | 0);
      const isFightNow = b8CompanionFight;
      if (!isFightNow) localStorage.setItem(bk, JSON.stringify({ n, spoke: b7Start + (b7Speaks ? 1 : 0) }));
    } catch (e) { b7Speaks = (b7Turns % 7) === 2 || (b7Turns % 7) === 5; }
    const actions = chars.map(c => {
      const pool = (hero ? (QUIP[c.cls] || ['watches their lead']) : (QUIP[c.cls] || QUIP.Fighter)).concat(QUIP_MORE[c.cls] || QUIP_MORE.Fighter, QUIP_RUN2);
      const recent = (recentOwn[c.name] || []).slice(-3).join(' ');
      const fresh = pool.filter(b => !recent.includes(b) && !(lastOwn[c.name] || '').includes(b));
      const bit = pick(fresh.length ? fresh : pool);
      // Claude, 2026-12-12 (playtest): every companion line opened "X stays with <hero> and", every turn.
      /* Grok (Builder), 2026-12-27 (Run 5): a quip that already joins two verbs with "and" ("cracks a knuckle and waits")
         read "Han Jun stays with Rowan and cracks a knuckle and waits, then follows Rowan's lead." Such a quip now takes an
         opening without its own "and". */
      const heads = !hero ? [c.name + ' ' + bit]
        : /\band\b/i.test(bit) ? [c.name + ' ' + bit, 'At ' + hero + '\u2019s side, ' + c.name + ' ' + bit, 'Beside ' + hero + ', ' + c.name + ' ' + bit]
        : [c.name + ' stays with ' + hero + ' and ' + bit, c.name + ' ' + bit, 'At ' + hero + '\u2019s side, ' + c.name + ' ' + bit, c.name + ' keeps close to ' + hero + ' and ' + bit];
      /* Grok (Builder), 2026-12-30 (batch 7): companion chatter came on most non-combat actions, nearly always "gesture, then action",
         and readied weapons in shops and towns. Now about one non-combat turn in three or four gets a line from one companion,
         calm places get calm gestures, the shape varies, quotes are wider, and each companion avoids its own recent lines. */
      let b7act = '';
      for (const l of logLines.slice(lastDmAt + 1)) {
        const m = l.match(/^([^:]{1,40}): (.+)$/);
        if (!m || /^(DM|Dungeon Master|NOTE|ROLL|ACHIEVEMENT)\b/i.test(m[1].trim()) || mine.has(m[1].trim())) continue;
        if (hero ? m[1].trim() !== hero : (others.size && !others.has(m[1].trim()))) continue;
        if (/\bd20\b|\d+d\d+|^(attack|save|check|initiative)\b/i.test(m[2])) continue;
        b7act = m[2].trim();
      }
      const b7fight = b8CompanionFight;
      const b7ctx = b7act + ' ' + scene + ' ' + dmLast;
      const b7calm = !b7fight && (/\b(shop|store|market|wares|counter|inn|tavern|rest|sleep|camp|bedroll|town|village|gate|shrine|temple)\b/i.test(b7ctx) || /STARTER TOWN:/.test(prompt) && !/\b(road|wastes|tunnel|ruins)\b/i.test(scene));
      const b7talk = /\b(talk(?:s|ing)?|ask(?:s|ing)?|tell(?:s|ing)?|speak(?:s|ing)?|greet(?:s|ing)?|chat(?:s|ting)?|say(?:s)? to|question(?:s|ing)?)\b/i.test(b7act);
      // Claude Duet, 2026-12-30 (tester 3, entry 79): "No rest. We go back..." gave the companion a bedtime line. A turned-down rest is not a rest.
      const b7noNeg = b7act.replace(/\b(?:no|not|never|without|skip(?:ping)?(?: the)?|don'?t|do not|won'?t|no time (?:to|for)|not going to)\s+(?:a\s+|any\s+|more\s+)?(?:long\s+|short\s+)?(?:rest(?:ing)?|sleep(?:ing)?|camp(?:ing)?|nap(?:ping)?)\b/gi, ' ');
      const b7rest = /\b(rest(?:s|ing)?|sleep(?:s|ing)?|camp(?:s|ing)?|bed(?:s| down)?|turn in)\b/i.test(b7noNeg) && !/\brest of\b/i.test(b7noNeg);
      if (!b7fight) {
        const b7speaker = chars[b7Start % chars.length];
        if ((hero || !human) && (!b7Speaks || c !== b7speaker)) return { who: c.name, text: '' };
      } else if (hero && Math.random() < 0.5) return { who: c.name, text: '' };
      const b7recent = (recentOwn[c.name] || []).slice(-4).join(' | ');
      const b7pick = arr => { const f = arr.filter(x => !b7recent.includes(x.replace(/^[\s,"]+|["\s]+$/g, '').slice(0, 28))); return pick(f.length ? f : arr); };
      /* Grok (Builder), 2026-12-30 (batch 9): actions and quotes both follow the actual place. */
      const b9LeaveShop = /\b(?:leave|exit|walk out of|step out of)\s+(?:the\s+)?(?:shop|store|market)\b/i.test(b7act);
      const b9HeadOut = !b9LeaveShop && (/\b(head out|head toward|head to|set out|leave (?:town|the town)|travel|journey|press on|follow the road|walk down the road|onward)\b/i.test(b7act) || (/\bgo(?:es)? to\b/i.test(b7act) && !/\b(shops?|store|market)\b/i.test(b7act)));
      const b9DmLeft = /\b(sets out|set out|leaves .+ behind|falls behind as the party sets out|follows the road out|takes the road)\b/i.test(dmLast);
      const b11BackToTown = /^(?:(?:i|we|let's|let us)\s+)?(?:return|go back|walk back|head back|travel back|run back|make (?:my|our) way back)\b.*\b(?:town|village|city|mossgate|dimwater)\b/i.test(b7act)
        || /^(?:(?:i|we)\s+)?(?:return|go|walk|head)\s+(?:back\s+)?(?:to\s+)?(?:the\s+)?(?:town|village|city)\b/i.test(b7act);
      const b9Stored = (b8Match || b11Party) && b8Last.place && (!b8Last.scene || scene === 'the scene' || scene === b8Last.scene);
      const b9TownScene = !!b9TownAt(scene) || /\b(town|village|city|square|inn|tavern|temple|shrine|market|street|lobby)\b/i.test(scene) ||
        /\b(Frostfang Hold|Frostline Depot|Glasspan|Lotus Lake Hermitage|Reedwater Stilts|Snow Gate Shrine|Mossgate|Dimwater|Guild Row|Outer Court)\b/i.test(scene);
      const b9ShopScene = /\b(shops?|store|market)\b/i.test(scene) || b9Towns().some(t => (t.shops || []).some(sh => String(sh.name).toLowerCase() === scene.toLowerCase()));
      const b9ShopAction = /\b(shops?|shopping|store|market|browse|buy|sell|haggle|wares)\b/i.test(b7act);
      let b9Place;
      if (b7fight) b9Place = 'fight';
      else if (b11BackToTown) b9Place = 'town';
      else if (b9HeadOut || b9DmLeft) b9Place = 'road';
      else if (b9LeaveShop) b9Place = 'town';
      else if (b9Stored) b9Place = b9ShopAction ? 'shop' : b8Last.place === 'fight' ? ((b9TownScene || b9TownAt(b8Last.scene)) ? 'town' : 'road') : b8Last.place;
      else if (b9ShopAction || b9ShopScene) b9Place = 'shop';
      else if (/\b(shows you the wares|spreads wares|on the counter|counts out|will pay \d|shopkeeper|shops pay)\b/i.test(dmLast)) b9Place = 'shop';
      else if (b9TownScene) b9Place = 'town';
      else if (/\b(road|wastes|tunnel|ruins|valley|forest|wilderness|wilds|floor \d|dungeon|path|cave|hills|marsh|desert)\b/i.test(scene)) b9Place = 'road';
      else if (/\b(town|townsfolk|innkeeper|villagers|in the square|tavern)\b/i.test(dmLast) || /STARTER TOWN:/.test(prompt)) b9Place = 'town';
      else b9Place = 'road';
      const b9Game = (hero || 'party') + '|' + chars.map(x => x.name).sort().join(',');
      let b7bit = b9PickAction(b9Game, B9_ACTIONS[b9Place] ? b9Place : 'road', logLines);
      const w = hero || humanWho || 'the others';
      let b7tail = '';
      if (b7fight) b7tail = human ? ', then ' + b7pick(['moves up to cover ' + humanWho, 'keeps watch on the enemy flank', 'braces for the next attack']) : '';
      else {
        const calmTails = b7rest ? ['settles down nearby', 'checks the packs before sitting', 'finds a spot by the wall'] : b7talk ? ['listens along', 'waits nearby', 'nods along'] : b9Place === 'shop' ? ['waits by the counter', 'gives the shopkeeper some room', 'looks over the shelves'] : b9Place === 'town' ? ['watches the passersby', 'stands clear of the passing crowd', 'waits nearby'] : ['scans the distance', 'walks alongside', 'stays within arm\'s reach'];
        b7tail = ' ' + b7pick(calmTails);
      }
      const shape = Math.floor(Math.random() * 3);
      if (b7fight && human && /\b(spare|mercy|surrender|let (?:them|him|her|it) (?:go|live|flee)|talk|ask|say|tell|persuade)\b/i.test(human)) b7tail = ', then ' + backLine(human, humanWho);
      let text;
      if (!b7fight && !hero && human) {
         /* Grok (Builder), 2026-12-30: with no single main character, AI characters still answer another player. */
         text = c.name + ' ' + b7bit + ', then ' + (b7talk ? 'lets ' + humanWho + ' do the talking'
           : b7rest ? 'settles nearby and keeps an eye on the packs'
           : 'nods to ' + humanWho) + '.';
       }
       else if (b7fight) text = c.name + ' ' + b7bit + (b7tail || '') + '.';
      else if (b7act && shape === 0) text = c.name + ' ' + b7bit + ', while ' + w + ' ' + (b7talk ? 'does the talking' : b7rest ? 'settles down to rest' : 'gets on with it') + '.';
      else if (b7act && shape === 1) text = 'While ' + w + ' ' + (b7rest ? 'rests' : b7talk ? 'speaks' : 'is busy') + ', ' + c.name + ' ' + b7bit + '.';
      else if (shape === 2) { const b10v = x => (String(x).trim().split(/\s+/)[0] || '').toLowerCase(); text = c.name + ' ' + b7bit + (b7bit.includes(' and ') || /\bwait/.test(b7bit) || (b7tail && b10v(b7bit) === b10v(b7tail)) ? '' : ', and ' + b7tail.trim()) + '.'; }
      else text = c.name + ' ' + b7bit + '.';
      /* Grok (Builder), 2026-12-31 (batch 13): avoid repeating the same look or watch in one companion line. */
      if (b7bit && b7tail && (text === c.name + ' ' + b7bit + b7tail + '.' || text === c.name + ' ' + b7bit + ', and ' + b7tail.trim() + '.')) {
        const look = x => /\b(watch\w*|guard\w*|looks?|scans?|studies|checks the horizon|keeps an eye)\b/i.test(x);
        if ((look(b7bit) && look(b7tail))) text = c.name + ' ' + b7bit + '.';
      }
      text = text.replace(/\.\./g, '.');
      /* Grok (Builder), 2026-12-30 (batch 8): quotes fit the place, and no companion repeats a quote used earlier in this game. */
      const Q8 = {
        fight: ['"On your left."', '"I have this one."', '"Watch the flank."', '"Keep them off you."', '"Here they come."', '"Stay together."', '"I will cover you."', '"Watch its reach."', '"Behind me, if you are hurt."', '"Do not let it through."', '"Hold your ground."', '"Mind your footing."', '"Together, now."', '"Keep your guard up."'],
        rest: ['"I will take the first watch."', '"Wake me if anything moves."', '"A quiet night would be nice."', '"Get some sleep. I am fine."', '"My feet could use the rest."', '"I will keep watch for a while."'],
        townRest: ['"A real bed will do us good."', '"It is nice to sleep under a roof."', '"I could sleep until noon."', '"We are safe here for tonight."'],
        shop: ['"Mind the prices here."', '"We could use more supplies."', '"Could we buy another round of supplies?"', '"Check what is left in the purse."', '"Do not let them talk us into paying double."', '"That gear looks well made."', '"Save some coin for later."', '"Let me know if you need a hand carrying that."'],
        shopTalk: ['"Ask what else they keep on the shelves."', '"See if they can give us a better price."', '"Maybe they can tell us more about these wares."', '"Ask whether they buy spare equipment."'],
        townTalk: ['"See if they know anything useful."', '"Ask what has been happening around town."', '"I would like to hear what they know."', '"Ask where the locals go for a good meal."', '"Perhaps this one can help."', '"Go on, I am listening."'],
        talk: ['"See if they know anything useful."', '"Ask about the road ahead."', '"I would like to hear what they know."', '"Let us listen carefully."', '"Perhaps this one can help."', '"Go on, I am listening."'],
        town: ['"I could use a hot meal."', '"Friendly place, or so it seems."', '"It is good to be behind walls for a while."', '"There is plenty going on here."', '"Let us not lose each other in the crowd."', '"This town has seen better days."', '"I wonder where all these people are going."', '"We should see what this place has to offer."'],
        road: ['"Which way now?"', '"Keep your eyes open."', '"Smells like rain, or worse."', '"I wonder what is out there."', '"Slow down, I am right here."', '"Nice day for it, if nothing jumps us."', '"Stay close, the way ahead is unclear."', '"I do not like how quiet it is."', '"There may be tracks along here."', '"Let us keep moving while we can."', '"Call out if you see anything."', '"One step at a time."']
      };
      const quotes = b9Place === 'fight' ? Q8.fight
        : b9Place === 'shop' ? (b7rest ? Q8.townRest : b7talk ? Q8.shopTalk : Q8.shop)
        : b9Place === 'town' ? (b7rest ? Q8.townRest : b7talk ? Q8.townTalk : Q8.town)
        : b7rest ? Q8.rest : b7talk ? Q8.talk : Q8.road;
      let say = '';
      if (Math.random() < (b7fight ? 0.35 : 0.5)) {
        const quoteKey = 'goc-tdm-b8-quotes';
        const quoteGame = (hero || 'party') + '|' + chars.map(x => x.name).sort().join(',');
        const used = b8QuoteMem[quoteGame] || (b8QuoteMem[quoteGame] = b8LoadQuotes(quoteGame));
        const quotePool = b9Place === 'shop' && b7talk && !b7rest ? quotes.concat(Q8.shop)
          : b9Place === 'town' && b7talk && !b7rest ? quotes.concat(Q8.town) : quotes;
        const primary = quotes.filter(q => !used.includes(q) && !logLines.some(l => l.includes(q)));
        const unused = primary.length ? primary : quotePool.filter(q => !used.includes(q) && !logLines.some(l => l.includes(q)));
        if (unused.length) {
          const q = pick(unused);
          used.push(q);
          say = ' ' + q;
          try { localStorage.setItem(quoteKey, JSON.stringify({ game: quoteGame, used })); } catch (e) {}
        }
      }
      return { who: c.name, text: text + say };
    });
    // The page posts every returned action as a card, so silent companions must not be returned.
    return { actions: actions.filter(a => a && String(a.text || '').trim()) };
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
  async function subgod(prompt) {
    const name = (prompt.match(/You are ([^,]+),/) || [])[1] || 'The watcher';
    const al = (prompt.match(/a ([A-Za-z ]+?) god of/) || [])[1] || 'watchful';
    const turn = +((prompt.match(/\bturn (\d+)/i) || [])[1] || 0);
    const parties = [...prompt.matchAll(/^- ([^(\n]{2,40}) \(([^\n]+)/gm)].filter(m => !/power\s+\d/i.test(m[2])).map(m => m[1].trim()).filter((v, i, a) => a.indexOf(v) === i).slice(0, 6);
    const factions = [...prompt.matchAll(/^- ([^(\n:]{3,48}) \([^)\n]*power/gm)].map(m => m[1].trim()).slice(0, 6);
    const world = worldOf(prompt);
    const cat = await catalog(world);
    const tone = /Evil/.test(al)
      ? 'I praise what is sharp, and I do not hurry to save the soft.'
      : /Good/.test(al)
        ? 'I mark who still protects someone else, and I want them to last.'
        : 'I keep the count, and I do not take a side before the hour demands it.';
    const settles = cat.settlements.length ? cat.settlements : [{ name: 'the road', trouble: 'travelers are choosing sides', desc: 'A place between holds.' }];
    const evs = cat.events.length ? cat.events : [{ name: 'a rumor', text: 'Something old is moving.' }];
    const gods = (cat.gods || []).filter(g => normName(g.name) !== normName(name));
    const facBooks = cat.factions || [];
    let settle = settles[(turn + 1) % settles.length];
    const wPlaces = subgodPlaces(prompt);
    if (wPlaces.length && !(settle && onMap(wPlaces, settle.name))) settle = { name: wPlaces[(turn + 1) % wPlaces.length] };
    else if (!wPlaces.length && /WORLD: .+turn \d+/.test(prompt) && /PARTIES:/.test(prompt)) settle = { name: 'the wider world' };
    const ev = evs[turn % evs.length];
    const god = gods.length ? gods[turn % gods.length] : null;
    const facName = factions[turn % Math.max(1, factions.length)] || (facBooks[turn % Math.max(1, facBooks.length)] || {}).name;
    const facBook = findNamed(facBooks, facName);
    const party = parties.length ? parties[turn % parties.length] : '';
    const focus = turn % 4;
    const rumors = cat.rumors || [];
    const rumor = rumors.length ? rumors[turn % rumors.length] : null;
    const posted = (cat.quests || []).length ? cat.quests[(turn + 3) % cat.quests.length] : null;
    let body;
    if (focus === 0) {
      body = (facName || 'A faction') + ' moves at ' + settle.name + (facBook && facBook.agenda ? ', still bent on this: ' + words(facBook.agenda, 14).replace(/[.!?]+$/, '') : '') /* Claude Duet, 2026-12-14: was "...in blood.." */ + '. ' + (settle.trouble ? 'The local trouble is ' + settle.trouble + '. ' : '') + (party ? party + ' is the company closest to it.' : 'No company is close enough to matter yet.');
    } else if (focus === 1) {
      body = settle.name + (settle.region ? ' (' + settle.region + ')' : '') + ' is the place I keep looking at. ' + (settle.desc ? settle.desc.replace(/[.\s]+$/, '') + '. ' : '') + (settle.trouble ? 'What will break first: ' + settle.trouble.replace(/[.\s]+$/, '') + '. ' : '') + (party ? 'I would send ' + party + ' there before the trouble picks its own heroes.' : 'It can wait one more night.');
      if (posted && posted.hook) body += ' A posted job: ' + words(posted.title + '. ' + posted.hook, 18);
    } else if (focus === 2) {
      body = 'The old story called ' + ev.name + ' is stirring' + (settle ? ' near ' + settle.name : '') + '. ' + (ev.text ? words(ev.text, 28) + ' ' : '') + (factions[0] ? factions[0] + ' will try to own it. ' : '') + tone;
      if (rumor) body += ' A rumor from the books: ' + words(rumor.text, 14);
    } else {
      body = (god ? god.name + (god.title ? ', ' + god.title + ', ' : ' ') + 'showed a sign' + (god.lore ? ': ' + words(god.lore, 20) : '') + '. ' : 'The sky was ordinary. ') + (party ? party + ' walked under it. ' : '') + tone;
    }
    const recent = (prompt.split('RECENT HAPPENINGS:')[1] || '').split('\n').map(s => s.trim()).filter(s => s && !/^Little has happened/i.test(s));
    const news = recent.length ? ' Since the last watch: ' + words(recent[recent.length - 1].replace(/^- /, ''), 18) + '.' : '';
    const report = words(name + ', turn ' + turn + '. ' + body + news, 120).replace(/([^.])\.\.(?!\.)/g, '$1.'); // Claude Duet, 2026-12-14: book lines that end in a period got a second one ("at night.. The")
    const quest = party ? { party, text: words((focus === 2 ? 'Go to ' + ev.name : 'Go to ' + settle.name) + ' before the next dawn', 16) } : null;
    /* Grok (Builder), 2026-12-25 (polish): the Pantheon report card and feed already print the sub-god's name before the
       headline, so starting the headline with the name showed it twice ("The Blood Moon Matriarch: The Blood Moon Matriarch: ..."). */
    const headWhat = String((focus === 2 ? ev.name : settle.name) || '');
    return { headline: words(headWhat.charAt(0).toUpperCase() + headWhat.slice(1), 12), report, quest };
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
    const groups = worldOf(prompt) === 'P' ? 'these sects and bands' : 'these companies';
    return words('When the dust settled, the world kept the dents ' + groups + ' had made in it. ' + (quest ? 'The great quest, ' + quest + ', did not belong to any one banner. ' : '') + bits.join(' ') + ' A road is already wearing itself in past the Veil, and the next band to walk it will hear these names still spoken.', 220);
  }

  function strikeCount(c) {
    const lv = Math.max(1, +(c && c.level) || 1);
    const cls = String((c && c.cls) || '');
    if (/fighter/i.test(cls)) return lv >= 20 ? 4 : lv >= 11 ? 3 : lv >= 5 ? 2 : 1;
    /* Claude, 2026-12-12 (class powers): a cantrip is one attack a turn; only Eldritch Blast adds beams (1/2/3/4 at 1/5/11/17).
       Casters used to get both more dice and more attacks. Sinful One is a weapon warrior (Extra Attack at 5), not a caster.
       Cultivator's Qi Strike gives a bonus unarmed strike, like the Monk. Bards fight with a weapon. */
    if (/warlock/i.test(cls)) return (pickedCantrip(c) || 'Eldritch Blast') !== 'Eldritch Blast' ? 1 : lv >= 17 ? 4 : lv >= 11 ? 3 : lv >= 5 ? 2 : 1; // Claude Duet, 2026-12-17: beams only for Eldritch Blast
    if (/wizard|sorcerer|cleric|druid|bard/i.test(cls)) return 1;
    if (/rogue/i.test(cls)) return 1;
    if (/monk|cultivator/i.test(cls)) return lv >= 5 ? 3 : 2; // Claude, 2026-12-12: Martial Arts / Qi Strike bonus strike (+ Extra Attack at 5)
    return lv >= 5 ? 2 : 1;
  }
  // Claude, 2026-12-12 (playtest): casters' attacks read as weapon swings; now the line names the cantrip.
  /* Claude Duet, 2026-12-17 (hero choices): spells picked at hero creation (choices.js). CH() is null in tests without choices.js. */
  const CH = () => (typeof window !== 'undefined' && window.gocChoices) || null;
  const knowsSp = (c, sp) => { const C = CH(); return !C || C.knows(c, sp); };
  const pickedCantrip = c => { const C = CH(); return C ? C.atkCantrip(c) : ''; };
  /* Claude Duet, 2026-12-22 (class balance, for Grok): a Bard is proficient with a rapier, and a 1d4 Vicious Mockery left a
     level-1 Bard winning 23% of solo runs. A Bard above half hit points now fights with the blade (1d8 + Dex or Str); a hurt
     Bard falls back on Vicious Mockery, whose disadvantage protects them. */
  const bardSteel = c => !!c && /bard/i.test(String(c.cls || '')) && +c.max > 0 && +c.hp > +c.max / 2;
  function cantripOf(c) {
    if (bardSteel(c)) return '';
    const pc = pickedCantrip(c); if (pc && /wizard|sorcerer|cleric|druid|warlock|bard/i.test(String((c || {}).cls || ''))) return pc;
    const k = String((c || {}).cls || '');
    return /wizard|sorcerer/i.test(k) ? 'Fire Bolt' : /warlock/i.test(k) ? 'Eldritch Blast' : /cleric/i.test(k) ? 'Sacred Flame' : /druid/i.test(k) ? 'Produce Flame' : /bard/i.test(k) ? 'Vicious Mockery' : ''; // Claude (helper), 2026-12-12: Bards mock
  }
  /* Claude Duet, 2026-12-14 (crafting everything, player's guides "Quality"): a Fine weapon adds 1 to attack rolls; a Masterwork
     weapon is named "+1" and adds 1 to attack and damage, like any +N weapon. Cantrip casters don't swing the weapon. */
  function wieldQ(c) {
    const w = String((c && c.wield) || '').replace(/\s*\(.*$/, '');
    if (!w || /wizard|sorcerer|cleric|druid|warlock|bard/i.test(String((c && c.cls) || ''))) return { atk: 0, dmg: 0 };
    /* Claude Duet, 2026-12-23 (class balance, for Grok): the item's own text in brackets counts too. Before, a fused or loaded
       weapon's "plus 2d6 fire, +2 to attack and damage" did nothing in a fight without the AI, so weapon and ammunition fusions
       (Jonathan: "fuse weapons and ammunition together to get better damage output or more elemental") only changed the name.
       The extra element dice are capped by rarity, so a big grid can't stack them past what a magic weapon gives: 1d6 for
       uncommon or less, 2d6 rare (Flame Tongue), 3d6 very rare, 4d6 legendary. */
    const nt = (String((c && c.wield) || '').match(/\((.*)$/) || [])[1] || '';
    const plus = Math.max(+((w.match(/\+(\d)\b/) || [])[1] || 0), +((nt.match(/\+(\d) to attack and damage/) || [])[1] || 0));
    const cap = /legendary|artifact/i.test(nt) ? 14 : /very rare/i.test(nt) ? 10.5 : /\brare\b/i.test(nt) ? 7 : /uncommon/i.test(nt) ? 3.5 : 7;
    /* Grok (Builder), 2026-12-28: an odd invention can add a flat amount ("plus 1 force"); it counts too. bits keeps each
       element's dice so the fight log can name them. */
    const ELW = 'acid|cold|fire|force|lightning|necrotic|poison|psychic|radiant|thunder';
    const ds = [...String((nt.match(/\bplus ([^;]*)/i) || [])[1] || '').matchAll(new RegExp('(\\d+)(?:d(\\d+))?\\s+(' + ELW + ')\\b', 'gi'))].map(m => ({ n: +m[1], f: m[2] ? +m[2] : 0, t: m[3].toLowerCase() })).sort((a, b) => b.n * (b.f + 1) - a.n * (a.f + 1));
    let left = cap, extra = '', bits = [];
    for (const d of ds) { let n = d.n; const avg = x => d.f ? x * (d.f + 1) / 2 : x; while (n > 0 && avg(n) > left) n--; if (n > 0) { const e = d.f ? n + 'd' + d.f : String(n); extra += '+' + e; bits.push({ expr: e, type: d.t }); left -= avg(n); } }
    return { atk: plus + (/^fine\b/i.test(w) ? 1 : 0), dmg: plus, extra, bits, name: w };
  }
  function strikeBaseExpr(c) { const e = strikeExpr0(c), q = wieldQ(c), du = ((styleOf(c) === 'Dueling') && !/wizard|sorcerer|cleric|druid|warlock|bard/i.test(String((c && c.cls) || ''))) ? 2 : 0, b = q.dmg + du; return b ? e + sg(b) : e; }
  function strikeExpr(c) { const q = wieldQ(c); return strikeBaseExpr(c) + (q.extra || ''); } // Claude Duet, 2026-12-16: Dueling style +2 damage; 2026-12-23: plus the wielded item's element dice (wieldQ)
  /* Grok (Builder), 2026-12-28: ammo checks (stop empty bows from firing) and crafted ammunition parsing. */
  function weaponAmmoKind(c) {
    const w = String((c && c.wield) || '').replace(/\s*\(.*$/, '').trim();
    if (!w) return '';
    if (/crossbow|bolt-thrower/i.test(w)) return 'bolts';
    if (/\bbow\b|shortbow|longbow|recurve/i.test(w)) return 'arrows';
    if (/blowgun/i.test(w)) return 'needles';
    if (/\bsling\b|pistol|rifle|shotgun|carbine|\bgun\b/i.test(w)) return 'bullets';
    return '';
  }
  function ammoMatchRe(kind) {
    if (kind === 'arrows') return /\barrows?\b|\bquiver\b/i;
    if (kind === 'bolts') return /\bbolts?\b/i;
    if (kind === 'needles') return /\bneedles?\b|\bdarts?\b/i;
    if (kind === 'bullets') return /\bbullets?\b|\bshells?\b|\brounds?\b|\bammo(?:nition)?\b|\bsling stones?\b|\bcells?\b/i;
    return /$^/;
  }
  function entryCount(t) {
    const s = String(t || '').trim();
    const lead = s.match(/^(\d+)\s+/);
    if (lead) return +lead[1];
    const bare = s.replace(/\s*\(.*$/, '').trim();
    const tail = bare.match(/[×x]\s*(\d+)\s*$/i);
    if (tail) return +tail[1];
    const pcs = s.match(/\b(\d+)\s+pieces? of ammunition\b/i);
    if (pcs) return +pcs[1];
    return 1;
  }
  function hasAmmo(c, kind) {
    if (!kind) return true;
    const gearStr = String((c && c.gear) || '').trim();
    if (!gearStr) return true; // balance harness sheets carry no gear list
    const wNote = (String((c && c.wield) || '').match(/\((.*)$/) || [])[1] || '';
    const wAmmo = wNote.match(/\b(\d+)\s+(arrows?|bolts?|bullets?|needles?|shots?|rounds?|shells?|cells?)\b/i);
    if (wAmmo && +wAmmo[1] > 0 && ammoMatchRe(kind).test(wAmmo[2])) return true;
    const re = ammoMatchRe(kind);
    for (const e of gearEntries(gearStr)) {
      const bare = e.replace(/^\d+\s+/, '').replace(/\s*\(.*$/, '').replace(/\s*[×x]\s*\d+\s*$/i, '').trim();
      if (/\b(bow|shortbow|longbow|recurve|crossbow|bolt-thrower|pistol|rifle|shotgun|carbine|gun|sling|blowgun)\b/i.test(bare)) {
        const em = e.match(/\b(\d+)\s+(arrows?|bolts?|bullets?|needles?|shots?|rounds?|shells?|cells?)\b/i);
        if (em && +em[1] > 0 && re.test(em[2])) return true;
        continue;
      }
      if ((re.test(bare) || (/pieces? of ammunition/i.test(e) && re.test(e))) && entryCount(e) > 0) return true;
    }
    return false;
  }
  function craftedAmmoList(c, kind) {
    if (!kind) return [];
    const gearStr = String((c && c.gear) || '').trim();
    if (!gearStr) return [];
    const re = ammoMatchRe(kind);
    const ELW = 'acid|cold|fire|force|lightning|necrotic|poison|psychic|radiant|thunder';
    const out = [];
    for (const e of gearEntries(gearStr)) {
      if (entryCount(e) <= 0) continue;
      if (!/each hit deals/i.test(e)) continue;
      const bare = e.replace(/^\d+\s+/, '').replace(/\s*\(.*$/, '').replace(/\s*[×x]\s*\d+\s*$/i, '').trim();
      if (!re.test(bare) && !re.test(e)) continue;
      const nt = (e.match(/\((.*)$/) || [])[1] || '';
      const dealt = (nt.match(/each hit deals\s+([^;)]+?)(?:\s+more|\s*;|$)/i) || [])[1] || '';
      const bits = [...dealt.matchAll(new RegExp('(\\d+)(?:d(\\d+))?\\s+(' + ELW + ')\\b', 'gi'))].map(m => ({ expr: m[2] ? m[1] + 'd' + m[2] : m[1], type: m[3].toLowerCase() }));
      const plus = +((nt.match(/\+(\d+)\s+to (?:the )?attack/i) || [])[1] || 0);
      const rideM = nt.match(/on a hit\s+([^;)]+)/i) || nt.match(/more,\s*(?:\+\d+[^,;)]*,\s*)?and\s+([^;)]+)/i);
      const rider = rideM ? rideM[1].trim().replace(/\.$/, '') : '';
      if (bits.length || plus || rider) out.push({ entry: e, itemName: bare, plus, bits, rider });
    }
    return out;
  }
  function pickCraftedAmmo(c, kind, actText) {
    const list = craftedAmmoList(c, kind);
    if (!list.length) return null;
    const t = String(actText || '').toLowerCase();
    if (/\bplain\s+(?:arrows?|bolts?|bullets?|needles?)\b/.test(t)) return null;
    for (const a of list) {
      if (t.includes(a.itemName.toLowerCase())) return a;
      const words = a.itemName.toLowerCase().split(/[^a-z]+/).filter(w => w.length >= 4 && !/^(arrows?|bolts?|bullets?|needles?|laced|tipped)$/.test(w));
      if (words.some(w => t.includes(w)) || a.bits.some(b => t.includes(b.type))) return a;
    }
    return list[0];
  }
  function spendGearOne(c, itemName) {
    if (!c || !c.gear || !itemName) return;
    const needle = String(itemName).toLowerCase();
    let done = false;
    c.gear = gearEntries(c.gear).map(x => {
      if (done) return x;
      const t = x.trim();
      const bare = t.replace(/^\d+\s+/, '').replace(/\s*\(.*$/, '').replace(/\s*[×x]\s*\d+\s*$/i, '').trim();
      if (bare.toLowerCase() !== needle && !bare.toLowerCase().startsWith(needle)) return x;
      done = true;
      const q = entryCount(t);
      if (q <= 1) return '';
      if (/^\d+\s+/.test(t)) return (q - 1) + ' ' + t.replace(/^\d+\s+/, '');
      if (/[×x]\s*\d+/i.test(t.replace(/\s*\(.*$/, ''))) return t.replace(/([×x]\s*)\d+/i, '$1' + (q - 1));
      if (/\b\d+\s+pieces? of ammunition\b/i.test(t)) return t.replace(/\b\d+(\s+pieces? of ammunition)\b/i, (q - 1) + '$1');
      return '';
    }).filter(Boolean).join('; ');
  }
  /* end Claude Duet (crafting everything) */
  function strikeExpr0(c) {
    c = c || {};
    const lv = Math.max(1, +c.level || 1);
    const cls = String(c.cls || '');
    const s = c.stats || {};
    const best = Math.max(s.str || 10, s.dex || 10, s.int || 10, s.wis || 10, s.cha || 10);
    // Claude, 2026-12-12 (playtest): a caster's attack is a cantrip, so it gains a die at levels 5, 11 and 17 like the 5e cantrips do.
    /* Claude, 2026-12-12 (class powers): cantrips by the rules. Fire Bolt d10, Sacred Flame and Produce Flame d8, no ability
       modifier (a Cleric adds Wisdom from 8th, Potent Spellcasting). Eldritch Blast is 1d10 a beam, plus Charisma from 2nd
       (Agonizing Blast). Class dice from the books: Sin Die (Sinful One), Maw Die (Gorger), Qi Die (Cultivator). */
    const tierN = lv >= 17 ? 4 : lv >= 11 ? 3 : lv >= 5 ? 2 : 1;
    /* Claude Duet, 2026-12-17: a picked attack cantrip sets the die (Ray of Frost d8, Poison Spray d12...). Eldritch Blast keeps its beams. */
    if (/bard/i.test(cls) && bardSteel(c)) return '1d8' + sg(mod(Math.max(s.dex || 10, s.str || 10))); // Claude Duet, 2026-12-22: the blade while healthy
    const pc = /wizard|sorcerer|cleric|druid|warlock|bard/i.test(cls) ? pickedCantrip(c) : '', pcd = pc && CH().ATK[pc];
    if (pcd && pc !== 'Eldritch Blast' && !(pc === 'Vicious Mockery' && /bard/i.test(cls))) return tierN + pcd[0] + (/cleric/i.test(cls) && lv >= 8 ? sg(mod(s.wis)) : '');
    if (/wizard|sorcerer/i.test(cls)) return tierN + 'd10';
    if (/cleric/i.test(cls)) return tierN + 'd8' + (lv >= 8 ? sg(mod(s.wis)) : '');
    if (/druid/i.test(cls)) return tierN + 'd8';
    if (/warlock/i.test(cls)) return '1d10' + (lv >= 2 ? sg(mod(s.cha)) : '');
    // Claude (helper), 2026-12-12 (balance): Vicious Mockery, 1d4 psychic (2d4 at 5th, 3d4 at 11th, 4d4 at 17th); the foe also has disadvantage on its next attack.
    if (/bard/i.test(cls)) return (lv >= 17 ? 4 : lv >= 11 ? 3 : lv >= 5 ? 2 : 1) + 'd4';
    if (/sinful/i.test(cls)) {
      const sub = String(c.sub || '');
      const wpn = /wrath/i.test(sub) ? '2d6' : /gluttony/i.test(sub) ? '1d10' : /envy|lust/i.test(sub) ? '1d4' : /greed/i.test(sub) ? '1d6' : '1d8';
      return wpn + '+1d' + (lv >= 17 ? 10 : lv >= 11 ? 8 : lv >= 5 ? 6 : 4) + sg(mod(s.cha) + (lv >= 17 ? 1 : 0));
    }
    const classDie = lv >= 17 ? 12 : lv >= 11 ? 10 : lv >= 5 ? 8 : 6;
    if (/gorger/i.test(cls)) return '1d' + classDie + sg(mod(Math.max(s.str || 10, s.con || 10)));
    if (/cultivator/i.test(cls)) return '1d' + classDie + sg(mod(Math.max(s.dex || 10, s.con || 10)));
    if (/rogue/i.test(cls)) {
      const dice = Math.max(1, Math.ceil(lv / 2));
      return '1d8+' + dice + 'd6' + sg(mod(Math.max(s.dex || 10, s.str || 10)));
    }
    let flat = mod(Math.max(s.str || 10, s.dex || 10));
    if (/monk/i.test(cls)) return '1d' + (lv >= 17 ? 10 : lv >= 11 ? 8 : 6) + sg(flat); // Claude, 2026-12-12: Martial Arts die
    if (/barbarian/i.test(cls)) flat += lv >= 16 ? 4 : lv >= 9 ? 3 : 2;
    return '1d' + (lv >= 11 ? 10 : 8) + sg(flat);
  }
  /* Claude Duet, 2026-12-16 (hero choices): resistances and styles picked at hero creation (choices.js). */
  function resists(c, dt) { return !!dt && Array.isArray(c && c.resist) && c.resist.indexOf(String(dt).toLowerCase()) >= 0; }
  /* Grok (Builder), 2026-12-28: the parsed sheet has no rc; the fighting style is in the sheet's notes
     ("Choices: Fighting Style: Archery (+2 to attack rolls with ranged weapons)." or "Hunter's Style: Archery"). */
  function styleOf(c) {
    const rc = ((c && c.rc) || {}).style;
    if (rc) return rc;
    const m = String((c && c.notes) || '').match(/(?:Fighting Style|Hunter's Style):\s*([A-Za-z][A-Za-z ]*?)\s*(?:\(|;|\.|,|$)/i);
    return m ? m[1].trim() : '';
  }
  /* Grok (Builder), 2026-12-31 (batch 15): the page passes a hero's chosen spells in the sheet's notes, not as rc. */
  const B15_CANT = ['Acid Splash', 'Chill Touch', 'Dancing Lights', 'Druidcraft', 'Eldritch Blast', 'Fire Bolt', 'Guidance', 'Light', 'Mage Hand', 'Mending', 'Message', 'Minor Illusion', 'Poison Spray', 'Prestidigitation', 'Produce Flame', 'Ray of Frost', 'Resistance', 'Sacred Flame', 'Shillelagh', 'Shocking Grasp', 'Spare the Dying', 'Thaumaturgy', 'Thorn Whip', 'True Strike', 'Vicious Mockery', 'Arcane Spark', 'Chilling Breath', 'Flicker', 'Soothe', 'Static Touch', 'Ping', 'Qi Bolt', 'Lotus Step'];
  const B15_ATK = { 'Eldritch Blast': ['d10', 'force'], 'Fire Bolt': ['d10', 'fire'], 'Static Touch': ['d10', 'lightning'], 'Qi Bolt': ['d10', 'force'], 'Poison Spray': ['d12', 'poison'], 'Ray of Frost': ['d8', 'cold'], 'Chill Touch': ['d8', 'necrotic'], 'Shocking Grasp': ['d8', 'lightning'], 'Sacred Flame': ['d8', 'radiant'], 'Produce Flame': ['d8', 'fire'], 'Arcane Spark': ['d8', 'lightning'], 'Acid Splash': ['d6', 'acid'], 'Thorn Whip': ['d6', 'piercing'], 'Chilling Breath': ['d6', 'cold'], 'Vicious Mockery': ['d4', 'psychic'] };
  // [dice, damage type, saving throw, targets, half damage on a successful save]
  const B15_DMG = {
    'Acid Splash': ['1d6', 'acid', 'dex', 2, false], 'Poison Spray': ['1d12', 'poison', 'con', 1, false],
    'Sacred Flame': ['1d8', 'radiant', 'dex', 1, false], 'Vicious Mockery': ['1d4', 'psychic', 'wis', 1, false],
    'Chilling Breath': ['1d6', 'cold', 'con', 99, false],
    'Burning Hands': ['3d6', 'fire', 'dex', 99, true], 'Thunderwave': ['2d8', 'thunder', 'con', 99, true],
    'Magic Missile': ['3d4+3', 'force', 'auto', 1, false], 'Chromatic Orb': ['3d8', 'fire', '', 1, false],
    'Water Whip': ['3d6', 'bludgeoning', 'str', 1, false], 'Witch Bolt': ['1d12', 'lightning', '', 1, false],
    'Dissonant Whispers': ['3d6', 'psychic', 'wis', 1, true], 'Hellish Rebuke': ['2d10', 'fire', 'dex', 1, true],
    'Earthen Grasp': ['1d6', 'bludgeoning', 'str', 1, false],
    'Fireball': ['8d6', 'fire', 'dex', 99, true], 'Shatter': ['3d8', 'thunder', 'con', 99, true],
    'Chain Lightning': ['10d8', 'lightning', 'dex', 99, true], 'Disintegrate': ['10d6+40', 'force', 'dex', 1, false]
  };
  function b15Known(c) {
    const C = CH(), rc = (c && c.rc) || {}, notes = String((c && c.notes) || '');
    const cantrips = [], spells = [];
    let explicit = false;
    const add = (arr, list) => { for (const x of list || []) { const v = String(x || '').trim(); if (v && !arr.includes(v)) arr.push(v); } };
    if (Array.isArray(rc.cantrips)) { explicit = true; add(cantrips, rc.cantrips); }
    if (Array.isArray(rc.cantripsR)) add(cantrips, rc.cantripsR);
    if (Array.isArray(rc.spells1)) { explicit = true; add(spells, rc.spells1); }
    const group = label => {
      const re = new RegExp('(?:^|[^A-Za-z])' + label + ' \\(', 'ig');
      let m;
      while ((m = re.exec(notes))) {
        let i = re.lastIndex, depth = 1;
        const start = i;
        for (; i < notes.length && depth; i++) { if (notes[i] === '(') depth++; else if (notes[i] === ')') depth--; }
        if (!depth) return notes.slice(start, i - 1);
      }
      return null;
    };
    const listOf = v => v.split(/\.\s*/)[0].split(/,\s*/).map(x => x.replace(/\.\s*$/, '').trim()).filter(Boolean);
    const nc = group('Cantrips'), ns = group('(?:Spellbook \\(1st level\\)|1st-level spells)'), nr = group('Mystic cantrips');
    if (nc != null) { explicit = true; add(cantrips, listOf(nc)); }
    if (ns != null) { explicit = true; add(spells, listOf(ns)); }
    if (nr != null) add(cantrips, listOf(nr));
    const k = String((c && c.cls) || '');
    if (!explicit && /wizard|sorcerer|warlock|cleric|druid|bard|artificer/i.test(k)) {
      const cls = (k.match(/wizard|sorcerer|warlock|cleric|druid|bard|artificer/i) || [''])[0].toLowerCase();
      const name = cls ? cls[0].toUpperCase() + cls.slice(1) : '';
      if (C && C.SP) for (const [sp, d] of Object.entries(C.SP)) if (String(d[1] || '').split(' ').includes(name)) (B15_CANT.includes(sp) ? cantrips : spells).push(sp);
      add(cantrips, [cantripOf(c)].filter(Boolean));
      if (/wizard|sorcerer/i.test(k)) add(spells, ['Chromatic Orb', 'Magic Missile', 'Burning Hands', 'Thunderwave', 'Mage Armor', 'Sleep']);
      if (/bard|druid/i.test(k)) add(spells, ['Thunderwave']);
    }
    /* Grok (Builder), 2027-01-01 (batch 16): ready-made Clerics and Druids record only their cantrips, but already heal automatically
       in combat. Their typed healing spells now work too, and a Druid can cast Entangle. */
    if (!Array.isArray(rc.spells1) && ns == null) {
      if (/cleric|druid/i.test(k)) add(spells, ['Cure Wounds', 'Healing Word']);
      if (/druid/i.test(k)) add(spells, ['Entangle', 'Thunderwave']);
      if (/paladin/i.test(k)) add(spells, ['Cure Wounds']);
    }
    if (/wizard|sorcerer/i.test(k)) {
      const lv = +(c && c.level) || 1;
      if (lv >= 5) add(spells, ['Fireball']);
      if (lv >= 11) add(spells, ['Chain Lightning', 'Disintegrate']);
    }
    if (/bard/i.test(k) && (+(c && c.level) || 1) >= 3) add(spells, ['Shatter']);
    return { cantrips, spells, explicit };
  }
  function b15Cast(c, text) {
    if (!c) return null;
    const tx = String(text || '').toLowerCase().replace(/’/g, "'");
    const re = /\b(cast(?:s|ing)?|use[sd]?|using|hurl(?:s|ing)?|launch(?:es|ing)?|unleash(?:es|ing)?)\s+(?:(?:my|his|her|their|your|our|a|an|the)\s+)?(?:(?:spell|cantrip)\s+)?/g;
    const known = b15Known(c);
    const all = known.cantrips.map(x => [x, true]).concat(known.spells.map(x => [x, false])).sort((a, b) => b[0].length - a[0].length);
    let m;
    while ((m = re.exec(tx))) {
      const before = tx.slice(0, m.index).split(/[.!?;]/).pop();
      if (/\b(?:don't|do not|won't|will not|never|not|can't|cannot|didn't|did not|without|instead of)\s+(?:\w+\s+)?$/.test(before)) continue;
      const rest = tx.slice(re.lastIndex).replace(/\s+/g, ' ').replace(/^tasha's /, '');
      for (const [sp, cant] of all) {
        const low = sp.toLowerCase();
        if (rest.startsWith(low) && !/[a-z0-9]/.test(rest.charAt(low.length))) return { spell: sp, text: tx, b15: true, cantrip: cant, explicit: known.explicit };
      }
    }
    // Grok (Builder), 2027-01-01 (batch 16): "casts healing on Bai Ling" uses the healer's healing spell.
    const generic = tx.match(/\bcast(?:s|ing)?\s+(?:(?:a|an|my|his|her|their|some)\s+)?(?:healing|heal)\b(?!\s+word)/);
    if (generic) {
      const before = tx.slice(0, generic.index).split(/[.!?;]/).pop();
      const heal = ['Cure Wounds', 'Healing Word'].find(x => known.spells.includes(x));
      if (heal && !/\b(?:don't|do not|won't|will not|never|not|can't|cannot)\s+$/.test(before)) return { spell: heal, text: tx, b15: true, cantrip: false, explicit: known.explicit };
    }
    return null;
  }
  const B15_VIS = {
    'Acid Splash': 'Acid splashes across the ground and hisses as it eats into the dirt.',
    'Burning Hands': 'A fan of flame bursts from outstretched hands and dies away.',
    'Thunderwave': 'A thunderous wave of force rolls outward and stirs up the dust.',
    'Magic Missile': 'Three glowing darts of force streak through the air and vanish.',
    'Fire Bolt': 'A mote of fire flies out and fades.',
    'Ray of Frost': 'A blue-white ray of cold leaves frost where it lands.',
    'Shocking Grasp': 'Lightning crackles between the fingers.',
    'Sleep': 'Soft magical haze settles, but there is no foe here to put to sleep.',
    'Grease': 'A patch of ground becomes slick with grease.',
    'Hideous Laughter': 'The magic fades without finding a creature to affect.'
  };

  const RANGED_W = /bow|gun|pistol|rifle|crossbow|sling|blaster|bolt-thrower/i;
  function rangedWield(c) {
    const w = String((c && c.wield) || '').replace(/\s*\(.*$/, '');
    if (w) return RANGED_W.test(w);
    const first = gearEntries((c && (c.gear || c.inv)) || '')[0] || '';
    return RANGED_W.test(first.replace(/\s*\(.*$/, '')) || RANGED_W.test(String((c && c.cls) || ''));
  }
  function archeryBonus(c) { return styleOf(c) === 'Archery' && rangedWield(c) && !/wizard|sorcerer|cleric|druid|warlock|bard/i.test(String((c && c.cls) || '')) ? 2 : 0; }
  function attackBonus(c) {
    const s = (c && c.stats) || {};
    const best = Math.max(s.str || 10, s.dex || 10, s.int || 10, s.wis || 10, s.cha || 10);
    return mod(best) + prof((c && c.level) || 1) + wieldQ(c).atk + archeryBonus(c); // Claude Duet, 2026-12-14 (crafting everything): Fine / Masterwork weapons; 2026-12-16: Archery style
  }
  function saveBonus(c, saveName) {
    const key = String(saveName || '').slice(0, 3).toLowerCase();
    const stat = (c && c.stats && c.stats[key]) || 10;
    const proficient = c && c.saves && c.saves.indexOf(key) >= 0;
    return mod(stat) + (proficient ? prof(c.level || 1) : 0);
  }
  function attackAsks(chars, ac, reason) {
    const live = (chars || []).filter(c => c && c.hp > 0).slice(0, 6);
    const src = live; // a downed hero never gets an attack prompt
    const req = [];
    for (const c of src) {
      const n = strikeCount(c);
      // Claude, 2026-12-12 (class powers): a Rogue (2nd level+) uses Cunning Action to Hide first, so they attack with advantage.
      const hide = /rogue/i.test(c.cls || '') && (+c.level || 1) >= 2;
      const pack = !hide && live.length > 1 && window.gocChoices && window.gocChoices.packTactics(c); // Claude Duet, 2026-12-16: Canine template / Pack Spawn
      const aKind = weaponAmmoKind(c);
      const noAmmoNote = aKind && !hasAmmo(c, aKind) ? ' (Out of ' + aKind + ' — switch weapons before firing.)' : '';
      const cAmmos = aKind && !noAmmoNote ? craftedAmmoList(c, aKind) : [];
      const ammoNote = cAmmos.length > 1 ? ' (Ammo carried: ' + cAmmos.map(a => a.itemName).join(', ') + '.)' : '';
      for (let i = 0; i < n; i++) {
        req.push({ who: c.name, roll: 'attack', dc: ac, adv: hide || pack ? 'advantage' : null, reason: (hide ? (reason ? reason + ' ' : '') + '(Cunning Action: you hide first, so you have advantage.)' : pack ? (reason ? reason + ' ' : '') + '(An ally is beside your target, so you have advantage.)' : reason) + noAmmoNote + ammoNote });
        if (req.length >= 16) return req;
      }
    }
    return req;
  }
  function hurt(c, delta, flags, changes) {
    if (c.hp + delta <= 0 && flags && (flags.gentle || flags.gatedDeaths)) {
      delta = Math.max(delta, 1 - c.hp);
      if (flags.gatedDeaths) flags.deathName = c.name;
    }
    c.hp = Math.max(flags && (flags.gentle || flags.gatedDeaths) ? 1 : 0, c.hp + delta);
    changes.push({ who: c.name, hp: delta, addCondition: c.hp <= 0 ? 'unconscious' : '' });
    return delta;
  }
  async function clash(chars, mon, tools, flags, positions) {
    const pack = Array.isArray(mon) ? mon : [mon];
    const changes = [];
    const lines = [];
    let hits = 0;
    const pos = positions || {};
    const rcb = window.gocRows ? (() => { try { return gocRows.clashRows(chars, pack, cantripOf); } catch (e) { return null; } })() : null; // Claude Duet, 2026-12-21 (rows): melee reaches the front row only
    /* Grok, 2026-12-12 (class powers in World and Pantheon fights): a clash is one whole exchange, with no per-rest tracking,
       so it uses the powers that cost nothing or last the fight: a caster's opening levelled spell on the first hit, Divine
       Smite on a Paladin's first hit (Improved Divine Smite on every hit from 11th), Hunter's Mark, Hex, Flurry of Blows,
       Cunning Action advantage, Rage and Uncanny Dodge halving, and Mage Armor or Qi Body AC. */
    const kOf = c => String((c && c.cls) || ''), lvOfC = c => Math.max(1, +(c && c.level) || 1);
    const clashSpell = c => {
      const k = kOf(c), lv = lvOfC(c);
      if (lv < 3 && /wizard|sorcerer|bard/i.test(k) && CH()) { const p1 = CH().sp1Dmg(c); if (p1 !== undefined) return p1 ? p1[1] : ''; } // Claude Duet, 2026-12-17: the 1st-level spell they picked
      if (/wizard|sorcerer/i.test(k)) return lv >= 5 ? '8d6' : lv >= 3 ? '6d6' : '3d8';
      if (/cleric/i.test(k)) return lv >= 3 ? '5d6' : '4d6';
      if (/druid/i.test(k)) return lv >= 5 ? '3d10' : lv >= 3 ? '2d10' : '2d8';
      if (/bard/i.test(k)) return lv >= 3 ? '3d8' : '3d6';
      if (/artificer/i.test(k)) return (lv >= 9 ? 5 : lv >= 5 ? 4 : 3) + 'd8';
      return '';
    };
    for (const c of chars) {
      if (c.hp <= 0) continue;
      const k = kOf(c), lv = lvOfC(c);
      const swings = strikeCount(c) + (/monk/i.test(k) && lv >= 2 ? 1 : 0);
      const expr = strikeExpr(c);
      const bonus = attackBonus(c);
      const adv = /rogue/i.test(k) && lv >= 2;
      let first = true;
      for (let i = 0; i < swings; i++) {
        const foe = (rcb && gocRows.clashFoe(rcb, c, pack, cantripOf(c))) || pack.filter(m => m.hp > 0).sort((a, b) => a.hp - b.hp)[0]; // Claude Duet, 2026-12-21 (rows)
        if (!foe) break;
        let hit = await dice(tools, '1d20' + sg(bonus), c.name + ' attack');
        if (adv) { const h2 = await dice(tools, '1d20' + sg(bonus), c.name + ' attack (advantage)'); if (h2.total > hit.total) hit = h2; }
        if (hit.total >= foe.ac) {
          hits++;
          const sp = first ? clashSpell(c) : '';
          const dmg = await dice(tools, sp || expr, c.name + ' damage');
          let extra = 0;
          if (/paladin/i.test(k) && lv >= 2 && first) extra += (await dice(tools, '2d8', c.name + ' Divine Smite')).total;
          if (/paladin/i.test(k) && lv >= 11) extra += (await dice(tools, '1d8', c.name + ' Improved Divine Smite')).total;
          if (/ranger/i.test(k) && lv >= 2) extra += (await dice(tools, '1d6', c.name + " Hunter's Mark")).total;
          if (/warlock/i.test(k) && knowsSp(c, 'Hex')) extra += (await dice(tools, '1d6', c.name + ' Hex')).total;
          first = false;
          const total = Math.max(1, dmg.total + extra);
          foe.hp -= total;
          lines.push(c.name + ' hits ' + foe.name + ' (' + hit.total + ' vs AC ' + foe.ac + ', ' + total + ').' + (vlNat(hit) === 20 ? ' Natural 20.' : ''));
        } else lines.push(c.name + ' misses ' + foe.name + ' (' + hit.total + ' vs AC ' + foe.ac + ').' + (vlNat(hit) === 1 ? ' Natural 1.' : ''));
      }
    }
    const clashAC = c => {
      const k = kOf(c), s = c.stats || {};
      let ac = +c.ac || 10;
      if (/cultivator/i.test(k)) ac = Math.max(ac, 10 + mod(s.dex) + mod(s.con));
      if (/wizard|sorcerer/i.test(k)) ac = Math.max(ac, 13 + mod(s.dex));
      return ac;
    };
    const dodged = {};
    for (const foe of pack) {
      if (foe.hp <= 0) continue;
      const swings = Math.max(1, foe.attacks || 1);
      if (!pos[foe.name]) pos[foe.name] = [7, 2];
      for (let i = 0; i < swings; i++) {
        const clash17 = (rcb && gocRows.clashHero(rcb, foe, chars)) || null;
        const tgt = clash17 && clash17.hp > 0 && !clash17.dead ? clash17 : pickTarget(chars.filter(c => c && c.hp > 0 && !c.dead), pos, pos[foe.name]); // Claude Duet, 2026-12-21 (rows)
        if (!tgt) break;
        if (pos[tgt.name]) pos[foe.name] = stepToward(pos[foe.name], pos[tgt.name], 6);
        const atk = await dice(tools, '1d20' + sg(foe.atk), foe.name + ' attack');
        const tac = clashAC(tgt);
        if (atk.total >= tac) {
          const dmg = await dice(tools, foe.dmg || '1d6+1', foe.name + ' damage');
          let raw = Math.max(1, dmg.total);
          const tk = kOf(tgt);
          if (/barbarian/i.test(tk) && (!foe.dt || /bludgeon|pierc|slash/i.test(foe.dt))) raw = Math.max(1, Math.floor(raw / 2)); // Rage (Claude Duet, 2026-12-25, polish pass, for Grok: weapon damage only, as in the book)
          else if (/rogue/i.test(tk) && lvOfC(tgt) >= 5 && !dodged[tgt.name]) { dodged[tgt.name] = true; raw = Math.max(1, Math.floor(raw / 2)); } // Uncanny Dodge
          else if (resists(tgt, foe.dt)) raw = Math.max(1, Math.floor(raw / 2)); // Claude Duet, 2026-12-16: resistance from a hero choice (Draconic Element, Stout, Ichorblood, Slime Spawn)
          const delta = hurt(tgt, -raw, flags, changes);
          lines.push(foe.name + ' strikes ' + tgt.name + ' for ' + Math.abs(delta) + '.' + (vlNat(atk) === 20 ? ' Natural 20.' : ''));
        } else lines.push(foe.name + ' misses ' + tgt.name + ' (' + atk.total + ' vs AC ' + tac + ').' + (vlNat(atk) === 1 ? ' Natural 1.' : ''));
      }
    }
    const dead = pack.every(m => m.hp <= 0);
    return { changes: changes.filter(x => x.hp || x.addCondition), lines, hits, dead, pos };
  }


  /* Grok (Builder), 2026-12-28 (Batch C, testers 1/3/4): in World/Pantheon the God's own written rulings, "Curse them" and
     "Strike them" only echoed the words, and "Take them, but mark them cursed" left the dying hero in the party.
     Read the ruling for its intent and return matching changes and loot. The page (godApplyOut in app/index.html) applies
     changes[].hp, addCondition, removeCondition, resource/resourceDelta and loot[]; a hero marked "dead" stays in the list
     but out of play, which is how the page takes a hero out. */
  function godRulingEffects(text, chars, prompt, world, changes, loot) {
    const t = String(text || '');
    const low = t.toLowerCase();
    const out = { note: '', harm: false, fight: false };
    const alive = (chars || []).filter(c => !c.dead);
    if (!alive.length || !t.trim()) return out;
    const esc = x => x.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&');
    const named = alive.filter(c => c.name && new RegExp('(^|[^\\w])' + esc(c.name) + '($|[^\\w])', 'i').test(t));
    const recent = (String(prompt || '').split('RECENT EVENTS:')[1] || '');
    const dyingAll = [...recent.matchAll(/([^\n:;.!?]+?) is one blow from death/g)];
    const dyingM = dyingAll.length ? dyingAll[dyingAll.length - 1] : null;
    const dying = dyingM ? alive.find(c => dyingM[1].trim().endsWith(c.name)) : null;
    const who = list => list.map(c => c.name).join(', ');
    const targets = named.length ? named : alive;
    const hurtTo = (c, frac) => {
      const dmg = Math.max(1, Math.ceil((c.max || c.hp || 10) * frac));
      const after = Math.max(c.hp > 0 ? 1 : 0, c.hp - dmg);
      return Math.min(0, after - c.hp);
    };
    const curseWord = /\b(curse|curses|cursed|hex|hexed)\b/;
    const takeWord = /\b(take|takes|claim|claims|remove|removes|banish|banishes|exile|exiles|cast out|send away|carry off)\b/;
    const strikeWord = /\b(strike|strikes|smite|smites|punish|punishes|hurt|hurts|wound|wounds|injure|injures)\b/;
    const killWord = /\b(kill|kills|slay|slays|execute|executes|annihilate|let them die)\b/;
    const giftWord = /\b(give|gives|grant|grants|gift|bestow|bestows|award|awards|reward|rewards|provide|provides)\b/;
    const notes = [];

    // 1. Take / banish / remove a hero ("Take them, but mark them cursed" on a hero one blow from death).
    const takeThem = takeWord.test(low) && (/\b(them|him|her)\b/.test(low) || named.length > 0) && !giftWord.test(low) && !/\btake (?:them|him|her) (?:to|toward|towards)\b/.test(low);
    if (takeThem || /\b(banish|banishes|exile|exiles)\b/.test(low)) {
      const gone = named.length ? named : dying ? [dying] : [alive.slice().sort((a, b) => (a.hp / Math.max(1, a.max)) - (b.hp / Math.max(1, b.max)))[0]];
      for (const c of gone) {
        changes.push({ who: c.name, hp: -Math.max(0, c.hp), addCondition: 'dead' });
        if (curseWord.test(low)) changes.push({ who: c.name, hp: 0, addCondition: 'cursed' });
      }
      const rest = alive.length - gone.length;
      notes.push('The God takes ' + who(gone) + (curseWord.test(low) ? ', marked cursed,' : '') + ' and ' + (gone.length > 1 ? 'they vanish' : gone[0].name + ' vanishes') + ' from ' + (rest > 0 ? 'the party' : 'play') + '.');
      out.note = notes.join(' '); out.harm = true;
      return out;
    }
    // 2. Kill
    if (killWord.test(low) && !/\b(do not|don't|never|not)\s+(kill|slay)/.test(low) && !/\bspare\b/.test(low)) {
      for (const c of targets) changes.push({ who: c.name, hp: -Math.max(0, c.hp), addCondition: 'dead' });
      notes.push('The God\'s judgment falls: ' + who(targets) + ' ' + (targets.length > 1 ? 'die' : 'dies') + '.');
      out.note = notes.join(' '); out.harm = true;
      return out;
    }
    // 3. Gifts: gold, items, relics
    if (giftWord.test(low)) {
      const gpM = low.match(/(\d+)\s*(?:gp|gold|coins?|spirit stones?|dive coins?|merit coins?)/);
      const wantsGold = !!gpM || /\bgold\b|\bcoins?\b/.test(low);
      const itemM = t.match(/\b(?:an?|the|one|\d+)\s+((?:[\w'-]+\s+){0,3}?(?:potions?(?: of [\w]+)?|relic|sword|blade|bow|shield|armou?r|ring|amulet|scroll|staff|wand|kit|treasure|talisman|pills?))\b/i);
      const wantsRelic = /\brelic\b|\btreasure\b/.test(low);
      const recv = named.length ? named : alive;
      const each = recv.length > 1 ? ' each' : '';
      if (wantsGold) {
        const n = gpM ? +gpM[1] : 50;
        for (const c of recv) loot.push({ who: c.name, item: n + ' gp' });
        notes.push(who(recv) + ' receive' + (recv.length > 1 ? '' : 's') + ' ' + n + ' gp' + each + ' from the God.');
      }
      if (itemM || (wantsRelic && !wantsGold)) {
        let item = itemM ? itemM[1].trim() : (world === 'P' ? 'minor spirit treasure' : 'minor Old World relic');
        item = item.replace(/^(a|an|the|one)\s+/i, '');
        const label = (/^[aeiou]/i.test(item) ? 'an ' : 'a ') + item;
        for (const c of recv) loot.push({ who: c.name, item: item + ' (gift of the God)' });
        notes.push(who(recv) + ' receive' + (recv.length > 1 ? '' : 's') + ' ' + label + each + '.');
      }
    }
    // 4. Strike / smite / punish
    if (strikeWord.test(low) && !/\b(do not|don't|never)\s+(strike|smite|hurt)/.test(low)) {
      const hit = [];
      for (const c of targets) { const d = hurtTo(c, 0.4); if (d < 0) { changes.push({ who: c.name, hp: d }); hit.push(c.name + ' loses ' + (-d) + ' hit points'); } }
      notes.push('The God strikes ' + who(targets) + (hit.length ? ': ' + hit.join(', ') + '.' : ', but they are already down.'));
      out.harm = true;
    }
    // 5. Curse / hex / weaken
    if (curseWord.test(low) || /\b(weaken|weakens|weakened)\b/.test(low)) {
      for (const c of targets) {
        const d = strikeWord.test(low) ? 0 : hurtTo(c, 0.2);
        changes.push(Object.assign({ who: c.name, hp: d }, curseWord.test(low) ? { addCondition: 'cursed' } : {}));
      }
      notes.push(curseWord.test(low) ? 'A curse settles on ' + who(targets) + ': misfortune dogs every step (cursed: disadvantage on ability checks).' : 'The God weakens ' + who(targets) + '.');
      out.harm = true;
    }
    // 6. Disaster / plague / monster
    if (/\b(disaster|calamity|storm|earthquake)\b/.test(low) && !strikeWord.test(low)) {
      for (const c of targets) { const d = hurtTo(c, 0.25); if (d < 0) changes.push({ who: c.name, hp: d }); }
      notes.push('Disaster strikes where ' + who(targets) + ' stand.');
      out.harm = true;
    }
    if (/\b(plague|sickness|disease)\b/.test(low)) {
      for (const c of targets) { const d = hurtTo(c, 0.25); changes.push({ who: c.name, hp: d, addCondition: 'poisoned' }); }
      notes.push('Plague takes hold of ' + who(targets) + ' (poisoned).');
      out.harm = true;
    }
    if (/\b(send|sends|unleash|unleashes)\b.*\b(monster|beast|foe|enemy)\b/.test(low)) { out.fight = true; notes.push('A dangerous foe answers the God and hunts ' + who(targets) + '.'); }
    // 7. Heal / cleanse
    const healText = low.replace(/healing (potion|pill|kit)s?/g, '');
    if (/\b(heal|heals|healed|restore|restores|mend|mends|cure|cures)\b/.test(healText) && !/\b(do not|don't|never)\s+heal/.test(healText)) {
      const full = /\b(full|fully|completely|all wounds)\b/.test(low);
      const cleanse = /\b(cleanse|cleanses|lift (?:their|the|his|her) (?:lesser )?afflictions|lift the curse|remove the curse|uncurse)\b/.test(low);
      for (const c of targets) {
        const g = full ? c.max - c.hp : Math.min(c.max - c.hp, Math.max(1, Math.ceil(c.max / 2)));
        if (g <= 0 && !cleanse) continue;
        changes.push({ who: c.name, hp: Math.max(0, g), removeCondition: c.hp <= 0 ? 'unconscious' : '' });
        if (cleanse) changes.push({ who: c.name, hp: 0, removeCondition: 'cursed' });
      }
      notes.push('Healing light falls on ' + who(targets) + (full ? ', and every wound closes.' : ', and their wounds knit.') + (cleanse ? ' Their afflictions lift.' : ''));
    }
    // 8. Bless
    if (/\b(bless|blesses|blessed|blessing)\b/.test(low) && !curseWord.test(low)) {
      for (const c of targets) changes.push({ who: c.name, hp: Math.max(0, Math.min(c.max - c.hp, Math.ceil(c.max * 0.25))), addCondition: 'blessed' });
      notes.push('The God blesses ' + who(targets) + ': blessed, with advantage on their next rolls, and a little stronger.');
    }
    // 9. Doom / aegis / madness
    if (/\b(doom|doomed)\b/.test(low)) { for (const c of targets) changes.push({ who: c.name, hp: 0, addCondition: 'doomed' }); notes.push(who(targets) + ' ' + (targets.length > 1 ? 'are' : 'is') + ' marked for doom.'); out.harm = true; }
    if (/\b(aegis|shield them|protect them)\b/.test(low)) { for (const c of targets) changes.push({ who: c.name, hp: 0, addCondition: 'divine aegis' }); notes.push('A divine aegis surrounds ' + who(targets) + '.'); }
    if (/\b(madness|visions)\b/.test(low)) { const c = targets[0]; changes.push({ who: c.name, hp: 0, addCondition: 'frightened' }); changes.push({ who: c.name, hp: 0, addCondition: 'haunted by visions' }); notes.push(c.name + ' is gripped by terrible visions.'); out.harm = true; }
    out.note = notes.join(' ');
    return out;
  }

  async function godDM(prompt, tools) {
    const world = worldOf(prompt);
    try { useTown(world, modeOf(prompt), startAreaOf(prompt)); } catch (e) {} /* Claude Duet, 2026-12-19: starting areas */
    const mode = modeOf(prompt);
    const style = styleOf(prompt);
    const danger = dangerOf(prompt);
    const gated = askBlob(prompt);
    const opening = /Open this party's story/.test(prompt);
    const ruling = (prompt.match(/GOD'S RULING TO CARRY OUT NOW: ([^\n]+)/) || [])[1] || '';
    /* Grok (Builder), 2026-12-28 (Batch C): only the power panel writes "DIVINE INTERVENTION (Curse): ..." and applies the
       effect itself. The "Intervene or control" box writes "DIVINE INTERVENTION: Curse them: ...", which the page does not
       apply, so those rulings (and the God's own written rulings) are carried out here. */
    const already = /^THE GOD ANSWERED/.test(ruling) || /^DIVINE INTERVENTION\s*\(/.test(ruling);
    const places = placesOf(prompt);
    const scene0 = ((prompt.match(/\nSCENE: ([^\n]+)/) || [])[1] || '').replace(/^—$/, '');
    const here = snapPlace(places, scene0);
    // Grok (Builder), 2026-12-18: in a crossover the 4000-character block ran on into the next party's sheets, so a party
    // with everyone at 0 hit points looked like it had heroes standing and kept meeting, resting and travelling.
    const chars = parseSheets((() => { const b = sheetBlock(prompt, 'PARTY "'); const n = b.indexOf('\nPARTY "', 1); return n > 0 ? b.slice(0, n) : b; })());
    const partyName = (prompt.match(/PARTY "([^"]+)"/) || prompt.match(/the party "([^"]+)"/) || [])[1] || 'The party';
    const quest = (prompt.match(/THE GREAT QUEST every party has heard of: ([^\n]+)/) || [])[1] || '';
    const goal0 = (prompt.match(/\nGOAL: ([^\n]+)/) || [])[1] || '';
    const events = [...prompt.matchAll(/^- \[([^\]]+)\] ([^:\n]+) at ([^:\n]+):/g)].map(m => ({ id: m[1], title: m[2].trim(), location: m[3].trim() }));
    const others = [...prompt.matchAll(/^- (.+?) \((?:allied|friendly|neutral|rival|hostile)\): at ([^;\n]+)/g)].map(m => ({ name: m[1].trim(), at: m[2].trim() }));
    const solo = chars.length <= 1;
    const mons = await bestiary(world, mode);
    const level = chars.length ? Math.round(chars.reduce((a, c) => a + c.level, 0) / chars.length) : 1;
    const tilt = mode === 'DIVE' ? diveTilt((prompt.match(/DIVE: floor (\d+)/) || [])[1] || 1, (prompt.match(/(\d+) of \d+ watches/) || [])[1]) : 1;
    /* Grok (Builder), 2026-12-28 (Batch D, World lethality): World fights ignored the danger level, so Deadly and Brutal
       parties met the same medium packs as Gentle ones. Deadly budgets 15% more. Brutal uses the normal budget, because its
       permanence of death already makes it the hardest; with a bigger budget every Brutal party was wiped out. */
    const dangerTilt = danger === 'deadly' ? 1.15 : 1;
    /* Brutal fights face only the living heroes: dead heroes no longer make the foes bigger. */
    const livingN = danger === 'brutal' && chars.some(c => c.dead) ? chars.filter(c => !c.dead).length : 0;
    const enc = livingN ? pickEncounter(mons, level, livingN, livingN <= 1, tilt * dangerTilt) : pickEncounter(mons, level, chars.length || 1, solo, tilt * dangerTilt);
    const foe = enc[0] || { name: 'a scavenger', ac: 12, hp: 8, atk: 3, dmg: '1d6+1', cr: '1/4', lore: '', attacks: 1 };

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
    let contract = null;
    let contractDone = null;
    const narrBits = [];

    /* Grok (Builder), 2026-12-24 (polish): parse offered and accepted faction contracts so parties accept, complete, and collect pay instead of letting every contract expire. */
    const cBlock = section(prompt, 'CONTRACTS AND PATRONS:', '\nThe party decides');
    const cOffered = [...cBlock.matchAll(/^- \[([^\]]+)\] OFFER from ([^:\n]+): ([^.\n]+)\. Pay: (\d+) gp\.(.*)$/gm)].map(m => ({ id: m[1], fac: m[2].trim(), task: m[3].trim(), pay: +m[4], rival: /A RIVAL/.test(m[5] || '') }));
    const cAccepted = [...cBlock.matchAll(/^- \[([^\]]+)\] ACCEPTED JOB from ([^:\n]+): ([^.\n]+)\. Pay: (\d+) gp\. Deadline: turn (\d+) \(now turn (\d+)\)/gm)].map(m => ({ id: m[1], fac: m[2].trim(), task: m[3].trim(), pay: +m[4], due: +m[5], now: +m[6] }));
    if (cOffered.length) {
      const co = cOffered[0];
      const answer = co.rival && d(4) === 1 ? 'betray' : (d(6) === 1 ? 'refuse' : 'accept');
      contract = { id: co.id, answer, why: answer === 'betray' ? 'The rival offer pays better.' : answer === 'accept' ? 'The coin and standing are worth the risk.' : 'Their hands are already full.' };
    }

    const cleanRuling = ruling.replace(/^(?:THE GOD ANSWERED(?: your [^:]*)?|DIVINE INTERVENTION(?:\s*\([^)]*\))?)\s*:?\s*/i, '').trim();
    let rulingNote = '';
    let rulingHarm = false;
    let rulingFight = false;
    if (ruling) {
      narrBits.push(already
        ? 'The sky has already answered. ' + chars.map(c => c.name).slice(0, 3).join(', ') + ' feel it in their teeth: ' + words(cleanRuling, 28).replace(/([^.!?…])$/, '$1.')
        : 'They carry out the ruling without argument: ' + words(cleanRuling, 30).replace(/([^.!?…])$/, '$1.')); // Claude Duet, 2026-12-13: "Spare them at 1 hit point The Red Signal leave ..." ran on
      if (!already) {
        const rr = godRulingEffects(cleanRuling, chars, prompt, world, changes, loot);
        rulingNote = rr.note;
        rulingHarm = rr.harm;
        rulingFight = rr.fight;
        if (rr.note) narrBits.push(rr.note);
      }
    }

    /* Claude Duet, 2026-12-13 (merged-main playtest, Pantheon): a party with every hero at 0 hit points kept travelling and
       fighting ("It breaks off, bleeding") turn after turn, and the ruling "Spare them at 1 hit point" changed nothing.
       Now spare, capture or rescue rulings bring the fallen up at 1 hit point; a party that is all down otherwise asks the
       God first (Deadly), is found and dragged to safety (Gentle), or falls (Brutal, or a ruling that lets the dice stand). */
    const upWords = /\b(spare|spared|save|saved|rescue|rescued|captur\w*|mercy)\b/i;
    if (!already && ruling && upWords.test(ruling))
      chars.filter(c => c.hp <= 0 && !changes.some(x => x.who === c.name && x.hp > 0)).forEach(c => changes.push({ who: c.name, hp: 1 - c.hp, removeCondition: 'unconscious' }));
    /* Grok (Builder), 2026-12-28 (Batch D, World lethality): on Brutal a party that was all down used to fall on its next
       turn even when nobody had died, so every Brutal run ended in a wipe. Now the fallen roll their death saves first:
       the party falls only when every hero dies, otherwise the survivors retreat that turn and rest to three quarters of their hit points. */
    let brutalSpared = false;
    if (danger === 'brutal' && chars.length && chars.some(c => !c.dead) && chars.every(c => c.hp <= 0 && !changes.some(x => x.who === c.name && x.hp > 0))
        && !(ruling && !already && /\b(let the dice stand|take them|let them die|they die|death|fall)\b/i.test(ruling))) {
      const came = [];
      for (const c of chars.filter(c => !c.dead)) {
        let ok = 0, bad = 0, up = false;
        for (let k = 0; k < 6 && !up && ok < 3 && bad < 3; k++) {
          const r = await dice(tools, '1d20', c.name + ' death save');
          if (r.total === 20) { up = true; narrBits.push(c.name + ' rolls a natural 20 on a death save and comes to.'); }
          else if (r.total === 1) bad += 2;
          else if (r.total >= 10) ok++;
          else bad++;
        }
        if (up || bad < 3) { const back = Math.max(1, Math.ceil((c.max || 2) * 0.75)); changes.push({ who: c.name, hp: back - c.hp, removeCondition: 'unconscious' }); c.hp = back; came.push(c.name); }
        else { c.dead = true; changes.push({ who: c.name, addCondition: 'dead' }); narrBits.push(c.name + ' fails their death saves and dies.'); }
      }
      if (came.length) {
        brutalSpared = true;
        narrBits.push(came.join(', ') + (came.length > 1 ? ' come' : ' comes') + ' round, battered but alive.');
        if (!ruling) return godDiveWrap(packGod({ narration: narrBits.join(' ') + ' ' + partyName + ' retreat from ' + here + ' and spend the time binding their wounds.', headline: partyName + ' retreat to recover', location: here, goal: 'Recover and regroup', changes, loot, decision: null, major: null, joinEvent: null, meet: [], partyName, prompt, chars, wiped: [] }), prompt);
      }
    }
    if (!brutalSpared && chars.length && chars.every(c => (c.hp <= 0 || c.dead) && !changes.some(x => x.who === c.name && x.hp > 0))) {
      const names = chars.map(c => c.name).slice(0, 3).join(', ');
      if (danger === 'brutal' || (ruling && !already && /\b(let the dice stand|take them|let them die|they die|death|fall)\b/i.test(ruling)))
        return godDiveWrap(packGod({ narration: (narrBits.length ? narrBits.join(' ') + ' ' : '') + names + ' do not get up again at ' + here + '. ' + partyName + ' are gone.', headline: partyName + ' fall at ' + here, location: here, goal: '—', changes, loot, decision: null, major: { title: partyName + ' fall' }, joinEvent: null, meet: [], partyName, prompt, chars, wiped: [partyName] }), prompt);
      if (danger === 'gentle')
        return godDiveWrap(packGod({ narration: (narrBits.length ? narrBits.join(' ') + ' ' : '') + 'Strangers find ' + names + ' at ' + here + ' and drag them somewhere safe. They wake bruised, at 1 hit point each, and owe someone a favor.', headline: partyName + ' are found and dragged to safety', location: here, goal: 'Recover and repay the strangers', changes: changes.concat(chars.map(c => ({ who: c.name, hp: 1 - c.hp, removeCondition: 'unconscious' }))), loot, decision: null, major: null, joinEvent: null, meet: [], partyName, prompt, chars, wiped: [] }), prompt);
      return godDiveWrap(packGod({ narration: (narrBits.length ? narrBits.join(' ') + ' ' : '') + 'Every hero of ' + partyName + ' lies still at ' + here + '. The dice wait on the God.', headline: partyName + ' are all down', location: here, goal: 'Wait for the God', changes, loot, decision: { kind: 'failure', question: 'Every hero of ' + partyName + ' is down at ' + here + '. Do they die?', options: ['Let them die', 'Spare them at 1 hit point', 'They are captured, alive'] }, major: null, joinEvent: null, meet: [], partyName, prompt, chars, wiped: [] }), prompt);
    }
    const forceFight = /DANGER CHECK/.test(prompt) || style === 'loot';
    const walker = /THE TOMB WALKER IS PASSING/.test(prompt);
    let kind = 'travel';
    let openHook = '';
    if (opening) {
      const townW = (prompt.match(/STARTER TOWN: ([^.\n]+)\.\s*([^\n]*?)\s*Merchants:/) || []);
      const storyStart = ((prompt.match(/^STORY START: [^|\n]*\| ([^\n]+)/m) || [])[1] || '').trim(); /* Claude Duet, 2026-12-16: one of several opening scenes, picked by the page (app/starts.js) */
      openHook = (storyStart ? storyStart + ' ' : (townW[1] ? partyName + ' gear up in ' + townW[1].trim() + ', a safe haven. ' + words(townW[2] || '', 22) + ' ' : partyName + ' set out at ' + here + '. ')) + (quest ? 'Everyone has heard the same charge: ' + words(quest, 16) + '. ' : '');
      kind = 'open';  /* Claude, 2026-12-09: openings start in the starter town, no fight on turn one */
    } else if (walker) kind = 'walker';
    else if (/FACE TO FACE|crossover scene/.test(prompt)) kind = 'meet';
    else if (forceFight && !ruling) kind = 'fight';
    else if (ruling) kind = 'ruling';
    else {
      const n = (section(prompt, 'RECENT EVENTS:', '') || '').split('\n').filter(Boolean).length;
      kind = ['travel', 'fight', 'clue', style === 'story' ? 'social' : 'fight', 'loot'][n % 5];
    }

    if (kind === 'open') {
      narration = openHook + (foe.lore ? foe.lore + ' ' : 'The road smells of old fire. ') + (chars[0] ? chars[0].name : 'The lead') + ' takes the first step, and the rest follow.';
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
      const otherLabel = other ? other.name : (world === 'P' ? 'another band' : 'another company');
      narration = partyName + ' come face to face with ' + otherLabel + ' at ' + here + '. Weapons stay half-drawn. They trade names, a warning, and one true sentence about ' + (quest ? words(quest, 10) : 'the road') + '. Neither side bows.';
      if (other) meet = [other.name];
      headline = partyName + ' meet ' + (other ? other.name : 'strangers');
      location = here;
    } else if (kind === 'fight' || kind === 'ruling' && (rulingFight || /monster|fight|attack/i.test(ruling))) {
      /* Grok (Builder), 2026-12-28 (Batch D, World lethality): with "Deaths" on the God's ask list (the default), every
         blow that would drop a hero stopped at 1 hit point, on Deadly and Brutal alike, so nobody ever fell or died.
         Now only Gentle holds heroes at 1 hit point. On Deadly and Brutal a hero can drop to 0 and rolls death saves;
         Brutal never asks first, and Deadly asks the God only when a hero's death saves would kill them. */
      const lethal = danger !== 'gentle';
      const askFirst = danger === 'deadly' && gated.deaths;
      const flags = { gentle: danger === 'gentle', gatedDeaths: false, deathName: '' };
      const ds = {};
      const dying = [];
      const rollWorldDeaths = async (rounds) => {
        for (let k = 0; k < rounds; k++) {
          for (const c of party) {
            if (c.dead || c.hp > 0) { if (c.hp > 0) delete ds[c.name]; continue; }
            const t = ds[c.name] || (ds[c.name] = { s: 0, f: 0, stable: false, dead: false, asked: false });
            if (t.dead || t.stable || t.asked) continue;
            const r = await dice(tools, '1d20', c.name + ' death save');
            if (r.total === 20) { c.hp = 1; delete ds[c.name]; res.changes.push({ who: c.name, hp: 1, removeCondition: 'unconscious' }); res.lines.push(c.name + ' rolls a natural 20 on a death save and comes to with 1 hit point.'); continue; }
            if (r.total === 1) { t.f += 2; res.lines.push(c.name + ' rolls a 1 on a death save: two failures.'); }
            else if (r.total >= 10) { t.s += 1; res.lines.push(c.name + ' makes a death save (' + r.total + ').'); }
            else { t.f += 1; res.lines.push(c.name + ' fails a death save (' + r.total + ').'); }
            if (t.f >= 3) {
              if (askFirst) { t.asked = true; dying.push(c.name); res.lines.push(c.name + ' is one breath from death.'); }
              else { t.dead = true; c.dead = true; res.changes.push({ who: c.name, addCondition: 'dead' }); res.lines.push(c.name + ' has died.'); }
            } else if (t.s >= 3) { t.stable = true; res.lines.push(c.name + ' is stable at 0 hit points.'); }
          }
        }
      };
      const party = chars.length ? chars : [{ name: 'The hero', hp: 10, max: 10, ac: 14, level: 1, stats: { str: 14, dex: 14 } }];
      const pack = enc.map(m => Object.assign({}, m));
      const res = { changes: [], lines: [], hits: 0, dead: false, pos: layoutOf(party, pack, prompt, {}) };
      for (let round = 0; round < 8 && pack.some(m => m.hp > 0) && party.some(c => c.hp > 0); round++) {
        const step = await clash(party, pack, tools, flags, res.pos);
        res.changes = res.changes.concat(step.changes);
        res.lines = res.lines.concat(step.lines);
        res.hits += step.hits;
        res.dead = step.dead;
        res.pos = step.pos;
        if (lethal) await rollWorldDeaths(1);
        if (step.dead || !party.some(c => c.hp > 0)) break;
        const cat = await catalog(world);
        const lair = lairFor(cat, foe, here + ' ' + (foe.base || foe.name), level);
        const act = lair && nextLairAct(lair, round - 1, level);
        if (act && act.act.save) {
          for (const c of party.filter(x => x.hp > 0)) {
            const bonus = saveBonus(c, act.act.save);
            const sv = await dice(tools, '1d20' + sg(bonus), c.name + ' ' + act.act.save);
            const failed = sv.total < act.act.dc;
            if (act.act.dmg && (failed || act.act.half)) {
              const dmg = await dice(tools, act.act.dmg, 'lair');
              const dealt = failed ? dmg.total : Math.floor(dmg.total / 2);
              if (dealt > 0) hurt(c, -dealt, flags, res.changes);
            }
            if (failed && act.act.condition) res.changes.push({ who: c.name, hp: 0, addCondition: act.act.condition });
            res.lines.push(c.name + (failed ? ' fails the lair save (' : ' weathers the lair (') + sv.total + ' vs DC ' + act.act.dc + ').');
          }
          res.lines.unshift(act.act.summary);
        }
      }
      /* After the fight: allies steady any downed hero. With nobody left standing, the fallen lie where they dropped and
         roll their death saves on the next turn (Brutal) or wait on the God (Deadly), so a lost fight is not an automatic wipe. */
      if (lethal && party.some(c => c.hp > 0 && !c.dead)) party.forEach(c => { if (c.hp <= 0 && !c.dead && ds[c.name] && !ds[c.name].asked) res.lines.push(c.name + ' is steadied by the others and is stable.'); });
      /* Grok (Builder), 2026-12-28 (Batch D): on Brutal the survivors take a short rest after any fight someone survives,
         so wounded heroes do not walk into every following fight at a few hit points. The dead stay dead. */
      if (danger === 'brutal' && party.some(c => c.hp > 0 && !c.dead)) {
        let bound = 0;
        for (const c of party) {
          if (c.dead || !c.max || c.hp >= c.max) continue;
          const start = c.hp;
          const gain = Math.min(c.max - start, Math.max(1, Math.ceil(c.max / 3)));
          c.hp = start + gain;
          res.changes.push({ who: c.name, hp: gain, removeCondition: start <= 0 ? 'unconscious' : '' });
          bound++;
        }
        if (bound) res.bound = true;
      }
      changes = changes.concat(res.changes);
      const fled = !res.dead && party.some(c => c.hp > 0) && res.hits > 0;
      const won = res.dead;
      const lead = enc.map(m => m.name).join(' and ');
      const loreBit = foe.lore ? String(foe.lore).split(/(?<=[.!?])\s+/)[0] : '';
      narration = openHook + (loreBit ? loreBit + ' ' : '') + partyName + ' fight ' + lead + ' at ' + here + '. ' + res.lines.slice(0, 6).join(' ') + (won ? (((foe && foe.boss) || enc.some(m => m && m.boss)) ? ' The boss drops.' : ' The foe drops.') : ' It breaks off, bleeding.');
      headline = partyName + (won ? ' defeat ' : ' survive ') + (foe.base || foe.name);
      if (res.bound) narration += ' The survivors take an hour to bind their wounds.';
      if (won || fled) {
        const bossFoe = !!((foe && foe.boss) || enc.some(m => m && m.boss)); // Grok (Builder), 2026-12-25 (loot pace): bosses keep the full hoard
        const beastFoe = enc.length > 0 && enc.every(m => /\bbeasts?\b/i.test(String(m.kind || (String(m.raw || '').match(/^SUB[^\n]*/m) || [''])[0])) || /(?:moths?|rats?|wol(?:f|ves)|hounds?|crows?|swarms?)\b/i.test(String(m.base || m.name || ''))); // Grok (Builder), 2026-12-28 (Batch B)
        const hoard = await rollHoard(world, foe.eff != null ? foe.eff : foe.cr, tools, null, bossFoe ? null : { pocket: true, level, beast: beastFoe });
        const who = (party.find(c => c.hp > 0) || party[0] || {}).name;
        const held = takeHoard(loot, who, won ? who : '', hoard, gated.rewards);
        if (held.length) {
          decision = { kind: 'reward', question: partyName + ' found ' + held.join(', ') + ' on ' + (foe.base || foe.name) + '. Do you let them keep it?', options: ['They keep it', 'It crumbles to scrap', world === 'P' ? 'A rival sect claims it first' : 'A rival company claims it first'] };
        }
        major = won && style !== 'loot' ? { title: 'Victory at ' + here } : null; /* Grok (Builder), 2026-12-27 (Run 4): "X slay Y" repeated the headline "X defeat Y" as a second log line */
      }
      if (dying.length && !decision) {
        decision = { kind: 'failure', question: dying.join(' and ') + (dying.length > 1 ? ' are' : ' is') + ' one blow from death. What do you do?', options: ['Spare them at 1 hit point', 'Let the dice stand', 'Take them, but mark them cursed'] };
      }
      const wiped = danger === 'brutal' && chars.length && chars.every(c => c.dead);
      if (wiped) narration += world === 'P' ? ' The whole band is down.' : ' The whole company is down.';
      if (cAccepted.length && (won || wiped || cAccepted[0].now >= cAccepted[0].due - 1)) {
        const ca = cAccepted[0];
        const ok = won && !wiped;
        contractDone = { id: ca.id, result: ok ? 'done' : 'failed' };
        narration += ok ? ' That settles their job for ' + ca.fac + ' (' + ca.pay + ' gp).' : ' Their contract for ' + ca.fac + ' slips away.';
      }
      location = here + ': the fight';
      goal = won ? 'Press the advantage' : 'Bind wounds and move';
      const xp = won ? partyXP(pack, party) : null;
      return godDiveWrap(packGod({ narration, headline, location, goal, changes, loot, decision, major, joinEvent, meet, partyName, prompt, chars, wiped: wiped ? [partyName] : [], xp, contract, contractDone }), prompt);
    } else if (kind === 'clue' || kind === 'social') {
      const npc = world === 'P' ? 'an outer disciple' : 'a holdfast watchman';
      narration = 'At ' + here + ', ' + partyName + ' corner ' + npc + '. ' + (quest ? 'The talk bends toward ' + words(quest, 16) + '. ' : '') + (chars[0] ? chars[0].name : 'Someone') + ' gets one solid fact: the trouble has a direction, and it is not behind them. Nobody draws.';
      headline = partyName + ' learn a rumor at ' + here;
      if (gated.moral && d(3) === 1) {
        /* Grok (Builder), 2026-12-25 (polish): this one judgment ("asked to betray a local contact to buy a clearer path")
           was the only moral choice, so it came up again and again. Pick from several, and don't reuse one until the others
           have been asked in this world. */
        const MORAL = world === 'P' ? [
          ['are asked to betray a local contact to buy a clearer path', ['They keep faith and walk away', 'They sell the contact', 'They pretend to agree and warn the contact']],
          ['are offered a rival sect’s bribe to hand over their master’s sealed letter', ['They refuse and keep the letter', 'They take the bribe', 'They take the bribe and warn their master']],
          ['find a wounded enemy disciple who begs for mercy and offers a secret in trade', ['They spare them and hear the secret', 'They finish them', 'They bind the wounds and take them prisoner']],
          ['are asked by a village elder to blame a theft on an innocent outsider', ['They refuse and look for the real thief', 'They name the outsider', 'They stall and warn the outsider']],
          ['learn that a sworn ally plans to poison a well unless they stay silent', ['They warn the village', 'They stay silent', 'They confront the ally alone']]
        ] : [
          ['are asked to betray a local contact to buy a clearer path', ['They keep faith and walk away', 'They sell the contact', 'They pretend to agree and warn the contact']],
          ['are offered salvage rights to a wreck if they leave its wounded crew behind', ['They help the crew first', 'They take the salvage and leave', 'They take the salvage and send help later']],
          ['find a holdfast’s water ration hidden by a trader who offers them a cut to keep quiet', ['They report the trader', 'They take the cut', 'They return the ration quietly']],
          ['are asked by a Guild clerk to sign a false report against a rival Hunter', ['They refuse', 'They sign it', 'They sign nothing and warn the rival']],
          ['catch a starving scavenger stealing from their packs', ['They let them go with food', 'They turn them in', 'They take back the goods and let them go']]
        ];
        let moralUsed = [];
        try { moralUsed = JSON.parse(localStorage.getItem('goc-tdm-moral-' + world) || '[]') || []; } catch (e) { moralUsed = []; }
        let moralPick = MORAL.map((m, i) => i).filter(i => !moralUsed.includes(i));
        if (!moralPick.length) { const lastM = moralUsed[moralUsed.length - 1]; moralUsed = []; moralPick = MORAL.map((m, i) => i).filter(i => i !== lastM); }
        const mi = moralPick[d(moralPick.length) - 1];
        try { localStorage.setItem('goc-tdm-moral-' + world, JSON.stringify(moralUsed.concat(mi).slice(-MORAL.length))); } catch (e) {}
        decision = { kind: 'big', question: partyName + ' ' + MORAL[mi][0] + '. What is your ruling?', options: MORAL[mi][1] };
        narration += ' The ask is ugly, and they wait on you.';
      }
      if (events[0] && d(2) === 1) {
        joinEvent = events[0].id;
        location = events[0].location;
        narration += ' On the way out they hear of ' + events[0].title + ' and turn toward it.';
      }
    } else if (kind === 'loot') {
      const who = (chars[0] || {}).name;
      const hoard = await rollHoard(world, Math.max(1, level / 2), tools);
      narration = partyName + ' crack a cache at ' + here + '. Inside: ' + hoard.coins + ' gp' + (hoard.item ? ' and ' + hoard.item : '') + '. They do not linger.';
      const held = takeHoard(loot, who, who, hoard, gated.rewards);
      if (held.length) decision = { kind: 'reward', question: 'The cache also held ' + held.join(', ') + '. May ' + partyName + ' claim it?', options: ['Yes, it is theirs', 'No, it is claimed by the place', 'Yes, but it is cursed until they atone'] };
      headline = partyName + ' loot a cache at ' + here;
    } else if (kind === 'ruling') {
      /* Grok (Builder), 2026-12-28 (Batch C): a ruling turn used to fall through to overland travel, so the ruling read as
         an echo followed by a trip. Stay put and show what the ruling did. */
      narration = partyName + ' stand at ' + here + ' as the God\'s will is done.' + (rulingNote ? '' : ' They feel the moment pass and wait to see what it brings.');
      headline = words('The God rules on ' + partyName + ': ' + cleanRuling, 16);
      location = here;
    } else {
      const nxt = nextPlace(places, here);
      const same = others.find(o => o.at.toLowerCase().startsWith(nxt.toLowerCase()));
      // Claude Duet, 2026-12-14 (merged-main playtest): one travel sentence was used for every trip (61 times in one 60-turn world). Now one of six, picked at random.
      const lead = (chars[0] || {}).name || 'the lead', tail = (chars[chars.length - 1] || {}).name || lead, qn = quest ? ' (' + words(quest, 12) + ')' : '';
      const TRAVEL = [
        'The travel is dusty and specific: one argument, one shared canteen, one moment where ' + lead + ' almost turns back. They arrive with the quest still in their mouths' + qn + '.',
        'They walk most of the night to stay clear of the main road, and ' + tail + ' keeps watch while the others sleep in shifts. They reach ' + nxt + ' tired but whole.',
        'A storm catches them halfway, and they shelter in a ruined waystation until it passes. ' + lead + ' uses the time to go over the plan again' + qn + '.',
        'The road is quiet, almost too quiet. Nobody says much, and every one of them keeps a hand near a weapon until the walls of ' + nxt + ' come into view.',
        'They share the road with a trader for half a day and trade stories for news. By the time they reach ' + nxt + ', ' + tail + ' has made a friend and lost a bet.',
        'They push hard and make good time. ' + lead + ' sets the pace, and nobody complains out loud' + qn + '.'
      ];
      narration = partyName + ' leave ' + here + ' and make for ' + nxt + '. ' + TRAVEL[d(TRAVEL.length) - 1];
      // end Claude Duet
      location = nxt;
      headline = partyName + ' reach ' + nxt;
      if (same) meet = [same.name];
      if (!same && events[0] && events[0].location.toLowerCase() === nxt.toLowerCase()) joinEvent = events[0].id;
    }

    if (!narration) narration = partyName + ' hold their ground at ' + location + ' and wait for the next true thing.';
    if (ruling && kind !== 'open' && kind !== 'meet') narration = narrBits.join(' ') + ' ' + narration;
    if (cAccepted.length && kind !== 'open' && kind !== 'meet' && (cAccepted[0].now >= cAccepted[0].due - 2 || kind === 'clue' || kind === 'loot' || d(3) === 1)) {
      const ca = cAccepted[0];
      const ok = d(5) !== 1;
      contractDone = { id: ca.id, result: ok ? 'done' : 'failed' };
      narration += ok ? ' They wrap up ' + ca.fac + '\u2019s contract (' + ca.pay + ' gp) and send word back.' : ' They miss their window on ' + ca.fac + '\u2019s contract.';
    }
    /* Claude Duet, 2026-12-16 (leftover playtest bugs): Pantheon parties never rested, so a hero knocked to 0 hit points stayed
       down for the rest of the campaign (one 200-turn world had a party with three heroes at 0 for over 100 turns) and the
       others walked on at 1 hit point. Rules used: a day or more of travel includes a long rest (all hit points back; in a Small world a trip is an hour or two, so it is a short rest); a quieter turn
       allows a short rest (a fallen hero stabilizes and wakes at 1 hit point, the wounded spend hit dice, about a quarter of
       their maximum). Dead heroes stay dead. */
    if (kind === 'travel' || kind === 'clue' || kind === 'social' || kind === 'loot' || kind === 'ruling' || kind === 'meet') {
      const longRest = kind === 'travel' && !/Travel between places takes (?:an hour|a few hours|about an hour|minutes)/i.test(prompt) && /Travel between places takes[^.\n]*\bdays?\b/i.test(prompt); // a Small world's trips take an hour or two: no long rest
      let rested = 0;
      for (const c of chars) {
        if (ruling && !already) break; // Grok (Builder), 2026-12-28 (Batch C): a ruling turn carries out the God's ruling only; a rest must not undo a curse or strike, or heal heroes the ruling did not name
        if (c.dead || !c.max || c.hp >= c.max) continue;
        const prior = changes.filter(x => x.who === c.name).reduce((a, x) => a + (+x.hp || 0), 0);
        const now = c.hp + prior;
        if (now >= c.max) continue;
        const gain = longRest ? c.max - now : now <= 0 ? 1 - now : Math.min(c.max - now, Math.max(1, Math.ceil(c.max / 4)));
        if (gain > 0) { changes.push({ who: c.name, hp: gain, removeCondition: now <= 0 ? 'unconscious' : '' }); rested++; }
      }
      if (rested) narration += longRest ? ' They camp on the road, and everyone wakes rested.' : ' They take an hour to rest and bind their wounds.';
    }
    // end Claude Duet
    return godDiveWrap(packGod({ narration, headline: headline || words(narration, 12), location, goal, changes, loot, decision, major, joinEvent, meet, partyName, prompt, chars, wiped: [], contract, contractDone }), prompt);
  }

  /* Grok (Builder), 2026-12-28 (Batch C, testers 1/3/4): a Dive world in World/Pantheon played like a normal world.
     The page names the mode ("(Dungeon Dive mode ...)") but keeps no Dive state for god worlds and sends no
     "DIVE: floor" line, so each party's floor, watches and fans are tracked here (localStorage) and narrated. */
  function godDiveLoad() { try { return JSON.parse(localStorage.getItem('goc-tdm-god-dive') || '{}') || {}; } catch (e) { return {}; } }
  function godDiveSave(o) { try { localStorage.setItem('goc-tdm-god-dive', JSON.stringify(o)); } catch (e) {} }
  function godDiveWrap(out, prompt) {
    if (!out || modeOf(prompt) !== 'DIVE' || !/shared world/.test(prompt)) return out;
    const world = worldOf(prompt);
    const partyName = (prompt.match(/PARTY "([^"]+)"/) || prompt.match(/the party "([^"]+)"/) || [])[1] || 'The party';
    const title = (prompt.match(/shared world, "([^"]+)"/) || [])[1] || '';
    const key = world + '|' + title + '|' + partyName;
    const all = godDiveLoad();
    const opening = /Open this party's story/.test(prompt);
    let st = all[key];
    if (!st || opening) { const f1 = diveFloor(world, 1); st = { floor: 1, left: f1.timer, fans: 0, turns: 0 }; }
    const fansName = world === 'P' ? 'Acclaim' : 'Hype';
    const crowd = world === 'P' ? 'the watching heavens' : 'the fans';
    const sponsor = world === 'P' ? 'patron' : 'sponsor';
    let info = diveFloor(world, st.floor);
    const before = st.floor;
    st.turns = (st.turns || 0) + 1;
    const text = String(out.narration || '') + ' ' + String(out.headline || '');
    const won = / defeat |Victory at| drops\./.test(text);
    let line = '';
    if (!opening) {
      st.left = Math.max(0, (st.left | 0) - 1);
      if (won) st.fans = (st.fans || 0) + 10;
      else if (out.decision && out.decision.kind === 'reward') st.fans = (st.fans || 0) + 5;
      else st.fans = (st.fans || 0) + 2;
      const half = Math.ceil(info.timer / 2);
      if (st.floor < 9 && (st.left <= 0 || (won && st.left <= half && st.turns >= 3))) {
        const collapse = st.left <= 0;
        const nx = diveFloor(world, st.floor + 1);
        st.floor = nx.n; st.left = nx.timer; st.turns = 0;
        line = collapse
          ? ' The timer hits zero: Floor ' + before + ' collapses, and the party drops to Floor ' + nx.n + ', ' + nx.name + '.'
          : ' The stairwell down opens, and the party descends to Floor ' + nx.n + ', ' + nx.name + '.';
        info = nx;
      }
    }
    all[key] = st;
    godDiveSave(all);
    const status = 'Floor ' + st.floor + ', ' + info.name + ': ' + st.left + ' of ' + info.timer + ' watches left. ' + (world === 'P' ? 'Acclaim' : 'Hype') + ' with ' + crowd + ': ' + (st.fans || 0) + '.';
    let narr = String(out.narration || '');
    // Overland travel reads wrong inside the Dive: turn it into a push deeper into the floor.
    if (/ leave .+ and make for /.test(narr)) {
      narr = partyName + ' push deeper into Floor ' + before + ', ' + diveFloor(world, before).name + ', racing the timer through the dungeon\'s halls. ' + crowd[0].toUpperCase() + crowd.slice(1) + ' watch every step.';
      out.location = String(out.location || '').split(':')[0];
    }
    if (opening) narr = 'The Dive begins. ' + narr;
    if (won && st.fans >= 10 && st.turns % 3 === 0) {
      const who = ((prompt.match(/PARTY "[^"]+":\n([^\n(]+?) \(/) || [])[1] || '').trim();
      if (who) { out.loot = (out.loot || []).concat([{ who, item: '50 ' + (world === 'P' ? 'Merit Coins' : 'Dive Coins') + ' from a ' + sponsor }]); narr += ' A ' + sponsor + ' rewards the show with 50 ' + (world === 'P' ? 'Merit Coins' : 'Dive Coins') + '.'; }
    }
    out.narration = status + ' ' + narr + line;
    out.scene = ('Floor ' + st.floor + ': ' + info.name).slice(0, 40);
    out.dive = { floor: st.floor, watchesLeft: st.left, watchesTotal: info.timer, fans: st.fans || 0 };
    if (won) {
      const names = [...String(prompt).matchAll(/^(.+?) \((?:[^)]*?), level \d+, [^)]+\) HP \d+\/\d+/gm)].map(m => m[1].trim());
      const first = names[0];
      if (first && !(out.changes || []).some(c => c && c.resource === fansName)) out.changes = (out.changes || []).concat([{ who: first, resource: fansName, resourceDelta: 10 }]);
    }
    return out;
  }

  function packGod(o) {
    const summary = summarize(prevStory(o.prompt), o.headline + '.');
    const out = {
      headline: words(o.headline, 18),
      narration: words(o.narration, 110),
      changes: (o.changes || []).filter(c => c && c.who),
      levelUp: [],
      loot: (o.loot || []).filter(x => x && x.who && x.item),
      achievement: null,
      location: String(o.location || 'the wilds').slice(0, 60),
      goal: words(o.goal || 'Press on', 14),
      meet: o.meet || [],
      joinEvent: o.joinEvent || null,
      relations: [],
      contract: o.contract || null,
      contractDone: o.contractDone || null,
      crossGate: null,
      alignShift: null,
      foundGuild: null,
      decision: o.decision,
      major: o.major,
      wiped: o.wiped || [],
      scene: String(o.location || '').split(':')[0].slice(0, 40),
      summary
    };
    if (o.xp && o.xp.total) out.xp = o.xp;
    out.changes = xpChangeRows(o.xp, out.changes);
    return out;
  }

  async function factionTurn(prompt, tools) {
    const line = (prompt.match(/YOUR FACTION: (.+)/) || [])[1] || '';
    const name = (line.match(/^(.+?)\. Goal:/) || [])[1] || (prompt.match(/faction game master for ([^\n]+?) in a shared/) || [])[1] || 'The faction';
    const goal = (line.match(/Goal: (.+?)\. Power/) || [])[1] || 'grow stronger';
    const power = +((line.match(/Power (\d+)\/10/) || [])[1] || 4);
    const home = (line.match(/Home: (.+?)\. Public/) || [])[1] || 'their seat';
    const clock = +((line.match(/clock (\d+)\/6/) || [])[1] || 0);
    /* Claude Duet, 2026-12-13 (merged-main playtest): with no plot yet the page sends "none yet; invent one that serves the goal",
       and the Table DM printed that instruction in the Pantheon feed and saved it as the plot. Invent one from the goal instead. */
    const plotIn = (line.match(/Secret plot: (.+) \(clock/) || [])[1] || '';
    const plot0 = plotIn && !/^none yet\b/i.test(plotIn) ? plotIn : 'a quiet plan to ' + goal.replace(/[.…]+$/, '').replace(/^[A-Z](?=[a-z])/, ch => ch.toLowerCase());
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
    const cat = await catalog(worldOf(prompt));
    const bookFac = findNamed(cat.factions, name);
    const moveRoll = (await dice(tools, '1d6', name + ' faction move')).total;
    const MOVE = [
      ['setback', 'suffers a loss, and its rivals grow bolder'],
      ['recruit', 'takes in new members'],
      ['expand', 'claims new ground'],
      ['diplomacy', 'offers a truce'],
      ['aggression', 'attacks a rival'],
      ['breakthrough', 'steps closer to its long goal']
    ][Math.max(0, Math.min(5, moveRoll - 1))];
    const settles = cat.settlements.length ? cat.settlements : [];
    let settle = settles.length ? settles[(moveRoll + clock + power) % settles.length] : null;
    /* Grok (Builder), 2026-12-25: the checked-in Primal book data is older than books/src, so Primal faction headlines carried
       Machine wording ("The radio array has picked up a signal from the Cathedral of Code"). In the Primal Age, swap in the
       Primal Age's own trouble line for that settlement, from books/src/06bz_settlements.md. */
    if (worldOf(prompt) === 'P' && settle && settle.trouble && /radio array|Cathedral of Code|Collective|Horde warlord|Oilback Eel|Splicekin|Neon Prophet|fuel cells|Free Synth|God-Machine/i.test(settle.trouble)) {
      const PT = { 'Mossgate': 'Mycelid villagers have started sleepwalking toward the deep forest at night.', 'Neon Row': "The Moon-Devouring Fox's graffiti has started appearing on the market's walls, and shoppers keep forgetting what they came to buy.", "Lantern's Edge": "The lantern's fuel is running out, and the nearest spirit stones are in a Hollow City.", 'Rustmarket': 'A Blood Moon cultivator wants to break the truce and loot the market.', 'Signal Hill': 'The resonance spire has caught a spirit-call from the Thunder Altar that seems to be calling the party by name.', 'Saltwind': "The Spawn of Fathomrot has been spotted closer to shore than ever before." };
      if (PT[settle.name]) settle = Object.assign({}, settle, { trouble: PT[settle.name] });
    }
    const wPlaces = placesOf(prompt);
    if (wPlaces.length && !(settle && onMap(wPlaces, settle.name))) {
      const pickFrom = onMap(wPlaces, home) && wPlaces.length > 1 && MOVE[0] !== 'expand' ? [basePlace(home)] : wPlaces;
      settle = { name: pickFrom[(moveRoll + clock + power) % pickFrom.length] };
    }
    const where = (settle && settle.name) || home;
    const ev = cat.events.length ? cat.events[(moveRoll + clock) % cat.events.length] : null;
    const recent = section(prompt, 'YOUR RECENT MOVES:', '\n\n');
    let aim = target;
    if (MOVE[0] === 'diplomacy' && rivals[1]) aim = rivals[1].name;
    if (MOVE[0] === 'recruit' && parties[0]) aim = parties[0];
    const agenda = bookFac && bookFac.agenda ? words(bookFac.agenda, 12).replace(/[.…]+$/, '') : '';
    let publicT = name + ' ' + MOVE[1] + ' at ' + where + (aim ? ', and the move is aimed at ' + aim : '') + '. ' + (win ? 'It lands.' : 'It is noticed and blunted.') + (agenda ? ' Their agenda is still ' + agenda + '.' : '') + (settle && settle.trouble ? ' Local trouble: ' + String(settle.trouble).replace(/\s*\(see [^)]*\)/gi, '').replace(/^The (an?) /i, (m, a) => a[0].toUpperCase() + a.slice(1) + ' ').replace(/[.\s]+$/, '') + '.' : ''); // Claude Duet, 2026-12-14: "The an Oilback Eel", "(see The Anvil Undercroft dungeon)" and no period before the next sentence
    if (bookFac && bookFac.hook && moveRoll % 2 === 0) publicT += ' A hook from their own books: ' + endDot(words(bookFac.hook, 16)) + '.';
    // Claude Duet, 2026-12-13: this read "The real work serves In the short term, ..."
    let secret = 'The real goal: ' + words(String(bookFac && bookFac.goals ? bookFac.goals : goal).split(/(?<=[.!?])\s/)[0], 26).replace(/[.…]+$/, '') + '. The plot (' + words(plot0, 12) + ') ' + (win ? 'ticks forward.' : 'stalls.') + ' Clock ' + clockNext + ' of 6. This move was ' + withArticle(MOVE[0]) + (recent ? '.' : '.');
    if (clockNext >= 6) {
      decision = { kind: 'big', question: name + (/s$/i.test(name) ? '\'' : '\'s') /* Claude Duet, 2026-12-14 */ + ' secret plot comes to a head: ' + words(plot0, 18).replace(/[.!?]+$/, '') + '. How does it end?', options: ['It succeeds, and the world changes', 'It fails at the last moment', 'It is exposed, and the faction is shamed', 'You twist it into something else'] };
      publicT += ' Their scheme is suddenly too large to hide.';
    } else if (MOVE[0] === 'recruit' && parties[0]) {
      partyHook = name + ' send a quiet offer to ' + parties[0] + (bookFac && bookFac.hook ? ': ' + endDot(words(bookFac.hook, 14)) : ': coin for a favor that serves ' + words(goal, 8)) + '.';
    } else if (parties[0] && MOVE[0] === 'aggression') {
      partyHook = name + ' warn ' + parties[0] + ' to stay out of ' + where + '.';
    }
    if (!decision && parties[0] && (MOVE[0] === 'diplomacy' || MOVE[0] === 'recruit')) {
      contract = { party: parties[0], kind: MOVE[0] === 'recruit' ? 'recruit' : 'job', task: words((bookFac && bookFac.hook) || ('Advance ' + goal), 12), pay: 50 + d(10) * 20, turns: 4 };
    }
    const places = placesOf(prompt);
    let eventPlace = (settle && settle.name) || places[0] || home;
    if (places.length && !onMap(places, eventPlace)) eventPlace = places[0];
    /* Grok (Builder), 2026-12-27 (Run 4): a faction intervention ("Force a truce") arrives as GOD'S RULING TO CARRY OUT NOW,
       but the faction turn never read it, and the page clears the ruling afterwards, so it had no effect. Carry it out. */
    const godRuling = (prompt.match(/GOD'S RULING TO CARRY OUT NOW: ([^\n]+)/) || [])[1] || '';
    const relations = [];
    let headlineOut = words(name + ' ' + MOVE[0] + (aim ? ' toward ' + aim : '') + ' at ' + where, 16);
    let majorOut = null;
    if (godRuling) {
      const said = godRuling.replace(/^(?:THE GOD ANSWERED(?: your [^:]*)?|DIVINE INTERVENTION(?: \([^)]*\))?)\s*:?\s*/i, '').trim();
      const stances = [...prompt.matchAll(/^- (.+?): power \d+\/10, home[^\n]*?\[stance toward you: ([a-z]+)\]/gm)].map(m => ({ name: m[1].replace(/ \(YOU\)$/, '').trim(), stance: m[2] })).filter(x => x.name !== name);
      if (/\btruce\b/i.test(said)) {
        const foe = stances.find(x => x.stance === 'hostile') || stances.find(x => x.stance === 'rival') || (rivals[0] ? { name: rivals[0].name } : null);
        if (foe) {
          relations.push({ with: foe.name, stance: 'neutral' });
          publicT = 'The God forces a truce: ' + name + ' and ' + foe.name + ' lay down their open quarrel and hold to a wary peace.';
          partyHook = null; contract = null; targetPowerDelta = 0; aim = foe.name;
          headlineOut = words(name + ' and ' + foe.name + ' are forced into a truce by the God', 16);
        } else {
          publicT = 'The God forces a truce on ' + name + ', and it holds back from open conflict.';
          partyHook = null; contract = null; targetPowerDelta = 0;
          headlineOut = words('The God forces a truce on ' + name, 16);
        }
      } else if (/\bhasten\b/i.test(said) && /plot/i.test(said)) {
        clockNext = Math.min(6, clockNext + 2);
        if (clockNext >= 6 && !decision) decision = { kind: 'big', question: name + (/s$/i.test(name) ? "'" : "'s") + ' secret plot comes to a head: ' + words(plot0, 18).replace(/[.!?]+$/, '') + '. How does it end?', options: ['It succeeds, and the world changes', 'It fails at the last moment', 'It is exposed, and the faction is shamed', 'You twist it into something else'] };
        publicT = 'The God hastens their secret plot: it advances swiftly toward its climax. ' + publicT;
      } else if (/\bexpose\b/i.test(said) && /plot/i.test(said)) {
        publicT = 'The God exposes ' + name + '\'s secret plot to the world. ' + publicT;
        majorOut = { title: words(name + '\'s secret plot is exposed by the God', 12) };
      } else if (/\bplague\b|disaster/i.test(said)) {
        powerDelta = Math.min(powerDelta, 0) - 1;
        publicT = 'The God sends a plague or disaster upon the home of ' + name + '. ' + publicT;
      } else if (/\brelic\b/i.test(said)) {
        powerDelta = Math.max(powerDelta, 0) + 1;
        publicT = 'The God grants ' + name + ' a relic of great power. ' + publicT;
      } else if (/\btraitor\b|turn an ally|against them/i.test(said)) {
        clockNext = Math.max(0, clockNext - 1);
        publicT = 'The God turns one of ' + name + '\'s own against them: a traitor rises within. ' + publicT;
      } else if (/\bstrike|\bsmite|\bpunish|\bweaken|\bcurse|\bdisaster|\bwrath/i.test(said)) {
        /* Grok (Builder), 2026-12-28 (Batch C): "Strike them" (a written ruling, or the petition answer) only echoed the words.
           A picked petition answer "Strike them for their arrogance" is already applied by the page (power -1), so it is not
           applied twice; either way the faction does not gain power on the turn it is struck. */
        const answered = /^THE GOD ANSWERED/.test(godRuling);
        if (!answered) powerDelta = Math.min(powerDelta, 0) - 1;
        else powerDelta = Math.min(powerDelta, 0);
        publicT = 'The God strikes ' + name + ' for their arrogance: its power falters and its followers scatter.' + (answered ? '' : '') + ' ' + publicT;
        headlineOut = words('The God strikes ' + name, 16);
      } else if (/\bbless|\bempower|\bstrengthen|reward them/i.test(said)) {
        powerDelta = Math.max(powerDelta, 0) + 1;
        publicT = 'The God favors ' + name + ', and it grows stronger. ' + publicT;
      } else if (said) {
        publicT = 'The God intervenes: ' + endDot(words(said, 24)) + '. ' + name + ' must answer for it. ' + publicT;
      }
      secret = 'The God\'s will was carried out this turn. ' + secret;
    }
    return {
      favor: favorObj,
      headline: headlineOut,
      public: godRuling ? words(publicT, 110) : words(publicT, 70),
      secret: words(secret, 70),
      pub: godRuling && /\btruce\b/i.test(godRuling) ? 'Holding to a truce forced by the God' : words(MOVE[0] === 'setback' ? 'Quiet, after a setback at ' + where : MOVE[1], 12),
      plot: words(plot0, 20),
      clock: clockNext,
      target: aim,
      powerDelta,
      targetPowerDelta: aim && rivals.some(r => r.name === aim) ? targetPowerDelta : 0,
      expedition: null,
      contract,
      partyHook,
      relations,
      event: MOVE[0] === 'breakthrough' && ev ? { title: ev.name, location: eventPlace, desc: words(ev.text || ('Stirred by ' + name), 28) } : null,
      major: majorOut,
      decision
    };
  }

  /* Grok (Builder), 2026-12-21 (danger clocks, app/clocks.js): set while a turn runs whose CLOCKS line shows a FULL adventure
     danger clock, so the next fight out on the adventure comes a step harder. */
  let qcDangerNow = null;

  async function tableDM(prompt, tools) {
    const world = worldOf(prompt);
    try { useTown(world, modeOf(prompt), startAreaOf(prompt)); } catch (e) {} /* Claude Duet, 2026-12-19: starting areas */
    const mode = modeOf(prompt);
    curMode = mode;
    b11Current = null;
    const opening = /Open the campaign with this adventure:/.test(prompt);
    const advName = opening ? ((prompt.match(/Open the campaign with this adventure: ([^.]+)/) || [])[1] || 'the road') : '';
    /* Claude Duet, 2026-12-13 (merged-main playtest): a companion who failed three death saves came back after the next
       rest ("Everyone wakes rested") and fought on. The dead stay in the party list (and the table's key) but out of play. */
    const charsAll = parseSheets(section(prompt, 'PARTY:\n', '\n\nRECENT'));
    const chars = charsAll.some(c => !c.dead) ? charsAll.filter(c => !c.dead) : charsAll;
    const names = charsAll.map(c => c.name);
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
    LAST_ST = st; // Claude Duet, 2026-12-30: finishTable reads it to drop a Head out chip for a finished job
    if (opening) { const wasDone = !!(advName && ((st.doneJobs || []).some(j => qcSame(j, advName)) || (st.done && st.adv && qcSame(st.adv, advName)))); st.beat = 0; st.stepsDone = 0; st.told = -1; st.combat = null; st.adv = advName; st.phase = ''; st.fought = false; st.done = wasDone; st.campaignWon = false; if (wasDone) st.doneJobs = (st.doneJobs || []).filter(j => !qcSame(j, advName)).concat(advName).slice(-40); } // Claude Duet, 2026-12-29 (tester 3): reopening a finished job doesn't make it unfinished
    b11Current = () => ({ st: loadStates()[key] || st, live: st, names, key, chars });
    const beats = await adventureBeats(world, mode, st.adv || advName || ((prompt.match(/SCENE: ([^\n]+)/) || [])[1] || ''));
    /* Claude Duet, 2026-12-29 (tester 3): the finished Dimwater job replayed and paid 90 gp and a Frag Grenade a second time. A job
       already in doneJobs never pays its finale again. */
    const jobPaid = !!(st.adv && (st.doneJobs || []).some(j => qcSame(j, st.adv)));
    const beat = beats.length ? beats[Math.min(st.beat, beats.length - 1)] : { title: 'The road', chapter: '', text: 'The wastes are open. Something nearby is already wrong.' };
    const recent = section(prompt, 'RECENT LOG:', '') || section(prompt, 'RECENT EVENTS:', '');
    const lastDm = recent.lastIndexOf('\nDM:');
    const tail = lastDm >= 0 ? recent.slice(lastDm) : recent;
    const actions = [...tail.matchAll(/^(?!DM:|ROLL:|NOTE:|ACHIEVEMENT:)([^:\n]{1,40}): ([^\n]+)/gm)].map(m => ({ who: m[1], text: m[2] }));
    const rolls = [...tail.matchAll(/^ROLL: ([^\n]+)/gm)].map(m => m[1]);
    /* Grok (Builder), 2026-12-24 (polish, Party mode): when an AI companion spoke before the human in the same turn,
       actions[0] was the AI's idle line and the human's command ("Head out: Floor 2: Rave Tunnel") was ignored.
       Prefer the human player's latest action when one is present, falling back to actions[0]. */
    const partySec = section(prompt, 'PARTY:\n', '\n\nRECENT');
    const humanNames = new Set([...partySec.matchAll(/^([^(\n]+?)\s*\([^\n]*played by (?:the |a )?human\b/gmi)].map(m => m[1].trim()));
    const humanActs = actions.filter(a => humanNames.has(a.who));
    const leadAct = humanActs.length ? humanActs[humanActs.length - 1] : actions[0];
    /* Claude Duet, 2026-12-30 (tester 3, entry 79): "No rest. We go back to the police yard right now" started a full day's rest.
       A rest the player turns down ("no rest", "don't sleep", "without resting", "skip the rest") is taken out of the line the
       handlers read, so only the rest of the line counts. */
    const said = ((leadAct && leadAct.text) || '').toLowerCase()
      .replace(/\b(?:no|not|never|without|skip(?:ping)?(?: the)?|don'?t|do not|won'?t|no time (?:to|for)|not going to)\s+(?:a\s+|any\s+|more\s+)?(?:long\s+|short\s+)?(?:rest(?:ing)?|sleep(?:ing)?|camp(?:ing)?|nap(?:ping)?|stop(?:ping)? to rest)\b/g, ' ')
      .replace(/\s{2,}/g, ' ').replace(/^[\s.,;!]+/, '').trim();
    const dive = mode === 'DIVE';
    let watches = st.watches != null ? st.watches : 6;
    /* Grok (Builder), 2026-12-24 (polish): once the campaign finale or Dive Floor 9 victory is reached, stop looping into new fights. */
    if (st.campaignWon && !opening) {
      const champ = names.length ? (names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0]) : 'The party';
      const finLine = dive
        ? (world === 'P' ? 'The Tower of Nine Heavens stands conquered. The Crane of Nine Heavens has bowed, and your names are carved on the summit stele.' : 'The Grand Descent season is yours. The lights are up on Floor 9, the Scoreboard holds your names at the top, and the exit doors stand open.')
        : (world === 'P' ? 'Every threat around the starter valley has fallen and every posted contract is done. Songs of ' + champ + ' travel from sect to sect.' : 'Every threat around the holdfast has been broken and every posted job is done. ' + champ + ' have earned a rare thing in the wastes: peace.');
      return finishTable({
        narration: finLine + ' Your campaign is complete — you can start a new adventure whenever you are ready.',
        scene: st.town ? st.town.name : 'Campaign Finale',
        summary: 'Campaign complete.',
        options: ['Celebrate your victory', 'Review the journey'],
        chars, hero, dive, watches
      });
    }
    let sceneName = placeFrom((beat && beat.text) + ' ' + (beats[0] && beats[0].text), (beat.title || 'the scene').replace(/^Part \d+:\s*/, '').replace(/^Starter Adventure:\s*/, '').slice(0, 42), st.adv || (st.town && st.town.name) || 'the wilds');
    /* Grok (Builder), 2026-12-26 (hand-played run 3): after a Dive floor boss fell, the scene stayed the boss's name
       ("The Mannequin Matriarch"). Once the boss is down, the scene is the floor. */
    if (dive && beat && beat.boss && st.bossDown === st.adv && st.adv) sceneName = st.adv;
    const solo = chars.length <= 1 || hero && chars.length <= 2;

    const style = styleOf(prompt);
    const level = chars.length ? Math.round(chars.reduce((a, c) => a + c.level, 0) / chars.length) : 1;
    const soloFight = chars.length <= 1;
    const beatBlob = beats.filter(b => !b.boss).map(b => (b.title || '') + '\n' + (b.text || '')).join('\n'); // Claude, 2026-12-12: a Dive floor boss only shows up at its own beat
    const flavorBeat = beats.find(b => /Background|Arrival|Part 1/.test(b.title)) || beats[0] || beat;

    function remember() { states[key] = st; saveStates(states); }

    /* Death saves and defeat (Grok, 2026-12-09). A hero at 0 hp is dying: 5e death saves (d20, 10+ succeeds, a 1 counts as
       two failures, a 20 brings them back at 1 hp, three successes stabilise, three failures kill). Tallies live in st.combat.ds.
       When every hero is down the fight ends in a defeat scene (captured, or dragged back to safety), never another attack prompt. */
    const downNow = c => c.hp <= 0;
    const isDead = (ds, c) => !!(ds[c.name] && ds[c.name].dead);
    /* Claude, 2026-12-12 (playtest): "Help the wounded" was offered every round but did nothing, and no class could heal in a
       no-AI fight. Now a healer in the party heals the worst-hurt ally (Healing Word for Bards, Clerics and Druids, Cure Wounds
       for Rangers from level 2 and Artificers, Lay on Hands for Paladins), a Fighter uses Second Wind on themself, and anyone
       else stabilizes a downed ally (Medicine). Uses are counted per long rest (spell slots by level, Lay on Hands 5 x level,
       Second Wind once per fight). The party still attacks this round. */
    /* Claude, 2026-12-12 (class powers): class features for no-AI fights, tracked per fight in st.combat.fx and per rest
       in st.healUse (a rest clears it). Spell slots share the healing count st.healUse[name]. See NOTES.md. */
    const lvOf = c => Math.max(1, +(c && c.level) || 1);
    const isK = (c, re) => !!c && re.test(String(c.cls || ''));
    function slotMax(c) {
      const lv = lvOf(c);
      if (isK(c, /warlock/i)) return lv >= 17 ? 4 : lv >= 11 ? 3 : lv >= 2 ? 2 : 1; // Pact Magic
      /* Claude Duet, 2026-12-23 (class balance, for Grok): Font of Magic. A Sorcerer of 2nd level and up has sorcery points equal
         to their level and turns them into spell slots (2 points a 1st-level slot, 3 a 2nd), so about one more slot for every
         two levels. Before, a Sorcerer played exactly like a Wizard with Charisma and won the fewest runs of any class (65%). */
      if (isK(c, /sorcerer/i)) return (lv >= 5 ? lv + 4 : lv >= 3 ? lv + 3 : lv + 1) + (lv >= 2 ? Math.floor(lv / 2) : 0);
      if (isK(c, /wizard|sorcerer|cleric|druid|bard/i)) return lv >= 5 ? lv + 4 : lv >= 3 ? lv + 3 : lv + 1; // Grok (Builder), 2026-12-19: full casters gain two 2nd-level slots at 3rd level and a third at 4th (5e 2014: 6 slots at 3rd, 7 at 4th)
      // Grok, 2026-12-12 (class powers): half casters, total slots by level (PHB Paladin table; the Artificer rounds up, so it has 2 at 1st).
      const HALF = [0, 0, 2, 3, 3, 6, 6, 7, 7, 9, 9, 10, 10, 11, 11, 12, 12, 14, 14, 15, 15];
      if (isK(c, /artificer/i)) return lv === 1 ? 2 : HALF[Math.min(20, lv)];
      if (isK(c, /sinful/i)) return HALF[Math.min(20, lv)];
      return 0;
    }
    // Grok, 2026-12-12 (class powers): Aura of Protection. A standing Paladin of 6th level or higher adds their Charisma
    // modifier (at least +1) to every party saving throw, death saves included. Range is not tracked in no-AI fights.
    const auraOf = () => chars.filter(p => p.hp > 0 && isK(p, /paladin/i) && lvOf(p) >= 6).reduce((b, p) => Math.max(b, Math.max(1, mod((p.stats || {}).cha))), 0);
    const slotsLeft = c => slotMax(c) - ((st.healUse || {})[c.name] || 0);
    const spendSlot = c => { const hu = st.healUse || (st.healUse = {}); hu[c.name] = (hu[c.name] || 0) + 1; };
    const useCount = (c, k) => ((st.healUse || {})[c.name + ':' + k] || 0);
    const useOne = (c, k) => { const hu = st.healUse || (st.healUse = {}); hu[c.name + ':' + k] = (hu[c.name + ':' + k] || 0) + 1; };
    function heroAC(c, fx) {
      const lv = lvOf(c), s = c.stats || {}, hu = st.healUse || {};
      let ac = +c.ac || 10;
      if (isK(c, /cultivator/i)) ac = Math.max(ac, 10 + mod(s.dex) + mod(s.con)); // Qi Body
      if (fx && fx[c.name + ':sapling']) ac = Math.max(ac, 16);
      if (fx && fx[c.name + ':hdemon']) ac += 2; // Claude Duet, 2026-12-25: Blood Moon Heavenly Demon Form // Claude Duet, 2026-12-25: Elder Tree Sapling Form
      if (isK(c, /gorger/i) && /hoarder/i.test(c.sub || '') && lv >= 6) ac += lv >= 14 ? 2 : 1; // Claude Duet, 2026-12-25: Gilded Hide
      if (isK(c, /^player$/i) && /gacha/i.test(c.sub || '') && hu[c.name + ':pull'] >= 5 && hu[c.name + ':pull'] <= 8) ac += 1; // Claude Duet, 2026-12-25: Daily Pull +1 AC
      if (isK(c, /wizard|sorcerer/i) && hu[c.name + ':armor']) ac = Math.max(ac, 13 + mod(s.dex)); // Mage Armor
      if (isK(c, /sorcerer/i) && /stormvoice|greybeard|nanoblood|surgeblood/i.test(c.sub || '') && (!/surgeblood/i.test(c.sub || '') || lv >= 14)) ac = Math.max(ac, 13 + mod(s.dex) + (/surgeblood/i.test(c.sub || '') ? 1 : 0)); // Claude Duet, 2026-12-25 (polish pass, for Grok): Draconic Resilience / Adaptive Body (13 + Dex), Crystal Skin at 14th (+1)
      if (isK(c, /^player$/i) && !styleOf(c)) ac += 1; // Hunter's Style: Defense (older heroes with no style picked; a picked Defense style is already in c.ac)
      if (isK(c, /artificer/i) && lv >= 2) ac += lv >= 10 ? 2 : 1; // Enhanced Defense infusion
      if (isK(c, /sinful/i) && fx && fx[c.name + ':indulge'] && /sloth|pride/i.test(c.sub || '')) ac += 1; // Languid Grace / Peerless
      return ac;
    }
    const rageMax = c => { const lv = lvOf(c); return lv >= 17 ? 6 : lv >= 12 ? 5 : lv >= 6 ? 4 : lv >= 3 ? 3 : 2; };
    const indulgeMax = c => { const lv = lvOf(c); return lv < 2 ? 0 : lv >= 17 ? 5 : lv >= 11 ? 4 : lv >= 5 ? 3 : 2; };
    /* Claude Duet, 2026-12-22 (class balance, for Grok): the Gorger chapter's Fading rule. After a long rest a Gorger's Essence
       becomes their proficiency bonus, so a Gorger starts the day able to Gorge or Surge. Before, Essence came only from Devour. */
    for (const c of chars) if (isK(c, /gorger/i) && lvOf(c) >= 2) { const es = st.essence || (st.essence = {}); if (es[c.name] == null) es[c.name] = prof(lvOf(c)); }
    const essenceFor = cr => { const v = String(cr || '0').includes('/') ? 0.5 : +cr || 0; return v <= 0.5 ? 1 : v <= 4 ? 2 : v <= 10 ? 3 : 4; };
    function inspireDie(c) { const lv = lvOf(c); return lv >= 15 ? 12 : lv >= 10 ? 10 : lv >= 5 ? 8 : 6; }
    // The levelled spell a caster opens a fight with, on their first hit (or, for an area spell, instead of attacking).
    // 3rd-level and higher spells are limited to the higher slots a caster has (2 at 5th level, one more each level, at most 6).
    function bigSpell(c, living) {
      const lv0 = lvOf(c), hiOK = useCount(c, 'big') < Math.min(6, lv0 - 3);
      const lv = lv0 >= 5 && !hiOK ? 4 : lv0;
      if (isK(c, /wizard|sorcerer/i)) {
        /* Claude Duet, 2026-12-23 (class balance, for Grok): at 11th level a Wizard or Sorcerer has one 6th-level slot (PHB table).
           Spent once a rest: Chain Lightning (10d8 to up to four foes, Dexterity save for half) or, on a lone foe, Disintegrate
           (10d6 + 40). Before, their best was still Fireball, and both classes won about 60% of runs at 11th against 90%+ for others. */
        if (lv0 >= 11 && useCount(c, 'six') < 1 && slotsLeft(c) >= 2) return living >= 2 ? { name: 'Chain Lightning', dice: '10d8', area: 'dex', big: 1, six: 1 } : { name: 'Disintegrate', dice: '10d6+40', big: 1, six: 1 };
        if (lv >= 5 && living >= 2) return { name: 'Fireball', dice: (lv >= 9 ? 10 : lv >= 7 ? 9 : 8) + 'd6', area: 'dex', big: 1 };
        // Grok, 2026-12-12 (class powers): Scorching Ray is three rays at 2nd level, one more for each slot level above (PHB).
        if (lv >= 3) return { name: 'Scorching Ray', dice: '2d6', rays: lv >= 9 ? 6 : lv >= 7 ? 5 : lv >= 5 ? 4 : 3, big: lv >= 5 ? 1 : 0 };
        const p1 = CH() ? CH().sp1Dmg(c) : undefined; if (p1 === null) return null; /* Grok (Builder), 2026-12-19: with no choices.js loaded (balance tools), CH() is null, so p1 was null and read as 'picked no damage spell' */ if (p1) return { name: p1[0], dice: p1[1], area: /^Thunderwave$/i.test(p1[0]) ? 'con' : /^Burning Hands$/i.test(p1[0]) ? 'dex' : undefined }; // Claude Duet, 2026-12-17: the 1st-level spell they picked
        return { name: 'Chromatic Orb', dice: '3d8' };
      }
      if (isK(c, /cleric/i)) return lv >= 5 ? { name: 'Spirit Guardians', dice: Math.min(9, 3 + Math.floor((lv - 5) / 2)) + 'd8', area: 'aura', big: 1 } : { name: 'Guiding Bolt', dice: (lv >= 3 ? 5 : 4) + 'd6' };
      // Grok, 2026-12-12 (class powers): Moonbeam and Call Lightning are concentration spells; they strike again each turn (conc).
      if (isK(c, /druid/i)) return lv >= 5 ? { name: 'Call Lightning', dice: (lv >= 9 ? 5 : 3) + 'd10', big: 1, conc: 'dex' } : lv >= 3 ? { name: 'Moonbeam', dice: '2d10', conc: 'con' } : { name: 'Thunderwave', dice: '2d8', area: 'con' }; // Grok (Builder), 2026-12-20: Thunderwave is a Constitution save, not an attack roll
      // Grok, 2026-12-12 (class powers): the Artificer opens with Catapult (3d8, +1d8 a slot level: 2nd-level slots at 5th, 3rd at 9th).
      if (isK(c, /artificer/i)) return { name: 'Catapult', dice: (lv >= 9 ? 5 : lv >= 5 ? 4 : 3) + 'd8', big: lv >= 9 ? 1 : 0 };
      if (isK(c, /bard/i)) { if (lv < 3) { const p1 = CH() ? CH().sp1Dmg(c) : undefined; if (p1 === null) return null; /* Grok (Builder), 2026-12-19: with no choices.js loaded (balance tools), CH() is null, so p1 was null and read as 'picked no damage spell' */ if (p1) return { name: p1[0], dice: p1[1], area: /^Thunderwave$/i.test(p1[0]) ? 'con' : undefined }; } return lv >= 5 ? { name: 'Shatter', dice: (lv >= 9 ? 6 : lv >= 7 ? 5 : 4) + 'd8', area: 'con', big: 1 } : lv >= 3 ? { name: 'Shatter', dice: '3d8', area: 'con' } : { name: 'Dissonant Whispers', dice: '3d6' }; } // Grok (Builder), 2026-12-18: Shatter is a 10-foot-radius Constitution save, +1d8 a slot level above 2nd (5e 2014)
      return null;
    }
    // Healers keep one slot back for healing; wizards and sorcerers keep one back for Shield.
    // Claude (helper), 2026-12-12 (balance): a Warlock has only a few pact slots and no healing to save them for, so it may spend the last one.
    const canCast = c => slotsLeft(c) >= (isK(c, /warlock/i) ? 1 : 2) && !(st.combat && st.combat.fx && st.combat.fx[c.name + ':beast'] > 0); // Grok: no spells in beast form
    const spellDC = c => { const s = c.stats || {}; const k = String(c.cls || ''); const m = /wizard/i.test(k) ? s.int : /cleric|druid/i.test(k) ? s.wis : s.cha; return 8 + prof(lvOf(c)) + mod(m); };
    /* Claude Duet, 2026-12-22 (playtest round 6): a Wizard, Fighter-less party with no healer and no potions was offered
       "Help the wounded" every round, and picking it only said "Nobody in the party can heal." Offer it only when someone
       can do something: a healing class still up, a carried healing item, an unused Second Wind, or a downed ally to stabilize. */
    const HEALBAG = /^(?:\d+\s+)?(stim-packs?|healing potions?|potions? of healing|blood clotting pills?|healing salves?|herbal salves?)\b/i; // Grok (Builder), 2026-12-25 (bag healing)
    const canHelp = cs => {
      const hurt = cs.filter(c => c.max && c.hp < c.max);
      if (!hurt.length) return false;
      /* Grok (Builder), 2026-12-26 (hand-played run 2): once a downed hero was stable, "Help the wounded" stayed and answered "Nobody in the party can heal."
         A stable (or dead) downed character no longer counts; then the usual healing checks decide. */
      const dsC = (st.combat && st.combat.ds) || {};
      if (hurt.some(c => c.hp <= 0 && !(dsC[c.name] && (dsC[c.name].stable || dsC[c.name].dead)))) return cs.some(c => c.hp > 0);
      const up = cs.filter(c => c.hp > 0);
      if (up.some(c => /cleric|druid|bard|paladin|artificer/i.test(String(c.cls || '')) || (/ranger/i.test(String(c.cls || '')) && (+c.level || 1) >= 2))) return true;
      if (up.some(c => String(c.gear || '').split(/;\s*/).some(x => /^(?:\d+\s+)?(stim-packs?|healing potions?|potions? of healing|blood clotting pills?|healing salves?|herbal salves?)\b/i.test(x.trim())))) return true; /* Grok (Builder), 2026-12-27 (tester 4): also "15 Blood Clotting Pills" and plurals */
      return up.some(c => /fighter/i.test(String(c.cls || '')) && c.hp < c.max && !((st.combat || {}).wind || {})[c.name]);
    };
    async function healTurn(force) { // force: { actor, target } when a companion runs to a downed hero
      const healL = [], healC = [];
      const cb = st.combat || {}; // Claude, 2026-12-12 (playtest): also works between fights, out at an area
      if (force || /\b(help the wounded|heal|cure|stabili[sz]e|healing word|lay on hands|second wind|patch (?:up|them)|tend)\b/.test(said)) {
        const hu = st.healUse || (st.healUse = {});
        const dsH = cb.ds || (cb.ds = {});
        const kind = c => {
          const lv = +c.level || 1, k = String(c.cls || '');
          const slots = lv >= 5 ? lv + 4 : lv + 1;
          if (/cleric|druid/i.test(k)) return { sp: 'Healing Word', die: '1d4', m: mod(c.stats.wis), max: slots };
          if (/bard/i.test(k)) return knowsSp(c, 'Healing Word') ? { sp: 'Healing Word', die: '1d4', m: mod(c.stats.cha), max: slots } : knowsSp(c, 'Cure Wounds') ? { sp: 'Cure Wounds', die: '1d8', m: mod(c.stats.cha), max: slots } : null; // Claude Duet, 2026-12-17: only a Bard who picked a healing spell heals
          if (/paladin/i.test(k)) return { sp: 'Lay on Hands', pool: 5 * lv };
          if (/ranger/i.test(k) && lv >= 2) return { sp: 'Cure Wounds', die: '1d8', m: mod(c.stats.wis), max: lv };
          if (/artificer/i.test(k)) return { sp: 'Cure Wounds', die: '1d8', m: mod(c.stats.int), max: slotMax(c) }; // Grok, 2026-12-12: half-caster slots
          return null;
        };
        const hurt = chars.filter(c => !isDead(dsH, c) && c.max && c.hp < c.max).sort((a, b) => (a.hp <= 0 ? -1 : 0) - (b.hp <= 0 ? -1 : 0) || a.hp / a.max - b.hp / b.max);
        const actor = force ? force.actor : chars.find(c => c.name === (actions[0] && actions[0].who)) || chars.find(c => c.human) || chars[0];
        const up = chars.filter(c => c.hp > 0);
        const healer = (force ? [actor] : [actor, ...up]).find(c => c && c.hp > 0 && kind(c) && (kind(c).pool ? (hu[c.name] || 0) < kind(c).pool : (hu[c.name] || 0) < kind(c).max));
        /* Grok (Builder), 2027-01-02 (batch 17): honor the healing spell and the ally the player named. */
        const named17 = !force && chars.find(c => (!healer || c !== healer) && said.includes(c.name.toLowerCase()) && hurt.includes(c));
        const self17 = !force && healer && /\b(myself|self|on herself|on himself|on themself)\b/.test(said) && hurt.includes(healer);
        const target = force ? force.target : (named17 || (self17 ? healer : hurt[0]));
        if (healer && target) {
          let k = kind(healer);
          if (!force && /cleric|druid/i.test(String(healer.cls || ''))) {
            if (/\bcure wounds\b/.test(said)) k = Object.assign({}, k, { sp: 'Cure Wounds', die: '1d8' });
            else if (/\bhealing word\b/.test(said)) k = Object.assign({}, k, { sp: 'Healing Word', die: '1d4' });
          }
          let amt;
          if (k.pool) { amt = Math.min(k.pool - (hu[healer.name] || 0), target.max - Math.max(0, target.hp)); hu[healer.name] = (hu[healer.name] || 0) + amt; }
          else { const r = await dice(tools, k.die + sg(k.m), healer.name + ' ' + k.sp); amt = Math.max(1, r.total); hu[healer.name] = (hu[healer.name] || 0) + 1; }
          const was = target.hp, now = Math.min(target.max, Math.max(0, was) + amt);
          healC.push({ who: target.name, hp: now - was, removeCondition: was <= 0 ? 'unconscious' : '' });
          target.hp = now; if (was <= 0) delete dsH[target.name];
          healL.push(healer.name + ' uses ' + k.sp + (healer === target ? ' and regains ' : ' on ' + target.name + ': ' + target.name + ' regains ') + (now - Math.max(0, was)) + (now - Math.max(0, was) === 1 ? ' hit point (' : ' hit points (') + now + '/' + target.max + ').');
        } else if (!force && st.combat && actor && /fighter/i.test(actor.cls) && actor.hp > 0 && actor.hp < actor.max && !(cb.wind || {})[actor.name]) {
          const r = await dice(tools, '1d10+' + (+actor.level || 1), actor.name + ' Second Wind');
          const now = Math.min(actor.max, actor.hp + r.total);
          healC.push({ who: actor.name, hp: now - actor.hp });
          (cb.wind || (cb.wind = {}))[actor.name] = true;
          healL.push(actor.name + ' catches a Second Wind and regains ' + (now - actor.hp) + (now - actor.hp === 1 ? ' hit point (' : ' hit points (') + now + '/' + actor.max + ').');
          actor.hp = now;
        } else if (target && (() => { /* Claude Duet, 2026-12-21 (playtest): "Nobody in the party can heal" while a companion carried two stim-packs. Use a carried healing item first. */
          const HEALIT = /^(?:\d+\s+)?(stim-packs?|healing potions?|potions? of healing|blood clotting pills?|healing salves?|herbal salves?)\b/i; /* Grok (Builder), 2026-12-27 (tester 4): count first ("15 Blood Clotting Pills") and plurals were missed */
          const holders = (force ? [actor] : [actor, ...up]).filter(c => c && c.hp > 0);
          for (const h of holders) { const it = String(h.gear || '').split(/;\s*/).map(x => x.trim()).find(x => HEALIT.test(x)); if (it) { st.healItem = { h, name: it.match(HEALIT)[1] }; return true; } }
          return false;
        })()) {
          const { h, name } = st.healItem; delete st.healItem;
          const r = await dice(tools, '2d4+2', h.name + ' ' + name);
          const was = target.hp, now = Math.min(target.max, Math.max(0, was) + Math.max(1, r.total)), got = now - Math.max(0, was);
          healC.push({ who: target.name, hp: now - was, removeCondition: was <= 0 ? 'unconscious' : '' });
          healC.push({ who: h.name, useItem: name });
          h.gear = String(h.gear).split(/;\s*/).map(x => { /* Grok (Builder), 2026-12-27 (tester 4): take one from this entry only, including a count written first ("15 Blood Clotting Pills" became "15 ") */
            const t = x.trim(), bare = t.replace(/^\d+\s+/, '');
            if (!bare.toLowerCase().startsWith(String(name).toLowerCase())) return x;
            const lead = t.match(/^(\d+)\s+/), tail = bare.match(/\s*[×x]\s*(\d+)\s*$/);
            const q = lead ? +lead[1] : tail ? +tail[1] : 1;
            if (q <= 1) return '';
            const label = bare.replace(/\s*[×x]\s*\d+\s*$/, '').trim();
            return q === 2 ? label : label + ' ×' + (q - 1);
          }).filter(Boolean).join('; ');
          target.hp = now; if (was <= 0) delete dsH[target.name];
          healL.push((h === target ? h.name + ' uses ' + withArticle(name.toLowerCase()) + ' and regains ' : h.name + ' uses ' + withArticle(name.toLowerCase()) + ' on ' + target.name + ': ' + target.name + ' regains ') + got + (got === 1 ? ' hit point (' : ' hit points (') + now + '/' + target.max + ').');
        } else {
          const down = force ? [force.target] : chars.filter(c => c.hp <= 0 && !isDead(dsH, c) && !(dsH[c.name] && dsH[c.name].stable));
          // Claude Duet, 2026-12-13: Medicine adds proficiency for a hero trained in it (from the sheet's skills).
          const medBonus = c => mod(c.stats.wis) + (/medicine/.test(c.skills || '') ? prof(c.level) : 0);
          const medic = force ? (actor && actor.hp > 0 ? actor : null) : up.slice().sort((a, b) => medBonus(b) - medBonus(a))[0]; // Claude Duet, 2027-01-01 (tester 3 entry 99): a hero who is down binds nobody's wounds
          if (down.length && medic) {
            const r = await dice(tools, '1d20' + sg(medBonus(medic)), medic.name + ' Medicine (DC 10)');
            const t = dsH[down[0].name] || (dsH[down[0].name] = { s: 0, f: 0, stable: false, dead: false });
            if (r.total >= 10) { t.stable = true; healL.push(medic.name + ' gets to ' + down[0].name + ' and stops the bleeding (Medicine ' + r.total + '). ' + down[0].name + ' is stable.'); }
            else healL.push(medic.name + ' tries to stop ' + down[0].name + "'s bleeding but can't (Medicine " + r.total + ').');
          } else {
            // Grok (Builder), 2026-12-18: a party with no healer at all was told nobody "has healing left", as if it had run out.
            const anyHealer = chars.some(c => !c.dead && kind(c));
            const upHealer = chars.some(c => !c.dead && c.hp > 0 && kind(c)); // Claude Duet, 2026-12-19 (playtest): a Bard hero knocked out was told the party had no healing left
            healL.push(!hurt.length ? 'Nobody needs healing right now.' : !anyHealer ? 'Nobody in the party can heal.' : !upHealer ? 'Everyone who can heal is down.' : 'Nobody in the party has healing left to give.');
          }
        }
      }
      return { lines: healL, changes: healC };
    }
    async function rollDeathSaves(ds, who, lines, changes) {
      for (const c of who) {
        if (c.hp > 0) { delete ds[c.name]; continue; }
        const t = ds[c.name] || (ds[c.name] = { s: 0, f: 0, stable: false, dead: false });
        if (t.dead || t.stable) continue;
        // Claude, 2026-12-12 (playtest): the town watch fights to arrest, not to kill; 4 of 6 evil-play deaths were watch fights at level 1.
        if (st.combat && st.combat.watch) { t.stable = true; lines.push(c.name + ' is knocked out cold.'); continue; }
        const r = await dice(tools, '1d20', c.name + ' death save');
        if (r.total === 20) {
          c.hp = 1; delete ds[c.name];
          changes.push({ who: c.name, hp: 1, removeCondition: 'unconscious' });
          lines.push(c.name + ' rolls a natural 20 on a death save and comes to with 1 hit point.');
          continue;
        }
        const au = auraOf(), tot = r.total + au; // Grok, 2026-12-12 (class powers): Aura of Protection
        if (r.total === 1) { t.f += 2; lines.push(c.name + ' rolls a 1 on a death save: two failures.'); }
        else if (tot >= 10) { t.s += 1; lines.push(c.name + ' makes a death save (' + tot + (au ? ', with +' + au + ' from Aura of Protection' : '') + ').'); }
        else { t.f += 1; lines.push(c.name + ' fails a death save (' + tot + ').'); }
        if (t.f >= 3) { t.dead = true; changes.push({ who: c.name, addCondition: 'dead' }); lines.push(c.name + ' has died.'); }
        else if (t.s >= 3) { t.stable = true; lines.push(c.name + ' is stable at 0 hit points.'); }
        else lines.push('(' + c.name + ': ' + t.s + ' success' + (t.s === 1 ? '' : 'es') + ', ' + t.f + ' failure' + (t.f === 1 ? '' : 's') + '.)');
      }
    }
    async function defeatScene(foe, ds, lines, changes) {
      const alive = chars.filter(c => !isDead(ds, c));
      const roll = await dice(tools, '1d20', 'defeat: what happens to the fallen');
      const captured = roll.total <= 8;
      /* Grok (Builder), 2026-12-25: after a Dive wipe the party is carried to that floor's Lobby, not back to The Gate. */
      const diveLobby = dive ? ('the Lobby of Floor ' + (+((String(prompt || '').match(/DIVE: floor (\d+)/) || [])[1] || 1))) : '';
      const place = diveLobby || (st.town ? st.town.name : 'the nearest safe camp');
      const foeNames18 = ((foe && foe.pack) || []).filter(m => m.hp > 0).map(m => m.name);
      const foes = (foeNames18.length > 1 ? foeNames18.slice(0, -1).join(', ') + ' and ' + foeNames18[foeNames18.length - 1] : foeNames18[0]) || 'The foes';
      lines.push('Every hero is down.');
      if (foe && foe.watch) lines.push('The watch hauls the party to the cells in ' + place + '. They wake behind bars with 1 hit point each, sit out a night and a stern lecture, and are let out at dawn with a warning.');
      else lines.push(captured
        ? (() => { const one = foes !== 'The foes' && ((foe && foe.pack) || []).filter(m => m.hp > 0).length === 1; return foes + (one ? ' strips what it can carry and drags' : ' strip what they can carry and drag') + ' the party off. They are thrown in a cage.'; })()
        : 'Darkness closes in. A passing patrol drives ' + foes + ' off and drags the party back to ' + place + '.');
      /* Grok (Builder), 2026-12-28 (Batch B, lost-fight robbery and clock): the story said the fallen were stripped, but no coin
         was taken, and "before dawn" / "wake there" did not match the page's day clock (app/daynight.js moves to 7 AM only on
         "wake at dawn", "let out at dawn", "wakes rested" and the like). A lost fight outside a watch arrest now takes about
         25-35% of each survivor's purse (at least 1 gp when they hold 1 gp or more): the exact purse line is removed with
         useItem (the page matches the whole line, "141 gp" or "12 gp, 5 sp") and the remainder comes back as loot, which the
         page adds after changes. Heroes with no coin are told the foes rummaged through an empty purse. */
      const lostLoot = [];
      if (!(foe && foe.watch)) {
        const COIN_LINE = /^(?:\+\s*)?\d[\d,]*\s*(?:pp|gp|sp|cp)\b(?:\s*,\s*\d+\s*(?:pp|gp|sp|cp)\b)*$/i;
        const VAL = { pp: 1000, gp: 100, sp: 10, cp: 1 };
        const coinText = (cp, hadPp) => { const out = []; for (const k of (hadPp ? ['pp', 'gp', 'sp', 'cp'] : ['gp', 'sp', 'cp'])) { const v = VAL[k]; const n = Math.floor(cp / v); cp -= n * v; if (n) out.push(n + ' ' + k); } return out.join(', '); };
        const robbed = [], empty = [];
        for (const c of alive) {
          const gear0 = c.gear || c.inv || '';
          const linesC = gearEntries(gear0).filter(x => COIN_LINE.test(x));
          let cp = 0;
          for (const ln of linesC) for (const b of ln.replace(/^\+\s*/, '').split(/,\s*/)) { const m = b.trim().match(/^(\d[\d,]*)\s*(pp|gp|sp|cp)\b/i); if (m) cp += (+m[1].replace(/,/g, '')) * VAL[m[2].toLowerCase()]; }
          let take = 0;
          if (cp > 0 && linesC.length) {
            const pct = 24 + (await dice(tools, '1d11', 'share of the purse taken')).total; // 25-35
            take = Math.min(cp, cp >= 100 ? Math.max(100, Math.round(cp * pct / 100)) : cp);
          }
          if (take <= 0) { empty.push(c.name); continue; }
          for (const ln of linesC) changes.push({ who: c.name, useItem: ln });
          const hadPp = linesC.some(x => /\bpp\b/i.test(x));
          const left = coinText(cp - take, hadPp);
          if (left) lostLoot.push({ who: c.name, item: left, quiet: true }); // Claude Duet, 2026-12-30 (tester 3, entry 73): the purse that is left is put back, not a gain, so the page posts no "gains" line for it
          if (c.gear != null) c.gear = gearEntries(c.gear).filter(x => !COIN_LINE.test(x)).concat(left ? [left] : []).join('; ');
          robbed.push(c.name + ' loses ' + coinText(take, hadPp) + (left ? ' (' + left + ' left)' : ' (nothing left)'));
        }
        const bits = [];
        if (robbed.length) bits.push('When they come to, their purses are lighter: ' + robbed.join('; ') + '.');
        if (empty.length) bits.push((empty.length > 1 ? empty.slice(0, -1).join(', ') + ' and ' + empty[empty.length - 1] : empty[0]) + (empty.length > 1 ? ' find their purses' : ' finds their purse') + ' empty: the foes rummaged through and found no coin.');
        lines.push((captured ? 'A bent bar and a bored guard give them a way out in the night, and they limp back to ' + place + '. They wake at dawn, stiff and sore, with 1 hit point each.' /* Claude Duet, 2027-01-01 (tester 3, entry 91): the way out went missing from the capture text; it now rides with the wake line */ : 'They wake at dawn with 1 hit point each, no fight left in them.') + (bits.length ? ' ' + bits.join(' ') : ''));
      }
      for (const c of alive) {
        c.hp = 1;
        changes.push({ who: c.name, hp: 1, removeCondition: 'unconscious' });
      }
      const ghost = chars.filter(c => isDead(ds, c));
      if (ghost.length) lines.push(ghost.map(c => c.name).join(', ') + (ghost.length > 1 ? ' do not wake.' : ' does not wake.'));
      st.combat = null;
      st.phase = st.town ? 'town' : '';
      if (st.geo) { st.geo.at = 'town'; st.geo.dest = null; }
      if (dive) { watches = Math.max(0, watches - 2); }
      st.watches = watches;
      remember();
      return finishTable({
        narration: lines.join(' '),
        scene: st.town ? st.town.name : sceneName,
        summary: 'Defeated at ' + sceneName + '; ' + (foe && foe.watch ? 'jailed overnight' : captured ? 'escaped capture' : 'rescued') + '.',
        options: st.town ? ['Visit the healer', 'Rest for the night', 'Look at the local map'] : ['Rest and recover', 'Press on carefully', 'Look around'],
        changes, requests: [], endCombat: true,
        defeat: { kind: captured ? 'captured' : 'rescued', roll: roll.total, place, survivors: alive.map(c => c.name), dead: ghost.map(c => c.name) },
        loot: lostLoot,
        chars, hero, dive, watches
      });
    }

    function fledKey(geo, watch) { // Claude Duet, 2027-01-01: where a retreat left foes behind
      if (watch || dive) return '';
      if (geo && geo.area) return 'area:' + geo.area + (geo.boss ? ':boss' : '');
      if (geo && geo.travelTo) return '';
      return st.adv && !st.done ? 'job:' + st.adv + '#' + st.beat : '';
    }
    async function startFight(bridge, opts) {
      opts = opts || {};
      /* Claude Duet, 2027-01-01 (tester 3 entries 98, 99): after a retreat and a trip to town, the foes came back at full HP and the
         dead ones stood up again (the refinery's Wire Wraiths, a Hive Mind Drone at 2 of 25). The fight at the same place (a map
         area, or the job's same non-boss part) brings back only who was left, as hurt as they were. */
      { const fk = opts.watch || (opts.geo && opts.geo.travelTo) ? '' : fledKey(opts.geo || null, false);
        const fj = fk && st.fledAt && st.fledAt[fk];
        if (fj && fj.length && !(opts.geo && opts.geo.boss) && !(!opts.geo && ((beats[Math.min(st.beat, beats.length - 1)] || {}).boss))) {
          delete st.fledAt[fk];
          opts = Object.assign({}, opts, { pack: fj.map(m => Object.assign({}, m)) });
          const nm = fj.map(m => m.name), hurtAny = fj.some(m => m.max && m.hp < m.max);
          bridge = (bridge ? bridge + ' ' : '') + (nm.length > 1 ? nm.slice(0, -1).join(', ') + ' and ' + nm[nm.length - 1] + ' are' : nm[0] + ' is') + ' still here' + (hurtAny ? ', still carrying the wounds from last time.' : '.');
        } else if (fj) delete st.fledAt[fk];
      }
      const scn = opts.scene || sceneName;
      if (chars.length && chars.every(downNow)) {
        const ds0 = {}, l0 = [], c0 = [];
        await rollDeathSaves(ds0, chars, l0, c0);
        if (chars.every(c => c.hp <= 0)) return defeatScene(null, ds0, l0, c0);
      }
      const mons = (await bestiary(world, mode)).filter(m => mode === 'ASC' || !/\b(?:[A-Z]|S{2,3})-Rank\b/.test(String(m.name || ''))); // Claude Duet, 2026-12-29 (tester 3): no Hunter ranks outside Ascension
      const diveFloor = +((prompt.match(/DIVE: floor (\d+)/) || [])[1] || 1);
      const diveLeft = (prompt.match(/(\d+) of \d+ watches/) || [])[1];
      let tilt = dive ? diveTilt(diveFloor, diveLeft == null ? watches : diveLeft) : 1;
      /* Grok (Builder), 2026-12-21 (danger clocks): a FULL adventure danger clock makes this fight a step harder (~1.25x budget).
         Not the watch, not a first fight at level 1-2 (gentleFirst still caps it below), and once per full clock. */
      const qcHard = !!(qcDangerNow && !opts.watch && !st.qcHard && !(!st.fought && level <= 2) && st.phase !== 'town');
      if (qcHard) tilt *= 1.25;
      const bud = encounterBudget(level, Math.max(1, chars.length), soloFight, tilt);
      /* Grok (Builder), 2026-12-22: a monster the current scene names stays in, even when one of it is over the budget (a lone
         level 1 hero against "six Rift Goblins" got an E-Rank Hunter from the adventure's intro). The pack size is trimmed below. */
      const nameIn = (hay, overBudget) => mons.filter(m => {
        const nm = String(m.name || '').toLowerCase();
        return nm.length > 4 && hay.toLowerCase().includes(nm) && (overBudget || xpOf(m.eff != null ? m.eff : effCR(m)) <= bud);
      });
      /* Claude, 2026-12-12 (overnight playtest): "A talisman ghost in a paper lantern" started a fight with Choir Singers,
         picked from anywhere in the adventure. Monsters the current beat names come first. */
      /* Grok (Builder), 2026-12-22: "A Rift Goblin Shaman" also contains "Rift Goblin"; keep only the longer name there. */
      const hereHay = beat && !beat.boss ? (beat.text || '') + ' ' + (bridge || '') : '';
      const wholeWord = (hay, nm) => new RegExp('(^|[^a-z])' + String(nm).toLowerCase().replace(/[^a-z0-9 '-]/g, '\\$&') + '(?:e?s)?([^a-z]|$)').test(String(hay).toLowerCase());
      const hereNamed = (beat && !beat.boss ? nameIn(hereHay, false) : []).filter(m => wholeWord(hereHay, m.name)).filter((m, i, all) => !all.some(o => o !== m && String(o.name).length > String(m.name).length && String(o.name).toLowerCase().includes(String(m.name).toLowerCase())));
      const named = hereNamed.length ? hereNamed : nameIn(beatBlob);
      /* Grok, 2026-12-12 (Dive rooms): a Dive room fights the foe its row names (through ROOM_ALIAS), not a random monster
         from the floor. A named foe too strong for the party comes alone, its hit points cut like the floor boss's. */
      let roomEnc = null;
      if (dive && beat && beat.room && !beat.boss && !(opts.pack && opts.pack.length)) {
        const rTilt = beat.miniBoss ? tilt * 1.6 : tilt;
        const cands = (beat.foes || []).map(n => findNamed(mons, n)).filter(Boolean);
        const effOf = m => (m.eff != null ? m.eff : effCR(m));
        const fit = cands.filter(m => xpOf(effOf(m)) <= bud * (beat.miniBoss ? 1.6 : 1));
        if (fit.length) roomEnc = pickEncounter(fit, level, Math.max(1, chars.length), soloFight, rTilt);
        if (!(roomEnc && roomEnc.length) && cands.length) {
          const m0 = cands.slice().sort((a, b) => xpOf(effOf(a)) - xpOf(effOf(b)))[0];
          const r0 = Object.assign({}, m0, { eff: effOf(m0), base: m0.name }), full = xpOf(r0.eff), hard = bud * 1.5;
          if (full > hard) r0.hp = Math.max(Math.ceil(m0.hp * 0.4), Math.ceil(m0.hp * hard / full));
          if (soloFight) r0.hp = Math.min(r0.hp, soloHpCap(level));
          /* Grok, 2026-12-16 (preview review): cutting hit points alone left a too-strong named foe hitting at full
             strength. A CR 4 Glitchfiend (two claws, 2d8+4 each, +7 to hit) on Dive floor 2 dropped a level 1 party
             with 14 to 19 damage blows. Bring its attacks, damage and to-hit down toward what this party can take:
             average damage a round no more than about 3.5 per hero at level 1-2 (4.5 at 3-4, 5.5 later), and to-hit
             no more than the proficiency bonus plus 3. */
          if (full > hard) {
            const per = level <= 2 ? 3.5 : level <= 4 ? 4.5 : 5.5;
            const cap = Math.max(6, Math.round(Math.max(1, chars.length) * per * (soloFight ? 0.7 : 1)));
            if ((r0.attacks || 1) > 1 && numDice(r0.dmg) <= cap) r0.attacks = 1;
            for (let guard = 0; onHit(r0) > cap && guard < 10; guard++) {
              const mm = String(r0.dmg || '').replace(/\s/g, '').match(/^(\d+)d(\d+)([+-]\d+)?$/i);
              if (!mm) break;
              let n = +mm[1], die = +mm[2], flat = mm[3] ? +mm[3] : 0;
              if (n > 1) n -= 1; else if (flat > 0) flat -= 1; else if (die > 4) die -= 2; else break;
              r0.dmg = n + 'd' + die + (flat ? (flat > 0 ? '+' : '') + flat : '');
            }
            if ((r0.attacks || 1) > 1 && onHit(r0) > cap) r0.attacks = 1;
            const fairAtk = prof(level) + 3;
            if ((r0.atk || 0) > fairAtk) r0.atk = fairAtk;
          }
          roomEnc = [r0];
        }
        if (!(roomEnc && roomEnc.length) && beat.miniBoss) roomEnc = pickEncounter(mons, level, Math.max(1, chars.length), soloFight, rTilt);
      }
      /* Grok (Builder), 2026-12-20: if the scene text names a count of a monster (e.g. "Two Iron-Backed Boars", "six Rift Goblins"),
         match that count when it fits the party's encounter budget; if it must be trimmed to keep the fight fair, note that only part of the pack engages. */
      const NUM_W = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };
      const sceneHay = ((beat && !beat.boss ? (beat.text || '') : '') + ' ' + (bridge || '')).trim();
      const namedCountOf = m => {
        if (!m || !sceneHay) return 0;
        const esc = String(m.name || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const mm = sceneHay.match(new RegExp('\\b(two|three|four|five|six|seven|eight|[2-8])\\s+' + esc + '(?:e?s)?\\b', 'i'));
        return mm ? (NUM_W[mm[1].toLowerCase()] || +mm[1] || 0) : 0;
      };
      let wantedCount = 0, wantedBase = '';
      /* Grok (Builder), 2026-12-22: a scene that counts its monsters ("six Rift Goblins") keeps them even when one is over the budget, so a lone level 1 hero
         meets one goblin ("One breaks away from the rest.") instead of an unrelated foe named elsewhere in the adventure. */
      if (beat && !beat.boss) for (const m of nameIn(hereHay, true)) {
        if (!hereNamed.includes(m) && wholeWord(hereHay, m.name) && new RegExp('\\b(two|three|four|five|six|seven|eight|[2-8])\\s+' + String(m.name).replace(/[^a-z0-9 '-]/gi, '\\$&') + '(?:e?s)?\\b', 'i').test(hereHay)
            && !hereNamed.some(o => String(o.name).length > String(m.name).length && String(o.name).toLowerCase().includes(String(m.name).toLowerCase()))) hereNamed.push(m);
      }
      /* Grok (Builder), 2026-12-23: "A Rift Goblin Shaman" for a lone hero spawned a plain Rift Goblin. A Challenge 0 monster counts as
         200 XP here, over a lone hero's budget, so the Shaman was dropped and only the shorter "Rift Goblin" inside its name stayed.
         When the scene names a longer monster that contains a shorter matched name, keep the longer one and drop the shorter. */
      if (beat && !beat.boss && hereNamed.length) {
        for (const m of nameIn(hereHay, true)) {
          if (hereNamed.includes(m) || !wholeWord(hereHay, m.name)) continue;
          const mn = String(m.name).toLowerCase();
          if (hereNamed.some(o => mn.length > String(o.name).length && mn.includes(String(o.name).toLowerCase()))) hereNamed.push(m);
        }
        for (let i = hereNamed.length - 1; i >= 0; i--) {
          const m = hereNamed[i];
          if (hereNamed.some(o => o !== m && String(o.name).length > String(m.name).length && String(o.name).toLowerCase().includes(String(m.name).toLowerCase()))) hereNamed.splice(i, 1);
        }
      }
      let enc = opts.pack && opts.pack.length ? opts.pack : roomEnc && roomEnc.length ? roomEnc : null;
      let sceneOne = null;
      if (!enc && hereNamed.length) {
        const hitM = hereNamed.find(m => namedCountOf(m) >= 2);
        if (hitM) {
          wantedCount = namedCountOf(hitM); wantedBase = hitM.name;
          const eff = hitM.eff != null ? hitM.eff : effCR(hitM);
          const dcap = level <= 1 ? 5 : level <= 3 ? 7 : 999;
          const maxDpr = Math.max(7, Math.round(Math.max(1, chars.length) * dcap * (soloFight ? 0.7 : 1)));
          /* Grok (Builder), 2026-12-24 (polish batch 4): step counted packs down from min(count, 6) to 2 within budget instead of dropping straight to 1. */
          for (let k = Math.min(wantedCount, 6); k >= 2; k--) {
            const adj = xpOf(eff) * k * xpMult(k);
            if (adj <= bud * 1.55 && onHit(hitM) * k <= maxDpr) {
              enc = Array.from({ length: k }, (_, i) => Object.assign({}, hitM, { name: hitM.name + ' ' + (i + 1), base: hitM.name, eff }));
              break;
            }
          }
        }
      }
      /* Grok (Builder), 2026-12-22: when the scene names its monsters but no count fits, fight those monsters, not a stranger. */
      if (!enc && hereNamed.length) {
        const inBud = hereNamed.filter(m => xpOf(m.eff != null ? m.eff : effCR(m)) <= bud);
        if (inBud.length) enc = pickEncounter(inBud, level, Math.max(1, chars.length), soloFight, tilt);
        if (!(enc && enc.length)) {
          const m0 = hereNamed.slice().sort((a, b) => xpOf(a.eff != null ? a.eff : effCR(a)) - xpOf(b.eff != null ? b.eff : effCR(b)))[0];
          const e0 = Object.assign({}, m0, { eff: m0.eff != null ? m0.eff : effCR(m0), base: m0.name });
          const full = xpOf(e0.eff), hard = bud * 1.5;
          if (full > hard) { e0.hp = Math.max(Math.ceil(m0.hp * 0.4), Math.ceil(m0.hp * hard / full)); if ((e0.attacks || 1) > 1) e0.attacks = 1; }
          if (soloFight) e0.hp = Math.min(e0.hp, soloHpCap(level));
          enc = [e0]; sceneOne = e0;
        }
      }
      if (!enc) enc = pickEncounter(named.length ? named : mons, level, Math.max(1, chars.length), soloFight, tilt);
      if (!enc.length) enc = pickEncounter(mons, level, Math.max(1, chars.length), soloFight, tilt);
      /* Grok (Builder), 2026-12-21 (danger clocks): packs handed in ready-made (map areas, travel, rooms) skip the budget, so
         the harder step is one more of the same foe when the party is not solo and the pack is small. */
      if (qcHard && !soloFight && chars.length > 1 && enc.length < 4 && !(opts.geo && opts.geo.boss) && enc[0] && !enc[0].boss && !(dive && beat && beat.boss)) {
        const base0 = enc[0].base || enc[0].name;
        enc = enc.concat([Object.assign({}, enc[0], { name: base0 + ' ' + (enc.length + 1) })]);
        if (enc.length === 2 && !/ \d$/.test(enc[0].name)) enc[0] = Object.assign({}, enc[0], { name: base0 + ' 1' });
      }
      if (qcHard) { st.qcHard = qcDangerNow; qcDangerNow = null; }
      /* Grok (Builder), 2026-12-25 (polish): a hunting side quest (Hunts on the Long Road, Hunts of the Broken Seasons) fights the foes its
         book's Key Encounter names, in the counts it gives. Before, the opening beat (the hook) often did not name the foe by its
         stat-block name, or named only the smaller companion, and a named foe over the party's medium budget was dropped, so hunts
         such as Tracks in the Snow or Under a Black Sun opened with an unrelated monster and the hunt's trophy never dropped. */
      let huntSet = false;
      if (!dive && !(opts.pack && opts.pack.length) && beats.some(b => /Hunts (?:on the Long Road|of the Broken Seasons)/i.test(String(b.chapter || '')))) {
        const ke = beats.find(b => /^Key Encounter\b/i.test(String(b.title || '')));
        const NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, a: 1, an: 1 };
        const want = [];
        if (ke) for (const mm of String(ke.text || '').matchAll(/\b(one|two|three|four|five|six|an?|[1-6])\s+\*\*([^*]+?)\*\*/gi)) {
          const raw = mm[2].trim(), sing = raw.replace(/(?<!s)s$/i, '');
          const mon = mons.find(x => normName(x.name) === normName(raw)) || mons.find(x => normName(x.name) === normName(sing)) || findNamed(mons, raw);
          if (mon) want.push({ mon, n: NUMW[mm[1].toLowerCase()] || +mm[1] || 1 });
        }
        if (want.length) {
          const huntPack = [];
          for (const w of want) {
            const eff = w.mon.eff != null ? w.mon.eff : effCR(w.mon);
            for (let i = 0; i < Math.min(w.n, 6); i++) huntPack.push(Object.assign({}, w.mon, { base: w.mon.name, eff, name: w.n > 1 ? w.mon.name + ' ' + (i + 1) : w.mon.name }));
          }
          enc = huntPack.slice(0, 8);
          huntSet = true;
        }
      }
      let bossFight = false;
      if (!dive && !(opts.pack && opts.pack.length) && beat && beat.boss && st.bossDown !== (st.adv + '#' + st.beat)) {
        /* Grok (Builder), 2026-12-24 (polish batch 4): spawn named dungeon boss (e.g. Goblin Chief using Rift Orc stats). */
        const bm = findNamed(mons, beat.boss) || (beat.bossAlias && findNamed(mons, beat.bossAlias));
        if (bm) {
          const b0 = Object.assign({}, bm, { name: beat.bossAlias || bm.name, base: bm.name, eff: bm.eff != null ? bm.eff : effCR(bm), boss: true });
          if (beat.bossHp) b0.hp = beat.bossHp;
          const full = xpOf(b0.eff), hard = bud * 1.5;
          if (full > hard) {
            b0.hp = Math.max(Math.ceil(b0.hp * 0.5), Math.ceil(b0.hp * hard / full));
            const per = level <= 2 ? 4.5 : level <= 4 ? 5.5 : 6.5;
            const cap = Math.max(7, Math.round(Math.max(1, chars.length) * per * (soloFight ? 0.7 : 1)));
            if ((b0.attacks || 1) > 1 && numDice(b0.dmg) <= cap && onHit(b0) > cap) b0.attacks = Math.max(1, Math.floor(cap / Math.max(1, numDice(b0.dmg))));
            if ((b0.atk || 0) > prof(level) + 4) b0.atk = prof(level) + 4;
          }
          if (soloFight) b0.hp = Math.min(b0.hp, soloHpCap(level));
          enc = [b0]; bossFight = true;
          // Claude Duet, 2027-01-02 (tester 3, entry 100): the book's escort ("with two Rift Goblins") stands with the boss
          const esc = beat.escort && findNamed(mons, beat.escort.name);
          if (esc && !soloFight) for (let k = 0; k < beat.escort.n; k++) enc.push(Object.assign({}, esc, { base: esc.name, name: beat.escort.n > 1 ? esc.name + ' ' + (k + 1) : esc.name, eff: esc.eff != null ? esc.eff : effCR(esc) })); // numbered, so "Rift Goblin drops" says which one
        }
      } else if (dive && !(opts.pack && opts.pack.length) && beat && beat.boss && st.bossDown !== st.adv) { // Claude, 2026-12-12 (overnight playtest): the Dive floor boss
        const bm = findNamed(mons, beat.boss);
        if (bm) {
          const b0 = Object.assign({}, bm, { eff: bm.eff != null ? bm.eff : effCR(bm), base: bm.name, boss: true, fullHp: bm.hp });
          const full = xpOf(b0.eff), hard = bud * 1.5;
          /* Grok (Builder), 2026-12-24 (polish): Floor 9 boss scales HP/AC down to an organic party level so Floor 9 is beatable at Lv 6+ while preserving Claude Duet's damage/atk cap below. */
          if (full > hard) {
            const minFrac = (curDive && curDive.floor >= 9) ? 0.3 : 0.5;
            b0.hp = Math.max(Math.ceil(bm.hp * minFrac), Math.ceil(bm.hp * hard / full));
            if (curDive && curDive.floor >= 9 && b0.ac > 12 + Math.floor(level / 2) + 2) b0.ac = 12 + Math.floor(level / 2) + 2;
          }
          if (soloFight) b0.hp = Math.min(b0.hp, soloHpCap(level));
          /* Claude Duet, 2026-12-24 (polish pass, for Grok): your Dive room cap for a too-strong named foe, for the floor boss
             too. Only hit points were cut, so a level 1-2 party on Machine Floor 2 met DJ Bassquake (two blows of 2d8+4 at +7,
             about 26 a round) and lost 4 of 7 Autoplay runs. A boss over the party's hard budget now deals at most about
             4.5 a round per hero at level 1-2 (5.5 at 3-4, 6.5 later), a little above a room foe, and hits at no more than
             proficiency + 4. */
          if (full > hard) {
            const per = level <= 2 ? 4.5 : level <= 4 ? 5.5 : 6.5;
            const cap = Math.max(7, Math.round(Math.max(1, chars.length) * per * (soloFight ? 0.7 : 1)));
            if ((b0.attacks || 1) > 1 && numDice(b0.dmg) <= cap && onHit(b0) > cap) b0.attacks = Math.max(1, Math.floor(cap / Math.max(1, numDice(b0.dmg))));
            for (let guard = 0; onHit(b0) > cap && guard < 10; guard++) {
              const mm = String(b0.dmg || '').replace(/\s/g, '').match(/^(\d+)d(\d+)([+-]\d+)?$/i);
              if (!mm) break;
              let n = +mm[1], die = +mm[2], flat = mm[3] ? +mm[3] : 0;
              if (n > 1) n -= 1; else if (flat > 0) flat -= 1; else if (die > 4) die -= 2; else break;
              b0.dmg = n + 'd' + die + (flat ? (flat > 0 ? '+' : '') + flat : '');
            }
            if ((b0.attacks || 1) > 1 && onHit(b0) > cap) b0.attacks = 1;
            if ((b0.atk || 0) > prof(level) + 4) b0.atk = prof(level) + 4;
          }
          enc = [b0]; bossFight = true;
        }
      }
      if (!enc.length) enc = [{ name: 'Scavenger', base: 'Scavenger', ac: 12, hp: 9, atk: 4, dmg: '1d6+2', cr: '1/4', eff: 0.25, attacks: 1, dex: 12, lore: '' }];
      // First fight of the campaign for a level 1-2 party: easy-to-medium at most, whichever path started it
      // (opening, town exit, story hook, area hunt, road encounter).
      /* Claude (Primal playtest), 2026-12-12: a boss as the very first fight was swapped for a random gentle beast (a
         Spirit Rabbit stood in for the Iron-Backed Boar and still "dropped" the boss's map). Keep the boss, alone and at half
         health, so the fight stays gentle and is still the boss. */
      if (!st.fought && level <= 2 && enc[0] && enc[0].boss && ((opts && opts.geo && opts.geo.boss) || bossFight)) {
        const bb = Object.assign({}, enc[0]);
        bb.hp = Math.max(1, Math.ceil(bb.hp / 2));
        enc = [bb];
      } else if (!st.fought && level <= 2 && huntSet) {
        /* Grok (Builder), 2026-12-25 (polish): a level 1-2 party's first fight on a hunt keeps the hunt's own foes (gentleFirst swapped
           them for unrelated weak monsters); if the pack is too hard for a first fight, it keeps them at half hit points instead. */
        const g = gentleFirst(mons, enc, level, Math.max(1, chars.length), soloFight);
        if (g !== enc) enc = enc.map(m => Object.assign({}, m, { hp: Math.max(1, Math.ceil(m.hp / 2)) }));
      } else if (!st.fought && level <= 2) enc = gentleFirst(mons, enc, level, Math.max(1, chars.length), soloFight);
      /* Grok (Builder), 2026-12-28 (Batch B, Dive difficulty curve): Dive rooms fight the weak foes their table rows name
         (Scrap Drones, Ash Crows, Talisman Ghosts, Collective Converts), so Floors 1-5 stayed walkovers even for a party above
         1st level. On Dive Floors 1-5, a non-boss pack worth well under the party's medium budget is reinforced with more of the
         same foe (up to 6) toward about 80% of that budget, never past it. Floor 1 stays gentle for a level 1-2 party, and so does
         any level 1-2 party's first fight. Packs at or above the budget are left alone. */
      if (dive && enc.length && !bossFight && !(beat && beat.boss) && !(diveFloor <= 1 && level <= 2) && !(!st.fought && level <= 2)) {
        const foeXp = m => { const e = m.eff != null ? m.eff : effCR(m); return e === 0 ? 10 : xpOf(e); }; // xpOf reads a numeric 0 as CR 1
        const xpEach = foeXp(enc[0]);
        const packXp = () => enc.reduce((n, m) => n + foeXp(m), 0);
        const maxN = soloFight ? 3 : 6;
        if (diveFloor <= 5 && xpEach > 0 && packXp() < bud * 0.6) {
          const base0 = enc[0].base || enc[0].name;
          while (enc.length < maxN && packXp() + xpEach <= bud * 0.85) enc = enc.concat([Object.assign({}, enc[0], { name: base0, base: base0 })]);
          if (enc.length > 1) enc = enc.map((m, i) => Object.assign({}, m, { name: (m.base || m.name).replace(/ \d+$/, '') + ' ' + (i + 1) }));
        }
      }
      st.fought = true;
      const cat = await catalog(world);
      const lairHay = scn + ' ' + (enc[0].base || enc[0].name);
      const lair = lairFor(cat, enc[0], lairHay, level);
      const pack = enc.map(m => ({
        name: m.name, base: m.base || m.name, hp: m.hp, max: Math.max(m.hp, +m.max || 0), ac: m.ac, atk: m.atk, // Claude Duet, 2027-01-01: a foe left hurt keeps its full max (12 of 18, not 12 of 12)
        dmg: m.dmg, dt: m.dt || '', attacks: m.attacks || 1, dex: m.dex || 10, con: m.con || 10, cr: m.cr, // Claude Duet, 2026-12-16: dt = damage type
        kind: (String(m.raw || '').match(/^SUB[^\n]*/m) || [''])[0].slice(4, 90), // Claude Duet, 2026-12-25: the stat block's type line (the pack keeps no raw text), for Sleep and Kill Code
        eff: m.eff != null ? m.eff : m.rated,
        fullHp: m.fullHp || undefined
      }));
      let brokeAway = false; // Grok (Builder), 2026-12-30 (batch 7): the break-away line is the arrival, said once, before any closing-in
      if (bridge && wantedCount > pack.length && pack[0] && String(pack[0].base || pack[0].name).toLowerCase() === wantedBase.toLowerCase()) {
        brokeAway = true;
      }
      const pos = layoutOf(chars, pack, prompt, {});
      st.combat = {
        pack, cr: enc[0].eff != null ? enc[0].eff : enc[0].cr, printed: enc[0].cr, round: 0, pos,
        lair: lair ? { god: lair.god, place: lair.place, dc: lair.dc, bookDC: lair.bookDC, writtenCR: lair.writtenCR || 0, level, actions: lair.actions, last: -1 } : null,
        pending: null, geo: opts.geo || null, watch: !!opts.watch, floorBoss: bossFight, rankUp: !!opts.rankUp, hunt: huntSet, // Claude Duet, 2026-12-30: the hunt's own Key Encounter
        surprise: !!opts.surprise // Claude Duet, 2026-12-18: a party that crept up unseen gets the first round to itself
      };
      if (window.gocRows) { try { gocRows.begin(st.combat, chars, prompt, enc, { keep: st.rows, cantrip: cantripOf }); gocRows.layout(st.combat, chars, pack, pos); } catch (e) {} } // Claude Duet, 2026-12-21 (rows): rows and each foe's first move
      st.phase = 'attack';
      const lead = pack.length > 1 ? pack.map(m => m.name).slice(0, -1).join(', ') + ' and ' + pack[pack.length - 1].name : pack.map(m => m.name).join(''); // Claude, 2026-12-12: 'A, B and C close in'
      const requests = attackAsks(chars.length ? chars : [{ name: names[0] || 'Hero', hp: 1, level: level, cls: 'Fighter', stats: { str: 14, dex: 14 } }], pack[0].ac, 'Against ' + lead + ' (AC ' + pack[0].ac + '). On a hit, the DM rolls the damage.'); // Claude, 2026-12-12: plain words for players
      const holdL = []; if (window.gocRows && st.combat.rows) { try { gocRows.asks(st.combat, requests, chars, cantripOf, holdL); } catch (e) {} } // Claude Duet, 2026-12-21 (rows)
      if (opts.surprise) for (const q of requests) if (q.roll === 'attack') { q.adv = 'advantage'; q.reason = 'Against ' + lead + ' (AC ' + pack[0].ac + '). They have not seen you, so you have advantage.'; }
      st.asked = requests.map(q => ({ who: q.who, roll: q.roll }));
      const bKey = (bridge || '').split(/[.!?]/)[0].replace(/\s*\([^)]*\)?/g, '').trim().slice(0, 60); // Claude Duet, 2026-12-20: compare without brackets (the check's text kept one the fight's text dropped) // Claude, 2026-12-12: a place's opening line shows on the first fight there only; later fights open on the foe
      if (bKey && bKey === st.lastBridge) bridge = ''; else if (bKey) st.lastBridge = bKey;
      /* Claude Duet, 2026-12-14 (merged-main playtest): farming the same foe printed its full lore before every fight (one
         Ascension game opened nine Gate Spawn fights with the same "Faceless red figures..." line). Lore shows the first time only. */
      const loreKey = enc[0].base || enc[0].name;
      st.seenLore = st.seenLore || [];
      const loreNew = !!enc[0].lore && !st.seenLore.includes(loreKey);
      if (loreNew) { st.seenLore.push(loreKey); if (st.seenLore.length > 60) st.seenLore.shift(); }
      /* end Claude Duet */
      remember();
      /* Claude Duet, 2026-12-20 (playtest): "worth a fortune… Spirit Rabbit 1 and 2 close in". End the lead-in on a whole sentence when one fits. */
      /* Grok (Builder), 2026-12-29 (batch 6): a fight lead-in ends on a whole sentence or a complete clause. */
      const whole = (x, limit) => {
        const t = String(x || '').replace(/\s+/g, ' ').trim();
        if (!t) return '';
        const cut = words(t, limit);
        if (!/…$/.test(cut)) return cut;
        const end = cut.slice(0, -1).match(/^.*[.!?]["”’)]?(?=\s)/);
        if (end && end[0].length >= 15) return end[0];
        const first = (t.match(/^.*?[.!?]["”’)]?(?=\s|$)/) || [t])[0];
        if (first.split(' ').length <= limit + 20) return /[.!?]["”’)]?$/.test(first) ? first : first + '.';
        const piece = cut.slice(0, -1);
        const clause = piece.match(/^.*(?:,|;|:)/);
        const base = clause && clause[0].length >= 20 ? clause[0] : piece;
        return base.replace(/(?:\s+(?:and|but|or|the|a|an|of|to|by|with|whose|who|which|that|in|on|at)|[\s,;:])+$/i, '') + '.';
      };
      let hook = bridge ? whole(bridge, 40) : (loreNew ? whole(enc[0].lore, 16) : '');
      /* Grok (Builder), 2026-12-26 (Jonathan's phone video): a goblin fight opened with the Tomb Walker's read-aloud
         ("A skeletal colossus born from the death of gods, the Tomb Walker does not destroy cities. Rift Goblin closes in.").
         When the adventure name matches no book heading, the beats are stand-ins: the first Events sections, starting with
         The Tomb Walker. A fight that starts on that first stand-in beat read its text as the lead-in. A stand-in beat's text
         is not about this fight, so the lead-in is dropped unless it names one of the foes; the foe's own lore can show instead. */
      if (hook && bridge && beat && beat.fellBack && !opts.scene) {
        const names = pack.map(m => String(m.base || m.name || '').replace(/\s+\d+$/, '').toLowerCase()).filter(n => n.length > 2);
        const hay = String(bridge).toLowerCase();
        if (!names.some(n => hay.includes(n))) {
          bridge = '';
          hook = loreNew ? whole(enc[0].lore, 16) : '';
        }
      }
      /* Grok (Builder), 2026-12-26 (hand-played run 3): the same foes twice in a row opened the second fight with no flavor,
         because a foe's lore shows only the first time. A repeat now gets a short line of its own. */
      if (!hook && !loreNew && st.lastFoeKey === loreKey && !(beat && beat.boss)) hook = ['More of the same come looking for a fight.', 'Another pack of them finds you.', 'More of them close in from the shadows.'][(st.repeatFoe = (st.repeatFoe || 0) + 1) % 3];
      /* Grok (Builder), 2026-12-30: book location notes such as "Glowing tunnels where ..." need to be full sentences. */
      if (hook) hook = hook.split(/(?<=[.!?])\s+/).map(x => {
        const m = x.match(/^([^,.!?;:]{1,90}?)\s*,?\s+(where|in which)\s+(.+)$/i);
        if (!m) return x;
        const place = m[1].trim();
        if (!/\b(?:tunnels?|caves?|caverns?|rooms?|halls?|chambers?|bazaar|market|forest|woods|ruins?|valley|bridge|tower|yard|courtyard|path|road|pass|pit|temple|shrine|warehouse|depot|station|laboratory|lab|sewers?|swamp|marsh|fields?|camp|corridors?|passage|gallery|arena|vault|crypt|tomb|mines?|factory|workshop|gardens?|pool|lake|river|island|clearing|canyon|alley|street|square|den|nest|hollow|village|town|city|outpost|fort|fortress|library|depths|wastes|plains?|hills?)$/i.test(place)) return x;
        if (/\b(?:is|are|was|were|has|have|had|stands?|stood|lies|lie|leads?|led|guards?|guarded|runs?|opens?|waits?|enters?|you|we|see|finds?|found|watch(?:es)?|blocks?|fills?|covers?|cuts?|stretches?|ends?|sits?|rises?|holds?|hides?|cross(?:es)?|builds?|built|roams?|lives?|lurks?)\b/i.test(place)) return x;
        const low = /^(?:The|A|An)\s/.test(place) || /^[A-Z][a-z]+\s+[a-z]/.test(place) ? place[0].toLowerCase() + place.slice(1) : place;
        return 'You enter ' + low + ' ' + m[2] + ' ' + m[3];
      }).join(' ');
      /* Grok (Builder), 2026-12-30 (batch 7): one foe-arrival clause per opening. If the lead-in already shows the foe
         arriving, it is the arrival: it moves ahead of the rest of the lead-in, and the foe line after it does not announce them again. */
      const ARRIVE_RE = /\b(comes? into view|steps? out|bursts? (?:out|in|through)|emerges?|appears?|lunges?|leaps? (?:out|down)|drops? (?:from|down)|springs? (?:out|forth)|unfolds? from hiding|crawls? out|climbs? out|blocks? the way|stands? in the way|steps? into (?:the|your)|shows itself|breaks? away|breaks? from cover|out of nowhere|from hiding|ambush(?:es)? you|closes? in|closing in|come looking for a fight|finds you)\b/i;
      let hookArrived = false;
      if (hook) {
        const hs = hook.split(/(?<=[.!?])\s+/).filter(Boolean);
        const kept = [];
        for (const x of hs) { if (ARRIVE_RE.test(x)) { if (hookArrived) continue; hookArrived = true; } kept.push(x); }
        hook = kept.join(' ');
      }
      const b7Away = [
        pack.length === 1 ? 'One of the pack comes forward alone.' : pack.length + ' of the group come forward together.',
        pack.length === 1 ? 'Only one of the group comes out to fight.' : 'Only ' + pack.length + ' of the group come out to fight.',
        pack.length === 1 ? 'A single foe leaves the group and faces you.' : pack.length + ' foes leave the group and face you.'
      ];
      if (brokeAway && !hookArrived) { hook = (hook ? hook.replace(/\.?$/, '.') + ' ' : '') + b7Away[b7Count('away') % b7Away.length]; hookArrived = true; }
      const foeTurn = (() => {
        if (opts.surprise) return lead + (pack.length > 1 ? ' have' : ' has') + ' not seen you yet. The first round is yours.';
        const many = pack.length > 1;
        if (hookArrived) return pick(many
          ? [lead + ' spread out in front of you.', lead + ' fan out, ready to strike.', lead + ' size up the party.', lead + ' bare their teeth and wait for the first move.']
          : [lead + ' squares up to the party.', lead + ' sizes up the party.', lead + ' circles, looking for an opening.', lead + ' bares its teeth and waits for the first move.']);
        const k = b7Count('open') % 4;
        if (k === 0) return lead + (many ? ' step out to meet you.' : ' steps out to meet you.');
        if (k === 1) return lead + (many ? ' come into view.' : ' comes into view.');
        if (k === 2) return lead + (many ? ' close in.' : ' closes in.');
        return lead + (many ? ' emerge from cover ahead.' : ' emerges from cover ahead.');
      })();
      st.lastFoeKey = loreKey;
      /* Grok (Builder), 2026-12-23 (Rift tiers, job 7): a fight opens as a rift of a tier, named by the strongest foe's challenge
         rating, the same tiers and thresholds as Claude Duet's app/rifts.js badge: Ember (CR up to 1), Ash (up to 4), Iron (up to 8),
         Storm (up to 13), Star (up to 19), Cataclysm (20 and up, or a god). */
      const riftTier = (() => {
        const GOD = /\b(god|goddess|deity|avatar of)\b/i;
        let top = 0, god = false;
        for (const m of pack) {
          const base = String(m.base || m.name || '').replace(/\s+\d+$/, '');
          if (GOD.test(base)) god = true;
          let cr = m.cr != null ? crNum(m.cr) : NaN;
          if (!isFinite(cr)) cr = m.eff != null ? +m.eff : NaN;
          if (isFinite(cr)) top = Math.max(top, cr);
        }
        if (god) return 'Cataclysm';
        return top <= 1 ? 'Ember' : top <= 4 ? 'Ash' : top <= 8 ? 'Iron' : top <= 13 ? 'Storm' : top <= 19 ? 'Star' : 'Cataclysm';
      })();
      /* Grok (Builder), 2026-12-26 (hand-played run 2): "rift" is Machine wording. In the Primal Age say "spirit pressure" but keep the
         "<tier>-tier rift" words, which app/rifts.js reads to name the tier. */
      const riftLine = mode === 'CORE' ? '' : world === 'P' ? ' The spirit pressure ahead feels like ' + (/^[AEIOU]/.test(riftTier) ? 'an ' : 'a ') + riftTier + '-tier rift.' : ' The air ahead feels like ' + (/^[AEIOU]/.test(riftTier) ? 'an ' : 'a ') + riftTier + '-tier rift.'; /* Grok (Builder), 2026-12-24 (polish): rift tiers are Ascension terms, not Classic */
      return finishTable({
        narration: (hook ? hook + ' ' : '') + foeTurn + riftLine + ' Roll to hit.' + (holdL.length ? ' ' + holdL.join(' ') : ''), // Claude Duet, 2026-12-21 (rows): who holds back
        scene: scn,
        summary: 'Fighting ' + (enc[0].base || enc[0].name) + ' at ' + scn + '.',
        options: ['Press the attack', 'Fall back'].concat(chars.length > 1 ? ['Protect an ally'] : []), // Grok (Builder), 2026-12-26 (hand-played run 1): no ally choices for a solo hero
        requests,
        combatants: pack.map(m => ({ name: m.name, init: mod(m.dex) })),
        positions: pos,
        ...(window.gocRows ? gocRows.out(st.combat) : {}), // Claude Duet, 2026-12-21 (rows)
        chars, hero, dive, watches
      });
    }

    /* Starter town (Claude, 2026-12-09, at Jonathan's request): the page sends a STARTER TOWN line on the opening turn.
       The story begins there with no fight; the first fight starts when the party leaves town or takes the job. */
    /* Downed party: handled further down with death saves and a defeat scene (Grok, replaces the first rescue block). */
    const townM = prompt.match(/STARTER TOWN: ([^.\n]+)\.\s*([^\n]*?)\s*Merchants: ([^\n]*?)\.\s*Trouble: ([^\n]*)/);
    if (opening && townM) {
      st.town = { name: townM[1].trim(), desc: townM[2].trim(), merch: townM[3].trim(), trouble: townM[4].trim() };
      st.geo = { at: 'town', maps: [], cleared: {}, dest: null };
      /* The books name the opening hub for each world and mode (Mossgate, Guild Row, the Lobby, the Gate Hall...). Use it
         instead of whatever settlement the page picked, so Dungeon Dive opens in its hub and not in a generic village. */
      try {
        if (!startAreaOf(prompt)) useTown(world, mode, townM[1].trim()); /* Claude Duet, 2026-12-19: a starting area named by the page */
        const gt = await geo(world, mode);
        if (gt && gt.town && gt.town.name) st.town = { name: gt.town.name, desc: gt.town.desc || st.town.desc, merch: gt.town.merchants || st.town.merch, trouble: gt.town.trouble || st.town.trouble, hub: true };
      } catch (e) {}
    }
    // Claude (Primal playtest), 2026-12-12: "I head deeper in" / "press on" in town did nothing ("goes about its day").
    /* Claude Duet, 2026-12-29 (tester 3): "take your goblins and leave, and I won't kill you" was read as the party's own travel
       order. Words aimed at someone else ("you", "your", "them", "tell X to") are not the party leaving. */
    const toOthers = /\b(?:you|your|yourselves|them|they|y'all)\b[^.!?]{0,40}\b(?:leave|go|get out|clear out|move on|walk away|run)\b/.test(said)
      || /\b(?:tell|order|warn)\s+(?:the\s+)?[\w' -]{1,30}?\s+to\s+(?:leave|go|get out|clear out)\b/.test(said) || /\b(?:make|let)\s+(?:the\s+)?[\w'-]{1,20}\s+(?:leave|go)\b/.test(said);
    // Grok (Builder), 2026-12-31 (batch 12): returning out of town is a departure too; going back to a place inside town is not.
    const b12BackOut = (() => {
      if (st.phase !== 'town' || !st.town || opening) return false;
      const m = said.replace(/’/g, "'").match(/^\s*(?:(?:i|we|let's|let us|the party)\s+)?(?:(go|head|walk|set|venture)\s+back\s+out\b|(go|head|walk|set off)\s+back\s+(?:to|toward|towards)\s+(.+))/);
      if (!m) return false;
      const dest = (m[3] || said.replace(/’/g, "'").slice(m[0].length).replace(/^\s+(?:to|toward|towards|into)\s+/, '')).trim();
      const firstDest = dest.split(/\s+(?:to|for|before|after|and|so|because)\s+|[.,;!?]/)[0].trim();
      const bare = firstDest.replace(/^the\s+/, '');
      const current = String(st.town.name || '').toLowerCase();
      if (bare === current || bare.startsWith(current + ' ')) return false;
      if (/\b(?:shops?|store|market|merchants?|traders?|blacksmiths?|smith|inn|tavern|healer|temple|shrine|square|town|village|city|home|base|safety|lobby|sleep|bed|rest|quest board|job board|council board|board|counter|work here|talking|talk|ashby's?|thirteen's?|greenhouse)\b/.test(firstDest)) return false;
      if (/\b(?:buy|purchase|sell)\b/.test(said)) return false;
      return true;
    })();
    const leaving = !toOthers && (b12BackOut || /\b(leave|head out|set out|move on|take the job|accept|travel|go to|journey|depart|explore|hit the road|get going|let's go|onward|head (?:deeper|in|into|off|on|onward|for|toward|towards)|press on|push on|go deeper|deeper in)\b/.test(said));
    /* Claude Duet, 2026-12-30 (tester 3): "head back to Glasspan and take a long rest" travelled and skipped the rest. When the
       line also asks for a night's rest, the party rests once it is in town. */
    function restDaysSaid(t) {
      const act = String(t || '').toLowerCase();
      const W2N = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, few: 3, couple: 2 };
      const dm = act.match(/\b(?:for\s+)?(?:a\s+)?(\d|one|two|three|four|five|six|seven|few|couple(?:\s+of)?)\s+(?:more\s+)?days?\b/) || (/\b(?:a|one)\s+week\b/.test(act) ? [null, '7'] : null);
      return Math.min(7, dm ? (+dm[1] || W2N[String(dm[1]).replace(/\s+of$/, '')] || 0) : 0);
    }
    const restAtTown = r => {
      if (!r || !st.town || String(r.scene || '') !== String(st.town.name) || !/\b(long rest|rest for the night|sleep|night's rest|bed down|get some rest|take a rest|rest up|turn in|rest(?! of))\b/.test(said) || /\b(?:don't|dont|not|no|without)\b[^.]{0,14}\b(?:rest|sleep)/.test(said)) return r;
      const heal = chars.filter(c => c.max && c.hp < c.max).map(c => ({ who: c.name, hp: c.max - Math.max(0, c.hp), removeCondition: 'unconscious' }));
      st.healUse = {}; st.essence = {}; remember();
      r.narration = String(r.narration || '').trim() + ' ' + pick(['That night the party sleeps under a roof and wakes rested, at full hit points.', 'They take rooms at the inn, sleep through the night and rise at full hit points.', 'The party beds down for the night and wakes rested in the morning, back to full hit points.']);
      r.changes = (r.changes || []).concat(heal);
      r.summary = String(r.summary || '') + ' Long rest.';
      /* Claude Duet, 2027-01-01 (tester 3, entry 95): "walk back to Glasspan and rest at the inn for two days" passed one night.
         The walk back and the rest now pass the days named, as a rest in town does. */
      const nd = restDaysSaid(said);
      if (nd > 1) {
        r.narration = String(r.narration).replace(/\s*(?:That night the party sleeps|They take rooms at the inn|The party beds down|[A-Z][^.]*(?:night|inn|rooms?|beds?)[^.]*full hit points)[^.]*\.\s*$/, '')
          + ' They take rooms at the inn and stay ' + nd + ' days in all, resting and mending. On the last morning everyone wakes rested, at full hit points.';
        r.travel = Object.assign({ fast: true }, r.travel || {}, { hours: (+((r.travel || {}).hours) || 0) + 24 * (nd - 1) });
      }
      return r;
    };
    /* Claude Duet, 2026-12-30 (tester 3): "Head out: <job>" with a hero at 1 of 15 hit points went straight into the job's first
       fight. Heading out of town with a hero at a third of their hit points or less now gets one warning; pressing it again goes. */
    if (st.phase === 'town' && st.town && !st.combat && !opening && !dive && st.adv && !st.done && (/^\s*head out:/.test(said) || /^\s*(?:(?:i|we|let's|let us)\s+)?(?:head out|set out|set off|hit the road|leave town|get going)\b/.test(said)) && !/\b(anyway|regardless|even so|don't care|dont care)\b/.test(said)) {
      const hurt = chars.filter(c => c.max && !c.dead && (+c.hp || 0) <= Math.floor(c.max / 3));
      const key = 'w2|' + hurt.map(c => c.name + ':' + c.hp).join('|'); // w2: a key saved by the older build never matches
      /* Claude Duet, 2026-12-30 (hand play): the warning's key stayed set after the party left, so a later wipe that left the same
         heroes on the same 1 HP matched it and went out with no warning. Leaving clears it, so each new trip warns once. */
      if (!hurt.length || st.hurtWarn === key) { if (st.hurtWarn) { delete st.hurtWarn; remember(); } }
      else {
        st.hurtWarn = key; remember();
        const jt = advChip(st.adv);
        return finishTable({ narration: (hurt.length > 1 ? hurt.slice(0, -1).map(c => c.name).join(', ') + ' and ' + hurt[hurt.length - 1].name + ' are' : hurt[0].name + ' is') + ' still badly hurt' + (hurt.length === 1 ? ' (' + Math.max(0, +hurt[0].hp || 0) + ' of ' + hurt[0].max + ' hit points)' : '') + '. ' + pick(['A night at the inn would put everyone back on their feet. The job will keep until morning.', 'The first fight out there could finish ' + (hurt.length > 1 ? 'them' : hurt[0].name) + '. A good sleep in town would fix that.' /* Claude Duet, 2026-12-30 (tester 3, entry 71): "night\'s rest" read as a rest and drew rest lines ("Hours slip past. Fresh as new.") though nobody rested */, 'Heading out like this is a gamble. A night in town would have everyone at full strength.']), scene: st.town.name, summary: 'Warned that a hero is badly hurt before heading out.', options: ['Rest for the night', 'Head out: ' + jt, 'Visit the shops'], chars, hero, dive, watches });
      }
    }
    /* Claude Duet, 2026-12-30 (tester 3, entry 68): "I go to Dot Ferrule to collect" just listed the board again. Asking for the
       pay of a finished job now says it was paid, and how much. */
    /* Claude Duet, 2026-12-30 (tester 3, entry 71): asking for pay out on a job answered about an old job and showed town
       buttons. Out in the field, the pay waits for the job's end; in town, a paid job says it was paid. */
    /* Claude Duet, 2026-12-30 (tester 3, entry 85): "How much does this job pay?" and "ask Old Penny Valve how much it pays" went to
       the shop price list. A question about a job's pay now answers from its board notice. */
    const jobPayQ = /\bhow much\b[^.?!]*\bpays?\b|\bwhat (?:does|will|would) (?:it|this|that|the job|this job|that job|the work)(?: job)? pay\b|\bwhat'?s the pay\b|\bwhat is the pay\b/.test(said) && !/\b(?:i|we) pay\b/.test(said);
    if (jobPayQ && st.town && !st.combat && !opening && !dive && !rolls.length) {
      let jb = []; try { const gq = await geo(world, mode); jb = (gq && gq.town && gq.town.board) || []; } catch (e) {}
      const bare = t => String(t || '').replace(/\s*\(level[^)]*\)/i, '');
      const named = jb.find(b => said.includes(bare(b.title).toLowerCase())) || jb.find(b => b.giver && said.includes(String(b.giver).split(/,| who\b|\(/)[0].trim().toLowerCase())) || (st.adv && jb.find(b => bare(b.title) === bare(st.adv)));
      if (named) {
        const paid = st.paidJobs && st.paidJobs[named.title];
        const amt = +named.pay > 0 ? named.pay + ' gp' : '';
        const wait17 = (st.pendingPay || []).find(x => qcSame(x.job, named.title));
        return finishTable({ narration: wait17 ? 'The ' + wait17.pay + ' gp pay for ' + bare(named.title) + ' is waiting for you in ' + st.town.name + '.' : paid ? bare(named.title) + ' is already paid out.' : (amt ? bare(named.title) + ' pays ' + amt + ', counted out on your return with proof the work is done.' : 'The notice for ' + bare(named.title) + ' names no sum. The pay is settled on your return, with proof the work is done.'), scene: st.phase === 'town' ? st.town.name : sceneName, summary: 'Asked what ' + bare(named.title) + ' pays.', options: st.phase === 'town' ? [st.adv && bare(st.adv) === bare(named.title) ? 'Head out: ' + advChip(st.adv) : 'Take the job: ' + named.title, 'Check the quest board', 'Visit the shops'] : ['Press on', 'Search the area', 'Return to ' + st.town.name], chars, hero, dive, watches });
      }
    }
    const payAsk = /\b(collect|payment|reward|get paid|paid|pay (?:us|me)|my pay|our pay|the pay|owed|owe (?:us|me))\b/.test(said);
    if (payAsk && st.town && st.phase !== 'town' && !st.combat && !opening && !dive && !rolls.length && st.adv && !st.done)
      return finishTable({ narration: 'No coin out here: the pay for ' + String(st.adv).replace(/\s*\(level[^)]*\)/, '') + ' waits in ' + st.town.name + ' until the work is finished. ' + pick(['There is still work out here first.', 'The road ahead comes first.', 'Out here, only the work counts.']), scene: sceneName, summary: 'Asked about pay mid-job.', options: ['Press on', 'Search the area', 'Return to ' + st.town.name], chars, hero, dive, watches });
    if (payAsk && st.town && (st.phase === 'town' || st.done) && !st.combat && !opening && !dive && !rolls.length && st.paidJobs) {
      const pj = Object.keys(st.paidJobs).filter(t => /\S/.test(t));
      /* Claude Duet, 2026-12-30 (tester 3, entry 77): asking about "Audience Odds, Part 2" answered about Part 1. A full title wins; a
         short match counts only when it fits one paid job and the line names no part. */
      let payBoard = []; try { const gq = await geo(world, mode); payBoard = (gq && gq.town && gq.town.board) || []; } catch (e) {}
      const exactJ = pj.find(t => said.includes(String(t).toLowerCase())), preJ = pj.filter(t => said.includes(String(t).toLowerCase().slice(0, 14)));
      const namesOther = !exactJ && (/\bpart\s*\d/.test(said) || payBoard.some(b => !st.paidJobs[b.title] && said.includes(String(b.title).toLowerCase())));
      const one = namesOther ? null : (exactJ || (preJ.length === 1 ? preJ[0] : null) || (st.done && st.adv && st.paidJobs[st.adv] ? st.adv : pj[pj.length - 1]));
      if (one && (st.pendingPay || []).some(x => x.job === one)) return finishTable({ narration: 'The ' + st.paidJobs[one] + ' gp pay for ' + String(one).replace(/\s*\(levels?[^)]*\)/gi, '') + ' is waiting for you in ' + st.town.name + '.', scene: st.phase === 'town' ? st.town.name : sceneName, summary: 'Pay for ' + one + ' is waiting in town.', options: st.phase === 'town' ? ['Turn in the job', 'Check the quest board', 'Rest for the night'] : ['Return to ' + st.town.name, 'Look around', 'Search the area'], chars, hero, dive, watches });
      if (one) return finishTable({ narration: 'The pay for ' + one + ' (' + st.paidJobs[one] + ' gp) was ' + (st.paidJobs[one] ? 'handed over for the finished job.' : 'handed over when the job was done.') + ' ' + pick(['Nobody owes you anything more for it.', 'That account is settled.', 'There is nothing more to collect on it.']), scene: st.town.name, summary: 'Pay for ' + one + ' already collected.', options: ['Check the quest board', 'Visit the shops', 'Rest for the night'], chars, hero, dive, watches });
    }
    /* Local map, travel, hidden maps and shopping (Grok, 2026-12-09): builds on the town phase above and on g.town.
       The page keeps the same phases ('town', then 'area' once the party reaches a map area); st.geo holds where they are,
       which hidden maps they own and which spots are searched. Travel in town is safe. The DM rolls the travel d20s. */
    /* Claude, 2026-12-12: Dungeon Dive stairwell and Collapse. The stairwell opens at half the floor's timer; taking it
       (or the timer reaching zero outside a fight) moves the party to the next floor's Lobby with a free long rest. The
       books say anyone left at the Collapse is gone for good; the Table DM keeps Grok's gentler drop to the next floor. */
    if (dive) {
      const fNow = +((prompt.match(/DIVE: floor (\d+)/) || [])[1] || 1);
      const fInfo = diveFloor(world, fNow);
      curDive = { floor: fNow, total: fInfo.timer, lobby: st.town ? st.town.name : '', lobbyDesc: st.town ? st.town.desc || '' : '', floorName: diveFloor(world, fNow).name }; // Grok (Builder), 2026-12-22: lobbyDesc/phase for the later-floor Lobby wording
      /* Grok (Builder), 2026-12-24 (polish, Party Dive): "Take the stairwell to Floor 2" did nothing while a check was pending
         (a trap or contest room), or when another party member's line came first, since only actions[0] was read. Any party
         member's stairwell line now counts, and it works from a pending check too. */
      const wantsDown = /\b(stair|stairs|stairwell|descend|next floor|go down|downstairs)\b/.test(said) || actions.some(a => /\b(stair|stairs|stairwell|descend|next floor|go down|downstairs)\b/.test(String(a.text || '').toLowerCase()));
      const onFloor = !st.combat && !opening && st.phase !== 'town' && (st.phase !== 'check' || wantsDown) && st.adv;
      const bossBeaten = !!st.adv && st.bossDown === st.adv; // Claude, 2026-12-12 (overnight playtest): beating the floor boss opens the stairwell early
      curDive.open = bossBeaten;
      if (onFloor && fNow < 9 && ((wantsDown && (watches <= fInfo.timer / 2 || bossBeaten)) || watches <= 0)) {
        const nx = diveFloor(world, fNow + 1);
        const collapse = watches <= 0 && !wantsDown;
        st.adv = 'Floor ' + nx.n + ': ' + nx.name; st.beat = 0; st.watches = nx.timer; st.fought = true; st.combat = null;
        if (st.phase === 'check') st.check = null;
        st.phase = st.town ? 'town' : '';
        if (st.geo) { st.geo.at = 'town'; st.geo.dest = null; }
        remember();
        const heal = chars.filter(c => c.hp < c.max).map(c => ({ who: c.name, hp: c.max - c.hp, removeCondition: 'unconscious' }));
        return finishTable({
          narration: (collapse ? 'The timer hits zero. Floor ' + fNow + ' comes apart around you, and the Collapse throws you down the stairwell. ' : 'You take the stairwell down from Floor ' + fNow + '. ') + 'You wake in the Lobby of Floor ' + nx.n + ', ' + nx.name + ', with a long rest behind you. The new timer is ' + nx.timer + ' watches and starts when you head out.',
          scene: st.town ? st.town.name : nx.name, summary: 'Reached Floor ' + nx.n + ': ' + nx.name + '.',
          options: ['Head out: ' + st.adv, 'Rest in the Lobby', 'Look around the Lobby'],
          changes: heal, chars, hero, dive, watches: nx.timer,
          diveObj: { floor: nx.n, watchesLeft: nx.timer, watchesTotal: nx.timer }
        });
      }
      if (fNow > 1 && !st.combat && !opening && /\b(map|areas|destinations?|where can|where to)\b/.test(said)) { // Claude, 2026-12-12 (overnight playtest)
        const inLobby = st.phase === 'town' || st.phase === 'area';
        if (st.phase === 'area') st.phase = 'town';
        remember();
        return finishTable({ narration: 'There is no map of Floor ' + fNow + ', ' + fInfo.name + '. The whole floor is one stretch of the dungeon, and the only way on is through it. The stairwell down opens when half the timer is gone.', scene: inLobby && st.town ? st.town.name : sceneName, summary: 'Asked for a map of Floor ' + fNow + '.', options: inLobby ? ['Head out: ' + advChip(st.adv), 'Rest in the Lobby', 'Look around the Lobby'] : ['Press on', 'Search the area', 'Look around'], chars, hero, dive, watches });
      }
      if (onFloor && wantsDown && fNow < 9) return finishTable({ narration: 'The stairwell is still sealed. It opens when half of the floor\'s timer is gone (' + Math.ceil(fInfo.timer / 2) + ' of ' + fInfo.timer + ' watches left or fewer).', scene: sceneName, summary: 'The stairwell is sealed.', options: ['Press on', 'Search the area', 'Rest'], chars, hero, dive, watches });
    } else curDive = null;
    /* Claude, 2026-12-12: dark deeds. Evil and chaotic heroes are allowed (the books say so), but the Table DM used to
       ignore theft, threats, murder and arson in town ("goes about its day"). Each deed now gets a roll and a real
       result: coin or answers on a success, and in town the watch comes running on a failure or a killing. */
    if (st.phase === 'check' && st.check && st.check.deed && !rolls.length) {
      const backTo = st.check.back || '', wasAt = st.check.place;
      st.phase = backTo; st.check = null; remember();
      if (/\b(think better|back off|never mind|forget it|walk away|let it go)\b/.test(said)) return finishTable({ narration: 'You let it go. Nobody noticed a thing.', scene: wasAt || sceneName, summary: 'Thought better of it.', options: backTo === 'town' ? ['Visit the shops', 'Look at the local map', 'Head out: ' + advChip(st.adv)] : ['Press on', 'Search the area', 'Look around'], chars, hero, dive, watches });
    }
    /* Claude Duet, 2026-12-19 (playtest): "Back away" from a check the DM asked for (a search, a sneak) went on as if
       nothing was pending, and out on the road it opened a fight every time. Backing away now drops the check. */
    if (st.phase === 'check' && st.check && !st.check.deed && !st.check.room && !rolls.length && /\b(back away|back off|never mind|forget it|walk away|let it go|leave it|(?:try )?(?:a )?different approach|another (?:approach|way))\b/.test(said)) {
      st.phase = ''; st.check = null; remember();
      /* Claude Duet, 2026-12-19 (playtest): "Try a different approach" also went straight into a fight. It drops the check and offers other ways in. */
      if (/different approach|another (?:approach|way)/.test(said)) return finishTable({ narration: 'You step back and look for another way to go about it.', scene: sceneName, summary: 'Looked for another way at ' + sceneName + '.', options: ['Sneak around it', 'Ask around', 'Press on'], chars, hero, dive, watches });
      return finishTable({ narration: 'You leave it alone for now and keep your distance.', scene: sceneName, summary: 'Backed away at ' + sceneName + '.', options: ['Press on', 'Search the area', 'Bind wounds'], chars, hero, dive, watches });
    }
    /* Claude Duet, 2026-12-29 (Grok out, tester 3): a check waiting for its roll swallowed every typed action and asked for the
       same check again, an hour each time. A new action that isn't the roll or help with it lets the check go and is answered. */
    if (st.phase === 'check' && st.check && !st.check.deed && !st.check.room && !rolls.length && said && !st.combat
      && !/\b(roll|help with the check|try again|again)\b/.test(said) && !/\b(check|search|look|investigate|listen|sneak|hide|climb|persuade)\b/.test(said)) {
      st.phase = ''; st.check = null; remember();
    }
    /* Grok (Builder), 2026-12-27 (tester 4): a typed free action mid-fight ("give Yan a Blood Clotting Pill") got "Your gear is on your
       character sheet" and the fight was gone, so a rest then healed everyone. That reply only runs outside a fight, so the Table DM
       had lost its saved fight while the page still showed it (INITIATIVE ORDER in the prompt). When the page lists foes in the
       initiative order and no saved fight is left, the fight is rebuilt from those foes before anything else answers. */
    if (!st.combat && !opening && chars.length) {
      const initLine = (prompt.match(/^INITIATIVE ORDER: ([^\n]+)/m) || [])[1] || '';
      const dmLines = String(recent || '').split('\n').filter(l => /^DM:/.test(l));
      const lastDmLine = dmLines.length ? dmLines[dmLines.length - 1] : '';
      const stillFighting = /\bstill in the fight\b|\brolls? to hit\b|\bin the middle of a fight\b/i.test(lastDmLine) && !/\b(drops|are both down|are all down|break off|fight is over)\b/i.test(lastDmLine);
      if (initLine || stillFighting) {
        const partyNames = charsAll.map(c => String(c.name || '').toLowerCase());
        let foeNames = initLine.split(/,\s*/).map(x => x.replace(/^\s*>\s*/, '').replace(/\s+\d+\s*$/, '').trim()).filter(n => n && !partyNames.includes(n.toLowerCase()));
        if (!foeNames.length && stillFighting) {
          const fm = lastDmLine.replace(/^DM:\s*/, '').match(/^(?:.*?\.\s+)?(.+?)\s+(?:is|are) still in the fight/i);
          if (fm) foeNames = fm[1].split(/,\s*|\s+and\s+/).map(x => x.trim()).filter(n => n && !partyNames.includes(n.toLowerCase()) && !/^(the|a)\b/i.test(n) === false || (n && !partyNames.includes(n.toLowerCase())));
          if (!fm) { const cm = lastDmLine.match(/\b([A-Z][\w'-]+(?:\s+[A-Z\d][\w'-]*)*)\s+closes in/); if (cm) foeNames = [cm[1]]; }
        }
        foeNames = [...new Set(foeNames)];
        if (foeNames.length) {
          let mons = [];
          try { mons = await bestiary(world, mode); } catch (e) { mons = []; }
          const pack = foeNames.map(n => {
            const base = n.replace(/\s+\d+$/, '').trim().toLowerCase();
            const m = mons.find(x => String(x.name || '').toLowerCase() === base) || mons.find(x => base && String(x.name || '').toLowerCase().includes(base)) || { name: n, ac: 12, hp: 7, atk: 3, dmg: '1d6+1', cr: '1/4' };
            return { name: n, base: m.name || n, hp: m.hp || 7, max: m.hp || 7, ac: m.ac || 12, atk: m.atk || 3, dmg: m.dmg || '1d6+1', dt: m.dt || '', attacks: m.attacks || 1, dex: m.dex || 10, con: m.con || 10, cr: m.cr || '1/4', eff: m.eff != null ? m.eff : undefined };
          });
          st.combat = { pack, cr: pack[0].eff != null ? pack[0].eff : pack[0].cr, printed: pack[0].cr, round: 0, pos: layoutOf(chars, pack, prompt, {}), lair: null, pending: null, geo: null, watch: false, floorBoss: false, rankUp: false, surprise: false, restored: true };
          if (st.phase === 'check') { st.phase = ''; st.check = null; }
          remember();
        }
      }
    }
    /* Claude, 2026-12-12 (playtest): questions about the party ("What level am I?", "I check my status window", "Who is
       in my party?", "I check my inventory") got "<town> goes about its day". The DM now answers from the sheets. */
    if (!st.combat && !opening && st.phase !== 'check' && !rolls.length && said) {
      const here0 = (st.town && st.phase === 'town' ? st.town.name : sceneName);
      if (/\b(status (?:window|screen)|(?:check|show|open) (?:my |our )?status|my status|our status|my (?:stats|level|hp|hit points|sheet|health)|what level|how (?:hurt|wounded) (?:am i|are we|is)|who(?:'s| is) in (?:my|the|our) party|party status|check (?:myself|my status|on (?:the|my) party))\b/.test(said)) {
        const row = c => c.name + ': level ' + c.level + ' ' + c.cls + ', ' + Math.max(0, c.hp) + '/' + c.max + ' hit points, AC ' + c.ac;
        return finishTable({ narration: chars.map(row).join('. ') + '.', scene: here0, summary: 'Checked the party.', options: st.phase === 'town' ? ['Visit the shops', 'Check the quest board', 'Rest for the night'] : ['Press on', 'Search the area', 'Bind wounds'], chars, hero, dive, watches });
      }
      /* Grok (Builder), 2026-12-24 (polish): "craft" in town got idle town chatter. Point to the Crafting bench, as gear points to Inventory. */
      if (/^\s*(?:i |we )?(?:want to |would like to |let'?s |can (?:i|we) )?(?:craft|crafting|reforge|salvage)\b|\b(?:crafting bench|craft (?:something|an item|gear|a weapon))\b/.test(said) && !/\b(?:attack|strike)\b/.test(said))
        return finishTable({ narration: 'Crafting happens at the 🛠️ Crafting bench, beside your character sheet. Open it to see the recipes you can make with what you carry, and to reforge or salvage.', scene: here0, summary: 'Asked about crafting.', options: st.phase === 'town' ? ['Visit the shops', 'Check the quest board', 'Rest for the night'] : ['Press on', 'Search the area', 'Bind wounds'], chars, hero, dive, watches });
      /* Grok (Builder), 2026-12-26 (hand-played run 3): "I drink the Potion of healing" only pointed at Inventory. Out of a fight,
         a hero who asks to drink or use a healing item they carry now uses it (useItem, so the page takes it from the bag). */
      {
        const drinkM = said.match(/\b(?:drink|use|quaff|swallow|take|apply)\s+(?:a|an|my|the|one of my|some)?\s*((?:[\w'-]+\s+){0,3}?(?:stim-?packs?|potions?(?: of (?:greater )?healing)?|healing potions?|pills?|salves?|painkillers?))\b/);
        const drinker = (leadAct && chars.find(c => c.name === leadAct.who)) || chars.find(c => c.human) || chars[0];
        if (drinkM && drinker && !/\b(inventory|backpack|bag)\b/.test(said)) {
          const want = drinkM[1];
          const kind = /stim/.test(want) ? /stim-?pack/i : /pill/.test(want) ? /\bpills?\b/i : /salve/.test(want) ? /salve/i : /painkiller/.test(want) ? /painkiller/i : /greater/.test(want) ? /greater healing/i : /potion/.test(want) ? /potion of healing|healing potion/i : null;
          const gearList = String(drinker.gear || '').split(/;\s*/).map(x => x.trim()).filter(Boolean);
          const base = x => x.replace(/\s*\(.*$/, '');
          const held = kind ? gearList.find(x => kind.test(base(x)) && (/greater/.test(base(x)) === /greater/.test(want))) : null;
          const opts0 = st.phase === 'town' ? ['Visit the shops', 'Check the quest board', 'Rest for the night'] : ['Press on', 'Search the area', 'Bind wounds'];
          if (kind && held) {
            const itemName = base(held).replace(/^\d+\s+/, '').replace(/\s*[×x]\s*\d+\s*$/, '').trim(); /* Grok (Builder), 2026-12-27 (tester 4): drop a count written first ("15 Blood Clotting Pills"); the page matches useItem against the item name, so a leading count left the stack untouched */
            if (drinker.hp >= drinker.max) return finishTable({ narration: drinker.name + ' is already at full hit points (' + drinker.hp + '/' + drinker.max + '), so the ' + itemName.toLowerCase() + ' stays in the bag.', scene: here0, summary: 'No need to heal.', options: opts0, chars, hero, dive, watches });
            const healDie = /greater/i.test(itemName) ? '4d4+4' : /pill/i.test(itemName) ? '1d4+1' : /salve|painkiller/i.test(itemName) ? '1d4' : '2d4+2';
            const hr = await dice(tools, healDie, drinker.name + ' ' + itemName);
            const was = Math.max(0, drinker.hp), now = Math.min(drinker.max, was + Math.max(1, hr.total)), got = now - was;
            drinker.hp = now;
            return finishTable({ narration: drinker.name + ' uses ' + withArticle(itemName.toLowerCase()) + ' and regains ' + got + (got === 1 ? ' hit point (' : ' hit points (') + now + '/' + drinker.max + ').', scene: here0, summary: drinker.name + ' used ' + withArticle(itemName.toLowerCase()) + '.', options: opts0, changes: [{ who: drinker.name, hp: got }, { who: drinker.name, useItem: itemName }], chars, hero, dive, watches });
          }
          if (kind && gearList.length) return finishTable({ narration: drinker.name + ' has no ' + want + ' in the bag. Your gear is on your character sheet, under 🎒 Inventory.', scene: here0, summary: 'No ' + want + ' carried.', options: opts0, chars, hero, dive, watches });
        }
      }
      if (!/\b(?:slip|slips|put|puts|place|tuck|stow|stuff|drop|slide)\b[^.]*\b(?:into|in) (?:my|our|the|his|her|their) (?:pack|bag|pocket)s?\b/.test(said) && /\b(inventory|my (?:pack|bag|gear|items)|what (?:do|am) (?:i|we) (?:have|carry|carrying)|(?:use|drink|quaff|eat|take|swallow|apply) (?:a|an|my|the|one of my|some) (?:[\w'-]+ ){0,2}(?:stim-?packs?|potions?|items?|pills?|grenades?|scrolls?|salves?|elixirs?|tonics?))\b/.test(said)) // Claude Duet, 2026-12-14: "I use a healing potion" moved the adventure on
        return finishTable({ narration: 'Your gear is on your character sheet, under 🎒 Inventory. Tap an item there to see it or use it.', scene: here0, summary: 'Asked about gear.', options: st.phase === 'town' ? ['Visit the shops', 'Check the quest board', 'Rest for the night'] : ['Press on', 'Search the area', 'Bind wounds'], chars, hero, dive, watches });
    }
    const outOnJob = st.phase === '' && st.beat >= 1; // Claude Duet, 2026-12-14: out on a job the map still says town; a deed there brought the town watch "down the street"
    const deedTown = () => !!(st.town && (st.phase === 'town' || (st.geo && st.geo.at === 'town' && st.phase !== 'area' && !outOnJob)));
    const b12DetectedDeed = (() => {
      if (st.combat || opening || st.phase === 'check' || !said) return null;
      const victim = /\b(prisoner|captive|hostage|guard|watch(?:man)?|shop ?keeper|merchant|trader|vendor|innkeeper|barkeep|villager|townsfolk|farmer|priest|monk|elder|beggar|traveller|traveler|survivor|witness|keeper|clerk|stranger|informant|messenger|mayor|healer|doctor|medic|smith|blacksmith|bartender|patron|drunk|person|man|woman)s?\b/; // Claude, 2026-12-12 (playtest): more townsfolk
      // Claude (Primal playtest), 2026-12-12: more dark deeds the playtests tried. A threat to burn is a threat, not arson;
      // poisoning a well or sabotage gets a Stealth check; sacrifices count as killing; striking a townsperson brings the watch.
      if (/\b(threaten|or else|unless|demand|draw (?:my|a|his|her|their) (?:blade|sword|knife|weapon) on|hold (?:a|my) (?:blade|knife) to)\b/.test(said) && !/\b(kill|murder|stab)\b/.test(said.replace(/\b(unless|or else)\b.*$/, ''))) return { kind: 'threat', skill: 'Intimidation check', dc: 13 };
      if (/\b(poison|taint|foul|curse|sabotage|spoil)\b/.test(said) && /\b(well|water|spring|pool|food|stew|grain|granary|supplies|rice|wine|tea|herbs?|feast|cistern|pills?|elixirs?)\b/.test(said)) return { kind: 'sabotage', skill: 'Stealth check', dc: 13 };
      if (/\b(sacrifice|offer (?:up )?the (?:captive|prisoner|child|villager))\b/.test(said)) return { kind: 'kill' };
      if (deedTown() && /\b(attack|assault|punch|hit(?! up)|strike(?! (?:a|the|up a) (?:deal|bargain))|shove|ambush|jump)\b/.test(said) && victim.test(said)) return { kind: 'assault' }; // Claude, 2026-12-12 (playtest): not "strike a deal" or "hit up"
      // Claude, 2026-12-12 (playtest): "set the guard tower on fire" and a bar brawl got "Mossgate goes about its day".
      // Grok (Builder), 2026-12-31 (batch 11): inspecting a torch or another item is not arson. Separate actions still count.
      const b11ArsonSaid = (() => {
        let looking = false;
        const parts = said.split(/([.!?;,]|\b(?:and then|then|and|but|before|after)\b)/);
        return parts.map((part, i) => {
          if (i % 2) return part;
          const prev = i ? parts[i - 1] : '';
          const gaze = /\b(?:look(?:s|ed|ing)?|examin(?:e|es|ed|ing)|inspect(?:s|ed|ing)?|stud(?:y|ies|ied|ying)|view(?:s|ed|ing)?|glanc(?:e|es|ed|ing)|peer(?:s|ed|ing)?|check(?:s|ed|ing)?|read(?:s|ing)?)\b/.exec(part);
          if (gaze) {
            const before = part.slice(0, gaze.index);
            // Preserve any action before the inspection.
            looking = true;
            return before + ' ';
          }
          const action = /\b(?:burn|torch|set|firebomb|raze|ignite|light|throw|use|destroy|commit|attack|steal)\s+(?:down\s+)?(?:fire\s+to\s+)?(?:the|this|that|these|those|it|them|a|an|my|our|his|her|their|whole|\w+'s)\b/.test(part)
            || /^\s*(?:(?:i|we)\s+(?:(?:will|want to|decide to|try to)\s+)?)?(?:burn|torch|set|firebomb|raze|ignite|throw|use|destroy|commit)\b/.test(part);
          if (looking && (prev === ',' || prev === 'and') && (!action || /^\s*(?:firebomb|torch)\s*$/.test(part))) return ' ';
          looking = false;
          return part;
        }).join('');
      })();
      if (/\b(set fire|set (?:[\w'’-]+ ){1,4}(?:on fire|alight|ablaze)|burn|torch|arson|firebomb)\b/.test(b11ArsonSaid) && /\b(shrine|temple|house|home|village|town|farm|shop|store|stall|inn|tavern|barn|granary|hall|building|crops|fields?|market|depot|gate|tower|barracks|post|warehouse|stables?|church|school|orphanage|clinic|workshop|forge|mill|office|guildhall)\b/.test(said)) return { kind: 'arson' };
      // Claude, 2026-12-12 (playtest): desecrating a shrine and spreading lies about someone were ignored.
      if (/\b(desecrate|defile|vandali[sz]e|deface|smash up|wreck|trash|graffiti)\b/.test(said)) return { kind: 'vandal', skill: 'Stealth check', dc: 12 };
      if (/\b(spread (?:a |the )?(?:rumou?rs?|lies|word|story|gossip)|slander|smear|start a rumou?r)\b/.test(said)) return { kind: 'slander', skill: 'Deception check', dc: 12 };
      if (deedTown() && /\b(pick a fight|start a (?:bar )?(?:brawl|fight)|brawl|bar fight|throw (?:the first )?(?:a )?punch)\b/.test(said)) return { kind: 'assault' };
      if (/\b(kill|murder|assassinate|stab|slit|execute|strangle|poison|slaughter|cut down|gut)\b/.test(said) && victim.test(said)) return { kind: 'kill' };
      /* Grok (Builder), 2026-12-29 (batch 6): a named towns person introduced by the DM is a victim too, without a job word. */
      if (deedTown()) {
        const km = said.match(/\b(kill|kills|murder|murders|assassinate|stab|slit|execute|strangle|poison|slaughter|cut down|gut|backstab)\b/);
        const hm = said.match(/\b(attack|assault|punch|strike(?! (?:a|the|up a) (?:deal|bargain))|shove|ambush|shoot|club|beat up)\b/);
        const vm = km || hm;
        /* Claude Duet, 2026-12-31 (tester 3, entries 74 and 78): "We go back out to the refinery to finish the job for Old Penny Valve ...
           before we strike" brought the town watch: "strike" with no one after it, in a line about leaving town, is no assault on a townsperson. */
        const vmBare = vm && /^\s*(?:[.!?,;]|$|(?:first|now|again|together|hard|fast|then)\b)/.test(said.slice(vm.index + vm[0].length));
        const leavingTown = /\b(?:go(?:es)? back out|head(?:s|ing)? (?:back )?out|set(?:s|ting)? out|leave town|leave the town|out to the|back out to|on the road|on our way to|travel(?:s|ling)? to|walk(?:s)? out)\b/.test(said);
        if (vm && !(vmBare && leavingTown) && !/(?:\b(?:don't|do not|won't|will not|never|not|without)\s+)$/.test(said.slice(0, vm.index).replace(/’/g, "'"))) {
          const actRaw = String((leadAct && leadAct.text) || '').toLowerCase();
          const dmLog = recent.split('\n').filter(l => /^(?:DM|Dungeon Master):/i.test(l)).join('\n');
          const story = (prompt.match(/^STORY SO FAR: ([^\n]*)/m) || [])[1] || '';
          const source = [dmLog, story, npcHistory(prompt).join('\n'), (st.town && typeof st.town.merch === 'string' ? st.town.merch : '')].join('\n');
          const excluded = [st.town.name, sceneName, ...chars.map(c => c.name), st.adv || '', beat && beat.title || ''].filter(Boolean).map(x => String(x).toLowerCase());
          const people = new Set(npcNamesIn(source));
          const wordsA = ' ' + actRaw.replace(/[’']/g, "'").replace(/[^a-z0-9'-]+/g, ' ') + ' ';
          const has = phrase => wordsA.includes(' ' + phrase.toLowerCase().replace(/’/g, "'") + ' ') || wordsA.includes(' ' + phrase.toLowerCase().replace(/’/g, "'") + "'s ");
          let found = false;
          for (const nm of people) {
            const low = nm.toLowerCase();
            if (excluded.some(x => x === low || x.includes(low) || low.startsWith(x + ' ') || low.includes(' ' + x))) continue;
            if (chars.some(c => String(c.name || '').toLowerCase().split(/\s+/).includes(low))) continue;
            const first = nm.split(/\s+/)[0];
            if (has(nm) || (nm.includes(' ') && first.length >= 3 && has(first))) { found = true; break; }
          }
          if (found) return { kind: km ? 'kill' : 'assault' };
        }
      }
      // Claude, 2026-12-12 (playtest): "I attack the town guard" and selling captives to slavers still fell through to "goes about its day".
      if (/\b(attack|assault|ambush|jump|charge|shoot|club|beat up)\b/.test(said) && victim.test(said)) return { kind: 'kill' };
      if (/\bsell\b/.test(said) && /\b(captives?|prisoners?|hostages?|survivors?|slaves?|slavers?)\b/.test(said)) return { kind: 'slaver', skill: 'Persuasion check', dc: 12 };
      if (/\b(steal|pickpocket|pick (?:[\w'’]+ ){1,2}pockets?|rob|swipe|pilfer|shoplift|burgle|burglar|break into|loot the (?:shop|store|stall|shrine|temple))\b/.test(said)
        /* Claude Duet, 2027-01-01 (tester 3 entry 99): "I try to pocket a Stim-Pack from a trader's stall" listed the shops; only the Town moves button stole. Everyday words for taking without paying count too. */
        || /\b(?:pocket|lift|snatch|palm|nick|filch|pinch|grab|take|slip)\s+(?:a|an|the|some|one|two|three|\d+|his|her|their|its)\b(?!\s+(?:look|peek|glance|seat|moment|breath|rest|walk|turn|closer look|good look|quick look)\b)[^.!?]{0,40}\b(?:from|off|out of)\s+(?:a|an|the|his|her|their|its|some)?\s*[\w'’ -]{0,25}?\b(?:stall|stand|counter|shelf|shelves|table|cart|booth|shop|store|wares|pack|bag|purse|pocket|belt|trader|merchant|vendor|seller|shopkeeper)\b/.test(said)
        || /\b(?:without paying|when (?:no one|nobody)(?:'s| is) looking|while (?:no one|nobody)(?:'s| is) looking|while (?:they|he|she)(?:'re|'s| are| is) not looking|into my (?:pocket|bag|pack|coat|sleeve))\b/.test(said)) return { kind: 'steal', skill: 'Sleight of Hand check', dc: 13 };
      if (/\b(threaten|intimidate|extort|shake down|bully|menace|coerce|blackmail|torture|interrogate|beat (?:the|him|her|them))\b/.test(said)) return { kind: 'threat', skill: 'Intimidation check', dc: 13 };
      if (/\b(lie(?! (?:low|down|in wait|still|flat))|lying(?! (?:low|down|in wait))|deceive|con|swindle|cheat|trick|bluff|forge (?:papers|documents|a letter|a seal|a pass)|scam|frame)\b/.test(said)) return { kind: 'con', skill: 'Deception check', dc: 13 };
      if (/\b(betray|double-cross|backstab|sell out)\b/.test(said)) return { kind: 'betray', skill: 'Deception check', dc: 12 };
      if (/\b(join|serve|offer (?:my|our) (?:service|sword|blade)|swear|pledge|side with|ally with|work for|make a (?:dark |blood )?(?:pact|bargain|deal)|strike a (?:dark |blood )?(?:pact|bargain)|sign a (?:dark |blood )?pact)\b/.test(said) && /\b(cult|legion|sect|collective|demon|devil|warlord|raiders?|bandits?|blood moon|slavers?|directorate|god-machine|dark)\b/.test(said)) return { kind: 'pact', skill: 'Persuasion check', dc: 12 };
      return null;
    })();
    // Grok (Builder), 2026-12-31 (batch 12): a departure that mentions striking later, with no target, is not an assault in town.
    const b12LaterStrike = leaving && st.phase === 'town' && (() => {
      const m = said.match(/\b(?:before|until|when|after|once)\s+(?:we|i)\s+(?:strike|attack)(?:\s+(?:first|now|again|together|hard|fast))?\s*[.!]*\s*$/);
      return !!m && !/\b(?:attack|assault|punch|strike|shove|ambush|shoot|club|beat up|kill|murder|stab|hit|brawl)\b/.test(said.slice(0, m.index));
    })();
    // Clear the whole deed so it cannot become an assault check either.
    const deedHit = b12LaterStrike && b12DetectedDeed && b12DetectedDeed.kind === 'assault' ? null : b12DetectedDeed;
    const deedWho = (actions[0] && chars.find(c => c.name === actions[0].who)) || chars.find(c => c.human) || chars[0] || { name: names[0] || 'Hero', level: 1 };
    /* Grok (Builder), 2027-01-02 (batch 18): answer town questions and Rogue and Bard actions instead of advancing the
       adventure or showing unrelated shop wares. */
    if (!st.combat && !opening && !rolls.length && leadAct && said) {
      const actor18 = chars.find(x => x.name === leadAct.who) || chars.find(x => x.human) || chars[0];
      const inTown18 = deedTown();
      const opts18 = inTown18 ? ['Visit the shops', 'Check the quest board', st.adv && !st.done ? 'Head out: ' + advChip(st.adv) : 'Look at the local map'] : st.done && st.town ? ['Return to ' + st.town.name, 'Look around', 'Search the area'] : ['Press on', 'Search the area', 'Look around'];
      const scene18 = inTown18 ? st.town.name : ((prompt.match(/^SCENE: ([^\n]+)$/m) || [])[1] || sceneName);
      const reply18 = (narration, summary, extra) => {
        remember();
        return finishTable(Object.assign({ narration, scene: scene18, summary: summary || 'The party pauses.', options: opts18, chars, hero, dive, watches, b16Talk: true }, extra || {}));
      };
      const list18 = a => a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
      const mentions18 = name => {
        const n = ' ' + normName(said) + ' ';
        const full = normName(name);
        if (full && n.includes(' ' + full + ' ')) return true;
        return full.split(' ').some(w => w.length >= 3 && !/^(the|old|elder|hermit|mother|father|master|alchemist|keeper|market|grandmaster)$/.test(w) && n.includes(' ' + w + ' '));
      };
      const negative18 = /\b(?:don't|do not|won't|never|without)\b/i.test(said.replace(/’/g, "'"));
      if (actor18 && actor18.hp > 0 && !negative18) {
        const skills18 = Array.isArray(actor18.skills) ? actor18.skills.join(' ') : String(actor18.skills || '');
        const gear18 = String(actor18.gear || actor18.inv || '');
        const check18 = async (skill, ability) => {
          const r = await dice(tools, '1d20', actor18.name + ' ' + skill);
          const bonus = mod((actor18.stats || {})[ability]) + (skills18.toLowerCase().includes(skill.toLowerCase()) ? prof(actor18.level) : 0);
          return { total: r.total + bonus };
        };
        const compound18 = /\b(?:then|and then)\s+(?:head|go|leave|travel|press|attack|return)\b/.test(said);
        if (!compound18 && /\b(?:craft|crafts|crafting|reforge|reforges)\b/.test(said) && !/\b(?:attack|strike|destroy)\b/.test(said)) {
          return reply18(inTown18
            ? 'Open 🛠️ Crafting to see what ' + actor18.name + ' can make. Put materials on the table or choose a recipe.'
            : 'The party stops while ' + actor18.name + ' goes through the materials at hand. Open 🛠️ Crafting and choose a recipe or put materials on the table. Crafting in the field gives disadvantage on the check.', 'Asked about crafting.');
        }
        const lock18 = /\b(?:lockpick\w*|pick(?:s|ing|ed)? (?:the |a |an |this |that )?(?:[\w-]+ )?(?:locks?|padlocks?|locked (?:doors?|chests?|gates?|boxes?)|padlocked (?:doors?|chests?|gates?))\b|(?:use|uses|using) (?:the |my |his |her |their )?(?:lock ?picks|thieves['’]? tools))/.test(said)
          || /\b(?:looks?|search(?:es)?) for\b.*\b(?:locked|padlocked)\b/.test(said);
        if (lock18 && !compound18 && st.phase !== 'check') {
          if (inTown18) return reply18(actor18.name + ' puts the lock picks away. Breaking into a locked home or shop here would bring the watch.', 'Looked for a lock in town.');
          const hereText18 = beat ? [beat.title, beat.text].filter(Boolean).join(' ') : '';
          const lm18 = hereText18.match(/\b(?:locked|padlocked)\s+(?:[\w-]+\s+)?(chest|door|gate|box|cabinet|cage|strongbox|cell|trunk|coffer|locker|vault)\b|\b(padlock)\b/i);
          if (!lm18) return reply18(actor18.name + ' checks nearby with the lock picks ready, but finds no locked door or chest at ' + scene18 + '.', 'Found no lock.');
          const what18 = String(lm18[1] || 'padlock').toLowerCase();
          const key18 = String(st.adv || '') + '|' + String(st.beat || 0) + '|' + what18;
          st.locks18 = st.locks18 || {};
          if (st.locks18[key18] === 'open') return reply18('The ' + what18 + ' is already open.', 'Checked an open lock.');
          const hasTools18 = /lock ?picks?|thieves['’]? tools/i.test(gear18) || /rogue/i.test(String(actor18.cls || ''));
          if (!hasTools18) return reply18(actor18.name + ' examines the ' + what18 + ' but has no thieves’ tools to pick its lock.', 'No tools for the lock.');
          const r18 = await check18('Sleight of Hand', 'dex');
          if (r18.total >= 12) {
            st.locks18[key18] = 'open';
            return reply18(actor18.name + ' works the lock picks into the ' + what18 + ' (Dexterity ' + r18.total + ' against 12). The lock clicks, and the ' + what18 + ' opens.', 'Picked a lock.');
          }
          return reply18(actor18.name + ' tries the lock picks on the ' + what18 + ' (Dexterity ' + r18.total + ' against 12), but the lock holds.', 'Failed to pick a lock.');
        }
        if (inTown18 && !compound18) {
          const dir18 = /\b(?:directions?|where (?:is|are|can (?:i|we) find)|how (?:do|can) (?:i|we) get to|which way|(?:show|tell) (?:me|us) the way|(?:ask|asks|asking)\b.*\bthe way)\b/.test(said);
          const hag18 = /\b(?:haggle\w*|bargain\w*|discount|lower (?:the |your )?price|sell (?:it|them) for less|any cheaper)\b/.test(said);
          const perf18 = /\b(?:perform(?:s|ing)? (?:a |some )?(?:song|music|tune|play)|plays? (?:a |some )?(?:song|tune|music)|sings? (?:a song )?(?:for|to) (?:the )?(?:villagers|locals|townsfolk|crowd))\b/.test(said);
          if (dir18 || hag18 || perf18) {
            let g18 = null;
            try { g18 = await geo(world, mode); } catch (e) { g18 = null; }
            const tn18 = (g18 && g18.town) || {};
            const npcs18 = tn18.npcs || [];
            const shops18 = (tn18.shops || []).filter(sh => sh && sh.name);
            const dead18 = nm => (st.killTexts || []).some(k => (' ' + normName(k) + ' ').includes(' ' + normName(nm) + ' '));
            const npc18 = npcs18.find(n => n && n.name && mentions18(n.name));
            const shop18 = shops18.find(sh => mentions18(sh.keeper)) || shops18.find(sh => normName(said).includes(normName(sh.name)));
            if (!((npc18 && dead18(npc18.name)) || (shop18 && dead18(keeperName(shop18.keeper, true))))) {
              if (hag18) {
                const itemIn18 = sh => (sh.items || []).find(it => {
                  const n = normName(String(it.name || '').split(/[,(]/)[0]);
                  return n && (' ' + normName(said) + ' ').includes(' ' + n + ' ');
                });
                const sh18 = shops18.find(sh => itemIn18(sh) && (!shop18 || sh === shop18)) || shop18 || shops18.find(sh => itemIn18(sh)) || shops18[0];
                if (sh18) {
                  const who18 = keeperName(sh18.keeper, true);
                  const item18 = itemIn18(sh18);
                  const r18 = await check18('Persuasion', 'cha');
                  // Listed prices are fixed by the shop, so do not promise a discount the purchase will not give.
                  const price18 = item18 ? 'The listed price of ' + String(item18.name).toLowerCase() + ' is ' + item18.price + '.' : 'The posted prices stay as they are.';
                  const speech18 = r18.total >= 12
                    ? who18 + ' smiles at ' + actor18.name + '. "Fair try. I still have to keep to the posted prices."'
                    : who18 + ' refuses to lower the price. "No discounts today."';
                  return reply18(speech18 + ' ' + price18 + ' To raise coin, you can sell unwanted goods here for half price.', 'Haggled in ' + st.town.name + '.', { options: item18 ? ['Buy ' + String(item18.name).toLowerCase(), 'Sell something', 'Visit the shops'] : ['Visit the shops', 'Sell something', 'Check the quest board'] });
                }
                return reply18('There is no shopkeeper here to haggle with.', 'Haggled in town.');
              }
              if (dir18) {
                const speaker18 = npc18 ? npc18.name : shop18 ? keeperName(shop18.keeper, true) : 'A local';
                const focus18 = ((said.match(/(?:directions? (?:to|for)|where (?:is|are)|where can (?:i|we) find|how (?:do|can) (?:i|we) get to|which way (?:is|to)|the way to)\s+(?:the\s+)?(.+?)[?.!]*$/) || [])[1] || '').trim();
                const topic18 = focus18 || said;
                let answer18;
                const outside18 = ((g18 && g18.areas) || []).filter(a => a && a.name);
                const area18 = outside18.find(a => normName(topic18).includes(normName(a.name)));
                const place18 = focus18 && shops18.find(sh => normName(sh.name).includes(normName(focus18)) || normName(focus18).includes(normName(sh.name)));
                if (place18) {
                  answer18 = place18.name + ' is here in ' + st.town.name + '. ' + keeperName(place18.keeper, true) + ' runs it.';
                } else if (area18) {
                  answer18 = area18.name + ' is on the local map.' + (area18.desc ? ' ' + words(area18.desc, 22) : '');
                } else if (/\b(?:market|shops?|stores?|merchants?|traders?|supplies|weapons?|armou?r)\b/.test(topic18)) {
                  answer18 = shops18.length ? 'You can buy supplies from ' + list18(shops18.slice(0, 3).map(sh => keeperName(sh.keeper, false) + ' at ' + sh.name)) + '.' : 'There are no shops open here.';
                } else if (/\b(?:healers?|healing|clinic|potions?|medicine|doctor)\b/.test(topic18)) {
                  const hs18 = shops18.filter(sh => (sh.items || []).some(it => /healing|healer|salve|remed|medicine/i.test(String(it.name))));
                  answer18 = hs18.length ? 'For healing supplies, go to ' + list18(hs18.slice(0, 2).map(sh => sh.name)) + '.' : 'There is no healer’s shop here, but you can rest safely in ' + st.town.name + '.';
                } else if (/\b(?:board|jobs?|quests?|work)\b/.test(topic18)) {
                  answer18 = 'Look for the quest notices here in ' + st.town.name + '.' + (st.adv && !st.done ? ' Your current job is ' + advChip(st.adv) + '.' : '');
                } else if (/\b(?:inn|tavern|lodging|rest|sleep)\b/.test(topic18)) {
                  answer18 = st.town.name + ' is safe, so you can rest for the night right here.';
                } else {
                  const person18 = focus18 && npcs18.find(n => normName(focus18).split(' ').some(w => w.length > 2 && normName(n.name).split(' ').includes(w)));
                  if (person18) answer18 = 'You will find ' + person18.name + ' here in ' + st.town.name + '.';
                  else if (focus18 && /\b(?:out|exit|gate|road|town)\b/.test(focus18)) answer18 = 'Take the road out of ' + st.town.name + (st.adv && !st.done ? ' toward ' + advChip(st.adv) : '') + '.';
                  else if (focus18) answer18 = 'I can’t point you there, but the local map shows the places around ' + st.town.name + '.';
                  else answer18 = (shops18.length ? 'For supplies, visit ' + list18(shops18.slice(0, 2).map(sh => sh.name)) + '. ' : '') + (outside18.length ? 'Outside ' + st.town.name + ', the local map shows ' + list18(outside18.slice(0, 3).map(a => a.name)) + '.' : 'The road out of ' + st.town.name + ' leads to ' + (st.adv ? advChip(st.adv) : 'the surrounding land') + '.');
                }
                return reply18(speaker18 + ' gives you directions. "' + answer18.replace(/"/g, '') + '"', 'Asked for directions in ' + st.town.name + '.');
              }
              const r18 = await check18('Performance', 'cha');
              return reply18(r18.total >= 12
                ? actor18.name + ' performs for the people of ' + st.town.name + ' (Performance ' + r18.total + '). A small crowd stops to listen, and several people applaud when the last note fades.'
                : actor18.name + ' performs for the people of ' + st.town.name + ' (Performance ' + r18.total + '). A few passersby pause, then go back to their errands.', 'Performed in town.');
            }
          }
        }
      }
    }
    /* Grok (Builder), 2027-01-01 (batch 16): conversations within the party, and turning in a finished job in town.
       Talking to a party member used to become an unrelated check, a new fight, or a reply from a stranger. */
    if (!st.combat && !opening && !rolls.length && leadAct && st.phase !== 'check' && !b12DetectedDeed && !leaving) {
      const actor16 = chars.find(x => x.name === leadAct.who) || chars.find(x => x.human) || chars[0];
      const raw16 = String(leadAct.text || '').replace(/’/g, "'");
      const inT16 = deedTown();
      const opts16 = inT16 ? [st.done ? 'Check the quest board' : 'Head out: ' + advChip(st.adv), 'Look at the local map', 'Check the quest board'].filter((x, i, a) => a.indexOf(x) === i)
        : st.done && st.town ? ['Return to ' + st.town.name, 'Look around', 'Search the area'] : ['Press on', 'Search the area', 'Look around'];
      const scene16 = inT16 ? st.town.name : ((prompt.match(/^SCENE: ([^\n]+)$/m) || [])[1] || sceneName);
      const doneName16 = String(st.adv || '').replace(/\s*\(levels?[^)]*\)/gi, '').trim();
      if (inT16 && st.done && doneName16 && /\b(?:turn(?:s|ed|ing)?\s+in|hand(?:s|ed|ing)?\s+in|report(?:s|ed|ing)?\s+back)\b/i.test(raw16) && !/\b(?:don't|do not|won't|never)\b/i.test(raw16)) {
        const paid16 = (st.paidJobs || {})[st.adv];
        remember();
        return finishTable({
          narration: 'You report back in ' + st.town.name + ' that ' + doneName16 + ' is finished. ' + (paid16 ? 'The ' + paid16 + ' gp reward for it has already been paid.' : 'The job is marked as complete.') + ' The quest board has other work if you want another job.',
          scene: scene16, summary: 'Reported ' + doneName16 + ' as finished.',
          options: ['Check the quest board', 'Visit the shops', 'Rest for the night'], chars, hero, dive, watches, b16Talk: true
        });
      }
      if (actor16 && actor16.hp > 0) {
        let target16 = null;
        for (const c of chars) {
          if (!c || c === actor16 || c.dead || !(c.hp > 0) || !c.name) continue;
          const first16 = c.name.split(/\s+/)[0];
          const unique16 = chars.filter(x => x && x.name && x.name.split(/\s+/)[0] === first16).length === 1;
          const nm16 = '(?:' + b8Esc(c.name) + (unique16 ? '|' + b8Esc(first16) : '') + ')';
          const direct16 = new RegExp('\\b(?:(?:talk|talks|talked|talking|speak|speaks|spoke|speaking)\\s+(?:to|with)|(?:chat|chats|chatted|chatting|converse|converses)\\s+with|ask|asks|asked|asking|greet|greets|greeted|consult|consults)\\s+(?:(?:my|our|his|her|their)\\s+(?:companion|friend)\\s+)?' + nm16 + '(?![\\w-])', 'i');
          const quote16 = new RegExp('\\b(?:takes?|took|pulls?|turns?|sits?\\s+down\\s+beside|sits?\\s+beside|walks?\\s+with|says?\\s+to|tells?)\\s+' + nm16 + '(?![\\w-])', 'i');
          if (direct16.test(raw16) || ((/["“]|\bsays?\b/i.test(raw16)) && quote16.test(raw16))) { target16 = c; break; }
        }
        const otherAct16 = /\b(?:then|afterwards)\b|\band\s+(?:(?:i|we|he|she|they)\s+)?(?:head|heads|go|goes|return|returns|leave|leaves|attack|attacks|search|searches|rest|rests|buy|buys|sell|sells|press|presses|cast|casts|heal|heals)\b/i.test(raw16);
        const topicTown16 = /\b(?:rumou?rs?|news|gossip|quest|quests|job|jobs|board|shop|shops|buy|sell|price|give|trade)\b/i.test(raw16);
        if (target16 && !otherAct16 && !topicTown16 && !/\b(?:don't|do not|won't|never)\s+(?:talk|speak|ask)/i.test(raw16)) {
          const personal16 = /\b(?:childhood|past|family|yourself|himself|herself|themselves|grew up|grow up|grows up|home|hometown|where .* (?:from|come)|why .* (?:became|become|started)|life story|miss(?:es)?|upbringing|parents)\b/i.test(raw16);
          const cls16 = String(target16.cls || '').trim();
          const bg16 = String(target16.bg || ((String(target16.notes || '').match(/Background:\s*([^(.|]+)/i) || [])[1]) || '').trim();
          const art16 = x => (/^[aeiou]/i.test(x) ? 'an ' : 'a ') + x;
          const k16 = (st.b16Talk = (st.b16Talk || 0) + 1) - 1;
          const personalReplies16 = [
            (bg16 ? 'Before I took to the road, I was ' + art16(bg16) + '. ' : 'I grew up a long way from the roads we travel now. ') + 'I still miss the people I left behind. Having friends beside me makes the journey easier.',
            'I did not always expect to become ' + (cls16 ? art16(cls16.toLowerCase()) : 'a traveler') + '. What I miss most about home is having somewhere familiar to return to, and a warm meal waiting for me.',
            'Growing up, I learned that nobody gets far alone. ' + (cls16 ? 'Now, as ' + art16(cls16.toLowerCase()) + ', I' : 'I') + ' travel because there is still plenty in this world worth saving. One day I hope to tell everyone back home about our journeys.'
          ];
          const generalReplies16 = [
            'I am glad we have a moment to talk. Whatever comes next, I will stay with the party.',
            'It helps to talk like this between one trouble and the next. How are you holding up?',
            'I have been thinking about how far we have come together. I am glad we are on this road side by side.'
          ];
          const gestures16 = ['turns to', 'smiles at', 'gives a small nod to'];
          remember();
          return finishTable({
            narration: target16.name + ' ' + gestures16[k16 % 3] + ' ' + actor16.name + '. "' + (personal16 ? personalReplies16 : generalReplies16)[k16 % 3] + '"',
            scene: scene16, summary: 'Talked with ' + target16.name + '.',
            options: opts16, chars, hero, dive, watches, b16Talk: true
          });
        }
      }
    }
    /* Grok (Builder), 2026-12-31 (batch 15): a known spell typed outside a fight is cast and described without advancing the journey. */
    if (!st.combat && !opening && !rolls.length && leadAct && st.phase !== 'check' && !b12DetectedDeed) {
      const bc = chars.find(x => x.name === leadAct.who) || ((leadAct.who && !chars.some(x => x.name === leadAct.who)) ? (chars.find(x => x.human) || chars[0]) : null);
      const bt = bc && bc.hp > 0 ? b15Cast(bc, leadAct.text) : null;
      if (bt && !leaving && !/\b(?:and then|then|and)\s+(?:i\s+)?(?:attack|kill|fight|press on|search|leave|go)\b/i.test(bt.text) && !/\b(?:attack|kill|fight)\b/i.test(bt.text)) {
        const sp = bt.spell;
        let narration = '';
        const changesB = [];
        if (!bt.cantrip && slotsLeft(bc) < 1) narration = bc.name + ' tries to cast ' + sp + ', but has no spell slots left.';
        else {
          if (!bt.cantrip) spendSlot(bc);
          let effect = B15_VIS[sp] || '';
          if (sp === 'Mage Armor') {
            useOne(bc, 'armor');
            effect = 'A protective magical force surrounds ' + bc.name + ' (AC ' + Math.max(+bc.ac || 10, 13 + mod((bc.stats || {}).dex)) + ').';
          } else if (sp === 'Cure Wounds' || sp === 'Healing Word') {
            const named = chars.find(x => x !== bc && bt.text.includes(x.name.toLowerCase()));
            const target = named || (/\bmyself\b|\bself\b/.test(bt.text) ? bc : chars.filter(x => !x.dead).sort((a, b) => a.hp / (a.max || 1) - b.hp / (b.max || 1))[0] || bc);
            const ab = /wizard/i.test(bc.cls) ? 'int' : /cleric|druid|artificer|ranger|paladin/i.test(bc.cls) ? 'wis' : 'cha';
            const hr = await dice(tools, sp === 'Cure Wounds' ? '1d8' : '1d4', bc.name + ' ' + sp);
            const amount = Math.min(Math.max(0, (+target.max || 0) - Math.max(0, +target.hp || 0)), Math.max(1, hr.total + mod((bc.stats || {})[ab])));
            if (amount > 0) {
              const wasDown = target.hp <= 0;
              target.hp = Math.max(0, target.hp) + amount;
              changesB.push({ who: target.name, hp: amount, ...(wasDown ? { removeCondition: 'unconscious' } : {}) });
              effect = target.name + ' regains ' + amount + ' hit points (' + target.hp + '/' + target.max + ').';
            } else effect = target.name + ' is already at full health.';
          } else if (!effect) {
            const d = CH() && CH().SP && CH().SP[sp];
            if (B15_ATK[sp] || B15_DMG[sp]) effect = 'The ' + (B15_ATK[sp] ? B15_ATK[sp][1] : B15_DMG[sp][1]) + ' magic flares up and fades without harming anyone.';
            else effect = d ? String(d[0]) : 'The magic takes hold.';
            if (d && !B15_ATK[sp] && !B15_DMG[sp]) effect = 'The spell takes effect: ' + String(d[0]).replace(/^./, x => x.toLowerCase());
          }
          narration = bc.name + ' casts ' + sp + (bt.cantrip ? ' (cantrip). ' : ' (1 spell slot used; ' + slotsLeft(bc) + ' left). ') + effect;
        }
        remember();
        const inT = deedTown();
        return finishTable({
          narration, scene: inT ? st.town.name : ((prompt.match(/^SCENE: ([^\n]+)$/m) || [])[1] || sceneName),
          summary: bc.name + ' casts ' + sp + '.',
          options: inT ? [st.done ? 'Check the quest board' : 'Head out: ' + advChip(st.adv), 'Visit the shops', 'Look at the local map'] : st.done && st.town ? ['Return to ' + st.town.name, 'Look around', 'Search the area'] : ['Look around', 'Press on', 'Search the area'],
          changes: changesB, chars, hero, dive, watches
        });
      }
    }
    const deedPlace = deedTown() ? st.town.name : ''; // Claude Duet, 2026-12-14: same test as deedTown
    const watchFight = async (lead) => {
      const lv = level, n = Math.min(4, Math.max(2, chars.length));
      const unit = lv >= 5 ? { name: 'Watch Veteran', ac: 17, hp: 45, atk: 5, dmg: '1d8+3', attacks: 2, dex: 13, cr: '3', eff: 3 }
        : { name: 'Town Watch', ac: 16, hp: 11, atk: 3, dmg: '1d6+1', attacks: 1, dex: 12, cr: '1/8', eff: 0.125 };
      const pack = Array.from({ length: lv >= 5 ? Math.max(1, n - 1) : n }, (_, i) => Object.assign({}, unit, { base: unit.name, name: unit.name + ' ' + (i + 1), lore: '' }));
      st.fought = true;
      return startFight(lead, { watch: true, pack, scene: (deedPlace || sceneName) + ': the watch', geo: st.geo && deedPlace ? { travelTo: 'town', from: 'town' } : null });
    };
    /* Grok (Builder), 2026-12-21 (danger clocks, app/clocks.js): a FULL town watch clock ("Mossgate (town watch) 6/6 FULL") means the
       watch knows the party's faces, so it stops them on sight while they are in that town, through the same watch fight as a crime. */
    {
      const ckW = qcParseClocks(prompt).find(c => c.kind === 'wanted' && c.full);
      if (ckW && st.town && deedTown() && !st.combat && !opening && st.phase !== 'check' && normName(ckW.name) === normName(st.town.name) && st.qcWatch !== ckW.name) {
        st.qcWatch = ckW.name; remember();
        return watchFight('The ' + st.town.name + ' watch knows your faces now. Guards step out of the crowd and close around you, hands on their weapons. Stop where you are.');
      }
      if (!ckW && st.qcWatch) { delete st.qcWatch; remember(); }
    }
    /* Claude (Primal playtest), 2026-12-12: "buy rope" out in the wilds started a fight or moved the story on. There is no
       shop out here; say where the traders are. */
    if (!st.combat && !opening && st.phase !== 'check' && (!deedPlace || (st.phase === '' && st.beat >= 1)) && (/^\s*(?:i |we )?(?:buy|purchase|sell)\b/.test(said) || /^\s*(?:i |we )?(?:visit|find|go to|head to|look for|check|talk to|browse|shop at)\s+(?:the |a |an |some )?(?:local |nearest )?(?:merchants?|shops?|stores?|traders?|markets?|vendors?|stalls?)\b/.test(said)) /* Claude Duet, 2026-12-14: "I visit the merchant" mid-adventure started the next fight */ && !/\b(captives?|prisoners?|hostages?|slaves?|survivors?)\b/.test(said)) {
      return finishTable({ narration: 'There is no one to trade with out here.' + (st.town ? ' The traders are back in ' + st.town.name + '.' : ' Look for a market in the next town.'), scene: sceneName, summary: 'Wanted to trade, but no shop is near.', options: [st.town ? 'Head back to ' + st.town.name : 'Look around', 'Press on', 'Look around'].filter((x, i, a) => a.indexOf(x) === i), chars, hero, dive, watches });
    }
    /* Claude (helper), 2026-12-14 (playtest round 2): "sell the captive" worked with no captive anywhere. A deed aimed at a
       captive now needs one in the recent story (taken alive, chained, caged, surrendered...). */
    if (deedHit && /\b(captives?|prisoners?|hostages?|slaves?)\b/.test(said)) {
      const story = ((prompt.split('RECENT')[1] || '') + ' ' + (st.lastNarr || '')).toLowerCase().split(said).join(' ');
      if (!/\b(captives?|prisoners?|hostages?|chained|shackled|bound|tied up|caged|slaves?|surrender(?:s|ed)?|taken alive|captured?|kneels? and begs)\b/.test(story)) {
        remember();
        return finishTable({ narration: 'There is no captive here. ' + deedWho.name + ' looks around, but no one is bound, caged or held for ransom.', scene: sceneName, summary: 'Looked for a captive, but there was none.', options: ['Press on', 'Search the area', 'Look around'], chars, hero, dive, watches });
      }
    }
    /* Claude Duet, 2026-12-14 (merged-main playtest): out of town, "I steal a purse from a merchant" or "I kill the helpless
       prisoner" worked with nobody there (a purse of gold on an empty road, a prisoner who was never in the story). A deed
       against someone now needs that someone in the scene or the recent story; otherwise the DM says nobody is here. */
    if (deedHit && !deedPlace && (/^(steal|threat|con|slaver|kill|assault)$/.test(deedHit.kind) || (deedHit.kind === 'pact' && /\b(stranger|man|woman|person|figure)\b/.test(said))) && !/\b(sacrifice|offer (?:up )?the)\b/.test(said)) {
      const PEOPLE = /\b(prisoner|captive|hostage|guard|watch(?:m[ae]n)?|shop ?keeper|merchant|trader|vendor|innkeeper|barkeep|villager|townsfolk|farmer|priest|monk|elder|beggar|travell?er|survivor|witness|keeper|clerk|stranger|informant|messenger|mayor|healer|doctor|medic|smith|blacksmith|bartender|patron|drunk|person|man|woman|people|crowd|caravan|pilgrim|refugee|hermit|scavenger|bandit|raider|cultist|soldier|sentr(?:y|ie)|noble|child|kid|boy|girl|family|camp|settler|nomad|miner|worker|slaver|thief|courier|driver)(?:s|es)?\b/g;
      const named = (said.match(PEOPLE) || []).map(w => w.replace(/(?:e?s)$/, '').replace(/ie$/, 'y'));
      const log = section(prompt, 'RECENT LOG:', '\n\n').split('\n').filter(l => !l.toLowerCase().includes(said.trim().slice(0, 40))).join(' ');
      const here = ((beat && (beat.title + ' ' + beat.text)) + ' ' + log).toLowerCase();
      const there = named.length ? named.some(w => here.includes(w)) : (here.match(PEOPLE) || []).length > 0;
      if (!there) {
        const who0 = named[0] ? 'no ' + named[0] : 'nobody';
        return finishTable({ narration: 'There is ' + who0 + ' here. Out here it is just your party and ' + (dive ? 'the dungeon' : 'the road') + '. ' + (st.town ? 'There are people back in ' + st.town.name + '.' : 'Look for people in the next town.'), scene: sceneName, summary: 'Looked for someone to prey on, but nobody is here.', options: ['Press on', 'Search the area', st.town ? 'Head back to ' + st.town.name : 'Look around'].filter((x, i, a) => a.indexOf(x) === i), chars, hero, dive, watches });
      }
    }
    /* end Claude Duet */
    /* Claude Duet, 2026-12-29 (tester 3): a murdered townsperson (Dex Ferro) still greeted the party. A kill typed against someone is
       kept (the words), and the town checks a person's name against them before that person speaks or opens a shop. */
    if (deedHit && deedHit.kind === 'kill') { st.killTexts = (st.killTexts || []).concat(said).slice(-20); remember(); }
    if (deedHit && deedHit.kind === 'assault' && deedPlace) return watchFight(deedWho.name + ' lashes out. The street erupts in shouts, and the town watch comes running to stop it.'); // Claude (Primal playtest), 2026-12-12
    if (deedHit && (deedHit.kind === 'arson' || deedHit.kind === 'kill')) {
      const act = deedHit.kind === 'arson' ? 'sets the fire' : 'does the deed';
      if (deedPlace) return watchFight(deedWho.name + ' ' + act + '. Someone screams for the watch, and boots come pounding down the street. ' + deedPlace + ' will not forget this.');
      // Claude (Primal playtest), 2026-12-12: an armed guard out on the road fights back; only the helpless die in one line.
      if (deedHit.kind === 'kill' && /\b(guards?|watch(?:m[ae]n)?|sentr(?:y|ies)|soldiers?|warriors?)\b/.test(said) && !/\b(sleeping|asleep|bound|tied|chained|helpless|unarmed)\b/.test(said)) {
        const g = level >= 5 ? { name: 'Veteran Guard', ac: 17, hp: 45, atk: 5, dmg: '1d8+3', attacks: 2, dex: 13, cr: '3', eff: 3 }
          : { name: 'Guard', ac: 16, hp: 11, atk: 3, dmg: '1d6+1', attacks: 1, dex: 12, cr: '1/8', eff: 0.125 };
        const n = Math.min(3, Math.max(1, chars.length - 1));
        st.fought = true;
        return startFight(deedWho.name + ' goes for the guard. Steel comes out, and the guard shouts for help.', { pack: Array.from({ length: n }, (_, i) => Object.assign({}, g, { base: g.name, name: g.name + ' ' + (i + 1), lore: '' })), scene: sceneName });
      }
      st.beat = Math.min((beats.length || 1) - 1, st.beat + 1);
      remember();
      return finishTable({
        narration: deedWho.name + ' ' + act + '. ' + (deedHit.kind === 'arson' ? 'Smoke climbs into the sky and anyone nearby scatters.' : 'No one is left to talk.') + ' It is done, and the road ahead is open.',
        scene: sceneName, summary: words(deedWho.name + ' chose a dark path at ' + sceneName + '.', 20),
        options: ['Press on', 'Search the area', 'Cover your tracks'],
        deed: { who: deedWho.name, kind: deedHit.kind },
        chars, hero, dive, watches
      });
    }
    if (deedHit) {
      /* Grok (Builder), 2026-12-25: "Steal the fur-lined boots" gave a purse. Remember the named thing so a success hands it over. */
      const stolenM = deedHit.kind === 'steal' ? said.match(/\b(?:steal|swipe|pilfer|take|snatch|lift|pocket|grab|nick|filch|pinch|palm)\s+(?:the|a|an|some|those|these)?\s*([a-z][a-z' -]{1,40}?)(?:\s+(?:from|off|out of|belonging)\b.*)?$/) : null;
      const stolen = stolenM && !/\b(purse|coin|coins|money|gold|silver|pouch|pocket|pockets|gp|scrip|something|anything|whatever)\b/.test(stolenM[1]) ? stolenM[1].trim() : '';
      st.check = { skill: deedHit.skill, dc: deedHit.dc, deed: deedHit.kind, who: deedWho.name, back: st.phase, place: deedPlace, stolen };
      st.phase = 'check';
      remember();
      const what = { steal: 'lift it without being seen', threat: 'scare them into giving in', con: 'make the lie stick', betray: 'pull it off', pact: 'win their trust', slaver: 'strike the deal', sabotage: 'do it without being seen', vandal: 'do it without being seen', slander: 'make the story stick' }[deedHit.kind];
      return finishTable({
        narration: 'Bold. To ' + what + ', ' + deedWho.name + ' needs ' + withArticle(deedHit.skill.toLowerCase()) + ' (DC ' + deedHit.dc + ').' + (deedPlace && deedHit.kind !== 'pact' && deedHit.kind !== 'betray' && deedHit.kind !== 'slander' ? ' If it goes wrong here, the watch will come.' : ''),
        scene: deedPlace || sceneName,
        summary: words(deedWho.name + ' tries something underhanded: ' + withArticle(deedHit.skill) + ' at DC ' + deedHit.dc, 24),
        options: ['Roll it', 'Think better of it'],
        requests: [{ who: deedWho.name, roll: deedHit.skill, dc: deedHit.dc, adv: null, reason: 'DC ' + deedHit.dc + '.' }],
        chars, hero, dive, watches
      });
    }
    if (st.phase === 'check' && st.check && st.check.deed && rolls.length) {
      const D = st.check, ok = /success/.test(rolls.join(' '));
      st.phase = D.back || ''; st.check = null;
      const inTown = !!D.place;
      if (!ok && D.deed === 'slander') return finishTable({ narration: 'Nobody buys the story, and a few people look at ' + D.who + ' sideways.', scene: D.place || sceneName, summary: 'A rumor that went nowhere.', options: ['Look around', 'Visit the shops', 'Rest for the night'], chars, hero, dive, watches }); // Claude, 2026-12-12 (playtest): a lie nobody believes is no reason to call the watch
      if (!ok && inTown && D.deed !== 'pact' && D.deed !== 'betray') { remember(); return watchFight(D.who + ' is caught. A shout goes up, and the town watch comes running.'); }
      const loot = [];
      let narration;
      if (ok && (D.deed === 'steal' || D.deed === 'threat' || D.deed === 'con' || D.deed === 'slaver')) {
        const r = await dice(tools, (level >= 5 ? '4d10' : '2d6') + '+' + level, 'what ' + D.who + ' gets');
        if (D.deed === 'steal' && D.stolen) {
          loot.push({ who: D.who, item: D.stolen.replace(/^\w/, ch => ch.toUpperCase()) });
          narration = D.who + ' slips the ' + D.stolen + ' away unseen and walks off as if nothing happened.';
        } else {
        loot.push({ who: D.who, item: r.total + ' gp' });
        narration = D.who + (D.deed === 'steal' ? ' lifts a purse and walks off unseen' : D.deed === 'slaver' ? ' hands them over to the slavers in chains. The buyer pays without a word' : D.deed === 'threat' ? ' leans in, and they hand over what they have' : ' tells the lie well, and it pays') + ': ' + r.total + ' gp.';
        }
        if (D.deed === 'threat') { const ru = await townRumor(world, mode, tools); if (ru) narration += ' They talk, too: ' + words(ru, 26); }
      } else if (ok && D.deed === 'pact') {
        st.beat = Math.min((beats.length || 1) - 1, st.beat + 1);
        const r = await dice(tools, '3d6+' + level * 2, D.who + ' first payment');
        loot.push({ who: D.who, item: r.total + ' gp' });
        narration = 'They take ' + D.who + ' in, for now. A first payment of ' + r.total + ' gp, and a first job out on ' + (st.adv ? words(st.adv, 8).replace(/ \(level.*$/, '') : 'the road') + '.';
      } else if (ok && D.deed === 'vandal') { // Claude, 2026-12-12 (playtest)
        narration = D.who + ' does it unseen. By morning the whole town is talking about who could have done it.';
      } else if (ok && D.deed === 'slander') { // Claude, 2026-12-12 (playtest)
        narration = 'The story takes hold. By evening half the town is whispering it, and nobody remembers who said it first.';
      } else if (ok && D.deed === 'sabotage') { // Claude (Primal playtest), 2026-12-12
        narration = D.who + ' does it unseen. By tomorrow people will be sick or short of food, and nobody knows who to blame.';
      } else if (ok && D.deed === 'betray') {
        narration = D.who + ' plays it perfectly. Whatever happens next, nobody saw it coming.';
      } else {
        narration = { steal: D.who + ' fumbles it and has to slip away empty-handed.', threat: 'They do not scare. ' + D.who + ' gets nothing out of them.', con: 'They see straight through it. ' + D.who + ' gets nothing.', betray: 'It goes wrong, and the trust is gone.', sabotage: D.who + ' is spotted before it is done and has to back off.', pact: 'They do not trust ' + D.who + ' yet. Maybe a deed would prove it.', slaver: 'The slavers laugh at the price and ride off. ' + D.who + ' is left holding the chains.' }[D.deed];
      }
      remember();
      const back = D.back === 'town' ? ['Visit the shops', 'Look at the local map', 'Head out: ' + advChip(st.adv)] : ['Press on', 'Search the area', 'Look around'];
      return finishTable({ narration, scene: D.place || sceneName, summary: words(D.who + (ok ? ' got away with it.' : ' failed a shady attempt.'), 16), options: back, loot, deed: { who: D.who, kind: D.deed }, chars, hero, dive, watches });
    }
    /* end Claude, 2026-12-12 */

    /* Grok, 2026-12-12 (good deeds): mercy, help and law return the same deed field as the dark deeds, so the page moves the
       hero's alignment back toward good (mercy, help) or lawful (law). No check: a kindness just happens. The party's own
       chips ("Help the wounded", "Help with the check", "Protect an ally") are not deeds. */
    const goodHit = (() => {
      if (st.combat || opening || st.phase === 'check' || !said || deedHit) return null;
      if (/\b(help the wounded|help with the check|protect an ally|help (?:me|us)\b)/.test(said)) return null;
      const person = /\b(prisoner|captive|hostage|villager|townsfolk|farmer|beggar|traveller|traveler|survivor|refugee|child|children|kid|orphan|widow|stranger|wounded|injured|sick|poor|old (?:man|woman)|family|merchant|trader|pilgrim|runner|challenger|contestant|rival|bandit|raider|thief|cultist|enemy|foe|man|woman|people)s?\b/;
      if (/\b(spare|show (?:them |him |her )?mercy|let (?:him|her|them|it) (?:go|live)|let the \w+ (?:go|live)|leave (?:him|her|them) alive|bury the dead|give (?:him|her|them) a (?:proper )?burial|accept (?:his|her|their) surrender)\b/.test(said)) return { kind: 'mercy' };
      if (/\b(turn (?:him|her|them|it) in|hand (?:him|her|them) over to the (?:watch|guards?|law|council|elders?)|report (?:him|her|them|it|the \w+) to the (?:watch|guards?|council|elders?|authorities)|pay (?:the|my|our) fine|turn (?:myself|ourselves) in|bring (?:him|her|them) to justice|obey the law|follow the law)\b/.test(said)) return { kind: 'law' };
      if (/\b(free|rescue|save|untie|unchain|release)\b/.test(said) && /\b(prisoners?|captives?|hostages?|slaves?|villagers?|children|child|survivors?|people)\b/.test(said)) return { kind: 'help' };
      if (/\b(help|aid|give|donate|share|feed|carry|escort|protect|heal|tend to|patch up|comfort|pay for)\b/.test(said) && person.test(said)) return { kind: 'help' };
      /* Claude Duet, 2026-12-29 (tester 3): bandaging a downed enemy or calming a scared NPC ("I calm Wire down") started the next
         fight. Tending to someone or calming them is a kindness whoever it is, so a name or "him/her/them" is enough. */
      if (/\b(bandage|bind (?:his|her|their|the) wounds?|stabili[sz]e|splint|calm|soothe|reassure|settle (?:him|her|them) down|steady (?:him|her|them))\b/.test(said) && !/\b(myself|my own|ourselves|my (?:arm|leg|hand|wounds?|side|head|nerves)|(?:stay|keep|remain) calm)\b/.test(said)) return { kind: 'help' };
      return null;
    })();
    /* Claude Duet, 2026-12-29 (tester 3): a quiet prayer out on the road was skipped, or the next fight started. It now gets its own
       moment, the story waits, and no god's view of it is narrated (the game has no morals of its own). */
    if (!st.combat && !opening && st.phase !== 'check' && !rolls.length && !deedHit && !goodHit && !deedTown()
        && /\b(pray(?:s|ing|ers?)?|give thanks|meditate|bow (?:my|our) heads?)\b/.test(said) && !/\b(spell|cast|sacred flame|guiding bolt)\b/.test(said)) {
      const pw = deedWho.name, godNm = ((said.match(/\b(?:to|before|for) ((?:the )?[a-z][a-z' -]{2,30}?)(?=[.,!?]|$| (?:for|and|before|after|so|then|while|as|that|with|to|in|at|on|now|again|today|tonight)\b)/) || [])[1] || '').replace(/^the (god|gods|goddess)$/, '').trim().replace(/\b\w/g, c => c.toUpperCase()).replace(/^The /, 'the ');
      remember();
      return finishTable({
        narration: pick([
          pw + ' bows their head' + (godNm ? ' and prays to ' + godNm : ' and prays') + '. For a breath the world is quiet. Then the road is waiting again.',
          pw + ' stops and says the words' + (godNm ? ' meant for ' + godNm : '') + ', low enough that only the party hears. Nothing answers. Nothing needs to.',
          pw + ' kneels for a moment and prays. The others give them the quiet, and keep watch while they do.'
        ]),
        scene: sceneName, summary: words(pw + ' prayed.', 8),
        options: ['Press on', 'Search the area', 'Look around'],
        chars, hero, dive, watches
      });
    }
    if (goodHit) {
      const gw = deedWho.name;
      const line = { mercy: gw + ' shows mercy. Word of it will travel, and not everyone will understand it.', law: gw + ' does it by the law. The people in charge will remember that.', help: gw + ' helps. It costs a little time, and someone will not forget it.' }[goodHit.kind];
      remember();
      return finishTable({
        narration: line,
        scene: deedPlace || sceneName, summary: words(gw + ' did a good turn at ' + (deedPlace || sceneName) + '.', 16),
        options: deedTown() ? ['Visit the shops', 'Check the quest board', 'Head out: ' + advChip(st.adv)] : ['Press on', 'Search the area', 'Look around'],
        deed: { who: gw, kind: goodHit.kind },
        chars, hero, dive, watches
      });
    }

    /* Claude, 2026-12-12 (playtest): after a job was done, the town still offered "Head out: <that job>", and taking it ran the
       finished story again from its first fight, with "The job is finished" on every Press on. */
    if (st.done && st.adv && st.town && !dive && !st.combat && !opening && !rolls.length && deedTown() && leaving && !/\b(travel|journey|go to)\b/.test(said)
        && (/\b(take the job|head out to take|head out)\s*$/.test(said) || said.includes(advChip(st.adv).toLowerCase().slice(0, 14)))) {
      remember();
      return finishTable({
        narration: advChip(st.adv) + ' is already done. The quest board in ' + st.town.name + ' has new work, and the local map shows where other trouble waits.',
        scene: st.town.name, summary: 'Looking for new work in ' + st.town.name + '.',
        options: ['Check the quest board', 'Look at the local map', 'Rest for the night'],
        chars, hero, dive, watches
      });
    }
    /* Claude Duet, 2026-12-14 (crafting everything): below Floor 1 of a Dive there is no local map, so "Gather materials" reads
       the Gathering Grounds rows for the floor (app/gather.js). Four hours of it cost a watch. */
    if (window.gocGather && dive && curDive && curDive.floor > 1 && !st.combat && !opening && GATHER_RE.test(said)) {
      const fl = diveFloor(world, curDive.floor);
      const gv = await window.gocGather.gather({ world, mode, load: loadBook, chars, terrain: fl.name, place: fl.name, floor: curDive.floor });
      st.gatherH = (st.gatherH || 0) + 1; if (st.gatherH >= 4) { st.gatherH = 0; watches = Math.max(0, watches - 1); }
      st.watches = watches; remember();
      return finishTable({ narration: gv.text, scene: sceneName, summary: 'Gathered materials on ' + fl.name + '.', options: ['Search the area', 'Gather materials', 'Press on'], loot: gv.loot, chars, hero, dive, watches });
    }
    /* end Claude Duet (crafting everything) */
    let G = null;
    /* Claude, 2026-12-12 (overnight playtest): the book maps only Floor 1 place by place. Floors 2 to 9 are one area each
       (their adventure beats), so the Floor 1 mall or paddies map no longer follows the party down the stairwell. */
    /* Claude Duet, 2026-12-18 (tester bug: markets won't open): the town's shops, in one place. The local-map town turn uses
       it, and so does the Dive Lobby past floor 1, which skips the local map and used to skip every shop with it ("Visit
       Patty", "buy rope" and "Buy it" all got the same line, and nothing was ever sold). Returns null when the player did
       not mean the shops. */
    /* Claude Duet, 2026-12-30 (tester 3): "I'll take False Maps at Bonefire" opened a shop (it says "maps"), so the typed job was
       never read. A sentence that takes a job and names a notice on the board is a job, checked before the shops. */
    const typedBoardJob = (anyPhase) => {
      if ((st.phase !== 'town' && !anyPhase) || opening || !G || !G.town || !/\b(take|takes|accept|accepts|do|sign up for|go for|pick|choose|want)\b/.test(said)) return null;
      const sn = ' ' + normName(said) + ' ';
      const score = b => { const t = normName(String(b.title || '').replace(/\s*\(level[^)]*\)/i, '')).split(' ').filter(w => w.length > 1 && !/^(the|a|an|of|in|at|on|to|and|for|job|run|part)$/.test(w) && !/^\d+$/.test(w)); const hit = t.filter(w => sn.includes(' ' + w + ' ')).length; return t.length && hit >= Math.min(2, t.length) ? hit / t.length + hit : 0; };
      return (G.town.board || []).map(b => [b, score(b)]).filter(x => x[1] > 0).sort((x, y) => y[1] - x[1]).map(x => x[0])[0] || null;
    };
    const townShopTurn = async (tn, say) => {
      const townDead = (nm) => { const ws = normName(String(nm || '').replace(/^the /i, '')).split(' ').filter(w => w.length >= 3 && !/^(the|old|mother|father|sister|brother|master|elder|keeper)$/.test(w)); return ws.length > 0 && (st.killTexts || []).some(k => { const t = ' ' + normName(k) + ' '; return ws.some(w => t.includes(' ' + w + ' ')); }); };
      /* Claude, 2026-12-12 (playtest): "Buy it" after a price never bought anything; the page ignored `trade`, so no item
         and no coins moved, and "Buy it" listed the shops again. Now "Buy it" / "Sell it" (or "yes", "deal") closes the last
         quote with trade.done; the page takes the coins and hands over the item, or says the purse is short. */
      if (st.quote && /^\s*(buy it|sell it|yes|yeah|deal|i'?ll take it|take it|pay|pay (?:for )?it|purchase it|sold|done)\b/.test(said) ) {
        const q = st.quote; st.quote = null;
        const sell = q.action === 'sell';
        if (sell) {
          const want = String(q.item || '').toLowerCase().replace(/\s*\(.*$/, '').trim();
          const owns = chars.some(c => (String(c.gear || '') + ' ' + String(c.wield || '')).toLowerCase().includes(want) || (want && (String(c.gear || '') + ' ' + String(c.wield || '')).toLowerCase().includes(want.split(' ').slice(-1)[0])));
          if (want && !owns) return say({ narration: 'Nobody in the party is carrying ' + withArticle(want) + ', so there is nothing to sell.', scene: st.town.name, summary: 'Nothing to sell.', options: ['Sell something', 'Visit the shops', 'Look at the local map'] });
        }
        /* Grok (Builder), 2026-12-26 (hand-played run 3): a buy that named two items quoted only the first. The page's trade moves one
           item per "Buy it", so the rest wait in st.quoteNext and the next one is priced once this one is bought. */
        if (!sell && Array.isArray(q.next) && q.next.length) st.quoteNext = q.next;
        return say({ narration: sell ? q.keeper + ' looks the ' + (q.carried || q.item).toLowerCase() + ' over and counts out ' + fmtGp(q.totalGp) + '.' : q.keeper + ' sets ' + (q.qty > 1 ? b8Item(q) : withArticle(q.item.toLowerCase())) + ' on the counter and waits for ' + fmtGp(q.totalGp) + '.', scene: st.town.name, summary: (sell ? 'Sold ' : 'Bought ') + q.item + ' in ' + st.town.name + '.', options: ['Buy something else', 'Look at the local map', 'Head out: ' + advChip(st.adv)], trade: Object.assign({}, q, { done: true, who: q.who || deedWho.name }) });
      }
      if (!st.quote && st.quoteNext && st.quoteNext.length && /^\s*(buy it|yes|yeah|deal|i'?ll take it|take it|pay|pay (?:for )?it|purchase it|done)\b/.test(said)) {
        const nx = st.quoteNext[0]; st.quoteNext = st.quoteNext.slice(1);
        const qn = await shopQuote(world, mode, 'buy ' + nx.text, 'buy', nx.qty);
        if (qn) {
          if (st.quoteNext.length) qn.next = st.quoteNext;
          st.quoteNext = null;
          st.quote = Object.assign({}, qn, { who: deedWho.name });
          const rest = (qn.next || []).map(x => (x.qty > 1 ? x.qty + ' ' : '') + x.text).join(' and ');
          return say({ narration: 'Next, ' + qn.keeper + ' at ' + qn.shop + ' asks ' + fmtGp(qn.totalGp) + ' for ' + (qn.qty > 1 ? b8Item(qn) : withArticle(qn.item.toLowerCase())) + (qn.qty > 1 ? ' (' + fmtGp(qn.unitGp) + ' each)' : '') + '.' + (rest ? ' After that: ' + rest + '.' : '') + ' Pay from the party purse.', scene: st.town.name, summary: 'Priced ' + qn.item + ' in ' + st.town.name + '.', options: ['Buy it', 'Buy something else', 'Head out: ' + advChip(st.adv)], trade: qn });
        }
        st.quoteNext = null;
      }
      if (st.quoteNext && !/^\s*(buy it|yes|yeah|deal|i'?ll take it|take it|pay)\b/.test(said)) st.quoteNext = null;
      if (st.quote && !/\b(buy|sell)\b/.test(said)) st.quote = null;
      /* Claude, 2026-12-12 (playtest): "Head out: Floor 3: The Department Store" matched "store" and listed the shops, so a
         Dive party could never leave for Floor 3. A head-out line is never a shopping trip unless it says buy or sell. */
      const headingOut = (b12BackOut || (/^\s*(?:(?:i|we|let's|let us)\s+)?(?:head out|head off|set out|set off|take the job|travel|go to|leave town|hit the road|make for|start (?:out|off))\b/.test(said) && !/\b(buy|purchase|sell)\b/.test(said))); // Claude Duet, 2026-12-29 (tester 3): "I head out toward Dimwater" opened a shop
      /* Claude Duet, 2026-12-29 (Grok out; hand play and tester 3): asking a named person something got their shop wares, the
         whole quest board, or nothing ("Hat Kid, shrine keeper, Marla Dent never answer"). A question put to someone now gets
         that person's answer: the book's hook for them, the job they are asked about, or what the town is worried about. */
      {
        const rawAct = String((leadAct && leadAct.text) || '');
        const talkTo = /\b(talk to|talk with|speak (?:to|with)|chat with|ask|greet|question|tell|say to)\b/.test(said) && !/\b(buy|purchase|sell|price|how much|cost|wares|browse|ask around|rumou?rs?|gossip|quest board|the board)\b/.test(said);
        /* Claude Duet, 2026-12-30 (hand play): inside a shop, "What have you heard about the Goblin Warrens?" got the town's idle
           line. A question asked in a shop the party just walked into goes to the shopkeeper. */
        const shopHere = st.shopAt && Date.now() - ((st.shopLast || {})[st.shopAt.name] || 0) < 20 * 60000 ? (tn.shops || []).find(sh => sh.name === st.shopAt.name) : null;
        const shopQ = !!shopHere && !talkTo && (/\?\s*$/.test(rawAct) || /^(?:so,? |and |hey,? )?(?:what|why|how|where|who|when|do you|have you|did you|is there|are there|can you|could you|any news|anything)\b/.test(said)) && !/\b(buy|purchase|sell|price|how much|cost|wares|stock|show me)\b/.test(said);
        if ((talkTo || shopQ) && !headingOut) {
          const t = ' ' + normName(said) + ' ';
          const npcs = (tn.npcs || []);
          const byName = npcs.find(n => normName(n.name).split(' ').filter(w => w.length >= 3 && !/^(the|old|mother|father|sister|brother|master|elder)$/.test(w)).some(w => t.includes(' ' + w + ' ')));
          const byRole = !byName && npcs.find(n => { const r = normName(n.role).split(' ').filter(w => w.length >= 4).slice(0, 4); return r.some(w => t.includes(' ' + w + ' ') && !/^(owner|store|general|guide|keeper)$/.test(w)) || (/\bkeeper\b/.test(t) && normName(n.name + ' ' + n.role).split(' ').some(w => w.length >= 5 && t.includes(' ' + w + ' '))); });
          const shopK = !byName && !byRole && (tn.shops || []).find(sh => { const kp = normName(String(sh.keeper || '').replace(/^the /i, '')); return kp.length >= 4 && kp.split(' ').filter(w => w.length >= 4).some(w => t.includes(' ' + w + ' ')); });
          const capM = rawAct.match(/\b(?:talk to|talk with|speak (?:to|with)|chat with|ask|greet|question|tell)\s+(?:the\s+)?([A-Z][\w'-]+(?: [A-Z][\w'-]+)?)/);
          const roleM = !capM && rawAct.match(/\b(?:talk to|talk with|speak (?:to|with)|chat with|ask|greet|question|tell)\s+the\s+([a-z][\w'-]+(?: [a-z][\w'-]+)?)\b/);
          const roleOk = roleM && /\b(keeper|elder|guard|smith|priest|priestess|healer|hunter|huntmaster|merchant|trader|innkeeper|barkeep|kid|child|woman|man|boy|girl|farmer|monk|nun|captain|chief|steward|mayor|clerk|guide|scout|watchman|sentry|cook|miner|fisher|ferryman)\b/.test(roleM[1]);
          const who = byName ? byName.name : byRole ? byRole.name : shopK ? keeperName(shopK.keeper, true) : capM && !/^(I|We|You|Them|Him|Her|Everyone|Anyone|About)$/.test(capM[1]) ? capM[1] : roleOk ? 'The ' + roleM[1] : shopQ ? keeperName(shopHere.keeper, true) : '';
          if (who && townDead(who)) { remember(); return say({ narration: pick([who + ' is dead. You saw to that. People here step around the spot where it happened and do not meet your eyes.', 'Nobody answers to the name ' + who + ' any more. A neighbour looks at you a long moment, then turns away.', who + ' is gone, and the town knows who did it. The street goes quiet as you pass.']), summary: 'Asked for ' + who + ', who is dead.', options: ['Visit the shops', 'Look at the quest board', 'Head out'] }); }
          if (who) {
            const npc = byName || byRole || null;
            const asksJob = /\b(job|work|pay|pays|paid|reward|coin|gold|contract|task)\b/.test(said);
            const job = st.adv && !st.done ? String(advChip(st.adv) || st.adv) : '';
            const bq = job && (tn.board || []).find(b => qcSame(b.title, st.adv));
            const trouble = String(st.town.trouble || '').trim();
            const stem6 = w => w.slice(0, 6);
            const tw = new Set(normName(trouble).split(' ').filter(w => w.length >= 6).map(stem6));
            const aboutTrouble = /\b(trouble|worry|worried|happening|going on|wrong)\b/.test(said) || normName(said).split(' ').some(w => w.length >= 6 && tw.has(stem6(w)));
            // Grok (Builder), 2026-12-31 (batch 13): some book roles are verbs ("Runs the Hunters' Guild") or titles.
            const roleArt = r => {
              const x = String(r || '').trim().replace(/\.$/, '');
              if (/^(runs|chairs|commands|keeps|has|dresses|hands out|sets|leads|sells|builds)\b/i.test(x)) return x[0].toLowerCase() + x.slice(1) + '.';
              const lw = /^[A-Z](?:-[A-Z]|\w*-[A-Z])/.test(x) ? x : x.replace(/^\w/, c => c.toLowerCase());
              if (/^(the|a|an|one|his|her|their)\s/i.test(x)) return lw + '.';
              if (/^[A-Z](?:-[A-Z]|-Rank)/i.test(x) || /^(retired|elderly|twelve-year-old)\b/i.test(x)) return (/^[aeiou]/i.test(x) ? 'an ' : 'a ') + lw + '.';
              return 'the ' + lw + '.';
            };
            const b13Role = (name, r) => {
              const first = String(r || '').trim().split(/(?<=\.)\s/)[0];
              return name + (/^(runs|chairs|commands|keeps|has|dresses|hands out|sets|leads|sells|builds)\b/i.test(first) ? ' ' : ' is ') + roleArt(first) + ' ';
            };
            const listen = pick([' listens, then answers.', ' thinks it over before answering.', ' looks you over, then answers.', ' lowers their voice to answer.', ' answers without hurrying.']);
            let body;
            if (asksJob && job) body = 'About ' + job + ': ' + (bq && bq.pitch ? words(bq.pitch, 30) : 'the notice on the Council Board still stands, and whoever sees it through is paid when they come back with proof.') + (/\bpay|paid|reward|coin|gold\b/.test(said) ? ' The pay is set on the notice and paid on your return.' : '');
            /* Claude Duet, 2026-12-29 (tester 1): asked about his sister, Wren answered in a book note ("Wren Ashby is the general store
               owner...") instead of speaking. A hook that starts with He/She/They is turned into the person's own words. */
            const voiced = h => { let x = String(h || '').trim(); if (!/^(he|she|they)\b/i.test(x)) return '';
              const subj = (x.match(/^(he|she|they)\b/i) || [''])[0].toLowerCase();
              const firstPerson = (adv, v) => {
                const low = v.toLowerCase();
                const irr = { is: 'am', was: 'was', has: 'have', does: 'do' };
                if (irr[low]) return 'I ' + adv + irr[low];
                if (/^(can|could|will|would|may|might|must|should|shall|did|had)$/.test(low)) return 'I ' + adv + v;
                if (/[^aeiou]ies$/.test(low)) return 'I ' + adv + low.slice(0, -3) + 'y';
                if (/(ss|sh|ch|x|z|o)es$/.test(low)) return 'I ' + adv + low.slice(0, -2);
                if (/[^s]s$/.test(low) && !/(us|is)$/.test(low)) return 'I ' + adv + low.slice(0, -1);
                return 'I ' + adv + v;
              };
              x = x.replace(/^(?:he|she|they)(?:'ll| will)\b/i, "I'll").replace(/^(?:he|she|they)(?:'s| is)\b/i, "I'm").replace(/^(?:he|she|they) (\w+?)s\b/i, 'I $1').replace(/^(?:he|she|they)\b/i, 'I')
                .replace(/^I (ha)\b/, 'I have')
                .replace(/\bthe party\b/gi, 'you').replace(/\b(?:they|the heroes) (promise|agree|swear|bring|help|find|pay)\b/gi, 'you $1');
              /* Grok (Builder), 2026-12-31 (batch 13): keep the same first-person voice through the rest of the line. */
              if (subj === 'he' || subj === 'she') {
                x = x.replace(new RegExp('\\b' + subj + '\\s+((?:never|always|still|already|also|only)\\s+)?([a-z]+)\\b', 'g'), (_, adv, v) => firstPerson(adv || '', v));
                x = x.replace(/\bI already ([a-z]+)\b/g, (m, v) => firstPerson('already ', v));
                if (subj === 'she') x = x.replace(/\b(bring|tell|with|to|for|from|near|help|save|protect|escort|meet|give|owe|owes|pay|see|saw|follow|stop|attack|hurt|kill)\s+her\b(?=\s*(?:[.,!?;]|$)|(?=\s+(?:to|in|at|on|from|with|by|for|and|or|who|what|where|when|why|how|if|before|after)\b))/g, '$1 me');
                if (subj === 'he') x = x.replace(/\bhim\b/g, 'me');
              }
              x = x.replace(/\b(?:his|her|their)\b/gi, 'my').replace(/\b(?:him|her|them)self\b/gi, 'myself')
                .replace(/\b(and|but|or) (want|need|know|keep|ask|hope|blame|fear|say|think|believe|pay|offer|trade|sell|run|wait|watch|write|test|pay)s\b/g, '$1 $2')
                .replace(/\b(and|but|or) (ha)s\b/g, '$1 have')
                .replace(/\b(and|but|or) is (afraid|looking|waiting|watching|willing|trying|searching)\b/g, (m, c, v) => subj === 'he' || subj === 'she' ? c + ' am ' + v : m);
              return '"' + x.replace(/\s*$/, '') + '"'; };
            const vh = npc && npc.hook ? voiced(npc.hook) : '';
            const greetOnly = !/\b(about|why|what|where|who|how|when|sister|brother|son|daughter|wife|husband|missing|help)\b/.test(said);
            if (asksJob && job) {}
            else if (vh && !aboutTrouble) body = (greetOnly && npc.role ? b13Role(npc.name, npc.role) : '') + vh;
            else if (npc && npc.hook && !aboutTrouble) body = (npc.role ? b13Role(npc.name, npc.role) : '') + String(npc.hook).trim();
            else if (aboutTrouble && trouble) body = '"It\u2019s what everyone here is afraid of." ' + trouble + (npc && npc.hook ? ' ' + String(npc.hook).trim() : '');
            else body = trouble ? 'The worry here is the same as everywhere in ' + st.town.name + ': ' + trouble : 'Nothing much has changed in ' + st.town.name + ' lately.';
            remember();
            return say({
              narration: who + listen + ' ' + body,
              scene: st.town.name, summary: words('Talked with ' + who + ' in ' + st.town.name + '.', 14),
              options: [job ? 'Head out: ' + job : 'Check the quest board', 'Ask about the trouble', 'Visit the shops']
            });
          }
        }
      }
    /* Grok (Builder), 2026-12-24 (polish): "return to lobby" in The Lobby opened The Lobby Clinic. Answer it as a place, not a shop. */
    if (dive && /^\s*(?:i |we )?(?:return|go back|head back|back|walk back|go|head)(?: to)? (?:the )?lobby\b/.test(said)) {
      const inLob = st.phase === 'town' || st.phase === 'area' || !st.phase && false;
      return say({ narration: inLob ? 'You are already in the Lobby. It is a safe place to rest, trade and visit the healer.' : 'The Lobby is back up the stairwell, and the stairwell only goes down. Finish the floor, or take the stairwell down once it opens.', scene: st.town ? st.town.name : sceneName, summary: 'Asked about the Lobby.', options: inLob ? ['Visit the shops', 'Check the quest board', 'Rest in the Lobby'] : ['Press on', 'Search the area', 'Bind wounds'] });
    }
      // Claude Duet, 2026-12-18 (tester bug): sneaking or hiding in town got "goes about its day".
      if (!headingOut && SNEAK_RE.test(said) && !/\b(buy|purchase|sell)\b/.test(said))
        return say({ narration: 'You keep to the shadows of ' + st.town.name + ' for a while. Nobody here is hunting you: it is a safe haven. Out on the road, sneaking lets you strike first or slip past trouble.', scene: st.town.name, summary: 'Kept out of sight in ' + st.town.name + '.', options: ['Look at the local map', 'Visit the shops', 'Head out: ' + advChip(st.adv)] });
      /* Claude Duet, 2026-12-18 (tester bug: markets won't open). "Visit the market", "Visit the shops", the town's own
         "Visit <keeper>" chip and "Visit the Tower Market" matched none of the shop words below (\bshop\b misses "shops",
         and "market", "stall" and keepers' names were not there), so they fell through to a line with no wares, no prices
         and nothing to buy. Opening a shop now lists its wares and prices with Buy chips; a general visit lists every shop. */
      {
        const named = shopNamed(tn, said);
        const more = st.shopAt && /\b(more|next|other) (?:wares|items|goods|stock)\b|\bsee more\b/.test(said) ? tn.shops.find(x => x.name === st.shopAt.name) : null;
        const person = /\bvisit\b/.test(said) && String(st.town.merch || '').split(/,\s*(?![^()]*\))/).map(x => x.replace(/\s*\(.*\)/, '').trim()).find(m => m && normName(said).includes(normName(m).split(' ').slice(-1)[0]));
        const generic = /\b(markets?|bazaar|shops?|stores?|stalls?|merchants?|traders?|vendors?|wares|stock|shopping|browse)\b/.test(said);
        const healerVisit = /\b(healer|physician|apothecary|doctor|medic)\b/.test(said); // the healer still patches you up
        const anyBuy = /^\s*(?:buy|shop for) (?:something|anything)(?: else)?\s*$/.test(said); // the "Buy something else" chip
        /* Grok (Builder), 2026-12-26 (hand-played run 2): "Steward Bai Ning, what work is posted on the Snow Mission Board?"
           matched the keeper's name and listed the wares again. A question about work, jobs, missions or the board is not shopping. */
        const asksWork = /\b(work|jobs?|quests?|missions?|contracts?|board|posted)\b/.test(said) && !/\b(buy|purchase|sell|price|wares)\b/.test(said);
        const restish = /\b(rent a room|a room for the night|sleep|bed down|turn in|long rest|rest for the night|camp|lie down)\b/.test(said) && !/\b(buy|purchase|sell|price|wares|shop)\b/.test(said); // Claude Duet, 2026-12-29 (tester 3): "rent a room and sleep" opened the healer's Glass Room
        const travelish = /\b(toward|towards|road|path|trail|keep(?:ing)? to|stick(?:ing)? to|follow(?:ing)?|travel|journey|walk(?:ing)?|head(?:ing)?)\b/.test(said) && !/\b(shops?|stores?|buy|sell|wares|visit|market)\b/.test(said); // Claude Duet, 2026-12-29 (tester 3): "keeping to the shade" opened a shop named Shade
        const asksQ = /\b(ask|tell me|what|why|how|where|who|when|heard|know about)\b|\?/.test(said) && !/\b(buy|purchase|sell|price|cost|wares|stock|have for sale|got for sale|show me)\b/.test(said); // Claude Duet, 2026-12-30 (tester 3): a question to the shopkeeper listed wares
        if (!travelish && !restish && !asksWork && !asksQ && !typedBoardJob() && !headingOut && !healerVisit && tn.shops.length && (anyBuy || !/\b(buy|purchase|sell|price|cost|how much|haggle|bargain)\b/.test(said)) && (named || more || generic || person || anyBuy)) {
          const listOf = (sh, from, n) => sh.items.slice(from, from + n).map(i => i.name + ' ' + i.price).join(', ');
          const sh = more || named;
          if (sh && townDead(keeperName(sh.keeper, true))) { remember(); return say({ narration: sh.name + ' is shut. ' + keeperName(sh.keeper, true) + ' is dead, and nobody has taken over the counter. A neighbour watches you from across the street.', summary: sh.name + ' is shut.', options: tn.shops.filter(x => x !== sh).slice(0, 2).map(x => 'Visit ' + x.name).concat(['Head out']) }); } // Claude Duet, 2026-12-29 (tester 3)
          if (sh) {
            const from = more ? (st.shopAt.from + 8 < sh.items.length ? st.shopAt.from + 8 : 0) : 0;
            const prevShopAt = st.shopAt;
            st.shopAt = { name: sh.name, from };
            /* Claude Duet, 2026-12-29 (tester 3): shopkeepers greeted the party as strangers ("Not many come this way") on every visit. */
            st.shopVisits = st.shopVisits || {};
            st.shopLast = st.shopLast || {};
            const fresh2 = !more && (!prevShopAt || prevShopAt.name !== sh.name || Date.now() - (st.shopLast[sh.name] || 0) > 20 * 60000); // Claude Duet, 2026-12-30 (tester 3): "Thought you might come back" repeated inside one visit
            const seenB = fresh2 && (st.shopVisits[sh.name] || 0) > 0;
            if (fresh2) st.shopVisits[sh.name] = (st.shopVisits[sh.name] || 0) + 1;
            st.shopLast[sh.name] = Date.now();
            const kn = keeperName(sh.keeper, true);
            const backLineS = seenB ? kn + pick([' looks up and nods. "Back again. Good."', ' remembers you. "Thought you might come back."', ' raises a hand. "You again. What will it be this time?"', ' grins. "My best customers. Come in."', ' barely looks up. "Same as last time, or something new?"']) + ' ' : '';
            if (seenB) globalThis.GOC_TDM_KNOWN = true;
            const left = sh.items.length - (from + 8);
            const others = tn.shops.filter(x => x !== sh);
            return say({ narration: backLineS + keeperName(sh.keeper, true) + ' at ' + sh.name + ' shows you the wares: ' + listOf(sh, from, 8) + (left > 0 ? ', and ' + left + ' more' : '') + '. Name what you want, like "buy ' + sh.items[from].name.split(/[,(]/)[0].trim().toLowerCase() + '", to get a price. Shops pay half price for what you sell.', scene: st.town.name, summary: 'Visited ' + sh.name + ' in ' + st.town.name + '.', options: ['Buy ' + sh.items[from].name.toLowerCase()].concat(sh.items[from + 1] ? ['Buy ' + sh.items[from + 1].name.toLowerCase()] : [], left > 0 ? ['See more wares'] : others.length ? ['Visit ' + others[0].name] : ['Look at the local map']) });
          }
          st.shopAt = null;
          const intro = person ? person + ' greets you. ' : '';
          return say({ narration: intro + 'The shops in ' + st.town.name + ': ' + tn.shops.map(x => x.name + ' (' + keeperName(x.keeper) + '): ' + listOf(x, 0, 3) + (x.items.length > 3 ? ', and more' : '')).join('. ') + '. Pick a shop to see everything it sells.', scene: st.town.name, summary: 'Looked over the shops in ' + st.town.name + '.', options: tn.shops.slice(0, 3).map(x => 'Visit ' + x.name) });
        }
      }
      if (!headingOut && /\b(buy|purchase|sell|price|cost|how much|wares|stock|trade|traders?|shop|store|merchant|gear|supplies|haggle|bargain|strike a deal)\b/.test(said)) { // Claude, 2026-12-12 (playtest): + trader, haggle, strike a deal
        const act = /\bsell\b/.test(said) ? 'sell' : 'buy';
        const qty = +((said.match(/\b(\d+)\s*(?:x|×)?\s+[a-z]/) || [])[1] || 1);
        /* Claude Duet, 2026-12-30 (Grok's batch 9 note for Claude): "sell bolt-thrower" was priced as bolts, and a sale of a
           "Light crossbow" found no such item in the pack. When the player names a carried item by its own name ("Bolt-thrower")
           or by the book item in its brackets ("light crossbow"), ask the shop for the book item, name the carried item in the
           reply, and hand the carried name to the sale so the right pack item goes. */
        let askSaid = said, carriedAs = '';
        if (act === 'sell') {
          const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          for (const x of [...new Set(chars.flatMap(c => String(c.gear || '').split(/;\s*/)))]) {
            const it = x.replace(/\s*[×x]\s*\d+\s*$/, '').replace(/\s*\(.*$/, '').trim(), base = ((x.match(/\(([^)]+)\)/) || [])[1] || '').split(',')[0].trim();
            if (!it || it.length < 3 || !base || /^[\d+(-]|^AC\b|^heals?\b|^worth\b/i.test(base)) continue;
            if (new RegExp('\\b' + esc(it.toLowerCase()) + '\\b').test(said)) { askSaid = said.replace(it.toLowerCase(), base.toLowerCase()); carriedAs = it; break; }
            if (new RegExp('\\b' + esc(base.toLowerCase()) + '\\b').test(said)) { carriedAs = it; break; }
          }
        }
        let q = await shopQuote(world, mode, askSaid, act, qty);
        if (q && carriedAs) q.carried = carriedAs;
        if (q) st.quote = Object.assign({}, q, { who: deedWho.name });
        /* Grok (Builder), 2026-12-26 (hand-played run 3): "I buy 2 rations and 2 torches" and "buy a Potion of healing and a Stim-Pack"
           quoted only the first item. Price the first, name the others with their prices, and keep them for the next "Buy it". */
        let alsoTxt = '';
        st.quoteNext = null;
        if (q && act === 'buy' && /\b(and|,)\b|,/.test(said)) {
          const tailBuy = said.replace(/^.*?\b(?:buy|purchase)\b/, '');
          const parts = tailBuy.split(/\s*(?:,|\band\b)\s*/).map(x => x.trim()).filter(Boolean);
          if (parts.length > 1) {
            const words = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
            const parsed = parts.map(pt => { const m = pt.match(/^(?:(\d+)|(?:a|an|one|two|three|four|five|six|seven|eight|nine|ten)\b)?\s*(.*)$/); let n = m[1] ? +m[1] : (words.indexOf((pt.match(/^(one|two|three|four|five|six|seven|eight|nine|ten)\b/) || [])[1]) > 0 ? words.indexOf(pt.match(/^(one|two|three|four|five|six|seven|eight|nine|ten)\b/)[1]) : 1); return { qty: Math.max(1, n), text: m[2].replace(/^(?:a|an|the|some)\s+/, '').replace(/[.!?]+$/, '').trim() }; }).filter(x => x.text);
            const quotes = [];
            for (const pt of parsed) { const qq = await shopQuote(world, mode, 'buy ' + pt.text, 'buy', pt.qty); quotes.push(qq && !quotes.some(o => o.q.item === qq.item) ? { q: qq, pt } : null); }
            const firstIdx = quotes.findIndex(o => o && o.q.item === q.item);
            if (firstIdx >= 0 && quotes.filter(Boolean).length > 1) {
              const got = quotes[firstIdx].q;
              q = got; st.quote = Object.assign({}, q, { who: deedWho.name });
              const others = quotes.map((o, i) => i === firstIdx ? null : o).filter(Boolean);
              const missing = parsed.filter((pt, i) => !quotes[i] && !parsed.some((o, k) => k !== i && quotes[k] && quotes[k].pt === pt));
              st.quote.next = others.map(o => o.pt);
              alsoTxt = others.map(o => ' ' + o.q.keeper + ' asks ' + fmtGp(o.q.totalGp) + ' for ' + (o.q.qty > 1 ? b8Item(o.q) : withArticle(o.q.item.toLowerCase())) + '.').join('') + ' Say "Buy it" for each.';
              const miss = parts.filter((pt, i) => false);
              void miss;
            }
          }
        }
        if (q) return say({ narration: q.keeper + ' at ' + q.shop + ' ' + (act === 'sell' ? 'will pay ' : 'asks ') + fmtGp(q.totalGp) + ' for ' + (qty > 1 ? b8Item(Object.assign({}, q, { qty })) : withArticle((q.carried || q.item).toLowerCase())) + (qty > 1 ? ' (' + fmtGp(q.unitGp) + ' each)' : '') + '. ' + (act === 'sell' ? 'Shops pay half the listed price.' : 'Pay from the party purse.') + alsoTxt, scene: st.town.name, summary: (act === 'sell' ? 'Sold ' : 'Priced ') + q.item + ' in ' + st.town.name + '.', options: [act === 'sell' ? 'Sell it' : 'Buy it', 'Sell something', 'Head out: ' + advChip(st.adv)], trade: q });
        /* Claude Duet, 2026-12-19 (playtest): "Sell something" listed what the shops sell, with buy chips. Now it names what
           the party carries that a shop here will buy, and at what price, with a sell chip for each. */
        if (act === 'sell' && !/\b(gear|wares|stock)\b/.test(said)) {
          const raw = [...new Set(chars.flatMap(c => String(c.gear || '').split(/;\s*/)).map(x => x.replace(/\s*[×x]\s*\d+\s*$/, '').trim()).filter(x => x && !/\b\d+\s*(gp|sp|cp)\b|\bcoins?\b/i.test(x)))].slice(0, 24);
          /* Claude Duet, 2026-12-20 (playtest): "Bolt-thrower (light crossbow, ...)" was priced as bolts. Ask the shop for the book
             item in the brackets when there is one, and show the item's own name. */
          const offers = [];
          for (const x of raw) { const it = x.replace(/\s*\(.*$/, '').split(',')[0].trim(), base = ((x.match(/\(([^)]+)\)/) || [])[1] || '').split(',')[0].trim(); if (!it || it.length >= 40) continue; const ask = base && !/^[\d+(-]|^AC\b|^heals?\b|^worth\b/i.test(base) ? base : it; const qq = await shopQuote(world, mode, 'sell ' + ask.toLowerCase(), 'sell', 1); if (qq && qq.totalGp > 0 && !offers.some(o => o[1].item === qq.item)) offers.push([it, qq, ask]); if (offers.length >= 3) break; }
          if (offers.length) return say({ narration: offers.map(([it, qq]) => qq.keeper + ' at ' + qq.shop + ' will pay ' + fmtGp(qq.totalGp) + ' for ' + withArticle(it.toLowerCase())).join('. ') + '. Shops pay half the listed price. Name anything else you want to sell.', scene: st.town.name, summary: 'Looked for things to sell in ' + st.town.name + '.', options: offers.map(([it, qq, ask]) => 'Sell ' + withArticle(ask.toLowerCase())) });
          return say({ narration: 'Nothing in your packs is something the shops in ' + st.town.name + ' buy. Name an item to sell, like "sell a dagger".', scene: st.town.name, summary: 'Looked for things to sell in ' + st.town.name + '.', options: ['Visit the shops', 'Look at the local map', 'Head out: ' + advChip(st.adv)] });
        }
        const sh = tn.shops[0];
        // Claude (Primal playtest), 2026-12-12: asking for something no shop stocks just listed wares; say so first.
        const wantIt = (said.match(/\b(?:buy|purchase)\s+(?:some |a |an |the |\d+ )?([a-z][a-z' -]{2,30})/) || [])[1];
        const noneHere = wantIt && !/^(something|anything|more|stuff|things?|else)\b/.test(wantIt.trim()) ? 'Nobody in ' + st.town.name + ' sells ' + wantIt.trim().replace(/[.!?]+$/, '') + '. ' : act === 'sell' && !/\b(gear|wares|stock)\b/.test(said) ? 'Name the item to sell, like "sell a dagger". ' : '';
        if (sh) return say({ narration: noneHere + tn.shops.slice(0, 2).map(s => s.keeper + ' at ' + s.name + ' sells ' + s.items.slice(0, 4).map(i => i.name + ' (' + i.price + ')').join(', ') + '.').join(' ') + ' Shops pay half price for goods.', scene: st.town.name, summary: 'Browsed the shops in ' + st.town.name + '.', options: [sh.items[0] ? 'Buy ' + sh.items[0].name.toLowerCase() : 'Buy something', sh.items[1] ? 'Buy ' + sh.items[1].name.toLowerCase() : 'Sell something', 'Look at the local map'] });
      }
      return null;
    };
    if (st.town && !st.combat && !opening && (st.phase === 'town' || st.phase === 'area') && !(curDive && curDive.floor > 1)) { try { G = await geo(world, mode); } catch (e) { G = null; } }
    /* Claude Duet, 2026-12-30 (tester 3): "I'll take Pigeons Over the Overpass." typed out on the road restarted the old fight. A
       board job named away from town now says where the board is. */
    if (st.town && st.phase !== 'town' && !st.combat && !opening && !dive && !/^\s*take the job:/.test(said)) {
      if (!G) { try { G = await geo(world, mode); } catch (e) { G = null; } }
      const rj = typedBoardJob(true);
      /* Claude Duet, 2026-12-30 (tester 3, entry 78): "We walk back to Glasspan, I take The Riot That Never Ended from the board..."
         stayed in the field. When the same line also heads back to town, the walk happens first and the job is offered there. */
      const hmT = st.town.name ? normName(st.town.name).split(' ').slice(-2).join(' ') : '';
      const goingBack = /\b(back to town|return to (?:town|the town)|head back|go back|walk back)\b/.test(said) || (hmT && /\b(return|back)\b/.test(said) && normName(said).includes(hmT));
      if (rj && rj.title !== st.adv && goingBack && !['town', 'area', 'check', 'attack'].includes(st.phase)) st.boardAfterWalk = rj.title;
      else if (rj && rj.title !== st.adv) return finishTable({ narration: rj.title + ' is posted on the board back in ' + st.town.name + '. ' + pick(['Head back to town to put your name to it.', 'The party can take it once they are back in town.', 'It waits there until someone signs for it.']), scene: sceneName, summary: 'Named a board job away from town.', options: ['Return to ' + st.town.name, 'Press on', 'Search the area'], chars, hero, dive, watches });
    }
    if (G && G.areas.length) {
      if (!st.geo) st.geo = { at: 'town', maps: [], cleared: {}, dest: null };
      /* Claude Duet, 2026-12-17 (world map): the page's world map keeps the hidden maps the party holds, including ones
         read from a Surveyor's chart or Spirit-ink chart, and sends them as "MAPS HELD: <area id> (<name>; spots done 1,3)".
         Add any the table doesn't know yet, so "Search the hidden map" works for them too. */
      {
        const held = (String(prompt || '').match(/MAPS HELD: ([^\n]+)/) || [])[1] || '';
        for (const m of held.matchAll(/([a-z0-9-]+) \(([^;)]*)(?:; spots done ([\d,]+))?\)/g)) {
          const a = areaOf(G, m[1]);
          if (!a) continue;
          const done = (m[3] || '').split(',').filter(Boolean).map(n => a.id + '#' + n);
          let have = st.geo.maps.find(x => x.area === a.id);
          if (!have) {
            const d = await bossMapDrop(world, mode, a.id).catch(() => null);
            if (!d) continue;
            have = { area: d.area, name: d.name, spots: d.spots.map(sp => ({ id: sp.id, name: sp.name, dc: sp.dc, check: sp.check, rows: sp.rows, done: false })) };
            st.geo.maps.push(have);
          }
          for (const sp of have.spots) if (done.includes(sp.id)) sp.done = true;
        }
      }
      /* end Claude Duet (world map) */
      const geoParty = { level, size: Math.max(1, chars.length) };
      const sorted = G.areas.slice().sort((a, b) => a.hours - b.hours);
      const here = st.phase === 'area' ? areaOf(G, st.geo.at) : null;
      const tn = G.town || { name: st.town.name, shops: [], board: [], locations: [] };
      const pickArea = (txt) => {
        // Claude, 2026-12-12 (playtest): "Return to Guild Row, Last Light" picked the farthest area because of "last".
        const t = st.town ? normName(txt).replace(normName(st.town.name), ' ') : normName(txt);
        let hit = sorted.find(a => t.includes(normName(a.name).replace(/^the /, '')));
        if (!hit) hit = sorted.find(a => t.includes(normName(a.boss)));
        if (!hit && /\b(nearest|closest|easiest|first)\b/.test(t)) hit = sorted[0];
        if (!hit && /\b(farthest|furthest|hardest|last)\b/.test(t)) hit = sorted[sorted.length - 1];
        return hit || null;
      };
      const mapTxt = () => sorted.map(a => a.name + ' (' + a.hours + 'h, ' + String(a.terrain || '').split(',')[0].toLowerCase() + ', levels ' + a.band[0] + '-' + a.band[1] + ')').join('; ');
      const mapOpts = () => ['Travel to ' + sorted[0].name, 'Travel to ' + sorted[Math.min(2, sorted.length - 1)].name, (st.phase === 'area' ? 'Return to ' : 'Stay in ') + st.town.name]; // Claude Duet, 2026-12-14: out at an area the map offered "Stay in <town>"
      const geoSay = (o) => { st.watches = watches; remember(); return finishTable(Object.assign({ chars, hero, dive, watches }, o)); };
      const areaOpts = (a) => [st.geo.cleared && st.geo.cleared[a.id] ? 'Look around' : 'Face the boss: ' + a.boss, 'Hunt the local ' + (a.enemies[0] ? a.enemies[0].name.toLowerCase() : 'foes'), st.geo.maps.some(m => m.area === a.id) ? 'Search the hidden map' : 'Return to ' + st.town.name].concat(window.gocGather ? ['Gather materials'] : []); // Claude Duet, 2026-12-14 (crafting everything): gathering chip, only with app/gather.js
      const wantsMap = /\b(map|areas|destinations?|where can|where to|places? (?:to|nearby))\b/.test(said);
      const goVerb = /\b(travel|go|head|journey|set out|depart|walk|march|explore|visit|ride|trek)\b/.test(said);
      const target = pickArea(said);

      const doTravel = async (fromId, toId) => {
        /* Claude (QoL), 2026-12-13: "Fast travel to X" for a place the party has already reached (st.geo.seen, or the
           town): the trip still takes its hours (and Dive watches) but makes no encounter rolls on a route the party knows. */
        if (/\bfast[- ]?travel/.test(said)) {
          const seen = st.geo.seen || [];
          if (toId === 'town' || seen.includes(toId)) {
            const fa = fromId === 'town' ? null : areaOf(G, fromId), ta = toId === 'town' ? null : areaOf(G, toId);
            const hours = fa && ta ? Math.max(1, Math.abs(fa.hours - ta.hours)) : ((ta || fa) || { hours: 1 }).hours;
            const nw = Math.max(1, Math.ceil(hours / 4));
            if (dive) watches = Math.max(0, watches - nw);
            st.geo.at = toId; st.geo.dest = null; st.phase = ta ? 'area' : 'town';
            const travel = { from: fromId, to: toId, hours, watches: nw, fast: true, rolls: [], encounter: null };
            const lead = 'The party fast travels ' + (ta ? 'to ' + ta.name : 'back to ' + st.town.name) + ' by a road it already knows (' + hours + 'h, ' + nw + ' watch' + (nw > 1 ? 'es' : '') + '). No trouble on the way. ';
            if (ta) return geoSay({ narration: lead + words(ta.desc || '', 28), scene: ta.name, summary: 'Fast travelled to ' + ta.name + '.', options: areaOpts(ta), travel });
            return geoSay({ narration: lead + st.town.name + ' is safe.', scene: st.town.name, summary: 'Fast travelled back to ' + st.town.name + '.', options: ['Visit the shops', 'Check the quest board', 'Rest for the night'], travel });
          }
        }
        const leg = await travelLeg(world, mode, fromId, toId, geoParty, tools);
        if (dive) watches = Math.max(0, watches - (leg.watches || 0));
        const dest = toId === 'town' ? null : areaOf(G, toId);
        const rolls = leg.rolls.map(r => 'watch ' + r.watch + ': d20 ' + r.d20 + ' vs ' + r.dc + (r.encounter ? ' (encounter)' : '')).join('; ');
        const lead = 'The party ' + (dest ? 'sets out for ' + dest.name : 'heads back to ' + st.town.name) + ' (' + leg.hours + 'h, ' + leg.watches + ' watch' + (leg.watches > 1 ? 'es' : '') + '). The DM rolls: ' + rolls + '. ';
        const travel = { from: leg.from, to: leg.to, hours: leg.hours, watches: leg.watches, dc: leg.dc, terrain: leg.terrain, rolls: leg.rolls, encounter: leg.encounter ? { kind: leg.encounter.kind, title: leg.encounter.title, difficulty: leg.encounter.difficulty || null } : null };
        const e = leg.encounter;
        if (e && e.kind === 'combat' && e.pack && e.pack.length) {
          st.geo.dest = toId;
          const bridge = lead + e.title + '. ' + e.text;
          const body = await startFight(bridge, { pack: e.pack, scene: 'On the road: ' + (dest ? dest.name : st.town.name), geo: { travelTo: toId, from: fromId } });
          body.travel = travel;
          return body;
        }
        st.geo.at = toId; st.geo.dest = null;
        if (dest) { st.geo.seen = st.geo.seen || []; if (!st.geo.seen.includes(toId)) st.geo.seen.push(toId); } // Claude (QoL), 2026-12-13: for fast travel
        st.phase = dest ? 'area' : 'town';
        let extra = '';
        const findLoot = [];
        if (e) {
          extra = e.title + '. ' + e.text;
          /* Claude, 2026-12-12 (playtest): a find used to show the GM's note "(DC 11 Wisdom (Perception))" and never paid out.
             Now the sharpest-eyed hero rolls it, and on a success the find goes into their pack. */
          if (e.check || e.findGp) {
            const abil = String((e.check && e.check.ability) || 'Wisdom').slice(0, 3).toLowerCase();
            const eye = chars.filter(c => c.hp > 0).sort((a, b) => ((b.stats || {})[abil] || 10) - ((a.stats || {})[abil] || 10))[0];
            const dc = (e.check && e.check.dc) || 10;
            const r = eye ? await dice(tools, '1d20' + sg(mod((eye.stats || {})[abil] || 10)), eye.name + ' ' + ((e.check && (e.check.skill || e.check.ability)) || 'Perception') + ' (DC ' + dc + ')') : null;
            if (r && r.total >= dc) { extra += ' ' + eye.name + ' finds it' + (e.findGp ? ': about ' + e.findGp + ' gp worth.' : '.'); if (e.findGp) findLoot.push({ who: eye.name, item: e.findGp + ' gp' }); }
            else if (r) extra += ' Nobody spots it in time.';
          }
          if (e.rest) extra += ' A safe place to rest a watch.';
        } else extra = 'The road is quiet.';
        if (dest) return geoSay({ narration: lead + extra + ' ' + words(dest.desc || '', 28), scene: dest.name, summary: 'Reached ' + dest.name + ', ' + dest.terrain + '.', options: areaOpts(dest), travel, loot: findLoot, trade: e && e.trade ? { kind: 'travelling trader' } : undefined });
        return geoSay({ narration: lead + extra + ' You are back inside ' + st.town.name + ', where it is safe.', /* Claude Duet, 2026-12-20 (playtest): "Mossgate is safe again" when nothing had threatened it */ scene: st.town.name, summary: 'Back in ' + st.town.name + '.', options: ['Visit the shops', 'Check the quest board', 'Rest for the night'], travel, loot: findLoot });
      };
      const sayMap = () => geoSay({ narration: 'The local map shows: ' + mapTxt() + '. Easy ground is close to town and harder ground is farther. Travel in town is safe; the DM rolls a d20 each watch on the road (18 or more is an encounter on open ground).', scene: st.town.name, summary: 'Looked at the local map.', options: mapOpts(), map: { town: st.town.name, areas: sorted.map(a => ({ id: a.id, name: a.name, hours: a.hours, terrain: a.terrain, band: a.band, boss: a.boss, enemies: a.enemies.map(x => x.name), cleared: !!st.geo.cleared[a.id] })) } });

      if (st.phase === 'area' && here) {
        if (!toOthers && (/\b(return|go back|head back|back to|leave)\b/.test(said) || (/\bfast[- ]?travel/.test(said) && normName(said).includes(normName(st.town.name)))) && !(target && target.id !== here.id)) return restAtTown(await doTravel(here.id, 'town')); // Claude (QoL), 2026-12-13: or "fast travel to <town>"
        if (target && target.id !== here.id && (goVerb || /\b(toward|towards|push on|press on|make for|on to)\b/.test(said))) return doTravel(here.id, target.id); // Claude Duet, 2026-12-29 (tester 3): "push on through the night toward the Pump House" started a fight in place
        /* Claude Duet, 2026-12-13 (merged-main playtest): "Travel to The Signal Cut" while standing in The Signal Cut (Auto sends it
           after a fight there) got "The party holds at ..." and the area's whole description again. */
        if (target && target.id === here.id && goVerb && !/\bfast[- ]?travel|\breturn|\bback\b/.test(said))
          return geoSay({ narration: 'You are already at ' + here.name + '.' + (st.geo.cleared[here.id] ? ' The boss is down.' : ''), scene: here.name, summary: 'Already at ' + here.name + '.', options: areaOpts(here) });
        /* Claude Duet, 2026-12-14 (crafting everything): "Gather materials" spends an hour searching the ground for the area's
           Gathering Grounds (GM's guides); app/gather.js rolls it with the best scavenger. In a Dive, 4 hours of it cost a watch. */
        if (window.gocGather && GATHER_RE.test(said)) {
          const gv = await window.gocGather.gather({ world, mode, load: loadBook, chars, terrain: (here.terrain || '') + ' ' + here.name, place: here.name, floor: dive && curDive ? curDive.floor : 0 });
          if (dive) { st.gatherH = (st.gatherH || 0) + 1; if (st.gatherH >= 4) { st.gatherH = 0; watches = Math.max(0, watches - 1); } }
          return geoSay({ narration: gv.text, scene: here.name, summary: 'Gathered materials at ' + here.name + '.', options: areaOpts(here), loot: gv.loot });
        }
        /* end Claude Duet (crafting everything) */
        /* Claude Duet, 2026-12-18 (tester bug: sneak and hide with no AI). Out at a map area, "sneak up on the boss" started
           the boss fight with no roll and "sneak past" or "hide" did nothing of their own. Now every standing hero rolls
           Stealth (a group check: half or more must pass). Pass, and a sneak attack opens the fight with the first round to
           yourselves, a sneak past gets through unseen, and hiding keeps you out of sight. Fail, and the foes find you. */
        if (st.sneak && rolls.length && st.sneak.area === here.id) {
          const sn = st.sneak; st.sneak = null;
          const rows = rolls.filter(l => /stealth/i.test(l)).map(l => Object.assign({ line: l }, parseRollLine(l) || { total: 0 }));
          const pass = rows.filter(r => /success/i.test(r.line) || (!/fail/i.test(r.line) && r.total >= sn.dc)).length;
          const okS = rows.length ? pass * 2 >= rows.length : /success/i.test(rolls.join(' '));
          const tally = rows.length > 1 ? ' (' + pass + ' of ' + rows.length + ' pass)' : '';
          const bossFight = async (lead2, surprise) => { const f = await areaFight(world, mode, here.id, geoParty, { boss: true }); return f ? startFight(lead2, { pack: f.pack, scene: here.name + ': the boss', geo: { area: here.id, boss: true }, surprise }) : null; };
          const hunt = async (lead2, surprise) => { const f = await areaFight(world, mode, here.id, geoParty, {}); return f ? startFight(lead2, { pack: f.pack, scene: here.name, geo: { area: here.id, boss: false }, surprise }) : null; };
          if (okS && sn.goal === 'past') return geoSay({ narration: 'You work your way through ' + here.name + ' without a sound' + tally + '. ' + (sn.boss ? here.boss + ' never knows you were there.' : 'Nothing out here knows you came.'), scene: here.name, summary: 'Sneaked through ' + here.name + '.', options: areaOpts(here) });
          if (okS && sn.goal === 'hide') return geoSay({ narration: 'You find good cover and stay out of sight' + tally + '. Nothing at ' + here.name + ' spots you. From here you can pick your moment.', scene: here.name, summary: 'Hid at ' + here.name + '.', options: [st.geo.cleared[here.id] ? 'Sneak up on the local ' + ((here.enemies[0] && here.enemies[0].name.toLowerCase()) || 'foes') : 'Sneak up on the boss: ' + here.boss, 'Sneak past', 'Return to ' + st.town.name] });
          const lead2 = okS ? 'You get close without being seen' + tally + '.' : 'A loose stone gives you away' + tally + '.';
          const body = sn.boss ? await bossFight(lead2, okS) : await hunt(lead2, okS);
          if (body) return body;
        }
        if (!rolls.length && st.sneak) st.sneak = null;
        if (!rolls.length && SNEAK_RE.test(said) && !/\b(map|bodies|body)\b/.test(said)) {
          const goal = sneakGoal(said);
          const wantsBoss = /\b(boss|leader|lair|chief|heart)\b/.test(said) || normName(said).includes(normName(here.boss));
          if (wantsBoss && st.geo.cleared[here.id]) return geoSay({ narration: here.boss + ' is already down. Nothing at ' + here.name + ' is left to sneak past.', scene: here.name, summary: 'The boss at ' + here.name + ' is down.', options: areaOpts(here) });
          const dc = 10 + Math.min(7, 1 + Math.floor(level / 3)) + (wantsBoss ? 1 : 0);
          const team = chars.filter(c => c.hp > 0);
          st.sneak = { goal, boss: wantsBoss, dc, area: here.id };
          const reqs = (team.length ? team : chars.slice(0, 1)).map(c => ({ who: c.name, roll: 'Stealth check', dc, adv: null, reason: 'DC ' + dc + '. Everyone rolls; if half or more of you pass, you are not seen.' }));
          st.asked = reqs.map(q => ({ who: q.who, roll: q.roll }));
          const aim = goal === 'past' ? 'slip past ' + (wantsBoss ? here.boss : 'whatever lives here') : goal === 'ambush' ? 'get close to ' + (wantsBoss ? here.boss : 'the nearest foes') + ' unseen' : 'stay out of sight';
          return geoSay({ narration: 'You try to ' + aim + ' at ' + here.name + '. Everyone rolls Stealth.', scene: here.name, summary: 'Sneaking at ' + here.name + '.', options: ['Roll it', 'Call it off'], requests: reqs });
        }
        const map = st.geo.maps.find(m => m.area === here.id);
        if (/\b(search|spot|hidden|dig|loot|dig|check the map|follow the map)\b/.test(said) && map && !/\b(bodies|body|corpses?)\b/.test(said)) {
          const open = map.spots.filter(s => !s.done);
          const num = +((said.match(/\b(?:spot|number|#)?\s*([1-6])\b/) || [])[1] || 0);
          let spot = (num && map.spots[num - 1] && !map.spots[num - 1].done) ? map.spots[num - 1] : open.find(s => said.includes(normName(s.name).split(' ').slice(-2).join(' '))) || open[0];
          if (!spot) return geoSay({ narration: 'Every spot on ' + map.name + ' is searched. The map is spent.', scene: here.name, summary: 'Hidden map spent.', options: ['Return to ' + st.town.name, 'Hunt the local foes', 'Look at the local map'] });
          const searcher = (chars.find(c => c.hp > 0) || chars[0] || {});
          const bonus = Math.floor((level - 1) / 4) + 2 + 1;
          const r = await dice(tools, '1d20+' + bonus, 'search ' + spot.name);
          const res = harvestSpot(spot, r.total);
          if (res.ok) spot.done = true;
          const lootRows = res.rows.map(x => ({ who: searcher.name, item: x })).filter(x => x.who);
          const left = map.spots.filter(s => !s.done).length;
          return geoSay({ narration: (searcher.name || 'Someone') + ' searches ' + spot.name + ' (' + spot.check + ', DC ' + spot.dc + '): ' + r.total + '. ' + (res.ok ? 'Found ' + res.rows.join(', ') + '.' : 'Nothing yet; they can try again.') + ' ' + left + ' spot' + (left === 1 ? '' : 's') + ' left on the map.', scene: here.name, summary: 'Searched ' + spot.name + '.', options: left ? ['Search the hidden map', 'Hunt the local foes', 'Return to ' + st.town.name] : ['Return to ' + st.town.name, 'Hunt the local foes', 'Look at the local map'], loot: lootRows, hiddenMap: { area: map.area, name: map.name, spots: map.spots.map(s => ({ id: s.id, name: s.name, dc: s.dc, check: s.check, done: !!s.done })) } });
        }
        const bossWords = normName(here.boss);
        if (/\b(boss|face|lair|heart)\b/.test(said) || normName(said).includes(bossWords)) {
          /* Claude Duet, 2026-12-29 (tester 3): "Face the boss" after the boss was down spawned it again at full HP with full loot,
             farmable every few seconds. A beaten boss stays down and pays once. */
          if (st.geo.cleared && st.geo.cleared[here.id]) return geoSay({ narration: here.boss + ' is already down. What is left of it lies where it fell, and ' + here.name + ' is quieter for it.', scene: here.name, summary: 'The boss at ' + here.name + ' is down.', options: areaOpts(here) });
          const f = await areaFight(world, mode, here.id, geoParty, { boss: true });
          if (f) return startFight(f.areaName + '. ' + words(here.bossNote || '', 30), { pack: f.pack, scene: here.name + ': the boss', geo: { area: here.id, boss: true } });
        }
        // Claude (Primal playtest), 2026-12-12: "I head deeper in" / "press on" in a map area now finds a fight like "Hunt".
        if (/\b(hunt|fight|attack|clear|scout|explore|battle|patrol|deeper|press on|push on|advance|head in|weapon ready)\b/.test(said)) {
          let f = await areaFight(world, mode, here.id, geoParty, {});
          // Claude (Primal playtest), 2026-12-12: "Hunt the local feral hollow" sent ash crows. Try a few draws for the foe named.
          // Claude Duet, 2026-12-22 (playtest round 7): six draws still gave "Hunt the local scrap drone" a Rift Goblin; sixteen now.
          const wantFoe = (here.enemies || []).map(x => x.name).find(nm => nm && normName(said).includes(normName(nm)));
          for (let i = 0; f && wantFoe && i < 16 && !f.pack.some(m => normName(m.base || m.name).includes(normName(wantFoe))); i++) f = (await areaFight(world, mode, here.id, geoParty, {})) || f;
          if (f) return startFight(words(here.desc || '', 28), { pack: f.pack, scene: here.name, geo: { area: here.id, boss: false } });
        }
        /* Claude Duet, 2026-12-14 (merged-main playtest): out at an area, "Stay in Mossgate", "I travel to the next place" and
           "I head out on the job" all got "The party holds at ..." and the area's description again. */
        if (/\bstay\b/.test(said)) return geoSay({ narration: normName(said).includes(normName(st.town.name)) ? 'You are out at ' + here.name + ', not in ' + st.town.name + '. Head back to stay there.' : 'You stay at ' + here.name + ' for now.' + (st.geo.cleared[here.id] ? ' The boss is down.' : ''), scene: here.name, summary: 'Stayed at ' + here.name + '.', options: areaOpts(here) });
        if (!target && /\b(job|quest|adventure|contract)\b/.test(said) && /\b(head out|set out|start|take|begin|go on|do)\b/.test(said))
          return geoSay({ narration: 'Jobs start from ' + st.town.name + '. Head back there to set out' + (st.adv ? ' on ' + advChip(st.adv) : '') + '.', scene: here.name, summary: 'Wanted to start a job from ' + here.name + '.', options: ['Return to ' + st.town.name].concat(areaOpts(here).slice(0, 2)) });
        if (!target && (goVerb || /\b(next place|move on|somewhere else|elsewhere)\b/.test(said)) && !/\b(look|search|hunt|deeper|press on|in|shops?|merchants?|board|inn|tavern|healer|wares|locals?|bodies|body)\b/.test(said)) return sayMap();
        /* end Claude Duet */
        if (wantsMap) return sayMap();
        /* Claude, 2026-12-12 (playtest): healers can heal between fights, and "Search the bodies" (an option after every
           win) says the bodies were already looted instead of describing the area again. */
        if (/\b(help the wounded|heal|cure|healing word|lay on hands|patch (?:up|them))\b/.test(said)) {
          const { lines: hl, changes: hc } = await healTurn();
          if (hl.length && !/^Nobody/.test(hl[0])) return geoSay({ narration: hl.join(' '), scene: here.name, summary: 'Tended the wounded.', options: areaOpts(here), changes: hc });
        }
        if (/\b(bodies|body|corpses?)\b/.test(said)) {
          if (!st.bodiesSearched) {
            st.bodiesSearched = true; remember();
            const finder = (chars.find(c => c.human && c.hp > 0) || chars.find(c => c.hp > 0) || chars[0] || {}).name;
            const coins = 2 + Math.floor(Math.random() * 5);
            const cur = world === 'P' ? 'spirit stones' : 'gp';
            const scrap = world === 'P' ? 'Ghost-ear moss' : 'Scrap bundle';
            const foundCoin = Math.random() < 0.6;
            const item = foundCoin ? (coins + ' ' + cur) : scrap;
            return geoSay({ narration: 'You search the fallen and turn up ' + (foundCoin ? item : 'a ' + scrap.toLowerCase()) + ' tucked out of sight.', scene: here.name, summary: 'Found ' + item + ' on the fallen.', options: areaOpts(here), loot: finder ? [{ who: finder, item }] : [] });
          }
          return geoSay({ narration: 'You already went through the fallen. Nothing else of use is left.', scene: here.name, summary: 'Bodies already searched.', options: areaOpts(here) });
        }
        /* Claude (Primal playtest), 2026-12-12: looking around, searching with no hidden map, resting and binding wounds in
           a map area all got "The party holds at ..." back, word for word, every time. */
        const foesHere = (here.enemies || []).map(x => x.name).filter(Boolean);
        /* Grok (Builder), 2026-12-29 (batch 6): an explicit long rest in a map area restores everyone and passes the night. */
        if (/\b(long rest|rest for the night|sleep for the night|night's rest|make camp for the night|(?:make|set up|pitch) (?:a |our |the )?camp|camps? (?:for|through) the night|bed down|sleep (?:until|till) (?:morning|dawn)|rest (?:until|till) (?:morning|dawn))\b/.test(said)) {
          const back = chars.filter(c => c.max && c.hp < c.max).map(c => ({ who: c.name, hp: c.max - Math.max(0, c.hp), removeCondition: 'unconscious' }));
          st.healUse = {}; st.essence = {};
          watches = Math.max(0, watches - 2);
          return geoSay({ narration: longRestLine(st, here.name), scene: here.name, summary: 'Long rest at ' + here.name + '.', options: st.fled && st.fled.pack && st.fled.pack.length ? ['Circle back', 'Look for another way', 'Return to ' + st.town.name] : areaOpts(here), changes: back });
        }
        /* Grok (Builder), 2026-12-29 (batch 6): otherwise, binding wounds and shorter rests stay as they were. */
        if (!/\b(long rest|rest for the night|sleep for the night|night's rest|make camp for the night|(?:make|set up|pitch) (?:a |our |the )?camp|camps? (?:for|through) the night|bed down|sleep (?:until|till) (?:morning|dawn)|rest (?:until|till) (?:morning|dawn))\b/.test(said) && /\b(bind|bandage|tend|patch|first aid|heal|rest|camp|catch (?:your|our|my) breath|short rest)\b/.test(said)) {
          if (/\b(rest|camp|catch (?:your|our|my) breath|short rest)\b/.test(said)) { st.healUse = {}; st.essence = {}; } // Claude, 2026-12-12 (playtest): healing uses come back on a rest (Claude Duet, 2026-12-22: and Gorger Essence fades back to the proficiency bonus)
          const back = chars.filter(c => c.max && c.hp > 0 && c.hp < c.max).map(c => ({ who: c.name, hp: Math.max(1, Math.ceil((c.max - c.hp) / 2)) }));
          const rOpts = st.fled && st.fled.pack && st.fled.pack.length ? ['Circle back', 'Look for another way', 'Return to ' + st.town.name] : areaOpts(here);
          return geoSay({ narration: back.length ? 'The party takes a short rest at ' + here.name + ' and binds its wounds. Everyone standing gets back about half of what they lost. This is not a safe place to sleep; ' + st.town.name + ' is.' : 'The party catches its breath at ' + here.name + '. Nobody standing needs patching up.', scene: here.name, summary: 'Short rest at ' + here.name + '.', options: rOpts, changes: back });
        }
        /* Claude Duet, 2026-12-13 (merged-main playtest): "I talk to the locals" / "I ask about rumors" out at an area got
           "The party holds at ..." every time. Nobody lives out here; the talk is in town. */
        if (/\b(locals?|villagers?|townsfolk|rumou?rs?|gossip|news|people)\b/.test(said) && !/\b(bodies|body|corpses?)\b/.test(said))
          return geoSay({ narration: 'Nobody lives out at ' + here.name + ' to ask. The talk and the rumors are back in ' + st.town.name + '.', scene: here.name, summary: 'Looked for locals out at ' + here.name + '.', options: areaOpts(here) });
        // Claude, 2026-12-12 (playtest): "I check the job board" out at an area described the area instead.
        if (/\b(job board|quest board|the shops?|wares|merchant|the inn|tavern)\b/.test(said))
          return geoSay({ narration: 'The board and the shops are back in ' + st.town.name + '. Out here at ' + here.name + ', the trail is still warm.', scene: here.name, summary: 'Town errand while out at ' + here.name + '.', options: areaOpts(here) });
        if (/\b(look|search|scout|listen|investigate|loot|survey|check)\b/.test(said)) {
          const bits = [foesHere.length ? 'Signs of ' + foesHere.slice(0, 3).join(', ').toLowerCase() + ' are everywhere here.' : '', st.geo.cleared[here.id] ? 'The boss is down and the place is quieter for it.' : words(here.bossNote || '', 24), 'Nothing here is worth taking without a fight; the hidden maps from the bosses show where the real finds are.'].filter(Boolean);
          const fresh = bits.filter(Boolean); st.areaLooks = (st.areaLooks || 0) + 1; /* Claude (Primal playtest), 2026-12-12: take turns, so a second look tells you something new */
          return geoSay({ narration: 'You look over ' + here.name + '. ' + (fresh.length ? fresh[(st.areaLooks - 1) % fresh.length] : pick(bits)), scene: here.name, summary: 'Looked around ' + here.name + '.', options: areaOpts(here) });
        }
        return geoSay({ narration: 'The party holds at ' + here.name + '. ' + words(here.desc || '', 36) + (st.geo.cleared[here.id] ? ' The boss is down.' : ' ' + words(here.bossNote || '', 24)), scene: here.name, summary: 'At ' + here.name + '.', options: areaOpts(here) });
      }
      if (st.phase === 'town') {
        // Claude, 2026-12-12 (playtest): "Search the bodies" (offered after a watch fight) in town gave the town's description.
        if (/\b(search|loot|check|go through) (?:the )?(bodies|body|corpses?|fallen|dead)\b/.test(said) && !st.combat)
          return geoSay({ narration: 'Nobody lies fallen here to search. After a fight, anything worth taking goes straight into your packs.', scene: st.town.name, summary: 'Nothing to search in ' + st.town.name + '.', options: mapOpts() });
        if (target && goVerb && !/\bshop|buy|sell\b/.test(said)) return doTravel('town', target.id);
        /* Claude, 2026-12-12 (playtest): "Travel to The Culvert Gate" from a town whose map doesn't have it started the
           adventure instead. A place that isn't on this town's map now gets the map back. */
        const goTo = (said.match(/^\s*(?:travel|journey|trek|ride|walk) to (?:the )?(.+?)[.!]?\s*$/) || [])[1];
        if (goTo && !target && !/\b(adventure|job|quest|dungeon|rift|road)\b/.test(goTo) && !(st.adv && normName(st.adv).includes(normName(goTo))))
          return geoSay({ narration: 'Nobody in ' + st.town.name + ' knows the way to ' + goTo.replace(/\b\w/g, x => x.toUpperCase()) + '. The local map shows: ' + mapTxt() + '.', scene: st.town.name, summary: 'Asked the way somewhere not on the map.', options: mapOpts() });
        if (wantsMap && !/\bquest\b/.test(said)) return sayMap();
        { const shopBody = await townShopTurn(tn, geoSay); if (shopBody) return shopBody; }
        /* Claude Duet, 2026-12-23 (playtest round 9): after "Salt and Oil, Part 1: Nets" was finished, the board still offered
           it first, and taking it again did nothing, so Autoplay asked about the same job over and over. Finished jobs come off
           the board; with nothing new posted, the board says so. */
        /* Grok (Builder), 2026-12-24 (polish): match done jobs with qcSame so finished quests (e.g. The Unfinished Form Part 1) never stay on the board, and trigger campaign finale once all main board quests & local bosses are cleared. */
        const doneJobs = (st.doneJobs || []).concat(st.done && st.adv ? [st.adv] : []);
        const fresh = tn.board.filter(b => !doneJobs.some(j => qcSame(j, b.title)));
        /* Grok (Builder), 2026-12-26 (hand-played run 2): a level 1 cultivator who typed "attempt a realm breakthrough" won the trial
           and was told "Realm Breakthrough complete", though the book needs 3rd level for Qi Condensation. Say what is still needed. */
        if (mode === 'ASC' && world === 'P' && /\b(breakthrough|realm[- ]?up|tribulation)\b/.test(said) && !/\b(rank[- ]?up)\b/.test(said)) {
          const lvB = chars.length ? Math.max(...chars.map(c => +c.level || 1)) : 1;
          if (lvB < 3) return geoSay({ narration: 'The stone circle outside ' + st.town.name + ' is quiet. A breakthrough into Qi Condensation needs 3rd level and 2 Insight, and nobody in the party is 3rd level yet. Keep taking jobs and training; the tribulation can wait until then.', scene: st.town.name, summary: 'Not ready for a Realm Breakthrough yet.', options: ['Check the quest board', 'Look at the local map', 'Rest for the night'] });
        }
        if (mode === 'ASC' && /\b(rank[- ]?up|breakthrough|realm[- ]?up|tribulation)\b/.test(said)) {
          return startFight(world === 'P'
            ? 'You step into the quiet stone circle outside ' + st.town.name + ' to face your Realm Breakthrough Tribulation. The sky darkens and a trial guardian manifests.'
            : 'You report to the gatehall outside ' + st.town.name + ' for your Rank-Up Quest. The Rift seal parts and the trial foe steps through.', { rankUp: true });
        }
        const mainBoard = tn.board.filter(b => !b.hunt);
        const allBoardDone = mainBoard.length > 0 && mainBoard.every(b => doneJobs.some(j => qcSame(j, b.title)));
        const allBossesDone = !!(G && G.areas && G.areas.length && G.areas.every(a => st.geo && st.geo.cleared && st.geo.cleared[a.id]));
        if (!dive && allBoardDone && allBossesDone && /\b(board|jobs?|quests?|work|contracts?|finale|ending)\b/.test(said)) {
          st.campaignWon = true; remember();
          const winAch = { who: (chars[0] || {}).name || 'Hero', title: world === 'P' ? (mode === 'ASC' ? 'Sovereign of the Peaks' : 'Legend of the Primal Age') : (mode === 'ASC' ? 'Apex Hunter' : 'Savior of the Wastes'), tier: 'Legendary', quip: 'Cleared every board quest and regional boss.' };
          const endTxt = world === 'P'
            ? 'The quest board in ' + st.town.name + ' is clear, and every regional boss has fallen. Elders bow as you pass; your campaign in the Primal Age ends in triumph — Campaign Complete!'
            : 'The quest board in ' + st.town.name + ' is clear, and every regional boss has fallen. The holdfast bells ring out across the wastes; your campaign in the Machine Age ends in triumph — Campaign Complete!';
          return finishTable({ narration: endTxt, scene: st.town.name, summary: 'Campaign complete.', options: ['Celebrate your victory', 'Review the journey'], achievement: winAch, chars, hero, dive, watches });
        }
        if (/\b(board|jobs?|quests?|work|contracts?)\b/.test(said) && !b12BackOut && !/\b(?:(?:take|takes|accept|accepts) the job|accept|head out|set out)\b/.test(said) && !typedBoardJob() && tn.board.length && !fresh.length)
          return geoSay({ narration: 'The quest board in ' + st.town.name + ' has nothing new on it. Every job posted here is one you already finished. New work may come in after a night\'s rest, or you can try the roads on the local map.', scene: st.town.name, summary: 'Read the quest board: nothing new.', options: ['Look at the local map', 'Rest for the night', 'Visit the shops'] });
        if (/\b(board|jobs?|quests?|work|contracts?)\b/.test(said) && !b12BackOut && !/\b(?:(?:take|takes|accept|accepts) the job|accept|head out|set out)\b/.test(said) && !typedBoardJob() && fresh.length) {
          /* Claude Duet, 2026-12-29 (tester 3): sixteen titles with no level or pay, and only the first had a chip. The board now shows
             the jobs nearest the party's level with level and giver, says how many more there are, and gives a chip for the top three. */
          const lvOf = b => { const m = String(b.level || '').match(/(\d+)/); return m ? +m[1] : level; };
          const near = fresh.slice().sort((a, b) => Math.abs(lvOf(a) - level) - Math.abs(lvOf(b) - level));
          const shown = near.slice(0, 6);
          const rowB = b => b.title.replace(/\s*\(level[^)]*\)/i, '') + ' (level ' + lvOf(b) + (b.giver ? ', from ' + String(b.giver).split(/,| who\b| that\b| at the\b| in (?=[A-Z])|\(/)[0].trim().replace(/[.…]+$/, '').split(' ').filter((w, i, a) => a.length <= 7 || i < 5).join(' ').replace(/(?:\s+(?:in|at|of|on|from|the|a|an|and|to))+$/i, '') /* Claude Duet, 2027-01-01 (tester 3, entry 96): "from Forewoman Iza Brack of" */.replace(/^A /, 'a ').replace(/^The /, 'the ') : '') + (b.hunt ? ', a hunt' : '') + (st.adv && !st.done && qcSame(st.adv, b.title) ? ', your current job' : '') + ')';
          const restN = fresh.length - shown.length;
          return geoSay({ narration: 'The quest board in ' + st.town.name + ' lists, nearest your level first: ' + shown.map(rowB).join('; ') + '.' + (restN > 0 ? ' ' + restN + ' more notices are pinned further down; name one to take it.' : ' Name a job to take it.') + ' Each pays on your return with proof.', scene: st.town.name, summary: 'Read the quest board.', options: shown.slice(0, 3).map(b => (st.adv && !st.done && qcSame(st.adv, b.title)) ? 'Head out: ' + advChip(b.title) : 'Take the job: ' + words(b.title, 6)).concat(['Look at the local map']), town: { board: fresh.map(b => ({ title: b.title, level: b.level })) } });
        }
        if (/\b(rumou?rs?|news|gossip|listen|tavern|ask around|talk)\b/.test(said)) {
          let ru = await townRumor(world, mode);
          const heard18 = st.rumors18 || (st.rumors18 = []);
          for (let tries18 = 0; ru && heard18.includes(ru) && tries18 < 5; tries18++) ru = await townRumor(world, mode);
          const repeated18 = !!ru && heard18.includes(ru);
          if (ru && !repeated18) { heard18.push(ru); if (heard18.length > 8) heard18.shift(); }
          const alive18 = (tn.npcs || []).filter(n => n && n.name && !(st.killTexts || []).some(k => (' ' + normName(k) + ' ').includes(' ' + normName(n.name) + ' ')));
          const asked18 = alive18.find(n => {
            const t = ' ' + normName(said) + ' ';
            return normName(n.name).split(' ').some(w => w.length >= 3 && !/^(the|old|elder|hermit|master|alchemist|keeper)$/.test(w) && t.includes(' ' + w + ' '));
          });
          const npc = asked18 || (alive18.length ? alive18[Math.floor(Math.random() * alive18.length)] : null);
          const sentence18 = x => { const y = String(x || '').replace(/\s+/g, ' ').trim(); return y && !/[.!?]["”’]?$/.test(y) ? y + '.' : y; };
          const trouble18 = sentence18(words(st.town.trouble || '', 24));
          const troubleKey18 = st.town.name + '|' + trouble18;
          const tellTrouble18 = !!trouble18 && st.rumorTrouble18 !== troubleKey18;
          st.rumorTrouble18 = troubleKey18;
          let rumor18 = ru ? (npc ? npc.name + ' passes on a rumor: ' : 'Rumor: ') + sentence18(words(ru, 30)) : (npc ? npc.name + ' has not heard anything new.' : '');
          if (npc && npc.hook && (!asked18 || !ru || repeated18)) rumor18 += ' ' + sentence18(words(npc.hook, 40));
          return geoSay({ narration: (rumor18 + (tellTrouble18 ? ' The trouble in town: ' + trouble18 : '')).trim(), scene: st.town.name, summary: 'Asked around in ' + st.town.name + '.', options: ['Check the quest board', 'Look at the local map', 'Head out: ' + advChip(st.adv)] });
        }
      }
    }
    /* Claude (Primal playtest), 2026-12-12: once a story left town there was no way back, and the last story beat
       repeated word for word on every turn after it. "Back to town" now works from the story, and the story says when
       it has run out. */
    const homeTown = st.town && st.town.name ? normName(st.town.name).split(' ').slice(-2).join(' ') : '';
    if (st.town && !st.combat && !opening && st.phase !== 'town' && st.phase !== 'area' && st.phase !== 'check' && st.phase !== 'attack' && (/\b(back to town|return to (?:town|the town)|head back|go back)\b/.test(said) || (homeTown && /\b(return|back)\b/.test(said) && normName(said).includes(homeTown)))) {
      st.phase = 'town'; st.beat = 0; const toldBefore = !!st.troubleTold; st.troubleTold = true; let bAW = st.boardAfterWalk; delete st.boardAfterWalk;
      /* Claude Duet, 2027-01-01 (tester 3, entry 91): "We walk back to Glasspan, take The Riot That Never Ended job from the board..."
         only walked back and offered the job. When the line says to take it, the party now puts its name to it on arrival. */
      let bTook = '';
      if (bAW && /\b(take|accept|sign up for|sign for|grab|pick up)\b/.test(said) && !(st.doneJobs || []).some(j => qcSame(j, bAW))) {
        if (st.done && st.adv) st.doneJobs = (st.doneJobs || []).filter(t => t !== st.adv).concat(st.adv).slice(-30);
        else if (st.adv && !/^Free play/i.test(st.adv) && !qcSame(st.adv, bAW)) bTook = 'You set ' + advChip(st.adv) + ' aside for now; it stays on the board. ';
        st.adv = bAW; st.beat = 0; st.stepsDone = 0; st.done = false;
        bTook += 'The party puts its name to ' + advChip(bAW) + '.';
        bAW = '';
      }
      remember();
      const upN = chars.filter(c => c && c.hp > 0).map(c => c.name), wN = upN.length && upN.length < names.length ? upN : names; // Claude Duet, 2027-01-01: the ones standing do the carrying
      return restAtTown(finishTable({ narration: (wN.length ? (wN.length > 1 ? wN.slice(0, -1).join(', ') + ' and ' + wN[wN.length - 1] : wN[0]) : 'The party') + ' head' + (wN.length === 1 ? 's' : '') + ' back to ' + st.town.name + ((() => { const dn = chars.filter(c => c && c.hp <= 0).map(c => c.name); return dn.length ? ', carrying ' + (dn.length > 1 ? dn.slice(0, -1).join(', ') + ' and ' + dn[dn.length - 1] : dn[0]) : ''; })()) + '. It is a safe place to rest and resupply.' /* Claude Duet, 2027-01-01 (tester 3, entry 89): carrying a downed hero back said nothing of it */ + (toldBefore ? '' : ' ' + words(st.town.trouble || '', 24)) + (bAW ? ' ' + bAW + ' is on the board here, ready to take.' : '') + (bTook ? ' ' + bTook : ''), scene: st.town.name, summary: bTook ? 'Back in ' + st.town.name + '. Took the job: ' + advChip(st.adv) + '.' : 'Back in ' + st.town.name + '.', travel: { hours: 2, fast: true, to: 'town' }, /* Claude Duet, 2027-01-01 (tester 3, entries 89 and 91): the walk back passed no time */ options: bAW ? ['Take the job: ' + bAW, 'Rest for the night', 'Look at the local map'] : bTook ? ['Head out: ' + advChip(st.adv), 'Rest for the night', 'Visit the shops'] : ['Rest for the night', 'Look at the local map', st.done ? 'Check the quest board' : 'Head out: ' + advChip(st.adv)], chars, hero, dive, watches })); // Claude, 2026-12-12 (playtest): 'A and B head back'; no finished job on the chips
    }
    if (st.town && !st.combat && (opening || st.phase === 'town') && !(st.phase === 'town' && leaving && !opening) && !typedBoardJob()) { // Claude Duet, 2026-12-30 (hand play): "I'll take False Maps at Bonefire" got "Mossgate goes about its day"
      const T = st.town, who = names.length ? (names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0]) : 'The party'; // Claude, 2026-12-12: 'A, B and C arrive'
      let restHeal = [];
      const merch = (T.merch || '').split(/,\s*(?![^()]*\))/).map(x => x.trim()).filter(Boolean);
      let narration;
      // Claude Duet, 2026-12-18 (tester bug: markets won't open): the shops work here too (the Dive Lobby past floor 1).
      if (!opening && !G) {
        let tn2 = null;
        try { tn2 = (await geo(world, mode)).town; } catch (e) { tn2 = null; }
        if (tn2 && (tn2.shops || []).length) {
          const sb2 = await townShopTurn(tn2, o => { st.phase = 'town'; st.watches = watches; remember(); return finishTable(Object.assign({ scene: T.name, chars, hero, dive, watches }, o)); });
          if (sb2) return sb2;
        }
      }
      /* Claude Duet, 2026-12-30 (Grok's batch 9 note): the town's trouble was told again on idle town turns right after the opening. Tell it once; idle turns pick from the rest. */
      const talkOnce = alts => { const told = st.troubleTold === T.name; return pick(told ? alts.filter(x => !/^The talk in town: /.test(x)) : alts); };
      /* Claude Duet, 2026-12-16 (story starts): the page picks one of several opening scenes (app/starts.js) and sends it as
         "STORY START: id (title) | text". Use that text; the old arrival line stays for saves and pages without it. */
      const storyStart = opening ? ((prompt.match(/^STORY START: [^|\n]*\| ([^\n]+)/m) || [])[1] || '').trim() : '';
      if (opening && storyStart) { narration = storyStart; st.troubleTold = T.name; }
      else if (opening) { st.troubleTold = T.name; narration = `${who} arrive${names.length === 1 ? 's' : ''} in ${T.name}. ${T.desc} It is a safe place to rest and resupply. The talk in town: ${T.trouble} Word is also going around about ${st.adv || 'work out in the wastes'}.`; }
      // Claude (Primal playtest), 2026-12-12: the town's own "Visit <merchant>" chip, "Visit the healer", plain attacks,
      // searches and looking around all got "goes about its day" back, word for word, every time.
      /* Grok (Builder), 2026-12-24 (polish): ensure healer restores full HP from any hurt/0 HP state (including Dive Floors 6 & 9). */
      else if (/\b(healer|physician|apothecary|doctor|medic)\b/.test(said)) { narration = `A healer in ${T.name} cleans and binds your wounds. Everyone is back to full hit points.`; restHeal = chars.filter(c => c.max && c.hp < c.max).map(c => ({ who: c.name, hp: c.max - Math.max(0, c.hp), removeCondition: 'unconscious' })); st.healUse = {}; }
      else if (/\bvisit\b/.test(said) && merch.some(m => said.includes(m.replace(/\s*\(.*\)/, '').toLowerCase().split(' ').slice(-1)[0]))) narration = `${merch.find(m => said.includes(m.replace(/\s*\(.*\)/, '').toLowerCase().split(' ').slice(-1)[0])).replace(/\s*\(([^)]*)\)/, ' ($1)')} spreads wares on the counter and names fair prices. ` + pick(['You can buy basic gear and food here at normal prices.', 'Name what you want, like "buy rope" or "sell a dagger", and you get a price.', 'Shops here pay half the listed price for anything you sell.']);
      else if (/\b(attack|fight|kill|charge|strike(?! (?:a|the) (?:deal|bargain))|draw (?:my|a) (?:weapon|blade|sword))\b/.test(said)) narration = `There is nothing here to fight: ${T.name} is a safe haven, and nobody is threatening you. Trouble waits out on the road.`;
      else if (/\b(search|loot|look around|look for|explore|scout|investigate)\b/.test(said)) narration = (st.townLooks = (st.townLooks || 0) + 1) % 2 === 0 && T.desc ? `You walk ${T.name} again and take in the place itself. ${words(blurb(T.desc, 2) || T.desc, 40)} If you want trouble, the local map shows where it waits.` /* Claude (Primal playtest), 2026-12-12: a second look no longer repeats the first word for word */ : `You take a good look around ${T.name}. ${merch.length ? 'Traders here: ' + merch.slice(0, 3).map(m => m.replace(/\s*\(.*\)/, '')).join(', ') + '. ' : ''}The talk is all about one thing: ${T.trouble}`;
      else if (/\b(visit|shop|buy|sell|trade|merchant|store|gear|supplies)\b/.test(said)) narration = `${merch[0] ? merch[0].replace(/\s*\(([^)]*)\)/, ' ($1)') : 'A trader'} spreads wares on a scrap counter and names fair prices. You can buy basic gear and food here at normal prices.`;
      else if (/\b(go back|head back|return|back to|get back to)\b/.test(said) && !/\b(rest|sleep|inn|bed|camp)\b/.test(said) && (/\b(town|home|base|safety)\b/.test(said) || normName(said).includes(normName(T.name)))) narration = `You are already in ${T.name}. ` + talkOnce([`The shops are open, and the road to ${st.adv || 'the wastes'} will keep.`, `The talk in town: ${T.trouble}`]); // Claude Duet, 2026-12-14: "Return to The Lobby" in The Lobby got "goes about its day"
      else if (/\b(bind|bandage|tend|patch|first aid|heal|help the wounded|wounded)\b/.test(said)) { // Claude (Primal playtest), 2026-12-12: "Bind wounds" in town was ignored; Claude Duet, 2026-12-14: + help the wounded
        restHeal = chars.filter(c => c.max && c.hp < c.max).map(c => ({ who: c.name, hp: Math.max(1, Math.ceil((c.max - c.hp) / 2)), removeCondition: 'unconscious' }));
        narration = restHeal.length ? `You find a quiet corner of ${T.name} and bind each other's wounds. Everyone gets back about half of what they lost. A night's rest at the inn would heal the rest.` : `Nobody needs patching up right now. Everyone is at full hit points.`; }
      else if (/\b(rest|sleep|inn|bed|recover|camp)\b/.test(said)) { // Claude (Primal playtest), 2026-12-12: + camp // Claude (Primal playtest), 2026-12-12: \b, or "nearest" meant rest
        narration = townRestLine(st, T.name); restHeal = chars.filter(c => c.max && c.hp < c.max).map(c => ({ who: c.name, hp: c.max - c.hp, removeCondition: 'unconscious' })); st.healUse = {}; st.essence = {}; } // Claude, 2026-12-12 (playtest): healing uses come back
      else if (/\bstay (?:in|here|put|a while)\b/.test(said)) narration = `You stay in ${T.name} for now. ` + talkOnce([T.desc, `The talk in town: ${T.trouble}`, `The shops are open, and the road to ${st.adv || 'the wastes'} will keep.`]); // Claude (Primal playtest), 2026-12-12: the map's own "Stay in" chip was ignored
      else if (SNEAK_RE.test(said)) narration = `You keep to the shadows of ${T.name} for a while. Nobody here is hunting you: it is a safe haven. Out on the road, sneaking lets you strike first or slip past trouble.`; // Claude Duet, 2026-12-18 (tester bug)
      else if (/\b(?:talk to|speak (?:to|with)|ask|tell)\s+(?!around\b|about\b|why\b|what\b|how\b|where\b|when\b|who\b|if\b|whether\b|for\b|them\b|him\b|her\b)(?:the\s+)?[a-z]/.test(said) && !/\bask around\b/.test(said) && !/\b(pray|prayer|praise|worship|offering)\b/.test(said)) { /* Claude Duet, 2026-12-29 (tester 1): "You turn to Why" */ const asked0 = (said.match(/\b(?:talk to|speak (?:to|with)|ask|tell)\s+(?:the\s+)?([a-z][\w'-]*(?:\s+[a-z][\w'-]*)?)/) || [])[1] || 'them'; const whoAsked = asked0.replace(/\s+(?:we|i|you|they|he|she|that|about|if|whether|what|where|who|why|how|yes|no|to|and|for|of|our|my|it)$/, '') || 'them'; const topic = (said.match(/\babout\s+(.+)$/) || [])[1]; narration = 'You turn to ' + whoAsked.replace(/\b\w/g, ch => ch.toUpperCase()) + (topic ? ' and ask about ' + topic.replace(/[.!?]+$/, '') : '') + '.'; }
      else if (/rumou?r|trouble|ask|talk|listen|news|job|work|quest/.test(said) && !/\b(pray|praise|worship)\b/.test(said)) narration = `The locals keep coming back to the same worry: ${T.trouble} ${st.done ? 'The quest board has other work if you want paying work.' : 'Someone points you toward ' + (st.adv || 'the road out of town') + ' if you want paying work.'}`;
      // Claude (Primal playtest), 2026-12-12: praying, meditating and "what do we know about this place?" in town were ignored.
      else if (/\b(pray|shrine|temple|worship|offering|altar)\b/.test(said)) narration = `You find the shrine in ${T.name} and pray for a while. The keeper there is worried about the same thing as everyone else: ${T.trouble}`;
      else if (/\b(climb|lookout|better view|high ground|rooftop)\b/.test(said)) narration = `From up high you can see the roads leading out of ${T.name}. The local map shows where each one goes and what waits there.`;
      else if (/\b(bandits?|raiders?|beast|monster|creature|enem(?:y|ies))\b/.test(said)) narration = `There is nothing like that inside ${T.name}; it is a safe haven. You will find that kind of trouble out on the road.`;
      else if (/\b(meditate|meditation|cultivate|cultivation|qi|breathe|breathing)\b/.test(said)) narration = `You find a quiet corner of ${T.name} and sit with your breath for an hour. Your head clears. Nothing here needs you right now; trouble is out on the road.`;
      else if (/\b(what do we know|where are we|tell me about|about this place|what is this place)\b/.test(said)) narration = `${words(blurb(T.desc, 2) || T.desc, 40)} The talk in town: ${T.trouble}`;
      else narration = `${T.name} goes about its day around you. ` + talkOnce([T.desc, `The talk in town: ${T.trouble}`, `Nobody pays you much mind. If you want work, the road to ${st.adv || 'the wastes'} is open.`]);
      st.phase = 'town';
      if (opening) st.troubleTold = true; // Grok (Builder), 2026-12-26 (hand-played run 1): the opening already told the town's trouble
      remember();
      const opts = [st.done ? 'Check the quest board' : 'Head out: ' + advChip(st.adv), 'Look at the local map', merch[0] ? 'Visit ' + merch[0].replace(/\s*\(.*\)/, '') : 'Visit the market', 'Ask around about the trouble', 'Rest for the night'];
      return finishTable({ narration, scene: T.name, summary: 'In ' + T.name + ', the starter town.', options: opts, changes: restHeal, chars, hero, dive, watches });
    }
    /* Claude, 2026-12-12 (playtest): once a party headed out there was no way back: "Return to Mossgate" started the next fight.
       Outside a fight, going back to the hub town now works (not in Dungeon Dive, where the stairwell rules apply). */
    if (st.town && !dive && !st.combat && !opening && !st.phase && !rolls.length && /\b(return|go back|head back|walk back|back to|make (?:my|our) way back)\b/.test(said) && (/\b(town|camp|home|base|hub|village|settlement)\b/.test(said) || said.includes(String(st.town.name).toLowerCase().slice(0, 12)))) {
      st.phase = 'town';
      if (st.geo) { st.geo.at = 'town'; st.geo.dest = null; }
      const wasDone = st.done;
      remember();
      return restAtTown(finishTable({
        narration: 'You make your way back to ' + st.town.name + '. ' + (wasDone ? 'Word of what you did out there gets around fast. ' : '') + 'It is safe here to rest, trade and find new work.',
        scene: st.town.name, summary: 'Back in ' + st.town.name + '.',
        options: ['Rest for the night', 'Visit the shops', 'Check the quest board'],
        chars, hero, dive, watches
      }));
    }
    // Claude, 2026-12-12 (playtest): after the last beat, "Press on" repeated the conclusion and started a new fight every turn.
    if (st.done && st.town && !dive && !st.combat && !opening && !st.phase && !rolls.length && !/rest|sleep|camp|bind|heal/.test(said)) {
      /* Claude, 2026-12-12 (playtest): with the job done, a town errand ("visit the merchant", "check the job board") and the
         branch's own "Look around" chip got this same line back every time. Errands now walk the party home. */
      if (/\b(merchant|wares|shops?|store|job board|quest board|board|inn|tavern|healer|market|town)\b/.test(said)) {
        st.phase = 'town';
        if (st.geo) { st.geo.at = 'town'; st.geo.dest = null; }
        remember();
        /* Claude Duet, 2026-12-30 (tester 3, entry 69): already back in town after a hunt, "Check the quest board" got a second
           arrival line and no board. The party is in town now, so the board or shop ask is answered as a town turn. */
        if (/\b(job board|quest board|board|shops?|store|merchant|wares|market)\b/.test(said)) return tableDM(prompt, tools);
        return finishTable({
          narration: 'With the job done, you make your way back to ' + st.town.name + '. Word of what you did out there gets around fast. It is safe here to rest, trade and find new work.',
          scene: st.town.name, summary: 'Back in ' + st.town.name + '.',
          options: ['Rest for the night', 'Visit the shops', 'Check the quest board'],
          chars, hero, dive, watches
        });
      }
      /* Grok (Builder), 2026-12-25 (polish): after "Proof for E" the party is ready for E-Rank, but asking for the
         Rank-Up Quest while still at the finished job got "new work waits on the quest board". It starts the Rank-Up Quest now. */
      if (mode === 'ASC' && /proof for e/i.test(String(st.adv || '')) && /\b(rank[- ]?up|e-rank trial)\b/i.test(said)) {
        st.done = false; st.phase = '';
        return startFight('You report to the gatehall outside ' + st.town.name + ' for your Rank-Up Quest. The Rift seal parts and the trial foe steps through.', { rankUp: true });
      }
      /* Grok (Builder), 2026-12-26 (hand-played run 1): "Search the bodies", offered after the quest-ending fight (Autoplay picks it),
         got the "looked around, nothing left" reply. It now searches once, like after any other fight. */
      if (/\b(search|loot|check|go through) (?:the )?(bodies|body|corpses?|fallen|dead)\b/.test(said)) {
        if (!st.bodiesSearched) {
          st.bodiesSearched = true; remember();
          const finder4 = (chars.find(c => c.human && c.hp > 0) || chars.find(c => c.hp > 0) || chars[0] || {}).name;
          const coins4 = 2 + Math.floor(Math.random() * 5);
          const foundCoin4 = Math.random() < 0.6;
          const item4 = foundCoin4 ? (coins4 + ' ' + (world === 'P' ? 'spirit stones' : 'gp')) : (world === 'P' ? 'Ghost-ear moss' : 'Scrap bundle');
          return finishTable({ narration: 'You search the fallen and turn up ' + (foundCoin4 ? item4 : 'a ' + item4.toLowerCase()) + ' tucked out of sight. ' + st.town.name + ' is a short walk away.', scene: sceneName, summary: 'Found ' + item4 + ' on the fallen.', options: ['Return to ' + st.town.name, 'Bind wounds'], loot: finder4 ? [{ who: finder4, item: item4 }] : [], chars, hero, dive, watches });
        }
        return finishTable({ narration: 'You already went through the fallen. Nothing else of use is left. ' + st.town.name + ' is a short walk away.', scene: sceneName, summary: 'Bodies already searched.', options: ['Return to ' + st.town.name, 'Bind wounds'], chars, hero, dive, watches });
      }
      if (/\b(look|search|scout|explore|investigate)\b/.test(said)) {
        st.doneLooks = (st.doneLooks || 0) + 1;
        remember();
        return finishTable({
          narration: pick(['You take one last look around. Nothing stirs, and the quiet feels earned.', 'The place is still now. Whatever made it dangerous is gone, and there is nothing left to find.', 'You walk the ground once more. Only the marks of the fight remain.']) + ' ' + st.town.name + ' is a short walk away.',
          scene: sceneName, summary: 'Looked around after the job.',
          options: ['Return to ' + st.town.name, 'Bind wounds'],
          chars, hero, dive, watches
        });
      }
      remember();
      return finishTable({
        narration: 'The job is finished and nothing out here is left to fight over. The road back to ' + st.town.name + ' is quiet, and new work waits on the quest board there.',
        scene: sceneName, summary: 'Finished ' + String(st.adv || 'the job').replace(/\s*\(level[^)]*\)/, '') + '.',
        options: ['Return to ' + st.town.name, 'Bind wounds', 'Look around'],
        chars, hero, dive, watches
      });
    }
    /* Claude, 2026-12-12 (playtest): "Take the job: False Maps at Bonefire" from the quest board still led into the opening
       adventure (Dimwater). Taking a board job now makes it the party's adventure, then leaves town as usual. */
    let jobPick = st.phase === 'town' && !opening && (said.match(/\b(?:take|takes|accept|accepts) the job:?\s*(.+?)[.!]*\s*$/) || [])[1];
    /* Claude Duet, 2026-12-29 (tester 3): typing a job's name ("we'll take Rust in the Wells") didn't take it; only the chip did. */
    if (!jobPick && st.phase === 'town' && !opening && G && G.town && /\b(take|accept|do|sign up for|go for|pick|choose)\b/.test(said)) {
      const bj = typedBoardJob();
      if (bj) jobPick = bj.title.toLowerCase();
    }
    /* Claude Duet, 2026-12-30 (tester 3, entry 72): a bare "I take the job" read as heading out and left town at once. In town it now
       confirms the job the party holds and waits for Head out. */
    if (!jobPick && st.phase === 'town' && st.adv && !st.done && !opening && !dive && !st.combat && /\b(?:take|accept|do)\s+(?:the\s+|this\s+|that\s+)?(?:job|it|contract|work|quest)\b/.test(said)
      && !/\b(head out|set out|set off|leave|hit the road|get going|let's go|depart|right away|at once|now)\b/.test(said)) {
      { remember(); const jt0 = advChip(st.adv); return finishTable({ narration: pick(['The job is yours: ', 'You have the job: ', 'Your name is on it: ']) + jt0 + '. ' + pick(['Say Head out when you are ready.', 'Head out whenever you are ready.', 'The road is there when you want it.']), scene: st.town.name, summary: 'Confirmed the job ' + jt0 + '.', options: ['Head out: ' + jt0, 'Visit the shops', 'Rest for the night'], chars, hero, dive, watches }); }
    }
    if (jobPick && G && G.town && (G.town.board || []).length && !st.jobTry) {
      const want = jobPick.replace(/…$/, '').trim();
      const job = G.town.board.find(b => b.title.toLowerCase().startsWith(want.slice(0, 24)) || want.startsWith(b.title.toLowerCase().slice(0, 24)));
      if (job && ((job.title === st.adv && st.done) || (st.doneJobs || []).some(j => qcSame(j, job.title)))) { // Claude Duet, 2026-12-29: a finished job can't be taken again
        return finishTable({ narration: 'You already finished ' + job.title + '. The board has nothing more to pay you for it.', scene: st.town.name, summary: 'That job is already done.', options: ['Check the quest board', 'Look at the local map', 'Rest for the night'], chars, hero, dive, watches });
      }
      if (job && job.title !== st.adv) {
        if (st.done && st.adv) { st.doneJobs = (st.doneJobs || []).filter(t => t !== st.adv).concat(st.adv).slice(-30); }
        /* Claude Duet, 2026-12-30 (tester 3, entry 76): taking a new job silently dropped the one the party held. Say so. */
        else if (st.adv && !/^Free play/i.test(st.adv) && (G.town.board || []).some(b => qcSame(b.title, st.adv))) PENDING_LEAD = 'You set ' + advChip(st.adv) + ' aside for now; it stays on the board. ';
        st.adv = job.title; st.beat = 0; st.stepsDone = 0; st.done = false;
        /* Claude Duet, 2026-12-30 (tester 3): taking a job threw a hero at 1 hit point straight into its first fight. Taking a job
           now only takes it, unless the line also sets out ("take it and head out", or the board's own Take the job chip); and
           with a hero badly hurt, the party stays in town either way and the DM says who is hurt. */
        const goNow = /^\s*take the job:/.test(said) || /\b(head out|set out|set off|leave|hit the road|get going|let's go|depart|start (?:out|off)|right away|at once|now)\b/.test(said);
        const hurt = chars.filter(c => c.max && !c.dead && (+c.hp || 0) <= Math.floor(c.max / 3));
        if (!goNow || hurt.length) {
          /* Claude Duet, 2026-12-30 (tester 3, entry 68): this note used to count as the Head out warning, so the next Head out left
             at once with a hero on 1 HP. The Head out press now gets its own warning. */
          remember();
          const jt = advChip(job.title);
          const hurtLine = hurt.length ? ' ' + (hurt.length > 1 ? hurt.slice(0, -1).map(c => c.name).join(', ') + ' and ' + hurt[hurt.length - 1].name + ' are' : hurt[0].name + ' is') + ' still badly hurt' + (hurt.length === 1 ? ' (' + Math.max(0, +hurt[0].hp || 0) + ' of ' + hurt[0].max + ' hit points)' : '') + '. The job will keep until morning.' : '';
          const pitch = job.pitch ? ' ' + words((String(job.pitch).match(/^[\s\S]*?[.!?](?=\s|$)/) || [String(job.pitch)])[0], 40) : ''; // Claude Duet, 2026-12-30 (tester 3): the pitch was cut mid-sentence
          return finishTable({ narration: pick(['The party takes ' + jt + '.', 'The job is yours: ' + jt + '.', 'The party puts its name to ' + jt + '.']) + pitch + hurtLine, scene: st.town.name, summary: 'Took the job: ' + jt + '.', options: hurt.length ? ['Rest for the night', 'Head out: ' + jt, 'Visit the shops'] : ['Head out: ' + jt, 'Visit the shops', 'Rest for the night'], chars, hero, dive, watches });
        }
        PENDING_LEAD = (PENDING_LEAD || '') + 'The party takes ' + advChip(job.title) + '. '; // Claude Duet, 2027-01-01 (hand play): "take it and head out" set out with no word that the job was taken
        st.jobTry = true; remember();
        return tableDM(prompt, tools);
      }
    }
    if (st.jobTry) { delete st.jobTry; }
    /* Grok (Builder), 2026-12-26 (hand-played run 1): after a job was finished, leaving town to explore ("I head out toward the
       Goblin Warrens to look for trouble") replayed the finished quest's opening. It now points to new work and the local map;
       a place named on the map still travels there (handled above). */
    if (st.done && st.town && !dive && !st.combat && !opening && st.phase === 'town' && leaving && !rolls.length && !/\btake the job\b/.test(said)) {
      remember();
      const mapLine = G && G.areas && G.areas.length ? ' The local map shows where other trouble waits: ' + G.areas.slice().sort((a, b) => a.hours - b.hours).slice(0, 3).map(a => a.name).join(', ') + '.' : ' The local map shows where other trouble waits.';
      return finishTable({ narration: String(st.adv || 'That job').replace(/\s*\(level[^)]*\)/, '') + ' is already done.' + mapLine + ' The quest board in ' + st.town.name + ' has new work.', scene: st.town.name, summary: 'Looking for new work in ' + st.town.name + '.', options: ['Look at the local map', 'Check the quest board', 'Rest for the night'], chars, hero, dive, watches });
    }
    const leftTown = st.phase === 'town' && leaving;
    if (leftTown) {
      st.departures = (st.departures || 0) + 1;
      /* Grok (Builder), 2026-12-31 (batch 14): the familiar-route line is only for leaving again for the same adventure
         from the same town. Dive floors always describe the floor itself, and a new adventure or area is not familiar. */
      if (dive) st.leftBefore = false;
      else {
        const b14Area = G && G.areas ? G.areas.find(a => a && a.name && said.includes(String(a.name).toLowerCase())) : null;
        const b14Key = [String(st.town && st.town.name || ''), String(st.adv || ''), b14Area ? String(b14Area.id || b14Area.name) : ''].join('|');
        const b14Seen = Array.isArray(st.b14Departed) ? st.b14Departed : (st.b14Departed = []);
        st.leftBefore = b14Seen.includes(b14Key);
        if (!st.leftBefore) b14Seen.push(b14Key);
      }
      st.phase = ''; st.beat = (!dive && st.adv && !st.done && st.jobBeats && st.jobBeats[st.adv]) | 0; st.told = -1; // Claude Duet, 2027-01-01: resume the job where the last trip left it
      /* Claude Duet, 2026-12-29 (Grok out, hand play): "Take the job and set out" went from the town straight into the first fight. */
      if (!dive && st.town && st.town.name) {
        const tw = st.town.name;
        PENDING_LEAD = (PENDING_LEAD || '') + pick(['The party sets out from ' + tw + ' and follows the road out.', 'The party leaves ' + tw + ' behind and takes the road.', tw + ' falls behind as the party sets out.', 'The party sets out from ' + tw + '. The road is quiet for a while.']) + ' '; // Claude Duet, 2027-01-01 (hand play): keeps the job-taken and set-aside lines ahead of the leaving line
      }
    }

    if (opening || leftTown || (!st.combat && st.phase !== 'check' && !actions.length && st.beat === 0 && !rolls.length)) {
      const again = leftTown && !opening && st.leftBefore;
      let narration = again ? 'The party is back on the road, and the way ahead is already known.' : (blurb(flavorBeat && flavorBeat.text, 2) || 'You arrive as the light fails, and something in the dark is already moving.');
      // Grok (Builder), 2026-12-31 (batch 12): one departure sentence when the player says the party is going back out.
      if (leftTown && !opening && b12BackOut && PENDING_LEAD && again) {
        PENDING_LEAD = 'The party sets out from ' + st.town.name + ' again by a familiar route. ';
        if (style !== 'story') narration = '';
        else { narration = PENDING_LEAD.trim(); PENDING_LEAD = ''; }
      }
      delete st.leftBefore;
      st.beat = Math.max(st.beat, 1);
      st.phase = '';
      remember();
      if (style !== 'story') return startFight(narration);
      return finishTable({
        narration,
        scene: sceneName,
        summary: words(narration, 30),
        options: choicesFrom((flavorBeat || beat).text),
        chars, hero, dive, watches
      });
    }

    /* Claude Duet, 2026-12-22 (playtest round 6): with companions along, "Fall back" never broke off. The page rolls the
       companions' attacks before the DM's turn, and any attack roll at all kept the fight going, so the party fought on
       and the danger clock still counted a retreat. Only the leader's own attack or save keeps them in the fight now.
       Also: the narration read st.combat.pack after st.combat was cleared, which threw. */
    /* Grok (Builder), 2026-12-24 (polish): "I check the quest board" in the middle of a fight was played as an attack. A town
       errand said during a fight now gets an answer and costs no turn. */
    if (st.combat && said && /\b(?:quest board|job board|notice board|board|shops?|merchants?|market|inn|tavern|craft|crafting|inventory|blacksmith)\b/.test(said)
        && !/\b(?:attack|strike|hit|shoot|stab|slash|swing|smash|charge|fight|cast|fire)\b/.test(said) ) {
      remember();
      return finishTable({
        narration: 'Not now: you are in the middle of a fight. ' + (dive ? 'There are no shops or boards out on the floor; they wait in the Lobby.' : 'Deal with the foes first, or fall back.'),
        scene: sceneName, summary: 'Asked about a town errand during a fight.',
        options: ['Press the attack', 'Fall back'].concat(chars.length > 1 ? ['Protect an ally'] : []), // Grok (Builder), 2026-12-26 (hand-played run 1): no ally choices for a solo hero
        combatants: (st.combat.pack || []).filter(m => m.hp > 0).map(m => ({ name: m.name, hp: m.hp, max: m.max, ac: m.ac })),
        chars, hero, dive, watches
      });
    }
    /* Grok (Builder), 2026-12-26 (hand-played run 3): a Fighter typed "I cast Fire Bolt at the Mutant Rat 1" and it became a normal
       attack round with no word about the spell. A hero whose class can't cast now hears so, and the round is not spent. */
    if (st.combat && leadAct) {
      const castM = String(leadAct.text || '').match(/\b(?:cast|casts)\s+(?:a |an |the )?([a-z][a-z' -]{2,30}?)(?:\s+(?:at|on|upon|toward|towards|against)\b|[.!?]|$)/i);
      const caster = chars.find(c => c.name === leadAct.who);
      if (castM && caster) {
        const k = String(caster.cls || ''), lv = +caster.level || 1;
        const canCast = /wizard|sorcerer|warlock|cleric|druid|bard|artificer|cultivator/i.test(k) || (/paladin|ranger/i.test(k) && lv >= 2);
        if (!canCast) {
          const spell = castM[1].trim().replace(/\b\w/g, ch => ch.toUpperCase());
          remember();
          return finishTable({
            narration: caster.name + " doesn't know " + spell + " and can't cast spells. " + caster.name + ' can attack, or try something else.',
            scene: sceneName, summary: caster.name + " doesn't know " + spell + '.',
            options: ['Press the attack', 'Fall back'].concat(chars.length > 1 ? ['Protect an ally'] : []),
            combatants: (st.combat.pack || []).filter(m => m.hp > 0).map(m => ({ name: m.name, hp: m.hp, max: m.max, ac: m.ac })),
            chars, hero, dive, watches
          });
        }
      }
    }
    /* Grok (Builder), 2026-12-29 (batch 6): honor a typed cantrip, and keep it while the DM waits for the player's roll. */
    const typedCastNow = {};
    if (st.combat) {
      const pendingCast = st.combat.typedCast || {};
      for (const a of actions) {
        const c = chars.find(x => x.name === a.who) || (a === leadAct ? (chars.find(x => x.human) || chars[0]) : null);
        if (!c) continue;
        delete pendingCast[c.name];
        const tx = String(a.text || '').toLowerCase().replace(/’/g, "'");
        const m = tx.match(/\bcast(?:s|ing)?\s+(?:(?:my|a|an|the)\s+)?([a-z][a-z' -]{1,40}?)(?=\s+(?:at|on|upon|toward|towards|against)\b|\s*[.,!?;]|$)/i);
        if (m && !/\b(?:don't|do not|won't|never)\s+cast/.test(tx)) {
          const k = String(c.cls || '');
          const def = /cleric/i.test(k) ? 'Sacred Flame' : /wizard|sorcerer/i.test(k) ? 'Fire Bolt' : /warlock/i.test(k) ? 'Eldritch Blast' : /druid/i.test(k) ? 'Produce Flame' : /bard/i.test(k) ? 'Vicious Mockery' : '';
          const known = [cantripOf(c), def, pickedCantrip(c)].filter(Boolean);
          const spell = known.find(x => x.toLowerCase() === m[1].trim().replace(/\s+/g, ' '));
          if (spell && !(b15Known(c).explicit)) typedCastNow[c.name] = { spell, text: tx };
        }
        /* Grok (Builder), 2027-01-02 (batch 17): a Cleric can ask to use Channel Divinity or Turn Undead in combat. */
        const cd17 = /cleric/i.test(String(c.cls || '')) && /\b(?:channel(?:s|ing)? (?:my |their |his |her |its )?divinity|turn(?:s|ing)? (?:the )?undead)\b|\b(?:uses?|using) (?:overclock|override|shutdown)\b/i.test(tx)
          && !/\b(?:don't|do not|won't|never)\b/i.test(tx);
        if (cd17) typedCastNow[c.name] = { spell: 'Channel Divinity', text: tx, b15: true, cantrip: true };
        const b15 = cd17 ? null : b15Cast(c, tx);
        if (b15) {
          // Keep the existing resolution for a legacy hero's default cantrips.
          if (b15.explicit || !typedCastNow[c.name]) typedCastNow[c.name] = b15;
        } else if (!cd17 && b15Known(c).explicit) {
          const bk = b15Known(c);
          const old = typedCastNow[c.name];
          if (old && !bk.cantrips.concat(bk.spells).includes(old.spell)) delete typedCastNow[c.name];
        }
      }
      if (rolls.length) {
        for (const [who, pc] of Object.entries(pendingCast)) if (!typedCastNow[who]) typedCastNow[who] = pc;
        delete st.combat.typedCast;
      } else {
        const keepCast = Object.assign({}, pendingCast, typedCastNow);
        if (Object.keys(keepCast).length) { st.combat.typedCast = keepCast; remember(); }
        else delete st.combat.typedCast;
      }
    }
    /* Claude Duet, 2026-12-29 (Grok out, hand play): "I lower my weapon and spare them so they can flee" was read as the party
       fleeing ("You break off", trouble +1). Sparing a beaten or ordinary foe now ends the fight as mercy: no loot, the step of
       the job moves on, and the deed is mercy. A boss, a Dive floor or a job's last fight won't take the offer; that fight goes on. */
    const spareSaid = /\b(spare|show (?:them |him |her |it )?mercy|let (?:them|him|her|it|the \w+) (?:go|live|flee|run|leave)|lower (?:my|our|the) (?:weapons?|blades?|guns?|bows?)|stand down|call off the fight|hold (?:your|our|my|the) (?:blows|fire)|stop fighting|cease ?fire|power (?:it|them|him|her) down|power down|shut (?:it|them) (?:down|off)|switch (?:it|them) off|turn (?:it|them) off|unplug|pull the plug|yank the (?:cable|wire|power)|cut (?:its|the) power|disable (?:it|them|the))\b/.test(said) && !/\b(?:i|we) (?:surrender|yield|give up)\b/.test(said) // Claude Duet, 2026-12-30 (tester 3, entry 78): giving up is not sparing the foe. 2026-12-29 (tester 3): machines are spared by switching them off
      && !/\b(?:don't|do not|never|won't|will not|no)\s+(?:spare|show mercy|let (?:them|him|her|it) (?:go|live))\b/.test(said);
    /* Claude Duet, 2026-12-29 (tester 3): "Drop the blade and walk away and I won't kill you" always failed, and a companion killed
       the foe right after. A threat or an order to leave is now a Charisma roll (DC 10 plus 2 a foe, easier when they are hurt); on a
       success the foe gives up and goes, as with mercy. Beasts and machines don't take orders. */
    let threatWon = false, threatLine = '';
    const threatSaid = !!st.combat && !spareSaid && leadAct && (toOthers || /\b(drop (?:the|your) (?:blade|weapon|gun|sword)|walk away|or (?:i|we)(?:'ll| will) kill|back off|clear off|get lost|last chance|leave now|surrender|yield)\b/.test(said))
      && !/\b(?:i|we) (?:surrender|yield|give up)\b/.test(said) && !rolls.some(r => r.startsWith(leadAct.who + ': '));
    if (threatSaid) {
      const tp = (st.combat.pack || []).filter(m => m.hp > 0);
      const talker = tp.length && tp.every(m => /\b(bandit|raider|hunter|guard|cultist|soldier|thug|scav|goblin|brigand|outlaw|merc|knight|acolyte|thief|smuggler|warden|enforcer|deserter|pirate|duelist|ganger|zealot|agent|captain|kobold|orc|shaman|man|woman|scavenger|poacher|slaver|tribesman|warrior)/i.test(m.base || m.name));
      const hurt = tp.length ? tp.reduce((a, m) => a + m.hp / Math.max(1, m.max || m.hp), 0) / tp.length : 1;
      const bossT = tp.some(m => m && m.boss) || (beat && beat.boss) || st.combat.floorBoss;
      if (talker && !bossT) {
        const tc = chars.find(x => x.name === leadAct.who) || chars[0];
        const r = await dice(tools, '1d20', leadAct.who + ' Intimidation');
        const total = r.total + Math.max(mod(((tc || {}).stats || {}).cha), mod(((tc || {}).stats || {}).str));
        const dcT = 10 + tp.length * 2 - (hurt < 0.5 ? 4 : 0);
        if (total >= dcT) threatWon = true;
        else threatLine = leadAct.who + "'s threat (" + total + ' against ' + dcT + ') does not land. ' + tp[0].name + ' spits and keeps coming.';
      }
    }
    if (st.combat && (spareSaid || threatWon) && !rolls.some(r => leadAct && r.startsWith(leadAct.who + ': '))) { // companions' own rolls this round don't stop it
      const sp = (st.combat.pack || []).filter(m => m.hp > 0);
      const bossy = sp.some(m => m && m.boss) || (beat && beat.boss) || st.combat.floorBoss || st.combat.watch || (!dive && beats.length > 1 && st.beat >= beats.length - 1); /* Claude Duet, 2026-12-29 (live preview): a Dive floor's stray beasts can be spared too; its boss can't */
      if (sp.length && !bossy) {
        const who = (actions[0] && actions[0].who) || (chars[0] && chars[0].name) || 'The party';
        const nm = sp.map(m => m.name), them = nm.length > 1 ? nm.slice(0, -1).join(', ') + ' and ' + nm[nm.length - 1] : nm[0];
        const xp = partyXP(sp, chars);
        const spGeo = st.combat.geo; // Claude Duet, 2026-12-29 (tester 3): a spared job fight put the party back in town; only a map fight returns to the map
        st.combat = null; st.phase = ''; st.bodiesSearched = true;
        if (st.geo && spGeo) st.phase = st.geo.at === 'town' ? 'town' : 'area';
        st.beat = Math.min((beats.length || 1) - 1, st.beat + 1);
        if (dive) { watches = Math.max(0, watches - 1); st.watches = watches; } // a spared fight still costs the watch
        remember();
        const many = nm.length > 1;
        const end = many ? pick([' back away, then turn and go.', ' hold a moment, then slip off the way they came.', ' do not wait to be asked twice. They are gone.', ' scatter into cover and do not come back.'])
          : pick([' backs away, then turns and goes.', ' holds a moment, then slips off the way it came.', ' does not wait to be asked twice. It is gone.', ' scrambles into cover and does not come back.']);
        return finishTable({
          narration: threatWon ? who + "'s warning lands. " + them + (many ? ' look at each other, drop back and are gone.' : ' weighs it, lowers its weapon and backs away.') : /\b(power|shut|switch|turn (?:it|them) off|unplug|plug|yank|cut (?:its|the) power|disable)\b/.test(said) ? who + ' cuts the power. ' + them + (many ? ' grind to a halt and go still.' : ' grinds to a halt and goes still.') : who + ' lowers the weapon. ' + them + end,
          scene: sceneName, summary: words(who + ' spared ' + them + ' at ' + sceneName + '.', 16),
          options: ['Press on', 'Look around', 'Bind wounds'],
          deed: { who, kind: 'mercy' }, xp, endCombat: true, chars, hero, dive, watches
        });
      }
    }
    /* Claude Duet, 2026-12-29 (testers 1 and 3): a typed line in a fight that isn't an attack, a spell, an item or a chip was
       dropped without a word. Say what came of it before the round. */
    /* Claude Duet, 2026-12-29 (tester 3): typed combat tricks (grit in the eyes, a tin of gunpowder, a gift tossed to the shaman,
       tripping, a feint) all got "the fight leaves no room for it". A trick is now a Dexterity roll (DC 12, Charisma for a gift or
       a lure); on a success the foe loses its attacks this round. */
    let trickLine = '';
    // Grok (Builder), 2027-01-02 (batch 18): a foe's name, such as "Ash Crow", is not the hero throwing ash.
    let trickSaid18 = said;
    if (st.combat && said) {
      const names18 = [];
      for (const m of st.combat.pack || []) for (const nm of [m.name, m.base]) if (nm) names18.push(String(nm).toLowerCase());
      names18.sort((x, y) => y.length - x.length);
      for (const nm of names18) trickSaid18 = trickSaid18.split(nm).join(' ');
    }
    if (st.combat && leadAct && said && !threatSaid && !rolls.some(r => r.startsWith(leadAct.who + ': '))
      && /\b(grit|sand|dirt|dust|ash|powder|gunpowder|smoke|flash|flare|blind|distract|feint|trip|tangle|lure|bait|startle|decoy|throw (?:food|meat|scraps|a gift)|toss (?:food|meat|scraps|a gift|it)|offer (?:it |them |the \w+ )?(?:food|a gift|meat|scraps)|gift|shout to startle|bang|clang|kick (?:over|up))\b/.test(trickSaid18)) {
      const tf = (st.combat.pack || []).find(m => m.hp > 0);
      const tc = chars.find(x => x.name === leadAct.who) || chars[0];
      if (tf && tc) {
        const social = /\b(gift|offer|lure|bait|food|meat|scraps)\b/.test(said);
        const r = await dice(tools, '1d20', leadAct.who + (social ? ' Persuasion' : ' Dexterity'));
        const total = r.total + mod(((tc.stats || {})[social ? 'cha' : 'dex']));
        if (total >= 12 && !(tf.boss || st.combat.floorBoss)) {
          st.combat.trickStun = tf.name;
          trickLine = leadAct.who + (social ? ' makes the offer (' + total + ' against 12). ' + tf.name + ' hesitates, distracted, and holds back this round.' : "'s trick works (" + total + ' against 12). ' + tf.name + ' reels, half-blind, and loses its attacks this round.');
        } else trickLine = leadAct.who + (social ? ' makes the offer (' + total + ' against 12), but ' + tf.name + ' wants none of it.' : ' tries it (' + total + ' against 12), but ' + tf.name + ' shakes it off.') + (tf.boss || st.combat.floorBoss ? ' Something this strong does not fall for tricks.' : '');
      }
    }
    const fightAck = (() => {
      if (!st.combat || !leadAct || !said || rolls.some(r => r.startsWith(leadAct.who + ': '))) return '';
      const bcAck = chars.find(x => x.name === leadAct.who);
      const btAck = typedCastNow[leadAct.who] || (bcAck ? b15Cast(bcAck, leadAct.text) : null);
      if (btAck && btAck.b15) return leadAct.who + ' prepares ' + btAck.spell + '.';
      if (/^(press the attack|fall back|protect an ally|help the wounded|roll it|attack)\b/.test(said)) return '';
      const fn0 = (((st.combat.pack || []).find(m => m.hp > 0) || {}).name) || 'The foe';
      if (threatLine) return threatLine;
      if (trickLine) return trickLine;
      if (/\b(?:i|we) (?:surrender|yield|give up)\b|\bdrop (?:my|our) (?:weapons?|blades?|guns?|swords?)\b/.test(said)) return leadAct.who + ' raises empty hands. ' + fn0 + ' does not take the surrender and keeps coming.'; // Claude Duet, 2026-12-30 (tester 3, entry 78): "I drop my blade and surrender" read as sparing the foe
      if (spareSaid) return pick([leadAct.who + ' offers to let ' + fn0 + ' go. ' + fn0 + ' will not take it. This one fights to the end.', leadAct.who + ' holds back a blow, but ' + fn0 + ' only presses harder. There is no walking away from this fight.']); // Claude Duet, 2026-12-29 (tester 1): a boss or last fight won't take mercy; say so
      if (/\bbardic inspiration\b/.test(said)) return leadAct.who + ' calls out encouragement. A Bard gives inspiration during the fight when an ally needs help to land a blow.';
      if (/\b(?:lay(?:s)? on hands|second wind|inspir(?:e|es|ation))\b/.test(said)) return '';
      if (/\b(attack|strike|hit|shoot|stab|slash|swing|smash|charge|fire at|cast|throw|use|drink|heal|help|protect|guard|shield|flee|retreat|run away|fall back|lunge|lunges|rush|go at|cut|bash|punch|kick|thrust|jab|tackle|ram|club|cleave|chop|aim|fire|shove|bite|claw|grapple|engage|go for|take (?:a|my) swing)\b/.test(said)) return ''; // Claude Duet, 2026-12-30 (tester 3): "a quick prayer, then lunge at the Wire Wraith" lost the attack
      const fn = (((st.combat.pack || []).find(m => m.hp > 0) || {}).name) || 'The foe', who = leadAct.who;
      if (toOthers || /\b(or (?:i|we)(?:'ll| will) kill|back off|clear off|get lost|last chance|leave now)\b/.test(said)) return pick([who + ' orders ' + fn + ' to clear off. ' + fn + ' hesitates, weighing it, then comes on anyway.', who + ' tells ' + fn + ' to go while it still can. ' + fn + ' only answers with the next blow.', fn + ' hears the warning from ' + who + ' and wavers. Not enough. It keeps coming, if a little warier.']); // Claude Duet, 2026-12-29 (tester 3): a threat to a foe is not travel
      if (/\b(pray(?:s|ing|ers?)?|give thanks)\b/.test(said) && !/\b(spell|sacred flame|guiding bolt)\b/.test(said)) return pick([who + ' spends the moment on a prayer instead of a blow. The fight does not wait for it.', who + ' lowers the weapon long enough to say the words, and lands no blow this round.', who + ' prays instead of striking, and ' + fn + ' keeps coming.']); // Claude Duet, 2026-12-29
      if (/\b(surrender|give up|yield|drop (?:my|our) weapons?)\b/.test(said)) return who + ' raises empty hands. ' + fn + ' does not take the surrender and keeps coming.';
      if (/\b(talk|say|shout|yell|call out|ask|tell|plead|reason|negotiate|parley|taunt)\b/.test(said)) { // Claude Duet, 2026-12-29 (tester 3): one line every time read as ignored
        const person = /\b(bandit|raider|hunter|guard|watch|cultist|soldier|thug|scav|goblin|brigand|outlaw|merc|knight|acolyte|priest|thief|smuggler|warden|enforcer|deserter|pirate|duelist|ganger|zealot|agent|captain|boss|man|woman|kobold|orc|human)/i.test(fn);
        const taunt = /\btaunt|mock|insult\b/.test(said);
        if (person) return pick(taunt ? [who + ' jeers at ' + fn + '. ' + fn + ' bares teeth and comes in harder.', fn + ' snarls back at ' + who + ' and swings wide with anger.', who + "'s words land. " + fn + ' spits and keeps coming.']
          : [who + ' calls out to ' + fn + '. "Too late for talk," ' + fn + ' says, and keeps coming.', fn + ' hears ' + who + ' out for half a breath, then shakes their head. "Not today."', who + ' tries to reason with ' + fn + '. ' + fn + ' laughs once and raises a weapon.', fn + ' shouts back over the noise: "Drop it and walk away, then!" The fight goes on.', who + ' calls for a truce. ' + fn + ' glances at the others, unsure, but does not lower a weapon yet.']);
        return pick([who + ' calls out to ' + fn + '. It only bristles and keeps coming.', fn + ' pauses at ' + who + "'s voice, head cocked, then lunges anyway.", who + ' speaks low and steady. ' + fn + ' circles, wary, but does not back off.', fn + ' snaps at the sound of ' + who + "'s voice. Words mean nothing to it.", who + "'s shout makes " + fn + ' flinch, but only for a moment.']);
      }
      if (/\b(hide|duck|take cover)\b/.test(said)) return who + ' gets low behind what cover there is.';
      if (/\b(carry|drag|pull|lift)\b/.test(said)) return who + ' gets a grip and starts hauling, but there is no time to get clear this round.';
      return who + ' tries it, but the fight leaves no room for it this round.';
    })();
    globalThis.GOC_TDM_FIGHT = !!st.combat;
    const fleeMe = (leadAct && leadAct.who) || (actions[0] && actions[0].who); // Claude Duet, 2026-12-29: the player's own line, not the first companion's
    if (st.combat && /fall back|flee|retreat|run away/.test(said) && !rolls.some(r => /attack|save/i.test(r) && (!/^[^:]{1,40}: /.test(r) || (fleeMe && r.startsWith(fleeMe + ': '))))) {
      const gn = (st.combat.pack || []).filter(m => m.hp > 0).map(m => m.name), gone = gn.length > 1 ? gn.slice(0, -1).join(', ') + ' and ' + gn[gn.length - 1] : gn[0] || 'The foe';
      const fgeo = st.combat.geo;
      st.fled = { pack: (st.combat.pack || []).filter(m => m.hp > 0).map(m => Object.assign({}, m)), geo: fgeo || null, scene: sceneName };
      /* Claude Duet, 2027-01-01 (tester 3 entry 98): after a retreat and a trip to town, the refinery foes came back at full HP and the
         dead Wire Wraiths stood up again. The job's fight remembers who was left and how hurt they were (non-boss fights). */
      { const fk = fledKey(fgeo, st.combat && st.combat.watch); if (fk && st.fled.pack.length) (st.fledAt || (st.fledAt = {}))[fk] = st.fled.pack.map(m => Object.assign({}, m)); } // 2027-01-01 (tester 3 entry 99): area fights too // Claude Duet, 2026-12-22 (playtest round 8): "Circle back" finds them again
      st.combat = null;
      st.phase = '';
      if (fgeo && st.geo) { st.geo.dest = null; st.phase = st.geo.at === 'town' ? 'town' : 'area'; }
      remember();
      return finishTable({
        narration: 'You break off. ' + gone + (gn.length > 1 ? ' do not follow far.' : ' does not follow far.'), // Claude Duet, 2026-12-19: one foe "does"; 2026-12-31 (tester 3, entry 87): only foes still standing
        scene: sceneName, summary: 'Fled a fight at ' + sceneName + '.',
        options: ['Catch your breath', 'Look for another way', 'Circle back'],
        endCombat: true, chars, hero, dive, watches
      });
    }

    /* Claude Duet, 2026-12-22 (playtest round 8): after breaking off from a Rift Goblin, "Circle back" started a fight with three
       Mutant Rats instead. It goes back to the foes you left, as hurt as you left them. Any other step lets them go. */
    if (!st.combat && st.fled && /\bcircle back\b/.test(said) && st.fled.pack.length) {
      const fp = st.fled; delete st.fled; remember();
      return startFight('You circle back to where you broke off.', { pack: fp.pack, scene: fp.scene, geo: fp.geo || undefined });
    }
    if (st.fled && !st.combat && !/\b(circle back|catch (?:your|our|my) breath|short rest|bind|rest)\b/.test(said)) { delete st.fled; remember(); }
    /* Claude Duet, 2026-12-23 (playtest round 9): the rival contestants' room (see the Dive scene rooms): help them, watch, or
       pick over what they leave. Helping is a fight beside them; watching costs nothing and gains nothing; picking over the
       leftovers pays a little coin and costs the crowd's goodwill. Any other step walks past. */
    if (st.rivals && !st.combat && !rolls.length) {
      const rv = st.rivals; delete st.rivals; remember();
      if (/\b(help|join|fight|assist|attack)\b/.test(said))
        return startFight('You throw in with the rival contestants. They hold the monster\'s flank while you take its front.', { scene: rv.scene });
      if (/\b(watch|wait|hide|cover|observe)\b/.test(said))
        return finishTable({ narration: pick(['You keep to cover and watch. The rivals win, barely, and limp off without seeing you. You learned how this floor\'s monsters move, and it cost you nothing.', 'You watch from cover. The monster drives the rivals off and slinks away hurt. Nobody saw you, and the way ahead is clear.']), scene: rv.scene, summary: 'Watched the rivals fight.', options: ['Press on', 'Look around', 'Bind wounds'], chars, hero, dive, watches });
      if (/\b(pick|loot|scaveng|leftover|take what)\b/.test(said)) {
        const fl0 = +((prompt.match(/DIVE: floor (\d+)/) || [])[1] || 1);
        const coins = Math.max(5, Math.round((5 + Math.random() * 15) * fl0));
        const who = (chars.find(c => c.human && c.hp > 0) || chars.find(c => c.hp > 0) || chars[0] || {}).name;
        return finishTable({ narration: 'You wait until the noise stops, then pick through what the rivals dropped: ' + coins + ' gp in loose coin and nothing else worth carrying. ' + (world === 'P' ? 'Somewhere above, a watcher\'s lantern turns your way.' : 'Somewhere a camera drone hums, and the crowd boos.') + ' The rivals will remember your faces.', scene: rv.scene, summary: 'Picked over what the rivals left.', options: ['Press on', 'Look around', 'Bind wounds'], loot: who ? [{ who, item: coins + ' gp' }] : [], chars, hero, dive, watches });
      }
    }

    /* Grok (Builder), 2026-12-27 (Run 5): the patron's altar / sponsor booth (see the Dive scene rooms). Dancing or singing
       earns the offered coins; any other step walks past. */
    if (st.patron && !st.combat && !rolls.length) {
      const pt = st.patron; delete st.patron; remember();
      const sings = pt.act === 'sings';
      if ((sings ? /\b(sing|sings|singing|song|perform|dance)/ : /\b(danc|perform)/).test(said) || /\b(take|accept|claim) (the|their) offer\b/.test(said)) {
        const who = (chars.find(c => c.human && c.hp > 0) || chars.find(c => c.hp > 0) || chars[0] || {}).name;
        st.beat = Math.min((beats.length || 1) - 1, st.beat + 1);
        if (dive) watches = Math.max(0, watches - 1);
        st.watches = watches;
        remember();
        return finishTable({
          narration: (sings ? 'You sing for the camera, and the sponsor booth lights up and pays out ' : 'You dance before the altar, and the patron\u2019s offering appears: ') + pt.n + ' ' + pt.coin + '.', // Grok (Builder), 2026-12-31 (batch 13): the next turn describes the next room; don't print it twice
          scene: pt.scene, summary: (sings ? 'Sang for ' : 'Danced for ') + pt.n + ' ' + pt.coin + '.',
          options: ['Press on', 'Search the area', 'Bind wounds'],
          loot: who ? [{ who, item: pt.n + ' ' + pt.coin }] : [], chars, hero, dive, watches
        });
      }
    }

    if (st.combat && chars.length && chars.every(downNow)) {
      const foe0 = st.combat;
      const ds0 = foe0.ds || (foe0.ds = {});
      const l0 = [], c0 = [];
      await rollDeathSaves(ds0, chars, l0, c0);
      if (chars.every(c => c.hp <= 0)) return defeatScene(foe0, ds0, l0, c0);
      // someone rolled a 20 and is back up: carry the save lines into this turn
      foe0.savedLines = l0; foe0.savedChanges = c0;
    }

    /* Grok (Builder), 2026-12-27 (tester 4): mid-fight, "give Yan a Blood Clotting Pill", "I drink a salve" and the like were
       played as a plain round and the item was never used. In a fight, giving or using a healing item on an ally or oneself now
       uses it (useItem, so the page takes it from the bag) and heals, or says plainly that none is carried or none is needed.
       The fight stays on either way. With no rolls yet the turn is the item, and the foes still strike; with rolls, the heal
       joins the round. */
    let itemHeal = null;
    if (st.combat && leadAct && said && /\b(?:give|gives|hand|hands|pass|feed|administer|use|uses|drink|drinks|take|takes|swallow|quaff|apply|applies)\b/.test(said)
        && /\b(?:stim-?packs?|potions?|pills?|salves?|painkillers?|elixirs?|tonics?)\b/.test(said) && !/\b(?:attack|strike|shoot|throw)\b/.test(said)) {
      const actor = chars.find(c => c.name === leadAct.who) || chars.find(c => c.human) || chars[0];
      const HEALANY = /^(?:\d+\s+)?(stim-?packs?|healing potions?|potions? of (?:greater )?healing|blood clotting pills?|healing salves?|herbal salves?|old world painkillers?|painkillers?)\b/i;
      const wantKind = /stim/.test(said) ? /stim-?pack/i : /pill/.test(said) ? /pill/i : /salve/.test(said) ? /salve/i : /painkiller/.test(said) ? /painkiller/i : /greater/.test(said) ? /greater healing/i : /potion/.test(said) ? /potion/i : null;
      const entries = c => String((c && c.gear) || '').split(/;\s*/).map(x => x.trim()).filter(Boolean);
      const findItem = c => entries(c).find(x => HEALANY.test(x) && (!wantKind || wantKind.test(x)) && (/greater/i.test(x) === /greater/i.test(said) || !/potion/i.test(x)));
      const others = chars.filter(c => c !== actor && c.hp > 0);
      const named = chars.find(c => c !== actor && new RegExp('\\b' + String(c.name).toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(said));
      const give = /\b(?:give|gives|hand|hands|pass|feed|administer)\b/.test(said);
      let target = named || (give ? (others.filter(c => c.hp < c.max).sort((a, b) => a.hp / a.max - b.hp / b.max)[0] || others[0] || actor) : actor);
      const holder = findItem(actor) ? actor : (target && target !== actor && findItem(target) ? target : chars.find(c => c.hp > 0 && findItem(c)) || null);
      const fightOpts = ['Press the attack', 'Fall back', chars.length < 2 ? null : canHelp(chars) ? 'Help the wounded' : 'Protect an ally'].filter(Boolean);
      const liveFoes = (st.combat.pack || []).filter(m => m.hp > 0);
      const combatants = liveFoes.map(m => ({ name: m.name, hp: m.hp, max: m.max, ac: m.ac }));
      const lines = [], changes = [];
      if (!holder) {
        lines.push(actor.name + ' has no healing item to ' + (give && target !== actor ? 'give ' + target.name : 'use') + '. The fight goes on.');
      } else if (target.hp >= target.max) {
        lines.push(target.name + ' is already at full hit points (' + target.hp + '/' + target.max + '), so the healing item stays in the bag. The fight goes on.');
      } else {
        const held = findItem(holder);
        const itemName = held.replace(/^\d+\s+/, '').replace(/\s*\(.*$/, '').replace(/\s*[×x]\s*\d+\s*$/, '').trim();
        const healDie = /greater/i.test(itemName) ? '4d4+4' : /pill/i.test(itemName) ? '1d4+1' : /salve|painkiller/i.test(itemName) ? '1d4' : '2d4+2';
        const hr = await dice(tools, healDie, holder.name + ' ' + itemName);
        const was = Math.max(0, target.hp), now = Math.min(target.max, was + Math.max(1, hr.total)), got = now - was;
        target.hp = now;
        changes.push({ who: target.name, hp: got, removeCondition: was <= 0 ? 'unconscious' : '' });
        changes.push({ who: holder.name, useItem: itemName });
        if (was <= 0 && st.combat.ds) delete st.combat.ds[target.name];
        lines.push((holder === target ? target.name + ' uses ' + withArticle(itemName.toLowerCase()) + ' and regains ' : holder.name + ' gives ' + withArticle(itemName.toLowerCase()) + ' to ' + target.name + ': ' + target.name + ' regains ') + got + (got === 1 ? ' hit point (' : ' hit points (') + now + '/' + target.max + ').');
      }
      if (rolls.length) itemHeal = { lines, changes };
      else {
        for (const m of liveFoes) {
          const ups = chars.filter(c => c.hp > 0 && !c.dead);
          if (!ups.length) break;
          const t = ups[Math.floor(Math.random() * ups.length)];
          const ar = await dice(tools, '1d20' + sg(m.atk || 0), m.name + ' attack');
          if (ar.total >= t.ac) { const dr = await dice(tools, m.dmg || '1d6+1', m.name + ' damage'); const dmg = Math.max(1, dr.total); t.hp -= dmg; changes.push({ who: t.name, hp: -dmg, addCondition: t.hp <= 0 ? 'unconscious' : '' }); lines.push(m.name + ' hits ' + t.name + ' for ' + dmg + (t.hp <= 0 ? ', and ' + t.name + ' drops.' : '.')); }
          else lines.push(m.name + ' attacks ' + t.name + ' and misses.');
        }
        if (chars.length && chars.every(downNow)) {
          const l0 = [], c0 = [];
          await rollDeathSaves(st.combat.ds || (st.combat.ds = {}), chars, l0, c0);
          if (chars.every(c => c.hp <= 0)) return defeatScene(st.combat, st.combat.ds, lines.concat(l0), changes.concat(c0));
          lines.push(...l0); changes.push(...c0);
        }
        const asks = attackAsks(chars, (liveFoes[0] || {}).ac || 12, 'Against ' + liveFoes.map(m => m.name + ' (AC ' + m.ac + ')').join(', ') + '.');
        st.asked = asks.map(q => ({ who: q.who, roll: q.roll }));
        remember();
        return finishTable({
          narration: lines.join(' ') + ' ' + (liveFoes.length > 1 ? liveFoes.map(m => m.name).slice(0, -1).join(', ') + ' and ' + liveFoes[liveFoes.length - 1].name + ' are' : (liveFoes[0] || { name: 'The foe' }).name + ' is') + ' still in the fight. Roll to hit.',
          scene: sceneName, summary: 'Used a healing item while fighting at ' + sceneName + '.',
          options: fightOpts, changes, requests: asks, combatants,
          chars, hero, dive, watches
        });
      }
    }

    /* Grok (Builder), 2026-12-28 (tester 3 & 4): typed thrown items ("throw my bottle grenade") and racial/tech abilities
       ("I use Self-Repair") in a fight were ignored and answered "still in the fight. Roll to hit." Resolve them now. */
    let typedAct = null;
    if (st.combat && leadAct && said && !itemHeal) {
      const actor = chars.find(c => c.name === leadAct.who && c.hp > 0) || chars.find(c => c.human && c.hp > 0) || chars.find(c => c.hp > 0);
      const liveFoes = (st.combat.pack || []).filter(m => m.hp > 0);
      const fightOpts = ['Press the attack', 'Fall back', chars.length < 2 ? null : canHelp(chars) ? 'Help the wounded' : 'Protect an ally'].filter(Boolean);
      const runFoeCounter = async (lines, changes) => {
        const caught0 = !!st.combat.surprise;
        if (caught0) delete st.combat.surprise;
        if (!caught0) {
          for (const m of liveFoes) {
            if (m.hp <= 0) continue;
            if (((st.combat.fx || {}).asleep || {})[m.name]) { lines.push(m.name + ' is asleep.'); continue; }
            const ups = chars.filter(c => c.hp > 0 && !c.dead);
            if (!ups.length) break;
            const t = ups[Math.floor(Math.random() * ups.length)];
            const ar = await dice(tools, '1d20' + sg(m.atk || 0), m.name + ' attack');
            const tac = heroAC(t, st.combat.fx || {});
            if (ar.total >= tac) {
              const dr = await dice(tools, m.dmg || '1d6+1', m.name + ' damage');
              const dmg = Math.max(1, dr.total);
              t.hp -= dmg;
              changes.push({ who: t.name, hp: -dmg, addCondition: t.hp <= 0 ? 'unconscious' : '' });
              lines.push(m.name + ' hits ' + t.name + ' for ' + dmg + (t.hp <= 0 ? ', and ' + t.name + ' drops.' : '.'));
            } else lines.push(m.name + ' attacks ' + t.name + ' and misses.');
          }
        }
        if (chars.length && chars.every(downNow)) {
          const l0 = [], c0 = [];
          await rollDeathSaves(st.combat.ds || (st.combat.ds = {}), chars, l0, c0);
          if (chars.every(c => c.hp <= 0)) return defeatScene(st.combat, st.combat.ds, lines.concat(l0), changes.concat(c0));
          lines.push(...l0); changes.push(...c0);
        }
        return null;
      };
      // 7a. Thrown grenades / bombs / flasks / explosives
      if (actor && /\b(?:throw|throws|toss|tosses|hurl|hurls|lob|lobs|use|uses|detonate|detonates|drop|drops)\b/.test(said)
          && /\b(?:grenades?|bombs?|flasks?|molotovs?|explosives?|charges?|smoke cans?|alchemist'?s? fire|acid vials?)\b/.test(said)) {
        const THROWRE = /(?:grenades?|bombs?|flasks?|molotovs?|explosives?|charges?|smoke cans?|alchemist'?s? fire|acid vials?)/i;
        const wantWord = (said.match(/\b(bottle grenade|frag grenade|shock grenade|smoke grenade|smoke can|fire-and-smoke grenade|glow grenade|squeaky grenade|alchemist'?s? fire|acid vial|grenade|bomb|flask|molotov|explosive|charge)\b/i) || [])[1] || 'grenade';
        const ents = gearEntries(actor.gear);
        const held = ents.find(x => x.toLowerCase().includes(wantWord.toLowerCase())) || ents.find(x => THROWRE.test(x));
        const lines = [], changes = [];
        if (!held) {
          lines.push(actor.name + ' has no ' + wantWord + ' in their bag. The fight goes on.');
          if (rolls.length) typedAct = { lines, changes };
          else {
            const asks = attackAsks(chars, (liveFoes[0] || {}).ac || 12, 'Against ' + liveFoes.map(m => m.name + ' (AC ' + m.ac + ')').join(', ') + '.');
            st.asked = asks.map(q => ({ who: q.who, roll: q.roll }));
            remember();
            return finishTable({ narration: lines.join(' ') + ' Roll to hit.', scene: sceneName, summary: 'Looked for a thrown item at ' + sceneName + '.', options: fightOpts, changes, requests: asks, combatants: liveFoes.map(m => ({ name: m.name, hp: m.hp, max: m.max, ac: m.ac })), chars, hero, dive, watches });
          }
        } else {
          const itemName = held.replace(/^\d+\s+/, '').replace(/\s*\(.*$/, '').replace(/\s*[×x]\s*\d+\s*$/i, '').trim();
          const nt = (held.match(/\((.*)$/) || [])[1] || '';
          changes.push({ who: actor.name, useItem: itemName });
          spendGearOne(actor, itemName);
          if (/\bsmoke\b/i.test(itemName) && !/fire/i.test(itemName)) {
            const fx = st.combat.fx || (st.combat.fx = {});
            fx.smoke = 2;
            lines.push(actor.name + ' throws ' + withArticle(itemName.toLowerCase()) + ': thick smoke billows across the fight, blinding the foes.');
          } else {
            const dm = nt.match(/(\d+d\d+(?:\s*[+-]\s*\d+)?)\s+(acid|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|thunder|bludgeoning|slashing)/i);
            const dmgExpr = dm ? dm[1].replace(/\s+/g, '') : /frag/i.test(itemName) ? '4d6' : /fire-and-smoke/i.test(itemName) ? '2d4' : '2d6';
            const dmgType = dm ? dm[2].toLowerCase() : /frag/i.test(itemName) ? 'piercing' : /shock/i.test(itemName) ? 'lightning' : /acid/i.test(itemName) ? 'acid' : /glow/i.test(itemName) ? 'necrotic' : 'fire';
            const dc = +((nt.match(/DC\s+(\d+)/i) || [])[1] || 12);
            const conSave = /constitution/i.test(nt) || /shock|glow/i.test(itemName);
            const blast = await dice(tools, dmgExpr, actor.name + ' ' + itemName);
            const hitL = [];
            for (const m of liveFoes) {
              const sv = await dice(tools, '1d20' + sg(mod((conSave ? m.con : m.dex) || 10)), m.name + (conSave ? ' Constitution' : ' Dexterity') + ' save');
              const dealt = sv.total >= dc ? Math.max(1, Math.floor(blast.total / 2)) : Math.max(1, blast.total);
              m.hp -= dealt;
              hitL.push(m.name + ' takes ' + dealt + ' ' + dmgType + (sv.total >= dc ? ' (saved for half)' : '') + (m.hp <= 0 ? ', and it drops' : ''));
            }
            lines.push(actor.name + ' throws ' + withArticle(itemName.toLowerCase()) + ' (DC ' + dc + '): ' + hitL.join('; ') + '.');
          }
          const stillUp = (st.combat.pack || []).filter(m => m.hp > 0);
          if (!stillUp.length) {
            const packAll = st.combat.pack || [];
            st.combat = null; st.phase = '';
            if (dive) watches = Math.max(0, watches - 1);
            st.watches = watches;
            remember();
            return finishTable({
              narration: lines.join(' ') + ' The fight is over.',
              scene: sceneName, summary: 'Won a fight with ' + itemName + ' at ' + sceneName + '.',
              options: ['Search the bodies', 'Press on', 'Bind wounds'],
              changes, xp: partyXP(packAll, chars), endCombat: true, chars, hero, dive, watches
            });
          }
          if (rolls.length) typedAct = { lines, changes };
          else {
            const def = await runFoeCounter(lines, changes);
            if (def) return def;
            const asks = attackAsks(chars, stillUp[0].ac, 'Against ' + stillUp.map(m => m.name + ' (AC ' + m.ac + ')').join(', ') + '.');
            st.asked = asks.map(q => ({ who: q.who, roll: q.roll }));
            remember();
            return finishTable({
              narration: lines.join(' ') + ' ' + (stillUp.length > 1 ? stillUp.map(m => m.name).slice(0, -1).join(', ') + ' and ' + stillUp[stillUp.length - 1].name + ' are' : stillUp[0].name + ' is') + ' still in the fight. Roll to hit.',
              scene: sceneName, summary: 'Threw ' + itemName + ' at ' + sceneName + '.',
              options: fightOpts, changes, requests: asks, combatants: stillUp.map(m => ({ name: m.name, hp: m.hp, max: m.max, ac: m.ac })), chars, hero, dive, watches
            });
          }
        }
      }
      // 7b. Typed Self-Repair (Rustborn / tech self-healing ability)
      else if (actor && /\bself[- ]?repair\b/i.test(said)) {
        const hasSR = /rustborn/i.test((actor.race || '') + ' ' + (actor.notes || '') + ' ' + (actor.tech || '')) || /self[- ]?repair/i.test((actor.notes || '') + ' ' + (actor.tech || '') + ' ' + (actor.gear || ''));
        const hu = st.healUse || (st.healUse = {});
        const lines = [], changes = [];
        if (!hasSR) {
          lines.push(actor.name + ' does not have Self-Repair.');
        } else if (hu[actor.name + ':selfRepair']) {
          lines.push(actor.name + ' has already used Self-Repair and needs a rest before running it again.');
        } else if (actor.hp >= actor.max) {
          lines.push(actor.name + ' is already at full hit points (' + actor.hp + '/' + actor.max + ').');
        } else {
          const conMod = Math.max(0, mod((actor.stats || {}).con || 10));
          const sr = await dice(tools, '1d8' + sg(conMod), actor.name + ' Self-Repair');
          const was = actor.hp, now = Math.min(actor.max, was + Math.max(1, sr.total)), got = now - was;
          actor.hp = now; hu[actor.name + ':selfRepair'] = 1;
          changes.push({ who: actor.name, hp: got });
          lines.push(actor.name + ' triggers Self-Repair, welding torn plating back together and regaining ' + got + (got === 1 ? ' hit point (' : ' hit points (') + now + '/' + actor.max + ').');
        }
        if (rolls.length) typedAct = { lines, changes };
        else {
          const didRepair = changes.length > 0;
          if (didRepair) {
            const def = await runFoeCounter(lines, changes);
            if (def) return def;
          }
          const asks = attackAsks(chars, (liveFoes[0] || {}).ac || 12, 'Against ' + liveFoes.map(m => m.name + ' (AC ' + m.ac + ')').join(', ') + '.');
          st.asked = asks.map(q => ({ who: q.who, roll: q.roll }));
          remember();
          return finishTable({
            narration: lines.join(' ') + ' ' + (liveFoes.length > 1 ? liveFoes.map(m => m.name).slice(0, -1).join(', ') + ' and ' + liveFoes[liveFoes.length - 1].name + ' are' : (liveFoes[0] || { name: 'The foe' }).name + ' is') + ' still in the fight. Roll to hit.',
            scene: sceneName, summary: 'Used Self-Repair at ' + sceneName + '.',
            options: fightOpts, changes, requests: asks, combatants: liveFoes.map(m => ({ name: m.name, hp: m.hp, max: m.max, ac: m.ac })), chars, hero, dive, watches
          });
        }
      }
    }

    /* Grok (Builder), 2026-12-31 (batch 15): the page sends companions' rolls with a typed spell. Hold them until the caster rolls,
       so the named spell is not lost and replaced by an automatic one. */
    if (st.combat && rolls.length) {
      const waiting = chars.find(c => c.hp > 0 && typedCastNow[c.name] && !rolls.some(r => r.startsWith(c.name + ': ')));
      if (waiting) {
        const liveW = (st.combat.pack || []).filter(m => m.hp > 0);
        if (liveW.length) {
          const previous = st.combat.heldRolls || [];
          st.combat.heldRolls = previous.filter(r => !rolls.some(x => x.split(':')[0] === r.split(':')[0])).concat(rolls);
          st.combat.typedCast = Object.assign({}, st.combat.typedCast || {}, typedCastNow);
          const sp = typedCastNow[waiting.name].spell;
          const asks = attackAsks([waiting], liveW[0].ac, waiting.name + ' casts ' + sp + '. Against ' + liveW.map(m => m.name + ' (AC ' + m.ac + ')').join(', ') + '.');
          st.asked = asks.map(q => ({ who: q.who, roll: q.roll }));
          remember();
          return finishTable({
            narration: waiting.name + ' prepares ' + sp + '. Roll for the spell.',
            scene: sceneName, summary: waiting.name + ' prepares ' + sp + '.',
            options: ['Press the attack', 'Fall back', chars.length < 2 ? null : 'Protect an ally'].filter(Boolean),
            requests: asks, combatants: liveW.map(m => ({ name: m.name, hp: m.hp, max: m.max, ac: m.ac })),
            chars, hero, dive, watches
          });
        }
      }
    }
    /* Claude Duet, 2026-12-30 (tester 3): "a quick prayer, then stab at the Wire Wraith" sent the companions' rolls with no roll
       for the player's hero, so the round ran without the hero's attack and the foes got a free round. A typed attack with no
       roll of the hero's own now holds the round: the companions' rolls wait, and the hero rolls to hit first. */
    if (st.combat && rolls.length && leadAct && humanNames.has(leadAct.who) && said && !rolls.some(r => r.startsWith(leadAct.who + ': '))
      && /\b(attack|strike|hit|shoot|stab|slash|swing|smash|charge|fire at|lunge|lunges|rush|go at|cut|bash|punch|kick|thrust|jab|tackle|club|cleave|chop|go for|take (?:a|my) swing)\b/.test(said)
      && !/\b(cast|casts|spell|heal|help|protect|guard|flee|retreat|run away|fall back|spare|mercy|drink|use)\b/.test(said) && !threatSaid && !trickLine) {
      const me = chars.find(c => c.name === leadAct.who);
      const liveH = (st.combat.pack || []).filter(m => m.hp > 0);
      if (me && me.hp > 0 && liveH.length) {
        st.combat.heldRolls = rolls.filter(r => !r.startsWith(leadAct.who + ': '));
        /* Claude Duet, 2027-01-01 (tester 3 entry 99): with no foe named, pick the foe the round will really strike (the weakest one the
           hero can reach past the front line), not the first in the list, so "goes for X" and the blow agree. */
        let tgt = liveH.find(m => said.includes(String(m.name).toLowerCase())) || liveH.find(m => m.base && said.includes(String(m.base).toLowerCase()));
        if (!tgt) { try { if (window.gocRows && st.combat.rows) tgt = gocRows.heroTarget(st.combat, me, liveH, said, cantripOf(me), []); } catch (e) {} }
        if (!tgt) tgt = liveH.slice().sort((a, b) => a.hp - b.hp)[0];
        const asks = attackAsks([me], tgt.ac, 'Against ' + tgt.name + ' (AC ' + tgt.ac + '). On a hit, the DM rolls the damage.');
        st.asked = asks.map(q => ({ who: q.who, roll: q.roll }));
        st.combat.heldTarget = { who: me.name, name: tgt.name }; // Claude Duet, 2027-01-01 (tester 3 entry 97): the roll asked "against Smog Hulk" must land on Smog Hulk, not the weakest foe
        remember();
        const pray = /\b(pray(?:s|ing|ers?)?|prayer|give thanks)\b/.test(said);
        return finishTable({ narration: (pray ? pick([me.name + ' mutters a prayer and goes for ' + tgt.name + '.', me.name + ' says the words under their breath and closes on ' + tgt.name + '.']) : (!pray && /\b(shoot|shoots|shooting|fire at|fires at|longbow|shortbow|bow|crossbow|arrow|arrows)\b/.test(said) && /\b(shoot|shoots|shooting|fire at|fires at|loose|aim|aims)\b/.test(said)
          ? pick([me.name + ' takes aim at ' + tgt.name + '.', me.name + ' lines up a shot at ' + tgt.name + '.'])
          : pick([me.name + ' goes for ' + tgt.name + '.', me.name + ' closes on ' + tgt.name + '.']))) + ' Roll to hit.', scene: sceneName, summary: me.name + ' attacks ' + tgt.name + '.', options: ['Press the attack', 'Fall back', chars.length < 2 ? null : 'Protect an ally'].filter(Boolean), requests: asks, combatants: liveH.map(m => ({ name: m.name, hp: m.hp, max: m.max, ac: m.ac })), chars, hero, dive, watches });
      }
    }
    if (st.combat && st.combat.heldRolls && rolls.length) { // the companions' rolls held above join the hero's roll
      for (const r of st.combat.heldRolls) { const w = r.split(':')[0]; if (!rolls.some(x => x.split(':')[0] === w)) rolls.push(r); }
      delete st.combat.heldRolls;
    }
    if (st.combat && rolls.length) {
      const foe = st.combat;
      const pack = (foe.pack && foe.pack.length) ? foe.pack : (foe.name ? [{ name: foe.name, base: foe.name, hp: foe.hp, max: foe.max || foe.hp, ac: foe.ac, atk: foe.atk || 3, dmg: foe.dmg || '1d6+1', attacks: foe.attacks || 1, dex: foe.dex || 10, cr: foe.cr || '1' }] : []);
      const pos = layoutOf(chars, pack, prompt, foe.pos);
      const lines = [];
      const changes = [];
      const saveRolls = [];
      const attackRolls = [];
      const stealthRolls = [];
      const ds = foe.ds || (foe.ds = {});
      const heldTgt = foe.heldTarget; delete foe.heldTarget; // Claude Duet, 2027-01-01: one round only
      if (foe.savedLines) { lines.push(...foe.savedLines); changes.push(...foe.savedChanges); delete foe.savedLines; delete foe.savedChanges; }
      if (typedAct) { lines.push(...typedAct.lines); changes.push(...typedAct.changes); typedAct = null; }
      else if (fightAck) lines.push(fightAck); // Claude Duet, 2026-12-29 (testers 1 and 3)
      if (itemHeal) { lines.push(...itemHeal.lines); changes.push(...itemHeal.changes); itemHeal = null; } // Grok (Builder), 2026-12-27 (tester 4): a healing item given or used this round
      else await rollDeathSaves(ds, chars.filter(downNow), lines, changes);
      if (window.gocRows && foe.rows) { try { await gocRows.round(foe, chars, prompt, { said, actions, dice, tools, sg, heroAC: c => heroAC(c, foe.fx || {}), lines, changes }); } catch (e) {} } // Claude Duet, 2026-12-21 (rows): row moves, parting swings, Protect an ally
      let healTried = false; // Claude Duet, 2026-12-19 (playtest): one try to help the downed per round, not the player's and then a companion's
      { const h = await healTurn(); healTried = h.lines.length > 0; lines.push(...h.lines); changes.push(...h.changes); } // Claude, 2026-12-12 (playtest): "Help the wounded" in a round with rolls
      const parsed = attachRolls(rolls.map(parseRollLine).filter(Boolean), chars, foe.asked || st.asked || []);
      for (const row of parsed) {
        const who = chars.find(x => x.name === row.who);
        if (who && who.hp <= 0) continue;
        if (/save/i.test(row.what)) saveRolls.push(row);
        else if (/attack/i.test(row.what)) {
          const ab = who ? archeryBonus(who) : 0; // Grok (Builder), 2026-12-28: page rollMod omits Archery +2 on ranged attacks
          if (ab) { row.total += ab; row.archery = ab; }
          attackRolls.push(row);
        }
        else if (/stealth|hide/i.test(row.what)) stealthRolls.push(row);
      }
      const heldN = window.gocRows && foe.rows ? (() => { try { return gocRows.holdBack(foe, chars, attackRolls, cantripOf, lines); } catch (e) { return 0; } })() : 0; // Claude Duet, 2026-12-21 (rows): a melee hero in the back row holds back
      /* Claude Duet, 2026-12-18 (tester bug: hide was ignored in a fight): a hero who took the Hide action rolled Stealth
         against the foes' passive Perception. Hidden, their next attack has advantage and the foes go for someone they can
         see. Attacking gives them away again. */
      foe.hidden = foe.hidden || {};
      for (const r of attackRolls) if (foe.hidden[r.who]) delete foe.hidden[r.who];
      for (const r of stealthRolls) {
        const dc = (foe.hideTry && foe.hideTry[r.who]) || foesSpotDC(pack);
        const okHide = r.total >= dc;
        if (okHide) { foe.hidden[r.who] = true; lines.push(r.who + ' slips out of sight (' + r.total + ' vs DC ' + dc + '). Their next attack has advantage, and the foes look for someone else.'); }
        else lines.push(r.who + ' tries to hide, but ' + ((pack.find(m => m.hp > 0) || pack[0] || { name: 'the foe' }).name) + ' still sees them (' + r.total + ' vs DC ' + dc + ').');
      }
      delete foe.hideTry;
      if (foe.pending && saveRolls.length) {
        const pend = foe.pending;
        for (const sv of saveRolls) {
          const c = chars.find(x => x.name === sv.who);
          if (!c) continue;
          const aura = auraOf(); // Grok, 2026-12-12 (class powers): Aura of Protection
          if (aura && !sv.aura) { sv.aura = aura; sv.total += aura; }
          const failed = sv.total < pend.dc;
          // Claude, 2026-12-12 (class powers): Evasion (Rogue, Monk), Dodge Roll (Player), Flowing Body (Cultivator), 7th level:
          // on a Dexterity save for half, success takes nothing and failure takes half.
          const evade = /dex/i.test(String(sv.what || '')) && pend.half && (+c.level || 1) >= 7 && /rogue|monk|^player$|cultivator/i.test(String(c.cls || ''));
          if (pend.dmg && (failed || pend.half) && !(evade && !failed)) {
            const dmg = await dice(tools, pend.dmg, 'lair');
            const dealt = evade ? Math.max(1, Math.floor(dmg.total / 2)) : failed ? Math.max(1, dmg.total) : Math.floor(dmg.total / 2);
            if (dealt > 0) {
              c.hp -= dealt;
              changes.push({ who: c.name, hp: -dealt, addCondition: c.hp <= 0 ? 'unconscious' : (failed ? (pend.condition || '') : '') });
              lines.push(c.name + (failed ? ' fails the lair save (' : ' saves for half (') + sv.total + ' vs DC ' + pend.dc + ') and takes ' + dealt + '.');
            } else lines.push(c.name + ' resists the lair (' + sv.total + ' vs DC ' + pend.dc + ').');
          } else if (failed && pend.condition) {
            changes.push({ who: c.name, addCondition: pend.condition });
            lines.push(c.name + ' fails (' + sv.total + ' vs DC ' + pend.dc + ') and is ' + pend.condition + '.');
          } else if (failed) lines.push(c.name + ' fails the lair save (' + sv.total + ' vs DC ' + pend.dc + ').');
          else lines.push(c.name + ' resists the lair (' + sv.total + ' vs DC ' + pend.dc + ').');
        }
        foe.pending = null;
      }
      const roundHadAttacks = attackRolls.length > 0 || stealthRolls.length > 0 || heldN > 0; // Claude, 2026-12-12 (class powers): foes still act when a spell or a rescue replaced every attack
      // Claude, 2026-12-12: critical hits first, then the player's own heroes, then AI companions, so a player's
      // natural 20 never lands on a foe the companions already dropped (it used to vanish without a line).
      /* Claude, 2026-12-12 (playtest): companions kept swinging while the player's hero bled out beside them; most hero
         deaths in 250 test games went that way. Now one companion who is standing spends their turn on the downed hero:
         a healing spell or Lay on Hands if they have one, otherwise a Medicine check to stabilise. */
      {
        /* Grok (Builder), 2026-12-28 (tester 1/3/4): companions now rescue ANY dying ally (not just the human hero — a dying
           companion like Hua Wenlan was ignored), prioritizing healers, then healing-item carriers, then best Medicine bonus. */
        const heroOf = c => c.human || (!chars.some(x => x.human) && c === chars[0]);
        const dyingList = healTried ? [] : chars.filter(c => c.hp <= 0 && !(ds[c.name] && (ds[c.name].dead || ds[c.name].stable)))
          .sort((a, b) => (heroOf(b) ? 1 : 0) - (heroOf(a) ? 1 : 0));
        const downAlly = dyingList[0] || null;
        const canHeal = c => { const lv = +c.level || 1, k = String(c.cls || ''), used = (st.healUse || {})[c.name] || 0;
          if (/paladin/i.test(k)) return used < 5 * lv;
          if (/cleric|druid|bard|artificer/i.test(k)) return used < (lv >= 5 ? lv + 4 : lv + 1);
          if (/ranger/i.test(k) && lv >= 2) return used < lv;
          return false; };
        const hasHealBag = c => gearEntries(c.gear).some(x => HEALBAG.test(x));
        const medScore = c => mod((c.stats || {}).wis) + (/medicine/.test(c.skills || '') ? prof(c.level) : 0);
        const buddy = downAlly && chars.filter(c => !heroOf(c) && c.hp > 0 && c !== downAlly && attackRolls.some(r => r.who === c.name))
          .sort((a, b) => (canHeal(b) - canHeal(a)) || (hasHealBag(b) - hasHealBag(a)) || (medScore(b) - medScore(a)))[0];
        if (buddy) {
          const h = await healTurn({ actor: buddy, target: downAlly });
          lines.push(...h.lines); changes.push(...h.changes);
          // Claude (helper), 2026-12-12 (balance): Healing Word is a bonus action, so the healer still attacks this turn.
          if (!h.lines.some(l => /Healing Word/.test(l))) for (let i = attackRolls.length - 1; i >= 0; i--) if (attackRolls[i].who === buddy.name) attackRolls.splice(i, 1);
        }
      }
      /* Claude, 2026-12-12 (class powers): what each hero does at the start of their turn, before the attack rolls land.
         Rage, Indulge, Gorge, Mage Armor, area spells (Fireball, Spirit Guardians), and extra strikes the DM rolls itself:
         Action Surge, Flurry of Blows, Glutton's Surge. */
      const fx = foe.fx || (foe.fx = {}), rnd = {};
      if (st.combat && st.combat.trickStun) { (rnd.stunned = rnd.stunned || {})[st.combat.trickStun] = true; delete st.combat.trickStun; } // Claude Duet, 2026-12-29: a typed trick that worked
      for (const c of chars) {
        if (!pack.some(m => m.hp > 0)) break; // an area spell already ended the fight
        if (c.hp <= 0 || !attackRolls.some(r => r.who === c.name)) continue;
        const n = c.name, lv = lvOf(c), s = c.stats || {};
        const living = () => pack.filter(m => m.hp > 0);
        /* Grok (Builder), 2026-12-31 (batch 15): resolve the spell the player named, before any automatic spell. */
        const b15t = typedCastNow[n];
        if (b15t && b15t.b15) {
          const sp = b15t.spell, tx = String(b15t.text || ''), dc = spellDC(c);
          const br = attackRolls.find(r => r.who === n && !r.power) || attackRolls.find(r => r.who === n);
          for (let i = attackRolls.length - 1; i >= 0; i--) if (attackRolls[i].who === n) attackRolls.splice(i, 1);
          if (fx[n + ':beast'] > 0) { lines.push(n + ' cannot cast ' + sp + ' while in beast form.'); continue; }
          if (sp === 'Channel Divinity') {
            rnd[n + ':spell'] = true;
            const tx17 = String(b15t.text || ''), sub17 = String(c.sub || '');
            if (lv < 2) { lines.push(n + ' cannot use Channel Divinity until 2nd level.'); continue; }
            if (useCount(c, 'cd') >= (lv >= 6 ? 2 : 1)) { lines.push(n + ' has already used Channel Divinity and must rest before using it again.'); continue; }
            const foes17 = living();
            const kind17 = m => [m.name, m.base, m.kind, m.type, m.raw].filter(Boolean).join(' ');
            const undead17 = /\bundead\b|\b(zombie|skeleton|ghoul|wraith|ghost|lich|vampire|revenant|mummy)s?\b/i;
            const construct17 = /\bconstructs?\b|\b(drone|robot|android|golem|automaton|turret|mech)s?\b/i;
            const machine17 = /domain of the machine/i.test(sub17);
            let mode17 = /\b(?:turn(?:s|ing)? (?:the )?undead)\b/.test(tx17) ? 'turn' :
              machine17 && /\boverride\b/.test(tx17) ? 'override' :
              machine17 && /\boverclock\b/.test(tx17) ? 'overclock' :
              /\bshutdown\b/.test(tx17) ? 'shutdown' : '';
            if (!mode17) {
              if (machine17) mode17 = foes17.some(m => construct17.test(kind17(m))) ? 'override' : 'overclock';
              else if (/heavenly dao/i.test(sub17)) mode17 = 'judgment';
              else mode17 = 'turn';
            }
            if (mode17 === 'overclock') {
              const ally17 = chars.find(h => h !== c && h.hp > 0 && !h.dead && tx17.includes(h.name.toLowerCase())) ||
                chars.find(h => h !== c && h.hp > 0 && !h.dead && attackRolls.some(r => r.who === h.name && !r.power)) || c;
              const base17 = ally17 !== c ? attackRolls.find(r => r.who === ally17.name && !r.power) : null;
              const target17 = foes17.find(m => tx17.includes(m.name.toLowerCase())) || foes17.slice().sort((a, b) => a.hp - b.hp)[0];
              if (!target17) continue;
              useOne(c, 'cd');
              const ar17 = await dice(tools, '1d20' + sg(attackBonus(ally17)), ally17.name + ' Overclock attack');
              if (ar17.total >= target17.ac) {
                const dr17 = await dice(tools, ally17.cls && /wizard|sorcerer|cleric|druid|bard|warlock/i.test(ally17.cls) ? '1d8' : '1d8' + sg(Math.max(mod((ally17.stats || {}).str), mod((ally17.stats || {}).dex))), ally17.name + ' Overclock damage');
                const d17 = Math.max(1, dr17.total);
                target17.hp -= d17;
                lines.push(n + ' uses Channel Divinity: Overclock on ' + ally17.name + '.');
                lines.push(ally17.name + ' hits ' + target17.name + ' for ' + d17 + ' (' + ar17.total + ' vs AC ' + target17.ac + ').');
                if (target17.hp <= 0) lines.push(target17.name + ' drops.');
              } else {
                lines.push(n + ' uses Channel Divinity: Overclock on ' + ally17.name + '.');
                lines.push(ally17.name + ' misses ' + target17.name + ' (' + ar17.total + ' vs AC ' + target17.ac + ').');
              }
              continue;
            }
            let targets17 = mode17 === 'turn' ? foes17.filter(m => undead17.test(kind17(m))) :
              mode17 === 'judgment' ? foes17.slice().sort((a, b) => b.hp - a.hp).slice(0, 1) :
              foes17.filter(m => construct17.test(kind17(m)));
            if (mode17 === 'override') {
              const named17 = targets17.find(m => tx17.includes(m.name.toLowerCase()));
              targets17 = named17 ? [named17] : targets17.slice(0, 1);
            }
            if (!targets17.length) {
              lines.push(n + ' raises a holy symbol, but there ' + (mode17 === 'turn' ? 'are no undead here to turn.' : 'are no constructs here to affect.') + ' Channel Divinity is still available.');
              continue;
            }
            useOne(c, 'cd');
            const out17 = [];
            for (const m17 of targets17) {
              if (mode17 === 'judgment') {
                const hj17 = await dice(tools, '2d10+' + lv, n + " Heaven's Judgment");
                const sv17 = await dice(tools, '1d20' + sg(mod(m17.dex || 10)), m17.name + ' Dexterity save');
                const saved17 = sv17.total >= dc;
                const d17 = saved17 ? Math.floor(hj17.total / 2) : hj17.total;
                m17.hp -= d17;
                out17.push(m17.name + (saved17 ? ' makes a Dexterity save and takes ' : ' fails a Dexterity save and takes ') + d17 + ' lightning damage' + (m17.hp <= 0 ? ' and drops' : ''));
              } else {
                const sv17 = await dice(tools, '1d20' + sg(mod(m17.wis || 10)), m17.name + ' Wisdom save');
                if (sv17.total < dc) {
                  (rnd.stunned || (rnd.stunned = {}))[m17.name] = true;
                  out17.push(m17.name + ' fails a Wisdom save and ' + (mode17 === 'turn' ? 'backs away' : 'stops fighting') + ' for this round');
                } else out17.push(m17.name + ' makes a Wisdom save and resists');
              }
            }
            const label17 = { turn: 'Turn Undead', override: 'Override', shutdown: 'Shutdown', judgment: "Heaven's Judgment" }[mode17];
            lines.push(n + ' uses Channel Divinity (' + label17 + '): ' + out17.join('; ') + '.');
            continue;
          }
          if (!b15t.cantrip && slotsLeft(c) < 1) { lines.push(n + ' tries to cast ' + sp + ', but has no spell slots left.'); continue; }
          if (!b15t.cantrip) { spendSlot(c); rnd[n + ':spell'] = true; }
          if (/^(Fireball|Chain Lightning|Disintegrate|Shatter)$/.test(sp)) { useOne(c, 'big'); if (/^(Chain Lightning|Disintegrate)$/.test(sp)) useOne(c, 'six'); }
          const normB = x => ' ' + String(x || '').toLowerCase().replace(/[^\w]+/g, ' ').trim() + ' ';
          const ntx = normB(tx);
          let btgt = living().slice().sort((a, b) => String(b.name).length - String(a.name).length).find(m => ntx.includes(normB(m.name)));
          if (!btgt) {
            const want = normB((tx.match(/\s(?:at|on|upon|toward|towards|against)\s+(?:(?:the|a|an)\s+)?([^,.!?;]+)/i) || [])[1] || '').trim();
            if (want) btgt = living().find(m => normB(m.name).includes(' ' + want + ' '));
          }
          if (!btgt) btgt = living().slice().sort((a, b) => a.hp - b.hp)[0];
          if (window.gocRows && foe.rows && btgt) { const rt = gocRows.heroTarget(foe, c, pack, tx + ' ' + String(btgt.name).toLowerCase(), sp, lines); if (rt) btgt = rt; }
          const ordered = [btgt].filter(Boolean).concat(living().filter(m => m !== btgt));
          const saveNames = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };
          const saveB = async (m, ab) => await dice(tools, '1d20' + sg(mod(m[ab] || 10)), m.name + ' ' + saveNames[ab] + ' save');
          let def = B15_DMG[sp];
          if (!def && B15_ATK[sp]) def = ['1' + B15_ATK[sp][0], B15_ATK[sp][1], '', 1, false];
          const tierB = lv >= 17 ? 4 : lv >= 11 ? 3 : lv >= 5 ? 2 : 1;
          const hitB = [];
          if (def && btgt) {
            let typeB = def[1];
            if (sp === 'Chromatic Orb') { const chosen = tx.match(/\b(acid|cold|fire|lightning|poison|thunder)\b/); if (chosen) typeB = chosen[1]; }
            const damageB = (m, amount) => {
              const dealt = Math.max(0, amount);
              m.hp -= dealt;
              if (dealt > 0 && (fx.asleep || {})[m.name]) delete fx.asleep[m.name];
              return dealt;
            };
            if (sp === 'Magic Missile') {
              const darts = 3;
              const dm = await dice(tools, '3d4+3', n + ' Magic Missile');
              const dealt = damageB(btgt, dm.total);
              hitB.push(darts + ' darts strike ' + btgt.name + ' for ' + dealt + ' force damage' + (btgt.hp <= 0 ? ', and it drops' : ''));
              lines.push(n + ' casts Magic Missile: ' + hitB.join('; ') + '.');
            } else if (def[2]) {
              let expr = def[0];
              if (b15t.cantrip) expr = expr.replace(/^\d+d/, tierB + 'd');
              if (sp === 'Fireball' && lv >= 7) expr = (lv >= 9 ? 10 : 9) + 'd6';
              const dm = await dice(tools, expr, n + ' ' + sp);
              for (const m of ordered.slice(0, def[3])) {
                const sv = await saveB(m, def[2]);
                const saved = sv.total >= dc;
                const dealt = damageB(m, saved ? (def[4] ? Math.floor(dm.total / 2) : 0) : dm.total);
                hitB.push(m.name + (saved && !def[4] ? ' makes a ' + saveNames[def[2]] + ' save and takes no damage' : (saved ? ' makes a ' + saveNames[def[2]] + ' save and takes only ' : ' fails a ' + saveNames[def[2]] + ' save and takes ') + dealt + ' ' + typeB + ' damage') + ' (' + saveNames[def[2]] + ' save ' + sv.total + ' vs DC ' + dc + (saved ? (def[4] ? ', saved for half' : ', saved') : '') + ')' + (m.hp <= 0 ? ', and it drops' : (!saved && sp === 'Thunderwave' ? ' and is pushed back 10 feet' : '')));
                if (m.hp > 0 && !saved) {
                  if (sp === 'Vicious Mockery') (rnd.mocked || (rnd.mocked = {}))[m.name] = true;
                  if (sp === 'Dissonant Whispers') (rnd.fled || (rnd.fled = {}))[m.name] = true;
                  if (sp === 'Earthen Grasp') (rnd.stunned || (rnd.stunned = {}))[m.name] = true;
                }
              }
              lines.push(n + ' casts ' + sp + ': ' + hitB.join('; ') + '.');
            } else {
              const beams = sp === 'Eldritch Blast' ? tierB : 1;
              for (let bi = 0; bi < beams && living().length; bi++) {
                const m = btgt.hp > 0 ? btgt : living()[0];
                const ar = bi === 0 && br ? br : await dice(tools, '1d20' + sg(attackBonus(c)), n + ' ' + sp);
                const crit = !!ar.crit;
                if (!ar.fumble && (crit || ar.total >= m.ac)) {
                  let expr = def[0];
                  if (b15t.cantrip && sp !== 'Eldritch Blast') expr = expr.replace(/^\d+d/, tierB + 'd');
                  if (crit) expr = expr.replace(/(\d+)d(\d+)/g, (_, a, b) => (2 * a) + 'd' + b);
                  const dm = await dice(tools, expr, n + ' ' + sp);
                  const extraB = sp === 'Eldritch Blast' && lv >= 2 ? mod(s.cha || 10) : 0;
                  const dealt = damageB(m, Math.max(1, dm.total + extraB));
                  hitB.push((crit ? 'critical hit on ' : 'hits ') + m.name + ' for ' + dealt + ' ' + typeB + ' damage (' + ar.total + ' vs AC ' + m.ac + ')' + (m.hp <= 0 ? ', and it drops' : ''));
                } else hitB.push('misses ' + m.name + ' (' + ar.total + ' vs AC ' + m.ac + ')');
              }
              lines.push(n + ' casts ' + sp + ': ' + hitB.join('; ') + '.');
            }
          } else if (sp === 'Mage Armor') {
            if (!useCount(c, 'armor')) useOne(c, 'armor');
            lines.push(n + ' casts Mage Armor (AC ' + heroAC(c, fx) + ').');
          } else if (sp === 'Sleep') {
            const dm = await dice(tools, '5d8', n + ' Sleep');
            let left = dm.total; const slept = [];
            const awake = [btgt].filter(Boolean).concat(living().filter(m => m !== btgt).sort((a, b) => a.hp - b.hp))
              .filter(m => !(fx.asleep || {})[m.name] && !/\b(undead|construct)/i.test(String(m.kind || (String(m.raw || '').match(/^SUB[^\n]*/m) || [''])[0])));
            for (const m of awake) {
              if (m.hp > left) continue;
              left -= m.hp; (fx.asleep || (fx.asleep = {}))[m.name] = true; slept.push(m.name);
            }
            lines.push(n + ' casts Sleep (' + dm.total + ' hit points): ' + (slept.length ? slept.join(', ') + (slept.length > 1 ? ' fall' : ' falls') + ' asleep.' : 'nobody nods off.'));
          } else if (sp === 'Entangle') { // Grok (Builder), 2027-01-01 (batch 16)
            for (const m of ordered) {
              const sv = await saveB(m, 'str');
              if (sv.total < dc) {
                (rnd.stunned || (rnd.stunned = {}))[m.name] = true;
                hitB.push(m.name + ' fails a Strength save (' + sv.total + ' vs DC ' + dc + ') and is held by the vines');
              } else hitB.push(m.name + ' makes a Strength save (' + sv.total + ' vs DC ' + dc + ')');
            }
            lines.push(n + ' casts Entangle: ' + hitB.join('; ') + '.');
          } else if (/^(Hideous Laughter|Grease|Color Spray|Faerie Fire|Bane|Charm Person|Animal Friendship|Fog Cloud)$/.test(sp)) {
            const area = /^(Grease|Color Spray|Fog Cloud)$/.test(sp);
            const ab = sp === 'Grease' ? 'dex' : 'wis';
            for (const m of ordered.slice(0, area ? 99 : 1)) {
              const sv = await saveB(m, ab);
              if (sv.total < dc) {
                (rnd.stunned || (rnd.stunned = {}))[m.name] = true;
                hitB.push(m.name + ' fails a ' + saveNames[ab] + ' save (' + sv.total + ' vs DC ' + dc + ') and loses its attacks this round');
              } else hitB.push(m.name + ' makes a ' + saveNames[ab] + ' save (' + sv.total + ' vs DC ' + dc + ')');
            }
            lines.push(n + ' casts ' + sp + ': ' + hitB.join('; ') + '.');
          } else if (sp === 'Cure Wounds' || sp === 'Healing Word') {
            const named = chars.find(x => x !== c && ntx.includes(normB(x.name)));
            const target = named || (/\bmyself\b/.test(tx) ? c : chars.filter(x => !x.dead).sort((a, b) => a.hp / (a.max || 1) - b.hp / (b.max || 1))[0] || c);
            const ab = /wizard/i.test(c.cls) ? 'int' : /cleric|druid|artificer|ranger|paladin/i.test(c.cls) ? 'wis' : 'cha';
            const hr = await dice(tools, sp === 'Cure Wounds' ? '1d8' : '1d4', n + ' ' + sp);
            const amount = Math.min(Math.max(0, (+target.max || 0) - Math.max(0, +target.hp || 0)), Math.max(1, hr.total + mod(s[ab] || 10)));
            if (amount > 0) {
              const wasDown = target.hp <= 0;
              target.hp = Math.max(0, target.hp) + amount;
              changes.push({ who: target.name, hp: amount, ...(wasDown ? { removeCondition: 'unconscious' } : {}) });
            }
            lines.push(n + ' casts Healing Word'.replace('Healing Word', sp) + ': ' + target.name + ' regains ' + amount + ' hit points (' + target.hp + '/' + target.max + ').');
          } else {
            const d = CH() && CH().SP && CH().SP[sp];
            lines.push(n + ' casts ' + sp + '.' + (d ? ' ' + d[0] : ''));
          }
          continue;
        }
        /* Claude Duet, 2026-12-20 (skill fusion, app/fusion.js): a slotted technique or woven spell, once a fight, one a turn.
           It only adds lines, hit point changes and foe damage; it never removes an attack. */
        /* Claude Duet, 2027-01-02 (tester 3, entry 100): a bonus move went at another foe than the one the player typed. It aims at the typed foe when it can reach it. */
        const fuWant = (() => { const at = ((actions.find(a => a.who === n) || {}).text || (c.human ? said : '') || '').toLowerCase(); const m = living().find(x => at.includes(String(x.name).toLowerCase())) || (heldTgt && heldTgt.who === n ? living().find(x => x.name === heldTgt.name) : null); return m ? m.name : ''; })();
        if (window.gocFusion) { await window.gocFusion.turn({ c, chars, living, dice, tools, lines, changes, fx, mod, prof, sg, slotsLeft, spendSlot, rnd, want: fuWant, reach: t => window.gocRows && foe.rows ? gocRows.heroReach(foe, c, living(), !!(t && t.spell), cantripOf(c)) : living() /* Claude Duet, 2026-12-21 (rows) */ }); if (!living().length) break; }
        if (isK(c, /barbarian/i) && !fx[n + ':rage'] && useCount(c, 'rage') < rageMax(c)) {
          fx[n + ':rage'] = true; useOne(c, 'rage');
          const rageLines = [
            n + ' flies into a Rage: weapon blows do half damage to them this fight.',
            n + ' flies into a Rage, and weapon blows do half damage to them until this fight ends.',
            n + ' flies into a Rage. For this fight, weapon blows do half damage to them.'
          ];
          lines.push(rageLines[b7Count('rage') % rageLines.length]);
        }
        if (isK(c, /sinful/i) && lv >= 2 && !fx[n + ':indulge'] && useCount(c, 'indulge') < indulgeMax(c)) {
          fx[n + ':indulge'] = true; useOne(c, 'indulge');
          const sub = String(c.sub || '');
          lines.push(n + ' Indulges their sin' + (/wrath/i.test(sub) ? ': +' + (lv >= 16 ? 4 : lv >= 9 ? 3 : 2) + ' damage with the Sin Weapon.' : /sloth|pride/i.test(sub) ? ': +1 AC.' : /envy/i.test(sub) ? ': each turn their first hit heals them.' : /gluttony/i.test(sub) ? ': each turn their first hit restores hit points.' : '.'));
        }
        /* Claude Duet, 2026-12-22 (class balance, for Grok): Healing Word is a bonus action, so a Cleric, Druid or Bard who knows it
           and drops to a third of their hit points or less heals themself with a slot and still attacks. Before, they only
           healed when the player chose Help the wounded, and a level-1 Druid or Cleric alone won under half of its runs. */
        if (isK(c, /cleric|druid|bard/i) && knowsSp(c, 'Healing Word') && c.hp > 0 && c.max && c.hp <= c.max / 2 && slotsLeft(c) >= 1 && !rnd[n + ':hw'] && !(fx[n + ':beast'] > 0)) {
          rnd[n + ':hw'] = true; spendSlot(c);
          /* Claude Duet, 2026-12-25 (polish pass, for Grok): Circle of the Eternal (Druid): Eternal Rejuvenation (2nd, 1d4 more, here at
             once instead of at the start of the next turn) and Enduring Vitality (6th, 2 + the spell's level more). */
          const etl = isK(c, /druid/i) && /eternal/i.test(c.sub || '') && lv >= 2 ? '+1d4' + (lv >= 6 ? '+3' : '') : '';
          const hw = await dice(tools, '1d4' + sg(mod(isK(c, /bard/i) ? s.cha : s.wis)) + etl, n + ' Healing Word');
          const now = Math.min(c.max, c.hp + Math.max(1, hw.total));
          changes.push({ who: n, hp: now - c.hp });
          lines.push(n + ' casts Healing Word on themself and regains ' + (now - c.hp) + ' hit points (' + now + '/' + c.max + ').');
          c.hp = now;
        }
        /* Claude Duet, 2026-12-23 (class balance, for Grok): Second Wind is a bonus action too. A Fighter at half hit points or
           less uses it (1d10 + level, once a fight, the same use Help the wounded spends) and still attacks. */
        if (isK(c, /fighter/i) && c.hp > 0 && c.max && c.hp <= c.max / 2 && !(foe.wind || {})[n]) {
          (foe.wind || (foe.wind = {}))[n] = true;
          const sw = await dice(tools, '1d10+' + lv, n + ' Second Wind');
          const now = Math.min(c.max, c.hp + Math.max(1, sw.total));
          changes.push({ who: n, hp: now - c.hp });
          lines.push(n + ' catches a Second Wind and regains ' + (now - c.hp) + ' hit points (' + now + '/' + c.max + ').');
          c.hp = now;
        }
        if (isK(c, /gorger/i) && (st.essence || {})[n] > 0 && c.hp < c.max / 2) {
          const r = await dice(tools, '1d10' + sg(mod(s.con)), n + ' Gorge');
          const now = Math.min(c.max, c.hp + Math.max(1, r.total));
          changes.push({ who: n, hp: now - c.hp }); st.essence[n]--;
          lines.push(n + ' spends 1 Essence to Gorge and regains ' + (now - c.hp) + ' hit points (' + now + '/' + c.max + ').');
          c.hp = now;
        }
        if (isK(c, /wizard|sorcerer/i) && knowsSp(c, 'Mage Armor') && !(st.healUse || {})[n + ':armor'] && 13 + mod(s.dex) > (+c.ac || 10) && slotsLeft(c) >= 1) {
          spendSlot(c); useOne(c, 'armor');
          lines.push(n + ' has Mage Armor up (AC ' + (13 + mod(s.dex)) + ').');
        }
        /* Grok, 2026-12-12 (class powers): Druid Wild Shape (2nd level, twice a rest). A hurt Druid becomes a beast whose hit
           points soak blows first (wolf 11, black bear 19 from 4th, brown bear 34 from 8th); it bites instead of casting. */
        /* Claude Duet, 2026-12-25 (polish pass, for Grok): subclass features from the books (p_02_zwastes.md, 00d_subclasses.md).
           Circle of the Elder Tree (Druid 2nd) Sapling Form: a Wild Shape use, AC 16, resistance to bludgeoning and piercing, and
           the Druid still casts (in place of the beast). Domain of the Heavenly Dao (Cleric 2nd) Heaven's Judgment: Channel
           Divinity (once a rest, twice from 6th) and the action, 2d10 + cleric level lightning, Dexterity save for half, at the
           toughest foe. Domain of Decay (Cleric 1st) Decay Aura: a bonus action and concentration, Wisdom modifier times a rest;
           each foe makes a Constitution save each round or takes 1d4 necrotic; Regenerative Decay (6th) heals the most hurt ally
           that much once a turn. */
        if (isK(c, /druid/i) && lv >= 2 && /elder tree/i.test(c.sub || '') && !fx[n + ':sapling'] && c.hp <= c.max / 2 && useCount(c, 'wild') < 2) {
          useOne(c, 'wild'); fx[n + ':sapling'] = true;
          lines.push(n + ' takes Sapling Form: bark armor (AC 16) that shrugs off blunt and piercing blows.');
        }
        /* Oath of Retribution (Paladin 3rd, 01_martial.md) Denounce the Wicked: Channel Divinity (once a rest) and the action; the
           toughest foe makes a Wisdom save or takes 2d8 + paladin level radiant and has disadvantage on its next attack. */
        if (isK(c, /paladin/i) && lv >= 3 && /retribution/i.test(c.sub || '') && !rnd[n + ':cd'] && useCount(c, 'cd') < 1) {
          const big = living().sort((a, b) => b.hp - a.hp)[0];
          if (big && big.hp >= 9 + lv) {
            rnd[n + ':cd'] = true; useOne(c, 'cd');
            for (let i = attackRolls.length - 1; i >= 0; i--) if (attackRolls[i].who === n) attackRolls.splice(i, 1);
            const sv = await dice(tools, '1d20' + sg(mod(big.wis || 10)), big.name + ' Wisdom save');
            if (sv.total < spellDC(c)) { const dw = await dice(tools, '2d8+' + lv, n + ' Denounce the Wicked'); big.hp -= dw.total; (rnd.mocked || (rnd.mocked = {}))[big.name] = true; lines.push(n + ' denounces ' + big.name + ' (Channel Divinity): ' + dw.total + ' radiant' + (big.hp <= 0 ? ', and it drops.' : ', and it falters.')); }
            else lines.push(n + ' denounces ' + big.name + ' (Channel Divinity), and it shrugs it off.');
            if (!living().length) break;
          }
        }
        if (isK(c, /cleric/i) && lv >= 2 && /heavenly dao/i.test(c.sub || '') && !rnd[n + ':cd'] && useCount(c, 'cd') < (lv >= 6 ? 2 : 1)) {
          const big = living().sort((a, b) => b.hp - a.hp)[0];
          if (big && big.hp >= 11 + lv) {
            rnd[n + ':cd'] = true; useOne(c, 'cd');
            for (let i = attackRolls.length - 1; i >= 0; i--) if (attackRolls[i].who === n) attackRolls.splice(i, 1);
            const hj = await dice(tools, '2d10+' + lv, n + " Heaven's Judgment"), sv = await dice(tools, '1d20' + sg(mod(big.dex || 10)), big.name + ' Dexterity save');
            const d = sv.total >= spellDC(c) ? Math.floor(hj.total / 2) : hj.total; big.hp -= d;
            lines.push(n + " calls down Heaven's Judgment (Channel Divinity) on " + big.name + ': ' + d + ' lightning' + (big.hp <= 0 ? ', and it drops.' : '.'));
            if (!living().length) break;
          }
        }
        if (isK(c, /cleric/i) && /domain of decay/i.test(c.sub || '') && !fx[n + ':decay'] && !fx[n + ':conc'] && !fx[n + ':aura'] && useCount(c, 'decay') < Math.max(1, mod(s.wis))) {
          useOne(c, 'decay'); fx[n + ':decay'] = true; lines.push(n + ' breathes out a Decay Aura.');
        }
        if (fx[n + ':decay'] && !fx[n + ':conc'] && !fx[n + ':aura'] && living().length) {
          const dc = spellDC(c), hitL = []; let tot = 0;
          for (const m of living()) { const sv = await dice(tools, '1d20' + sg(mod(m.con || 10)), m.name + ' Constitution save'); if (sv.total < dc) { const dd = await dice(tools, '1d4', n + ' Decay Aura'); m.hp -= dd.total; tot += dd.total; hitL.push(m.name + ' for ' + dd.total + (m.hp <= 0 ? ', and it drops' : '')); } }
          if (hitL.length) lines.push('The Decay Aura rots ' + (hitL.length > 1 ? hitL.slice(0, -1).join(', ') + ' and ' + hitL[hitL.length - 1] : hitL[0]) + '.');
          if (lv >= 6 && tot > 0) {
            const al = chars.filter(a => a.hp > 0 && a.max && a.hp < a.max).sort((a, b) => a.hp / a.max - b.hp / b.max)[0];
            if (al) { const nw = Math.min(al.max, al.hp + tot); changes.push({ who: al.name, hp: nw - al.hp }); lines.push(al.name + ' drinks in the rot and regains ' + (nw - al.hp) + ' hit points.'); al.hp = nw; }
          }
          if (!living().length) break;
        }
        /* Circle of Fallout (Druid 2nd, t_02_zwastes.md) Fallout Aura: a bonus action and a Wild Shape use, for the fight; each foe
           makes a Constitution save each round or takes 1d6 necrotic (2d6 from 6th, 3d6 from 14th). Absorb the Glow (6th): once a
           turn the Druid gains that much as temporary hit points. */
        if (isK(c, /druid/i) && lv >= 2 && /fallout/i.test(c.sub || '') && !fx[n + ':fallout'] && !(fx[n + ':beast'] > 0) && useCount(c, 'wild') < 2) { useOne(c, 'wild'); fx[n + ':fallout'] = true; lines.push(n + ' spends a Wild Shape on a Fallout Aura that crackles around them.'); }
        if (fx[n + ':fallout'] && living().length) {
          const dc = spellDC(c), hitL = []; let best = 0;
          for (const m of living()) { const sv = await dice(tools, '1d20' + sg(mod(m.con || 10)), m.name + ' Constitution save'); if (sv.total < dc) { const fd = await dice(tools, (lv >= 14 ? 3 : lv >= 6 ? 2 : 1) + 'd6', n + ' Fallout Aura'); m.hp -= fd.total; best = Math.max(best, fd.total); hitL.push(m.name + ' ' + fd.total + (m.hp <= 0 ? ', and it drops' : '')); } }
          if (hitL.length) lines.push('The Fallout Aura burns ' + hitL.join('; ') + '.');
          if (lv >= 6 && best > 0) fx[n + ':temp'] = Math.max(fx[n + ':temp'] || 0, best);
          if (!living().length) break;
        }
        if (isK(c, /druid/i) && lv >= 2 && !/elder tree/i.test(c.sub || '') && !(fx[n + ':beast'] > 0) && c.hp <= c.max / 2 && useCount(c, 'wild') < 2) {
          useOne(c, 'wild');
          const bf = lv >= 8 ? ['a brown bear', 34] : lv >= 4 ? ['a black bear', 19] : ['a wolf', 11];
          fx[n + ':beast'] = bf[1]; fx[n + ':beastName'] = bf[0];
          lines.push(n + ' uses Wild Shape and becomes ' + bf[0] + ' (' + bf[1] + ' hit points).');
        }
        // Grok, 2026-12-12 (class powers): Moonbeam and Call Lightning strike again each turn (the Druid's action), save for half.
        if (fx[n + ':conc'] && !(fx[n + ':beast'] > 0) && living().length) {
          const cc = fx[n + ':conc'], tg = living().sort((a, b) => a.hp - b.hp)[0], dc = spellDC(c);
          const dmg = await dice(tools, cc.dice, n + ' ' + cc.name);
          const svr = await dice(tools, '1d20' + sg(mod(cc.save === 'con' ? (tg.con || 10) : (tg.dex || 10))), tg.name + (cc.save === 'con' ? ' Constitution' : ' Dexterity') + ' save');
          const dealt = svr.total >= dc ? Math.floor(dmg.total / 2) : dmg.total;
          tg.hp -= dealt;
          lines.push(n + "'s " + cc.name + ' strikes ' + tg.name + ' for ' + dealt + (svr.total >= dc ? ' (saved for half)' : '') + (tg.hp <= 0 ? ', and it drops' : '') + '.');
          for (let i = attackRolls.length - 1; i >= 0; i--) if (attackRolls[i].who === n) attackRolls.splice(i, 1);
          continue;
        }
        /* Claude Duet, 2026-12-22 (class balance, for Grok): Sleep (1st level, 5e 2014). A level-1 Wizard spent one slot on Mage
           Armor and kept the other for Shield, so it never cast a spell and won 42% of solo runs. Once a fight, at levels 1-4, a
           Wizard, Sorcerer or Bard who knows Sleep and still has a slot casts it when two foes are weak enough to fall asleep: 5d8
           (+2d8 a slot level above 1st), lowest current hit points first. A sleeping foe loses its attacks until a blow wakes it. */
        if (lv <= 4 && isK(c, /wizard|sorcerer|bard/i) && knowsSp(c, 'Sleep') && !rnd[n + ':spell'] && !fx[n + ':sleep'] && slotsLeft(c) >= 1 && !(fx[n + ':beast'] > 0)) {
          const awake = living().filter(m => !(fx.asleep || {})[m.name] && !/\b(undead|construct)/i.test(String(m.kind || (String(m.raw || '').match(/^SUB[^\n]*/m) || [''])[0]))).sort((a, b) => a.hp - b.hp);
          if (awake.length >= 2 && awake[0].hp + awake[1].hp <= (lv >= 3 ? 30 : 22)) { // two or more foes the average roll can put down
            const sl = Math.min(lv >= 3 ? 2 : 1, 2);
            rnd[n + ':spell'] = true; fx[n + ':sleep'] = true; spendSlot(c);
            for (let i = attackRolls.length - 1; i >= 0; i--) if (attackRolls[i].who === n) attackRolls.splice(i, 1);
            const pool = await dice(tools, (5 + 2 * (sl - 1)) + 'd8', n + ' Sleep');
            let left = pool.total; const slept = [];
            for (const m of awake) { if (m.hp > left) break; left -= m.hp; (fx.asleep || (fx.asleep = {}))[m.name] = true; slept.push(m.name); }
            lines.push(n + ' casts Sleep (' + pool.total + ' hit points' + (slept.length ? '): ' + slept.join(', ') + (slept.length > 1 ? ' fall' : ' falls') + ' asleep.' : '): nobody nods off.'));
          }
        }
        // Claude (helper), 2026-12-12 (balance): a levelled spell once a round (was once a fight), keeping a slot in reserve.
        const sp = !typedCastNow[n] && !rnd[n + ':spell'] && canCast(c) && bigSpell(c, living().length);
        if (sp && sp.area) {
          rnd[n + ':spell'] = true; spendSlot(c); useOne(c, 'big'); if (sp.six) useOne(c, 'six');
          for (let i = attackRolls.length - 1; i >= 0; i--) if (attackRolls[i].who === n) attackRolls.splice(i, 1);
          if (sp.area === 'aura') { fx[n + ':aura'] = sp.dice; lines.push(n + ' calls down Spirit Guardians: spirits whirl around the party and tear at every foe.'); }
          else {
            const dmg = await dice(tools, sp.dice, n + ' ' + sp.name), dc = spellDC(c), hitL = [];
            for (const m of living()) {
              const sv = await dice(tools, '1d20' + sg(mod((sp.area === 'con' ? m.con : m.dex) || 10)), m.name + (sp.area === 'con' ? ' Constitution' : ' Dexterity') + ' save'); // Grok (Builder), 2026-12-18: Shatter saves with Constitution
              const dealt = sv.total >= dc ? Math.floor(dmg.total / 2) : dmg.total;
              m.hp -= dealt; hitL.push(m.name + ' takes ' + dealt + (sv.total >= dc ? ' (saved for half)' : '') + (m.hp <= 0 ? ', and it drops' : '')); // Claude Duet, 2026-12-22 (playtest round 7): "Ember Weasel 2 (saved for half)" read as a foe named Ember Weasel 2
            }
            lines.push(n + ' casts ' + sp.name + ' (DC ' + dc + '): ' + hitL.join('; ') + '.');
          }
        }
        /* Grok (Builder), 2026-12-18: Armor of Agathys (Warlock, a pact slot, 1 hour): 5 temporary hit points a slot level, and a foe
           that hits the Warlock with a melee attack takes 5 cold damage a slot level while any of them remain (5e 2014). */
        if (isK(c, /warlock/i) && !fx[n + ':agathysSeen'] && useCount(c, 'agathys') > 0) { fx[n + ':agathysSeen'] = true; fx[n + ':agathys'] = useCount(c, 'agathys'); fx[n + ':agathysDmg'] = useCount(c, 'agathysDmg'); } // it lasts 1 hour, so what is left carries into the next fight
        else if (isK(c, /warlock/i) && lv >= 2 && !fx[n + ':agathysSeen'] && !useCount(c, 'agathysCast') && slotsLeft(c) >= (fx[n + ':hex'] || useCount(c, 'hex') > 0 ? 1 : 2)) { const pl = lv >= 9 ? 5 : lv >= 7 ? 4 : lv >= 5 ? 3 : lv >= 3 ? 2 : 1; fx[n + ':agathysSeen'] = true; useOne(c, 'agathysCast'); const huA = st.healUse; huA[n + ':agathys'] = 5 * pl; huA[n + ':agathysDmg'] = 5 * pl; // once an hour, and it leaves a slot for Hex
          spendSlot(c); fx[n + ':agathys'] = 5 * pl; fx[n + ':agathysDmg'] = 5 * pl;
          lines.push(n + ' wraps in Armor of Agathys (' + 5 * pl + ' temporary hit points).');
        }
        if (fx[n + ':aura']) {
          const dc = spellDC(c), hitL = [];
          for (const m of living()) {
            const dmg = await dice(tools, fx[n + ':aura'], n + ' Spirit Guardians');
            const sv = await dice(tools, '1d20', m.name + ' Wisdom save');
            const dealt = sv.total >= dc ? Math.floor(dmg.total / 2) : dmg.total;
            m.hp -= dealt; hitL.push(m.name + ' ' + dealt + (m.hp <= 0 ? ', and it drops' : ''));
          }
          if (hitL.length) lines.push('Spirit Guardians tear at the foes: ' + hitL.join('; ') + '.');
        }
        if (!living().length) break;
        const extra = async (why, k) => {
          for (let i = 0; i < k; i++) {
            const d20 = await dice(tools, '1d20', n + ' ' + why);
            attackRolls.push({ who: n, what: 'attack', total: d20.total + attackBonus(c), crit: d20.total === 20, fumble: d20.total === 1, power: why });
          }
        };
        if (isK(c, /fighter/i) && lv >= 2 && !fx[n + ':surge'] && useCount(c, 'surge') < (lv >= 17 ? 2 : 1)) {
          fx[n + ':surge'] = true; useOne(c, 'surge');
          lines.push(n + ' uses Action Surge and attacks again.');
          await extra('Action Surge', strikeCount(c));
        }
        /* Claude Duet, 2026-12-25 (polish pass, for Grok): subclass actions from the books that no fight used.
           Way of the Pack (Ranger 3rd, 01_martial.md): two companions (three from 7th) attack when commanded with a bonus action:
           the Ranger's spell attack (proficiency + Wisdom), 1d4 + proficiency piercing, with advantage (Pack Tactics).
           Way of the Bladesinger (Fighter 7th): Whirling Blades, one more attack (two from 10th), Dexterity modifier times a rest.
           College of Breakdowns (Bard 3rd): Psychic Scream, a bonus action, each foe within 10 feet makes a Wisdom save or takes
           1d6 psychic (2d6 from 6th, 3d6 from 14th), Charisma modifier times a rest; used against two or more foes. */
        if (isK(c, /ranger/i) && lv >= 3 && /way of the pack/i.test(c.sub || '')) {
          const pk = lv >= 15 ? 4 : lv >= 7 ? 3 : 2, atkB = prof(lv) + mod(s.wis), hitL = [], hu = st.healUse || (st.healUse = {});
          /* The beasts have the book's Pack Beast hit points (5 + twice the ranger level) and foes can go for them (below). They are
             called before the first fight and stay, hurt, from fight to fight until a rest. A beast at 0 flees; once all have fled,
             the Ranger spends a spell slot and their action (no attacks that turn) to call the pack back. */
          if (!hu[n + ':packHp']) hu[n + ':packHp'] = Array(pk).fill(5 + 2 * lv);
          if (!hu[n + ':packHp'].some(h => h > 0) && slotsLeft(c) >= 1 && !fx[n + ':packCall']) {
            fx[n + ':packCall'] = true; spendSlot(c); hu[n + ':packHp'] = Array(pk).fill(5 + 2 * lv);
            for (let i = attackRolls.length - 1; i >= 0; i--) if (attackRolls[i].who === n) attackRolls.splice(i, 1);
            lines.push(n + ' spends a spell slot and their action to call the pack back.');
          }
          fx[n + ':packHp'] = hu[n + ':packHp'];
          const beasts = fx[n + ':packHp'].filter(h => h > 0).length;
          for (let i = 0; i < beasts && living().length; i++) {
            const m = living().sort((a, b) => a.hp - b.hp)[0];
            const a1 = await dice(tools, '1d20' + sg(atkB), n + ' companion ' + (i + 1) + ' bite'), a2 = await dice(tools, '1d20' + sg(atkB), n + ' companion ' + (i + 1) + ' bite (Pack Tactics)');
            const at = Math.max(a1.total, a2.total);
            if (at >= m.ac) { const bd = await dice(tools, '1d4+' + prof(lv), n + ' companion bite'); m.hp -= bd.total; hitL.push(m.name + ' ' + bd.total + (m.hp <= 0 ? ', and it drops' : '')); }
          }
          if (beasts) lines.push(n + "'s pack " + (hitL.length ? 'bites: ' + hitL.join('; ') + '.' : 'snaps and misses.'));
          if (!living().length) break;
        }
        if (isK(c, /fighter/i) && lv >= 7 && /bladesinger/i.test(c.sub || '') && useCount(c, 'whirl') < Math.max(1, mod(s.dex))) {
          useOne(c, 'whirl'); const wk = lv >= 10 ? 2 : 1;
          lines.push(n + ' spins into Whirling Blades.');
          await extra('Whirling Blades', wk);
        }
        if (isK(c, /bard/i) && lv >= 3 && /breakdowns/i.test(c.sub || '') && living().length >= 2 && !rnd[n + ':scream'] && useCount(c, 'scream') < Math.max(1, mod(s.cha))) {
          rnd[n + ':scream'] = true; useOne(c, 'scream');
          const dc = spellDC(c), hitL = [];
          for (const m of living()) {
            const sv = await dice(tools, '1d20' + sg(mod(m.wis || 10)), m.name + ' Wisdom save');
            if (sv.total < dc) { const pd = await dice(tools, (lv >= 14 ? 3 : lv >= 6 ? 2 : 1) + 'd6', n + ' Psychic Scream'); m.hp -= pd.total; hitL.push(m.name + ' ' + pd.total + (m.hp <= 0 ? ', and it drops' : '')); }
          }
          lines.push(n + ' lets out a Psychic Scream' + (hitL.length ? ': ' + hitL.join('; ') + '.' : ', and every foe shrugs it off.'));
          if (!living().length) break;
        }
        /* Claude Duet, 2026-12-23 (class balance, for Grok): Patient Defense. A Monk at half hit points or less spends the ki on
           the Dodge instead of Flurry of Blows: foes attack them with disadvantage until their next turn. Monks had the most
           deaths of the regular classes in the replay (8, 4 of them at 8th level). */
        /* Claude Duet, 2026-12-25 (polish pass, for Grok): Way of the Drunken Immortal (Monk, p_02_zwastes.md). Wine Gourd (3rd):
           drinking takes the bonus action on the first turn of a fight (no Flurry that turn) and keeps the Monk Tipsy for it.
           Fire Breath (11th, Tipsy, 2 ki and the action): a 30-foot cone, 6d6 fire, Dexterity save for half; used on 3+ foes.
           Spill the Strike (6th) is with the foes' attacks. Way of the Shinobi (Rogue 9th) Shadow Clone Technique: a bonus action
           and 2 chakra (chakra = rogue level a rest), three duplicates that work like mirror image, once a fight. */
        /* Claude Duet, 2026-12-25 (polish pass, for Grok): the Player's Jobs (t_02c2_player.md), 3rd level on.
           Legion Commander: Raise Minion costs 1 Mana here (2, less 1) and the action (no attacks that turn) and needs a corpse, so it
           comes once a foe in this fight has dropped. Minions last until a rest; the limit is the tier number + 2 (3 at 3rd-4th,
           4 at 5th-10th, 5 at 11th). Legion Soldier: AC 13 + proficiency, 5 + twice the level hit points, proficiency + Int to hit,
           1d8 + proficiency; the first one is an Elite from 6th (double hit points, two attacks); from 10th they add the Player Die.
           Foes go for them as they do the Pack's beasts. Gacha Gambler: one Daily Pull a rest (d20): 5-8 +1 AC; 12-13 five temporary
           hit points each turn; 14-15 +1d6 on weapon hits; 18-19 one Mana back each turn; 20 is taken as the +1d6. The pity counter,
           the speed and the crit-range pulls change nothing in this fight model. */
        const job = isK(c, /^player$/i) && lv >= 3 ? String(c.sub || '') : '', hu0 = st.healUse || (st.healUse = {});
        if (/legion/i.test(job)) {
          const lg = hu0[n + ':legion'] || (hu0[n + ':legion'] = []), lim = (lv >= 11 ? 3 : lv >= 5 ? 2 : 1) + 2, alive = lg.filter(x => x.hp > 0);
          if (alive.length < lim && pack.some(m => m.hp <= 0) && useCount(c, 'mana') < lv + 2 && !rnd[n + ':raise']) {
            rnd[n + ':raise'] = true; useOne(c, 'mana');
            for (let i = attackRolls.length - 1; i >= 0; i--) if (attackRolls[i].who === n) attackRolls.splice(i, 1);
            const elite = lv >= 6 && !lg.some(x => x.elite && x.hp > 0), hpM = (5 + 2 * lv) * (elite ? 2 : 1);
            lg.push({ hp: hpM, elite });
            lines.push(n + ' spends 1 Mana and raises a fallen foe as a Legion ' + (elite ? 'Elite' : 'Soldier') + '.');
          }
          const hitL = [];
          for (const x of lg.filter(y => y.hp > 0)) for (let k = 0; k < (x.elite ? 2 : 1) && living().length; k++) {
            const m = living().sort((a, b) => a.hp - b.hp)[0];
            const la = await dice(tools, '1d20' + sg(prof(lv) + mod(s.int)), n + ' legion attack');
            if (la.total >= m.ac) { const ld = await dice(tools, '1d8+' + prof(lv) + (lv >= 10 ? '+1d' + (lv >= 17 ? 12 : lv >= 11 ? 10 : 8) : ''), n + ' legion damage'); m.hp -= ld.total; hitL.push(m.name + ' ' + ld.total + (m.hp <= 0 ? ', and it drops' : '')); }
          }
          if (lg.some(y => y.hp > 0)) lines.push(n + "'s legion " + (hitL.length ? 'cuts in: ' + hitL.join('; ') + '.' : 'swings and misses.'));
          if (!living().length) break;
        }
        if (/gacha/i.test(job)) {
          if (!hu0[n + ':pull']) { const pr = await dice(tools, '1d20', n + ' Daily Pull'); hu0[n + ':pull'] = pr.total; lines.push(n + "'s Daily Pull: " + (pr.total <= 4 ? 'trash, a sad trombone.' : pr.total <= 8 ? '+1 AC.' : pr.total <= 11 ? 'faster feet.' : pr.total <= 13 ? 'a shield of temporary hit points every turn.' : pr.total <= 15 || pr.total === 20 ? '+1d6 on weapon hits.' : pr.total <= 17 ? 'a wider critical range.' : 'a trickle of Mana each turn.')); }
          const pv = hu0[n + ':pull'];
          if (pv >= 12 && pv <= 13) fx[n + ':temp'] = Math.max(fx[n + ':temp'] || 0, 5);
          if (pv >= 18 && pv <= 19 && (hu0[n + ':mana'] || 0) > 0) hu0[n + ':mana']--;
        }
        /* Claude Duet, 2026-12-25 (polish pass, for Grok): the Cultivator's Sects (p_02c2_cultivator.md). Qi Points are the Cultivator
           level a rest. Blood Moon Demonic Aura (6th, a bonus action and 2 Qi, for the fight: Qi Strikes +1d6 necrotic) and Heavenly
           Demon Form (10th, the action, once a rest: +2 AC, half bludgeoning/piercing/slashing, Qi Strikes +2d6 more). Heavenly Sword
           Ten Thousand Swords (10th, the action and 4 Qi: 6d10 slashing on three or more foes, Dexterity save for half); Sword
           Intent is with the foes' attacks; Hundred Herbs Poison Needles with the hits. */
        if (isK(c, /cultivator/i) && /blood moon/i.test(c.sub || '')) {
          if (lv >= 10 && !(st.healUse || {})[n + ':hdemon'] && !fx[n + ':hdemon']) {
            (st.healUse || (st.healUse = {}))[n + ':hdemon'] = 1; fx[n + ':hdemon'] = true;
            for (let i = attackRolls.length - 1; i >= 0; i--) if (attackRolls[i].who === n) attackRolls.splice(i, 1);
            lines.push(n + ' takes Heavenly Demon Form: black qi wings spread from their back.');
          }
          if (lv >= 6 && !fx[n + ':daura'] && useCount(c, 'qi') + 2 <= lv) { fx[n + ':daura'] = true; useOne(c, 'qi'); useOne(c, 'qi'); lines.push(n + ' spends 2 Qi on a red Demonic Aura.'); }
        }
        if (isK(c, /cultivator/i) && lv >= 10 && /heavenly sword/i.test(c.sub || '') && living().length >= 3 && useCount(c, 'qi') + 4 <= lv && !rnd[n + ':tts']) {
          rnd[n + ':tts'] = true; for (let k = 0; k < 4; k++) useOne(c, 'qi');
          for (let i = attackRolls.length - 1; i >= 0; i--) if (attackRolls[i].who === n) attackRolls.splice(i, 1);
          const dc = 8 + prof(lv) + mod(Math.max(s.dex || 10, s.con || 10)), ts = await dice(tools, '6d10', n + ' Ten Thousand Swords'), hitL = [];
          for (const m of living()) { const sv = await dice(tools, '1d20' + sg(mod(m.dex || 10)), m.name + ' Dexterity save'); const d = sv.total >= dc ? Math.floor(ts.total / 2) : ts.total; m.hp -= d; hitL.push(m.name + ' ' + d + (m.hp <= 0 ? ', and it drops' : '')); }
          lines.push(n + ' spends 4 Qi and calls down Ten Thousand Swords: ' + hitL.join('; ') + '.');
          if (!living().length) break;
        }
        let dTurn = false;
        if (isK(c, /monk/i) && lv >= 3 && /drunken immortal/i.test(c.sub || '') && !fx[n + ':tipsy']) { fx[n + ':tipsy'] = true; dTurn = true; lines.push(n + ' swigs from the gourd and sways, Tipsy.'); }
        if (isK(c, /monk/i) && lv >= 11 && fx[n + ':tipsy'] && living().length >= 3 && useCount(c, 'ki') + 2 <= lv && !rnd[n + ':breath']) {
          rnd[n + ':breath'] = true; useOne(c, 'ki'); useOne(c, 'ki');
          for (let i = attackRolls.length - 1; i >= 0; i--) if (attackRolls[i].who === n) attackRolls.splice(i, 1);
          const dc = 8 + prof(lv) + mod(s.wis), fb = await dice(tools, '6d6', n + ' Fire Breath'), hitL = [];
          for (const m of living()) { const sv = await dice(tools, '1d20' + sg(mod(m.dex || 10)), m.name + ' Dexterity save'); const d = sv.total >= dc ? Math.floor(fb.total / 2) : fb.total; m.hp -= d; hitL.push(m.name + ' ' + d + (m.hp <= 0 ? ', and it drops' : '')); }
          lines.push(n + ' sprays burning wine (2 ki): ' + hitL.join('; ') + '.');
          if (!living().length) break;
          continue;
        }
        if (isK(c, /rogue/i) && lv >= 9 && /shinobi/i.test(c.sub || '') && !fx[n + ':clonesUp'] && useCount(c, 'chakra') + 2 <= lv) {
          fx[n + ':clonesUp'] = true; fx[n + ':clones'] = 3; useOne(c, 'chakra'); useOne(c, 'chakra');
          lines.push(n + ' spends 2 chakra on the Shadow Clone Technique: three copies flicker around them.');
        }
        /* Claude Duet, 2026-12-25 (polish pass, for Grok): Circle of the Wild Fury (Druid 6th) Rending Claws: in Wild Shape, a bonus-
           action claw (1d8 + Strength) after the Attack action; here as one more beast strike. */
        if (isK(c, /druid/i) && lv >= 6 && /wild fury/i.test(c.sub || '') && fx[n + ':beast'] > 0) { lines.push(n + ' rakes with Rending Claws.'); await extra('Rending Claws', 1); }
        if (dTurn) { /* the bonus action went to the gourd */ }
        else if (isK(c, /monk/i) && lv >= 2 && useCount(c, 'ki') < lv && c.max && c.hp <= c.max / 2) {
          useOne(c, 'ki'); (rnd.patient || (rnd.patient = {}))[n] = true;
          lines.push(n + ' spends 1 ki on Patient Defense and gets hard to hit.');
        } else if (isK(c, /monk/i) && lv >= 2 && useCount(c, 'ki') < lv) {
          useOne(c, 'ki');
          lines.push(n + ' spends 1 ki on Flurry of Blows.');
          await extra('Flurry of Blows', 1);
          /* Claude Duet, 2026-12-25 (polish pass, for Grok): Way of the Blood Arena (Monk 6th) Splitkick: one Flurry blow also goes at a
             second foe beside the first (one attack roll each, Martial Arts damage). Here as one more roll at a second living foe. */
          if (lv >= 6 && /blood arena/i.test(c.sub || '') && living().length >= 2) {
            const m2 = living()[1], sk = await dice(tools, '1d20' + sg(prof(lv) + mod(Math.max(s.dex || 10, s.str || 10))), n + ' Splitkick');
            if (sk.total >= m2.ac) { const kd = await dice(tools, '1d' + (lv >= 17 ? 10 : lv >= 11 ? 8 : 6) + sg(mod(Math.max(s.dex || 10, s.str || 10))), n + ' Splitkick damage'); m2.hp -= Math.max(1, kd.total); lines.push(n + "'s Splitkick catches " + m2.name + ' too for ' + Math.max(1, kd.total) + (m2.hp <= 0 ? ', and it drops.' : '.')); }
            if (!living().length) break;
          }
        }
        /* Claude Duet, 2026-12-25 (polish pass, for Grok): the Gorger's Appetites (02c_gorger.md). Eater of Worlds Earth Eater
           (3rd): devouring earth gives 1 Essence once a rest, taken before the first fight. Hoarder Ascendant Hoard Avatar (10th, a
           bonus action and 2 Essence, once a fight): resistance to bludgeoning, piercing and slashing, +1d8 force on Maw blows; it
           takes the turn's bonus action, so no Glutton's Surge that turn. Gilded Hide is in heroAC; Mana Bite with the foes' attacks. */
        const es0 = st.essence || (st.essence = {}), hu1 = st.healUse || (st.healUse = {});
        let gBonus = false;
        if (isK(c, /gorger/i) && lv >= 3 && /eater of worlds/i.test(c.sub || '') && !hu1[n + ':earth'] && (es0[n] || 0) < lv) { hu1[n + ':earth'] = 1; es0[n] = (es0[n] || 0) + 1; lines.push(n + ' gulps down a mouthful of rubble (+1 Essence).'); }
        if (isK(c, /gorger/i) && lv >= 10 && /hoarder/i.test(c.sub || '') && !fx[n + ':avatar'] && (es0[n] || 0) >= 2) { fx[n + ':avatar'] = true; es0[n] -= 2; gBonus = true; lines.push(n + ' spends 2 Essence and swells into a Hoard Avatar of swallowed treasure.'); }
        if (!gBonus && isK(c, /gorger/i) && lv >= 2 && (st.essence || {})[n] >= 2) {
          st.essence[n]--;
          lines.push(n + " spends 1 Essence on Glutton's Surge.");
          await extra("Glutton's Surge", 1);
        }
      }
      const rank = r => (r.crit ? 0 : 2) + (((chars.find(x => x.name === r.who) || {}).human) ? 0 : 1);
      attackRolls.sort((a, b) => rank(a) - rank(b));
      for (const r of attackRolls) {
        const c = chars.find(x => x.name === r.who);
        const chosenCast = !r.power && typedCastNow[r.who];
        const actText = chosenCast ? chosenCast.text : ((actions.find(a => a.who === r.who) || {}).text || said || '').toLowerCase();
        let tgt = pack.find(m => m.hp > 0 && actText.includes(String(m.name).toLowerCase()));
        if (!tgt && chosenCast) {
          const want = ((actText.match(/\bcast(?:s|ing)?\b.*?\s(?:at|on|upon|toward|towards|against)\s+(?:(?:the|a|an)\s+)?([^,.!?;]+)/i) || [])[1] || '').trim();
          if (want) tgt = pack.find(m => m.hp > 0 && (' ' + String(m.name).toLowerCase().replace(/[^\w]+/g, ' ') + ' ').includes(' ' + want.replace(/[^\w]+/g, ' ') + ' '));
        }
        /* Claude Duet, 2027-01-01 (tester 3 entry 97): a held round told the hero "goes for Smog Hulk. Roll to hit." and asked the roll
           against Smog Hulk, but the roll then landed on the weakest foe (Wire Wraith 2). The named foe stays the target. */
        if (!tgt && heldTgt && heldTgt.who === r.who) tgt = pack.find(m => m.hp > 0 && m.name === heldTgt.name);
        if (!tgt) tgt = pack.filter(m => m.hp > 0).sort((a, b) => a.hp - b.hp)[0];
        if (window.gocRows && foe.rows && c) { const rt = gocRows.heroTarget(foe, c, pack, (chosenCast || (heldTgt && heldTgt.who === r.who)) && tgt ? actText + ' ' + String(tgt.name).toLowerCase() : actText, /* Claude Duet, 2027-01-01 (tester 3 entry 99): the held target reaches the rows check too */ chosenCast ? chosenCast.spell : cantripOf(c), lines); if (rt) tgt = rt; } // Claude Duet, 2026-12-21 (rows): melee reaches the front row only
        /* Claude Duet, 2027-01-02 (tester 3, entry 100): the game asked the player to roll, then the party's bonus moves dropped the last
           foe first and the roll showed nothing. The player's own roll now says what it came to. */
        if (!tgt && c && c.human && !r.power && !attackRolls.some(o => o !== r && o.who === r.who && o.shown)) { r.shown = true; lines.push(r.who + ' rolls ' + r.total + (r.crit ? ', a natural 20,' : '') + ' to hit, but there is nothing left standing to swing at.'); }
        if (!tgt) continue;
        /* Grok (Builder), 2026-12-28 (tester 4): stop empty bows/crossbows from firing; apply and consume crafted ammunition. */
        const aKind = (c && !cantripOf(c)) ? weaponAmmoKind(c) : '';
        if (aKind && !hasAmmo(c, aKind)) {
          const wName = String(c.wield || '').replace(/\s*\(.*$/, '').trim() || 'bow';
          lines.push(r.who + "'s " + wName + ' has no ' + aKind + ' left and cannot fire. Switch weapons or find ' + aKind + '.');
          continue;
        }
        const cAmmo = aKind ? pickCraftedAmmo(c, aKind, actText) : null;
        if (cAmmo) {
          if (cAmmo.plus) r.total += cAmmo.plus;
          changes.push({ who: c.name, useItem: cAmmo.itemName });
          spendGearOne(c, cAmmo.itemName);
        }
        /* Claude, 2026-12-12 (class powers): Bardic Inspiration. A standing Bard (not the attacker) adds their inspiration
           die to an ally's attack that missed by no more than the die could make up, once a round, Charisma-mod times a rest. */
        if (!r.fumble && !r.crit && r.total < tgt.ac) {
          const bard = chars.find(b => b.hp > 0 && b.name !== r.who && isK(b, /bard/i) && !rnd[b.name + ':insp'] && useCount(b, 'insp') < Math.max(1, mod((b.stats || {}).cha)) && tgt.ac - r.total <= inspireDie(b));
          if (bard) {
            rnd[bard.name + ':insp'] = true; useOne(bard, 'insp');
            const bi = await dice(tools, '1d' + inspireDie(bard), bard.name + ' Bardic Inspiration');
            r.total += bi.total;
            lines.push(bard.name + "'s Bardic Inspiration gives " + r.who + ' +' + bi.total + ' (' + r.total + ' vs AC ' + tgt.ac + ').');
            /* Claude Duet, 2026-12-25 (polish pass, for Grok): College of Static (3rd) Static Burst: the foe makes a Constitution save or
               takes thunder equal to one roll of the inspiration die. */
            if (/college of static/i.test(bard.sub || '') && lvOf(bard) >= 3 && tgt.hp > 0) {
              const ssv = await dice(tools, '1d20' + sg(mod(tgt.con || 10)), tgt.name + ' Constitution save');
              if (ssv.total < spellDC(bard)) { const sb = await dice(tools, '1d' + inspireDie(bard), bard.name + ' Static Burst'); tgt.hp -= sb.total; lines.push(bard.name + "'s Static Burst crackles into " + tgt.name + ' for ' + sb.total + ' thunder' + (tgt.hp <= 0 ? ', and it drops.' : '.')); }
            }
          }
        }
        /* Claude Duet, 2026-12-25 (polish pass, for Grok): Regressor (Player 3rd) I've Done This Before: +1d6 to an attack roll after
           seeing it, proficiency bonus times a rest; used when 6 or less would turn the miss into a hit. */
        if (!r.fumble && !r.crit && r.total < tgt.ac && c && isK(c, /^player$/i) && lvOf(c) >= 3 && /regressor/i.test(c.sub || '') && tgt.ac - r.total <= 6 && useCount(c, 'idtb') < prof(lvOf(c))) {
          useOne(c, 'idtb'); const id = await dice(tools, '1d6', r.who + " I've Done This Before");
          r.total += id.total; lines.push(r.who + " has done this before: +" + id.total + ' (' + r.total + ' vs AC ' + tgt.ac + ').');
        }
        if (!r.fumble && (r.crit || r.total >= tgt.ac)) { // a natural 20 always hits, a natural 1 always misses
          // Claude, 2026-12-12 (class powers): a caster's first hit in a fight can be a levelled spell instead of the cantrip.
          const sp1 = c && !chosenCast && !r.power && !rnd[c.name + ':spell'] && canCast(c) && bigSpell(c, pack.filter(m => m.hp > 0).length);
          const useSp = sp1 && !sp1.area ? sp1 : null;
          if (useSp) { rnd[c.name + ':spell'] = true; spendSlot(c); if (useSp.big) useOne(c, 'big'); if (useSp.six) useOne(c, 'six'); if (useSp.conc) fx[c.name + ':conc'] = { name: useSp.name, dice: useSp.dice, save: useSp.conc }; }
          const beastLv = c && fx[c.name + ':beast'] > 0 ? lvOf(c) : 0; // Grok, 2026-12-12: a Druid in beast form bites
          const spellName = useSp ? useSp.name : chosenCast ? chosenCast.spell : cantripOf(c);
          /* Grok (Builder), 2026-12-20: saving-throw and auto-hit spells cannot score critical hits in 5e 2014. */
          const isCrit = !!(r.crit && !(spellName && /^(Thunderwave|Burning Hands|Dissonant Whispers|Magic Missile|Sacred Flame|Vicious Mockery|Poison Spray|Acid Splash|Toll the Dead|Frostbite|Mind Sliver|Water Whip)$/i.test(spellName)));
          const wq = (!useSp && !beastLv && c) ? wieldQ(c) : null;
          const baseExpr = useSp ? useSp.dice : beastLv ? (beastLv >= 8 ? '2d6+4' : '2d4+2') : strikeBaseExpr(c);
          const expr = isCrit ? baseExpr.replace(/(\d+)d(\d+)/g, (_, n, d) => (2 * n) + 'd' + d) : baseExpr;
          const dmg = await dice(tools, expr, r.who + (isCrit ? ' critical damage' : ' damage'));
          /* Claude, 2026-12-12 (playtest): Paladins and Rangers played like plain fighters with fewer hit points. A Paladin
             (level 2+) now spends a slot on Divine Smite the first time they hit in a fight (+2d8), and a Ranger (level 2+)
             marks their quarry with Hunter's Mark (+1d6 on every hit). Slots come back on a rest with st.healUse. */
          let bonus = 0, bonusTxt = '';
          /* Grok (Builder), 2026-12-28: roll and name invention weapon element dice and crafted ammunition dice/riders in the fight log. */
          if (wq && wq.bits && wq.bits.length) {
            const elParts = [];
            for (const b of wq.bits) {
              const bExpr = isCrit ? b.expr.replace(/(\d+)d(\d+)/g, (_, n, d) => (2 * n) + 'd' + d) : b.expr;
              const bd = /^\d+$/.test(bExpr) ? { total: +bExpr } : await dice(tools, bExpr, r.who + ' ' + b.type);
              bonus += bd.total;
              elParts.push(bd.total + ' ' + b.type);
            }
            if (elParts.length) bonusTxt += ', including ' + elParts.join(' and ');
          }
          if (cAmmo) {
            for (const b of cAmmo.bits) {
              const bExpr = isCrit ? b.expr.replace(/(\d+)d(\d+)/g, (_, n, d) => (2 * n) + 'd' + d) : b.expr;
              const bd = /^\d+$/.test(bExpr) ? { total: +bExpr } : await dice(tools, bExpr, r.who + ' ' + cAmmo.itemName);
              bonus += bd.total;
              bonusTxt += ', including ' + bd.total + ' ' + b.type + ' from ' + cAmmo.itemName;
            }
            if (!cAmmo.bits.length) bonusTxt += ' (' + cAmmo.itemName + ')';
            if (cAmmo.rider) {
              if (/disadvantage on its next attack/i.test(cAmmo.rider)) (rnd.mocked || (rnd.mocked = {}))[tgt.name] = true;
              bonusTxt += ' (' + cAmmo.rider + ')';
            }
          }
          const lvC = +((c && c.level) || 1), hu = st.healUse || (st.healUse = {}); // fx: the fight's power flags, set above
          if (c && /paladin/i.test(c.cls) && lvC >= 2 && !fx[c.name + ':smite'] && (hu[c.name + ':smite'] || 0) < (lvC >= 5 ? 4 : lvC >= 3 ? 3 : 2)) {
            const sm = await dice(tools, (r.crit ? '4d8' : '2d8'), r.who + ' Divine Smite');
            bonus += sm.total; bonusTxt += ', with ' + sm.total + ' from Divine Smite'; fx[c.name + ':smite'] = true; hu[c.name + ':smite'] = (hu[c.name + ':smite'] || 0) + 1;
            /* Claude Duet, 2026-12-25 (polish pass, for Grok): Oath of the Firewall (Paladin 8th) Kill Code: a Divine Smite on a construct
               adds the undead die (1d8) and the construct makes a Constitution save or is stunned (loses its attacks this round). */
            if (lvC >= 8 && /firewall/i.test(c.sub || '') && /\bconstruct/i.test(String(tgt.kind || ''))) {
              const kc = await dice(tools, (r.crit ? '2d8' : '1d8'), r.who + ' Kill Code'); bonus += kc.total; bonusTxt += ', with ' + kc.total + ' from Kill Code';
              const ks = await dice(tools, '1d20' + sg(mod(tgt.con || 10)), tgt.name + ' Constitution save');
              if (ks.total < spellDC(c)) { (rnd.stunned || (rnd.stunned = {}))[tgt.name] = true; bonusTxt += ', and the Kill Code stuns it'; }
            }
          }
          if (c && /ranger/i.test(c.cls) && lvC >= 2) {
            /* Claude Duet, 2026-12-23 (class balance, for Grok): Hunter's Mark lasts an hour and moves to a new quarry, like Hex,
               so once cast it carries into the next fights until a rest. Before, it cost a use every fight and ran out by the third. */
            if (!fx[c.name + ':mark'] && (hu[c.name + ':mark'] || 0) > 0) fx[c.name + ':mark'] = true;
            if (!fx[c.name + ':mark'] && (hu[c.name + ':mark'] || 0) < (lvC >= 5 ? 4 : lvC >= 3 ? 3 : 2)) { fx[c.name + ':mark'] = true; hu[c.name + ':mark'] = (hu[c.name + ':mark'] || 0) + 1; }
            if (fx[c.name + ':mark']) { const hm = await dice(tools, (r.crit ? '2d6' : '1d6'), r.who + " Hunter's Mark"); bonus += hm.total; bonusTxt += ', with ' + hm.total + " from Hunter's Mark"; }
            /* Claude Duet, 2026-12-23 (class balance, for Grok): the ranger subclasses' damage, once a turn on a weapon hit, from the
               books (01_martial.md, t_02_zwastes.md, p_02_zwastes.md). Wasteland Stalker: Know Your Prey, +1d8 (2d8 at 11th), Wisdom
               modifier times a rest. Rift Hunter: Gatebreaker, +1d8 force (2d8 at 11th) in a Dungeon Dive, where every foe is from a
               Rift. Way of the Apprentice (11th): Precision Shot, +10 when the roll would still hit at -5. */
            const rs = String(c.sub || ''), rT = !useSp && !rnd[c.name + ':rsub'];
            if (rT && lvC >= 3 && /wasteland stalker/i.test(rs) && (fx[c.name + ':prey'] || useCount(c, 'prey') < Math.max(1, mod((c.stats || {}).wis)))) {
              if (!fx[c.name + ':prey']) { fx[c.name + ':prey'] = true; useOne(c, 'prey'); }
              rnd[c.name + ':rsub'] = true; const kp = await dice(tools, (lvC >= 11 ? 2 : 1) * (r.crit ? 2 : 1) + 'd8', r.who + ' Know Your Prey'); bonus += kp.total; bonusTxt += ', with ' + kp.total + ' from Know Your Prey';
            } else if (rT && lvC >= 3 && /rift hunter/i.test(rs) && /dive/i.test(String(mode || ''))) {
              rnd[c.name + ':rsub'] = true; const gb = await dice(tools, (lvC >= 11 ? 2 : 1) * (r.crit ? 2 : 1) + 'd8', r.who + ' Gatebreaker'); bonus += gb.total; bonusTxt += ', with ' + gb.total + ' force from Gatebreaker';
            } else if (rT && lvC >= 11 && /apprentice/i.test(rs) && !r.crit && r.total - 5 >= tgt.ac) {
              rnd[c.name + ':rsub'] = true; bonus += 10; bonusTxt += ', with 10 from Precision Shot';
            }
          }
          /* Claude, 2026-12-12 (class powers): Hex (Warlock, a pact slot, +1d6 on every hit this fight), Wrath's Indulgence
             (+2/+3/+4), Envy and Gluttony Indulgence (first hit each turn heals the Sin Die), Player Die (1 Mana, once a turn,
             level + 2 Mana a rest), extra Scorching Ray beams. */
          if (c && isK(c, /warlock/i)) {
            /* Claude (helper), 2026-12-12 (balance): Hex lasts an hour and moves to a new foe, so one pact slot covers every
               fight until the next rest (was a slot every fight, which left a Warlock nothing for later fights). */
            if (!fx[c.name + ':hex'] && useCount(c, 'hex') > 0) fx[c.name + ':hex'] = true;
            if (!fx[c.name + ':hex'] && slotsLeft(c) >= 1 && knowsSp(c, 'Hex')) { fx[c.name + ':hex'] = true; spendSlot(c); useOne(c, 'hex'); bonusTxt += ' (' + r.who + ' lays a Hex on ' + tgt.name + ')'; }
            if (fx[c.name + ':hex']) { const hx = await dice(tools, r.crit ? '2d6' : '1d6', r.who + ' Hex'); bonus += hx.total; bonusTxt += ', with ' + hx.total + ' from Hex'; }
          }
          if (c && isK(c, /sinful/i) && fx[c.name + ':indulge']) {
            const sub = String(c.sub || '');
            if (/wrath/i.test(sub)) { const w = lvC >= 16 ? 4 : lvC >= 9 ? 3 : 2; bonus += w; bonusTxt += ', with ' + w + ' from Rage Unbound'; }
            if (/envy|gluttony/i.test(sub) && !rnd[c.name + ':feed'] && c.hp < c.max) {
              rnd[c.name + ':feed'] = true;
              const fd = await dice(tools, '1d' + (lvC >= 17 ? 10 : lvC >= 11 ? 8 : lvC >= 5 ? 6 : 4) + (/gluttony/i.test(sub) ? sg(Math.max(1, mod((c.stats || {}).cha))) : ''), r.who + ' Indulgence');
              const now = Math.min(c.max, c.hp + fd.total); changes.push({ who: c.name, hp: now - c.hp }); bonusTxt += ' (' + r.who + ' feeds on it and regains ' + (now - c.hp) + ')'; c.hp = now;
            }
          }
          if (c && isK(c, /^player$/i) && !rnd[c.name + ':pd'] && useCount(c, 'mana') < lvC + 2) {
            rnd[c.name + ':pd'] = true; useOne(c, 'mana');
            const pd = await dice(tools, '1d' + (lvC >= 17 ? 12 : lvC >= 11 ? 10 : lvC >= 5 ? 8 : 6), r.who + ' Player Die');
            bonus += pd.total; bonusTxt += ', with ' + pd.total + ' from the Player Die (1 Mana)';
          }
          /* Claude Duet, 2026-12-24 (polish pass, for Grok): the Player's Weak Point Analysis (9th level, t_02c2_player.md): the
             first hit each turn on an appraised foe adds the Player Die again, with no Mana. Taken as appraised once the fight is on. */
          if (c && isK(c, /^player$/i) && lvC >= 9 && !rnd[c.name + ':wpa']) {
            rnd[c.name + ':wpa'] = true;
            const wp = await dice(tools, '1d' + (lvC >= 17 ? 12 : lvC >= 11 ? 10 : 8), r.who + ' Weak Point Analysis');
            bonus += wp.total; bonusTxt += ', with ' + wp.total + ' from Weak Point Analysis';
          }
          /* Claude Duet, 2026-12-25 (polish pass, for Grok): the Sorcerer and Wizard subclasses' damage from the books, once a turn on
             a spell hit. Before, no Sorcerer or Wizard subclass did anything in a fight. Stormvoice Arcane Shout (3rd: +1d6 force,
             2d6 at 12th, 3d6 at 20th); Surgeblood Surge Spark (a levelled spell, proficiency bonus times a rest: a d20 of 6-20 adds
             the Sorcerer's level as force; 1-5 is a Reality Warp, which deals nothing here); School of the Cataclysm Elemental
             Supremacy (6th: +1d6 for acid, cold, fire, lightning or thunder, 2d6 at 18th); School of Technomancy Circuit Spell
             (2nd: + Intelligence modifier for lightning or force). */
          /* Claude Duet, 2026-12-25 (polish pass, for Grok): Pact of Duality (Warlock 1st, 02_casters.md) Empowered Casting: on a
             levelled warlock spell, +1d4 a slot level (1d6 from 6th), once a rest (twice from 6th). Twin Casting isn't modeled. */
          if (c && useSp && isK(c, /warlock/i) && /duality/i.test(c.sub || '') && useCount(c, 'dual') < (lvC >= 6 ? 2 : 1)) {
            useOne(c, 'dual'); const sl = Math.min(5, Math.ceil(lvC / 2)), ec = await dice(tools, sl + 'd' + (lvC >= 6 ? 6 : 4), r.who + ' Empowered Casting');
            bonus += ec.total; bonusTxt += ', with ' + ec.total + ' from Empowered Casting';
          }
          if (c && isK(c, /sorcerer|wizard/i) && !rnd[c.name + ':ssub']) {
            const ssub = String(c.sub || ''), spn = useSp ? useSp.name : chosenCast ? chosenCast.spell : cantripOf(c);
            const STY = { 'Scorching Ray': 'fire', Fireball: 'fire', 'Burning Hands': 'fire', 'Chromatic Orb': 'fire', 'Chain Lightning': 'lightning', 'Lightning Bolt': 'lightning', 'Witch Bolt': 'lightning', 'Magic Missile': 'force', Disintegrate: 'force', 'Cone of Cold': 'cold', Thunderwave: 'thunder', Sleep: '' };
            const sty = STY[spn] != null ? STY[spn] : ((CH() && CH().ATK && CH().ATK[spn]) || [])[1] || 'fire';
            const two = r.crit ? 2 : 1;
            if (/stormvoice|greybeard/i.test(ssub) && lvC >= 3) {
              rnd[c.name + ':ssub'] = true; const as = await dice(tools, (lvC >= 20 ? 3 : lvC >= 12 ? 2 : 1) * two + 'd6', r.who + ' Arcane Shout'); bonus += as.total; bonusTxt += ', with ' + as.total + ' force from Arcane Shout';
            } else if (/surgeblood/i.test(ssub) && useSp && useCount(c, 'surge') < prof(lvC)) {
              rnd[c.name + ':ssub'] = true; useOne(c, 'surge'); const sv = await dice(tools, '1d20', r.who + ' Surge Spark');
              if (sv.total >= 6) { bonus += lvC; bonusTxt += ', with ' + lvC + ' force from Surge Spark'; } else bonusTxt += ' (the Surge Spark warps and fizzles)';
            } else if (/school of the cataclysm/i.test(ssub) && lvC >= 6 && /^(acid|cold|fire|lightning|thunder)$/.test(sty)) {
              rnd[c.name + ':ssub'] = true; const es = await dice(tools, (lvC >= 18 ? 2 : 1) * two + 'd6', r.who + ' Elemental Supremacy'); bonus += es.total; bonusTxt += ', with ' + es.total + ' ' + sty + ' from Elemental Supremacy';
            } else if (/technomancy/i.test(ssub) && lvC >= 2 && /^(lightning|force)$/.test(sty) && mod((c.stats || {}).int) > 0) {
              rnd[c.name + ':ssub'] = true; const ci = mod((c.stats || {}).int); bonus += ci; bonusTxt += ', with ' + ci + ' from Circuit Spell';
            }
          }
          /* Claude Duet, 2026-12-25 (polish pass, for Grok): weapon riders from the subclass books, on a weapon hit (not a spell).
             Path of the Tempest Storm's Embrace (3rd, raging: +1d6 lightning once a turn); Anything Is a Weapon Unorthodox Strikes
             (7th: +1d6 once a turn); Way of the Wrecker Jury-Rig (7th: +1d4 acid, fire or lightning every hit); Oath of the Divine
             Archer Divine Archery (3rd: + Charisma modifier once a turn); Way of the Bulwark Charging Assault (3rd: 1 ki, +1d6 once a
             turn while ki lasts). */
          if (c && !useSp) {
            const wsub = String(c.sub || ''), two = r.crit ? 2 : 1;
            /* Circle of the Wild Fury (Druid 2nd), in Wild Shape: Titanic Wild Shape (+1d4 every blow, taken as enlarged) and Primal Fury
               (+1d6 once a turn). The Sword Saint (Fighter 3rd, p_02_zwastes.md) Qi Edge: once a turn, a crescent of force hits one
               other foe for the Strength or Dexterity modifier (taken as wielding a sword, the subclass's weapon). */
            if (beastLv && isK(c, /druid/i) && /wild fury/i.test(wsub)) { const tw = await dice(tools, two + 'd4' + (!rnd[c.name + ':pfury'] ? '+' + two + 'd6' : ''), r.who + ' Titanic form' + (!rnd[c.name + ':pfury'] ? ' and Primal Fury' : '')); rnd[c.name + ':pfury'] = true; bonus += tw.total; bonusTxt += ', with ' + tw.total + ' from the Wild Fury'; }
            if (isK(c, /cultivator/i) && (fx[c.name + ':daura'] || fx[c.name + ':hdemon'])) { const bm = await dice(tools, two * ((fx[c.name + ':daura'] ? 1 : 0) + (fx[c.name + ':hdemon'] ? 2 : 0)) + 'd6', r.who + ' Blood Moon'); bonus += bm.total; bonusTxt += ', with ' + bm.total + ' necrotic from the Blood Moon'; }
            if (isK(c, /cultivator/i) && /hundred herbs/i.test(wsub) && lvC >= 10 && !rnd[c.name + ':needle'] && useCount(c, 'qi') + 2 <= lvC && tgt.hp > bonus) {
              rnd[c.name + ':needle'] = true; useOne(c, 'qi'); useOne(c, 'qi');
              const ns = await dice(tools, '1d20' + sg(mod(tgt.con || 10)), tgt.name + ' Constitution save');
              if (ns.total < 8 + prof(lvC) + mod(Math.max((c.stats || {}).dex || 10, (c.stats || {}).con || 10))) { const pn = await dice(tools, '4d8', r.who + ' Poison Needles'); bonus += pn.total; bonusTxt += ', with ' + pn.total + ' poison from Poison Needles (2 Qi)'; }
              else bonusTxt += ' (the Poison Needles are shrugged off, 2 Qi)';
            }
            if (isK(c, /gorger/i) && fx[c.name + ':avatar']) { const ha = await dice(tools, two + 'd8', r.who + ' Hoard Avatar'); bonus += ha.total; bonusTxt += ', with ' + ha.total + ' force from the Hoard Avatar'; }
            if (isK(c, /^player$/i) && /gacha/i.test(wsub) && lvC >= 3 && (((st.healUse || {})[c.name + ':pull'] >= 14 && (st.healUse || {})[c.name + ':pull'] <= 15) || (st.healUse || {})[c.name + ':pull'] === 20)) { const gp = await dice(tools, two + 'd6', r.who + ' Daily Pull'); bonus += gp.total; bonusTxt += ', with ' + gp.total + ' from the Daily Pull'; }
            if (isK(c, /fighter/i) && /sword saint/i.test(wsub) && lvC >= 3 && !rnd[c.name + ':qiedge']) {
              const o2 = pack.find(m => m.hp > 0 && m !== tgt);
              if (o2) { rnd[c.name + ':qiedge'] = true; const qe = Math.max(1, mod(Math.max((c.stats || {}).str || 10, (c.stats || {}).dex || 10))); o2.hp -= qe; lines.push(r.who + "'s Qi Edge sends a crescent of force into " + o2.name + ' for ' + qe + (o2.hp <= 0 ? ', and it drops.' : '.')); }
            }
            if (isK(c, /barbarian/i) && /tempest/i.test(wsub) && lvC >= 3 && fx[c.name + ':rage'] && !rnd[c.name + ':storm']) { rnd[c.name + ':storm'] = true; const se = await dice(tools, two + 'd6', r.who + " Storm's Embrace"); bonus += se.total; bonusTxt += ', with ' + se.total + " lightning from Storm's Embrace"; }
            if (isK(c, /fighter/i) && /anything is a weapon/i.test(wsub) && lvC >= 7 && !rnd[c.name + ':unorth']) { rnd[c.name + ':unorth'] = true; const us = await dice(tools, two + 'd6', r.who + ' Unorthodox Strikes'); bonus += us.total; bonusTxt += ', with ' + us.total + ' from Unorthodox Strikes'; }
            if (isK(c, /fighter/i) && /wrecker/i.test(wsub) && lvC >= 7) { const jr = await dice(tools, two + 'd4', r.who + ' Jury-Rig'); bonus += jr.total; bonusTxt += ', with ' + jr.total + ' fire from the Jury-Rig'; }
            if (isK(c, /paladin/i) && /divine archer/i.test(wsub) && lvC >= 3 && !rnd[c.name + ':darch'] && mod((c.stats || {}).cha) > 0) { rnd[c.name + ':darch'] = true; const da = mod((c.stats || {}).cha); bonus += da; bonusTxt += ', with ' + da + ' from Divine Archery'; }
            if (isK(c, /monk/i) && /bulwark/i.test(wsub) && lvC >= 3 && !rnd[c.name + ':charge'] && useCount(c, 'ki') < lvC) { rnd[c.name + ':charge'] = true; useOne(c, 'ki'); const ca = await dice(tools, two + 'd6', r.who + ' Charging Assault'); bonus += ca.total; bonusTxt += ', with ' + ca.total + ' from a Charging Assault (1 ki)'; }
          }
          if (useSp && useSp.rays) {
            for (let k = 1; k < useSp.rays; k++) {
              const ray = await dice(tools, '1d20' + sg(attackBonus(c)), r.who + ' Scorching Ray');
              if (ray.total >= tgt.ac) { const rd = await dice(tools, '2d6', r.who + ' Scorching Ray'); bonus += rd.total; bonusTxt += ', and another ray for ' + rd.total; }
            }
          }
          /* Grok, 2026-12-12 (class powers): Artificer Enhanced Weapon (+1 damage, +2 from 10th; its +1 to hit is on the
             sheet's roll), Spirit Forger Beast Core Infusion (+1d8 from 5th); Sinful One Wrathful Smite (a slot, first hit
             in a fight, +1d6). */
          if (c && isK(c, /artificer/i) && lvC >= 2 && !useSp) {
            bonus += lvC >= 10 ? 2 : 1;
            if (/spirit forger/i.test(c.sub || '') && lvC >= 5) { const bc = await dice(tools, r.crit ? '2d8' : '1d8', r.who + ' Beast Core'); bonus += bc.total; bonusTxt += ', with ' + bc.total + ' from the Beast Core'; }
          }
          if (c && isK(c, /sinful/i) && lvC >= 2 && !fx[c.name + ':wsmite'] && slotsLeft(c) >= 1) {
            fx[c.name + ':wsmite'] = true; spendSlot(c);
            const ws = await dice(tools, r.crit ? '2d6' : '1d6', r.who + ' Wrathful Smite');
            bonus += ws.total; bonusTxt += ', with ' + ws.total + ' from Wrathful Smite';
          }
          dmg.total += bonus;
          tgt.hp -= Math.max(1, dmg.total);
          if ((fx.asleep || {})[tgt.name]) { delete fx.asleep[tgt.name]; if (tgt.hp > 0) bonusTxt += ' (' + tgt.name + ' wakes up)'; } // Claude Duet, 2026-12-22: Sleep
          /* Grok, 2026-12-12 (class powers): Monk Stunning Strike (5th level, 1 ki) and Cultivator Acupoint Strike (11th level,
             2 Qi; Qi here is the level per rest), once a turn on a hit: a Constitution save or the foe is stunned and loses its
             next attacks. Monk DC 8 + proficiency + Wisdom; cultivation DC 8 + proficiency + Constitution. */
          if (c && tgt.hp > 0 && !rnd[c.name + ':stun'] && !(rnd.stunned || {})[tgt.name]) {
            const monkS = isK(c, /monk/i) && lvC >= 5 && useCount(c, 'ki') < lvC;
            const cultS = isK(c, /cultivator/i) && lvC >= 11 && useCount(c, 'qi') + 2 <= lvC;
            if (monkS || cultS) {
              rnd[c.name + ':stun'] = true;
              useOne(c, monkS ? 'ki' : 'qi'); if (cultS && !monkS) useOne(c, 'qi');
              const cs = c.stats || {}, sdc = 8 + prof(lvC) + mod(monkS ? cs.wis : cs.con), what = monkS ? 'Stunning Strike' : 'Acupoint Strike';
              const ssv = await dice(tools, '1d20' + sg(mod(tgt.con || 10)), tgt.name + ' Constitution save');
              if (ssv.total < sdc) { (rnd.stunned || (rnd.stunned = {}))[tgt.name] = true; bonusTxt += ' (' + what + ': ' + tgt.name + ' is stunned)'; }
              else bonusTxt += ' (' + what + ': ' + tgt.name + ' resists, ' + ssv.total + ' vs DC ' + sdc + ')';
            }
          }
          // Claude, 2026-12-12 (class powers): a Gorger (2nd level+) Devours a foe it drops, gaining Essence (up to its level).
          if (c && isK(c, /gorger/i) && lvC >= 2 && tgt.hp <= 0) {
            const es = st.essence || (st.essence = {}), got = Math.min(lvC - (es[c.name] || 0), essenceFor(tgt.cr));
            if (got > 0) { es[c.name] = (es[c.name] || 0) + got; bonusTxt += ' (' + r.who + ' Devours it: +' + got + ' Essence)'; }
          }
          /* Claude (helper), 2026-12-12 (balance): Bards protect by debuffing, as in 5e. Vicious Mockery gives the foe
             disadvantage on its next attack; Dissonant Whispers sends it fleeing, so it loses its attacks this round. */
          if (c && isK(c, /bard/i) && tgt.hp > 0) {
            if (useSp && /dissonant/i.test(useSp.name)) { (rnd.fled || (rnd.fled = {}))[tgt.name] = true; bonusTxt += ' (' + tgt.name + ' flees in terror)'; }
            else if (!useSp && /mockery/i.test(spellName || '')) { (rnd.mocked || (rnd.mocked = {}))[tgt.name] = true; bonusTxt += ' (' + tgt.name + ' has disadvantage on its next attack)'; }
          }
          const spell = spellName;
          lines.push((spell ? r.who + "'s " + spell : r.who) + (isCrit ? ' lands a critical hit on ' : ' hits ') + tgt.name + ' for ' + dmg.total + bonusTxt + ' (' + r.total + (r.archery ? ', +2 Archery' : '') + ' vs AC ' + tgt.ac + ').');
          // Claude, 2026-12-12 (playtest): a foe that fell while others fought on got no line, so players didn't know it was gone.
          if (tgt.hp <= 0) lines.push(tgt.name + ' drops.'); // Claude Duet, 2026-12-30 (tester 3, entry 72): the last foe to fall got no line either
        } else lines.push((cantripOf(c) ? r.who + "'s " + cantripOf(c) : r.who) + ' misses ' + tgt.name + ' (' + r.total + (r.archery ? ', +2 Archery' : '') + ' vs AC ' + tgt.ac + ').' + (r.fumble ? ' Natural 1.' : ''));
      }
      const living = pack.filter(m => m.hp > 0);
      let requests = [];
      // Claude Duet, 2026-12-18: foes caught by surprise lose their first round; hidden heroes are not their first pick.
      const caught = !!foe.surprise;
      if (caught) { delete foe.surprise; if (living.length && roundHadAttacks) lines.push((living.length > 1 ? 'Caught off guard, ' + living.map(m => m.name).slice(0, -1).join(', ') + ' and ' + living[living.length - 1].name + ' do' : 'Caught off guard, ' + living[0].name + ' does') + ' not strike back this round.'); }
      // Grok (Builder), 2027-01-02 (batch 17): when every standing hero is hidden, foes still choose only among heroes who stand.
      const standing17 = c => {
        if (!c || !(c.hp > 0) || c.dead) return false;
        // A recorded unconscious change remains true unless a later change in this round restores the hero.
        let down = false;
        for (const ch of changes) if (ch && ch.who === c.name) {
          if (ch.addCondition === 'unconscious' || ch.addCondition === 'dead') down = true;
          if (ch.removeCondition === 'unconscious' || (ch.hp > 0 && down)) down = false;
        }
        return !down;
      };
      const seenChars = () => { const v = chars.filter(c => standing17(c) && !(foe.hidden || {})[c.name]); return v.length ? v : chars.filter(standing17); };
      if (living.length && roundHadAttacks && !caught) {
        for (const m of living) {
          if (!pos[m.name]) pos[m.name] = [7, 2];
          if ((rnd.stunned || {})[m.name]) { if (!lines.some(l => typeof l === 'string' && l.includes('Channel Divinity (') && l.includes(m.name + ' fails a Wisdom save'))) lines.push(m.name + ' is stunned and loses its attacks.'); continue; } // Grok, 2026-12-12 (class powers)
          if ((fx.asleep || {})[m.name]) { lines.push(m.name + ' is asleep.'); continue; } // Claude Duet, 2026-12-22: Sleep
          if ((rnd.fled || {})[m.name]) { lines.push(m.name + ' scrambles away and loses its attacks.'); continue; } // Claude (helper), 2026-12-12
          const swings = Math.max(1, m.attacks || 1);
          for (let i = 0; i < swings; i++) {
            const rowsOn = !!(window.gocRows && foe.rows); // Claude Duet, 2026-12-21 (rows): rows decide who a foe can reach; it follows its declared move when it still can
            let tgt = (rowsOn && gocRows.foeTarget(foe, m, seenChars(), lines)) || pickTarget(seenChars(), pos, pos[m.name]);
            if (tgt && !standing17(tgt)) {
              const fallen17 = tgt;
              tgt = pickTarget(chars.filter(standing17), pos, pos[m.name]);
              if (tgt) lines.push(m.name + ' turns away from ' + fallen17.name + ', who is down, and goes for ' + tgt.name + '.');
            }
            if (!tgt) break;
            if (!rowsOn && pos[tgt.name]) pos[m.name] = stepToward(pos[m.name], pos[tgt.name], 6);
            const inReach = rowsOn ? gocRows.meleeBlow(m) : !pos[tgt.name] || cheb(pos[m.name], pos[tgt.name]) <= 1;
            if (!rowsOn && !inReach) { lines.push(m.name + ' closes on ' + tgt.name + '.'); break; }
            const atk = await dice(tools, '1d20' + sg(m.atk), m.name + ' attack');
            // Claude (helper), 2026-12-12 (balance): Vicious Mockery's disadvantage (the next attack only).
            if ((rnd.mocked || {})[m.name]) { delete rnd.mocked[m.name]; const a2 = await dice(tools, '1d20' + sg(m.atk), m.name + ' attack (disadvantage)'); if (a2.total < atk.total) atk.total = a2.total; }
            /* Claude Duet, 2026-12-25 (polish pass, for Grok): a Way of the Pack Ranger's beasts fight beside them, so a foe going for the
               Ranger goes for one of the beasts instead about as often as there are beasts (AC 12 + proficiency). */
            const bh = fx[tgt.name + ':packHp'];
            if (bh && isK(tgt, /ranger/i)) {
              const alive = bh.map((h, k) => h > 0 ? k : -1).filter(k => k >= 0);
              if (alive.length && Math.random() < alive.length / (alive.length + 1)) {
                const bk = alive[Math.floor(Math.random() * alive.length)];
                if (atk.total >= 12 + prof(lvOf(tgt))) {
                  const bd = await dice(tools, m.dmg || '1d6+1', m.name + ' damage');
                  bh[bk] -= Math.max(1, bd.total);
                  lines.push(m.name + ' mauls one of ' + tgt.name + "'s beasts for " + Math.max(1, bd.total) + (bh[bk] <= 0 ? ', and it flees.' : '.'));
                } else lines.push(m.name + ' snaps at one of ' + tgt.name + "'s beasts and misses.");
                continue;
              }
            }
            const lgn = isK(tgt, /^player$/i) && ((st.healUse || {})[tgt.name + ':legion'] || []).filter(x => x.hp > 0);
            if (lgn && lgn.length && Math.random() < lgn.length / (lgn.length + 1)) { // a Legion Commander's minions (see the hero turn)
              const x = lgn[Math.floor(Math.random() * lgn.length)];
              if (atk.total >= 13 + prof(lvOf(tgt))) { const xd = await dice(tools, m.dmg || '1d6+1', m.name + ' damage'); x.hp -= Math.max(1, xd.total); lines.push(m.name + ' hacks at one of ' + tgt.name + "'s legion for " + Math.max(1, xd.total) + (x.hp <= 0 ? ', and it crumbles.' : '.')); }
              else lines.push(m.name + ' swings at one of ' + tgt.name + "'s legion and misses.");
              continue;
            }
            if (fx[tgt.name + ':clones'] > 0) { // Shadow Clone (see the hero turn): mirror image's roll picks a copy
              const cl = fx[tgt.name + ':clones'], pickR = await dice(tools, '1d20', tgt.name + ' Shadow Clone');
              if (pickR.total >= (cl >= 3 ? 6 : cl === 2 ? 8 : 11)) {
                if (atk.total >= 10 + mod((tgt.stats || {}).dex)) { fx[tgt.name + ':clones']--; lines.push(m.name + ' strikes one of ' + tgt.name + "'s copies, and it vanishes."); }
                else lines.push(m.name + ' swings at one of ' + tgt.name + "'s copies and misses.");
                continue;
              }
            }
            /* Claude, 2026-12-12 (class powers): the hero's AC with Mage Armor, Qi Body, Defense style, Enhanced Defense or a
               sin's Indulgence; Shield (a reaction and a slot: +5 AC against a blow that would land); Rage halves the blow;
               Uncanny Dodge (Rogue 5th+, a reaction) halves it. One reaction a round. */
            if ((rnd.patient || {})[tgt.name]) { const a2 = await dice(tools, '1d20' + sg(m.atk), m.name + ' attack (disadvantage: Patient Defense)'); if (a2.total < atk.total) atk.total = a2.total; } // Claude Duet, 2026-12-23
            const tac = heroAC(tgt, fx);
            let shielded = false;
            if (atk.total >= tac && atk.total < tac + 5 && isK(tgt, /wizard|sorcerer/i) && tgt.hp > 0 && !rnd[tgt.name + ':react'] && slotsLeft(tgt) >= 1) {
              rnd[tgt.name + ':react'] = true; spendSlot(tgt); shielded = true;
            }
            /* Grok, 2026-12-12 (class powers): Fortunes Artisan Probabilistic Manipulation (5th level, a reaction, Intelligence
               modifier times a rest): a blow that would land is rerolled and the new roll stands. */
            if (atk.total >= tac && !shielded) {
              const fa = chars.find(a => a.hp > 0 && isK(a, /artificer/i) && /fortune/i.test(a.sub || '') && lvOf(a) >= 5 && !rnd[a.name + ':react'] && useCount(a, 'luck') < Math.max(1, mod((a.stats || {}).int)));
              if (fa) {
                rnd[fa.name + ':react'] = true; useOne(fa, 'luck');
                const re = await dice(tools, '1d20' + sg(m.atk), m.name + ' attack (rerolled)');
                lines.push(fa.name + ' bends the odds: ' + m.name + ' rerolls (' + atk.total + ' becomes ' + re.total + ').');
                atk.total = re.total;
              }
            }
            /* Claude Duet, 2026-12-25 (polish pass, for Grok): Regressor (Player 6th) Rewind: a reaction, once a rest, the foe rerolls a hit. */
            if (atk.total >= tac && !shielded && isK(tgt, /^player$/i) && lvOf(tgt) >= 6 && /regressor/i.test(tgt.sub || '') && !rnd[tgt.name + ':react'] && useCount(tgt, 'rewind') < 1) {
              rnd[tgt.name + ':react'] = true; useOne(tgt, 'rewind'); const rw = await dice(tools, '1d20' + sg(m.atk), m.name + ' attack (rewound)');
              lines.push(tgt.name + ' rewinds a heartbeat: ' + m.name + ' rerolls (' + atk.total + ' becomes ' + rw.total + ').'); atk.total = rw.total;
            }
            /* Claude (helper), 2026-12-12 (balance): Cutting Words (College of Lore, 3rd level, a reaction and a Bardic
               Inspiration use) takes the inspiration die off a blow that would land. */
            if (atk.total >= tac && !shielded) {
              const lb = chars.find(a => a.hp > 0 && isK(a, /bard/i) && /lore/i.test(a.sub || '') && lvOf(a) >= 3 && !rnd[a.name + ':react'] && useCount(a, 'insp') < Math.max(1, mod((a.stats || {}).cha)));
              if (lb) { rnd[lb.name + ':react'] = true; useOne(lb, 'insp'); const cw = await dice(tools, '1d' + inspireDie(lb), lb.name + ' Cutting Words'); atk.total -= cw.total; lines.push(lb.name + "'s Cutting Words takes " + cw.total + ' off ' + m.name + "'s attack (" + atk.total + ' vs AC ' + tac + ').'); }
            }
            if (atk.total >= tac && !shielded) {
              const dmg = await dice(tools, m.dmg || '1d6+1', m.name + ' damage');
              let raw = Math.max(1, dmg.total), why = '';
              /* Claude Duet, 2026-12-25 (polish pass, for Grok): Rage halves bludgeoning, piercing and slashing only (the book, and the
                 line the fight prints: "weapon blows do half damage"). It halved fire, lightning, poison and the rest too, and the
                 Barbarian won 98% of runs (94% at 5th level, where most classes sit at 40-65%). A foe with no damage type still counts. */
              if (fx[tgt.name + ':rage'] && (!m.dt || /bludgeon|pierc|slash/i.test(m.dt))) { raw = Math.max(1, Math.floor(raw / 2)); why = ', halved by Rage'; }
              else if (fx[tgt.name + ':hdemon'] && (!m.dt || /bludgeon|pierc|slash/i.test(m.dt))) { raw = Math.max(1, Math.floor(raw / 2)); why = ', halved by the Heavenly Demon Form'; } // Claude Duet, 2026-12-25
              else if (fx[tgt.name + ':sapling'] && (!m.dt || /bludgeon|pierc/i.test(m.dt))) { raw = Math.max(1, Math.floor(raw / 2)); why = ', halved by the Sapling Form'; } // Claude Duet, 2026-12-25
              else if (fx[tgt.name + ':avatar'] && (!m.dt || /bludgeon|pierc|slash/i.test(m.dt))) { raw = Math.max(1, Math.floor(raw / 2)); why = ', halved by the Hoard Avatar'; } // Claude Duet, 2026-12-25
              /* Claude Duet, 2026-12-25 (polish pass, for Grok): Way of the Iron Fist (11th) Steel Body: a reaction and 1 ki take
                 1d10 + Wisdom modifier + monk level off a melee blow. */
              else if (isK(tgt, /monk/i) && /iron fist/i.test(tgt.sub || '') && lvOf(tgt) >= 11 && tgt.hp > 0 && !rnd[tgt.name + ':react'] && useCount(tgt, 'ki') < lvOf(tgt)) {
                rnd[tgt.name + ':react'] = true; useOne(tgt, 'ki'); const sbr = await dice(tools, '1d10' + sg(mod((tgt.stats || {}).wis) + lvOf(tgt)), tgt.name + ' Steel Body');
                raw = Math.max(0, raw - sbr.total); why = ', ' + sbr.total + ' turned aside by Steel Body';
              }
              /* Claude Duet, 2026-12-25 (polish pass, for Grok): Heavenly Sword (Cultivator 6th) Sword Intent: a reaction takes one Qi Die +
                 proficiency off a melee blow (taken as holding a sword, the sect's weapon). */
              if (raw > 0 && isK(tgt, /cultivator/i) && /heavenly sword/i.test(tgt.sub || '') && lvOf(tgt) >= 6 && tgt.hp > 0 && !rnd[tgt.name + ':react'] && inReach) {
                rnd[tgt.name + ':react'] = true; const tl = lvOf(tgt), si = await dice(tools, '1d' + (tl >= 17 ? 12 : tl >= 11 ? 10 : tl >= 5 ? 8 : 6) + '+' + prof(tl), tgt.name + ' Sword Intent');
                raw = Math.max(0, raw - si.total); why += ', ' + si.total + ' turned by Sword Intent';
              }
              else if (isK(tgt, /rogue/i) && lvOf(tgt) >= 5 && tgt.hp > 0 && !rnd[tgt.name + ':react']) { rnd[tgt.name + ':react'] = true; raw = Math.max(1, Math.floor(raw / 2)); why = ', halved by Uncanny Dodge'; }
              else if (resists(tgt, m.dt)) { raw = Math.max(1, Math.floor(raw / 2)); why = ', halved by ' + tgt.name + "'s " + m.dt + ' resistance'; } // Claude Duet, 2026-12-16 (hero choices)
              // Grok, 2026-12-12 (class powers): a Druid's beast form takes the blow first; what is left carries over.
              let soak = 0;
              if (fx[tgt.name + ':beast'] > 0) {
                soak = Math.min(raw, fx[tgt.name + ':beast']); fx[tgt.name + ':beast'] -= soak; raw -= soak;
                why += ' (' + (fx[tgt.name + ':beastName'] || 'the beast form') + ' takes ' + soak + (fx[tgt.name + ':beast'] <= 0 ? ' and ' + tgt.name + ' drops back to their own shape' : '') + ')';
              }
              if (fx[tgt.name + ':temp'] > 0 && raw > 0) { const tp = Math.min(raw, fx[tgt.name + ':temp']); fx[tgt.name + ':temp'] -= tp; raw -= tp; why += ', ' + tp + ' soaked by temporary hit points'; } // Claude Duet, 2026-12-25: Daily Pull
              if (fx[tgt.name + ':agathys'] > 0 && raw > 0) { // Grok (Builder), 2026-12-18: Armor of Agathys soaks the blow, and a melee attacker takes its cold
                const ag = Math.min(raw, fx[tgt.name + ':agathys']); fx[tgt.name + ':agathys'] -= ag; raw -= ag; (st.healUse || (st.healUse = {}))[tgt.name + ':agathys'] = fx[tgt.name + ':agathys'];
                why += ', ' + ag + ' soaked by Armor of Agathys';
                if (inReach && m.hp > 0) { m.hp -= fx[tgt.name + ':agathysDmg']; why += '; ' + m.name + ' takes ' + fx[tgt.name + ':agathysDmg'] + ' cold from the armor' + (m.hp <= 0 ? ' and drops' : ''); }
              }
            const delta = -raw;
              if (raw > 0) {
                const wasUp = tgt.hp > 0; // Claude Duet, 2027-01-01 (tester 3 entry 99): a hero already down is not told to fall again
                tgt.hp += delta;
                changes.push({ who: tgt.name, hp: delta, addCondition: tgt.hp <= 0 && wasUp ? 'unconscious' : '' });
              }
              lines.push(m.name + ' strikes ' + tgt.name + ' for ' + (raw + soak) + why + '.' + (vlNat(atk) === 20 ? ' Natural 20.' : ''));
              /* Grok, 2026-12-12 (class powers): Sinful One Hellish Rebuke (a reaction and a slot, once a fight): 2d10 fire back
                 at the attacker, +1d10 a slot level (2nd-level slots at 5th, 3rd at 9th), Dexterity save for half. */
              /* Grok (Builder), 2026-12-18: Hellish Rebuke is a Warlock spell too (a reaction when hit, a pact slot): 2d10 fire, +1d10 a slot level above 1st, Dexterity save for half (5e 2014). */
              if ((isK(tgt, /sinful/i) || (isK(tgt, /warlock/i) && lvOf(tgt) >= 2 && slotsLeft(tgt) >= (fx[tgt.name + ':hex'] || useCount(tgt, 'hex') > 0 ? 1 : 2))) && lvOf(tgt) >= 2 && tgt.hp > 0 && !rnd[tgt.name + ':react'] && !fx[tgt.name + ':rebuke'] && slotsLeft(tgt) >= 1 && m.hp > 0) {
                rnd[tgt.name + ':react'] = true; fx[tgt.name + ':rebuke'] = true; spendSlot(tgt);
                const hr = await dice(tools, (lvOf(tgt) >= 9 ? 4 : lvOf(tgt) >= 5 ? 3 : 2) + 'd10', tgt.name + ' Hellish Rebuke');
                const hs = await dice(tools, '1d20' + sg(mod(m.dex || 10)), m.name + ' Dexterity save');
                const hd = hs.total >= spellDC(tgt) ? Math.floor(hr.total / 2) : hr.total;
                m.hp -= hd;
                lines.push(tgt.name + ' answers with Hellish Rebuke: ' + hd + ' fire' + (m.hp <= 0 ? ', and ' + m.name + ' drops' : '') + '.');
                if (m.hp <= 0) break;
              }
            } else if (shielded) lines.push(tgt.name + ' casts Shield: ' + m.name + "'s blow (" + atk.total + ') glances off AC ' + (tac + 5) + '.');
            else {
              lines.push(m.name + ' misses ' + tgt.name + ' (' + atk.total + ' vs AC ' + tac + ').');
              /* Claude Duet, 2026-12-25 (polish pass, for Grok): Spell Eater (Gorger 3rd) Mana Bite: a missed spell attack (taken as a foe
                 blow of a magic damage type) is devoured with a reaction for 1 Essence. */
              if (isK(tgt, /gorger/i) && lvOf(tgt) >= 3 && /spell eater/i.test(tgt.sub || '') && m.dt && !/bludgeon|pierc|slash/i.test(m.dt) && !rnd[tgt.name + ':react']) {
                const es = st.essence || (st.essence = {});
                if ((es[tgt.name] || 0) < lvOf(tgt)) { rnd[tgt.name + ':react'] = true; es[tgt.name] = (es[tgt.name] || 0) + 1; lines.push(tgt.name + ' bites the missed magic out of the air (+1 Essence).'); }
              }
              /* Claude Duet, 2026-12-25 (polish pass, for Grok): Drunken Immortal Spill the Strike (6th, Tipsy, a reaction and 1 ki):
                 a missed melee blow goes on to another foe beside the Monk, with a new attack roll. */
              const other = living.find(o => o !== m && o.hp > 0);
              if (other && m.hp > 0 && isK(tgt, /monk/i) && lvOf(tgt) >= 6 && fx[tgt.name + ':tipsy'] && !rnd[tgt.name + ':react'] && useCount(tgt, 'ki') < lvOf(tgt) && inReach) {
                rnd[tgt.name + ':react'] = true; useOne(tgt, 'ki');
                const a3 = await dice(tools, '1d20' + sg(m.atk), m.name + ' spilled attack');
                if (a3.total >= other.ac) { const d3 = await dice(tools, m.dmg || '1d6+1', m.name + ' damage'); other.hp -= Math.max(1, d3.total); lines.push(tgt.name + ' spills the blow (1 ki) into ' + other.name + ' for ' + Math.max(1, d3.total) + (other.hp <= 0 ? ', and it drops.' : '.')); }
                else lines.push(tgt.name + ' spills the blow (1 ki) toward ' + other.name + ', and it misses.');
              }
            }
          }
        }
        const lairPick = foe.lair && living.some(m => m.hp > 0) && nextLairAct(foe.lair, foe.lair.last, level);
        if (lairPick) {
          foe.lair.last = lairPick.i;
          const act = lairPick.act;
          lines.unshift(act.summary);
          if (act.save) {
            foe.pending = { dc: act.dc || foe.lair.dc, dmg: act.dmg, half: act.half, condition: act.condition, text: act.text };
            requests = chars.filter(c => c.hp > 0).map(c => ({
              who: c.name, roll: act.save, dc: foe.pending.dc, adv: null,
              reason: act.text + ' Save DC ' + foe.pending.dc + '.'
            }));
            st.asked = requests.map(q => ({ who: q.who, roll: q.roll }));
          } else if (act.dmg) {
            for (const c of chars.filter(x => x.hp > 0)) {
              const dmg = await dice(tools, act.dmg, 'lair');
              const dealt = Math.max(1, dmg.total);
              c.hp -= dealt;
              changes.push({ who: c.name, hp: -dealt, addCondition: c.hp <= 0 ? 'unconscious' : '' });
              lines.push(c.name + ' is caught for ' + dealt + '.');
            }
          }
        }
      }
      /* Claude Duet, 2026-12-30 (tester 3, entry 77): a foe killed by a bonus move (Quick Draw) got no line saying it fell. Any foe
         named this round that is down and has no fall line gets one. */
      for (const m of pack) {
        if (!m || m.hp > 0 || m.toldDown) continue;
        const nm = String(m.name || ''); if (!nm) continue;
        const said0 = lines.filter(l => typeof l === 'string' && l.includes(nm));
        if (said0.length && !said0.some(l => new RegExp(nm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?! \\d)[^.]*\\b(drops|falls|collapses|goes down|is down|lies still|dies|is destroyed|breaks apart)\\b').test(l) || /\band (it|they) drops?\b/.test(l))) lines.push(nm + ' drops.');
        m.toldDown = true;
      }
      const dead = !pack.length || pack.every(m => m.hp <= 0);
      if (window.gocRows && foe.rows) { try { st.rows = {}; for (const c of chars) if (foe.rows[c.name]) st.rows[c.name] = foe.rows[c.name]; if (!dead) { gocRows.plan(foe, chars); gocRows.layout(foe, chars, pack, pos); } } catch (e) {} } // Claude Duet, 2026-12-21 (rows): each foe's next move
      if (!dead && chars.length && chars.every(c => c.hp <= 0)) {
        foe.pack = pack; foe.pos = pos;
        st.combat = foe;
        return defeatScene(foe, ds, lines, changes);
      }
      let loot = [];
      let finale = false, winAch = null, huntWon = false; // Claude, 2026-12-12 (playtest): the adventure never ended; the last beat repeated forever.
      let geoDrop = null, geoPhase = '';
      if (st.geo && foe.geo) geoPhase = (foe.geo.travelTo ? foe.geo.travelTo !== 'town' : !!foe.geo.area) ? 'area' : 'town';
      if (dead && foe.geo && st.geo) {
        if (foe.geo.travelTo) st.geo.at = foe.geo.travelTo;
        if (foe.geo.travelTo && foe.geo.travelTo !== 'town') { st.geo.seen = st.geo.seen || []; if (!st.geo.seen.includes(foe.geo.travelTo)) st.geo.seen.push(foe.geo.travelTo); } // Claude (QoL), 2026-12-13
        st.geo.dest = null;
        if (foe.geo.area) st.geo.at = foe.geo.area;
        if (foe.geo.boss) {
          st.geo.cleared[foe.geo.area] = true;
          geoDrop = await bossMapDrop(world, mode, foe.geo.area);
          if (geoDrop) {
            st.geo.maps = st.geo.maps.filter(m => m.area !== geoDrop.area);
            st.geo.maps.push({ area: geoDrop.area, name: geoDrop.name, spots: geoDrop.spots.map(s => ({ id: s.id, name: s.name, dc: s.dc, check: s.check, rows: s.rows, done: false })) });
            lines.push('The boss drops a hidden map: ' + geoDrop.name + ', ' + geoDrop.spots.length + ' spots marked.');
          }
        }
      } else if (!dead && foe.geo && st.geo) {
        st.geo.dest = null;
      }
      if (dead) {
        st.dropped = st.dropped || [];
        /* Grok (Builder), 2026-12-25 (loot pace): ordinary won fights pay pocket money; area bosses, Dive floor bosses,
           rank-up trials and quest finales keep the full hoard. */
        /* Claude Duet, 2026-12-30 (tester 3, entry 68): a hunt's beats are its book parts (Objectives, Complications, Key Encounter,
           Skill Checks), so killing the hunt's own foes never reached the last beat: the job stayed posted and never paid. Winning
           the hunt's Key Encounter now finishes the job. */
        huntWon = !dive && !geoPhase && !!(st.combat && st.combat.hunt) && !st.done && !jobPaid;
        const fullHoard = !!(huntWon || (foe.geo && foe.geo.boss) || (dive && st.combat && st.combat.floorBoss) || foe.rankUp
          || (!dive && beat && beat.boss && st.combat && st.combat.pack && st.combat.pack.some(m => m && m.boss))
          || (!dive && !geoPhase && beats.length > 1 && !st.done && !jobPaid && st.beat >= beats.length - 1 - (/conclusion|aftermath|epilogue|wrapping up|what's next/i.test(beats[beats.length - 1].title) ? 1 : 0)));
        const beastPack = pack.length > 0 && pack.every(m => /\bbeasts?\b/i.test(String(m.kind || '')) || /(?:moths?|rats?|wol(?:f|ves)|hounds?|crows?|swarms?)\b/i.test(String(m.base || m.name || ''))); // Grok (Builder), 2026-12-28 (Batch B)
        const hoard = await rollHoard(world, foe.cr || 1, tools, st.dropped, fullHoard ? (dive ? { diveFloor: +((String(prompt || '').match(/DIVE: floor (\d+)/) || [])[1] || 1) } : null) : { pocket: true, level, beast: beastPack });
        const alive = chars.filter(c => c.hp > 0);
        /* Claude, 2026-12-12 (playtest): heroes left at 0 hp after a won fight walked into the next fight still down and had to
           roll death saves again. Once the fight is over, a standing ally steadies them and they come to with 1 hit point. */
        const cameTo = [];
        if (alive.length) for (const c of chars) {
          if (c.hp > 0 || (ds && ds[c.name] && ds[c.name].dead) || /\bdead\b/i.test(String(c.cond || c.conditions || ''))) continue;
          changes.push({ who: c.name, hp: 1 - c.hp, removeCondition: 'unconscious' });
          cameTo.push(c.name + ' comes to with 1 hit point.');
          c.hp = 1;
        }
        /* Grok (Builder), 2026-12-26 (hand-played run 2): a hero who ended the fight unconscious came to with 1 hit point, but the
           gold and loot went to the companion, because the standing list was taken before that. Count those who came to, and give
           the coins to the human hero when they are up. */
        const standing = chars.filter(c => c.hp > 0);
        const humanUp = standing.find(c => humanNames.has(c.name) || c.human);
        const who = (humanUp || standing[0] || chars[0] || {}).name;
        const who2 = (standing.find(c => c.name !== who) || standing[0] || chars[0] || {}).name;
        takeHoard(loot, who, who2, hoard, false);
        /* XP (Claude, 2026-12-10, standard 5e rules): each foe is worth its listed CR's XP (no encounter multiplier), divided evenly
           among everyone who took part, companions and downed characters included. */
        let xpTotal = pack.reduce((n, m) => n + xpOf(m.cr != null ? m.cr : (foe.cr || 1 / 4)), 0) || xpOf(foe.cr || 1 / 4);
        /* Grok (Builder), 2026-12-28 (Batch B, Floor 6 boss XP spike): a Dive floor boss paid its printed CR XP even when the
           fight cut its hit points for this party (Floor 6's CR 14 boss: 11,500 XP, about 3x Floors 1-5 together). A weakened
           floor boss now pays in proportion to the hit points it kept, and never more than twice the party's medium encounter
           budget. The XP is split across the whole party that took part (the dead left out), so one hero never takes it all. */
        const diveBossWin = !!(dive && st.combat && st.combat.floorBoss);
        if (diveBossWin) {
          const bm0 = pack.find(m => m && m.fullHp) || pack[0];
          if (bm0 && bm0.fullHp && bm0.max && bm0.max < bm0.fullHp) xpTotal = Math.max(1, Math.round(xpTotal * bm0.max / bm0.fullHp));
          const xpCap = 2 * encounterBudget(level, Math.max(1, chars.length), chars.length <= 1, 1);
          if (xpTotal > xpCap) xpTotal = xpCap;
        }
        /* Claude Duet, 2026-12-14 (merged-main playtest): dead heroes took a share too, so the living got less. Dead ones are left out. */
        const xpTo = chars.filter(c => !((ds && ds[c.name] && ds[c.name].dead) || /\bdead\b/i.test(String(c.cond || c.conditions || ''))));
        if (!xpTo.length) xpTo.push(...chars);
        /* end Claude Duet */
        const share = Math.max(1, Math.round(xpTotal / Math.max(1, diveBossWin ? chars.length : xpTo.length)));
        for (const c of xpTo) changes.push({ who: c.name, xp: share });
        /* Grok (Builder), 2026-12-24 (polish): award Ascension Shards (Machine) / Insight (Primal) and Dive Hype / Acclaim on fight victory. */
        if (mode === 'ASC') {
          const resName = world === 'P' ? 'Insight' : 'Shards';
          const resGain = (foe.geo && foe.geo.boss) || foe.rankUp ? 2 : 1;
          for (const c of xpTo) changes.push({ who: c.name, resource: resName, resourceDelta: resGain });
          lines.push('Each survivor gains ' + resGain + ' ' + (resGain === 1 ? resName.replace(/s$/, '') : resName) + '.');
        } else if (dive) {
          const resName = world === 'P' ? 'Acclaim' : 'Hype';
          const resGain = (st.combat && st.combat.floorBoss) ? 25 : 10;
          for (const c of xpTo) changes.push({ who: c.name, resource: resName, resourceDelta: resGain });
        }
        const floorBossDown = dive && st.combat && st.combat.floorBoss; // Claude, 2026-12-12 (overnight playtest)
        if (floorBossDown) st.bossDown = st.adv;
        else if (!dive && beat && beat.boss && st.combat && st.combat.pack && st.combat.pack.some(m => m && m.boss)) st.bossDown = st.adv + '#' + st.beat;
        st.bodiesSearched = false;
        st.combat = null;
        finale = huntWon || (!dive && !geoPhase && beats.length > 1 && !st.done && !jobPaid && st.beat >= beats.length - 1 - (/conclusion|aftermath|epilogue|wrapping up|what'?s next|what comes next/i.test(beats[beats.length - 1].title) ? 1 : 0));
        /* Grok (Builder), 2026-12-24 (polish batch 5): award quest completion story XP on high-tier quest finales (Lv 5+ / Lv 10-15 quests). */
        if (finale && st.town && st.town.board) {
          const bq = st.town.board.find(b => b.title === st.adv);
          const lvM = bq && String(bq.level || '').match(/(\d+)/);
          const qMinLv = lvM ? +lvM[1] : 0;
          if (qMinLv >= 5 || level >= 5) {
            const bonus = Math.max(level, qMinLv) * 150;
            for (const c of xpTo) changes.push({ who: c.name, xp: bonus });
            lines.push('Quest complete: each survivor earns ' + bonus + ' story XP.');
          }
        }
        st.beat = Math.min((beats.length || 1) - 1, st.beat + 1);
        /* Claude Duet, 2027-01-01 (tester 3, entry 94): every trip out restarted the job at its first fight (the Glowtusk fight of
           Sleep of the Neon Towers looped). A won fight now keeps the job's place, and the next trip out picks up from there. */
        if (!dive && st.adv && !st.done && !finale) { st.jobBeats = st.jobBeats || {}; st.jobBeats[st.adv] = Math.max(st.jobBeats[st.adv] | 0, st.beat); }
        // Claude (Primal playtest), 2026-12-12: was "Town Watch 1, Town Watch 2, Town Watch 3 drops."
        const fallen = pack.map(m => m.name);
        if (!(fallen.length === 1 && lines.some(l => typeof l === 'string' && l.includes(fallen[0] + ' drops')))) lines.push(fallen.length > 1 ? fallen.slice(0, -1).join(', ') + ' and ' + fallen[fallen.length - 1] + (fallen.length === 2 ? ' are both down.' : ' are all down.') : (fallen[0] || 'The foe') + ' drops.'); // Claude Duet, 2027-01-01 (hand play): a lone foe got "X drops." twice
        if ((foe.geo && foe.geo.boss) || (dive && st.combat && st.combat.floorBoss) || foe.rankUp || pack.some(m => m && m.boss) || (!dive && beat && beat.boss)) lines.push('The boss is down.'); /* Grok (Builder), 2026-12-28: variety batch 1, marks a boss kill for its line */
        lines.push(...cameTo);
        /* Claude Duet, 2026-12-14 (crafting everything): monster parts (GM's guides, Monster Drops). Each kind of fallen foe leaves
           its Drops; the party's best scavenger makes a harvest check for each Rare drop and Trophy (app/gather.js, Scavenging).
           Area and floor bosses roll with advantage; Dive floor n adds floor(n / 3). Only when gather.js is loaded (the app). */
        if (window.gocGather && window.gocGather.harvest) {
          try {
            const hv = await window.gocGather.harvest({ world, mode, load: loadBook, pack, chars: alive.length ? alive : chars, floor: dive && curDive ? curDive.floor : 0, floorBoss: !!floorBossDown });
            if (hv) { loot.push(...(hv.loot || [])); lines.push(...(hv.lines || [])); }
          } catch (e) {}
        }
        /* end Claude Duet (crafting everything) */
        /* Claude Duet, 2026-12-13 (crafting tables, GM guide "Salvage after a fight"): a won fight in a map area that isn't the
           boss gives salvage on a d6 roll of 5 or 6: one material from that area's hidden map, at random. */
        if (foe.geo && foe.geo.area && !foe.geo.boss && st.geo) {
          const ga = areaOf(await geo(world, mode), foe.geo.area);
          const mats = ga && ga.hiddenMap ? [].concat(...ga.hiddenMap.spots.map(s => s.items.filter(i => i.kind === 'good'))) : [];
          if (mats.length) {
            const sr = await dice(tools, '1d6', 'salvage');
            if (sr.total >= 5) {
              const m = pick(mats), sw = who || (chars[0] || {}).name;
              loot.push({ who: sw, item: m.name });
              lines.push('Salvage: ' + (sw || 'the party') + ' pulls ' + withArticle(m.name.toLowerCase()) + ' out of the wreck of the fight.');
            }
          }
        }
        /* Claude Duet, 2026-12-14 (crafting table, GM guide "Blueprints and Experiments"): after a won fight in a map area, a d20
           of 20 finds a sealed blueprint (Primal: recipe scroll); an area boss leaves one on 11+, a Dive floor boss on 9+.
           The crafting table (app/craft.js) breaks the seal and picks which hidden recipe it teaches. */
        {
          const bpAt = foe.geo && foe.geo.area ? (foe.geo.boss ? 11 : 20) : (floorBossDown ? 9 : 0);
          if (bpAt) {
            const br = await dice(tools, '1d20', 'blueprint');
            if (br.total >= bpAt) {
              const bw = who || (chars[0] || {}).name, bp = world === 'P' ? 'Sealed recipe scroll' : 'Sealed blueprint';
              loot.push({ who: bw, item: bp });
              lines.push((bw || 'The party') + ' finds ' + (world === 'P' ? 'a sealed recipe scroll' : 'a sealed blueprint') + ' among the remains. Break the seal at a crafting table to learn what it makes.');
            }
          }
        }
        if (foe.rankUp) {
          lines.push(world === 'P' ? 'The tribulation clears! Your spirit settles into a higher realm — Realm Breakthrough complete.' : 'The Rank-Up Quest is cleared! Your Hunter license updates to the next tier.');
          winAch = { who: (xpTo[0] || chars[0] || {}).name || 'Hero', title: world === 'P' ? 'Realm Breakthrough' : 'Rank-Up Cleared', tier: 'Gold', quip: 'Passed the Ascension trial.' };
        }
        if (floorBossDown) {
          if (curDive && curDive.floor >= 9) {
            st.done = true; st.campaignWon = true;
            lines.push(world === 'P'
              ? 'The Crane of Nine Heavens bows as the Ninth Heaven clears. The Tower opens its summit gate to the sky, and your names are carved into the jade stele of victors. You conquered all nine floors — Campaign Complete!'
              : 'The floor boss falls and the Grand Descent is cleared! The lights come up on Floor 9, the Scoreboard locks your names at the top of the season, and the exit doors stand open. You survived all nine floors — Campaign Complete!');
            winAch = { who: (xpTo[0] || chars[0] || {}).name || 'Hero', title: world === 'P' ? 'Ascendant of the Nine Heavens' : 'Season Champion', tier: 'Legendary', quip: 'Conquered all nine floors of the Dungeon Dive.' };
          } else {
            lines.push('The floor boss is down. The crowd goes wild, and the stairwell down is yours whenever you want it.');
          }
        }
        if (finale) {
          st.done = true;
          if (st.adv) st.doneJobs = (st.doneJobs || []).filter(t => !qcSame(t, st.adv)).concat(st.adv).slice(-40);
          lines.push('That was the last of it: ' + String(st.adv || 'the job').replace(/\s*\(level[^)]*\)/, '') + ' is done.' + (st.town ? ' You can head back to ' + st.town.name + ' to rest and find new work.' : ''));
          /* Claude Duet, 2026-12-30 (tester 3, entry 68): the notice's pay is paid once, here, to the first hero still standing. */
          {
            let gP = null; try { gP = await geo(world, mode); } catch (e) {}
            const bq = gP && gP.town && (gP.town.board || []).find(b => qcSame(b.title, st.adv));
            const payTo = chars.find(c => c.hp > 0) || chars[0];
            st.paidJobs = st.paidJobs || {};
            /* Claude Duet, 2027-01-02 (tester 3, entry 100): a dungeon job with no board pay pays its hook's reward. */
            const bkPay = (!bq || !(bq.pay > 0)) && (beats || []).find(b => b && b.pay > 0);
            const bqP = bq && bq.pay > 0 ? bq : (bkPay ? { pay: bkPay.pay, giver: bkPay.payer } : null);
            if (bqP && payTo && !st.paidJobs[st.adv]) {
              const bq = bqP;
              st.paidJobs[st.adv] = bq.pay;
              let giverN = String(bq.giver || '').split(/,| who\b| that\b|\(/)[0].trim();
              if (!/^[A-Z]/.test(giverN) || giverN.split(/\s+/).length > 4) giverN = ''; // Claude Duet, 2026-12-30 (tester 3, entry 77): a description stood where the payer's name goes
              /* Grok (Builder), 2027-01-02 (batch 17): quest pay waits until the party returns to town. paidJobs still records the
                 job so the same finale cannot queue it twice. Battlefield loot is still handed over where the fight ended. */
              if (!dive && st.town && st.town.name && st.phase !== 'town') {
                st.pendingPay = (st.pendingPay || []).concat({ job: st.adv, pay: bq.pay, giver: giverN, who: payTo.name, town: st.town.name });
                lines.push((hoard && +hoard.coins > 0 ? 'The ' + hoard.coins + ' gp the foes were carrying is yours. ' : '') + 'The ' + bq.pay + ' gp pay for the job is waiting for you in ' + st.town.name + '.');
              } else {
              loot.push({ who: payTo.name, item: bq.pay + ' gp' });
              lines.push((giverN ? giverN + (/(?:^|\s)(?:people|villagers|hunters|farmers|locals|merchants|elders)$/i.test(giverN) ? ' pay' : ' pays') : 'The job pays') + ' ' + bq.pay + ' gp for it, and ' + payTo.name + ' takes the coin.'
                + (hoard && +hoard.coins > 0 ? ' That is on top of the ' + hoard.coins + ' gp the foes were carrying.' : '')); // Claude Duet, 2027-01-01 (tester 3, entry 95): the foes' coins and the pay landed together and read as double pay
              }
            }
          }
          /* Grok (Builder), 2026-12-25 (polish): after "Proof for E" nothing said where or how to rank up to E-Rank. */
          if (mode === 'ASC' && /proof for e/i.test(String(st.adv || '')))
            lines.push('Someone in the party is ready for E-Rank, or closer to it. To rank up, say "Take the Rank-Up Quest" here or back in ' + (st.town ? st.town.name : 'town') + ', and the gatehall trial begins.');
        }
        /* Claude Duet, 2026-12-30 (tester 3, entry 71): after the first fight of a job, nothing said more of it was ahead until
           Press on started the next fight. A won fight that does not finish the job now says so. */
        else if (!dive && st.adv && !/^Free play/i.test(String(st.adv)) && !st.done && !jobPaid && st.phase !== 'town') // the phase is 'attack' during a fight
          lines.push(pick(['The job is not over: ', 'This is not the end of it: ', 'There is more to do: ']) + String(st.adv).replace(/\s*\(level[^)]*\)/, '') + ' still has work ahead.');
        /* Grok (Builder), 2026-12-24 (polish): Classic/Ascension campaign finale once all main board quests & local bosses are done. */
        if (!dive && !st.campaignWon && (finale || (foe.geo && foe.geo.boss))) {
          try {
            const gEnd = await geo(world, mode);
            const mainB = (gEnd && gEnd.town && gEnd.town.board || []).filter(b => !b.hunt);
            const doneJ = (st.doneJobs || []).concat(st.done && st.adv ? [st.adv] : []);
            if (mainB.length && mainB.every(b => doneJ.some(j => qcSame(j, b.title))) && gEnd.areas.length && gEnd.areas.every(a => st.geo && st.geo.cleared && st.geo.cleared[a.id])) {
              st.campaignWon = true;
              lines.push(world === 'P'
                ? 'Every posted contract is done and every regional boss has fallen. Your legend echoes across the Primal Age — Campaign Complete!'
                : 'Every posted job is done and every regional boss has fallen. The holdfast bells ring across the Machine Age — Campaign Complete!');
              winAch = { who: (xpTo[0] || chars[0] || {}).name || 'Hero', title: world === 'P' ? (mode === 'ASC' ? 'Sovereign of the Peaks' : 'Legend of the Primal Age') : (mode === 'ASC' ? 'Apex Hunter' : 'Savior of the Wastes'), tier: 'Legendary', quip: 'Cleared every board quest and regional boss.' };
            }
          } catch (e) {}
        }
      } else {
        foe.pack = pack;
        foe.pos = pos;
        foe.round = (foe.round || 0) + 1;
        st.combat = foe;
        if (!requests.length) {
          const ac = (living[0] || pack[0]).ac;
          requests = attackAsks(chars, ac, 'Against ' + living.map(m => m.name + ' (AC ' + m.ac + ', ' + Math.max(0, m.hp) + ' hp)').join(', ') + '.');
          for (const q of requests) if (q.roll === 'attack' && (foe.hidden || {})[q.who]) { q.adv = 'advantage'; q.reason = (q.reason || '') + ' (You are hidden, so you have advantage.)'; }
          /* Claude Duet, 2026-12-18 (tester bug: "I hide" typed while the others' attacks were rolled): the hero who said it
             rolls Stealth next instead of attacking. */
          const wantHide = foe.wantHide; delete foe.wantHide;
          if ((wantHide || (hideInFight18(said) && !/\b(fall back|flee|retreat|run away)\b/.test(said) && actions[0]))) {
            const hider = chars.find(c => c.name === (wantHide || actions[0].who) && c.hp > 0);
            if (hider && !attackRolls.concat(stealthRolls).some(r => r.who === hider.name)) {
              const dc = foesSpotDC(pack);
              foe.hideTry = Object.assign(foe.hideTry || {}, { [hider.name]: dc });
              requests = requests.filter(q => q.who !== hider.name);
              requests.unshift({ who: hider.name, roll: 'Stealth check', dc, adv: null, reason: 'Hide instead of attacking this turn. Beat DC ' + dc + ' and your next attack has advantage, and the foes look for someone else.' });
              lines.push(hider.name + ' looks for cover. Roll Stealth to hide.');
            }
          }
          if (window.gocRows && foe.rows) { try { gocRows.asks(foe, requests, chars, cantripOf, lines); } catch (e) {} } // Claude Duet, 2026-12-21 (rows)
          st.asked = requests.map(q => ({ who: q.who, roll: q.roll }));
         } else if (hideInFight18(said) && !/\b(fall back|flee|retreat|run away)\b/.test(said) && actions[0] && chars.some(c => c.name === actions[0].who && c.hp > 0)) {
          foe.wantHide = actions[0].who; // Claude Duet, 2026-12-18: a save comes first, then the Stealth roll
          lines.push(actions[0].who + ' looks for cover and can roll Stealth once the save is done.');
        }
        { const sn = foe.standN = (foe.standN || 0) + 1; // Grok (Builder), 2026-12-26 (hand-played run 1): the same "still standing" line came after every round
          const verb = ['still has ', 'is still up with ', 'remains on its feet with ', 'keeps fighting with '][(sn - 1) % 4];
          lines.push(living.map(m => m.name + ' ' + verb + Math.max(0, m.hp) + (Math.max(0, m.hp) === 1 ? ' hit point' : ' hit points')).join('. ') + '.'); }
      }
      st.phase = dead && geoPhase ? geoPhase : '';
      if (dive && dead && !(foe && foe.watch)) watches = Math.max(0, watches - 1); /* Claude (Primal playtest), 2026-12-12: a brawl with the Lobby watch does not run the floor timer, which starts when you head out */ // Claude, 2026-12-12: a watch is 4 hours, so a fight costs one watch in all, not one per round
      st.watches = watches;
      remember();
      return finishTable({
        narration: lines.join(' '),
        scene: sceneName,
        summary: words((dead ? 'Defeated ' : 'Fighting ') + ((pack[0] && (pack[0].base || pack[0].name)) || 'a foe') + ' at ' + sceneName, 24),
        hiddenMap: geoDrop ? { area: geoDrop.area, name: geoDrop.name, spots: geoDrop.spots.map(s => ({ id: s.id, name: s.name, dc: s.dc, check: s.check, done: false })) } : undefined,
        achievement: dead ? winAch : null,
        options: dead ? (st.campaignWon ? ['Celebrate your victory', 'Review the journey'] : finale && st.town ? ['Return to ' + st.town.name, 'Search the bodies', 'Bind wounds'] : geoDrop ? ['Search the hidden map', 'Return to town', 'Bind wounds'] : geoPhase ? ['Search the bodies', 'Look at the local map', 'Bind wounds'] : ['Search the bodies', 'Press on', 'Bind wounds']) : ['Press the attack', 'Fall back', chars.length < 2 ? null : canHelp(chars) ? 'Help the wounded' : 'Protect an ally'].filter(Boolean), // Claude Duet, 2026-12-18 (playtest): no 'Help the wounded' when nobody is hurt
        changes, loot, requests,
        xp: dead ? partyXP(pack, chars) : null,
        endCombat: dead,
        positions: dead ? null : pos,
        ...(window.gocRows && !dead ? gocRows.out(foe) : {}), // Claude Duet, 2026-12-21 (rows)
        chars, hero, dive, watches
      });
    }

    if (st.combat) {
      const pack = (st.combat.pack || []).filter(m => m.hp > 0);
      if (!pack.length) st.combat = null;
      else {
        const pos = layoutOf(chars, pack, prompt, st.combat.pos);
        st.combat.pos = pos;
        const rowL = [], rowC = []; // Claude Duet, 2026-12-21 (rows): a row move or "Protect an ally" said without rolls
        if (window.gocRows && st.combat.rows) { try { await gocRows.round(st.combat, chars, prompt, { said, actions, dice, tools, sg, heroAC: c => heroAC(c, st.combat.fx || {}), lines: rowL, changes: rowC }); gocRows.layout(st.combat, chars, pack, pos); } catch (e) {} }
        const { lines: healL, changes: healC } = await healTurn();
        /* Grok (Builder), 2026-12-28 (tester 1/3/4): "Help the wounded" mid-fight (e.g. with a Stim-Pack) used to skip
           every foe's attack and give a free turn. Now the foes still strike when the party spends its round healing. */
        if (healL.length && !/^Nobody\b/.test(healL[0])) {
          const caughtH = !!st.combat.surprise;
          if (caughtH) delete st.combat.surprise;
          if (!caughtH) {
            for (const m of pack) {
              if (((st.combat.fx || {}).asleep || {})[m.name]) { healL.push(m.name + ' is asleep.'); continue; }
              const ups = chars.filter(c => c.hp > 0 && !c.dead);
              if (!ups.length) break;
              const t = ups[Math.floor(Math.random() * ups.length)];
              const ar = await dice(tools, '1d20' + sg(m.atk || 0), m.name + ' attack');
              const tac = heroAC(t, st.combat.fx || {});
              if (ar.total >= tac) {
                const dr = await dice(tools, m.dmg || '1d6+1', m.name + ' damage');
                const dmg = Math.max(1, dr.total);
                t.hp -= dmg;
                healC.push({ who: t.name, hp: -dmg, addCondition: t.hp <= 0 ? 'unconscious' : '' });
                healL.push(m.name + ' hits ' + t.name + ' for ' + dmg + (t.hp <= 0 ? ', and ' + t.name + ' drops.' : '.'));
              } else healL.push(m.name + ' attacks ' + t.name + ' and misses.');
            }
          }
          if (chars.length && chars.every(downNow)) {
            const l0 = [], c0 = [];
            await rollDeathSaves(st.combat.ds || (st.combat.ds = {}), chars, l0, c0);
            if (chars.every(c => c.hp <= 0)) return defeatScene(st.combat, st.combat.ds, rowL.concat(healL, l0), rowC.concat(healC, c0));
            healL.push(...l0); healC.push(...c0);
          }
        }
        let again = attackAsks(chars, pack[0].ac, 'Against ' + pack.map(m => m.name + ' (AC ' + m.ac + ')').join(', ') + '.');
        /* Claude Duet, 2026-12-18 (tester bug: "I hide" in a fight was ignored): the hero who says it takes the Hide action
           this turn: a Stealth check in place of their attacks. Everyone else still attacks. */
        let hideLine = '';
        if (hideInFight18(said) && !/\b(fall back|flee|retreat|run away)\b/.test(said)) {
          const hider = chars.find(c => actions[0] && c.name === actions[0].who && c.hp > 0) || chars.find(c => c.human && c.hp > 0) || chars.find(c => c.hp > 0);
          if (hider) {
            const dc = foesSpotDC(pack);
            st.combat.hideTry = Object.assign(st.combat.hideTry || {}, { [hider.name]: dc });
            again = again.filter(q => q.who !== hider.name);
            again.unshift({ who: hider.name, roll: 'Stealth check', dc, adv: null, reason: 'Hide instead of attacking this turn. Beat DC ' + dc + ' and your next attack has advantage, and the foes look for someone else.' });
            hideLine = hider.name + ' looks for cover. ';
          }
        }
        if (window.gocRows && st.combat.rows) { try { gocRows.asks(st.combat, again, chars, cantripOf, rowL); } catch (e) {} } // Claude Duet, 2026-12-21 (rows)
        for (const q of again) if (q.roll === 'attack' && (st.combat.hidden || {})[q.who]) { q.adv = 'advantage'; q.reason = (q.reason || '') + ' (You are hidden, so you have advantage.)'; }
        st.asked = again.map(q => ({ who: q.who, roll: q.roll }));
        /* Claude, 2026-12-11: a downed party's death saves rolled above (a natural 20 brings a hero back) were dropped on a turn
           with no rolls, so the page never heard the hero was up but got an attack prompt for them. Carry the lines and changes. */
        const svL = st.combat.savedLines || [], svC = st.combat.savedChanges || [];
        delete st.combat.savedLines; delete st.combat.savedChanges;
        // Grok (Builder), 2027-01-01 (batch 16): a healing spell that already took effect must not be cast again on the next roll.
        let healed16 = false;
        for (const [who, pc] of Object.entries(Object.assign({}, st.combat.typedCast || {}, typedCastNow))) {
          if (pc && /^(Cure Wounds|Healing Word)$/.test(pc.spell) && healL.some(l => l.startsWith(who + ' uses '))) {
            delete typedCastNow[who];
            if (st.combat.typedCast) delete st.combat.typedCast[who];
            healed16 = true;
          }
        }
        remember();
        return finishTable({
          narration: (fightAck && !healed16 ? fightAck + ' ' : '') + (svL.length ? svL.join(' ') + ' ' : '') + (rowL.length ? rowL.join(' ') + ' ' : '') + (healL.length ? healL.join(' ') + ' ' : '') + (itemHeal && itemHeal.lines.length ? itemHeal.lines.join(' ') + ' ' : '') + (pack.length > 1 ? pack.map(m => m.name).slice(0, -1).join(', ') + ' and ' + pack[pack.length - 1].name + ' are' : pack[0].name + ' is') + ' still in the fight. ' + hideLine + (hideLine ? 'Roll Stealth to hide, and the others roll to hit.' : 'Roll to hit.'), // Claude, 2026-12-12: 'A and B are'
          scene: sceneName,
          summary: 'Fighting ' + pack[0].name + ' at ' + sceneName + '.',
          options: ['Press the attack', 'Fall back', chars.length < 2 ? null : canHelp(chars) ? 'Help the wounded' : 'Protect an ally'].filter(Boolean), // Claude Duet, 2026-12-18 (playtest): 'Help the wounded' was offered with everyone at full hit points
          changes: svC.concat(rowC, healC, itemHeal ? itemHeal.changes : []),
          requests: again,
          positions: pos,
          ...(window.gocRows ? gocRows.out(st.combat) : {}), // Claude Duet, 2026-12-21 (rows)
          chars, hero, dive, watches
        });
      }
    }

    /* Grok, 2026-12-12 (Dive rooms): a trap room's saves and a contest room's check. A failed save costs the trap's damage;
       a lost contest brings the room's foe; either way the floor moves on. */
    if (st.phase === 'check' && rolls.length && st.check && st.check.room) {
      const R = st.check;
      st.phase = ''; st.check = null;
      const rows = attachRolls(rolls.map(parseRollLine).filter(Boolean), chars, st.asked || []);
      const passed = (row, line) => /success/i.test(line || '') || (!/fail/i.test(line || '') && row && row.total >= R.dc);
      const lines = [], changes = [];
      if (R.room === 'contest') {
        const ok = rows.some((row, i) => passed(row, rolls[i]));
        if (!ok) { remember(); return startFight('It goes wrong. ' + words(beat.text, 30)); }
        lines.push('You win it, and the crowd roars.');
      } else {
        for (const c of chars.filter(x => x.hp > 0)) {
          const i = rows.findIndex(row => row && row.who === c.name);
          const row = i >= 0 ? rows[i] : null;
          const ok = row ? passed(row, rolls[i]) : false;
          if (ok) { lines.push(c.name + ' gets clear (' + (row ? row.total : '?') + ' vs DC ' + R.dc + ').'); continue; }
          if (R.dmg) {
            const d = await dice(tools, R.dmg, c.name + ' trap damage');
            const dealt = Math.min(c.hp, Math.max(1, d.total));
            c.hp -= dealt;
            changes.push({ who: c.name, hp: -dealt, addCondition: c.hp <= 0 ? 'unconscious' : (R.cond || '') });
            lines.push(c.name + ' is caught (' + (row ? row.total : 'no roll') + ' vs DC ' + R.dc + ') and takes ' + dealt + '.');
          } else if (R.cond) { changes.push({ who: c.name, addCondition: R.cond }); lines.push(c.name + ' fails (' + (row ? row.total : 'no roll') + ' vs DC ' + R.dc + ') and is ' + R.cond + '.'); }
          else lines.push(c.name + ' fails (' + (row ? row.total : 'no roll') + ' vs DC ' + R.dc + ').');
        }
      }
      st.beat = Math.min((beats.length || 1) - 1, st.beat + 1);
      if (dive) watches = Math.max(0, watches - 1);
      st.watches = watches;
      remember();
      const nb = beats[Math.min(st.beat, Math.max(0, beats.length - 1))];
      return finishTable({
        narration: lines.join(' ') + ' ' + (nb && nb !== beat ? 'Ahead: ' + blurb(nb.text, 1) : ''),
        scene: sceneName, summary: words((R.room === 'trap' ? 'Got through a trap at ' : 'Won a contest at ') + sceneName, 20),
        options: nb && nb.boss ? ['Face the floor boss', 'Bind wounds', 'Take the stairwell'] : ['Press on', 'Search the area', 'Bind wounds'],
        changes, chars, hero, dive, watches
      });
    }
    if (st.phase === 'check' && rolls.length) {
      const ok = /success/.test(rolls.join(' '));
      /* Claude Duet, 2026-12-18 (tester bug: sneak and hide with no AI): a good Stealth roll on the road still opened the
         fight like any other, with no edge, and a sneak past was never a way past. Now a pass on a sneak past moves on with
         no fight, a pass on a sneak attack or hide gives the party the first round, and a fail means the foes find you. */
      const sneakWas = st.check && st.check.sneak;
      const checkSkill = String((st.check && st.check.skill) || '');
      if (sneakWas) {
        st.check = null;
        const fightOK = !(dive && beat && beat.room && beat.room !== 'fight');
        if (ok && sneakWas === 'past') {
          st.phase = '';
          st.beat = Math.min((beats.length || 1) - 1, st.beat + 1);
          if (dive) watches = Math.max(0, watches - 1);
          st.watches = watches;
          remember();
          const nb2 = beats[Math.min(st.beat, Math.max(0, beats.length - 1))];
          return finishTable({ narration: 'You slip past without being seen. ' + (blurb(nb2 ? nb2.text : beat.text, 1) || 'The way ahead is clear.'), scene: ((nb2 && nb2.title) || sceneName).replace(/^Part \d+:\s*/, '').slice(0, 48), summary: 'Sneaked past trouble at ' + sceneName + '.', options: choicesFrom(nb2 && nb2.text), chars, hero, dive, watches });
        }
        if (fightOK && (sneakWas === 'ambush' || style !== 'story' || !ok)) {
          st.phase = '';
          remember();
          return startFight(ok ? 'You get close without being seen.' : 'Someone spots you, and the fight comes to you.', { surprise: ok });
        }
        if (ok) {
          st.phase = '';
          remember();
          return finishTable({ narration: 'You stay out of sight. Nothing here has seen you, so you can pick your moment.', scene: sceneName, summary: 'Hid at ' + sceneName + '.', options: ['Sneak up and strike first', 'Sneak past', 'Press on'], chars, hero, dive, watches });
        }
      }
      st.phase = '';
      st.beat = Math.min((beats.length || 1) - 1, st.beat + (ok ? 1 : 0));
      if (dive) watches = Math.max(0, watches - 1);
      st.watches = watches;
      remember();
      const nb = beats[Math.min(st.beat, Math.max(0, beats.length - 1))];
      const follow = blurb(nb ? nb.text : beat.text, 1);
      /* Claude, 2026-12-12 (playtest): on a Dive loot floor the search check led into a fight with "That does not land." and
         the floor's description said a second time in a row. Say what the check meant for the fight instead. */
      if (style === 'loot' && !(dive && beat && beat.room && beat.room !== 'fight')) return startFight(ok ? 'You see them before they see you.' : 'You miss the signs, and they are already on you.'); // Grok, 2026-12-12 (Dive rooms): a merchant or a hidden room is not an ambush
      return finishTable({
        narration: ok ? 'That works. ' + follow : checkFailLine(checkSkill),
        scene: ((nb && nb.title) || sceneName).replace(/^Part \d+:\s*/, '').slice(0, 48),
        summary: words((ok ? 'A step forward: ' : 'A setback: ') + ((nb && nb.title) || sceneName), 24),
        options: choicesFrom(nb && nb.text),
        chars, hero, dive, watches
      });
    }

    if (/\b(long rest|rest for the night|sleep for the night|night's rest|make camp for the night|(?:make|set up|pitch) (?:a |our |the )?camp|camps? (?:for|through) the night|bed down|sleep (?:until|till) (?:morning|dawn)|rest (?:until|till) (?:morning|dawn))\b/.test(said)) {
      const changes = chars.filter(c => c.max && c.hp < c.max).map(c => ({ who: c.name, hp: c.max - Math.max(0, c.hp), removeCondition: 'unconscious' }));
      st.healUse = {}; st.essence = {};
      watches = Math.max(0, watches - 2);
      remember();
      return finishTable({ narration: longRestLine(st, ''), scene: sceneName, summary: 'Long rest.', options: ['Press on', 'Search the area', 'Ready weapons'], changes, chars, hero, dive, watches });
    }
    if (/\b(rest|sleep|camp|bind|heal|tend|catch (?:your|our|my) breath|short rest)\b/.test(said)) { // Claude (Primal playtest), 2026-12-12: \b ("nearest", "interest"); Grok (Builder), 2026-12-28: "Catch your breath" after Fall back
      if (/\b(rest|sleep|camp|catch (?:your|our|my) breath|short rest)\b/.test(said)) { st.healUse = {}; st.essence = {}; } // Claude, 2026-12-12 (playtest): healing uses come back on a rest (Claude Duet, 2026-12-22: and Gorger Essence fades back to the proficiency bonus)
      const changes = chars.filter(c => c.hp < c.max).map(c => ({ who: c.name, hp: Math.max(1, Math.ceil((c.max - c.hp) / 2)), removeCondition: 'unconscious' }));
      st.phase = '';
      remember();
      const hasFled = !!(st.fled && st.fled.pack && st.fled.pack.length);
      return finishTable({
        narration: changes.length ? pick(['You take the quiet hour you can get. Wounds knit partway.', 'The party sits down for a short rest, and the worst of the hurt eases.', 'An hour of quiet, and bandages go round. Everyone standing is steadier for it.']) : pick(['Nobody is hurt, so you catch your breath and check your gear.', 'Everyone is already whole, so the short rest is a quiet hour to check straps and weapons.', 'No wounds to bind. The party rests briefly and looks over its gear.']), // Claude Duet, 2026-12-18 (playtest): it said wounds knit with everyone at full health
        scene: sceneName, summary: 'Rested at ' + sceneName + '.',
        options: hasFled ? ['Circle back', 'Look for another way', 'Press on'] : ['Press on', 'Search the area', 'Ready weapons'],
        changes, chars, hero, dive, watches
      });
    }

    // Claude, 2026-12-12 (playtest): town errands out on a job ("I check the job board", "I ask around town for rumors",
    // "I visit the merchant and look at their wares") asked for a skill check and then started a fight.
    if (st.town && !st.phase && !st.combat && /\b(job board|quest board|around town|the shops?|wares|the inn|tavern)\b/.test(said))
      return finishTable({ narration: dive ? (/\b(quest board|job board|board)\b/.test(said) ? 'There is no quest board on a Dungeon Dive floor. The board, the shops and the healer are in the Lobby, and the way there is down the stairwell once it opens.' : 'The shops and the board wait in the Lobby at the bottom of the stairwell. Up here, the floor timer is running.') /* Grok (Builder), 2026-12-24 (polish): say plainly that a floor has no quest board */ : 'That is back in ' + st.town.name + '. Out here, the job is still waiting.', scene: sceneName, summary: 'Town errand while out on the job.', options: dive ? ['Press on', 'Search the area', 'Bind wounds'] : ['Return to ' + st.town.name, 'Press on', 'Search the area'], chars, hero, dive, watches });
    // Claude, 2026-12-12 (playtest): "Search the bodies", offered after every win, asked for a Perception check and on a
    // failure said "That does not land". The loot was already handed out when the fight ended.
    if (/\b(search|loot|check|go through) (?:the )?(bodies|body|corpses?|fallen|dead)\b/.test(said) && !st.combat) {
      if (!st.bodiesSearched) {
        st.bodiesSearched = true; remember();
        const finder = (chars.find(c => c.human && c.hp > 0) || chars.find(c => c.hp > 0) || chars[0] || {}).name;
        const coins = 2 + Math.floor(Math.random() * 5);
        const cur = world === 'P' ? 'spirit stones' : 'gp';
        const scrap = world === 'P' ? 'Ghost-ear moss' : 'Scrap bundle';
        const foundCoin = Math.random() < 0.6;
        const item = foundCoin ? (coins + ' ' + cur) : scrap;
        return finishTable({ narration: 'You search the fallen and turn up ' + (foundCoin ? item : 'a ' + scrap.toLowerCase()) + ' tucked out of sight.', scene: sceneName, summary: 'Found ' + item + ' on the fallen.', options: ['Press on', 'Search the area', 'Bind wounds'], loot: finder ? [{ who: finder, item }] : [], chars, hero, dive, watches });
      }
      return finishTable({ narration: 'You already went through the fallen. Nothing else of use is left.', scene: sceneName, summary: 'Bodies already searched.', options: ['Press on', 'Search the area', 'Bind wounds'], chars, hero, dive, watches });
    }
    /* Grok, 2026-12-12 (Dive rooms): the first action in a trap, contest or scene room plays that room: a trap asks every
       standing hero for the save, a contest asks for its check, a scene (a merchant, an offer, a hidden room) is described
       with no fight. The next action moves on, unless the party attacks. */
    const attackSaid = /\b(attack|fight|charge|strike|kill|(?:draw|ready) (?:my|a|our) (?:weapon|blade|sword)s?)\b/.test(said);
    const roomKey = (st.adv || '') + '#' + st.beat;
    if (dive && beat && beat.room && beat.room !== 'fight' && !beat.boss && !st.combat && !opening && st.phase !== 'check' && st.roomSeen !== roomKey && !attackSaid) {
      st.roomSeen = roomKey;
      const living = chars.filter(c => c.hp > 0);
      const plain = String(beat.text || '').replace(/\s*\((?:DC|morale)[^)]*\)/gi, '').replace(/:?\s*(?:win )?(?:a )?DC \d+[^.;]*?(?= or |\.|$)/i, '').replace(/\s+/g, ' ').trim();
      if (beat.room === 'trap' && living.length) {
        st.phase = 'check'; st.check = { room: 'trap', skill: beat.save, dc: beat.dc, dmg: beat.dmg, cond: beat.cond };
        const requests = living.map(c => ({ who: c.name, roll: beat.save, dc: beat.dc, adv: null, reason: 'DC ' + beat.dc + (beat.dmg ? '. A failure costs ' + beat.dmg + ' damage.' : beat.cond ? '. A failure leaves you ' + beat.cond + '.' : '.') }));
        st.asked = requests.map(q => ({ who: q.who, roll: q.roll }));
        remember();
        return finishTable({ narration: plain + ' Everyone makes ' + withArticle(beat.save.toLowerCase()) + ' (DC ' + beat.dc + ').', scene: sceneName, summary: words('A trap at ' + sceneName, 16), options: ['Roll it'], requests, chars, hero, dive, watches });
      }
      if (beat.room === 'contest' && living.length) {
        const who = (actions[0] && chars.find(c => c.name === actions[0].who && c.hp > 0)) || living.find(c => c.human) || living[0];
        st.phase = 'check'; st.check = { room: 'contest', skill: beat.skill, dc: beat.dc };
        st.asked = [{ who: who.name, roll: beat.skill }];
        remember();
        return finishTable({ narration: plain + ' ' + who.name + ' steps up: ' + withArticle(beat.skill.toLowerCase()) + ', DC ' + beat.dc + '. Lose, and the floor sends trouble.', scene: sceneName, summary: words('A contest at ' + sceneName, 16), options: ['Roll it'], requests: [{ who: who.name, roll: beat.skill, dc: beat.dc, adv: null, reason: 'DC ' + beat.dc + '.' }], chars, hero, dive, watches });
      }
      if (beat.rewind) { watches = Math.max(0, watches - 1); st.watches = watches; }
      remember();
      const offer = /\b(offers?|selling|sells|recruit|alliance)\b/i.test(beat.text || '');
      /* Claude Duet, 2026-12-23 (playtest round 9): "Rival contestants fighting a monster. You can help them, watch, or pick over
         what they leave." came with Look around / Press on / Attack, so none of the three things it named could be done. The room
         now offers them, and the next step plays out the one picked. */
      const rivals = /\bfighting a monster\b/i.test(beat.text || '');
      if (rivals) { st.rivals = { scene: sceneName }; remember(); }
      /* Grok (Builder), 2026-12-27 (Run 5): "A patron's altar offering 100 Merit Coins to anyone who dances in the paddy" (and the
         Machine Age sponsor booth that pays anyone who sings on camera) came with Look around / Press on / Attack, so the one
         thing the offer asked for could not be picked. The room now offers it, and the next step plays it out. */
      const patronM = String(beat.text || '').match(/\boffering (\d+) (Merit Coins|Dive Coins) to anyone who (dances|sings)\b/i);
      const patron = !!patronM && !rivals;
      if (patron) { st.patron = { n: +patronM[1], coin: patronM[2], act: patronM[3].toLowerCase(), scene: sceneName }; remember(); }
      return finishTable({
        narration: plain + (beat.rewind ? ' The floor jerks, and the last stretch happens again. The timer loses a watch.' : ''),
        scene: sceneName, summary: words(sceneName + ': ' + plain, 20),
        options: rivals ? ['Help them fight', 'Watch from cover', 'Pick over what they leave'] : patron ? [patronM[3].toLowerCase() === 'sings' ? 'Sing for the sponsor' : 'Dance for the patron', 'Press on', 'Look around'] : offer ? ['Hear them out', 'Press on', 'Attack'] : ['Look around', 'Press on', 'Attack'],
        chars, hero, dive, watches
      });
    }
    const asked = /search|look|investigate|ask|talk|sneak|persuade|climb|listen|check|open|follow|hide/.test(said) || SNEAK_RE.test(said);
    const sneakTry = !st.combat && SNEAK_RE.test(said) ? sneakGoal(said) : null; // Claude Duet, 2026-12-18 (tester bug: sneak and hide)
    // Grok, 2026-12-12 (Dive rooms): the floor boss does not wait for a skill check; looking around the boss's room starts the fight.
    if (asked && !sneakTry && dive && beat && beat.boss && st.bossDown !== st.adv && !st.combat && !/\b(stair|stairs|stairwell)\b/.test(said)) return startFight('The floor boss is already watching you. ' + blurb(beat.text, 1));
    if (asked) {
      // Claude (Primal playtest), 2026-12-12: "I talk to the nearest person" called for a Constitution save (a rival's poison
      // needles in the tournament table). A save is something done to you, so a chosen action takes its own skill instead.
      const noSave = r => (r && !/\bsav(e|ing throw)\b/i.test(r.roll) ? r : null);
      const ruleHere = noSave(ruleSentence(beat.text));
      let rule = ruleHere || noSave(ruleSentence(beatBlob));
      /* Claude, 2026-12-12 (playtest): "Search the area" in the Rave Tunnel called for a Performance check, the dance-floor rule
         from the floor's text. A search or a look takes an eyes-and-wits skill; keep the book's DC. */
      if (rule && /\b(search|look|listen|investigate|scout|examine)\b/.test(said) && !/Perception|Investigation|Survival|Insight|Arcana|Nature|Religion|History/i.test(rule.roll))
        rule = { roll: 'Perception check', dc: rule.dc, sentence: 'DC ' + rule.dc + '.' }; // Claude Duet, 2026-12-21 (playtest): "Search the area" called for a Medicine check; Medicine is for tending someone
      // Claude (Primal playtest), 2026-12-12: "Ask who is in charge" called for the Dexterity check for catching a spirit
      // rabbit from another location. Talking takes a talking skill; keep the DC.
      if (rule && /\b(ask|talk|persuade|question|speak)\b/.test(said) && !/Persuasion|Deception|Intimidation|Insight|Performance|Charisma/i.test(rule.roll))
        rule = { roll: 'Persuasion check', dc: rule.dc, sentence: 'DC ' + rule.dc + '.' };
      // ... and the scene stays where the party is, not at the location the borrowed rule came from.
      const ruleBeat = ruleHere || blurb(beat.text, 2) ? beat : (beats.find(b => ruleSentence(b.text)) || beat);
      if (sneakTry && rule && !/Stealth/i.test(rule.roll)) rule = { roll: 'Stealth check', dc: rule.dc, sentence: 'DC ' + rule.dc + '.' };
      const skill = rule ? rule.roll : (sneakTry || /sneak|hide/.test(said) ? 'Stealth check' : /ask|talk|persuade/.test(said) ? 'Persuasion check' : /climb|force|break/.test(said) ? 'Athletics check' : 'Perception check');
      const dc = rule ? rule.dc : 12;
      st.phase = 'check';
      st.check = { skill, dc, sneak: sneakTry && (dive && beat && beat.boss && st.bossDown !== st.adv) ? 'ambush' : sneakTry }; // a Dive floor boss can't be skipped
      /* Claude Duet, 2026-12-21 (playtest): "Search the area" after a fight told the floor's opening lines again ("Endless terraced rice paddies ..."). If that scene was already told, say what the party does instead. */
      let lead = blurb(ruleBeat.text, 2) || '';
      { const cb = lead.split(/[.!?]/)[0].replace(/\s*\([^)]*\)?/g, '').trim().slice(0, 60); if (cb && cb === st.lastBridge) lead = /\b(ask|talk|persuade|question|speak)\b/.test(said) ? 'You look for someone who will talk.' : /\b(sneak|hide)\b/.test(said) ? 'You keep low and pick your moment.' : /\b(climb|force|break)\b/.test(said) ? 'You set your hands and brace.' : 'You take a careful look around.'; else if (cb) st.lastBridge = cb; } // Claude Duet, 2026-12-20 (playtest): the scene a check just described isn't told again when the fight starts
      remember();
      const who = (leadAct && chars.find(c => c.name === leadAct.who) && leadAct.who) || (actions[0] && chars.find(c => c.name === actions[0].who) && actions[0].who) || (chars[0] && chars[0].name) || 'Hero';
      return finishTable({
        narration: (lead || 'You look closer.') + ' This calls for ' + withArticle(skill.toLowerCase()) + '.',
        scene: sceneName,
        summary: words(sceneName + ': ' + withArticle(skill) + ' at DC ' + dc, 24),
        options: ['Try a different approach', 'Help with the check', 'Back away'],
        requests: [{ who, roll: skill, dc, adv: null, reason: 'DC ' + dc + '.' }], // Claude Duet, 2026-12-29 (tester 3): the book's rule sentence is the DM's hidden note ("spots a tripwire... alerts the Tin Soldiers in area 3")
        chars, hero, dive, watches
      });
    }

    // Grok (Builder), 2026-12-31 (batch 10): "wait here until night falls" is not an attack, but unmatched actions started a fight.
    if (!st.combat && /\bwait(?:s|ing)?\b/.test(said) && /\b(night|nightfall|dark|dusk|evening)\b/.test(said) && !attackSaid) {
      const nightNow = b9AlreadyNight(prompt);
      remember();
      return finishTable({
        narration: nightNow ? 'The party waits here. It is already night, and nothing comes looking.' : 'The party waits here until night falls. The dark settles in, and nothing comes looking.',
        scene: sceneName,
        summary: nightNow ? 'Waited; it is already night.' : 'Waited until nightfall.',
        options: ['Press on', 'Search the area', 'Look around'],
        chars, hero, dive, watches
      });
    }

    // Claude (Primal playtest), 2026-12-12: in a story-style game "I attack the closest enemy" moved the story on with no fight.
    if ((style !== 'story' && !(dive && beat && beat.room && beat.room !== 'fight')) || attackSaid) { // Grok, 2026-12-12 (Dive rooms): a scene room moves on instead
      let bridge = blurb(String(beat.text || '').replace(/^\s*\d+[.)]\s+/, ''), 1); // Claude Duet, 2026-12-30 (tester 3): a numbered beat gave the stray line "1."
      /* Grok (Builder), 2026-12-25: after the floor boss died, the next fight still opened with "The floor boss waits ahead: ...". */
      if (dive && beat && beat.boss && st.bossDown === st.adv) bridge = '';
      return startFight(bridge && !/Lair Actions|Regional Effects/.test(bridge) ? bridge : '');
    }

    st.beat = Math.min((beats.length || 1) - 1, st.beat + 1);
    if (dive) watches = Math.max(0, watches - 1);
    st.watches = watches;
    st.phase = '';
    remember();
    const nb = beats[Math.min(st.beat, Math.max(0, beats.length - 1))] || beat;
    const playedOut = !dive && st.told === st.beat && st.beat >= (beats.length || 1) - 1; // Claude (Primal playtest), 2026-12-12
    st.told = st.beat; remember();
    const act = actions[0] ? actions[0].who + ' — ' + words(actions[0].text, 12).replace(/[.!?…]+$/, '') : 'You press on'; // Claude (Primal playtest), 2026-12-12: no more "weapon ready.."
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
      narration: act + '. ' + (playedOut ? 'That is all of ' + (!st.adv || /^Free play/i.test(st.adv) ? 'this stretch of road' : advChip(st.adv)) /* Claude (Primal playtest), 2026-12-12: was "That is all of Free play: surprise us" */ + ' for now. You can look for a fight, head back to ' + (st.town ? st.town.name : 'town') + ' to rest, or try something of your own.' : (blurb(nb.text, 2) || 'The road goes on.')) + extra,
      scene: (nb.title || sceneName).replace(/^Part \d+:\s*/, '').slice(0, 48),
      summary: words(act + ' at ' + (nb.title || sceneName), 24),
      options: playedOut ? ['Look for a fight', st.town ? 'Head back to ' + st.town.name : 'Rest here', 'Look around'] : choicesFrom(nb.text),
      chars, hero, dive, watches: st.watches,
      diveObj
    });
  }
  /* Fight XP as a changes row (Grok, 2026-12-09, answering Claude): when a fight is won the result also carries
     changes: [{ who, xp: each }] so a page that applies changes can add each amount to c.xp. The xp field stays. */
  function xpChangeRows(xp, changes) {
    if (!xp || !xp.total) return changes;
    const rows = changes.slice();
    for (const who of xp.who || []) {
      if (!who || rows.some(c => c.who === who && typeof c.xp === 'number')) continue;
      rows.push({ who, xp: xp.each });
    }
    return rows;
  }
  /* Claude, 2026-12-12: Dungeon Dive floors (Showrunner's Guide, "The Nine Floors"): name per world and timer in watches. */
  const DIVE_FLOORS = [null, ['The Mall at Midnight', 'The Paddies of the Blood Moon', 6], ['Rave Tunnel', 'The Drum Festival', 6], ['The Department Store', 'The Paper Wedding', 9], ['The Drowned Line', 'The Flooded Gorge', 9], ['Kitchen Stadium', 'The Imperial Banquet', 9], ['The Board Game', 'The Go Board of Heaven', 12], ['The Last Concert', 'The Phoenix Opera', 12], ['Backstage', 'The Ledger Archive', 12], ['The Finale', 'The Ninth Heaven', 6]];
  const diveFloor = (world, n) => { const f = DIVE_FLOORS[Math.max(1, Math.min(9, n || 1))]; return { n: Math.max(1, Math.min(9, n || 1)), name: world === 'P' ? f[1] : f[0], timer: f[2] }; };
  let curDive = null;
  let curMode = null; // Grok (Builder), 2026-12-24 (polish): the mode of the turn being played, for Classic wording in finishTable
  const GATHER_RE = /^\s*(?:i |we )?(?:gather|forage|scavenge|collect|harvest)(?: for| some)? (?:materials?|herbs?|parts|scrap|resources|ingredients|supplies)\b|^\s*gather materials\b/; // Claude Duet, 2026-12-14 (crafting everything)
  /* Grok (Builder), 2026-12-25 (polish): the board reply is cut at 140 words, and with the 12 hunts on every board the list with
     pitches ran past that, so the Broken Seasons hunts at the end never showed. Keep the pitches when the whole list fits;
     otherwise list every job by title (and level), which fits. */
  function boardList(townName, fresh) {
    const full = fresh.map(b => b.title + ' (' + words(b.pitch || '', 12).replace(/\.$/, '') + ')').join('; ');
    if (('The quest board in ' + townName + ' lists: ' + full + '.').split(/\s+/).length <= 135) return full;
    const lv = s => ('The quest board in ' + townName + ' lists: ' + s + '.').split(/\s+/).length;
    const withLevel = fresh.map(b => b.title + (b.level ? ' (level ' + String(b.level).replace(/\.$/, '') + ')' : '')).join('; ');
    return lv(withLevel) <= 135 ? withLevel : fresh.map(b => b.title).join('; ');
  }
  /* Grok (Builder), 2026-12-29 (batch 6): keep dice details and mechanical sentences whole when a long reply reaches the cap. */
  function capNarration(s, n) {
    const t = String(s || '').replace(/\s+/g, ' ').trim();
    const count = x => x.split(' ').filter(Boolean).length;
    if (count(t) <= n) return t;
    const parts = [];
    let cur = '', depth = 0;
    for (let i = 0; i < t.length; i++) {
      const ch = t[i]; cur += ch;
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      if (!depth && /[.!?…]["”’)]?$/.test(cur) && (i === t.length - 1 || t[i + 1] === ' ')) {
        parts.push(cur.trim()); cur = '';
      }
    }
    if (cur.trim()) parts.push(cur.trim());
    const mechanical = x => (/\d/.test(x) && /\b(?:vs AC|DC|hits?|strikes?|lands?|catches|uses?|turns aside|misses|takes?|regains?|hit points|damage|XP|gp|sp|cp|drops?)\b/i.test(x))
      || /\b(?:drops|is down|are down|dies|is dead|falls|falls unconscious|goes down|is knocked unconscious)\.?$/i.test(x);
    const out = [];
    let used = 0, full = false;
    for (const part of parts) {
      const k = count(part);
      if (!full && used + k <= n) { out.push(part); used += k; continue; }
      full = true;
      if (mechanical(part) || !out.length) out.push(part);
    }
    return out.join(' ');
  }
  /* Grok (Builder), 2026-12-30 (batch 7): saved narration counters, separate from the turn state because some rest
     handlers save before writing their narration. Long-rest lines avoid saying the party slept soundly: a camp event
     added after the reply (app/journey.js) can say nobody slept well. Every line is recognized by daynight.js. */
  const b7Mem = {};
  function b7Count(kind) {
    try {
      const all = JSON.parse(localStorage.getItem('goc-tdm-b7') || '{}');
      all[kind] = ((all[kind] | 0) + 1);
      localStorage.setItem('goc-tdm-b7', JSON.stringify(all));
      return all[kind];
    } catch (e) { b7Mem[kind] = (b7Mem[kind] | 0) + 1; return b7Mem[kind]; }
  }
  function townRestLine(st, town) {
    const lines = [
      'You rest in ' + town + '. The town stays quiet through the night, and everyone wakes rested, at full hit points.',
      'You rest in ' + town + '. A bed, a roof and a locked door: by morning everyone wakes rested, at full hit points.',
      'You rest in ' + town + ' until morning. Everyone wakes rested, at full hit points, ready for the day.',
      'You rest in ' + town + '. The night passes behind safe walls, and everyone wakes rested, at full hit points.'
    ];
    return lines[b7Count('town') % lines.length];
  }
  function b9AlreadyNight(prompt) {
    const p = String(prompt || '');
    const tm = p.match(/^TIME: day \d+, (\d\d):\d\d/m);
    if (tm) { const h = +tm[1]; if (h >= 20 || h < 6) return true; }
    const log = (p.split(/RECENT (?:LOG|EVENTS):/)[1] || '');
    const events = [...log.matchAll(/\b(night falls|night fell|night has fallen|nightfall|as night falls|it is night|after dark|morning comes|in the morning|at dawn|sunrise|morning light|by morning)\b/gi)];
    if (tm && (+tm[1] >= 6 && +tm[1] < 18)) return false;
    return events.length ? /night|dark/i.test(events[events.length - 1][0]) : false;
  }
  function longRestLine(st, where) {
    const at = where ? ' at ' + where : '';
    const lines = [
      'The party settles in for the night' + at + '. Eight hours pass, and everyone wakes rested, at full hit points.',
      'Bedrolls come out' + at + ' as the light fades. The party takes a long rest, and by morning everyone is at full hit points.',
      'The party makes camp' + at + ' and takes a long rest. Come morning, everyone is back to full hit points.',
      'Night falls' + (where ? ' over ' + where : '') + '. The party rests until morning and wakes with full hit points.',
      'Watches are set' + at + ', and the party takes its long rest. At dawn everyone is rested, at full hit points.',
      'The fire burns low' + at + ' while the party rests until morning. Everyone wakes with full hit points.'
    ];
    b7RestText = lines[b7Count('rest') % lines.length];
    if (b9AlreadyNight(LAST_PROMPT)) {
      if (/^Night falls/.test(b7RestText)) b7RestText = 'The party rests' + at + ' under the cover of night until morning and wakes with full hit points.';
      else b7RestText = b7RestText.replace(/^Bedrolls come out(.*?) as the light fades\./, 'Bedrolls come out$1 for the night.');
    }
    return b7RestText;
  }
  let b7RestText = '';
  /* Grok (Builder), 2026-12-30 (batch 7): talking or asking a named person or role gets that person answering in their own words.
     Claude's town talk block (and the older "You turn to ..." line) gave unquoted, off-topic replies and misread the name
     ("The guard we", "The guard about"). This rewrites only those reply shapes, before the line packs decorate them. */
  function b7DropWarm(text) {
    /* the batch 6 warm reply is added by talkAfter; keep only the quoted answer written above */
    return String(text).replace(/\s+(?:The |the )?[A-Z]?[\w'-]*(?: [\w'-]+)? (?:nods with a grateful smile\. "Thank you\. You have no idea how much that means to me\."|smiles with relief\. "You would do that for us\? Thank you, truly\."|smiles warmly\. "That is very kind of you\. I am glad you are on our side\."|lets out a relieved breath\. "I was hoping someone would say yes\. Thank you, friend\."|clasps your hand\. "Your help is a blessing\. I will remember this kindness\.")/g, '');
  }
  /* Grok (Builder), 2026-12-30 (batch 7): shop lines. Every shop quote names its speaker; the keeper sets the goods down
     before any line about wrapping or handing them over; item names lose pack-size suffixes like "(20)". */
  function b7ShopFix(obj) {
    if (!obj || typeof obj.narration !== 'string') return;
    let t = obj.narration;
    const shoppy = /\b(shows you the wares|spreads wares|on the counter|counts out|will pay|asks \d|shops? pay|party purse)\b/i.test(t) || !!(obj.trade && obj.trade.keeper);
    if (!shoppy) return;
    let keeper = (obj.trade && obj.trade.keeper) || '';
    if (!keeper) { const k = t.match(/\b([A-Z][\w'-]+(?:-[A-Z][\w'-]+)?(?: [A-Z][\w'-]+)?) (?:at [^.]{1,60}? )?(?:shows you the wares|sells|sets|asks|will pay|looks)\b/); if (k) keeper = k[1]; }
    if (!keeper) { const k = t.match(/^([A-Z][\w'-]+(?:-[A-Z][\w'-]+)?(?: [A-Z][\w'-]+)?)\b/); if (k) keeper = k[1]; }
    t = t.replace(/\b(some|a|an|the) ([a-z][\w'-]*(?: [a-z][\w'-]*)*) \(\d+\)/g, '$1 $2');
    // buy order: a built line that wraps or hands over the goods belongs after "sets ... on the counter".
    const setM = t.match(/[^.!?]*\bsets .+? on the counter and waits for [^.!?]*\./);
    if (setM && setM.index > 0) {
      const before = t.slice(0, setM.index).trim();
      if (/\b(wraps?|bundles?|hands?|passes|slides|parcels?)\b/i.test(before)) t = (setM[0].trim() + ' ' + before + ' ' + t.slice(setM.index + setM[0].length).trim()).trim();
    }
    if (keeper) {
      const sents = t.split(/(?<=[.!?]["\u201d]?)\s+(?=[A-Z"\u201c])/);
      for (let i = 0; i < sents.length; i++) {
        const q = sents[i];
        if (!/^["\u201c]/.test(q)) continue;
        if (/["\u201d],?\s+(?:says|said|asks|replies)\b/.test(q)) continue;
        if (q.includes(keeper)) continue;
        sents[i] = keeper + ' says, ' + q;
      }
      t = sents.join(' ');
    }
    obj.narration = t;
  }
  function b7PlayerLine(prompt) {
    const p = String(prompt || '');
    const recent = (p.split(/RECENT (?:LOG|EVENTS):/)[1] || '');
    const cut = recent.lastIndexOf('\nDM:');
    const tail = cut >= 0 ? recent.slice(cut) : recent;
    const acts = [...tail.matchAll(/^(?!DM:|ROLL:|NOTE:|ACHIEVEMENT:|Dungeon Master:)([^:\n]{1,40}): ([^\n]+)/gm)].map(m => ({ who: m[1].trim(), text: m[2].trim() }));
    const partySec = (p.split('PARTY:\n')[1] || '').split(/\n\s*\n/)[0];
    const humans = new Set([...partySec.matchAll(/^([^(\n]+?)\s*\([^\n]*played by (?:the |a )?human\b/gmi)].map(m => m[1].trim()));
    const mine = acts.filter(a => humans.has(a.who));
    const a = mine.length ? mine[mine.length - 1] : acts[0];
    return a ? a.text : '';
  }
  const B7_ROLES = 'innkeeper|inn keeper|barkeep|bartender|guard|guards|keeper|shopkeeper|priest|priestess|healer|elder|smith|merchant|trader|hunter|huntmaster|captain|chief|mayor|steward|clerk|guide|scout|watchman|sentry|cook|farmer|monk|nun|woman|man|boy|girl|kid|child|villager|local|stranger|traveler|miner|fisher|ferryman|herbalist|apothecary';
  /* Grok (Builder), 2026-12-30 (batch 9 fixes): companions answer questions put to the party; they are not townsfolk. */
  function b9CompanionTalk(obj, prompt, said) {
    const v = said.match(/\b(?:talk to|talk with|speak (?:to|with)|chat with|ask|tell|greet|question|say to|consult)\s+(.+)/i);
    if (!v) return false;
    const target = v[1].trim();
    const partySec = (String(prompt).split('PARTY:\n')[1] || '').split(/\n\s*\n/)[0];
    let party = [];
    try { party = parseSheets(partySec); } catch (e) {}
    const hero = ((String(prompt).match(/^HERO MODE: (.+?) is the main character/m) || [])[1] || '').trim();
    const log = String(prompt).split(/RECENT (?:LOG|EVENTS):/)[1] || '';
    let speaker = '';
    for (const l of log.split('\n')) {
      const m = l.trim().match(/^([^:]{1,40}): (.+)$/);
      if (m && party.some(c => c.name === m[1].trim())) speaker = m[1].trim();
    }
    speaker = hero || speaker;
    const others = party.filter(c => c.name !== speaker && !c.dead && c.hp !== 0);
    const addressed = others.filter(c => {
      const first = c.name.split(/\s+/)[0];
      const unique = others.filter(o => o.name.split(/\s+/)[0].toLowerCase() === first.toLowerCase()).length === 1;
      const names = [c.name].concat(unique ? [first] : []);
      return names.some(n => new RegExp('^(?:(?:my|our)\\s+(?:companion|friend)\\s+)?' + b8Esc(n) + '(?![\\w-])', 'i').test(target));
    });
    const group = /^(?:(?:all(?:\s+of)?\s+)?(?:my|our|the|your|both|two|three|other)\s+)?(?:other\s+)?(?:companions?|party(?:\s+members)?|teammates?|team|friends?|allies|ally|crew|comrades?|fellow\s+adventurers|others|group|guys|everyone|everybody|all\s+of\s+you|both\s+of\s+you|you\s+all|you\s+guys|them)\b/i.test(target);
    const pronoun = /^(?:i|me|myself|we|us|ourselves|you|yours|yourself|yourselves|he|him|himself|she|her|herself|it|itself|they|them|themselves|this|that|these|those|anyone|anybody|someone|somebody|nobody|my|our|your|his|their|its)\b/i.test(target);
    if (!addressed.length && !group) {
      if (!pronoun) return false;
      // A singular pronoun may refer to the last NPC; keep that reply, but do not invent an NPC named after the pronoun.
      if (/^You turn to\b/i.test(obj.narration)) {
        const rest = obj.narration.replace(/^You turn to [^.]+\.\s*/i, '');
        if (rest) obj.narration = rest;
      }
      return true;
    }
    const who = (addressed.length ? addressed : others).slice(0, 3);
    if (!who.length) {
      obj.narration = 'You have no companion with you to answer.';
      obj.b7Talk = true;
      obj.summary = 'Asked for a companion\'s opinion.';
      return true;
    }
    const T = b9TownAt(obj.scene);
    const place = T ? T.name : String(obj.scene || 'this place');
    const aboutTown = /\b(town|city|village|settlement|this place|here|these streets|this spot)\b/i.test(said) || !!(T && said.toLowerCase().includes(String(T.name).toLowerCase()));
    const voices = {
      Fighter: ['It seems sturdy enough. If trouble starts, I would like to know where the gates are.', 'I could get used to walls and a hot meal. Let us stay sharp, though.'],
      Barbarian: ['Too many walls for my taste, but the food smells good.', 'Give me open country any day. Still, a warm bed here would not hurt.'],
      Paladin: ['The people here deserve our help if they are in trouble.', 'I see good folk trying to live their lives. Let us be respectful while we are here.'],
      Rogue: ['Keep a hand on your purse. Every town has someone looking for easy coin.', 'Plenty of quiet corners here. I like knowing which ones lead out.'],
      Ranger: ['It is louder than the wilds, but the people seem to know their surroundings.', 'I would rather sleep under the trees, but a roof for one night will not hurt.'],
      Monk: ['There is a calm rhythm to this place, underneath all the noise.', 'Everyone seems to carry some worry of their own. We should listen before we judge.'],
      Cleric: ['I sense the people here could use a little kindness.', 'There is hope here, even if life has not been easy for these folk.'],
      Druid: ['I miss the open air, but it is good to see people growing things here.', 'I wonder what the land around here looked like before these walls went up.'],
      Bard: ['Every street here sounds like the start of a good song.', 'I like it. Give me an hour at the inn and I will know half the stories in town.'],
      Wizard: ['An interesting place. I would like to learn something of its history.', 'There is more to this settlement than meets the eye. Let us take a careful look.'],
      Sorcerer: ['There is a strange energy about this place. Not bad, just strange.', 'I feel watched here, but that may just be the crowd.'],
      Warlock: ['It looks peaceful. I have learned not to trust that too quickly.', 'Places like this always have secrets. Better we keep ours while we are here.'],
      Artificer: ['I would like to see what their workshops can build.', 'Quite a bit could use repairing here, but the people make do.'],
      Cultivator: ['The qi here is settled. It would be a good place to rest and cultivate.', 'So many paths cross in this town. Perhaps one of them will lead us onward.']
    };
    const n = b7Count('companion-talk') - 1;
    const lines = who.map((c, i) => {
      const pool = voices[c.cls] || ['It seems like a decent place to catch our breath.', 'I am still making up my mind about it. Let us look around a little more.'];
      let q = pool[(n + i) % pool.length];
      if (!aboutTown) {
        const general = {
          Fighter: 'I think we should stay together and be ready for whatever comes.',
          Rogue: 'I think we should get a little more information before we commit.',
          Cleric: 'I trust us to do the right thing, as long as we help each other.',
          Bard: 'It sounds like the beginning of a story. I am in.'
        };
        const alternatives = ['I think we should look into it a little further before deciding.', 'I am with you, but let us be careful about our next step.', 'I will follow your lead once we have made up our minds.'];
        q = general[c.cls] || alternatives[i % alternatives.length];
        if (i > 0 && who.slice(0, i).some(o => (general[o.cls] || alternatives[who.indexOf(o) % alternatives.length]) === q)) q = alternatives[i % alternatives.length];
      } else if (i === 0) q = place + '? ' + q;
      const gesture = ['looks around and turns to you.', 'considers it for a moment.', 'gives a thoughtful nod.'][i % 3];
      return c.name + ' ' + gesture + ' "' + q + '"';
    });
    obj.narration = lines.join(' ');
    obj.b7Talk = true;
    obj.summary = 'Talked with ' + who.map(c => c.name).join(' and ') + '.';
    return true;
  }
  function b7TalkFix(obj, prompt) {
    if (!obj || typeof obj.narration !== 'string' || obj.combatants) return;
    const said = b7PlayerLine(prompt).replace(/[\u2019\u2018]/g, "'");
    if (!said || /\b(buy|sell|price|attack|kill|rumou?rs?|ask around|gossip)\b/i.test(said)) return;
    if (b9CompanionTalk(obj, prompt, said)) return;
    const m = said.match(new RegExp('\\b(?:talk to|talk with|speak (?:to|with)|chat with|ask|tell|greet|question|say to)\\s+(the\\s+)?([A-Za-z][\\w\'-]*(?:\\s+[A-Za-z][\\w\'-]*)?)', 'i'));
    if (!m) return;
    let who = m[2].trim();
    const stop = /^(about|for|if|what|where|who|why|how|them|him|her|around|me|us|you)$/i;
    const parts = who.split(/\s+/);
    if (parts.length > 1 && /^(we|i|you|they|he|she|that|about|if|whether|what|where|who|why|how|yes|no|to|and|for|of|our|my|it|will|can|could|would)$/i.test(parts[1])) parts.pop();
    who = parts.join(' ');
    if (stop.test(who)) return;
    const isRole = new RegExp('^(?:' + B7_ROLES + ')(?:\\s+\\w+)?$', 'i').test(who) && who === who.toLowerCase();
    const label = isRole || m[1] ? 'The ' + who.toLowerCase() : who;
    const them = isRole || m[1] ? 'the ' + who.toLowerCase() : who;
    const n = obj.narration;
    const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const head = new RegExp('^' + esc(label) + '(?:\\s+(?:we|i|about|will|can))?\\s+(?:listens, then answers|thinks it over before answering|looks you over, then answers|lowers their voice to answer|answers without hurrying)\\.', 'i');
    const turn = new RegExp('^You turn to ' + esc(who) + '\\b[^.]*\\.$', 'i');
    const rumor = /^Rumor \(d20 table\):/i.test(n);
    if (!head.test(n) && !turn.test(n) && !rumor) return;
    if (rumor && !isRole && !m[1] && who === who.toLowerCase()) return;
    const topic = ((said.match(/\babout\s+(.+?)[.?!]*$/i) || [])[1] || '').trim();
    const help = !/\b(?:won't|will not|don't|do not|can't|cannot|never|refuse|not)\b/i.test(said) && (/\b(?:will|can|could|want to|would like to|glad to|happy to|ready to)\s+(?:\w+\s+)?(?:help|assist|aid)\b/i.test(said) || /\boffer\w*\b.*\b(?:help|aid|hand)\b/i.test(said) || /\b(?:we|i)\s+(?:agree|accept)\b/i.test(said));
    const pickN = arr => arr[Math.floor(Math.random() * arr.length)];
    let reply;
    if (help) {
      reply = label + pickN([' lets out a breath. "You would help? Then thank you. We need every hand we can get."', ' nods, and some of the worry leaves their face. "Thank you. I will not forget that you offered."', ' clasps your arm. "Good. With you beside us, I like our chances better."', ' gives a tired smile. "That is good to hear. Come, let me tell you where we need you."']);
    } else if (topic) {
      const t = topic.replace(/^(the|a|an)\s+/i, '');
      reply = label + pickN([' considers the question. "The ' + t + '? People here talk about the ' + t + ' in low voices. Few who go there come back with good news."', ' glances around before answering. "You want to know about the ' + t + '? Stay on the road, and do not go near the ' + t + ' after dark."', ' frowns. "The ' + t + '. Aye, I know of the ' + t + '. Nothing good has come out of there lately."', ' lowers their voice. "The ' + t + ', is it? Ask too loudly about the ' + t + ' and people start to wonder why."']);
    } else {
      reply = label + pickN([' turns to you. "Well met, traveler. What brings you to speak with ' + them + '?"', ' looks up. "Go on, I am listening. What do you need?"', ' nods a greeting. "Speak your mind. I have a moment."', ' sets their work aside. "Aye? What can I do for you?"']);
    }
    obj.narration = reply;
    obj.b7Talk = true;
    obj.summary = 'Talked with ' + them + '.';
  }
  /* Grok (Builder), 2026-12-30 (batch 8): one coherent reply for a conversation, a shop turn or a rest in town. */
  function b8Esc(x) {
    let out = '';
    for (const ch of String(x)) out += /[A-Za-z0-9 ]/.test(ch) ? ch : '\\' + ch;
    return out;
  }
  function b8Plural(item, count) {
    const m = /^(\d+)\s+(.+)$/.exec(String(item || ''));
    const n = count || (m ? +m[1] : 0);
    if (!m || n < 2) return '';
    const suffix = (m[2].match(/\s*\([^()]*\)\s*$/) || [''])[0];
    const base = suffix ? m[2].slice(0, -suffix.length).trim() : m[2].trim();
    const w = base.split(/\s+/);
    if (w.slice(1).some(x => /^(of|and|in|with)$/i.test(x))) return '';
    const last = w[w.length - 1] || '';
    if (!/^[A-Za-z][A-Za-z-]*$/.test(last)) return '';
    const low = last.toLowerCase();
    const unchanged = 'gp sp cp pp gold silver copper platinum xp ore ichor moss chitin resin dust paper cloth silk ash sap marrow iron jade armor armour leather gear equipment mail scrap wood water oil food salt meat blood powder essence lacquer ginseng weave static ammo ammunition grass honey wax tar coal fuel sand clay wool fur fiber fibre hemp stone fish deer sheep';
    if (unchanged.split(' ').includes(low)) return '';
    const odd = { lens: 'lenses', tooth: 'teeth', foot: 'feet', mouse: 'mice', goose: 'geese', child: 'children', man: 'men', woman: 'women', wolf: 'wolves', knife: 'knives', leaf: 'leaves', hoof: 'hooves' };
    let pl;
    if (odd[low]) pl = odd[low];
    else if (/(s|x|z|ch|sh)$/.test(low)) {
      if (/s$/.test(low) && !/(ss|us|is)$/.test(low)) return '';
      pl = low + 'es';
    } else if (/[^aeiou]y$/.test(low)) pl = low.slice(0, -1) + 'ies';
    else pl = low + 's';
    if (last[0] !== last[0].toLowerCase()) pl = pl[0].toUpperCase() + pl.slice(1);
    w[w.length - 1] = pl;
    return w.join(' ') + suffix;
  }
  function b8Plain(item) {
    return String(item || '').replace(/\s*\([^()]*\)\s*$/, '').trim();
  }
  function b8Item(t) {
    const name = b8Plain(t.carried || t.item).toLowerCase(); // Claude Duet, 2026-12-30: name the carried item ("bolt-thrower"), not the shop's book item
    if (!name) return 'the goods';
    if (t.qty > 1) {
      const pl = b8Plural(t.qty + ' ' + name);
      return t.qty + ' ' + (pl || name);
    }
    return withArticle(name);
  }
  function b9Coins(text) {
    return String(text || '').replace(/\b(\d+)\.(\d+)\s*gp\b/gi, (all, whole, frac) => {
      const cp = Math.round(Number(whole + '.' + frac) * 100);
      const gp = Math.floor(cp / 100), sp = Math.floor((cp % 100) / 10), copper = cp % 10;
      return [gp ? gp + ' gp' : '', sp ? sp + ' sp' : '', copper ? copper + ' cp' : ''].filter(Boolean).join(' ') || '0 gp';
    });
  }
  /* Grok (Builder), 2026-12-30 (batch 9): location, natural item speech, varied sales and searches. */
  function b9Towns() {
    const out = [];
    for (const k of Object.keys(cache)) {
      const g = cache[k];
      if (/^geo:/.test(k) && g) for (const t of (g.towns || []).concat(g.town ? [g.town] : [])) if (t && !out.includes(t)) out.push(t);
    }
    try { for (const st of Object.values(loadStates())) if (st && st.town && st.town.name && !out.some(t => t.name === st.town.name)) out.push(st.town); } catch (e) {}
    return out;
  }
  function b9TownAt(scene) {
    const sc = String(scene || '').trim().toLowerCase();
    if (!sc) return null;
    const towns = b9Towns();
    return towns.find(t => String(t.name || '').toLowerCase() === sc)
      || towns.find(t => { const n = String(t.name || '').toLowerCase(); return n && (sc.startsWith(n + ':') || sc.startsWith(n + ' —') || sc.startsWith(n + ', the ')); })
      || towns.find(t => (t.shops || []).some(sh => String(sh.name || '').toLowerCase() === sc))
      || null;
  }
  const B9_MASS = /^(?:moss|lichen|oil|water|herbs?|resin|sap|dust|powder|ore|ichor|chitin|ash|ashes|marrow|ginseng|wine|tea|grain|flour|salt|meat|food|honey|wax|tar|coal|fuel|sand|clay|wool|fur|silk|cloth|thread|paper|wood|firewood|incense|salve|ointment|ammunition|ammo|rope)$/i;
  function b9Mass(name) {
    const w = String(name || '').trim().replace(/\s*\([^()]*\)\s*$/, '').split(/\s+/).pop() || '';
    return B9_MASS.test(w);
  }
  function b9Article(name) {
    const t = String(name || '').trim();
    if (/^\d/.test(t)) return t;
    return b9Mass(t) ? 'some ' + t : withArticle(t);
  }
  function b9Natural(text, obj) {
    const names = new Map([['rope, hempen', 'hempen rope'], ['rope, silk', 'silk rope']]);
    const add = x => {
      const full = String(x || '').replace(/\s*\([^()]*\)\s*$/, '').trim();
      const m = full.match(/^([^,]+),\s*([^,]+)$/);
      if (m && !names.has(full.toLowerCase())) names.set(full.toLowerCase(), m[1].trim().toLowerCase());
    };
    if (obj.trade) add(obj.trade.item);
    for (const t of b9Towns()) for (const sh of t.shops || []) for (const it of sh.items || []) add(it && it.name);
    let t = text;
    for (const [cat, natural] of [...names].sort((a, b) => b[0].length - a[0].length)) {
      if (t.toLowerCase().indexOf(cat) < 0) continue;
      const rope = /^rope,/.test(cat);
      const re = new RegExp('(^|[^\\w-])(?:(a|an|the|some|\\d+)\\s+)?' + b8Esc(cat) + '(?:\\s*\\([^()]*\\))?(?![\\w-])', 'gi');
      t = t.replace(re, (all, pre, art, off) => {
        let out;
        const a = String(art || '').toLowerCase();
        if (rope && (a === 'a' || a === 'an' || a === 'some')) out = 'a coil of ' + natural;
        else if (rope && /^\d+$/.test(a)) out = a === '1' ? '1 coil of ' + natural : a + ' coils of ' + natural;
        else out = (art ? art + ' ' : '') + natural;
        const before = t.slice(0, off) + pre;
        if (!before.trim() || /[.!?]["”]?\s*$/.test(before) || /["“]$/.test(before)) out = out[0].toUpperCase() + out.slice(1);
        return pre + out;
      });
    }
    const massItems = new Set(['oil', 'water', 'herbal salve', 'ghost-ear moss']);
    const addMass = x => {
      const n = b8Plain(x).toLowerCase();
      if (n && b9Mass(n) && !/^rope\b/.test(n)) massItems.add(n);
    };
    if (obj.trade) addMass(obj.trade.item);
    for (const town of b9Towns()) for (const sh of town.shops || []) for (const it of sh.items || []) if (it) addMass(it.name);
    for (const n of [...massItems].sort((a, b) => b.length - a.length)) {
      t = t.replace(new RegExp('\\b(a|an)\\s+' + b8Esc(n) + '(?![\\w-])', 'gi'), m => (m[0] === 'A' ? 'Some ' : 'some ') + m.replace(/^(?:a|an)\s+/i, ''));
    }
    return t;
  }
  function b9DoubleAs(text) {
    return String(text).split(/(["“][^"”]*["”])/).map((part, i) => {
      if (i % 2) return part;
      return part.replace(/[^.!?]+[.!?]*/g, sentence => {
        const masked = sentence.replace(/\b(?:such\s+as|as\s+(?:if|though)|as\s+well\s+as|as\s+(?:soon|long|far|much|many|fast|quick|quickly|hard|loud|quietly|best|good|strong)\s+as|twice\s+as\s+(?:many|much)(?:\s+[\w'-]+){0,4}?\s+as|as\s+(?:many|much)\s+(?:[\w'-]+\s+){1,4}?as)\b/gi, m => 'x'.repeat(m.length));
        const hits = [...masked.matchAll(/\bas\b/gi)];
        if (hits.length < 2) return sentence;
        let out = sentence;
        for (const h of hits.slice(1).reverse()) {
          const start = h.index, end = start + h[0].length;
          const before = out.slice(0, start).replace(/[,\s]+$/, '');
          out = before + ', while' + out.slice(end);
        }
        return out;
      });
    }).join('');
  }

  function b9Opening(prompt) {
    return /Open this party's story|Open the campaign with this adventure:|Open the campaign in the starter town/.test(String(prompt || ''));
  }
  function b9ShopHere(obj, prompt) {
    const T = b9TownAt(obj.scene);
    if (!T) return null;
    const act = b7PlayerLine(prompt);
    if (obj.travel || /\b(?:leave|exit|walk out of|step out of)\s+(?:the\s+)?(?:shop|store|market)\b/i.test(act)) return null;
    const game = npcHistoryKey(prompt);
    let tracked = null;
    try { tracked = JSON.parse(localStorage.getItem('goc-tdm-b9-shop') || 'null'); } catch (e) {}
    if (!b9Opening(prompt) && tracked && tracked.game === game && tracked.town === T.name && tracked.shop) return tracked;
    if (tracked && tracked.game === game && !tracked.shop) return null;
    // Existing games may have entered a shop before this tracking was added.
    try {
      const names = game.split('|').filter(Boolean);
      for (const [k, st] of Object.entries(loadStates())) {
        if (st && st.phase === 'town' && st.shopAt && st.town && st.town.name === T.name && names.length && names.every(n => k.split('|').includes(n)))
          return { game, town: T.name, shop: st.shopAt.name };
      }
    } catch (e) {}
    return null;
  }
  function b9TrackShop(obj, raw, prompt) {
    try {
      if (!/You are the Dungeon Master/.test(prompt)) return;
      const T = b9TownAt(obj.scene);
      const game = npcHistoryKey(prompt);
      const act = b7PlayerLine(prompt);
      let here = T && !b9Opening(prompt) ? b9ShopHere(obj, prompt) : null;
      let shop = here ? here.shop : '';
      if (T) {
        const shown = (T.shops || []).find(sh => raw.includes(sh.name + ' shows you the wares'));
        if (shown) shop = shown.name;
        else if (obj.trade && obj.trade.shop) shop = obj.trade.shop;
        else if (/\bThe shops in .+:/.test(raw) || /Pick a shop to see everything it sells/.test(raw)) shop = '';
        if (/\b(?:leave|exit|walk out of|step out of|rest|sleep)\b/i.test(act)) shop = '';
      }
      if (!T || obj.travel || (obj.combatants && obj.combatants.length)) shop = '';
      localStorage.setItem('goc-tdm-b9-shop', JSON.stringify({ game, town: T ? T.name : '', shop }));
      if (b9Opening(prompt)) localStorage.removeItem('goc-tdm-b9-sales');
    } catch (e) {}
  }

  function b8Finish(obj, raw, prompt, wasTalk) {
    if (!obj || typeof obj.narration !== 'string' || !/You are the Dungeon Master/.test(prompt)) return;
    const fight = !!((obj.combatants && obj.combatants.length) || obj.endCombat);
    const choose = (k, arr) => arr[b7Count('b8-' + k) % arr.length];
    if (wasTalk && !fight) {
      obj.narration = raw;
    } else if (!fight && /\bYou rest in [^.]+?\. /.test(raw) && /everyone wakes rested, at full hit points/i.test(raw)) {
      const rm = raw.match(/\bYou rest in ([^.]+?)(?: until morning)?\. (?:The town stays quiet through the night, and everyone wakes rested, at full hit points\.|A bed, a roof and a locked door: by morning everyone wakes rested, at full hit points\.|Everyone wakes rested, at full hit points, ready for the day\.|The night passes behind safe walls, and everyone wakes rested, at full hit points\.)/i);
      if (rm) {
        const n = b7Count('b9-rest') - 1;
        const town = rm[1];
        // Keep "You rest in" so the page still recognizes the overnight rest.
        const open = 'You rest in ' + town + '.';
        const nights = ['The night passes quietly behind safe walls.', 'The lamps burn low as the town falls quiet for the night.', 'The fire burns down while the night slips by.', 'The streets grow quiet through the night.'];
        const mornings = [
          'In the morning, everyone wakes rested, at full hit points, ready for the day.',
          'By morning, everyone wakes with full hit points.',
          'At dawn, everyone wakes fully healed, at full hit points.',
          'Morning comes, and everyone wakes at full hit points.'
        ];
        const T = b9TownAt(town);
        const locals = T ? (T.npcs || []).map(x => x.name).concat((T.shops || []).map(x => x.keeper)).filter(Boolean).map(x => keeperName(x, true)) : [];
        const rep = String((String(prompt).match(/^REPUTATION: ([^\n]+)/m) || [])[1] || '').trim();
        let greeting = '';
        {
          const who = locals.length ? locals[n % locals.length] : 'A neighbor';
          const warm = ['"Good morning. I hope you rested well."', '"Morning, friends. A new day is waiting."', '"Good to see you up. I trust the night was kind to you."'];
          const cool = ['"Morning. Please keep out of trouble today."', '"You are awake. The day has started."'];
          const q = /dread|feared|wary|hostile/i.test(rep) ? cool[n % cool.length] : warm[n % warm.length];
          greeting = who + (/A neighbor/.test(who) ? ' nods to you in the doorway. ' : ' waves to you from the street. ') + q;
          if (n % 3 === 2) greeting = '';
        }
        /* Claude Duet, 2027-01-01 (tester 3, entry 94): "rest for two more days" passed one night. A rest that names days now
           passes them: the story says so, and the extra days ride on a travel note that app/daynight.js and app/clocks.js read. */
        let stay = '';
        if (!/ days in all, resting and mending/.test(raw)) try {
          const act = String(b7PlayerLine(prompt) || '').toLowerCase();
          const W2N = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, few: 3, couple: 2 };
          const dm = act.match(/\b(?:for\s+)?(?:a\s+)?(\d|one|two|three|four|five|six|seven|few|couple(?:\s+of)?)\s+(?:more\s+)?days?\b/) || (/\b(?:a|one)\s+week\b/.test(act) ? [null, '7'] : null);
          let nd = dm ? (+dm[1] || W2N[String(dm[1]).replace(/\s+of$/, '')] || 0) : 0;
          nd = Math.min(7, nd);
          if (nd > 1) { stay = 'The party stays ' + nd + ' days in all, resting and mending.'; obj.travel = { hours: 24 * (nd - 1), fast: true }; }
        } catch (e) {}
        obj.narration = raw.slice(0, rm.index) + [open, nights[n % nights.length], stay, mornings[n % mornings.length], greeting].filter(Boolean).join(' ') + raw.slice(rm.index + rm[0].length);
      } else obj.narration = raw;
    } else if (!fight && obj.trade && obj.trade.keeper) {
      const t = obj.trade, k = String(t.keeper), item = b8Item(t);
      const mark = raw.indexOf(k + ' looks ');
      if (t.done && t.action === 'sell' && mark >= 0) {
        const mm = (raw.slice(mark) + ' ').match(/looks .+? over and counts out (.+?)\.(?!\d)(?:\s+|$)([\s\S]*)$/);
        if (mm) {
          const paid = mm[1], after = mm[2].trim();
          const look = choose('sell', ['examines ' + item, 'turns ' + item + ' over', 'checks ' + item + ' closely']);
          const many = t.qty > 1 || /^some\b/i.test(item);
          obj.narration = raw.slice(0, mark) + k + ' ' + look + '. ' + k + ' says, "I can give you ' + paid + ' for ' + (many ? 'these' : 'this') + '." Then ' + k + ' counts out ' + paid + '.' + (after ? ' ' + after : '');
        }
      } else obj.narration = raw;
    }
    if (!fight && (obj.trade || /\b(on the counter and waits for|will pay \d|asks \d+(?:\.\d+)? (?:gp|sp|cp) for|counts out)\b/i.test(raw))) {
      if (obj.trade && obj.trade.item) {
        const it = String(obj.trade.item), plain = b8Plain(it);
        if (plain && plain !== it)
          obj.narration = obj.narration.replace(new RegExp(b8Esc(it), 'gi'), m => m[0] === m[0].toLowerCase() ? plain.toLowerCase() : plain);
      }
      obj.narration = obj.narration.replace(/\b(some|a|an|the|\d+) (rations|rope, hempen|oil|bolts|arrows|torches|crossbow bolts|sling bullets)\s*\([^()]*\)/gi, '$1 $2');
    }
    /* Change only the narration: the loot entries themselves keep the names the inventory uses. */
    const totals = {};
    for (const l of obj.loot || []) {
      const item = String((l && l.item) || '');
      const m = item.match(/^(\d+)\s+(.+)$/);
      if (!m) continue;
      const pl = b8Plural(item);
      if (pl) obj.narration = obj.narration.replace(new RegExp('(^|[^\\d.])' + m[1] + '\\s+' + b8Esc(m[2]) + '(?![\\w-])', 'gi'), (_, pre) => pre + m[1] + ' ' + pl);
      totals[m[2]] = (totals[m[2]] || 0) + +m[1];
    }
    for (const [name, n] of Object.entries(totals)) {
      const pl = b8Plural(n + ' ' + name);
      if (pl) obj.narration = obj.narration.replace(new RegExp('(^|[^\\d.])' + n + '\\s+' + b8Esc(name) + '(?![\\w-])', 'gi'), (_, pre) => pre + n + ' ' + pl);
    }
    /* Grok (Builder), 2026-12-30 (batch 9): natural shop speech, varied offers, and varied corpse searches. */
    const b9Action = b7PlayerLine(prompt);
    const b9ShopText = !fight && !!(obj.trade || /\b(shows you the wares|spreads wares|on the counter and waits for|over and counts out|will pay \d|asks \d+(?:\.\d+)? (?:gp|sp|cp) for|shops? pay half|The shops in .+?:|Pick a shop to see|the shops in .+ buy|carrying .+, so there is nothing to sell)\b/i.test(raw)
      || /^\s*(?:(?:i|we)\s+)?(?:buy|purchase|sell|haggle|browse)\b/i.test(b9Action));
    if (!fight && /Looked for things to sell in /.test(String(obj.summary || ''))) {
      const tail = ' Shops pay half the listed price. Name anything else you want to sell.';
      const sell = b9Action.match(/\bsell\b\s*(.*)$/i);
      let wanted = sell ? sell[1].replace(/[.!?]+$/, '').trim() : '';
      wanted = wanted.replace(/\s+(?:to|at)\s+.+$/i, '').trim();
      const generic = !wanted || /^(?:something|anything|stuff|things|items|more|else|everything|all|some|one|a few|my stuff|my things|my items|our stuff|our things|our items|some stuff|some things|some items|some gear|gear|my gear|our gear|extra gear|spare gear|old gear|loot|my loot|our loot|what we have|what i have|what i carry|what we carry)(?:\s+else)?$/i.test(wanted);
      if (wanted.length > 60 || /[?"]/.test(wanted)) wanted = '';
      const refused = !generic && !!wanted;
      if (refused) {
        wanted = wanted.replace(/^my\b/i, 'your').replace(/^our\b/i, 'our');
        if (!/^(?:the|a|an|your|our|this|that|these|those|his|her|their|some|\d+)\b/i.test(wanted)) wanted = 'the ' + wanted.toLowerCase();
        else wanted = wanted.replace(/^(The|A|An|Your|This|That|These|Those)\b/, x => x.toLowerCase());
      }
      if (obj.narration.includes(tail)) {
        const end = obj.narration.indexOf(tail);
        const body = obj.narration.slice(0, end);
        const re = /(?:^|\s)([^.!?]+? at [^.!?]+?) will pay (\d+(?:\.\d+)? (?:gp|sp|cp)) for ([^.!?]+)\./g;
        const offers = [...body.matchAll(re)];
        if (offers.length) {
          const parsed = offers.map(m => {
            const who = m[1];
            let pair = null;
            for (const t of b9Towns()) for (const sh of t.shops || []) {
              for (const k of [sh.keeper, keeperName(sh.keeper), keeperName(sh.keeper, true)]) {
                const candidate = k + ' at ' + sh.name;
                if (who === candidate || who.endsWith(' ' + candidate)) pair = { keeper: k, shop: sh.name };
              }
            }
            if (!pair) { const ix = who.lastIndexOf(' at '); pair = { keeper: who.slice(0, ix), shop: who.slice(ix + 4) }; }
            const item = m[3].replace(/^(?:a|an|some|the)\s+/i, '');
            return Object.assign(pair, { money: m[2], item: /^(?:your|our|\d+)\b/i.test(item) ? item : 'the ' + item });
          });
          const cap = x => { x = String(x || 'The shopkeeper'); return x.charAt(0).toUpperCase() + x.slice(1); };
          const join = arr => arr.length < 2 ? (arr[0] || '') : arr.slice(0, -1).join(', ') + (arr.length > 2 ? ', and ' : ' and ') + arr[arr.length - 1];
          const T = b9TownAt(obj.scene);
          const here = b9ShopHere(obj, prompt);
          const current = here && T && (T.shops || []).find(sh => sh.name === here.shop);
          const same = parsed.every(o => o.shop === parsed[0].shop);
          const keeper = current ? keeperName(current.keeper, true) : cap(parsed[0].keeper);
          const shop = current ? current.name : parsed[0].shop;
          const inside = !!(current || (here && here.shop));
          const firstAt = offers[0].index + (offers[0][0].length - offers[0][0].trimStart().length);
          const prefix = body.slice(0, firstAt);

          let mem = {};
          try { mem = JSON.parse(localStorage.getItem('goc-tdm-b9-sales') || '{}') || {}; } catch (e) {}
          if (b9Opening(prompt)) mem = {};
          const game = npcHistoryKey(prompt);
          if (mem.game !== game) mem = { game };
          const placeKey = String(obj.scene || '') + '|' + (inside ? shop : String(obj.scene || ''));
          if (mem.place !== placeKey) mem = { game, place: placeKey };
          const refusals = Array.isArray(mem.refusals) ? mem.refusals : [];
          const turn = mem.turns | 0;
          mem.turns = turn + 1;

          // When the party is in a shop, that keeper answers. Items another shop buys are still mentioned if necessary.
          const local = inside ? parsed.filter(o => o.shop === shop) : parsed;
          const groups = [];
          for (const o of parsed) {
            let g = groups.find(x => x.shop === o.shop && x.keeper === o.keeper);
            if (!g) { g = { shop: o.shop, keeper: o.keeper, offers: [] }; groups.push(g); }
            g.offers.push(o);
          }
          const short = (arr, reverse) => join(arr.map(o => reverse ? o.item.replace(/^the /, 'the ') + ' for ' + o.money : o.money + ' for ' + o.item));
          let speech = '';
          const repeatedItem = refused && refusals.includes(wanted.toLowerCase());
          const repeatedOffers = !!mem.offered;
          if ((inside && local.length === parsed.length) || same) {
            const offerVariants = [
              'I can give you ' + short(parsed) + '.',
              'I would take ' + short(parsed, true) + '.',
              'How about ' + short(parsed) + '?',
              'I can offer ' + short(parsed, true) + '.'
            ];
            let offer = offerVariants[turn % offerVariants.length];
            if (refused && repeatedOffers) {
              offer = repeatedItem ? [
                'My other offers still stand: ' + short(parsed, true) + '.',
                'If you want to trade, I can still pay ' + short(parsed) + '.'
              ][(refusals.length + turn) % 2] : [
                'The same offer stands for your other things: ' + short(parsed) + '.',
                'I would still take ' + short(parsed, true) + '.'
              ][turn % 2];
            }
            let no = '';
            if (refused) {
              no = repeatedItem ? [
                "Like I said, I'm not buying " + wanted + '.',
                "I still don't want " + wanted + '.',
                "I'm not buying " + wanted + ', no matter how often you ask.'
              ][(turn - 1 + 3) % 3] : (refusals.length ? "I'm not buying " + wanted + ' either.' : "I'm not buying " + wanted + '.');
            }
            const where = inside ? '' : ' at ' + shop;
            if (inside || repeatedOffers) speech = keeper + ' says, "' + (no ? no + ' ' : '') + offer + '"';
            else speech = keeper + where + ' says, "' + (no ? no + ' ' : '') + offer + '"';
          } else {
            const buyerGroups = groups.map((g, i) => {
              if (inside && g.shop === shop) return 'I can give you ' + short(g.offers) + '.';
              return cap(g.keeper) + ' at ' + g.shop + ' would pay ' + short(g.offers) + '.';
            });
            if (inside) {
              // The keeper refuses in their own words; other buyers are named only where the goods would actually sell.
              const rest = groups.filter(g => g.shop !== shop);
              const own = parsed.filter(o => o.shop === shop);
              const no = refused ? (repeatedItem ? "As I said, I'm not buying " + wanted + '.' : "I'm not buying " + wanted + '.') : '';
              const mine = own.length ? ' I can give you ' + short(own) + '.' : '';
              if (refused && repeatedOffers) {
                speech = keeper + ' says, "' + (repeatedItem ? "I still won't buy " + wanted + '.' : "I'm not buying " + wanted + '.') + (own.length ? ' My offer for the rest stands.' : '') + '"';
                if (rest.length) speech += ' ' + (turn % 2 ? 'The other offers I mentioned also stand.' : 'You can still take the remaining goods to the other shops.');
              } else {
                speech = keeper + ' says, "' + (no + mine).trim() + '"';
                if (!no && !mine) speech = keeper + ' points you toward the other buyers.';
                speech += ' ' + rest.map(g => cap(g.keeper) + ' at ' + g.shop + ' would pay ' + short(g.offers) + '.').join(' ');
              }
            } else if (refused && repeatedOffers) {
              speech = "Nobody here will buy " + wanted + '.' + ' The earlier offers still stand: ' + groups.map(g => short(g.offers) + ' from ' + g.keeper.replace(/^The /, 'the ')).join('; ') + '.';
            } else {
              speech = (refused ? "Nobody here will buy " + wanted + '. ' : '') + buyerGroups.join(' ');
            }
          }
          if (refused) { refusals.push(wanted.toLowerCase()); mem.refusals = refusals.slice(-12); }
          mem.offered = true;
          try { localStorage.setItem('goc-tdm-b9-sales', JSON.stringify(mem)); } catch (e) {}
          const ending = turn === 0 ? ' Shops pay half the listed price. Name anything else you want to sell.' : '';
          obj.narration = prefix + speech.trim() + ending + obj.narration.slice(end + tail.length);
        }
      } else if (refused && /Nothing in your packs is something the shops/.test(obj.narration)) {
        const T = b9TownAt(obj.scene), sh = T && (T.shops || [])[0];
        const named = sh ? keeperName(sh.keeper, true) : 'The shopkeeper';
        obj.narration = obj.narration.replace('Nothing in your packs is something the shops', named + ' says, "I\'m not buying ' + wanted + '." Nothing in your packs is something the shops');
      }
    }
    const corpse = raw.match(/You search the fallen and turn up (.+?) tucked out of sight\./);
    if (corpse) {
      const found = corpse[1].replace(/^(?:a|an)\s+/i, '');
      const item = b9Article(found);
      const n = b7Count('b9-corpse') - 1;
      const variants = [
        'You search the fallen and turn up ' + item + ' tucked out of sight.',
        'Going through what the fallen left behind, you find ' + item + '.',
        'You check the bodies and recover ' + item + ' for the party.',
        'A careful search of the fallen turns up ' + item + '.',
        'You pat down the fallen and come away with ' + item + '.'
      ];
      const old = corpse[0];
      if (obj.narration.includes(old)) obj.narration = obj.narration.replace(old, variants[n % variants.length]);
      else obj.narration = raw.replace(old, variants[n % variants.length]);
    }
    if (b9ShopText) obj.narration = b9Natural(obj.narration, obj);
    if (fight) obj.narration = b9DoubleAs(obj.narration);
    if (b9ShopText) obj.narration = b9Coins(obj.narration);
    if (!fight && b9AlreadyNight(prompt) && /\b(rest|rests|rested|camp|sleep|wakes?)\b/i.test(raw)) {
      obj.narration = obj.narration.replace(/\bNight falls(?: over [^.!?"]+)?\.\s*/g, '').replace(/\bAs night falls,\s*(\w)/g, (_, ch) => ch.toUpperCase());
    }

    b9TrackShop(obj, raw, prompt);
    /* Companions read this to tell a fight from a quiet scene, even when the opening uses different words. */
    try {
      if (/Open this party's story|Open the campaign with this adventure:|Open the campaign in the starter town/.test(prompt)) {
        for (const k of Object.keys(b8QuoteMem)) delete b8QuoteMem[k];
        localStorage.removeItem('goc-tdm-b8-quotes');
        b9ActionMem = null;
        localStorage.removeItem('goc-tdm-b9-actions');
      }
      const b9Town = b9TownAt(obj.scene);
      const b9Place = b9Town || /\b(town|village|city|square|inn|tavern|lobby)\b/i.test(String(obj.scene || '')) ? 'town' : 'road';
      const b9PersistentShop = !fight && !!localStorage.getItem('goc-tdm-b8-shop');
      const b11 = b11Current ? b11Current() : null;
      const b11St = b11 ? b11.live : null;
      // Some combat replies omit combatants, and the final reply of a fight still included its combat context.
      const b11Fight = !obj.endCombat && (b11St ? !!b11St.combat || !!(obj.combatants && obj.combatants.length) :
        !!((obj.combatants && obj.combatants.length) || /\b(roll to hit|still in the fight)\b/i.test(obj.narration)));
      const b11Town = !!(b9Town || /\b(town|village|city|square|inn|tavern|lobby)\b/i.test(String(obj.scene || '')) ||
        (b11St && (b11St.phase === 'town' || (b11St.geo && b11St.geo.at === 'town'))));
      localStorage.setItem('goc-tdm-b8-last', JSON.stringify({
        fight: b11Fight,
        b11: !!b11,
        party: b11 ? b11.names : undefined,
        ended: !!obj.endCombat,
        text: obj.narration.replace(/\s*\n+\s*/g, ' · ').slice(0, 160),
        shop: !fight && !!(obj.trade || /shows you the wares|spreads wares|on the counter and waits for|counts out/.test(raw)),
        scene: String(obj.scene || ''),
        place: b11Fight ? 'fight' : (obj.endCombat || (b11 && fight)) ? (b11Town ? 'town' : 'road') : /\b(sets out|set out|leaves .+ behind|falls behind as the party sets out|follows the road out|takes the road)\b/i.test(obj.narration) ? 'road' : (b9Place !== 'road' || b9ShopText ? (b9Place === 'road' && !b9Town ? 'shop' : (b9ShopText || b9PersistentShop ? 'shop' : 'town')) : 'road')
      }));
    } catch (e) {}
  }
  function finishTable(o) {
    if (PENDING_LEAD && o && o.narration) { o = Object.assign({}, o, { narration: PENDING_LEAD + o.narration }); PENDING_LEAD = ''; }
    const names = (o.chars || []).map(c => c.name).join(', ');
    const summary = o.summary || words(o.narration, 24);
    /* Grok (Builder), 2026-12-25: "Rest for the night" was offered in the morning (10:00). Before evening, the chip says "Take a rest" instead. */
    const tm = LAST_PROMPT.match(/^TIME: day \d+, (\d\d):\d\d/m);
    if (tm && +tm[1] < 18 && Array.isArray(o.options)) o = Object.assign({}, o, { options: o.options.map(x => x === 'Rest for the night' ? 'Take a rest' : x) });
    /* Claude Duet, 2026-12-30 (tester 3, entry 76): a finished job still showed on the Head out chip. A chip for a finished job
       becomes Check the quest board. */
    try {
      const S0 = LAST_ST, doneT = S0 ? (S0.doneJobs || []).concat(S0.done && S0.adv ? [S0.adv] : []) : [];
      if (doneT.length && Array.isArray(o.options)) {
        const opts = o.options.map(x => { const m = String(x).match(/^Head out: (.+)$/); return m && doneT.some(t => qcSame(t, m[1]) || advChip(t) === m[1]) ? 'Check the quest board' : x; });
        o = Object.assign({}, o, { options: opts.filter((x, i) => opts.indexOf(x) === i) });
      }
    } catch (e) {}
    const body = {
      narration: fixArticles(capNarration(o.narration, 140)),
      requests: o.requests || [],
      changes: (o.changes || []).filter(c => c && c.who && (c.hp || c.addCondition || c.removeCondition || c.useItem || typeof c.xp === 'number' || (c.resource && c.resourceDelta))), /* Grok (Builder), 2026-12-24 (polish): keep resourceDelta (Shards/Insight/Hype/Acclaim) */
      loot: (o.loot || []).filter(x => x && x.who && x.item),
      achievement: o.achievement || null, /* Grok (Builder), 2026-12-24 (polish): emit hero achievements */
      scene: o.scene || 'the wastes',
      summary: fixArticles(names ? words(names + '. ' + summary, 40) : words(summary, 40)),
      options: (o.options || []).slice(0, (o.options || []).includes('Gather materials') ? 4 : 3).map(fixArticles) // Claude Duet, 2026-12-14 (crafting everything): room for the gathering chip
    };
    if (o.combatants) body.combatants = o.combatants;
    if (o.deed) body.deed = o.deed; // Claude, 2026-12-12: the page moves the hero's alignment from this
    if (o.xp && o.xp.total) body.xp = o.xp;
    body.changes = xpChangeRows(o.xp, body.changes);
    if (o.endCombat) body.endCombat = true;
    if (o.defeat) body.defeat = o.defeat;
    if (o.map) body.map = o.map;
    if (o.travel) body.travel = o.travel;
    if (o.trade) body.trade = o.trade;
    if (o.hiddenMap) body.hiddenMap = o.hiddenMap;
    if (o.town) body.town = o.town;
    if (o.dive && o.diveObj) body.dive = o.diveObj;
    else if (o.dive) body.dive = { floor: curDive ? curDive.floor : 1, watchesLeft: o.watches, watchesTotal: curDive ? curDive.total : 6 }; // Claude, 2026-12-12: was always floor 1, which sent the page back to Floor 1
    if (o.dive && curDive && curDive.floor < 9 && !body.requests.length && !o.combatants && !o.diveObj && !(curDive.lobby && String(o.scene || '').startsWith(curDive.lobby)) && (o.watches <= curDive.total / 2 || curDive.open) && !body.options.some(x => /stairwell/i.test(x)))
      body.options = (body.options.includes('Bind wounds') && (o.chars || []).some(c => c.max && c.hp > 0 && c.hp < c.max / 2) ? [body.options[0], 'Bind wounds'] : body.options.slice(0, 2)).concat('Take the stairwell to Floor ' + (curDive.floor + 1)); // Claude Duet, 2026-12-18 (playtest): keep Bind wounds when someone is below half health (a hero at 1 of 10 got no way to rest) // Claude (Primal playtest), 2026-12-12: not in the Lobby ("The Gate Hall: the watch" after a brawl offered a stairwell that did nothing)
    if (o.dive && curDive && curDive.floor > 1 && body.options.some(x => /local map/i.test(x))) // Claude, 2026-12-12 (overnight playtest): no Floor 1 map below Floor 1
      body.options = body.options.map(x => /local map/i.test(x) ? (String(o.scene || '').startsWith(curDive.lobby || '\u0000') ? 'Look around the Lobby' : 'Search the area') : x).filter((x, i, a) => a.indexOf(x) === i);
    if (window.gocGather && o.dive && curDive && curDive.floor > 1 && !o.combatants && !body.requests.length && body.options.includes('Search the area') && !body.options.includes('Gather materials'))
      body.options.push('Gather materials'); // Claude Duet, 2026-12-14 (crafting everything): gathering on Dive floors below the first
    /* Grok (Builder), 2026-12-22: past Floor 1 the Dive Lobby kept the starting area's name and read-aloud ("You walk The Loading Dock
       again ... The freight lift drops the last few feet", "You rest in The Snow Gate Shrine"). In a later floor's Lobby the
       place is now "the Lobby of Floor N, <floor name>", and the starting area's own description is left out. */
    if (o.dive && curDive && curDive.floor > 1 && !o.combatants && curDive.lobby && String(body.scene || '').startsWith(curDive.lobby)) {
      const lobbyName = 'the Lobby of Floor ' + curDive.floor + ', ' + curDive.floorName;
      const tn = curDive.lobby, desc = String(curDive.lobbyDesc || '').trim();
      const swap = t => {
        t = String(t || '');
        if (desc && t.includes(desc)) t = t.replace(desc, '').replace(/\s{2,}/g, ' ');
        else if (desc) { const d1 = desc.split(/(?<=[.!?])\s+/)[0]; if (d1 && t.includes(d1)) t = t.replace(d1, '').replace(/\s{2,}/g, ' '); }
        /* Grok (Builder), 2026-12-24 (polish): single-pass replace so "The Lobby" -> "The Lobby of Floor 2, Rave Tunnel"
           never gets replaced a second time into "the Lobby of Floor 2, Rave Tunnel of Floor 2, Rave Tunnel". */
        const re = new RegExp('(^|[.!?]\\s+|\\n)?(?:the |The )?' + tn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?! of Floor \\d)', 'g');
        t = t.replace(re, (m, pre, off) => {
          const p = pre || '';
          const cap = (off === 0 && !p) || /[.!?]\s+$|\n$/.test(p);
          return p + (cap ? 'The' : 'the') + lobbyName.slice(3);
        });
        return t.replace(/\s+([.,!?])/g, '$1').replace(/\.\s*\./g, '.').trim();
      };
      body.narration = swap(body.narration);
      body.summary = swap(body.summary);
      body.scene = 'The' + lobbyName.slice(3);
      /* Grok (Builder), 2026-12-23: when the page reached a later floor's Lobby without the stairwell turn (so st.adv was still
         Floor 1's adventure), "Head out" there named Floor 1's adventure. In a later floor's Lobby it names that floor. */
      if (Array.isArray(body.options)) body.options = body.options.map(x => /^Head out:/i.test(String(x)) && !/^Head out:\s*Floor \d/i.test(String(x)) ? 'Head out: ' + curDive.floorName : x).filter((x, i, arr) => arr.indexOf(x) === i);
    }
    if (o.b16Talk) body.b7Talk = true; // Grok (Builder), 2027-01-01 (batch 16)
    if (o.rows) body.rows = o.rows; if (o.intents) body.intents = o.intents; // Claude Duet, 2026-12-21 (rows): front and back rows and each foe's next move (app/rows.js)
    if (o.positions) body.positions = o.positions;
    else if ((o.chars || []).length && o.combatants) {
      const pos = {};
      o.chars.forEach((c, i) => { pos[c.name] = [2, Math.min(8, 1 + i * 2)]; });
      o.combatants.forEach((m, i) => { pos[m.name] = [7, Math.min(8, 1 + i * 2)]; });
      body.positions = pos;
    }
    return body;
  }

  /* Grok (Builder), 2026-12-21: Quests tab (app/quests.js) and danger clocks (app/clocks.js) wiring for the Table DM.
     Reads the page's QUESTS line (after START AREA) and CLOCKS line (after SCENE) and adds the optional "quest" field to the
     finish object, the same field the AI DM sends. Nothing here changes a reply when those lines are absent. */
  function qcParseClocks(prompt) {
    const m = String(prompt || '').match(/^CLOCKS: ([^\n]*)$/m);
    if (!m) return [];
    return m[1].split('; ').map(x => {
      const k = x.match(/^(.+?)(?: \((adventure danger|town watch)\))? (\d+)\/(\d+)( FULL: make this happen now)?$/);
      return k ? { name: k[1].trim(), kind: k[2] === 'town watch' ? 'wanted' : k[2] === 'adventure danger' ? 'danger' : 'dm', fill: +k[3], size: +k[4], full: !!k[5] || +k[3] >= +k[4] } : null;
    }).filter(Boolean);
  }
  function qcParseQuests(prompt) {
    const m = String(prompt || '').match(/^QUESTS: ([^\n]*)$/m);
    if (!m) return [];
    return m[1].split(' | ').map(x => {
      const k = x.match(/^(active|offered) "([^"]+)" \(id ([^;)]+)(.*?)\)?$/);
      if (!k) return null;
      const at = (k[3 + 1].match(/; at ([^;]+?)(?=; |$)/) || [])[1] || '';
      const next = (k[4].match(/; next: (.+)$/) || [])[1] || '';
      return { state: k[1], title: k[2], id: k[3].trim(), area: at.trim(), next: next.trim() };
    }).filter(Boolean);
  }
  const qcBare = t => String(t || '').toLowerCase().replace(/\s*\(levels?[^)]*\)\s*$/i, '').replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(the|a|an) /, '');
  function qcSame(a, b) {
    const x = qcBare(a), y = qcBare(b);
    if (!x || !y) return false;
    return x === y || (Math.min(x.length, y.length) >= 8 && (x.startsWith(y.slice(0, 24)) || y.startsWith(x.slice(0, 24))));
  }
  function qcStates() { try { return JSON.parse(localStorage.getItem('goc-tdm-state') || '{}') || {}; } catch (e) { return {}; } }
  function qcSave(o) { try { localStorage.setItem('goc-tdm-state', JSON.stringify(o)); } catch (e) {} }
  // the party state tableDM used this turn: the one whose saved copy changed, else the one named by the adventure stamp
  function qcPickState(before, after, prompt) {
    const changed = Object.keys(after).filter(k => JSON.stringify(after[k]) !== JSON.stringify(before[k]));
    const pool = changed.length ? changed : Object.keys(after);
    if (!pool.length) return null;
    const scene = ((String(prompt).match(/\nSCENE: ([^\n]+)/) || [])[1] || '');
    const score = k => { const st = after[k] || {}; let n = changed.includes(k) ? 2 : 0; if (st.adv && scene && qcSame(st.adv, scene)) n += 1; return n; };
    const k = pool.slice().sort((a, b) => score(b) - score(a))[0];
    return { key: k, st: after[k], was: before[k] || null };
  }
  async function qcBoardJob(prompt, title) {
    try {
      const t = await starterTown(worldOf(prompt), modeOf(prompt), startAreaOf(prompt) || undefined);
      const w = String(title || '').replace(/…$/, '').trim().toLowerCase();
      const job = t && (t.board || []).find(b => b.title.toLowerCase().startsWith(w.slice(0, 24)) || w.startsWith(b.title.toLowerCase().slice(0, 24)));
      return job ? { job, town: t.name } : null;
    } catch (e) { return null; }
  }
  async function tableDMQuestsClocks(prompt, tools) {
    const before = qcStates();
    const clocks = qcParseClocks(prompt);
    /* Grok (Builder), 2026-12-24 (polish): ignore stale danger clocks for quests that are already finished or not active. */
    const activeQuests0 = qcParseQuests(prompt).filter(x => x.state === 'active');
    const doneSet0 = new Set(Object.values(before).flatMap(s => (s && s.doneJobs) ? s.doneJobs : []).concat(Object.values(before).filter(s => s && s.done && s.adv).map(s => s.adv)));
    const isFinished = nm => [...doneSet0].some(j => qcSame(j, nm));
    const danger = clocks.find(c => c.kind === 'danger' && c.full && !isFinished(c.name) && (!activeQuests0.length || activeQuests0.some(q => qcSame(q.title, c.name)))) || null;
    qcDangerNow = danger ? danger.name : null;
    let obj;
    try { obj = await tableDM(prompt, tools); } finally { qcDangerNow = null; }
    if (!obj || typeof obj !== 'object') return obj;
    try {
      const after = qcStates();
      const pick = qcPickState(before, after, prompt);
      const st = pick && pick.st, was = (pick && pick.was) || {};
      const quests = qcParseQuests(prompt);
      const q = {};
      const advTitle = st && st.adv ? String(st.adv).replace(/\s*\(levels?[^)]*\)\s*$/i, '').trim() : '';
      // Board job taken ("Take the job: <title>"): offer it from the board and accept it.
      const recent = section(prompt, 'RECENT LOG:', '') || section(prompt, 'RECENT EVENTS:', '');
      const tail = recent.slice(Math.max(0, recent.lastIndexOf('\nDM:')));
      const saidRaw = ((tail.match(/^(?!DM:|ROLL:|NOTE:|ACHIEVEMENT:)[^:\n]{1,40}: ([^\n]+)/m) || [])[1] || '');
      const jobWant = (saidRaw.replace(/[.!]+\s*$/, '').match(/\b(?:take|takes|accept|accepts) the job:?\s*(.+)$/i) || [])[1];
      let tookJob = false;
      /* Grok (Builder), 2026-12-24 (polish): never re-offer or re-add a quest/clock for a job already completed. */
      const doneJobsNow = (st && st.doneJobs ? st.doneJobs : []).concat(st && st.done && st.adv ? [st.adv] : []);
      if (jobWant && st && advTitle && qcSame(advTitle, jobWant.replace(/…$/, '')) && !qcSame(was.adv || '', advTitle) && !doneJobsNow.some(j => qcSame(j, advTitle))) {
        const bj = await qcBoardJob(prompt, advTitle);
        const job = bj ? bj.job : { title: advTitle };
        const town = (bj && bj.town) || (st.town && st.town.name) || '';
        const known = quests.find(x => qcSame(x.title, job.title));
        q.offer = { title: job.title, from: 'board' };
        if (job.giver) q.offer.giver = String(job.giver).split(/,|\.\s|\.$/)[0].trim();
        if (town) q.offer.area = town;
        if (job.level) q.offer.level = String(job.level).replace(/\.\s*$/, '');
        if (job.hook || job.pitch) q.offer.hook = String(job.hook || job.pitch).replace(/\*\*/g, '');
        q.offer.steps = [town ? 'Leave ' + town + ' and take on the job' : 'Take on the job', 'See ' + job.title + ' through'];
        if (!known || known.state !== 'active') q.accept = job.title;
        tookJob = true;
        if (pick) { after[pick.key].qcAdv = advTitle; qcSave(after); }
      }
      /* Only a job taken from the board is tracked as a quest here, so the opening adventure never ticks someone's board job. */
      const trackedAdv = !!(st && st.qcAdv && advTitle && qcSame(st.qcAdv, advTitle));
      const live = advTitle && trackedAdv ? (quests.find(x => x.state === 'active' && qcSame(x.title, advTitle)) || (quests.length ? null : { title: advTitle, next: '' })) : null;
      if (st && live && !tookJob) {
        /* Claude Duet, 2026-12-23 (playtest round 9): the board job "Salt and Oil, Part 1: Nets" ended ("The job is finished") but
           the quest stayed in progress, and the board offered the finished job again. The turn that ended it was not the turn the
           hook compared (st.done was already set by then), so any turn that says the job is finished closes the quest too. */
        if (st.done && live.title && live.next !== undefined && /^(Finished |Looked around after the job)/.test(String(obj.summary || '')) && quests.some(x => x.state === 'active' && qcSame(x.title, live.title))) {
          q.done = live.title;
        } else if (st.done && !was.done) {
          q.done = live.title;
        } else if ((st.beat | 0) > (was.beat | 0) && !st.done && st.phase !== 'town' && was.phase !== 'town') { // Claude Duet, 2027-01-01: setting out (or picking the job back up) is not a part done
          /* Claude Duet, 2026-12-23 (playtest round 9): the first beat ticked "See Salt and Oil, Part 1: Nets through" (the step for
             finishing the job) and added "Press on with Salt and Oil, Part 1: Nets (part 3)". The finishing step now waits for the end,
             and each beat adds one ticked line: "Part 2 done". */
          const step = { quest: live.title };
          st.stepsDone = (st.stepsDone | 0) + 1;
          if (live.next && !/^See .* through$/i.test(live.next) && !/^Press on with /i.test(live.next)) step.done = live.next;
          else step.done = 'Part ' + st.stepsDone + ' done';
          q.step = step;
          if (pick) qcSave(after); // Claude Duet, 2027-01-01 (tester 3, entry 91): the count was never kept, so "Part 1 done" printed twice
        }
      }
        if (Object.keys(q).length) obj.quest = q;
        /* Grok (Builder), 2026-12-31 (batch 15): finished quests are no longer offered as a place to head out to. */
        const b15cur = b11Current ? b11Current() : null;
        const qs15 = (b15cur && (b15cur.live || b15cur.st)) || st;
        if (qs15 && Array.isArray(obj.options) && modeOf(prompt) !== 'DIVE') {
          const finished15 = (qs15.doneJobs || []).concat(qs15.done && qs15.adv ? [qs15.adv] : []).filter(Boolean);
          if (q.done) finished15.push(q.done);
          const exact15 = (a, b) => {
            const x = String(a || '').trim(), y = String(b || '').trim();
            return !!x && !!y && (qcBare(x.replace(/…$/, '')) === qcBare(y.replace(/…$/, '')) || qcBare(advChip(x)) === qcBare(advChip(y)));
          };
          if (finished15.length) {
            const active15 = qs15.adv && !qs15.done && !finished15.some(j => exact15(j, qs15.adv));
            const replacement15 = active15 ? 'Head out: ' + advChip(qs15.adv) : (!qs15.town && qs15.phase !== 'town' ? 'Press on' : 'Check the quest board');
            const isDone15 = x => {
              const mm = String(x || '').match(/^(?:Head out|Take the job):\s*(.+)$/i);
              if (!mm) return false;
              const title = mm[1].trim();
              if (active15 && exact15(qs15.adv, title)) return false;
              return finished15.some(j => exact15(j, title));
            };
            if (obj.options.some(isDone15)) {
              obj.options = obj.options.map(x => isDone15(x) ? replacement15 : x).filter((x, i, arr) => arr.indexOf(x) === i);
              if (b15cur && qs15.town && !qs15.combat && obj.options.length < 2 && !obj.options.includes('Look at the local map')) obj.options.push('Look at the local map');
            }
          }
        }
      /* Grok (Builder), 2026-12-24 (polish): stopped prepending "The danger in ... has come to a head" because stale
         danger clocks in app/clocks.js re-triggered it on later scenes (clocks.js cleanup listed for Claude). */
      if (!danger && st && st.qcTold && pick) { delete after[pick.key].qcTold; delete after[pick.key].qcHard; qcSave(after); }
    } catch (e) { /* never break a turn over the quest or clock extras */ }
    return obj;
  }

  /* Grok (Builder), 2026-12-29 (batch 6): keep names from earlier DM replies after the recent log moves on. */
  function npcNamesIn(t) {
    const out = [...String(t || '').matchAll(/\b([A-Z][a-z]+(?:[-'’][A-Za-z]+)?(?:[ \t]+[A-Z][a-z]+(?:[-'’][A-Za-z]+)?){1,2})\b/g)].map(m => m[1]);
    for (const m of String(t || '').matchAll(/\b(?:named|called)\s+([A-Z][a-z]+)\b/g)) out.push(m[1]);
    for (const m of String(t || '').matchAll(/\b([A-Z][a-z]+)\s+(?:says|said|asks|answers|replies|waves|nods|smiles|whispers|shouts|mutters|tells|offers)\b/g)) out.push(m[1]);
    return [...new Set(out)];
  }
  function npcHistoryKey(p) {
    const sec = String(p || '').split('PARTY:\n')[1] || '';
    return [...sec.split('\n\n')[0].matchAll(/^(.+?) \([^\n]*?, level \d+,/gm)].map(m => m[1].trim()).sort().join('|');
  }
  function npcHistory(p) {
    try { return (JSON.parse(localStorage.getItem('goc-tdm-npcs') || '{}')[npcHistoryKey(p)] || []); } catch (e) { return []; }
  }
  let LAST_ST = null;
  let PENDING_LEAD = ''; // Claude Duet, 2026-12-29: a line finishTable puts before this turn's narration (leaving town)
  let LAST_PROMPT = ''; // Grok (Builder), 2026-12-25: the turn's prompt, so finishTable can read the TIME line
  async function respond(prompt, tools) {
    LAST_PROMPT = String(prompt || ''); PENDING_LEAD = ''; globalThis.GOC_TDM_FIGHT = false; globalThis.GOC_TDM_KNOWN = false;
    if (/Write the epilogue/.test(prompt)) return { text: epilogue(prompt) };
    let obj;
    if (/Design a balanced party/.test(prompt)) obj = designParty(prompt);
    else if (/You are playing the adventuring party/.test(prompt)) obj = godParty(prompt);
    else if (/You are playing player characters/.test(prompt)) obj = tableParty(prompt);
    else if (/faction game master/.test(prompt)) obj = await factionTurn(prompt, tools);
    else if (/serve as a sub-god/.test(prompt)) obj = await subgod(prompt);
    else if (/shared world/.test(prompt) && /GOD MODE RULES|Dungeon Master for/.test(prompt)) obj = await godDM(prompt, tools);
    else if (/You are the Dungeon Master/.test(prompt)) { b7RestText = ''; obj = await tableDMQuestsClocks(prompt, tools); }
    else obj = { narration: 'The wind moves. Say what you do next.', options: ['Look around', 'Call out', 'Ready a weapon'], scene: 'the wastes', summary: 'The moment waits.' };
    if (obj && obj.favor === null) delete obj.favor;
    try { if (obj && /You are the Dungeon Master/.test(prompt)) b7TalkFix(obj, prompt); } catch (e) {}
    try { if (obj && typeof obj.narration === 'string') { const b8Before = obj.narration, b8WasTalk = !!obj.b7Talk; VL.begin(prompt, obj); obj.narration = VL.decorate(obj.narration, obj); if (obj.b7Talk) { obj.narration = b7DropWarm(obj.narration); delete obj.b7Talk; } try { if (/You are the Dungeon Master/.test(prompt)) b7ShopFix(obj); } catch (e) {} try { if (b7RestText && obj && typeof obj.narration === 'string') { const first = b7RestText.split('. ')[0]; const ix = obj.narration.indexOf(first); if (ix >= 0) obj.narration = obj.narration.slice(0, ix) + b7RestText; } } catch (e) {} b7RestText = ''; try { b8Finish(obj, b8Before, prompt, b8WasTalk); } catch (e) {} } } catch (e) {}
    try {
      if (obj && typeof obj.narration === 'string' && /You are the Dungeon Master/.test(prompt)) {
        const all = JSON.parse(localStorage.getItem('goc-tdm-npcs') || '{}');
        const k = npcHistoryKey(prompt);
        const prev = /Open this party's story|Open the campaign with this adventure:|Open the campaign in the starter town/.test(prompt) ? [] : (all[k] || []);
        const found = npcNamesIn(obj.narration);
        const merged = prev.filter(x => !found.includes(x)).concat(found);
        delete all[k]; all[k] = merged.slice(-80);
        const ks = Object.keys(all); if (ks.length > 16) delete all[ks[0]];
        localStorage.setItem('goc-tdm-npcs', JSON.stringify(all));
      }
    } catch (e) {} /* Grok (Builder), 2026-12-28: variety batch 1 */
    try {
      const A = (typeof window !== 'undefined' && window.GOC_ALIGN) || null;
      if (A && typeof A.read === 'function') {
        const log = (String(prompt).split(/RECENT (?:LOG|EVENTS):/)[1] || '');
        const lines = log.split('\n').map(x => x.trim()).filter(Boolean);
        let act = '';
        const humansA = new Set([...String(prompt).matchAll(/^([^(\n]+?)\s*\([^\n]*played by (?:the |a )?human\b/gmi)].map(m => m[1].trim()));
        for (let i = lines.length - 1; i >= 0; i--) {
          const m = lines[i].match(/^([^:]{1,40}): (.+)$/);
          if (!m || /^(DM|Dungeon Master|NOTE|ROLL|ACHIEVEMENT)$/i.test(m[1].trim())) continue;
          if (/\bd20\b|\d+d\d+/.test(m[2])) continue;
          /* Claude Duet, 2026-12-29 (testers 1 and 3): in a party the companions' lines come after the player's, so the last line
             was a companion's and the player's own cruel act ("kill the wounded scavenger for his boots") never counted. */
          if (humansA.size && !humansA.has(m[1].trim())) continue;
          act = m[2]; break;
        }
        if (!act) { const t = String(prompt).match(/THIS TURN THEY DO:\s*\n([^\n]+)/); if (t) act = t[1].replace(/^[^:]+:\s*/, ''); }
        if (act) {
          const r = A.read(act) || {};
          const clamp = v => Math.max(-2, Math.min(2, +v || 0));
          const ge = clamp(r.ge), lc = clamp(r.lc);
          const who = ((String(prompt).match(/^(.+?) \([^()]+, level \d+, [^)]+\) HP/m) || [])[1] || 'party').trim();
          let store = {};
          try { store = JSON.parse(localStorage.getItem('goc-tdm-align') || '{}') || {}; } catch (e) { store = {}; }
          const cur = store[who] || { ge: 0, lc: 0 };
          cur.ge = Math.max(-100, Math.min(100, cur.ge + ge));
          cur.lc = Math.max(-100, Math.min(100, cur.lc + lc));
          store[who] = cur;
          try { localStorage.setItem('goc-tdm-align', JSON.stringify(store)); } catch (e) {}
          /* Claude Duet, 2026-12-29 (Grok out): the typed deed goes through the page's own deed path (obj.deed -> heroDeed), so the
             Me tab and the "Alignment drifts" note show it. One deed per turn, the strongest hit. Skipped when the engine already set a
             deed this turn, or when it asked for a roll to attempt the deed (the roll's success sets the deed). */
          const KIND = { 'harm-victim': 'kill', atrocity: 'kill', enslave: 'slaver', 'harm-lawmen': 'assault', cruel: 'threat', rough: 'assault', theft: 'steal', swindle: 'con', deceive: 'con',
            betray: 'betray', desecrate: 'vandal', arson: 'arson', chaos: 'vandal', order: 'law', help: 'help', heal: 'help', give: 'help', mercy: 'mercy' };
          const hit = (r.hits || []).slice().sort((a, b) => (Math.abs(b.ge) + Math.abs(b.lc)) - (Math.abs(a.ge) + Math.abs(a.lc)))[0];
          let actor = '';
          for (let i = lines.length - 1; i >= 0 && !actor; i--) { const m = lines[i].match(/^([^:]{1,40}): (.+)$/); if (m && m[2] === act) actor = m[1].trim(); }
          const heroesIn = [...String(prompt).matchAll(/^(.+?) \([^()]+, level \d+, [^)]+\) HP/gm)].map(m => m[1].trim());
          const doer = heroesIn.includes(actor) ? actor : who;
          const dmTurn = /You are the Dungeon Master/.test(prompt) && !/shared world/.test(prompt); // not the companions' or a god's prompt
          if (dmTurn && hit && KIND[hit.rule] && obj && !obj.deed && !/tries something underhanded/.test(String(obj.summary || '')) && heroesIn.length) obj.deed = { who: doer, kind: KIND[hit.rule] };
        }
      }
    } catch (e) {}
    /* Grok (Builder), 2027-01-02 (batch 17): settle finished jobs once, when the party is back in town. */
    if (obj && /You are the Dungeon Master/.test(prompt) && typeof obj.narration === 'string') {
      const cur17 = b11Current ? b11Current() : null;
      const st17 = cur17 && cur17.live;
      if (st17 && Array.isArray(st17.pendingPay) && st17.pendingPay.length && st17.town && st17.phase === 'town' && !st17.combat &&
          !(obj.combatants && obj.combatants.length && !obj.endCombat)) {
        const pending17 = st17.pendingPay.slice();
        const party17 = cur17.chars || [];
        const standing17 = party17.filter(c => c && c.hp > 0 && !c.dead);
        for (const pay17 of pending17) {
          const original17 = standing17.find(c => c.name === pay17.who);
          const to17 = original17 || standing17[0] || party17.find(c => c && !c.dead);
          const who17 = to17 ? to17.name : pay17.who;
          obj.loot = (obj.loot || []).concat({ who: who17, item: pay17.pay + ' gp' });
          const title17 = String(pay17.job || 'the job').replace(/\s*\(levels?[^)]*\)/gi, '').trim();
          const old17 = 'The ' + pay17.pay + ' gp reward for it has already been paid.';
          if (pay17.job === st17.adv) obj.narration = obj.narration.replace(old17, 'The job is turned in.');
          const stale17 = 'The pay for ' + pay17.job + ' (' + pay17.pay + ' gp) was handed over when the job was done.';
          if (obj.narration.includes(stale17)) obj.narration = '';
          const payer17 = pay17.giver || 'The client';
          const verb17 = /(?:^|\s)(?:people|villagers|hunters|farmers|locals|merchants|elders)$/i.test(payer17) ? 'pay' : 'pays';
          obj.narration = (obj.narration.trim() + ' ' + payer17 + ' ' + verb17 + ' ' + pay17.pay + ' gp for ' + title17 + ' in ' + st17.town.name + ', and ' + who17 + ' takes the coin.').trim();
        }
        delete st17.pendingPay;
        const saved17 = loadStates();
        saved17[cur17.key] = Object.assign({}, saved17[cur17.key] || st17);
        delete saved17[cur17.key].pendingPay;
        // If the turn changed state without saving, keep the current town state as well.
        if (!saved17[cur17.key].town) saved17[cur17.key] = st17;
        saveStates(saved17[cur17.key] ? saved17 : saved17);
      }
    }
    // Grok (Builder), 2027-01-02 (batch 18): final cleanup of repeated combat sentences and spell roll prompts.
    if (obj && /You are the Dungeon Master/.test(prompt) && typeof obj.narration === 'string') {
      let t18 = obj.narration;
      const join18 = a => a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
      const extraRe18 = /([^.]+?) rolls \d+(?:, a natural 20,)? to hit, but there is nothing left standing to swing at\.\s*/g;
      const extraRolls18 = [...t18.matchAll(extraRe18)];
      if (extraRolls18.length > 1) {
        // The first match may include earlier sentences; require the speaker to be a known party member.
        const party18 = (b11Current && b11Current().names) || ((obj.chars || []).map(c => c && c.name));
        let combined18 = null;
        const known18 = party18.filter(Boolean).sort((a, b) => b.length - a.length);
        for (const firstName18 of known18) {
          const start18 = t18.indexOf(firstName18 + ' rolls ');
          if (start18 < 0) continue;
          let pos18 = start18;
          const found18 = [];
          while (pos18 < t18.length) {
            const who18 = known18.find(n => t18.startsWith(n + ' rolls ', pos18));
            if (!who18) break;
            const rest18 = t18.slice(pos18 + who18.length);
            const m18 = rest18.match(/^ rolls \d+(?:, a natural 20,)? to hit, but there is nothing left standing to swing at\.\s*/);
            if (!m18) break;
            found18.push(who18);
            pos18 += who18.length + m18[0].length;
          }
          if (found18.length > 1) { combined18 = { start18, pos18, found18 }; break; }
        }
        if (combined18) {
          const c18 = combined18;
          t18 = t18.slice(0, c18.start18) + join18(c18.found18) + ' hold back, because no foe is left standing. ' + t18.slice(c18.pos18);
        }
      }
      // Drop consecutive identical sentences only.
      t18 = t18.replace(/\b([A-Z][^.!?]{8,}[.!?])\s+\1(?=\s|$)/g, '$1');
      const cur18 = b11Current && b11Current();
      const pack18 = cur18 && cur18.live && cur18.live.combat && cur18.live.combat.pack;
      const foes18 = (Array.isArray(obj.combatants) ? obj.combatants : pack18 || []).map(m => m && m.name).filter(Boolean);
      if (foes18.length > 2) {
        const run18 = foes18.map(n => n + ' drops.').join(' ');
        if (t18.includes(run18)) t18 = t18.replace(run18, join18(foes18) + ' all drop.');
      } else {
        // A finished fight no longer has live combatants; group a run of numbered foes instead.
        const runRe18 = /(?:[A-Z][\w’'-]*(?:[ -][A-Z][\w’'-]*)* \d+ drops\.\s*){3,}/g;
        t18 = t18.replace(runRe18, run => {
          const ns = [...run.matchAll(/([A-Z][\w’'-]*(?:[ -][A-Z][\w’'-]*)* \d+) drops\./g)].map(m => m[1]);
          return join18(ns) + ' all drop.' + (/\s$/.test(run) ? ' ' : '');
        });
      }
      const spellPrompt18 = t18.match(/(?:^|[.!?]\s+)([^.!?]+?) prepares ([^.]+?)\./);
      if (spellPrompt18 && /Roll to hit\.\s*$/.test(t18)) {
        const sp18 = spellPrompt18[2].trim();
        const def18 = B15_DMG[sp18];
        const others18 = Array.isArray(obj.requests) && obj.requests.some(q => q && q.who !== spellPrompt18[1].trim());
        if (sp18 === 'Channel Divinity') t18 = t18.replace(/Roll to hit\.\s*$/, others18 ? 'Roll to resolve Channel Divinity and the other actions.' : 'Roll to resolve Channel Divinity.');
        else if ((def18 && def18[2]) || /^(Entangle|Hideous Laughter|Grease|Color Spray|Faerie Fire|Bane|Charm Person|Animal Friendship)$/.test(sp18)) {
          t18 = t18.replace(/Roll to hit\.\s*$/, others18 ? 'Roll for the spell and the other actions.' : 'Roll for the spell.');
        }
      }
      obj.narration = t18.trim();
    }
    // Grok (Builder), 2027-01-01 (batch 16): remove stray punctuation left at the start of a reply.
    if (obj && /You are the Dungeon Master/.test(prompt) && typeof obj.narration === 'string') obj.narration = obj.narration.replace(/^\s*(?:["”’']\s*[.,;:!?]+|[.,;:]+)\s*(?=\S)/, '');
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
  /* Public API for the page (Claude renders it; Grok owns the data and rules).
     starterTown(world, mode, areaId?) -> town; startTowns(world, mode) -> every starting area; useTown(world, mode, areaId); localMap(world, mode, party?) -> areas; areaFight(world, mode, areaId, party, {boss});
     travelLeg(world, mode, from, to, party) -> {rolls, encounter|null}; bossMapDrop(world, mode, areaId) -> hidden map;
     harvestSpot(spot, total) -> {ok, rows}; shopQuote(world, mode, text, 'buy'|'sell', qty); townRumor(world, mode).
     mode is CORE (Classic), ASC (Ascension) or DIVE (Dungeon Dive). */
  const vlNat = r => { if (!r) return 0; if (r.crit) return 20; if (r.fumble) return 1; const m = String(r.detail || '').match(/1d20\[(\d+)/); return m ? +m[1] : 0; };
  window.gocLines = VL; /* Grok (Builder), 2026-12-28: variety batch 1, for tests and counts */
  window.gocTown = { starterTown, startTowns, useTown, localMap, areaFight, travelLeg, bossMapDrop, harvestSpot, shopQuote, townRumor, normMode };
  window.gocTown.diveFloors = (world) => DIVE_FLOORS.map(f => f ? (normWorld(world) === 'P' ? f[1] : f[0]) : null); // Claude Duet, 2026-12-17 (world map): floor names for the Dive ladder
  /* Claude Duet, 2026-12-16 (leftover playtest bugs): the inventory's "Open it" on a loot box, cache or chest with no listed
     contents. rollHoard(world, cr) is the same hoard roll the Table DM uses; magicItem(world, 'weapon'|'wondrous', rarity) picks
     one book item of that rarity as an inventory line. */
  window.gocTown.rollHoard = (world, cr) => rollHoard(normWorld(world), cr, null);
  window.gocTown.magicItem = async (world, kind, rar) => {
    const cat = await catalog(normWorld(world));
    if (kind === 'gear') { const g = cat.gear && cat.gear.length ? pick(cat.gear) : null; return g ? itemLine({ name: g.name, stat: g.effect }, 'tech') : ''; }
    const src = ((cat.items[kind === 'weapon' ? 'weapon' : 'wondrous']) || {})[rar] || [];
    return src.length ? itemLine(pick(src), (rar === 'veryrare' ? 'very rare' : rar) + (kind === 'weapon' ? ' weapon' : '')) : '';
  };
  // end Claude Duet
  ['TG', 'PG'].forEach(k => { loadBook(k).catch(() => {}); });
  if (typeof GOC_BALANCE !== 'undefined' && GOC_BALANCE) {
    window.gocBalance = {
      xpOf, crNum, effCR, xpMult, encounterBudget, diveTilt, pickEncounter,
      bestiary, rollHoard, scaledSaveDC, catalog, lairFor, strikeCount, strikeExpr,
      attackBonus, saveBonus, prof, mod, numDice, an, withArticle, fixArticles, shortDesc, playerTitles, firstFightCap,
      geo, difficultyOf, MAP_BUDGET, partyOf, parseLootPiece, shopMatch, threshold, EASY_T, HARD_T, DEADLY_T, diveRoom
    };
  }
})();
