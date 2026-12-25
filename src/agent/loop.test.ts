import { expect, test } from "vitest";
import { PICTURES } from "../drawing/pictures";
import type { Question } from "../shared/checks";
import { cleanLesson } from "../store/lessons";
import { fakeModel, type Call } from "./fakeModel";
import type { Fix } from "../shared/contract";
import { runMoment, type Deps, type ModelFn, type ModelRequest } from "./loop";

// Scripted tool calls
const probe = { name: "probe_student", args: { why: "Check whether the step before was clear." } };
const fix = (way: string, extra = {}) => ({ name: "propose_fix", args: { why: `Try ${way} for this mix-up.`, mixUp: "cloud and sea", way, ...extra } });
const ghost = fix("smaller_steps", { frames: [{ show: ["ghost"] }, { show: ["vapour"] }] });
// A student
const right = (q: Question) => q.answer;
const wrong = (q: Question) => q.options.find(o => o !== q.answer)!;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const never: ModelFn = () => new Promise(() => {});

// One moment on step 2, part "vapour", of the water cycle, unless the test says otherwise.
// answers: one per question, then all right. approve: one per teacher key, then all Enter.
function moment(script: ModelFn | Call[], o: { answers?: ((q: Question) => string)[]; approve?: boolean[] } & Partial<Deps> = {}) {
  const { answers = [], approve = [], ...over } = o;
  const model = typeof script === "function" ? script : fakeModel(script);
  const seen = { requests: [] as ModelRequest[], questions: [] as string[], shown: [] as string[], teacherAsked: 0 };
  const run = runMoment({
    lesson: cleanLesson("water-cycle"), stepId: "s2", itemId: "vapour", allPics: Object.keys(PICTURES),
    input: "button", tag: "rehearsal", modelName: "fake model",
    model: (req, signal) => { seen.requests.push({ ...req, history: [...req.history] }); return model(req, signal); },
    askTeacher: async () => { seen.teacherAsked++; return approve.shift() ?? true; },
    showFix: async f => { seen.shown.push(f.way); },
    askStudent: async q => { seen.questions.push(q.id); return (answers.shift() ?? right)(q); },
    ...over,
  });
  return { seen, run };
}

test("1. probe, fix, both right: fixed_first, and the fix is saved", async () => {
  const { run, seen } = moment([probe, fix("go_back_one_step")]);
  const { moment: m, lesson } = await run;
  expect(m.outcome).toBe("fixed_first");
  expect(lesson.steps[1].savedFixes.vapour).toMatchObject({ worked: 1, tried: 1, fix: { way: "go_back_one_step" } });
  expect(lesson.moments).toHaveLength(1);
  expect(seen.questions).toHaveLength(3);
});

test("2. fix, one of two right, another way, both right: fixed_second", async () => {
  const { run } = moment([fix("replay_slower"), fix("go_back_one_step")], { answers: [right, wrong] });
  const { moment: m, lesson } = await run;
  expect(m.outcome).toBe("fixed_second");
  expect(m.tries.map(t => t.right)).toEqual([[true, false], [true, true]]);
  expect(lesson.steps[1].savedFixes.vapour.fix.way).toBe("go_back_one_step");
});

test("3. two tries, still wrong: teacher (limit: 2 explanations)", async () => {
  const { run, seen } = moment([fix("replay_slower"), fix("go_back_one_step"), fix("smaller_steps")], { answers: [wrong, wrong, wrong, wrong] });
  const { moment: m, lesson } = await run;
  expect(m.outcome).toBe("teacher");
  expect(seen.shown).toHaveLength(2);
  expect(seen.requests).toHaveLength(2);
  expect(lesson.steps[1].savedFixes.vapour).toBeUndefined();
});

test("4. teacher rejects once: a different way is offered. Rejects twice: teacher (limit: 2 rejections)", async () => {
  const once = moment([fix("replay_slower"), fix("go_back_one_step")], { approve: [false] });
  expect((await once.run).moment.outcome).toBe("fixed_first");
  expect(once.seen.requests[1].ways).toEqual(["everyday_example", "go_back_one_step", "smaller_steps"]);
  expect(once.seen.requests[1].allowed).toEqual(["propose_fix", "call_teacher"]);

  const twice = moment([fix("replay_slower"), fix("go_back_one_step"), fix("smaller_steps")], { approve: [false, false] });
  const m = (await twice.run).moment;
  expect(m.outcome).toBe("teacher");
  expect(m.reason).toMatch(/rejected two/);
  expect(twice.seen.shown).toEqual([]);
});

test("5. unknown part id twice: teacher (limit: 2 failed checks in a row)", async () => {
  const { run, seen } = moment([ghost, ghost, fix("replay_slower")]);
  const m = (await run).moment;
  expect(m.outcome).toBe("teacher");
  expect(m.reason).toMatch(/two mistakes/);
  expect(seen.teacherAsked).toBe(0);
  expect(m.log.filter(l => l.action === "failed_check")).toHaveLength(2);
});

test("6. T pressed while the model is thinking: stops, and the late answer is ignored", async () => {
  const key = new AbortController();
  const late: ModelFn = async () => { await sleep(40); return { parts: [{ functionCall: fix("replay_slower") }] }; };
  const { run, seen } = moment(late, { signal: key.signal });
  setTimeout(() => key.abort(), 10);
  const m = (await run).moment;
  expect(m.outcome).toBe("teacher");
  expect(m.reason).toMatch(/took over/);
  await sleep(60);
  expect(seen.teacherAsked).toBe(0);
  expect(seen.shown).toEqual([]);
});

test("6b. \"I have a question\" pressed during a moment: stops the agent, and the reason says so", async () => {
  const key = new AbortController();
  const { run } = moment(never, { signal: key.signal });
  setTimeout(() => key.abort("question"), 10);
  const m = (await run).moment;
  expect(m.outcome).toBe("teacher");
  expect(m.reason).toBe("The student has a question.");
  expect(m.log.at(-2)).toMatchObject({ who: "student", action: "question button" });
});

test("7. timeout with a saved fix: the saved fix is shown. Without one: teacher (limit: 8 s for one call)", async () => {
  const withFix = (await moment([fix("replay_slower")]).run).lesson;

  // The saved fix needs no AI at all when it works.
  const works = moment(never, { lesson: withFix, limits: { callMs: 20 } });
  const a = await works.run;
  expect(works.seen.shown).toEqual(["replay_slower"]);
  expect(works.seen.requests).toHaveLength(0);
  expect(a.moment.outcome).toBe("fixed_first");
  expect(a.lesson.steps[1].savedFixes.vapour).toMatchObject({ worked: 2, tried: 2 });

  // When it does not work, the AI is asked, times out, and the teacher is called.
  const fails = moment(never, { lesson: withFix, limits: { callMs: 20 }, answers: [wrong] });
  const b = await fails.run;
  expect(fails.seen.shown).toEqual(["replay_slower"]);
  expect(b.moment.outcome).toBe("teacher");
  expect(b.moment.reason).toMatch(/too slow/);
  expect(b.lesson.steps[1].savedFixes.vapour).toMatchObject({ worked: 1, tried: 2 });

  const none = moment(never, { limits: { callMs: 20 } });
  const c = (await none.run).moment;
  expect(none.seen.shown).toEqual([]);
  expect(c.outcome).toBe("teacher");
  expect(c.reason).toMatch(/too slow/);
});

test("8. step 1: probe_student is never offered", async () => {
  const { run, seen } = moment([fix("replay_slower"), fix("smaller_steps", { frames: [{ show: ["sun"] }, { show: ["sun", "sea"], highlight: "sun" }] })],
    { stepId: "s1", itemId: "sun", answers: [wrong] });
  expect((await run).moment.outcome).toBe("fixed_second");
  expect(seen.requests).toHaveLength(2);
  for (const r of seen.requests) {
    expect(r.allowed).not.toContain("probe_student");
    expect(r.ways).not.toContain("go_back_one_step");
  }
});

test("9. a way already used is never offered again", async () => {
  const { run, seen } = moment([fix("replay_slower"), fix("replay_slower"), fix("go_back_one_step")], { answers: [wrong] });
  const m = (await run).moment;
  expect(seen.requests[0].ways).toContain("replay_slower");
  expect(seen.requests[1].ways).not.toContain("replay_slower");
  expect(m.log.some(l => l.action === "failed_check" && l.result.includes("not offered"))).toBe(true); // asking for it again fails the check
  expect(m.outcome).toBe("fixed_second");
});

test("10. six calls without an ending: teacher (limit: 6 model calls)", async () => {
  const bad = ghost;
  const { run, seen } = moment([probe, bad, fix("replay_slower"), bad, fix("go_back_one_step"), bad, fix("smaller_steps")],
    { approve: [false, true], answers: [right, wrong, wrong] });
  const m = (await run).moment;
  expect(m.outcome).toBe("teacher");
  expect(m.reason).toMatch(/all its calls/);
  expect(seen.requests).toHaveLength(6);
});

test("11. every model line in the log has a why", async () => {
  const { run } = moment([probe, fix("replay_slower"), { name: "call_teacher", args: { why: "Nothing useful is left to try." } }], { answers: [right, wrong] });
  const m = (await run).moment;
  const lines = m.log.filter(l => l.who === "model");
  expect(lines).toHaveLength(3);
  for (const l of lines) expect(l.why).toBeTruthy();
  expect(m.reason).toBe("Nothing useful is left to try.");
});

test("12. the same question never appears twice in one moment", async () => {
  const { run, seen } = moment([probe, fix("replay_slower"), fix("go_back_one_step")], { answers: [wrong, wrong, wrong, wrong, wrong] });
  await run;
  expect(seen.questions).toHaveLength(5);
  expect(new Set(seen.questions).size).toBe(5);
});

test("limit: total time waiting for the AI", async () => {
  const slowProbe: ModelFn = async () => { await sleep(30); return { parts: [{ functionCall: probe }] }; };
  const { run, seen } = moment(slowProbe, { limits: { totalAiMs: 50 } });
  const m = (await run).moment;
  expect(seen.requests).toHaveLength(2);
  expect(m.outcome).toBe("teacher");
  expect(m.reason).toMatch(/all its time/);
});

test("a why longer than 15 words fails the check", async () => {
  const long = { name: "call_teacher", args: { why: "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen" } };
  const m = (await moment([long, long]).run).moment;
  expect(m.reason).toMatch(/two mistakes/);
});

test("memory: the next moment on the same part is told what happened before", async () => {
  const first = await moment([fix("replay_slower"), fix("go_back_one_step")], { answers: [wrong, wrong, wrong, wrong] }).run;
  const second = moment([fix("smaller_steps", { frames: [{ show: ["vapour"] }, { show: ["sea", "vapour"] }] })], { lesson: first.lesson });
  await second.run;
  const told = JSON.parse((second.seen.requests[0].history[0] as { parts: { text: string }[] }).parts[0].text);
  expect(told.memory.earlierMoments).toHaveLength(1);
  expect(told.memory.earlierMoments[0].tries.map((t: { way: string }) => t.way)).toEqual(["replay_slower", "go_back_one_step"]);
  expect(told.memory.earlierMoments[0].wrongPictures.join(" ")).toContain("wanted");
  expect(told.tappedPart.id).toBe("vapour");
});

test("smaller steps end on the whole step, with what the pupil chose lit, whatever the model asked for", async () => {
  const shown: Fix[] = [];
  await moment([fix("smaller_steps", { frames: [{ show: ["sun"], highlight: "sun" }, { show: ["sun", "sea"], highlight: "sun" }] })], { itemId: "vapour+sea", showFix: async f => { shown.push(f); } }).run;
  expect(shown[0].frames.map(f => [f.items.length, f.highlight])).toEqual([[1, "sun"], [3, "vapour+sea"]]);
});

test("16. the teacher is not asked: the explanation is shown at once, and the log says so", async () => {
  const { run, seen } = moment([fix("replay_slower")], { askTeacher: undefined });
  const { moment: m } = await run;
  expect(m.outcome).toBe("fixed_first");
  expect(seen.shown).toEqual(["replay_slower"]);
  expect(m.log.filter(l => l.who === "teacher")).toEqual([]);
  expect(m.log.find(l => l.action === "not_asked")?.result).toMatch(/replay_slower: shown without asking/);
});

test("17. an everyday example: offered only for a part the lesson file has one for, then shown before this step", async () => {
  const shown: Fix[] = [];
  const { run, seen } = moment([fix("everyday_example", { example: "ghost" }), fix("everyday_example", { example: "wet_shirt" })], { showFix: async f => { shown.push(f); } });
  const { moment: m, lesson } = await run;
  const told = JSON.parse((seen.requests[0].history[0] as { parts: { text: string }[] }).parts[0].text);
  expect(told.examples.map((e: { id: string }) => e.id)).toEqual(["teapot", "wet_shirt"]);
  expect(seen.requests[0].ways).toContain("everyday_example");
  expect(m.log.find(l => l.action === "failed_check")?.result).toBe('unknown example "ghost"');
  expect(shown[0]).toMatchObject({ way: "everyday_example", example: "wet_shirt" });
  expect(shown[0].frames.map(f => f.items.map(x => x.pic))).toEqual([["sun", "shirt", "vapour"], lesson.steps[1].scene!.items.map(x => x.pic)]);
  expect(shown[0].frames.map(f => f.highlight)).toEqual(["vapour", "vapour"]);
  expect(m.outcome).toBe("fixed_first");
  expect(lesson.steps[1].savedFixes.vapour.fix.example).toBe("wet_shirt");

  // The cloud has no example in the lesson file: the way is not offered, and asking for it fails the check.
  const none = moment([fix("everyday_example"), fix("replay_slower")], { stepId: "s3", itemId: "cloud" });
  const m2 = (await none.run).moment;
  expect(none.seen.requests[0].ways).not.toContain("everyday_example");
  expect(m2.log.find(l => l.action === "failed_check")?.result).toMatch(/not offered/);
});

test("18. several parts chosen: the AI is told all of them, all light up, each gets its own question, and the fix is saved for that choice", async () => {
  const shown: Fix[] = [];
  const { run, seen } = moment([fix("replay_slower")], { itemId: "sun+vapour", showFix: async f => { shown.push(f); } });
  const { moment: m, lesson } = await run;
  const told = JSON.parse((seen.requests[0].history[0] as { parts: { text: string }[] }).parts[0].text);
  expect(told.tappedPart).toBeUndefined();
  expect(told.tappedParts.map((p: { id: string }) => p.id)).toEqual(["sun", "vapour"]);
  expect(told.wholeDrawing).toBe(false);
  expect(told.examples.map((e: { id: string }) => e.id)).toEqual(["teapot", "wet_shirt"]); // an example for either part counts
  expect(shown[0].frames.at(-1)!.highlight).toBe("sun+vapour");
  expect(seen.questions).toEqual(["gap:s2:sun", "gap:s2:vapour"]);
  expect(m).toMatchObject({ outcome: "fixed_first", itemId: "sun+vapour" });
  expect(Object.keys(lesson.steps[1].savedFixes)).toEqual(["sun+vapour"]);

  // The whole drawing, with the fake model's own plan. The example lights up the chosen parts it has.
  const all = moment(fakeModel(), { itemId: "sun+vapour+sea", stepId: "s2", showFix: async f => { shown.push(f); } });
  const m2 = (await all.run).moment;
  const told2 = JSON.parse((all.seen.requests[0].history[0] as { parts: { text: string }[] }).parts[0].text);
  expect(told2.wholeDrawing).toBe(true);
  expect(shown[1]).toMatchObject({ way: "everyday_example", frames: [{ highlight: "vapour" }, { highlight: "sun+vapour+sea" }] });
  expect(m2.outcome).toBe("fixed_first");
});

test("the AI's words go with the pictures when they pass the checks, and are left out when they do not: the pictures still show", async () => {
  const shown: Fix[] = [], showFix = async (f: Fix) => { shown.push(f); };
  const good = "گرم پانی بھاپ بن کر اوپر جاتا ہے۔";
  const a = await moment([probe, fix("replay_slower", { text: good })], { showFix }).run;
  expect(shown[0].text).toBe(good);
  expect(a.moment.log.find(l => l.action === "in_words")?.result).toBe(good);
  expect(a.lesson.steps[1].savedFixes.vapour.fix.text).toBe(good);
  for (const text of ["The water becomes vapour.", "پانی ".repeat(100), cleanLesson("water-cycle").steps[1].said]) { // another language, too long, the same sentence again
    const b = await moment([probe, fix("replay_slower", { text })], { showFix }).run;
    expect(shown.at(-1)!.text).toBeUndefined();
    expect(b.moment.outcome).toBe("fixed_first");
    expect(b.moment.log.map(l => l.action)).toContain("words_left_out");
  }
});
