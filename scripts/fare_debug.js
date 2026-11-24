// debug transit fare: count legs and fare contributions
(function () {
  var o = state.options[0];
  if (!o) return 'no options';
  var rows = o.legs.map(function (L) {
    if (L.type === 'metro') return { t: 'metro', line: L.line, stops: (L.stops || []).length };
    if (L.type === 'bus') {
      var km = busLegKm(L);
      return { t: 'bus', code: L.code, km: Math.round(km * 10) / 10, brt: isBRT(L.routeIdx),
        fare: busFare(km, isBRT(L.routeIdx)), stops: (L.stops || []).length };
    }
    return { t: 'walk', m: Math.round(L.meters || 0) };
  });
  return JSON.stringify({ nlegs: o.legs.length, rows: rows, fare: transitFareOf(o) });
})()
