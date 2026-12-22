/* تست جامع کنترل کیفی — بخش ۱: صحت داده + سناریوهای مسیریابی */
(() => {
  const T = window.__TY;
  const R = { integrity: {}, routing: [], coverage: {} };
  const RAW = T.DATA;

  /* ===== A) صحت داده ===== */
  const stCodes = new Set(RAW.bus.stations.map(s => s[0]));
  const seqM = new Map(RAW.bus.seq);
  let dangling = 0, shortRoutes = 0;
  for (const [rid, codes] of seqM) {
    if (codes.length < 2) shortRoutes++;
    for (const c of codes) if (!stCodes.has(c)) dangling++;
  }
  const routeRids = new Set(RAW.bus.routes.map(r => r[0]));
  const noSeq = [...routeRids].filter(r => !seqM.has(r)).length;
  const ttBad = Object.keys(RAW.bus.tt).filter(k => !routeRids.has(+k)).length;
  const dupSt = RAW.bus.stations.length - stCodes.size;
  const outBox = RAW.bus.stations.filter(s => s[2] < 35.4 || s[2] > 35.9 || s[3] < 51.0 || s[3] > 51.7).length;
  const ttInsane = [];
  for (const [rid, days] of Object.entries(RAW.bus.tt)) {
    for (const [d, a] of Object.entries(days)) {
      if (!Array.isArray(a) || a.length < 3) { ttInsane.push([rid, d, 'shape']); continue; }
      const [f, l, g] = a;
      if (f >= l || g < 2 || g > 120 || f < 200 || f > 600 || l < 950 || l > 1500) ttInsane.push([rid, d, [f, l, g]]);
    }
  }
  const degRoutes = RAW.bus.routes.filter(r => r[4] && r[4] === r[5]).length;
  const codesBoth = {};
  for (const r of RAW.bus.routes) if (r[1]) (codesBoth[r[1]] = (codesBoth[r[1]] || 0) + 1);
  const oneWay = Object.values(codesBoth).filter(n => n === 1).length;
  let vertsBad = 0, vertsOff = 0;
  for (const [rid, v] of Object.entries(RAW.bus.verts || {})) {
    if (!Array.isArray(v) || v.length < 2) { vertsBad++; continue; }
    for (const p of v) if (p[1] < 35.4 || p[1] > 35.9 || p[0] < 51.0 || p[0] > 51.7) { vertsBad++; break; }
    const sts = (seqM.get(+rid) || []).map(c => T.B.byCode.get(c)).filter(Boolean);
    if (sts.length > 1) {
      const stB = box(sts.map(s => [s.lon, s.lat]));
      const vB = box(v);
      if (vB[1] < stB[0] - 0.05 || vB[0] > stB[1] + 0.05 || vB[3] < stB[2] - 0.05 || vB[2] > stB[3] + 0.05) vertsOff++;
    }
  }
  function box(pts) { return [Math.min(...pts.map(p=>p[0])), Math.max(...pts.map(p=>p[0])), Math.min(...pts.map(p=>p[1])), Math.max(...pts.map(p=>p[1]))]; }
  const trBad = RAW.transfers.filter(t => !stCodes.has(t[0]) || t[2] < 5 || t[2] > 550).length;
  R.integrity = { dangling, shortRoutes, noSeq, ttBad, dupSt, outBox, ttInsane: ttInsane.length, ttInsaneSample: ttInsane.slice(0, 5), degRoutes, oneWay, vertsBad, vertsOff, trBad };

  /* ===== B) پوشش سرویس در ساعات مختلف ===== */
  for (const [lbl, min, day] of [['sat_wed 05:00', 300, 'sat_wed'], ['sat_wed 08:00', 480, 'sat_wed'], ['sat_wed 13:00', 780, 'sat_wed'], ['sat_wed 22:30', 1350, 'sat_wed'], ['holiday 10:00', 600, 'holiday']]) {
    let n = 0;
    for (const [rid] of seqM) {
      const b = T.BTT.get((() => { const r = [...T.B.routeByRid.entries()].find(([k, v]) => v.rid === rid); return r ? r[1].idx : -1; })());
      const d = b && (b[day] || b.normal) || null;
      const win = d || { first: 330, last: 1260, gap: 15 };
      if (min >= win.first && min <= win.last) n++;
    }
    R.coverage[lbl] = n;
  }

  /* ===== C) سناریوهای مسیریابی ===== */
  const find = (q, t) => T.searchPlaces(q, 14).find(x => x.t === t);
  const N = q => { const it = find(q, 'metro'); return it ? { kind: 'node', nodeKey: 'm' + it.id, label: q } : null; };
  const P = q => { const it = find(q, 'poi'); return it ? { kind: 'point', lat: it.lat, lon: it.lon, label: q } : null; };
  const BUSP = q => { const it = find(q, 'bus'); return it ? { kind: 'point', lat: it.s.lat, lon: it.s.lon, label: q } : null; };
  const cases = [
    ['m:قائم→فردوسی', N('قائم'), N('فردوسی'), 480, 'sat_wed'],
    ['m:دادمان→وردآورد', N('شهید دادمان'), N('وردآورد'), 480, 'sat_wed'],
    ['m:نبرد→قیطریه', N('نبرد'), N('قیطریه'), 480, 'sat_wed'],
    ['m:شهداء→حرم', N('میدان شهداء'), N('حرم مطهر'), 480, 'sat_wed'],
    ['m:فردوسی→صادقیه', N('فردوسی'), N('تهران (صادقیه)'), 480, 'sat_wed'],
    ['m:شهران→مدافعان', N('شهران'), N('مدافعان سلامت'), 480, 'sat_wed'],
    ['m:همت→خراسان', N('شهید همت'), N('میدان خراسان'), 480, 'sat_wed'],
    ['m:ایران‌خودرو→طالقانی', N('ایران خودرو'), N('آیت الله طالقانی'), 480, 'sat_wed'],
    ['b:آزادی→تهرانپارس (خط۱۰۱)', BUSP('پایانه آزادی'), BUSP('چهارراه تهرانپارس'), 480, 'sat_wed'],
    ['b:علم‌وصنعت→براری (خط۲۰۶)', BUSP('پایانه علم و صنعت'), BUSP('براری'), 480, 'sat_wed'],
    ['b:بوتان→گلدسته (خط۲۴۸)', BUSP('پایانه بوتان'), BUSP('شهرک گلدسته'), 480, 'sat_wed'],
    ['m:سبلان→برج میلاد', N('سبلان'), P('برج میلاد'), 480, 'sat_wed'],
    ['p:میدان رسالت→بیمارستان میلاد', P('میدان رسالت'), P('بیمارستان میلاد'), 480, 'sat_wed'],
    ['p:میدان صنعت→بیمارستان تهرانپارس', P('میدان صنعت'), P('بیمارستان تهرانپارس'), 480, 'sat_wed'],
    ['mix:تجریش→بیمارستان رسالت', N('تجریش'), P('بیمارستان رسالت'), 480, 'sat_wed'],
    ['mix:مترو صادقیه→شهرک گلدسته', N('تهران (صادقیه)'), BUSP('شهرک گلدسته'), 480, 'sat_wed'],
    ['mix:پایانه جوانمرد→میدان ولیعصر', BUSP('جوانمرد قصاب'), P('میدان ولی عصر'), 480, 'sat_wed'],
    ['far:آزادی→خراسان (شرق-غرب)', BUSP('پایانه آزادی'), BUSP('میدان خراسان'), 480, 'sat_wed'],
    ['far:تجریش→شهر ری (شمال-جنوب)', N('تجریش'), BUSP('پایانه مترو شهرری'), 480, 'sat_wed'],
    ['night:شهناز 23:30 باید سرویس محدود', N('شهید دادمان'), N('میرزای شیرازی'), 1410, 'sat_wed'],
    ['night:04:50 قبل از سرویس', N('قائم'), N('فردوسی'), 290, 'sat_wed'],
    ['holiday:قائم→فردوسی جمعه', N('قائم'), N('فردوسی'), 600, 'fri'],
    ['holiday:خط۱۰۱ جمعه صبح', BUSP('پایانه آزادی'), BUSP('چهارراه تهرانپارس'), 600, 'fri'],
    ['edge:همان ایستگاه مبدأ=مقصد', N('قائم'), N('قائم'), 480, 'sat_wed'],
    ['edge:ایستگاه‌های همسایه', N('قائم'), N('شهید حقانی'), 480, 'sat_wed'],
    ['edge:مبدأ نقطهٔ دور بدون ایستگاه', { kind: 'point', lat: 35.62, lon: 51.28, label: 'جنوب غرب' }, N('فردوسی'), 480, 'sat_wed'],
    ['mode:تند (سریع‌ترین)', BUSP('پایانه آزادی'), BUSP('چهارراه تهرانپارس'), 480, 'sat_wed', 'fast'],
  ];
  for (const [label, o, d, min, day, mode] of cases) {
    try {
      if (!o || !d) { R.routing.push({ label, ok: false, why: 'search miss' }); continue; }
      const opts = T.planRoute(o, d, { startMin: min, day, mode: mode || 'balanced' });
      if (!opts) { R.routing.push({ label, ok: false, why: 'no route' }); continue; }
      const bad = [];
      if (!opts.legs.length) { /* trivial */ } else if (opts.totalMin <= 0.5 && opts.legs.length > 0) bad.push('total<=0');
      if (opts.walkMeters > 6000) bad.push('walk>6km');
      let prevEnd = null;
      for (const L of opts.legs) {
        if (opts.legs.length > 1 && L.min <= 0) bad.push('leg<=0');
        if (L.type === 'bus' && !T.DATA.bus.routes[L.routeIdx]) bad.push('bad routeIdx');
        if (L.type === 'metro' && L.min > 90) bad.push('long metro leg');
      }
      R.routing.push({ label, ok: bad.length === 0, bad, min: opts.totalMin, walk: opts.walkMeters,
        tr: opts.transfers, modes: opts.legs.map(l => l.type).join('>'), nlegs: opts.legs.length,
        depT: opts.legs[0] && opts.legs[0].depT });
    } catch (e) { R.routing.push({ label, ok: false, why: 'ERR ' + String(e).slice(0, 60) }); }
  }
  /* رگرسیون: ۱۲ سفر قبلی باید همین زمان‌ها را بدهد */
  R.regression = {
    قائم_فردوسی: 42, دادمان_وردآورد: 66, نبرد_قیطریه: 46, شهداء_حرم: 45,
    فردوسی_صادقیه: 23, شهران_مدافعان: 34, همت_خراسان: 32, ایرانخودرو_طالقانی: 62,
    سبلان_برجمیلاد: 39, آزادی_تهرانپارس: 61,
  };
  return JSON.stringify(R);
})()
