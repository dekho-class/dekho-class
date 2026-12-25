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

test("I don't understand on a sentence with no drawing: simpler words once, then the teacher", async () => {
  const real = fetch;
  let calls = 0;
  vi.stubGlobal("fetch", async (url: string, o: any) => url !== "/api/explain" ? real(url, o) : (calls++, { ok: true, json: async () => ({ simple: "پانی گرم ہوتا ہے۔", scene: null }) }));
  set({ fake: false, health: { hasKey: true, model: "m", pictureModel: "m", callsToday: 0 } });
  await addOwn("حرارت سے مالیکیول تیز ہوتے ہیں۔");
  seen.from("ali", { t: "ask", meaning: "dont_understand", input: "button" });
  await wait(100);
  expect(seen.ali).toMatchObject({ view: "scene", said: "پانی گرم ہوتا ہے۔", explain: { way: "simple_words" } });
  expect(seen.board.said).toBe("حرارت سے مالیکیول تیز ہوتے ہیں۔"); // the help is private
  await wait(9_000);
  expect(getState()).toMatchObject({ running: false, alert: null });
  seen.from("ali", { t: "ask", meaning: "dont_understand", input: "button" });
  await wait(100);
  expect([calls, seen.ali.view, getState().alert]).toEqual([1, "teacher_coming", expect.stringContaining("The teacher is needed")]);
  key("other");
  vi.stubGlobal("fetch", real);
});
