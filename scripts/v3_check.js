// final algo validation:
// V1: does a route that benefits from m2m (line7→line2 via Towhid) use it?
// V2: bus leg wait — check depT-phase logic explicitly (8:00 vs 13:00)
// V3: peak vs off-peak in-vehicle times differ
(function () {
  var out = {};
  /* V2/V3 — examine a bus-heavy OD and read wait+run of bus legs */
  function busLegTimes(startMin) {
    var r = planAll({ kind: 'point', lat: 35.718, lon: 51.35 },
      { kind: 'point', lat: 35.62, lon: 51.45 },
      { startMin: startMin, day: 'sat_wed', tempo: 'balanced' });
    if (!r.length) return null;
    var o = r[0];
    var bl = o.legs.filter(function (L) { return L.type === 'bus'; })[0];
    if (!bl) return { note: 'no bus leg', modes: o.legs.map(function (L) { return L.type; }).join('>') };
    /* walk to stop ends at ~startMin; bus depT = startMin + walk + wait */
    var walkBefore = 0;
    for (var i = 0; i < o.legs.length; i++) { if (o.legs[i] === bl) break; if (o.legs[i].type === 'walk') walkBefore += o.legs[i].min; }
    var wait = bl.depT != null ? Math.round(bl.depT - (startMin + walkBefore)) : null;
    return { depT: bl.depT != null ? Math.round(bl.depT) : null, waitAfterWalk: wait,
      runMin: Math.round(bl.min), stops: (bl.stops || []).length,
      startMin: startMin, walkBefore: Math.round(walkBefore) };
  }
  out.peak800 = busLegTimes(480);
  out.offpeak1300 = busLegTimes(780);
  /* V1 — Towhid area: from Sharif Univ (line2) to Meydan-e Vali'asr (line4?) crossing */
  var v1 = planAll({ kind: 'node', nodeKey: 'm' + (function () {
      for (var i = 0; i < M.list.length; i++) if (M.list[i].name === 'توحید') return M.list[i].id;
    })() }, { kind: 'node', nodeKey: 'm' + (function () {
      for (var i = 0; i < M.list.length; i++) if (M.list[i].name === 'مدافعان سلامت') return M.list[i].id;
    })() }, { startMin: 600, day: 'sat_wed', tempo: 'balanced' });
  out.v1_towhid2modafan = v1.map(function (o) {
    return o.label + ' ' + o.totalMin + 'm: ' + o.legs.map(function (L) {
      return L.type === 'walk' ? 'walk(' + Math.round(L.meters || 0) + ')' :
        L.type + (L.line || '') + '(' + Math.round(L.min) + ')';
    }).join('>');
  }).slice(0, 3);
  return JSON.stringify(out);
})()
