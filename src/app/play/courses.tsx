import { useMemo, useState } from "react";
import { useCourses, useRounds } from "../../data/hooks";
import { holePatterns } from "../../stats/explorer";
import { Button, EmptyState, InsetGroup, Skeleton } from "../ui/primitives";
import { CourseMemory } from "../viz";
import { Selector } from "../viz/instrument";

export function Courses({ onRecord }: { onRecord: () => void }) {
  const courses = useCourses();
  const rounds = useRounds();
  const layouts = useMemo(() => holePatterns((rounds ?? []).filter(({ status }) => status === "complete")), [rounds]);
  const [layoutKey, setLayout] = useState("");
  const layout = layouts.find(({ key }) => key === layoutKey) ?? layouts[0];
  return <div className="page-content">
    <div className="page-heading"><h1>Courses</h1></div>
    <a className="button button--secondary" href="#yardage">Yardage books</a>
    {courses === undefined ? <Skeleton label="Loading courses" /> : courses.length ? <InsetGroup label="Saved courses">
      {courses.map((item) => <div className="pin-row" key={item.id}><span className="pin-row__copy"><strong>{item.name}</strong>
        <small>{[item.location, ...item.tees.map((tee) => tee.name)].filter(Boolean).join(" · ") || "No tees saved"}</small></span></div>)}
    </InsetGroup> : !layout && <EmptyState title="No saved courses" action={<Button onClick={onRecord}>Record a round</Button>}>Start a round to save a course.</EmptyState>}
    {layout && <section className="viz-instrument" aria-labelledby="courses-memory">
      <header><h2 id="courses-memory">Course memory</h2><p>{layout.roundCount} rounds</p></header>
      <Selector label="Course layout" value={layout.key} onChange={setLayout} options={layouts.map(({ key, record }) =>
        [key, `${record.courseName} · ${record.teeName} · ${record.holeCount} holes`])} />
      <CourseMemory key={layout.key} layout={layout} />
    </section>}
  </div>;
}
