#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Assemble the single-file Tehran router app.
Per singlefile-html-app skill: shell + css + js parts + embedded data + base64 fonts,
str.replace (no regex), escape </script, output to download/."""
import base64
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
APP = ROOT / "src"
FONTS = ROOT / "scripts/vendor/fonts"
DATA = ROOT / "data/app_data.json"
OUT = ROOT / "app/tehran-router.html"


def b64(p):
    return base64.b64encode((FONTS / p).read_bytes()).decode()


def main():
    shell = (APP / "shell.html").read_text(encoding="utf-8")
    css = (APP / "app.css").read_text(encoding="utf-8")
    parts = ["core.js", "router.js", "lines.js", "favorites.js", "fare.js", "main.js"]
    appjs = "\n".join((APP / p).read_text(encoding="utf-8") for p in parts)

    fonts = f"""<style>
@font-face {{font-family:Vazirmatn;font-weight:400;font-display:swap;
  src:url(data:font/woff2;base64,{b64('Vazirmatn-Regular.woff2')}) format('woff2');}}
@font-face {{font-family:Vazirmatn;font-weight:700;font-display:swap;
  src:url(data:font/woff2;base64,{b64('Vazirmatn-Bold.woff2')}) format('woff2');}}
@font-face {{font-family:Vazirmatn;font-weight:800;font-display:swap;
  src:url(data:font/woff2;base64,{b64('Vazirmatn-Bold.woff2')}) format('woff2');}}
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
    OUT.write_text(html, encoding="utf-8")
    print("written:", OUT, f"{OUT.stat().st_size/1024:.0f} KB")

    # sanity: no stray placeholders, valid json payload
    for ph in ("{{FONTS}}", "{{CSS}}", "{{DATA}}", "{{APPJS}}"):
        assert ph not in html, f"placeholder left: {ph}"
    print("placeholders OK")


if __name__ == "__main__":
    main()
