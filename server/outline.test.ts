import { expect, test, vi } from "vitest";
import { askJson } from "./model.ts";
import { outline, OutlineRequest, tidyOutline } from "./outline.ts";

vi.mock("./model.ts", () => ({ askJson: vi.fn() }));

const asked = OutlineRequest.parse({
  title: "پانی کا چکر", level: "Class 4", lang: "ur",
  steps: [{ id: "s1", said: "سورج پانی کو گرم کرتا ہے۔", drawing: { parts: ["سورج (1)", "سمندر (2)"], arrows: ["سورج (1) -> سمندر (2)"] } }, { id: "s2", said: "" }, { id: "s3", said: "بھاپ سے بادل بنتے ہیں۔" }],
});
const good = { title: "بادل", summary: "پہلا۔ دوسرا۔", words: [{ word: "بھاپ", meaning: "گرم پانی کی گیس" }], headings: [{ before: "s1", text: "سورج" }], explain: [{ step: "s1", text: "سورج (1) سمندر (2) کو گرم کرتا ہے۔" }] };

test("a heading for a step that does not exist is dropped, one stands above a step, and they follow the lesson", () => {
  const headings = [{ before: "s3", text: "بادل" }, { before: "s9", text: "NO" }, { before: "s1", text: "سورج" }, { before: "s1", text: "again" }, { before: "s2", text: " " }];
  expect(tidyOutline({ ...good, headings }, asked).headings).toEqual([{ before: "s1", text: "سورج" }, { before: "s3", text: "بادل" }]);
});

test("the summary has 3 sentences at most, and an empty title is the lesson's own", () => {
  const got = tidyOutline({ ...good, title: " ", summary: "ایک 3.5 ہے۔ دو؟ تین۔ چار۔" }, asked);
  expect(got).toMatchObject({ title: "پانی کا چکر", summary: "ایک 3.5 ہے۔ دو؟ تین۔" });
});

test("a key word must be in the lesson, once, and there are 8 at most", () => {
  const words = [{ word: "بھاپ", meaning: "m" }, { word: "بھاپ", meaning: "again" }, { word: "آتش فشاں", meaning: "nobody said it" }, { word: "بادل", meaning: "" }];
  expect(tidyOutline({ ...good, words }, asked).words).toEqual([{ word: "بھاپ", meaning: "m" }]);
  const said = Array.from({ length: 12 }, (_, i) => `word${i}`);
  const many = { ...asked, steps: [{ id: "a", said: said.join(" ") }] };
  expect(tidyOutline({ ...good, words: said.map(word => ({ word, meaning: "m" })) }, many).words).toHaveLength(8);
});

test("each drawing has one explanation, of 4 sentences at most, and a step with no drawing has none", () => {
  const explain = [{ step: "s1", text: "ایک۔ دو۔ تین۔ چار۔ پانچ۔" }, { step: "s1", text: "again" }, { step: "s3", text: "no drawing" }, { step: "s9", text: "no step" }];
  expect(tidyOutline({ ...good, explain }, asked).explain).toEqual([{ step: "s1", text: "ایک۔ دو۔ تین۔ چار۔" }]);
});

test("one AI call, with the class and only the steps that have words", async () => {
  vi.mocked(askJson).mockResolvedValue(JSON.stringify(good));
  expect(await outline(asked)).toEqual(good);
  expect(askJson).toHaveBeenCalledTimes(1);
  const sent = JSON.parse(vi.mocked(askJson).mock.calls[0][1]);
  expect(sent).toMatchObject({ level: "Class 4", lang: "ur" });
  expect(sent.steps[0].drawing.arrows).toEqual(["سورج (1) -> سمندر (2)"]); // the AI is told what the drawing shows
  expect(vi.mocked(askJson).mock.calls[0][0]).not.toContain("LENGTH");
  expect(sent.steps.map((s: { id: string }) => s.id)).toEqual(["s1", "s3"]);
});

test("a lesson with no words is refused before any AI call", () => {
  expect(OutlineRequest.safeParse({ title: "x", lang: "en", steps: [{ id: "a", said: " " }] }).success).toBe(false);
});
