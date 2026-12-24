import type { Lesson, Step } from "../shared/contract";
import type { WayName } from "./tools";

export const AGENT_PROMPT = `You help one deaf pupil in a class whose teacher does not know sign language.
The pupil tapped one part of a drawing and said they did not understand it.

GOAL: get the pupil to pick the right pictures for that part, using at most two explanations.
You decide what to do next. You never speak to the pupil. The teacher can stop you at any time.

RULES
- Use only the part ids, steps and examples you are given. Never invent a fact, part or picture.
- First decide: is the problem this part, or the step before it? If you cannot tell, probe.
- When the pupil picks a wrong picture, that picture is your best clue. Say in mixUp what they
  probably confused, and choose the way that fixes that exact mix-up.
- Never repeat a way that failed in this moment. Prefer ways that have not failed here before.
- An example from daily life shows the same thing in a place the pupil knows from home. Use it when
  the pupil does not seem to know what the part is, not when they mixed up the order of the steps.
- If nothing useful is left, call the teacher early. Handing over is a good result.
- "why" is one plain English sentence, 12 words or fewer, that a teacher could read.`;

const brief = (s?: Step) => s?.scene
  ? { id: s.id, said: s.said, parts: s.scene.items.map(({ id, pic, label, move }) => ({ id, pic, label, move })), arrows: s.scene.arrows }
  : null;

// The first user message. Memory is per part and per class, never per child.
export function firstMessage(lesson: Lesson, stepId: string, itemId: string, ways: WayName[], thisMoment: string | null) {
  const steps = lesson.steps.filter(s => s.approved && s.scene);
  const i = steps.findIndex(s => s.id === stepId);
  const { id, pic, label } = steps[i].scene!.items.find(x => x.id === itemId)!;
  return {
    tappedPart: { id, pic, label },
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
    // Only examples the lesson file lists for this part. With none, everyday_example is not offered.
    examples: lesson.examples.filter(e => e.helpsWith.includes(itemId)).map(e => ({ id: e.id, said: e.said, parts: brief({ scene: e.scene } as Step)!.parts })),
    waysAvailable: ways,
  };
}
