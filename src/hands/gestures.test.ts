import { expect, test } from "vitest";
import { addSentence, GESTURES, holder, MAX_QUESTION } from "./gestures";

// Frames 33 ms apart, as from a webcam: [what the camera sees, for how many ms].
function play(...parts: [string, number][]) {
  const read = holder(), got: string[] = [];
  let now = 1000;
  for (const [seen, ms] of parts) for (const end = now + ms; now < end; now += 33) { const g = read(seen, now); if (g) got.push(g); }
  return got;
}

test("a shape counts once when it is held still, and again only after the hand changed or left", () => {
  expect(play(["", 500], ["Thumb_Up", 3000])).toEqual(["Thumb_Up"]);
  expect(play(["Thumb_Up", 1500], ["", 500], ["Thumb_Up", 1500])).toEqual(["Thumb_Up", "Thumb_Up"]);
  expect(play(["Thumb_Up", 1500], ["Victory", 1500])).toEqual(["Thumb_Up", "Victory"]);
});

test("a hand that passes through a shape, or a shape that is not in the list, adds nothing", () => {
  expect(play(["Open_Palm", 500], ["", 300], ["Closed_Fist", 600], ["None", 2000])).toEqual([]);
});

test("a few wrong frames neither stop a shape nor count it twice", () => {
  expect(play(["Victory", 400], ["None", 66], ["Victory", 600], ["None", 100], ["Victory", 2000])).toEqual(["Victory"]);
});

test("sentences are added after what is written, and all of them fit in one question", () => {
  expect(addSentence(" یہ کیا ہے؟ ", GESTURES.Victory.ur)).toBe(`یہ کیا ہے؟ ${GESTURES.Victory.ur}`);
  const all = Object.values(GESTURES).reduce((text, g) => addSentence(text, g.ur), "");
  for (const g of Object.values(GESTURES)) expect(all).toContain(g.ur);
  expect(addSentence("x".repeat(MAX_QUESTION - 2), "شکریہ۔")).toBe("x".repeat(MAX_QUESTION - 2));
});
