import { useCourses } from "../../data/hooks";
import { Button, EmptyState, InsetGroup, Skeleton } from "../ui/primitives";

export function Courses({ onRecord }: { onRecord: () => void }) {
  const courses = useCourses();
  return <div className="page-content">
    <div className="page-heading"><h1>Courses</h1></div>
    {courses === undefined ? <Skeleton label="Loading courses" /> : courses.length ? <InsetGroup label="Saved courses">
      {courses.map((item) => <div className="pin-row" key={item.id}><span className="pin-row__copy"><strong>{item.name}</strong>
        <small>{[item.location, ...item.tees.map((tee) => tee.name)].filter(Boolean).join(" · ") || "No tees saved"}</small></span></div>)}
    </InsetGroup> : <EmptyState title="No saved courses" action={<Button onClick={onRecord}>Record a round</Button>}>Courses are saved when you start a round.</EmptyState>}
  </div>;
}
