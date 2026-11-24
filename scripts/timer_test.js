// timer-behavior test: override interval, verify loop refreshes eta boxes
(function () {
  var out = {};
  // add a metro favorite whose station has an eta channel
  var st = null;
  for (var i = 0; i < M.list.length; i++) {
    if (DATA.metro.eta && DATA.metro.eta[M.list[i].id]) { st = M.list[i]; break; }
  }
  out.etaStation = st ? st.name : null;
  if (!st) return JSON.stringify(out);
  var added = window.__TY.toggleFav('metro', st.id);
  out.added = added;
  // verify interval callback exists & runs without exception (fetch will fail offline → still resolves)
  var called = false;
  var origFetch = window.fetch;
  window.fetch = function () { called = true; return Promise.resolve({ ok: false }); };
  try { favRefreshOnce(); } catch (e) { out.err = e.message; }
  window.fetch = origFetch;
  out.loopRan = called !== false;
  // cleanup favorite
  window.__TY.toggleFav('metro', st.id);
  return JSON.stringify(out);
})()
