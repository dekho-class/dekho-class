import { PICTURES } from "../drawing/pictures";
import { Lesson } from "../shared/contract";
import water from "../../lessons/water-cycle.json";
import test from "../../lessons/test-lesson.json";

// The original lesson files, as written by hand. "Load clean lesson" always starts from these.
// "live" starts empty: it is filled by the sentences the teacher says or types.
const FILES: Record<string, unknown> = {
  "water-cycle": water,
  "test-lesson": test,
  live: { schemaVersion: 1, id: "live", title: "نیا سبق", steps: [] },
};
export const LESSON_IDS = Object.keys(FILES);
export const cleanLesson = (id: string): Lesson => Lesson.parse(FILES[id] ?? water);

// A file made by "Download lesson", perhaps on another laptop. Returns the reason when it cannot be used here.
export function readLessonFile(text: string): Lesson | string {
  let data: unknown;
  try { data = JSON.parse(text); } catch { return "This file is not a lesson file."; }
  const got = Lesson.safeParse(data);
  if (!got.success) return "This file is not a lesson file.";
  if (!LESSON_IDS.includes(got.data.id)) return `This app has no lesson called "${got.data.id}".`;
  // Every picture named anywhere in the file: steps, saved fixes and examples.
  const missing = [...JSON.stringify(got.data).matchAll(/"pic":"([^"]*)"/g)].map(m => m[1]).find(p => !(p in PICTURES));
  if (missing) return `This lesson needs the picture "${missing}", which this app does not have.`;
  return got.data;
}
