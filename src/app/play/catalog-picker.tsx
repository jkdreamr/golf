import { useEffect, useState } from "react";
import { getCatalog, getCoursePack, osmCopyright, scorecardPars, searchCourses, type CatalogCourse, type CoursePack } from "../../data/course-catalog";
import type { CatalogLayout } from "../../domain/types";
import { routeHref } from "../shell/router";
import "./course-prep.css";

export type ConfirmedCourse = { course: CatalogCourse; layout: CatalogLayout; tee: string; pars: (number | null)[] };

export function CourseAttribution() {
  return <small className="course-attribution"><a href={osmCopyright}>© OpenStreetMap contributors</a> · <a href="/course-data/README.txt">ODbL</a></small>;
}

export function CourseSearch({ onSelect }: { onSelect?: (course: CatalogCourse) => void }) {
  const [courses, setCourses] = useState<CatalogCourse[]>();
  const [error, setError] = useState(false);
  const [query, setQuery] = useState("");
  useEffect(() => {
    let active = true;
    void getCatalog().then((rows) => { if (active) setCourses(rows); }, () => { if (active) setError(true); });
    return () => { active = false; };
  }, []);
  const matches = courses ? searchCourses(courses, query) : [];
  return <div className="course-search">
    <label className="field"><span>Bay Area courses</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a course" /></label>
    {error ? <p role="status">Catalog unavailable</p> : !courses ? <p role="status">Loading courses…</p> : !matches.length ? <p role="status">No matching courses</p> :
      <ul aria-label="Matching courses">{(onSelect ? matches : matches.filter((course) => course.mapped)).map((course) => <li key={course.id}>
        {onSelect ? <button type="button" className="pin-row" onClick={() => onSelect(course)}><CourseLabel course={course} /></button>
          : <a className="pin-row" href={routeHref("yardage", { course: course.id })}><CourseLabel course={course} /></a>}
      </li>)}{!onSelect && !matches.some((course) => course.mapped) && <li>No yardage books match</li>}</ul>}
    <CourseAttribution />
  </div>;
}

function CourseLabel({ course }: { course: CatalogCourse }) {
  return <span className="pin-row__copy"><strong>{course.name}</strong><small>{course.location}</small></span>;
}

export function CatalogPicker({ onConfirm, onCancel }: { onConfirm: (selection: ConfirmedCourse) => void; onCancel: () => void }) {
  const [course, setCourse] = useState<CatalogCourse>();
  return <section className="course-picker" aria-label="Course catalog">
    {!course ? <><CourseSearch onSelect={setCourse} /><button type="button" className="button button--quiet" onClick={onCancel}>Cancel search</button></>
      : <ConfirmCard key={course.id} course={course} onConfirm={onConfirm} onBack={() => setCourse(undefined)} />}
  </section>;
}

function ConfirmCard({ course, onConfirm, onBack }: { course: CatalogCourse; onConfirm: (selection: ConfirmedCourse) => void; onBack: () => void }) {
  const [pack, setPack] = useState<CoursePack>();
  const [loading, setLoading] = useState(!!course.mapped);
  const [layout, setLayout] = useState<ConfirmedCourse["layout"]>();
  const [tee, setTee] = useState("");
  const [teeChoice, setTeeChoice] = useState("");
  useEffect(() => {
    if (!course.mapped) return;
    let active = true;
    void getCoursePack(course.id).then(({ pack }) => { if (active) setPack(pack); }, () => undefined)
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [course]);
  const ready = !loading && layout && (teeChoice === "unknown" || (teeChoice === "named" && tee.trim()));
  return <div className="form-stack">
    <strong>{course.name}</strong>
    <label className="field"><span>Confirm layout</span><select value={layout ?? ""} onChange={(event) => setLayout(event.target.value as ConfirmedCourse["layout"] || undefined)}>
      <option value="">Choose layout</option><option value="front">{pack?.holes.length === 18 ? "Front nine" : "9 holes"}</option>
      {pack?.holes.length === 18 && <option value="back">Back nine</option>}<option value="full">18 holes</option>
    </select></label>
    <label className="field"><span>Confirm tee</span><select value={teeChoice} onChange={(event) => setTeeChoice(event.target.value)}>
      <option value="">Choose tee</option><option value="named">Enter tee name</option><option value="unknown">Unknown tee</option>
    </select></label>
    {teeChoice === "named" && <label className="field"><span>Tee name</span><input value={tee} maxLength={40} onChange={(event) => setTee(event.target.value)} /></label>}
    <small>{loading ? "Loading mapped pars…" : pack ? "Mapped pars. Check your card." : "No mapped card. Enter your own."}</small>
    <div className="button-row">
      <button type="button" className="button button--primary" disabled={!ready} onClick={() => {
        if (ready && layout) onConfirm({ course, layout, tee: teeChoice === "named" ? tee.trim() : "", pars: scorecardPars(pack, layout === "front" ? 9 : 18) });
      }}>Use scorecard</button>
      <button type="button" className="button button--quiet" onClick={onBack}>Back to search</button>
    </div>
  </div>;
}
