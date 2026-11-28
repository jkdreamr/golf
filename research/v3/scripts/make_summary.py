"""Print summary tables for coverage.md from coverage.csv and derived files."""
import csv, os, re, statistics as st, collections
V3 = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rows = list(csv.DictReader(open(os.path.join(V3, "coverage.csv"))))
F = ["name", "location", "holes", "pars", "tees_yardages", "hole_geometry", "tee_geometry", "green_geometry", "fairways", "hazards", "green_centre"]
srcs = list(dict.fromkeys(r["source"] for r in rows))
n_courses = len({r["course_id"] for r in rows})
print(f"Courses: {n_courses}\n")
print("| Source | Tested | Matched | " + " | ".join(F) + " |"); print("|---" * (len(F) + 3) + "|")
for s in srcs:
    rs = [r for r in rows if r["source"] == s]; m = [r for r in rs if r["matched"] == "Y"]
    cell = lambda f: str(sum(1 for r in m if r[f] not in ("N", "")))
    print(f"| {s} | {len(rs)} | {len(m)} | " + " | ".join(cell(f) for f in F) + " |")
print("\nCounts are courses with the field present (Y, partial, point or total only).\n")
print("| Region | Courses | OSM holes ≥18 | OSM greens ≥18 | OSM derived centres ≥18 | OpenGC pars | OpenGC yardages | Open source full pars | OSM outline mixes courses |"); print("|---|---|---|---|---|---|---|---|---|")
reg = collections.OrderedDict()
for r in rows: reg.setdefault(r["region"], set()).add(r["course_id"])
def mixed(o):
    n = 0
    for r in o:
        t = r.get("notes", ""); h = re.search(r"holes=(\d+)", t)
        if re.search(r"dup_refs=[1-9]", t) or (h and int(h[1]) > 18): n += 1
    return n
def get(cid, s): return next((r for r in rows if r["course_id"] == cid and r["source"] == s), {})
for g, cids in reg.items():
    o = [get(c, "openstreetmap") for c in cids]; og = [get(c, "opengc") for c in cids]
    anyp = sum(1 for c in cids if any(r["pars"] == "Y" and r["source"] != "golfcore" for r in rows if r["course_id"] == c))
    print(f"| {g} | {len(cids)} | {sum(1 for r in o if r.get('holes')=='Y')} | {sum(1 for r in o if r.get('green_geometry')=='Y')} | {sum(1 for r in o if r.get('green_centre')=='Y')} | {sum(1 for r in og if r.get('pars')=='Y')} | {sum(1 for r in og if r.get('tees_yardages')=='Y')} | {anyp} | {mixed(o)} |")
f = list(csv.DictReader(open(os.path.join(V3, "data", "derived", "green-front-centre-back.csv"))))
d = [float(r["depth_m"]) for r in f if r["depth_m"]]; gm = [r for r in f if r["centre_m"]]
print(f"\nHole lines: {len(f)}. Matched to a green within 15 m: {len(gm)}. Front and back found: {len(d)}.")
if d:
    q = st.quantiles(d, n=10)
    print(f"Green depth along line of play (m): median {st.median(d):.1f}, p10 {q[0]:.1f}, p90 {q[-1]:.1f}, min {min(d):.1f}, max {max(d):.1f}")
