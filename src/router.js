'use strict';
/* ================= تهران‌یاب — router: time-dependent Dijkstra ================= */

/* ctx encodings:
   'start'            — initial state at an origin node
   'w:<veh|null>'     — on foot; <veh> = last vehicle ctx (for transfer penalty)
   'b:<routeIdx>'     — riding bus route
   'm:<lineName>'     — riding metro line (e.g. m:l1)
*/
const vehOf = ctx => (!ctx || ctx === 'start') ? null :
  (ctx.startsWith('w:')) ? (ctx.slice(2) === 'null' ? null : ctx.slice(2)) : ctx;

/* bus nearby-walk cache (≤260 m) */
const BUS_NEAR = new Map();
function busNear(code) {
  if (BUS_NEAR.has(code)) return BUS_NEAR.get(code);
  const s = B.byCode.get(code);
  const out = s ? nearby(s.lat, s.lon, 260, 'bus').filter(x => x.s.code !== code) : [];
  BUS_NEAR.set(code, out);
  return out;
}

/* metro↔metro walk transfers (≤650 m, different lines) — same-station
   interline transfers already exist as same-node context switch, but lines
   that pass near each other WITHOUT a shared station needed this edge.
   650 m ≈ 8 min walk: worth it when it replaces a full transfer.
   Built once from station coords (grid query). */
const M2M_WALK = new Map(); // id -> [{id, meters}]
const M2M_MAX = 650;
(function buildM2M() {
  for (const s of M.list) {
    const near = nearby(s.lat, s.lon, M2M_MAX, 'metro')
      .filter(x => x.s.id !== s.id)
      .map(x => ({ id: x.s.id, meters: x.d }));
    if (near.length) M2M_WALK.set(s.id, near);
  }
})();
/* different-line check: two stations are "interchangeable" only when the
   lines they belong to differ (else it's just walking along the same line) */
function m2mUseful(fromId, toId) {
  const a = M.byId.get(fromId), b = M.byId.get(toId);
  if (!a || !b) return false;
  const la = a.lines || [], lb = b.lines || [];
  return la.some(x => !lb.includes(x)); // b has a line a hasn't → real transfer value
}

/* binary min-heap */
class Heap {
  constructor() { this.a = []; }
  push(g, item) { const a = this.a; a.push([g, item]); let i = a.length - 1;
    while (i > 0) { const p = (i-1) >> 1; if (a[p][0] <= a[i][0]) break;
      [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop() { const a = this.a; if (!a.length) return null;
    const top = a[0], last = a.pop();
    if (a.length) { a[0] = last; let i = 0;
      for (;;) { const l = 2*i+1, r = l+1; let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } }
    return top; }
  get size() { return this.a.length; }
}

/* next train departing station index ia of (day,key) at time ≥ t → [time, trainIdx] */
function nextTrain(day, key, ia, t) {
  const dep = TT[day] && TT[day][key] && TT[day][key].dep[ia];
  if (!dep || !dep.length) return null;
  let lo = 0, hi = dep.length - 1, res = null;
  while (lo <= hi) { const mid = (lo+hi) >> 1;
    if (dep[mid][0] >= t) { res = dep[mid]; hi = mid - 1; } else lo = mid + 1; }
  return res;
}

const walkMinOf = m => m / (SET.walkMps * 60);

/* ---- realistic bus timing model ----
   departures follow the timetable phase: dep_k = first + k*gap (k≥0).
   nextBusDep returns the scheduled departure time ≥ t (or null past last).
   dwell: each intermediate stop costs 30 s; peak slowdown: 07-09 & 16-19
   multiply in-vehicle time by 1.35 (traffic); 22-06 has open roads (×0.9). */
function busDep(tt, t) {
  if (t <= tt.first) return tt.first;          // wait for first departure
  const k = Math.ceil((t - tt.first) / tt.gap);
  const dep = tt.first + k * tt.gap;
  return dep <= tt.last + tt.gap * 0.5 ? dep : null;
}
function peakFactor(minOfDay) {
  const h = (minOfDay / 60) % 24;
  if ((h >= 7 && h < 9) || (h >= 16 && h < 19)) return 1.35;
  if (h >= 22 || h < 6) return 0.9;
  return 1;
}
/* in-vehicle minutes for a bus edge, incl. dwell at the boarding stop */
function busSegMin(e, t, busKmh) {
  const run = (e.dist / 1000) / busKmh * 60;
  const pf = peakFactor(t);
  const dwell = 0.5;                             // boarding stop dwell (min)
  return (run + dwell) * pf;
}
/* metro platform wait: mean headway capped, but if the previous train just
   left (we know the exact schedule) the wait is exact via nextTrain anyway;
   used only for fallback edges without timetable */
const metroWaitMin = 5;

let PREV = new Map(); // stateKey -> state (reconstruction chain, per run)

/*
 planRoute(origin, dest, opts)
   origin/dest: {kind:'point', lat, lon} | {kind:'node', nodeKey}
   opts: { startMin, day, mode, transferPenalty, busKmh }
*/
function planRoute(origin, dest, opts) {
  const startMin = opts.startMin, day = opts.day, mode = opts.mode || 'fastest';
  const penalty = mode === 'least_transfers' ? 20 : (opts.transferPenalty || MS.TRANSFER_MIN);
  const busKmh = opts.busKmh || MS.BUS_KMH;
  const MAX_MIN = 260, MAX_POPS = 400000;
  const busFactor = mode === 'metro_first' ? 1.8 : 1;
  const cost = (dt, isBusRide) => dt * (isBusRide ? busFactor : 1);

  PREV = new Map();

  /* ---- access & egress sets ---- */
  function accessSet(pt, cap) {
    const out = [];
    for (const x of nearby(pt.lat, pt.lon, SET.radius, 'metro'))
      out.push({ key:'m'+x.s.id, walkMin: walkMinOf(x.d), meters: x.d, st: x.s, t:'metro' });
    const busHits = nearby(pt.lat, pt.lon, SET.radius, 'bus').slice(0, cap);
    for (const x of busHits)
      out.push({ key:'b'+x.s.code, walkMin: walkMinOf(x.d), meters: x.d, st: x.s, t:'bus' });
    return out;
  }
  const destSet = new Map(); // nodeKey -> {walkMin, st, t}
  const originStates = [];
  if (origin.kind === 'node') {
    originStates.push({ key: origin.nodeKey, t: startMin, g: 0, ctx: 'start',
      prev: null, step: null });
  } else {
    for (const a of accessSet(origin, 14))
      originStates.push({ key: a.key, t: startMin + a.walkMin, g: cost(a.walkMin, false),
        ctx: 'w:null', prev: null,
        step: { mode:'walk', meters: a.meters, min: a.walkMin, toSt: a.st, toT: a.t,
          fromPoint: true } });
  }
  if (dest.kind === 'node') {
    destSet.set(dest.nodeKey, { walkMin: 0, st: null, t: null });
  } else {
    for (const a of accessSet(dest, 12)) destSet.set(a.key, a);
  }

  /* ---- Dijkstra main ---- */
  const best = new Map();
  const pq = new Heap();
  let pops = 0, fin = null;
  for (const s of originStates) {
    const k = s.key + '|' + s.ctx;
    if (s.g < (best.get(k) ?? Infinity)) { best.set(k, s.g); PREV.set(k, s); pq.push(s.g, k); }
  }

  while (pq.size) {
    const [g, k] = pq.pop();
    if (g > (best.get(k) ?? Infinity)) continue;
    if (++pops > MAX_POPS) break;
    const st = PREV.get(k);
    const t = st.t, ctx = st.ctx, nodeKey = st.key;
    if (t - startMin > MAX_MIN) continue;

    const eg = destSet.get(nodeKey);
    if (eg) {
      const g2 = g + cost(eg.walkMin, false);
      if (!fin || g2 < fin.g)
        fin = { g: g2, stateKey: k, endMin: t + eg.walkMin,
          egress: eg.walkMin > 0.01 ? { min: eg.walkMin, st: eg.st, t: eg.t } : null };
    }
    if (fin && g >= fin.g) break;

    const veh = vehOf(ctx);

    /* ---------- bus node ---------- */
    if (nodeKey[0] === 'b') {
      const code = +nodeKey.slice(1);
      for (const e of B.edges.get(code) || []) {
        const nctx = 'b:' + e.routeIdx;
        const segMin = busSegMin(e, t, busKmh);
        let newT, depT = null, board = false;
        if (ctx === nctx) { newT = t + segMin; }
        else {
          const tt = (BTT.get(e.routeIdx) || {})[day] || BTT_DEFAULT;
          depT = busDep(tt, t);
          if (depT == null) continue;             // route done for the day
          const waitMin = depT - t;
          /* 45 min was a hard cut that killed real low-frequency routes
             (max real headway in the dataset is 55). Allow waiting up to
             1.5× the route's own headway — never less than 45, at most 75. */
          const waitCap = Math.max(45, Math.min(75, Math.round((tt.gap || 20) * 1.5)));
          if (waitMin > waitCap) continue;
          board = true;
          newT = depT + segMin;
          if (newT > tt.last + tt.gap) continue;  // arrival past service end
        }
        if (newT - startMin > MAX_MIN) continue;
        let g2 = g + cost(newT - t, true);
        /* penalty: street transfers pay the full penalty; a same-stop
           continuation onto another route (shared stop) costs much less —
           same rule the metro edges already apply. Without this the planner
           over-penalised legitimate bus-to-bus hops at a shared stop. */
        if (board && veh && veh !== nctx)
          g2 += (ctx.startsWith('b:') || ctx === 'start') ? Math.min(penalty, 3) : penalty;
        const nk = 'b' + e.to + '|' + nctx;
        if (g2 < (best.get(nk) ?? Infinity)) {
          best.set(nk, g2);
          PREV.set(nk, { key:'b'+e.to, t:newT, g:g2, ctx:nctx, prev:k,
            step: { mode:'bus', routeIdx:e.routeIdx, board, depT, min: newT - t,
              waitMin: board ? Math.max(0, Math.round(depT - t)) : 0,
              fromCode: code, toCode: e.to } });
          pq.push(g2, nk);
        }
      }
      /* walk out: to metro / nearby bus stops / nearby metro on OTHER line */
      const walkOut = [];
      for (const tr of TR.b2m.get(code) || [])
        walkOut.push({ key:'m'+tr.mid, meters: tr.meters, st: M.byId.get(tr.mid), t:'metro' });
      for (const nb of busNear(code))
        walkOut.push({ key:'b'+nb.s.code, meters: nb.d, st: nb.s, t:'bus' });
      for (const w of walkOut) {
        if (!w.st || w.key === nodeKey) continue;
        const wm = walkMinOf(w.meters);
        const nctx = 'w:' + (veh || 'null');
        const nk = w.key + '|' + nctx;
        const g2 = g + cost(wm, false);
        if (g2 < (best.get(nk) ?? Infinity)) {
          best.set(nk, g2);
          PREV.set(nk, { key:w.key, t: t + wm, g:g2, ctx:nctx, prev:k,
            step: { mode:'walk', meters: w.meters, min: wm, fromCode: code,
              toSt: w.st, toT: w.t } });
          pq.push(g2, nk);
        }
      }
    }

    /* ---------- metro node ---------- */
    else if (nodeKey[0] === 'm') {
      const id = +nodeKey.slice(1);
      for (const e of MADJ.get(id) || []) {
        const nctx = 'm:' + e.line;
        let newT, depT = t;
        const bound = e.dir && TT[day] && TT[day][e.dir.key];
        if (bound) {
          const nt = nextTrain(day, e.dir.key, e.dir.ia, t);
          if (!nt) continue;
          depT = nt[0];
          const arr = TT[day][e.dir.key].trains[nt[1]][e.dir.ib];
          if (arr == null) continue;
          newT = arr;
        } else {
          depT = t + metroWaitMin; newT = t + metroWaitMin + e.time;
        }
        if (newT - startMin > MAX_MIN || newT < t) continue;
        const board = ctx !== nctx;
        let g2 = g + cost(newT - t, false);
        /* same-station line switch: platform-to-platform, not a street
           transfer — apply a small fixed cost, not the full penalty */
        if (board && veh && veh !== nctx)
          g2 += (ctx.startsWith('m:') || ctx === 'start') ? Math.min(penalty, 3) : penalty;
        const nk = 'm' + e.to + '|' + nctx;
        if (g2 < (best.get(nk) ?? Infinity)) {
          best.set(nk, g2);
          PREV.set(nk, { key:'m'+e.to, t:newT, g:g2, ctx:nctx, prev:k,
            step: { mode:'metro', line: e.line, lineId: e.lineId, board,
              depT: board ? depT : null, min: newT - t,
              fromId: id, toId: e.to } });
          pq.push(g2, nk);
        }
      }
      /* walk out: to bus, and to nearby metro stations of OTHER lines */
      for (const tr of TR.m2b.get(id) || []) {
        const bs = B.byCode.get(tr.bcode);
        if (!bs) continue;
        const wm = walkMinOf(tr.meters);
        const nctx = 'w:' + (veh || 'null');
        const nk = 'b' + tr.bcode + '|' + nctx;
        const g2 = g + cost(wm, false);
        if (g2 < (best.get(nk) ?? Infinity)) {
          best.set(nk, g2);
          PREV.set(nk, { key:'b'+tr.bcode, t: t + wm, g:g2, ctx:nctx, prev:k,
            step: { mode:'walk', meters: tr.meters, min: wm, fromId: id,
              toSt: bs, toT:'bus' } });
          pq.push(g2, nk);
        }
      }
      for (const w of M2M_WALK.get(id) || []) {
        if (!m2mUseful(id, w.id)) continue;
        const wm = walkMinOf(w.meters);
        const nctx = 'w:' + (veh || 'null');
        const nk = 'm' + w.id + '|' + nctx;
        const g2 = g + cost(wm, false) + 2;   // walk + station re-entry buffer
        if (g2 < (best.get(nk) ?? Infinity)) {
          best.set(nk, g2);
          PREV.set(nk, { key:'m'+w.id, t: t + wm, g:g2, ctx:nctx, prev:k,
            step: { mode:'walk', meters: w.meters, min: wm, fromId: id,
              toSt: M.byId.get(w.id), toT:'metro' } });
          pq.push(g2, nk);
        }
      }
    }
  }

  if (!fin) return null;
  return buildRoute(fin, startMin, dest);
}

/* ---- reconstruct & merge legs ---- */
function buildRoute(fin, startMin, dest) {
  const steps = [];
  let k = fin.stateKey;
  while (k) { const st = PREV.get(k); if (!st) break; steps.push(st); k = st.prev; }
  steps.reverse();

  const legs = [];
  let cur = null;
  const sameLeg = (L, s) =>
    s.mode === 'bus' ? (L.type === 'bus' && L.routeIdx === s.routeIdx) :
    s.mode === 'metro' ? (L.type === 'metro' && L.line === s.line &&
      /* same line AND continuing in the same direction (from ≠ terminal) */
      (!L.ids.length || L.ids[L.ids.length-1] === s.fromId)) :
    false;

  for (const st of steps) {
    const s = st.step;
    if (!s || !s.mode) continue;

    if (s.mode === 'walk') {
      if (cur && cur.type === 'walk') {
        cur.min += s.min; cur.meters = (cur.meters || 0) + s.meters;
      } else {
        cur = { type:'walk', min: s.min, meters: s.meters, from: walkFrom(s), to: walkTo(s) };
        legs.push(cur);
      }
      cur.endMin = st.t;
      continue;
    }
    if (cur && sameLeg(cur, s)) {
      cur.min += s.min; cur.endMin = st.t;
      appendStop(cur, s);
    } else {
      cur = s.mode === 'bus'
        ? { type:'bus', routeIdx: s.routeIdx, min: s.min, depT: s.depT,
            stops: [], codes: [] }
        : { type:'metro', line: s.line, lineId: s.lineId, min: s.min, depT: s.depT,
            stops: [], ids: [] };
      appendStop(cur, s);
      cur.startMin = st.t - s.min + (s.board ? 0 : 0);
      cur.endMin = st.t;
      legs.push(cur);
    }
  }
  /* egress walk to destination point */
  if (fin.egress) {
    const e = fin.egress;
    if (cur && cur.type === 'walk') { cur.min += e.min; }
    else legs.push({ type:'walk', min: e.min, meters: e.min * SET.walkMps * 60,
      from: { name: e.st ? e.st.name : '' , kind: e.t }, to: { name: 'مقصد' } });
  }

  function appendStop(leg, s) {
    if (s.mode === 'bus') {
      const a = B.byCode.get(s.fromCode), b = B.byCode.get(s.toCode);
      if (a && !leg.codes.length) { leg.codes.push(a.code); leg.stops.push(a.name); }
      if (b) { leg.codes.push(b.code); leg.stops.push(b.name); }
    } else {
      const a = M.byId.get(s.fromId), b = M.byId.get(s.toId);
      if (a && !leg.ids.length) { leg.ids.push(a.id); leg.stops.push(a.name); }
      if (b) { leg.ids.push(b.id); leg.stops.push(b.name); }
    }
  }
  function walkFrom(s) {
    if (s.fromPoint) return { name: 'موقعیت شما', kind: 'point' };
    if (s.fromCode != null) { const b = B.byCode.get(s.fromCode); return b ? { name: b.name, kind: 'bus' } : null; }
    if (s.fromId != null) { const m = M.byId.get(s.fromId); return m ? { name: m.name, kind: 'metro' } : null; }
    return null;
  }
  function walkTo(s) {
    if (s.toSt) return { name: s.toSt.name, kind: s.toT };
    if (s.toCode != null) { const b = B.byCode.get(s.toCode); return b ? { name: b.name, kind: 'bus' } : null; }
    return null;
  }

  const endMin = fin.endMin;
  const totalMin = Math.round(endMin - startMin);
  let walkMeters = 0, walkMin = 0, vehicles = 0;
  for (const L of legs) {
    if (L.type === 'walk') { walkMeters += L.meters || 0; walkMin += L.min; }
    else vehicles++;
  }
  const segs = legs.map(L => ({ type: L.type, min: Math.max(2, Math.round(L.min)),
    color: L.type === 'metro' ? lineColor(L.line) : L.type === 'bus' ? '#f2b837' : '#6b7a9c' }));
  for (const L of legs) if (L.type === 'bus') {
    const r = DATA.bus.routes[L.routeIdx];
    if (r) { L.code = r[1]; L.dir = r[2]; L.orig = r[4]; L.dest = r[5]; }
  }
  for (const L of legs) if (L.type === 'metro') {
    L.color = lineColor(L.line);
    L.label = LINE_LABEL[L.line] || L.line;
    L.stations = (L.ids || []).map(id => M.byId.get(id)).filter(Boolean);
  }
  return { totalMin, endMin, startMin, legs, segs, walkMeters: Math.round(walkMeters),
    walkMin: Math.round(walkMin), transfers: Math.max(0, vehicles - 1) };
}

/* ---- multi-option planning ---- */
function planAll(origin, dest, opts) {
  const options = [];
  if (origin.kind === 'point' && dest.kind === 'point') {
    const d = hav(origin.lat, origin.lon, dest.lat, dest.lon);
    if (d <= 2600) {
      const wm = walkMinOf(d);
      options.push({ tag:'walk', label:'پیاده‌روی مستقیم', totalMin: Math.round(wm),
        endMin: opts.startMin + wm, transfers: 0, walkMeters: Math.round(d),
        walkMin: Math.round(wm), legs: [{ type:'walk', min: wm, meters: d,
          from: { name: 'موقعیت شما' }, to: { name: 'مقصد' } }],
        segs: [{ type:'walk', min: Math.round(wm), color:'#6b7a9c' }] });
    }
  }
  const modes = [
    { key:'fastest', label:'سریع‌ترین' },
    { key:'least_transfers', label:'کمترین تعویض' },
    { key:'metro_first', label:'مترومحور' },
    /* 4th pass with a big transfer penalty surfaces a low-walk /
     fewer-stops alternative that the fastest search never shows */
    { key:'alt', label:'مسیر جایگزین', penalty: 26 },
  ];
  const seen = new Set();
  let walkOnly = null; // pure-walk route between the two nodes (valid option!)
  for (const m of modes) {
    const o2 = Object.assign({}, opts, { mode: m.key });
    if (m.penalty != null) o2.transferPenalty = m.penalty;
    const r = planRoute(origin, dest, o2);
    if (!r) continue;
    const sig = r.legs.filter(l => l.type !== 'walk')
      .map(l => l.type + ':' + (l.type === 'bus' ? l.routeIdx : l.line)).join('>');
    if (!sig) {                     // no vehicle at all → genuine walk-only route
      if (!walkOnly) {
        walkOnly = r;
        walkOnly.tag = 'walk'; walkOnly.label = 'پیاده‌روی مستقیم';
        options.push(walkOnly);
      }
      continue;
    }
    if (seen.has(sig)) continue;
    seen.add(sig);
    r.tag = m.key; r.label = m.label;
    options.push(r);
  }
  options.sort((a, b) => a.totalMin - b.totalMin);
  return options.slice(0, 5);
}

window.__TY.planRoute = planRoute;
window.__TY.planAll = planAll;
