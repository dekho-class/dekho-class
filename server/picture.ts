import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { PICTURES } from "../src/drawing/pictures.ts";
import { askPicture } from "./model.ts";

// A thing the library has no picture for is drawn once by the heavier model, checked here, and kept on this laptop.
// After that it costs nothing and needs no internet. The picture also travels inside every lesson that uses it.
export const PICTURE_MS = 45_000;   // one new picture may take this long
export const PICTURES_PER_DAY = 30; // every new picture is a call to the heavier model, so they are counted

export type Wanted = { name: string; urdu: string; meaning: string };
type Store = { day: string; made: number; pictures: Record<string, Wanted & { svg: string }> };
// `npm run real` keeps its pictures in a file of its own, so a test run never changes what the class sees.
// Read at each use: that script names its file after this one is loaded.
const file = () => process.env.DEKHO_PICTURES_FILE || "server/.data/pictures.json";
const today = () => new Date().toISOString().slice(0, 10);
const read = (): Store => { try { return JSON.parse(readFileSync(file(), "utf8")); } catch { return { day: today(), made: 0, pictures: {} }; } };
// Read, change and write in one go, so two pictures made at the same time both count and both stay.
const write = (change: (s: Store) => void) => {
  const s = read();
  if (s.day !== today()) { s.day = today(); s.made = 0; }
  change(s);
  mkdirSync(dirname(file()), { recursive: true });
  writeFileSync(file(), JSON.stringify(s, null, 1));
};
const url = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

// A new name: short, plain, and not a name of the library.
export const goodName = (name: string) => /^[a-z][a-z0-9_]{1,30}$/.test(name) && !Object.hasOwn(PICTURES, name);
// What the drawing call may use besides the library, and one kept picture for a scene.
export const keptPictures = (): Wanted[] => Object.values(read().pictures).map(({ name, urdu, meaning }) => ({ name, urdu, meaning }));
export const keptPicture = (name: string) => { const all = read().pictures; return Object.hasOwn(all, name) ? url(all[name].svg) : undefined; };

const SHAPES = "path|circle|ellipse|rect|line|polyline|polygon";
const ATTRS = new Set(["xmlns", "viewBox", "d", "cx", "cy", "r", "rx", "ry", "x", "y", "x1", "y1", "x2", "y2", "width", "height", "points", "transform",
  "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "stroke-miterlimit", "opacity", "fill-opacity", "stroke-opacity", "fill-rule", "clip-rule"]);
const TAG = new RegExp(`<(/)?(svg|g|${SHAPES})((?:\\s+[a-zA-Z][\\w-]*="[^"<>&]*")*)\\s*(/)?>`, "g");

// The model's answer as a safe picture, or null. Only plain shapes pass: no text, script, style, link, image, or
// anything that points outside the picture. The app shows it as an image, which runs nothing, so this is a second lock.
export function cleanSvg(answer: string): string | null {
  const svg = answer.match(/<svg[\s\S]*<\/svg>/)?.[0].replace(/<!--[\s\S]*?-->/g, "");
  const box = svg?.match(/^<svg[^>]*\sviewBox="(\s*-?[\d.]+(?:[\s,]+-?[\d.]+){3}\s*)"/)?.[1];
  if (!svg || !box || svg.length > 12_000) return null;
  const open: string[] = [];
  let ok = true, shapes = 0;
  const left = svg.replace(TAG, (_tag, close: string | undefined, name: string, attrs: string, selfClosed: string | undefined) => {
    if (close) { if (open.pop() !== name || attrs) ok = false; return ""; }
    if (!selfClosed) open.push(name);
    if (name !== "svg" && name !== "g") shapes++;
    for (const [, attr, value] of attrs.matchAll(/([a-zA-Z][\w-]*)="([^"]*)"/g)) {
      if (!ATTRS.has(attr)) ok = false;
      if (attr === "xmlns" ? value !== "http://www.w3.org/2000/svg" : /[:\\]|url\s*\(/i.test(value)) ok = false;
    }
    return "";
  });
  // Nothing may be left between the tags: no words, no other tag.
  if (!ok || left.trim() || open.length || shapes < 1 || shapes > 40) return null;
  return svg.replace(/^<svg[^>]*>/, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.trim()}">`);
}

// Two pictures of our own, so the new one matches the library.
const examples = ["seed", "roots"].map(n => readFileSync(`public/pictures/${n}.svg`, "utf8").trim()).join("\n\n");
export const PICTURE_PROMPT = `You draw one small picture for a primary school science lesson in Pakistan. The pupils are deaf and learn from
the pictures, so a child must know the thing at a glance when the picture is 60 pixels wide.

Answer with one SVG and nothing else.
- viewBox="0 0 72 72". The thing fills most of it, with a margin of about 6. No background and no frame.
- One simple object, drawn the way a child knows it. For a thing too small to see, draw how a school book shows it.
- Flat fills in a few clear colours, and black outlines: stroke="#000" stroke-width="2", round caps and joins.
- Only these elements: g, ${SHAPES.replaceAll("|", ", ")}. Only plain shape and colour attributes, and transform.
- No text, letters or numbers. No style, class, id, defs, gradients, filters, images or links.
- At most 25 shapes.

Two pictures from the same library:

${examples}`;

// The picture as a data URL. It is kept by name, so the same thing is never paid for twice on this laptop.
export async function makePicture(want: Wanted, sentence: string, again = false): Promise<string> {
  const kept = read();
  if (!again && Object.hasOwn(kept.pictures, want.name)) return url(kept.pictures[want.name].svg);
  if (!goodName(want.name)) throw new Error(`"${want.name}" cannot be the name of a new picture.`);
  let full = false;
  write(s => { if (s.made >= PICTURES_PER_DAY) full = true; else s.made++; }); // counted before the call: a picture that fails was paid for too
  if (full) throw new Error(`The limit of ${PICTURES_PER_DAY} new pictures a day is reached.`);
  const svg = cleanSvg(await askPicture(PICTURE_PROMPT, JSON.stringify({ ...want, sentence }), PICTURE_MS));
  if (!svg) throw new Error("The AI's picture did not pass the checks.");
  write(s => { s.pictures[want.name] = { ...want, svg }; });
  return url(svg);
}

// "Make again": the teacher did not like a picture. What it shows was said when it was first made.
export function remake(name: string, urdu: string) {
  const old = read().pictures[name];
  return makePicture({ name, urdu: old?.urdu ?? urdu, meaning: old?.meaning ?? name.replaceAll("_", " ") }, "", true);
}
