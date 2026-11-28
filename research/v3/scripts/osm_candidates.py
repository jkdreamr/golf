"""Stage 1: list leisure=golf_course features near each sample course (one small Overpass query each)."""
import json, os, time, urllib.parse, urllib.request
UA = "PinGolfResearch/0.1 (one-off feasibility study; josdreamr@gmail.com)"
EP = os.environ.get("OVERPASS", "https://maps.mail.ru/osm/tools/overpass/api/interpreter")
HERE = os.path.dirname(__file__)
OUT = os.path.expanduser("~/v3work/osm-candidates.json")
FALLBACK = {  # approximate points (inferred) where Nominatim gave no golf_course hit
 "us-sawgrass": (30.1975, -81.3940), "us-bethpage-black": (40.7445, -73.4545),
 "gb-county-down": (54.2180, -5.8780), "fr-golf-national": (48.7540, 2.0750),
 "es-valderrama": (36.2860, -5.3220), "za-durban": (-29.8270, 31.0290),
 "za-fancourt": (-33.9560, 22.4130), "ar-jockey": (-34.4930, -58.5370),
 "ca-capilano": (49.3500, -123.1300), "ca-glen-abbey": (43.4430, -79.7280)}
nom = json.load(open(os.path.expanduser("~/v3work/nominatim-cache.json")))
out = json.load(open(OUT)) if os.path.exists(OUT) else {}
for c in json.load(open(os.path.join(HERE, "courses.json"))):
    if c["id"] in out:
        continue
    hits = nom.get(c["q"]) or []
    if c["id"] in FALLBACK or not hits:
        lat, lon = FALLBACK[c["id"]]
    else:
        g = [h for h in hits if h.get("type") == "golf_course"] or hits
        lat, lon = float(g[0]["lat"]), float(g[0]["lon"])
    q = f'[out:json][timeout:60];nwr[leisure=golf_course](around:3000,{lat},{lon});out tags center;'
    req = urllib.request.Request(EP, data=urllib.parse.urlencode({"data": q}).encode(), headers={"User-Agent": UA})
    try:
        els = json.load(urllib.request.urlopen(req, timeout=120))["elements"]
    except Exception as e:
        print(c["id"], "ERR", e); time.sleep(5); continue
    out[c["id"]] = {"point": [lat, lon], "candidates": [{"type": e["type"], "id": e["id"], "name": e.get("tags", {}).get("name"), "tags": e.get("tags", {})} for e in els]}
    json.dump(out, open(OUT, "w"), ensure_ascii=False, indent=1)
    time.sleep(2)
for k, v in out.items():
    print(k, "|", "; ".join(f'{x["type"][0]}{x["id"]}:{x["name"]}' for x in v["candidates"])[:300])
