import type { Lesson } from "../shared/contract";
import type { BoardState, Msg } from "../shared/messages";
import { cleanLesson } from "../store/lessons";

// The teacher window owns all state. The board only draws what it is sent.
export type TeacherState = {
  lesson: Lesson;
  cursor: number;             // the step in the teacher's preview
  onBoard: string | null;     // id of the step the class can see
  tapped: string | null;      // the part the student chose
  alert: string | null;       // a line the teacher must notice
  override: Omit<BoardState, "showLabels"> | null; // shown on the board instead of the lesson step
  showLabels: boolean;
};

let state: TeacherState = {
  lesson: cleanLesson("water-cycle"), cursor: 0, onBoard: null, tapped: null, alert: null, override: null, showLabels: true,
};
const subs = new Set<() => void>();
let channel: BroadcastChannel | undefined;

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
    if (m.t === "ask") ask(m.meaning);
  };
  set({});
}

export function loadClean(id: string) {
  set({ lesson: cleanLesson(id), cursor: 0, onBoard: null, tapped: null, alert: null, override: null });
}

function ask(meaning: "dont_understand" | "question") {
  if (!state.onBoard || state.override) return;
  // A question goes straight to the teacher. No AI.
  if (meaning === "question") set({ alert: "A student has a question.", override: { view: "teacher_coming" } });
}

export function key(k: string) {
  const s = state;
  if (s.alert) { // the teacher has seen it: any key clears it and gives the board back
    set({ alert: null, override: null, tapped: null });
    if (k === "Enter" || k === "t") return;
  }
  const step = s.lesson.steps[s.cursor];
  if (k === "n" || k === "p") set({ cursor: Math.max(0, Math.min(s.lesson.steps.length - 1, s.cursor + (k === "n" ? 1 : -1))) });
  if (k === "Enter" && step?.scene) set({ onBoard: step.id, tapped: null });         // nothing reaches the class before this
  if (k === "Backspace" && step && s.onBoard === step.id) set({ onBoard: null, tapped: null });
}
