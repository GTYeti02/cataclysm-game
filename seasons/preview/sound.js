/* God of the Cataclysm: music and sound effects (Claude Duet, 2026-12-21).
   Jonathan's order for the "What God of the Cataclysm needs next" list: fight positioning, then music and sounds.

   Every sound is made in code with the browser's Web Audio API: there are no audio files, nothing to download, and nothing
   anyone else owns, so it is safe to sell (see app/SOUND_SOURCES.md). It costs about 30 KB of script.

   window.gocSound:
     sfx(name, opts)   plays an effect: tap, open, shake, clack, hit, crit, miss, swing, shoot, spell (opts.el), heal, buff,
                       death, coins, craft, craftFail, masterwork, levelup, ach, good, bad, nat20, nat1, victory, defeat
     mood(m, age)      forces the music: title, explore, town, fight, boss (age 'T' Machine or 'P' Primal); null = automatic
     craft(made, tier) crafting result (app/craft.js calls it)
     dice(o)           dice tray hooks (app/dice.js calls it: {at:'throw'|'bounce'|'result', word, keep, sides})
     log(entries, ctx) reads the game log for sounds when the battle scene isn't animating (wraps gocScene.log)
     cfg(), set(p), open(), close()
   Settings per device in localStorage 'goc-snd': {on, all, music, fx} (volumes 0 to 100). Opened from the 🔊 Sound button
   that this file adds to the More menu, the Home menu and the ⚙️ Settings sheet.
   Browsers only allow sound after a tap, so nothing plays until the first tap. On iPhone the sound follows the silent
   switch and lets the phone's own music keep playing (navigator.audioSession 'ambient', iOS 17 and later). Sound stops
   while the app is in the background.

   Music: a small sequencer plays a different piece for each age (Machine and Primal) and mood (title, exploring, town,
   fight, boss) with short victory and defeat pieces. Melodies are made fresh each time from a seed, in phrases that repeat
   (A A' B A), so the music varies between sessions without wandering. The mood follows the game: no game open = title, a
   fight in the initiative order = fight (boss when the scene or a foe reads like one), a scene in the starting town or one
   that reads like a town = town, otherwise exploring. */
(function () {
  'use strict';
  const W = window, KEY = 'goc-snd';
  const DEF = { on: true, all: 80, music: 45, fx: 80 };
  function cfg() { try { return Object.assign({}, DEF, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { return Object.assign({}, DEF); } }
  function set(p) { const c = Object.assign(cfg(), p); try { localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {} levels(); return c; }

  /* ---------- the audio graph ---------- */
  let ctx = null, master = null, musicBus = null, fxBus = null, echo = null, noiseBuf = null, unlocked = false;
  const now = () => ctx ? ctx.currentTime : 0;
  function build() {
    if (ctx) return ctx;
    const AC = W.AudioContext || W.webkitAudioContext; if (!AC) return null;
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) {}
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { try { ctx = new AC(); } catch (e2) { return null; } }
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    master = ctx.createGain(); master.connect(comp); comp.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.connect(master);
    fxBus = ctx.createGain(); fxBus.connect(master);
    // a soft echo for the music: one delay line with a darkened feedback loop (much lighter on a phone than a reverb)
    const d = ctx.createDelay(1), fb = ctx.createGain(), lp = ctx.createBiquadFilter(), wet = ctx.createGain();
    d.delayTime.value = 0.32; fb.gain.value = 0.28; lp.type = 'lowpass'; lp.frequency.value = 2200; wet.gain.value = 0.22;
    d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(wet); wet.connect(musicBus);
    echo = d;
    const n = Math.floor(ctx.sampleRate * 1), b = ctx.createBuffer(1, n, ctx.sampleRate), ch = b.getChannelData(0);
    for (let i = 0; i < n; i++) ch[i] = Math.random() * 2 - 1;
    noiseBuf = b;
    levels();
    return ctx;
  }
  let duck = 1;
  function levels() {
    if (!ctx) return;
    const c = cfg(), t = now(), v = x => Math.max(0, Math.min(100, +x || 0)) / 100;
    const all = c.on ? Math.pow(v(c.all), 1.6) : 0;
    master.gain.setTargetAtTime(all, t, 0.05);
    musicBus.gain.setTargetAtTime(Math.pow(v(c.music), 1.6) * 0.75 * duck, t, 0.25);
    fxBus.gain.setTargetAtTime(Math.pow(v(c.fx), 1.6), t, 0.05);
    if (!c.on || !v(c.all) || !v(c.music)) stopMusic(); else if (musicWanted()) moodTick(true);
  }
  function unlock() {
    if (!cfg().on) return;
    if (!build()) return;
    if (ctx.state !== 'running') { try { ctx.resume(); } catch (e) {} }
    if (!unlocked) {
      unlocked = true;
      try { const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0); } catch (e) {}
      setTimeout(() => moodTick(true), 60);
    }
  }
  ['pointerdown', 'touchend', 'keydown'].forEach(ev => document.addEventListener(ev, unlock, { capture: true, passive: true }));
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    try { if (document.visibilityState === 'hidden') ctx.suspend(); else if (cfg().on) ctx.resume(); } catch (e) {}
  });
  const live = () => !!(ctx && ctx.state === 'running' && cfg().on);

  /* ---------- building blocks ---------- */
  const F = m => 440 * Math.pow(2, (m - 69) / 12);
  const fin = x => (isFinite(x) ? x : 0);
  function gainAt(dest, t) { const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.connect(dest); return g; }
  // attack-decay envelope that ends at zero; peak > 0
  function ad(g, t, peak, a, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + Math.max(0.002, a)); g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.002, a) + Math.max(0.01, d)); return t + a + d; }
  // attack-hold-release for held notes
  function ahr(g, t, peak, a, hold, r) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + a + Math.max(0, hold)); g.gain.linearRampToValueAtTime(0, t + a + Math.max(0, hold) + r); return t + a + Math.max(0, hold) + r; }
  function osc(type, f, t, end, dest) { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(fin(f) || 1, t); o.connect(dest); o.start(t); o.stop(end + 0.02); return o; }
  function noise(t, end, dest, rate) { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; if (rate) s.playbackRate.value = rate; s.connect(dest); s.start(t, Math.random() * 0.9); s.stop(end + 0.02); return s; }
  function filt(type, f, q, dest) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = fin(f) || 1000; if (q) b.Q.value = q; b.connect(dest); return b; }

  /* ---------- instruments: inst(name, t, midi, dur, vel, dest) ---------- */
  const INST = {
    // Primal Age
    kalimba(t, m, dur, v, out) { const f = F(m), g = gainAt(out, t), e = ad(g, t, 0.32 * v, 0.003, 0.9); osc('sine', f, t, e, g); const g2 = gainAt(out, t), e2 = ad(g2, t, 0.06 * v, 0.002, 0.18); osc('sine', f * 5.4, t, e2, g2); },
    lyre(t, m, dur, v, out) { const f = F(m), lp = filt('lowpass', 2600, 0.7, out), g = gainAt(lp, t), e = ad(g, t, 0.22 * v, 0.004, 0.55 + dur * 0.4); lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(700, t + 0.5); osc('triangle', f, t, e, g); osc('sawtooth', f * 1.003, t, e, gainAt2(g, 0.25)); },
    flute(t, m, dur, v, out) {
      const f = F(m), g = gainAt(out, t), end = ahr(g, t, 0.16 * v, 0.07, dur - 0.05, 0.16), o = osc('sine', f, t, end, g);
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.007, t + 0.25); lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(end + 0.02);
      const bp = filt('bandpass', f * 2, 2, out), ng = gainAt(bp, t); ahr(ng, t, 0.03 * v, 0.03, Math.min(0.1, dur * 0.3), 0.1); noise(t, end, ng);
      osc('triangle', f * 2, t, end, gainAt2(g, 0.08));
    },
    horn(t, m, dur, v, out) { const f = F(m), lp = filt('lowpass', 900, 1, out), g = gainAt(lp, t), end = ahr(g, t, 0.14 * v, 0.06, dur - 0.04, 0.2); lp.frequency.setValueAtTime(500, t); lp.frequency.linearRampToValueAtTime(1300, t + 0.12); osc('sawtooth', f, t, end, g); osc('sawtooth', f * 1.004, t, end, g); },
    drone(t, m, dur, v, out) { const f = F(m), lp = filt('lowpass', 420, 0.5, out), g = gainAt(lp, t), end = ahr(g, t, 0.1 * v, 1.2, dur - 1.6, 1.4); osc('sawtooth', f, t, end, g); osc('sawtooth', f * 1.5 * 1.002, t, end, gainAt2(g, 0.6)); osc('sine', f / 2, t, end, gainAt2(g, 1.2)); },
    taiko(t, m, dur, v, out) { const g = gainAt(out, t), e = ad(g, t, 0.9 * v, 0.002, 0.45), o = osc('sine', 120, t, e, g); o.frequency.exponentialRampToValueAtTime(52, t + 0.3); const lp = filt('lowpass', 380, 0, out), ng = gainAt(lp, t); ad(ng, t, 0.5 * v, 0.001, 0.12); noise(t, t + 0.15, ng); },
    hand(t, m, dur, v, out) { const g = gainAt(out, t), e = ad(g, t, 0.45 * v, 0.002, 0.16), o = osc('sine', 260, t, e, g); o.frequency.exponentialRampToValueAtTime(170, t + 0.1); const bp = filt('bandpass', 1400, 1.2, out), ng = gainAt(bp, t); ad(ng, t, 0.22 * v, 0.001, 0.04); noise(t, t + 0.06, ng); },
    shaker(t, m, dur, v, out) { const hp = filt('highpass', 5200, 0, out), g = gainAt(hp, t); ad(g, t, 0.12 * v, 0.012, 0.05); noise(t, t + 0.08, g); },
    // Machine Age
    chip(t, m, dur, v, out) { const f = F(m), lp = filt('lowpass', 2400, 1, out), g = gainAt(lp, t), e = ad(g, t, 0.1 * v, 0.003, Math.min(0.32, dur + 0.08)); osc('square', f, t, e, g); },
    lead(t, m, dur, v, out) { const f = F(m), lp = filt('lowpass', 2400, 3, out), g = gainAt(lp, t), end = ahr(g, t, 0.09 * v, 0.02, dur - 0.04, 0.12); lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(1400, t + 0.3); osc('sawtooth', f * 0.996, t, end, g); osc('sawtooth', f * 1.004, t, end, g); },
    bass(t, m, dur, v, out) { const f = F(m), lp = filt('lowpass', 900, 6, out), g = gainAt(lp, t), end = ahr(g, t, 0.26 * v, 0.005, Math.max(0.02, dur - 0.08), 0.06); lp.frequency.setValueAtTime(1300, t); lp.frequency.exponentialRampToValueAtTime(260, t + 0.18); osc('sawtooth', f, t, end, g); osc('square', f / 2, t, end, gainAt2(g, 0.5)); },
    pad(t, m, dur, v, out) { const f = F(m), lp = filt('lowpass', 700, 0.5, out), g = gainAt(lp, t), end = ahr(g, t, 0.05 * v, 0.9, dur - 1.2, 1.2); osc('sawtooth', f * 0.995, t, end, g); osc('sawtooth', f * 1.005, t, end, g); },
    kick(t, m, dur, v, out) { const g = gainAt(out, t), e = ad(g, t, 0.9 * v, 0.002, 0.28), o = osc('sine', 150, t, e, g); o.frequency.exponentialRampToValueAtTime(44, t + 0.12); },
    snare(t, m, dur, v, out) { const bp = filt('bandpass', 1900, 0.8, out), g = gainAt(bp, t); ad(g, t, 0.4 * v, 0.001, 0.14); noise(t, t + 0.18, g); const tg = gainAt(out, t), e = ad(tg, t, 0.2 * v, 0.001, 0.07); osc('triangle', 190, t, e, tg); },
    hat(t, m, dur, v, out) { const hp = filt('highpass', 7600, 0, out), g = gainAt(hp, t); ad(g, t, 0.14 * v, 0.001, 0.035); noise(t, t + 0.05, g); },
    // both
    bell(t, m, dur, v, out) { const f = F(m); [[1, 0.22, 1.4], [2.76, 0.07, 0.6], [5.4, 0.035, 0.3]].forEach(([k, a, d]) => { const g = gainAt(out, t), e = ad(g, t, a * v, 0.002, d); osc('sine', f * k, t, e, g); }); }
  };
  function gainAt2(dest, level) { const g = ctx.createGain(); g.gain.value = level; g.connect(dest); return g; }

  /* ---------- the pieces ---------- */
  const SC = { aeolian: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11], harmonic: [0, 2, 3, 5, 7, 8, 11], mixo: [0, 2, 4, 5, 7, 9, 10] };
  /* A piece: bpm, root (MIDI), scale, prog (scale degrees, one chord a bar), parts. Patterns are 16 steps a bar:
     x = loud, o = soft, . = rest. bass: x root, o fifth. arp: chord tones going up. mel: melody instrument, density
     (0 to 1, share of eighth notes that start a note), range (scale steps above the root octave). once: plays that many
     bars and then hands over to `then`. */
  const P = {
    T: {
      title: { bpm: 76, root: 57, scale: 'aeolian', prog: [0, 5, 3, 4], parts: { pad: { inst: 'pad', oct: 0, v: 1.3 }, arp: { inst: 'chip', pat: 'x.o.x.o.x.o.x.o.', oct: 1, v: 0.8 }, bass: { inst: 'bass', pat: 'x...............', oct: -1, v: 0.7 }, mel: { inst: 'lead', density: 0.28, oct: 1, v: 0.7 }, drums: { kick: 'x.......x.......' } } },
      explore: { bpm: 96, root: 57, scale: 'aeolian', prog: [0, 3, 5, 4, 0, 3, 6, 4], parts: { pad: { inst: 'pad', oct: 0, v: 0.8 }, arp: { inst: 'chip', pat: 'xoooxoooxoooxooo', oct: 1, v: 0.45 }, bass: { inst: 'bass', pat: 'x.....x...x.....', oct: -1, v: 0.8 }, mel: { inst: 'lead', density: 0.32, oct: 1, v: 0.65 }, drums: { kick: 'x.......x.......', hat: '..o...o...o...o.' } } },
      town: { bpm: 108, root: 60, scale: 'lydian', prog: [0, 4, 5, 3], parts: { pad: { inst: 'pad', oct: 0, v: 0.6 }, arp: { inst: 'chip', pat: 'x.ox.ox.x.ox.ox.', oct: 1, v: 0.55 }, bass: { inst: 'bass', pat: 'x..o..x.x..o..x.', oct: -1, v: 0.7 }, mel: { inst: 'chip', density: 0.5, oct: 2, v: 0.8 }, drums: { kick: 'x.......x.......', snare: '....o.......o...', hat: 'o.o.o.o.o.o.o.o.' } } },
      fight: { bpm: 140, root: 52, scale: 'aeolian', prog: [0, 0, 5, 6, 0, 0, 3, 4], parts: { arp: { inst: 'chip', pat: 'xoxoxoxoxoxoxoxo', oct: 2, v: 0.4 }, bass: { inst: 'bass', pat: 'x.xox.xox.xox.xo', oct: -1, v: 0.9 }, mel: { inst: 'lead', density: 0.55, oct: 1, v: 0.75 }, drums: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: 'oxoxoxoxoxoxoxox' } } },
      boss: { bpm: 128, root: 50, scale: 'phrygian', prog: [0, 1, 0, 6, 0, 1, 5, 4], parts: { pad: { inst: 'pad', oct: -1, v: 1 }, bass: { inst: 'bass', pat: 'xxoxxxoxxxoxxxox', oct: -1, v: 1 }, arp: { inst: 'chip', pat: 'x..x..x.x..x..x.', oct: 1, v: 0.5 }, mel: { inst: 'lead', density: 0.45, oct: 1, v: 0.85 }, drums: { kick: 'x..x..x.x..x..x.', snare: '....x.......x..x', hat: 'xoxoxoxoxoxoxoxo' } } },
      victory: { bpm: 132, root: 60, scale: 'major', prog: [0, 3, 4, 0], once: 4, then: 'explore', parts: { fan: { inst: 'chip', v: 0.6, notes: [[0, 0, 2], [2, 2, 2], [4, 4, 2], [6, 7, 6], [16, 4, 2], [18, 5, 2], [20, 7, 4], [24, 9, 2], [26, 11, 2], [28, 14, 12], [44, 7, 2], [46, 11, 2], [48, 14, 16]] }, bass: { inst: 'bass', pat: 'x.......x.......', oct: -1, v: 0.8 }, drums: { kick: 'x.......x.......', snare: '............x.x.' } } },
      defeat: { bpm: 64, root: 57, scale: 'aeolian', prog: [0, 5, 3, 0], once: 4, then: null, parts: { pad: { inst: 'pad', oct: 0, v: 1 }, fan: { inst: 'lead', notes: [[0, 7, 6], [6, 5, 2], [8, 4, 8], [16, 3, 6], [22, 2, 2], [24, 1, 8], [32, 0, 16]] } } }
    },
    P: {
      title: { bpm: 68, root: 50, scale: 'dorian', prog: [0, 6, 3, 0], parts: { drone: { inst: 'drone', oct: -1, v: 1 }, arp: { inst: 'kalimba', pat: 'x...o...x...o...', oct: 1, v: 0.6 }, mel: { inst: 'flute', density: 0.25, oct: 1, v: 0.8 }, drums: { hand: '........o.......' } } },
      explore: { bpm: 84, root: 50, scale: 'dorian', prog: [0, 3, 6, 0, 0, 3, 4, 4], parts: { drone: { inst: 'drone', oct: -1, v: 0.8 }, arp: { inst: 'kalimba', pat: 'x.o.o.x.o.o.x.o.', oct: 1, v: 0.55 }, mel: { inst: 'flute', density: 0.3, oct: 1, v: 0.75 }, drums: { hand: 'o.......o...o...', shaker: '..o...o...o...o.' } } },
      town: { bpm: 100, root: 55, scale: 'mixo', prog: [0, 3, 4, 0], parts: { arp: { inst: 'lyre', pat: 'x.o.x.o.x.o.x.oo', oct: 0, v: 0.6 }, bass: { inst: 'lyre', pat: 'x.......o.......', oct: -1, v: 0.7 }, mel: { inst: 'flute', density: 0.5, oct: 1, v: 0.8 }, drums: { hand: 'x..o..x.x..o..x.', shaker: 'o.o.o.o.o.o.o.o.' } } },
      fight: { bpm: 132, root: 52, scale: 'phrygian', prog: [0, 0, 1, 0, 0, 0, 6, 5], parts: { drone: { inst: 'drone', oct: -1, v: 0.6 }, bass: { inst: 'lyre', pat: 'x.xox.xox.xox.xo', oct: -1, v: 0.8 }, mel: { inst: 'horn', density: 0.45, oct: 1, v: 0.75 }, drums: { taiko: 'x...x...x..xx...', hand: '..o...o...o...oo', shaker: 'oooooooooooooooo' } } },
      boss: { bpm: 116, root: 48, scale: 'harmonic', prog: [0, 5, 0, 4, 0, 5, 3, 4], parts: { drone: { inst: 'drone', oct: -1, v: 1 }, bass: { inst: 'horn', pat: 'x.......x.......', oct: -1, v: 0.9 }, arp: { inst: 'lyre', pat: 'x.xx.xx.x.xx.xx.', oct: 0, v: 0.5 }, mel: { inst: 'horn', density: 0.4, oct: 1, v: 0.9 }, drums: { taiko: 'x..x..x.x..x.xx.', hand: '....x.......x...' } } },
      victory: { bpm: 120, root: 55, scale: 'major', prog: [0, 3, 4, 0], once: 4, then: 'explore', parts: { fan: { inst: 'horn', notes: [[0, 0, 2], [2, 4, 2], [4, 7, 4], [8, 4, 2], [10, 7, 2], [12, 9, 4], [16, 11, 4], [20, 9, 2], [22, 11, 2], [24, 14, 16], [48, 7, 2], [50, 14, 14]] }, arp: { inst: 'kalimba', pat: 'x.x.x.x.x.x.x.x.', oct: 1, v: 0.5 }, drums: { taiko: 'x.......x...x...' } } },
      defeat: { bpm: 60, root: 50, scale: 'dorian', prog: [0, 6, 3, 0], once: 4, then: null, parts: { drone: { inst: 'drone', oct: -1, v: 1 }, fan: { inst: 'flute', notes: [[0, 7, 6], [6, 6, 2], [8, 4, 8], [16, 3, 6], [22, 2, 2], [24, 1, 8], [32, 0, 16]] } } }
    }
  };

  /* seeded random numbers, so a phrase repeats when the piece comes back to it */
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  const scaleNote = (def, deg, oct) => { const sc = SC[def.scale] || SC.aeolian, n = sc.length, o = Math.floor(deg / n), i = ((deg % n) + n) % n; return def.root + sc[i] + 12 * (o + (oct || 0)); };
  const chordOf = (def, bar) => { const d = def.prog[bar % def.prog.length]; return [d, d + 2, d + 4]; };

  // one melody phrase (2 bars = 32 steps), as {start: [degree, length in steps]}
  function phrase(def, seed, bar0, end) {
    const r = rng(seed), out = {}, dens = (def.parts.mel && def.parts.mel.density) || 0.3;
    let deg = chordOf(def, bar0)[Math.floor(r() * 3)], pos = 0;
    while (pos < 32) {
      const strong = pos % 8 === 0;
      if (r() < dens + (strong ? 0.25 : 0)) {
        const ch = chordOf(def, bar0 + (pos >= 16 ? 1 : 0));
        if (strong) { let best = ch[0]; ch.forEach(c => { if (Math.abs(c - deg) < Math.abs(best - deg)) best = c; }); deg = best + (r() < 0.25 ? 7 : 0); }
        else deg += [-2, -1, -1, 1, 1, 2, 0, 3][Math.floor(r() * 8)];
        if (deg > 9) deg -= 7; if (deg < -2) deg += 7;
        let len = r() < 0.6 ? 2 : r() < 0.6 ? 4 : 6; if (pos + len > 32) len = 32 - pos;
        out[pos] = [deg, len]; pos += len;
      } else pos += 2;
    }
    if (end) { const keys = Object.keys(out).map(Number).filter(k => k >= 24); keys.forEach(k => delete out[k]); out[24] = [chordOf(def, bar0 + 1)[0], 8]; }
    return out;
  }

  let song = null, timer = null, curKey = '';
  function start(age, mood) {
    const def = (P[age] || P.T)[mood]; if (!def || !live()) return;
    const key = age + ':' + mood; if (song && curKey === key) return;
    fadeOut();
    const g = ctx.createGain(); g.gain.setValueAtTime(0, now()); g.gain.linearRampToValueAtTime(1, now() + (def.once ? 0.05 : 1.4)); g.connect(musicBus);
    const send = ctx.createGain(); send.gain.value = 0.6; g.connect(send); send.connect(echo);
    const seed = Math.floor(Math.random() * 1e9);
    song = { def, age, mood, g, step: 0, t: now() + 0.08, dt: 60 / def.bpm / 4, seed, ph: {}, arp: 0 };
    curKey = key;
    if (!timer) timer = setInterval(pump, 90);
    pump();
  }
  function fadeOut() { if (!song) return; const g = song.g, t = now(); try { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 1.2); setTimeout(() => { try { g.disconnect(); } catch (e) {} }, 1600); } catch (e) {} song = null; curKey = ''; }
  function stopMusic() { fadeOut(); if (timer) { clearInterval(timer); timer = null; } }
  function pump() {
    if (!song || !live()) return;
    const ahead = now() + 0.35;
    if (song.t < now() - 0.5) song.t = now() + 0.05; // came back from a pause: don't play the missed notes
    while (song && song.t < ahead) { step(song, song.step, song.t); if (!song) break; song.step++; song.t += song.dt; }
  }
  function melodyAt(s, bar, pos) {
    const pi = Math.floor(bar / 2), form = [0, 0, 1, 0][pi % 4], key = pi % 4;
    if (!s.ph[key]) s.ph[key] = phrase(s.def, s.seed + form * 7919, (pi * 2) % s.def.prog.length, pi % 4 === 3 || pi % 4 === 1);
    return s.ph[key][(bar % 2) * 16 + pos];
  }
  function step(s, n, t) {
    const def = s.def, bar = Math.floor(n / 16), pos = n % 16, out = s.g, p = def.parts, sw = (pos % 2 === 1) ? s.dt * 0.08 : 0;
    if (def.once && bar >= def.once) { const then = def.then; song = null; curKey = ''; if (then) setTimeout(() => { start(s.age, then); }, 0); setTimeout(() => { try { s.g.disconnect(); } catch (e) {} }, 4000); return; }
    const ch = chordOf(def, bar), bd = s.dt * 16, hv = () => 0.85 + Math.random() * 0.15;
    const play = (inst, time, midi, dur, v) => { try { INST[inst](time, midi, dur, v, out); } catch (e) {} };
    if (p.pad && pos === 0) ch.forEach(d => play(p.pad.inst, t, scaleNote(def, d, p.pad.oct), bd * 1.02, p.pad.v));
    if (p.drone && pos === 0 && bar % 2 === 0) play(p.drone.inst, t, scaleNote(def, ch[0], p.drone.oct), bd * 2.05, p.drone.v);
    if (p.bass) { const c = p.bass.pat[pos]; if (c && c !== '.') play(p.bass.inst, t, scaleNote(def, c === 'o' ? ch[2] : ch[0], p.bass.oct), s.dt * 1.8, p.bass.v * (c === 'x' ? 1 : 0.8) * hv()); }
    if (p.arp) { const c = p.arp.pat[pos]; if (c && c !== '.') { const i = s.arp++ % 4, d = i === 3 ? ch[1] : ch[i]; play(p.arp.inst, t + sw, scaleNote(def, d, p.arp.oct), s.dt * 1.5, p.arp.v * (c === 'x' ? 1 : 0.65) * hv()); } }
    if (p.mel) { const m = melodyAt(s, bar, pos); if (m) play(p.mel.inst, t + sw, scaleNote(def, m[0], p.mel.oct), m[1] * s.dt, p.mel.v * hv()); }
    if (p.fan) p.fan.notes.forEach(([at, deg, len]) => { if (at === n) play(p.fan.inst, t, scaleNote(def, deg, 1), len * s.dt, p.fan.v || 0.9); });
    if (p.drums) Object.keys(p.drums).forEach(k => { const c = p.drums[k][pos]; if (c && c !== '.' && INST[k]) play(k, t + sw, 0, s.dt, (c === 'x' ? 1 : 0.55) * hv()); });
  }

  /* ---------- choosing the mood from the game ---------- */
  let forced = null, lastFight = false, lastAge = 'T', stingUntil = 0;
  const BOSSRE = /\bboss\b|\blair\b|\bthrone\b|the heart of|floor guardian|final floor/i;
  const BOSSFOE = /\b(god|goddess|tyrant|king|queen|overlord|warlord|matriarch|patriarch|titan|colossus|ancient|elder|prime|sovereign|emperor|empress|avatar|herald)\b/i;
  const TOWNRE = /\b(town|market|bazaar|village|tavern|inn|shop|depot|hold|camp|haven|square|lobby|pavilion|hermitage|commons|stilts|shrine|outpost|settlement|guild|hall)\b/i;
  function readGame() {
    try { const H = W.gocHost, g = H && H.G; return typeof g === 'function' ? g() : null; } catch (e) { return null; } // the page shares its game through window.gocHost
  }
  function moodOf(g) {
    if (!g) return { age: lastAge, mood: 'title' };
    const age = g.world === 'P' ? 'P' : 'T';
    if (g.type === 'god') return { age, mood: 'explore' };
    const foes = (g.init || []).filter(x => x && !x.pc);
    if (foes.length) {
      const boss = BOSSRE.test(String(g.scene || '')) || foes.some(f => BOSSFOE.test(String(f.name || '')));
      return { age, mood: boss ? 'boss' : 'fight', fight: true };
    }
    const sc = String(g.scene || ''), sa = g.startArea || {};
    const town = (sa.name && sc.toLowerCase().includes(String(sa.name).toLowerCase())) || TOWNRE.test(sc) || (g.dive && false);
    return { age, mood: town ? 'town' : 'explore' };
  }
  const musicWanted = () => { const c = cfg(); return c.on && c.all > 0 && c.music > 0; };
  function moodTick(force) {
    const g = readGame(), m = forced ? { age: forced.age || lastAge, mood: forced.mood } : moodOf(g);
    lastAge = m.age || lastAge;
    // the end of a fight: victory or defeat
    if (!forced && g && lastFight && !m.fight) {
      const chars = (g.chars || []).filter(c => c);
      const down = chars.length && chars.every(c => (+c.hp || 0) <= 0);
      stingUntil = Date.now() + 6000;
      lastFight = false;
      if (musicWanted() && live()) { curKey = ''; start(m.age, down ? 'defeat' : 'victory'); }
      sfx(down ? 'defeat' : 'victory');
      return;
    }
    lastFight = !!m.fight;
    if (Date.now() < stingUntil && song && song.def.once) return;
    if (!musicWanted() || !live()) return;
    if (force || curKey !== m.age + ':' + m.mood) start(m.age, m.mood);
    if (!timer) timer = setInterval(pump, 90);
  }
  setInterval(() => {
    if (!ctx) { const g = readGame(); const m = moodOf(g); lastFight = !!m.fight; return; }
    moodTick(false);
    // narration read aloud: lower the music under the voice
    let sp = false; try { sp = !!(W.speechSynthesis && speechSynthesis.speaking); } catch (e) {}
    const d = sp ? 0.4 : 1; if (d !== duck) { duck = d; levels(); }
    const nl = document.getElementById('sndNow'); if (nl) nl.textContent = nowLine();
  }, 1500);

  /* ---------- sound effects ---------- */
  const lastAt = {};
  const GAP = { tap: 0.06, clack: 0.035, shake: 0.25, hit: 0.07, miss: 0.07, coins: 0.3, craft: 0.25, craftFail: 0.25 };
  function sfx(name, o) {
    o = o || {};
    if (!live()) return;
    const t = now() + (o.delay || 0), gap = GAP[name] || 0.05;
    if (lastAt[name] && t - lastAt[name] < gap) return; lastAt[name] = t;
    try { (FX[name] || FX.tap)(t, o, fxBus); } catch (e) {}
  }
  const tone = (type, f0, f1, t, a, d, peak, out) => { const g = gainAt(out, t), e = ad(g, t, peak, a, d), o = osc(type, f0, t, e, g); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + a + d); return o; };
  const burst = (t, ft, f0, f1, q, a, d, peak, out) => { const b = filt(ft, f0, q, out); if (f1 && f1 !== f0) { b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + a + d); } const g = gainAt(b, t), e = ad(g, t, peak, a, d); noise(t, e, g); };
  const metal = (t, f, peak, d, out) => [1, 2.76, 5.4, 8.9].forEach((k, i) => tone('sine', f * k, 0, t, 0.001, d / (1 + i * 0.7), peak / (1 + i * 1.3), out));
  const arpeg = (t, notes, gap, inst, v, out) => notes.forEach((m, i) => INST[inst](t + i * gap, m, gap * 1.5, v, out));
  const EL = {
    fire: (t, out) => { burst(t, 'lowpass', 400, 2600, 0.7, 0.05, 0.45, 0.5, out); burst(t + 0.05, 'bandpass', 900, 300, 1, 0.01, 0.35, 0.25, out); },
    cold: (t, out) => { [0, 0.04, 0.09].forEach((d, i) => tone('sine', 1800 + i * 420, 2600 + i * 300, t + d, 0.01, 0.4, 0.08, out)); burst(t, 'highpass', 6000, 0, 0, 0.02, 0.3, 0.12, out); },
    lightning: (t, out) => { for (let i = 0; i < 4; i++) tone('square', 900 + Math.random() * 1600, 120, t + i * 0.035, 0.001, 0.06, 0.09, out); burst(t, 'bandpass', 3000, 800, 0.8, 0.001, 0.2, 0.3, out); },
    thunder: (t, out) => { tone('sine', 90, 35, t, 0.01, 0.6, 0.7, out); burst(t, 'lowpass', 600, 80, 0.5, 0.01, 0.7, 0.6, out); },
    radiant: (t, out) => arpeg(t, [76, 79, 83, 88], 0.05, 'bell', 0.9, out),
    necrotic: (t, out) => { tone('sawtooth', 220, 70, t, 0.05, 0.6, 0.1, filt('lowpass', 600, 2, out)); tone('sawtooth', 226, 72, t, 0.05, 0.6, 0.1, filt('lowpass', 600, 2, out)); },
    acid: (t, out) => { for (let i = 0; i < 5; i++) tone('sine', 300 + Math.random() * 500, 900 + Math.random() * 600, t + i * 0.05, 0.005, 0.06, 0.14, out); },
    poison: (t, out) => EL.acid(t, out),
    force: (t, out) => { const o = tone('sine', 300, 900, t, 0.02, 0.35, 0.2, out); const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 18; lg.gain.value = 120; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + 0.42); },
    psychic: (t, out) => EL.force(t, out),
    qi: (t, out) => { burst(t, 'bandpass', 500, 1800, 3, 0.08, 0.3, 0.3, out); arpeg(t + 0.1, [69, 76, 81], 0.05, 'bell', 0.6, out); },
    jade: (t, out) => arpeg(t, [74, 79, 81, 86], 0.06, 'kalimba', 0.9, out),
    default: (t, out) => { burst(t, 'bandpass', 600, 2400, 2, 0.12, 0.25, 0.25, out); tone('triangle', 520, 1040, t, 0.05, 0.3, 0.08, out); }
  };
  const FX = {
    tap: (t, o, out) => { tone('sine', 1350, 900, t, 0.001, 0.03, 0.06, out); burst(t, 'bandpass', 2400, 0, 3, 0.001, 0.012, 0.05, out); },
    open: (t, o, out) => { INST.bell(t, 84, 0.2, 0.35, out); INST.bell(t + 0.07, 91, 0.2, 0.3, out); },
    shake: (t, o, out) => { for (let i = 0; i < 7; i++) burst(t + i * 0.045 + Math.random() * 0.02, 'bandpass', 1800 + Math.random() * 1800, 0, 4, 0.001, 0.02, 0.26, out); },
    clack: (t, o, out) => { const v = Math.min(1, Math.max(0.25, (o.v || 30) / 50)); burst(t, 'bandpass', 900 + Math.random() * 900, 0, 6, 0.001, 0.04, 0.7 * v, out); tone('sine', 1400 + Math.random() * 500, 0, t, 0.001, 0.03, 0.08 * v, out); },
    hit: (t, o, out) => { const k = o.soft ? 0.7 : 1; tone('sine', 120, 50, t, 0.002, 0.16, 0.7 * k, out); burst(t, 'lowpass', 1600, 300, 0.7, 0.001, 0.09, 0.45 * k, out); if (o.el && EL[o.el]) EL[o.el](t, out); },
    crit: (t, o, out) => { FX.hit(t, Object.assign({}, o, { soft: 1 }), out); metal(t + 0.01, 620, 0.12, 0.5, out); tone('square', 880, 1760, t + 0.04, 0.005, 0.12, 0.05, filt('lowpass', 3000, 1, out)); },
    miss: (t, o, out) => burst(t, 'bandpass', 500, 2600, 1.4, 0.06, 0.2, 0.45, out),
    swing: (t, o, out) => burst(t, 'bandpass', 700, 2200, 1.6, 0.04, 0.14, 0.36, out),
    shoot: (t, o, out) => { if (o.age === 'T') { tone('square', 1700, 260, t, 0.001, 0.13, 0.09, filt('lowpass', 4000, 1, out)); burst(t, 'highpass', 3000, 0, 0, 0.001, 0.05, 0.12, out); } else { tone('triangle', 240, 200, t, 0.001, 0.22, 0.3, out); burst(t + 0.02, 'bandpass', 1200, 2800, 1, 0.03, 0.12, 0.12, out); } },
    spell: (t, o, out) => (EL[o.el] || EL.default)(t, out),
    cast: (t, o, out) => { burst(t, 'bandpass', 400, 1800, 2.5, 0.18, 0.12, 0.14, out); tone('sine', 330, 660, t, 0.15, 0.12, 0.04, out); },
    heal: (t, o, out) => { arpeg(t, [72, 76, 79, 84], 0.07, 'bell', 0.8, out); burst(t, 'highpass', 5000, 0, 0, 0.1, 0.4, 0.05, out); },
    buff: (t, o, out) => { tone('triangle', 400, 1200, t, 0.08, 0.3, 0.1, out); arpeg(t + 0.1, [79, 86], 0.08, 'bell', 0.6, out); },
    death: (t, o, out) => { tone('sawtooth', 260, 50, t, 0.01, 0.5, 0.09, filt('lowpass', 900, 1, out)); burst(t + 0.15, 'lowpass', 700, 120, 0.6, 0.01, 0.4, 0.35, out); },
    coins: (t, o, out) => { for (let i = 0; i < 4; i++) metal(t + i * 0.06 + Math.random() * 0.02, 1900 + Math.random() * 700, 0.08, 0.25, out); },
    craft: (t, o, out) => { metal(t, 540, 0.2, 0.7, out); burst(t, 'bandpass', 2500, 0, 2, 0.001, 0.03, 0.3, out); metal(t + 0.22, 560, 0.16, 0.6, out); burst(t + 0.22, 'bandpass', 2500, 0, 2, 0.001, 0.03, 0.25, out); arpeg(t + 0.45, [79, 84], 0.07, 'bell', 0.6, out); },
    masterwork: (t, o, out) => { FX.craft(t, o, out); arpeg(t + 0.6, [84, 88, 91, 96], 0.06, 'bell', 0.7, out); },
    craftFail: (t, o, out) => { tone('sine', 180, 120, t, 0.002, 0.2, 0.4, out); burst(t, 'lowpass', 500, 0, 0, 0.001, 0.1, 0.3, out); INST.bell(t + 0.15, 64, 0.2, 0.35, out); INST.bell(t + 0.3, 60, 0.2, 0.35, out); },
    levelup: (t, o, out) => { arpeg(t, [67, 72, 76, 79, 84], 0.08, o.age === 'P' ? 'kalimba' : 'chip', 1.4, out); arpeg(t + 0.42, [84, 88, 91], 0.05, 'bell', 0.9, out); },
    ach: (t, o, out) => { INST.bell(t, 81, 0.3, 0.9, out); INST.bell(t + 0.12, 88, 0.4, 0.9, out); burst(t + 0.1, 'highpass', 6000, 0, 0, 0.05, 0.3, 0.06, out); },
    good: (t, o, out) => { INST.bell(t, 79, 0.2, 0.55, out); INST.bell(t + 0.08, 86, 0.3, 0.55, out); },
    bad: (t, o, out) => { INST.bell(t, 69, 0.2, 0.45, out); INST.bell(t + 0.1, 65, 0.3, 0.45, out); },
    nat20: (t, o, out) => { arpeg(t, [72, 79, 84, 88, 91], 0.05, 'bell', 0.9, out); burst(t, 'highpass', 5000, 0, 0, 0.05, 0.5, 0.08, out); },
    nat1: (t, o, out) => { tone('triangle', 330, 110, t, 0.01, 0.6, 0.18, out); tone('triangle', 336, 112, t, 0.01, 0.6, 0.12, out); },
    victory: (t, o, out) => { if (!musicWanted()) arpeg(t, [72, 76, 79, 84], 0.09, 'bell', 0.9, out); },
    defeat: (t, o, out) => { if (!musicWanted()) arpeg(t, [69, 65, 62, 57], 0.18, 'bell', 0.7, out); }
  };

  /* ---------- hooks ---------- */
  const ageNow = () => { const g = readGame(); return g && g.world === 'P' ? 'P' : g ? 'T' : lastAge; };
  // the battle scene's effects (app/vfx.js): wrap play/heal/buff/death so each swing, shot and spell sounds as it lands
  function wrapVFX() {
    const V = W.gocVFX; if (!V || V._snd) return; V._snd = true;
    const recOf = j => { let r = j && j.recipe; if (typeof r === 'string') { const a = r.split('|'); r = { fx: a[0], el: a[1], m: a[4] }; } return r || {}; };
    const play0 = V.play;
    V.play = function (canvas, job) {
      try {
        const r = recOf(job), sp = +(job && job.speed) || 1, age = ageNow();
        if (live()) {
          const m = r.m || 'melee', el = r.el || '';
          if (m === 'cast' || m === 'beam' || m === 'breath') sfx('cast', { el });
          else if (m === 'shoot') sfx('shoot', { age });
          else if (m !== 'self') sfx('swing');
          if (job && typeof job.onImpact === 'function') {
            const on0 = job.onImpact, magic = m === 'cast' || m === 'beam' || m === 'breath';
            job = Object.assign({}, job, { onImpact(i, hit) { try { sfx(hit ? (job.crit ? 'crit' : 'hit') : 'miss', { el: magic && hit ? el : '' }); } catch (e) {} return on0.apply(this, arguments); } });
          } else if (job && job.hit !== undefined) {
            const hit = Array.isArray(job.hit) ? job.hit.some(Boolean) : !!job.hit;
            sfx(hit ? (job.crit ? 'crit' : 'hit') : 'miss', { delay: 0.35 / sp });
          }
        }
      } catch (e) {}
      return play0.apply(this, [canvas, job]);
    };
    ['heal', 'buff', 'death'].forEach(k => { const f = V[k]; if (typeof f !== 'function') return; V[k] = function () { try { sfx(k); } catch (e) {} return f.apply(this, arguments); }; });
    V._sndPlay = true;
  }
  // the game log: level-ups, loot, achievements, crafting lines, and attacks when the scene isn't animating them
  const seen = {};
  function log(entries, c) {
    try {
      if (!c || !c.gid || !Array.isArray(entries) || !entries.length) return;
      const newest = entries[entries.length - 1].ts || 0;
      if (!(c.gid in seen)) { seen[c.gid] = newest; return; }
      const fresh = entries.filter(e => (e.ts || 0) > seen[c.gid]); seen[c.gid] = Math.max(seen[c.gid], newest);
      if (!fresh.length || !live() || document.visibilityState === 'hidden') return;
      const calm = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches || localStorage.getItem('goc-fx') === 'off'; } catch (e) { return false; } })();
      const sceneAnimates = !!(W.gocScene && W.gocScene.active && W.gocScene.active()) && !calm && !(W.gocSpeed && +W.gocSpeed() >= 4);
      let d = 0; const later = (n, o) => { sfx(n, Object.assign({ delay: d }, o || {})); d += 0.22; };
      fresh.slice(-6).forEach(e => {
        const t = String(e.text || ''), who = String(e.who || '');
        if (e.k === 'ach') return later('ach');
        if (/reaches level \d+/i.test(t)) return later('levelup', { age: ageNow() });
        if (/💰|Loot/.test(who) || /\bgains? \d+ (gp|sp|cp|coins|credits|scrip)\b/i.test(t)) later('coins');
        if (/Crafting/.test(who)) return; // app/craft.js calls craft() itself
        if (sceneAnimates) return;
        let atks = []; try { atks = W.gocFX && W.gocFX.test && W.gocFX.test.attacksOf ? W.gocFX.test.attacksOf(e) : []; } catch (x) {}
        if (atks.length) { atks.slice(0, 3).forEach(a => later(a.hit ? (a.crit ? 'crit' : 'hit') : 'miss')); return; }
        if (e.k !== 'dm') return;
        // the Table DM tells fights in sentences ("lands a blow on", "turns aside", "slips it"): one sound a sentence, five at most
        let n = 0;
        t.split(/(?<=[.!?])\s+/).forEach(x => {
          if (n >= 5) return; const k = sentenceSound(x); if (k) { later(k.n, k.o); n++; }
        });
      });
    } catch (e) {}
  }
  const S_CRIT = /\b(lands a critical hit|critically hits|crits)\b/i;
  const S_MISS = /\b(misses|turns aside|slips it|slips the|dodges|glances off|goes wide|fails to)\b/i;
  const S_HIT = /\b(lands a blow|solid strike|strikes|hits|for \d+ (?:\w+ )?damage|takes \d+)\b/i;
  const S_HEAL = /\b(regains? \d+|heals?|stops the bleeding|is stable|wounds knit)\b/i;
  const S_DOWN = /\b(drops|are both down|are all down|falls|is destroyed|is defeated|collapses)\b/i;
  const S_SPELL = /\b(fire|cold|frost|lightning|thunder|radiant|necrotic|acid|poison|force|psychic)\b damage|\b(uses|casts) [A-Z]/;
  function sentenceSound(x) {
    if (S_CRIT.test(x)) return { n: 'crit' };
    if (S_DOWN.test(x) && !/\bstill standing\b/i.test(x)) return { n: 'death' };
    if (S_MISS.test(x)) return { n: 'miss' };
    const m = x.match(/\b(fire|cold|frost|lightning|thunder|radiant|necrotic|acid|poison|force|psychic) damage/i);
    if (S_HIT.test(x)) return { n: 'hit', o: { el: m ? ({ frost: 'cold' }[m[1].toLowerCase()] || m[1].toLowerCase()) : '' } };
    if (S_SPELL.test(x)) return { n: 'cast' };
    if (S_HEAL.test(x)) return { n: 'heal' };
    return null;
  }
  function wrapLogs() {
    const Sc = W.gocScene;
    if (Sc && !Sc._snd) { Sc._snd = true; const l0 = Sc.log; Sc.log = function (entries, c) { try { log(entries, c); } catch (e) {} return l0.apply(this, arguments); }; }
  }
  function dice(o) {
    o = o || {}; if (!live()) return;
    if (o.at === 'throw') sfx('shake');
    else if (o.at === 'bounce') sfx('clack', { v: o.v });
    else if (o.at === 'result') {
      const w = String(o.word || '');
      if (o.keep === 20 && (o.sides || 20) === 20 && !o.many) sfx('nat20');
      else if (o.keep === 1 && (o.sides || 20) === 20 && !o.many) sfx('nat1');
      else if (/miss|fail/i.test(w)) sfx('bad');
      else if (/hit|success|crit/i.test(w)) sfx('good');
    }
  }
  function craft(made, tier) { sfx(!made ? 'craftFail' : (tier === 'Masterwork' || tier === 'Exquisite') ? 'masterwork' : 'craft'); }

  // a soft tick on buttons and chips (not while typing, not on the dice speed buttons)
  document.addEventListener('click', ev => {
    const b = ev.target && ev.target.closest && ev.target.closest('button,.chip,[role=button],a.btn');
    if (!b || b.disabled || b.closest('.gdice')) return;
    if (b.dataset && b.dataset.snd) return;
    sfx('tap');
  }, true);
  W.addEventListener('goc:recipe', ev => { const h = ev.detail && ev.detail.how; if (h === 'learned') sfx('good'); });

  /* ---------- the Sound sheet ---------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  function sliderRow(k, label) { const c = cfg(); return `<label class="sndRow"><span>${esc(label)}</span><input type="range" min="0" max="100" step="5" value="${+c[k] || 0}" data-sndv="${k}" aria-label="${esc(label)} volume"><b data-sndn="${k}">${+c[k] || 0}</b></label>`; }
  function html() {
    const c = cfg(), silent = !!navigator.audioSession;
    return `<h3>🔊 Sound</h3><p class="muted sndSm">Music and sound effects. These stay on this device.</p>
      <div class="setSeg sndSeg" role="group"><button class="chip${c.on ? ' on' : ''}" data-snd="on" aria-pressed="${c.on}">Sound on</button><button class="chip${!c.on ? ' on' : ''}" data-snd="off" aria-pressed="${!c.on}">Mute all</button></div>
      ${sliderRow('all', 'All sound')}${sliderRow('music', 'Music')}${sliderRow('fx', 'Effects')}
      <div class="row sndTry"><button class="chip" data-snd="try-music">▶ Hear the music</button><button class="chip" data-snd="try-fx">▶ Hear an effect</button></div>
      <p class="muted sndSm" id="sndNow">${esc(nowLine())}</p>
      <p class="muted sndSm">${silent ? 'On iPhone the sound follows the silent switch, and music from other apps keeps playing.' : 'Sound starts after your first tap and pauses when you leave the app.'}</p>`;
  }
  const MOODN = { title: 'Title', explore: 'Exploring', town: 'Town', fight: 'Fight', boss: 'Boss', victory: 'Victory', defeat: 'Defeat' };
  function nowLine() { const c = cfg(); if (!c.on) return 'Sound is off.'; if (!ctx || ctx.state !== 'running') return 'Tap anywhere to start the sound.'; if (!song) return c.music ? 'Music: waiting for the next piece.' : 'Music is off.'; return 'Now playing: ' + (MOODN[song.mood] || song.mood) + ' music, ' + (song.age === 'P' ? 'Primal Age' : 'Machine Age') + '.'; }
  function el() { let p = document.getElementById('sndPop'); if (!p) { p = document.createElement('div'); p.id = 'sndPop'; document.body.appendChild(p); } return p; }
  function draw() { const p = el(); p.innerHTML = `<div class="qolback" data-snd="close"></div><div class="invsheet qolsheet sndSheet" role="dialog" aria-label="Sound"><button class="chip qolx" data-snd="close" aria-label="Close">✕</button>${html()}</div>`; }
  function open() { try { if (W.gocSettings && W.gocSettings.close) W.gocSettings.close(); } catch (e) {} draw(); unlock(); }
  function close() { const p = document.getElementById('sndPop'); if (p) p.remove(); if (forced && forced.trial) { forced = null; moodTick(true); } }
  let trial = 0;
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-snd]'); if (!b) return;
    const k = b.dataset.snd; unlock();
    if (k === 'open') { ev.preventDefault(); open(); return; }
    if (k === 'close') { close(); return; }
    if (k === 'on' || k === 'off') { set({ on: k === 'on' }); if (k === 'on') { unlock(); setTimeout(() => { sfx('open'); moodTick(true); }, 80); } draw(); drawHooks(true); return; }
    if (k === 'mute') { set({ on: !cfg().on }); if (cfg().on) { unlock(); moodTick(true); } drawHooks(true); return; }
    if (k === 'try-music') { const L = ['explore', 'town', 'fight', 'boss', 'title']; forced = { age: ageNow(), mood: L[trial++ % L.length], trial: true }; if (!cfg().music) set({ music: 45 }); moodTick(true); b.textContent = '▶ ' + ({ explore: 'Exploring', town: 'Town', fight: 'Fight', boss: 'Boss', title: 'Title' })[forced.mood] + ' (tap for the next)'; return; }
    if (k === 'try-fx') { const L = ['hit', 'miss', 'crit', 'spell', 'heal', 'coins', 'craft', 'levelup']; const n = L[trial++ % L.length]; sfx(n, { el: ['fire', 'cold', 'lightning', 'radiant'][trial % 4], age: ageNow() }); return; }
  });
  document.addEventListener('input', ev => {
    const t = ev.target; if (!t || !t.dataset || !t.dataset.sndv) return;
    const k = t.dataset.sndv, v = Math.max(0, Math.min(100, +t.value || 0)); set({ [k]: v });
    const n = document.querySelector(`[data-sndn="${k}"]`); if (n) n.textContent = v;
  });
  document.addEventListener('change', ev => { const t = ev.target; if (t && t.dataset && (t.dataset.sndv === 'fx' || t.dataset.sndv === 'all')) sfx('hit'); });

  // the 🔊 buttons: in the More menu, next to Read the books, and in the ⚙️ Settings sheet. Added here, not in the page's
  // own markup, so the files other work changes stay as they are.
  let hookQ = false;
  function drawHooks(redo) {
    hookQ = false;
    const on = cfg().on;
    document.querySelectorAll('.moregrid').forEach(g => {
      if (!g.querySelector('[data-snd]')) g.insertAdjacentHTML('beforeend', `<button data-snd="open"><span>🔊</span>Sound</button><button data-snd="mute"><span>${on ? '🔈' : '🔇'}</span>${on ? 'Mute' : 'Unmute'}</button>`);
    });
    if (redo) document.querySelectorAll('.moregrid [data-snd="mute"]').forEach(b => { b.innerHTML = `<span>${on ? '🔈' : '🔇'}</span>${on ? 'Mute' : 'Unmute'}`; });
    const ob = document.getElementById('openBooks');
    if (ob && ob.parentElement && !ob.parentElement.querySelector('[data-snd]')) ob.insertAdjacentHTML('afterend', '<button class="ghost" data-snd="open">🔊 Sound</button>');
    const ss = document.querySelector('#setPop .setSheet');
    if (ss && !ss.querySelector('[data-snd]')) ss.insertAdjacentHTML('beforeend', '<h4 class="setH">Sound</h4><button class="chip" data-snd="open" style="min-height:44px">🔊 Music and effects</button>');
  }
  try { new MutationObserver(() => { if (!hookQ) { hookQ = true; requestAnimationFrame(() => drawHooks(false)); } }).observe(document.documentElement, { childList: true, subtree: true }); } catch (e) {}

  const css = document.createElement('style');
  css.textContent = `.sndSheet h3{margin:0 0 4px}.sndSm{font-size:12.5px;margin:6px 0 0}.sndSeg{display:flex;gap:6px;margin:10px 0 4px}.sndSeg .chip{min-height:44px;min-width:96px}
.sndSeg .chip.on{background:var(--acc);color:var(--panel);border-color:var(--acc);font-weight:700}
.sndSheet .sndRow{display:grid!important;grid-template-columns:6.5em minmax(0,1fr) 2.2em;align-items:center;gap:8px;margin:8px 0;min-height:44px}
.sndSheet .sndRow input{width:100%;height:32px;margin:0;accent-color:var(--acc)}.sndSheet .sndRow b{text-align:right;font-variant-numeric:tabular-nums}.sndSheet .sndRow span{font-weight:600}
.sndTry{gap:6px;flex-wrap:wrap;margin-top:6px}.sndTry .chip{min-height:44px}`;
  document.head.appendChild(css);

  // other scripts may load after this one: hook them once the page is ready
  const hookAll = () => { wrapVFX(); wrapLogs(); };
  hookAll(); document.addEventListener('DOMContentLoaded', hookAll); W.addEventListener('load', hookAll);

  W.gocSound = {
    sfx, dice, craft, log, cfg, set, open, close, unlock,
    mood(m, age) { forced = m ? { mood: m, age: age || ageNow() } : null; moodTick(true); },
    get state() { return { ctx: ctx ? ctx.state : 'none', song: curKey, unlocked }; },
    test: { sentenceSound, P, SC, INST, FX, EL, phrase, moodOf, scaleNote, chordOf, step: (s, n, t) => step(s, n, t), build, start, pump, get song() { return song; } }
  };
})();
