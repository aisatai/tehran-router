// verify timeline rendering of the same route (stops should have names)
(function () {
  var r = planAll({ kind: 'node', nodeKey: 'm28' }, { kind: 'node', nodeKey: 'm100' },
    { startMin: 600, day: 'sat_wed', tempo: 'balanced' });
  var metro = r[0].legs.filter(function (L) { return L.type === 'metro'; })[0];
  return JSON.stringify({
    stops: metro.stops.map(function (s) { return s ? s.name : 'NULL'; }),
    stations: (metro.stations || []).map(function (s) { return s ? s.name : 'NULL'; }),
    dep: Math.round(metro.depT), end: Math.round(metro.endMin)
  });
})()
