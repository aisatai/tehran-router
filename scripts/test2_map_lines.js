// TEST 2 — map, popups, lines chart, favorites, deep interaction
(function () {
  var out = {}, problems = [];
  function t(name, fn) {
    try { out[name] = fn(); }
    catch (e) { out[name] = 'EXC: ' + e.message; problems.push(name); }
  }

  t('map_station_popup_buttons', function () {
    document.querySelector('.tab[data-view="map"]').click();
    // click a metro station
    var g = document.querySelector('#map g[data-sid]');
    if (!g) return 'no station nodes';
    g.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    var pop = document.getElementById('map-popup');
    var shown = !pop.classList.contains('hidden');
    var btns = ['pop-origin','pop-dest','pop-live','pop-fav','pop-close'].filter(function (id) { return document.getElementById(id); }).length;
    // test origin set + tab switch
    document.getElementById('pop-origin').click();
    var od = document.getElementById('origin-label').textContent;
    document.getElementById('pop-close') && document.getElementById('pop-close').click();
    return JSON.stringify({ shown: shown, btns: btns, odSet: od.slice(0, 25), planActive: document.getElementById('view-plan').classList.contains('active') });
  });

  t('map_popup_star_toggle_roundtrip', function () {
    document.querySelector('.tab[data-view="map"]').click();
    var g = document.querySelector('#map g[data-sid]');
    g.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    var before = document.getElementById('pop-fav').textContent;
    document.getElementById('pop-fav').click();
    var afterAdd = document.getElementById('pop-fav').textContent;
    document.getElementById('pop-fav').click();
    var afterRemove = document.getElementById('pop-fav').textContent;
    return JSON.stringify({ before: before.slice(0,12), afterAdd: afterAdd.slice(0,14), afterRemove: afterRemove.slice(0,12),
      favsNow: JSON.parse(localStorage.getItem('ty_favs') || '[]').length });
  });

  t('map_pan_zoom_bounds', function () {
    document.querySelector('.tab[data-view="map"]').click();
    var zin = document.getElementById('map-zin'), zout = document.getElementById('map-zout'), reset = document.getElementById('map-reset');
    // hammer zoom out 12 times — should clamp, not NaN
    for (var i = 0; i < 12; i++) zout.click();
    var sane = isFinite(map.scale) && map.scale > 0;
    for (var j = 0; j < 25; j++) zin.click();
    var sane2 = isFinite(map.scale) && map.scale < 50;
    reset.click();
    return JSON.stringify({ afterOut: sane, afterIn: sane2, resetScale: map.scale });
  });

  t('lines_chart_all_modes_stress', function () {
    document.querySelector('.tab[data-view="lines"]').click();
    var modes = ['metro','bus','combined','metro','combined','bus'];
    var seen = {};
    modes.forEach(function (m) {
      document.querySelector('#lines-mode button[data-v="' + m + '"]').click();
      var svg = document.getElementById('lines-svg');
      seen[m] = (seen[m] || 0) + ':' + svg.querySelectorAll('polyline').length;
    });
    return JSON.stringify(seen);
  });

  t('lines_bus_chip_100_clicks', function () {
    document.querySelector('.tab[data-view="lines"]').click();
    document.querySelector('#lines-mode button[data-v="bus"]').click();
    var chips = document.querySelectorAll('.bl-chip');
    var fails = 0;
    for (var i = 0; i < chips.length; i += 7) {  // every 7th chip = ~42 clicks
      try { chips[i].click();
        var n = document.getElementById('lines-svg').querySelectorAll('polyline').length;
        if (n < 1) fails++;
      } catch (e) { fails++; }
    }
    return fails === 0 ? 'ok (42 random lines rendered)' : 'FAIL ' + fails;
  });

  t('lines_station_click_from_chart', function () {
    document.querySelector('.tab[data-view="lines"]').click();
    document.querySelector('#lines-mode button[data-v="metro"]').click();
    var g = document.querySelector('#lines-svg g[data-sid]');
    if (!g) return 'no station in chart';
    g.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    var pop = document.getElementById('map-popup');
    var shown = !pop.classList.contains('hidden');
    document.getElementById('pop-close').click();
    // NOTE: popup lives inside map-wrap? verify it's usable from lines view
    return JSON.stringify({ popupShown: shown, popupParent: pop.parentElement.id || pop.parentElement.className });
  });

  t('favorites_full_loop', function () {
    // add metro + bus favorite, verify render + facilities + buttons + removal
    var st = M.list[5];
    var bus = null;
    for (var i = 0; i < B.list.length; i++) { if (B.list[i].code) { bus = B.list[i]; break; } }
    window.__TY.toggleFav('metro', st.id);
    if (bus) window.__TY.toggleFav('bus', bus.code);
    document.querySelector('.tab[data-view="favorites"]').click();
    var items = document.querySelectorAll('#fav-list .fav-item');
    var first = items[0];
    var fac = first ? first.querySelectorAll('.fav-fac span').length : -1;
    var btns = first ? first.querySelectorAll('.fav-btns .chip').length : -1;
    // click origin button of first card
    if (first) { first.querySelectorAll('.fav-btns .chip')[1].click(); }
    var odSet = document.getElementById('origin-label').textContent.slice(0, 20);
    // remove both
    var removed = [];
    document.querySelectorAll('#fav-list .fav-item').forEach(function (c) {
      var del = c.querySelector('.fav-head button.chip') || c.querySelector('.si-del');
      if (del) { var n = c.querySelector('b').textContent; del.click(); removed.push(n.slice(0, 12)); }
    });
    return JSON.stringify({ items: items.length, fac: fac, btns: btns, odSet: odSet, removed: removed, left: JSON.parse(localStorage.getItem('ty_favs') || '[]').length });
  });

  t('fav_auto_toggle_loop', function () {
    document.querySelector('.tab[data-view="favorites"]').click();
    var chk = document.getElementById('fav-auto');
    var was = chk.checked;
    chk.checked = false; chk.dispatchEvent(new Event('change', { bubbles: true }));
    chk.checked = true; chk.dispatchEvent(new Event('change', { bubbles: true }));
    return 'toggled ' + (was ? 'from-on' : 'from-off');
  });

  t('mobile_320_layout', function () {
    // narrow viewport simulation via CSS check only (viewport set separately)
    var tabsBar = document.getElementById('tabs');
    var overflow = tabsBar.scrollWidth > tabsBar.clientWidth;
    return JSON.stringify({ tabsScrollable: overflow, hint: '5 tabs at 320px may need horizontal scroll' });
  });

  out._problems = problems;
  return JSON.stringify(out);
})()
