import type { Lesson, Step } from "../shared/contract";
import type { TeacherState } from "./controller";

type Source = Pick<TeacherState, "lesson" | "seen" | "draft" | "queue" | "missed">;
export type NotesSnapshot = {
  lesson: Lesson;
  exportedAt: string;
  privateCopy: boolean;
  pending: { said: string; image?: string }[];
};

const usable = (s: Pick<Step, "said" | "scene" | "image">) => !!(s.said.trim() || s.scene || s.image);

export function notesAvailable(s: Source) {
  const shown = new Set(s.seen);
  const shared = s.lesson.steps.some(step => shown.has(step.id) && usable(step));
  const privateCopy = shared || s.lesson.steps.some(usable) || !!s.draft?.said.trim() || !!s.draft?.image
    || s.queue.some(line => line.trim()) || s.missed.some(line => line.said.trim());
  return { shared, privateCopy };
}

// Project only released content. Never send the stored lesson, saved interventions,
// examples or draft queue to a board, even when the board shares the same browser.
export function classNotes(s: Source): NotesSnapshot | null {
  const byId = new Map(s.lesson.steps.map(step => [step.id, step]));
  const steps: Step[] = [];
  for (const id of new Set(s.seen)) {
    const step = byId.get(id);
    if (!step || !usable(step)) continue;
    const { said, scene, image, madeBy } = step;
    steps.push({ id, said, scene, image, madeBy, approved: true, savedFixes: {} });
  }
  if (!steps.length) return null;
  const { schemaVersion, id, title } = s.lesson;
  return structuredClone({
    lesson: { schemaVersion, id, title, steps, examples: [], moments: [] },
    exportedAt: new Date().toISOString(), privateCopy: false, pending: [],
  });
}

// Only a deliberate teacher action can export unreleased material. Preserve the
// full prepared lesson and put speech still awaiting processing in an appendix.
export function teacherNotes(s: Source): NotesSnapshot | null {
  const pending: NotesSnapshot["pending"] = [];
  for (const { said } of s.missed) if (said.trim()) pending.push({ said });
  if (s.draft?.said.trim() || s.draft?.image) {
    pending.push({ said: s.draft.said, image: s.draft.image ?? undefined });
  }
  for (const said of s.queue) if (said.trim()) pending.push({ said });
  const steps = s.lesson.steps.filter(usable);
  if (!steps.length && !pending.length) return null;
  return structuredClone({
    lesson: { ...s.lesson, steps }, exportedAt: new Date().toISOString(), privateCopy: true, pending,
  });
}

export function notesName(snapshot: NotesSnapshot) {
  const date = new Date(snapshot.exportedAt);
  const stamp = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString()
    .slice(0, 19).replace("T", "_").replaceAll(":", "-");
  return `${snapshot.lesson.id}-${snapshot.privateCopy ? "private-" : ""}notes_${stamp}.docx`;
}
