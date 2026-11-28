"""Look up each sample course once with Nominatim (<=1 req/s, cached). OSM data, ODbL."""
import json, os, time, urllib.parse, urllib.request
UA = "PinGolfResearch/0.1 (one-off feasibility study; josdreamr@gmail.com)"
HERE = os.path.dirname(__file__)
CACHE = os.path.expanduser("~/v3work/nominatim-cache.json")
cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
for c in json.load(open(os.path.join(HERE, "courses.json"))):
    q = c.get("q")
    if q in cache:
        continue
    url = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode(
        {"q": q, "format": "jsonv2", "limit": 5, "countrycodes": c["cc"].lower()})
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    cache[q] = json.load(urllib.request.urlopen(req, timeout=60))
    json.dump(cache, open(CACHE, "w"), ensure_ascii=False, indent=1)
    time.sleep(1.5)
for c in json.load(open(os.path.join(HERE, "courses.json"))):
    hits = cache.get(c["q"], [])
    golf = [h for h in hits if h.get("type") == "golf_course"]
    h = (golf or hits or [None])[0]
    print(c["id"], "|", h and (h["osm_type"], h["osm_id"], h.get("type"), h["display_name"][:70]))
