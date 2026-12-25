import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { PICTURES } from "../src/drawing/pictures.ts";
import { checkScene } from "../src/drawing/rules.ts";
import { Arrow, Item, Move, type Scene } from "../src/shared/contract.ts";
import { isUrdu } from "../src/shared/script.ts";
import { askJson } from "./model.ts";
import { goodName, keptPicture, keptPictures, makePicture } from "./picture.ts";

export const DRAW_PROMPT = `Turn one Urdu sentence from a primary science lesson into one simple scene.
Return JSON only, matching the schema.

- The text can hold more than one sentence, and spoken text has no full stops. Draw only the first
  sentence. first is that sentence, copied word for word from the start of the text. When the text is
  one sentence, first is the whole text.
- kind says what the first sentence is. "draw": lesson content with something to see. Choose it
  whenever one thing in the sentence has a picture or can get one. "text": lesson content with
  nothing to see, such as a definition, a rule, a number, or a sentence that only joins two ideas.
  "skip": talk that is not lesson content, such as a greeting, an instruction to the class (open
  your books, look here, be quiet) or a remark to one pupil. With "text" and "skip", return
  canDraw=false and no scene.
- Use a picture from the list whenever its meaning covers the thing, also when the word is not the
  same: the iron bolt for iron, the sea or a drop for water. A thing with a describing word is still
  that thing: hot water is water. A thing that is in the previous scene keeps its picture.
- Never use a picture of a different thing.
- Ask for a new picture only for a thing the sentence is about that no picture in the list covers,
  and that can be drawn as one simple object. A thing too small to see counts when school books
  have a usual picture of it. Put it in newPictures with a short English name in snake_case that is
  not in the list, its Urdu word, and one plain English line that says what to draw. Use that name
  as the pic of its part. At most 2 new pictures in one scene. A new picture costs time and money.
- A thing that cannot be drawn as one simple object is left out: draw the rest, and name what you
  left out in missing, in English, with commas between the names. missing is only for things: never
  an action or a quality such as heat. Return canDraw=false only when nothing the sentence is about
  can be drawn.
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

// Added for an English sentence only, so the prompt for Urdu stays exactly the one that was tested.
const IN_ENGLISH = `
- This sentence is in English, and so is the lesson. What is said above about Urdu holds for English here: first,
  caption and labels are in English, and the urdu field of a new picture holds its English word.`;
const forLanguage = (prompt: string, sentence: string) => (isUrdu(sentence) ? prompt : prompt + IN_ENGLISH);

// The AI never chooses coordinates. It picks a picture name and a grid square.
const Part = Item.omit({ src: true }); // the picture itself is never the drawing model's to give
const NewPicture = z.object({ name: z.string(), urdu: z.string(), meaning: z.string() });
const Asked = z.object({
  kind: z.enum(["draw", "text", "skip"]),
  canDraw: z.boolean(),
  first: z.string(),
  caption: z.string(),
  missing: z.string().optional(),
  newPictures: z.array(NewPicture).max(2),
  scene: z.object({ items: z.array(Part.extend({ move: Move })).min(1).max(5), arrows: z.array(Arrow).max(4) }).optional(),
});
// What we accept is looser, so that src/drawing/rules.ts can tell the teacher exactly what is wrong.
const Got = z.object({
  kind: z.string().nullish(),
  canDraw: z.boolean(),
  first: z.string().nullish(),
  caption: z.string().nullish(),
  missing: z.string().nullish(),
  newPictures: z.array(NewPicture).nullish(),
  scene: z.object({ items: z.array(Part).min(1), arrows: z.array(Arrow).nullish().transform(a => a ?? []) }).nullish(),
});
// Claude needs some seconds to prepare an answer format it has not seen for a day. In a real run that made the first
// two sentences pass the 8 second limit. So one tiny call is made when the app starts, while nobody is waiting.
// ponytail: once, at the start. With no internet at that moment, the first sentence of the day may still be too slow.
export const warmUp = () => askJson("Return kind skip, canDraw false and empty strings.", "ready?", Asked, 60_000);
const pictures = Object.entries(PICTURES).map(([name, p]) => ({ name, urdu: p.urdu, meaning: p.meaning }));

// first and rest: set when the text held more than one sentence. The drawing is for first; rest is drawn next.
// made: the new pictures that were drawn for this scene just now.
// No scene: the sentence is shown as text. skip: it is classroom talk, and is not shown at all.
type Answer = { canDraw: boolean; first?: string; rest?: string; caption?: string; missing?: string; made?: string[]; scene?: Scene; skip?: boolean };

// Answers are kept on disk by sentence, so repeated tests cost no AI calls.
// The file is named after the prompt, so answers kept under an older prompt are not used again.
const FILE = `server/.cache/draw-${createHash("sha1").update(DRAW_PROMPT).digest("hex").slice(0, 8)}.json`;
const readCache = (): Record<string, Answer> => { try { return JSON.parse(readFileSync(FILE, "utf8")); } catch { return {}; } };

export async function draw(sentence: string, previous: Scene | null, useCache: boolean): Promise<Answer & { fromCache: boolean }> {
  // A picture itself is never sent to the model, and is not part of the cache key.
  const bare = previous && { ...previous, items: previous.items.map(({ src: _, ...x }) => x) };
  const key = JSON.stringify([sentence, bare]);
  const cache = readCache();
  const hit = useCache && cache[key];
  // A made picture may have been made again since this answer was kept.
  if (hit) return { ...hit, scene: hit.scene && { ...hit.scene, items: hit.scene.items.map(x => (x.src ? { ...x, src: keptPicture(x.pic) ?? x.src } : x)) }, fromCache: true };

  // The pictures made earlier on this laptop are offered like library pictures.
  const text = await askJson(forLanguage(DRAW_PROMPT, sentence), JSON.stringify({ sentence, previousScene: bare, pictures: [...pictures, ...keptPictures()] }), Asked);
  const got = Got.parse(JSON.parse(text));

  // A part whose picture is not in the library gets the kept picture of that name, or a new one is made now.
  // A part that ends with no picture leaves the scene and is named to the teacher.
  const made: string[] = [], gone: string[] = [];
  let scene: Scene | undefined;
  if (got.canDraw && got.scene) {
    const src: Record<string, string> = {};
    await Promise.all([...new Set(got.scene.items.map(x => x.pic))].filter(pic => !Object.hasOwn(PICTURES, pic)).map(async pic => {
      const want = got.newPictures?.slice(0, 2).find(p => p.name === pic && goodName(pic));
      const kept = keptPicture(pic);
      try {
        if (kept) src[pic] = kept;
        else if (want) { src[pic] = await makePicture(want, sentence); made.push(pic); }
        else gone.push(pic);
      } catch (e) { gone.push(`${pic} (${e instanceof Error ? e.message : e})`); }
    }));
    const items = got.scene.items.filter(x => Object.hasOwn(PICTURES, x.pic) || src[x.pic]).map(x => (src[x.pic] ? { ...x, src: src[x.pic] } : x));
    const ids = items.map(x => x.id);
    if (items.length) scene = { items, arrows: got.scene.arrows.filter(a => ids.includes(a.from) && ids.includes(a.to)) };
  }
  // The text is cut after as many words as "first" has, so one changed letter in it does no harm.
  // ponytail: a count of words. A model that leaves words out of "first" moves the cut; compare the words if that shows up.
  const words = sentence.trim().split(/\s+/), n = got.first?.trim().split(/\s+/).filter(Boolean).length ?? 0;
  const split = n >= 3 && words.length - n >= 3 ? { first: words.slice(0, n).join(" "), rest: words.slice(n).join(" ") } : {};
  // Cleaning only takes words out. A caption longer than the sentence is not used.
  const caption = got.caption?.trim() && got.caption.trim().length <= (split.first ?? sentence).length + 5 ? got.caption.trim() : undefined;
  const missing = [got.missing?.trim(), ...gone].filter(Boolean).join(", ") || undefined; // with a scene: the things that were left out of it
  const answer: Answer = scene ? { ...split, canDraw: true, caption, missing, made, scene } : { ...split, canDraw: false, caption, missing, skip: got.kind === "skip" || undefined };

  mkdirSync("server/.cache", { recursive: true });
  writeFileSync(FILE, JSON.stringify({ ...cache, [key]: answer }, null, 1));
  return { ...answer, fromCache: false };
}

// A student read a sentence that has no drawing and did not understand it. One AI call: the same thing in simpler
// words, with a drawing when the library has the pictures. No new picture is made, because the student is waiting.
export const EXPLAIN_PROMPT = `A deaf pupil in primary school read one sentence of a lesson and did not understand it.
The sentence had no drawing. Return JSON only, matching the schema.

- simple: say the same thing again for this pupil, in the language and script of the sentence. One or two short
  sentences, 20 words at most, with everyday words. Keep the meaning, every number and every "not". Use only what the
  sentence and the lines before it say. Add no fact and no example of your own.
- items: draw what simple says with 2 to 4 pictures from the list, each only for the thing it means. When fewer than
  2 pictures of the list fit, return no items. Never use a picture of a different thing.
- Columns A-D go left to right, rows 1-3 go top to bottom. Sky things in row 1, ground and water in row 3. One part
  per square. Labels are 1 to 3 words taken from simple. Use move only for real movement.`;
const Simple = z.object({ simple: z.string(), items: z.array(Part.extend({ move: Move })).max(4) });
export async function explain(sentence: string, before: string[]): Promise<{ simple: string; scene: Scene | null }> {
  const text = await askJson(EXPLAIN_PROMPT, JSON.stringify({ sentence, linesBefore: before, pictures }), Simple);
  const got = z.object({ simple: z.string().trim().min(1).max(300), items: z.array(Part).nullish() }).parse(JSON.parse(text));
  const items = (got.items ?? []).filter(x => Object.hasOwn(PICTURES, x.pic));
  const scene: Scene | null = items.length > 1 ? { items, arrows: [] } : null;
  return { simple: got.simple, scene: scene && !checkScene(got.simple, scene).errors.length ? scene : null };
}
