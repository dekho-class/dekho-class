import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { PICTURES } from "../src/drawing/pictures.ts";
import { Arrow, Item, Move, type Scene } from "../src/shared/contract.ts";
import { askJson } from "./model.ts";

export const DRAW_PROMPT = `Turn one Urdu sentence from a primary science lesson into one simple scene.
Return JSON only, matching the schema.

- The text can hold more than one sentence, and spoken text has no full stops. Draw only the first
  sentence. first is that sentence, copied word for word from the start of the text. When the text is
  one sentence, first is the whole text.
- Use only picture names from the list. Never use a picture that is only similar.
- If a thing in the sentence has no picture, leave that thing out and draw the rest. Name what you
  left out in missing, in English, with commas between the names. Return canDraw=false only when
  nothing the sentence is about can be drawn.
- Show only what the sentence says. 2 to 4 parts is best, 5 is the most.
- Columns A-D go left to right, rows 1-3 go top to bottom. Sky things in row 1, ground and
  water in row 3. One part per square.
- Keep the id and square of anything already in the previous scene.
- Labels are 1 to 3 Urdu words taken from the sentence.
- Use move only for real movement in the sentence. Vapour rises. Rain falls.
- Add an arrow only for cause or direction.
- caption is first as a clean subtitle, in the same language and script: take out repeated
  words, false starts and filler sounds. Change nothing else and add nothing. If the sentence is
  already clean, return it unchanged.`;

// The AI never chooses coordinates. It picks a picture name and a grid square.
const names = Object.keys(PICTURES) as [string, ...string[]];
const Asked = z.object({
  canDraw: z.boolean(),
  first: z.string(),
  caption: z.string(),
  missing: z.string().optional(),
  scene: z.object({ items: z.array(Item.extend({ pic: z.enum(names), move: Move })).min(1).max(5), arrows: z.array(Arrow).max(4) }).optional(),
});
// What we accept is looser, so that src/drawing/rules.ts can tell the teacher exactly what is wrong.
const Got = z.object({
  canDraw: z.boolean(),
  first: z.string().nullish(),
  caption: z.string().nullish(),
  missing: z.string().nullish(),
  scene: z.object({ items: z.array(Item).min(1), arrows: z.array(Arrow).nullish().transform(a => a ?? []) }).nullish(),
});
const pictures = Object.entries(PICTURES).map(([name, p]) => ({ name, urdu: p.urdu, meaning: p.meaning }));

// first and rest: set when the text held more than one sentence. The drawing is for first; rest is drawn next.
type Answer = { canDraw: boolean; first?: string; rest?: string; caption?: string; missing?: string; scene?: Scene };

// Answers are kept on disk by sentence, so repeated tests cost no AI calls.
const FILE = "server/.cache/draw.json";
const readCache = (): Record<string, Answer> => { try { return JSON.parse(readFileSync(FILE, "utf8")); } catch { return {}; } };

export async function draw(sentence: string, previous: Scene | null, useCache: boolean): Promise<Answer & { fromCache: boolean }> {
  const key = JSON.stringify([sentence, previous]);
  const cache = readCache();
  if (useCache && cache[key]) return { ...cache[key], fromCache: true };

  const text = await askJson(DRAW_PROMPT, JSON.stringify({ sentence, previousScene: previous, pictures }), Asked);
  const got = Got.parse(JSON.parse(text));
  // The text is cut after as many words as "first" has, so one changed letter in it does no harm.
  // ponytail: a count of words. A model that leaves words out of "first" moves the cut; compare the words if that shows up.
  const words = sentence.trim().split(/\s+/), n = got.first?.trim().split(/\s+/).filter(Boolean).length ?? 0;
  const split = n >= 3 && words.length - n >= 3 ? { first: words.slice(0, n).join(" "), rest: words.slice(n).join(" ") } : {};
  // Cleaning only takes words out. A caption longer than the sentence is not used.
  const caption = got.caption?.trim() && got.caption.trim().length <= (split.first ?? sentence).length + 5 ? got.caption.trim() : undefined;
  const missing = got.missing?.trim() || undefined; // with a scene: the things that were left out of it
  const answer: Answer = got.canDraw && got.scene ? { ...split, canDraw: true, caption, missing, scene: got.scene } : { ...split, canDraw: false, caption, missing: missing ?? "not said" };

  mkdirSync("server/.cache", { recursive: true });
  writeFileSync(FILE, JSON.stringify({ ...cache, [key]: answer }, null, 1));
  return { ...answer, fromCache: false };
}
