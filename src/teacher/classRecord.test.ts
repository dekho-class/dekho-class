import { expect, test } from "vitest";
import { passages } from "./classRecord";

test("a drawing takes the place of the words it came from, and every other word stays, in order", () => {
  expect(passages([
    { said: "سورج پانی گرم کرتا ہے۔ آج موسم اچھا ہے۔" },
    { said: "پانی اوپر جاتا ہے" },
    { step: "a", heard: "سورج پانی گرم کرتا ہے۔" },
    { said: "بادل بنتا ہے" },
    { step: "b", heard: "بادل بنتا ہے" },
  ])).toEqual([{ step: "a" }, { text: "آج موسم اچھا ہے۔ پانی اوپر جاتا ہے۔" }, { step: "b" }]);
});

test("the same sentence said twice is kept twice, classroom talk is left out, and a step is there once", () => {
  expect(passages([
    { said: "ایک دو تین" }, { said: "ایک دو تین" }, { said: "کتابیں کھولیں" },
    { step: "a", heard: "ایک دو تین" }, { skip: "کتابیں کھولیں" }, { step: "a" }, { step: "own" },
  ])).toEqual([{ step: "a" }, { text: "ایک دو تین۔" }, { step: "own" }]);
});

test("a long stretch with no drawing becomes short paragraphs, and nothing is lost", () => {
  const all = passages(Array.from({ length: 12 }, (_, i) => ({ said: `جملہ ${i}` })));
  expect(all).toHaveLength(3);
  expect(all.map(x => "text" in x ? x.text : "").join(" ").match(/\d+/g)).toHaveLength(12);
});

test("English sentences end with a full stop of their own", () => {
  expect(passages([{ said: "Water is warm" }, { said: "پانی گرم ہے" }])).toEqual([{ text: "Water is warm. پانی گرم ہے۔" }]);
});
