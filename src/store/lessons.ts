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
