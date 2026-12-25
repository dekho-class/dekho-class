import { z } from "zod";
import { Outline } from "../src/shared/school.ts";
import { askJson } from "./model.ts";

// What the notes need besides the lesson itself: a title, a short summary, the key words, the headings, and a short
// explanation of each drawing. One AI call when a lesson ends. Without it the notes are complete, only plainer.

export const OutlineRequest = z.object({
  title: z.string().max(200),
  level: z.string().max(40).optional(), // for example "Class 4"
  lang: z.enum(["ur", "en"]),
  steps: z.array(z.object({
    id: z.string().max(100), said: z.string().max(20_000),
    drawing: z.object({ parts: z.array(z.string().max(200)).max(10), arrows: z.array(z.string().max(400)).max(10) }).optional(), // not there: no drawing
  })).min(1).max(1000)
    .refine(s => s.some(x => x.said.trim()), "There are no words to make an outline from")
    .refine(s => s.reduce((n, x) => n + x.said.length, 0) <= 200_000, "That is too long for one outline"),
});
export type OutlineRequest = z.infer<typeof OutlineRequest>;

// The answer must have every field. In the saved notes "explain" may be missing.
const Answer = Outline.required();

const WAIT_MS = 90_000; // no student waits for it, and a whole lesson takes longer than one sentence
const MAX = { sentences: 3, words: 8, explain: 4 };
const MANY = 40; // more drawings than this: one sentence for each, so that the answer is not cut off

export const OUTLINE_PROMPT = `You make the frame of the notes of one school lesson. The readers are deaf pupils in primary school.
You get the lesson's title, the class, and what the teacher said, step by step. Return JSON only, matching the schema.

Use only what the steps and their drawings say. Add no new fact, no example and no number of your own. Keep every "not".
Everything you write must be true. In a food chain, energy goes from the one that is eaten to the one that eats it.
The steps are speech that a computer wrote down, so a sentence can be cut off or have a word that was heard wrong. A
step that is cut off or makes no sense gets no explain and is not used for the rest. Never write that something is
unfinished or unclear, and never write about the teacher.
Write everything in the language of the lesson (ur: Urdu in Urdu script, en: English), in short and easy words.

- title: what the lesson was about, 6 words at most. Keep the given title when it already says that.
- summary: the main idea, in 3 short sentences at most.
- words: the words a pupil must know to follow this lesson, 8 at most. Copy each word exactly as a step has it.
  meaning: what the word means in this lesson, 12 simple words at most. Leave out a word that the steps do not make clear.
- headings: one above each new part of the lesson, 5 words at most. before is the id of the first step of that part,
  copied exactly. A lesson of 1 to 3 steps needs one heading. Never one heading for each step.
- explain: one for each step that has a drawing and a sentence that makes sense, and none for the others. step is its id, copied exactly. The reader is
  8 to 10 years old, looks at the drawing and has no one to ask. Write LENGTH.
  Say what the drawing shows: name each part with its number, as in "sun (1)", and what each arrow or movement means.
  Then say what happens and why, as far as this step and the steps around it tell. Do not only repeat the teacher's
  sentence. You may say in everyday words what a part is. An arrow shows direction: never write the word "arrow" alone,
  say what goes where. An arrow shows only what this step's own sentence says: never make another fact out of it. When
  a drawing does not fit its sentence, explain the sentence and say nothing about the arrow. A drawing with no parts is the teacher's own picture, which you cannot see: explain the sentence
  and say nothing about how the picture looks.`;
const LENGTH = { few: "2 to 4 short sentences, 45 words at most", many: "1 short sentence, 20 words at most" };

const plain = (s: string) => ` ${s.replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim().toLowerCase()} `;

const sentences = (s: string, most: number) => s.trim().split(/(?<=[۔؟.!?])\s+/).slice(0, most).join(" "); // a dot inside 3.5 ends nothing

// The model is asked for these limits, and code makes sure of them.
export function tidyOutline(got: Outline, asked: OutlineRequest): Outline {
  const order = new Map(asked.steps.map((s, i) => [s.id, i]));
  const drawn = new Set(asked.steps.filter(s => s.drawing).map(s => s.id));
  const said = plain(asked.steps.map(s => s.said).join(" "));
  const once = new Set<string>();
  const first = (key: string) => !once.has(key) && !!once.add(key);
  return {
    title: got.title.trim() || asked.title,
    summary: sentences(got.summary, MAX.sentences),
    words: got.words.map(w => ({ word: w.word.trim(), meaning: w.meaning.trim() }))
      .filter(w => w.word && w.meaning && said.includes(plain(w.word)) && first(`word ${plain(w.word)}`)) // a word nobody said is not of this lesson
      .slice(0, MAX.words),
    headings: got.headings.map(h => ({ before: h.before, text: h.text.trim() }))
      .filter(h => h.text && order.has(h.before) && first(`step ${h.before}`))
      .sort((a, b) => order.get(a.before)! - order.get(b.before)!),
    explain: (got.explain ?? []).map(x => ({ step: x.step, text: sentences(x.text, MAX.explain) }))
      .filter(x => x.text && drawn.has(x.step) && first(`explain ${x.step}`)),
  };
}

export async function outline(asked: OutlineRequest): Promise<Outline> {
  const steps = asked.steps.filter(s => s.said.trim() || s.drawing?.parts.length);
  const prompt = OUTLINE_PROMPT.replace("LENGTH", steps.filter(s => s.drawing).length > MANY ? LENGTH.many : LENGTH.few);
  const text = await askJson(prompt, JSON.stringify({ ...asked, steps }), Answer, WAIT_MS);
  return tidyOutline(Outline.parse(JSON.parse(text)), asked);
}
