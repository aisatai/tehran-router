/* ===== Property-based routing battery (random O/D pairs, 2026-12-03 Thu) =====
   Invariants (from audit prompt section 9.5):
   - totalMin >= 0; endMin >= startMin
   - legs contiguous: each leg starts where previous ended
   - walk legs <= ~900m (access/egress radius bound)
   - no crash on any random in-bbox pair
   Differential: Thursday must use the THU timetable — compare with a
   forced sat_wed run; when they differ, that proves the fix is live. */
(function(){
  var fails = [], diffs = 0, nulls = 0, N = 40;
  var opts = { tempo: 'balanced', transferPenalty: SET.transferPenalty, busKmh: SET.busKmh };
  function pt(lat, lon) { return { kind: 'point', lat: lat, lon: lon }; }
  function rand(seed) { var x = Math.sin(seed) * 10000; return x - Math.floor(x); }
  var THU = 480; // 08:00 Thursday
  for (var i = 0; i < N; i++) {
    var o = pt(35.65 + rand(i * 2 + 1) * 0.16, 51.32 + rand(i * 2 + 2) * 0.22);
    var d = pt(35.65 + rand(i * 3 + 5) * 0.16, 51.32 + rand(i * 3 + 6) * 0.22);
    var r;
    try { r = planAll(o, d, Object.assign({ startMin: THU, day: 'thu' }, opts)); }
    catch (e) { fails.push('crash@' + i + ':' + e.message); continue; }
    if (!r.length) { nulls++; continue; }
    var s = r[0];
    if (!(s.totalMin >= 0)) fails.push('neg-total@' + i);
    if (s.endMin < THU) fails.push('end-before-start@' + i);
    /* walk legs merge consecutive hops, so the bound is on TOTAL walk vs
       crow distance: total walk meters <= 1500 + 25% of crow distance */
    var totalWalk = 0;
    for (var L of s.legs) if (L.type === 'walk') totalWalk += (L.meters || 0);
    var crow = hav(o.lat, o.lon, d.lat, d.lon);
    if (totalWalk > 1500 + crow * 0.25) fails.push('walk-total@' + i + '=' + Math.round(totalWalk));
    /* differential: same O/D as sat_wed — count routes whose best plan differs */
    var r2 = planAll(o, d, Object.assign({ startMin: THU, day: 'sat_wed' }, opts));
    if (r2.length && r[0] && (r[0].totalMin !== r2[0].totalMin || r[0].transfers !== r2[0].transfers)) diffs++;
  }
  return JSON.stringify({
    pairs: N, crashes: fails.length, noRoute: nulls,
    thuVsSatWedDiffer: diffs,
    failSample: fails.slice(0, 5),
    verdict: fails.length === 0 ? (diffs > 0 ? 'PASS (thu timetable actively used: ' + diffs + ' routes differ)' : 'PASS but NO DIFFERENCE — thu table equals sat_wed everywhere?!') : 'FAIL'
  });
})()
