import type { Scene } from "../shared/contract";

// Columns A-D and rows 1-3 on a 400 x 300 board: every square is 100 x 100.
export const at = (slot: string) => ({ x: "ABCD".indexOf(slot[0]) * 100, y: (Number(slot[1]) - 1) * 100 });

type Point = { x: number; y: number };
type Box = { x: number; y: number; w: number; h: number };
export type Route = { from: Point; bend: Point; to: Point };

// What an arrow must not run over in one square: the picture, its number and its word.
export const solid = (item: Scene["items"][number]): Box[] => {
  const { x, y } = at(item.slot), wide = Math.min(98, item.label.length * 8 + 8);
  return [{ x: x + 18, y: y + 6, w: 62, h: 62 }, { x: x + 4, y: y + 4, w: 22, h: 22 }, { x: x + 50 - wide / 2, y: y + 70, w: wide, h: 24 }];
};
// Where an arrow may touch a square: right, left, above, below the word, and the free corners.
const DOORS = [[87, 42], [12, 42], [50, 0], [50, 99], [87, 60], [87, 14], [12, 64]];

const STEPS = 24;
export const points = ({ from, bend, to }: Route): Point[] => Array.from({ length: STEPS + 1 }, (_, i) => {
  const t = i / STEPS, a = (1 - t) ** 2, b = 2 * t * (1 - t), c = t * t;
  return { x: a * from.x + b * bend.x + c * to.x, y: a * from.y + b * bend.y + c * to.y };
});
const inside = (p: Point, b: Box, room = 3) => p.x > b.x - room && p.x < b.x + b.w + room && p.y > b.y - room && p.y < b.y + b.h + room;
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const aim = (a: Point, b: Point, c: Point) => { const n = far(a, b) * far(b, c); return n ? ((b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y)) / n : 1; }; // 1: straight on, -1: back

// The way of each arrow, chosen by code: around the pictures and the words, away from the other arrows, short, and
// pointing at its picture. The AI only says which part an arrow goes from and to.
const kept = new Map<string, (Route | null)[]>(); // the same drawing is shown again at every word the teacher says
export function routes(scene: Scene): (Route | null)[] {
  if (!scene.arrows.length) return [];
  const key = JSON.stringify([scene.items.map(i => [i.id, i.slot, i.label]), scene.arrows.map(a => [a.from, a.to])]);
  const had = kept.get(key);
  if (had) return had;
  if (kept.size > 200) kept.clear();
  const found = find(scene);
  kept.set(key, found);
  return found;
}
function find(scene: Scene): (Route | null)[] {
  const items = new Map(scene.items.map(i => [i.id, i])), blocked = scene.items.flatMap(solid);
  const cells = scene.items.map(i => at(i.slot)), left = Math.min(...cells.map(c => c.x)), top = Math.min(...cells.map(c => c.y));
  const right = Math.max(...cells.map(c => c.x)) + 100, low = Math.max(...cells.map(c => c.y)) + 100;
  const done: (Route | null)[] = scene.arrows.map(() => null), drawn: Point[][] = [];
  const middle = (id: string) => { const c = at(items.get(id)!.slot); return { x: c.x + 49, y: c.y + 37 }; };
  const order = scene.arrows.map((a, n) => ({ a, n })).filter(({ a }) => items.has(a.from) && items.has(a.to) && a.from !== a.to)
    .sort((p, q) => far(middle(p.a.from), middle(p.a.to)) - far(middle(q.a.from), middle(q.a.to))); // neighbours first, a long way goes around them
  for (const { a, n } of order) {
    const f = at(items.get(a.from)!.slot), t = at(items.get(a.to)!.slot), end = middle(a.to);
    let best = Infinity;
    for (const [fx, fy] of DOORS) for (const [tx, ty] of DOORS) {
      const from = { x: f.x + fx, y: f.y + fy }, to = { x: t.x + tx, y: t.y + ty }, long = far(from, to);
      if (long < 26) continue; // too short to be seen
      const half = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }, side = { x: (from.y - to.y) / long, y: (to.x - from.x) / long };
      const bends = [half, { x: to.x, y: from.y }, { x: from.x, y: to.y }, ...[-50, -25, 25, 50].map(d => ({ x: half.x + side.x * d, y: half.y + side.y * d }))];
      for (const bend of bends) {
        let cost = long + far(half, bend) * 0.4 + 30 * (1 - aim(bend === half ? from : bend, to, end));
        if (cost >= best) continue;
        for (const p of points({ from, bend, to })) {
          if (cost >= best) break;
          if (p.x < left || p.x > right || p.y < top || p.y > low) cost += 200;
          for (const b of blocked) if (inside(p, b)) cost += 60;
          for (const other of drawn) for (const q of other) if (far(p, q) < 9) cost += 12;
        }
        if (cost < best) { best = cost; done[n] = { from, bend, to }; }
      }
    }
    if (done[n]) drawn.push(points(done[n]!));
  }
  return done;
}
