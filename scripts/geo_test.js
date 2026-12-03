/* ===== Geo battery: 18 scenarios from all corners + outside coverage ===== */
(function(){
  var P = { tajrish:{lat:35.8007,lon:51.4295}, vanak:{lat:35.7575,lon:51.4103},
    agh:{lat:35.7720,lon:51.4760}, tpars:{lat:35.7360,lon:51.5290},
    pir:{lat:35.7130,lon:51.4620}, azadi:{lat:35.6999,lon:51.4015},
    bazar:{lat:35.6712,lon:51.4137}, shahed:{lat:35.6450,lon:51.3900},
    sadegh:{lat:35.7000,lon:51.3390}, narmak:{lat:35.7280,lon:51.5100},
    qods:{lat:35.7950,lon:51.4180}, qaim:{lat:35.7330,lon:51.5860},
    varamin:{lat:35.6600,lon:51.6500}, garm:{lat:35.7400,lon:51.2300},
    haram:{lat:35.5900,lon:51.3900} };
  function pt(p){ return {kind:'point',lat:p.lat,lon:p.lon}; }
  function route(o,d,st,day){
    var r = planAll(pt(o),pt(d),{startMin:st||480,day:day||'sat_wed',tempo:'balanced',transferPenalty:SET.transferPenalty,busKmh:SET.busKmh});
    return r.length ? r[0] : null;
  }
  function summ(s){
    if (!s) return null;
    return { T: Math.round(s.totalMin), X: s.transfers,
      M: s.legs.map(function(l){
        if (l.type==='walk') return 'w'+Math.round(l.min);
        if (l.type==='bus') return 'B'+(DATA.bus.routes[l.routeIdx]||[1,0])[1];
        if (l.type==='metro') return 'M'+l.line;
        return '?';
      }).join('>') };
  }
  var out = {
    taj_baz: summ(route(P.tajrish,P.bazar)),
    taj_azadi: summ(route(P.tajrish,P.azadi)),
    van_tpars: summ(route(P.vanak,P.tpars)),
    agh_sadegh: summ(route(P.agh,P.sadegh)),
    nrmk_baz: summ(route(P.narmak,P.bazar)),
    pir_qods: summ(route(P.pir,P.qods)),
    baz_shahed: summ(route(P.bazar,P.shahed)),
    sadg_agh: summ(route(P.sadegh,P.agh)),
    tpar_azadi: summ(route(P.tpars,P.azadi)),
    qaim_baz: summ(route(P.qaim,P.bazar)),
    garm_taj: summ(route(P.garm,P.tajrish)),
    haram_taj: summ(route(P.haram,P.tajrish)),
    varamin_vanak: summ(route(P.varamin,P.vanak)),   /* خارج پوشش — انتظار: null */
    same_place: summ(route(P.tajrish,{lat:35.8010,lon:51.4300})),
    short_hop: summ(route({lat:35.7560,lon:51.4100},{lat:35.7540,lon:51.4120})),
    night_2300: summ(route(P.tajrish,P.bazar,1380)),  /* مترو بسته — انتظار: null */
    dawn_430: summ(route(P.bazar,P.vanak,270)),
    fri_morning: summ(route(P.tajrish,P.tpars,480,'fri')),
    thu_morning: summ(route(P.tajrish,P.tpars,480,'thu'))  /* جدید: پنجشنبه */
  };
  var nulls = Object.keys(out).filter(function(k){ return out[k] === null; });
  var expectedNulls = ['varamin_vanak','night_2300'];
  var unexpected = nulls.filter(function(k){ return expectedNulls.indexOf(k) < 0; });
  return JSON.stringify({ scenarios: 19, nulls: nulls,
    unexpectedNulls: unexpected,
    thu_vs_sat: (out.thu_morning && out.thu_morning.T) || null,
    fri_vs_sat: (out.fri_morning && out.fri_morning.T) || null,
    verdict: unexpected.length ? 'FAIL: unexpected nulls ' + unexpected.join(',') : 'PASS (' + (19 - nulls.length) + ' routed, nulls as expected)' });
})()
