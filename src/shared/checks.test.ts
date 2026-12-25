import { existsSync, readdirSync } from "node:fs";
import { expect, test } from "vitest";
import { alike, PICTURES } from "../drawing/pictures";
import { cleanLesson } from "../store/lessons";
import { questionsFor } from "./checks";

test("every picture has its file, an Urdu word and a meaning, and no file is left over", () => {
  for (const [name, p] of Object.entries(PICTURES)) {
    expect(existsSync(`public/pictures/${p.file}`), name).toBe(true);
    expect(p.urdu && p.meaning, name).toBeTruthy();
  }
  expect(readdirSync("public/pictures").sort()).toEqual(Object.values(PICTURES).map(p => p.file).sort());
});

test("a picture question never offers two pictures that both fit", () => {
  const lesson = cleanLesson("water-cycle"), all = Object.keys(PICTURES);
  for (let i = 0; i < 60; i++) for (const step of lesson.steps) for (const q of questionsFor(lesson, step.id, step.scene!.items[0].id, all)) {
    if (q.kind !== "gap") continue;
    expect(q.options).toHaveLength(3);
    for (const a of q.options) for (const b of q.options) if (a !== b) expect(alike(a, b), `${a} and ${b}`).toBe(false);
  }
});
