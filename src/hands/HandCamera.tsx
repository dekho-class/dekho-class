import { useEffect, useRef, useState } from "react";
import { FilesetResolver, GestureRecognizer } from "@mediapipe/tasks-vision";
import { GESTURES, holder } from "./gestures";

// Google's ready-made gesture recogniser. Every file comes from /mediapipe on this laptop, so it works with Wi-Fi off.
// ponytail: the default CPU engine and one hand. Add delegate: "GPU" if a slow laptop cannot keep up.
let engine: Promise<GestureRecognizer> | undefined; // made once for the page: loading it takes a few seconds
const load = () => engine ??= FilesetResolver.forVisionTasks("/mediapipe")
  .then(files => GestureRecognizer.createFromOptions(files, { baseOptions: { modelAssetPath: "/mediapipe/gesture_recognizer.task" }, runningMode: "VIDEO", numHands: 1 }))
  .catch(e => { engine = undefined; throw e; });

// The camera in the question box. A hand shape held still adds its sentence. The picture is shown live and then gone:
// it is never saved and never sent. The camera is on only while this is open. A click on a sentence adds it too.
export default function HandCamera({ add }: { add: (sentence: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [seen, setSeen] = useState("");
  const [added, setAdded] = useState("");
  const [line, setLine] = useState(["کیمرا کھل رہا ہے", "Starting the camera…"]);

  useEffect(() => {
    let on = true, stream: MediaStream | undefined;
    const off = () => { on = false; stream?.getTracks().forEach(t => t.stop()); };
    (async () => {
      stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
      if (!on) return off(); // closed while the camera was starting
      const v = video.current!, read = holder();
      v.srcObject = stream;
      await v.play();
      const hands = await load();
      if (on) setLine(["ہاتھ کی شکل بنائیں اور ذرا رکیں", "Make a hand shape and hold it still"]);
      let last = -1;
      const tick = () => {
        if (!on) return;
        if (v.readyState >= 2 && v.currentTime !== last) {
          last = v.currentTime;
          const now = performance.now(), name = hands.recognizeForVideo(v, now).gestures[0]?.[0]?.categoryName ?? "";
          setSeen(name);
          const shape = read(name, now);
          if (shape) { setAdded(shape); add(GESTURES[shape].ur); }
          else if (!GESTURES[name]) setAdded("");
        }
        requestAnimationFrame(tick);
      };
      tick();
    })().catch(e => { if (on) setLine(["کیمرا نہیں کھلا۔ اپنا سوال لکھیں", `The camera did not start (${e instanceof Error ? e.message : e}). Write your question.`]); off(); });
    return off;
  }, []);

  return (
    <div className="hands">
      <video ref={video} muted playsInline />
      <div>
        <p><span className="ur">{line[0]}</span><small>{line[1]}</small></p>
        <div className="shapes">
          {Object.entries(GESTURES).map(([name, g]) => (
            <button key={name} type="button" className={added === name ? "added" : seen === name ? "seen" : ""} onClick={() => add(g.ur)}>
              <b>{g.icon}</b><span className="ur">{g.ur}</span><small>{g.en}</small>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
