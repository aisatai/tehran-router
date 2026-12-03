# CHANGELOG — تهران‌یاب

## v1.5 (۱۴۰۵/آذر — بازمهندسی ممیزی‌محور)
**اصلاحات صحت (بحرانی)**
- **پنجشنبه‌ها دوباره مسیریابی می‌شوند**: `dayTypeOf` هیچ‌وقت `thu` برنمی‌گرداند (مقایسه با `wd===5` به‌جای `4`) → ۱۷۷/۲۷۵ خط با جدول واقعی پنجشنبه نادرست اجرا می‌شدند. تست: day 12/12 + prop (۲۱/۴۰ مسیر differ) + geo.
- مرز نیمه‌شب UTC: تاریخ پیش‌فرض از `toISOString()` (UTC) → تاریخ محلی؛ بعد از ۲۰:۳۰ تهران روز اشتباه نمی‌شود.
- جریمه تعویض اتوبوس هم‌ایستگاه: `Math.min(penalty,3)` مثل مترو (قبلاً کامل — توضیح کامنت/رفتار ناسازگار).
- سقف انتظار اتوبوس: کورکورانه ۴۵′ → `max(45, min(75, gap×1.5))` (گپ واقعی تا ۵۵).

**داده (فاز ۴)**
- خط لوله `build_app_data.py`: unmapped جزئی WARN چاپ می‌شود؛ direction dropped گزارش؛ **Manifest** (schema_version/dataset_version/generated_at/record_counts/validation_status/checksum) داخل app_data.json؛ rebuild انجام شد (status: ok).
- CI تست یکپارچگی manifest/شمارش‌ها/صفر null-id.

**امنیت (فاز ۵)**
- اندروید: WebViewAssetLoader (`https://appassets.androidplatform.net`)، `AllowFileAccess/FileFromFileURLs/UniversalFromFileURLs` همه **OFF**، allowlist ناوبری، GPS callback در deny دیگر pending نمی‌ماند (پاسخ فوری در `onRequestPermissionsResult`). وابستگی `androidx.webkit:1.11.0`.
- XSS: `RouteCode` در ۲ نقطه ETA innerHTML با `escapeHtml` (قبلاً بدون escape).
- Electron: بازرسی — از قبل امن (بدون تغییر).

**CI (فاز ۹)**
- workflow جدید `validate.yml`: syntax همه src/*.js → یکپارچگی دیتاست (manifest+counts+null-guard) → rebuild تک‌فایل → **شکست اگر app/tehran-router.html با src ناهمگام باشد** (reproducibility) → ۵ سوئیت لاجیک در Node (`scripts/ci_run_test.js`: runner بدون مرورگر) → مارکرهای کلیدی.
- TDZ: `window.__TY` بعد از تعریف FARES export می‌شود (قبلاً کرش پنهان در load).

**تست (فاز ۷)**
- جدید: `day_test.js` (۱۲)، `prop_test.js` (۴۰ جفت تصادفی + invariant + differential thu/sat_wed)، `battery_test.js` (۱۶)، `geo_test.js` بازسازی (۱۹).
- `ci_run_test.js`: اجرای سوئیت‌ها بدون مرورگر برای CI.

**مستندات (فاز ۱۲)**: `docs/AUDIT_BASELINE.md`، `SECURITY_AUDIT.md`، `TEST_REPORT.md`، `KNOWN_LIMITATIONS.md`؛ README هماهنگ شد.

## v1.4 — کارت جایگزین اسنپ/تپسی در «مسیر یافت نشد» + گرد کردن مختصات دیپ‌لینک‌ها + تست geo.
## v1.3 — ایستگاه‌های نزدیک من (GPS/نقشه + استعلام بدون اینترنت USSD/پیامک).
## v1.2 — کرایه آنلاین اسنپ/تپسی (ماژول fare.js) + کارت‌های کیلومتر اول/آخر.
## v1.0–۱.۱ — هسته: مسیریاب Dijkstra زمان‌محور + دیتای آفلاین + مترو/اتوبوس/BRT + ETA زنده/آفلاین/پیامکی + اندروید/ویندوز CI.
