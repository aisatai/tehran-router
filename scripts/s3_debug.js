// S3: west point → south point routing — check access to transit from both ends
(function () {
  var o = { kind: 'point', lat: 35.7180, lon: 51.3200 };
  var d = { kind: 'point', lat: 35.6450, lon: 51.4050 };
  var nearO = nearby(o.lat, o.lon, SET.radius, 'bus').slice(0, 4)
    .map(function (x) { return { code: x.s.code, name: x.s.name.slice(0, 20), d: Math.round(x.d) }; });
  var nearM = nearby(o.lat, o.lon, SET.radius, 'metro').slice(0, 3)
    .map(function (x) { return { id: x.s.id, name: x.s.name.slice(0, 20), d: Math.round(x.d) }; });
  var nearOD = nearby(d.lat, d.lon, SET.radius, 'bus').slice(0, 3)
    .map(function (x) { return { code: x.s.code, d: Math.round(x.d) }; });
  var nearMD = nearby(d.lat, d.lon, SET.radius, 'metro').slice(0, 2)
    .map(function (x) { return { id: x.s.id, d: Math.round(x.d) }; });
  var r = planAll(o, d, { startMin: 540, day: 'sat_wed', tempo: 'balanced' });
  return JSON.stringify({ nearO: nearO, nearMetroO: nearM, nearOD: nearOD, nearMetroD: nearMD,
    routed: r.length, total: r.length ? r[0].totalMin : null });
})()
