import { beforeEach, expect, test, vi } from "vitest";

vi.stubGlobal("location", { search: "" });
vi.mock("../store/db", () => ({ openLesson: vi.fn(), saveLesson: vi.fn(), saveResult: vi.fn() }));
const { fixWords, getState, loadClean, set, submit } = await import("./controller");

const scene = (pic: string) => ({ items: [{ id: pic, pic, slot: "A1", label: "سورج", move: "none" }], arrows: [] });
let answer: () => unknown;
vi.stubGlobal("fetch", async (url: string) => ({ ok: true, json: async () => (url === "/api/draw" ? answer() : { hasKey: true, callsToday: 0 }) }));

// The class was shown steps 1 to 3, step 2 is on the board, and the teacher is correcting it.
const said = "گرم پانی بھاپ بنتا ہے";
function fixStep2(askFirst = false) {
  loadClean("water-cycle");
  const saved = { sun: { fix: { way: "replay_slower" as const, frames: [], slow: true }, worked: 1, tried: 1 } };
  const lesson = getState().lesson;
  set({
    lesson: { ...lesson, steps: lesson.steps.map(x => (x.id === "s2" ? { ...x, savedFixes: saved } : x)) },
    cursor: 1, onBoard: "s2", seen: ["s1", "s2", "s3"], askFirst, taps: { board: "vapour", ali: "sun" }, at: { ali: "s1" },
    line: [{ who: "sara", meaning: "dont_understand", input: "button", stepId: "s2", itemId: "vapour" }, { who: "omar", meaning: "question", input: "button", stepId: "s2", itemId: "" }],
    fixing: { target: "s2", said: "x" },
  });
  return getState().fixing!;
}
beforeEach(() => { answer = () => ({ canDraw: true, scene: scene("sun") }); });

test("words only: the sentence changes, and the drawing and its saved explanation stay", async () => {
  const f = fixStep2(), old = getState().lesson.steps[1];
  expect(await fixWords(f, ` ${said} `, false)).toBeNull();
  expect(getState().lesson.steps[1]).toEqual({ ...old, said });
  expect(getState().fixing).toBeNull();
});

test("draw again: the step keeps its place and stays on the board, and nothing of the old drawing is left on it", async () => {
  expect(await fixWords(fixStep2(), said, true)).toBeNull();
  const s = getState(), step = s.lesson.steps[1];
  expect(s.lesson.steps.map(x => x.id)).toEqual(["s1", step.id, "s3", "s4", "s5"]);
  expect(step).toMatchObject({ said, scene: scene("sun"), madeBy: "ai", savedFixes: {} });
  expect(s.onBoard).toBe(step.id);
  expect(s.seen).toEqual(["s1", step.id, "s3"]);
  expect(s.taps).toEqual({ ali: "sun" });                                           // Ali was looking at step 1
  expect(s.line.map(x => [x.who, x.stepId])).toEqual([["omar", step.id]]); // a question is never lost
});

test("with 'Ask me first' the class does not see the new drawing before the teacher's key", async () => {
  await fixWords(fixStep2(true), said, true);
  const s = getState(), { id } = s.lesson.steps[1];
  expect([s.onBoard, s.cursor, s.line[0].stepId]).toEqual(["s1", 1, "s1"]);
  expect(s.seen).not.toContain(id);
});

test("a failed call, a rejected drawing, an empty box or Cancel changes nothing", async () => {
  const unchanged = async (go: (f: ReturnType<typeof fixStep2>) => Promise<string | null>, reason: string | null) => {
    const f = fixStep2(), before = getState().lesson;
    const got = await go(f);
    if (reason) expect(got).toContain(reason); else expect(got).toBeNull();
    expect(getState().lesson).toBe(before);
  };
  await unchanged(f => fixWords(f, " ۔ ", true), "Write a sentence");
  answer = () => ({ canDraw: true, scene: scene("no_such_picture") });
  await unchanged(f => fixWords(f, said, true), "rejected");
  answer = () => { throw new Error("no internet"); };
  await unchanged(f => fixWords(f, said, true), "no internet");
  answer = () => { set({ fixing: null }); return { canDraw: true, scene: scene("sun") }; };
  await unchanged(f => fixWords(f, said, true), null);
});

test("a corrected sentence with nothing to draw becomes text in the same place", async () => {
  answer = () => ({ canDraw: false });
  await fixWords(fixStep2(), said, true);
  expect(getState().lesson.steps[1]).toMatchObject({ said, scene: null });
  expect(getState().notice[getState().lesson.steps[1].id]).toContain("Shown as text");
});

test("a passage: a failed call and classroom talk stay in a list for the teacher, and the lesson goes on", async () => {
  vi.useFakeTimers(); // a drawing stays on the board for some seconds before the next one
  loadClean("live");
  set({ askFirst: false });
  const answers = [() => { throw new Error("too slow"); }, () => ({ canDraw: false, skip: true }), () => ({ canDraw: true, scene: scene("sun"), missing: "heat" }), () => ({ canDraw: true, scene: scene("sun") })];
  answer = () => answers.shift()!();
  await submit("پہلا جملہ ہے۔ دوسرا جملہ ہے۔ تیسرا جملہ ہے۔ چوتھا جملہ ہے۔");
  await vi.advanceTimersByTimeAsync(6_000);
  vi.useRealTimers();
  expect(getState().lesson.steps).toHaveLength(2);
  const s = getState();
  expect(s.missed.map(m => m.why)).toEqual([expect.stringContaining("too slow"), expect.stringContaining("classroom talk")]);
  expect(s.missed[0].said).toContain("پہلا");
  expect(s.notice[s.lesson.steps[0].id]).toContain("heat"); // still there after the next drawing
});
