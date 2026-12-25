import { saveNotes, save } from "./notes";
import { askOutline, classNotes, teacherNotes, type NotesSnapshot } from "./notesSnapshot";
import { Outline } from "../shared/school";
import { fakeModel } from "../agent/fakeModel";
import { runMoment, type ModelFn } from "../agent/loop";
import { runText, type TextDeps, type TextWay } from "../agent/textAgent";
import { PICTURES } from "../drawing/pictures";
import { checkScene, sentences } from "../drawing/rules";
import { frameSaid } from "../shared/checks";
import { ALL, chosen, nameParts, type Fix, type Lesson, type LogLine, type Moment, type Scene } from "../shared/contract";
import { LIMITS } from "../shared/limits";
import type { FromStudent } from "../shared/classroom";
import type { BoardState, Msg, Turn } from "../shared/messages";
import { deleteLesson, openLesson, ownLessons, saveLesson, saveResult } from "../store/db";
import { cleanLesson, isOwn, newLesson, readLessonFile } from "../store/lessons";
import { openRoom, roomState, sendBoard, tellRoom } from "./room";
import { captionFeed, type Captions } from "../shared/captions";
import { keepRecord, keptRecord, type Entry } from "./classRecord";
import { remember } from "./lecture";
import { spell } from "../shared/script";
import { microphone } from "./transcription";
import { transcript } from "./transcriptLog";

// A sentence the teacher said or typed, with the scene the AI drew for it. Only the teacher sees it.
// `heard` is what was said, kept when the AI cleaned it into `said` for the subtitle.
// `image` is the teacher's own picture: a draft with it, or with a sentence alone, used no AI.
// `from` is the text exactly as it was spoken or typed: the notes find the place of the drawing by it.
export type Draft = { from?: string; said: string; heard: string | null; busy: boolean; scene: Scene | null; image: string | null; errors: string[]; warnings: string[]; note: string | null; fromCache: boolean };

// "Fix words": the step whose sentence the teacher is correcting, or a draft that is not in the lesson yet.
export type Fixing = { target: string | Draft; said: string };

// Who asked: "board" is the student at this laptop, anything else is the id of a student's device.
type Ask = { who: string; meaning: "dont_understand" | "question"; input: Moment["input"]; stepId: string; itemId: string; text?: string; words?: string }; // words: what they marked in the captions
const HERE = "board";
export const quote = (text?: string) => (text ? `\u2068“${text}”\u2069` : ""); // the marks keep Urdu words in order inside an English line
export const nameOf = (who: string) => roomState().info?.students.find(x => x.id === who)?.name ?? null;

// The teacher window owns all state. The board only draws what it is sent.
export type TeacherState = {
  lesson: Lesson;
  mine: { id: string; title: string; created?: string }[]; // the lessons the teacher started
  cursor: number;             // the step in the teacher's preview
  onBoard: string | null;     // id of the step the class can see
  seen: string[];             // ids of the steps the class has been shown: the student may go back to these
  record: Entry[];            // what this class was given, in order: the notes are made from it
  tooFar: number;             // spoken sentences that got no drawing, so that the drawings keep up with the teacher
  at: Record<string, string>;   // who -> an earlier step they are looking back at. Showing a step brings everyone back
  taps: Record<string, string>; // who -> what they chose: one part, several, or the whole drawing (see `chosen`)
  waits: Record<string, string>; // who -> the step they tapped on, when a newer drawing came. Their board waits there while the tap is open
  line: Ask[];                // students waiting for help, first come first served
  alert: string | null;       // a line the teacher must notice, cleared with a key
  override: Omit<BoardState, "showLabels"> | null; // shown instead of the lesson step, only to the student in overrideFor
  overrideFor: string;
  showLabels: boolean;
  askFirst: boolean;          // the teacher approves each new drawing and each explanation with Enter before the class sees it
  tag: Moment["tag"];
  health: { hasKey: boolean; model: string; pictureModel: string; callsToday: number } | null; // from the server
  remaking: string | null;  // the made picture that is being made again
  notice: Record<string, string>; // step id -> what its drawing left out or added, when it went to the board with no stop
  missed: { said: string; why: string }[]; // sentences the class did not get, kept for the teacher when the next one is drawn
  fixing: Fixing | null;
  fake: boolean;              // use the fake model instead of Gemini
  draft: Draft | null;
  queue: string[];                    // the sentences of a passage that are still to be drawn
  useCache: boolean;          // reuse a saved drawing for the same sentence
  mic: boolean;
  micNote: string | null;
  // one confused moment
  running: boolean;
  need: string | null;        // "Step 2, part 3 needs another go"
  now: string | null;         // what is happening in the moment right now, in plain words
  proposal: { fix: Fix; why: string; mixUp?: string; saved?: boolean; words?: string } | null; // waiting for Enter or Backspace
  log: LogLine[];
  outcome: string | null;
};

let state: TeacherState = {
  mine: [],  lesson: cleanLesson("water-cycle"), cursor: 0, onBoard: null, seen: [], record: [], tooFar: 0, at: {}, taps: {}, waits: {}, line: [], alert: null, override: null, overrideFor: HERE, showLabels: true, askFirst: false,
  tag: "rehearsal", health: null, fake: true, draft: null, queue: [], remaking: null, notice: {}, missed: [], fixing: null, useCache: true, mic: false, micNote: null, running: false, need: null, now: null, proposal: null, log: [], outcome: null,
};
const subs = new Set<() => void>();
const onStage = new URLSearchParams(location.search).has("stage");
state.useCache = !onStage; // on stage the live sentence is always drawn fresh
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const LOOK_MS = 5_000;  // a drawing stays on the board this long before the next one takes its place by itself
const HURRY_MS = 2_500; // or this long, when three or more sentences are waiting behind it
const BEHIND = 8;        // more spoken sentences than this never wait for a drawing: the oldest stay as words
const WAIT_MS = 20_000; // a board waits this long for a student who tapped a part and pressed no button
let shownAt = 0;        // when the board last changed
let channel: BroadcastChannel | undefined;
let localNotesKey = crypto.randomUUID();
const captions = captionFeed();
const heardAs = new Map<string, string>(); // step id -> the spoken words it was drawn from
let switching = false;
let loadNumber = 0;

function sendCaptions(update: Captions, who?: string) {
  if (!who || who === HERE) channel?.postMessage({ t: "captions", update } satisfies Msg);
  if (who === HERE) return;
  for (const student of roomState().info?.students ?? []) {
    if (student.status === "in" && student.online && (!who || who === student.id)) {
      tellRoom({ t: "captions", id: student.id, update });
    }
  }
}
let stop: AbortController | undefined;                                      // the T key
let answerTeacher: ((ok: boolean) => void) | undefined;                     // Enter or Backspace on a proposal
let answerStudent: { id: string; done: (choice: string) => void } | undefined;
// The explanation that the student who is being helped has now. They turn its pages, go to the question when they are
// ready, and may come back to it from the question. No clock moves them on.
type Page = NonNullable<TeacherState["override"]>;
let book: { pages: Page[]; at: number; reading: string; ready: () => void; question?: Page; asking?: string } | undefined;
function openPage() {
  const { pages, at, question, reading } = book!, last = at === pages.length - 1;
  set({ override: { ...pages[at], turn: { back: at > 0, next: !last, go: question ? "question" : last ? "ready" : undefined } }, now: reading });
}
const read = (pages: Page[], reading: string) => new Promise<void>(ready => { book = { pages, at: 0, reading, ready }; openPage(); });
function putQuestion(question: Page, asking: string) {
  if (book) Object.assign(book, { question, asking });
  set({ override: { ...question, ...(book ? { turn: { again: true } } : {}) }, now: asking });
}
function turnPage(to: Turn) {
  if (!book || !state.running) return;
  if (to === "again") { if (book.question && answerStudent) { book.at = 0; openPage(); } return; }
  if (!state.override?.turn?.[to]) return; // only a button that is on the screen
  if (to !== "go") { book.at += to === "next" ? 1 : -1; return openPage(); }
  if (book.question) return putQuestion(book.question, book.asking!);
  set({ override: { ...state.override, turn: undefined } }); // pressed once is enough: the question comes
  book.ready();
}

export const getState = () => state;
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

// The step this student's screen is on: one they went back to, one that waits for them, or the lesson.
const placeOf = (who: string) => state.at[who] ?? state.waits[who] ?? state.onBoard;

// What one screen shows. Help is private: only the student who asked sees it. Everyone else stays on the lesson step.
function boardState(who: string): BoardState {
  const { override, overrideFor, lesson, seen, taps, line, showLabels } = state;
  const waiting = line.findIndex(x => x.who === who);
  const stepId = line[waiting]?.stepId ?? placeOf(who);
  const shown = lesson.steps.filter(x => seen.includes(x.id));
  const nav = { n: shown.findIndex(x => x.id === stepId) + 1, of: shown.length };
  const about = { id: lesson.id, title: lesson.title };
  if (override && overrideFor === who) return { ...override, lesson: about, nav, showLabels };
  const step = lesson.steps.find(x => x.id === stepId);
  if (!step) return { view: waiting >= 0 ? "thinking" : "blank", lesson: about, showLabels, ...(waiting >= 0 ? { said: line[waiting].words, place: waiting + 1 } : {}) };
  // No drawing: the teacher's own picture, or the sentence alone.
  const common = { lesson: about, stepId: step.id, image: step.image, said: step.said, nav, showLabels };
  const scene = (highlight?: string) => (step.scene ? { ...step.scene, highlight } : undefined);
  if (waiting >= 0) return { ...common, view: "thinking", scene: scene(line[waiting].itemId || undefined), place: waiting + 1 };
  return { ...common, view: "scene", scene: scene(taps[who]), ack: taps[who] ? "seen" : undefined };
}
const without = (all: Record<string, string>, who: string) => { const { [who]: _, ...rest } = all; return rest; };

export function set(patch: Partial<TeacherState>) {
  // End the recognition run at a privacy boundary. Results from the old
  // microphone must never be evaluated under the new sharing rules.
  if (patch.askFirst !== undefined && patch.askFirst !== state.askFirst) {
    if (state.askFirst && (state.draft || state.queue.length)) {
      return set({ micNote: "Review or remove waiting sentences before switching to live captions." });
    }
    mic.cancel();
  }
  if (patch.showLabels !== undefined && patch.showLabels !== state.showLabels) {
    mic.cancel();
    sendCaptions(captions.clear());
  }
  if (patch.seen && patch.seen !== state.seen) { // a step that is shown joins the notes, one that is taken off leaves them
    const { seen } = patch, had = patch.record ?? state.record;
    const kept = had.filter(e => !("step" in e) || seen.includes(e.step) || !state.seen.includes(e.step));
    const added = seen.filter(id => !kept.some(e => "step" in e && e.step === id)).map(step => ({ step, heard: heardAs.get(step) }));
    patch = { ...patch, record: [...kept, ...added] };
  }
  if (patch.record && patch.record !== state.record) keepRecord((patch.lesson ?? state.lesson).id, patch.record);
  if (patch.lesson) saveLesson(patch.lesson); // every change to a lesson is kept on this laptop at once
  if (patch.onBoard && patch.onBoard !== state.onBoard) shownAt = Date.now();
  state = { ...state, ...patch };
  // A board waits only while the tap is open. When it was helped or taken back, that screen is with the lesson again.
  state.waits = Object.fromEntries(Object.entries(state.waits).filter(([who]) => state.taps[who]));
  subs.forEach(f => f());
  channel?.postMessage({ t: "state", state: { ...boardState(HERE), localNotesKey } } satisfies Msg);
  for (const x of roomState().info?.students ?? []) if (x.status === "in") sendBoard(x.id, boardState(x.id));
}

export function start() {
  if (channel) return;
  channel = new BroadcastChannel("dekho");
  channel.onmessage = (e: MessageEvent<Msg>) => {
    const m = e.data;
    if (m.t === "classNotes" || m.t === "captions") return;
    if (m.t === "getNotes") {
      if (m.key === localNotesKey) {
        const snapshot = classNotes(state);
        channel?.postMessage({ t: "classNotes", requestId: m.requestId, snapshot: snapshot && { ...snapshot, soFar: true } } satisfies Msg);
      }
      return;
    }
    if (m.t === "key") key(m.key);
    else if (m.t !== "state") fromStudent(HERE, m);
  };
  openRoom(fromStudent, roomChanged);
  set({});
  checkHealth();
  void listLessons();
  openSaved(localStorage.getItem("lesson") ?? "water-cycle"); // after a restart: the same lesson, with its saved fixes
}

function fromStudent(who: string, m: FromStudent) {
  if (m.t === "hello") {
    set({});
    sendCaptions(captions.snapshot(), who);
  }
  if (m.t === "go") go(who, m.dir);
  if (m.t === "ask") ask(who, m.meaning, m.input, m.text, m.words);
  if (m.t === "turn" && who === state.overrideFor) turnPage(m.to);
  if (m.t === "tap") {
    const b = boardState(who), ids = b.scene?.items.map(x => x.id) ?? [], had = chosen(state.taps[who]);
    if (b.view !== "scene" || b.explain || !(m.itemId === ALL ? ids.length : ids.includes(m.itemId))) return;
    // A tap on a part adds it to the choice, or takes it out again. "Whole drawing" chooses every part, or none when all were chosen.
    const now = m.itemId === ALL ? (had.length === ids.length ? [] : ids) : ids.filter(id => (id === m.itemId) !== had.includes(id));
    set({ taps: now.length ? { ...state.taps, [who]: now.join("+") } : without(state.taps, who) });
    if (state.waits[who]) waitFor(who); // still choosing: the time starts again
  }
  // Only the student who is being helped can answer, and only the question that is open now.
  if (m.t === "answer" && who === state.overrideFor && answerStudent?.id === m.questionId) { const { done } = answerStudent; answerStudent = undefined; done(m.choice); }
}

// A student was let in, removed or lost, or the class ended. Whoever is gone leaves the line, and their help stops.
function roomChanged() {
  const { info, link } = roomState();
  if (link !== "on") return set({}); // a lost connection comes back by itself: nobody loses their place
  const here = (who: string) => who === HERE || !!info?.students.some(x => x.id === who);
  const mine = (all: Record<string, string>) => Object.fromEntries(Object.entries(all).filter(([who]) => here(who)));
  const gone = !here(state.overrideFor);
  if (gone && state.running) stop?.abort();
  set({ line: state.line.filter(x => here(x.who)), taps: mine(state.taps), at: mine(state.at), ...(gone && !state.running ? { override: null, overrideFor: HERE, alert: null } : {}) });
}

// Is there a key, and how many AI calls were made today?
async function checkHealth() {
  try {
    const health = await (await fetch("/api/health")).json();
    set({ health, fake: state.health ? state.fake : !health.hasKey }); // first answer: use Gemini when there is a key
  } catch { /* the server is not running */ }
}

const turn = (url: string) => async (req: object, signal: AbortSignal) => {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(req), signal });
  const body = await r.json();
  if (!r.ok) throw new Error(body.error);
  return body.content;
};
const gemini: ModelFn = turn("/api/agent"), textModel: TextDeps["model"] = turn("/api/explain");

const fresh = { cursor: 0, onBoard: null, seen: [], record: [], tooFar: 0, at: {}, taps: {}, line: [], alert: null, override: null, overrideFor: HERE, need: null, log: [], outcome: null, draft: null, queue: [], fixing: null, notice: {}, missed: [] };

// The lesson as it was left on this laptop: new steps, saved fixes and memory included.
function resetLesson(lesson: Lesson, clear = false) {
  ++loadNumber;
  ++newest;
  switching = false;
  mic.cancel();
  sendCaptions(captions.clear());
  void transcript.open(lesson.id, clear);
  localNotesKey = crypto.randomUUID();
  state = { ...state, seen: [] };
  set({ ...fresh, record: clear ? [] : keptRecord(lesson.id), lesson, micNote: null, mic: false });
}

export async function openSaved(id: string, newClass = false) { // newClass: the steps stay, the notes and the transcript start again
  if (state.running) return; // press T first
  const mine = ++loadNumber;
  switching = true;
  mic.cancel();
  try {
    const lesson = await openLesson(id);
    if (mine !== loadNumber) return;
    localStorage.setItem("lesson", id);
    resetLesson(lesson, newClass);
  } catch {
    if (mine !== loadNumber) return;
    switching = false;
    void transcript.open(state.lesson.id);
    set({ micNote: "Could not open the saved lesson. Check browser storage." });
  }
}

async function listLessons() { try { set({ mine: await ownLessons() }); } catch { /* no storage: the ready-made lessons still open */ } }

// A new lesson, empty, with its own notes. It is in the list from now on.
export async function startLesson(title: string, lang: "ur" | "en", about: Pick<Lesson, "subject" | "level"> = {}) {
  if (state.running) return;
  const lesson = { ...newLesson(title, lang), ...about };
  try { localStorage.setItem("lesson", lesson.id); } catch { /* opened again from the list */ }
  resetLesson(lesson, true); // this saves it
  await listLessons();
}
export async function removeLesson() {
  const { id } = state.lesson;
  if (state.running || !isOwn(id)) return;
  await openSaved("water-cycle");
  await deleteLesson(id);
  await listLessons();
}
// What the teacher speaks. The microphone listens for one language at a time: Chrome cannot find out by itself.
export function speak(lang: "ur" | "en") {
  if ((state.lesson.lang ?? "ur") === lang) return;
  const on = state.mic;
  mic.cancel();
  set({ lesson: { ...state.lesson, lang } });
  if (on) mic.start();
}

// The original lesson file: saved fixes and memory are empty again. Results for /impact are kept.
export function loadClean(id: string) {
  if (state.running) return;
  // A lesson the teacher started has no original: it is emptied, and keeps its name and language.
  resetLesson(isOwn(id) ? { ...state.lesson, steps: [], moments: [] } : cleanLesson(id), true);
}

// "Download lesson": this lesson as it is on this laptop, in one file. Every approved drawing,
// saved fix and memory of what was tried is in it. Results for /impact are not.
export function downloadLesson() {
  save(new Blob([JSON.stringify(state.lesson, null, 1)], { type: "application/json" }), `${state.lesson.id}.json`);
}

// The title, summary, key words and headings for a lesson that is still on. With no AI the notes are made without them.
let framed: { asked: string; outline: Outline } | null = null; // asking again for the same notes costs nothing
async function withOutline(snapshot: NotesSnapshot): Promise<NotesSnapshot> {
  const asked = JSON.stringify(askOutline(snapshot.lesson));
  if (framed?.asked === asked) return { ...snapshot, outline: framed.outline };
  if (!state.health?.hasKey || state.fake) return snapshot;
  try {
    const r = await fetch("/api/outline", { method: "POST", headers: { "content-type": "application/json" }, body: asked, signal: AbortSignal.timeout(75_000) });
    if (!r.ok) return snapshot;
    framed = { asked, outline: Outline.parse(await r.json()) };
    return { ...snapshot, outline: framed.outline };
  } catch { return snapshot; }
}
// Neither export approves drafts or advances the board.
export function downloadNotes(privateCopy = false) {
  const snapshot = privateCopy ? teacherNotes(state) : classNotes(state);
  if (!snapshot) return;
  return withOutline({ ...snapshot, soFar: true }).then(saveNotes).catch(e => set({ alert: `The notes could not be made. ${e instanceof Error ? e.message : e}` }));
}

// "Open lesson": a file made by "Download lesson" on any laptop. No internet is used.
// It takes the place of this laptop's copy of that lesson, so the teacher is asked first when that copy has changes.
export async function openFile(file: File) {
  if (state.running) return; // press T first
  const lesson = readLessonFile(await file.text());
  if (typeof lesson === "string") return set({ alert: lesson });
  const mine = JSON.stringify(await openLesson(lesson.id));
  const changed = mine !== JSON.stringify(cleanLesson(lesson.id)) && mine !== JSON.stringify(lesson);
  if (changed && !confirm(`This laptop has its own changes to "${lesson.id}". Opening the file replaces them. Go on?`)) return;
  localStorage.setItem("lesson", lesson.id);
  resetLesson(lesson, true);
  void listLessons();
}

// A step goes on the board. The teacher's own key brings every student to it. A drawing that arrives by itself
// leaves a student who is looking back at an earlier step where they are, and one who has just tapped a part.
const show = (id: string, everyone = true) => {
  const tapped = Object.keys(state.taps).filter(who => !state.at[who]).map(who => [who, placeOf(who)!]);
  return { onBoard: id, seen: [...new Set([...state.seen, id])], ...(everyone ? { at: {}, taps: {} } : { waits: Object.fromEntries(tapped) }) };
};
// A tap with no button after it does not hold a screen for ever: it is taken back, and the screen is with the lesson again.
const giveUp: Record<string, ReturnType<typeof setTimeout>> = {};
function waitFor(who: string) {
  clearTimeout(giveUp[who]);
  giveUp[who] = setTimeout(() => {
    const asked = state.line.some(x => x.who === who) || (state.running && state.overrideFor === who);
    if (state.waits[who] && !asked) set({ taps: without(state.taps, who) });
  }, WAIT_MS);
}

const newId = () => crypto.randomUUID().slice(0, 8);

// A draft becomes a step of the lesson, on the board.
function approve(d: Draft, byKey: boolean) {
  const s = state, steps = s.lesson.steps, { said, scene, image } = d;
  const id = newId();
  if (d.from) heardAs.set(id, d.from);
  const made = { id, said, scene, ...(image ? { image } : {}), approved: true, madeBy: scene ? "ai" as const : "hand" as const, savedFixes: {} };
  set({ lesson: { ...s.lesson, steps: [...steps, made] }, cursor: steps.length, draft: s.draft === d ? null : s.draft, ...show(id, byKey) });
  for (const who of Object.keys(state.waits)) if (!s.waits[who]) waitFor(who);
}

// Is a sentence being drawn, or waiting for the teacher's key?
const held = () => !!state.draft && (state.draft.busy || state.askFirst);
// The next sentence in the line.
function advance() {
  if (!held() && state.queue.length && !(state.askFirst && state.running)) submit(state.queue.join("\n"));
}

// One AI call on the server. It throws with the reason in plain words.
async function askForDrawing(sentence: string, previous: Scene | null, useCache: boolean) {
  const r = await fetch("/api/draw", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sentence, previous, useCache }) });
  const body = await r.json();
  if (!r.ok) throw new Error(body.error);
  return body;
}
// What the teacher is told about a drawing.
const madeAndMissing = (body: { made?: string[]; missing?: string }) =>
  (body.made?.length ? `The AI made a new picture: ${body.made.join(", ")}. It is kept for next time. ` : "") + (body.missing ? `Left out of the drawing, no picture yet: ${body.missing}` : "");
const addNotice = (stepId: string, parts: (string | null)[]) => ({ ...state.notice, [stepId]: parts.filter(Boolean).join(" ") });

// A sentence, spoken or typed, becomes a drawing. It goes straight to the board, or waits for the teacher's key when
// "Ask me first" is ticked. A passage is taken one sentence at a time. Typed text replaces what is waiting. Speech
// keeps coming, so it joins the end of the line and nothing that was said is lost.
let newest = 0;
export async function submit(text: string, spoken = false) {
  const all = sentences(text);
  // With "Ask me first", Enter belongs to the explanation while a student is helped: new sentences wait until that ends.
  if ((state.askFirst && state.running) || (spoken && held())) {
    const queue = [...state.queue, ...all];
    // The teacher speaks faster than drawings are made. A drawing that comes minutes late only confuses, so the oldest
    // sentences stay as words: the class had them as captions, and they are in the notes.
    const extra = spoken && !state.askFirst && state.showLabels ? Math.max(0, queue.length - BEHIND) : 0;
    return set({ queue: queue.slice(extra), tooFar: state.tooFar + extra });
  }
  const [said, ...queue] = spoken ? [...state.queue, ...all] : all;
  if (!said) return;
  const mine = ++newest; // a newer typed sentence replaces an older one that is still being drawn
  const empty: Draft = { said, heard: null, busy: false, scene: null, image: null, errors: [], warnings: [], note: null, fromCache: false };
  const previous = state.lesson.steps.findLast(x => x.scene)?.scene ?? null;
  // The one before did not reach the class. Its reason would be gone now, so it moves to a list.
  const old = state.draft, why = old && !old.busy && (old.errors.join(" ") || (!old.scene && old.note));
  set({ draft: { ...empty, busy: true }, queue, missed: why ? [...state.missed, { said: old.said, why }] : state.missed });
  let draft: Draft, rest: string[] = [], asText = false;
  try {
    const body = await askForDrawing(said, previous, state.useCache);
    const first: string = body.first ?? said;   // a longer text: this drawing is for its first sentence
    if (body.rest) rest = [body.rest];
    const clean: string = body.caption || first; // the subtitle: the same sentence without repeats and fillers
    const base = { ...empty, from: first, said: clean, heard: clean === first ? null : first };
    draft = body.canDraw
      ? { ...base, scene: body.scene, ...checkScene(first, body.scene), note: madeAndMissing(body) || null, fromCache: body.fromCache }
      : { ...base, note: body.skip ? "Left out: the AI took this for classroom talk, not for the lesson." : body.missing ? `Shown as text. No picture yet for: ${body.missing}` : null };
    asText = !body.canDraw && !body.skip; // lesson content with nothing to draw: the sentence itself is the step
  } catch (e) {
    draft = { ...empty, note: `The AI did not draw this (${e instanceof Error ? e.message : e}). Try again, or use a prepared step.` };
  }
  checkHealth();
  if (draft.note?.startsWith("Left out: the AI took this")) set({ record: [...state.record, { skip: draft.from! }] });
  // The class first gets time to look at the drawing that is on the board now. The next one was drawn meanwhile.
  const ready = asText || (!!draft.scene && !draft.errors.length);
  for (let ms; ready && !state.askFirst && state.onBoard && mine === newest && (ms = shownAt + (state.queue.length + rest.length >= 3 ? HURRY_MS : LOOK_MS) - Date.now()) > 0;) await sleep(Math.min(ms, 500));
  if (mine !== newest || !state.draft) return; // replaced or rejected while it was being drawn
  set({ draft, queue: [...rest, ...state.queue] });
  if (state.askFirst) return;                  // it waits for Enter or Backspace
  // Straight to the board: a drawing, or the sentence alone when it has nothing to draw. Classroom talk, a failed
  // call and a drawing the checks rejected are not shown: the teacher sees why, and the lesson goes on.
  // The warnings from the checks stay under the drawing, as they would have been shown before an approval.
  if (ready) { approve(draft, false); set({ notice: addNotice(state.lesson.steps.at(-1)!.id, [...draft.warnings.map(w => `Check: ${w}`), draft.note]) }); }
  advance();
}

// "Fix words": the teacher corrects a sentence that was heard wrong, or adds to it. The step keeps its place in the lesson
// and says exactly what she wrote. Either the words alone change, with no AI, or the AI also draws it again.
// Returns null when it is done, or the reason when it is not: then nothing has changed and her words are still in the box.
export async function fixWords(f: Fixing, text: string, redraw: boolean): Promise<string | null> {
  const { target } = f, said = text.trim();
  if (!sentences(said).length) return "Write a sentence first.";

  if (typeof target !== "string") { // not in the lesson yet: it goes to the front of the line, or keeps waiting for the teacher's key
    if (redraw) { set({ fixing: null, draft: state.draft === target ? null : state.draft, queue: [...sentences(said), ...state.queue] }); advance(); return null; }
    if (state.draft !== target) return "This sentence is not waiting any more.";
    set({ fixing: null, draft: { ...target, said, heard: null } });
    return null;
  }

  const place = () => state.lesson.steps.findIndex(x => x.id === target);
  const old = state.lesson.steps[place()];
  const gone = "This step is not in the lesson any more.";
  if (!old) return gone;
  const put = (step: Lesson["steps"][number]) => ({ ...state.lesson, steps: state.lesson.steps.map(x => (x.id === target ? step : x)) });
  if (!redraw) { set({ fixing: null, lesson: put({ ...old, said }) }); return null; }

  let scene: Scene | null, notice: (string | null)[];
  try {
    // The same words again: she wants another drawing, not the one that was kept.
    const body = await askForDrawing(said, state.lesson.steps.slice(0, place()).findLast(x => x.scene)?.scene ?? null, state.useCache && said !== old.said);
    scene = body.canDraw ? body.scene : null;
    const { errors, warnings } = scene ? checkScene(said, scene) : { errors: [], warnings: [] };
    if (errors.length) return `The checks rejected this drawing: ${errors.join(" ")} The step is as it was.`;
    notice = [...warnings.map(w => `Check: ${w}`), body.rest ? "Only the first sentence was drawn." : null,
      scene ? madeAndMissing(body) : `Shown as text: ${body.missing ? `no picture yet for ${body.missing}` : "the AI found nothing to draw"}.`];
  } catch (e) {
    return `The AI did not draw this (${e instanceof Error ? e.message : e}). The step is as it was.`;
  } finally { checkHealth(); }
  if (state.fixing !== f) return null; // cancelled, or another lesson was opened meanwhile
  const i = place(), steps = state.lesson.steps;
  if (i < 0) return gone;

  // A new drawing is a new step in the old one's place: what was saved, tried or tapped on the old drawing does not fit it.
  // With "Ask me first" the class goes back to the step before, until the teacher's key.
  const id = newId();
  const to = state.askFirst ? steps.slice(0, i).findLast(x => state.seen.includes(x.id))?.id : id;
  const elsewhere = (who: string) => placeOf(who) !== target;
  set({
    fixing: null, notice: addNotice(id, notice), cursor: state.askFirst ? i : state.cursor,
    lesson: put({ id, said, scene, approved: true, madeBy: scene ? "ai" : "hand", savedFixes: {} }),
    onBoard: state.onBoard === target ? to ?? null : state.onBoard,
    record: state.record.flatMap(e => !("step" in e) || e.step !== target ? [e] : state.askFirst ? [] : [{ ...e, step: id }]),
    seen: state.seen.flatMap(x => (x !== target ? [x] : state.askFirst ? [] : [id])),
    at: Object.fromEntries(Object.entries(state.at).flatMap(([who, x]) => (x !== target ? [[who, x]] : state.askFirst ? [] : [[who, id]]))),
    taps: Object.fromEntries(Object.entries(state.taps).filter(([who]) => elsewhere(who))),
    // Whoever waited for help with the old drawing sees the new one and can ask again. A question stays in the line.
    line: state.line.filter(x => x.stepId !== target || x.meaning === "question" || x.words).map(x => (x.stepId === target ? { ...x, stepId: to ?? "" } : x)),
  });
  return null;
}

// "Make again": the teacher does not like a picture the AI made. One call to the heavier model, then every
// place in this lesson that shows the old picture shows the new one, saved explanations included.
export async function remakePicture(name: string) {
  const item = state.lesson.steps.flatMap(x => x.scene?.items ?? []).find(x => x.pic === name && x.src);
  if (!item || state.remaking) return;
  set({ remaking: name, alert: null });
  try {
    const r = await fetch("/api/picture", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, urdu: item.label }) });
    const body = await r.json();
    if (!r.ok) throw new Error(body.error);
    set({ remaking: null, lesson: JSON.parse(JSON.stringify(state.lesson).replaceAll(item.src!, () => body.src)) });
  } catch (e) {
    set({ remaking: null, alert: `The picture was not made again (${e instanceof Error ? e.message : e}).` });
  }
  checkHealth();
}

// The teacher's own picture or text, with no AI. It goes straight to the board, or waits for Enter with "Ask me first".
// A picture is made smaller and kept inside the lesson, so it works offline and travels in the lesson file.
export async function addOwn(text: string, file?: File) {
  const said = text.trim();
  if ((state.askFirst && state.running) || (!file && !said)) return;
  let image: string | null = null;
  if (file) {
    const img = new Image();
    img.src = URL.createObjectURL(file);
    try { await img.decode(); } catch { return set({ alert: "This file is not a picture." }); } finally { URL.revokeObjectURL(img.src); }
    const k = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas"), g = c.getContext("2d")!;
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    image = c.toDataURL("image/jpeg", 0.85);
  }
  const own: Draft = { said, heard: null, busy: false, scene: null, image, errors: [], warnings: [], note: null, fromCache: false };
  if (!state.askFirst) return approve(own, true); // a sentence that is being drawn meanwhile goes on
  ++newest;                                       // it replaces a sentence that is still being drawn
  set({ draft: own });
}

// Stream captions before starting any drawing work. A failed/slow drawing,
// a question or a five-second viewing delay never stalls the transcript.
const mic = microphone({
  language: () => (state.lesson.lang === "en" ? "en-IN" : "ur-PK"), // en-IN: a guess at the nearest accent Chrome knows
  filter: text => spell(withoutClip(text)),
  words(final, preview) {
    transcript.receive(final, preview);
    if (!state.askFirst && state.showLabels) {
      if (final.length) set({ record: [...state.record, ...final.map(said => ({ said }))] });
      const update = captions.push(final, preview, !state.mic ? "paused" : state.micNote ? "gap" : "listening");
      if (update) sendCaptions(update);
    }
    for (const text of final) void submit(text, true);
  },
  status(active, note) {
    set({ mic: active, micNote: note });
    if (!state.askFirst && state.showLabels) {
      const update = captions.push([], "", active ? (note ? "gap" : "listening") : "paused");
      if (update) sendCaptions(update);
    }
  },
});
export function toggleMic() {
  if (state.mic) return mic.stop();
  if (switching || transcript.get().status === "loading") return set({ micNote: "Opening the saved transcript. Try again in a moment." });
  mic.start();
}

export function clearTranscript() {
  if (state.mic) return;
  mic.cancel();
  sendCaptions(captions.clear());
  void transcript.open(state.lesson.id, true);
}

// Three short Urdu clips in public/audio, in a computer voice. When a clip cannot play, the teacher hears a beep.
const CLIPS = { "dont-understand": "سمجھ نہیں آیا", question: "میرا سوال ہے", teacher: "استاد کی ضرورت ہے" };
const CLIP_MS = 8_000;                // the microphone may report a clip this long after it was played
let played = { words: "", at: -CLIP_MS };
// The open microphone hears the clip from the laptop's own speaker. Those words are not part of the lesson.
const withoutClip = (heard: string) => Date.now() - played.at < CLIP_MS ? heard.replace(played.words, " ").trim() : heard;
function play(name: keyof typeof CLIPS) {
  played = { words: CLIPS[name], at: Date.now() };
  new Audio(`/audio/${name}.mp3`).play().catch(() => {
    try {
      const a = new AudioContext(), o = a.createOscillator(), g = a.createGain();
      g.gain.value = 0.2;
      o.connect(g).connect(a.destination);
      o.start();
      o.stop(a.currentTime + 0.3);
    } catch { /* no sound at all: the line on screen still shows */ }
  });
}

// The student looks back at a step the class was already shown, or forward again. Never a step the teacher has not shown.
function go(who: string, dir: -1 | 1) {
  const s = state;
  if (boardState(who).view !== "scene") return; // waiting in the line, or being helped
  const shown = s.lesson.steps.filter(x => s.seen.includes(x.id));
  const to = shown[shown.findIndex(x => x.id === placeOf(who)) + dir];
  if (!to) return;
  const n = s.lesson.steps.indexOf(to);
  const taps = without(s.taps, who);
  // A student's own device moves alone. The class board moves for the class, unless someone is being helped just now.
  // Back at the step that is on the board, it follows the lesson again.
  if (who !== HERE || s.running || s.override || s.alert) return set({ at: to.id === s.onBoard ? without(s.at, who) : { ...s.at, [who]: to.id }, taps });
  set({ onBoard: to.id, at: without(s.at, HERE), taps, cursor: n, outcome: `The student moved the board to step ${n + 1}.` });
}

const busy = () => state.running || !!state.alert || (!!state.override && state.override.view !== "done");

const hasQuestion = (who: string, text?: string) => `${nameOf(who) ?? "A student"} has a question.${text ? `\n${quote(text)}` : ""}`;
let written: string | undefined; // the words of a question that stopped the agent

function ask(who: string, meaning: Ask["meaning"], input: Moment["input"], text?: string, marked?: string) {
  const b = boardState(who);
  const words = (meaning === "dont_understand" && marked?.trim()) || undefined; // they need no drawing and no step
  const helped = state.overrideFor === who && !!state.override;
  if (meaning === "question") { // straight to the teacher, no AI. It works at any time.
    if (b.view === "blank" || b.view === "teacher_coming") return;
    if (helped && state.running) { play("question"); written = text; return stop?.abort("question"); } // the agent stops, and the moment ends with the teacher screen
  } else if (words ? b.view !== "blank" && (b.view !== "scene" || b.explain) : b.view !== "scene" || b.explain || (b.scene ? !state.taps[who] : !b.said?.trim())) return; // with no drawing there is nothing to choose: the whole sentence is meant
  const stepId = b.stepId ?? state.onBoard ?? "";
  const item: Ask = { who, meaning, input, stepId, itemId: meaning === "question" || words ? "" : state.taps[who] ?? "", text, words };
  if (!busy() && !state.line.length) return help(item);
  play(meaning === "question" ? "question" : "dont-understand");
  // Someone already in the line keeps their place when they change to a question.
  set({ line: state.line.some(x => x.who === who) ? state.line.map(x => x.who === who ? { ...item, text: text || x.text } : x) : [...state.line, item] });
}

// One student at a time. The teacher decides when the next one in the line gets help.
function help(item: Ask) {
  if (item.meaning === "dont_understand") return !item.words && state.lesson.steps.find(x => x.id === item.stepId)?.scene ? confusedMoment(item) : simplerWords(item);
  play("question");
  set({ alert: hasQuestion(item.who, item.text), override: { view: "teacher_coming" }, overrideFor: item.who });
}
export function helpNext() {
  if (busy() || !state.line.length) return;
  const [next, ...line] = state.line;
  set({ line, override: null });
  if (next.meaning === "question" || next.words || state.lesson.steps.some(x => x.id === next.stepId)) help(next); // the step may have been taken out of the lesson
}

// "I don't understand" on words: the ones the student marked in the captions, or the sentence of a step with no drawing.
// The agent in src/agent/textAgent.ts explains them, asks a question, and tries another way or calls the teacher.
// ponytail: it is not saved for /impact, whose counts are of picture questions. Moment in contract.ts needs a kind first.
const tried = new Map<string, TextWay[]>(); // a second press on the same words gets a way this student has not seen
async function simplerWords({ who, stepId, words }: Ask) {
  const before = state, n = before.lesson.steps.findIndex(x => x.id === stepId), step = words ? undefined : before.lesson.steps[n];
  const about = words ?? step!.said.slice(0, 2000), short = quote(about.length > 90 ? `${about.slice(0, 90)}…` : about);
  const said = words ? captions.snapshot().lines : before.lesson.steps.slice(0, n).map(x => x.said);
  const at = words ? said.findLastIndex(x => x.includes(words)) : -1; // the newest sentence these words are in
  const waiting = { view: "thinking" as const, stepId: step?.id, image: step?.image, said: about };
  const key = (stop = new AbortController());
  const seenBefore = `${before.lesson.id} ${who} ${about}`;

  play("dont-understand");
  set({ running: true, need: words ? `${short} needs another go` : `Step ${n + 1} needs another go: a sentence with no drawing`, now: null, override: waiting, overrideFor: who, proposal: null, log: [], outcome: null });

  const { outcome, reason, worked, used } = before.fake || !before.health?.hasKey
    ? { outcome: "teacher", reason: "Explaining words needs the AI, and it is off.", worked: null, used: [] }
    : await runText({
      about, sentence: at >= 0 && said[at] !== words ? said[at].slice(0, 2000) : undefined,
      before: (at < 0 ? said : said.slice(0, at)).slice(-3).map(x => x.slice(0, 500)),
      level: before.lesson.level, used: tried.get(seenBefore), modelName: before.health.model,
      model: (req, signal) => { // the question is written while the student still reads
        if (!req.allowed.includes("ask_question")) { book = undefined; set({ override: waiting, now: "The AI is deciding what to do." }); }
        return textModel(req, signal);
      },
      limits: onStage ? { totalAiMs: LIMITS.totalAiMsStage } : undefined,
      signal: key.signal,
      onLog: line => set({ log: [...state.log, line] }),
      askTeacher: !before.askFirst ? undefined
        : (text, why) => new Promise(done => { answerTeacher = done; set({ proposal: { fix: { way: "smaller_steps", slow: false, frames: [] }, why, words: text }, now: "Waiting for you." }); }),
      show: async (text, n) => {
        await read([{ view: "words", words: { about, text, n } }], "The student is reading the explanation.");
        if (!key.signal.aborted) set({ override: { ...waiting, said: text } }); // until the question is written
      },
      askStudent: (ask, options) => new Promise(done => {
        const id = `words-${newId()}`;
        answerStudent = { id, done };
        putQuestion({ view: "quiz", quiz: { id, ask, options } }, "The student is answering a question.");
      }),
    });

  answerTeacher = answerStudent = book = undefined;
  tried.set(seenBefore, used);
  if (worked) remember(who, about, worked); // only what was followed by a right answer goes into their own notes
  checkHealth();
  const asked = key.signal.reason === "question", handed = outcome === "teacher" && (asked || !key.signal.aborted); // after T the teacher is already there
  if (handed && !asked) play("teacher");
  const done = { view: "done" as const };
  set({
    running: false, need: null, now: null, proposal: null, taps: without(state.taps, who),
    override: handed ? { view: "teacher_coming" } : worked ? done : null,
    alert: asked ? hasQuestion(who, written) : handed ? `The teacher is needed. ${reason}\n${short}` : null,
    outcome: worked ? `Explained in words: answered right on the ${outcome === "fixed_first" ? "first" : "second"} try.` : `Handed to the teacher. ${reason}`,
  });
  if (worked) setTimeout(() => { if (state.override === done) set({ override: null }); }, 2500);
  advance();
}

async function confusedMoment({ who, input, stepId, itemId }: Ask) {
  const before = state;
  const stepIndex = before.lesson.steps.findIndex(x => x.id === stepId);
  const step = before.lesson.steps[stepIndex];
  const what = nameParts(step.scene, itemId);
  const waiting = { view: "thinking" as const, stepId: step.id, scene: { ...step.scene!, highlight: itemId }, said: step.said }; // "seen", with the scene still there
  const stepScenes = Object.fromEntries(before.lesson.steps.filter(x => x.scene).map(x => [x.id, x.scene!]));
  const key = (stop = new AbortController());
  const fake = before.fake || !before.health?.hasKey;
  const model = fake ? fakeModel() : gemini;

  play("dont-understand");
  // It names the step and the part, never a child.
  set({ running: true, need: `Step ${stepIndex + 1}, ${what} ${what.startsWith("parts") ? "need" : "needs"} another go`, override: waiting, overrideFor: who, proposal: null, log: [], outcome: null });

  const { moment, lesson } = await runMoment({
    lesson: before.lesson, stepId: step.id, itemId, allPics: Object.keys(PICTURES), input, tag: before.tag,
    modelName: fake ? "fake model (a fixed script, no AI)" : before.health!.model,
    model: (req, signal) => { book = undefined; set({ override: waiting, now: "The AI is deciding what to do." }); return model(req, signal); },
    limits: onStage ? { totalAiMs: LIMITS.totalAiMsStage } : undefined,
    signal: key.signal,
    onLog: line => set({ log: [...state.log, line] }),
    askTeacher: !before.askFirst ? undefined
      : (fix, note) => new Promise(done => { answerTeacher = done; set({ proposal: { fix, ...note }, override: waiting, now: "Waiting for you." }); }),
    showFix: fix => read(fix.frames.map((scene, i) => ({
      view: "scene", stepId: step.id, scene, slow: fix.slow, fitTo: fix.way === "smaller_steps" ? step.scene! : undefined,
      said: frameSaid(before.lesson, step.id, fix, i), tell: fix.text, explain: { way: fix.way, n: i + 1, of: fix.frames.length },
    })), `${who === HERE ? "The class" : "The student"} is watching the explanation.`),
    askStudent: q => new Promise(done => { answerStudent = { id: q.id, done }; putQuestion({ view: "question", question: q, stepScenes }, "The student is answering a picture question."); }),
  });

  answerTeacher = answerStudent = book = undefined;
  saveResult(moment);
  checkHealth();
  const asked = key.signal.reason === "question";                                // "I have a question" in the middle of the moment
  const handed = moment.outcome === "teacher" && (asked || !key.signal.aborted); // after T the teacher is already there
  const fixed = moment.outcome !== "teacher";
  if (handed && !asked) play("teacher");
  const done = { view: "done" as const };
  // Steps drawn while this student was helped are kept: only the moment and this step's saved fix are added.
  const now = state.lesson;
  const merged = { ...now, moments: [...now.moments, moment], steps: now.steps.map(x => x.id === step.id ? { ...x, savedFixes: lesson.steps[stepIndex].savedFixes } : x) };
  set({
    lesson: merged, running: false, need: null, now: null, proposal: null, taps: without(state.taps, who),
    override: handed ? { view: "teacher_coming" } : fixed ? done : null,
    alert: asked ? hasQuestion(who, written) : handed ? `The teacher is needed. ${moment.reason}` : null,
    outcome: moment.outcome === "teacher" ? `Handed to the teacher. ${moment.reason}`
      : `Fixed on the ${moment.outcome === "fixed_first" ? "first" : "second"} try: picked the right pictures.${now.steps.some(x => x.id === step.id) ? " Saved for this choice." : ""}`,
  });
  if (fixed) setTimeout(() => { if (state.override === done) set({ override: null }); }, 2500); // then the lesson is back
  advance(); // sentences that waited for this to end
}

export function key(k: string) {
  const s = state;
  if (k === "m" && s.mic) return toggleMic();
  if (s.running) {
    if (k === "t") stop?.abort(); // the teacher takes over: the agent stops at once
    else if (answerTeacher && (k === "Enter" || k === "Backspace")) {
      const done = answerTeacher;
      answerTeacher = undefined;
      set({ proposal: null });
      done(k === "Enter");
    }
    return;
  }
  if (s.alert) return set({ alert: null, override: null, taps: without(s.taps, s.overrideFor) }); // the teacher has seen it: the board is given back
  if (k === "other") return; // any key is enough for an alert, and for nothing else
  if (k === "m") return toggleMic();
  if (k === "h") return helpNext();
  const steps = s.lesson.steps, step = steps[s.cursor];
  if (s.draft) { // a drawing, a note about one, or the teacher's own picture or text
    if (k === "Enter" && !s.draft.busy && !s.draft.errors.length) approve(s.draft, true);
    // Backspace rejects it, or skips the sentence that is being drawn. With "Ask me first", N and P leave it behind
    // with the rest of the passage. Without it they only clear a note: what is being drawn goes on.
    else if (k === "Backspace" || (k !== "Enter" && (s.askFirst || !s.draft.busy))) set({ draft: null, queue: k !== "Backspace" && s.askFirst ? [] : s.queue });
    advance();
    if (k === "Enter" || k === "Backspace") return;
  }
  if (k === "n" || k === "p") set({ cursor: Math.max(0, Math.min(steps.length - 1, s.cursor + (k === "n" ? 1 : -1))) });
  if (k === "Enter" && step) set(show(step.id)); // nothing reaches the class before this
  if (k === "Backspace" && step && s.onBoard === step.id) {
    // Off the board. A wrong AI drawing also leaves the lesson, so it never comes back in a replay. So does a picture or text added by mistake.
    const kept = step.madeBy === "ai" || !step.scene ? steps.filter(x => x !== step) : steps;
    // When the step leaves the lesson, the board goes back to the step the class saw before it.
    const back = kept === steps ? undefined : steps.slice(0, s.cursor).findLast(x => s.seen.includes(x.id));
    set({ onBoard: back?.id ?? null, at: {}, taps: {}, seen: s.seen.filter(x => x !== step.id), lesson: { ...s.lesson, steps: kept }, cursor: back ? kept.indexOf(back) : Math.min(s.cursor, Math.max(0, kept.length - 1)) });
  }
}
