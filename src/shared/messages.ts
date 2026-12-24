import type { Scene } from "./contract";
import type { Question } from "./checks";

// One BroadcastChannel named "dekho". The teacher window owns all state. The board only draws it and sends events.
export type BoardState = {
  view: "blank" | "scene" | "question" | "thinking" | "teacher_coming" | "done"; // done: fixed, shown for a moment
  stepId?: string;
  scene?: Scene;
  slow?: boolean;
  explain?: boolean;                  // this scene is an explanation that is playing: watch, do not tap
  question?: Question;
  stepScenes?: Record<string, Scene>; // thumbnails for next/before questions
  showLabels: boolean;                // off during the impact test
  ack?: "seen" | "not_sure";          // the board always answers a tap or sign
};
export type Msg =
  | { t: "hello" }                                                   // board opened, please send state
  | { t: "state"; state: BoardState }                                // teacher -> board
  | { t: "key"; key: string }                                        // keys pressed while the board has focus
  | { t: "tap"; itemId: string }                                     // student chose a part
  | { t: "ask"; meaning: "dont_understand" | "question"; input: "button" | "sign" }
  | { t: "answer"; questionId: string; choice: string };
