import { useMemo, useSyncExternalStore } from "react";
import { TranscriptReader } from "../shared/TranscriptReader";
import { clearTranscript, getState } from "./controller";
import { saveNotes } from "./notes";
import { transcript } from "./transcriptLog";

// compact: on /stage the class board already shows the same words, and this half needs the room for the help.
// A failed save is still shown there.
export function LiveTranscript({ listening, warning, compact }: { listening: boolean; warning: boolean; compact: boolean }) {
  const log = useSyncExternalStore(transcript.subscribe, transcript.get);
  const lines = useMemo(() => log.lines.map(line => line.text), [log.lines]);
  if (compact && log.status !== "failed") return null;
  const save = () => void saveNotes({
    privateCopy: true, pending: [], exportedAt: new Date().toISOString(),
    lesson: { id: "transcript", schemaVersion: 1, title: getState().lesson.title, examples: [], moments: [], steps: lines.map((said, i) => ({ id: String(i), said, scene: null, madeBy: "hand", approved: false, savedFixes: {} })) },
  });
  return <>
    <TranscriptReader key={log.lectureId} teacher lines={lines} preview={log.preview} status={listening ? warning ? "gap" : "listening" : "paused"} save={save} />
    {log.status === "failed" && <p className="bad" role="alert">Your words could not be saved on this laptop. <button className="link" onClick={transcript.retry}>Try again</button></p>}
    {!listening && lines.length > 0 && <button type="button" className="link" onClick={() => { if (confirm("Clear your words of this lesson? Its drawings and notes stay.")) clearTranscript(); }}>Clear</button>}
  </>;
}
