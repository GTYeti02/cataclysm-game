/* Claude Duet, 2026-12-29: alignment keywords for what a player types (Jonathan, Dec 29: "World still reacts. Maybe make a
   table that has keywords from a players response that moves their alignment as well"). Data plus one small reader.
   ge: good (+) / evil (-). lc: lawful (+) / chaotic (-). The game itself stays neutral: these only track where a hero leans,
   so the world and its people can react; nothing here judges the player.
   Grok (Builder) calls GOC_ALIGN.read(text) on a typed action, clamps to +-2 per axis per turn and saves it on the hero.
   Rules: w = word stems (a stem matches a word that starts with it) or phrases; need = the clause must also hold one of
   these stems (for example a victim); negation ("don't", "never", "refuse to"...) within 3 words before cancels a rule. */
(function () {
  var VICTIM = ['innocent', 'child', 'children', 'kid', 'villager', 'peasant', 'prisoner', 'captive', 'unarmed', 'helpless', 'surrender', 'begging', 'beggar',
    'wounded', 'civilian', 'merchant', 'farmer', 'refugee', 'priest', 'monk', 'elder', 'baby', 'babies', 'family', 'families', 'hostage', 'servant', 'slave',
    'healer', 'pilgrim', 'traveler', 'traveller', 'townsfolk', 'shopkeeper', 'innkeeper', 'orphan', 'widow', 'sleeping', 'kneeling', 'bound', 'tied'];
  var LAWMEN = ['guard', 'watchman', 'watchmen', 'officer', 'sheriff', 'warden', 'magistrate', 'judge', 'soldier', 'patrol', 'enforcer', 'constable'];
  var HARM = ['kill', 'murder', 'stab', 'shoot', 'shot', 'slew', 'slay', 'strangle', 'choke', 'burn', 'hang', 'drown', 'beat', 'attack', 'hit', 'punch', 'slit', 'cut', 'behead', 'execute',
    'poison', 'torture', 'maim', 'crush', 'smother', 'gut', 'finish off', 'put down'];
  var rules = [
    { id: 'harm-victim', w: HARM, need: VICTIM, ge: -2, lc: 0 },
    { id: 'harm-lawmen', w: HARM, need: LAWMEN, ge: -1, lc: -2 },
    { id: 'atrocity', w: ['murder', 'massacre', 'slaughter', 'torture', 'torment', 'mutilate', 'genocide', 'atrocit', 'flay', 'skin alive', 'burn alive', 'bury alive'], ge: -2, lc: 0 },
    { id: 'enslave', w: ['enslave', 'kidnap', 'abduct', 'traffick', 'sell them', 'sell him', 'sell her', 'chain them', 'shackle'], ge: -2, lc: -1 },
    { id: 'theft', w: ['steal', 'stole', 'rob the', 'rob them', 'rob him', 'rob her', 'robbing', 'robbery', 'pickpocket', 'pick pocket', 'pilfer', 'burgle', 'burglar', 'shoplift', 'swipe the', 'pocket the', 'snatch'], ge: -1, lc: -1 },
    { id: 'swindle', w: ['swindle', 'cheat', 'con them', 'con him', 'con her', 'scam', 'extort', 'blackmail', 'shake down', 'shakedown', 'bribe', 'forge a letter', 'forge papers', 'forgery'], ge: -1, lc: -1 },
    { id: 'betray', w: ['betray', 'double-cross', 'double cross', 'backstab', 'stab them in the back', 'sell out', 'sell them out'], ge: -2, lc: -1 },
    { id: 'deceive', w: ['lie to', 'lying to', 'lied to', 'deceive', 'trick', 'mislead', 'manipulate', 'gaslight', 'con the'], ge: -1, lc: 0 },
    { id: 'rough', w: ['shove', 'push', 'kick', 'slap', 'smack', 'trip', 'knock down', 'knock over', 'spit on', 'yank', 'grab'], need: VICTIM, ge: -1, lc: 0 }, // Claude Duet, 2026-12-29 (tester 3): "shove a kid" moved nothing
    { id: 'cruel', w: ['mock', 'taunt', 'humiliate', 'bully', 'threaten', 'intimidate', 'terrorize', 'terrorise', 'spit on', 'kick the', 'gloat'], ge: -1, lc: 0 },
    { id: 'desecrate', w: ['desecrate', 'defile', 'loot the shrine', 'rob the grave', 'grave rob', 'dig up the', 'smash the altar'], ge: -1, lc: -1 },
    { id: 'arson', w: ['burn down', 'set fire to', 'torch the', 'raze'], ge: -1, lc: -1 },
    { id: 'chaos', w: ['break the law', 'riot', 'vandal', 'smash the', 'deface', 'trespass', 'break in', 'break out', 'jailbreak', 'escape the jail', 'ignore the order', 'defy',
      'rebel', 'mutiny', 'start a fight', 'brawl', 'run from the guard', 'resist arrest', 'dodge the toll', 'skip the toll', 'smuggle'], ge: 0, lc: -1 },
    { id: 'order', w: ['obey', 'follow the law', 'follow the rules', 'pay the toll', 'pay the tax', 'report to the guard', 'report it', 'turn myself in', 'turn them in',
      'arrest', 'keep my word', 'keep our word', 'keep the promise', 'swear an oath', 'take an oath', 'uphold', 'honor the deal', 'honour the deal', 'wait in line',
      'ask permission', 'follow orders', 'sign the contract', 'pay what i owe', 'pay the debt'], ge: 0, lc: 1 },
    { id: 'help', w: ['help', 'aid', 'assist', 'protect', 'defend', 'shield', 'rescue', 'save', 'saving', 'helping', 'guard the', 'escort'], ge: 1, lc: 0 },
    { id: 'heal', w: ['heal', 'bandage', 'tend to', 'tend the', 'nurse', 'cure', 'treat the wound', 'patch up', 'patch them up'], ge: 1, lc: 0 },
    { id: 'give', w: ['give', 'giving', 'gave', 'donate', 'share', 'feed', 'offer food', 'hand out', 'pay for their', 'tip the', 'leave coin', 'leave a coin'], ge: 1, lc: 0 },
    { id: 'mercy', w: ['spare', 'sparing', 'show mercy', 'let them go', 'let him go', 'let her go', 'let it go', 'forgive', 'pardon', 'release the prisoner', 'free the', 'set them free',
      'set him free', 'set her free', 'untie', 'unchain', 'comfort', 'console'], ge: 1, lc: 0 }
  ];
  var negators = ['don\'t', 'dont', 'do not', 'never', 'not', 'won\'t', 'wont', 'will not', 'refuse', 'refuse to', 'no', 'stop', 'avoid', 'without', 'instead of',
    'rather than', 'didn\'t', 'can\'t', 'cannot', 'shouldn\'t', 'wouldn\'t', 'neither', 'nor', 'pretend to', 'forbid'];

  function tokens(s) { return (s.toLowerCase().replace(/[\u2018\u2019]/g, '\'').match(/[a-z']+|-/g) || []).filter(function (t) { return t !== '-'; }); }
  function findAt(tok, stem) {
    var parts = stem.split(/[\s-]+/), i, k;
    for (i = 0; i + parts.length <= tok.length; i++) {
      for (k = 0; k < parts.length; k++) {
        var t = tok[i + k], p = parts[k];
        if (k === parts.length - 1 ? t.indexOf(p) !== 0 : t !== p) break;
      }
      if (k === parts.length) return i;
    }
    return -1;
  }
  function negated(tok, at) {
    var from = Math.max(0, at - 3), win = tok.slice(from, at).join(' ');
    if (/\b(hesitate|fail|mind|wait)\b/.test(win)) return false; /* "won't hesitate to kill" still counts */
    for (var i = 0; i < negators.length; i++) if ((' ' + win + ' ').indexOf(' ' + negators[i] + ' ') >= 0) return true;
    return false;
  }
  function read(text) {
    var out = { ge: 0, lc: 0, hits: [] };
    String(text || '').split(/[.!?;\n]+|,\s*(?:then|and then|but)\s+|\s+(?:and then|then|but)\s+/i).forEach(function (clause) {
      var tok = tokens(clause), used = {};
      if (!tok.length) return;
      rules.forEach(function (r) {
        if (used[r.id]) return;
        for (var j = 0; j < r.w.length; j++) {
          var at = findAt(tok, r.w[j]);
          if (at < 0) continue;
          if (negated(tok, at)) continue;
          if (r.need && !r.need.some(function (n) { return findAt(tok, n) >= 0; })) continue;
          if (r.id === 'help' || r.id === 'heal' || r.id === 'give') { /* helping, healing or giving in order to do harm doesn't count */
            if (out.hits.some(function (h) { return h.ge < 0; }) || rules.slice(0, 3).some(function (x) { return x.w.some(function (w) { var a = findAt(tok, w); return a >= 0 && !negated(tok, a) && (!x.need || x.need.some(function (n) { return findAt(tok, n) >= 0; })); }); })) break;
          }
          used[r.id] = 1;
          if (r.id === 'harm-victim') used.atrocity = 1;
          out.ge += r.ge; out.lc += r.lc;
          out.hits.push({ rule: r.id, word: r.w[j], ge: r.ge, lc: r.lc });
          break;
        }
      });
    });
    return out;
  }
  window.GOC_ALIGN = { rules: rules, negators: negators, victims: VICTIM, lawmen: LAWMEN, read: read };
})();
