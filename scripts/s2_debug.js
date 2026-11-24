// investigate S2 (Tajrish→Azadegan should be line 1 direct) and S5 (3am service)
(function () {
  var out = {};
  /* S2: check if m1 and m45 are both on line 1 */
  var a = M.byId.get(1), b = M.byId.get(45);
  out.stations = { m1: a ? { name: a.name, lines: a.lines || Object.keys(a.line || {}) } : null,
    m45: b ? { name: b.name, lines: b.lines || Object.keys(b.line || {}) } : null };
  /* direct line-1 leg? */
  var r = planAll({ kind: 'node', nodeKey: 'm1' }, { kind: 'node', nodeKey: 'm45' },
    { startMin: 480, day: 'sat_wed', tempo: 'balanced' });
  out.s2_options = r.map(function (o) {
    return { label: o.label, total: o.totalMin,
      legs: o.legs.map(function (L) { return L.type + (L.line ? ':' + L.line : '') + (L.code ? ':' + L.code : ''); }).join('>') };
  });
  /* S5: what route at 3am? first/last of chosen legs */
  var r5 = planAll({ kind: 'point', lat: 35.7450, lon: 51.4950 },
    { kind: 'point', lat: 35.6712, lon: 51.4137 }, { startMin: 180, day: 'sat_wed', tempo: 'balanced' });
  out.s5 = r5.length ? r5[0].legs.map(function (L) {
    return { t: L.type, dep: L.depT != null ? Math.round(L.depT) : null, end: Math.round(L.endMin) };
  }) : null;
  return JSON.stringify(out);
})()
