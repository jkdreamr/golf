"""Build coverage.csv and derived green front/centre/back from the sample.
Inputs: data/osm/*.json (Overpass, ODbL) + local snapshots in ~/v3work (OpenGC, yardage-hub, OpenGolfAPI, teetime, Wikidata)."""
import csv, glob, gzip, json, math, os, re, difflib, statistics as st
HERE = os.path.dirname(os.path.abspath(__file__)); V3 = os.path.dirname(HERE); W = os.path.expanduser("~/v3work")
courses = json.load(open(os.path.join(HERE, "courses.json")))
match = json.load(open(os.path.join(HERE, "osm_match.json")))
cands = json.load(open(os.path.join(W, "osm-candidates.json")))

def hav(a, b):
    r = 6371008.8; p1, p2 = math.radians(a[0]), math.radians(b[0]); dp = p2 - p1; dl = math.radians(b[1] - a[1])
    return 2 * r * math.asin(math.sqrt(math.sin(dp/2)**2 + math.cos(p1)*math.cos(p2)*math.sin(dl/2)**2))
def norm(s): return re.sub(r"[^a-z0-9぀-ヿ一-鿿가-힯 ]", " ", (s or "").lower()).replace("golf", " ").replace("club", " ").replace("course", " ").replace("country", " ")
def sim(a, b): return difflib.SequenceMatcher(None, " ".join(norm(a).split()), " ".join(norm(b).split())).ratio()

class Proj:  # local equirectangular metres, fine at green scale
    def __init__(s, lat0): s.k = math.cos(math.radians(lat0)); s.R = 6371008.8
    def f(s, p): return (math.radians(p[1]) * s.R * s.k, math.radians(p[0]) * s.R)
def centroid(poly):
    a = cx = cy = 0
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        c = x1*y2 - x2*y1; a += c; cx += (x1+x2)*c; cy += (y1+y2)*c
    if abs(a) < 1e-9: return (sum(p[0] for p in poly)/len(poly), sum(p[1] for p in poly)/len(poly))
    return (cx/(3*a), cy/(3*a))
def inside(pt, poly):
    x, y = pt; c = False
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        if (y1 > y) != (y2 > y) and x < (x2-x1)*(y-y1)/(y2-y1) + x1: c = not c
    return c
def seg_dist(p, a, b):
    ax, ay = a; bx, by = b; px, py = p; dx, dy = bx-ax, by-ay
    t = 0 if dx == dy == 0 else max(0, min(1, ((px-ax)*dx + (py-ay)*dy)/(dx*dx+dy*dy)))
    return math.hypot(px-ax-t*dx, py-ay-t*dy)
def poly_dist(p, poly): return 0 if inside(p, poly) else min(seg_dist(p, a, b) for a, b in zip(poly, poly[1:] + poly[:1]))
def line_hits(o, d, poly):  # params t along ray o + t*d crossing polygon edges
    ts = []
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        ex, ey = x2-x1, y2-y1; den = d[0]*ey - d[1]*ex
        if abs(den) < 1e-12: continue
        t = ((x1-o[0])*ey - (y1-o[1])*ex)/den; u = ((x1-o[0])*d[1] - (y1-o[1])*d[0])/den
        if 0 <= u <= 1: ts.append(t)
    return ts

def geom_polys(e):
    if e["type"] == "way" and "geometry" in e: return [[(g["lat"], g["lon"]) for g in e["geometry"]]]
    if e["type"] == "relation":
        return [[(g["lat"], g["lon"]) for g in m["geometry"]] for m in e.get("members", []) if m.get("role") == "outer" and m.get("geometry")]
    return []

def osm_eval(cid):
    p = os.path.join(V3, "data", "osm", cid + ".json")
    if not os.path.exists(p): return None, []
    els = json.load(open(p))["elements"]
    course = els[0]; feats = els[1:]
    by = {}
    for e in feats: by.setdefault(e.get("tags", {}).get("golf"), []).append(e)
    holes = [e for e in by.get("hole", []) if e["type"] == "way"]
    refs = [e["tags"].get("ref") for e in holes if e["tags"].get("ref")]
    pars = [e for e in holes if re.fullmatch(r"\d", e["tags"].get("par", ""))]
    dist = [e for e in holes if e["tags"].get("dist")]
    greens = [pl for e in by.get("green", []) for pl in geom_polys(e) if len(pl) > 3]
    allpts = [(g["lat"], g["lon"]) for e in holes for g in e.get("geometry", [])] or [p for pl in geom_polys(course) for p in pl] or [(0, 0)]
    lat0 = st.mean(p[0] for p in allpts); pr = Proj(lat0)
    gpolys = [[pr.f(q) for q in pl[:-1] if True] for pl in greens]
    fcb = []
    for h in holes:
        g = h.get("geometry") or []
        if len(g) < 2: continue
        pts = [pr.f((q["lat"], q["lon"])) for q in g]
        end, prev = pts[-1], pts[-2]
        best = min(((poly_dist(end, gp), i) for i, gp in enumerate(gpolys)), default=None)
        row = {"course": cid, "hole_osm_id": h["id"], "ref": h["tags"].get("ref", ""), "par": h["tags"].get("par", ""), "green_match_m": "", "front_m": "", "centre_m": "", "back_m": "", "depth_m": "", "centre_lat": "", "centre_lon": ""}
        if best and best[0] <= 15:
            gp = gpolys[best[1]]; c = centroid(gp)
            d = (end[0]-prev[0], end[1]-prev[1]); n = math.hypot(*d); d = (d[0]/n, d[1]/n)
            ts = [t for t in line_hits(prev, d, gp) if t > 0]
            lat = math.degrees(c[1]/pr.R); lon = math.degrees(c[0]/(pr.R*pr.k))
            row.update(green_match_m=round(best[0], 1), centre_m=round(math.hypot(c[0]-prev[0], c[1]-prev[1]), 1), centre_lat=round(lat, 7), centre_lon=round(lon, 7))
            if len(ts) >= 2:
                row.update(front_m=round(min(ts), 1), back_m=round(max(ts), 1), depth_m=round(max(ts)-min(ts), 1))
        fcb.append(row)
    tags = course.get("tags", {})
    hz = len(by.get("bunker", [])) + len(by.get("water_hazard", [])) + len(by.get("lateral_water_hazard", []))
    centre = st.mean(p[0] for p in allpts), st.mean(p[1] for p in allpts)
    dup = len(refs) - len(set(refs))
    m = {"name": bool(tags.get("name")), "location": True, "holes_n": len(set(refs)) or len(holes), "dup_refs": dup,
         "par_n": len(pars), "dist_n": len(dist), "tee_n": len(by.get("tee", [])), "green_n": len(greens),
         "fairway_n": len(by.get("fairway", [])), "hazard_n": hz, "pin_n": len(by.get("pin", [])),
         "gc_n": sum(1 for r in fcb if r["centre_m"] != ""), "fcb_n": sum(1 for r in fcb if r["depth_m"] != ""),
         "centre": centre, "osm_name": tags.get("name"), "course_tags": {k: v for k, v in tags.items() if k in ("par", "holes", "ref", "golf:course:name", "website")}}
    return m, fcb

# ---- other sources
ogc = json.load(gzip.open(os.path.join(W, "opengc-odbl.json.gz")))["data"]
yh = []
for f in glob.glob(os.path.join(W, "yh/yardage-hub-data/data/US/*/courses.csv")):
    yh += list(csv.DictReader(open(f)))
yh_holes, yh_tee = {}, {}
for f in glob.glob(os.path.join(W, "yh/yardage-hub-data/data/US/*/holes.csv")):
    for r in csv.DictReader(open(f)): yh_holes.setdefault(r["course_id"], []).append(r)
for f in glob.glob(os.path.join(W, "yh/yardage-hub-data/data/US/*/tee_holes.csv")):
    for r in csv.DictReader(open(f)): yh_tee.setdefault(r["course_id"], []).append(r)
oga = list(csv.DictReader(open(os.path.join(W, "opengolfapi-us.csv"))))
tt = list(csv.DictReader(l for l in open(os.path.join(W, "teetime.csv")) if not l.startswith("#") and l.strip()))
gcp = json.load(open(os.path.join(W, "golfcore-probe.json"))) if os.path.exists(os.path.join(W, "golfcore-probe.json")) else {}
wd = []
for b in json.load(open(os.path.join(W, "wikidata-golf.json")))["results"]["bindings"]:
    m = re.match(r"Point\(([-\d.]+) ([-\d.]+)\)", b["coord"]["value"])
    if m: wd.append({"id": b["i"]["value"].rsplit("/", 1)[1], "name": b.get("l", {}).get("value", ""), "lat": float(m[2]), "lon": float(m[1]), "par": b.get("par", {}).get("value", ""), "osm": b.get("osm", {}).get("value", ""), "holes": b.get("holes", {}).get("value", "")})

def best(rows, c, name, osm_ref, getll, getname, getosm=lambda r: "", radius=3000):
    hits = [r for r in rows if osm_ref and getosm(r) and getosm(r) == osm_ref]
    if hits: return hits[0], "osm-id"
    sc = []
    for r in rows:
        try: ll = getll(r)
        except (TypeError, ValueError): continue
        if ll[0] is None: continue
        d = hav(c, ll)
        if d <= radius:
            s = max(sim(name, getname(r)), sim(osm_name_g, getname(r)))
            sc.append((s - d/radius*0.2, s, r))
    sc.sort(key=lambda x: -x[0])
    return (sc[0][2], f"name~{sc[0][1]:.2f}") if sc and sc[0][1] >= 0.45 else (None, "")

# Manual review of automatic matches (2026-11-28): force the right course or reject a wrong one
FORCE = {("opengc", "us-bethpage-black"): "course-6afde368e250cb0d19f25b3b", ("opengc", "us-sawgrass"): "course-6afde116e250cb0d19f25245",
         ("opengc", "us-harding"): "course-6afde0d3e250cb0d19f22677", ("golfcore", "gb-old-course"): "St Andrews Links - Old Course"}
REJECT = {("golfcore", "us-whistling"), ("golfcore", "za-fancourt"), ("wikidata", "us-encanto")}
def pick(src, cid, rows_, keyf, *a, **k):
    if (src, cid) in REJECT: return None, ""
    if (src, cid) in FORCE: return next(x for x in rows_ if keyf(x) == FORCE[(src, cid)]), "manual"
    return best(*a, **k)
YN = lambda b: "Y" if b else "N"
rows, fcb_all = [], []
for c in courses:
    cid = c["id"]; ref = match.get(cid, "")
    m, fcb = osm_eval(cid); fcb_all += fcb
    centre = m["centre"] if m else tuple(cands[cid]["point"])
    osm_name_g = (m or {}).get("osm_name") or c["name"]
    base = {"course_id": cid, "course": c["name"], "region": c["region"], "country": c["cc"]}
    def add(src, matched, sref="", **kw):
        r = dict(base, source=src, matched=YN(matched), source_ref=sref)
        for k in ("name", "location", "holes", "pars", "tees_yardages", "hole_geometry", "tee_geometry", "green_geometry", "fairways", "hazards", "green_centre"): r[k] = kw.get(k, "N" if matched else "")
        r["notes"] = kw.get("notes", ""); rows.append(r)
    if m:
        exp = 18
        full = lambda n: "Y" if n >= exp else ("partial" if n else "N")
        add("openstreetmap", True, ref, name=YN(m["name"]), location="Y", holes=full(m["holes_n"]), pars=full(m["par_n"]),
            tees_yardages=full(m["dist_n"]), hole_geometry=full(m["holes_n"]), tee_geometry=full(m["tee_n"]), green_geometry=full(m["green_n"]),
            fairways=full(m["fairway_n"]), hazards="Y" if m["hazard_n"] else "N", green_centre=full(m["gc_n"]),
            notes=f'holes={m["holes_n"]} dup_refs={m["dup_refs"]} par={m["par_n"]} dist={m["dist_n"]} tees={m["tee_n"]} greens={m["green_n"]} fairways={m["fairway_n"]} hazards={m["hazard_n"]} pins={m["pin_n"]} derived_centres={m["gc_n"]} fcb={m["fcb_n"]} osm_name="{m["osm_name"]}"')
    else:
        add("openstreetmap", False, ref, notes="no Overpass extract")
    # OpenGC
    r, how = pick("opengc", cid, ogc, lambda x: x["id"], ogc, centre, c["name"], ref, lambda r: (r["latitude"], r["longitude"]), lambda r: f'{r.get("clubName","")} {r.get("name","")}',
                  lambda r: re.sub(r"^https://www.openstreetmap.org/", "", (r.get("attribution") or {}).get("sourceUrl") or ""))
    if r:
        tees = (r.get("scorecardCurrent") or {}).get("tees") or []
        hs = [h for t in tees for h in t.get("holes", [])]
        nh = len({h["number"] for h in hs})
        yd = any((h.get("yardage") or 0) > 0 for h in hs)
        co = [h for h in (tees[0]["holes"] if tees else []) if h.get("coordinates")]
        add("opengc", True, r["id"], name="Y", location="Y", holes="Y" if r.get("holes") else "N", pars="Y" if hs and all(h.get("par") for h in hs) else "N",
            tees_yardages="Y" if yd else "N", hole_geometry="Y" if r.get("holeLayouts") else "N", green_centre="N",
            notes=f'match={how} name="{r.get("clubName")} / {r.get("name")}" tees={len(tees)} holes_in_card={nh} hole_points={len(co)} (mid-hole points, not green centres) verification={r.get("verificationLevel")} provider={(r.get("attribution") or {}).get("provider")}')
    else: add("opengc", False)
    if c["cc"] == "US":
        osmnum = ref.split("/")[-1] if ref else ""
        r, how = best(yh, centre, c["name"], ref, lambda r: (float(r["lat"]), float(r["lon"])), lambda r: r["name"], lambda r: r["osm_id"])
        if r:
            hh = yh_holes.get(r["id"], []); th = yh_tee.get(r["id"], [])
            add("yardage-hub", True, r["id"], name="Y", location="Y", holes="Y" if hh or r["holes_count"] else "N",
                pars="Y" if hh and all(h["par"] for h in hh) else ("partial" if any(h["par"] for h in hh) else "N"),
                tees_yardages="Y" if any(t["yards"] for t in th) else "N",
                notes=f'match={how} name="{r["name"]}" course_par={r["par"]} holes_rows={len(hh)} tee_hole_rows={len(th)} scorecard_url={r["scorecard_url"]}')
        else: add("yardage-hub", False)
        r, how = best(oga, centre, c["name"], osmnum, lambda r: (float(r["latitude"]), float(r["longitude"])), lambda r: r["name"], lambda r: r["osm_id"])
        if r:
            pp = [r[f"hole_{i}_par"] for i in range(1, 19)]
            add("opengolfapi", True, r["id"], name="Y", location="Y", holes="Y" if r["holes"] else "N",
                pars="Y" if all(pp) else ("partial" if any(pp) else "N"), tees_yardages="total only" if r["total_yardage"] else "N",
                notes=f'match={how} name="{r["name"]}" par={r["par"]} holes={r["holes"]} total_yardage={r["total_yardage"]}')
        else: add("opengolfapi", False)
    gcs = (gcp.get(cid) or {}).get("courses") or []
    r, how = pick("golfcore", cid, gcs, lambda x: x["name"], gcs, centre, c["name"], "", lambda r: (r["lat"], r["lng"]), lambda r: r["name"])
    if r:
        cv = r.get("coverage") or {}
        add("golfcore", True, r["slug"], name="Y", location="Y", holes="Y" if r.get("hole_count") else "N", pars="Y" if cv.get("scorecard") else ("total only" if r.get("par_total") else "N"),
            tees_yardages="Y" if cv.get("scorecard") else "N", hole_geometry="paid" if cv.get("traced") else "N", green_geometry="paid" if cv.get("traced") else "N", green_centre="paid" if cv.get("traced") else "N",
            notes=f'match={how} name="{r["name"]}" flags={"/".join(k for k, v in cv.items() if v)} (keyless search 2026-11-28; flags only, data not stored)')
    elif cid in gcp: add("golfcore", False)
    r, how = best(tt, centre, c["name"], "", lambda r: (float(r["lat"]), float(r["lon"])), lambda r: r["canonical_name"])
    if r: add("teetime", True, r["course_id"], name="Y", location="Y", holes="Y" if r["holes"] else "N", pars="total only" if r["par"] else "N", notes=f'match={how} name="{r["canonical_name"]}"')
    else: add("teetime", False)
    r, how = pick("wikidata", cid, wd, lambda x: x["id"], wd, centre, c["name"], ref.split("/")[-1] if ref.startswith("way") else "", lambda r: (r["lat"], r["lon"]), lambda r: r["name"], lambda r: r["osm"])
    if r: add("wikidata", True, r["id"], name="Y", location="Y", holes="Y" if r["holes"] else "N", pars="total only" if r["par"] else "N", notes=f'match={how} name="{r["name"]}" par={r["par"]}')
    else: add("wikidata", False)

# ---- ODbL/CC0 sample extracts for the matched records (GolfCore and GolfCourseAPI are never stored)
sm = {}
for r in rows:
    if r["matched"] == "Y": sm.setdefault(r["source"], set()).add(r["source_ref"])
D = os.path.join(V3, "data")
json.dump({"licence": json.load(gzip.open(os.path.join(W, "opengc-odbl.json.gz")))["license"], "source": "https://api.opengc.net/api/public/export/odbl-courses.json.gz",
           "data": [x for x in ogc if x["id"] in sm.get("opengc", ())]}, open(os.path.join(D, "opengc-sample.json"), "w"), ensure_ascii=False, indent=1)
yk = sm.get("yardage-hub", set())
for name, src in (("courses", yh), ("holes", [h for k in yk for h in yh_holes.get(k, [])]), ("tee_holes", [h for k in yk for h in yh_tee.get(k, [])])):
    sel = [x for x in src if x.get("id", x.get("course_id")) in yk]
    if sel:
        w = csv.DictWriter(open(os.path.join(D, f"yardage-hub-sample-{name}.csv"), "w", newline=""), fieldnames=list(sel[0])); w.writeheader(); w.writerows(sel)
for name, src, key in (("opengolfapi-sample.csv", oga, "id"), ("teetime-sample.csv", tt, "course_id")):
    sel = [x for x in src if x[key] in sm.get(name.split("-")[0], ())]
    w = csv.DictWriter(open(os.path.join(D, name), "w", newline=""), fieldnames=list(src[0])); w.writeheader(); w.writerows(sel)
json.dump([x for x in wd if x["id"] in sm.get("wikidata", ())], open(os.path.join(D, "wikidata-sample.json"), "w"), ensure_ascii=False, indent=1)

cols = ["course_id", "course", "region", "country", "source", "matched", "source_ref", "name", "location", "holes", "pars", "tees_yardages", "hole_geometry", "tee_geometry", "green_geometry", "fairways", "hazards", "green_centre", "notes"]
w = csv.DictWriter(open(os.path.join(V3, "coverage.csv"), "w", newline=""), fieldnames=cols); w.writeheader(); w.writerows(rows)
os.makedirs(os.path.join(V3, "data", "derived"), exist_ok=True)
fc = ["course", "hole_osm_id", "ref", "par", "green_match_m", "front_m", "centre_m", "back_m", "depth_m", "centre_lat", "centre_lon"]
w = csv.DictWriter(open(os.path.join(V3, "data", "derived", "green-front-centre-back.csv"), "w", newline=""), fieldnames=fc); w.writeheader(); w.writerows(fcb_all)
print(len(rows), "rows;", len(fcb_all), "holes")
