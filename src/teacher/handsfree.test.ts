import { beforeEach, expect, test, vi } from "vitest";

// The teacher speaks and nobody presses a key: what the class board and a student's own device show, and what the microphone does.
const seen = vi.hoisted(() => ({ from: (_who: string, _m: any) => {}, ali: null as any, board: null as any, captions: [] as any[] }));
vi.mock("./room", () => ({
  openRoom: (from: typeof seen.from) => { seen.from = from; },
  roomState: () => ({ account: null, link: "on", error: null, info: { students: [{ id: "ali", name: "Ali", status: "in", online: true }] } }),
  sendBoard: (_id: string, b: unknown) => { seen.ali = b; },
  tellRoom: (m: any) => { if (m.t === "captions") seen.captions.push(m.update); },
}));
vi.mock("../store/db", () => ({ openLesson: async () => cleanLesson("live"), saveLesson: vi.fn(), saveResult: vi.fn() }));
vi.stubGlobal("location", { search: "" });
vi.stubGlobal("localStorage", { getItem: () => "live", setItem: () => {} });
vi.stubGlobal("Audio", class { play = async () => {}; });
vi.stubGlobal("BroadcastChannel", class { onmessage: any; postMessage(m: any) { if (m.t === "state") seen.board = m.state; } });
vi.stubGlobal("fetch", async (url: string) => ({ ok: true, json: async () => (url === "/api/draw" ? { canDraw: true, scene: { items: [{ id: "sun", pic: "sun", slot: "A1", label: "سورج", move: "none" }], arrows: [] } } : { hasKey: true, callsToday: 0 }) }));

const { cleanLesson } = await import("../store/lessons");
const { addOwn, getState, key, loadClean, set, start, submit, toggleMic } = await import("./controller");
const { classNotes, teacherNotes } = await import("./notesSnapshot");
const { allHelp, forgetHelp } = await import("./lecture");
const steps = () => getState().lesson.steps.map(x => x.id);
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(async () => {
  vi.useFakeTimers();
  start();
  await wait(60_000); // what an earlier test left open is over
  loadClean("live");
});

test("a drawing stays on the board for 5 seconds before the next one takes its place", async () => {
  submit("پہلا جملہ ہے۔ دوسرا جملہ ہے۔");
  await wait(4_900);
  expect(steps()).toHaveLength(1);
  await wait(200);
  expect(steps()).toHaveLength(2);
  expect([seen.board.stepId, seen.ali.stepId]).toEqual([steps()[1], steps()[1]]);
});

test("Backspace skips a drawing that waits for its turn, and the sentence after it is still drawn", async () => {
  submit("پہلا جملہ ہے۔ دوسرا جملہ ہے۔ تیسرا جملہ ہے۔");
  await wait(2_000);
  key("Backspace");
  await wait(10_000);
  expect(getState().lesson.steps.map(x => x.said)).toEqual(["پہلا جملہ ہے۔", "تیسرا جملہ ہے۔"]);
});

test("a student who tapped a part keeps that drawing, the others go on, and a tap with no button is taken back", async () => {
  submit("پہلا جملہ ہے۔ دوسرا جملہ ہے۔ تیسرا جملہ ہے۔");
  await wait(1_000);
  seen.from("ali", { t: "tap", itemId: "sun" });
  await wait(12_000); // two more drawings came
  const [first, , third] = steps();
  expect(seen.ali).toMatchObject({ stepId: first, ack: "seen", nav: { n: 1, of: 3 } });
  expect(seen.board.stepId).toBe(third);
  await wait(20_000);
  expect(seen.ali).toMatchObject({ stepId: third });
  expect(seen.ali.ack).toBeUndefined();
});

test("a student who asked for help is not sent away while they wait, and is back with the lesson after it", async () => {
  submit("پہلا جملہ ہے۔ دوسرا جملہ ہے۔");
  await wait(1_000);
  seen.from("board", { t: "ask", meaning: "question", input: "button" }); // somebody else is first
  seen.from("ali", { t: "tap", itemId: "sun" });
  seen.from("ali", { t: "ask", meaning: "dont_understand", input: "button" });
  await wait(40_000);
  expect(seen.ali).toMatchObject({ view: "thinking", stepId: steps()[0], place: 1 });
  seen.from("ali", { t: "ask", meaning: "question", input: "button" });
  key("other"); // the teacher has seen the first question
  key("h");
  expect(seen.ali.view).toBe("teacher_coming");
  key("other");
  expect(seen.ali).toMatchObject({ view: "scene", stepId: steps()[1] });
});

test("a student who went back stays there, and follows the lesson again after returning to the newest drawing", async () => {
  submit("پہلا جملہ ہے۔ دوسرا جملہ ہے۔");
  await wait(6_000);
  seen.from("ali", { t: "go", dir: -1 });
  submit("تیسرا جملہ ہے۔");
  await wait(6_000);
  expect(seen.ali.stepId).toBe(steps()[0]);
  seen.from("ali", { t: "go", dir: 1 });
  seen.from("ali", { t: "go", dir: 1 });
  submit("چوتھا جملہ ہے۔");
  await wait(6_000);
  expect([steps().length, seen.ali.stepId]).toEqual([4, steps()[3]]);
});

test("the microphone stays on through a silence and a lost connection, and stops when it is refused or M is pressed", async () => {
  let mic: any, starts = 0;
  vi.stubGlobal("window", { SpeechRecognition: class { constructor() { mic = this; } start() { starts++; } stop() { mic.onend(); } } });
  const ends = (error?: string) => { if (error) mic.onerror({ error }); mic.onend(); };
  const says = (transcript: string) => mic.onresult({ results: [Object.assign([{ transcript }], { isFinal: true })] });
  toggleMic();
  ends("no-speech");
  expect(starts).toBe(2);                      // at once
  for (let i = 0; i < 3; i++) { ends("network"); await wait(2_100); }
  expect([starts, getState().mic]).toEqual([5, true]);
  expect(getState().micNote).toContain("No internet");
  ends("no-speech");                           // connected again, and nobody spoke
  expect(getState().micNote).toBeNull();
  ends("network");
  says("stale result");
  expect(steps()).toHaveLength(0);
  await wait(2_100); // only the new recognition run can report speech again
  expect(starts).toBe(7);
  says("سورج گرم ہے");
  await wait(100);
  expect([getState().micNote, steps().length]).toEqual([null, 1]);
  ends("network");
  toggleMic();                                 // M while it was trying
  await wait(5_000);
  expect([starts, getState().mic, getState().micNote]).toEqual([7, false, null]);
  toggleMic();
  ends("not-allowed");
  expect([starts, getState().mic]).toEqual([8, false]);
  expect(getState().micNote).toContain("not-allowed");
});

test("the microphone does not take the clip from the laptop's own speaker for a sentence of the lesson", async () => {
  let mic: any;
  vi.stubGlobal("window", { SpeechRecognition: class { constructor() { mic = this; } start() {} stop() { mic.onend(); } } });
  const says = (transcript: string) => mic.onresult({ results: [Object.assign([{ transcript }], { isFinal: true })] });
  submit("سورج گرم ہے");
  await wait(1_000);
  toggleMic();
  seen.from("ali", { t: "ask", meaning: "question", input: "button" });
  says("میرا سوال ہے");
  key("other"); // the board is given back
  await wait(6_000);
  expect(steps()).toHaveLength(1);
  says("میرا سوال ہے بادل بنتے ہیں");
  await wait(6_000);
  expect(getState().lesson.steps.map(x => x.said)).toEqual(["سورج گرم ہے", "بادل بنتے ہیں"]);
  toggleMic();
});

test("live captions reach an admitted student while drawing is blocked and a late join gets the finals", async () => {
  const { transcript } = await import("./transcriptLog");
  let mic: any;
  vi.stubGlobal("window", { SpeechRecognition: class { constructor() { mic = this; } start() {} stop() { mic.onend(); } } });
  const original = globalThis.fetch;
  let finish!: () => void;
  const gate = new Promise<void>(resolve => { finish = resolve; });
  vi.stubGlobal("fetch", async (...args: Parameters<typeof fetch>) => { await gate; return original(...args); });
  try {
    toggleMic();
    const phrase = (transcript: string, isFinal: boolean) => ({ 0: { transcript }, isFinal });
    mic.onresult({ resultIndex: 0, results: [phrase("پانی", false)] });
    expect(seen.captions.at(-1)).toMatchObject({ lines: [], preview: "پانی" });
    const results = [phrase("پانی گرم ہے۔", true), phrase("12", true), phrase("دیکھیں", false)];
    mic.onresult({ resultIndex: 0, results });
    mic.onresult({ resultIndex: 2, results });
    expect(getState().draft?.busy).toBe(true);
    expect(steps()).toHaveLength(0);
    expect(transcript.get().lines.map(x => x.text)).toEqual(["پانی گرم ہے۔", "12"]);
    seen.from("ali", { t: "hello" });
    expect(seen.captions.at(-1)).toMatchObject({ offset: 0, lines: ["پانی گرم ہے۔", "12"], preview: "دیکھیں" });
    toggleMic();
    expect(seen.captions.at(-1)).toMatchObject({ status: "paused", preview: "" });
  } finally {
    vi.stubGlobal("fetch", original);
    finish();
    await wait(10);
  }
});

test("manual preview and final stay off caption stream, including after the teacher switches back", async () => {
  const { set } = await import("./controller");
  const { transcript } = await import("./transcriptLog");
  let mic: any;
  vi.stubGlobal("window", { SpeechRecognition: class { constructor() { mic = this; } start() {} stop() { mic.onend(); } } });
  set({ askFirst: true });
  seen.captions.length = 0;
  toggleMic();
  for (const isFinal of [false, true]) mic.onresult({ resultIndex: 0, results: [{ 0: { transcript: "PRIVATE" }, isFinal }] });
  await wait(10);
  expect(transcript.get().lines[0].text).toBe("PRIVATE");
  expect(seen.captions).toHaveLength(0);
  set({ askFirst: false });
  expect(getState().askFirst).toBe(true);
  key("Backspace");
  set({ askFirst: false });
  expect(getState().mic).toBe(false);
  seen.from("ali", { t: "hello" });
  expect(JSON.stringify(seen.captions)).not.toContain("PRIVATE");
  expect(seen.ali.view).toBe("blank");
});

test("a long talk: every spoken sentence is in the class notes, also when its drawing failed or had no turn", async () => {
  let r: any;
  vi.stubGlobal("window", { SpeechRecognition: class { constructor() { r = this; } start() {} stop() { r.onend(); } } });
  const real = fetch;
  vi.stubGlobal("fetch", async (url: string, o: any) => {
    if (url !== "/api/draw") return real(url, o);
    await new Promise(done => setTimeout(done, 3_000));
    const n = +JSON.parse(o.body).sentence.match(/\d+/)[0];
    return n % 4 === 0 ? { ok: false, json: async () => ({ error: "too slow" }) } : real(url, o);
  });
  toggleMic();
  const results: any[] = [];
  for (let n = 1; n <= 30; n++) {
    results.push({ 0: { transcript: `جملہ نمبر ${n}` }, isFinal: true });
    r.onresult({ resultIndex: n - 1, results });
    await wait(1_500);
  }
  const notes = classNotes(getState())!, copy = teacherNotes(getState())!;
  const numbers = (steps: { said: string }[]) => steps.flatMap(x => x.said.match(/\d+/g) ?? []).map(Number);
  expect(numbers(notes.lesson.steps)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
  expect(numbers(copy.lesson.steps)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
  expect(copy.pending).toEqual([]);
  expect(notes.lesson.steps.some(x => x.scene)).toBe(true);
  expect(getState().queue.length).toBeLessThanOrEqual(8); // the drawings do not fall minutes behind
  toggleMic();
  vi.stubGlobal("fetch", real);
});

// The agent for words, with a script in the place of the AI. right: is each answer of the student right?
const EASY = "پانی گرم ہوتا ہے۔";
function wordsAI(id: string) {
  const real = fetch, asked: any[] = [];
  vi.stubGlobal("fetch", async (url: string, o: any) => {
    if (url !== "/api/explain") return real(url, o);
    const { history, allowed } = JSON.parse(o.body);
    asked.push({ first: JSON.parse(history[0].parts[0].text), allowed });
    const functionCall = allowed.includes("ask_question")
      ? { name: "ask_question", args: { why: "Check it.", ask: `سوال ${asked.length}؟`, right: "صحیح", wrong1: "غلط ایک", wrong2: "غلط دو" } }
      : { name: allowed[0], args: { why: "Hard words.", text: EASY } };
    return { ok: true, json: async () => ({ content: { role: "model", parts: [{ functionCall }] } }) };
  });
  set({ fake: false, health: { hasKey: true, model: "m", pictureModel: "m", callsToday: 0 } });
  const board = () => (id === "ali" ? seen.ali : seen.board);
  return {
    asked, off: () => vi.stubGlobal("fetch", real),
    press: (words?: string) => seen.from(id, { t: "ask", meaning: "dont_understand", input: "button", words }),
    answer: async (right: boolean) => { await wait(300_000); expect(board().view).toBe("words"); seen.from(id, { t: "turn", to: "go" }); await wait(50); expect(board().view).toBe("quiz"); /* no clock moves the student on */ seen.from(id, { t: "answer", questionId: board().quiz.id, choice: right ? "صحیح" : "غلط ایک" }); await wait(50); },
  };
}

test("I don't understand on a sentence with no drawing: the agent explains, asks, tries another way, then the teacher", async () => {
  forgetHelp();
  const ai = wordsAI("ali"), said = "حرارت سے مالیکیول تیز ہوتے ہیں۔";
  await addOwn(said);
  ai.press();
  await wait(100);
  expect(seen.ali).toMatchObject({ view: "words", words: { about: said, text: EASY, n: 1 } });
  expect(seen.board).toMatchObject({ view: "scene", said }); // the help is private
  await ai.answer(true);
  expect(seen.ali.view).toBe("done");
  expect(allHelp()).toEqual({ ali: { [said]: EASY } });
  expect(getState().log.map(l => l.action)).toEqual(["start", "explain_simpler", "not_asked", "ask_question", "question", "fixed_first"]);
  await wait(3_000);
  forgetHelp();
  ai.press(); // the same sentence again: only ways this student has not seen
  await wait(100);
  expect(ai.asked.at(-2).allowed).toEqual(["explain_with_example", "explain_in_steps", "call_teacher"]);
  await ai.answer(false);
  expect(seen.ali).toMatchObject({ view: "words", words: { n: 2 } });
  await ai.answer(false);
  expect([seen.ali.view, getState().running, allHelp()]).toEqual(["teacher_coming", false, {}]); // nothing worked: nothing is remembered
  expect(getState().alert).toContain("Two explanations did not work.");
  key("other");
  ai.off();
});

test("words marked in the captions are explained with a drawing on the board, and before the first drawing", async () => {
  const ai = wordsAI("ali");
  let r: any;
  vi.stubGlobal("window", { SpeechRecognition: class { constructor() { r = this; } start() {} stop() { r.onend(); } } });
  set({ lesson: { ...getState().lesson, level: "Class 4" } });
  ai.press("پانی کیا ہے"); // the board is still empty
  await wait(100);
  expect(seen.ali).toMatchObject({ view: "words", words: { about: "پانی کیا ہے" } });
  await ai.answer(true);
  await wait(3_000);
  toggleMic();
  const results = ["سورج گرم ہے", "گرم پانی بخارات بنتا ہے"].map(transcript => ({ 0: { transcript }, isFinal: true }));
  r.onresult({ resultIndex: 0, results });
  await wait(8_000);
  toggleMic();
  expect(seen.ali.scene).toBeTruthy();
  seen.from("ali", { t: "tap", itemId: "sun" }); // a tap from before does not turn it into a question about the drawing
  ai.press("بخارات");
  await wait(100);
  expect(ai.asked.findLast(x => !x.allowed.includes("ask_question")).first)
    .toMatchObject({ notUnderstood: "بخارات", sentence: "گرم پانی بخارات بنتا ہے", linesBefore: ["سورج گرم ہے"], class: "Class 4" });
  expect(seen.ali).toMatchObject({ view: "words", words: { about: "بخارات" } });
  key("t"); // the teacher takes over: at once, and the student is back with the lesson
  await wait(10);
  expect([getState().running, getState().alert, seen.ali.view]).toEqual([false, null, "scene"]);
  ai.off();
});

test("a question stops the agent for words at once, and marked words wait in the line with no drawing on the board", async () => {
  const ai = wordsAI("board");
  ai.press("پہلے الفاظ");
  await wait(100);
  expect(seen.board.view).toBe("words");
  seen.from("ali", { t: "ask", meaning: "dont_understand", input: "button", words: "دوسرے الفاظ" });
  expect(seen.ali).toMatchObject({ view: "thinking", place: 1, said: "دوسرے الفاظ" });
  seen.from("board", { t: "ask", meaning: "question", input: "button", text: "کیوں؟" });
  await wait(10);
  expect([getState().running, seen.board.view]).toEqual([false, "teacher_coming"]);
  expect(getState().alert).toContain("کیوں؟");
  key("other");
  key("h");
  await wait(100);
  expect(seen.ali).toMatchObject({ view: "words", words: { about: "دوسرے الفاظ" } });
  key("t");
  await wait(10);
  ai.off();
});

test("with no key, marked words go to the teacher, who sees which words", async () => {
  set({ fake: true });
  seen.from("ali", { t: "ask", meaning: "dont_understand", input: "button", words: "مشکل الفاظ" });
  await wait(10);
  expect(seen.ali.view).toBe("teacher_coming");
  expect(getState().alert).toContain("مشکل الفاظ");
  key("other");
});

test("the student goes to the question when ready, and may look at the explanation again before answering", async () => {
  const ai = wordsAI("ali");
  ai.press("مشکل الفاظ");
  await wait(100);
  expect(seen.ali.turn).toEqual({ back: false, next: false, go: "ready" });
  seen.from("board", { t: "turn", to: "go" }); // somebody else's button does nothing
  seen.from("ali", { t: "turn", to: "again" }); // and there is no question to come back from yet
  await wait(50);
  expect(seen.ali.view).toBe("words");
  seen.from("ali", { t: "turn", to: "go" });
  await wait(50);
  const quiz = seen.ali.quiz;
  expect(seen.ali).toMatchObject({ view: "quiz", turn: { again: true } });
  for (let n = 0; n < 2; n++) { // as often as they like, and it is the same question
    seen.from("ali", { t: "turn", to: "again" });
    expect(seen.ali).toMatchObject({ view: "words", words: { text: EASY }, turn: { go: "question" } });
    seen.from("ali", { t: "turn", to: "go" });
    expect(seen.ali).toMatchObject({ view: "quiz", quiz });
  }
  seen.from("ali", { t: "answer", questionId: quiz.id, choice: "صحیح" });
  await wait(50);
  expect(seen.ali.view).toBe("done");
  ai.off();
});

test("a drawing is explained with pictures and the AI's words, page by page, at the student's own speed", async () => {
  const real = fetch, TELL = "سورج پانی کو گرم کرتا ہے۔ گرم پانی بھاپ بن جاتا ہے۔";
  vi.stubGlobal("fetch", async (url: string, o: any) => url !== "/api/agent" ? real(url, o) : ({ ok: true, json: async () => ({ content: { role: "model", parts: [{ functionCall:
    { name: "propose_fix", args: { why: "Start one step back.", mixUp: "vapour and sea", way: "go_back_one_step", text: TELL } } }] } }) }));
  loadClean("water-cycle");
  set({ fake: false, health: { hasKey: true, model: "m", pictureModel: "m", callsToday: 0 } });
  for (const k of ["Enter", "n", "Enter"]) key(k);
  seen.from("ali", { t: "tap", itemId: "vapour" });
  seen.from("ali", { t: "ask", meaning: "dont_understand", input: "button" });
  await wait(300_000);
  expect(seen.ali).toMatchObject({ view: "scene", tell: TELL, explain: { n: 1, of: 2 }, turn: { back: false, next: true } });
  expect(seen.ali.turn.go).toBeUndefined(); // the question comes after the last picture
  seen.from("ali", { t: "turn", to: "next" });
  expect(seen.ali).toMatchObject({ tell: TELL, explain: { n: 2, of: 2 }, turn: { back: true, next: false, go: "ready" } });
  seen.from("ali", { t: "turn", to: "back" });
  expect(seen.ali.explain.n).toBe(1);
  seen.from("ali", { t: "turn", to: "next" });
  seen.from("ali", { t: "turn", to: "go" });
  await wait(10);
  const first = seen.ali.question.id;
  expect(seen.ali).toMatchObject({ view: "question", turn: { again: true } });
  seen.from("ali", { t: "turn", to: "again" });
  expect(seen.ali).toMatchObject({ explain: { n: 1 }, turn: { next: true, go: "question" } });
  seen.from("ali", { t: "turn", to: "go" });
  expect(seen.ali.question.id).toBe(first);
  for (let n = 0; n < 2; n++) { seen.from("ali", { t: "answer", questionId: seen.ali.question.id, choice: seen.ali.question.answer }); await wait(10); }
  expect(seen.ali.view).toBe("done");
  expect(getState().lesson.steps[1].savedFixes.vapour.fix.text).toBe(TELL); // kept with what worked, so it is there with no internet
  vi.stubGlobal("fetch", real);
});
