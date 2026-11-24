// check each of the 10 m2m pairs: would a cross-line route between their
// neighborhoods prefer the walk edge over a formal interchange?
(function () {
  var results = [];
  M.list.forEach(function (s) {
    (M2M_WALK.get(s.id) || []).forEach(function (w) {
      if (!m2mUseful(s.id, w.id)) return;
      /* route FROM station A TO station B (cross-line demand):
         direct walk vs what the router returns */
      var r = planAll({ kind: 'node', nodeKey: 'm' + s.id },
        { kind: 'node', nodeKey: 'm' + w.id },
        { startMin: 600, day: 'sat_wed', tempo: 'balanced' });
      if (!r.length) { results.push({ pair: s.name + '→' + M.byId.get(w.id).name, note: 'no route' }); return; }
      var o = r[0];
      var usedWalk = o.legs.some(function (L) { return L.type === 'walk' && (L.meters || 0) > 300; });
      results.push({ pair: s.name + '→' + M.byId.get(w.id).name,
        total: o.totalMin, transfers: o.transfers,
        modes: o.legs.map(function (L) { return L.type; }).join('>'),
        walk: Math.round(o.walkMeters), usedLongWalk: usedWalk });
    });
  });
  return JSON.stringify(results.slice(0, 10));
})()
