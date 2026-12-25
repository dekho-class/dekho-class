// Real AI calls with the key in .env: 12 sentences to draw and 6 confused moments.
// It costs money, so it is never part of `npm run check`.
//   npm run real                                         the model named in .env
//   npm run real -- claude-haiku-5-5 claude-sonnet-5-6   one run per model, to compare them
//   npm run real -- cap=3                                stop before 3 US dollars (default 1.50 for each model)
//   npm run real -- words                                only the agent for words, for less than 1 cent
// The report is also saved in server/.cache/real-check.txt. The key is never printed.
import type { Content } from "@google/genai";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { runMoment } from "../src/agent/loop.ts";
import { runText } from "../src/agent/textAgent.ts";
import { PICTURES } from "../src/drawing/pictures.ts";
import { checkScene } from "../src/drawing/rules.ts";
import type { Question } from "../src/shared/checks.ts";
import type { Scene } from "../src/shared/contract.ts";
import { LIMITS } from "../src/shared/limits.ts";
import { cleanLesson } from "../src/store/lessons.ts";
import { draw, explain, warmUp } from "./draw.ts";
import { agentTurn, hasKey, modelName, pictureModel, tokens } from "./model.ts";

try { process.loadEnvFile(); } catch { /* no .env */ }

// ponytail: US dollars per million tokens (input, output), typed in from Anthropic's price list in December 2026.
// A model that is not listed is reported in tokens only, and the cap cannot stop it.
const PRICE: Record<string, [number, number]> = {
  "claude-haiku-5-5": [0.1, 0.5], "claude-sonnet-5-6": [2, 10], "claude-opus-5-6": [4, 20],
};

const args = process.argv.slice(2);
const cap = Number(args.find(a => a.startsWith("cap="))?.slice(4) ?? 1.5);
const wordsOnly = args.includes("words");
const models = args.filter(a => !a.startsWith("cap=") && a !== "words");

const report: string[] = [];
const say = (line = "") => { console.log(line); report.push(line); };
const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

// The check has its own kept pictures, emptied at the start: every run makes its pictures again, and the class's are not touched.
process.env.DEKHO_PICTURES_FILE = "server/.cache/real-pictures.json";

// want: pictures a right drawing must have. make: a new picture is welcome here; anywhere else it is a mistake,
// because the library already covers the sentence. null: the library has no picture for its main thing, so the right answer
// is a new picture made for it, or "no picture yet", or a drawing of the rest that names what it left out.
// kind: the sentence has nothing to draw. "text" must be kept as a text step, "skip" is classroom talk and must be left out.
const SENTENCES: { said: string; english: string; want: string[] | null; after?: number; make?: boolean; kind?: "text" | "skip" }[] = [
  { said: "سورج سمندر کے پانی کو گرم کرتا ہے", english: "The sun heats the water of the sea", want: ["sun", "sea"] },
  { said: "گرم پانی بھاپ بن کر اوپر اٹھتا ہے", english: "The warm water turns to vapour and rises (drawn after sentence 1)", want: ["vapour"], after: 0 },
  { said: "بادل سے بارش گرتی ہے", english: "Rain falls from the cloud", want: ["cloud", "rain"] },
  { said: "بیج سے پودا اگتا ہے", english: "A plant grows from a seed", want: ["seed", "sprout"] },
  { said: "مچھلی دریا میں رہتی ہے", english: "The fish lives in the river", want: ["fish", "river"] },
  { said: "مقناطیس لوہے کو کھینچتا ہے", english: "A magnet pulls iron", want: ["magnet", "iron_bolt"] },
  { said: "شہد کی مکھی پھول پر بیٹھتی ہے", english: "The bee sits on the flower", want: ["bee", "flower"] },
  { said: "ہاتھی جنگل میں رہتا ہے", english: "The elephant lives in the forest (the elephant is in the library since Friday night)", want: ["elephant"] },
  { said: "سورج سمندر کے پانی کو گرم کرتا ہے پھر بادل سے بارش گرتی ہے", english: "Speech with no full stop, two sentences: it must draw the first (sun, sea) and leave the rain for the next drawing", want: ["sun", "sea"] },
  { said: "پتے میں کلوروفل سورج کی روشنی جذب کرتا ہے", english: "Chlorophyll in the leaf takes in sunlight (the library has no chlorophyll: a new picture is made, or it draws the rest and says so)", want: ["leaf", "sun"], make: true },
  { said: "یہ عمل بار بار ہوتا رہتا ہے", english: "This goes on again and again (nothing to draw: it must be kept as text)", want: null, kind: "text" },
  { said: "سب بچے اپنی کتابیں کھولیں", english: "All children, open your books (classroom talk: it must be left out)", want: null, kind: "skip" },
];

// The newest parts, in a report of their own: a lesson in English, and the agent for words.
// Nothing here is marked right or wrong by code, except the pictures: a person reads it.
const ENGLISH: { said: string; want: string[] | "text" | "skip" }[] = [
  { said: "The sun heats the water of the sea", want: ["sun", "sea"] },
  { said: "Rain falls from the cloud", want: ["cloud", "rain"] },
  { said: "This happens again and again", want: "text" },
  { said: "Everyone open your books please", want: "skip" },
];
// right: does the student pick the right answer, one for each question. The end that is planned follows from it.
const UNCLEAR: { about: string; sentence?: string; before: string[]; right: boolean[] }[] = [
  { about: "یہ عمل بار بار ہوتا رہتا ہے", before: ["بادل سے پہاڑ پر بارش برستی ہے", "بارش کا پانی دریا سے ہو کر واپس سمندر میں جاتا ہے"], right: [true] },
  { about: "عملِ تبخیر", sentence: "حرارت بڑھنے سے عملِ تبخیر تیز ہو جاتا ہے", before: ["سورج سمندر کے پانی کو گرم کرتا ہے"], right: [false, true] },
  { about: "پانی 100 ڈگری سے پہلے نہیں ابلتا", before: ["آج ہم پانی کو گرم کریں گے"], right: [true] },
  { about: "پودے اپنی خوراک خود تیار کرتے ہیں", before: [], right: [false, false] },
  { about: "Water does not disappear when it evaporates", before: ["The sun heats the water of the sea"], right: [false, true] },
];

// A student who follows a plan. shown = explanations seen so far: 0 while the agent is still checking the step before.
const right = (q: Question) => q.answer;
const wrong = (q: Question) => q.options.find(o => o !== q.answer)!;
const MOMENTS: { name: string; stepId: string; itemId: string; expect: string; student: (shown: number) => typeof right; approve: boolean }[] = [
  { name: "The student gets it after the first explanation", stepId: "s2", itemId: "vapour", expect: "fixed_first", student: () => right, approve: true },
  { name: "The student is still wrong after the first explanation, right after the second", stepId: "s2", itemId: "vapour", expect: "fixed_second", student: n => (n === 1 ? wrong : right), approve: true },
  { name: "The student is wrong every time, on the step before too", stepId: "s3", itemId: "cloud", expect: "teacher", student: () => wrong, approve: true },
  { name: "The teacher rejects every explanation", stepId: "s2", itemId: "vapour", expect: "teacher", student: () => right, approve: false },
  { name: "The first step: there is no step before to check", stepId: "s1", itemId: "sea", expect: "fixed_first", student: () => right, approve: true },
  { name: "The student chose the whole drawing, not one part", stepId: "s2", itemId: "sun+vapour+sea", expect: "fixed_first", student: () => right, approve: true },
];

async function run(model: string | undefined) {
  if (model) process.env[model.startsWith("gemini") ? "GEMINI_MODEL" : "ANTHROPIC_MODEL"] = model;
  const name = modelName();
  if (model && name !== model) return say(`\n${model}: skipped. The key in .env makes the app use ${name}.`);
  const price = PRICE[name], picturePrice = PRICE[pictureModel()] ?? [0, 0];
  tokens.in = tokens.out = tokens.pictureIn = tokens.pictureOut = 0;
  const times: number[] = [];
  let failed = 0;
  const cost = () => (price ? (tokens.in * price[0] + tokens.out * price[1] + tokens.pictureIn * picturePrice[0] + tokens.pictureOut * picturePrice[1]) / 1e6 : 0);
  const guard = () => { if (cost() >= cap) throw new Error(`spending cap of $${cap} reached, after about $${cost().toFixed(2)}`); };
  // Every real call goes through here: it is timed, and no call starts once the cap is passed.
  const call = async <T,>(f: () => Promise<T>): Promise<T> => {
    guard();
    const began = Date.now();
    try { return await f(); } catch (e) { failed++; throw e; } finally { times.push(Date.now() - began); }
  };

  say(`\n=== ${name} ===  spending cap $${cap}${price ? "" : " (no price known for this model: tokens only, no cap)"}`);

  // The app makes this tiny call when it starts, so this check does too.
  const began = Date.now();
  await warmUp();
  say(`Ready after ${secs(Date.now() - began)}.`);

  const withPicture: number[] = []; // times of the sentences that also made a new picture
  if (!wordsOnly) {
  say(`\nDRAWING: ${SENTENCES.length} sentences. One AI call each, limit ${secs(LIMITS.callMs)}. A new picture is one more call, to ${pictureModel()}, and its time is in the sentence's time.`);
  const scenes: (Scene | null)[] = [];
  rmSync(process.env.DEKHO_PICTURES_FILE!, { force: true });
  let asWanted = 0;
  for (const [n, s] of SENTENCES.entries()) {
    say(` ${n + 1}. ${s.said}   (${s.english})`);
    guard();
    try {
      const a = await call(() => draw(s.said, s.after === undefined ? null : scenes[s.after] ?? null, false));
      const took = secs(times.at(-1)!);
      scenes.push(a.scene ?? null);
      if (!a.scene) {
        const ok = s.kind ? (s.kind === "skip") === !!a.skip : !s.want;
        if (ok) asWanted++;
        say(`    ${took}  ${a.skip ? "left out as classroom talk" : `no drawing: shown as text${a.missing ? `, no picture yet for: ${a.missing}` : ""}`}   ${ok ? "as wanted" : s.kind ? `NOT as wanted: ${s.kind === "skip" ? "it is classroom talk" : "it is part of the lesson"}` : "NOT as wanted: we have these pictures"}`);
        continue;
      }
      if (s.kind) say(`    NOT as wanted: a drawing was made for a sentence with nothing to draw`);
      const { errors, warnings } = checkScene(s.said, a.scene);
      const has = !!s.want && s.want.every(p => a.scene!.items.some(i => i.pic === p));
      const madeNow = a.made ?? [], kept = a.scene.items.filter(i => i.src && !madeNow.includes(i.pic)).map(i => i.pic);
      const notNeeded = !!s.want && !s.make && a.scene.items.some(i => i.src); // the library covers this sentence
      if (madeNow.length) withPicture.push(times.pop()!);
      // A person can look at each new picture: it is saved beside the report as an SVG file.
      for (const i of a.scene.items) if (i.src) writeFileSync(`server/.cache/real-${i.pic}.svg`, Buffer.from(i.src.split(",")[1], "base64"));
      if ((s.want ? has : !!a.missing || a.scene.items.some(i => i.src)) && !notNeeded && !s.kind && !errors.length) asWanted++;
      say(`    ${took}  ${a.scene.items.map(i => `${i.pic} in ${i.slot}${i.move !== "none" ? ` (${i.move})` : ""} "${i.label}"`).join(", ")}`);
      say(`          arrows: ${a.scene.arrows.map(x => `${x.from} to ${x.to}`).join(", ") || "none"}   ${has ? "has the wanted pictures" : s.want ? `NOT as wanted: ${s.want.join(", ")}` : a.missing || madeNow.length || kept.length ? "as wanted" : "NOT as wanted: it should say what has no picture"}${a.missing ? `   left out: ${a.missing}` : ""}${a.rest ? `   drawn next: "${a.rest}"` : ""}`);
      if (madeNow.length) say(`          new picture made now: ${madeNow.map(p => `${p} (server/.cache/real-${p}.svg)`).join(", ")}. Open the file in Chrome and look at it.`);
      if (kept.length) say(`          picture made earlier in this run: ${kept.join(", ")}`);
      if (notNeeded) say(`          NOT as wanted: a new picture was used, but the library has pictures for this sentence`);
      for (const e of errors) say(`          REJECTED by the checks: ${e}`);
      for (const w of warnings) say(`          warning for the teacher: ${w}`);
    } catch (e) {
      scenes.push(null);
      say(`    ${secs(times.at(-1) ?? 0)}  FAILED: ${e instanceof Error ? e.message : e}`);
    }
  }
  say(` ${asWanted} of ${SENTENCES.length} as this script wanted. A person must still look at each drawing on the board.`);

  say(`\nAGENT: ${MOMENTS.length} confused moments on the water cycle lesson. The student and the teacher follow a plan.`);
  let asExpected = 0;
  for (const [n, m] of MOMENTS.entries()) {
    guard();
    say(` ${n + 1}. ${m.name} (step ${m.stepId}, ${m.itemId.includes("+") ? "parts" : "part"} ${m.itemId.replaceAll("+", ", ")})`);
    const first = times.length;
    let shown = 0;
    const { moment } = await runMoment({
      lesson: cleanLesson("water-cycle"), stepId: m.stepId, itemId: m.itemId, allPics: Object.keys(PICTURES),
      input: "button", tag: "rehearsal", modelName: name,
      model: req => call(() => agentTurn(req.history as Content[], req.allowed, req.ways)),
      askTeacher: async () => m.approve,
      showFix: async () => { shown++; },
      askStudent: async q => m.student(shown)(q),
      onLog: l => say(`    ${l.who.padEnd(7)} ${l.action}: ${l.why ? `"${l.why}" ` : ""}${l.result}`),
    });
    const mine = times.slice(first);
    if (moment.outcome === m.expect) asExpected++;
    say(`    => ${moment.outcome}${moment.outcome === m.expect ? "" : `, NOT the planned ${m.expect}`}. ${mine.length} AI calls, slowest ${secs(Math.max(0, ...mine))}, AI time ${secs(mine.reduce((a, b) => a + b, 0))}.`);
  }
  say(` ${asExpected} of ${MOMENTS.length} ended as planned.`);

  say(`\nENGLISH: ${ENGLISH.length} sentences.`);
  for (const s of ENGLISH) {
    guard();
    try {
      const a = await call(() => draw(s.said, null, false));
      const got = a.scene ? a.scene.items.map(i => `${i.pic} "${i.label}"`).join(", ") : a.skip ? "skip" : "text";
      const ok = Array.isArray(s.want) ? !!a.scene && s.want.every(p => a.scene!.items.some(i => i.pic === p)) && a.scene.items.every(i => /[a-z]/i.test(i.label)) : got === s.want;
      say(` ${secs(times.at(-1)!)}  ${s.said}  =>  ${got}   ${ok ? "as wanted" : `NOT as wanted: ${s.want}`}`);
    } catch (e) { say(` FAILED: ${s.said}: ${e instanceof Error ? e.message : e}`); }
  }
  }

  say(`\nAGENT FOR WORDS: ${UNCLEAR.length} moments. Read each one: is it easier, true, and does it still say what the teacher said?`);
  let wordsAsPlanned = 0;
  for (const u of UNCLEAR) {
    guard();
    say(` "${u.about}"`);
    const first = times.length, answers = [...u.right], want = u.right.at(-1) ? (u.right.length === 1 ? "fixed_first" : "fixed_second") : "teacher";
    let options: string[] = []; // the right answer is not told to the student, so the log line of the question is read for it
    const { outcome, reason } = await runText({
      about: u.about, sentence: u.sentence, before: u.before, level: "Class 4", modelName: name,
      model: req => call(() => explain(req.history as Content[], req.allowed)),
      show: async () => {},
      askStudent: async (_, all) => (answers.shift() ? options[0] : all.find(o => o !== options[0])!),
      onLog: l => { if (l.action === "ask_question") options = /\((.*)\)$/s.exec(l.result)![1].split(" / "); say(`    ${l.who.padEnd(7)} ${l.action}: ${l.why ? `"${l.why}" ` : ""}${l.result}`); },
    });
    const mine = times.slice(first);
    if (outcome === want) wordsAsPlanned++;
    say(`    => ${outcome}${outcome === want ? "" : `, NOT the planned ${want}: ${reason}`}. ${mine.length} AI calls, slowest ${secs(Math.max(0, ...mine))}.`);
  }
  say(` ${wordsAsPlanned} of ${UNCLEAR.length} ended as planned.`);

  say(`\nTOTAL for ${name}: ${times.length + withPicture.length} live AI calls, ${failed} failed or too slow. Slowest with no new picture: ${secs(Math.max(0, ...times))} (limit ${secs(LIMITS.callMs)}).`);
  if (withPicture.length) say(` ${withPicture.length} sentences also made a new picture, one more call each: ${withPicture.map(secs).join(", ")} for the drawing and the picture together.`);
  if (tokens.pictureOut) say(` New pictures (${pictureModel()}): ${tokens.pictureIn} tokens in, ${tokens.pictureOut} out${PRICE[pictureModel()] ? "" : ", no price known for this model: not in the cost"}.`);
  say(` Tokens: ${tokens.in} in, ${tokens.out} out.${price ? ` About $${cost().toFixed(3)}.` : ""}${failed ? " Failed calls are not in these numbers: check the provider's usage page." : ""}`);
}

if (!hasKey()) {
  say("No AI key in .env. Put GEMINI_API_KEY or ANTHROPIC_API_KEY there first.");
} else {
  say(`Dekho Class: real AI check, ${new Date().toISOString()}`);
  for (const m of models.length ? models : [undefined]) {
    try { await run(m); } catch (e) { say(`STOPPED: ${e instanceof Error ? e.message : e}`); }
  }
}
mkdirSync("server/.cache", { recursive: true });
const file = `server/.cache/real-check${wordsOnly ? "-words" : ""}.txt`;
writeFileSync(file, report.join("\n") + "\n");
console.log(`\nSaved in ${file}`);
