import { memo, useLayoutEffect, useRef, useState } from "react";
import type { Captions } from "./captions";
import { Icon } from "./Icon";
import { written } from "./script";

const Lines = memo(function Lines({ lines, marked, pick }: { lines: string[]; marked?: number | null; pick?: (i: number) => void }) {
  return <div role="log" aria-live="polite" aria-relevant="additions">{lines.map((line, i) => pick
    ? <p key={i} {...written(line, i === marked ? "line hl" : "line")} role="button" tabIndex={0} aria-pressed={i === marked} onClick={() => pick(i)} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(i); } }}>{line}</p>
    : <p key={i} {...written(line)}>{line}</p>)}</div>;
});

// The teacher's words, live. A student can choose a sentence with a tap, or mark some words of it, and ask about them.
export function TranscriptReader({ lines, preview, status, teacher = false, marked, onMark, save }: Pick<Captions, "lines" | "preview" | "status"> & {
  teacher?: boolean; marked?: { line: number | null; words: string } | null; onMark?: (m: { line: number | null; words: string } | null) => void; save?: () => void;
}) {
  const area = useRef<HTMLDivElement>(null);
  const [follow, setFollow] = useState(true);
  useLayoutEffect(() => {
    const el = area.current!;
    if (!follow || marked) return; // the page never moves away from words a student has chosen
    const bottom = () => { el.scrollTop = el.scrollHeight; };
    bottom();
    const observer = new ResizeObserver(bottom);
    observer.observe(el);
    return () => observer.disconnect();
  }, [lines, preview, follow, marked]);
  const latest = useRef({ lines, marked, onMark });
  latest.current = { lines, marked, onMark };
  const [pick] = useState(() => (i: number) => {
    const { lines, marked, onMark } = latest.current, s = getSelection(), words = s && !s.isCollapsed ? s.toString().replace(/\s+/g, " ").trim() : "";
    if (words) return onMark?.({ line: null, words });
    onMark?.(marked?.line === i ? null : { line: i, words: lines[i] });
  });
  return <section className={teacher ? "transcript teacher-words" : "transcript"}>
    <header>
      {teacher ? <h2>Your words</h2> : <h2><span className="ur">استاد کے الفاظ</span><small>Your teacher's words</small></h2>}
      {status === "listening" && <i className="dot" aria-label="Live" />}
      {save && lines.length > 0 && <button type="button" className="link" onClick={save} title="Everything that was heard, as a Word file. For you only."><Icon name="download" /></button>}
    </header>
    <div className="lines" ref={area} tabIndex={-1} onScroll={e => {
      const el = e.currentTarget;
      setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 24);
    }}>
      <Lines lines={lines} marked={marked?.line} pick={onMark && pick} />
      {preview && <p {...written(preview, "provisional")} aria-live="off">{preview}</p>}
      {!lines.length && !preview && <p className="status">{teacher ? "What you say shows here." : <><span className="ur">استاد بولیں گے تو الفاظ یہاں آئیں گے</span></>}</p>}
      {status === "gap" && <p className="status"><span className="ur">رابطہ ٹوٹ گیا۔ کچھ الفاظ رہ سکتے ہیں۔</span></p>}
    </div>
    {(!follow || !!marked) && <button type="button" className="btn latest" onClick={() => { setFollow(true); onMark?.(null); }}>{teacher ? "Latest" : <><span className="ur">تازہ الفاظ</span><small>Latest</small></>}</button>}
  </section>;
}
