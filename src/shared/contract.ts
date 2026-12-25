import { z } from "zod";

// Board is a grid: columns A-D (left to right), rows 1-3 (top to bottom).
export const Slot = z.enum(["A1","B1","C1","D1","A2","B2","C2","D2","A3","B3","C3","D3"]);
export const Move = z.enum(["none","rise","fall","left","right","grow","shrink","pulse"]);
export const Way  = z.enum(["replay_slower","go_back_one_step","smaller_steps","everyday_example"]);

export const Item = z.object({
  id: z.string(),            // unique inside its scene; keep the same id for the same thing across steps
  pic: z.string(),           // a key in src/drawing/pictures.ts, or the name of the picture in src
  slot: Slot,
  label: z.string(),         // Urdu, 1-3 words
  move: Move.default("none"),
  // A picture the AI made because the library has none: the picture itself, kept inside the scene. Never a link.
  src: z.string().startsWith("data:image/svg+xml;base64,").max(40_000).optional(),
});
export const Arrow = z.object({ from: z.string(), to: z.string() }); // item ids in the same scene
export const Scene = z.object({
  items: z.array(Item).min(1).max(5),
  arrows: z.array(Arrow).max(4).default([]),
  highlight: z.string().optional(), // the parts to emphasise: one item id, or a choice of several (see `chosen`)
});

export const Fix = z.object({
  way: Way,
  frames: z.array(Scene).min(1).max(3), // shown one after another
  slow: z.boolean().default(false),
  example: z.string().optional(),       // everyday_example: the id of the example in the first frame
  text: z.string().max(400).optional(), // what the student reads beside the pictures. The AI wrote it and code checked it. Not there: pictures alone
});
export const SavedFix = z.object({ fix: Fix, worked: z.number(), tried: z.number() });

export const Step = z.object({
  id: z.string(),
  said: z.string(),                       // the teacher's Urdu sentence
  scene: Scene.nullable(),                // null = "no picture yet"
  image: z.string().startsWith("data:image/").optional(), // the teacher's own picture, kept inside the lesson. Never a link.
  approved: z.boolean(),
  madeBy: z.enum(["hand","ai"]),
  savedFixes: z.record(z.string(), SavedFix).default({}), // key = the choice of parts it worked for: one item id, or several
});
export const Example = z.object({ id: z.string(), helpsWith: z.array(z.string()), said: z.string(), scene: Scene });

export const LogLine = z.object({
  ms: z.number(),                         // since the moment began
  who: z.enum(["model","code","teacher","student"]),
  action: z.string(),
  why: z.string().optional(),             // required when who = "model"
  result: z.string(),
});
export const Moment = z.object({
  id: z.string(), at: z.string(), stepId: z.string(), itemId: z.string(),
  input: z.enum(["button","sign"]),
  tag: z.enum(["rehearsal","demo","hearing_adult"]),
  tries: z.array(z.object({ way: Way, approved: z.boolean(), questionIds: z.array(z.string()), right: z.array(z.boolean()) })),
  outcome: z.enum(["fixed_first","fixed_second","teacher"]),
  reason: z.string(),
  log: z.array(LogLine),
});
export const Lesson = z.object({
  schemaVersion: z.literal(1),
  id: z.string(), title: z.string(),
  lang: z.enum(["ur", "en"]).optional(),  // what the teacher speaks. Not there: Urdu
  created: z.string().optional(),         // a lesson the teacher started
  subject: z.string().max(40).optional(), // what is taught, for example "Science"
  level: z.string().max(40).optional(),   // who is taught, for example "Class 4": words are explained for this level
  steps: z.array(Step), examples: z.array(Example).default([]), moments: z.array(Moment).default([]),
});

export type Item = z.infer<typeof Item>;   export type Scene = z.infer<typeof Scene>;
export type Step = z.infer<typeof Step>;   export type Fix = z.infer<typeof Fix>;
export type Lesson = z.infer<typeof Lesson>; export type Moment = z.infer<typeof Moment>;
export type Example = z.infer<typeof Example>;
export type LogLine = z.infer<typeof LogLine>;

// A student may choose one part, several, or the whole drawing. A choice is one string: one part id, or several joined
// with "+" in the order of the scene. A fix is saved under it and a moment is counted under it. One part is its plain
// id, as it always was, so lessons saved before still open.
// ponytail: a part id with "+" in it would be read as two. The AI's ids are plain words; escape them if that changes.
export const chosen = (choice?: string | null) => (choice ? choice.split("+") : []);
export const ALL = "*"; // what a tap on "Whole drawing" or on the sentence sends, where a tap on a part sends its id
// How a choice is named to the teacher: "part 2", "parts 1 and 3" or "the whole drawing". Never a child's name.
export function nameParts(scene: Scene | null | undefined, choice: string): string {
  const ns = chosen(choice).map(id => (scene?.items.findIndex(x => x.id === id) ?? -1) + 1).filter(Boolean);
  return ns.length > 1 && ns.length === scene!.items.length ? "the whole drawing" : ns.length > 1 ? `parts ${ns.slice(0, -1).join(", ")} and ${ns.at(-1)}` : `part ${ns[0] ?? "?"}`;
}
