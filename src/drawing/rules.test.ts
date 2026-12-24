import { expect, test } from "vitest";
import { Scene } from "../shared/contract";
import { cleanLesson } from "../store/lessons";
import { checkScene, sentences } from "./rules";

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
