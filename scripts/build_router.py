#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Assemble the single-file TehranYab / MetroBase app (تهران‌یاب).

Layout of this repository:
    src/shell.html     app template with {{FONTS}} {{CSS}} {{DATA}} {{APPJS}}
    src/app.css        styles
    src/core.js, src/router.js, src/main.js   app code (concatenated in order)
    assets/fonts/      Vazirmatn Regular/Bold (woff2, embedded as base64)
    data/app_data.json consolidated transit dataset (stations, lines, timetables)

Output: app/tehran-router.html — one self-contained offline HTML file.
Method: str.replace only (no regex), "</" escaped inside the payload so a
literal </script can never appear, then a leftover-placeholder sanity check.
"""
import base64
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP = ROOT / "src"
FONTS = ROOT / "assets/fonts"
DATA = ROOT / "data/app_data.json"
OUT = ROOT / "app/tehran-router.html"


def b64(p):
    return base64.b64encode(Path(p).read_bytes()).decode()


def main():
    shell = (APP / "shell.html").read_text(encoding="utf-8")
    css = (APP / "app.css").read_text(encoding="utf-8")
    core = (APP / "core.js").read_text(encoding="utf-8")
    router = (APP / "router.js").read_text(encoding="utf-8")
    mainjs = (APP / "main.js").read_text(encoding="utf-8")
    appjs = core + "\n" + router + "\n" + mainjs

    fonts = f"""<style>
@font-face {{font-family:Vazirmatn;font-weight:400;font-display:swap;
  src:url(data:font/woff2;base64,{b64(FONTS / 'Vazirmatn-Regular.woff2')}) format('woff2');}}
@font-face {{font-family:Vazirmatn;font-weight:700;font-display:swap;
  src:url(data:font/woff2;base64,{b64(FONTS / 'Vazirmatn-Bold.woff2')}) format('woff2');}}
@font-face {{font-family:Vazirmatn;font-weight:800;font-display:swap;
  src:url(data:font/woff2;base64,{b64(FONTS / 'Vazirmatn-Bold.woff2')}) format('woff2');}}
</style>"""

    # data payload: escape solidus in </ sequences so a literal </script can never appear
    data_txt = DATA.read_text(encoding="utf-8").replace("</", "<\\/")
    # app js: escape any </script occurrences (none expected, but mandated)
    appjs = appjs.replace("</script", "<\\/script")

    html = (shell
            .replace("{{FONTS}}", fonts)
            .replace("{{CSS}}", css)
            .replace("{{DATA}}", data_txt)
            .replace("{{APPJS}}", appjs))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(html, encoding="utf-8")
    print("written:", OUT, f"{OUT.stat().st_size/1024:.0f} KB")

    # sanity: no stray placeholders
    for ph in ("{{FONTS}}", "{{CSS}}", "{{DATA}}", "{{APPJS}}"):
        assert ph not in html, f"placeholder left: {ph}"
    print("placeholders OK")


if __name__ == "__main__":
    main()
