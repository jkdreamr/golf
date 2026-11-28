"""Stage 2: fetch each matched course outline plus every golf=* feature inside it. OSM data (c) OpenStreetMap contributors, ODbL."""
import json, os, time, urllib.parse, urllib.request
UA = "PinGolfResearch/0.1 (one-off feasibility study; josdreamr@gmail.com)"
EP = os.environ.get("OVERPASS", "https://maps.mail.ru/osm/tools/overpass/api/interpreter")
HERE = os.path.dirname(__file__)
OUT = os.path.join(HERE, "..", "data", "osm")
def run(q):
    req = urllib.request.Request(EP, data=urllib.parse.urlencode({"data": q}).encode(), headers={"User-Agent": UA})
    return json.load(urllib.request.urlopen(req, timeout=200))
items = list(json.load(open(os.path.join(HERE, "osm_match.json"))).items())
if os.environ.get("REVERSE"): items.reverse()
for cid, ref in items:
    path = os.path.join(OUT, cid + ".json")
    if os.path.exists(path):
        continue
    t, i = ref.split("/")
    q = f'[out:json][timeout:180];{t}({i})->.c;.c out geom;.c map_to_area->.a;nwr[golf](area.a);out geom;'
    try:
        d = run(q)
        n = len(d["elements"]) - 1
        if n <= 0:  # area not indexed: fall back to features within 30 m of the outline
            q = f'[out:json][timeout:180];{t}({i})->.c;.c out geom;nwr[golf](around.c:30);out geom;'
            d = run(q); d["pin_note"] = "fallback around:30"
    except Exception as e:
        print(cid, "ERR", e); time.sleep(10); continue
    d["pin_query"] = q
    d["pin_licence"] = "Contains OpenStreetMap data (c) OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright"
    json.dump(d, open(path, "w"), ensure_ascii=False, separators=(",", ":"))
    print(cid, len(d["elements"]), d.get("pin_note", ""), flush=True)
    time.sleep(3)
