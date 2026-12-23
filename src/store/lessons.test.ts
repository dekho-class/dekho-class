import { expect, test } from "vitest";
import { questionsFor } from "../shared/checks";
import { PICTURES } from "../drawing/pictures";
import { cleanLesson, LESSON_IDS } from "./lessons";

test("both lesson files load, and use only pictures from the library", () => {
  for (const id of LESSON_IDS) {
    const pics = cleanLesson(id).steps.flatMap(s => s.scene!.items.map(i => i.pic));
    expect(pics.filter(p => !(p in PICTURES))).toEqual([]);
  }
});

test("every part has enough different questions for a probe and two tries", () => {
  for (const id of LESSON_IDS) {
    const lesson = cleanLesson(id);
    for (const step of lesson.steps) for (const item of step.scene!.items) {
      const ids = questionsFor(lesson, step.id, item.id, Object.keys(PICTURES)).map(q => q.id);
      expect(new Set(ids).size, `${id} ${step.id} ${item.id}`).toBeGreaterThanOrEqual(5);
    }
  }
});
