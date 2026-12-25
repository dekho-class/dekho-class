import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { requestClassNotes } from "../board/localNotes";
import type { Msg } from "../shared/messages";
import { cleanLesson } from "../store/lessons";
import { notesFile } from "./notes";
import { classNotes, forOutline, joinCut, mended, notesAvailable, notesName, teacherNotes, type NotesSnapshot } from "./notesSnapshot";

vi.mock("../store/db", () => ({
  openLesson: async () => cleanLesson("live"), saveLesson: vi.fn(), saveResult: vi.fn(),
}));
vi.mock("./room", () => ({ openRoom: vi.fn(), roomState: () => ({ info: null }) }));
vi.stubGlobal("location", { search: "" });
vi.stubGlobal("localStorage", { getItem: () => "live", setItem: vi.fn() });

// Route requests through the actual teacher endpoint and board client.
let boardKey = "";
class Bus {
  static open = new Set<Bus>();
  onmessage?: (event: { data: Msg }) => void;
  constructor() { Bus.open.add(this); }
  close() { Bus.open.delete(this); }
  postMessage(data: Msg) {
    if (data.t === "state") boardKey = data.state.localNotesKey!;
    for (const peer of Bus.open) if (peer !== this) peer.onmessage?.({ data: structuredClone(data) });
  }
}
vi.stubGlobal("BroadcastChannel", Bus);
let draw: () => Promise<unknown>;
vi.stubGlobal("fetch", async (url: string) => ({
  ok: true, json: () => url === "/api/draw" ? draw() : { hasKey: false },
}));
const { start, getState, loadClean, set, addOwn, submit, key, downloadNotes } = await import("./controller");
const xml = async (snapshot: NotesSnapshot) => (await notesFile(snapshot)).text();

beforeEach(async () => {
  start();
  await Promise.resolve();
  loadClean("live");
  set({ askFirst: true });
  draw = async () => ({ canDraw: false });
});
afterEach(() => { vi.useRealTimers(); });

test("a new lecture cannot download a title-only file", async () => {
  expect(notesAvailable(getState())).toEqual({ shared: false, privateCopy: false });
  expect(teacherNotes(getState())).toBeNull();
  expect(downloadNotes()).toBeUndefined();
  expect(downloadNotes(true)).toBeUndefined();
  await expect(requestClassNotes(boardKey)).rejects.toThrow("No shared notes");
  expect(Bus.open.size).toBe(1);
});

test("teacher can save speech during a slow drawing, including queued phrases, without publishing", async () => {
  let finish!: (value: unknown) => void;
  draw = () => new Promise(resolve => { finish = resolve; });
  const first = submit("پانی گرم ہوتا ہے۔", true);
  await submit("دوسرا جملہ۔", true);
  expect(getState().draft?.busy).toBe(true);
  const copy = teacherNotes(getState())!;
  expect(notesAvailable(getState())).toEqual({ shared: false, privateCopy: true });
  const file = await xml(copy);
  expect(file).toContain("PRIVATE TEACHER COPY");
  expect(file).toContain("Unpublished drafts");
  expect(file).toContain("پانی گرم ہوتا ہے۔");
  expect(file).toContain("دوسرا جملہ۔");
  expect(file.indexOf("پانی گرم")).toBeLessThan(file.indexOf("دوسرا"));
  expect(notesName(copy)).toMatch(/^live-private-notes_\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d\.docx$/);
  expect(getState().onBoard).toBeNull();
  await expect(requestClassNotes(boardKey)).rejects.toThrow("No shared notes");
  finish({ canDraw: false });
  await first;
  expect(classNotes(getState())).toBeNull();
});

test("only released passages cross the local channel, and later releases do not change a snapshot", async () => {
  await addOwn("پہلا جملہ۔");
  key("Enter");
  await addOwn("PRIVATE DRAFT");
  set({ missed: [{ said: "MISSED", why: "Failure" }], queue: ["WAITING"] });
  const snapshot = await requestClassNotes(boardKey);
  expect(JSON.stringify(snapshot)).not.toMatch(/PRIVATE DRAFT|MISSED|WAITING/);
  expect(snapshot).toMatchObject({ privateCopy: false, pending: [] });
  expect(getState().lesson.steps).toHaveLength(1);
  expect(getState().draft?.said).toBe("PRIVATE DRAFT");
  set({ queue: [] });
  key("Enter");
  const file = await xml(snapshot);
  expect(file).toContain("پہلا جملہ۔");
  expect(file).toContain("یہ اب تک کے نوٹس ہیں"); // it says that the lesson is still on
  expect(file).not.toMatch(/PRIVATE|Unpublished|WAITING|MISSED/);
  expect((await requestClassNotes(boardKey)).lesson.steps).toHaveLength(2);
  key("Backspace");
  expect((await requestClassNotes(boardKey)).lesson.steps).toHaveLength(1);
  expect(Bus.open.size).toBe(1);
});

test("a prepared lesson shares only the shown steps in first-release order without private help", async () => {
  loadClean("water-cycle");
  expect(classNotes(getState())).toBeNull();
  expect(teacherNotes(getState())!.lesson.steps.length).toBeGreaterThan(2);
  set({ seen: ["s2", "s1", "s2", "missing"] });
  const shared = await requestClassNotes(boardKey);
  expect(shared.lesson.steps.map(step => step.id)).toEqual(["s2", "s1"]);
  expect(shared.lesson.steps[0].scene).toBeTruthy();
  expect(shared.lesson.steps.every(step => !Object.keys(step.savedFixes).length)).toBe(true);
  expect(shared.lesson.examples).toEqual([]);
  expect(shared.lesson.moments).toEqual([]);
});

test("failed drawing still leaves a teacher copy, and discarded text stays discarded", async () => {
  draw = async () => { throw new Error("offline"); };
  await submit("failed speech", true);
  expect(await xml(teacherNotes(getState())!)).toContain("failed speech");
  expect(classNotes(getState())).toBeNull();
  key("Backspace");
  expect(teacherNotes(getState())).toBeNull();
});

test("an old board cannot accidentally download a replacement lesson", async () => {
  vi.useFakeTimers();
  const stale = boardKey;
  loadClean("live");
  set({ askFirst: false });
  await addOwn("new material");
  const rejected = expect(requestClassNotes(stale)).rejects.toThrow("did not respond");
  await vi.advanceTimersByTimeAsync(5001);
  await rejected;
  expect(Bus.open.size).toBe(1);
});

test("if an image fails to decode, preserve the caption and warn in the file", async () => {
  await addOwn("caption");
  key("Enter");
  const snapshot = classNotes(getState())!;
  snapshot.lesson.steps[0].image = "data:image/jpeg;base64,broken";
  const file = await xml(snapshot);
  expect(file).toContain("caption");
  expect(file).toMatch(/Some pictures could not be put in|کچھ تصویریں شامل نہیں ہو سکیں/);
});

test("a sentence cut by a pause is one sentence again, and no word is changed", () => {
  expect(joinCut("پانی گرم ہو کر۔ بھاپ بن جاتا ہے۔")).toBe("پانی گرم ہو کر بھاپ بن جاتا ہے۔");
  expect(joinCut("سورج بہت گرم۔ ہے۔ بادل سفید ہیں۔")).toBe("سورج بہت گرم ہے۔ بادل سفید ہیں۔");
  expect(joinCut("The sun heats the. water in the sea.")).toBe("The sun heats the water in the sea.");
  // Whole sentences stay apart, also after a word that only looks unfinished
  for (const whole of ["سورج نکلتا ہے۔ پانی گرم ہوتا ہے۔", "اس نے بات کی۔ سب نے سنا۔", "This is where it comes from. The sea is big.", "It is 3.5 metres."]) expect(joinCut(whole)).toBe(whole);
  expect(joinCut("سورج   نکلتا  ہے ۔")).toBe("سورج نکلتا ہے۔");
});

test("a cut between two passages is mended too, and a drawing between them is not crossed", () => {
  expect(mended([{ text: "پانی گرم ہو کر۔" }, { text: "بھاپ بنتا ہے۔ بادل آتے ہیں۔" }])).toEqual([{ text: "پانی گرم ہو کر بھاپ بنتا ہے۔" }, { text: "بادل آتے ہیں۔" }]);
  const apart = [{ text: "پانی اور۔" }, { step: "s1" }, { text: "بادل ہیں۔" }];
  expect(mended(apart)).toEqual(apart);
});

test("class notes keep the subject, the class and the language, and lose double spaces", async () => {
  set({ lesson: { ...getState().lesson, subject: "Science", level: "Class 4", lang: "ur" }, askFirst: false, record: [{ said: "پانی گرم  ہو کر" }, { said: "بھاپ بن جاتا ہے" }] });
  const { lesson } = classNotes(getState())!;
  expect(lesson).toMatchObject({ subject: "Science", level: "Class 4", lang: "ur" });
  expect(lesson.steps.map(s => s.said)).toEqual(["پانی گرم ہو کر بھاپ بن جاتا ہے۔"]);
});

test("the AI is told the parts and arrows of a drawing, and nothing about a step with none", () => {
  const items = [{ id: "a", pic: "sun", slot: "A1" as const, label: "سورج", move: "none" as const }, { id: "b", pic: "vapour", slot: "A3" as const, label: "بھاپ", move: "rise" as const }];
  expect(forOutline({ id: "1", said: "x", scene: { items, arrows: [{ from: "a", to: "b" }] } }).drawing).toEqual({ parts: ["سورج (1)", "بھاپ (2), moves: rise"], arrows: ["سورج (1) -> بھاپ (2)"] });
  expect(forOutline({ id: "1", said: "x", scene: null })).toEqual({ id: "1", said: "x" });
});
