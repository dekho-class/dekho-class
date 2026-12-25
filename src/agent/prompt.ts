import { chosen, type Lesson, type Step } from "../shared/contract";
import { isUrdu } from "../shared/script";
import type { WayName } from "./tools";

export const AGENT_PROMPT = `You help one deaf pupil in a class whose teacher does not know sign language.
The pupil tapped one part of a drawing, or several parts, or the whole drawing, and said they did
not understand.

GOAL: get the pupil to pick the right pictures for what they tapped, using at most two explanations.
You decide what to do next. The pupil reads only the text of propose_fix. The teacher can stop you at any time.

RULES
- Use only the part ids, steps and examples you are given. Never invent a fact, part or picture.
- tappedPart is one part. tappedParts is several: the pupil does not see how they belong together,
  so choose a way that shows that. With wholeDrawing the pupil did not follow the step at all:
  build it up in smaller steps, or start from the step before.
- First decide: is the problem here, or in the step before? If you cannot tell, probe.
- When the pupil picks a wrong picture, that picture is your best clue. Say in mixUp what they
  probably confused, and choose the way that fixes that exact mix-up.
- Never repeat a way that failed in this moment. Prefer ways that have not failed here before.
- An example from daily life shows the same thing in a place the pupil knows from home. Use it when
  the pupil does not seem to know what the part is, not when they mixed up the order of the steps.
- text is a short explanation that the pupil reads beside the pictures. Write it in the language named in
  language, in its own script, for the class named in class: 1 to 3 short sentences, 30 words at most, everyday
  words. Many deaf pupils find reading hard. Explain what was tapped, and clear up the mix-up when you know it.
  You may use words of your own. Say only what is true, and nothing against what the teacher said. Keep every
  "not". Call a part by its label, never by its id. Never write about the pupil, the teacher or the questions.
  A second text says it in another way than the first.
- If nothing useful is left, call the teacher early. Handing over is a good result.
- "why" is one plain English sentence, 12 words or fewer, that a teacher could read.`;

const brief = (s?: Step) => s?.scene
  ? { id: s.id, said: s.said, parts: s.scene.items.map(({ id, pic, label, move }) => ({ id, pic, label, move })), arrows: s.scene.arrows }
  : null;

// The first user message. Memory is per part and per class, never per child.
export function firstMessage(lesson: Lesson, stepId: string, itemId: string, ways: WayName[], thisMoment: string | null) {
  const steps = lesson.steps.filter(s => s.approved && s.scene);
  const i = steps.findIndex(s => s.id === stepId);
  const mine = chosen(itemId), all = steps[i].scene!.items;
  const parts = all.filter(x => mine.includes(x.id)).map(({ id, pic, label }) => ({ id, pic, label }));
  return {
    ...(parts.length === 1 ? { tappedPart: parts[0] } : { tappedParts: parts, wholeDrawing: parts.length === all.length }),
    step: brief(steps[i]),
    stepBefore: brief(steps[i - 1]),
    stepAfter: brief(steps[i + 1]),
    memory: {
      thisMoment,
      earlierMoments: lesson.moments.filter(m => m.stepId === stepId && m.itemId === itemId).slice(-5).map(m => ({
        outcome: m.outcome,
        tries: m.tries.map(t => ({ way: t.way, shown: t.approved, right: t.right })), // not shown: the teacher rejected it
        wrongPictures: m.log.map(l => l.result).filter(r => r.includes("wanted")),
      })),
    },
    // Only examples the lesson file lists for a chosen part. With none, everyday_example is not offered.
    examples: lesson.examples.filter(e => e.helpsWith.some(id => mine.includes(id))).map(e => ({ id: e.id, said: e.said, parts: brief({ scene: e.scene } as Step)!.parts })),
    waysAvailable: ways,
    language: isUrdu(steps[i].said) ? "Urdu" : "English", class: lesson.level ?? "primary school",
  };
}
