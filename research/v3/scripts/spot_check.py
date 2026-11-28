"""Compare per-hole par (and yards where present) from each source against official scorecards in scorecards.json."""
import csv, gzip, json, os, re, glob
HERE = os.path.dirname(os.path.abspath(__file__)); V3 = os.path.dirname(HERE); W = os.path.expanduser("~/v3work")
cards = json.load(open(os.path.join(HERE, "scorecards.json")))
cov = list(csv.DictReader(open(os.path.join(V3, "coverage.csv"))))
ref = {(r["course_id"], r["source"]): r["source_ref"] for r in cov if r["matched"] == "Y"}
out = []
def cmp(cid, src, pars, yards=None, note=""):
    c = cards[cid]
    if yards and c["back_tee"].lower() not in note.lower(): return  # yards only checked for the official back tee
    ok = sum(1 for a, b in zip(pars, c["par"]) if a == b)
    yd = "" if not yards else sum(1 for a, b in zip(yards, c["yards"]) if a and abs(a - b) <= 5)
    out.append({"course_id": cid, "source": src, "par_holes_given": sum(1 for p in pars if p), "par_matches": ok, "yards_holes_given": "" if not yards else sum(1 for y in yards if y), "yards_within_5": yd, "official": c["source"], "note": note})
for cid in cards:
    p = os.path.join(V3, "data", "osm", cid + ".json")
    if os.path.exists(p):
        els = json.load(open(p))["elements"][1:]
        byref = {}
        for e in els:
            t = e.get("tags", {})
            if t.get("golf") == "hole" and t.get("ref", "").isdigit(): byref.setdefault(int(t["ref"]), t)
        pars = [int(byref[i]["par"]) if i in byref and byref[i].get("par", "").isdigit() else None for i in range(1, 19)]
        cmp(cid, "openstreetmap", pars)
    if (cid, "opengc") in ref:
        r = next(x for x in json.load(gzip.open(os.path.join(W, "opengc-odbl.json.gz")))["data"] if x["id"] == ref[(cid, "opengc")])
        for t in (r.get("scorecardCurrent") or {}).get("tees", []) or [{}]:
            hs = {h["number"]: h for h in t.get("holes", [])}
            cmp(cid, "opengc", [hs.get(i, {}).get("par") for i in range(1, 19)], [hs.get(i, {}).get("yardage") or None for i in range(1, 19)], f'tee={t.get("name")}')
    if (cid, "yardage-hub") in ref:
        k = ref[(cid, "yardage-hub")]
        hs = {int(h["number"]): h for f in glob.glob(os.path.join(W, "yh/yardage-hub-data/data/US/*/holes.csv")) for h in csv.DictReader(open(f)) if h["course_id"] == k}
        th = [h for f in glob.glob(os.path.join(W, "yh/yardage-hub-data/data/US/*/tee_holes.csv")) for h in csv.DictReader(open(f)) if h["course_id"] == k]
        tees = sorted({h["tee_key"] for h in th}) or [None]
        for tk in tees:
            ty = {int(h["hole_number"]): int(h["yards"]) for h in th if h["tee_key"] == tk and h["yards"]}
            cmp(cid, "yardage-hub", [int(hs[i]["par"]) if i in hs and hs[i]["par"] else None for i in range(1, 19)], [ty.get(i) for i in range(1, 19)] if tk else None, f"tee={tk}")
    if (cid, "opengolfapi") in ref:
        r = next(x for x in csv.DictReader(open(os.path.join(W, "opengolfapi-us.csv"))) if x["id"] == ref[(cid, "opengolfapi")])
        cmp(cid, "opengolfapi", [int(r[f"hole_{i}_par"]) if r[f"hole_{i}_par"] else None for i in range(1, 19)])
w = csv.DictWriter(open(os.path.join(V3, "data", "spotcheck.csv"), "w", newline=""), fieldnames=list(out[0])); w.writeheader(); w.writerows(out)
for r in out: print(r["course_id"], r["source"], r["par_matches"], "/", r["par_holes_given"], r["yards_within_5"], r["note"])
# cross-source par agreement (consistency, not accuracy) for every sample course
cons = []
ogc = {x["id"]: x for x in json.load(gzip.open(os.path.join(W, "opengc-odbl.json.gz")))["data"]}
for f in sorted(glob.glob(os.path.join(V3, "data", "osm", "*.json"))):
    cid = os.path.basename(f)[:-5]
    byref = {}
    for e in json.load(open(f))["elements"][1:]:
        t = e.get("tags", {})
        if t.get("golf") == "hole" and t.get("ref", "").isdigit() and t.get("par", "").isdigit(): byref.setdefault(int(t["ref"]), int(t["par"]))
    o = ogc.get(ref.get((cid, "opengc")))
    tees = ((o or {}).get("scorecardCurrent") or {}).get("tees") or []
    op = {h["number"]: h.get("par") for h in (tees[0]["holes"] if tees else [])}
    both = [i for i in range(1, 19) if i in byref and op.get(i)]
    cons.append({"course_id": cid, "osm_par_holes": len(byref), "opengc_par_holes": sum(1 for v in op.values() if v), "both": len(both), "agree": sum(1 for i in both if byref[i] == op[i])})
w = csv.DictWriter(open(os.path.join(V3, "data", "par-consistency-osm-vs-opengc.csv"), "w", newline=""), fieldnames=list(cons[0])); w.writeheader(); w.writerows(cons)
print(sum(c["both"] for c in cons), "holes compared;", sum(c["agree"] for c in cons), "agree")
