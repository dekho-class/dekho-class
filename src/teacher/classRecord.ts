import { z } from "zod";
import { isUrdu } from "../shared/script";

// What this class was given, in order: every sentence that went out as a caption, and every step that was shown.
// The notes are made from it, so a sentence is in them also when its drawing failed or had no turn yet.
const Entry = z.union([
  z.object({ said: z.string() }),
  z.object({ step: z.string(), heard: z.string().optional() }), // heard: the spoken words this step was drawn from
  z.object({ skip: z.string() }),                               // classroom talk: in the captions, not in the notes
]);
export type Entry = z.infer<typeof Entry>;
export type Passage = { text: string } | { step: string };

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);

// The spoken stream with each step in the place of the words it was drawn from.
export function passages(record: Entry[]): Passage[] {
  const out: ({ words: string[] } | { step: string })[] = [];
  // Replaces the first place where these words were said. A drawing always comes after its words, so they are there already.
  const take = (heard: string, by?: { step: string }) => {
    const w = words(heard);
    if (!w.length) return false;
    for (const [n, node] of out.entries()) {
      if (!("words" in node)) continue;
      const at = node.words.findIndex((_, i) => w.every((x, k) => node.words[i + k] === x));
      if (at < 0) continue;
      out.splice(n, 1, ...[{ words: node.words.slice(0, at) }, ...(by ? [by] : []), { words: node.words.slice(at + w.length) }]
        .filter(x => "step" in x || x.words.length));
      return true;
    }
    return false;
  };
  for (const e of record) {
    if ("said" in e) out.push({ words: words(e.said) });
    else if ("skip" in e) take(e.skip);
    else if (!out.some(x => "step" in x && x.step === e.step) && !(e.heard && take(e.heard, { step: e.step }))) out.push({ step: e.step });
  }
  // Sentences with no drawing between two steps are read as one passage, five at most.
  const joined: Passage[] = [];
  let n = 0;
  for (const x of out) {
    if ("step" in x) { joined.push(x); n = 0; continue; }
    const text = x.words.join(" "), sentence = /[۔؟.!?]$/.test(text) ? text : `${text}${isUrdu(text) ? "۔" : "."}`;
    const last = joined.at(-1);
    if (last && "text" in last && n < 5) { last.text += ` ${sentence}`; n++; }
    else { joined.push({ text: sentence }); n = 1; }
  }
  return joined;
}

// A page that is refreshed in the middle of a class goes on with the same notes. A class of another day starts new ones.
const FRESH_MS = 2 * 60 * 60 * 1000;
const Saved = z.object({ at: z.number(), entries: Entry.array() });
const key = (lessonId: string) => `class-record:${lessonId}`;
export function keepRecord(lessonId: string, entries: Entry[]) {
  try { localStorage.setItem(key(lessonId), JSON.stringify({ at: Date.now(), entries })); } catch { /* storage is full or off: this page still has it */ }
}
export function keptRecord(lessonId: string): Entry[] {
  try {
    const saved = Saved.parse(JSON.parse(localStorage.getItem(key(lessonId)) ?? ""));
    return Date.now() - saved.at < FRESH_MS ? saved.entries : [];
  } catch { return []; }
}
