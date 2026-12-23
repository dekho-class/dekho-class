import { fakeModel } from "../agent/fakeModel";
import { runMoment, type ModelFn } from "../agent/loop";
import { PICTURES } from "../drawing/pictures";
import type { Fix, Lesson, LogLine, Moment } from "../shared/contract";
import { LIMITS } from "../shared/limits";
import type { BoardState, Msg } from "../shared/messages";
import { cleanLesson } from "../store/lessons";

// The teacher window owns all state. The board only draws what it is sent.
export type TeacherState = {
  lesson: Lesson;
  cursor: number;             // the step in the teacher's preview
  onBoard: string | null;     // id of the step the class can see
  tapped: string | null;      // the part the student chose
  alert: string | null;       // a line the teacher must notice, cleared with a key
  override: Omit<BoardState, "showLabels"> | null; // shown on the board instead of the lesson step
  showLabels: boolean;
  tag: Moment["tag"];
  health: { hasKey: boolean; model: string; callsToday: number } | null; // from the server
  fake: boolean;              // use the fake model instead of Gemini
  // one confused moment
  running: boolean;
  need: string | null;        // "Step 2, part 3 needs another go"
  proposal: { fix: Fix; why: string; mixUp?: string; saved?: boolean } | null; // waiting for Enter or Backspace
  log: LogLine[];
  outcome: string | null;
};

let state: TeacherState = {
  lesson: cleanLesson("water-cycle"), cursor: 0, onBoard: null, tapped: null, alert: null, override: null, showLabels: true,
  tag: "rehearsal", health: null, fake: true, running: false, need: null, proposal: null, log: [], outcome: null,
};
const subs = new Set<() => void>();
const onStage = new URLSearchParams(location.search).has("stage");
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
let channel: BroadcastChannel | undefined;
let stop: AbortController | undefined;                                      // the T key
let answerTeacher: ((ok: boolean) => void) | undefined;                     // Enter or Backspace on a proposal
let answerStudent: { id: string; done: (choice: string) => void } | undefined;

export const getState = () => state;
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

function boardState(): BoardState {
  const { override, lesson, onBoard, tapped, showLabels } = state;
  if (override) return { ...override, showLabels };
  const step = lesson.steps.find(x => x.id === onBoard);
  if (!step?.scene) return { view: "blank", showLabels };
  return { view: "scene", stepId: step.id, scene: { ...step.scene, highlight: tapped ?? undefined }, showLabels, ack: tapped ? "seen" : undefined };
}

export function set(patch: Partial<TeacherState>) {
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
    if (m.t === "ask") ask(m.meaning, m.input);
    if (m.t === "answer" && answerStudent?.id === m.questionId) { const { done } = answerStudent; answerStudent = undefined; done(m.choice); }
  };
  set({});
  checkHealth();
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

export function loadClean(id: string) {
  stop?.abort();
  set({ lesson: cleanLesson(id), cursor: 0, onBoard: null, tapped: null, alert: null, override: null, need: null, log: [], outcome: null });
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

function ask(meaning: "dont_understand" | "question", input: Moment["input"]) {
  if (!state.onBoard || state.override) return;
  if (meaning === "question") { // straight to the teacher, no AI
    play("question");
    set({ alert: "A student has a question.", override: { view: "teacher_coming" } });
  } else if (state.tapped) confusedMoment(input);
}

async function confusedMoment(input: Moment["input"]) {
  const before = state;
  const stepIndex = before.lesson.steps.findIndex(x => x.id === before.onBoard);
  const step = before.lesson.steps[stepIndex], itemId = before.tapped!;
  const part = step.scene!.items.findIndex(x => x.id === itemId) + 1;
  const waiting = { view: "thinking" as const, stepId: step.id, scene: { ...step.scene!, highlight: itemId } }; // "seen", with the scene still there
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
    model: (req, signal) => { set({ override: waiting }); return model(req, signal); },
    limits: onStage ? { totalAiMs: LIMITS.totalAiMsStage } : undefined,
    signal: key.signal,
    onLog: line => set({ log: [...state.log, line] }),
    askTeacher: (fix, note) => new Promise(done => { answerTeacher = done; set({ proposal: { fix, ...note }, override: waiting }); }),
    showFix: async fix => {
      for (const scene of fix.frames) {
        if (key.signal.aborted) return;
        set({ override: { view: "scene", stepId: step.id, scene, slow: fix.slow } });
        await sleep(fix.slow ? 7500 : 4500);
      }
    },
    askStudent: q => new Promise(done => { answerStudent = { id: q.id, done }; set({ override: { view: "question", question: q, stepScenes } }); }),
  });

  answerTeacher = answerStudent = undefined;
  checkHealth();
  const handed = moment.outcome === "teacher" && !key.signal.aborted; // after T the teacher is already there
  if (handed) play("teacher");
  set({
    lesson, running: false, need: null, proposal: null, tapped: null,
    override: handed ? { view: "teacher_coming" } : null,
    alert: handed ? `The teacher is needed. ${moment.reason}` : null,
    outcome: moment.outcome === "teacher" ? `Handed to the teacher. ${moment.reason}`
      : `Fixed on the ${moment.outcome === "fixed_first" ? "first" : "second"} try: picked the right pictures. Saved for this part.`,
  });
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
  if (s.alert) { // the teacher has seen it: any key clears it and gives the board back
    set({ alert: null, override: null, tapped: null });
    if (k === "Enter" || k === "t") return;
  }
  const step = s.lesson.steps[s.cursor];
  if (k === "n" || k === "p") set({ cursor: Math.max(0, Math.min(s.lesson.steps.length - 1, s.cursor + (k === "n" ? 1 : -1))) });
  if (k === "Enter" && step?.scene) set({ onBoard: step.id, tapped: null });         // nothing reaches the class before this
  if (k === "Backspace" && step && s.onBoard === step.id) set({ onBoard: null, tapped: null });
}
