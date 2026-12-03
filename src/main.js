'use strict';
/* ================= تهران‌یاب — UI + map ================= */

/* ---------- settings ---------- */
const SET = Object.assign({ radius: 800, walkMps: 1.2, transferPenalty: 4, busKmh: MS.BUS_KMH },
  JSON.parse(localStorage.getItem('ty_settings') || '{}'));
const saveSettings = () => localStorage.setItem('ty_settings', JSON.stringify(SET));

/* time mode: 'dep' — planning by departure time | 'arr' — by desired arrival time */
let TIME_MODE = localStorage.getItem('ty_timemode') || 'dep';

const $ = s => document.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag);
  if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
let toastTimer = null;
function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), ms);
}

/* ---------- state ---------- */
const state = {
  origin: null,   // {kind:'point',lat,lon,label} | {kind:'node',nodeKey,label}
  dest: null,
  pick: 'origin', // map pick mode
  options: [], selected: -1,
  mapRoute: null,
};

/* ---------- tabs ---------- */
document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x === b));
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + b.dataset.view));
  if (b.dataset.view === 'map') setTimeout(mapResize, 60);
}));

/* ---------- search modal ---------- */
let searchTarget = 'origin'; // which field opened the modal
function openSearch(target) {
  searchTarget = target;
  $('#search-modal').classList.remove('hidden');
  const inp = $('#search-input'); inp.value = '';
  renderSearchResults('');
  inp.focus();
}
$('#field-origin').addEventListener('click', () => openSearch('origin'));
$('#field-dest').addEventListener('click', () => openSearch('dest'));
$('#field-origin').addEventListener('keydown', e => { if (e.key === 'Enter') openSearch('origin'); });
$('#field-dest').addEventListener('keydown', e => { if (e.key === 'Enter') openSearch('dest'); });
$('#search-close').addEventListener('click', () => $('#search-modal').classList.add('hidden'));
$('#search-modal').addEventListener('click', e => { if (e.target.id === 'search-modal') $('#search-modal').classList.add('hidden'); });
$('#search-input').addEventListener('input', e => renderSearchResults(e.target.value));
$('#search-map').addEventListener('click', () => {
  $('#search-modal').classList.add('hidden');
  document.querySelector('.tab[data-view="map"]').click();
  setPickMode(searchTarget);
  toast('روی نقشه ضربه بزنید تا ' + (searchTarget === 'origin' ? 'مبدأ' : 'مقصد') + ' انتخاب شود');
});

const KIND_META = { metro: { icon:'🚇', cls:'metro' }, bus: { icon:'🚌', cls:'bus' }, poi: { icon:'📍', cls:'poi' } };
function renderSearchResults(q) {
  const box = $('#search-results'); box.innerHTML = '';
  const items = searchPlaces(q, 30);
  if (!items.length) {
    box.appendChild(el('div', 'sr-empty', q ? 'چیزی پیدا نشد — عبارت دیگری را امتحان کنید' : 'نام ایستگاه یا مکان را بنویسید…'));
    return;
  }
  const groups = { metro: '🚇 ایستگاه‌های مترو', bus: '🚌 ایستگاه‌های اتوبوس', poi: '📍 مکان‌های مهم' };
  let last = null;
  for (const it of items) {
    if (it.t !== last) { box.appendChild(el('div', 'sr-group', groups[it.t])); last = it.t; }
    const km = KIND_META[it.t];
    const row = el('div', 'sr-item');
    row.innerHTML = `<div class="ic">${km.icon}</div>
      <div class="tx"><b>${escapeHtml(it.name)}</b><span>${escapeHtml(it.sub || '')}</span></div>`;
    row.addEventListener('click', () => {
      $('#search-modal').classList.add('hidden');
      if (it.t === 'metro') setOD(searchTarget, { kind:'node', nodeKey:'m'+it.id, label: it.name + ' (مترو)' });
      else if (it.t === 'bus') setOD(searchTarget, { kind:'node', nodeKey:'b'+it.id, label: it.name + ' (اتوبوس)' });
      else setOD(searchTarget, { kind:'point', lat: it.lat, lon: it.lon, label: it.name });
    });
    box.appendChild(row);
  }
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c =>
  ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }

function setOD(which, val) {
  state[which] = val;
  updateODFields();
  if (which === 'dest') $('#btn-clear-dest').classList.toggle('hidden', !val);
}
function updateODFields() {
  const o = $('#origin-label'), d = $('#dest-label');
  o.textContent = state.origin ? state.origin.label : 'انتخاب مبدأ…';
  d.textContent = state.dest ? state.dest.label : 'انتخاب مقصد…';
  o.classList.toggle('empty', !state.origin);
  d.classList.toggle('empty', !state.dest);
}
$('#btn-clear-dest').addEventListener('click', e => {
  e.stopPropagation(); setOD('dest', null);
});
$('#btn-swap').addEventListener('click', () => {
  const a = state.origin; setOD('origin', state.dest); setOD('dest', a);
});

/* ---------- GPS ---------- */
$('#btn-gps').addEventListener('click', e => {
  e.stopPropagation();
  if (!navigator.geolocation) return toast('مرورگر شما از موقعیت‌یابی پشتیبانی نمی‌کند');
  toast('در حال دریافت موقعیت…');
  navigator.geolocation.getCurrentPosition(pos => {
    const { latitude: lat, longitude: lon } = pos.coords;
    setOD('origin', { kind:'point', lat, lon,
      label: `موقعیت GPS (${lat.toFixed(4)}، ${lon.toFixed(4)})` });
    toast('موقعیت ثبت شد ✓');
  }, err => {
    toast('دسترسی به موقعیت ممکن نشد (' + err.message + ') — دستی انتخاب کنید', 3500);
  }, { enableHighAccuracy: true, timeout: 12000 });
});

/* ---------- ride-hail tokens (settings) ---------- */
function initRideTokenUI() {
  const fill = () => {
    const t = rideTokens();
    const s = $('#tok-snapp'), p = $('#tok-tapsi');
    if (s) s.value = t.snapp || '';
    if (p) p.value = t.tapsi || '';
  };
  fill();
  $('#btn-tok-snapp') && $('#btn-tok-snapp').addEventListener('click', () => {
    saveRideToken('snapp', $('#tok-snapp').value);
    toast(rideTokens().snapp ? 'توکن اسنپ ذخیره شد ✓ (دکمه ↻ روی کارت‌های تاکسی)' : 'خالی — ذخیره نشد');
  });
  $('#btn-tok-tapsi') && $('#btn-tok-tapsi').addEventListener('click', () => {
    saveRideToken('tapsi', $('#tok-tapsi').value);
    toast(rideTokens().tapsi ? 'توکن تپسی ذخیره شد ✓ (دکمه ↻ روی کارت‌های تاکسی)' : 'خالی — ذخیره نشد');
  });
  $('#btn-tok-snapp-del') && $('#btn-tok-snapp-del').addEventListener('click', () => {
    clearRideToken('snapp'); fill(); toast('توکن اسنپ حذف شد');
  });
  $('#btn-tok-tapsi-del') && $('#btn-tok-tapsi-del').addEventListener('click', () => {
    clearRideToken('tapsi'); fill(); toast('توکن تپسی حذف شد');
  });
}

/* ---------- date/time ---------- */
function initDateTime() {
  const now = new Date();
  /* LOCAL date, not toISOString() — after 20:30 Tehran time (UTC+3:30) the
     ISO string is already "tomorrow" in UTC, which flipped the day-type and
     could pick the wrong (e.g. holiday) timetable around midnight. */
  const p = n => String(n).padStart(2, '0');
  $('#inp-date').value = now.getFullYear() + '-' + p(now.getMonth() + 1) + '-' + p(now.getDate());
  $('#inp-time').value = pad2(now.getHours()) + ':' + pad2(now.getMinutes());
  updateDayBadge();
}
function chosenStart() {
  const [h, m] = $('#inp-time').value.split(':').map(Number);
  const d = new Date($('#inp-date').value + 'T00:00:00');
  return (h || 0) * 60 + (m || 0) + (d.getTime() ? 0 : 0);
}
function chosenDay() {
  const d = new Date($('#inp-date').value + 'T12:00:00');
  return dayTypeOf(d, DATA.metro.holidays);
}
function updateDayBadge() {
  const badge = $('#daytype-badge');
  badge.textContent = DAY_LABEL[chosenDay()] || '';
}
['#inp-date', '#inp-time'].forEach(s => $(s).addEventListener('change', updateDayBadge));
$('#btn-now').addEventListener('click', () => { initDateTime(); toast('زمان روی «الان» تنظیم شد'); });

/* ---------- time mode: ساعت حرکت / ساعت رسیدن ---------- */
function syncTimeMode() {
  document.querySelectorAll('#set-timemode button').forEach(b =>
    b.classList.toggle('active', b.dataset.v === TIME_MODE));
  $('#time-label').textContent = TIME_MODE === 'arr' ? 'ساعت رسیدن (مطلوب)' : 'زمان حرکت';
}
$('#set-timemode').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  TIME_MODE = b.dataset.v;
  localStorage.setItem('ty_timemode', TIME_MODE);
  syncTimeMode();
  toast(TIME_MODE === 'arr' ? 'حالت «ساعت رسیدن»: ساعت دلخواه را بزنید تا آخرین زمان حرکت را بگوییم' : 'حالت «ساعت حرکت» فعال شد');
});

/* ---------- plan ---------- */
$('#btn-plan').addEventListener('click', () => {
  if (!state.origin) return toast('ابتدا مبدأ را انتخاب کنید');
  if (!state.dest) return toast('ابتدا مقصد را انتخاب کنید');
  const sameNode = state.origin.kind === 'node' && state.dest.kind === 'node' &&
    state.origin.nodeKey === state.dest.nodeKey;
  const samePoint = state.origin.kind === 'point' && state.dest.kind === 'point' &&
    Math.abs(state.origin.lat - state.dest.lat) < 1e-4 &&
    Math.abs(state.origin.lon - state.dest.lon) < 1e-4;
  if (sameNode || samePoint) return toast('مبدأ و مقصد یکسان‌اند — مقصد دیگری انتخاب کنید');
  const t0 = performance.now();
  const common = { transferPenalty: SET.transferPenalty, busKmh: SET.busKmh };
  let options, note = null;
  if (TIME_MODE === 'arr') {
    const res = planArriveBy(state.origin, state.dest, chosenStart(), chosenDay(), common);
    options = res.options;
    note = res.options.length ? res : 'no_service';
  } else {
    options = planAll(state.origin, state.dest,
      Object.assign({ startMin: chosenStart(), day: chosenDay() }, common));
  }
  const ms = Math.round(performance.now() - t0);
  state.options = options; state.selected = options.length ? 0 : -1;
  renderResults(ms, note);
  if (options.length) drawRouteOnMap(options[0]);
});

/* ---------- arrival mode: latest departure that arrives by target ----------
   Strategy: find ONE feasible departure (anchor), then bisect between it and
   the target time for the latest departure that still makes it. (Probing near
   minute 0 is useless: the router's 260-min horizon prunes all states before
   the first morning service.) */
function planArriveBy(origin, dest, targetMin, day, common) {
  const run = dep => planAll(origin, dest, Object.assign({ startMin: dep, day }, common));
  const ok = opts => opts.length && opts[0].endMin <= targetMin;
  /* ceiling: leaving at the arrival time itself only works for a pure-walk trip */
  const ceil = run(targetMin);
  if (ok(ceil)) return { options: ceil, departMin: targetMin };
  /* anchor: any feasible departure (typical transit trips are ≤ 4h) */
  let anchor = null;
  for (const off of [60, 120, 240, 259]) {
    const p = Math.max(0, targetMin - off);
    const opts = run(p);
    if (ok(opts)) { anchor = { departMin: p, options: opts }; break; }
  }
  if (!anchor) return { options: [], departMin: null };
  /* bisection: latest feasible departure in (anchor.dep, targetMin) */
  let a = anchor.departMin, b = targetMin, best = anchor;
  for (let i = 0; i < 8 && b - a > 1; i++) {
    const mid = (a + b) >> 1;
    const opts = run(mid);
    if (ok(opts)) { best = { departMin: mid, options: opts }; a = mid; } else b = mid;
  }
  return best;
}

/* peak-traffic risk: trip window overlapping 7-9 / 16-19 on working days */
function peakRisk(day, startMin, totalMin) {
  if (day === 'fri') return false;
  const b = startMin + totalMin;
  return (startMin < 9*60 && 7*60 < b) || (startMin < 19*60 && 16*60 < b);
}

/* taxi / ride-hailing alternative card (offline estimate, online apps) */
function taxiCard() {
  const c1 = nodeCoord(state.origin), c2 = nodeCoord(state.dest);
  if (!c1 || !c2) return null;
  const d = hav(c1[1], c1[0], c2[1], c2[0]);
  if (d < 800) return null;
  const roadKm = d * 1.35 / 1000;
  const min = Math.round(roadKm / 25 * 60 + 3);
  const est = rideHailEstimate(roadKm, min);
  /* transit fare for comparison (first option) */
  const o0 = state.options[0];
  const transitFare = o0 ? transitFareOf(o0) : null;
  const card = el('div', 'taxi-card');
  card.innerHTML = `<div class="taxi-head"><span class="t">🚕 تاکسی / اسنپ / تپسی (تمام مسیر)</span>
    <span class="badge b-walk">بدون انتظار و تعویض</span></div>
    <div class="taxi-meta">مسافت جاده‌ای حدود ${faDigits(roadKm.toFixed(1))} کیلومتر · زمان سفر تخمینی ${faDigits(min)} دقیقه (بدون احتساب ترافیک سنگین)</div>
    <div class="taxi-fare">برآورد کرایه: <b>${faDigits(est.mid.toLocaleString('fa-IR'))}</b> تومان
      <span class="fare-band">(بازه ${faDigits(est.low.toLocaleString('fa-IR'))} تا ${faDigits(est.high.toLocaleString('fa-IR'))} — قیمت‌گذاری پویا)</span>
      ${transitFare != null ? ` · حمل‌ونقل عمومی همین مسیر: <b>${faDigits(transitFare.toLocaleString('fa-IR'))} تومان</b>` : ''}</div>
    <div class="taxi-live"></div>
    <div class="taxi-links">
      <a class="chip" href="https://app.snapp.taxi/?lat=${c1[1]}&lng=${c1[0]}&dlat=${c2[1]}&dlng=${c2[0]}" target="_blank" rel="noopener">اسنپ 🚗 (قیمت نهایی در اپ)</a>
      <a class="chip" href="https://app.tapsi.cab?pickup=${c1[1]},${c1[0]}&drop=${c2[1]},${c2[0]}" target="_blank" rel="noopener">تپسی 🚕 (قیمت نهایی در اپ)</a>
      <span class="taxi-note">برآورد آفلاین بر پایه فرمول رسمی؛ با کلیک ↻ روی هر سرویس، آخرین قیمت لحظه‌ای (با توکن شخصی، تنظیمات) گرفته می‌شود.</span>
    </div>`;
  ridePriceRow(card.querySelector('.taxi-live'), c1[1], c1[0], c2[1], c2[0], est);
  return card;
}

/* total transit fare of a planned option (1404 fares, per boarding) */
function transitFareOf(o) {
  let total = 0;
  for (const L of o.legs) {
    if (L.type === 'metro') {
      const isL5 = (L.line || '') === 'l5';
      const f = isL5 ? FARES.metro5 : FARES.metro;
      total += f.card;
    } else if (L.type === 'bus') {
      const km = (L.stops && L.stops.length > 1) ? busLegKm(L) : 3;
      total += busFare(km, isBRT(L.routeIdx));
    }
  }
  return total || null;
}
function busLegKm(L) {
  /* estimate ridden distance via stop coords; skip absurd jumps (route codes
     can repeat across branches). If no sane hop exists, fall back to
     count × mean inter-stop spacing (~450 m). */
  let d = 0, prev = null, hops = 0;
  for (const c of (L.codes || [])) {
    const s = B.byCode.get(c); if (!s) continue;
    if (prev) {
      const hop = hav(prev[1], prev[0], s.lat, s.lon);
      if (hop < 5000) { d += hop; hops++; }
    }
    prev = [s.lat, s.lon];
  }
  if (d > 0) return d / 1000;
  return Math.max(1, (L.codes || []).length - 1) * 0.45;   // fallback estimate
}
function busFare(km, brt) {
  const f = brt ? FARES.brt : FARES.bus;
  if (km <= f.includeKm) return f.base;
  return f.base + Math.ceil((km - f.includeKm) / (brt ? 5 : 2.5)) * (brt ? f.per5km : f.per25km);
}

/* first-mile card: walk time to first station + Snapp/Tapsi to it, with price
   comparison — shown when origin is a point far from the first boarding stop */
function firstMileCard(o) {
  if (!o || !o.legs.length) return null;
  const c1 = nodeCoord(state.origin);
  if (!c1) return null;
  const walkLeg = o.legs.find(L => L.type === 'walk');
  const firstVeh = o.legs.find(L => L.type !== 'walk');
  if (!walkLeg || !firstVeh) return null;          // no initial walk → nothing to help
  /* boarding station of the first vehicle leg */
  let board = null;
  if (firstVeh.type === 'bus') board = B.byCode.get(firstVeh.codes && firstVeh.codes[0]);
  else board = M.byId.get(firstVeh.ids && firstVeh.ids[0]);
  if (!board) return null;
  const dWalk = walkLeg.meters || 0;
  if (dWalk < 300) return null;                    // trivial walk — no card
  const walkMin = Math.round(walkLeg.min);
  const dTaxi = hav(c1[1], c1[0], board.lat, board.lon);
  const roadKm = dTaxi * 1.35 / 1000;
  const tMin = Math.max(3, Math.round(roadKm / 25 * 60 + 2));
  const est = rideHailEstimate(roadKm, tMin);
  const card = el('div', 'taxi-card first-mile');
  card.innerHTML = `<div class="taxi-head"><span class="t">🚕 اسنپ/تپسی تا اولین ایستگاه مسیر</span></div>
    <div class="fm-station">ایستگاه: <b>${escapeHtml(board.name)}</b> (${firstVeh.type === 'bus' ? '🚌 اتوبوس' : '🚇 مترو'})</div>
    <div class="fm-compare">
      <div class="fm-row">🚶 پیاده‌روی: <b>${faDigits(Math.round(dWalk))} متر</b> · ${faDigits(walkMin)} دقیقه</div>
      <div class="fm-row">🚗 اسنپ/تپسی: <b>${faDigits((roadKm).toFixed(1))} کیلومتر</b> · ${faDigits(tMin)} دقیقه
        · برآورد <b>${faDigits(est.mid.toLocaleString('fa-IR'))}</b> تومان
        <span class="fare-band">(بازه ${faDigits(est.low.toLocaleString('fa-IR'))}–${faDigits(est.high.toLocaleString('fa-IR'))})</span></div>
    </div>
    <div class="taxi-live"></div>
    <div class="taxi-links">
      <a class="chip" href="https://app.snapp.taxi/?lat=${c1[1]}&lng=${c1[0]}&dlat=${board.lat}&dlng=${board.lon}" target="_blank" rel="noopener">اسنپ تا ایستگاه 🚗</a>
      <a class="chip" href="https://app.tapsi.cab?pickup=${c1[1]},${c1[0]}&drop=${board.lat},${board.lon}" target="_blank" rel="noopener">تپسی تا ایستگاه 🚕</a>
    </div>`;
  ridePriceRow(card.querySelector('.taxi-live'), c1[1], c1[0], board.lat, board.lon, est);
  return card;
}

/* last-mile card: after the final transit stop → the user's destination.
   Same comparison as first-mile: walk vs ride-hail, live refreshable fares. */
function lastMileCard(o) {
  if (!o || !o.legs.length) return null;
  const c2 = nodeCoord(state.dest);
  if (!c2) return null;
  /* final vehicle leg → its last stop */
  const vehLegs = o.legs.filter(L => L.type !== 'walk');
  const lastVeh = vehLegs[vehLegs.length - 1];
  if (!lastVeh) return null;
  let alight = null;
  if (lastVeh.type === 'bus') {
    const codes = lastVeh.codes || [];
    alight = B.byCode.get(codes[codes.length - 1]);
  } else {
    const ids = lastVeh.ids || [];
    alight = M.byId.get(ids[ids.length - 1]);
  }
  if (!alight) return null;
  const walkLegs = o.legs.filter(L => L.type === 'walk');
  const lastWalk = walkLegs[walkLegs.length - 1];
  const dWalk = lastWalk ? (lastWalk.meters || 0) : 0;
  if (dWalk < 300) return null;               // trivial final walk — no card
  const walkMin = Math.round(lastWalk ? lastWalk.min : 0);
  const dTaxi = hav(c2[1], c2[0], alight.lat, alight.lon);
  const roadKm = dTaxi * 1.35 / 1000;
  const tMin = Math.max(3, Math.round(roadKm / 25 * 60 + 2));
  const est = rideHailEstimate(roadKm, tMin);
  const card = el('div', 'taxi-card last-mile');
  card.innerHTML = `<div class="taxi-head"><span class="t">🚕 از آخرین ایستگاه تا مقصد (تاکسی اینترنتی)</span></div>
    <div class="fm-station">ایستگاه پیاده‌شدن: <b>${escapeHtml(alight.name)}</b> (${lastVeh.type === 'bus' ? '🚌 اتوبوس' : '🚇 مترو'})</div>
    <div class="fm-compare">
      <div class="fm-row">🚶 پیاده‌روی تا مقصد: <b>${faDigits(Math.round(dWalk))} متر</b> · ${faDigits(walkMin)} دقیقه</div>
      <div class="fm-row">🚗 اسنپ/تپسی: <b>${faDigits((roadKm).toFixed(1))} کیلومتر</b> · ${faDigits(tMin)} دقیقه
        · برآورد <b>${faDigits(est.mid.toLocaleString('fa-IR'))}</b> تومان
        <span class="fare-band">(بازه ${faDigits(est.low.toLocaleString('fa-IR'))}–${faDigits(est.high.toLocaleString('fa-IR'))})</span></div>
    </div>
    <div class="taxi-live"></div>
    <div class="taxi-links">
      <a class="chip" href="https://app.snapp.taxi/?lat=${alight.lat}&lng=${alight.lon}&dlat=${c2[1]}&dlng=${c2[0]}" target="_blank" rel="noopener">اسنپ تا مقصد 🚗</a>
      <a class="chip" href="https://app.tapsi.cab?pickup=${alight.lat},${alight.lon}&drop=${c2[1]},${c2[0]}" target="_blank" rel="noopener">تپسی تا مقصد 🚕</a>
    </div>`;
  ridePriceRow(card.querySelector('.taxi-live'), alight.lat, alight.lon, c2[1], c2[0], est);
  return card;
}
function legPoints(L) {
  if (L.type === 'walk') return [];
  if (L.type === 'bus') return (L.codes || []).map(c => B.byCode.get(c)).filter(Boolean)
    .map(s => [s.lon, s.lat]);
  return (L.ids || []).map(id => M.byId.get(id)).filter(Boolean).map(s => [s.lon, s.lat]);
}
/* first departure (metro or bus) from stations near the origin, from embedded timetables */
function earliestDepartureNear(origin, day, afterMin) {
  if (!origin) return null;
  let lat, lon;
  if (origin.kind === 'point') { lat = origin.lat; lon = origin.lon; }
  else {
    const c = nodeCoord(origin);   /* returns [lon, lat] */
    if (!c) return null;
    lon = c[0]; lat = c[1];
  }
  let best = null;
  /* metro: scan direction timetables */
  for (const [, d] of Object.entries(TT[day] || {})) {
    for (const hit of nearby(lat, lon, 1200, 'metro')) {
      const idx = d.ids.indexOf(hit.s.id);
      if (idx < 0) continue;
      for (const [t] of (d.dep[idx] || [])) {
        if (t >= afterMin && (best == null || t < best)) best = t;
      }
    }
  }
  /* bus: BTT first-departure heuristic via first-trip start (per route) */
  if (best == null) {
    for (const rIdx of (RAW.bus.routes || []).keys()) {
      const chain = (typeof busRouteChain === 'function' ? busRouteChain(rIdx) : null) || [];
      if (!chain.length) continue;
      const near = chain.some(s => hav(lat, lon, s.lat, s.lon) <= 1200);
      if (!near) continue;
      const tt = (BTT && BTT.get(rIdx)) || (BTT && BTT.get(String(rIdx))) || null;
      if (!tt) continue;
      const first = tt.first;
      if (first >= afterMin && (best == null || first < best)) best = first;
    }
  }
  return best;
}

/* کارت جایگزین برای «مسیر یافت نشد»: تاکسی کامل + برآورد کرایه + دیپ‌لینک گرد */
function noRouteAltCard() {
  const c1 = nodeCoord(state.origin), c2 = nodeCoord(state.dest);
  if (!c1 || !c2) return null;
  const d = hav(c1[1], c1[0], c2[1], c2[0]);
  if (d < 300) return null;
  const roadKm = d * 1.35 / 1000;
  const min = Math.round(roadKm / 25 * 60 + 3);
  const est = rideHailEstimate(roadKm, min);
  const card = el('div', 'taxi-card alt-card');
  card.innerHTML = `<div class="taxi-head"><span class="t">🚗 گزینه جایگزین: تاکسی / اسنپ / تپسی</span></div>
    <div class="taxi-meta">مسافت جاده‌ای حدود ${faDigits(roadKm.toFixed(1))} کیلومتر · زمان تخمینی ${faDigits(min)} دقیقه (بدون احتساب ترافیک)</div>
    <div class="taxi-fare">برآورد کرایه: <b>${faDigits(est.mid.toLocaleString('fa-IR'))}</b> تومان
      <span class="fare-band">(بازه ${faDigits(est.low.toLocaleString('fa-IR'))} تا ${faDigits(est.high.toLocaleString('fa-IR'))} — قیمت‌گذاری پویا)</span></div>
    <div class="taxi-live"></div>
    <div class="taxi-links">
      <a class="chip" href="https://app.snapp.taxi/?lat=${r5(c1[1])}&lng=${r5(c1[0])}&dlat=${r5(c2[1])}&dlng=${r5(c2[0])}" target="_blank" rel="noopener">اسنپ 🚗</a>
      <a class="chip" href="https://app.tapsi.cab?pickup=${r5(c1[1])},${r5(c1[0])}&drop=${r5(c2[1])},${r5(c2[0])}" target="_blank" rel="noopener">تپسی 🚕</a>
    </div>`;
  ridePriceRow(card.querySelector('.taxi-live'), c1[1], c1[0], c2[1], c2[0], est);
  return card;
}
/* گرد کردن مختصات دیپ‌لینک تا ۵ رقم (زیبایی/کپی‌پذیری URL) */
function r5(v) { return +(Math.round(v * 1e5) / 1e5); }

function renderResults(msTaken, note) {
  const box = $('#results'); box.innerHTML = '';
  if (!state.options.length) {
    /* smart hint: when did the first train leave today? */
    let serviceHint = '';
    if (TIME_MODE !== 'arr') {
      const t = chosenStart(), day = chosenDay();
      const firstMin = earliestDepartureNear(state.origin, day, t);
      if (firstMin != null && firstMin > t) {
        serviceHint = `<br>بر اساس جدول زمان‌بندی، نزدیک‌ترین حرکت قطار/اتوبوس از اطراف مبدأ ساعت <b>${fmtHM(firstMin)}</b> است — می‌توانید همان ساعت را امتحان کنید.`;
      }
    }
    box.appendChild(el('div', 'res-empty',
      note === 'no_service'
        ? 'با حمل‌ونقل عمومی نمی‌توان تا این ساعت به مقصد رسید.<br>ساعت رسیدن دیرتری را امتحان کنید، یا همین مسیر را در حالت «ساعت حرکت» ببینید.'
        : 'مسیری با وسایل نقلیه عمومی یافت نشد.<br>شاید سرویس در این ساعت فعال نیست یا مقصد خارج از پوشش شبکه است — ساعت دیگری را امتحان کنید، یا شعاع دسترسی را در تنظیمات بیشتر کنید.' + serviceHint));
    /* جایگزین: تاکسی/اسنپ/تپسی + برآورد کرایه — مسیر نجات UX در حالت بدون‌مسیر */
    const alt = noRouteAltCard();
    if (alt) box.appendChild(alt);
    return;
  }
  /* arrival-mode note: latest departure for the desired arrival time */
  if (note && note !== 'no_service' && note.departMin != null) {
    const target = chosenStart();
    box.appendChild(el('div', 'arrive-note',
      `⏰ برای رسیدن تا ساعت <b>${fmtHM(target)}</b>، حداکثر ساعت <b>${fmtHM(note.departMin)}</b> حرکت کنید` +
      ` (این مسیر حدود ${fmtHM(note.options[0].endMin)} می‌رسد). تخمینی — چند دقیقه زودتر بروید.`));
  }
  const tabs = el('div', 'opt-tabs');
  state.options.forEach((o, i) => {
    const chip = el('button', 'chip' + (i === 0 ? ' active' : ''),
      `${o.label} · ${faDigits(o.totalMin)} دقیقه`);
    chip.addEventListener('click', () => {
      state.selected = i;
      tabs.querySelectorAll('.chip').forEach((c, j) => c.classList.toggle('active', j === i));
      renderTimeline(o);
      drawRouteOnMap(o);
      document.getElementById('results').scrollIntoView({ behavior:'smooth', block:'nearest' });
    });
    tabs.appendChild(chip);
  });
  box.appendChild(tabs);
  const saveRow = el('div', 'row gap');
  saveRow.style.justifyContent = 'flex-start';
  const saveBtn = el('button', 'chip', '⭐ ذخیره این مسیر');
  saveBtn.addEventListener('click', openSaveDialog);
  saveRow.appendChild(saveBtn);
  box.appendChild(saveRow);
  renderTimeline(state.options[0]);
  const fm = firstMileCard(state.options[0]);
  if (fm) box.appendChild(fm);
  const lm = lastMileCard(state.options[0]);
  if (lm) box.appendChild(lm);
  const tx = taxiCard();
  if (tx) box.appendChild(tx);
  if (msTaken > 60) toast('زمان محاسبه: ' + faDigits(msTaken) + ' میلی‌ثانیه');
}
function renderTimeline(o) {
  let box = $('#timeline');
  if (!box) {
    box = el('div'); box.id = 'timeline'; $('#results').appendChild(box);
  }
  box.innerHTML = '';
  /* summary card */
  const card = el('div', 'opt-card selected');
  const segBar = el('div', 'opt-seg');
  const tot = o.segs.reduce((a, s) => a + s.min, 0) || 1;
  o.segs.forEach(s => { const i = el('i'); i.style.flex = s.min;
    i.style.background = s.color; segBar.appendChild(i); });
  card.appendChild(el('div', 'opt-head',
    `<div class="opt-total">${faDigits(o.totalMin)} <small>دقیقه</small></div>
     <div style="text-align:left">
       <div style="font-size:.9rem">رسیدن: <b>${fmtHM(o.endMin)}</b></div>
       <div style="font-size:.72rem;color:var(--muted)">${faDigits(o.transfers)} تعویض · ${faDigits(Math.round(o.walkMeters))} متر پیاده</div>
     </div>`));
  card.appendChild(segBar);
  card.appendChild(el('div', 'opt-arrive', `برچسب: ${o.label} — طبق زمان‌بندی ${DAY_LABEL[chosenDay()]}`));
  if (peakRisk(chosenDay(), o.startMin, o.totalMin))
    card.appendChild(el('div', 'peak-warn',
      '⚠ بخشی از این سفر در ساعات پیک تهران (۷ تا ۹ و ۱۶ تا ۱۹) است؛ اتوبوس‌ها ممکن است کندتر حرکت کنند و زودتر از موعد در ایستگاه باشید.'));
  box.appendChild(card);

  /* timeline legs */
  const tl = el('div', 'timeline');
  o.legs.forEach((L, idx) => {
    const g = el('div', 'leg ' + (L.type === 'walk' ? 'leg-walk' : ''));
    const rail = el('div', 'leg-rail');
    const nodeColor = L.type === 'metro' ? (L.color || '#37c9f0') :
      L.type === 'bus' ? '#f2b837' : 'var(--muted2)';
    rail.appendChild(el('div', 'leg-node'));
    const line = el('div', 'leg-line');
    if (L.type !== 'walk') { line.style.background = nodeColor; }
    rail.appendChild(line);
    const body = el('div', 'leg-body');
    let title = '';
    if (L.type === 'walk') {
      title = `<span class="t">🚶 پیاده‌روی</span>
        <span class="badge b-walk">~${faDigits(Math.round(L.meters || 0))} متر · ${faDigits(Math.round(L.min))} دقیقه</span>`;
      if (L.from && L.to) title += `<div class="leg-time">${escapeHtml(L.from.name || '')} ← ${escapeHtml(L.to.name || '')}</div>`;
    } else if (L.type === 'metro') {
      title = `<span class="linebadge" style="background:${L.color}">${faDigits((DATA.metro.lines.find(x => x.name === L.line) || {}).number || '')}</span>
        <span class="t">مترو ${escapeHtml(L.label || '')}</span>`;
      const a = L.stops && L.stops[0], b = L.stops && L.stops[L.stops.length - 1];
      title += `<div class="leg-time">از <b>${escapeHtml(a || '')}</b> به <b>${escapeHtml(b || '')}</b>` +
        (L.depT != null ? ` — حرکت ${fmtHM(L.depT)}` : '') +
        ` — رسیدن ${fmtHM(L.endMin)} · ${faDigits(L.stops ? Math.max(0, L.stops.length - 1) : 0)} ایستگاه</div>`;
    } else {
      const brtBadge = isBRT(L.routeIdx) ? '<span class="badge b-brt">تندرو BRT</span>' : '';
      title = `<span class="linebadge" style="background:#8a5a13">🚌 ${faDigits(L.code || '')}</span>
        ${brtBadge}
        <span class="t">اتوبوس به ${escapeHtml(L.dest || '')}</span>`;
      const a = L.stops && L.stops[0], b = L.stops && L.stops[L.stops.length - 1];
      title += `<div class="leg-time">از <b>${escapeHtml(a || '')}</b> به <b>${escapeHtml(b || '')}</b>` +
        (L.depT != null ? ` — حرکت ${fmtHM(L.depT)}` : '') +
        ` — رسیدن ${fmtHM(L.endMin)} · ${faDigits(L.stops ? Math.max(0, L.stops.length - 1) : 0)} ایستگاه</div>`;
      const tt = (BTT.get(L.routeIdx) || {})[chosenDay()] || BTT_DEFAULT;
      title += `<div class="svc-info">سرویس این خط از ${fmtHM(tt.first)} تا ${fmtHM(tt.last)} · حدود هر ${faDigits(tt.gap)} دقیقه</div>`;
    }
    body.appendChild(el('div', 'leg-title', title));
    if (L.type !== 'walk' && L.stops && L.stops.length > 2) {
      const det = el('details');
      det.className = 'leg-stations';
      const head = el('summary', null, `نمایش ${faDigits(L.stops.length)} ایستگاه`);
      head.style.color = 'var(--accent)'; head.style.cursor = 'pointer';
      det.appendChild(head);
      L.stops.forEach(s => det.appendChild(el('li', null, escapeHtml(s))));
      body.appendChild(det);
    }
    if (L.type === 'metro' && L.stations && L.stations.length) {
      const st = L.stations[0];
      if (st && st.facilities && st.facilities.length) {
        const fac = el('div', 'fac');
        st.facilities.slice(0, 6).forEach(f => fac.appendChild(el('span', null, escapeHtml(f))));
        body.appendChild(el('div', 'opt-arrive', 'امکانات ایستگاه مبدا این مرحله:'));
        body.appendChild(fac);
      }
    }
    /* live ETA button (online bonus, optional 30s auto-refresh) */
    if (L.type !== 'walk') {
      const etaTarget = L.type === 'bus'
        ? { kind:'bus', code: L.codes && L.codes[0] }
        : { kind:'metro', id: L.ids && L.ids[0] };
      const supported = etaTarget.kind === 'bus'
        ? !!(etaTarget.code && B.byCode.get(etaTarget.code))
        : !!(etaTarget.id && DATA.metro.eta && DATA.metro.eta[etaTarget.id]);
      if (supported) {
        const btn = el('button', 'chip eta-btn', '⏱ زمان‌های زنده این ایستگاه');
        const etaBox = el('div', 'eta-box hidden');
        btn.addEventListener('click', async () => {
          if (!etaBox.classList.contains('hidden')) {
            etaBox.classList.add('hidden');
            return;
          }
          etaBox.classList.remove('hidden');
          await refreshETAInto(etaBox, etaTarget);
          const foot = el('div', 'eta-foot');
          const auto = el('button', 'chip eta-auto', '↻ خودکار (هر ۳۰ ثانیه)');
          auto.addEventListener('click', () => {
            if (auto._timer) {
              clearInterval(auto._timer); auto._timer = null;
              auto.classList.remove('on');
              return;
            }
            auto.classList.add('on');
            toast('بروزرسانی خودکار هر ۳۰ ثانیه روشن شد');
            auto._timer = setInterval(() => {
              if (!document.body.contains(auto)) {   // leg re-rendered → stop
                clearInterval(auto._timer); auto._timer = null;
                return;
              }
              refreshETAInto(etaBox, etaTarget);
            }, 30000);
          });
          foot.appendChild(auto);
          etaBox.appendChild(foot);
        });
        body.appendChild(btn);
        body.appendChild(etaBox);
      }
    }
    g.appendChild(rail); g.appendChild(body);
    tl.appendChild(g);
  });
  box.appendChild(tl);
}

/* ---------- offline fallback: next scheduled trains from embedded timetable ---------- */
function scheduledNextTrains(s) {
  /* current time + today type (same rule the planner uses) */
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const day = chosenDay ? chosenDay() : 'sat_wed';
  const rows = [];
  const seen = new Set();
  for (const [key, d] of Object.entries(TT[day] || {})) {
    const idx = d.ids.indexOf(s.id);
    if (idx < 0) continue;
    /* destination = terminus of this direction */
    const dest = M.byId.get(d.ids[d.ids.length - 1]);
    /* find next 2 departures for this station */
    const arr = d.dep[idx] || [];
    let shown = 0;
    for (const [t] of arr) {
      if (t < nowMin - 5) continue;   // already departed (5-min grace)
      const dst = dest ? 'به ' + dest.name : '';
      const dk = key + '|' + t;
      if (seen.has(dk)) continue; seen.add(dk);
      const row = el('div', 'eta-row');
      const lineName = key.split('_')[0];
      const L = LID2LINE.get(LID_BY_NAME.get(lineName)) || {};
      row.innerHTML = `<span class="linebadge" style="background:${lineColor(lineName)}">🚇 ${faDigits(L.number || '')}</span>
        <span class="eta-dir">${escapeHtml(dst)}</span>
        <b class="eta-min">${t === nowMin ? 'همین حالا' : 'ساعت ' + fmtHM(t)}</b>`;
      rows.push(row);
      if (++shown >= 2) break;
    }
  }
  rows.sort((a, b) => a.textContent > b.textContent ? 1 : -1);
  return rows.slice(0, 6);
}

/* ---------- live ETA (online feature, graceful offline) ---------- */
const ETA_API = 'https://application2.irantracking.com/modsapi/api/PublicTransport';
async function fetchLiveETA(target) {
  try {
    const url = target.kind === 'bus' ? ETA_API + '/BusStopETA' : ETA_API + '/SubwayStationETA';
    const body = target.kind === 'bus'
      ? { BusStopCode: String(target.code) } : { StationID: DATA.metro.eta[target.id] };
    const r = await fetch(url, { method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(body) });
    if (!r.ok) return null;
    const data = await r.json();
    const rows = [];
    for (const item of (data || [])) {
      const det = (item.Details || []).filter(d => d && d.ETAValue != null && d.ETAValue >= 0);
      /* API often reports text-only ETAs (e.g. «تاخير در سرويس» / «بيش از 12 دقيقه»)
         with ETAValue:null — show those instead of dropping the row */
      const textDet = (item.Details || []).filter(d =>
        d && d.ETAValue == null && d.ETA && String(d.ETA).indexOf('--') < 0 && String(d.ETA).trim() !== '');
      if (!det.length && !textDet.length) continue;
      const row = el('div', 'eta-row');
      let etaHtml;
      if (det.length) {
        const eta = Math.min(...det.map(d => d.ETAValue));
        etaHtml = eta < 1 ? 'همین حالا' : faDigits(eta) + ' دقیقه';
      } else {
        const t = String(textDet[0].ETA).replace(/ي/g, 'ی').replace(/ك/g, 'ک').trim();
        etaHtml = escapeHtml(faDigitsIfNum(t));   // «بيش از 12 دقيقه» → «بی‌ش از ۱۲ دقیقه»
      }
      if (target.kind === 'bus') {
        row.innerHTML = `<span class="linebadge" style="background:#8a5a13">🚌 ${escapeHtml(faDigits(item.RouteCode || ''))}</span>
          <span class="eta-dir">${escapeHtml(item.DestinationName || '')}</span>
          <b class="eta-min">${etaHtml}</b>`;
      } else {
        row.innerHTML = `<span class="linebadge" style="background:#0A7D7B">🚇</span>
          <span class="eta-dir">به ${escapeHtml(item.DestinationName || '')}</span>
          <b class="eta-min">${etaHtml}</b>`;
      }
      rows.push(row);
    }
    rows.sort((a, b) => a.textContent && b.textContent ? 0 : 0);
    return rows;
  } catch (e) {
    return null;
  }
}

/* render one live-ETA fetch into a box (used by button + auto refresh) */
async function refreshETAInto(etaBox, target) {
  etaBox.innerHTML = '<div class="eta-loading">در حال دریافت…</div>';
  const res = await fetchLiveETA(target);
  etaBox.innerHTML = '';
  if (!res || !res.length) {
    etaBox.innerHTML = '<div class="eta-loading">زمان زنده‌ای گزارش نشد (شاید خارج سرویس یا آفلاین هستید)</div>';
    return;
  }
  res.forEach(r => etaBox.appendChild(r));
}

/* render one live-ETA fetch into a box (used by button + auto refresh) */
async function refreshETAInto(etaBox, target) {
  etaBox.innerHTML = '<div class="eta-loading">در حال دریافت…</div>';
  const res = await fetchLiveETA(target);
  etaBox.innerHTML = '';
  if (!res || !res.length) {
    etaBox.innerHTML = '<div class="eta-loading">زمان زنده‌ای گزارش نشد (شاید خارج سرویس یا آفلاین هستید)</div>';
    return;
  }
  res.forEach(r => etaBox.appendChild(r));
}

/* ================= استعلام زمان رسیدن اتوبوس =================
   Three channels, one panel (by stop number OR map pick):
   1) آنلاین  — irantracking BusStopETA (live)
   2) آفلاین — timetable from the bundled DB (per-route first/gap/last)
   3) پیامکی — USSD *713*22# session (official channel; also legacy SMS)
*/
const QUERY_PANEL_KEY = 'ty_query_open';
$('#btn-query').addEventListener('click', () => openQueryPanel());
function busTimetableRows(code) {
  /* offline estimate: every route through the stop, next bus = half-headway */
  const rows = [];
  const seen = new Set();
  for (const e of (B.edges.get(code) || [])) {
    if (seen.has(e.routeIdx)) continue;
    seen.add(e.routeIdx);
    const tt = (BTT.get(e.routeIdx) || {})[chosenDay()] || BTT_DEFAULT;
    const r = DATA.bus.routes[e.routeIdx] || [];
    const now = chosenStart();
    if (now > tt.last) continue;
    const cyc = Math.max(1, tt.gap);
    /* position of this stop in the route ≈ from seq order */
    const inService = now >= tt.first;
    const wait = inService
      ? Math.max(1, Math.round(cyc / 2))
      : Math.max(1, Math.round(tt.first - now)); // before first bus
    rows.push({ routeCode: r[1], dest: r[5], wait, tt,
      inService, brt: isBRT(e.routeIdx) });
  }
  rows.sort((a, b) => a.wait - b.wait);
  return rows;
}

function renderQueryOffline(code) {
  const rows = busTimetableRows(code);
  if (!rows.length)
    return '<div class="eta-loading">ایستگاهی با این کد در دیتابیس نیست یا سرویس در این ساعت فعال نیست.</div>';
  let h = '<div class="q-src off">📴 برآورد آفلاین از جدول رسمی (سرفاصله خطوط)</div>';
  for (const r of rows.slice(0, 8)) {
    h += `<div class="eta-row"><span class="linebadge" style="background:${r.brt ? '#0A7D7B' : '#8a5a13'}">🚌 ${faDigits(r.routeCode || '')}</span>
      <span class="eta-dir">${escapeHtml(r.dest || '')}</span>
      <b class="eta-min">${r.inService ? '≈ ' + faDigits(r.wait) + ' دقیقه' : 'شروع سرویس ' + fmtHM(r.tt.first)}</b></div>`;
  }
  h += `<div class="eta-loading">تخمین نیم‌سرفاصله — برای زمان دقیق، حالت آنلاین یا پیامکی را بزنید.</div>`;
  return h;
}

async function renderQueryOnline(code) {
  try {
    const r = await fetch(ETA_API + '/BusStopETA', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ BusStopCode: String(code) })
    });
    if (!r.ok) throw 0;
    const data = await r.json();
    if (!Array.isArray(data) || (data[0] && data[0].ErrorText)) throw 0;
    let h = '<div class="q-src on">🟢 زنده از سرویس irantracking</div>';
    let any = false;
    for (const it of data) {
      const det = (it.Details || []).filter(d => d && d.ETAValue != null && d.ETAValue >= 0);
      if (!det.length) continue;
      any = true;
      const eta = Math.min(...det.map(d => d.ETAValue));
      h += `<div class="eta-row"><span class="linebadge" style="background:#8a5a13">🚌 ${escapeHtml(faDigits(it.RouteCode || ''))}</span>
        <span class="eta-dir">${escapeHtml(it.DestinationName || '')}</span>
        <b class="eta-min">${eta < 1 ? 'همین حالا' : faDigits(eta) + ' دقیقه'}</b></div>`;
    }
    return any ? h : '<div class="eta-loading">سرویس زنده هیچ زمانی برای این ایستگاه گزارش نکرد (خارج سرویس؟)</div>';
  } catch (e) {
    return '<div class="eta-loading">اتصال به سرویس زنده برقرار نشد — حالت آفلاین یا پیامکی را استفاده کنید.</div>';
  }
}

function renderQuerySms(code) {
  const stop = B.byCode.get(code);
  return `<div class="q-src sms">📩 کانال رسمی استعلام (شهرداری تهران)</div>
  <div class="eta-row"><span class="eta-dir">۱) کد دستوری: کد ایستگاه <b>${faDigits(code)}</b> را در تماس <b>${BUS_QUERY_USSD}</b> وارد کنید</span></div>
  <div class="eta-row"><span class="eta-dir">۲) پیامک: کد ایستگاه را به <b>${faDigits('50001111')}</b> پیامک کنید (روش قدیمی)</span></div>
  <div class="eta-loading">پاسخ به صورت پیامک برایتان ارسال می‌شود. این همان کدی است که روی تابلوی ایستگاه <b>${escapeHtml(stop ? stop.name : '')}</b> درج شده است.</div>
  <a class="chip q-dial" href="${BUS_QUERY_USSD_LINK(code)}">📞 شماره‌گیری ${BUS_QUERY_USSD}</a>`;
}

function openQueryPanel(seedCode) {
  let panel = $('#query-panel');
  if (!panel) {
    panel = el('div', 'query-panel card');
    panel.id = 'query-panel';
    $('#view-plan').insertBefore(panel, $('#results'));
  }
  panel.classList.remove('hidden');
  panel.innerHTML = `
    <h2>🔍 استعلام زمان رسیدن اتوبوس</h2>
    <div class="q-input-row">
      <input id="q-code" type="tel" inputmode="numeric" placeholder="کد ایستگاه (مثال ۱۴۶۹)">
      <button id="q-map" class="chip">📍 از نقشه</button>
    </div>
    <div id="q-result"></div>
    <div class="q-modes seg" id="q-mode">
      <button data-v="online" class="active">🟢 آنلاین</button>
      <button data-v="offline">📴 جدول آفلاین</button>
      <button data-v="sms">📩 پیامکی</button>
    </div>
    <div class="q-hint small muted">کد ایستگاه را وارد کنید و کانال استعلام را انتخاب کنید — یا ایستگاه را از روی نقشه بزنید. کدها همان کدهای رسمی روی تابلوی ایستگاه‌ها هستند.</div>`;
  if (seedCode) $('#q-code', panel).value = seedCode;
  const run = async mode => {
    const code = $('#q-code').value.replace(/[^0-9]/g, '');
    const box = $('#q-result');
    if (!code) { box.innerHTML = '<div class="eta-loading">کد ایستگاه را وارد کنید یا از نقشه انتخاب کنید</div>'; return; }
    if (!B.byCode.get(+code)) {
      box.innerHTML = '<div class="eta-loading">کد ایستگاه در دیتابیس یافت نشد — کد را از تابلوی ایستگاه بررسی کنید.</div>';
      return;
    }
    document.querySelectorAll('#q-mode button').forEach(b => b.classList.toggle('active', b.dataset.v === mode));
    box.innerHTML = '<div class="eta-loading">در حال دریافت…</div>';
    box.innerHTML = mode === 'online' ? await renderQueryOnline(+code)
      : mode === 'offline' ? renderQueryOffline(+code)
      : renderQuerySms(+code);
  };
  panel.addEventListener('click', e => {
    const b = e.target.closest('#q-mode button');
    if (b) { run(b.dataset.v); }
  });
  panel.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.id === 'q-code') run('online');
  });
  if (seedCode) run('online');
  toast('پنل استعلام باز شد');
}

/* map-pick integration: clicking a bus stop marker fills the query panel */
function mapPickToQuery(lat, lon) {
  const best = nearby(lat, lon, 400, 'bus')[0];
  if (best) openQueryPanel(best.s.code);
  else toast('ایستگاه اتوبوسی در ۴۰۰ متری این نقطه پیدا نشد');
}

/* saved routes (⭐ مسیرهای منتخب) */
const SAVED_KEY = 'ty_saved';
function getSaved() {
  try {
    const v = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]');
    return Array.isArray(v) ? v.filter(it => it && it.origin && it.dest) : [];
  } catch (e) { return []; }
}
function renderSaved() {
  const card = $('#saved-card'), list = $('#saved-list');
  const items = getSaved();
  card.classList.toggle('hidden', !items.length);
  list.innerHTML = '';
  items.forEach((it, i) => {
    const row = el('div', 'saved-item');
    row.innerHTML = `<div class="si-tx"><b>${escapeHtml(it.title)}</b>` +
      `<span>${escapeHtml(it.origin.label || '')} ← ${escapeHtml(it.dest.label || '')}</span></div>`;
    const btns = el('div', 'si-btns');
    const go = el('button', 'chip', 'بارگذاری');
    go.addEventListener('click', () => {
      setOD('origin', it.origin); setOD('dest', it.dest);
      if (it.time) { $('#inp-time').value = it.time; updateDayBadge(); }
      if (it.mode) { TIME_MODE = it.mode; localStorage.setItem('ty_timemode', TIME_MODE); syncTimeMode(); }
      toast('مسیر «' + it.title + '» بارگذاری شد');
      $('#btn-plan').click();
    });
    const del = el('button', 'chip si-del', '✕');
    del.addEventListener('click', () => {
      const a = getSaved(); a.splice(i, 1);
      localStorage.setItem(SAVED_KEY, JSON.stringify(a)); renderSaved();
    });
    btns.appendChild(go); btns.appendChild(del);
    row.appendChild(btns);
    list.appendChild(row);
  });
}
function openSaveDialog() {
  if (!state.origin || !state.dest) return;
  $('#name-input').value = state.origin.label + ' ← ' + state.dest.label;
  $('#name-modal').classList.remove('hidden');
  setTimeout(() => { $('#name-input').focus(); $('#name-input').select(); }, 60);
}
$('#name-cancel').addEventListener('click', () => $('#name-modal').classList.add('hidden'));
$('#name-modal').addEventListener('click', e => {
  if (e.target.id === 'name-modal') $('#name-modal').classList.add('hidden');
});
$('#name-save').addEventListener('click', () => {
  const title = ($('#name-input').value.trim() ||
    state.origin.label + ' ← ' + state.dest.label).slice(0, 60);
  const items = getSaved();
  items.unshift({ title, origin: state.origin, dest: state.dest,
    time: $('#inp-time').value, mode: TIME_MODE, at: Date.now() });
  localStorage.setItem(SAVED_KEY, JSON.stringify(items.slice(0, 12)));
  $('#name-modal').classList.add('hidden');
  renderSaved();
  toast('مسیر در «مسیرهای منتخب» ذخیره شد ⭐');
});

/* ================= MAP ================= */
const map = { svg: null, world: null, vb: { x:0, y:0, w:100, h:100 },
  scale: 1, tx: 0, ty: 0, initW: 100, initH: 100 };
function project(lon, lat) { return [lon, -lat]; }

function buildMapBase() {
  const svg = $('#map'); map.svg = svg;
  /* bounds over metro */
  let minLon = Infinity, maxLon = -Infinity, minLat = Infinity, maxLat = -Infinity;
  for (const s of M.list) {
    minLon = Math.min(minLon, s.lon); maxLon = Math.max(maxLon, s.lon);
    minLat = Math.min(minLat, s.lat); maxLat = Math.max(maxLat, s.lat);
  }
  const pad = 0.02;
  const x0 = minLon - pad, x1 = maxLon + pad, y0 = -(maxLat + pad), y1 = -(minLat - pad);
  map.vb = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  svg.setAttribute('viewBox', `${x0} ${y0} ${x1 - x0} ${y1 - y0}`);
  svg.innerHTML = '';
  const world = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  world.id = 'world'; map.world = world;
  svg.appendChild(world);

  /* bus dots (hidden by default — interactive when shown) */
  const busLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  busLayer.id = 'busLayer'; busLayer.style.display = 'none';
  for (const s of B.list) {
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    c.setAttribute('cx', s.lon); c.setAttribute('cy', -s.lat);
    c.setAttribute('r', 0.0035); c.setAttribute('fill', '#5a6b8c'); c.setAttribute('fill-opacity', '0.65');
    c.dataset.bcode = s.code;
    busLayer.appendChild(c);
  }
  busLayer.addEventListener('click', e => {
    const t = e.target.closest('circle[data-bcode]'); if (!t) return;
    e.stopPropagation();
    const s = B.byCode.get(+t.dataset.bcode);
    if (s) showBusStationPopup(s);
  });
  world.appendChild(busLayer);

  /* metro lines */
  const lineLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  for (const L of DATA.metro.lines) {
    const edges = DATA.metro.connections.filter(c => c[0] === L.id);
    if (!edges.length) continue;
    const adj = new Map();
    const deg = new Map();
    for (const [, a, b] of edges) {
      if (!adj.has(a)) adj.set(a, []); adj.get(a).push(b);
      if (!adj.has(b)) adj.set(b, []); adj.get(b).push(a);
      deg.set(a, (deg.get(a) || 0) + 1); deg.set(b, (deg.get(b) || 0) + 1);
    }
    const used = new Set();
    const chains = [];
    const walk = (n) => {
      const chain = [n]; used.add(n);
      let cur = n;
      for (;;) {
        const nxt = (adj.get(cur) || []).filter(x => !used.has(x));
        if (!nxt.length) break;
        const pick = nxt.find(x => (deg.get(x) || 9) > 2 ? false : true) || nxt[0];
        /* prefer degree-1 continuation */
        chain.push(pick); used.add(pick); cur = pick;
      }
      return chain;
    };
    for (const [n, d] of deg) {
      if (d === 1 && !used.has(n)) chains.push(walk(n));
    }
    for (const n of adj.keys()) if (!used.has(n)) chains.push(walk(n));
    const color = lineColor(L.name);
    for (const chain of chains) {
      if (chain.length < 2) continue;
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      p.setAttribute('points', chain.map(id => {
        const s = M.byId.get(id); return s ? `${s.lon},${-s.lat}` : '';
      }).filter(Boolean).join(' '));
      p.setAttribute('fill', 'none'); p.setAttribute('stroke', color);
      p.setAttribute('stroke-width', 0.0055); p.setAttribute('stroke-opacity', '0.9');
      p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
      lineLayer.appendChild(p);
    }
  }
  world.appendChild(lineLayer);

  /* route layer + markers layer */
  const routeLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  routeLayer.id = 'routeLayer';
  const markerLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  markerLayer.id = 'markerLayer';
  world.appendChild(routeLayer); world.appendChild(markerLayer);

  /* metro stations (interactive) */
  const stLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  for (const s of M.list) {
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.dataset.sid = s.id;
    const main = (s.lines || [])[0];
    const L = LID2LINE.get(main);
    const color = L ? lineColor(L.name) : '#9aa5b5';
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    c.setAttribute('cx', s.lon); c.setAttribute('cy', -s.lat);
    c.setAttribute('r', s.transfer ? 0.008 : 0.0048);
    c.setAttribute('fill', s.transfer ? '#e8eefc' : color);
    c.setAttribute('stroke', color); c.setAttribute('stroke-width', 0.0028);
    g.appendChild(c);
    g.addEventListener('click', ev => { ev.stopPropagation(); showStationPopup(s); });
    stLayer.appendChild(g);
  }
  world.appendChild(stLayer);
  initPanZoom();
}

function showStationPopup(s) {
  const pop = $('#map-popup');
  pop.classList.remove('hidden');
  const lineBadges = (s.lines || []).map(lid => {
    const L = LID2LINE.get(lid); if (!L) return '';
    return `<span class="linebadge" style="background:${lineColor(L.name)}">${faDigits(L.number)}</span>`;
  }).join(' ');
  const favBtn = window.__TY.isFav && window.__TY.isFav('metro', s.id) ? '⭐ علاقه‌مندی ✕' : '⭐ علاقه‌مندی';
  const hasEta = !!(DATA.metro.eta && DATA.metro.eta[s.id]);
  pop.innerHTML = `<h3>${escapeHtml(s.name)}</h3>
    <div class="sub">${lineBadges} ${s.nameEn ? '· ' + escapeHtml(s.nameEn) : ''}</div>
    ${s.address ? `<div class="sub">${escapeHtml(s.address)}</div>` : ''}
    ${s.facilities && s.facilities.length ? `<div class="fac">${s.facilities.map(f => `<span>${escapeHtml(f)}</span>`).join('')}</div>` : ''}
    <div id="pop-eta" class="eta-box${hasEta ? '' : ' hidden'}"></div>
    <div class="row">
      <button class="chip" id="pop-origin">🎯 مبدأ</button>
      <button class="chip" id="pop-dest">🏁 مقصد</button>
      ${hasEta
        ? '<button class="chip" id="pop-live">⏱ زنده</button>'
        : '<button class="chip" id="pop-live" title="این ایستگاه در سرویس آنلاین زنده پوشش ندارد — جدول زمان‌بندی برنامه در خود اپ نمایش می‌شود">⏱ زنده (پوشش ندارد)</button>'}
      <button class="chip" id="pop-fav">${favBtn}</button>
      <button class="chip" id="pop-close">بستن</button>
    </div>`;
  $('#pop-close').addEventListener('click', () => pop.classList.add('hidden'));
  const favEl = $('#pop-fav');
  if (favEl) favEl.addEventListener('click', () => {
    const added = window.__TY.toggleFav('metro', s.id);
    favEl.textContent = added ? '⭐ علاقه‌مندی ✕' : '⭐ علاقه‌مندی';
  });
  $('#pop-live').addEventListener('click', async () => {
    const box = $('#pop-eta');
    if (!hasEta) {
      box.classList.remove('hidden');
      /* offline fallback: next scheduled trains from the embedded timetable */
      box.innerHTML = '<div class="eta-loading">در حال محاسبه از جدول زمان‌بندی…</div>';
      const rows = scheduledNextTrains(s);
      box.innerHTML = '';
      if (!rows || !rows.length) {
        box.innerHTML = '<div class="eta-loading">جدولی برای این ایستگاه در دسترس نیست</div>';
        return;
      }
      rows.forEach(r => box.appendChild(r));
      return;
    }
    box.innerHTML = '<div class="eta-loading">در حال دریافت…</div>';
    const rows = await fetchLiveETA({ kind:'metro', id: s.id });
    box.innerHTML = '';
    if (!rows || !rows.length) {
      box.innerHTML = '<div class="eta-loading">زمان زنده‌ای گزارش نشد (آفلاین؟)</div>';
      return;
    }
    rows.forEach(r => box.appendChild(r));
  });
  $('#pop-origin').addEventListener('click', () => {
    setOD('origin', { kind:'node', nodeKey:'m'+s.id, label: s.name + ' (مترو)' });
    pop.classList.add('hidden'); placeMarker('origin');
    document.querySelector('.tab[data-view="plan"]').click();
  });
  $('#pop-dest').addEventListener('click', () => {
    setOD('dest', { kind:'node', nodeKey:'m'+s.id, label: s.name + ' (مترو)' });
    pop.classList.add('hidden'); placeMarker('dest');
    document.querySelector('.tab[data-view="plan"]').click();
  });
}

/* bus-station popup: same affordances as metro (origin/dest/live/favorite) */
function showBusStationPopup(s) {
  const pop = $('#map-popup');
  if (!pop) return;
  pop.classList.remove('hidden');
  /* routes passing through this stop (for context) */
  const routesHere = new Set();
  for (const e of B.edges.get(s.code) || []) routesHere.add(e.routeIdx);
  let routesTxt = '';
  if (routesHere.size) {
    const codes = [...routesHere].slice(0, 8).map(i => {
      const r = DATA.bus.routes[i]; return r ? faDigits(String(r[1])) : '';
    }).filter(Boolean);
    routesTxt = codes.length ? `<div class="sub">خطوط: ${codes.join('، ')}</div>` : '';
  }
  const favBtn = window.__TY.isFav && window.__TY.isFav('bus', s.code) ? '⭐ علاقه‌مندی ✕' : '⭐ علاقه‌مندی';
  pop.innerHTML = `<h3>🚌 ${escapeHtml(s.name)}</h3>
    ${routesTxt}
    <div id="pop-eta" class="eta-box"></div>
    <div class="row">
      <button class="chip" id="pop-origin">🎯 مبدأ</button>
      <button class="chip" id="pop-dest">🏁 مقصد</button>
      <button class="chip" id="pop-live">⏱ زنده</button>
      <button class="chip" id="pop-fav">${favBtn}</button>
      <button class="chip" id="pop-close">بستن</button>
    </div>`;
  $('#pop-close').addEventListener('click', () => pop.classList.add('hidden'));
  const favEl = $('#pop-fav');
  if (favEl) favEl.addEventListener('click', () => {
    const added = window.__TY.toggleFav('bus', s.code);
    favEl.textContent = added ? '⭐ علاقه‌مندی ✕' : '⭐ علاقه‌مندی';
  });
  $('#pop-live').addEventListener('click', async () => {
    const box = $('#pop-eta');
    box.innerHTML = '<div class="eta-loading">در حال دریافت…</div>';
    const rows = await fetchLiveETA({ kind:'bus', code: s.code });
    box.innerHTML = '';
    if (!rows || !rows.length) {
      box.innerHTML = '<div class="eta-loading">زمان زنده‌ای گزارش نشد (آفلاین؟)</div>';
      return;
    }
    rows.forEach(r => box.appendChild(r));
  });
  $('#pop-origin').addEventListener('click', () => {
    setOD('origin', { kind:'node', nodeKey:'b'+s.code, label: s.name + ' (اتوبوس)' });
    pop.classList.add('hidden'); placeMarker('origin');
    document.querySelector('.tab[data-view="plan"]').click();
  });
  $('#pop-dest').addEventListener('click', () => {
    setOD('dest', { kind:'node', nodeKey:'b'+s.code, label: s.name + ' (اتوبوس)' });
    pop.classList.add('hidden'); placeMarker('dest');
    document.querySelector('.tab[data-view="plan"]').click();
  });
}

/* ---------- markers & route overlay ---------- */
function nodeCoord(v) {
  if (v.kind === 'point') return [v.lon, v.lat];
  const k = v.nodeKey;
  if (k[0] === 'm') { const s = M.byId.get(+k.slice(1)); return s ? [s.lon, s.lat] : null; }
  const s = B.byCode.get(+k.slice(1)); return s ? [s.lon, s.lat] : null;
}
function placeMarker(which) {
  const layer = document.getElementById('markerLayer'); if (!layer) return;
  let m = document.getElementById('marker-' + which);
  if (m) m.remove();
  const v = state[which]; if (!v) return;
  const c = nodeCoord(v); if (!c) return;
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  g.id = 'marker-' + which;
  const ring = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  ring.setAttribute('cx', c[0]); ring.setAttribute('cy', -c[1]);
  ring.setAttribute('r', 0.014); ring.setAttribute('fill', 'none');
  ring.setAttribute('stroke', which === 'origin' ? '#7ee0a4' : '#f27b63');
  ring.setAttribute('stroke-width', 0.004);
  const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  dot.setAttribute('cx', c[0]); dot.setAttribute('cy', -c[1]);
  dot.setAttribute('r', 0.007);
  dot.setAttribute('fill', which === 'origin' ? '#7ee0a4' : '#f27b63');
  g.appendChild(ring); g.appendChild(dot);
  layer.appendChild(g);
}
function drawRouteOnMap(o) {
  placeMarker('origin'); placeMarker('dest');
  const layer = document.getElementById('routeLayer'); if (!layer) return;
  layer.innerHTML = '';
  for (const L of o.legs) {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
    let pts = [], color = '#6b7a9c', dash = null, w = 0.006;
    if (L.type === 'walk') {
      const from = L._from || L.from, to = L._to || L.to;
      const cf = legEndpointCoord(o, L, 'from'), ct = legEndpointCoord(o, L, 'to');
      if (cf && ct) pts = [cf, ct];
      dash = '0.008 0.008'; w = 0.0035; color = '#9db3d8';
    } else {
      pts = legPoints(L);
      color = L.type === 'metro' ? (L.color || '#37c9f0') : '#f2b837';
      if (L.type === 'bus') w = 0.0045;
    }
    if (pts.length < 2) continue;
    p.setAttribute('points', pts.map(x => `${x[0]},${-x[1]}`).join(' '));
    p.setAttribute('fill', 'none'); p.setAttribute('stroke', color);
    p.setAttribute('stroke-width', w); p.setAttribute('stroke-opacity', '0.95');
    p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
    if (dash) p.setAttribute('stroke-dasharray', dash);
    layer.appendChild(p);
  }
}
function legEndpointCoord(o, L, which) {
  const idx = o.legs.indexOf(L);
  if (which === 'from') {
    const w = L.from || {}; if (w.kind) return epCoord(w);
    if (idx > 0) { const prev = o.legs[idx-1]; const pl = prev.stops; if (pl && pl.length) return stopCoord(o.legs[idx-1], pl[pl.length-1]); }
    const st = L.stops && L.stops[0]; if (st) return stopCoord(L, st);
    return nodeCoord(state.origin);
  } else {
    const w = L.to || {}; if (w.kind) return epCoord(w);
    const st = L.stops && L.stops[L.stops.length-1]; if (st) return stopCoord(L, st);
    if (idx < o.legs.length-1) { const nx = o.legs[idx+1]; const ns = nx.stops && nx.stops[0]; if (ns) return stopCoord(nx, ns); }
    return nodeCoord(state.dest);
  }
}
function epCoord(w) {
  if (w.kind === 'point') return null;
  if (w.kind === 'metro') { const s = M.list.find(x => x.name === w.name); return s ? [s.lon, s.lat] : null; }
  const s = B.list.find(x => x.name === w.name); return s ? [s.lon, s.lat] : null;
}
function stopCoord(L, name) {
  if (L.type === 'metro') { const s = M.list.find(x => x.name === name); return s ? [s.lon, s.lat] : null; }
  const s = B.list.find(x => x.name === name); return s ? [s.lon, s.lat] : null;
}

/* ---------- pan/zoom ---------- */
function initPanZoom() {
  const svg = map.svg;
  let drag = null, pointers = new Map(), pinch = null;
  svg.addEventListener('pointerdown', e => {
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY };
    else if (pointers.size === 2) {
      const pts = [...pointers.values()];
      pinch = { d: Math.hypot(pts[0][0]-pts[1][0], pts[0][1]-pts[1][1]), scale: map.scale };
      drag = null;
    }
    svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && pointers.size === 2) {
      const pts = [...pointers.values()];
      const d = Math.hypot(pts[0][0]-pts[1][0], pts[0][1]-pts[1][1]);
      const ns = Math.min(24, Math.max(0.8, pinch.scale * d / pinch.d));
      applyZoom(ns);
    } else if (drag) {
      const rect = svg.getBoundingClientRect();
      const kx = map.vb.w / rect.width, ky = map.vb.h / rect.height;
      map.tx += (e.clientX - drag.x) * kx / map.scale;
      map.ty += (e.clientY - drag.y) * ky / map.scale;
      drag = { x: e.clientX, y: e.clientY };
      applyTransform();
    }
  });
  const up = e => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 0) {
      if (drag && Math.abs(e.clientX - drag.x) < 4 && Math.abs(e.clientY - drag.y) < 4) onMapTap(e);
      drag = null;
    }
  };
  svg.addEventListener('pointerup', up);
  svg.addEventListener('pointercancel', up);
  svg.addEventListener('wheel', e => {
    e.preventDefault();
    applyZoom(map.scale * (e.deltaY < 0 ? 1.18 : 0.85));
  }, { passive: false });
  $('#map-zin').addEventListener('click', () => applyZoom(map.scale * 1.35));
  $('#map-zout').addEventListener('click', () => applyZoom(map.scale / 1.35));
  $('#map-reset').addEventListener('click', () => { map.scale = 1; map.tx = 0; map.ty = 0; applyTransform(); });
  $('#map-bus').addEventListener('click', e => {
    const layer = document.getElementById('busLayer');
    const on = layer.style.display !== 'none';
    layer.style.display = on ? 'none' : '';
    e.currentTarget.classList.toggle('on', !on);
  });
}
function applyZoom(ns) {
  map.scale = Math.min(24, Math.max(0.8, ns));   // 24× max: beyond this stations pixel-split
  applyTransform();
}
function applyTransform() {
  if (!map.world) return;
  map.world.setAttribute('transform',
    `translate(${map.tx} ${map.ty}) scale(${1/map.scale})`);
}
function svgToLonLat(e) {
  const svg = map.svg, pt = svg.createSVGPoint();
  pt.x = e.clientX; pt.y = e.clientY;
  const ctm = svg.getScreenCTM(); if (!ctm) return null;
  const p = pt.matrixTransform(ctm.inverse());
  return { lon: p.x, lat: -p.y };
}
function onMapTap(e) {
  const ll = svgToLonLat(e); if (!ll) return;
  if (state.pick === 'query') { mapPickToQuery(ll.lat, ll.lon); return; }
  setOD(state.pick, { kind:'point', lat: ll.lat, lon: ll.lon,
    label: `نقطه نقشه (${ll.lat.toFixed(4)}، ${ll.lon.toFixed(4)})` });
  placeMarker(state.pick);
  toast((state.pick === 'origin' ? 'مبدأ' : 'مقصد') + ' روی نقشه ثبت شد');
  setPickMode(state.pick === 'origin' ? 'dest' : 'origin');
}
function setPickMode(which) {
  state.pick = which;
  document.querySelectorAll('#pick-mode .chip').forEach(c =>
    c.classList.toggle('active', c.dataset.pick === which));
  const hint = $('#map-hint');
  hint.textContent =
    which === 'origin' ? '🎯 روی نقشه مبدأ را انتخاب کنید' :
    which === 'dest' ? '🏁 روی نقشه مقصد را انتخاب کنید' :
    '🔍 روی نقشه نزدیک‌ترین ایستگاه اتوبوس را برای استعلام بزنید';
}
document.querySelectorAll('#pick-mode .chip').forEach(c =>
  c.addEventListener('click', () => setPickMode(c.dataset.pick)));
function mapResize() { /* svg viewBox auto-scales; nothing needed */ }

/* ---------- settings UI ---------- */
function bindSeg(id, key, cast) {
  const box = $(id);
  const sync = () => [...box.querySelectorAll('button')].forEach(b =>
    b.classList.toggle('active', cast(b.dataset.v) === SET[key]));
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    SET[key] = cast(b.dataset.v); saveSettings(); sync();
  });
  sync();
}
bindSeg('#set-radius', 'radius', Number);
bindSeg('#set-walk', 'walkMps', Number);
bindSeg('#set-penalty', 'transferPenalty', Number);
bindSeg('#set-busspeed', 'busKmh', Number);
$('#btn-reset-settings').addEventListener('click', () => {
  localStorage.removeItem('ty_settings');
  location.reload();
});

/* ---------- init ---------- */
/* hash deep-links: #plan #map #lines #favorites #settings */
function initHashRouting() {
  const views = ['plan','map','lines','favorites','settings'];
  const apply = () => {
    const h = (location.hash || '').replace('#','').toLowerCase();
    if (views.includes(h)) {
      const btn = document.querySelector('.tab[data-view="' + h + '"]');
      if (btn) btn.click();
    }
  };
  window.addEventListener('hashchange', apply);
  apply();
}

function init() {
  initDateTime();
  initRideTokenUI();
  updateODFields();
  buildMapBase();
  setPickMode('origin');
  syncTimeMode();
  renderSaved();
  if (window.__TY.initLinesView) window.__TY.initLinesView();
  if (window.__TY.initFavs) window.__TY.initFavs();
  initHashRouting();
  $('#data-info').innerHTML =
    `ایستگاه مترو: <b>${faDigits(M.list.length)}</b> · خط/شاخه مترو: <b>${faDigits(DATA.metro.lines.length)}</b>` +
    ` · ایستگاه اتوبوس: <b>${faDigits(B.list.length)}</b> · مسیر اتوبوس: <b>${faDigits(DATA.bus.routes.length)}</b>` +
    ` · مکان مهم: <b>${faDigits(DATA.poi.length)}</b><br>` +
    `زمان‌بندی قطارها: ${faDigits(Object.values(DATA.metro.timetables).reduce((a, d) => a + Object.keys(d).length, 0))} جهت × ۳ نوع روز — به‌روزرسانی ۱۴۰۵`;
  /* first-use hint */
  if (!localStorage.getItem('ty_seen')) {
    localStorage.setItem('ty_seen', '1');
    toast('خوش آمدید! مبدأ و مقصد را انتخاب کنید', 3200);
  }
}
init();

/* ---------- test hooks ---------- */
window.__TY.test = {
  setODByNames(fromName, toName, time, day) {
    const f = searchPlaces(fromName, 1)[0], t = searchPlaces(toName, 1)[0];
    if (!f || !t) return { error: 'station not found', f: !!f, t: !!t };
    const mk = it => it.t === 'metro' ? { kind:'node', nodeKey:'m'+it.id } :
      it.t === 'bus' ? { kind:'node', nodeKey:'b'+it.id } :
      { kind:'point', lat: it.lat, lon: it.lon };
    return { options: planAll(mk(f), mk(t),
      { startMin: time, day: day || 'sat_wed', transferPenalty: SET.transferPenalty, busKmh: SET.busKmh }) };
  },
  arriveBy(fromName, toName, target, day) {
    const f = searchPlaces(fromName, 1)[0], t = searchPlaces(toName, 1)[0];
    if (!f || !t) return { error: 'station not found' };
    const mk = it => it.t === 'metro' ? { kind:'node', nodeKey:'m'+it.id } :
      it.t === 'bus' ? { kind:'node', nodeKey:'b'+it.id } :
      { kind:'point', lat: it.lat, lon: it.lon };
    return planArriveBy(mk(f), mk(t), target, day || 'sat_wed',
      { transferPenalty: SET.transferPenalty, busKmh: SET.busKmh });
  },
  state, SET,
  get timemode() { return TIME_MODE; },
  setTimemode(v) { TIME_MODE = v; localStorage.setItem('ty_timemode', v); syncTimeMode(); },
};
