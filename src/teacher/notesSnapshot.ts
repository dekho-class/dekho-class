import type { Lesson, Step } from "../shared/contract";
import type { Outline } from "../shared/school";
import { passages, type Passage } from "./classRecord";
import type { TeacherState } from "./controller";

type Source = Pick<TeacherState, "lesson" | "seen" | "record" | "draft" | "queue" | "missed">;
export type NotesSnapshot = {
  lesson: Lesson;
  exportedAt: string;
  privateCopy: boolean;
  pending: { said: string; image?: string }[];
  soFar?: true;      // downloaded while the lesson was still on
  outline?: Outline; // title, summary, key words, headings and what each drawing shows. Not there: the notes are the lesson alone
};

export const SPOKEN = "spoken-"; // the id of a passage of the notes that is no step of the lesson
const spoken = (said: string, n: number): Step => ({ id: `${SPOKEN}${n}`, said, scene: null, madeBy: "hand", approved: true, savedFixes: {} });

// Only the spaces: one between words, and none before a full stop or a comma.
export const tidy = (s: string) => s.replace(/\s+/g, " ").replace(/ (?=[۔،؟])/g, "").trim();

// Chrome ends a sentence at every pause, and the record then puts a full stop there. The stop is taken out again where
// the words show that the sentence goes on: a word that cannot be the last one, or a word that cannot be the first.
// No word is changed, added or moved.
const GOES_ON = /(?:^|\s)(?:اور|کر|کے|کہ|کو|سے|نے|یا|لیکن|مگر|کیونکہ|اگر|جب|the|an?|and|or|but|because|if|my|our|your|their)$/i;
const FOLLOWS = /^(?:ہے|ہیں|تھا|تھی|تھے|گا|گی|گے|کا|کی|کے|کو|نے|سے)(?=[\s۔؟]|$)/;
export function joinCut(text: string): string {
  const out: string[] = [];
  for (const sentence of tidy(text).split(/(?<=[۔.])\s/)) {
    const last = out.at(-1), open = last?.replace(/[۔.]$/, "");
    if (last && open !== last && (GOES_ON.test(open!) || FOLLOWS.test(sentence))) out[out.length - 1] = `${open} ${sentence}`;
    else out.push(sentence);
  }
  return out.join(" ");
}
// Passages one after the other are read together: five sentences are one passage, and a cut can be between two of them.
export function mended(list: Passage[]): Passage[] {
  const out: Passage[] = [];
  for (const x of list) {
    const last = out.at(-1);
    if (!("text" in x)) { out.push(x); continue; }
    if (last && "text" in last) {
      const [end, ...rest] = x.text.split(/(?<=[۔.])\s/), both = joinCut(`${last.text} ${end}`);
      if (both !== `${joinCut(last.text)} ${tidy(end)}`) { // the first sentence here is the end of the one before
        last.text = both;
        if (rest.length) out.push({ text: joinCut(rest.join(" ")) });
        continue;
      }
    }
    out.push({ text: joinCut(x.text) });
  }
  return out;
}

// What /api/outline is told about one step: the words, and what its drawing shows. A picture of the teacher's own has no
// parts: the AI cannot see it.
export function forOutline({ id, said, scene, image }: Pick<Step, "id" | "said" | "scene" | "image">) {
  if (!scene && !image) return { id, said };
  const name = (part: string) => { const n = scene!.items.findIndex(x => x.id === part); return n < 0 ? "?" : `${scene!.items[n].label} (${n + 1})`; };
  return { id, said, drawing: {
    parts: scene?.items.map((x, n) => `${x.label} (${n + 1})${x.move === "none" ? "" : `, moves: ${x.move}`}`) ?? [],
    arrows: scene?.arrows.map(a => `${name(a.from)} -> ${name(a.to)}`) ?? [],
  } };
}

export const askOutline = ({ title, lang, level, steps }: Lesson) => ({ title, lang: lang ?? "ur" as const, ...(level ? { level } : {}), steps: steps.map(forOutline) });

const usable = (s: Pick<Step, "said" | "scene" | "image">) => !!(s.said.trim() || s.scene || s.image);

export function notesAvailable(s: Source) {
  const shared = !!classNotes(s);
  const privateCopy = shared || s.lesson.steps.some(usable) || !!s.draft?.said.trim() || !!s.draft?.image
    || s.queue.some(line => line.trim()) || s.missed.some(line => line.said.trim());
  return { shared, privateCopy };
}

// Project only released content. Never send the stored lesson, saved interventions,
// examples or draft queue to a board, even when the board shares the same browser.
export function classNotes(s: Source): NotesSnapshot | null {
  const byId = new Map(s.lesson.steps.map(step => [step.id, step]));
  const steps: Step[] = [];
  const inRecord = mended(passages(s.record)), known = new Set(inRecord.flatMap(x => "step" in x ? [x.step] : []));
  for (const x of [...inRecord, ...s.seen.filter((id, i) => !known.has(id) && s.seen.indexOf(id) === i).map(step => ({ step }))]) {
    if ("text" in x) { // spoken to the class, with no drawing
      steps.push(spoken(x.text, steps.length));
      continue;
    }
    const { step: id } = x, step = byId.get(id);
    if (!step || !usable(step)) continue;
    const { said, scene, image, madeBy } = step;
    steps.push({ id, said: tidy(said), scene, image, madeBy, approved: true, savedFixes: {} });
  }
  if (!steps.length) return null;
  const { schemaVersion, id, title, lang, subject, level } = s.lesson;
  return structuredClone({
    lesson: { schemaVersion, id, title, lang, subject, level, steps, examples: [], moments: [] },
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
  // The whole lesson in its own order. Words with no drawing go before the step that was shown after them.
  const said = mended(passages(s.record)), before = new Map<string, string[]>();
  let texts: string[] = [];
  for (const x of said) {
    if ("text" in x) texts.push(x.text);
    else if (s.lesson.steps.some(step => step.id === x.step)) { before.set(x.step, texts); texts = []; }
  }
  const steps: Step[] = [];
  for (const step of s.lesson.steps.filter(usable)) {
    for (const text of before.get(step.id) ?? []) steps.push(spoken(text, steps.length));
    steps.push({ ...step, said: tidy(step.said) });
  }
  for (const text of texts) steps.push(spoken(text, steps.length));
  // A sentence that is in the text already is not printed again as a draft.
  const plain = (text: string) => text.replace(/[۔؟.!?،,]/g, " ").replace(/\s+/g, " ").trim();
  const printed = said.flatMap(x => "text" in x ? [plain(x.text)] : []).join(" ");
  for (let i = pending.length - 1; i >= 0; i--) if (!pending[i].image && printed.includes(plain(pending[i].said))) pending.splice(i, 1);
  if (!steps.length && !pending.length) return null;
  return structuredClone({
    lesson: { ...s.lesson, steps }, exportedAt: new Date().toISOString(), privateCopy: true, pending,
  });
}

export function notesName(snapshot: NotesSnapshot) {
  const date = new Date(snapshot.exportedAt);
  const stamp = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString()
    .slice(0, 19).replace("T", "_").replaceAll(":", "-");
  const { id, title } = snapshot.lesson; // a lesson the teacher started is found by its name
  const name = id.startsWith("lesson-") ? title.replace(/[^\p{L}\p{M}\p{N} _-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60) || id : id;
  return `${name}-${snapshot.privateCopy ? "private-" : ""}notes_${stamp}.docx`;
}
