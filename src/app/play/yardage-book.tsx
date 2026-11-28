import { useEffect, useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { courseData, getCatalog, getCoursePack, removeCoursePack, saveCoursePack, type CatalogCourse, type HoleMap, type SavedCoursePack } from "../../data/course-catalog";
import { getCourseNote, maxCourseNote, saveCourseNote } from "../../data/course-notes";
import { useIntelligence, type AiResult } from "../../intelligence/ai";
import { CourseAttribution, CourseSearch } from "./catalog-picker";

export function YardageBook({ courseId }: { courseId?: string }) {
  return <div className="page-content">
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
    <a className="yardage-control" href="#yardage">All yardage books</a>
    {!data || !hole ? <p role="status">{error || "Loading yardage book…"}</p> : <>
      <header className="page-heading"><h1>{data.course.name}</h1><p>Yardage book</p></header>
      <div className="yardage-actions yardage-control">
        <label className="field"><span>Hole</span><select value={number} onChange={(event) => setNumber(Number(event.target.value))}>
          {data.asset.pack.holes.map(({ number }) => <option key={number} value={number}>{number}</option>)}
        </select></label>
        <button className="button button--secondary" type="button" onClick={() => window.print()}>Print hole</button>
      </div>
      <HoleSheet hole={hole} pack={data.asset.pack} />
      <div className="yardage-actions yardage-control">
        <button className="button button--secondary" type="button" disabled={saved === undefined || saving} onClick={() => void togglePack()}>{saved ? "Remove offline pack" : "Save offline pack"}</button>
        <small>{Math.ceil(data.asset.bytes / 1024)} KB · {saved ? "Saved on device" : "Included with Pin"}</small>
      </div>
      {error && <p role="status" className="yardage-control">{error}</p>}
      <div className="yardage-control">
        <NoteEditor key={number} courseId={courseId} hole={number} />
        <CourseBrief courseId={courseId} />
      </div>
    </>}
  </article>;
}

export function HoleSheet({ hole, pack }: { hole: HoleMap; pack: SavedCoursePack["pack"] }) {
  return <figure className="hole-sheet">
    <figcaption><strong>Hole {hole.number}</strong>{hole.par !== null && <span>Par {hole.par}</span>}</figcaption>
    <svg viewBox="0 0 480 530" role="img" aria-label={`Mapped route for hole ${hole.number}`}>
      {hole.surfaces.map(({ type, d }, index) => <path key={index} className={`hole-map-${type}`} d={d} fillRule="evenodd" />)}
      <path className="hole-map-route" d={hole.route} />
      <circle className="hole-map-point" cx={hole.tee[0]} cy={hole.tee[1]} r="6" />
      <circle className="hole-map-point" cx={hole.target[0]} cy={hole.target[1]} r="6" />
    </svg>
    <p>Tee to green · mapped estimates</p>
    <dl>{["Front", "Center", "Back"].map((label, index) => <div key={label}><dt>{label}</dt><dd>{hole.distances[index] == null ? "—" : `${hole.distances[index]} yd`}</dd></div>)}</dl>
    <footer><CourseAttribution /> · <a href={pack.source}>Source map</a> · {pack.timestamp.slice(0, 10)}</footer>
  </figure>;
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
