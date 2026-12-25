import { useMemo, useSyncExternalStore } from "react";
import { TranscriptReader } from "../shared/TranscriptReader";
import { transcript } from "./transcriptLog";
import { clearTranscript } from "./controller";

// compact: on /stage the student half already shows the same words, and this half needs the room for the agent's log.
// A failed save is still shown there.
export function LiveTranscript({ listening, warning, compact }: { listening: boolean; warning: boolean; compact: boolean }) {
  const log = useSyncExternalStore(transcript.subscribe, transcript.get);
  const lines = useMemo(() => log.lines.map(line => line.text), [log.lines]);
  if ((compact || (!listening && !lines.length)) && log.status !== "failed") return null;
  return <div className="teacher-transcript">
    <TranscriptReader key={log.lectureId} teacher lines={lines} preview={log.preview}
      status={listening ? warning ? "gap" : "listening" : "paused"} />
    <div className="transcript-actions">
      {log.status === "failed" ? <>
        <span role="alert">Local save failed. Download your private transcript before leaving.</span>
        <button onClick={transcript.retry}>Retry save</button>
      </> : <small>{log.status === "saved" ? "Saved on this device" : log.status === "saving" ? "Saving…" : "Final words save automatically"}
        {log.restored > 0 && " · Earlier speech restored for you only"}</small>}
      {!listening && lines.length > 0 && <button type="button" onClick={() => {
        if (confirm("Clear the saved speech transcript for this lesson and start fresh? Lesson steps and diagrams will remain.")) clearTranscript();
      }}>Clear transcript</button>}
    </div>
  </div>;
}
