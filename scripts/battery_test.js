/* ===== Battery: 16 canonical routes, all day types + service hours ===== */
(function(){
  var P = { tajrish:{lat:35.8007,lon:51.4295}, bazar:{lat:35.6712,lon:51.4137},
    vanak:{lat:35.7575,lon:51.4103}, azadi:{lat:35.6999,lon:51.4015},
    tpars:{lat:35.7360,lon:51.5290}, agh:{lat:35.7720,lon:51.4760},
    sadegh:{lat:35.7000,lon:51.3390}, narmak:{lat:35.7280,lon:51.5100},
    qaim:{lat:35.7330,lon:51.5860} };
  function pt(p){ return {kind:'point',lat:p.lat,lon:p.lon}; }
  function plan(o,d,st,day){
    var r = planAll(pt(o),pt(d),{startMin:st,day:day,tempo:'balanced',transferPenalty:SET.transferPenalty,busKmh:SET.busKmh});
    return r;
  }
  var rows = [], bad = [];
  function t(name,o,d,st,day,mustFind){
    var r; var ms = Date.now();
    try { r = plan(o,d,st,day); } catch(e){ bad.push(name+':crash'); return; }
    ms = Date.now()-ms;
    if (!r.length) { if (mustFind !== false) bad.push(name+':0-options'); rows.push({od:name,time:'',opts:0,ms:ms}); return; }
    var s = r[0];
    rows.push({ od:name, time:Math.round(s.totalMin), opts:r.length, ms:ms });
    if (s.totalMin <= 0 || s.endMin < st) bad.push(name+':bad-times');
    if (s.legs.length < 1) bad.push(name+':no-legs');
  }
  /* عادی شنبه-چهارشنبه */
  t('taj→baz 08:00', P.tajrish,P.bazar,480,'sat_wed');
  t('taj→baz 12:00', P.tajrish,P.bazar,720,'sat_wed');
  t('taj→baz 22:00', P.tajrish,P.bazar,1320,'sat_wed');
  t('van→tpr 08:00', P.vanak,P.tpars,480,'sat_wed');
  t('agh→sdg 08:00', P.agh,P.sadegh,480,'sat_wed');
  t('nmk→baz 09:00', P.narmak,P.bazar,540,'sat_wed');
  t('qim→baz 09:00', P.qaim,P.bazar,540,'sat_wed');
  t('tpr→azd 10:00', P.tpars,P.azadi,600,'sat_wed');
  /* پنجشنبه (فیکس جدید) */
  t('taj→baz thu', P.tajrish,P.bazar,480,'thu');
  t('van→tpr thu', P.vanak,P.tpars,480,'thu');
  t('agh→sdg thu', P.agh,P.sadegh,480,'thu');
  /* جمعه */
  t('taj→baz fri', P.tajrish,P.bazar,480,'fri');
  t('van→tpr fri', P.vanak,P.tpars,480,'fri');
  /* بامداد/شب */
  t('baz→van 03:00', P.bazar,P.vanak,180,'sat_wed');
  t('taj→baz 23:30', P.tajrish,P.bazar,1410,'sat_wed', false); /* last metro gone; BRT arrival > service end — no-route is correct */
  /* بی‌جواب مجاز: qaim→far at 01:00 */
  t('qim→taj 01:00', P.qaim,P.tajrish,60,'sat_wed', false);
  return JSON.stringify({ rows: rows, bad: bad, verdict: bad.length ? 'FAIL '+bad.join(',') : 'ALL '+rows.length+' PASS' });
})()
