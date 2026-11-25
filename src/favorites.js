'use strict';
/* ================= تهران‌یاب — favorites with live 2-min auto refresh ================= */
const FAV_KEY = 'ty_favs';
const FAV_INTERVAL_MS = 2 * 60 * 1000;   // user-requested: every 2 minutes
const FAV_STATE = { timer: null };

function getFavs() {
  try {
    const v = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
    return Array.isArray(v) ? v.filter(f => f && f.kind && f.id != null) : [];
  } catch (e) { return []; }
}
function setFavs(a) { localStorage.setItem(FAV_KEY, JSON.stringify(a)); }
function isFav(kind, id) {
  return getFavs().some(f => f.kind === kind && String(f.id) === String(id));
}
function toggleFav(kind, id) {
  let a = getFavs();
  if (isFav(kind, id)) { a = a.filter(f => !(f.kind === kind && String(f.id) === String(id)));
    setFavs(a); renderFavs(); toast('از علاقه‌مندی‌ها حذف شد'); return false; }
  const st = kind === 'metro' ? M.byId.get(id) : B.byCode.get(id);
  if (!st) return false;
  a.unshift({ kind, id, name: st.name, added: Date.now() });
  setFavs(a); renderFavs();
  toast('به علاقه‌مندی‌ها اضافه شد ⭐');
  return true;
}

function favTargetOf(f) {
  return f.kind === 'metro'
    ? { kind: 'metro', id: f.id }
    : { kind: 'bus', code: f.id };
}

/* live ETA supported? (same channels the rest of the app uses) */
function favETASupported(f) {
  return f.kind === 'metro'
    ? !!(DATA.metro.eta && DATA.metro.eta[f.id])
    : !!(f.id && B.byCode.get(f.id));
}

async function refreshFavItem(f, box) {
  const target = favTargetOf(f);
  box.innerHTML = '<div class="eta-loading">در حال دریافت…</div>';
  const rows = await fetchLiveETA(target);
  box.innerHTML = '';
  if (!rows || !rows.length) {
    box.innerHTML = '<div class="eta-loading">زمان زنده‌ای گزارش نشد (آفلاین یا خارج سرویس)</div>';
    return;
  }
  rows.slice(0, 4).forEach(r => box.appendChild(r));
}

function renderFavs() {
  const list = $('#fav-list'), empty = $('#fav-empty');
  if (!list || !empty) return;
  const items = getFavs();
  empty.classList.toggle('hidden', !!items.length);
  list.innerHTML = '';
  for (const f of items) {
    const st = f.kind === 'metro' ? M.byId.get(f.id) : B.byCode.get(f.id);
    const card = el('div', 'fav-item');
    /* header: icon + name + remove */
    const head = el('div', 'fav-head');
    const icon = f.kind === 'metro' ? '🚇' : '🚌';
    const linesSub = f.kind === 'metro' && st && st.lines && st.lines.length
      ? (st.lines.map(lid => { const L = LID2LINE.get(lid);
          return L ? 'خط ' + faDigits(L.number) : ''; }).filter(Boolean).join('، '))
      : 'ایستگاه اتوبوس';
    head.innerHTML = `<div class="fx"><div><b>${icon} ${escapeHtml(f.name || (st ? st.name : ''))}</b>` +
      `<div class="sub">${linesSub}</div></div></div>`;
    const del = el('button', 'chip', '✕');
    del.title = 'حذف از علاقه‌مندی‌ها';
    del.addEventListener('click', () => { toggleFav(f.kind, f.id); });
    head.appendChild(del);
    card.appendChild(head);

    /* facilities (metro) */
    if (f.kind === 'metro' && st && st.facilities && st.facilities.length) {
      const fac = el('div', 'fav-fac');
      st.facilities.forEach(x => fac.appendChild(el('span', null, escapeHtml(x))));
      card.appendChild(fac);
    }

    /* buttons: live refresh, origin, dest */
    const btns = el('div', 'fav-btns');
    const eta = el('button', 'chip', '⏱ زمان‌های زنده');
    const org = el('button', 'chip', '🎯 مبدأ');
    const dst = el('button', 'chip', '🏁 مقصد');
    org.addEventListener('click', () => {
      setOD('origin', { kind: 'node', nodeKey: (f.kind === 'metro' ? 'm' : 'b') + f.id,
        label: f.name + (f.kind === 'metro' ? ' (مترو)' : ' (اتوبوس)') });
      document.querySelector('.tab[data-view="plan"]').click();
    });
    dst.addEventListener('click', () => {
      setOD('dest', { kind: 'node', nodeKey: (f.kind === 'metro' ? 'm' : 'b') + f.id,
        label: f.name + (f.kind === 'metro' ? ' (مترو)' : ' (اتوبوس)') });
      document.querySelector('.tab[data-view="plan"]').click();
    });
    const etaBox = el('div', 'eta-box fav-eta hidden');
    eta.addEventListener('click', async () => {
      if (etaBox.classList.contains('hidden')) {
        etaBox.classList.remove('hidden');
        await refreshFavItem(f, etaBox);
      } else etaBox.classList.add('hidden');
    });
    btns.appendChild(eta); btns.appendChild(org); btns.appendChild(dst);
    card.appendChild(btns);
    card.appendChild(etaBox);
    const stamp = el('div', 'fav-refreshed'); card.appendChild(stamp);
    list.appendChild(card);
    f._box = etaBox; f._stamp = stamp;   // for auto-refresh loop
  }
}

/* ---- 2-minute auto refresh loop (user-visible toggle) ---- */
function favRefreshOnce() {
  const items = getFavs();
  let i = 0;
  const step = () => {
    if (i >= items.length) return;
    const f = items[i++];
    if (!favETASupported(f)) return step();
    const target = favTargetOf(f);
    fetchLiveETA(target).then(rows => {
      const card = document.querySelectorAll('#fav-list .fav-item')[i - 1];
      const box = card && card.querySelector('.fav-eta');
      if (box && !box.classList.contains('hidden') && rows && rows.length) {
        box.innerHTML = ''; rows.slice(0, 4).forEach(r => box.appendChild(r));
      }
      if (card) { const st = card.querySelector('.fav-refreshed');
        if (st) st.textContent = 'آخرین به‌روزرسانی: ' + fmtClock(Date.now()); }
      step();
    }).catch(() => step());
  };
  step();
}
function fmtClock(ms) {
  const d = new Date(ms);
  return faDigits(String(d.getHours()).padStart(2, '0') + ':' +
    String(d.getMinutes()).padStart(2, '0'));
}
function startFavTimer() {
  stopFavTimer();
  const chk = document.getElementById('fav-auto');
  if (!chk || !chk.checked) return;
  favRefreshOnce();
  FAV_STATE.timer = setInterval(favRefreshOnce, FAV_INTERVAL_MS);
}
function stopFavTimer() {
  if (FAV_STATE.timer) { clearInterval(FAV_STATE.timer); FAV_STATE.timer = null; }
}
function initFavs() {
  if (!document.getElementById('fav-list')) return;
  renderFavs();
  const chk = document.getElementById('fav-auto');
  if (chk) chk.addEventListener('change', () => {
    if (chk.checked) { startFavTimer(); toast('به‌روزرسانی خودکار هر ۲ دقیقه فعال شد'); }
    else { stopFavTimer(); toast('به‌روزرسانی خودکار متوقف شد'); }
  });
  /* refresh when tab becomes visible (mobile PWA behavior) */
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && document.getElementById('view-favorites').classList.contains('active')
      && chk && chk.checked) favRefreshOnce();
  });
  startFavTimer();
}
window.__TY.initFavs = initFavs;
window.__TY.toggleFav = toggleFav;
window.__TY.isFav = isFav;
