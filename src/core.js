'use strict';
/* ================= تهران‌یاب — core: data, indexes, utils ================= */
const RAW = JSON.parse(document.getElementById('app-data').textContent);
const DATA = RAW; // alias

/* ---------- constants ---------- */
const MS = { WALK: 1.2, TRANSFER_MIN: 4, RADIUS: 800, BUS_KMH: RAW.meta.bus_kmh || 22 };
const LINE_NAMES = { 1:'خط ۱', 2:'خط ۲', 3:'خط ۳', 4:'خط ۴', 5:'خط ۵', 6:'خط ۶', 7:'خط ۷' };
const LINE_LABEL = {}; // l1 -> "خط ۱ تجریش ↔ کهریزک"
const BRANCH_LABEL = { l1w:'شاخه باقرشهر/پرند', l4s:'شاخه میدان بیمه', l5w:'شاخه گلشهر' };

/* ---------- utils ---------- */
const faDigits = s => String(s).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
/* convert digits inside mixed text like «بيش از 12 دقيقه» */
const faDigitsIfNum = s => String(s).replace(/\d+/g, d => faDigits(d));
const pad2 = n => String(n).padStart(2, '0');
const fmtHM = m => { m = Math.round(m); const h = Math.floor(m/60)%24, mm = m%60; return faDigits(pad2(h)+':'+pad2(mm)); };
function hav(a, b, c, d) { // (lat1,lon1,lat2,lon2) meters
  const R = 6371000, p1 = a*Math.PI/180, p2 = c*Math.PI/180,
    dp = p2-p1, dl = (d-b)*Math.PI/180;
  return 2*R*Math.asin(Math.sqrt(Math.sin(dp/2)**2 + Math.cos(p1)*Math.cos(p2)*Math.sin(dl/2)**2));
}
function norm(s) {
  return String(s || '')
    .replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/ۀ|ة/g,'ه')
    .replace(/[أإ]/g,'ا').replace(/ؤ/g,'و')
    .replace(/[\u200c\u200f\u200e]/g,'').replace(/\s+/g,' ').trim();
}
/* gregorian (Date) -> jalali [jy,jm,jd] */
function toJalali(dt) {
  const gy = dt.getFullYear(), gm = dt.getMonth()+1, gd = dt.getDate();
  const g_d_m = [0,31,59,90,120,151,181,212,243,273,304,334];
  let jy = gy<=1600 ? 0 : 979, gy2 = gy<=1600 ? gy-621 : gy-1600;
  let gd2 = gm>2 && ((gy%4===0&&gy%100!==0)||(gy%400===0)) ? gd+1 : gd;
  let days = 365*gy2 + Math.floor((gy2+3)/4) - Math.floor((gy2+99)/100) +
    Math.floor((gy2+399)/400) - 80 + gd2 + g_d_m[gm-1];
  jy += 33*Math.floor(days/12053); days %= 12053;
  jy += 4*Math.floor(days/1461); days %= 1461;
  if (days > 365) { jy += Math.floor((days-1)/365); days = (days-1)%365; }
  const jm = days<186 ? 1+Math.floor(days/31) : 7+Math.floor((days-186)/30);
  const jd = 1 + (days<186 ? days%31 : (days-186)%30);
  return [jy, jm, jd];
}
/* day-type from Date: sat_wed | thu | fri */
function dayTypeOf(dt, holidays) {
  /* JS getDay(): 0=Sun,1=Mon,2=Tue,3=Wed,4=Thu(!),5=Fri,6=Sat
     Iranian week: Sat..Wed = normal, Thursday = half-holiday, Friday = holiday.
     NOTE: wd===4 is Thursday — the old code compared against 5 (Friday in JS
     is 5) and never returned 'thu', so ALL Thursdays ran on the Sat-Wed
     timetable (177/275 bus routes have a genuinely different Thu table). */
  const [jy,jm,jd] = toJalali(dt);
  const key = `${jy}/${jm}/${jd}`;
  const wd = dt.getDay();
  if (holidays && holidays.some(h => h.date === key)) return 'fri';
  if (wd === 5) return 'fri';        // Friday
  if (wd === 4) return 'thu';         // Thursday — was missing entirely
  return 'sat_wed';                    // Sat(6), Sun(0)..Wed(3)
}
const DAY_LABEL = { sat_wed:'شنبه تا چهارشنبه', thu:'پنجشنبه', fri:'جمعه / تعطیل' };

/* ---------- metro indexes ---------- */
const M = { byId: new Map(), list: [] };
for (const s of RAW.metro.stations) {
  const o = { id:s[0], name:s[1], lat:s[2], lon:s[3], transfer:!!s[4], lines:s[5],
    facilities:s[6]||[], nameEn:s[7]||'', address:s[8]||'', node:'m'+s[0] };
  M.byId.set(o.id, o); M.list.push(o);
}
/* line label from lines.json: "l1" -> خط ۱ (تجریش ↔ کهریزک) using first/last names */
const LINE_BY_NAME = new Map(RAW.metro.lines.map(l => [l.name, l]));
const LID_BY_NAME = new Map(RAW.metro.lines.map(l => [l.name, l.id]));
const LID2LINE = new Map(RAW.metro.lines.map(l => [l.id, l]));
for (const l of RAW.metro.lines) {
  const a = M.byId.get(l.first_station), b = M.byId.get(l.last_station);
  if (a && b) LINE_LABEL[l.name] = `${LINE_NAMES[l.number]||l.name} (${a.name} ↔ ${b.name})`;
  else LINE_LABEL[l.name] = LINE_NAMES[l.number] || l.name;
}
const lineColor = ln => {
  const ln2 = String(ln).replace(/[^0-9]/g,'') || ln;
  return (RAW.metro.colors && (RAW.metro.colors[ln] || RAW.metro.colors[ln2])) || '#9aa5b5';
};
/* timetable: day -> key -> {ids[], trains[][], dep: [ [ [t,trainIdx],... ] per station ]} */
const TT = {};
for (const day of Object.keys(RAW.metro.timetables || {})) {
  TT[day] = {};
  for (const [key, d] of Object.entries(RAW.metro.timetables[day])) {
    const dep = d.ids.map((sid, i) => {
      const arr = [];
      for (let k = 0; k < d.trains.length; k++) {
        const t = d.trains[k][i];
        if (t != null) arr.push([t, k]);
      }
      arr.sort((a,b) => a[0]-b[0]);
      return arr;
    });
    TT[day][key] = { ids: d.ids, trains: d.trains, dep };
  }
}
/* metro edges: "a_b" -> [{line, key, ia, ib, time}] */
const MEDGE = new Map();
const medgeKey = (a,b) => a+'_'+b;
for (const c of RAW.metro.connections) {
  const [line, st1, st2, time] = c;
  for (const [a,b] of [[st1,st2],[st2,st1]]) {
    const k = medgeKey(a,b);
    if (!MEDGE.has(k)) MEDGE.set(k, []);
    MEDGE.get(k).push({ line, time, key: null, ia: -1, ib: -1 });
  }
}
/* bind direction timetable keys to each directed edge */
for (const [day, dirs] of Object.entries(TT)) {
  for (const [key, d] of Object.entries(dirs)) {
    const lineName = key.split('_')[0];
    const lineId = LID_BY_NAME.get(lineName);
    if (lineId == null) continue;
    const pos = new Map(d.ids.map((sid,i)=>[sid,i]));
    for (let i = 0; i < d.ids.length-1; i++) {
      const k = medgeKey(d.ids[i], d.ids[i+1]);
      const arr = MEDGE.get(k);
      if (arr) for (const e of arr) {
        if (e.line == lineId && e.key === null) { e.key = key; e.ia = i; e.ib = i+1; }
      }
    }
  }
}
/* metro adjacency: id -> [{to, line(name), lineId, time, dir(key,ia,ib)}] */
const MADJ = new Map();
for (const [lineId, st1, st2, time] of DATA.metro.connections) {
  const ln = (LID2LINE.get(lineId) || {}).name || ('l'+lineId);
  for (const [a,b] of [[st1,st2],[st2,st1]]) {
    if (!MADJ.has(a)) MADJ.set(a, []);
    let dir = null;
    const arr = MEDGE.get(medgeKey(a,b)) || [];
    for (const e of arr) if (e.line == lineId && e.key) { dir = e; break; }
    MADJ.get(a).push({ to:b, lineId, line:ln, time, dir });
  }
}

/* ---------- bus indexes ---------- */
const B = { list: [], byCode: new Map(), edges: new Map(), routeByRid: new Map() };
for (const s of RAW.bus.stations) {
  const o = { code:s[0], name:s[1], lat:s[2], lon:s[3], node:'b'+s[0] };
  B.list.push(o); B.byCode.set(o.code, o);
}
for (let i = 0; i < RAW.bus.routes.length; i++) {
  const r = RAW.bus.routes[i];
  B.routeByRid.set(r[0], { idx:i, rid:r[0], code:r[1], dir:r[2], type:r[3], orig:r[4], dest:r[5] });
}
for (const [rid, codes] of RAW.bus.seq) {
  const route = B.routeByRid.get(rid);
  if (!route) continue;
  for (let i = 0; i < codes.length-1; i++) {
    const a = B.byCode.get(codes[i]), b = B.byCode.get(codes[i+1]);
    if (!a || !b) continue;
    const dist = hav(a.lat, a.lon, b.lat, b.lon);
    if (!B.edges.has(a.code)) B.edges.set(a.code, []);
    B.edges.get(a.code).push({ to: b.code, dist, routeIdx: route.idx, order: i });
  }
}
/* bus service window per routeIdx: from tt {rid:{normal:[first,last,gap],...}} */
const BTT = new Map(); // routeIdx -> {day:[first,last,gap]} — day mapped to sat_wed|thu|fri
const BUS_DAY_MAP = { normal:'sat_wed', half_holiday:'thu', holiday:'fri' };
for (const [rid, v] of Object.entries(RAW.bus.tt || {})) {
  const route = B.routeByRid.get(+rid || rid);
  if (!route) continue;
  const o = {};
  for (const [day, arr] of Object.entries(v))
    o[BUS_DAY_MAP[day] || day] = { first:arr[0], last:arr[1], gap:arr[2] };
  BTT.set(route.idx, o);
}
const BTT_DEFAULT = { first: 5*60+30, last: 21*60, gap: 15 };
/* bus service class: route[3] === 1 → BRT/تندرو (corridors 903..910) */
const busType = routeIdx => (DATA.bus.routes[routeIdx] || [])[3];
const isBRT = routeIdx => busType(routeIdx) === 1;

/* ---------- transfer edges ---------- */
const TR = { b2m: new Map(), m2b: new Map() };
for (const [bcode, mid, meters] of RAW.transfers) {
  if (!TR.b2m.has(bcode)) TR.b2m.set(bcode, []);
  TR.b2m.get(bcode).push({ mid, meters });
  if (!TR.m2b.has(mid)) TR.m2b.set(mid, []);
  TR.m2b.get(mid).push({ bcode, meters });
}

/* ---------- spatial grid (for access & nearby) ---------- */
const GRID = { cell: 0.006, bus: new Map(), metro: new Map() };
const gkey = (lat,lon) => Math.round(lat/GRID.cell)+'_'+Math.round(lon/GRID.cell);
function gpush(map, k, v) { if (map.has(k)) map.get(k).push(v); else map.set(k, [v]); }
for (const s of B.list) gpush(GRID.bus, gkey(s.lat,s.lon), s);
for (const s of M.list) gpush(GRID.metro, gkey(s.lat,s.lon), s);
function nearby(lat, lon, maxM, kind) { // kind: bus|metro
  const g = kind === 'bus' ? GRID.bus : GRID.metro;
  const cg = Math.max(1, Math.ceil(maxM / 111320 / GRID.cell) + 1);
  const [cy, cx] = gkey(lat,lon).split('_').map(Number);
  const out = [];
  for (let dy = -cg; dy <= cg; dy++) for (let dx = -cg; dx <= cg; dx++) {
    for (const s of g.get((cy+dy)+'_'+(cx+dx)) || []) {
      const d = hav(lat, lon, s.lat, s.lon);
      if (d <= maxM) out.push({ s, d });
    }
  }
  return out.sort((a,b) => a.d-b.d);
}

/* ---------- search index ---------- */
const SEARCH = [];
for (const s of M.list) SEARCH.push({ t:'metro', id:s.id, name:s.name,
  sub:(s.lines||[]).map(lid => LINE_LABEL[(LID2LINE.get(lid)||{}).name] || 'مترو').join('، '), s });
for (const s of B.list) SEARCH.push({ t:'bus', id:s.code, name:s.name, sub:'ایستگاه اتوبوس', s });
for (const [name, cat, lat, lon] of RAW.poi) SEARCH.push({ t:'poi', id:'poi'+name+cat, name, sub:'مکان مهم — '+cat, lat, lon });
const SEARCH_N = SEARCH.map(x => ({ x, n: norm(x.name) }));
function searchPlaces(q, limit = 28) {
  q = norm(q);
  if (!q) return [];
  const scored = [];
  for (const it of SEARCH_N) {
    let ix = it.n.indexOf(q);
    if (ix === -1) continue;
    const w = (it.x.t === 'metro' ? 0 : it.x.t === 'bus' ? 1 : 2) - ix*0.01 + (ix===0 ? 0.1 : 0);
    scored.push({ it: it.x, w });
  }
  scored.sort((a,b) => a.w-b.w);
  return scored.slice(0, limit).map(s => s.it);
}
function stationLabel(node) {
  if (!node) return '';
  if (node.t === 'metro') return node.s.name + ' (مترو)';
  if (node.t === 'bus') return node.s.name + ' (اتوبوس)';
  return node.name || 'نقطه انتخابی';
}

/* export internals for tests */
window.__TY = { DATA, M, B, TT, MEDGE, TR, BTT, BTT_DEFAULT, isBRT, nearby, searchPlaces, dayTypeOf, toJalali, LINE_LABEL };

/* ---------- official bus-arrival query channels (Tehran) ----------
   USSD *713*22# : dial with the stop code to get next arrivals by SMS
   (replaced the old 2000111 SMS service — source: ISNA/Mehr News, Nov 2022).
   Same stop codes are used by the irantracking online API. */
const BUS_QUERY_USSD = '*713*22#';           // enter stop code during the USSD session
const BUS_QUERY_USSD_LINK = stop => `tel:${encodeURIComponent('*713*22#')}`;

/* ---------- 1404 transit fares (Shoraye Tehran, Feb 2025 — ana.ir) ---------- */
const FARES = {
  /* نرخ‌های مصوب ۱۴۰۵ (به‌تومان) — منبع: شورای شهر تهران/سازمان حمل‌ونقل،
     اعتبار: تا اطلاع بعدی؛ تاریخ ثبت: 1405/09 */
  metro: { card: 4125, single: 6400, cash: 7000 },          // toman, Tehran lines
  metro5: { card: 5950, single: 7700, cash: 8000 },          // line 5 / Karaj
  brt:   { base: 2750, per5km: 600, includeKm: 5 },         // ≤5km then +600/5km
  bus:   { base: 3200, per25km: 800, includeKm: 2.5 },      // ≤2.5km then +800/2.5km
};
/* فاز ۸ ممیزی: هر نرخ تاریخ‌پذیر — نسخه/منبع/اعتبار — تا داده منقضی
   به‌عنوان «جاری» نمایش داده نشود */
const FARES_META = {
  jurisdiction: 'Tehran (شورای شهر تهران / سازمان حمل‌ونقل)',
  basis: 'مصوبه نرخ‌های ۱۴۰۵ حمل‌ونقل عمومی',
  recorded: '1405/09', validUntil: 'تا اطلاع بعدی (پایان ۱۴۰۵)',
  revisionOf: 'FARES v1405 — به‌روزرسانی نرخ‌ها = bump نسخه',
};
window.__TY = Object.assign(window.__TY, { FARES, FARES_META });
/* rough Snapp/Tapsi estimate — formula mirrors the official pricing
   description (base entry + per-km + per-min, then dynamic band).
   Their real APIs (app.snapp.taxi newprice / api.tapsi.cab ride/preview)
   require a logged-in passenger token and are not public, so this stays an
   honest labeled estimate. */
function rideHailEstimate(roadKm, min) {
  const base = 28000, perKm = 6500, perMin = 550;
  const mid = base + perKm * roadKm + perMin * min;
  return { low: Math.round(mid * .65 / 1000) * 1000,
           mid: Math.round(mid / 1000) * 1000,
           high: Math.round(mid * 1.4 / 1000) * 1000 };
}
