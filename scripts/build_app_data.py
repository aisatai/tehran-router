#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build the compact app-data bundle for the single-file Tehran router.

Output: /tmp/app_data.json — everything embedded into the HTML later.
  metro: stations (compact arrays), connections, lines, timetable (times as
         minutes-since-midnight ints, stations as ids), holidays, colors,
         working hours summary
  bus:   stations [code,name,lat,lon], routes [rid,code,dir,type,orig,dest],
         seq [[rid,[codes...]]], tt {rid: {normal:[first,last,gap],...}}
  transfers: [[busCode, metroId, meters], ...]  (walk edges bus<->metro)
  poi:   [[name,cat,lat,lon], ...]
"""
import json
from pathlib import Path
ROOT = Path(__file__).resolve().parent.parent
import math
import sqlite3
from datetime import datetime

METRO = str(ROOT / "data" / "metro_consolidated.json")
BUS = str(ROOT / "data" / "bus_routes_stations_600d_2026-11-21.json")
BUS_TT = str(ROOT / "data" / "bus_timetables.json")
POI_DB = str(ROOT / "data" / "poi_data.sqlite")
OUT = str(ROOT / "data" / "app_data.json")

BUS_KMH = 22.0          # default calibrated bus speed
WALK_MPS = 1.2


def hm2min(t):
    try:
        h, m = t.split(":")
        return int(h) * 60 + int(m)
    except (ValueError, AttributeError):
        return None


def main():
    metro = json.load(open(METRO, encoding="utf-8"))
    bus = json.load(open(BUS, encoding="utf-8"))
    bus_tt = json.load(open(BUS_TT, encoding="utf-8"))

    # ---------------- metro compact ----------------
    st_by_name = {}
    for s in metro["stations"]:
        st_by_name[s["name"]] = s["id"]
        st_by_name[s["name_en"]] = s["id"]

    def name2id(nm):
        nm = nm.strip()
        if nm in st_by_name:
            return st_by_name[nm]
        # fuzzy: drop spaces/ZWNJ and (...)
        key = nm.replace(" ", "").replace("\u200c", "").replace("(", "").replace(")", "")
        for n, i in st_by_name.items():
            if n.replace(" ", "").replace("\u200c", "").replace("(", "").replace(")", "") == key:
                return i
        return None

    # timetable: map station names -> ids, times -> minutes
    tt_out = {}
    unmapped = 0
    dropped = []
    for day, dirs in metro["timetables"].items():
        tt_out[day] = {}
        for key, d in dirs.items():
            ids = [name2id(x) for x in d["stations"]]
            if any(i is None for i in ids):
                unmapped += 1
                # keep only if most mapped; else skip direction
                if sum(i is None for i in ids) > 2:
                    dropped.append(f"{day}/{key}")
                    continue
                # partial match (<=2 unmapped): keep but log loudly —
                # a None id inside a timetable silently breaks arrival math
                for i, v in enumerate(ids):
                    if v is None:
                        print(f"WARN metro timetable {day}/{key}: unmapped station #{i} ('{d['stations'][i]}') — kept with null id")
            trains = []
            for row in d["trains"]:
                t = [hm2min(c) if c.strip() else None for c in row]
                trains.append(t)
            tt_out[day][key] = {"ids": ids, "trains": trains}
    # working hours compact (minutes)
    wh_out = {}
    for day, lines in metro["working_hours"].items():
        wh_out[day] = {}
        for ln, dirs in lines.items():
            wh_out[day][ln] = {dest: {"first": hm2min(v["first"]), "last": hm2min(v["last"]),
                                       "trains": v["trains"]}
                               for dest, v in dirs.items()}

    # live-ETA id map: MetroYab station -> BusETA SubwayStationETA StationID (by name)
    import re as _re
    eta_src = json.load(open(ROOT / "data" / "metro_stations_88.json"))
    def _norm(s):
        s = (s.replace("ي", "ی").replace("ك", "ک").replace("\u200c", " ")
             .replace("(", " ").replace(")", " ").strip().lower())
        return _re.sub(r"\s+", " ", s)
    def _strip(s):
        for tok in ["ع", "ره", "تهران", "مطهر", "سعید"]:
            s = s.replace(" " + tok, "")
        return _re.sub(r"\s+", " ", s).strip()
    eta_names = {_norm(st["stationName"]): st["stationID"] for st in eta_src.values()}
    eta_stripped = {_strip(k): v for k, v in eta_names.items()}
    eta_map = {}
    for s in metro["stations"]:
        n = _norm(s["name"])
        if n in eta_names:
            eta_map[s["id"]] = eta_names[n]
            continue
        n2 = _strip(n)
        if n2 in eta_stripped:
            eta_map[s["id"]] = eta_stripped[n2]
            continue
        for k, v in eta_stripped.items():
            if len(n2) >= 4 and (n2 in k or k in n2):
                eta_map[s["id"]] = v
                break
    print("metro live-eta mapped:", len(eta_map), "/", len(metro["stations"]))

    metro_c = {
        "stations": [[s["id"], s["name"], s["lat"], s["lon"], int(s["is_transfer"]),
                      s["lines"], s["facilities"], s["name_en"], s["address"]]
                     for s in metro["stations"]],
        "connections": [[c["line"], c["st1"], c["st2"], c["time"]] for c in metro["connections"]],
        "lines": metro["lines"],
        "timetables": tt_out,
        "working_hours": wh_out,
        "holidays": metro["holidays"],
        "colors": metro["line_colors"],
        "eta": eta_map,
    }

    # ---------------- bus compact ----------------
    stations = [[s["StationCode"], s["StationName"], s["Latitude"], s["Longitude"]]
                for s in bus["Stations"]]
    routes = [[r["RouteID"], r["RouteCode"], str(r["Direction"]), r["RouteType"],
               r["OriginationName"], r["DestinationName"]] for r in bus["Routes"]]
    seq = {}
    for r in bus["RouteStations"]:
        seq.setdefault(r["RouteID"], []).append((r["StationOrder"], r["StationCode"]))
    seq_c = [[rid, [c for _, c in sorted(v)]] for rid, v in seq.items()]

    tt_c = {}
    for rid, v in bus_tt.items():
        tt_c[rid] = {day: [hm2min(x["first"]), hm2min(x["last"]), x["median_gap_min"]]
                     for day, x in v.items()
                     if x.get("first") and hm2min(x.get("first")) is not None}

    bus_c = {"stations": stations, "routes": routes, "seq": seq_c, "tt": tt_c,
             "default_kmh": BUS_KMH}

    # ---------------- transfers (spatial grid) ----------------
    def grid_key(lat, lon, cell=0.006):
        return (round(lat / cell), round(lon / cell))

    m_grid = {}
    for s in metro["stations"]:
        m_grid.setdefault(grid_key(s["lat"], s["lon"]), []).append(s)

    def hav(a_lat, a_lon, b_lat, b_lon):
        r = 6371000
        p1, p2 = math.radians(a_lat), math.radians(b_lat)
        dp = p2 - p1
        dl = math.radians(b_lon - a_lon)
        return 2 * r * math.asin(math.sqrt(
            math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2))

    transfers = []
    MAXD = 550.0
    for code, name, lat, lon in bus_c["stations"]:
        k = grid_key(lat, lon)
        for dk_lat in (-1, 0, 1):
            for dk_lon in (-1, 0, 1):
                for ms in m_grid.get((k[0] + dk_lat, k[1] + dk_lon), []):
                    d = hav(lat, lon, ms["lat"], ms["lon"])
                    if d <= MAXD:
                        transfers.append([code, ms["id"], round(d)])
    print("bus<->metro transfers:", len(transfers))

    # ---------------- POI ----------------
    con = sqlite3.connect(POI_DB)
    cur = con.cursor()
    poi = [[r[0], r[1], r[3], r[2]] for r in cur.execute(
        "SELECT name, category, longitude, latitude FROM poi")]
    print("poi:", len(poi))

    # Manifest: dataset version/counts/validation baked in so the app and CI
    # can prove which dataset they run on, and fail loudly on silent drift.
    manifest = {
        "schema_version": 1,
        "dataset_version": datetime.now().strftime("%Y.%m.%d"),
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "record_counts": {
            "metro_stations": len(metro_c["stations"]),
            "metro_directions": sum(len(v) for v in tt_out.values()),
            "bus_stations": len(bus_c["stations"]),
            "bus_routes": len(bus_c["routes"]),
        },
        "validation_status": "ok" if unmapped == 0 and not dropped else "warn",
    }
    data = {"meta": {"bus_kmh": BUS_KMH, "walk_mps": WALK_MPS, "generated": "2026-11-22",
                     "sources": ["metro-yab.ir (1405)", "BusETA API (2026-11-21)",
                                 "Metrino station dataset"]},
            "manifest": manifest,
            "metro": metro_c, "bus": bus_c, "transfers": transfers, "poi": poi}
    json.dump(data, open(OUT, "w", encoding="utf-8"), ensure_ascii=False,
              separators=(",", ":"))
    import hashlib
    digest = hashlib.sha256(open(OUT, "rb").read()).hexdigest()[:16]
    manifest["checksum_sha256_16"] = digest
    json.dump(data, open(OUT, "w", encoding="utf-8"), ensure_ascii=False,
              separators=(",", ":"))
    if dropped:
        print("DROPPED timetable directions (unmapped stations):", dropped)
    print("MANIFEST:", json.dumps(manifest, ensure_ascii=False))
    print("saved ->", OUT)
    print("metro stations:", len(metro_c["stations"]), "| directions:", sum(len(v) for v in tt_out.values()),
          "| unmapped dirs skipped:", unmapped)
    print("bus stations:", len(stations), "| routes:", len(routes), "| with tt:", len(tt_c))


if __name__ == "__main__":
    main()
