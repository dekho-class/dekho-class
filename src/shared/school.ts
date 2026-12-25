import { z } from "zod";

// The school on this laptop: the teacher's classes, the students' accounts, and every lesson that was taught.
// It is kept by the small server in server/.data, and nowhere else.
// An Urdu keyboard types ۴۰۱ where an English one types 401. Both mean the same roll number and the same PIN.
export const digits = (s: string) => s.replace(/[۰-۹٠-٩]/g, d => String(d.charCodeAt(0) & 15));
const line = z.string().trim().min(1).max(40);
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const ClassForm = z.object({
  id: z.string().max(40).optional(), // not there: a new class
  subject: line, level: line,        // "Science", "Class 4"
  days: z.array(z.number().int().min(0).max(6)).min(1, "Choose at least one day."), // 0 is Sunday
  from: clock, to: clock,
}).refine(c => c.from < c.to, "The class must end after it starts.");
export type SchoolClass = z.infer<typeof ClassForm> & { id: string };

export const PupilForm = z.object({
  roll: z.string().trim().transform(digits).pipe(z.string().regex(/^[A-Za-z0-9-]{1,12}$/, "A roll number has letters and numbers only.")),
  name: line, level: line,
  pin: z.string().trim().transform(digits).pipe(z.string().regex(/^\d{4}$/, "A PIN is 4 numbers.")),
});
export type Pupil = { id: string; roll: string; name: string; level: string };

// A sign of one class's own: a hand held still, and what it means there. The teacher adds it, with a student in front of
// the camera. takes: the hand as numbers, three times (src/hands/signs.ts). look: 21 points, to draw it. Never a picture.
const n = z.number().min(-20).max(20);
export const SignForm = z.object({
  level: line, means: z.string().trim().min(1).max(60),
  takes: z.array(z.array(n).length(66)).length(3), look: z.array(n).length(42),
  shape: z.string().max(20).optional(), // the ready-made hand shape that looks the same: in this class it has the class's own meaning
});
export type Sign = z.infer<typeof SignForm> & { id: string };
export const MOST_SIGNS = 12; // in one class. With more, two of them look too much alike

// One lesson that was taught. Its notes are in a file of their own.
export const Taught = z.object({
  id: z.string().regex(/^[\w-]{8,60}$/),
  lessonId: z.string().max(80), title: z.string().max(200),
  subject: z.string().max(40).optional(), level: z.string().max(40).optional(),
  startedAt: z.string().max(40), endedAt: z.string().max(40).optional(),
  drawings: z.number().int().nonnegative(), sentences: z.number().int().nonnegative(),
});
export type Taught = z.infer<typeof Taught>;
export type School = { classes: SchoolClass[]; pupils: Pupil[]; lessons: Taught[]; signs: Sign[] };
export type Live = { title: string; subject?: string; level?: string };
export type Me = { name: string; roll: string; level: string; live: Live | null; lessons: Taught[] };

// A title, a short summary, the key words, the headings and a short explanation of each drawing: one AI call when the
// lesson ends (/api/outline).
export const Outline = z.object({
  title: z.string(), summary: z.string(),
  words: z.array(z.object({ word: z.string(), meaning: z.string() })),
  headings: z.array(z.object({ before: z.string(), text: z.string() })), // before: the id of the step it stands above
  explain: z.array(z.object({ step: z.string(), text: z.string() })).optional(), // not in notes that were saved before
});
export type Outline = z.infer<typeof Outline>;

const plain = (s: string) => s.replace(/[۔؟.!?،,"'“”]/g, " ").replace(/\s+/g, " ").trim();
// A student's own copy of the notes: a sentence they did not understand is replaced by the explanation that helped them.
export function personal<S extends { said: string }>(steps: S[], help: Record<string, string>): (S & { helped?: true })[] {
  const out: (S & { helped?: true })[] = steps.map(s => ({ ...s }));
  for (const [original, simple] of Object.entries(help)) {
    const want = plain(original).split(" ").filter(Boolean);
    if (!want.length) continue;
    // The sentence that holds most of the marked words. The notes may have cleaned it, so it need not be the same letter by letter.
    let best = { score: 0, step: -1, at: -1 };
    const cut = out.map(s => s.said.split(/(?<=[۔؟.!?])\s+/));
    cut.forEach((sentences, step) => sentences.forEach((sentence, at) => {
      const has = new Set(plain(sentence).split(" "));
      const score = want.filter(w => has.has(w)).length / want.length + (plain(sentence).includes(want.join(" ")) ? 1 : 0);
      if (score > best.score) best = { score, step, at };
    }));
    if (best.score < 0.6) continue;
    cut[best.step][best.at] = simple;
    out[best.step] = { ...out[best.step], said: cut[best.step].join(" "), helped: true };
  }
  return out;
}
