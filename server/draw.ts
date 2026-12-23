import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { PICTURES } from "../src/drawing/pictures.ts";
import { Arrow, Item, Move, type Scene } from "../src/shared/contract.ts";
import { callModel } from "./model.ts";

export const DRAW_PROMPT = `Turn one Urdu sentence from a primary science lesson into one simple scene.
Return JSON only, matching the schema.

- Use only picture names from the list. If the sentence needs a picture that is not there,
  return canDraw=false and name what is missing. Never use a picture that is only similar.
- Show only what the sentence says. 2 to 4 parts is best, 5 is the most.
- Columns A-D go left to right, rows 1-3 go top to bottom. Sky things in row 1, ground and
  water in row 3. One part per square.
- Keep the id and square of anything already in the previous scene.
- Labels are 1 to 3 Urdu words taken from the sentence.
- Use move only for real movement in the sentence. Vapour rises. Rain falls.
- Add an arrow only for cause or direction.`;

// The AI never chooses coordinates. It picks a picture name and a grid square.
const names = Object.keys(PICTURES) as [string, ...string[]];
const Asked = z.object({
  canDraw: z.boolean(),
  missing: z.string().optional(),
  scene: z.object({ items: z.array(Item.extend({ pic: z.enum(names), move: Move })).min(1).max(5), arrows: z.array(Arrow).max(4) }).optional(),
});
// What we accept is looser, so that src/drawing/rules.ts can tell the teacher exactly what is wrong.
const Got = z.object({
  canDraw: z.boolean(),
  missing: z.string().nullish(),
  scene: z.object({ items: z.array(Item).min(1), arrows: z.array(Arrow).nullish().transform(a => a ?? []) }).nullish(),
});
const pictures = Object.entries(PICTURES).map(([name, p]) => ({ name, urdu: p.urdu, meaning: p.meaning }));

type Answer = { canDraw: boolean; missing?: string; scene?: Scene };

// Answers are kept on disk by sentence, so repeated tests cost no AI calls.
const FILE = "server/.cache/draw.json";
const readCache = (): Record<string, Answer> => { try { return JSON.parse(readFileSync(FILE, "utf8")); } catch { return {}; } };

export async function draw(sentence: string, previous: Scene | null, useCache: boolean): Promise<Answer & { fromCache: boolean }> {
  const key = JSON.stringify([sentence, previous]);
  const cache = readCache();
  if (useCache && cache[key]) return { ...cache[key], fromCache: true };

  const out = await callModel(JSON.stringify({ sentence, previousScene: previous, pictures }), {
    systemInstruction: DRAW_PROMPT,
    responseMimeType: "application/json",
    responseJsonSchema: z.toJSONSchema(Asked),
  });
  const got = Got.parse(JSON.parse(out.text ?? ""));
  const answer: Answer = got.canDraw && got.scene ? { canDraw: true, scene: got.scene } : { canDraw: false, missing: got.missing ?? "not said" };

  mkdirSync("server/.cache", { recursive: true });
  writeFileSync(FILE, JSON.stringify({ ...cache, [key]: answer }, null, 1));
  return { ...answer, fromCache: false };
}
