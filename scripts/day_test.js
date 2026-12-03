/* ===== Test: dayTypeOf / calendar correctness (audit fix battery) =====
   Covers: all 7 weekdays, Jalali holiday matching, midnight boundary.
   The old bug: Thursday never returned 'thu' (177/275 bus routes were
   misplanned on Thursdays). */
(function(){
  var fails = [];
  function eq(name, got, want) {
    if (got !== want) fails.push(name + ': got ' + got + ' want ' + want);
  }
  var H = DATA.metro.holidays || [];

  /* ۱-۷: هفت روز هفته — 2026-12-03 (پنجشنبه!), 12-04 جمعه, 11-28 شنبه ... */
  // known dates: 2026-12-03 is Thursday; 2026-12-04 Friday; 2026-11-28 Saturday
  function d(y, m, day) { return new Date(y, m - 1, day, 12, 0, 0); }
  eq('thursday', dayTypeOf(d(2026, 12, 3), H), 'thu');       // 1405 آذر ۱۲
  eq('friday',   dayTypeOf(d(2026, 12, 4), H), 'fri');
  eq('saturday', dayTypeOf(d(2026, 11, 28), H), 'sat_wed');
  eq('sunday',   dayTypeOf(d(2026, 11, 29), H), 'sat_wed');
  eq('monday',   dayTypeOf(d(2026, 11, 30), H), 'sat_wed');
  eq('tuesday',  dayTypeOf(d(2026, 12, 1),  H), 'sat_wed');
  eq('wednesday',dayTypeOf(d(2026, 12, 2),  H), 'sat_wed');
  eq('next-thursday', dayTypeOf(d(2026, 12, 10), H), 'thu');

  /* ۸: تعطیل رسمی شمسی — از دیتاست (مثلاً 1405/3/6 قربان = 2026-05-27؟ به key خام چک) */
  // find one real holiday from the dataset and map its Jalali key to a Date:
  var h0 = H[0]; // {date:'1405/3/6'}
  // 1405/3/6 ≈ 2026-05-27 (Wed) — test via constructing that date:
  var holidayDate = new Date(2026, 4, 27, 12, 0, 0); // 27 May 2026
  // its Jalali key must match h0.date for the test to be meaningful:
  var key = (function(dt){ var r = toJalali(dt); return r[0] + '/' + r[1] + '/' + r[2]; })(holidayDate);
  if (key === h0.date) {
    eq('holiday->fri', dayTypeOf(holidayDate, H), 'fri');
  } else {
    // pick the date whose toJalali matches each holiday until one hits:
    var hit = false;
    for (var i = 0; i < 60 && !hit; i++) {
      var t = new Date(2026, 2, 20 + i, 12, 0, 0);
      var k = (function(dt){ var r = toJalali(dt); return r[0] + '/' + r[1] + '/' + r[2]; })(t);
      if (H.some(function(h){ return h.date === k; })) {
        eq('holiday->fri(any)', dayTypeOf(t, H), 'fri'); hit = true;
      }
    }
    if (!hit) fails.push('no holiday matched any probed date (dataset range?)');
  }

  /* ۹: مرز نیمه‌شب — 23:59 پنجشنبه هنوز thu; 00:00 جمعه fri: */
  var late = new Date(2026, 11, 3, 23, 59, 0);
  var early = new Date(2026, 11, 4, 0, 1, 0);
  eq('thu-23:59', dayTypeOf(late, H), 'thu');
  eq('fri-00:01', dayTypeOf(early, H), 'fri');

  /* ۱۰: تعطیل رسمی روی شنبه — 1405/12/29 (روز ملی نفت) = 2027-03-20 → fri: */
  eq('holiday-on-saturday', dayTypeOf(new Date(2027, 2, 20, 12, 0, 0), H), 'fri');

  /* ۱۱: بدون holidays (undefined) نباید کرش کند: */
  eq('no-holiday-table', dayTypeOf(d(2026, 12, 3), undefined), 'thu');

  return fails.length ? 'FAIL: ' + fails.join(' | ') : 'ALL 12 PASS';
})()
