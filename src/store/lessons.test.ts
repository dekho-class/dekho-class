import { expect, test } from "vitest";
import { questionsFor } from "../shared/checks";
import { PICTURES } from "../drawing/pictures";
import { cleanLesson, isOwn, LESSON_IDS, newLesson, readLessonFile } from "./lessons";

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

test("a downloaded lesson opens again, and a wrong file is refused with a reason", () => {
  const lesson = cleanLesson("water-cycle");
  const text = JSON.stringify(lesson);
  expect(readLessonFile(text)).toEqual(lesson);
  expect(readLessonFile("not json")).toBe("This file is not a lesson file.");
  expect(readLessonFile(JSON.stringify({ ...lesson, steps: "none" }))).toBe("This file is not a lesson file.");
  expect(readLessonFile(JSON.stringify({ ...lesson, id: "other" }))).toMatch(/no lesson called "other"/);
  expect(readLessonFile(text.replace('"pic":"sun"', '"pic":"unicorn"'))).toMatch(/picture "unicorn"/);
  // The teacher's own picture travels inside the file. A link to a picture somewhere else is refused.
  const own = (image: string) => JSON.stringify({ ...lesson, steps: [...lesson.steps, { id: "own", said: "", scene: null, image, approved: true, madeBy: "hand" }] });
  expect(readLessonFile(own("data:image/jpeg;base64,AAAA"))).toMatchObject({ id: "water-cycle" });
  expect(readLessonFile(own("https://example.com/a.png"))).toBe("This file is not a lesson file.");
  // A picture the AI made travels inside the file too, under its own name. A link in its place is refused.
  expect(readLessonFile(text.replace('"pic":"sun"', '"pic":"unicorn","src":"data:image/svg+xml;base64,AAAA"'))).toMatchObject({ id: "water-cycle" });
  expect(readLessonFile(text.replace('"pic":"sun"', '"pic":"unicorn","src":"https://example.com/a.svg"'))).toBe("This file is not a lesson file.");
});

test("a lesson the teacher starts is empty, has a name of its own, and its file opens on another laptop", () => {
  const a = newLesson(" Plants ", "en"), b = newLesson("", "ur");
  expect(a).toMatchObject({ title: "Plants", lang: "en", steps: [] });
  expect(b.title).toBe("نیا سبق");
  expect([isOwn(a.id), isOwn("live"), a.id === b.id]).toEqual([true, false, false]);
  expect(readLessonFile(JSON.stringify(a))).toEqual(a);
  expect(cleanLesson(a.id).steps).toEqual([]);
});
