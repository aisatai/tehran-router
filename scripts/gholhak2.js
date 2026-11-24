// verify: Tajrish(m28) adjacency → 101; what is 101? and what is 100 (قلهک)?
(function () {
  var s101 = M.byId.get(101);
  var s100 = M.byId.get(100);
  var adj101 = (MADJ.get(101) || []).map(function (e) { return { to: e.to, name: (M.byId.get(e.to) || {}).name, time: e.time, line: e.line }; });
  var adj100 = (MADJ.get(100) || []).map(function (e) { return { to: e.to, name: (M.byId.get(e.to) || {}).name, time: e.time, line: e.line }; });
  return JSON.stringify({
    s101: { id: 101, name: s101 && s101.name },
    s100: { id: 100, name: s100 && s100.name },
    adj101: adj101, adj100: adj100
  });
})()
