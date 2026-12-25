import { readRecording, writeRecording, type Recording } from "../store/transcripts";

type SaveStatus = "loading" | "saving" | "saved" | "failed" | "empty";
export type TranscriptLog = Recording & { preview: string; status: SaveStatus; restored: number };
const empty = (lessonId: string): TranscriptLog => ({
  lessonId, lectureId: crypto.randomUUID(), lines: [], preview: "", status: "empty", restored: 0,
});

// Keep disk latency and React updates out of the microphone and diagram queue.
export function createTranscriptLog(read = readRecording, write = writeRecording) {
  let log = empty("");
  let tail = Promise.resolve();
  let version = 0;
  const listeners = new Set<() => void>();
  function update(patch: Partial<TranscriptLog>) {
    log = { ...log, ...patch };
    listeners.forEach(f => f());
  }
  function persist(replace = false) {
    const snapshot = log, mine = version;
    const cursor = progress;
    cursor.replace ||= replace;
    update({ status: "saving" });
    tail = tail.then(async () => {
      try {
        await write(snapshot, cursor.saved, cursor.replace);
        cursor.saved = snapshot.lines.length;
        cursor.replace = false;
        if (version === mine && log.lines === snapshot.lines) update({ status: "saved" });
      } catch {
        if (version === mine) update({ status: "failed" });
      }
    });
  }
  let progress = { saved: 0, replace: false };
  return {
    get: () => log,
    subscribe(f: () => void) { listeners.add(f); return () => { listeners.delete(f); }; },
    async open(lessonId: string, clear = false) {
      const mine = ++version;
      progress = { saved: 0, replace: false };
      update(empty(lessonId));
      if (clear) { persist(true); return; }
      update({ status: "loading" });
      try {
        await tail;
        const saved = await read(lessonId);
        if (version !== mine) return;
        progress.saved = saved?.lines.length ?? 0;
        update({ ...saved, restored: progress.saved, status: progress.saved ? "saved" : "empty" });
      } catch {
        if (version === mine) update({ status: "failed" });
      }
    },
    receive(final: string[], preview: string) {
      if (!final.length) {
        if (preview !== log.preview) update({ preview });
        return;
      }
      const capturedAt = Date.now();
      const lines = final.map((text, i) => ({ text, capturedAt, seq: log.lines.length + i }));
      update({ lines: log.lines.concat(lines), preview });
      persist();
    },
    flush: () => tail,
    retry: () => persist(),
  };
}

export const transcript = createTranscriptLog();
