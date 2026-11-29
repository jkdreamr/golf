import type { Round } from "../../domain/types";
import { golfYearForDate } from "./golf-year-data";
import { ShareImage } from "./share-image";

export function passportCourses(rounds: readonly Round[], year?: number) {
  const courses = new Map<string, { name: string; visits: number }>();
  for (const round of rounds) {
    if (round.status !== "complete" || (year !== undefined && golfYearForDate(round.startedAt) !== year)) continue;
    const name = round.courseName.trim();
    if (!name) continue;
    const key = round.catalogCourseId ? `catalog:${round.catalogCourseId}` : round.courseId
      ? `saved:${round.courseId}` : `name:${name.toLowerCase()}`;
    const existing = courses.get(key);
    if (existing) existing.visits += 1;
    else courses.set(key, { name, visits: 1 });
  }
  return [...courses.values()].sort((a, b) => b.visits - a.visits || a.name.localeCompare(b.name));
}

function shortName(name: string, limit: number) {
  const letters = Array.from(name);
  return letters.length > limit ? letters.slice(0, limit - 1).join("") + "…" : name;
}

export function CoursePassport({ rounds, year }: { rounds: readonly Round[]; year: number }) {
  const courses = passportCourses(rounds, year);
  const visits = courses.reduce((total, course) => total + course.visits, 0);
  if (!courses.length) return null;
  const visible = courses.slice(0, 6);
  const height = 328 + (visible.length - 1) * 41;
  return <ShareImage title="Course Passport" filename="pin-course-passport.png" height={height}
    fields={[{ id: "courses", label: "Course Names" }]}>
    {(included) => <g fill="#19372d">
      <text x="32" y="145" fontSize="54" fontWeight="650">{courses.length}</text>
      <text x="32" y="173" fontSize="18">{courses.length === 1 ? "Course" : "Courses"}</text>
      <text x="508" y="145" textAnchor="end" fontSize="54" fontWeight="650">{visits}</text>
      <text x="508" y="173" textAnchor="end" fontSize="18">{visits === 1 ? "Completed Round" : "Completed Rounds"}</text>
      {visible.map(({ name, visits }, index) => {
        const y = 216 + index * 41;
        return <g key={index} transform={`translate(32 ${y})`}>
          <path d="M0 17H476" stroke="#b4b7a8" />
          <path d={`M0 17H${476 * visits / visible[0].visits}`} stroke="#557565" strokeWidth="2" />
          <text y="0" fontSize="18" fontWeight="600">{included.has("courses") ? shortName(name, 31) : `Course ${index + 1}`}</text>
          <text x="476" y="0" textAnchor="end" fontSize="18">{visits}</text>
        </g>;
      })}
      <path d={`M32 ${height - 64}H508`} stroke="#6c776c" />
      <text x="32" y={height - 30} fontSize="19">{courses.length > visible.length ? "Six Most Played Courses" : "Completed Rounds by Course"}</text>
      <text x="508" y={height - 30} textAnchor="end" fontSize="19">{year}</text>
    </g>}
  </ShareImage>;
}
