import { expect, test } from "vitest";
import { Scene } from "../shared/contract";
import { cleanLesson } from "../store/lessons";
import { points, routes, solid } from "./arrows";
import { spell } from "../shared/script";
import { checkScene, dropOld, repeats, sentences } from "./rules";

const scene = (items: object[], arrows: object[] = []) => Scene.parse({ items, arrows });
const sea = { id: "sea", pic: "sea", slot: "B3", label: "سمندر" };
const vapour = (move: string) => ({ id: "vapour", pic: "vapour", slot: "B2", label: "بھاپ", move });

test("both lesson files pass with no errors and no warnings", () => {
  for (const id of ["water-cycle", "test-lesson"]) {
    const lesson = cleanLesson(id);
    for (const s of [...lesson.steps, ...lesson.examples]) expect(checkScene(s.said, s.scene!), `${id} ${s.id}`).toEqual({ errors: [], warnings: [] });
  }
});

test("whole words only: گرم (hot) is not the down word گر", () => {
  expect(checkScene("گرم پانی بھاپ بن جاتا ہے", scene([sea, vapour("rise")])).warnings).toEqual([]);
});

test("rejects a picture that is not in the library", () => {
  expect(checkScene("x", scene([{ ...sea, pic: "unicorn" }])).errors.join()).toMatch(/unicorn/);
});
test("rejects a grid square used twice", () => {
  expect(checkScene("x", scene([sea, { ...vapour("none"), slot: "B3" }])).errors.join()).toMatch(/square/);
});
test("rejects more than 5 parts", () => {
  const six = ["A1", "B1", "C1", "D1", "A2", "B2"].map((slot, n) => ({ id: `p${n}`, pic: "sun", slot, label: "سورج", move: "none" as const }));
  expect(checkScene("x", { items: six as Scene["items"], arrows: [] }).errors.join()).toMatch(/More than 5/);
});
test("rejects an arrow to a part that is not there", () => {
  expect(checkScene("x", scene([sea], [{ from: "sea", to: "cloud" }])).errors.join()).toMatch(/arrow/);
});
test("rejects a label longer than 3 words", () => {
  expect(checkScene("x", scene([{ ...sea, label: "بہت بڑا نیلا سمندر" }])).errors.join()).toMatch(/3 words/);
  expect(checkScene("x", scene([{ ...sea, label: "بڑا نیلا سمندر" }])).errors).toEqual([]);
});

test("warns when the sentence says up but a part falls", () => {
  expect(checkScene("بھاپ اوپر اٹھتی ہے", scene([sea, vapour("fall")])).warnings.join()).toMatch(/UP/);
  expect(checkScene("بخارات پہاڑ پر چڑھتے ہیں", scene([sea, vapour("fall")])).warnings.join()).toMatch(/UP/);
  expect(checkScene("بھاپ اوپر اٹھتی ہے", scene([sea, vapour("rise")])).warnings).toEqual([]);
});
test("warns when the sentence says down but a part rises", () => {
  expect(checkScene("بارش برستی ہے", scene([sea, vapour("rise")])).warnings.join()).toMatch(/DOWN/);
});
test("no up or down warning when the sentence has both words", () => {
  expect(checkScene("بھاپ اوپر اٹھتی ہے اور بارش برستی ہے", scene([sea, vapour("fall")])).warnings).toEqual([]);
});
test("warns on NOT", () => {
  expect(checkScene("سورج رات کو نہیں نکلتا", scene([sea])).warnings.join()).toMatch(/NOT/);
});

test("a passage is taken one sentence at a time", () => {
  expect(sentences("سورج پتے کو روشنی دیتا ہے۔پتا خوراک بناتا ہے؟ ۔ \n\n درخت بڑا ہوتا ہے")).toEqual(["سورج پتے کو روشنی دیتا ہے۔", "پتا خوراک بناتا ہے؟", "درخت بڑا ہوتا ہے"]);
  expect(sentences("Water boils at 99.5 degrees. Then it rises!  Why?")).toEqual(["Water boils at 99.5 degrees.", "Then it rises!", "Why?"]);
  expect(sentences("  ۔ ")).toEqual([]);
  const long = sentences(Array(700).fill("پانی").join(" ")); // 3499 characters of speech with no full stop
  expect(long.map(s => s.length <= 1800)).toEqual([true, true]);
  expect(long.join(" ").split(" ")).toHaveLength(700);
});

// The drawing that a teacher saw at 2:34 a.m. on 26 December: the sun's arrow ran through the steam and its word.
const part = (id: string, pic: string, slot: string, label: string) => ({ id, pic, slot, label });
const busy = scene([part("sun", "sun", "A1", "سورج"), part("vapour", "vapour", "B2", "بھاپ"), part("sea", "sea", "B3", "پانی"), part("cloud", "cloud", "B1", "بادل"), part("rain", "rain", "C2", "بارش")],
  [{ from: "sun", to: "sea" }, { from: "sea", to: "vapour" }, { from: "vapour", to: "cloud" }, { from: "cloud", to: "rain" }]);
const hits = (s: Scene) => { const all = s.items.flatMap(solid); return routes(s).map(r => points(r!).filter(p => all.some(b => p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h)).length); };

test("no arrow runs over a picture, a number or a word", () => {
  expect(hits(busy)).toEqual([0, 0, 0, 0]);
  for (const id of ["water-cycle", "test-lesson"]) for (const s of cleanLesson(id).steps) expect(hits(s.scene!).every(n => !n), `${id} ${s.id}`).toBe(true);
  // Three parts with short words anywhere on the board, and an arrow from each to the next.
  const slots = ["A", "B", "C", "D"].flatMap(c => [1, 2, 3].map(r => c + r));
  let over = 0, all = 0;
  for (const a of slots) for (const b of slots) for (const c of slots) if (a !== b && b !== c && a !== c) {
    const s = scene([part("a", "sun", a, "سورج"), part("b", "sea", b, "پانی"), part("c", "cloud", c, "بادل")], [{ from: "a", to: "b" }, { from: "b", to: "c" }]);
    for (const n of hits(s)) { all++; if (n) over++; }
  }
  expect([over, all]).toEqual([0, 2640]);
});

test("old parts that the new sentence does not name leave the drawing, with their arrows", () => {
  const before = scene([part("sun", "sun", "A1", "سورج"), part("vapour", "vapour", "B2", "بھاپ"), part("sea", "sea", "B3", "پانی")]);
  const left = dropOld("اوپر جب بادل بن جاتے ہیں بارش کے طور پر پانی واپس نیچے گرتا ہے", busy, before);
  expect(left.items.map(x => x.id)).toEqual(["sea", "cloud", "rain"]);
  expect(left.arrows).toEqual([{ from: "cloud", to: "rain" }]);
  expect(dropOld("بادلوں سے بارش ہوتی ہے", busy, before).items.map(x => x.id)).toEqual(["cloud", "rain"]); // بادلوں is بادل
  expect(dropOld("یہ اوپر جا کر بادل بن جاتی ہے", busy, before)).toBe(busy); // "it" is the steam: nothing goes
  expect(dropOld("بارش", busy, null)).toBe(busy);
});

test("the drawing before is not given again for a sentence that names nothing in it", () => {
  const before = scene([part("eagle", "eagle", "A1", "عقاب"), part("snake", "snake", "C2", "سانپ")], [{ from: "eagle", to: "snake" }]);
  expect(repeats("غذائی زنجیر میں توانائی ایک جاندار سے دوسرے جاندار تک جاتی ہے", before, before)).toBe(true); // a real lesson: energy does not go from the eagle to the snake
  expect(repeats("عقاب سانپ کو پکڑ لیتا ہے", before, before)).toBe(false);
  expect(repeats("یہ اسے اوپر لے جاتا ہے", before, before)).toBe(false); // "it" is one of them
  expect(repeats("توانائی آگے جاتی ہے", scene([part("eagle", "eagle", "A1", "عقاب"), part("sun", "sun", "B1", "توانائی")]), before)).toBe(false); // something new
  expect(repeats("توانائی آگے جاتی ہے", before, null)).toBe(false);
});

test("a word that Chrome wrote without its long a is put right, and a word that can mean something else is left alone", () => {
  expect(spell("اج ہم عقاب کو دیکھیں گے۔ وہ اسمان سے ا کر اہستہ اہستہ اتا ہے۔")).toBe("آج ہم عقاب کو دیکھیں گے۔ وہ آسمان سے آ کر آہستہ آہستہ آتا ہے۔");
  for (const same of ["الو رات کو جاگتا ہے", "پودے اگے", "اب بارش ہوگی", "اس کا گھر", "This is an owl"]) expect(spell(same)).toBe(same);
});
