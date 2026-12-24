// The class's own signs: two hand shapes held still. Only dots are kept, never a picture.
export type Dots = number[]; // 21 dots x (x, y, z): the wrist at zero, scaled by hand size
export const NAMES = ["dont", "question", "none"] as const;
export type SignName = (typeof NAMES)[number];
export type Recordings = Record<SignName, Dots[]>;
export type Saved = { recordings: Recordings; limit: number; score?: { right: number; of: number; at: string } };

export const NEEDED = 5;   // recordings of each sign, and of "no sign"
export const HOLD = 8;     // frames in a row with the same answer: the hand is held still
export const PASS = 8;     // right answers out of 10 tries
const LIMIT = 0.25;        // how far a hand may be from its closest recording, in hand sizes. The page has a slider for it.

// Move the wrist to zero and scale by hand size (wrist to the base of the middle finger).
// A left hand is mirrored, so either hand gives the same dots.
export function toDots(hand: { x: number; y: number; z: number }[], left = false): Dots {
  const w = hand[0], m = hand[9];
  const size = Math.hypot(m.x - w.x, m.y - w.y, m.z - w.z) || 1;
  return hand.flatMap(p => [(left ? -1 : 1) * (p.x - w.x) / size, (p.y - w.y) / size, (p.z - w.z) / size]);
}

// How far apart two hands are: the mean distance between matching dots, in hand sizes.
export function distance(a: Dots, b: Dots) {
  let sum = 0;
  for (let i = 0; i < a.length; i += 3) sum += Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]);
  return sum / (a.length / 3);
}

export const mean = (all: Dots[]): Dots => all[0].map((_, i) => all.reduce((s, d) => s + d[i], 0) / all.length);

// The closest recording wins. If nothing is close enough the answer is "not sure", and nothing is sent.
export function closest(dots: Dots, rec: Recordings, limit: number): { name: SignName | "not_sure"; distance: number } {
  let name: SignName | "not_sure" = "not_sure", best = Infinity;
  for (const n of NAMES) for (const r of rec[n]) { const d = distance(dots, r); if (d < best) { best = d; name = n; } }
  return { name: best <= limit ? name : "not_sure", distance: best };
}

// A sign counts only when the last frames all gave it: one lucky frame while the hand moves is not a sign.
export const held = (answers: string[]): "dont" | "question" | null => {
  const last = answers.at(-1);
  return (last === "dont" || last === "question") && answers.length >= HOLD && answers.slice(-HOLD).every(a => a === last) ? last : null;
};

// Kept on this laptop only, in the browser.
const KEY = "dekho-signs";
const empty = (): Saved => ({ recordings: { dont: [], question: [], none: [] }, limit: LIMIT });
export const loadSigns = (): Saved => { try { return { ...empty(), ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; } catch { return empty(); } };
export const saveSigns = (s: Saved) => localStorage.setItem(KEY, JSON.stringify(s));
export const ready = (s: Saved) => NAMES.every(n => s.recordings[n].length >= NEEDED);
export const passed = (s: Saved) => ready(s) && !!s.score && s.score.of === 10 && s.score.right >= PASS;
