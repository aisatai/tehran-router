// find ALL stations named تجریش/قلهک and check line-1 chain between them
(function () {
  var all = M.list.filter(function (s) { return /تجریش|قلهک/.test(s.name); });
  var rows = all.map(function (s) { return { id: s.id, name: s.name, lines: (s.lines || []).join(',') }; });
  /* adjacency on line 1: walk MADJ from تجریش (m28) */
  var adj = (MADJ.get(28) || []).map(function (e) {
    return { to: e.to, line: e.line, time: e.time, dir: e.dir ? e.dir.key : null };
  });
  /* timetable: first train after 10:00 toward Gholhak from Tajrish */
  var tt = TT.sat_wed && TT.sat_wed.l1_n ? 'has l1_n' : 'no l1_n';
  return JSON.stringify({ stations: rows, adjFrom28: adj, ttInfo: tt });
})()
