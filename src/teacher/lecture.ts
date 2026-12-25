// What one lesson leaves behind for its students. `who` is the id of a student's device, or "board".

// A sentence this student did not understand, and the explanation after which they answered the question right.
// Their own copy of the notes has the explanation in the place of the sentence. Never call it for one that did not work.
const helped = new Map<string, Record<string, string>>(); // who -> the sentence -> the explanation
export function remember(who: string, original: string, simple: string) {
  helped.set(who, { ...helped.get(who), [original.trim()]: simple.trim() });
}
export const helpOf = (who: string) => helped.get(who) ?? {};
export const forgetHelp = () => helped.clear();
