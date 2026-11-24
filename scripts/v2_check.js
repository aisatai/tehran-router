// deep-check new algorithm: bus wait realism + m2m transfers + alt option
(function () {
  var out = {};
  function legsInfo(r) {
    return r.legs.map(function (L) {
      if (L.type === 'bus') return 'bus' + L.code + '(' + Math.round(L.min) + 'm' +
        (L.depT != null ? ',dep' + Math.round(L.depT) : '') + ')';
      if (L.type === 'metro') return 'm' + (L.line || '') + '(' + Math.round(L.min) + 'm)';
      return 'walk(' + Math.round(L.meters || 0) + 'm)';
    }).join(' > ');
  }
  /* B1: heavy bus route at 8:00 (peak) — wait should reflect phase & dwell */
  var b1 = planAll({ kind: 'point', lat: 35.718, lon: 51.35 },
    { kind: 'point', lat: 35.62, lon: 51.45 }, { startMin: 480, day: 'sat_wed', tempo: 'balanced' });
  out.b1 = b1.map(function (o) { return o.label + ' ' + o.totalMin + 'm: ' + legsInfo(o); }).slice(0, 4);
  /* B2: same at 13:00 (off-peak) — should be faster than peak */
  var b2 = planAll({ kind: 'point', lat: 35.718, lon: 51.35 },
    { kind: 'point', lat: 35.62, lon: 51.45 }, { startMin: 780, day: 'sat_wed', tempo: 'balanced' });
  out.b2 = b2.length ? b2[0].label + ' ' + b2[0].totalMin + 'm: ' + legsInfo(b2[0]) : 'none';
  /* M2M check: count metro-metro walk edges in the DB */
  out.m2mCount = 0; out.m2mSample = [];
  M.list.forEach(function (s) {
    var ws = (M2M_WALK.get(s.id) || []).filter(function (w) { return m2mUseful(s.id, w.id); });
    if (ws.length) {
      out.m2mCount++;
      if (out.m2mSample.length < 4 && ws.length) {
        out.m2mSample.push(s.name + '→' + (M.byId.get(ws[0].id) || {}).name + ':' + Math.round(ws[0].meters) + 'm');
      }
    }
  });
  /* arrival-mode sanity with new algo */
  var am = window.__TY.test && window.__TY.test.arriveBySearch;
  return JSON.stringify(out);
})()
