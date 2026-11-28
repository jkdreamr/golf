"""One keyless GolfCore search per sample course (pre-2026-12-04 keyless window, <=10/min).
Only coverage flags are kept; raw responses stay outside the repo (GolfCore terms forbid redistribution)."""
import json, os, time, urllib.parse, urllib.request
UA = "PinGolfResearch/0.1 (one-off feasibility study; josdreamr@gmail.com)"
W = os.path.expanduser("~/v3work"); OUT = os.path.join(W, "golfcore-probe.json")
cands = json.load(open(os.path.join(W, "osm-candidates.json")))
out = json.load(open(OUT)) if os.path.exists(OUT) else {}
for c in json.load(open(os.path.join(os.path.dirname(__file__), "courses.json"))):
    if c["id"] in out: continue
    lat, lon = cands[c["id"]]["point"]
    url = "https://api.golfcore.org/v1/courses?" + urllib.parse.urlencode({"near": f"{lat},{lon}", "radius": 5})
    try: out[c["id"]] = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=60))
    except Exception as e: print(c["id"], "ERR", e)
    json.dump(out, open(OUT, "w"), ensure_ascii=False)
    time.sleep(7)
print(len(out))
