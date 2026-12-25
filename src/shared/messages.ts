import type { Fix, Scene } from "./contract";
import type { Question } from "./checks";
import type { NotesSnapshot } from "../teacher/notesSnapshot";
import type { Captions } from "./captions";

// One BroadcastChannel named "dekho". The teacher window owns all state. The board only draws it and sends events.
export type BoardState = {
  lesson?: { id: string; title: string }; // which lesson this is, for the name at the top and the notes
  localNotesKey?: string; // only the local board can request a snapshot for this lesson run
  view: "blank" | "scene" | "question" | "thinking" | "teacher_coming" | "done" // done: fixed, shown for a moment
    | "words" | "quiz";               // help with words: an explanation in words, then a question in words
  stepId?: string;
  scene?: Scene;
  image?: string;                     // the teacher's own picture, on a step that has no drawing
  said?: string;                      // the teacher's sentence for what is on the board: the subtitle
  nav?: { n: number; of: number };    // step n of the steps the class has been shown: the student may look back at them
  slow?: boolean;
  fitTo?: Scene;                      // size the drawing for this scene, so parts stay in place while it is built up
  explain?: { way: Fix["way"] | "simple_words"; n: number; of: number }; // an explanation is shown, picture n of `of`: watch, do not tap
  tell?: string;                      // the AI's own words beside the pictures of an explanation
  // The student turns the pages. next, back: the pictures of an explanation. go: on to the question, or back to it. again: from a question to the explanation.
  turn?: { back?: boolean; next?: boolean; go?: "ready" | "question"; again?: boolean };
  question?: Question;
  words?: { about: string; text: string; n: number };          // view "words": what the student marked, and explanation n in plain words
  quiz?: { id: string; ask: string; options: string[] };       // view "quiz": answered with { t: "answer", questionId: id, choice: the option }
  stepScenes?: Record<string, Scene>; // thumbnails for next/before questions
  showLabels: boolean;                // names under the pictures and the subtitle. Off during the impact test
  place?: number;                     // this student's place in the line for help
  ack?: "seen" | "not_sure";          // the board always answers a tap or sign
};
// The kinds of explanation, named on the board while one is shown, and in the notes. Urdu, then English.
export const HOW: Record<Fix["way"] | "simple_words", [string, string]> = {
  simple_words: ["آسان الفاظ میں", "In simpler words"], // for a sentence that has no drawing
  replay_slower: ["دوبارہ، آہستہ آہستہ", "Again, slowly"],
  go_back_one_step: ["ایک قدم پیچھے سے", "From one step back"],
  smaller_steps: ["تھوڑا تھوڑا کر کے", "Bit by bit"],
  everyday_example: ["روزمرہ کی مثال", "An everyday example"],
};

export type Msg =
  | { t: "captions"; update: Captions }
  | { t: "getNotes"; requestId: string; key: string }
  | { t: "classNotes"; requestId: string; snapshot: NotesSnapshot | null }
  | { t: "hello" }                                                   // board opened, please send state
  | { t: "state"; state: BoardState }                                // teacher -> board
  | { t: "key"; key: string }                                        // keys pressed while the board has focus
  | { t: "tap"; itemId: string }                                     // student chose a part
  | { t: "go"; dir: -1 | 1 }                                         // student looks at the step before or after, among the steps already shown
  | { t: "ask"; meaning: "dont_understand" | "question"; input: "button" | "sign"; text?: string; words?: string } // text: the student's own words for the teacher. Never saved, never sent to the AI. words: what they marked in the captions, for "I don't understand"
  | { t: "turn"; to: Turn }                                          // student turns a page of the explanation, or goes to the question and back
  | { t: "answer"; questionId: string; choice: string };
export type Turn = "back" | "next" | "go" | "again";
