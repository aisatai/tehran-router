// verify metro timing vs official timetable: line 1 Tajrish → Gholhak (adjacent)
(function () {
  /* travel time between adjacent stations from the app's timetable vs reality */
  var out = {};
  /* find Tajrish + Gholhak ids on line 1 */
  var t = null, g = null;
  for (const s of M.list) {
    if (norm(s.name) === 'تجریش') t = t || s;
    if (norm(s.name) === 'قلهک') g = g || s;
  }
  out.ids = { tajrish: t && t.id, gholhak: g && g.id };
  /* run a route and read dep/arr of the metro leg */
  var r = planAll({ kind: 'node', nodeKey: 'm' + (t && t.id) },
    { kind: 'node', nodeKey: 'm' + (g && g.id) },
    { startMin: 600, day: 'sat_wed', tempo: 'balanced' });
  if (r.length) {
    var metro = r[0].legs.filter(function (L) { return L.type === 'metro'; })[0];
    out.leg = metro ? { line: metro.line, dep: Math.round(metro.depT), end: Math.round(metro.endMin),
      stops: metro.stops.map(function (s) { return s.name; }) } : null;
    out.total = r[0].totalMin;
  } else out.leg = 'no route';
  return JSON.stringify(out);
})()
