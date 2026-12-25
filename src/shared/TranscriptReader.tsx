import { memo, useLayoutEffect, useRef, useState } from "react";
import { saveNotes } from "../teacher/notes";
import type { Captions } from "./captions";
import { written } from "./script";

const History = memo(function History({ lines }: { lines: string[] }) {
  return <div role="log" aria-live="polite" aria-relevant="additions">{lines.map((line, i) => <p key={i} {...written(line)}>{line}</p>)}</div>;
});

// Raw speech has its own download. Class notes still use published steps and diagrams.
export function TranscriptReader({ lines, preview, status, teacher = false }: Pick<Captions, "lines" | "preview" | "status"> & { teacher?: boolean }) {
  const area = useRef<HTMLDivElement>(null);
  const [follow, setFollow] = useState(true);
  const [failed, setFailed] = useState(false);
  useLayoutEffect(() => {
    const el = area.current!;
    if (!follow) return;
    const bottom = () => { el.scrollTop = el.scrollHeight; };
    bottom();
    const observer = new ResizeObserver(bottom);
    observer.observe(el);
    return () => observer.disconnect();
  }, [lines, preview, follow]);

  async function download() {
    setFailed(false);
    try {
      await saveNotes({
        privateCopy: teacher, pending: [], exportedAt: new Date().toISOString(),
        lesson: {
          id: "transcript", schemaVersion: 1, title: "گفتگو کی نقل", examples: [], moments: [],
          steps: lines.map((said, i) => ({ id: String(i), said, scene: null, madeBy: "hand", approved: !teacher, savedFixes: {} })),
        },
      });
    } catch { setFailed(true); }
  }
  return <section className="transcript">
    <div className="transcript-tools">
      <strong>{status === "gap" ? "Connection lost" : status === "paused" ? "Transcript" : "Live captions"}</strong>
      <span className="ur" lang="ur">گفتگو کی نقل</span>
      {!follow && <button type="button" onClick={() => setFollow(true)}>Latest ↓</button>}
      {lines.length > 0 && <button type="button" onClick={download} title="Download finalized speech as a Word document">
        {failed ? "Retry" : teacher ? "Private transcript ↓" : "Transcript ↓"}
      </button>}
    </div>
    <div className="transcript-lines ur" dir="rtl" lang="ur" ref={area} tabIndex={0} aria-label="گفتگو کی نقل"
      onScroll={e => {
        const el = e.currentTarget;
        setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 16);
      }}>
      <History lines={lines} />
      {preview && <p {...written(preview, "provisional")} aria-live="off">{preview}</p>}
      {!lines.length && !preview && status === "listening" && <p>سن رہے ہیں… Listening…</p>}
      {status === "gap" && <p>رابطہ منقطع ہے۔ کچھ الفاظ رہ سکتے ہیں۔</p>}
    </div>
  </section>;
}
