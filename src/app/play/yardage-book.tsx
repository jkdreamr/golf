import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../../data/database";
import { courseData, getCatalog, getCoursePack, removeCoursePack, saveCoursePack, type CatalogCourse, type HoleMap, type SavedCoursePack } from "../../data/course-catalog";
import { getCourseNote, maxCourseNote, saveCourseNote } from "../../data/course-notes";
import type { Round } from "../../domain/types";
import { useIntelligence, type AiResult } from "../../intelligence/ai";
import { CourseAttribution, CourseSearch } from "./catalog-picker";
import { HoleDiagram } from "./hole-map";

export function YardageBook({ courseId }: { courseId?: string }) {
  return <div className={courseId ? "page-content yardage-page" : "page-content"}>
    {courseId ? <MappedBook key={courseId} courseId={courseId} /> : <>
      <div className="page-heading"><h1>Yardage books</h1></div>
      <CourseSearch />
    </>}
  </div>;
}

function MappedBook({ courseId }: { courseId: string }) {
  const [data, setData] = useState<{ course: CatalogCourse; asset: SavedCoursePack }>();
  const [error, setError] = useState("");
  const [number, setNumber] = useState(1);
  const [saving, setSaving] = useState(false);
  const strip = useRef<HTMLDivElement>(null);
  const saved = useLiveQuery(() => courseData.packs.get(courseId).then(Boolean, () => false), [courseId]);
  useEffect(() => {
    let active = true;
    void getCatalog().then(async (catalog) => {
      const course = catalog.find(({ id, mapped }) => mapped && id === courseId);
      if (!course) throw new Error("No mapped course");
      const asset = await getCoursePack(course.id);
      if (active) setData({ course, asset });
    }).catch(() => { if (active) setError("Yardage book unavailable"); });
    return () => { active = false; };
  }, [courseId]);
  useEffect(() => {
    const list = strip.current;
    const current = list?.querySelector<HTMLElement>("[aria-current=true]");
    if (list && current) list.scrollLeft = current.offsetLeft - (list.clientWidth - current.offsetWidth) / 2;
  }, [number, data]);
  async function togglePack() {
    if (!data || saved === undefined || saving) return;
    setError("");
    setSaving(true);
    try {
      if (saved) await removeCoursePack(courseId);
      else await saveCoursePack(data.asset);
    } catch { setError("Could not update pack"); }
    finally { setSaving(false); }
  }
  const hole = data?.asset.pack.holes[number - 1];
  return <article className="yardage-book">
    <div className="yardage-top yardage-control">
      <a className="yardage-back" href="#yardage">‹ Yardage books</a>
      {hole && <button className="button button--secondary" type="button" onClick={() => window.print()}>Print hole</button>}
    </div>
    {!data || !hole ? <p role="status">{error || "Loading yardage book…"}</p> : <>
      <header className="page-heading yardage-heading"><h1>{data.course.name}</h1></header>
      <div className="hole-strip yardage-control" role="group" aria-label="Select hole">
        <button type="button" aria-label="Previous hole" disabled={number === 1} onClick={() => setNumber(number - 1)}>‹</button>
        <div className="hole-strip-list" ref={strip}>
          {data.asset.pack.holes.map(({ number: item }) => <button type="button" key={item} aria-label={`Hole ${item}`} aria-current={number === item ? true : undefined} onClick={() => setNumber(item)}>{item}</button>)}
        </div>
        <button type="button" aria-label="Next hole" disabled={number === data.asset.pack.holes.length} onClick={() => setNumber(number + 1)}>›</button>
      </div>
      <div className="yardage-spread">
        <figure className="hole-sheet">
          <HoleDiagram key={number} hole={hole} />
          <figcaption><CourseAttribution /> · <a href={data.asset.pack.source}>Source map</a> · <time>{data.asset.pack.timestamp.slice(0, 10)}</time></figcaption>
        </figure>
        <aside className="yardage-inspector" aria-label="Hole details">
          <div className="yardage-inspector-head">
            <h2>Hole {number}</h2>
            <p>{hole.par !== null && <span>Par {hole.par} · </span>}≈ {hole.length} yd</p>
          </div>
          <HoleDistances hole={hole} />
          <div className="yardage-control">
            <NoteEditor key={number} courseId={courseId} hole={number} />
            <HoleHistory course={data.course} hole={number} />
            <CourseBrief courseId={courseId} />
          </div>
        </aside>
      </div>
      <footer className="yardage-actions yardage-control">
        <button className="button button--secondary" type="button" disabled={saved === undefined || saving} onClick={() => void togglePack()}>{saved ? "Remove offline pack" : "Save offline pack"}</button>
        <small>{Math.ceil(data.asset.bytes / 1024)} KB · {saved ? "Saved on device" : "Included with Pin"}</small>
        {error && <p role="status">{error}</p>}
      </footer>
    </>}
  </article>;
}

function HoleDistances({ hole }: { hole: HoleMap }) {
  return <>
    <p className="yardage-caption">From tee · mapped estimates</p>
    <dl>{["Front", "Center", "Back"].map((label, index) => <div key={label}><dt>{label}</dt><dd>{hole.distances[index] == null ? "—" : `${hole.distances[index]} yd`}</dd></div>)}</dl>
    <section className="yardage-panel">
      <h3>Hazard carries</h3>
      {hole.carries.length ? <ol className="hole-carries">{hole.carries.map(({ number, label, yards }) => <li key={number}>
        <span className="carry-number">{number}</span><span>{label}</span><strong>≈ {yards} yd</strong>
      </li>)}</ol> : <p>No mapped carries</p>}
    </section>
  </>;
}

export function holeScores(rounds: Round[], course: CatalogCourse, number: number) {
  const name = course.name.trim().toLowerCase();
  return rounds.flatMap((round) => {
    if (round.status !== "complete" || (round.catalogCourseId ? round.catalogCourseId !== course.id : round.courseName.trim().toLowerCase() !== name)) return [];
    const hole = round.holes.find((item) => item.number === number);
    return hole?.played && hole.score !== null ? [hole.score] : [];
  });
}

function HoleHistory({ course, hole }: { course: CatalogCourse; hole: number }) {
  const scores = useLiveQuery(() => db.rounds.where("status").equals("complete").toArray()
    .then((rounds) => holeScores(rounds, course, hole), () => null), [course, hole]);
  return <section className="yardage-panel hole-history">
    <h3>Your history</h3>
    {scores?.length ? <><dl><div><dt>Avg strokes</dt><dd>{(scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1)}</dd></div>
      <div><dt>Best</dt><dd>{Math.min(...scores)}</dd></div></dl><small>{scores.length} logged {scores.length === 1 ? "score" : "scores"}</small></>
      : <p>{scores === undefined ? "Loading…" : scores === null ? "History unavailable" : "No scores on this hole"}</p>}
  </section>;
}

function NoteEditor({ courseId, hole }: { courseId: string; hole: number }) {
  const note = useLiveQuery(() => getCourseNote(courseId, hole).then((value) => value?.text ?? "", () => null), [courseId, hole]);
  const [draft, setDraft] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  async function save(event: FormEvent) {
    event.preventDefault();
    if (draft === undefined || saving) return;
    setSaving(true);
    setFeedback("");
    try {
      await saveCourseNote(courseId, hole, draft);
      setFeedback("Note saved");
    } catch { setFeedback("Could not save note"); }
    finally { setSaving(false); }
  }
  return <form className="yardage-note form-stack" onSubmit={(event) => void save(event)}>
    <label className="field"><span>Private note</span><textarea maxLength={maxCourseNote} rows={2} value={draft ?? note ?? ""} disabled={note == null || saving} onChange={(event) => { setDraft(event.target.value); setFeedback(""); }} /></label>
    <div className="yardage-actions"><button className="button button--secondary" disabled={draft === undefined || saving}>Save note</button><small role="status">{note === null ? "Notes unavailable" : feedback}</small></div>
  </form>;
}

function CourseBrief({ courseId }: { courseId: string }) {
  const { ai, enabled, paused } = useIntelligence();
  const [cloud, setCloud] = useState(false);
  const [result, setResult] = useState<AiResult<string[]>>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (paused) setResult(undefined);
  }, [paused]);
  async function prepare() {
    if (paused || busy) return;
    setBusy(true);
    setError(false);
    setResult(undefined);
    try { setResult(await ai.courseBrief(courseId, { allowCloudText: enabled && cloud })); }
    catch { setError(true); }
    finally { setBusy(false); }
  }
  return <details className="yardage-brief"><summary>Pre-round brief</summary>
    {paused ? <p>Paused in tournament mode</p> : <>
      {enabled && <label><input type="checkbox" checked={cloud} onChange={(event) => setCloud(event.target.checked)} /> Share notes with AI</label>}
      <button type="button" className="button button--secondary" disabled={busy} onClick={() => void prepare()}>{busy ? "Preparing…" : "Prepare brief"}</button>
      <div role="status">{error ? "Brief unavailable" : result?.state === "empty" ? "No notes or rounds yet" : result?.value?.map((line) => <p key={line}>{line}</p>)}</div>
    </>}
  </details>;
}
