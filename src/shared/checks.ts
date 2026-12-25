import { alike } from "../drawing/pictures";
import { chosen, type Fix, type Lesson, type Scene } from "./contract";

export type Question = {
  id: string;
  kind: "gap" | "next" | "before";
  scene: Scene;                 // shown above the options
  hide?: string;                // gap: draw this item as "?" and hide its label
  options: string[];            // gap: picture names; next/before: step ids
  srcs?: Record<string, string>; // gap: the options that are pictures the AI made, by name
  answer: string;
};
const shuffle = <T,>(a: T[]) => a.map(v => [Math.random(), v] as const).sort((x, y) => x[0] - y[0]).map(x => x[1]);

// Every fair question we can ask about what the student chose, best first. Built by code from approved steps only.
// itemId is one part or a choice of several: each chosen part gets its own question before any other.
export function questionsFor(lesson: Lesson, stepId: string, itemId: string, allPics: string[]): Question[] {
  const steps = lesson.steps.filter(s => s.approved && s.scene);
  const i = steps.findIndex(s => s.id === stepId);
  const lessonPics = [...new Set(steps.flatMap(s => s.scene!.items.map(x => x.pic)))];
  const made = Object.fromEntries(steps.flatMap(s => s.scene!.items).filter(x => x.src).map(x => [x.pic, x.src!]));

  const gap = (n: number, id: string): Question | null => {
    const scene = steps[n]?.scene; const item = scene?.items.find(x => x.id === id);
    if (!scene || !item) return null;
    const seen = new Set(scene.items.map(x => x.pic));
    const fair = (p: string) => !seen.has(p) && !alike(p, item.pic); // two pictures that both fit would not be a fair question
    const near = shuffle(lessonPics.filter(fair));
    const far  = shuffle(allPics.filter(p => fair(p) && !near.includes(p)));
    const wrong = [...near, ...far].reduce<string[]>((two, p) => (two.length < 2 && !two.some(x => alike(x, p)) ? [...two, p] : two), []);
    const options = shuffle([item.pic, ...wrong]);
    return wrong.length < 2 ? null :
      { id: `gap:${steps[n].id}:${id}`, kind: "gap", scene, hide: id, options, srcs: Object.fromEntries(options.filter(o => made[o]).map(o => [o, made[o]])), answer: item.pic };
  };
  const order = (kind: "next" | "before"): Question | null => {
    const right = steps[kind === "next" ? i + 1 : i - 1]; if (!right) return null;
    const wrong = shuffle(steps.filter(s => s.id !== right.id && s.id !== stepId)).slice(0, 2);
    return wrong.length < 2 ? null :
      { id: `${kind}:${stepId}`, kind, scene: steps[i].scene!, options: shuffle([right.id, ...wrong.map(s => s.id)]), answer: right.id };
  };
  const mine = chosen(itemId);
  const others = steps[i].scene!.items.filter(x => !mine.includes(x.id)).map(x => gap(i, x.id));
  const nearby = [i + 1, i - 1].flatMap(n => (steps[n]?.scene?.items ?? []).map(x => gap(n, x.id)));
  return [...mine.map(id => gap(i, id)), order("next"), order("before"), ...others, ...nearby].filter((q): q is Question => !!q);
}

// The sentence under picture i of an explanation, on the board and in the notes. It is always one the teacher gave:
// this step's on the last picture, the example's or the step before's on its own picture.
export function frameSaid(lesson: Lesson, stepId: string, fix: Fix, i: number): string | undefined {
  const at = lesson.steps.findIndex(s => s.id === stepId);
  if (i === fix.frames.length - 1) return lesson.steps[at]?.said;
  if (fix.example) return lesson.examples.find(e => e.id === fix.example)?.said;
  if (fix.way === "go_back_one_step") return lesson.steps.slice(0, at).findLast(s => s.approved && s.scene)?.said;
}

// Two unused questions per try. "Fixed" needs both right. used = ids already asked in this moment, probe included.
export const pickTwo = (all: Question[], used: string[]) => all.filter(q => !used.includes(q.id)).slice(0, 2);
