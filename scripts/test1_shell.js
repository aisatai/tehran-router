// TEST 1 — hostile campaign: UI shell, tabs, modals, weird states
(function () {
  var out = {}, problems = [];
  function t(name, fn) {
    try { out[name] = fn(); }
    catch (e) { out[name] = 'EXC: ' + e.message; problems.push(name + ': ' + e.message); }
  }

  t('tabs_all_navigate', function () {
    var views = ['plan','map','lines','favorites','settings'];
    var ok = views.every(function (v) {
      document.querySelector('.tab[data-view="' + v + '"]').click();
      return document.getElementById('view-' + v).classList.contains('active');
    });
    document.querySelector('.tab[data-view="plan"]').click();
    return ok ? 'ok' : 'FAIL';
  });

  t('tab_switch_persistence', function () {
    // switch through all tabs twice — anything stateful (map, lines) should survive
    for (var round = 0; round < 2; round++) {
      ['map','lines','favorites','settings','plan'].forEach(function (v) {
        document.querySelector('.tab[data-view="' + v + '"]').click();
      });
    }
    return document.querySelectorAll('.tab.active').length === 1 ? 'ok' : 'FAIL: ' + document.querySelectorAll('.tab.active').length + ' active tabs';
  });

  t('search_modal_open_type_close', function () {
    document.getElementById('field-origin').click();
    var modalOpen = !document.getElementById('search-modal').classList.contains('hidden');
    var inp = document.getElementById('search-input');
    inp.value = 'تجریش';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    var rows = document.querySelectorAll('#search-results .sr-item').length;
    document.getElementById('search-close').click();
    return modalOpen && rows > 0 ? 'ok rows=' + rows : 'FAIL modalOpen=' + modalOpen + ' rows=' + rows;
  });

  t('search_weird_input', function () {
    document.getElementById('field-origin').click();
    var inp = document.getElementById('search-input');
    var probes = ['!!!@#$', 'زززززز', '  ', 'кириллица', 'x'.repeat(80)];
    var res = {};
    probes.forEach(function (p) {
      inp.value = p;
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      res[p.length] = document.querySelectorAll('#search-results .sr-item').length;
    });
    document.getElementById('search-close').click();
    return JSON.stringify(res);
  });

  t('swap_without_dest', function () {
    setOD('origin', { kind: 'point', lat: 35.7, lon: 51.4, label: 'الف' });
    setOD('dest', null);
    document.getElementById('btn-swap').click();
    var after = { o: state.origin && state.origin.label, d: state.dest && state.dest.label };
    return JSON.stringify(after);
  });

  t('plan_without_inputs', function () {
    setOD('origin', null); setOD('dest', null);
    document.getElementById('btn-plan').click();
    // should toast, not crash
    return 'no-crash';
  });

  t('corrupt_localStorage_favorites', function () {
    localStorage.setItem('ty_favs', '{broken json');
    renderFavs();
    var n = document.querySelectorAll('#fav-list .fav-item').length;
    localStorage.setItem('ty_favs', 'null');
    renderFavs();
    var n2 = document.querySelectorAll('#fav-list .fav-item').length;
    localStorage.setItem('ty_favs', JSON.stringify([{ kind: 'metro', id: 999999999, name: 'غیابی' }]));
    renderFavs();
    var n3 = document.querySelectorAll('#fav-list .fav-item').length;
    localStorage.removeItem('ty_favs'); renderFavs();
    return JSON.stringify({ broken: n, nullJson: n2, ghost: n3 });
  });

  t('corrupt_localStorage_settings', function () {
    localStorage.setItem('ty_settings', '{"radius":"not-a-number"}');
    // reload needed to test parse; store current
    return 'stored — see followup';
  });

  t('query_panel_weird_code', function () {
    document.getElementById('btn-query').click();
    var inp = document.getElementById('q-code') || document.querySelector('#view-plan input');
    if (!inp) return 'no input found';
    inp.value = '99999';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    document.getElementById('q-apply') && document.getElementById('q-apply').click();
    return 'submitted-99999';
  });

  t('favorites_empty_state_after_corrupt', function () {
    return document.getElementById('fav-empty') && !document.getElementById('fav-empty').classList.contains('hidden') ? 'visible' : 'hidden-but-no-items?' + document.querySelectorAll('#fav-list .fav-item').length;
  });

  out._problems = problems;
  return JSON.stringify(out);
})()
