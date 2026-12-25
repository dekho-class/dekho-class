import { expect, test } from "vitest";
import { runText, type TextDeps, type TextRequest } from "./textAgent";
import { wrongText } from "./words";

const ABOUT = "پانی 100 ڈگری سے پہلے نہیں ابلتا";
const GOOD = "پانی ٹھنڈا ہو تو نہیں ابلتا۔ ۱۰۰ ڈگری پر ابلتا ہے۔"; // the number in Urdu digits is the same number
type Call = { name: string; args: Record<string, unknown> };
const say = (way: string, text = GOOD): Call => ({ name: `explain_${way}`, args: { why: "The number is hard.", text } });
let n = 0;
const ask = (more = {}): Call => ({ name: "ask_question", args: { why: "Check the meaning.", ask: `پانی کب ابلتا ہے ${++n}؟`, right: "بہت گرم ہو کر", wrong1: "ٹھنڈا ہو کر", wrong2: "رات کو", ...more } });
const teacher: Call = { name: "call_teacher", args: { why: "Nothing useful is left." } };

// answers: is each answer right? approve: the teacher's keys.
function moment(script: (Call | null)[], o: { answers?: boolean[]; approve?: boolean[] } & Partial<TextDeps> = {}) {
  const { answers = [], approve, ...over } = o;
  const seen = { requests: [] as TextRequest[], shown: [] as [string, number][], options: [] as string[][], log: [] as string[] };
  const run = runText({
    about: ABOUT, before: ["آج ہم پانی گرم کریں گے"], level: "Class 4", modelName: "script",
    model: async req => {
      seen.requests.push({ ...req, history: [...req.history] });
      const call = script.shift();
      if (call === undefined) throw new Error("the script ended");
      return { role: "model", parts: call ? [{ functionCall: call }] : [] };
    },
    show: async (text, i) => { seen.shown.push([text, i]); },
    askStudent: async (_, options) => { seen.options.push(options); return answers.shift() ?? true ? "بہت گرم ہو کر" : "رات کو"; },
    askTeacher: approve && (async () => approve.shift()!),
    onLog: l => { seen.log.push(`${l.who} ${l.action}: ${l.result}`); if (l.who === "model") expect(l.why).toBeTruthy(); },
    ...over,
  });
  return { seen, run };
}

test("words: explain, one question with 3 answers, right: finished", async () => {
  const { run, seen } = moment([say("simpler"), ask()]);
  expect(await run).toMatchObject({ outcome: "fixed_first", worked: GOOD, used: ["explain_simpler"] });
  expect(seen.requests.map(r => r.allowed)).toEqual([["explain_simpler", "explain_with_example", "explain_in_steps", "call_teacher"], ["ask_question"]]);
  expect([seen.options.length, seen.options[0].length]).toEqual([1, 3]);
  expect(JSON.parse((seen.requests[0].history[0] as any).parts[0].text)).toMatchObject({ notUnderstood: ABOUT, language: "Urdu", class: "Class 4" });
});

test("words: a wrong answer takes away the way that was used, and the model is told what was picked", async () => {
  const { run, seen } = moment([say("simpler"), ask(), say("in_steps"), ask()], { answers: [false, true] });
  expect(await run).toMatchObject({ outcome: "fixed_second", used: ["explain_simpler", "explain_in_steps"] });
  expect(seen.requests[2].allowed).toEqual(["explain_with_example", "explain_in_steps", "call_teacher"]);
  expect(JSON.stringify(seen.requests[2].history.at(-1))).toContain("رات کو");
  expect(seen.shown.map(x => x[1])).toEqual([1, 2]);
});

test("words: two explanations at most, then the teacher, with the reason and nothing to remember", async () => {
  const { run, seen } = moment([say("simpler"), ask(), say("in_steps"), ask(), say("with_example")], { answers: [false, false] });
  expect(await run).toMatchObject({ outcome: "teacher", reason: "Two explanations did not work.", worked: null });
  expect(seen.requests).toHaveLength(4);
});

test("words: the same way again, a question at the wrong time, no tool, or a long reason is a failed check. Two in a row: teacher", async () => {
  const again = moment([say("simpler"), ask(), say("simpler"), say("in_steps"), ask()], { answers: [false, true] });
  expect((await again.run).outcome).toBe("fixed_second");
  expect(again.seen.log).toContain('code failed_check: tool "explain_simpler" is not offered now');
  const two = moment([ask(), null, say("simpler")]);
  expect(await two.run).toMatchObject({ outcome: "teacher", reason: "The AI made two mistakes in a row." });
  const long = moment([{ name: "explain_simpler", args: { why: "one two three four five six seven eight nine ten eleven twelve thirteen", text: GOOD } }, teacher]);
  expect(await long.run).toMatchObject({ outcome: "teacher", reason: "Nothing useful is left." });
  expect(long.seen.shown).toEqual([]);
});

test("words: a question needs 3 different answers that a student's device can send back, and is never asked twice", async () => {
  for (const bad of [{ wrong1: "بہت گرم ہو کر" }, { wrong2: undefined }, { right: "ا".repeat(81) }, { ask: "When does it boil?" }]) {
    const { run, seen } = moment([say("simpler"), ask(bad), ask()]);
    expect((await run).outcome).toBe("fixed_first");
    expect(seen.log.filter(l => l.includes("failed_check"))).toHaveLength(1);
  }
  const same = ask();
  const { run, seen } = moment([say("simpler"), same, say("in_steps"), same, ask()], { answers: [false, true] });
  expect((await run).outcome).toBe("fixed_second");
  expect(seen.log).toContain("code failed_check: this question was asked before");
});

test("words: every number, every 'not' and the language are kept, and the same words again are no explanation", () => {
  expect(wrongText(ABOUT, GOOD)).toBeNull();
  expect(wrongText(ABOUT, "پانی ٹھنڈا ہو تو نہیں ابلتا۔")).toContain("100");
  expect(wrongText(ABOUT, "پانی 1000 ڈگری پر ابلتا ہے، پہلے نہیں۔")).toContain("100");
  expect(wrongText(ABOUT, "پانی 100 ڈگری پر ابلتا ہے۔")).toContain("not");
  expect(wrongText(ABOUT, "Water does not boil before 100 degrees.")).toContain("Urdu");
  expect(wrongText("Water does not disappear", "The water turns into air you can't see.")).toBeNull();
  expect(wrongText("Water does not disappear", "I know the water goes up.")).toContain("not"); // "know" is not "no"
  expect(wrongText("Light travels 300,000 km a second", "In one second light goes 300000 km.")).toBeNull();
  expect(wrongText("یہ عمل بار بار ہوتا ہے", "یہ عمل بار بار ہوتا ہے۔")).toContain("same words");
});

test("words: 'Ask me first': rejected once, another way. Rejected twice, the teacher", async () => {
  const once = moment([say("simpler"), say("in_steps"), ask()], { approve: [false, true] });
  expect(await once.run).toMatchObject({ outcome: "fixed_first", used: ["explain_simpler", "explain_in_steps"] });
  expect(once.seen.shown).toHaveLength(1);
  expect((await moment([say("simpler"), say("in_steps")], { approve: [false, false] }).run).reason).toMatch(/rejected two/);
});

test("words: T or a question stops it at once, also while the student reads or answers, and a late answer is ignored", async () => {
  const never = () => new Promise<never>(() => {});
  for (const over of [{ model: never }, { show: never }, { askStudent: never }] as Partial<TextDeps>[]) {
    const stop = new AbortController();
    const { run } = moment([say("simpler"), ask()], { ...over, signal: stop.signal });
    setTimeout(() => stop.abort("question"), 5);
    expect(await run).toMatchObject({ outcome: "teacher", reason: "The student has a question.", worked: null });
  }
});

test("words: a slow or failed AI call, 6 calls, or no way left ends with the teacher", async () => {
  expect((await moment([], { model: () => new Promise(() => {}), limits: { callMs: 10 } }).run).reason).toBe("The AI was too slow.");
  expect((await moment([]).run).reason).toBe("The AI call failed.");
  const six = moment([null, say("simpler"), null, ask(), null, say("in_steps"), ask()], { answers: [false] });
  expect(await six.run).toMatchObject({ reason: "The AI used all its calls." });
  expect(six.seen.requests).toHaveLength(6);
  const none = moment([], { used: ["explain_simpler", "explain_with_example", "explain_in_steps"] });
  expect((await none.run).reason).toBe("No other way to explain is left.");
  expect(none.seen.requests).toHaveLength(0);
});
