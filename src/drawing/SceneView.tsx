import type { CSSProperties } from "react";
import { chosen, type Scene } from "../shared/contract";
import { PICTURES } from "./pictures";

// Columns A-D and rows 1-3. Every square is 100 x 100, with a street between the squares: the arrows use the streets,
// so an arrow never crosses a name or a ring.
const STEP_X = 126, STEP_Y = 130;
const at = (slot: string) => ({ x: "ABCD".indexOf(slot[0]) * STEP_X, y: (Number(slot[1]) - 1) * STEP_Y });
type Point = { x: number; y: number };

// How far the edge of a square, or of its ring, is from its middle in the direction (u, v).
const edge = (u: number, v: number, ring: boolean) => {
  const half = ring ? 55 : 47, r = ring ? 43 : 30;
  let t = 0;
  for (; t < 80; t += 0.5) {
    const x = Math.abs(u * t) - half + r, y = Math.abs(v * t) - half + r;
    if (x > r || y > r || (x > 0 && y > 0 && Math.hypot(x, y) > r)) break;
  }
  return t + 2;
};

// The line of an arrow: straight, or around through the streets when another part stands in the way.
function route(f: Point, t: Point, others: Point[], litF: boolean, litT: boolean): string {
  const dx = t.x - f.x, dy = t.y - f.y, len = Math.hypot(dx, dy) || 1, u = dx / len, v = dy / len;
  const blocked = others.some(o => {
    for (let k = 0; k <= 1; k += 0.02) if (Math.abs(f.x + dx * k - o.x) < 46 && Math.abs(f.y + dy * k - o.y) < 46) return true;
    return false;
  });
  const away = (lit: boolean) => (lit ? 57 : 49);
  if (!blocked) {
    const a = edge(u, v, litF), b = edge(u, v, litT) + 10; // the head of the arrow is 10 long
    return `M${f.x + 50 + u * a} ${f.y + 50 + v * a}L${t.x + 50 - u * b} ${t.y + 50 - v * b}`;
  }
  if (!dx) { const s = f.x < 300 ? 1 : -1; return `M${f.x + 50 + s * away(litF)} ${f.y + 50}H${f.x + 50 + s * 63}V${t.y + 50}H${t.x + 50 + s * 60}`; }
  if (!dy) { const s = f.y < 200 ? 1 : -1; return `M${f.x + 50} ${f.y + 50 + s * away(litF)}V${f.y + 50 + s * 65}H${t.x + 50}V${t.y + 50 + s * 62}`; }
  return `M${f.x + 50 + Math.sign(dx) * away(litF)} ${f.y + 50}H${f.x + 50 + Math.sign(dx) * 63}V${t.y + 50 - Math.sign(dy) * 65}H${t.x + 50}V${t.y + 50 - Math.sign(dy) * 62}`;
}

type Props = {
  scene: Scene;
  slow?: boolean;
  showLabels?: boolean;
  numbers?: boolean;
  trim?: boolean;                 // leave out the empty rows and columns at the edges: a question, or a small screen
  hide?: string;                  // draw this part as "?" with no label
  onTap?: (itemId: string) => void;
};

export function SceneView({ scene, slow, showLabels = true, numbers = true, trim, hide, onTap }: Props) {
  const pos = Object.fromEntries(scene.items.map(i => [i.id, at(i.slot)]));
  const lit = chosen(scene.highlight);
  const ringed = (id: string) => lit.includes(id) || id === hide;
  const all = trim ? Object.values(pos) : [at("A1"), at("D3")];
  const x0 = Math.min(...all.map(p => p.x)) - 7, y0 = Math.min(...all.map(p => p.y)) - 6;
  const view = [x0, y0, Math.max(...all.map(p => p.x)) + 107 - x0, Math.max(...all.map(p => p.y)) + 106 - y0];
  return (
    <svg viewBox={view.join(" ")} className="scene" style={{ "--dur": slow ? "7s" : "2.6s" } as CSSProperties}>
      <defs>
        <marker id="tip" viewBox="0 0 12 18" refX="1" refY="9" markerWidth="12" markerHeight="18" markerUnits="userSpaceOnUse" orient="auto">
          <path className="tip" d="M0 0L12 9L0 18z" />
        </marker>
      </defs>
      {scene.arrows.map((a, n) => {
        const f = pos[a.from], t = pos[a.to];
        if (!f || !t || f === t) return null;
        const others = scene.items.filter(it => it.id !== a.from && it.id !== a.to).map(it => pos[it.id]);
        return <path key={n} className="arrow" markerEnd="url(#tip)" d={route(f, t, others, ringed(a.from), ringed(a.to))} />;
      })}
      {scene.items.map((it, n) => {
        const { x, y } = pos[it.id];
        const hidden = it.id === hide;
        return (
          <g key={it.id} className={onTap ? "part tap" : "part"} onClick={onTap && (() => onTap(it.id))}>
            <rect x={x} y={y} width="100" height="100" fill="transparent" />
            {hidden ? <circle className="ring" cx={x + 50} cy={y + 50} r="48" pathLength="1" />
              : lit.includes(it.id) && <rect className="ring" x={x - 2} y={y - 2} width="104" height="104" rx="43" pathLength="1" />}
            {hidden
              ? <text x={x + 50} y={y + 71} className="qmark">?</text>
              : <image href={it.src ?? `/pictures/${PICTURES[it.pic]?.file}`} x={x + 13} y={y} width="74" height="74" className={`mv mv-${it.move}`} />}
            {showLabels && !hidden && <text x={x + 50} y={y + 84} className="label" fontSize={Math.min(15.5, (15.5 * 17) / it.label.length)}>{it.label}</text>}
            {numbers && <><circle className="badge" cx={x + 12} cy={y + 12} r="11.5" /><text x={x + 12} y={y + 16.6} className="num">{n + 1}</text></>}
          </g>
        );
      })}
    </svg>
  );
}
