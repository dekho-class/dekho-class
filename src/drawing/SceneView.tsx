import type { CSSProperties } from "react";
import { chosen, type Scene } from "../shared/contract";
import { PICTURES } from "./pictures";

// Columns A-D and rows 1-3 on a 400 x 300 board: every square is 100 x 100.
const at = (slot: string) => ({ x: "ABCD".indexOf(slot[0]) * 100, y: (Number(slot[1]) - 1) * 100 });

type Props = {
  scene: Scene;
  slow?: boolean;
  showLabels?: boolean;
  numbers?: boolean;
  hide?: string;                  // draw this part as "?" with no label
  onTap?: (itemId: string) => void;
};

export function SceneView({ scene, slow, showLabels = true, numbers = true, hide, onTap }: Props) {
  const pos = Object.fromEntries(scene.items.map(i => [i.id, at(i.slot)]));
  const lit = chosen(scene.highlight);
  return (
    <svg viewBox="0 0 400 300" className="scene" style={{ "--dur": slow ? "7s" : "2.6s" } as CSSProperties}>
      <defs>
        <marker id="tip" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto">
          <path d="M0 0L10 5L0 10z" />
        </marker>
      </defs>
      {scene.items.map(it => (
        <rect key={it.id} x={pos[it.id].x + 4} y={pos[it.id].y + 3} width="92" height="94" rx="10"
          className={lit.includes(it.id) ? "cell hl" : "cell"} />
      ))}
      {scene.arrows.map((a, n) => {
        const f = pos[a.from], t = pos[a.to];
        if (!f || !t) return null;
        const dx = t.x - f.x, dy = t.y - f.y, k = 33 / (Math.hypot(dx, dy) || 1); // stop short of both pictures
        const side = Math.abs(dy) > Math.abs(dx) ? 86 : 50;                        // going up or down, run beside the labels
        return <line key={n} className="arrow" markerEnd="url(#tip)"
          x1={f.x + side + dx * k} y1={f.y + 40 + dy * k} x2={t.x + side - dx * k} y2={t.y + 40 - dy * k} />;
      })}
      {scene.items.map((it, n) => {
        const { x, y } = pos[it.id];
        const hidden = it.id === hide;
        return (
          <g key={it.id} className={onTap ? "part tap" : "part"} onClick={onTap && (() => onTap(it.id))}>
            <rect x={x} y={y} width="100" height="100" fill="transparent" />
            {hidden
              ? <text x={x + 50} y={y + 62} className="qmark">?</text>
              : <image href={it.src ?? `/pictures/${PICTURES[it.pic]?.file}`} x={x + 20} y={y + 8} width="60" height="60" className={`mv mv-${it.move}`} />}
            {showLabels && !hidden && <text x={x + 50} y={y + 86} className="label">{it.label}</text>}
            {numbers && <><circle cx={x + 15} cy={y + 15} r="11" /><text x={x + 15} y={y + 20.5} className="num">{n + 1}</text></>}
          </g>
        );
      })}
    </svg>
  );
}
