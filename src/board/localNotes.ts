import type { Msg } from "../shared/messages";
import type { NotesSnapshot } from "../teacher/notesSnapshot";

// Request on demand instead of reading the teacher's private IndexedDB or
// copying every diagram into each live board update.
export function requestClassNotes(key: string): Promise<NotesSnapshot> {
  return new Promise((resolve, reject) => {
    const channel = new BroadcastChannel("dekho");
    const requestId = crypto.randomUUID();
    const timer = setTimeout(() => {
      channel.close();
      reject(new Error("The teacher window did not respond."));
    }, 5000);
    channel.onmessage = ({ data }: MessageEvent<Msg>) => {
      if (data.t !== "classNotes" || data.requestId !== requestId) return;
      clearTimeout(timer);
      channel.close();
      if (!data.snapshot || data.snapshot.privateCopy || data.snapshot.pending.length) {
        reject(new Error("No shared notes available."));
      } else resolve(data.snapshot);
    };
    channel.postMessage({ t: "getNotes", key, requestId } satisfies Msg);
  });
}
