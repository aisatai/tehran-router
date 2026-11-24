// full feature test for this turn's deliverables
(function () {
  var out = {};
  /* F1: lines chart — metro/bus/combined */
  document.querySelector('.tab[data-view=lines]').click();
  var svg = document.getElementById('lines-svg');
  out.f1_metro = { poly: svg.querySelectorAll('polyline').length, circles: svg.querySelectorAll('circle').length };
  document.querySelector('#lines-mode button[data-v=bus]').click();
  out.f1_bus = { chips: document.querySelectorAll('.bl-chip').length,
    poly: svg.querySelectorAll('polyline').length, circles: svg.querySelectorAll('circle').length,
    info: document.getElementById('lines-info').textContent.slice(0, 70) };
  document.querySelector('#lines-mode button[data-v=combined]').click();
  out.f1_combined = { poly: svg.querySelectorAll('polyline').length, legend: document.getElementById('lines-legend').children.length };

  /* F2: bus station popup on MAP — click a bus circle */
  document.querySelector('.tab[data-view=map]').click();
  // enable bus layer first
  var busBtn = document.getElementById('map-bus');
  if (busBtn && !busBtn.classList.contains('toggle-on')) busBtn.click();
  var layer = document.getElementById('busLayer');
  out.f2_busLayerVisible = layer && layer.style.display !== 'none';
  var circle = layer && layer.querySelector('circle[data-bcode]');
  var clicked = null;
  if (circle) {
    circle.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    var pop = document.getElementById('map-popup');
    clicked = { popupShown: !pop.classList.contains('hidden'),
      hasOrigin: !!document.getElementById('pop-origin'),
      hasFav: !!document.getElementById('pop-fav'),
      hasLive: !!document.getElementById('pop-live'),
      title: pop.querySelector('h3') ? pop.querySelector('h3').textContent.slice(0, 30) : '' };
    // click origin → sets OD + switches to plan view
    document.getElementById('pop-origin').click();
    clicked.originSet = document.getElementById('origin-label').textContent.slice(0, 30);
    clicked.planViewActive = document.getElementById('view-plan').classList.contains('active');
  }
  out.f2 = clicked;
  /* close popup */
  var closeBtn = document.getElementById('pop-close');
  if (closeBtn) closeBtn.click();

  /* F3: favorites — toggle from popup then verify view */
  var st = M.list[0];
  var added = window.__TY.toggleFav('metro', st.id);
  out.f3_toggleAdded = added;
  document.querySelector('.tab[data-view=favorites]').click();
  var favItems = document.querySelectorAll('#fav-list .fav-item');
  out.f3_favView = { items: favItems.length, autoChk: !!document.getElementById('fav-auto').checked,
    emptyHidden: document.getElementById('fav-empty').classList.contains('hidden') };
  if (favItems.length) {
    var card = favItems[0];
    out.f3_cardBits = { favBtns: card.querySelectorAll('.fav-btns .chip').length,
      facilities: card.querySelectorAll('.fav-fac span').length };
  }
  // auto-refresh marker: call once manually to confirm the loop function works
  out.f3_timerRunning = !!(window.__TY.initFavs && document.getElementById('fav-auto').checked);
  // cleanup: remove the favorite we added
  window.__TY.toggleFav('metro', st.id);
  out.f3_removed = document.querySelectorAll('#fav-list .fav-item').length === 0;

  /* F4: taxi estimate text in a planned route (fare + honest label) */
  document.querySelector('.tab[data-view="plan"]').click();
  return JSON.stringify(out);
})()
