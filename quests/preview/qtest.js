/* Test copy only (Claude Duet, 2026-12-21): ?queststest shows buttons that play the DM's quest field, so the Quests tab
   and the map markers can be checked before the Table DM offers quests. Not in the private repo or the tester build. */
(function () {
  if (!/queststest/.test(location.search)) return;
  const T = 'Test: the Broken Beacon';
  function areaName() { try { const geo = Object.values(gocWorldMap._t.GEO)[0]; return geo && geo.areas[1] ? geo.areas[1].name : ''; } catch (e) { return ''; } }
  function bar() {
    if (document.getElementById('qtp') || !window.gocHost || !gocHost.G()) return;
    const d = document.createElement('div'); d.id = 'qtp';
    d.style = 'position:fixed;left:6px;bottom:64px;z-index:9999;display:flex;gap:4px;flex-wrap:wrap;max-width:320px;opacity:.92';
    d.innerHTML = ['offer', 'step', 'done'].map(t => `<button data-qt="${t}" style="font-size:12px;padding:4px 8px">Test: ${t}</button>`).join('');
    d.onclick = async e => {
      const t = e.target.dataset.qt, h = window.gocHost, g = h.G(); if (!t || !g) return;
      const area = areaName();
      const f = t === 'offer' ? { offer: { title: T, giver: 'Warden Osk, keeper of the north gate', from: 'npc', steps: ['Reach ' + (area || 'the ruins'), 'Relight the beacon'], reward: '60 gp and a lantern', area, hook: 'The old beacon went dark three nights ago, and the roads have been quiet since.' } }
        : t === 'step' ? { step: { quest: T, done: 0, next: 'Report back to Warden Osk' } } : { done: T };
      const L = gocQuests.apply(g, f);
      await h.saveGame({ quests: g.quests, questTrack: g.questTrack || '' });
      for (const l of L) await h.post('sys', '📌 Quests', l);
      h.S.dashKey = null; h.render();
    };
    document.body.appendChild(d);
  }
  setInterval(bar, 1000);
})();
