/* Grok (Builder), 2027-01-01: feed typewriter text with voice blips, and a more natural read-aloud voice.
   Jonathan asked for this on Jan 1. Self-contained: watches the story feed (#log), types new Dungeon Master and
   companion lines letter by letter, plays a short Web Audio blip per speaker, and wraps the page's read-aloud
   (S.tts, speechSynthesis in the standalone build). Settings live in localStorage 'goc-feedfx'. */
(function () {
  'use strict';
  if (window.gocFeedFX) return;
  const KEY = 'goc-feedfx';
  const SPEEDS = { off: 0, slow: 35, normal: 48, fast: 60 };
  const LONG_MAX_S = 7; // a long reply speeds up so it never takes longer than this
  function load() {
    let o = {};
    try { o = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
    return {
      speed: SPEEDS[o.speed] != null ? o.speed : 'normal',
      vol: Math.max(0, Math.min(100, o.vol == null ? 50 : +o.vol || 0)),
      mute: !!o.mute
    };
  }
  let cfg = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) {} }

  /* ---------- speakers ---------- */
  const hash = s => { let h = 2166136261; s = String(s || ''); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const WAVES = ['square', 'triangle', 'sine', 'sawtooth'];
  function voiceOf(kind, who) {
    if (kind === 'dm') return { freq: 440, wave: 'triangle', rate: 1, pitch: 1, key: 'dm' };
    const h = hash(who || kind);
    return { freq: 300 + (h % 9) * 55, wave: WAVES[(h >>> 4) % WAVES.length], rate: 0.94 + ((h >>> 8) % 5) * 0.03, pitch: 0.86 + ((h >>> 12) % 7) * 0.05, key: who || kind };
  }

  /* ---------- blips ---------- */
  let actx = null, lastBlip = 0;
  const blipLog = [];
  function audio() {
    if (!actx) { const C = window.AudioContext || window.webkitAudioContext; if (C) actx = new C(); }
    if (actx && actx.state === 'suspended') { try { actx.resume(); } catch (e) {} }
    return actx;
  }
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, () => { if (actx && actx.state === 'suspended') { try { actx.resume(); } catch (e) {} } }, { passive: true, capture: true }));
  function blip(v) {
    if (cfg.mute || cfg.vol <= 0) return;
    const now = performance.now();
    if (now - lastBlip < 28) return;
    lastBlip = now;
    const c = audio(); if (!c || c.state !== 'running') return;
    try {
      const t = c.currentTime;
      const o = c.createOscillator(), g = c.createGain();
      o.type = v.wave;
      o.frequency.setValueAtTime(v.freq, t);
      o.frequency.exponentialRampToValueAtTime(v.freq * 0.92, t + 0.04);
      const peak = 0.16 * (cfg.vol / 100) * (v.wave === 'square' || v.wave === 'sawtooth' ? 0.55 : 1);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
      o.connect(g); g.connect(c.destination);
      o.start(t); o.stop(t + 0.05);
      blipLog.push({ key: v.key, freq: v.freq, wave: v.wave, at: Math.round(now) });
      if (blipLog.length > 400) blipLog.splice(0, 200);
    } catch (e) {}
  }

  /* ---------- typewriter ---------- */
  const seen = new Set();
  let primed = false, logEl = null, queue = [], cur = null, raf = 0, lastFrame = 0;
  const typed = [];
  const isSys = el => /\b(sys|roll)\b/.test(el.className) || !el.querySelector(':scope > span.w');
  function kindOf(el) { return el.classList.contains('dm') ? 'dm' : el.classList.contains('party') ? 'party' : el.classList.contains('ach') ? 'ach' : el.classList.contains('act') ? 'act' : 'other'; }
  function textNodes(el) {
    const out = [];
    const w = el.querySelector(':scope > span.w');
    const walk = n => { for (const ch of n.childNodes) { if (ch === w) continue; if (ch.nodeType === 3) out.push(ch); else if (ch.nodeType === 1 && !ch.classList.contains('ffxSet')) walk(ch); } };
    walk(el);
    return out;
  }
  function keyOf(el) {
    if (el.__ffxKey) return el.__ffxKey;
    const nodes = textNodes(el);
    el.__ffxKey = kindOf(el) + '|' + ((el.querySelector(':scope > span.w') || {}).textContent || '') + '|' + nodes.map(n => n.__ffxFull != null ? n.__ffxFull : n.nodeValue).join('');
    return el.__ffxKey;
  }
  function entries() { return logEl ? [...logEl.children].filter(e => e.classList && e.classList.contains('e')) : []; }
  function hideFrom(item, n) {
    let left = n;
    for (const t of item.nodes) {
      const full = t.__ffxFull;
      if (left >= full.length) { if (t.nodeValue !== full) t.nodeValue = full; left -= full.length; }
      else { const v = full.slice(0, Math.max(0, left)); if (t.nodeValue !== v) t.nodeValue = v; left = -1e9; }
    }
  }
  function showAll(item) { for (const t of item.nodes) if (t.__ffxFull != null && t.nodeValue !== t.__ffxFull) t.nodeValue = t.__ffxFull; }
  function prepare(el) {
    const nodes = textNodes(el);
    for (const t of nodes) if (t.__ffxFull == null) t.__ffxFull = t.nodeValue;
    const text = nodes.map(t => t.__ffxFull).join('');
    const who = ((el.querySelector(':scope > span.w') || {}).textContent || '').trim();
    const k = kindOf(el);
    return { el, nodes, text, who, kind: k, voice: voiceOf(k === 'dm' ? 'dm' : 'npc', who), shown: 0, credit: 0, pause: 0 };
  }
  let seenCounts = new Map();
  function scan() {
    const el = document.getElementById('log');
    if (!el) { logEl = null; return; }
    logEl = el;
    const list = entries();
    // identical lines can repeat (the same shop list twice), so key each entry by its text and which repeat it is
    const nth = new Map();
    for (const e of list) { const b = keyOf(e); const n = (nth.get(b) || 0) + 1; nth.set(b, n); e.__ffxOcc = b + '#' + n; }
    if (!primed) { seenCounts = new Map(nth); primed = true; return; }
    let playerActed = false;
    const fresh = [];
    const left = new Map(seenCounts);
    for (const e of list) {
      const b = keyOf(e);
      if ((left.get(b) || 0) > 0) { left.set(b, left.get(b) - 1); continue; }
      if (e.classList.contains('act')) playerActed = true;
      const kind = kindOf(e);
      if ((kind === 'dm' || kind === 'party') && !isSys(e)) fresh.push(e);
    }
    seenCounts = new Map(nth);
    if (playerActed) finishAll();
    if (!fresh.length) { reapply(); return; }
    if (!SPEEDS[cfg.speed]) { for (const e of fresh) typed.push({ who: kindOf(e), instant: true }); return; }
    for (const e of fresh) queue.push(e);
    reapply();
    if (!cur) next();
  }
  function reapply() {
    // renderLog rebuilds the feed, so put the typing state back on the new elements
    if (cur) {
      const match = entries().find(e => e.__ffxOcc === cur.key);
      if (match && match !== cur.el) { cur.el = match; cur.nodes = textNodes(match); for (const t of cur.nodes) if (t.__ffxFull == null) t.__ffxFull = t.nodeValue; }
      if (match) hideFrom(cur, cur.shown);
    }
    for (const q of queue) {
      const k = q.__ffxOcc;
      const m = q.isConnected && logEl.contains(q) ? q : entries().find(e => e.__ffxOcc === k);
      if (m) { const it = prepare(m); hideFrom(it, 0); }
    }
  }
  function next() {
    cur = null;
    while (queue.length) {
      const e = queue.shift();
      const k = e.__ffxOcc;
      const m = e.isConnected && logEl && logEl.contains(e) ? e : entries().find(x => x.__ffxOcc === k);
      if (!m) continue;
      cur = prepare(m); cur.key = m.__ffxOcc;
      if (!cur.text.trim()) { showAll(cur); cur = null; continue; }
      hideFrom(cur, 0);
      cur.cps = Math.max(SPEEDS[cfg.speed] || 48, cur.text.length / LONG_MAX_S);
      typed.push({ who: cur.who, kind: cur.kind, len: cur.text.length, cps: Math.round(cur.cps), start: Math.round(performance.now()) });
      startLoop();
      return;
    }
  }
  function startLoop() { if (!raf) { lastFrame = performance.now(); raf = requestAnimationFrame(step); } }
  function step(now) {
    raf = 0;
    if (!cur) return;
    const dt = Math.min(250, now - lastFrame); lastFrame = now;
    if (cur.pause > 0) cur.pause -= dt;
    else {
      cur.credit += dt * cur.cps / 1000;
      let moved = 0;
      while (cur.credit >= 1 && cur.shown < cur.text.length && cur.pause <= 0) {
        cur.credit -= 1; cur.shown++; moved++;
        const ch = cur.text[cur.shown - 1], nx = cur.text[cur.shown] || '';
        if (/[.!?\u2026]/.test(ch) && (!nx || /[\s"'\u201d\u2019)]/.test(nx))) cur.pause = 170;
        else if (/[,;:]/.test(ch) && /\s/.test(nx)) cur.pause = 80;
        else if (ch === '\n') cur.pause = 120;
      }
      if (moved && /\S/.test(cur.text.slice(cur.shown - moved, cur.shown))) blip(cur.voice);
    }
    if (cur.shown >= cur.text.length) { const done = cur; showAll(done); done.el = null; typed[typed.length - 1] && (typed[typed.length - 1].end = Math.round(performance.now())); next(); if (cur) startLoop(); return; }
    hideFrom(cur, cur.shown);
    raf = requestAnimationFrame(step);
  }
  function finishCurrent() {
    if (!cur) return false;
    showAll(cur); cur = null; next();
    return true;
  }
  function finishAll() {
    const q = queue; queue = [];
    for (const e of q) { const m = e.isConnected && logEl && logEl.contains(e) ? e : entries().find(x => x.__ffxOcc === e.__ffxOcc); if (m) showAll(prepare(m)); }
    if (cur) { showAll(cur); cur = null; }
  }
  const busy = () => !!cur || queue.length > 0;

  // skip: tap or click the feed, or press a key, finishes the current line
  document.addEventListener('pointerdown', ev => {
    if (!cur) return;
    const log = document.getElementById('log');
    if (log && ev.target && (log.contains(ev.target) || (log.closest('.pb') && log.closest('.pb').contains(ev.target)))) finishCurrent();
  }, true);
  document.addEventListener('keydown', ev => {
    if (!cur || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (ev.key === 'Shift' || ev.key === 'Tab' || ev.key === 'Escape') return;
    finishCurrent();
  }, true);
  // a new player action finishes any typing at once
  document.addEventListener('click', ev => {
    const b = ev.target && ev.target.closest && ev.target.closest('#send,#queue,.optchips button,[data-opt]');
    if (b) finishAll();
  }, true);

  const mo = new MutationObserver(() => { try { scan(); } catch (e) { finishAll(); } });
  function watch() {
    const el = document.getElementById('log');
    if (el && el !== logEl) { mo.disconnect(); mo.observe(el, { childList: true, subtree: true }); logEl = el; scan(); }
    else if (!el) logEl = null;
    try { settings(); } catch (e) {}
  }
  setInterval(watch, 250);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();

  /* ---------- settings ---------- */
  function settings() {
    const log = document.getElementById('log');
    if (!log || !log.parentElement) return;
    let box = log.parentElement.querySelector('.ffxSet');
    if (box) return;
    box = document.createElement('details');
    box.className = 'ffxSet';
    box.style.cssText = 'margin:0 0 8px;font-size:13px';
    box.innerHTML = '<summary style="cursor:pointer" class="muted">\u2328\ufe0f Text and voice effects</summary>'
      + '<div class="row" style="gap:10px;flex-wrap:wrap;align-items:center;margin-top:6px">'
      + '<label class="row muted" style="gap:6px;margin:0">Typing speed <select data-ffx="speed" style="width:auto">'
      + '<option value="off">Off (instant)</option><option value="slow">Slow</option><option value="normal">Normal</option><option value="fast">Fast</option></select></label>'
      + '<label class="row muted" style="gap:6px;margin:0">Blip volume <input type="range" min="0" max="100" step="5" data-ffx="vol" style="width:110px"></label>'
      + '<label class="row muted" style="gap:6px;margin:0"><input type="checkbox" data-ffx="mute" style="width:auto"> Mute blips</label>'
      + '</div>';
    log.parentElement.insertBefore(box, log);
    sync(box);
    box.addEventListener('change', ev => {
      const t = ev.target, k = t.dataset && t.dataset.ffx;
      if (!k) return;
      if (k === 'speed') { cfg.speed = SPEEDS[t.value] != null ? t.value : 'normal'; if (!SPEEDS[cfg.speed]) finishAll(); }
      if (k === 'vol') { cfg.vol = +t.value; audio(); }
      if (k === 'mute') cfg.mute = !!t.checked;
      save(); sync(box);
    });
    box.addEventListener('input', ev => { const t = ev.target; if (t.dataset && t.dataset.ffx === 'vol') { cfg.vol = +t.value; save(); } });
    box.addEventListener('click', ev => ev.stopPropagation());
  }
  function sync(box) {
    box.querySelector('[data-ffx="speed"]').value = cfg.speed;
    box.querySelector('[data-ffx="vol"]').value = cfg.vol;
    box.querySelector('[data-ffx="mute"]').checked = cfg.mute;
  }

  /* ---------- read-aloud ---------- */
  const NUMW = { 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten', 12: 'twelve', 20: 'twenty', 100: 'one hundred' };
  function cleanForSpeech(t) {
    let s = String(t == null ? '' : t);
    s = s.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
    s = s.replace(/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/gm, ' ').replace(/\s*\|\s*/g, ', ');
    s = s.replace(/^\s{0,3}#{1,6}\s*/gm, '').replace(/^\s*>\s?/gm, '').replace(/^\s*[-+*\u2022]\s+/gm, '');
    s = s.replace(/[*_#\x60~]/g, '');
    try { s = s.replace(/\p{Extended_Pictographic}|\p{Emoji_Presentation}|\p{Regional_Indicator}|[\uFE0F\u200D\u20E3]/gu, ' '); } catch (e) { s = s.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\u2600-\u27BF\u2B00-\u2BFF]/g, ' '); }
    // dice notation: "2d6+1" -> "2 d 6 plus 1"
    s = s.replace(/\b(\d*)d(\d+)(?:\s*([+-])\s*(\d+))?\b/gi, (m, n, f, sg, b) => (n || '1') + ' d ' + f + (sg ? (sg === '+' ? ' plus ' : ' minus ') + b : ''));
    s = s.replace(/\b(\d+)\s*gp\b/gi, '$1 gold').replace(/\bgp\b/gi, 'gold');
    s = s.replace(/\b(\d+)\s*sp\b/g, '$1 silver').replace(/\b(\d+)\s*cp\b/g, '$1 copper');
    s = s.replace(/\bHP\b/g, 'hit points').replace(/\bAC\b/g, 'armor class').replace(/\bXP\b/g, 'experience points').replace(/\bDC\s*(\d+)/g, 'difficulty $1');
    s = s.replace(/\bvs\.?\s/gi, 'versus ');
    s = s.replace(/\s*\((?:\d+[^()]{0,40}?(?:vs|AC|DC)[^()]{0,30})\)/g, '');
    s = s.replace(/[\u2191\u2192\u2190\u2193\u2713\u2714\u2705\u274c\u2022\u25aa\u25cf]/g, ' ');
    s = s.replace(/[\u2014\u2013]/g, ', ');
    s = s.replace(/[ \t]+/g, ' ').replace(/\s+([,.!?;:])/g, '$1').replace(/\n{2,}/g, '\n').trim();
    return s;
  }
  const NOVELTY = /\b(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Ralph|Kathy|Princess|Hysterical|Deranged|Bad|Good)\b/i;
  function score(v) {
    const k = (v.name || '') + ' ' + (v.voiceURI || '');
    const lang = String(v.lang || '').replace('_', '-').toLowerCase();
    if (!/^en(-|$)/.test(lang) || /compact|eloquence/i.test(k) || NOVELTY.test(k)) return -100;
    let s = 0;
    if (/natural|neural/i.test(k)) s += 60;
    if (/premium/i.test(k)) s += 50;
    if (/enhanced/i.test(k)) s += 45;
    if (/siri/i.test(k)) s += 40;
    if (/google/i.test(k)) s += 30;
    if (/\b(Ava|Zoe|Evan|Nathan|Allison|Samantha|Serena|Aria|Jenny|Guy|Andrew|Emma|Brian|Sonia|Ryan|Libby|Ava)\b/i.test(k)) s += 8;
    if (/^en-(us|gb)/.test(lang)) s += 4;
    if (v.localService === false) s += 3;
    if (v.default) s += 1;
    return s;
  }
  function ranked() {
    let vs = [];
    try { vs = speechSynthesis.getVoices() || []; } catch (e) {}
    return vs.filter(v => score(v) > -100).sort((a, b) => score(b) - score(a));
  }
  function pickVoices() {
    const r = ranked();
    let ov = null; try { ov = localStorage.getItem('goc-voice'); } catch (e) {}
    const chosen = ov && r.find(v => v.name === ov || v.voiceURI === ov);
    const dm = chosen || r[0] || null;
    const npc = r.find(v => v !== dm && (!dm || String(v.lang).slice(0, 2) === String(dm.lang).slice(0, 2))) || r.find(v => v !== dm) || dm;
    return { dm, npc, ranked: r.map(v => v.name) };
  }
  // split into narration and quoted speech, then into sentences
  function segments(text) {
    const out = [];
    const re = /["\u201c]([^"\u201d]{2,}?)["\u201d]/g;
    let last = 0, m;
    const pushSentences = (s, quote) => {
      for (const p of s.split(/(?<=[.!?\u2026]["'\u201d\u2019)]?)\s+|\n+/)) { const x = p.trim(); if (x && /[\p{L}\p{N}]/u.test(x)) out.push({ text: x, quote }); }
    };
    while ((m = re.exec(text))) {
      if (m.index > last) pushSentences(text.slice(last, m.index), false);
      pushSentences(m[1], true);
      last = m.index + m[0].length;
    }
    if (last < text.length) pushSentences(text.slice(last), false);
    return out;
  }
  function stopNatural() { speakGen++; try { speechSynthesis.cancel(); } catch (e) {} }
  /* The page keeps its state S private, so the read-aloud is improved where every utterance passes: speechSynthesis.speak.
     Utterances queued together by the page's voice code are collected, cleaned, re-split into narration and quoted speech,
     and spoken sentence by sentence with natural voices and short pauses. */
  let installed = false, batch = [], batchTimer = 0, gen = 0;
  const spoken = [];
  function installSpeech() {
    if (installed || !('speechSynthesis' in window)) return;
    installed = true;
    const synth = window.speechSynthesis;
    const origSpeak = synth.speak.bind(synth);
    const origCancel = synth.cancel.bind(synth);
    synth.speak = function (u) {
      if (!u || u.__ffx) return origSpeak(u);
      batch.push(u);
      clearTimeout(batchTimer);
      batchTimer = setTimeout(flush, 40);
    };
    synth.cancel = function () { gen++; batch = []; clearTimeout(batchTimer); return origCancel(); };
    function flush() {
      const items = batch; batch = [];
      if (!items.length) return;
      const text = items.map(u => String(u.text || '')).join(' ');
      const last = items[items.length - 1];
      const my = ++gen;
      try { origCancel(); } catch (e) {}
      const segs = segments(cleanForSpeech(text));
      const finish = () => { try { if (typeof last.onend === 'function') last.onend(new Event('end')); } catch (e) {} };
      if (!segs.length) { finish(); return; }
      const v = pickVoices();
      let i = 0;
      const say = () => {
        if (my !== gen) return;
        if (i >= segs.length) { finish(); return; }
        const sg = segs[i++];
        const nu = new SpeechSynthesisUtterance(sg.text);
        nu.__ffx = true;
        const voice = sg.quote ? v.npc : v.dm;
        if (voice) { nu.voice = voice; nu.lang = voice.lang || 'en-US'; } else nu.lang = items[0].lang || 'en-US';
        const h = hash(sg.text.slice(0, 24));
        nu.rate = (sg.quote ? 1.0 : 0.96) + ((h % 5) - 2) * 0.015;
        nu.pitch = (sg.quote ? 1.06 : 0.98) + (((h >>> 5) % 5) - 2) * 0.02;
        nu.volume = items[0].volume == null ? 1 : items[0].volume;
        spoken.push({ text: sg.text, quote: sg.quote, voice: voice ? voice.name : null, rate: +nu.rate.toFixed(3), pitch: +nu.pitch.toFixed(3) });
        if (spoken.length > 200) spoken.splice(0, 100);
        let advanced = false;
        const go = () => { if (advanced) return; advanced = true; setTimeout(say, /[,;:]$/.test(sg.text) ? 120 : sg.quote ? 160 : 230); };
        nu.onend = go; nu.onerror = go;
        try { origSpeak(nu); } catch (e) { go(); }
      };
      say();
    }
  }
  installSpeech();

  window.gocFeedFX = {
    get cfg() { return Object.assign({}, cfg); },
    set(o) { Object.assign(cfg, o || {}); save(); if (!SPEEDS[cfg.speed]) finishAll(); },
    busy, finishCurrent, finishAll,
    blips: blipLog, typed, spoken,
    audioState: () => actx ? actx.state : 'none',
    voices: pickVoices, clean: cleanForSpeech, segments,
    queueLength: () => queue.length
  };
})();
