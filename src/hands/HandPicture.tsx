// A hand from the 21 points of the camera. It is the only picture of a sign that is ever kept.
const FINGERS = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
const LINES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]];
type Look = { look: number[] }; // x and y of each point in a picture 4 wide and 3 high, from 0 to 1, as in a mirror
const points = (look: number[]) => Array.from({ length: 21 }, (_, i) => [look[2 * i] * 400 / 3, look[2 * i + 1] * 100]);
const line = (p: number[][], which: number[]) => which.map(i => p[i].map(n => n.toFixed(1)).join()).join(" ");

// A small picture of a sign: a full hand, each finger with a thin edge so a bent one is seen in front of the palm.
export function HandPicture({ look }: Look) {
  if (look.length < 42) return null;
  const all = points(look), [xs, ys] = [all.map(p => p[0]), all.map(p => p[1])], [left, top] = [Math.min(...xs), Math.min(...ys)];
  const [w, h] = [Math.max(...xs) - left, Math.max(...ys) - top], big = 80 / Math.max(w, h, 1);
  const p = all.map(([x, y]) => [50 + (x - left - w / 2) * big, 50 + (y - top - h / 2) * big]);
  return (
    <svg className="handpic" viewBox="0 0 100 100" aria-hidden="true">
      <polygon points={line(p, [0, 1, 5, 9, 13, 17])} />
      {FINGERS.map((f, n) => <g key={n}><polyline className="edge" points={line(p, f)} /><polyline points={line(p, f)} /></g>)}
    </svg>
  );
}
// Over the live camera: lines and dots, so everybody sees what the camera sees.
export function HandDots({ look }: Look) {
  if (look.length < 42) return null;
  const p = points(look);
  return (
    <svg className="handdots" viewBox="0 0 133.33 100" aria-hidden="true">
      {LINES.map((l, n) => <polyline key={n} points={line(p, l)} />)}
      {p.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={1.3} />)}
    </svg>
  );
}
export const mirrored = (dots: { x: number; y: number }[]) => dots.flatMap(d => [Math.round((1 - d.x) * 1000) / 1000, Math.round(d.y * 1000) / 1000]);
