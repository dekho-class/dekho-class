import { expect, test } from "vitest";
import { inUrdu } from "./urdu";

test("what the teacher is told while she teaches has an Urdu line, with the numbers kept", () => {
  for (const line of [
    "Step 2, part 3 needs another go", "Step 5, parts 1 and 3 need another go", "Step 4, the whole drawing needs another go", "Step 2 needs another go: a sentence with no drawing",
    "The AI is deciding what to do.", "The student is answering a picture question.", "The class is watching the explanation.", "Waiting for you.",
    "Fixed on the first try: picked the right pictures. Saved for this choice.", "Handed to the teacher. Two explanations did not work.", "The teacher is needed. The AI was too slow.", "A student has a question.", "Explained in words: answered right on the second try.", "Handed to the teacher. Explaining words needs the AI, and it is off.",
    "No internet. Retrying automatically. Speech during this gap may be missing.", "Left out: the AI took this for classroom talk, not for the lesson.", "Roll number 401 is taken.", "Check: This sentence says NOT. Check the picture.",
  ]) {
    expect(inUrdu(line), line).not.toMatch(/[A-Za-z]/);
    expect(inUrdu(line).match(/\d+/g), line).toEqual(line.match(/\d+/g));
  }
});

test("a message with no Urdu line stays as it is, and a name in a message is kept", () => {
  expect(inUrdu("Something new happened.")).toBe("Something new happened.");
  expect(inUrdu("Sara has a question.")).toBe("Sara کا سوال ہے۔");
});
