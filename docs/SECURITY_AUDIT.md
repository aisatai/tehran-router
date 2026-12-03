# SECURITY_AUDIT — امنیت تهران‌یاب

۱۴۰۵/آذر. دامنه: اندروید WebView، Electron، ذخیره‌سازی محلی، XSS، داده خارجی.

## اندروید (`android/.../MainActivity.java`) — بازنویسی‌شده در این فاز
| مورد | قبل | بعد |
|---|---|---|
| مبدا محتوا | `file:///android_asset/` | `https://appassets.androidplatform.net` از طریق **androidx.webkit WebViewAssetLoader** |
| `setAllowFileAccess` | true | **false** |
| `setAllowFileAccessFromFileURLs` | true | **false** |
| `setAllowUniversalAccessFromFileURLs` | true (توضیح: برای fetch ETA لازم بود) | **false** — نیاز نیست چون مبدا https است و CORS طبیعی اعمال می‌شود |
| ناوبری | فقط http→مرورگر | allowlist: مبدا asset داخل WebView؛ http(s)→مرورگر؛ بقیه (file:, intent:, javascript:) **هیچ‌وقت load نمی‌شود** |
| GPS deny | callback هرگز invoke نمی‌شد (Promise JS همیشه pending) | callback در `onRequestPermissionsResult` فوراً با grant/denial پاسخ داده می‌شود |
| وابستگی | — | `androidx.webkit:webkit:1.11.0` (minSdk 23 ✓) |

کامپایل: CI گریدل `assembleRelease` (workflow build-android) هر پوش تأیید می‌کند.

## Electron (`windows/main.js`) — بازبینی، بدون تغییر
- `contextIsolation: true`، `nodeIntegration: false` ✓ (حالت امن پیش‌فرض)
- `setWindowOpenHandler`: فقط `http(s)` → `shell.openExternal`؛ بقیه deny ✓
- `will-navigate`: هرچه غیر `file:` → prevent + مرورگر خارجی ✓
- preload وجود ندارد (نیاز نبوده)؛ Node APIs در صفحه expose نمی‌شوند.

## XSS / داده خارجی
منابع بیرونی که به DOM می‌روند: API زنده irantracking (`RouteCode`, `DestinationName`, `ETA`/متن ETA) و متن‌های دیتاست.
- `DestinationName` و متن ETA: از قبل `escapeHtml` ✓
- `RouteCode`: **اصلاح شد** — ۲ نقطه innerHTML حالا `escapeHtml(faDigits(...))` دارند.
- بقیه رشته‌ها یا از دیتاست خودمان‌اند (trusted، بدون escape لازم ولی محتویات کنترل‌شده) یا بعد از escape.
- سنجه: جست‌وجوی innerHTML + فیلتر escapeHtml در نقطه‌های داده خارجی (تست feat/crit رگرسیون می‌شوند).

## ذخیره‌سازی محلی (localStorage)
- کلیدها: `ty_settings`, `ty_favs`, `ty_saved`, `ty_ride_tokens` — همه read با try/catch و fallback امن (verify: مقدار null/غیرآرایه کرش نمی‌دهد؛ کامیت پیشین + تست).
- توکن اسنپ/تپسی فقط روی دستگاه (localStorage) — هرگز در git/شبکه ذخیره نمی‌شود؛ در fare.js بدون credentials ارسال می‌شود تا wildcard-CORS تپسی نشکند.
- هیچ داده حساس دیگری وجود ندارد (بدون حساب/پرداخت/شناسه کاربر).

## CI/امضای انتشار
- APK با keystore تولیدی CI (دالبیلد) یا env `KEYSTORE_PATH` اگر موجود باشد — کلید هرگز وارد git نمی‌شود.
- محدودیت شناخته‌شده: کلید CI هر بار جدید = نیاز به حذف نصب قبلی (KNOWN_LIMITATIONS).

## باقی‌مانده‌ها / پیشنهادهای بعدی
- محدودسازی fetch به دامنه‌های مجاز در سطح WebView (interceptor) — فعلاً کانال ETA تنها مصرف‌کننده شبکه است و escape شده؛ ریسک پایین.
- CSP متا-تگ داخل HTML تک‌فایل — به‌خاطر ساختار inline-script درست اجرا نمی‌شود؛ جای بررسی در نسخه چند-فایلی.
