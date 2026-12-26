import type { Sign } from "../shared/school";

// The class's own signs: a hand held still. From each picture of the camera only 21 points on the hand are used, and the
// picture is gone. Every hand is first turned upright and to one size, so the place, the distance and the angle to the
// camera matter less, and what is compared is how the fingers stand.
// The limits were chosen with computer-drawn hands and then tested on photos of 218 students: docs/RESULTS.md.
export type Point = { x: number; y: number; z: number };
export type Hand = number[]; // 21 points in the hand's own directions, then the way the hand points: 22 x (x, y, z)

const LIMIT = 0.28;        // how far a hand may be from a sign that was recorded
const CLEAR = 1.2;         // the next sign must be at least this much further away: otherwise it is "not sure"
const TURN = 35;           // degrees a hand may point another way at no cost
const WEIGHT: number[] = Array.from({ length: 21 }, (_, i) => (i === 0 || i % 4 === 1 ? 0 : i % 4 === 0 ? 3 : i % 4 === 3 ? 1 : 0.5)); // the tips say most
const WHOLE = WEIGHT.reduce((a, b) => a + b);

const less = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y + a.z * b.z;
const by = (a: Point, k: number): Point => ({ x: a.x * k, y: a.y * k, z: a.z * k });
const long = (a: Point) => Math.sqrt(dot(a, a));
const unit = (a: Point) => by(a, 1 / (long(a) || 1));
const cross = (a: Point, b: Point): Point => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const round = (n: number) => Math.round(n * 1000) / 1000;

export function toHand(points: Point[]): Hand {
  const p = points.map(q => less(q, points[0])), size = [5, 9, 13, 17].reduce((s, i) => s + long(p[i]), 0) / 4 || 1;
  const up = unit({ x: p[9].x + p[13].x, y: p[9].y + p[13].y, z: p[9].z + p[13].z }), across = less(p[5], p[17]);
  const side = unit(less(across, by(up, dot(across, up)))), out = cross(side, up);
  const turned = p.map(q => ({ x: dot(q, side) / size, y: dot(q, up) / size, z: dot(q, out) / size }));
  // Fingers bend towards the palm only. So the side they are on is the palm, for a left hand and for a right one.
  const palm = [7, 8, 11, 12, 15, 16, 19, 20].reduce((s, i) => s + turned[i].z, 0) < 0 ? -1 : 1;
  return [...turned.map(q => ({ ...q, z: q.z * palm })), { ...up, x: Math.abs(up.x) }].flatMap(q => [round(q.x), round(q.y), round(q.z)]);
}

// How far two hands are from each other. Squares, so that one finger in another place counts for more than a little of
// everything: two fingers and three fingers are different signs.
export function apart(a: Hand, b: Hand): number {
  let sum = 0;
  for (let i = 0; i < 21; i++) sum += WEIGHT[i] * ((a[3 * i] - b[3 * i]) ** 2 + (a[3 * i + 1] - b[3 * i + 1]) ** 2 + (0.6 * (a[3 * i + 2] - b[3 * i + 2])) ** 2);
  const same = a[63] * b[63] + a[64] * b[64] + a[65] * b[65], angle = Math.acos(Math.max(-1, Math.min(1, same))) * 180 / Math.PI;
  return Math.sqrt(sum / WHOLE) + 0.6 * Math.max(0, angle - TURN) / 60;
}
export const average = (all: Hand[]): Hand => all[0].map((_, i) => round(all.reduce((s, h) => s + h[i], 0) / all.length));

type Known = Pick<Sign, "takes">;
// The sign that this hand shows, or null when it is none of them or could be two of them.
export function find<S extends Known>(hand: Hand, signs: S[]): S | null {
  const near = signs.map(s => ({ s, far: Math.min(...s.takes.map(t => apart(hand, t))) })).sort((a, b) => a.far - b.far);
  return near[0] && near[0].far <= LIMIT && !(near[1] && near[1].far <= near[0].far * CLEAR) ? near[0].s : null;
}

// What the camera sees now: one of the class's signs, or the name of a ready-made shape. The ready-made shapes work as
// before: only a shape that the class took for a sign of its own loses its general meaning.
export function reader(signs: Sign[], ready: (shape: string) => boolean) {
  const still = smooth(), taken = (shape: string) => signs.some(s => s.shape === shape);
  return (hand: Hand | null, shape: string): { sign: Sign | null; shape: string } => {
    const steady = still(hand);
    if (ready(shape) && !taken(shape)) return { sign: null, shape };
    return { sign: steady && find(steady, signs), shape: "" };
  };
}

// One frame of a camera is never quite still. The last few together are.
export function smooth(frames = 5) {
  let last: Hand[] = [];
  return (hand: Hand | null): Hand | null => { last = hand ? [...last.slice(1 - frames), hand] : []; return hand && average(last); };
}

// ---- adding a sign: shown three times, then once more to check that the app knows it. No key is pressed in between,
// because the one who shows the sign stands in front of the camera. ----
export const TAKES = 3, STILL_MS = 1000, AWAY_MS = 300;
const STILL = 0.14;        // how much a hand may move while it is held still
export type Recording<S> = {
  takes: Hand[]; at: number;                       // at: which one is next, 0 to 3. 3 is the check, 4 is done
  step: "show" | "lower" | "done"; held: number;   // held: 0 to 1, how much of the time the hand has been still
  problem: null | "different" | "not_known" | { like: S };
};
export function recorder<S extends Known>(others: S[]) {
  let now: Recording<S> = { takes: [], at: 0, step: "show", held: 0, problem: null }, frames: { hand: Hand; ms: number }[] = [], taken: Hand | null = null, away = 0;
  const next = (more: Partial<Recording<S>>) => { frames = []; now = { ...now, held: 0, step: "lower", ...more }; };
  return (hand: Hand | null, ms: number): Recording<S> => {
    if (now.step === "done") return now;
    if (now.step === "lower") { // the hand goes away, or changes, before the sign is shown again
      if (hand && apart(hand, taken!) < LIMIT) away = 0; else away ||= ms;
      if (away && ms - away >= AWAY_MS) { away = 0; frames = []; now = { ...now, step: "show" }; }
      return now;
    }
    if (!hand) { frames = []; return (now = { ...now, held: 0 }); }
    frames.push({ hand, ms });
    // Only the frames since the hand last moved count.
    let from = frames.length - 1;
    while (from > 0 && apart(frames[from - 1].hand, hand) <= STILL * 1.5) from--;
    frames = frames.slice(from);
    const held = Math.min(1, (ms - frames[0].ms) / STILL_MS);
    if (held < 1 || frames.length < 5) return (now = { ...now, held });
    taken = average(frames.map(f => f.hand));
    const like = find(taken, others);
    if (now.at === TAKES) {
      const mine = { takes: now.takes } as S, known = find(taken, [...others, mine]) === mine;
      if (known) return (now = { ...now, at: TAKES + 1, step: "done", held: 1, problem: null });
      next({ problem: "not_known" });
    } else if (like) next({ problem: { like } });
    else if (now.takes.length && Math.min(...now.takes.map(t => apart(taken!, t))) > LIMIT) next({ problem: "different" });
    else next({ takes: [...now.takes, taken], at: now.at + 1, problem: null });
    return now;
  };
}
