import { Lesson } from "../shared/contract";
import water from "../../lessons/water-cycle.json";
import test from "../../lessons/test-lesson.json";

// The original lesson files, as written by hand. "Load clean lesson" always starts from these.
const FILES: Record<string, unknown> = { "water-cycle": water, "test-lesson": test };
export const LESSON_IDS = Object.keys(FILES);
export const cleanLesson = (id: string): Lesson => Lesson.parse(FILES[id] ?? water);
