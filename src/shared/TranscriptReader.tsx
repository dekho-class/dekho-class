import { memo, useLayoutEffect, useRef, useState } from "react";
import type { Captions } from "./captions";
import { Icon } from "./Icon";
import { T, t } from "./lang";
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
      <h2>{teacher ? <T en="Your words" ur="آپ کے الفاظ" /> : <T en="Your teacher is saying" ur="استاد کہہ رہے ہیں" />}</h2>
      {status === "listening" && <i className="dot" aria-label="Live" />}
      {save && lines.length > 0 && <button type="button" className="link" onClick={save} aria-label={t("Save your words as a Word file", "اپنے الفاظ ورڈ فائل میں محفوظ کریں")}><Icon name="download" /></button>}
    </header>
    <div className="lines" ref={area} tabIndex={-1} onScroll={e => {
      const el = e.currentTarget;
      setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 24);
    }}>
      <Lines lines={lines} marked={marked?.line} pick={onMark && pick} />
      {preview && <p {...written(preview, "provisional")} aria-live="off">{preview}</p>}
      {!lines.length && !preview && <p className="status">{teacher ? <T en="What you say shows here." ur="آپ جو بولیں گے، یہاں آئے گا۔" /> : <T en="When your teacher speaks, the words show here." ur="استاد بولیں گے تو الفاظ یہاں آئیں گے۔" />}</p>}
      {status === "gap" && <p className="status"><T en="The connection was lost. Some words may be missing." ur="رابطہ ٹوٹ گیا۔ کچھ الفاظ رہ سکتے ہیں۔" /></p>}
    </div>
    {(!follow || !!marked) && <button type="button" className="btn latest" onClick={() => { setFollow(true); onMark?.(null); }}><T en="Latest words" ur="تازہ الفاظ" /></button>}
  </section>;
}
