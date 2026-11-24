// S5 investigation: which bus routes claim service at ~3:05 (dep 203 at start 180)
(function () {
  var r = planAll({ kind: 'point', lat: 35.7450, lon: 51.4950 },
    { kind: 'point', lat: 35.6712, lon: 51.4137 }, { startMin: 180, day: 'sat_wed', tempo: 'balanced' });
  if (!r.length) return 'no route';
  var rows = [];
  for (const L of r[0].legs) {
    if (L.type === 'bus') {
      var tt = (BTT.get(L.routeIdx) || {}).sat_wed || BTT_DEFAULT;
      var route = DATA.bus.routes[L.routeIdx] || [];
      rows.push({ code: route[1], first: tt.first, last: tt.last, gap: tt.gap,
        dep: Math.round(L.depT) });
    }
  }
  return JSON.stringify({ busLegs: rows,
    note: 'BTT_DEFAULT first=5:30;  dep 203 means route claims first<=203' });
})()
