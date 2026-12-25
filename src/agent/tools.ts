import { z } from "zod";
import { chosen, Way, type Example, type Fix, type Scene } from "../shared/contract";

export type WayName = z.infer<typeof Way>;

// "why" is the log: one plain sentence, 15 words or fewer. A bad argument counts as a failed check.
// The model is told 12: with a real key it wrote 16 or more twice in 13 calls, and each failed check costs the pupil a call.
const why = z.string().trim().min(1).refine(s => s.split(/\s+/).length <= 15, "why must be 15 words or fewer");
const Frame = z.object({ show: z.array(z.string()).min(1), highlight: z.string().nullish() });

export const Args = {
  probe_student: z.object({ why }),
  propose_fix: z.object({ why, mixUp: z.string().trim().min(1), way: Way, frames: z.array(Frame).nullish(), example: z.string().nullish(), text: z.string().nullish() }),
  call_teacher: z.object({ why }),
};
export type ToolName = keyof typeof Args;
export type ProposeArgs = z.infer<typeof Args.propose_fix>;

const WHY = { type: "string", description: "One plain English sentence, 12 words or fewer, that a teacher could read." };
const WAYS: Record<WayName, string> = {
  replay_slower: "replay_slower: the same scene again, slowly, with the tapped part highlighted.",
  go_back_one_step: "go_back_one_step: the step before, then this step, with the shared part highlighted.",
  smaller_steps: "smaller_steps: this scene built up in 2 or 3 frames. You choose which part ids of this step are in each frame. The last frame is always the whole step.",
  everyday_example: "everyday_example: one of the examples from daily life you were given, then this scene. Give its id in example.",
};

// What Gemini is told about the tools. `ways` changes every turn, so a way that was used cannot be picked again.
export const declarations = (ways: WayName[]) => [
  {
    name: "probe_student",
    description: "Ask the pupil one picture question about the step before, to find out whether the problem started there.",
    parametersJsonSchema: { type: "object", properties: { why: WHY }, required: ["why"] },
  },
  {
    name: "propose_fix",
    description: "Propose one explanation. Code builds and checks it, the teacher may be asked first, then the pupil sees the pictures, reads your text beside them, and answers two picture questions.",
    parametersJsonSchema: {
      type: "object",
      required: ["why", "mixUp", "way", "text"],
      properties: {
        why: WHY,
        mixUp: { type: "string", description: "What the pupil probably confused, in a few words." },
        way: { type: "string", enum: ways, description: ways.map(w => WAYS[w]).join(" ") },
        text: { type: "string", description: "What the pupil reads beside the pictures: 1 to 3 short sentences, 30 words at most, in the pupil's language." },
        example: { type: "string", description: "Only for everyday_example: the id of one of the examples you were given." },
        frames: {
          type: "array", minItems: 2, maxItems: 3,
          description: "Only for smaller_steps: the frames, shown one after another.",
          items: {
            type: "object", required: ["show"],
            properties: {
              show: { type: "array", items: { type: "string" }, description: "Part ids of this step to show in this frame." },
              highlight: { type: "string", description: "One part id to highlight in this frame." },
            },
          },
        },
      },
    },
  },
  {
    name: "call_teacher",
    description: "Hand over to the teacher and end. Do this early if nothing useful is left.",
    parametersJsonSchema: { type: "object", properties: { why: WHY }, required: ["why"] },
  },
];

// Code builds every explanation from scenes the teacher already approved. Returns the reason when a check fails.
// itemId: the part the pupil chose, or a choice of several, which all light up. examples: the examples of the lesson
// file that list a chosen part in helpsWith.
export function buildFix(a: ProposeArgs, scene: Scene, before: Scene | undefined, itemId: string, ways: WayName[], examples: Example[] = []): Fix | string {
  if (!ways.includes(a.way)) return `way "${a.way}" is not offered now`;
  if (a.way === "everyday_example") {
    const ex = a.example ? examples.find(e => e.id === a.example) : examples[0];
    if (!ex) return `unknown example "${a.example}"`;
    // The part has the same id in the example, so the pupil sees the same thing light up at home and in the lesson.
    const mine = chosen(itemId);
    return { way: a.way, slow: false, example: ex.id, frames: [{ ...ex.scene, highlight: ex.scene.items.filter(x => mine.includes(x.id)).map(x => x.id).join("+") || undefined }, { ...scene, highlight: itemId }] };
  }
  if (a.way === "replay_slower") return { way: a.way, slow: true, frames: [{ ...scene, highlight: itemId }] };
  if (a.way === "go_back_one_step" && before) {
    const shared = before.items.find(x => scene.items.some(y => y.id === x.id))?.id;
    return { way: a.way, slow: false, frames: [{ ...before, highlight: shared }, { ...scene, highlight: itemId }] };
  }
  if (a.way === "smaller_steps") {
    const frames = a.frames ?? [];
    if (frames.length < 2 || frames.length > 3) return "smaller_steps needs 2 or 3 frames";
    const ids = scene.items.map(x => x.id);
    const unknown = frames.flatMap(f => [...f.show, ...(f.highlight ? [f.highlight] : [])]).find(id => !ids.includes(id));
    if (unknown) return `unknown part id "${unknown}"`;
    return {
      way: a.way, slow: false,
      // The last frame is the whole step again, with what the pupil chose lit, as in every other way. A real model lit
      // up a part that the pupil had not chosen.
      frames: frames.map((f, n) => n === frames.length - 1 ? { ...scene, highlight: itemId } : ({
        items: scene.items.filter(x => f.show.includes(x.id)),
        arrows: scene.arrows.filter(r => f.show.includes(r.from) && f.show.includes(r.to)),
        highlight: f.highlight ?? undefined,
      })),
    };
  }
  return `way "${a.way}" is not built`;
}
