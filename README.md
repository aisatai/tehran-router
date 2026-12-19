# TehranYab / MetroBase — تهران‌یاب

**Offline-first transit route planner for Tehran (Metro + Bus + BRT) — packed into a single self-contained HTML file.**

مسیریاب آفلاین حمل‌ونقل عمومی تهران (مترو، اتوبوس، تندرو) — همهٔ داده‌ها، فونت‌ها و منطق داخل یک فایل HTML.

## Live App | اجرای آنلاین

**https://aisatai.github.io/tehran-router/**

Or run fully offline: download [`app/tehran-router.html`](app/tehran-router.html) and open it in any browser — no internet needed. All data (145 metro stations, 624 bus route-directions with timetables, transfer connections, POIs, fonts, icons) is embedded in the file.

## What This Is

A complete route planner for Tehran's public transit network that works entirely offline. The entire network graph — metro lines 1–7 with real train timetables, bus and BRT routes with service schedules, transfer connections, points of interest — is embedded in a single HTML file. All routing computation runs on-device in the browser.

Key capabilities:

- **Time-dependent Dijkstra routing** across metro + bus + BRT with three strategies: fastest · fewest transfers · metro-first
- **Departure & arrival times** from real timetables (not just distance/speed estimates) with Persian-calendar Friday/holiday handling
- **"Arrive-by" search**: binary search on the time-dependent engine to find the latest departure that reaches a target by a chosen time
- **Live ETA tab** (optional, online): real-time bus/metro arrivals from the official BusETA service via irantracking
- **Three-channel bus arrival lookup**: online (live) · offline (embedded timetable) · SMS (USSD `*713*22#`)
- **Online bus data updates** via the official server's delta protocol (EditType 2/3)
- **Fare estimates**: metro (card/single), bus/BRT + Snapp/Tapsi ride-hail estimate to the first station with coordinate deep-links
- **Offline SVG network map** with pan/zoom, route overlay, origin/destination/query station selection, GPS origin
- **Saved routes** (localStorage), configurable settings (access radius, walking speed, transfer penalty, bus speed)
- **Peak-hour warnings** (7–9, 16–19), dark theme, RTL Persian UI, mobile-first

## Repository Structure

```
├── app/
│   └── tehran-router.html   # The built single-file app (generated — do not hand-edit)
├── src/
│   ├── shell.html           # HTML template with {{FONTS}}, {{CSS}}, {{DATA}}, {{APPJS}} placeholders
│   ├── app.css              # All styles
│   ├── core.js              # Data loading, indexing, utilities, fare calculation
│   ├── router.js            # Time-dependent Dijkstra engine
│   └── main.js              # UI logic: tabs, search, routing, map, live ETA, settings
├── data/
│   └── app_data.json        # Consolidated transit dataset (metro + bus + transfers + POI)
├── assets/
│   └── fonts/               # Vazirmatn font (OFL license), embedded as base64 at build time
├── scripts/
│   └── build_router.py      # Build script — assembles the single file from src/ + data/
├── docs/
│   ├── QA-v6-report-fa.md   # Final QA report (Persian)
│   └── live-test-friday-fa.md  # Friday live-test report (Persian)
├── index.html               # GitHub Pages entry (redirects to the app)
└── README.md
```

## Build

```bash
python3 scripts/build_router.py
```

Output: `app/tehran-router.html` — a single self-contained file with all data, fonts and code embedded. The build is **deterministic and verified**: the committed `app/tehran-router.html` is byte-identical to what `build_router.py` produces from the source files in this repository.

Build process:
1. Read `src/shell.html` template
2. Embed Vazirmatn fonts as base64 data URIs
3. Embed `src/app.css` 
4. Embed `data/app_data.json` (with `</` escaped to `<\/` so no literal `</script>` can appear)
5. Concatenate and embed `core.js` + `router.js` + `main.js`
6. Sanity checks: no leftover placeholders

## How Routing Works

The `router.js` module implements a **time-dependent Dijkstra** algorithm:

- Each transit edge has a departure time (from the real timetable, not a frequency model)
- The algorithm waits at a stop for the next departure on the desired line
- Transfer edges connect co-located stops (different lines, same physical station)
- Walking edges connect stops within the configured radius (default 800m)
- Three optimization strategies modify edge weights: fastest (time), fewest transfers (transfer penalty), metro-first (bus leg penalty)

The `main.js` module drives the UI: origin/destination selection (search, map click, GPS), results rendering with per-leg details (departure time, arrival time, service hours, fare, walking distance), and the "arrive-by" mode that binary-searches the engine.

## Data Sources

- **Metro timetables**: official schedules (1405 / 2026–27 update) via metro-yab.ir
- **Bus network & schedules**: official BusETA service (full DB dump 2024-05-14 + delta 2026-12-17, 624/687 route-directions with timetables)
- **Metro station dataset**: Metrino
- **POIs**: BusETA app offline database
- **Font**: Vazirmatn (rastikerdar/vazirmatn, OFL license)

## Known Limitations (for honest review)

1. **63 bus routes (9%)** lack official server timetables → fall back to a logical default (05:30–21:00, every 15 min)
2. **Night routes 9xx** that cross midnight are modeled conservatively as 00:00–23:50 (post-midnight rollover not modeled)
3. **Metro live-ETA** covers 85 of 145 stations (service limitation, not app limitation)
4. **Walking is straight-line** (no street network); speed and radius are user-configurable
5. **Online features** (live ETA, data updates) depend on third-party server CORS — currently working but not guaranteed
6. **Duplicate terminal-station names** in official data (e.g., "پایانه علم و صنعت" / "پایانه براری") can cause ambiguous search results; the app detects and reports "practically the same place"
7. No affiliation with Tehran Municipality; data compiled from public sources

## QA Reports

Two comprehensive QA reports (in Persian) are in the `docs/` directory:

- `QA-v6-report-fa.md` — final quality control: 27 routing scenarios (23 pass + 4 verified-correct behaviors), data integrity checks (0 dangling references, 0 invalid transfers), external validation against the official server's `DurationToNextBusStops` API, UI test with real browser clicks, performance (2s load, 0.4s per routing)
- `live-test-friday-fa.md` — Friday/holiday live test: real network calls on a holiday, real ETAs verified, two bugs found and fixed (terminal-station lookup panel, 13 routes missing Friday tables)

## License

- Code: MIT
- Font (Vazirmatn): OFL
- Data: compiled from public sources — no warranty of completeness or accuracy

---

## فارسی

تهران‌یاب مسیریاب کامل حمل‌ونقل عمومی تهران است که در یک فایل HTML کار می‌کند — بدون نیاز به اینترنت. کل شبکه (مترو با جدول زمان‌بندی رسمی، اتوبوس و تندرو با ۶۲۴ جدول مسیر، نقاط مهم شهری) داخل فایل تعبیه شده.

### اجرا
- **آنلاین**: https://aisatai.github.io/tehran-router/
- **آفلاین**: فایل `app/tehran-router.html` را دانلود و در مرورگر باز کنید

### ساخت از سورس
```bash
python3 scripts/build_router.py
```

### امکانات کلیدی
- مسیریابی زمان‌محور (Dijkstra وابسته به زمان) با سه استراتژی: سریع‌ترین، کمترین تعویض، مترومحور
- زمان‌بندی واقعی قطارها و اتوبوس‌ها + تشخیص جمعه/تعطیلات با تقویم شمسی
- تب «زنده» برای ETA لحظه‌ای (اختیاری، با اینترنت)
- استعلام سه‌حالته زمان رسیدن اتوبوس: آنلاین، آفلاین، پیامکی (*713*22#)
- بروزرسانی آنلاین دادهٔ اتوبوس با پروتکل دلتای سرور رسمی
- حالت «ساعت رسیدن»: آخرین زمان حرکت برای رسیدن در ساعت دلخواه
- کرایهٔ مترو و اتوبوس + برآورد اسنپ/تپسی
- نقشهٔ SVG آفلاین با pan/zoom و انتخاب از نقشه
