import { notesFile } from "./notes";
import { fakeModel } from "../agent/fakeModel";
import { runMoment, type ModelFn } from "../agent/loop";
import { PICTURES } from "../drawing/pictures";
import { checkScene, sentences } from "../drawing/rules";
import type { Fix, Lesson, LogLine, Moment, Scene } from "../shared/contract";
import { LIMITS } from "../shared/limits";
import type { BoardState, Msg } from "../shared/messages";
import { openLesson, saveLesson, saveResult } from "../store/db";
import { cleanLesson, readLessonFile } from "../store/lessons";

// A sentence the teacher said or typed, with the scene the AI drew for it. Only the teacher sees it.
// `heard` is what was said, kept when the AI cleaned it into `said` for the subtitle.
// `image` is the teacher's own picture: a draft with it, or with a sentence alone, used no AI.
export type Draft = { said: string; heard: string | null; busy: boolean; scene: Scene | null; image: string | null; errors: string[]; warnings: string[]; note: string | null; fromCache: boolean };

// The teacher window owns all state. The board only draws what it is sent.
export type TeacherState = {
  lesson: Lesson;
  cursor: number;             // the step in the teacher's preview
  onBoard: string | null;     // id of the step the class can see
  seen: string[];             // ids of the steps the class has been shown: the student may go back to these
  tapped: string | null;      // the part the student chose
  alert: string | null;       // a line the teacher must notice, cleared with a key
  override: Omit<BoardState, "showLabels"> | null; // shown on the board instead of the lesson step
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
  lesson: cleanLesson("water-cycle"), cursor: 0, onBoard: null, seen: [], tapped: null, alert: null, override: null, showLabels: true,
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

function boardState(): BoardState {
  const { override, lesson, onBoard, seen, tapped, showLabels } = state;
  const shown = lesson.steps.filter(x => seen.includes(x.id));
  const nav = { n: shown.findIndex(x => x.id === onBoard) + 1, of: shown.length };
  if (override) return { ...override, nav, showLabels };
  const step = lesson.steps.find(x => x.id === onBoard);
  if (!step) return { view: "blank", showLabels };
  const scene = step.scene ? { ...step.scene, highlight: tapped ?? undefined } : undefined; // no drawing: the teacher's own picture, or the sentence alone
  return { view: "scene", stepId: step.id, scene, image: step.image, said: step.said, nav, showLabels, ack: tapped ? "seen" : undefined };
}

export function set(patch: Partial<TeacherState>) {
  if (patch.lesson) saveLesson(patch.lesson); // every change to a lesson is kept on this laptop at once
  state = { ...state, ...patch };
  subs.forEach(f => f());
  channel?.postMessage({ t: "state", state: boardState() } satisfies Msg);
}

export function start() {
  if (channel) return;
  channel = new BroadcastChannel("dekho");
  channel.onmessage = (e: MessageEvent<Msg>) => {
    const m = e.data;
    if (m.t === "hello") set({});
    if (m.t === "key") key(m.key);
    if (m.t === "tap" && state.onBoard && !state.override) set({ tapped: m.itemId });
    if (m.t === "go") go(m.dir);
    if (m.t === "ask") ask(m.meaning, m.input);
    if (m.t === "answer" && answerStudent?.id === m.questionId) { const { done } = answerStudent; answerStudent = undefined; done(m.choice); }
  };
  set({});
  checkHealth();
  openSaved(localStorage.getItem("lesson") ?? "water-cycle"); // after a restart: the same lesson, with its saved fixes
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

const fresh = { cursor: 0, onBoard: null, seen: [], tapped: null, alert: null, override: null, need: null, log: [], outcome: null, draft: null, queue: [] };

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
function go(dir: -1 | 1) {
  const s = state;
  if (s.running || s.override || s.alert || !s.onBoard) return;
  const shown = s.lesson.steps.filter(x => s.seen.includes(x.id));
  const to = shown[shown.findIndex(x => x.id === s.onBoard) + dir];
  if (!to) return;
  const at = s.lesson.steps.indexOf(to);
  set({ onBoard: to.id, tapped: null, cursor: at, outcome: `The student moved the board to step ${at + 1}.` });
}

function ask(meaning: "dont_understand" | "question", input: Moment["input"]) {
  if (!state.onBoard || state.alert) return;
  if (meaning === "question") { // straight to the teacher, no AI. It works at any time.
    play("question");
    if (state.running) return stop?.abort("question"); // in a moment: the agent stops, and the moment ends with the teacher screen
    set({ alert: "A student has a question.", override: { view: "teacher_coming" } });
  } else if (state.tapped && !state.override) confusedMoment(input);
}

async function confusedMoment(input: Moment["input"]) {
  const before = state;
  const stepIndex = before.lesson.steps.findIndex(x => x.id === before.onBoard);
  const step = before.lesson.steps[stepIndex], itemId = before.tapped!;
  const part = step.scene!.items.findIndex(x => x.id === itemId) + 1;
  const waiting = { view: "thinking" as const, stepId: step.id, scene: { ...step.scene!, highlight: itemId }, said: step.said }; // "seen", with the scene still there
  const stepScenes = Object.fromEntries(before.lesson.steps.filter(x => x.scene).map(x => [x.id, x.scene!]));
  const key = (stop = new AbortController());
  const fake = before.fake || !before.health?.hasKey;
  const model = fake ? fakeModel() : gemini;

  play("dont-understand");
  // It names the step and the part, never a child.
  set({ running: true, need: `Step ${stepIndex + 1}, part ${part} needs another go`, override: waiting, proposal: null, log: [], outcome: null });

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
        set({ override: { view: "scene", stepId: step.id, scene, slow: fix.slow, said, explain: { way: fix.way, n: i + 1, of: fix.frames.length } }, now: "The class is watching the explanation." });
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
  set({
    lesson, running: false, need: null, now: null, proposal: null, tapped: null,
    override: handed ? { view: "teacher_coming" } : fixed ? { view: "done" } : null,
    alert: asked ? "A student has a question." : handed ? `The teacher is needed. ${moment.reason}` : null,
    outcome: moment.outcome === "teacher" ? `Handed to the teacher. ${moment.reason}`
      : `Fixed on the ${moment.outcome === "fixed_first" ? "first" : "second"} try: picked the right pictures. Saved for this part.`,
  });
  if (fixed) setTimeout(() => { if (state.override?.view === "done") set({ override: null }); }, 2500); // then the lesson is back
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
  if (s.alert) return set({ alert: null, override: null, tapped: null }); // the teacher has seen it: the board is given back
  if (k === "other") return; // any key is enough for an alert, and for nothing else
  if (k === "m") return toggleMic();
  const steps = s.lesson.steps, step = steps[s.cursor];
  const show = (id: string) => ({ onBoard: id, tapped: null, seen: [...new Set([...s.seen, id])] });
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
    set({ onBoard: null, tapped: null, seen: s.seen.filter(x => x !== step.id), lesson: { ...s.lesson, steps: kept }, cursor: Math.min(s.cursor, Math.max(0, kept.length - 1)) });
  }
}
