// What one lesson leaves behind for its students. This file imports nothing, so any part of the teacher's side can use it.
// `who` is the id of a student, or "board" for the class board on this laptop.
type Help = Record<string, Record<string, string>>; // who -> the sentence -> the explanation
let helped: Help = {};
let onHelp = () => {};

// A sentence this student did not understand, and the explanation after which they answered the question right.
// Their own copy of the notes has the explanation in the place of the sentence. Never call it for one that did not work.
export function remember(who: string, original: string, simple: string) {
  helped = { ...helped, [who]: { ...helped[who], [original.trim()]: simple.trim() } };
  onHelp();
}
export const allHelp = () => helped;
export const forgetHelp = () => { helped = {}; };
export const whenHelped = (f: () => void) => { onHelp = f; };
