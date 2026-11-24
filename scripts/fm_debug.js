// debug first-mile card logic on a far point origin
(function () {
  var o = { kind: 'point', lat: 35.6938, lon: 51.5100, label: 'x' };
  var r = planAll(o, { kind: 'node', nodeKey: 'm45' }, { startMin: 600, day: 'sat_wed', tempo: 'balanced' });
  if (!r.length) return 'NO ROUTE';
  var legs = r[0].legs.map(function (L) { return { t: L.type, m: Math.round(L.meters || 0), min: Math.round(L.min || 0) }; });
  var walk = r[0].legs.find(function (L) { return L.type === 'walk'; });
  var veh = r[0].legs.find(function (L) { return L.type !== 'walk'; });
  return JSON.stringify({
    nlegs: r[0].legs.length, legs: legs,
    walkMeters: walk ? Math.round(walk.meters || 0) : null,
    firstVeh: veh ? veh.type : null,
    threshold: 'dWalk < 300 → skip card'
  });
})()
