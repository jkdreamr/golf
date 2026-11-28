import { useEffect, useState } from "react";
import { getCatalog, getCoursePack, osmCopyright, scorecardPars, searchCourses, type CatalogCourse, type CoursePack } from "../../data/course-catalog";
import type { CatalogLayout } from "../../domain/types";
import { routeHref } from "../shell/router";
import { CourseDrawer, useCourseDrawer } from "./course-drawer";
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
  const [container, setContainer] = useState<HTMLElement>();
  const drawer = useCourseDrawer();
  const close = () => setCourse(undefined);
  return <section className="course-picker" aria-label="Course catalog" ref={(node) => { if (node) setContainer(node.closest("dialog") ?? undefined); }}>
    {(!course || drawer) && <div data-vaul-drawer-wrapper={drawer && course ? "" : undefined}>
      <CourseSearch onSelect={setCourse} /><button type="button" className="button button--quiet" onClick={onCancel}>Cancel search</button>
    </div>}
    {course && (drawer && container
      ? <CourseDrawer title="Scorecard" onClose={close} container={container}><ConfirmCard key={course.id} course={course} onConfirm={onConfirm} /></CourseDrawer>
      : <ConfirmCard key={course.id} course={course} onConfirm={onConfirm} onBack={close} />)}
  </section>;
}

function ConfirmCard({ course, onConfirm, onBack }: { course: CatalogCourse; onConfirm: (selection: ConfirmedCourse) => void; onBack?: () => void }) {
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
  const layouts: [CatalogLayout, string][] = pack?.holes.length === 18
    ? [["front", "Front nine"], ["back", "Back nine"], ["full", "18 holes"]]
    : [["front", "9 holes"], ["full", "18 holes"]];
  return <div className="form-stack course-confirm">
    {onBack && <button type="button" className="course-confirm-back" onClick={onBack}>‹ Back to search</button>}
    <strong>{course.name}</strong>
    <fieldset className="course-segments" disabled={loading}><legend>Layout</legend><div>
      {layouts.map(([value, label]) => <label key={value}><input type="radio" name="catalog-layout" checked={layout === value} onChange={() => setLayout(value)} /><span>{label}</span></label>)}
    </div></fieldset>
    <fieldset className="course-segments"><legend>Tee</legend><div>
      {[["named", "Enter tee"], ["unknown", "Unknown tee"]].map(([value, label]) => <label key={value}><input type="radio" name="catalog-tee" checked={teeChoice === value} onChange={() => setTeeChoice(value)} /><span>{label}</span></label>)}
    </div></fieldset>
    {teeChoice === "named" && <label className="field"><span>Tee name</span><input value={tee} maxLength={40} onChange={(event) => setTee(event.target.value)} /></label>}
    <small>{loading ? "Loading pars…" : pack ? "Mapped pars" : "No mapped pars"}</small>
    <button type="button" className="button button--primary" disabled={!ready} onClick={() => {
        if (ready && layout) onConfirm({ course, layout, tee: teeChoice === "named" ? tee.trim() : "", pars: scorecardPars(pack, layout === "front" ? 9 : 18) });
    }}>Use scorecard</button>
  </div>;
}
