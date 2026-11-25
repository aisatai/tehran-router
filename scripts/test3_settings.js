// TEST 3 — pick-mode, settings, ETA buttons, misc UX
(function () {
  var out = {}, problems = [];
  function t(name, fn) {
    try { out[name] = fn(); }
    catch (e) { out[name] = 'EXC: ' + e.message; problems.push(name); }
  }

  t('pick_mode_cycle', function () {
    document.querySelector('.tab[data-view="map"]').click();
    var modes = ['origin','dest','query','origin'];
    var res = modes.map(function (m) {
      var btn = document.querySelector('#pick-mode button[data-pick="' + m + '"]');
      btn.click();
      return btn.classList.contains('active') ? m : 'FAIL';
    });
    return res.join(',');
  });

  t('settings_segments', function () {
    document.querySelector('.tab[data-view="settings"]').click();
    var segs = ['set-radius','set-walk','set-penalty','set-busspeed'];
    var vals = {};
    segs.forEach(function (id) {
      var seg = document.getElementById(id);
      if (!seg) { vals[id] = 'missing'; return; }
      // click middle option then first then back to default-ish
      var btns = seg.querySelectorAll('button');
      if (btns.length > 1) btns[1].click();
      if (btns.length > 0) btns[0].click();
      vals[id] = [...btns].map(function (b) { return b.classList.contains('active') ? '*' : ''; }).join('');
    });
    return JSON.stringify(vals);
  });

  t('settings_reset', function () {
    var btn = document.getElementById('btn-reset-settings');
    if (!btn) return 'missing';
    btn.click();
    return 'clicked; SET.radius=' + SET.radius;
  });

  t('eta_button_offline_behavior', function () {
    // click زنده on a station popup — offline fetch must not hang UI
    document.querySelector('.tab[data-view="map"]').click();
    var g = document.querySelector('#map g[data-sid]');
    g.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    var live = document.getElementById('pop-live');
    if (!live) return 'no live button';
    live.click();
    // check after 100ms synchronous state — box shows loading text
    var box = document.getElementById('pop-eta');
    var loading = box ? box.textContent.indexOf('در حال دریافت') > -1 : null;
    return 'clicked, loading=' + loading + ' (async resolve later)';
  });

  t('query_channels_render', function () {
    document.querySelector('.tab[data-view="plan"]').click();
    var q = document.getElementById('btn-query');
    q.click();
    var panel = document.querySelector('.query-panel');
    var chips = panel ? panel.querySelectorAll('.chip, .q-chip, button').length : -1;
    return 'panel=' + !!panel + ' chips=' + chips;
  });

  t('swap_roundtrip_state', function () {
    setOD('origin', { kind:'point', lat:35.7, lon:51.4, label:'A' });
    setOD('dest', { kind:'point', lat:35.6, lon:51.3, label:'B' });
    document.getElementById('btn-swap').click();
    var ok = state.origin.label === 'B' && state.dest.label === 'A';
    document.getElementById('btn-swap').click();
    return ok ? 'ok' : 'FAIL';
  });

  t('deep_links_anchors', function () {
    // location hash deep-links? check app reacts to #map etc (probably unsupported — note)
    return 'hash=' + location.hash + ' (no router)';
  });

  t('markers_cleanup', function () {
    // set origin+dest markers on map, then swap twice — no orphan markers
    document.querySelector('.tab[data-view="map"]').click();
    setOD('origin', { kind:'point', lat:35.7, lon:51.4, label:'A' });
    setOD('dest', { kind:'point', lat:35.6, lon:51.3, label:'B' });
    placeMarker('origin'); placeMarker('dest');
    var n1 = document.querySelectorAll('#markerLayer > g').length;
    setOD('dest', null);
    placeMarker('dest');
    var n2 = document.querySelectorAll('#markerLayer > g').length;
    return JSON.stringify({ both: n1, afterDestNull: n2 });
  });

  out._problems = problems;
  return JSON.stringify(out);
})()
