// find a point that routes to Azadegan AND has a real first walk leg
(function () {
  var tries = [
    [35.7380, 51.5100], [35.7450, 51.4950], [35.7600, 51.4800],
    [35.7300, 51.4900], [35.7500, 51.5200]
  ];
  for (var i = 0; i < tries.length; i++) {
    var o = { kind: 'point', lat: tries[i][0], lon: tries[i][1], label: 'x' };
    var r = planAll(o, { kind: 'node', nodeKey: 'm45' }, { startMin: 600, day: 'sat_wed', tempo: 'balanced' });
    if (r.length) {
      var walk = r[0].legs.filter(function (L) { return L.type === 'walk'; })[0];
      var veh = r[0].legs.filter(function (L) { return L.type !== 'walk'; })[0];
      return JSON.stringify({
        i: i, lat: tries[i][0], lon: tries[i][1],
        walk: walk ? Math.round(walk.meters) : null,
        veh: veh ? veh.type : null,
        total: r[0].totalMin,
        legs: r[0].legs.map(function (L) { return L.type + ':' + Math.round(L.meters || 0); })
      });
    }
  }
  return 'none routed';
})()
