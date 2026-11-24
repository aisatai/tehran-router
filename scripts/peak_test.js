// PEAK TEST: same OD at 8:00 (peak) vs 13:00 (off-peak) vs 22:30 (night)
(function () {
  function at(min) {
    var r = planAll({ kind: 'point', lat: 35.745, lon: 51.495 },
      { kind: 'point', lat: 35.6712, lon: 51.4137 },
      { startMin: min, day: 'sat_wed', tempo: 'balanced' });
    return r.length ? r[0] : null;
  }
  function info(o) {
    if (!o) return null;
    var bus = o.legs.filter(function (L) { return L.type === 'bus'; });
    return { total: o.totalMin, walk: Math.round(o.walkMeters),
      busLegs: bus.length, busRun: bus.map(function (L) { return Math.round(L.min); }) };
  }
  return JSON.stringify({ peak800: info(at(480)), offpeak1300: info(at(780)), night2230: info(at(1350)) });
})()
