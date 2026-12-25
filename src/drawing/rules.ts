import type { Scene } from "../shared/contract";
import { PICTURES } from "./pictures";

const UP = ["اوپر", "اٹھتا", "اٹھتی", "اٹھتے", "اٹھ", "چڑھتا", "چڑھتی", "چڑھتے", "up", "rise", "rises", "rising", "climbs"];
const DOWN = ["گرتا", "گرتی", "گرتے", "برستا", "برستی", "برستے", "down", "fall", "falls", "falling", "drops"];
const NOT = ["نہیں", "نہ", "مت", "not", "never", "no", "cannot"];

// Whole words only. گر is inside گرم (hot), so matching parts of words would flag our own lesson.
const words = (s: string) => s.split(/[\s،۔؟!.,:؛]+/).filter(Boolean);

// Checks on every AI scene, before the teacher may approve it.
// errors: the scene is rejected. warnings: the teacher is told to look again.
// A passage becomes its sentences, one drawing each. Urdu sentences end with "۔" or "؟"; a line break also ends one.
// One drawing call takes 2000 characters, so a longer run of words with no full stop is cut at a space.
export const sentences = (text: string) => text.split(/(?<=[۔؟])|(?<=[.!?])\s+|\n+/)
  .flatMap(s => s.length > 1800 ? s.match(/.{1,1800}(?=\s|$)/gs) ?? [s] : [s])
  .map(s => s.trim()).filter(s => /\p{L}/u.test(s));

// The AI keeps the parts of the drawing before, also when the new sentence is not about them, and the board fills up.
// In a drawing of more than 3 parts, a part from before that the sentence does not name goes, with its arrows. When the
// sentence names fewer than 2 parts ("it goes up and becomes a cloud"), nothing goes: "it" may be one of the others.
const names = (sentence: string) => {
  const said = words(sentence.toLowerCase());
  return (label: string) => {
    const all = words(label.toLowerCase()), long = all.filter(w => w.length > 2); // not the "of" in "drop of water"
    return (long.length ? long : all).some(w => said.some(s => s.startsWith(w.length > 4 ? w.slice(0, -1) : w))); // بادل is in بادلوں
  };
};
export function dropOld(sentence: string, scene: Scene, before: Scene | null): Scene {
  if (!before || scene.items.length <= 3) return scene;
  const named = names(sentence), old = new Set(before.items.map(x => x.id));
  if (scene.items.filter(x => named(x.label)).length < 2) return scene;
  const items = scene.items.filter(x => !old.has(x.id) || named(x.label)), ids = items.map(x => x.id);
  return items.length < 2 ? scene : { ...scene, items, arrows: scene.arrows.filter(a => ids.includes(a.from) && ids.includes(a.to)) };
}

// The drawing before, given again for a sentence that names nothing in it. For "energy goes from one living thing to
// another" the AI gave the eagle and the snake of the sentence before, with the arrow the wrong way round for energy.
// Such a sentence is shown as text. "It" or "this" may mean a part, so those keep the drawing.
const POINTS_BACK = ["یہ", "وہ", "اس", "ان", "اسے", "انہیں", "اسی", "انہی", "it", "its", "they", "them", "their", "this", "these", "that"];
export function repeats(sentence: string, scene: Scene, before: Scene | null): boolean {
  if (!before || words(sentence.toLowerCase()).some(w => POINTS_BACK.includes(w))) return false;
  return scene.items.every(x => before.items.some(y => y.id === x.id && y.pic === x.pic)) && !scene.items.some(x => names(sentence)(x.label));
}

export function checkScene(sentence: string, scene: Scene): { errors: string[]; warnings: string[] } {
  const errors: string[] = [], warnings: string[] = [];
  const ids = scene.items.map(x => x.id);
  if (scene.items.length > 5) errors.push("More than 5 parts.");
  if (scene.arrows.length > 4) errors.push("More than 4 arrows.");
  if (new Set(ids).size < ids.length) errors.push("Two parts have the same id.");
  if (new Set(scene.items.map(x => x.slot)).size < ids.length) errors.push("A grid square is used twice.");
  for (const x of scene.items) {
    if (!(x.pic in PICTURES) && !x.src) errors.push(`The picture "${x.pic}" is not in the library.`);
    if (words(x.label).length > 3) errors.push(`The label "${x.label}" is longer than 3 words.`);
  }
  if (scene.arrows.some(a => !ids.includes(a.from) || !ids.includes(a.to))) errors.push("An arrow points to a part that is not there.");

  const said = words(sentence.toLowerCase());
  const has = (list: string[]) => list.some(w => said.includes(w));
  const moves = scene.items.map(x => x.move);
  if (has(UP) && !has(DOWN) && moves.includes("fall")) warnings.push("The sentence says UP, but a part falls.");
  if (has(DOWN) && !has(UP) && moves.includes("rise")) warnings.push("The sentence says DOWN, but a part rises.");
  if (has(NOT)) warnings.push("This sentence says NOT. Check the picture.");
  return { errors, warnings };
}
