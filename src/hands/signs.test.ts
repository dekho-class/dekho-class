import { expect, test } from "vitest";
import { apart, find, reader, recorder, STILL_MS, TAKES, toHand, type Hand, type Point } from "./signs";

// A plain hand made of 21 points. bent: thumb to little finger, 0 straight to 1 closed. The rest is where and how it is held.
function hand(bent: number[], { size = 1, turn = 0, tilt = 0, left = false, at = 0 } = {}): Hand {
  const points: Point[] = [{ x: 0, y: 0, z: 0 }];
  bent.forEach((b, f) => {
    let p = f ? { x: 0.35 - 0.22 * (f - 1), y: -0.95 + 0.04 * Math.abs(f - 2), z: 0 } : { x: 0.3, y: -0.3, z: 0 }, angle = 0;
    points.push(p);
    for (const long of [0.45, 0.28, 0.22]) { angle += b * 1.45; p = { x: p.x + (f ? 0 : 0.6 * long * Math.cos(angle)), y: p.y - long * Math.cos(angle), z: p.z - long * Math.sin(angle) }; points.push(p); }
  });
  return toHand(points.map(p => {
    const x = left ? -p.x : p.x, [a, b] = [x * Math.cos(turn) - p.y * Math.sin(turn), x * Math.sin(turn) + p.y * Math.cos(turn)];
    return { x: a * size + at, y: (b * Math.cos(tilt) - p.z * Math.sin(tilt)) * size - at, z: (b * Math.sin(tilt) + p.z * Math.cos(tilt)) * size };
  }));
}
const TWO = [1, 0, 0, 1, 1], THREE = [1, 0, 0, 0, 1], FIST = [1, 1, 1, 1, 1], LITTLE = [1, 1, 1, 1, 0];
const sign = (means: string, bent: number[], shape?: string) => ({ id: means, level: "Class 4", means, look: [], shape, takes: [hand(bent), hand(bent, { turn: 0.1 }), hand(bent, { size: 1.2 })] });

test("the same sign is known near or far, to the side, a little turned, and with the other hand", () => {
  for (const how of [{ size: 0.5 }, { size: 2, at: 3 }, { turn: 0.4 }, { tilt: 0.4 }, { left: true }]) expect(apart(hand(TWO), hand(TWO, how))).toBeLessThan(0.05);
  expect(apart(hand(TWO), hand(THREE))).toBeGreaterThan(0.4);
  expect(apart(hand(TWO), hand(TWO, { turn: Math.PI / 2 }))).toBeGreaterThan(0.4); // pointing to the side is another sign
});

test("a hand that is no sign of the class, or could be two of them, is not read as one", () => {
  const signs = [sign("slowly", TWO), sign("board", LITTLE)];
  expect(find(hand(TWO, { left: true }), signs)?.means).toBe("slowly");
  expect(find(hand(FIST), [signs[0]])).toBeNull();
  expect(find(hand(TWO), [signs[0], { ...signs[0], id: "twin" }])).toBeNull();
  expect(find(hand(TWO), [])).toBeNull();
});

test("the ready-made shapes work as before, except one that the class took for its own sign", () => {
  const ready = (s: string) => ["Victory", "Closed_Fist"].includes(s);
  expect(reader([sign("slowly", THREE)], ready)(hand(TWO), "Victory")).toEqual({ sign: null, shape: "Victory" });
  expect(reader([sign("slowly", TWO, "Victory")], ready)(hand(TWO), "Victory").sign?.means).toBe("slowly");
  expect(reader([], ready)(hand(LITTLE), "None")).toEqual({ sign: null, shape: "" });
});

// Frames 33 ms apart: [the hand, for how many ms].
function show(others: ReturnType<typeof sign>[], ...parts: [Hand | null, number][]) {
  const read = recorder(others); let now = 1000, r = read(null, now);
  for (const [h, ms] of parts) for (const end = now + ms; now < end; now += 33) r = read(h, now);
  return r;
}
const HOLD = STILL_MS + 200, AWAY: [null, number] = [null, 500];

test("a sign is recorded three times and checked once, with the hand lowered in between and no key pressed", () => {
  const once: [Hand, number] = [hand(TWO), HOLD];
  expect(show([], once)).toMatchObject({ at: 1, step: "lower" });
  expect(show([], [hand(TWO), 6000])).toMatchObject({ at: 1 }); // held for long is still one time
  expect(show([], once, AWAY, once, AWAY, once, AWAY)).toMatchObject({ at: TAKES, step: "show" });
  const all = show([], once, AWAY, once, AWAY, once, AWAY, once);
  expect(all).toMatchObject({ at: TAKES + 1, step: "done", problem: null });
  expect(all.takes).toHaveLength(TAKES);
});

test("a hand that moves, another hand shape in between, and a sign the class has already are not recorded", () => {
  const moving = Array.from({ length: 40 }, (_, i): [Hand, number] => [hand(i % 8 < 4 ? TWO : THREE), 66]);
  expect(show([], ...moving)).toMatchObject({ at: 0, step: "show" });
  expect(show([], [hand(TWO), HOLD], AWAY, [hand(LITTLE), HOLD])).toMatchObject({ at: 1, problem: "different" });
  expect(show([sign("slowly", TWO)], [hand(TWO), HOLD])).toMatchObject({ at: 0, problem: { like: { means: "slowly" } } });
  expect(show([], [hand(TWO), HOLD], AWAY, [hand(TWO), HOLD], AWAY, [hand(TWO), HOLD], AWAY, [hand(LITTLE), HOLD])).toMatchObject({ at: TAKES, problem: "not_known" });
});
