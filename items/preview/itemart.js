/* Claude Duet, 2026-12-23 (Jonathan: "I want every item to have a unique sprite" and "Do a full comb of the items to make
   sure the art matches and the descriptions match").
   app/itemart.js (Claude-owned): every item gets its own pixel icon. The item's main word picks a shape (about 80 shapes:
   bedroll, pot, jar, bell, lute, ring, amulet, mask, wand, crown...), what it's made of and its element colour it
   (iron, gold, jade, bone, leather; fire, frost, storm, venom, shadow, holy, blood, spirit) and its own name sets a small
   mark and gem colour, so no two items draw the same. Weapons, armour, potions and coins keep the game's own shapes and
   get the same colouring. Read by invPic/invIcon in index.html; nothing here changes play. */
(function () {
  'use strict';
  const W = window;
  /* 12 x 11 art. Letters: m/M material light/dark, a/A accent light/dark (the item's own colour), v element glow,
     plus the game's palette: n cream, h/H wood, b/B leather, s/S steel, g/Y gold, w white, r/R red, e/E green,
     c/C cyan, y yellow, k slate, G dark grey, p/P purple, o/O orange. */
  const A = {
    bedroll: ['            ', '            ', '   hhhhhhh  ', '  hbbbbbbbh ', ' hbmmmmmmmbh', ' hbmMMMMMmbh', ' hbmmmmmmmbh', '  hbbbbbbbh ', '   BBBBBBB  ', '  B   B   B ', '            '],
    blanket: ['            ', ' mmmmmmmmmm ', ' mAmmAmmAmm ', ' mmmmmmmmmm ', ' mmAmmAmmAm ', ' mmmmmmmmmm ', ' mAmmAmmAmm ', ' mmmmmmmmmm ', ' MMMMMMMMMM ', '  M  M  M   ', '            '],
    tent: ['            ', '     MM     ', '    MmmM    ', '   MmmmmM   ', '   MmBBmM   ', '  MmmBBmmM  ', '  MmBBBBmM  ', ' MmmBBBBmmM ', ' MMMBBBBMMM ', ' h        h ', '            '],
    pot: ['            ', '    GGGG    ', '   G    G   ', '  GmmmmmmG  ', ' GGmmmmmmGG ', '  mMmmmmMm  ', '  mMmmmmMm  ', '  mMMMMMMm  ', '   mmmmmm   ', '    vvvv    ', '   v vv v   '],
    pan: ['            ', '            ', '            ', ' mmmmmm     ', 'mMMMMMMm    ', 'mMmmmmMmhhhh', 'mMMMMMMm  hh', ' mmmmmm     ', '            ', '            ', '            '],
    jar: ['            ', '   hhhhhh   ', '   BBBBBB   ', '  wwwwwwww  ', ' w        w ', ' w aAAAAa  w', ' w aAvvAa  w', ' w aAAAAa  w', ' w        w ', '  wwwwwwww  ', '            '],
    bottle: ['     hh     ', '     ww     ', '     ww     ', '    w  w    ', '   w    w   ', '   waaaaw   ', '   wAAAAw   ', '   waaaaw   ', '   wAAAAw   ', '    wwww    ', '            '],
    cup: ['            ', '            ', '  mmmmmmm   ', '  maaaaam m ', '  mmmmmmmm m', '  mMmmmmMmm ', '  mMmmmmMm  ', '   mMMMMm   ', '    mmmm    ', '            ', '            '],
    goblet: ['            ', '  mmmmmmmm  ', '  maaaaaam  ', '  mMmmmmMm  ', '   mMmmMm   ', '    mmmm    ', '     mm     ', '     mm     ', '    MmmM    ', '   MMMMMM   ', '            '],
    bowl: ['            ', '            ', '            ', '  aaaaaaaa  ', ' mmmmmmmmmm ', ' mMmmmmmmMm ', '  mMmmmmMm  ', '   mMMMMm   ', '    mmmm    ', '            ', '            '],
    bell: ['     YY     ', '     mm     ', '    mmmm    ', '   mmmmmm   ', '   mMmmmm   ', '   mMmmmm   ', '  mMmmmmmm  ', ' mmmmmmmmmm ', ' MMMMMMMMMM ', '     aa     ', '            '],
    candle: ['     o      ', '     yo     ', '     y      ', '    nnnn    ', '    nwnn    ', '    nwnn    ', '    nnnn    ', '    nnnn    ', '   mmmmmm   ', '  MMMMMMMM  ', '            '],
    lantern: ['     MM     ', '    M  M    ', '   MMMMMM   ', '   M yy M   ', '   MyoyyM   ', '   MyvyyM   ', '   M yy M   ', '   MMMMMM   ', '    MMMM    ', '            ', '            '],
    hammer: ['            ', ' mmmmmm     ', ' mMMMMm     ', ' mmmmmm     ', '   hh       ', '    hh      ', '     hh     ', '      hh    ', '       hh   ', '        hH  ', '            '],
    crowbar: ['            ', '  mm        ', ' m  m       ', '     m      ', '      m     ', '       m    ', '        m   ', '         m  ', '         mm ', '        mm  ', '            '],
    shovel: ['          hh', '         hh ', '        hh  ', '       hh   ', '      hh    ', '   mmmh     ', '  mmmmm     ', ' mmMmmm     ', ' mMmmm      ', '  mm        ', '            '],
    pick: ['            ', '  mmmmmmm   ', ' mM  h  Mm  ', 'm    h    m ', '     h      ', '     h      ', '     h      ', '     h      ', '     h      ', '     H      ', '            '],
    saw: ['            ', '  hhh       ', ' h  hmmmmmmm', ' h  hmMMMMMm', '  hhhmmmmmmm', '     M M M M', '            ', '            ', '            ', '            ', '            '],
    needle: ['            ', '         m  ', '        m m ', '       m  m ', '      m  m  ', '     m  m   ', '    m  m    ', '   m mm     ', '  mm   aaa  ', ' m     a  a ', '        aa  '],
    lock: ['            ', '    mmmm    ', '   m    m   ', '   m    m   ', '  MMMMMMMM  ', '  MmmmmmmM  ', '  Mmm  mmM  ', '  Mmmm mmM  ', '  MmmmmmmM  ', '  MMMMMMMM  ', '            '],
    chest: ['            ', '   hhhhhh   ', '  hHHHHHHh  ', ' hhhhhhhhhh ', ' HmmmmmmmmH ', ' hhhhaahhhh ', ' hhhhaahhhh ', ' hhhhhhhhhh ', ' HmmmmmmmmH ', ' HHHHHHHHHH ', '            '],
    box: ['            ', '            ', '  mmmmmmmm  ', ' mMMMMMMMMm ', ' mmmmmmmmmm ', ' mmmaaammmm ', ' mmmmmmmmmm ', ' mmmmmmmmmm ', ' MMMMMMMMMM ', '            ', '            '],
    case: ['            ', '    mmmm    ', '    m  m    ', ' MMMMMMMMMM ', ' MmmmmmmmmM ', ' MmmmaammmM ', ' MMMMMMMMMM ', ' MmmmmmmmmM ', ' MmmmmmmmmM ', ' MMMMMMMMMM ', '            '],
    net: ['            ', ' m  m  m  m ', '  mm mm mm  ', ' m  m  m  m ', '  mm mm mm  ', ' m  m  m  m ', '  mm mm mm  ', ' m  m  m  m ', '  mm mm mm  ', ' m  m  m  m ', '            '],
    mirror: ['    mmmm    ', '   m wwc m  ', '  m wwcccm  ', '  m wcccc m ', '  m ccccc m ', '   m cccm   ', '    mmmm    ', '     hh     ', '     hh     ', '     hh     ', '     HH     '],
    lute: ['         hh ', '        hh  ', '       hh   ', '      hh    ', '   mmmh     ', '  mmmmmm    ', ' mmMMmmmm   ', ' mmMMmmmm   ', ' mmmmmmmm   ', '  mmmmmm    ', '   mmmm     '],
    harp: ['            ', '  mmmmmm    ', ' m s s s m  ', ' m s s s  m ', ' m s s s  m ', ' m s s s m  ', ' m s s s m  ', ' m s s m    ', ' m s m      ', ' mmmm       ', '            '],
    flute: ['            ', '          mm', '         mMm', '        mMm ', '       mam  ', '      mMm   ', '     mam    ', '    mMm     ', '   mam      ', '  mMm       ', '  mm        '],
    drum: ['            ', '  nnnnnnnn  ', ' nwwwwwwwwn ', ' mnnnnnnnnm ', ' maMaMaMaMm ', ' mMaMaMaMam ', ' maMaMaMaMm ', ' mMMMMMMMMm ', '  mmmmmmmm  ', '            ', '            '],
    horn: ['            ', '          mm', '        mmMm', '      mmMm  ', '    mmMm    ', '  mmMmm     ', ' aMmm       ', 'aaMm        ', 'aaa         ', ' a          ', '            '],
    dice: ['            ', '            ', '  wwwwww    ', '  w R  w    ', '  w  R wnnn ', '  wR   w  n ', '  wwwwww R n', '     n R  n ', '     n    n ', '     nnnnnn ', '            '],
    cards: ['            ', '   wwwww    ', '  wwwwwwwww ', '  wR  wR  w ', '  w R w R w ', '  w   w   w ', '  w  Rw  Rw ', '  wwwwwwwww ', '            ', '            ', '            '],
    ring: ['            ', '            ', '     aa     ', '    aAAa    ', '    mAAm    ', '   m    m   ', '  m      m  ', '  m      m  ', '   m    m   ', '    mmmm    ', '            '],
    amulet: ['   m    m   ', '   m    m   ', '    m  m    ', '    m  m    ', '     mm     ', '    mmmm    ', '   maaaam   ', '   maAAam   ', '   maaaam   ', '    mmmm    ', '            '],
    charm: ['     m      ', '     m      ', '     m      ', '    mmm     ', '   maaam    ', '  maAvAam   ', '   maaam    ', '    mmm     ', '     m      ', '            ', '            '],
    idol: ['            ', '    mmmm    ', '   mamamm   ', '   mmmmmm   ', '    mMMm    ', '   mmmmmm   ', '  mmMmmMmm  ', '   mmmmmm   ', '   mm  mm   ', '  MMMMMMMM  ', '            '],
    mask: ['            ', '  mmmmmmmm  ', ' mmmmmmmmmm ', ' mm  mm  mm ', ' mm  mm  mm ', ' mmmmmmmmmm ', ' mmmmAAmmmm ', '  mmmmmmmm  ', '   mMMMMm   ', '    mmmm    ', '            '],
    quill: ['          ww', '        wwwn', '       wwwn ', '      wwwn  ', '     wwwn   ', '    wwwn    ', '   wwn      ', '   n        ', '  n   AAA   ', ' n   AaaaA  ', '      AAA   '],
    brush: ['            ', '          hh', '         hh ', '        hh  ', '       hh   ', '      hh    ', '     mm     ', '    MMM     ', '   aaa      ', '  aa        ', ' a          '],
    hourglass: ['            ', '  mmmmmmmm  ', '   w    w   ', '   wyyyyw   ', '    wyyw    ', '     yy     ', '    w  w    ', '   w yy w   ', '   wyyyyw   ', '  mmmmmmmm  ', '            '],
    compass: ['            ', '    mmmm    ', '   mwwwwm   ', '  mww r wm  ', '  mw  r wm  ', '  mw  G wm  ', '  mw  s wm  ', '  mww s wm  ', '   mwwwwm   ', '    mmmm    ', '            '],
    spyglass: ['            ', '            ', '          aa', '        mmaa', '      mmMMm ', '    hhMMm   ', '  hhhhh     ', 'MMhhh       ', 'MM          ', '            ', '            '],
    lens: ['            ', '    mmmm    ', '   mcccwm   ', '  mcccccwm  ', '  mccccccm  ', '  mccccccm  ', '   mccccm   ', '    mmmmh   ', '        hh  ', '         hh ', '          H '],
    scales: ['     mm     ', ' mmmmmmmmmm ', ' m   mm   m ', ' m   mm   m ', 'mmm  mm  mmm', 'aaa  mm  aaa', '     mm     ', '     mm     ', '    mmmm    ', '   MMMMMM   ', '            '],
    bucket: ['            ', '   m    m   ', '    mmmm    ', '  hhhhhhhh  ', '  hccccccH  ', '  hhhhhhhH  ', '   hhhhhH   ', '   MMMMMM   ', '   hhhhhH   ', '    hhhH    ', '            '],
    incense: ['   v        ', '    v  v    ', '   v  v     ', '    v  v    ', '     mmmm   ', '    maaaam  ', '   mmmmmmmm ', '   mMMMMMMm ', '    mmmmmm  ', '   MMMMMMMM ', '            '],
    symbol: ['            ', '     aa     ', '     aa     ', '  aaaaaaaa  ', '  aaaaaaaa  ', '     aa     ', '     aa     ', '     aa     ', '     aa     ', '     AA     ', '            '],
    wand: ['          aa', '         avA', '        aAa ', '       hh   ', '      hh    ', '     hh     ', '    hh      ', '   hh       ', '  hh        ', ' HH         ', '            '],
    orb: ['            ', '    aaaa    ', '   awaaaA   ', '  awvaaaaA  ', '  aaaaaaaA  ', '  aaaaaaAA  ', '   aaaaAA   ', '    AAAA    ', '   mmmmmm   ', '  MMMMMMMM  ', '            '],
    rod: ['    a  a    ', '     aa     ', '    mmmm    ', '     mm     ', '     mm     ', '     mm     ', '     mm     ', '     mm     ', '     mm     ', '     MM     ', '            '],
    crown: ['            ', '            ', ' a   a   a  ', ' m  mam  m  ', ' mm mmm mm  ', ' mmmmmmmmm  ', ' mAmmAmmAm  ', ' mmmmmmmmm  ', ' MMMMMMMMM  ', '            ', '            '],
    circlet: ['            ', '            ', '            ', '     aa     ', '  mmmAAmmm  ', ' m        m ', ' m        m ', '  mmmmmmmm  ', '            ', '            ', '            '],
    helm: ['            ', '    mmmm    ', '   mmmmmm   ', '  mmmmmmmm  ', '  mMMmmMMm  ', '  m  mm  m  ', '  m  mm  m  ', '  mm mm mm  ', '  mm    mm  ', '            ', '            '],
    hat: ['            ', '            ', '    mmmm    ', '   mmmmmm   ', '   mmmmmm   ', '   aaaaaa   ', ' mmmmmmmmmm ', 'MMMMMMMMMMMM', '            ', '            ', '            '],
    gloves: ['            ', '  m m m     ', '  m m m m   ', '  m m m m   ', '  mmmmmmm   ', '  mmmmmmm m ', '  mmmmmmmmm ', '   mmmmmm   ', '   aaaaaa   ', '   MMMMMM   ', '            '],
    boots: ['            ', '   mmmm     ', '   mmmm     ', '   aaaa     ', '   mmmm     ', '   mmmm     ', '   mmmmm    ', '   mmmmmmm  ', '   mmmmmmmm ', '   MMMMMMMM ', '            '],
    robe: ['            ', '    m  m    ', '   mmaamm   ', '  mmmaammm  ', '  m mmmm m  ', '    mmmm    ', '    mmmm    ', '   mmmmmm   ', '   mmmmmm   ', '  MMMMMMMM  ', '            '],
    cloak: ['            ', '    mmmm    ', '   maaaam   ', '  mmmmmmmm  ', '  mmmmmmmm  ', ' mmmmmmmmmm ', ' mmmMmmMmmm ', ' mmmMmmMmmm ', ' mmMmmmmMmm ', ' MMM MM MMM ', '            '],
    goggles: ['            ', '            ', '            ', ' MMMMMMMMMM ', 'MMccMMMMccMM', 'MccwcMMcwccM', 'MccccMMccccM', ' MMMM  MMMM ', '            ', '            ', '            '],
    syringe: ['           m', '          m ', '         m  ', '       MmMm ', '      maaam ', '     maaam  ', '    maaam   ', '   MmmmM    ', '  m  M      ', ' m          ', '            '],
    wrench: ['            ', '  mm  mm    ', '  mm  mm    ', '  mmmmmm    ', '   mmmm     ', '    mm      ', '    mm      ', '    mm      ', '    mm      ', '   MMMM     ', '            '],
    battery: ['            ', '    MMMM    ', '   mmmmmm   ', '   maaaam   ', '   maaaam   ', '   mmmmmm   ', '   mvvvvm   ', '   mvvvvm   ', '   mvvvvm   ', '   MMMMMM   ', '            '],
    chip: ['            ', '  m m m m   ', ' GGGGGGGGG  ', 'mGeeeeeeeGm ', ' GeaaaeeeG  ', 'mGeaaaeyeGm ', ' GeeeeeeeG  ', 'mGeeeyeeeGm ', ' GGGGGGGGG  ', '  m m m m   ', '            '],
    drone: ['            ', ' mm      mm ', 'mmmm    mmmm', '  m  mm  m  ', '   mmmmmm   ', '   mMaaMm   ', '   mmmmmm   ', '    m  m    ', '   m    m   ', '            ', '            '],
    radio: ['        m   ', '        m   ', '        m   ', ' MMMMMMMMMM ', ' MmmmmmmmmM ', ' MGGGmaammM ', ' MGGGmaammM ', ' MGGGmmmmmM ', ' MmmmmmmmmM ', ' MMMMMMMMMM ', '            '],
    tablet: ['            ', '  MMMMMMMM  ', '  MccccccM  ', '  McwcaccM  ', '  MccccccM  ', '  MccaaccM  ', '  MccccccM  ', '  MccccccM  ', '  MMMMMMMM  ', '            ', '            '],
    grenade: ['     mm     ', '    MmmM m  ', '     mm  m  ', '   mmmmmm   ', '  mMmMmMmm  ', '  mmmmmmmm  ', '  mMmMmMmm  ', '  mmmmmmmm  ', '   mMmMmm   ', '    mmmm    ', '            '],
    bomb: ['        v   ', '       v    ', '      hh    ', '     mm     ', '   mmmmmm   ', '  mmwmmmmm  ', '  mwmmmmmm  ', '  mmmmmmmm  ', '  mmmmmmmm  ', '   mmmmmm   ', '            '],
    pill: ['            ', '            ', '     aaaa   ', '    aaaaaA  ', '   aaaaawA  ', '   wwwwwA   ', '  wwwwww    ', '  wwwwwM    ', '   MMMM     ', '            ', '            '],
    bandage: ['            ', '   nnnnn    ', '  nnwnnnn   ', ' nnnnnnnnn  ', ' nnnRnnnnn  ', ' nnRRRnnnn  ', ' nnnRnnnnn  ', '  nnnnnnnnn ', '   nnnnnnn  ', '        nn  ', '            '],
    salve: ['            ', '            ', '   mmmmmm   ', '  MMMMMMMM  ', '  aaaaaaaa  ', ' maaaaaaaam ', ' mAAAAAAAAm ', ' mmmmmmmmmm ', ' MMMMMMMMMM ', '            ', '            '],
    seal: ['            ', '    hhhh    ', '    hhhh    ', '     hh     ', '     hh     ', '   mmmmmm   ', '  mmmmmmmm  ', '  MMMMMMMM  ', '   aaaaaa   ', '            ', '            '],
    banner: [' h          ', ' hmmmmmmmm  ', ' hmaaaammm  ', ' hmaAAamm   ', ' hmaaaammm  ', ' hmmmmmmmm  ', ' hmmm mmm   ', ' hmm   mm   ', ' h          ', ' h          ', ' H          '],
    paper: ['            ', '  nnnnnnn   ', '  nRRRRRn   ', '  nnnnnnn   ', '  nRRnRRn   ', '  nnnnnnn   ', '  nRRRnnn   ', '  nnnnnnn   ', '  nnaaann   ', '  nnnnnnn   ', '            '],
    ticket: ['            ', '            ', ' nnnnnnnnnn ', ' n aa n RR  ', '  nnnn nnnn ', ' n aa n RR  ', ' nnnnnnnnnn ', '            ', '            ', '            ', '            '],
    pouch: ['            ', '    mm      ', '   m  m     ', '    aa      ', '   mmmmm    ', '  mmmmmmm   ', ' mmMmmmmmm  ', ' mmMmmmmmm  ', ' mmmmmmmmm  ', '  MMMMMMM   ', '            '],
    whip: ['            ', '  hh        ', '   hh       ', '    hm      ', '     m      ', '     m   mm ', '      m m  m', '      mm   m', '          m ', '        mm  ', '            '],
    rodfish: ['           m', '          hm', '         h m', '        h  m', '       h   m', '      h    m', '     h     m', '    h      a', '   h        ', '  H         ', '            '],
    trap: ['            ', '            ', '  m m m m   ', ' m m m m m  ', ' mmmmmmmmm  ', ' M       M  ', ' mmmmmmmmm  ', '  m m m m   ', '     aa     ', '            ', '            '],
    shell: ['            ', '            ', '     aa     ', '    amma    ', '   ammmma   ', '  ammMmmma  ', '  amMmmMma  ', ' ammmmmmmma ', ' aaaaaaaaaa ', '            ', '            '],
    pearl: ['            ', '            ', '            ', '    wwww    ', '   wnnnnw   ', '   wwnnnw   ', '   wnnnnw   ', '    wwww    ', '            ', '            ', '            '],
    fan: ['            ', '  a  a  a   ', ' amaammaam  ', ' mmmmmmmmm  ', '  mmmmmmm   ', '   mmmmm    ', '    mmm     ', '     h      ', '     h      ', '            ', '            '],
    comb: ['            ', '            ', '  mmmmmmmmm ', '  mMMMMMMMm ', '  m m m m m ', '  m m m m m ', '  m m m m m ', '            ', '            ', '            ', '            '],
    globe: ['            ', '    wwww    ', '   wcccww   ', '  wccmmccw  ', '  wcmMMmcw  ', '  wccmmccw  ', '   wccccw   ', '    wwww    ', '   hhhhhh   ', '  HHHHHHHH  ', '            '],
    toy: ['            ', '    mmmm    ', '   mAmmAm   ', '   mmmmmm   ', '   m aa m   ', '  mmmmmmmm  ', ' m mmmmmm m ', '   mmmmmm   ', '   mm  mm   ', '   MM  MM   ', '            '],
    sock: ['            ', '   mmmm     ', '   aaaa     ', '   mmmm     ', '   mmmm     ', '   mmmm     ', '   mmmmm    ', '   mmmmmmm  ', '    mmmmmm  ', '     MMMM   ', '            '],
    photo: ['            ', ' nnnnnnnnnn ', ' nccccccccn ', ' ncccyyyccn ', ' ncecccccen ', ' neeeceeeen ', ' nEEEEEEEEn ', ' nnnnnnnnnn ', '            ', '            ', '            '],
    coupon: ['            ', ' nnnnnnnnnn ', ' n R  RR  n ', ' n   R    n ', ' n RR   R n ', ' n        n ', ' n aaaaaa n ', ' nnnnnnnnnn ', '            ', '            ', '            '],
    gourd: ['     hh     ', '     mm     ', '    mmmm    ', '    mMMm    ', '     mm     ', '   mmmmmm   ', '  mmmmmmmm  ', '  mMmmmmmm  ', '  mmmmmmmm  ', '   mmmmmm   ', '            '],
    plank: ['            ', '            ', '            ', ' hhhhhhhhhh ', ' hHhhhhhhHh ', ' hhhhhHhhhh ', ' HHHHHHHHHH ', ' hhhhhhhhhh ', ' hhHhhhhhhh ', ' HHHHHHHHHH ', '            '],
    coil: ['            ', '            ', '   mmmmmm   ', '  m mmmm m  ', ' m m    m m ', ' m m aa m m ', ' m m    m m ', '  m mmmm m  ', '   mmmmmm   ', '            ', '            '],
    cog: ['            ', '     mm     ', '  m mmmm m  ', '   mmmmmm   ', ' mmmm  mmmm ', ' mmm aa mmm ', ' mmmm  mmmm ', '   mmmmmm   ', '  m mmmm m  ', '     mm     ', '            '],
    capsule: ['            ', '    mmmm    ', '   mvvvvm   ', '   mvvvvm   ', '   mmmmmm   ', '   maaaam   ', '   mmmmmm   ', '   mvvvvm   ', '   mvvvvm   ', '    mmmm    ', '            '],
    gauntlet: ['            ', '   mm mm    ', '  mmm mmm   ', '  mmmmmmmm  ', '  mmmmmmmmm ', '  MmmmmmmM  ', '  MMMMMMMM  ', '   aaaaaa   ', '   mmmmmm   ', '   MMMMMM   ', '            '],
    shard: ['            ', '     a      ', '    aA      ', '    aAa     ', '   aaAa     ', '   aAAaa    ', '  aaAAAa    ', '  aAAAAaa   ', '   aaaaa    ', '            ', '            '],
    core: ['            ', '    MMMM    ', '   MvvvvM   ', '  MvaaaavM  ', '  MvawwavM  ', '  MvaaaavM  ', '   MvvvvM   ', '    MMMM    ', '            ', '            ', '            '],
    egg2: ['            ', '     mm     ', '    mmmm    ', '   mmaamm   ', '   mmmmmm   ', '  mmmmaamm  ', '  maammmmm  ', '  mmmmmmmm  ', '   mmmmmm   ', '    MMMM    ', '            ']
  };

  /* the item's main word picks its shape; first match wins, the head noun is tried before the whole name */
  const RULES = [
    ['bedroll', /\bbed ?rolls?\b|\bsleeping (bag|roll|mat)\b/], ['blanket', /\b(blankets?|quilts?|rugs?|mats?|bolt of cloth|tapestr(y|ies))\b/], ['tent', /\btents?\b|\bshelter\b|\btarp\b/],
    ['pot', /\b(pots?|cauldrons?|kettles?|cook'?s utensils|cooking|cookware|mess kit|stew|broth|soup|hotpot)\b/], ['pan', /\b(pans?|skillets?|griddle|wok)\b/],
    ['jar', /\b(jars?|urns?|canisters?|tins? of|preserves)\b/], ['bottle', /\b(bottles?|flasks? of oil|oil flask|ink bottle|decanter|carafe|wine|ale|liquor|whisk(e)?y|spirits)\b/],
    ['goblet', /\b(goblets?|chalices?|grails?)\b/], ['cup', /\b(cups?|mugs?|tankards?|teacups?|tea set|teapot)\b/], ['bowl', /\b(bowls?|begging bowl|alms bowl|alms box)\b/],
    ['bell', /\b(bells?|chimes?|gongs?)\b/], ['candle', /\bcandles?\b/], ['lantern', /\b(lanterns?|lamps?)\b/],
    ['hammer', /\b(hammers?|mallets?|smith'?s tools)\b/], ['crowbar', /\b(crowbars?|pry ?bars?)\b/], ['shovel', /\b(shovels?|spades?|trowels?)\b/], ['pick', /\b(picks?|pickaxes?|mattock)\b/],
    ['saw', /\b(saws?|carpenter'?s tools|woodcarver'?s tools)\b/], ['needle', /\b(needles?|sewing|weaver'?s tools|tailor)\b/], ['lock', /\b(locks?|padlocks?|manacles?|shackles?|thieves'? tools|lockpicks?)\b/],
    ['chest', /\b(chests?|coffers?|strongbox|treasure box)\b/], ['case', /\b(cases?|kits?|toolbox|med ?kit|first aid|tool ?belt)\b/], ['box', /\b(box(es)?|crates?|caskets?|reliquary|puzzle)\b/],
    ['net', /\bnets?\b|\bwebbing\b/], ['mirror', /\bmirrors?\b/], ['lute', /\b(lutes?|guitars?|lyres?|fiddles?|violins?|erhu|pipa|zither|guqin|banjo|instrument|bagpipes?)\b/], ['harp', /\bharps?\b/],
    ['flute', /\b(flutes?|pipes? of|panpipes?|recorders?|ocarina|xiao|dizi)\b/], ['drum', /\b(drums?|tambourines?)\b/], ['horn', /\b(horns?|warhorn|bugle|trumpets?|conch)\b/],
    ['dice', /\b(dice|die|bones set|knucklebones)\b/], ['cards', /\b(cards?|deck|playing|tarot)\b/], ['ring', /\b(rings?|bands? of|signet)\b/],
    ['amulet', /\b(amulets?|necklaces?|pendants?|lockets?|chokers?|beads|rosary|torcs?|collars?)\b/], ['charm', /\b(charms?|talismans?|tokens?|keepsakes?|trinkets?|fetish|totems?|wards?|sigils?|runes?|emblems?)\b/],
    ['idol', /\b(idols?|statues?|statuettes?|figurines?|effig(y|ies)|dolls?|carvings?|busts?)\b/], ['mask', /\b(masks?|visors?)\b/], ['quill', /\b(quills?|pens?|ink\b|ink pen|calligrapher)\b/], ['brush', /\b(brush(es)?|paint|painter'?s|glowpaint)\b/],
    ['hourglass', /\b(hourglass|timers?|sand ?clock)\b/], ['compass', /\b(compass(es)?|astrolabe|clocks?|watch(es)?|pocket ?watch|dials?)\b/], ['spyglass', /\b(spyglass|telescopes?|binoculars?|periscope)\b/],
    ['lens', /\b(lens(es)?|magnifying|monocles?|scopes?)\b/], ['scales', /\b(scales of|balance|merchant'?s scale|weights)\b/], ['bucket', /\b(buckets?|pails?|barrels?|kegs?|casks?)\b/],
    ['incense', /\b(incense|censers?|braziers?|joss)\b/], ['symbol', /\b(holy symbol|symbol|crucifix|ankh|prayer beads)\b/], ['wand', /\b(wands?|batons?)\b/], ['orb', /\b(orbs?|crystal balls?|spheres?|globe of)\b/],
    ['rod', /\b(rods?|scepters?|sceptres?|maces? of office)\b/], ['crown', /\b(crowns?|tiaras?)\b/], ['circlet', /\b(circlets?|diadems?|headbands?|halos?)\b/],
    ['helm', /\b(helms?|helmets?|hardhats?|skullcaps?)\b/], ['hat', /\b(hats?|caps?|hoods?|bonnets?|turbans?|kasa)\b/], ['gauntlet', /\b(gauntlets?|knuckles|knuckledusters?|cestus|bracers?|vambraces?|claws? of|fists?)\b/],
    ['gloves', /\b(gloves?|mitts?|mittens?|wraps)\b/], ['boots', /\b(boots?|shoes?|sandals?|slippers?|greaves)\b/], ['sock', /\bsocks?\b/], ['robe', /\b(robes?|vestments?|gowns?|kimonos?|hanfu|tunics?|clothes|clothing|outfit|uniform|garb|jumpsuit|coveralls?)\b/],
    ['cloak', /\b(cloaks?|capes?|mantles?|ponchos?|coats?|jackets?|shawls?|scarves|scarf|raincoat|vest)\b/], ['goggles', /\b(goggles|spectacles|glasses|eyepatch|eyepiece)\b/],
    ['syringe', /\b(syringes?|stim(-| )?packs?|injectors?|hypo|auto-?injector|needle gun)\b/], ['wrench', /\b(wrench(es)?|spanners?|pliers|tinker'?s tools|multitool|screwdriver)\b/],
    ['battery', /\b(batter(y|ies)|fuel cells?|power cells?|cells?\b|charged|capacitors?|power coupling|generator)\b/], ['chip', /\b(chips?|circuit|boards?|processors?|data ?(spike|drive|stick)|memory|code shard|ai core)\b/],
    ['drone', /\b(drones?|bots?|robots?|automatons?)\b/], ['radio', /\b(radios?|walkie|transceivers?|scanners?|detectors?|geiger|speakers?)\b/], ['tablet', /\b(tablets? computer|screens?|terminals?|datapads?|pads?\b|phones?|monitors?|consoles?)\b/],
    ['grenade', /\b(grenades?|frag|flashbangs?|smoke can)\b/], ['bomb', /\b(bombs?|explosives?|dynamite|charges?|powder keg|firecrackers?|fireworks?)\b/],
    ['pill', /\b(pills?|tablets?|lozenges?|capsules?|pellets?|elixir pill|dan\b)\b/], ['bandage', /\b(bandages?|gauze|splints?|wrappings?)\b/], ['salve', /\b(salves?|ointments?|balms?|paste|poultices?|creams?|unguents?)\b/],
    ['seal', /\b(seals? of|stamps?|signets?|chops?|wax seal)\b/], ['banner', /\b(banners?|flags?|pennants?|standards?)\b/], ['paper', /\b(talisman paper|papers?|parchment|letters?|notes?|deeds?|contracts?|writs?|warrants?|scrolls?)\b/],
    ['ticket', /\b(tickets?|pass(es)?|tokens? of passage|ids?\b|id card|keycards?|vouchers?)\b/], ['coupon', /\b(coupons?|receipts?|bills?|banknotes?|cash)\b/], ['pouch', /\b(pouch(es)?|purses?|wallets?|satchels?)\b/],
    ['whip', /\b(whips?|lash(es)?|chains? whip)\b/], ['rodfish', /\b(fishing|rod and line|fishing pole)\b/], ['trap', /\b(traps?|snares?|bear trap|jaws)\b/], ['shell', /\b(shells?|conchs?)\b/], ['pearl', /\b(pearls?|beads? of)\b/],
    ['fan', /\bfans?\b/], ['comb', /\bcombs?\b/], ['globe', /\b(snow globe|globes?|terrariums?)\b/], ['toy', /\b(toys?|teddy|plush|puppets?|action figure|music box|wind-up)\b/],
    ['photo', /\b(photos?|photographs?|pictures?|postcards?|portraits?|paintings?)\b/], ['gourd', /\b(gourds?|calabash)\b/], ['plank', /\b(planks?|boards?|lumber|timber)\b/],
    ['coil', /\b(coils?|spools?|wire|cable|springs?)\b/], ['cog', /\b(cogs?|gears?|sprockets?|servos?|motors?|engines?|turbines?)\b/], ['capsule', /\b(canisters? of gas|gas canister|vials? of|ampoules?|cartridges? of)\b/],
    ['shard', /\b(shards?|splinters?|fragments?|slivers?)\b/], ['core', /\b(cores?|hearts? of|reactor|fusion)\b/], ['egg2', /\b(egg sacs?|cocoons?|pods?)\b/]
  ];

  /* what it's made of: [regex, light, dark] */
  const MAT = [
    [/\bgold(en)?\b|\bgilded\b/, '#facc15', '#a16207'], [/\bsilver(ed)?\b|\bmithril\b|\bplatinum\b/, '#e5e7eb', '#94a3b8'], [/\bcopper\b|\bbronze\b|\bbrass\b/, '#e8955a', '#9a4f1c'],
    [/\bjade\b/, '#6ee7b7', '#047857'], [/\bbone\b|\bivory\b|\bskull\b/, '#f5f0dc', '#b8a98a'], [/\bobsidian\b|\bonyx\b|\bnight\b|\bblack\b/, '#4b5563', '#111827'],
    [/\bcrystal\b|\bglass\b|\bice\b|\bfrost\b|\brime\b|\bsnow\b/, '#bae6fd', '#38bdf8'], [/\bwood(en)?\b|\bbamboo\b|\boak\b|\bdeadwood\b|\bhardwood\b|\broot\b/, '#c08a5a', '#8b5a2b'],
    [/\bleather\b|\bhide\b|\bfur\b|\bpelt\b|\bsinew\b/, '#a16207', '#713f12'], [/\bsilk\b|\bcloth\b|\bcotton\b|\blinen\b|\bwool\b/, '#e9d5ff', '#a78bfa'],
    [/\bscrap\b|\brust(ed|y)?\b|\bcorroded\b|\bjunk\b/, '#b45309', '#78350f'], [/\bchrome\b|\bsteel\b|\biron\b|\bmetal\b|\btitanium\b|\balloy\b/, '#cbd5e1', '#64748b'],
    [/\bplastic\b|\brubber\b|\bneon\b/, '#f472b6', '#be185d'], [/\bpaper\b|\bparchment\b/, '#fef3c7', '#d6b98c'], [/\bclay\b|\bceramic\b|\bporcelain\b|\bstone\b/, '#d6d3d1', '#78716c']
  ];
  /* element glow and second colour: [regex, glow, accent light, accent dark] */
  const EL = [
    [/\bfire\b|\bflame\b|\bember\b|\binfernal\b|\bblaze\b|\bburn|\bmagma\b|\blava\b|\bsun\b|\bphoenix\b|\bcinnabar\b/, '#fb923c', '#f97316', '#9a3412'],
    [/\bfrost\b|\bice\b|\brime\b|\bsnow\b|\bwinter\b|\bcold\b|\bglacier\b/, '#a5f3fc', '#38bdf8', '#0369a1'],
    [/\bstorm\b|\bthunder\b|\blightning\b|\bstatic\b|\bspark\b|\bvolt\b|\bshock\b|\belectric\b|\bcharged\b/, '#fde047', '#facc15', '#a16207'],
    [/\bvenom\b|\bpoison\b|\btoxi|\bacid\b|\bplague\b|\brot\b|\bblight\b|\brad\b|\bgamma\b|\bmutant\b|\bchem\b/, '#a3e635', '#65a30d', '#365314'],
    [/\bshadow\b|\bgloom\b|\bvoid\b|\bdark\b|\bnight\b|\bghost\b|\bshade\b|\bdusk\b|\bcursed?\b|\bdemon\b/, '#c084fc', '#8b5cf6', '#4c1d95'],
    [/\bholy\b|\bradiant\b|\bsacred\b|\bdivine\b|\bdawn\b|\bblessed\b|\bcelestial\b|\bheaven/, '#fef9c3', '#fde047', '#ca8a04'],
    [/\bblood\b|\bcrimson\b|\bheart\b|\bred\b|\bvampir/, '#f87171', '#dc2626', '#7f1d1d'],
    [/\bspirit\b|\bqi\b|\bsoul\b|\bmoon\b|\bjade\b|\bdream\b|\bstar\b/, '#99f6e4', '#2dd4bf', '#0f766e'],
    [/\bwater\b|\btide\b|\bsea\b|\bocean\b|\brain\b|\briver\b/, '#93c5fd', '#3b82f6', '#1e3a8a']
  ];
  Object.assign(A, {"greatsword": ["          mm", "         mMm", "        mMm ", "       mMm  ", "      mMm   ", "     mMm    ", "  g mMm     ", "   gMm      ", "   hgg      ", "  hh  g     ", " HH         "], "shortsword": ["            ", "            ", "         mm ", "        mMm ", "       mMm  ", "      mMm   ", "   g mMm    ", "    gMm     ", "    hgg     ", "   hh       ", "  HH        "], "rapier": ["           m", "          m ", "         m  ", "        m   ", "       m    ", "      m     ", "   gggm     ", "   g hg     ", "   ggh      ", "    h       ", "   H        "], "scimitar": ["            ", "      mmm   ", "        mm  ", "         mm ", "         mM ", "        mM  ", "   g  mMm   ", "    gmM     ", "    hgg     ", "   hh       ", "  HH        "], "katana": ["          m ", "         mm ", "        mM  ", "       mM   ", "      mM    ", "     mM     ", "    aaa     ", "    hh      ", "   ah       ", "  hh        ", " H          "], "cleaver": ["            ", "  mmmmmm    ", "  mMMMMMm   ", "  mmmmmmm   ", "   mmmmmm   ", "     mmmhh  ", "        hh  ", "         hh ", "          H ", "            ", "            "], "greataxe": ["  mmm  mmm  ", " mMMm  mMMm ", " mMMmhhmMMm ", " mMMm hmMMm ", "  mmm hmmm  ", "      h     ", "      h     ", "      h     ", "      h     ", "      h     ", "      H     "], "hatchet": ["            ", "            ", "   mmm      ", "  mMMmhh    ", "  mMMm hh   ", "   mmm  hh  ", "         hh ", "          hh", "           H", "            ", "            "], "warhammer": ["            ", "  mmmmmmm   ", "  mMMMMMmm  ", "  mmmmmmm   ", "     hh     ", "     hh     ", "     hh     ", "     hh     ", "     hh     ", "     aa     ", "     HH     "], "maul": [" mmmmmmmm   ", " mMMMMMMm   ", " mMMMMMMm   ", " mmmmmmmm   ", "    hh      ", "    hh      ", "    hh      ", "    hh      ", "    hh      ", "    hh      ", "    HH      "], "flail": ["            ", "  m m m     ", "   mmm      ", "  mmMmm     ", "   mmm  m   ", "    m  m    ", "     mm     ", "     hh     ", "     hh     ", "     hh     ", "     HH     "], "club": ["            ", "    hhhh    ", "   hhHhhh   ", "   hhhhHh   ", "    hhhh    ", "     hh     ", "     hh     ", "     hh     ", "     hh     ", "     HH     ", "            "], "trident": ["  m  m  m   ", "  m  m  m   ", "  mmmmmmm   ", "     m      ", "     h      ", "     h      ", "     h      ", "     h      ", "     h      ", "     h      ", "     H      "], "halberd": ["     m      ", "     mmmm   ", "    mmMMMm  ", "     mmmm   ", "  mm h      ", "     h      ", "     h      ", "     h      ", "     h      ", "     h      ", "     H      "], "javelin": ["           m", "          mm", "         h  ", "        h   ", "       h    ", "      h     ", "     h      ", "    h       ", "   h        ", "  a         ", " a          "], "knife": ["            ", "            ", "            ", "       mm   ", "      mMm   ", "     mMm    ", "    mMm     ", "   hgm      ", "  hh        ", " HH         ", "            "], "dart": ["            ", "           m", "          mm", "         m  ", "        m   ", "       m    ", "      m     ", "    aa      ", "   aaa      ", "  aa        ", "            "], "crossbow": ["            ", " mmmmmmmmmm ", "m    h     m", "     h      ", "   aahaa    ", "     h      ", "     h      ", "     hh     ", "     hhh    ", "     HH     ", "            "], "chainmail": ["            ", "  mm    mm  ", " mmmmmmmmmm ", " mMmMmMmMmm ", " mmMmMmMmMm ", " mMmMmMmMmm ", " mmMmMmMmMm ", "  mMmMmMmm  ", "  mmMmMmMm  ", "  MMMMMMMM  ", "            "], "plate": ["            ", "  mm    mm  ", " mmmmmmmmmm ", " mmmmmmmmmm ", " mMmmmmmmMm ", " mMmmaammMm ", " mmMmmmmMmm ", "  mmmmmmmm  ", "  mMmmmmMm  ", "  MMMMMMMM  ", "            "], "leatherarmor": ["            ", "  bb    bb  ", " bbbbbbbbbb ", " bbBbbbbBbb ", " bbbbbbbbbb ", " bbbaaabbbb ", " bbbbbbbbbb ", "  bBbbbbBb  ", "  bbbbbbbb  ", "  BBBBBBBB  ", "            "], "scalemail": ["            ", "  mm    mm  ", " mmmmmmmmmm ", " mMmmMmmMmm ", " mmMmmMmmMm ", " mMmmMmmMmm ", " mmMmmMmmMm ", "  mMmmMmmm  ", "  mmMmmMmm  ", "  MMMMMMMM  ", "            "], "breastplate": ["            ", "            ", "  mmmmmmmm  ", " mmmmmmmmmm ", " mMmmmmmmMm ", " mmMmaaMmmm ", " mmmMmmMmmm ", "  mmmmmmmm  ", "   mmmmmm   ", "            ", "            "]});
  Object.assign(A, {"talisman": ["            ", "   nnnnnn   ", "   nRRRRn   ", "   nnRnnn   ", "   nRRRRn   ", "   nnRnnn   ", "   nRnRnn   ", "   nRRRRn   ", "   nnnnnn   ", "    a  a    ", "    a  a    "], "skewer": ["            ", "           h", "          h ", "    mmm  h  ", "   mMMMmh   ", "    mmmh    ", "   mmmh     ", "  mMMMm     ", "   mmm      ", "  h         ", " h          "], "bun": ["            ", "            ", "     aa     ", "   mmmmmm   ", "  mmmmmmmm  ", " mmmMmmMmmm ", " mmmmmmmmmm ", " MMMMMMMMMM ", "  wwwwwwww  ", "            ", "            "], "sling": ["            ", " h        h ", "  h      h  ", "   h    h   ", "    hhhh    ", "    mmmm    ", "   mMMMMm   ", "    mmmm    ", "            ", "            ", "            "], "cart": ["            ", "            ", "      a     ", "  mmmmmmmm  ", " mmmmmmmmmm ", " mMmmmmmmMm ", " mmmmmmmmmm ", "  GG    GG  ", " GkkG  GkkG ", "  GG    GG  ", "            "], "bike": ["            ", "       mm   ", "  mmmmmm    ", "   m   m    ", "  m     m   ", " GGG   GGG  ", "G k G G k G ", "G   G G   G ", " GGG   GGG  ", "            ", "            "], "boat": ["            ", "     h      ", "     haa    ", "     haaa   ", "     haaaa  ", "     h      ", "mmmmmmmmmmmm", " mMMMMMMMMm ", "  mmmmmmmm  ", "  cc  cc  cc", "            "], "wing": ["            ", " m          ", " mm         ", " mam        ", " mmam  mm   ", " mmmamm mm  ", " mmmmamm m  ", "  mmmmmam   ", "   mmmmmm   ", "     MMM    ", "            "], "powder": ["            ", "            ", "            ", "     aa     ", "    aaAa    ", "   aaAaaa   ", "  aaAaaAaa  ", " aaaaaaaaaa ", " mmmmmmmmmm ", " MMMMMMMMMM ", "            "], "lighter": ["     v      ", "    vov     ", "     v      ", "   mmmm     ", "   mMMm     ", "   mmmmmm   ", "   maaaam   ", "   maaaam   ", "   maaaam   ", "   mmmmmm   ", "            "], "flashlight": ["            ", "            ", "yy          ", "yyymm       ", " yymMmmmmmm ", "yyymMmmaamm ", "yy mmmmmmmm ", "            ", "            ", "            ", "            "], "spraycan": ["    G       ", "   GaG      ", "    mm      ", "   mmmm     ", "   maam     ", "   mAAm     ", "   maam     ", "   mAAm     ", "   mmmm     ", "   MMMM     ", "            "], "sickle": ["            ", "   mmmm     ", "  m    m    ", "       m    ", "       m    ", "      m     ", "     mh     ", "       h    ", "        h   ", "         h  ", "          H "], "headphones": ["            ", "   mmmmmm   ", "  m      m  ", " m        m ", " m        m ", "MMM      MMM", "MaM      MaM", "MaM      MaM", "MMM      MMM", "            ", "            "], "tank": ["     mm     ", "    mMMm    ", "   mmmmmm   ", "   maaaam   ", "   mAAAAm   ", "   maaaam   ", "   mAAAAm   ", "   maaaam   ", "   mmmmmm   ", "   MMMMMM   ", "            "], "antenna": ["     a      ", "    aaa     ", "     m      ", "   m m m    ", "    mmm     ", "     m      ", "     m      ", "     m      ", "    mmm     ", "   MMMMM    ", "            "], "kite": ["     m      ", "    mam     ", "   maaam    ", "  maaaaam   ", "   maaam    ", "    mam     ", "     m      ", "      h     ", "     h      ", "      h     ", "            "], "wristwatch": ["    mmmm    ", "    mmmm    ", "   MMMMMM   ", "  Mwwwwww M ", "  Mww r wwM ", "  Mwww rwwM ", "  Mwwwwww M ", "   MMMMMM   ", "    mmmm    ", "    mmmm    ", "            "], "sheet": ["            ", "            ", " mmmmmmmmm  ", " mMmmmmmmmm ", " mmmmmmmMmm ", " mmmMmmmmmm ", " mmmmmmmmmm ", "  mmmmmMmmm ", "   MMMMMMMM ", "            ", "            "]}); A.pump = A.tank;
  RULES.unshift(['drone', /\b(cameras?|camcorders?)\b/], ['brush', /\bbrooms?\b/], ['radio', /\b(counters?|geiger|scanners?|detectors?)\b/], ['tablet', /\b(slates?)\b/], ['pot', /^(furnaces?|crucibles?)$/], ['mask', /\b(beards?|mustaches?|moustaches?|wigs?)\b/], ['paper', /\bclipboards?\b/], ['jar', /^tins?$/], ['pouch', /\bsacks?\b/]);
  RULES.unshift(['talisman', /\b(talismans?|ofuda|paper charms?)\b/], ['skewer', /\b(skewers?|kebabs?|jerky stick)\b/], ['bun', /\b(buns?|dumplings?|pancakes?|rice cakes?|cakes?|pies?|breads?|biscuits?|snacks?|mooncakes?)\b/],
    ['cup', /\b(tea|coffee|soup)\b/], ['bottle', /\b(soda|cocktail|drink|wine|ale|sake|ichor|essence|bile|venom sac|tincture|acid|alchemist'?s fire|basic poison|antitoxin|oil)\b/],
    ['sling', /\bslings?\b/], ['case', /\b(briefcases?|supplies|safe room|kits?)\b/], ['pill', /\b(painkillers?|aspirin|meds)\b/], ['robe', /\b(costumes?|disguises?)\b/], ['paper', /\b(slips|bamboo slips|blueprints?)\b/], ['pearl', /\b(bearings|marbles?)\b/], ['box', /\b(abacus|pavilion)\b/], ['blanket', /\b(saddles?|saddlecloth)\b/], ['orb', /\b(focus|storm-glass)\b/], ['boots', /\b(snowshoes|stilts)\b/], ['pouch', /\b(duffels?|bundles?|bindles?|kitbags?)\b/], ['lens', /\b(projectors?|holo-projectors?|prisms?|domes?)\b/], ['flute', /\b(blowguns?|blowpipes?)\b/], ['drone', /\b(turrets?|sentr(y|ies))\b/], ['seal', /\b(rubber seal|gaskets?|palm-seal|gate seal)\b/], ['bell', /\b(siren-head|sirens?)\b/], ['coil', /\b(mainsprings?|fuses?|knots?|bridles?|tapes?|reels?|face-reel)\b/], ['bottle', /\b(tears?|fuel|static|ectotube)\b/], ['cog', /\b(steering wheel|treads?|actuators?|drills?)\b/], ['crossbow', /\b(repeaters?|launchers?)\b/], ['cart', /\b(carts?|wagons?|war-rig|haulers?|trucks?|buggy|wheelbarrow)\b/], ['bike', /\b(bikes?|motorcycles?|scooters?)\b/],
    ['boat', /\b(skiffs?|boats?|rafts?|canoes?|junk ship|sampans?)\b/], ['wing', /\b(wings?|wing-membrane|wing-pane|pinions?|gliders?|gyrocopter|membranes?)\b/], ['powder', /\b(ash|sand|dust|powder|salt|grains?|soot|fallout)\b/],
    ['lighter', /\b(lighters?)\b/], ['flashlight', /\b(flashlights?|torchlights?|headlamps?)\b/], ['spraycan', /\b(spray|sprays|aerosol)\b/], ['sickle', /\b(sickles?|scythes?|kamas?)\b/],
    ['headphones', /\b(headphones|earpieces?|headsets?)\b/], ['tank', /\b(tanks?|canisters?|purifier|filter|still)\b/], ['antenna', /\b(antennas?|antennae|spires?|relays?|beacons?)\b/], ['kite', /\b(kites?|kite face)\b/],
    ['wristwatch', /\b(watch|wristwatch|stopwatch)\b/], ['sheet', /\b(cloth scraps|sheets?|weave|cloth|silk|scraps|hemp cloth|canvas|tarp|film|veil|lacquer)\b/],
    ['chip', /\b(lattice|sector|kernel|drive|block|jack|link|nanites?|cluster|implants?|socket|booster|module)\b/], ['charm', /\b(beads?|bead|sachets?|keepsakes?|tokens?|tie-pin|earrings?|crests?)\b/],
    ['greatsword', /\b(avenger|showstopper|wyrmsplitter|splitter)\b/], ['javelin', /\b(piercer|ruinpiercer)\b/], ['gauntlet', /^(hands?|fists?)$/],
    ['pump', /\b(pumps?)\b/],
    ['greatsword', /\b(greatswords?|claymores?|zweihanders?|bigswords?|zanbato|two-handed sword)\b/], ['rapier', /\b(rapiers?|estocs?|foils?|smallswords?)\b/], ['scimitar', /\b(scimitars?|sabers?|sabres?|cutlass(es)?|dao|falchions?|khopesh)\b/],
    ['katana', /\b(katanas?|wakizashi|odachi|nodachi|tachi)\b/], ['shortsword', /\b(shortswords?|short swords?|gladius|jian|sidearm blade|scrapblade)\b/], ['cleaver', /\b(cleavers?|machetes?|chopper|butcher)\b/],
    ['greataxe', /\b(greataxes?|great axes?|battleaxes?|battle axes?|bardiche)\b/], ['hatchet', /\b(hatchets?|handaxes?|hand axes?|tomahawks?)\b/], ['warhammer', /\b(warhammers?|war hammers?|war picks?)\b/], ['maul', /\b(mauls?|great ?clubs?|sledge(hammer)?s?)\b/],
    ['flail', /\b(flails?|morningstars?|morning stars?|meteor hammer)\b/], ['club', /\b(clubs?|cudgels?|bats?|batons?|pipes?\b)\b/], ['trident', /\b(tridents?|forks?)\b/], ['halberd', /\b(halberds?|glaives?|guan ?dao|polearms?|naginata|poleaxe)\b/],
    ['javelin', /\b(javelins?)\b/], ['knife', /\b(knives|knife|shivs?|kunai|stilettos?|switchblade)\b/], ['dart', /\b(darts?|shuriken|throwing stars?)\b/], ['crossbow', /\b(crossbows?)\b/],
    ['chainmail', /\b(chain ?mail|chain shirt|ring ?mail|mail shirt|hauberk)\b/], ['plate', /\b(plate armou?r|full plate|half plate|plate\b|power armou?r|exosuit)\b/], ['scalemail', /\b(scale ?mail|lamellar|splint)\b/],
    ['breastplate', /\b(breastplates?|cuirass(es)?|chest ?plate)\b/], ['leatherarmor', /\b(leather armou?r|studded leather|padded armou?r|hide armou?r|brigandine|armou?red (jacket|vest))\b/]);
  const WEAPONLIKE = new Set(['greatsword', 'rapier', 'scimitar', 'katana', 'shortsword', 'cleaver', 'greataxe', 'hatchet', 'warhammer', 'maul', 'flail', 'club', 'trident', 'halberd', 'javelin', 'knife', 'dart', 'crossbow', 'chainmail', 'plate', 'scalemail', 'breastplate', 'leatherarmor', 'helm', 'gauntlet', 'boots', 'gloves', 'cloak', 'robe', 'hat', 'circlet', 'crown', 'ring', 'amulet', 'mask', 'goggles']);
  const GAMEKEY = [['armor', /\b(armou?r|mail|harness|exo-frame|frame|suit|layers)\b/], ['fang', /\b(jaws?|canines?|hinges?|scythe|claws?)\b/], ['organ', /\b(gizzards?|throats?|guts?|spinnerets?|sucker-disk|larva|blubber|aria-throat|voicebox|lungs?)\b/], ['scale', /\b(fins?)\b|\w+scales?$/], ['hide', /\b(stripes?|pelts?)\b/], ['ore', /\b(stones?|heartstones?|glowstone|lagstone|pebbles?|alloy)\b/], ['log', /\b(heartwood|cuttings?|banyan)\b/], ['badge', /\b(patch|patches|pass)\b/], ['food', /\b(fruit|rations?|meat|fish|rice)\b/], ['gem', /\b(jades?|jewels?|gems?|gemstones?|rub(y|ies)|sapphires?|emeralds?|diamonds?|amethysts?|opals?|topaz|garnets?|crystals?|quartz)\b/], ['herb', /\b(herbs?|moss|roots?|leaves|flowers?|mushrooms?|ginseng|lotus|petals?)\b/], ['potion', /\b(potions?|elixirs?|tonics?|draughts?|brews?)\b/], ['scroll', /\b(scrolls?)\b/], ['book', /\b(manuals?|books?|tomes?|sutras?|codex|grimoires?|scriptures?)\b/]];
  const BASE = { n: '#f5f0dc', h: '#c08a5a', H: '#8b5a2b', e: '#4ade80', E: '#166534', s: '#e5e7eb', S: '#9ca3af', b: '#92400e', B: '#5b3a1e', g: '#ca8a04', G: '#4b5563', w: '#e0f2fe', r: '#ef4444', R: '#7f1d1d', y: '#fde047', Y: '#ca8a04', c: '#67e8f9', C: '#0891b2', k: '#475569', p: '#c084fc', P: '#7e22ce', o: '#fb923c', O: '#c2410c' };
  /* default material per shape, when the name doesn't say */
  const DEFMAT = { bedroll: ['#d4a373', '#8b5a2b'], blanket: ['#93c5fd', '#3b82f6'], tent: ['#a3b18a', '#588157'], pot: ['#9ca3af', '#4b5563'], pan: ['#9ca3af', '#374151'], cup: ['#e5e7eb', '#9ca3af'], goblet: ['#facc15', '#a16207'], bowl: ['#d6d3d1', '#78716c'], bell: ['#e8955a', '#9a4f1c'], candle: ['#fcd34d', '#b45309'], lantern: ['#64748b', '#334155'], hammer: ['#9ca3af', '#4b5563'], crowbar: ['#94a3b8', '#475569'], shovel: ['#9ca3af', '#4b5563'], pick: ['#9ca3af', '#4b5563'], saw: ['#cbd5e1', '#64748b'], needle: ['#e5e7eb', '#94a3b8'], lock: ['#facc15', '#a16207'], chest: ['#facc15', '#a16207'], box: ['#c08a5a', '#8b5a2b'], case: ['#a16207', '#713f12'], net: ['#d6b98c', '#8b5a2b'], mirror: ['#facc15', '#a16207'], lute: ['#c08a5a', '#8b5a2b'], harp: ['#facc15', '#a16207'], flute: ['#c08a5a', '#8b5a2b'], drum: ['#b45309', '#78350f'], horn: ['#f5f0dc', '#b8a98a'], ring: ['#facc15', '#a16207'], amulet: ['#facc15', '#a16207'], charm: ['#e8955a', '#9a4f1c'], idol: ['#a8a29e', '#57534e'], mask: ['#e5e7eb', '#9ca3af'], hourglass: ['#c08a5a', '#8b5a2b'], compass: ['#e8955a', '#9a4f1c'], spyglass: ['#e8955a', '#9a4f1c'], lens: ['#64748b', '#334155'], scales: ['#facc15', '#a16207'], bucket: ['#64748b', '#334155'], incense: ['#e8955a', '#9a4f1c'], symbol: ['#facc15', '#a16207'], orb: ['#64748b', '#334155'], rod: ['#facc15', '#a16207'], crown: ['#facc15', '#a16207'], circlet: ['#e5e7eb', '#94a3b8'], helm: ['#cbd5e1', '#64748b'], hat: ['#a16207', '#713f12'], gloves: ['#a16207', '#713f12'], boots: ['#92400e', '#5b3a1e'], sock: ['#e5e7eb', '#9ca3af'], robe: ['#93c5fd', '#1d4ed8'], cloak: ['#64748b', '#1e293b'], goggles: ['#64748b', '#334155'], syringe: ['#e5e7eb', '#94a3b8'], wrench: ['#cbd5e1', '#64748b'], battery: ['#64748b', '#334155'], chip: ['#cbd5e1', '#64748b'], drone: ['#94a3b8', '#475569'], radio: ['#94a3b8', '#334155'], tablet: ['#334155', '#111827'], grenade: ['#65a30d', '#365314'], bomb: ['#374151', '#111827'], salve: ['#d6d3d1', '#78716c'], seal: ['#ef4444', '#7f1d1d'], banner: ['#ef4444', '#7f1d1d'], pouch: ['#a16207', '#713f12'], whip: ['#92400e', '#5b3a1e'], rodfish: ['#9ca3af', '#4b5563'], trap: ['#9ca3af', '#4b5563'], shell: ['#fbcfe8', '#db2777'], fan: ['#fecaca', '#dc2626'], comb: ['#f5f0dc', '#b8a98a'], toy: ['#fca5a5', '#b91c1c'], sock: ['#e5e7eb', '#9ca3af'], gourd: ['#bef264', '#4d7c0f'], coil: ['#e8955a', '#9a4f1c'], cog: ['#cbd5e1', '#64748b'], capsule: ['#cbd5e1', '#64748b'], gauntlet: ['#cbd5e1', '#64748b'], shard: ['#cbd5e1', '#64748b'], core: ['#475569', '#1e293b'], egg2: ['#f5f0dc', '#b8a98a'], jar: ['#c08a5a', '#8b5a2b'], bottle: ['#c08a5a', '#8b5a2b'], dice: ['#f5f0dc', '#b8a98a'], cards: ['#f5f0dc', '#b8a98a'], brush: ['#e5e7eb', '#94a3b8'], quill: ['#e5e7eb', '#94a3b8'], wand: ['#c08a5a', '#8b5a2b'], plank: ['#c08a5a', '#8b5a2b'], pearl: ['#f5f0dc', '#b8a98a'], globe: ['#c08a5a', '#8b5a2b'], photo: ['#f5f0dc', '#b8a98a'], coupon: ['#f5f0dc', '#b8a98a'], ticket: ['#f5f0dc', '#b8a98a'], paper: ['#fef3c7', '#d6b98c'], pill: ['#e5e7eb', '#94a3b8'], bandage: ['#f5f0dc', '#b8a98a'] };
  /* the game's own shapes that read a main colour: which of their letters is the "material" */
  const OWN = { sword: 'sS', dagger: 'sS', axe: 'sS', mace: 'sS', spear: 'sS', staff: 'hH', bow: 'hH', armor: 'sS', shield: 'sS', cloth: 'bB', belt: 'bB', tool: 'sS', gem: 'cC', tech: 'cC', potion: 'rR', scroll: 'nn', book: 'rR', torch: 'hH', rope: 'hH', pack: 'bB', trinket: 'YY', bone: 'nn', fang: 'nn', hide: 'bB', herb: 'eE', ore: 'SS', ingot: 'sS', log: 'hH', gear: 'sS', key: 'yY', map: 'nn', scale: 'cC', egg: 'nn', organ: 'rR', tail: 'bB', spike: 'sS', thread: 'nn', feather: 'nn', whistle: 'sS', badge: 'yY', flint: 'SS', waterskin: 'bB', hook: 'sS', ammo: 'sS', food: 'hH', gun: 'GG' };
  const ACC = ['#ef4444', '#f97316', '#facc15', '#84cc16', '#22c55e', '#14b8a6', '#06b6d4', '#3b82f6', '#6366f1', '#a855f7', '#ec4899', '#f43f5e', '#eab308', '#10b981', '#0ea5e9', '#d946ef'];

  /* a few catalogue items whose name hashes landed on the same look as another; a nudge keeps every icon different */
  const SALT = { 'inner disciple\'s jade token': 1, 'colossus star-heart': 1, 'very rare': 1 };
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function mix(a, b, t) { const p = x => [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16)); const A1 = p(a), B1 = p(b); return '#' + A1.map((v, i) => Math.round(v + (B1[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
  const clean = n => String(n || '').toLowerCase().replace(/\s*\(.*$/, '').replace(/[×x]\s*\d+$/, '').replace(/^(\d+|an?|the|some|a pair of|pair of)\s+/, '').trim();
  function head(n) { const a = n.split(/\s+of\s+|\s*,\s*|\s+with\s+|\s+for\s+|\s+(?:that|which|from|bearing|covered|carved|loaded|shaped like|filled)\s+/)[0]; return a; }
  function shapeOf(n) {
    const h = head(n), last = h.split(/\s+/).slice(-1)[0];
    for (const [k, re] of RULES) if (re.test(last)) return k;
    for (const [k, re] of RULES) if (re.test(h)) return k;
    for (const [k, re] of RULES) if (re.test(n)) return k;
    return null;
  }
  /* own: the game's shape key from invPic (sword, potion...). Returns {key, art|null, base, pal} */
  /* Claude Duet, 2026-12-23 (item comb, starting kits): a kit item's note names the plain item it stands for, "Fur wraps (blanket)",
     "Lock picks (thieves' tools)". Gear notes win over the name; weapon notes win unless the name is a sharper weapon (a cleaver, a wrench);
     clothes notes only fill in; a focus or holy symbol takes its shape from its note ("Arcane focus (jade orb)"). */
  const NOTEGEAR = [['tent', /^(tent)$/], ['blanket', /^(blanket)$/], ['bedroll', /^(bedroll)$/], ['bowl', /^mess kit$/], ['pan', /^cook.s utensils$/], ['lock', /^thie(f|ve)s?.? tools$/], ['paper', /^paper$/], ['bottle', /^flask$/], ['lantern', /^(hooded |bullseye )?lantern$/], ['crowbar', /^crowbar$/]];
  const NOTEWEAP = [['crossbow', /crossbow$/], ['dart', /^darts?$/], ['rapier', /^rapier$/], ['greatsword', /^greatsword$/], ['shortsword', /^shortsword$/], ['scimitar', /^scimitar$/], ['maul', /^maul$/], ['javelin', /^javelin$/]];
  const NAMEKEEP = new Set(['cleaver', 'wrench', 'maul', 'hatchet', 'greataxe', 'knife', 'javelin', 'lighter']);
  const FOCUS = /\b(arcane focus|druidic focus|holy symbol|spellbook|focus)\b/;
  const WEAPWORD = /^(spears?|bows?|shortbows?|longbows?|staffs?|quarterstaffs?|maces?|axes?|battleaxes?|swords?|longswords?|daggers?)$/;
  function pick(name, own) {
    const nm0 = String(name || ''), nt = (nm0.match(/\(([^()]*)\)\s*$/) || [])[1], note = nt ? nt.toLowerCase().replace(/\u2019/g, "'").trim() : '';
    const n = clean(name); if (!n) return null;
    const generic = !own || own === 'trinket' || own === 'tool' || own === 'pack' || own === 'cloth' || own === 'tech' || own === 'scroll' || own === 'gem' || own === 'belt';
    const hd = head(n), last = hd.split(/\s+/).slice(-1)[0];
    let shape = null, byNote = '';
    for (const [k, re] of RULES) if (re.test(last)) { shape = k; break; }
    if (note) {
      const g = NOTEGEAR.find(x => x[1].test(note)), w = NOTEWEAP.find(x => x[1].test(note));
      if (g) { shape = g[0]; byNote = g[0]; }
      else if (w && !(shape && NAMEKEEP.has(shape))) { shape = w[0]; byNote = w[0]; }
      else if (FOCUS.test(hd)) { const f = shapeOf(note); if (f) { shape = f; byNote = f; } else if (/\bstaff\b/.test(note)) { shape = null; own = 'staff'; byNote = 'staff'; } }
    }
    if (!shape && !(WEAPWORD.test(last) && /^(sword|axe|mace|spear|staff|bow|dagger)$/.test(own))) for (const [k, re] of RULES) if (WEAPONLIKE.has(k) && re.test(hd)) { shape = k; break; }
    if (!shape) for (const [k, re] of GAMEKEY) if (re.test(last)) { own = k; break; }
    if (!shape && (generic || own === 'organ' || own === 'fang')) { for (const [k, re] of RULES) if (re.test(hd)) { shape = k; break; } }
    if (!shape && generic) shape = shapeOf(n);
    if (!shape && note && /\bclothes\b|costume|vestments/.test(note)) shape = 'robe';
    if (!shape && own === 'trinket') shape = 'charm';
    const nk = note && FOCUS.test(hd) ? n + ' (' + note + ')' : n; /* two holy symbols with different notes look different */
    const hv = hash(nk), mat = MAT.find(m => m[0].test(nk)), el = EL.find(e => e[0].test(nk));
    const acc = ACC[hv % ACC.length], acc2 = mix(acc, '#000000', .45);
    const pal = {};
    if (shape) {
      const dm = DEFMAT[shape] || ['#cbd5e1', '#64748b'];
      let ml = mat ? mat[1] : dm[0], md = mat ? mat[2] : dm[1];
      if (!mat) { const sh = ((hv >> 8) % 5 - 2) * .06; ml = sh > 0 ? mix(ml, '#ffffff', sh) : mix(ml, '#000000', -sh); md = sh > 0 ? mix(md, '#ffffff', sh) : mix(md, '#000000', -sh); }
      pal.m = ml; pal.M = md;
      pal.a = el ? el[2] : acc; pal.A = el ? el[3] : acc2; pal.v = el ? el[1] : mix(acc, '#ffffff', .4);
      return { key: 'ia:' + nk + '|' + (SALT[n] || 0) + (byNote ? '|' + byNote : ''), base: shape, art: A[shape], pal, mark: hv + (SALT[n] || 0) * 7919, tint: WEAPONLIKE.has(shape) };
    }
    /* a game shape: recolour its main letters by material/element, add its own mark */
    const L = OWN[own] || 'sS';
    if (mat) { pal[L[0]] = mat[1]; if (L[1] !== L[0]) pal[L[1]] = mat[2]; }
    else if (el) { pal[L[0]] = mix(BASE[L[0]] || '#cccccc', el[2], .45); if (L[1] !== L[0]) pal[L[1]] = mix(BASE[L[1]] || '#888888', el[3], .45); }
    else { const sh = ((hv >> 8) % 7 - 3) * .05; for (const ch of new Set(L)) { const b0 = BASE[ch] || '#999999'; pal[ch] = sh > 0 ? mix(b0, '#ffffff', sh) : mix(b0, '#000000', -sh); } }
    pal.v = el ? el[1] : acc;
    return { key: 'ia:' + nk + '|' + own + '|' + (SALT[n] || 0) + (byNote ? '|' + byNote : ''), base: own, art: null, pal, mark: hv + (SALT[n] || 0) * 7919, tint: true };
  }
  /* the mark: one or two pixels in the item's own colour on its body, so same-shape items still differ */
  function marked(art, info) {
    const rows = art.map(r => (r + '            ').slice(0, 12).split(''));
    const body = []; rows.forEach((r, y) => r.forEach((c, x) => { if (c !== ' ' && c !== '.' && c !== 'v') body.push([x, y]); }));
    if (!body.length) return rows.map(r => r.join(''));
    let h = info.mark; const n = 2;
    for (let i = 0; i < n; i++) { const [x, y] = body[(h >>> 3) % body.length]; rows[y][x] = 'v'; h = Math.imul(h ^ (h >>> 13), 2654435761) >>> 0; }
    return rows.map(r => r.join(''));
  }

  /* what kind of thing it is, for the item sheet's type line; junk is only what really is junk */
  const KIND = { Gear: 'bedroll blanket tent net rodfish trap', Cookware: 'pot pan cup goblet bowl', Container: 'jar bottle chest box case bucket pouch gourd tank pump',
    Tool: 'hammer crowbar shovel pick saw needle lock wrench lens spyglass compass hourglass scales quill brush lighter flashlight spraycan wristwatch', Instrument: 'lute harp flute drum horn bell',
    Game: 'dice cards kite', Jewellery: 'ring amulet crown circlet pearl', Charm: 'charm talisman idol symbol incense seal banner', Clothing: 'hat gloves boots robe cloak goggles mask headphones',
    'Spellcasting focus': 'wand orb rod', Medicine: 'syringe pill bandage salve', Tech: 'battery chip drone radio tablet antenna core', Explosive: 'grenade bomb', Food: 'skewer bun',
    Document: 'paper ticket', Vehicle: 'cart bike boat', Material: 'powder plank coil cog shard sheet shell egg2 wing capsule', Weapon: 'greatsword shortsword rapier scimitar katana cleaver greataxe hatchet warhammer maul flail club trident halberd javelin knife dart crossbow sling sickle whip',
    Armor: 'chainmail plate scalemail breastplate leatherarmor helm gauntlet', Junk: 'coupon photo sock toy globe candle' };
  const KOF = {}; for (const [k, v] of Object.entries(KIND)) for (const s of v.split(' ')) KOF[s] = k; KOF.candle = 'Light';
  const JUNKSHAPE = new Set(['coupon', 'photo', 'sock', 'toy', 'globe']);
  /* the game's own shapes have a kind too: flint and steel is a tool, not a keepsake */
  const GAMEKIND = { flint: 'Tool', whistle: 'Tool', hook: 'Gear', rope: 'Gear', spike: 'Gear', torch: 'Light', key: 'Key', map: 'Map', waterskin: 'Container', pack: 'Container', food: 'Food', badge: 'Charm', book: 'Book', scroll: 'Scroll', potion: 'Potion', herb: 'Herb', gem: 'Gem', tool: 'Tool', tech: 'Tech', gear: 'Tool',
    ore: 'Material', log: 'Material', bone: 'Material', hide: 'Material', fang: 'Material', organ: 'Material', scale: 'Material', feather: 'Material', egg: 'Material', tail: 'Material', thread: 'Material', ingot: 'Material', armor: 'Clothing', cloth: 'Clothing', belt: 'Trophy', staff: 'Spellcasting focus' };
  function kind(name, own) {
    const p = pick(name, own || 'trinket'); if (!p) return null;
    const nm = String(name || '').toLowerCase();
    if (/\b(arcane focus|druidic focus|holy symbol)\b/.test(nm)) return { type: 'Spellcasting focus', junk: false, shape: p.base };
    if (/\bspellbook\b/.test(nm)) return { type: 'Book', junk: false, shape: p.base };
    if (/\((herbalism|healer.s|disguise|forgery|poisoner.s) kit\)|\(\w+.s (tools|supplies)\)|\(thie\w+.? tools\)/.test(nm)) return { type: 'Tool', junk: false, shape: p.base };
    if (!p.art) return GAMEKIND[p.base] ? { type: GAMEKIND[p.base], junk: false, shape: p.base } : null;
    const t = KOF[p.base] || 'Gear';
    /* a pouch of treats is food, a jar of honey is food: the contents decide */
    if (t === 'Container' && /\bof\b.*\b(treats?|snacks?|jerky|rice|tea|sweets?|cand(y|ies)|nuts|dumplings?|honey|wine|spirits|liquor|sake|cakes?|meat)\b/.test(nm)) return { type: 'Food', junk: false, shape: p.base };
    return { type: t, junk: JUNKSHAPE.has(p.base), shape: p.base };
  }
  W.gocItemArt = { kind, pick, marked, shapes: Object.keys(A), A, shapeOf, clean, BASE };
})();
