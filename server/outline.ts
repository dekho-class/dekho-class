import { z } from "zod";
import { askJson } from "./model.ts";

// What the notes need besides the lesson itself: a title, a short summary, the key words and the headings.
// One AI call when a lesson ends. Without it the notes are complete, only plainer.
export const Outline = z.object({
  title: z.string(),
  summary: z.string(),
  words: z.array(z.object({ word: z.string(), meaning: z.string() })),
  headings: z.array(z.object({ before: z.string(), text: z.string() })), // before: the id of the step it stands above
});
export type Outline = z.infer<typeof Outline>;

export const OutlineRequest = z.object({
  title: z.string().max(200),
  level: z.string().max(40).optional(), // for example "Class 4"
  lang: z.enum(["ur", "en"]),
  steps: z.array(z.object({ id: z.string().max(100), said: z.string().max(20_000) })).min(1).max(1000)
    .refine(s => s.some(x => x.said.trim()), "There are no words to make an outline from")
    .refine(s => s.reduce((n, x) => n + x.said.length, 0) <= 200_000, "That is too long for one outline"),
});
export type OutlineRequest = z.infer<typeof OutlineRequest>;

const WAIT_MS = 30_000; // no student waits for it, and a whole lesson takes longer than one sentence
const MAX = { sentences: 3, words: 8 };

export const OUTLINE_PROMPT = `You make the frame of the notes of one school lesson. The readers are deaf pupils in primary school.
You get the lesson's title, the class, and what the teacher said, step by step. Return JSON only, matching the schema.

Use only what the steps say. Add no fact, no example and no number of your own. Keep every "not".
Write everything in the language of the lesson (ur: Urdu in Urdu script, en: English), in short and easy words.

- title: what the lesson was about, 6 words at most. Keep the given title when it already says that.
- summary: the main idea, in 3 short sentences at most.
- words: the words a pupil must know to follow this lesson, 8 at most. Copy each word exactly as a step has it.
  meaning: what the word means in this lesson, 12 simple words at most. Leave out a word that the steps do not make clear.
- headings: one above each new part of the lesson, 5 words at most. before is the id of the first step of that part,
  copied exactly. A lesson of 1 to 3 steps needs one heading. Never one heading for each step.`;

const plain = (s: string) => ` ${s.replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim().toLowerCase()} `;

// The model is asked for these limits, and code makes sure of them.
export function tidyOutline(got: Outline, asked: OutlineRequest): Outline {
  const order = new Map(asked.steps.map((s, i) => [s.id, i]));
  const said = plain(asked.steps.map(s => s.said).join(" "));
  const once = new Set<string>();
  const first = (key: string) => !once.has(key) && !!once.add(key);
  return {
    title: got.title.trim() || asked.title,
    // A dot inside a number, such as 3.5, does not end a sentence.
    summary: got.summary.trim().split(/(?<=[۔؟.!?])\s+/).slice(0, MAX.sentences).join(" "),
    words: got.words.map(w => ({ word: w.word.trim(), meaning: w.meaning.trim() }))
      .filter(w => w.word && w.meaning && said.includes(plain(w.word)) && first(`word ${plain(w.word)}`)) // a word nobody said is not of this lesson
      .slice(0, MAX.words),
    headings: got.headings.map(h => ({ before: h.before, text: h.text.trim() }))
      .filter(h => h.text && order.has(h.before) && first(`step ${h.before}`))
      .sort((a, b) => order.get(a.before)! - order.get(b.before)!),
  };
}

export async function outline(asked: OutlineRequest): Promise<Outline> {
  const text = await askJson(OUTLINE_PROMPT, JSON.stringify({ ...asked, steps: asked.steps.filter(s => s.said.trim()) }), Outline, WAIT_MS);
  return tidyOutline(Outline.parse(JSON.parse(text)), asked);
}
