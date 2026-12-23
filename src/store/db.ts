import { openDB, type IDBPDatabase } from "idb";
import { Lesson, type Moment } from "../shared/contract";
import { cleanLesson } from "./lessons";

// Everything is kept on this laptop, in the browser's IndexedDB. Nothing is sent anywhere.
// lessons: the working copy of each lesson, with new steps, saved fixes and memory.
// results: every finished moment. "Load clean lesson" never clears it, and /impact reads only this.
let opened: Promise<IDBPDatabase> | undefined;
const db = () => (opened ??= openDB("dekho", 1, {
  upgrade(d) {
    d.createObjectStore("lessons", { keyPath: "id" });
    d.createObjectStore("results", { keyPath: "id" });
  },
}));

export async function openLesson(id: string): Promise<Lesson> {
  const saved = Lesson.safeParse(await (await db()).get("lessons", id));
  return saved.success ? saved.data : cleanLesson(id);
}
export const saveLesson = async (lesson: Lesson) => { await (await db()).put("lessons", lesson); };
export const saveResult = async (moment: Moment) => { await (await db()).put("results", moment); };
export const allResults = async (): Promise<Moment[]> => (await db()).getAll("results");
