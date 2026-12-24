import { expect, test } from "vitest";
import { closest, distance, held, HOLD, passed, toDots, type Recordings, type Saved } from "./match";

// A made-up hand: the wrist, then four dots for each of five fingers. curl 0 = straight, 1 = bent into the palm.
const hand = (curl: number[], at = { x: 0, y: 0 }, size = 1) => [{ x: at.x, y: at.y, z: 0 }, ...curl.flatMap((c, f) =>
  [1, 2, 3, 4].map(j => ({ x: at.x + size * (f - 2) * 0.25, y: at.y - size * (j <= 1 ? j : 1 + (j - 1) * (1 - c)), z: size * (j <= 1 ? 0 : -(j - 1) * c * 0.5) })))];
const open = [0, 0, 0, 0, 0], fist = [1, 1, 1, 1, 1], two = [1, 0, 0, 1, 1];

test("the same hand shape gives the same dots wherever it is, whatever its size, and with either hand", () => {
  const a = toDots(hand(two));
  expect(distance(a, toDots(hand(two, { x: 0.4, y: 0.3 }, 0.5)))).toBeCloseTo(0, 6);
  expect(distance(a, toDots(hand(two).map(p => ({ ...p, x: -p.x })), true))).toBeCloseTo(0, 6);
  expect(distance(a, toDots(hand(fist)))).toBeGreaterThan(0.3);
});

test("the closest recording wins, nothing close is not sure, and a sign counts only when held still", () => {
  const rec: Recordings = { dont: [toDots(hand(two))], question: [toDots(hand(fist))], none: [toDots(hand(open))] };
  const nearlyTwo = toDots(hand([0.9, 0.1, 0, 1, 0.9]));
  expect(closest(nearlyTwo, rec, 0.25).name).toBe("dont");
  expect(closest(toDots(hand(fist)), rec, 0.25).name).toBe("question");
  expect(closest(toDots(hand([0, 1, 1, 0, 0])), rec, 0.25).name).toBe("not_sure"); // a shape nobody recorded
  expect(closest(nearlyTwo, rec, 0.001).name).toBe("not_sure");                    // the limit is the teacher's to set

  const frames = (n: number, name: string) => Array<string>(n).fill(name);
  expect(held(frames(HOLD, "dont"))).toBe("dont");
  expect(held(frames(HOLD - 1, "dont"))).toBeNull();
  expect(held([...frames(HOLD, "dont"), "not_sure"])).toBeNull();
  expect(held(frames(HOLD * 2, "none"))).toBeNull(); // a resting hand is never sent
});

test("signs pass with 8 of 10 right, and only with all the recordings", () => {
  const five = Array(5).fill(toDots(hand(two)));
  const s = (right: number, n = five): Saved => ({ recordings: { dont: n, question: n, none: n }, limit: 0.25, score: { right, of: 10, at: "" } });
  expect([s(8), s(10), s(7), s(8, five.slice(1)), { ...s(9), score: undefined }].map(passed)).toEqual([true, true, false, false, false]);
});
