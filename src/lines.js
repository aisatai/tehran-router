'use strict';
/* ================= تهران‌یاب — lines chart view ================= */
/* Network diagram: metro lines / one bus line / combined, drawn on #lines-svg
   with the same projection as the map (lon, -lat). Stations are clickable:
   click → station popup (origin/dest/live/favorite) via showStationPopup. */

const LINES_VIEW = { mode: 'metro', busIdx: -1 };

/* collect each bus route's ordered stop chain.
   RAW.bus.seq is an array of [rid, [codes...]] entries. */
const BUS_SEQ_BY_RID = new Map();
for (const item of RAW.bus.seq) {
  if (!Array.isArray(item)) continue;
  const rid = item[0], codes = item[1];
  if (Array.isArray(rid) && Array.isArray(codes)) { /* nested-safe */ }
  if (codes && !BUS_SEQ_BY_RID.has(rid)) BUS_SEQ_BY_RID.set(rid, codes);
  else if (Array.isArray(item[0]) && !BUS_SEQ_BY_RID.has(item[0][0])) {
    BUS_SEQ_BY_RID.set(item[0][0], item[0][1]);
  }
}
function busRouteChain(routeIdx) {
  const route = DATA.bus.routes[routeIdx];
  if (!route) return null;
  const codes = BUS_SEQ_BY_RID.get(route[0]) || [];
  return codes.map(c => B.byCode.get(c)).filter(Boolean);
}

/* ---- render metro chart (all lines, colored) ---- */
function renderMetroChart(svg) {
  for (const L of DATA.metro.lines) {
    const edges = DATA.metro.connections.filter(c => c[0] === L.id);
    if (!edges.length) continue;
    const adj = new Map(), deg = new Map();
    for (const [, a, b] of edges) {
      if (!adj.has(a)) adj.set(a, []); adj.get(a).push(b);
      if (!adj.has(b)) adj.set(b, []); adj.get(b).push(a);
      deg.set(a, (deg.get(a) || 0) + 1); deg.set(b, (deg.get(b) || 0) + 1);
    }
    const used = new Set(), chains = [];
    const walk = n => { const ch = [n]; used.add(n); let cur = n;
      for (;;) { const nxt = (adj.get(cur) || []).filter(x => !used.has(x));
        if (!nxt.length) break; const pick = nxt.find(x => (deg.get(x) || 9) > 2 ? false : true) || nxt[0];
        ch.push(pick); used.add(pick); cur = pick; } return ch; };
    for (const [n, d] of deg) if (d === 1 && !used.has(n)) chains.push(walk(n));
    for (const n of adj.keys()) if (!used.has(n)) chains.push(walk(n));
    const color = lineColor(L.name);
    for (const chain of chains) {
      if (chain.length < 2) continue;
      const p = svgEl('polyline');
      p.setAttribute('points', chain.map(id => {
        const s = M.byId.get(id); return s ? `${s.lon},${-s.lat}` : '';
      }).filter(Boolean).join(' '));
      p.setAttribute('fill', 'none'); p.setAttribute('stroke', color);
      p.setAttribute('stroke-width', 0.0055); p.setAttribute('stroke-opacity', '0.9');
      p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(p);
    }
  }
  /* metro station circles (interactive) */
  const layer = svgEl('g');
  for (const s of M.list) {
    const main = (s.lines || [])[0];
    const L = LID2LINE.get(main);
    const color = L ? lineColor(L.name) : '#9aa5b5';
    const g = svgEl('g'); g.classList.add('lg-station'); g.dataset.sid = s.id;
    const c = svgEl('circle');
    c.setAttribute('cx', s.lon); c.setAttribute('cy', -s.lat);
    c.setAttribute('r', s.transfer ? 0.008 : 0.0048);
    c.setAttribute('fill', s.transfer ? '#e8eefc' : color);
    c.setAttribute('stroke', color); c.setAttribute('stroke-width', 0.0028);
    g.appendChild(c);
    layer.appendChild(g);
  }
  svg.appendChild(layer);
  layer.addEventListener('click', e => {
    const g = e.target.closest('g[data-sid]'); if (!g) return;
    e.stopPropagation();
    const s = M.byId.get(+g.dataset.sid);
    if (s) showStationPopup(s);
  });
}

/* ---- render one bus line (chain polyline + stops) ---- */
function renderBusChart(svg, routeIdx) {
  const chain = busRouteChain(routeIdx);
  if (!chain || chain.length < 2) return false;
  const p = svgEl('polyline');
  p.setAttribute('points', chain.map(s => `${s.lon},${-s.lat}`).join(' '));
  p.setAttribute('fill', 'none'); p.setAttribute('stroke', '#f2b837');
  p.setAttribute('stroke-width', 0.006); p.setAttribute('stroke-opacity', '0.95');
  p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(p);
  const layer = svgEl('g');
  layer.dataset.for = 'bus' + routeIdx;
  for (const s of chain) {
    const c = svgEl('circle');
    c.setAttribute('cx', s.lon); c.setAttribute('cy', -s.lat);
    c.setAttribute('r', 0.0042); c.setAttribute('fill', '#f2b837');
    c.setAttribute('stroke', '#08131f'); c.setAttribute('stroke-width', 0.0018);
    c.dataset.bcode = s.code;
    layer.appendChild(c);
  }
  svg.appendChild(layer);
  layer.addEventListener('click', e => {
    const t = e.target.closest('circle[data-bcode]'); if (!t) return;
    e.stopPropagation();
    const s = B.byCode.get(+t.dataset.bcode);
    if (s) showBusStationPopup(s);
  });
  return true;
}

/* ---- combined: metro + ALL bus routes in one canvas ---- */
function renderCombinedChart(svg) {
  renderMetroChart(svg);
  const busLayer = svgEl('g'); busLayer.style.opacity = '0.55';
  for (let i = 0; i < DATA.bus.routes.length; i++) {
    const chain = busRouteChain(i);
    if (!chain || chain.length < 2) continue;
    const p = svgEl('polyline');
    p.setAttribute('points', chain.map(s => `${s.lon},${-s.lat}`).join(' '));
    p.setAttribute('fill', 'none'); p.setAttribute('stroke', '#f2b837');
    p.setAttribute('stroke-width', 0.0028); p.setAttribute('stroke-opacity', '0.6');
    p.setAttribute('stroke-linecap', 'round');
    busLayer.appendChild(p);
  }
  svg.appendChild(busLayer);
}

/* ---- view bounds ---- */
function linesBounds(mode, routeIdx) {
  let mnLon = Infinity, mxLon = -Infinity, mnLat = Infinity, mxLat = -Infinity;
  const acc = (lat, lon) => { mnLon = Math.min(mnLon, lon); mxLon = Math.max(mxLon, lon);
    mnLat = Math.min(mnLat, lat); mxLat = Math.max(mxLat, lat); };
  if (mode === 'bus' && routeIdx >= 0) {
    const chain = busRouteChain(routeIdx) || [];
    for (const s of chain) acc(s.lat, s.lon);
  } else { for (const s of M.list) acc(s.lat, s.lon); }
  if (mnLon === Infinity) { mnLon = 51.0; mxLon = 51.6; mnLat = 35.6; mxLat = 35.85; }
  return [mnLon, mxLon, mnLat, mxLat];
}

function svgEl(tag) { return document.createElementNS('http://www.w3.org/2000/svg', tag); }

/* ---- main render ---- */
function renderLinesView() {
  const svg = $('#lines-svg'); if (!svg) return;
  const mode = LINES_VIEW.mode;
  svg.innerHTML = '';
  /* fit viewBox to content */
  const [mnL, mxL, mnA, mxA] = linesBounds(mode, LINES_VIEW.busIdx);
  const pad = (mode === 'bus') ? 0.01 : 0.02;
  const x0 = mnL - pad, x1 = mxL + pad, y0 = -(mxA + pad), y1 = -(mnA - pad);
  svg.setAttribute('viewBox', `${x0} ${y0} ${x1 - x0} ${y1 - y0}`);
  if (mode === 'metro') renderMetroChart(svg);
  else if (mode === 'bus') {
    if (!renderBusChart(svg, LINES_VIEW.busIdx)) {
      LINES_VIEW.mode = 'metro'; syncLinesModeUI(); renderMetroChart(svg);
    }
  } else renderCombinedChart(svg);

  /* legend + info */
  const lg = $('#lines-legend'), info = $('#lines-info');
  lg.innerHTML = ''; info.textContent = '';
  if (mode === 'metro' || mode === 'combined') {
    for (const L of DATA.metro.lines) {
      const it = el('span', 'lg'); it.innerHTML =
        `<span class="sw" style="background:${lineColor(L.name)}"></span>خط ${faDigits(L.number)}`;
      lg.appendChild(it);
    }
    if (mode === 'combined') lg.appendChild(el('span', 'lg',
      '<span class="sw" style="background:#f2b837"></span>خطوط اتوبوس (همه)'));
    info.textContent = mode === 'metro'
      ? 'چارت کامل خطوط مترو تهران — برای امکانات و انتخاب مبدا/مقصد روی هر ایستگاه بزنید.'
      : 'چارت ترکیبی: مترو + همه خطوط اتوبوس — تقاطع‌ها را ببینید؛ روی ایستگاه مترو کلیک کنید.';
  } else {
    const r = DATA.bus.routes[LINES_VIEW.busIdx];
    if (r) {
      const tt = (BTT.get(LINES_VIEW.busIdx) || {}).sat_wed || BTT_DEFAULT;
      lg.appendChild(el('span', 'lg',
        `<span class="sw" style="background:#f2b837"></span>خط ${faDigits(String(r[1]))} (${r[2] === 'B' ? 'دوطرفه' : 'حلقه‌ای'})`));
      info.textContent = `${r[4]} ← ${r[5]} · ${faDigits(busRouteChain(LINES_VIEW.busIdx)?.length || 0)} ایستگاه · سرویس ${linesFmtHM(tt.first)} تا ${linesFmtHM(tt.last)} · سرفاصله ${faDigits(tt.gap)} دقیقه`;
    }
  }
}

function linesFmtHM(min) { const h = Math.floor(min / 60) % 24, m = Math.round(min % 60);
  return faDigits(String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0')); }

function syncLinesModeUI() {
  document.querySelectorAll('#lines-mode button').forEach(b =>
    b.classList.toggle('active', b.dataset.v === LINES_VIEW.mode));
  $('#bus-line-picker').classList.toggle('hidden', LINES_VIEW.mode !== 'bus');
}

function buildBusLineChips() {
  const box = $('#bus-line-chips'); if (!box) return;
  box.innerHTML = '';
  /* BRT corridors first (type 1), then regular lines */
  const groups = [
    { label: 'تندرو (BRT)', filter: r => r[3] === 1 },
    { label: 'معمولی', filter: r => r[3] !== 1 },
  ];
  for (const g of groups) {
    let n = 0;
    for (let i = 0; i < DATA.bus.routes.length; i++) {
      const r = DATA.bus.routes[i];
      if (!g.filter(r)) continue;
      if (n === 0) box.appendChild(el('span', 'bl-group', g.label));
      n++;
      const chip = el('button', 'bl-chip', faDigits(String(r[1])));
      chip.dataset.idx = i;
      chip.title = `${r[4]} ← ${r[5]}`;
      chip.addEventListener('click', () => {
        LINES_VIEW.busIdx = i;
        document.querySelectorAll('.bl-chip').forEach(c => c.classList.toggle('active', c === chip));
        renderLinesView();
      });
      box.appendChild(chip);
    }
  }
}

function initLinesView() {
  if (!document.getElementById('lines-svg')) return;
  document.querySelectorAll('#lines-mode button').forEach(b =>
    b.addEventListener('click', () => {
      LINES_VIEW.mode = b.dataset.v;
      if (LINES_VIEW.mode === 'bus' && LINES_VIEW.busIdx < 0) LINES_VIEW.busIdx = 0;
      syncLinesModeUI(); renderLinesView();
    }));
  buildBusLineChips();
  /* default bus selection marker */
  const first = document.querySelector('.bl-chip'); if (first) first.classList.add('active');
  LINES_VIEW.busIdx = 0;
  renderLinesView();
}

/* expose for main.js init */
window.__TY.initLinesView = initLinesView;
