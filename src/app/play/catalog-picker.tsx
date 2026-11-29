import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import { catalogLayouts, getCatalogIndex, getCoursePack, getRegionalCatalog, getVerifiedScorecard, osmCopyright, scorecardPars, searchCourses, yardageHub, type CatalogCourse, type CatalogTee, type CoursePack, type VerifiedScorecard } from "../../data/course-catalog";
import { db } from "../../data/database";
import type { CatalogLayout, Round } from "../../domain/types";
import { routeHref } from "../shell/router";
import { CourseDrawer, useCourseDrawer } from "./course-drawer";
import "./course-prep.css";

export type ConfirmedCourse = {
  course: CatalogCourse;
  layout: CatalogLayout;
  tee: string;
  pars: (number | null)[];
  yardages?: (number | null)[];
};

const favoriteKey = "pin.catalog.favorites";
const favoriteEvent = "pin-catalog-favorites";
let fallbackFavorites = "[]";

function favoriteSnapshot() {
  try { return localStorage.getItem(favoriteKey) ?? fallbackFavorites; } catch { return fallbackFavorites; }
}

function subscribeFavorites(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(favoriteEvent, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(favoriteEvent, notify);
  };
}

function useFavorites(): CatalogCourse[] {
  const snapshot = useSyncExternalStore(subscribeFavorites, favoriteSnapshot, () => "[]");
  return useMemo(() => {
    try {
      const value: unknown = JSON.parse(snapshot);
      if (Array.isArray(value)) return value.filter((row) => row && typeof row.id === "string" && typeof row.name === "string");
    } catch { /* Ignore an unreadable preference. */ }
    return [];
  }, [snapshot]);
}

export function FavoriteCourse({ course }: { course: CatalogCourse }) {
  const favorites = useFavorites();
  const selected = favorites.some(({ id }) => id === course.id);
  return <button type="button" className="course-favorite" aria-pressed={selected} aria-label={`Favorite ${course.name}`} onClick={() => {
    fallbackFavorites = JSON.stringify(selected ? favorites.filter(({ id }) => id !== course.id) : [...favorites, course]);
    try { localStorage.setItem(favoriteKey, fallbackFavorites); } catch { /* Retain it for this session. */ }
    window.dispatchEvent(new Event(favoriteEvent));
  }}><Star size={19} aria-hidden="true" fill={selected ? "currentColor" : "none"} /></button>;
}

export function catalogRecents(rounds: Round[]) {
  const recent = new Map<string, Round>();
  for (const round of rounds) {
    if (round.catalogCourseId && !round.tournamentMode && !recent.has(round.catalogCourseId)) recent.set(round.catalogCourseId, round);
    if (recent.size === 5) break;
  }
  return [...recent.values()];
}

function recencySelection(round: Round, course: CatalogCourse): ConfirmedCourse {
  const layout = round.catalogLayout ?? (round.holeCount === 9 ? "front" : "full");
  return {
    course, layout, tee: round.teeName,
    pars: round.holes.map(({ par }) => par),
    yardages: round.holes.map(({ yardage }) => yardage),
  };
}

export function CourseAttribution({ catalog = false }: { catalog?: boolean }) {
  return <small className="course-attribution">{catalog && <a href={yardageHub}>Course data from yardage-hub</a>}
    <span><a href={osmCopyright}>© OpenStreetMap contributors</a> · <a href="/course-data/README.txt">ODbL</a></span></small>;
}

export function CourseSearch({ onSelect, onRepeat, onCustom }: {
  onSelect?: (course: CatalogCourse) => void;
  onRepeat?: (selection: ConfirmedCourse) => void;
  onCustom?: () => void;
}) {
  const [index, setIndex] = useState<Awaited<ReturnType<typeof getCatalogIndex>>>();
  const [bootstrapError, setBootstrapError] = useState(false);
  const [results, setResults] = useState<{ scope: string; courses: CatalogCourse[]; incomplete: boolean }>();
  const [scope, setScope] = useState("local");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(24);
  const favorites = useFavorites();
  const recent = useLiveQuery(() => onRepeat
    ? db.rounds.orderBy("startedAt").reverse().filter((round) => Boolean(round.catalogCourseId) && !round.tournamentMode)
      .toArray().then(catalogRecents)
    : [], [Boolean(onRepeat)]);

  useEffect(() => {
    let active = true;
    void getCatalogIndex().then((value) => { if (active) setIndex(value); }, () => { if (active) setBootstrapError(true); });
    return () => { active = false; };
  }, []);

  const searchingNationwide = scope === "all" && query.trim().length >= 2;
  useEffect(() => {
    if (!onSelect || !index || scope === "local" || (scope === "all" && !searchingNationwide)) return;
    const regions = index.regions.filter(({ id }) => scope === "all" || scope === id);
    let active = true;
    void (async () => {
      const settled: PromiseSettledResult<CatalogCourse[]>[] = [];
      for (let start = 0; active && start < regions.length; start += 8) {
        settled.push(...await Promise.allSettled(regions.slice(start, start + 8).map((region) => getRegionalCatalog(index, region))));
      }
      if (active) setResults({ scope, courses: settled.flatMap((result) => result.status === "fulfilled" ? result.value : []),
        incomplete: settled.some((result) => result.status === "rejected") });
    })();
    return () => { active = false; };
  }, [index, scope, searchingNationwide, Boolean(onSelect)]);

  const visibleFavorites = onSelect ? favorites : favorites.filter(({ mapped }) => mapped);
  const courses = !onSelect ? index?.mapped : scope === "local" ? index?.local : results?.scope === scope ? results.courses : undefined;
  const matches = useMemo(() => courses
    ? query.trim() ? searchCourses(courses, query, index?.regions) : courses
    : [], [courses, index, query]);
  const featuredIds = new Set([...visibleFavorites.map(({ id }) => id), ...(recent ?? []).map(({ catalogCourseId }) => catalogCourseId)]);
  const list = query.trim() ? matches : matches.filter(({ id }) => !featuredIds.has(id));
  const waitingForQuery = onSelect && scope === "all" && !searchingNationwide;
  const error = bootstrapError || Boolean(results?.scope === scope && results?.incomplete && !results.courses.length);
  const row = (course: CatalogCourse) => onSelect
    ? <button type="button" className="pin-row" onClick={() => onSelect(course)}><CourseLabel course={course} /></button>
    : <a className="pin-row" href={routeHref("yardage", { course: course.id })}><CourseLabel course={course} /></a>;

  return <div className={onSelect ? "course-search" : "course-search course-search--atlas"}>
    <div className="course-search-fields">
      <label className="field"><span>{onSelect && scope === "local" ? "Bay Area courses" : "Find a Course"}</span>
        <input name="courseSearch" type="search" autoComplete="off" value={query}
          onChange={(event) => { setQuery(event.target.value); setLimit(24); }} placeholder="Course or city…" />
      </label>
      {onSelect && <label className="field"><span>Region</span>
        <select name="courseRegion" aria-label="Region" value={scope} onChange={(event) => { setScope(event.target.value); setLimit(24); }}>
          <option value="local">Bay Area</option><option value="all">United States</option>
          {index?.regions.slice().sort((a, b) => a.name.localeCompare(b.name)).map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>}
    </div>
    {onCustom && <button type="button" className="button button--quiet course-custom" onClick={onCustom}>Enter Custom Course</button>}
    {!query.trim() && recent?.length ? <div>
      <h3>Recents</h3>
      <ul aria-label="Recent catalog courses">{recent.map((round) => {
        const id = round.catalogCourseId!;
        const course = courses?.find((item) => item.id === id) ?? index?.local.find((item) => item.id === id)
          ?? favorites.find((item) => item.id === id) ?? { id, name: round.courseName, location: "" };
        return <li key={id}><button type="button" className="pin-row" onClick={() => onRepeat?.(recencySelection(round, course))}>
          <span className="pin-row__copy"><strong>{round.courseName}</strong><small>
            {[round.teeName, round.catalogLayout === "back" ? "Back Nine" : round.catalogLayout === "front" || round.holeCount === 9 ? "9 Holes" : "18 Holes"].filter(Boolean).join(" · ")}
          </small></span><ChevronRight size={17} aria-hidden="true" />
        </button></li>;
      })}</ul>
    </div> : null}
    {!query.trim() && visibleFavorites.length > 0 && <div>
      <h3>Favorites</h3>
      <ul aria-label="Favorite courses">{visibleFavorites.map((course) => <li key={course.id}>{row(course)}</li>)}</ul>
    </div>}
    {error ? <p role="status">Catalog unavailable</p> : waitingForQuery ? <p role="status">Enter a course name or city</p>
      : !courses ? <p role="status">Loading courses…</p> : !matches.length ? <p role="status">No matching courses</p> : <>
        {list.length > 0 && <div>
          {!query.trim() && Boolean(recent?.length || visibleFavorites.length) && <h3>Courses</h3>}
          <ul aria-label="Matching courses">{list.slice(0, limit).map((course) => <li key={course.id}>{row(course)}</li>)}</ul>
          {list.length > limit && <button type="button" className="button button--quiet course-more" onClick={() => setLimit(limit + 24)}>More Courses</button>}
        </div>}
        {results?.scope === scope && results.incomplete && <p role="status">Some regions are unavailable</p>}
      </>}
    <CourseAttribution catalog={!!onSelect} />
  </div>;
}

function CourseLabel({ course }: { course: CatalogCourse }) {
  const coverage = [course.verified && "Verified Scorecard", course.mapped && "Mapped"].filter(Boolean);
  return <><span className="pin-row__copy"><strong>{course.name}</strong><small>{[course.location, course.distinction, ...(coverage.length ? coverage : ["Search Only"])].filter(Boolean).join(" · ")}</small></span>
    <ChevronRight size={17} aria-hidden="true" /></>;
}

export function CatalogPicker({ onConfirm, onCancel }: { onConfirm: (selection: ConfirmedCourse) => void; onCancel: () => void }) {
  const [course, setCourse] = useState<CatalogCourse>();
  const picker = useRef<HTMLElement>(null);
  const drawer = useCourseDrawer();
  const close = () => setCourse(undefined);
  return <section ref={picker} className="course-picker" aria-label="Course catalog">
    <div hidden={!!course && !drawer}>
      <CourseSearch onSelect={setCourse} onRepeat={onConfirm} onCustom={onCancel} />
    </div>
    {course && (drawer
      ? <CourseDrawer title="Scorecard" onClose={close} nested tall={course.verified && course.holeCount === 18} container={picker.current?.closest("dialog")}>
        <ConfirmCard key={course.id} course={course} onConfirm={onConfirm} />
      </CourseDrawer>
      : <ConfirmCard key={course.id} course={course} onConfirm={onConfirm} onBack={close} />)}
  </section>;
}

const teeAudience = (audience: string) => audience === "F" ? "Women’s" : audience === "M" ? "Men’s" : "";
const teeYardage = (yardages: number[]) => `${yardages.reduce((total, yards) => total + yards, 0).toLocaleString()} yd`;
const teeNameKey = (name: string) => name.trim().toLocaleLowerCase();

function teeChoices(tees: CatalogTee[]) {
  const names = tees.map(({ name }) => teeNameKey(name));
  const choices = tees.map(({ id, name, ratings, yardages }, index) => {
    const repeated = names.indexOf(names[index]) !== names.lastIndexOf(names[index]);
    const audiences = [...new Set(ratings.map(({ audience }) => teeAudience(audience)).filter(Boolean))].sort();
    const label = repeated && audiences.length ? `${name} · ${audiences.join("/")}` : name;
    return { id, label, repeated, yardage: teeYardage(yardages), cryptic: /^(?:[ivxlcdm]{1,5}|\d+)$/i.test(name.trim()) };
  });
  const labels = choices.map(({ label }) => teeNameKey(label));
  const withYardage = choices.map((choice, index) => ({
    ...choice,
    label: choice.cryptic || labels.indexOf(labels[index]) !== labels.lastIndexOf(labels[index])
      ? `${choice.label} · ${choice.yardage}` : choice.label,
  }));
  const expandedLabels = withYardage.map(({ label }) => teeNameKey(label));
  return withYardage.map(({ id, label, repeated }, index) => ({
    id, repeated, label: expandedLabels.indexOf(expandedLabels[index]) === expandedLabels.lastIndexOf(expandedLabels[index]) &&
      !["enter tee", "unknown tee"].includes(expandedLabels[index]) ? label : `${label} · ${id}`,
  }));
}

function ConfirmCard({ course, onConfirm, onBack }: { course: CatalogCourse; onConfirm: (selection: ConfirmedCourse) => void; onBack?: () => void }) {
  const [pack, setPack] = useState<CoursePack>();
  const [card, setCard] = useState<VerifiedScorecard>();
  const [loading, setLoading] = useState(!!course.mapped || !!course.verified);
  const [layout, setLayout] = useState<ConfirmedCourse["layout"] | undefined>(() => course.holeCount === 9 ? "front" : undefined);
  const [tee, setTee] = useState("");
  const [teeChoice, setTeeChoice] = useState("");
  useEffect(() => {
    if (!course.mapped && !course.verified) return;
    let active = true;
    void Promise.allSettled([course.mapped ? getCoursePack(course.id) : undefined, getVerifiedScorecard(course)]).then(([map, scorecard]) => {
      if (!active) return;
      if (map.status === "fulfilled") setPack(map.value?.pack);
      if (scorecard.status === "fulfilled") setCard(scorecard.value);
      setLoading(false);
    });
    return () => { active = false; };
  }, [course]);
  const selectedTee = card?.tees.find(({ id }) => teeChoice === `verified:${id}`);
  const ready = !loading && layout && (selectedTee || teeChoice === "unknown" || (teeChoice === "named" && tee.trim()));
  const count = course.holeCount ?? (pack?.holes.length === 9 ? 9 : pack?.holes.length === 18 ? 18 : undefined);
  const layouts = catalogLayouts(count);
  const verifiedChoices = teeChoices(card?.tees ?? []);
  const choices = [...verifiedChoices.map(({ id, label }) => [`verified:${id}`, label]), ["named", "Enter tee"], ["unknown", "Unknown tee"]];
  const repeatedTeeLabel = verifiedChoices.find(({ id, repeated }) => repeated && id === selectedTee?.id)?.label;
  const firstHole = layout === "back" ? 9 : 0;
  const displayedYards = selectedTee?.yardages.slice(firstHole, layout === "front" ? 9 : undefined) ?? [];
  return <div className="form-stack course-confirm">
    {onBack && <button type="button" className="course-confirm-back" onClick={onBack}><ChevronLeft size={17} aria-hidden="true" /> Back to Search</button>}
    <div className="course-confirm-title"><div><h3>{course.name}</h3><small>{[course.location, course.distinction].filter(Boolean).join(" · ")}</small></div><FavoriteCourse course={course} /></div>
    <fieldset className="course-segments" disabled={loading}><legend>Layout</legend><div>
      {layouts.map(([value, label]) => <label key={value}><input type="radio" name="catalog-layout" checked={layout === value} onChange={() => setLayout(value)} /><span>{label}</span></label>)}
    </div></fieldset>
    <fieldset className="course-segments course-tees" disabled={loading}><legend>Tee</legend><div>
      {choices.map(([value, label]) => <label key={value}><input type="radio" name="catalog-tee" checked={teeChoice === value} onChange={() => setTeeChoice(value)} /><span>{label}</span></label>)}
    </div></fieldset>
    {teeChoice === "named" && <label className="field"><span>Tee name</span><input value={tee} maxLength={40} onChange={(event) => setTee(event.target.value)} /></label>}
    {selectedTee && layout && <dl className="course-tee-facts">
      <div><dt>Yardage</dt><dd>{teeYardage(displayedYards)}</dd></div>
      {(layout === "full" || count === 9) && selectedTee.ratings.map(({ audience, rating, slope }, index) =>
        // The source does not specify whether these nine-hole ratings cover 18 holes.
        count === 9 && rating !== null && rating > 40 ? null :
        <div key={`${audience}-${index}`}><dt>{[teeAudience(audience), "Rating / Slope"].filter(Boolean).join(" ")}</dt>
          <dd>{rating?.toFixed(1) ?? "—"} / {slope ?? "—"}</dd></div>)}
    </dl>}
    {selectedTee && layout && <details className="course-hole-yardages"><summary>Hole Yardages</summary>
      <table><thead><tr><th scope="col">Hole</th><th scope="col">Par</th><th scope="col">Yards</th></tr></thead>
        <tbody>{displayedYards.map((yards, index) => <tr key={firstHole + index}>
          <th scope="row">{firstHole + index + 1}</th><td>{selectedTee.pars[firstHole + index] ?? "—"}</td><td>{yards}</td>
        </tr>)}</tbody>
      </table>
    </details>}
    <small>{loading ? "Loading scorecard…" : card ? <a href={card.source}>Published Scorecard</a>
      : course.verified ? `Scorecard unavailable${navigator.onLine ? "" : " offline"}${pack ? " · Mapped Pars" : ""}`
      : pack ? "Mapped Pars" : "No Verified Scorecard"}</small>
    <button type="button" className="button button--primary" disabled={!ready} onClick={() => {
      if (!ready || !layout) return;
      const holes = layout === "front" ? 9 : 18;
      onConfirm({ course, layout, tee: repeatedTeeLabel ?? selectedTee?.name ?? (teeChoice === "named" ? tee.trim() : ""),
        pars: selectedTee ? selectedTee.pars.slice(0, holes) : scorecardPars(pack, holes), yardages: selectedTee?.yardages.slice(0, holes) });
    }}>Use scorecard</button>
  </div>;
}
