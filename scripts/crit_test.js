// critical test suite: real routing scenarios with map-picked points
(function () {
  var out = {};
  function plan(o, d, min) {
    var r = planAll(o, d, { startMin: min, day: 'sat_wed', tempo: 'balanced',
      transferPenalty: SET.transferPenalty, busKmh: SET.busKmh });
    return r.length ? r[0] : null;
  }
  /* S1: mixed metro+bus — شمال تهران (نقطه) → بازار بزرگ (جنوب) */
  var s1 = plan({ kind: 'point', lat: 35.7450, lon: 51.4950 },
                { kind: 'point', lat: 35.6712, lon: 51.4137 }, 480);
  out.s1 = s1 ? { total: s1.totalMin, transfers: s1.transfers,
    modes: s1.legs.map(function (L) { return L.type; }).join('>'),
    walkM: Math.round(s1.walkMeters) } : null;
  /* S2: pure metro — تجریش → آزادگان (خط ۱ مستقیم) */
  var s2 = plan({ kind: 'node', nodeKey: 'm1' }, { kind: 'node', nodeKey: 'm45' }, 480);
  out.s2 = s2 ? { total: s2.totalMin, transfers: s2.transfers,
    modes: s2.legs.map(function (L) { return L.type; }).join('>'),
    end: Math.round(s2.endMin) } : null;
  /* S3: bus-heavy — west point → south point */
  var s3 = plan({ kind: 'point', lat: 35.7180, lon: 51.3200 },
                { kind: 'point', lat: 35.6450, lon: 51.4050 }, 540);
  out.s3 = s3 ? { total: s3.totalMin, transfers: s3.transfers,
    modes: s3.legs.map(function (L) { return L.type; }).join('>'),
    buses: s3.legs.filter(function (L) { return L.type === 'bus'; }).length } : null;
  /* S4: near-distance walk only */
  var s4 = plan({ kind: 'point', lat: 35.7000, lon: 51.4000 },
                { kind: 'point', lat: 35.7060, lon: 51.4060 }, 600);
  out.s4 = s4 ? { total: s4.totalMin, modes: s4.legs.map(function (L) { return L.type; }).join('>') } : 'walk-only?';
  /* S5: no-service at 3am */
  var s5 = plan({ kind: 'point', lat: 35.7450, lon: 51.4950 },
                { kind: 'point', lat: 35.6712, lon: 51.4137 }, 180);
  out.s5 = s5 ? 'route found at 3am?!' : 'no service (correct)';
  return JSON.stringify(out);
})()
