import { useSyncExternalStore } from "react";
import { Outline, type Taught } from "../shared/school";
import { getState, key, openSaved, set, startLesson, subscribe, toggleMic } from "./controller";
import { classNotes, type NotesSnapshot } from "./notesSnapshot";
import { allHelp, forgetHelp, whenHelped } from "./lecture";
import { tellRoom } from "./room";
import { change } from "./schoolStore";

// One lesson in front of one class, from "Start lesson" to "End lesson". What the class was given is saved on this
// laptop every few seconds, so nothing is lost when the browser or the laptop stops.
export type Lecture = Pick<Taught, "id" | "startedAt" | "subject" | "level">;
const KEY = "dekho-lecture";
let lecture: Lecture | null = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { return null; } })(); // a refresh goes on with the same lesson
type Saving = "saved" | "saving" | "failed" | "outline" | null;
let saving: Saving = null;
let view: { lecture: Lecture | null; saving: Saving } = { lecture, saving };
const subs = new Set<() => void>();
const tell = () => { view = { lecture, saving }; subs.forEach(f => f()); };
export const useLecture = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, () => view);
const keep = (l: Lecture | null) => { lecture = l; try { l ? localStorage.setItem(KEY, JSON.stringify(l)) : localStorage.removeItem(KEY); } catch { /* this page still has it */ } tell(); };

// ---- start, save, end ----
export async function begin(o: { from: string; title: string; lang: "ur" | "en"; subject?: string; level?: string }) {
  const about = { subject: o.subject, level: o.level };
  if (o.from === "new") await startLesson(o.title, o.lang, about);
  else { await openSaved(o.from, true); set({ lesson: { ...getState().lesson, ...about } }); }
  forgetHelp();
  saving = null;
  keep({ id: crypto.randomUUID(), startedAt: new Date().toISOString(), ...about });
}
// The class network. The room is opened again by itself when the server was restarted.
export const openDoor = () => {
  const { title, subject, level } = getState().lesson;
  if (lecture) tellRoom({ t: "start", about: { title, ...(subject ? { subject } : {}), ...(level ? { level } : {}) } });
};

async function save(l: Lecture, snapshot: NotesSnapshot, endedAt?: string) {
  const { lesson } = snapshot;
  const taught: Taught = { ...l, endedAt, lessonId: lesson.id, title: lesson.title, drawings: lesson.steps.filter(s => s.scene || s.image).length, sentences: lesson.steps.length };
  saving = "saving"; tell();
  const failed = await change("/lesson", "PUT", { taught, snapshot, helped: allHelp() });
  saving = failed ? "failed" : "saved"; tell();
  return !failed;
}
let timer: ReturnType<typeof setTimeout> | undefined;
function later() {
  if (!lecture || timer) return; // not started again by each new sentence: a teacher who never pauses is saved too
  timer = setTimeout(() => { timer = undefined; const snapshot = classNotes(getState()); if (lecture && snapshot) void save(lecture, snapshot); }, 2000);
}
whenHelped(later);
let last = { record: getState().record, lesson: getState().lesson };
subscribe(() => { const { record, lesson } = getState(); if (record !== last.record || lesson !== last.lesson) { last = { record, lesson }; later(); } });

export async function end() {
  if (!lecture) return;
  const mine = lecture;
  if (getState().running) key("t");
  if (getState().mic) { toggleMic(); await new Promise(r => setTimeout(r, 700)); } // the last words still arrive
  clearTimeout(timer);
  timer = undefined;
  const snapshot = classNotes(getState()), endedAt = new Date().toISOString();
  if (snapshot) await save(mine, snapshot, endedAt);
  tellRoom({ t: "end" }); // the students get their notes now
  keep(null);
  if (!snapshot || !getState().health?.hasKey) return;
  // The title, the summary and the key words come a little later. Without them the notes are complete, only plainer.
  saving = "outline"; tell();
  try {
    const { title, lang, level, steps } = snapshot.lesson as typeof snapshot.lesson & { level?: string };
    const r = await fetch("/api/outline", { method: "POST", headers: { "content-type": "application/json" }, signal: AbortSignal.timeout(40_000),
      body: JSON.stringify({ title, lang: lang ?? "ur", level: level ?? mine.level, steps: steps.map(({ id, said }) => ({ id, said })) }) });
    if (!r.ok) throw new Error();
    await save(mine, { ...snapshot, outline: Outline.parse(await r.json()) } as NotesSnapshot, endedAt);
  } catch { saving = null; tell(); }
}
