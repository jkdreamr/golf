import csv
import json
import math
import re
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parents[2] / "public/course-data/v4"
SOURCE = Path(sys.argv[1]) / "data"
SNAPSHOT = json.loads((SOURCE / "manifest.json").read_text())
ATTRIBUTION = SNAPSHOT["attribution"]
LICENSE = "ODbL-1.0"
STATE_NAMES = dict(zip(
    "AK AL AR AS AZ CA CO CT DC DE FL GA GU HI IA ID IL IN KS KY LA MA MD ME MI MN MO MP MS MT NC ND NE NH NJ NM NV NY OH OK OR PA PR RI SC SD TN TX UT VA VI VT WA WI WV WY".split(),
    ("Alaska|Alabama|Arkansas|American Samoa|Arizona|California|Colorado|Connecticut|District of Columbia|Delaware|Florida|Georgia|Guam|Hawaii|Iowa|Idaho|Illinois|Indiana|Kansas|Kentucky|Louisiana|Massachusetts|Maryland|Maine|Michigan|Minnesota|Missouri|Northern Mariana Islands|Mississippi|Montana|North Carolina|North Dakota|Nebraska|New Hampshire|New Jersey|New Mexico|Nevada|New York|Ohio|Oklahoma|Oregon|Pennsylvania|Puerto Rico|Rhode Island|South Carolina|South Dakota|Tennessee|Texas|Utah|Virginia|U.S. Virgin Islands|Vermont|Washington|Wisconsin|West Virginia|Wyoming").split("|"),
))
MAPS = {"relation-2142043": 18, "relation-3570691": 18, "way-23631855": 18, "way-309007558": 18, "way-30903221": 9, "way-16650363": 18}
LEGACY = {row["id"]: row for row in json.loads(Path(__file__).with_name("bay-area.json").read_text())["courses"]}
FILTERED = {"node-13741758902", "way-32828211"}


def read(path, optional=False):
    if optional and not path.exists():
        return []
    with path.open(newline="", encoding="utf-8") as handle:
        return list(csv.DictReader(handle))


def group(rows, *fields):
    result = defaultdict(list)
    for row in rows:
        result[tuple(row[key] for key in fields)].append(row)
    return result


def number(text, low, high, parse=int):
    try:
        value = parse(text)
        return value if low <= value <= high else None
    except (ValueError, TypeError):
        return None


def normalize(text):
    text = unicodedata.normalize("NFKD", text.casefold())
    return " ".join(re.findall(r"[a-z0-9]+", "".join(c for c in text if not unicodedata.combining(c))))


def coord(row):
    lon, lat = number(row["lon"], -180, 180, float), number(row["lat"], -90, 90, float)
    return None if lon is None or lat is None else (lon, lat)


def near(a, b):
    a, b = coord(a), coord(b)
    return a and b and math.hypot((a[0] - b[0]) * math.cos(math.radians(a[1])), a[1] - b[1]) < 0.003


def scorecard(row, holes, tees, tee_holes, ratings, count):
    url = urlsplit(row["scorecard_url"])
    if count not in (9, 18) or url.scheme not in ("http", "https") or not url.netloc:
        return None
    course_id = row["id"]
    hole_rows = {hole["number"]: hole for hole in holes[(course_id,)]}
    validated = []
    for tee in tees[(course_id,)]:
        key = (course_id, tee["tee_key"])
        ordered = sorted(tee_holes[key], key=lambda hole: number(hole["hole_number"], 1, count) or 0)
        if [number(hole["hole_number"], 1, count) for hole in ordered] != list(range(1, count + 1)):
            continue
        yards = [number(hole["yards"], 1, 1500) for hole in ordered]
        total = number(tee["total_yardage"], 1, 27000)
        if None in yards or (total is not None and sum(yards) != total) or not tee["name"].strip():
            continue
        # A tee-specific par takes precedence. Do not silently substitute the women's par row for the general one.
        pars = [number(hole.get("par"), 3, 6) or number(hole_rows.get(hole["hole_number"], {}).get("par"), 3, 6)
                for hole in ordered]
        published_ratings = []
        for record in ratings[key]:
            rating, slope = number(record["rating"], 1, 100, float), number(record["slope"], 55, 155)
            if rating is not None or slope is not None:
                published_ratings.append({"audience": record["gender"], "rating": rating, "slope": slope})
        validated.append({"id": tee["tee_key"], "name": tee["name"], "yardages": yards, "pars": pars,
                          "ratings": published_ratings})
    return {"source": row["scorecard_url"], "tees": validated} if validated else None


def write(path, data):
    # One record per line makes weekly changes reviewable without bloating the assets.
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace('},{"id":', '},\n{"id":') + "\n", encoding="utf-8")


def distinguish_courses(courses):
    groups = defaultdict(list)
    for course in courses:
        groups[(normalize(course["name"]), normalize(course["location"]))].append(course)
    for matches in groups.values():
        if len(matches) < 2:
            continue
        labels = defaultdict(list)
        for course in matches:
            source = "Yardage Hub" if course["id"].startswith("yh-") else "OSM"
            holes = course.get("holeCount")
            labels[f"{holes} holes · {source}" if holes else source].append(course)
        for label, rows in labels.items():
            for course in rows:
                course["distinction"] = label if len(rows) == 1 else f"{label} {course['id']}"


def main():
    folder = ROOT / "catalog" / SNAPSHOT["snapshot"]
    manifest = {"license": LICENSE, "timestamp": SNAPSHOT["snapshot"], "attribution": ATTRIBUTION, "regions": [], "mapped": [], "local": []}
    for region in sorted((SOURCE / "US").iterdir()):
        state = region.name
        holes, tees = (group(read(region / f"{name}.csv", optional=True), "course_id") for name in ("holes", "tees"))
        tee_holes, ratings = (group(read(region / f"{name}.csv", optional=True), "course_id", "tee_key") for name in ("tee_holes", "tee_ratings"))
        rows = []
        for item in read(region / "courses.csv"):
            osm = item["osm_id"].replace("/", "-")
            if (item["kind"] not in {"course", "par3"} or item["status"] != "active" or osm in FILTERED
                    or not item["name"].strip() or not coord(item)):
                continue
            identifier = osm if osm else "yh-" + item["id"]
            count = number(item["holes_count"], 1, 99)
            if count not in (None, 9, 18):
                continue
            count = count or MAPS.get(identifier)
            card = scorecard(item, holes, tees, tee_holes, ratings, count)
            legacy = LEGACY.get(identifier)
            city = legacy["location"] if legacy and legacy["location"] != "Bay Area" else item["city"].strip()
            city = city.title() if city.isupper() else city
            if identifier == "relation-2142043":
                city = "San Francisco"
            course = {"id": identifier, "name": item["name"].strip(), "location": ", ".join(filter(None, (city, state))),
                      "region": state, "sourceId": item["id"]}
            if count:
                course["holeCount"] = count
            if identifier in MAPS and (ROOT / f"{identifier}.json").exists():
                course["mapped"] = True
            if card:
                course["verified"] = True
            rows.append((course, item, card))

        # Prefer the playable, better-supported row only with strong identity evidence. Distinct named layouts stay distinct.
        rows.sort(key=lambda entry: (not entry[0].get("mapped"), entry[0]["id"] not in LEGACY,
                                     not entry[0].get("verified"), not bool(entry[0].get("holeCount")), entry[0]["id"]))
        unique, by_id, by_name = [], set(), defaultdict(list)
        for course, item, card in rows:
            key = normalize(course["name"])
            if course["id"] in by_id or any(
                near(item, other) and (
                    not other["holes_count"] or not item["holes_count"] or other["holes_count"] == item["holes_count"]
                ) for other in by_name[key]
            ):
                continue
            by_id.add(course["id"])
            by_name[key].append(item)
            unique.append((course, card))
        unique.sort(key=lambda entry: (normalize(entry[0]["name"]), entry[0]["id"]))
        if not unique:
            continue
        courses = [course for course, _ in unique]
        distinguish_courses(courses)
        cards = {course["id"]: card for course, card in unique if card}
        manifest["regions"].append({"id": state, "name": STATE_NAMES[state], "courses": len(courses), "scorecards": len(cards)})
        manifest["mapped"].extend(course for course in courses if course.get("mapped"))
        manifest["local"].extend(course for course in courses if course["id"] in LEGACY or course.get("mapped"))
        write(folder / f"{state}.json", {"license": LICENSE, "attribution": ATTRIBUTION, "courses": courses})
        if cards:
            write(folder / f"{state}-scorecards.json", {"license": LICENSE, "attribution": ATTRIBUTION, "scorecards": cards})

    manifest["mapped"].sort(key=lambda course: course["name"])
    write(ROOT / "manifest.json", manifest)
    print(f'{sum(row["courses"] for row in manifest["regions"])} searchable; '
          f'{sum(row["scorecards"] for row in manifest["regions"])} verified scorecards; '
          f'{len(manifest["mapped"])} mapped; {len(manifest["regions"])} region shards.')


if __name__ == "__main__":
    main()
