import { notesFile } from "./notes";
import { fakeModel } from "../agent/fakeModel";
import { runMoment, type ModelFn } from "../agent/loop";
import { PICTURES } from "../drawing/pictures";
import { checkScene, sentences } from "../drawing/rules";
import type { Fix, Lesson, LogLine, Moment, Scene } from "../shared/contract";
import { LIMITS } from "../shared/limits";
import type { FromStudent } from "../shared/classroom";
import type { BoardState, Msg } from "../shared/messages";
import { openLesson, saveLesson, saveResult } from "../store/db";
import { cleanLesson, readLessonFile } from "../store/lessons";
import { openRoom, roomState, sendBoard } from "./room";

// A sentence the teacher said or typed, with the scene the AI drew for it. Only the teacher sees it.
// `heard` is what was said, kept when the AI cleaned it into `said` for the subtitle.
// `image` is the teacher's own picture: a draft with it, or with a sentence alone, used no AI.
export type Draft = { said: string; heard: string | null; busy: boolean; scene: Scene | null; image: string | null; errors: string[]; warnings: string[]; note: string | null; fromCache: boolean };

// Who asked: "board" is the student at this laptop, anything else is the id of a student's device.
type Ask = { who: string; meaning: "dont_understand" | "question"; input: Moment["input"]; stepId: string; itemId: string };
const HERE = "board";
export const nameOf = (who: string) => roomState().info?.students.find(x => x.id === who)?.name ?? null;

// The teacher window owns all state. The board only draws what it is sent.
export type TeacherState = {
  lesson: Lesson;
  cursor: number;             // the step in the teacher's preview
  onBoard: string | null;     // id of the step the class can see
  seen: string[];             // ids of the steps the class has been shown: the student may go back to these
  at: Record<string, string>;   // who -> an earlier step they are looking back at. Showing a step brings everyone back
  taps: Record<string, string>; // who -> the part they chose
  line: Ask[];                // students waiting for help, first come first served
  alert: string | null;       // a line the teacher must notice, cleared with a key
  override: Omit<BoardState, "showLabels"> | null; // shown instead of the lesson step, only to the student in overrideFor
  overrideFor: string;
  showLabels: boolean;
  tag: Moment["tag"];
  health: { hasKey: boolean; model: string; callsToday: number } | null; // from the server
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
  proposal: { fix: Fix; why: string; mixUp?: string; saved?: boolean } | null; // waiting for Enter or Backspace
  log: LogLine[];
  outcome: string | null;
};

let state: TeacherState = {
  lesson: cleanLesson("water-cycle"), cursor: 0, onBoard: null, seen: [], at: {}, taps: {}, line: [], alert: null, override: null, overrideFor: HERE, showLabels: true,
  tag: "rehearsal", health: null, fake: true, draft: null, queue: [], useCache: true, mic: false, micNote: null, running: false, need: null, now: null, proposal: null, log: [], outcome: null,
};
const subs = new Set<() => void>();
const onStage = new URLSearchParams(location.search).has("stage");
state.useCache = !onStage; // on stage the live sentence is always drawn fresh
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let channel: BroadcastChannel | undefined;
let stop: AbortController | undefined;                                      // the T key
let answerTeacher: ((ok: boolean) => void) | undefined;                     // Enter or Backspace on a proposal
let answerStudent: { id: string; done: (choice: string) => void } | undefined;

export const getState = () => state;
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

// What one screen shows. Help is private: only the student who asked sees it. Everyone else stays on the lesson step.
function boardState(who: string): BoardState {
  const { override, overrideFor, lesson, onBoard, seen, at, taps, line, showLabels } = state;
  const waiting = line.findIndex(x => x.who === who);
  const stepId = line[waiting]?.stepId ?? at[who] ?? onBoard;
  const shown = lesson.steps.filter(x => seen.includes(x.id));
  const nav = { n: shown.findIndex(x => x.id === stepId) + 1, of: shown.length };
  if (override && overrideFor === who) return { ...override, nav, showLabels };
  const step = lesson.steps.find(x => x.id === stepId);
  if (!step) return { view: "blank", showLabels };
  // No drawing: the teacher's own picture, or the sentence alone.
  const common = { stepId: step.id, image: step.image, said: step.said, nav, showLabels };
  const scene = (highlight?: string) => (step.scene ? { ...step.scene, highlight } : undefined);
  if (waiting >= 0) return { ...common, view: "thinking", scene: scene(line[waiting].itemId || undefined), place: waiting + 1 };
  return { ...common, view: "scene", scene: scene(taps[who]), ack: taps[who] ? "seen" : undefined };
}
const without = (all: Record<string, string>, who: string) => { const { [who]: _, ...rest } = all; return rest; };

export function set(patch: Partial<TeacherState>) {
  if (patch.lesson) saveLesson(patch.lesson); // every change to a lesson is kept on this laptop at once
  state = { ...state, ...patch };
  subs.forEach(f => f());
  channel?.postMessage({ t: "state", state: boardState(HERE) } satisfies Msg);
  for (const x of roomState().info?.students ?? []) if (x.status === "in") sendBoard(x.id, boardState(x.id));
}

export function start() {
  if (channel) return;
  channel = new BroadcastChannel("dekho");
  channel.onmessage = (e: MessageEvent<Msg>) => {
    const m = e.data;
    if (m.t === "key") key(m.key);
    else if (m.t !== "state") fromStudent(HERE, m);
  };
  openRoom(fromStudent, roomChanged);
  set({});
  checkHealth();
  openSaved(localStorage.getItem("lesson") ?? "water-cycle"); // after a restart: the same lesson, with its saved fixes
}

function fromStudent(who: string, m: FromStudent) {
  if (m.t === "hello") set({});
  if (m.t === "go") go(who, m.dir);
  if (m.t === "ask") ask(who, m.meaning, m.input);
  if (m.t === "tap") { const b = boardState(who); if (b.view === "scene" && !b.explain && b.scene?.items.some(x => x.id === m.itemId)) set({ taps: { ...state.taps, [who]: m.itemId } }); }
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

const gemini: ModelFn = async (req, signal) => {
  const r = await fetch("/api/agent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(req), signal });
  const body = await r.json();
  if (!r.ok) throw new Error(body.error);
  return body.content;
};

const fresh = { cursor: 0, onBoard: null, seen: [], at: {}, taps: {}, line: [], alert: null, override: null, overrideFor: HERE, need: null, log: [], outcome: null, draft: null, queue: [] };

// The lesson as it was left on this laptop: new steps, saved fixes and memory included.
export async function openSaved(id: string) {
  if (state.running) return; // press T first
  localStorage.setItem("lesson", id);
  set({ ...fresh, lesson: await openLesson(id) });
}

// The original lesson file: saved fixes and memory are empty again. Results for /impact are kept.
export function loadClean(id: string) {
  if (state.running) return;
  set({ ...fresh, lesson: cleanLesson(id) });
}

// "Download lesson": this lesson as it is on this laptop, in one file. Every approved drawing,
// saved fix and memory of what was tried is in it. Results for /impact are not.
export function downloadLesson() {
  save(new Blob([JSON.stringify(state.lesson, null, 1)], { type: "application/json" }), `${state.lesson.id}.json`);
}

// "Download notes": this lesson as a Word file, for the class to keep. Each step is the sentence, the drawing and the names of its parts.
export function downloadNotes() {
  const lesson = state.lesson;
  notesFile(lesson).then(file => save(file, `${lesson.id}-notes.docx`), e => set({ alert: `The notes could not be made. ${e instanceof Error ? e.message : e}` }));
}

function save(file: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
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
  set({ ...fresh, lesson });
}

// One sentence, spoken or typed, becomes a draft scene for the teacher to approve.
// A passage is taken one sentence at a time: the next one is drawn when the teacher has decided on this one.
let newest = 0;
export async function submit(text: string) {
  const [said, ...queue] = sentences(text);
  if (!said || state.running) return;
  const mine = ++newest; // a newer sentence replaces an older one that is still being drawn
  const empty: Draft = { said, heard: null, busy: false, scene: null, image: null, errors: [], warnings: [], note: null, fromCache: false };
  const previous = state.lesson.steps.findLast(x => x.scene)?.scene ?? null;
  set({ draft: { ...empty, busy: true }, queue });
  let draft: Draft;
  try {
    const r = await fetch("/api/draw", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sentence: said, previous, useCache: state.useCache }) });
    const body = await r.json();
    if (!r.ok) throw new Error(body.error);
    const clean: string = body.caption || said; // the subtitle: the same sentence without repeats and fillers
    const base = { ...empty, said: clean, heard: clean === said ? null : said };
    draft = body.canDraw
      ? { ...base, scene: body.scene, ...checkScene(said, body.scene), note: body.missing ? `Left out of the drawing, no picture yet: ${body.missing}` : null, fromCache: body.fromCache }
      : { ...base, note: `No picture yet. Missing: ${body.missing}` };
  } catch (e) {
    draft = { ...empty, note: `The AI did not draw this (${e instanceof Error ? e.message : e}). Try again, or use a prepared step.` };
  }
  if (mine === newest && state.draft) set({ draft });
  checkHealth();
}

// The teacher's own picture or text, with no AI. It is a draft first, like an AI drawing: Enter shows the class.
// A picture is made smaller and kept inside the lesson, so it works offline and travels in the lesson file.
export async function addOwn(text: string, file?: File) {
  const said = text.trim();
  if (state.running || (!file && !said)) return;
  ++newest; // it replaces a sentence that is still being drawn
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
  set({ draft: { said, heard: null, busy: false, scene: null, image, errors: [], warnings: [], note: null, fromCache: false } });
}

// Chrome speech recognition in Urdu. It needs internet. The typed box does the same job without it.
let recognition: { start(): void; stop(): void } | undefined;
export function toggleMic() {
  if (state.mic) { set({ mic: false }); recognition?.stop(); return; }
  const Recognition = (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
  if (!Recognition) return set({ micNote: "This browser has no speech recognition. Use the typed box." });
  const r = new Recognition();
  r.lang = "ur-PK";
  r.continuous = true;
  r.interimResults = false;
  r.onresult = (e: any) => { const last = e.results[e.results.length - 1]; if (last.isFinal) submit(last[0].transcript); };
  r.onerror = (e: any) => { if (e.error !== "no-speech") set({ mic: false, micNote: `Speech failed (${e.error}). Use the typed box.` }); };
  r.onend = () => { // Chrome stops after a silence: keep listening until M is pressed again
    try { if (state.mic) r.start(); } catch { set({ mic: false, micNote: "Speech stopped. Press M to start it again, or use the typed box." }); }
  };
  recognition = r;
  r.start();
  set({ mic: true, micNote: null });
}

// The Lead records three short Urdu clips into public/audio. Until a clip is there, the teacher hears a beep.
function play(name: "dont-understand" | "question" | "teacher") {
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
  const to = shown[shown.findIndex(x => x.id === (s.at[who] ?? s.onBoard)) + dir];
  if (!to) return;
  const n = s.lesson.steps.indexOf(to);
  const taps = without(s.taps, who);
  // A student's own device moves alone. The class board moves for the class, unless someone is being helped just now.
  if (who !== HERE || s.running || s.override || s.alert) return set({ at: { ...s.at, [who]: to.id }, taps });
  set({ onBoard: to.id, at: without(s.at, HERE), taps, cursor: n, outcome: `The student moved the board to step ${n + 1}.` });
}

const busy = () => state.running || !!state.alert || (!!state.override && state.override.view !== "done");

function ask(who: string, meaning: Ask["meaning"], input: Moment["input"]) {
  const b = boardState(who);
  const helped = state.overrideFor === who && !!state.override;
  if (meaning === "question") { // straight to the teacher, no AI. It works at any time.
    if (b.view === "blank" || b.view === "teacher_coming") return;
    if (helped && state.running) { play("question"); return stop?.abort("question"); } // the agent stops, and the moment ends with the teacher screen
  } else if (b.view !== "scene" || b.explain || !state.taps[who]) return;
  const stepId = b.stepId ?? state.onBoard!;
  const item: Ask = { who, meaning, input, stepId, itemId: meaning === "question" ? "" : state.taps[who] };
  if (!busy() && !state.line.length) return help(item);
  play(meaning === "question" ? "question" : "dont-understand");
  // Someone already in the line keeps their place when they change to a question.
  set({ line: state.line.some(x => x.who === who) ? state.line.map(x => x.who === who ? item : x) : [...state.line, item] });
}

// One student at a time. The teacher decides when the next one in the line gets help.
function help(item: Ask) {
  if (item.meaning === "dont_understand") return confusedMoment(item);
  play("question");
  set({ alert: `${nameOf(item.who) ?? "A student"} has a question.`, override: { view: "teacher_coming" }, overrideFor: item.who });
}
export function helpNext() {
  if (busy() || !state.line.length) return;
  const [next, ...line] = state.line;
  set({ line, override: null });
  if (next.meaning === "question" || state.lesson.steps.find(x => x.id === next.stepId)?.scene) help(next); // the step may have been taken out of the lesson
}

async function confusedMoment({ who, input, stepId, itemId }: Ask) {
  const before = state;
  const stepIndex = before.lesson.steps.findIndex(x => x.id === stepId);
  const step = before.lesson.steps[stepIndex];
  const part = step.scene!.items.findIndex(x => x.id === itemId) + 1;
  const waiting = { view: "thinking" as const, stepId: step.id, scene: { ...step.scene!, highlight: itemId }, said: step.said }; // "seen", with the scene still there
  const stepScenes = Object.fromEntries(before.lesson.steps.filter(x => x.scene).map(x => [x.id, x.scene!]));
  const key = (stop = new AbortController());
  const fake = before.fake || !before.health?.hasKey;
  const model = fake ? fakeModel() : gemini;

  play("dont-understand");
  // It names the step and the part, never a child.
  set({ running: true, need: `Step ${stepIndex + 1}, part ${part} needs another go`, override: waiting, overrideFor: who, proposal: null, log: [], outcome: null });

  const { moment, lesson } = await runMoment({
    lesson: before.lesson, stepId: step.id, itemId, allPics: Object.keys(PICTURES), input, tag: before.tag,
    modelName: fake ? "fake model (a fixed script, no AI)" : before.health!.model,
    model: (req, signal) => { set({ override: waiting, now: "The AI is deciding what to do." }); return model(req, signal); },
    limits: onStage ? { totalAiMs: LIMITS.totalAiMsStage } : undefined,
    signal: key.signal,
    onLog: line => set({ log: [...state.log, line] }),
    askTeacher: (fix, note) => new Promise(done => { answerTeacher = done; set({ proposal: { fix, ...note }, override: waiting, now: "Waiting for you." }); }),
    showFix: async fix => {
      for (const [i, scene] of fix.frames.entries()) {
        if (key.signal.aborted) return;
        // The subtitle is always a sentence the teacher approved: this step's on the last picture, the step before on its own picture.
        const last = i === fix.frames.length - 1;
        const said = last ? step.said : fix.way === "go_back_one_step" ? before.lesson.steps.slice(0, stepIndex).findLast(x => x.approved && x.scene)?.said : undefined;
        set({ override: { view: "scene", stepId: step.id, scene, slow: fix.slow, said, explain: { way: fix.way, n: i + 1, of: fix.frames.length } }, now: `${who === HERE ? "The class" : "The student"} is watching the explanation.` });
        await sleep(fix.slow ? 7500 : 4500);
      }
    },
    askStudent: q => new Promise(done => { answerStudent = { id: q.id, done }; set({ override: { view: "question", question: q, stepScenes }, now: "The student is answering a picture question." }); }),
  });

  answerTeacher = answerStudent = undefined;
  saveResult(moment);
  checkHealth();
  const asked = key.signal.reason === "question";                                // "I have a question" in the middle of the moment
  const handed = moment.outcome === "teacher" && (asked || !key.signal.aborted); // after T the teacher is already there
  const fixed = moment.outcome !== "teacher";
  if (handed && !asked) play("teacher");
  const done = { view: "done" as const };
  set({
    lesson, running: false, need: null, now: null, proposal: null, taps: without(state.taps, who),
    override: handed ? { view: "teacher_coming" } : fixed ? done : null,
    alert: asked ? `${nameOf(who) ?? "A student"} has a question.` : handed ? `The teacher is needed. ${moment.reason}` : null,
    outcome: moment.outcome === "teacher" ? `Handed to the teacher. ${moment.reason}`
      : `Fixed on the ${moment.outcome === "fixed_first" ? "first" : "second"} try: picked the right pictures. Saved for this part.`,
  });
  if (fixed) setTimeout(() => { if (state.override === done) set({ override: null }); }, 2500); // then the lesson is back
}

export function key(k: string) {
  const s = state;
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
  const show = (id: string) => ({ onBoard: id, at: {}, taps: {}, seen: [...new Set([...s.seen, id])] });
  if (s.draft) { // an AI drawing, or the teacher's own picture or text, waits for the teacher
    if (k === "Enter" && !s.draft.busy && !s.draft.errors.length) {
      const id = crypto.randomUUID().slice(0, 8), { said, scene, image } = s.draft;
      const made = { id, said, scene, ...(image ? { image } : {}), approved: true, madeBy: scene ? "ai" as const : "hand" as const, savedFixes: {} };
      set({ lesson: { ...s.lesson, steps: [...steps, made] }, cursor: steps.length, draft: null, ...show(id) });
    } else if (k !== "Enter") set({ draft: null, queue: k === "Backspace" ? s.queue : [] }); // Backspace rejects it. N and P leave it behind, with the rest of the passage.
    if (!state.draft && state.queue.length) submit(state.queue.join("\n")); // the next sentence of the passage
    if (k === "Enter" || k === "Backspace") return;
  }
  if (k === "n" || k === "p") set({ cursor: Math.max(0, Math.min(steps.length - 1, s.cursor + (k === "n" ? 1 : -1))) });
  if (k === "Enter" && step) set(show(step.id)); // nothing reaches the class before this
  if (k === "Backspace" && step && s.onBoard === step.id) {
    // Off the board. A wrong AI drawing also leaves the lesson, so it never comes back in a replay. So does a picture or text added by mistake.
    const kept = step.madeBy === "ai" || !step.scene ? steps.filter(x => x !== step) : steps;
    set({ onBoard: null, at: {}, taps: {}, seen: s.seen.filter(x => x !== step.id), lesson: { ...s.lesson, steps: kept }, cursor: Math.min(s.cursor, Math.max(0, kept.length - 1)) });
  }
}
