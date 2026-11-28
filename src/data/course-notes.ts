import { db } from "./database";

export const maxCourseNote = 240;
export const courseNoteId = (courseId: string, hole: number) => `${courseId}:${hole}`;
export const getCourseNote = (courseId: string, hole: number) => db.courseHoleNotes.get(courseNoteId(courseId, hole));

export async function saveCourseNote(courseId: string, hole: number, value: string) {
  if (!courseId || !Number.isInteger(hole) || hole < 1 || hole > 18) throw new Error("Invalid hole");
  const text = value.trim();
  if (text.length > maxCourseNote) throw new Error("Note too long");
  const id = courseNoteId(courseId, hole);
  if (text) await db.courseHoleNotes.put({ id, courseId, hole, text });
  else await db.courseHoleNotes.delete(id);
}
