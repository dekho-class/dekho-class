import { FilesetResolver, GestureRecognizer } from "@mediapipe/tasks-vision";
import { toHand, type Hand } from "./signs";

// Google's ready-made gesture recogniser. Every file comes from /mediapipe on this laptop, so it works with Wi-Fi off.
// ponytail: the default CPU engine and one hand. Add delegate: "GPU" if a slow laptop cannot keep up.
let engine: Promise<GestureRecognizer> | undefined; // made once for the page: loading it takes a few seconds
const load = () => engine ??= FilesetResolver.forVisionTasks("/mediapipe")
  .then(files => GestureRecognizer.createFromOptions(files, { baseOptions: { modelAssetPath: "/mediapipe/gesture_recognizer.task" }, runningMode: "VIDEO", numHands: 1 }))
  .catch(e => { engine = undefined; throw e; });

// shape: the name of one of Google's own shapes, or "". hand: the same hand as numbers, for the class's signs.
// dots: where its 21 points are in the picture, from 0 to 1.
export type Frame = { shape: string; hand: Hand | null; dots: { x: number; y: number }[]; ms: number };

// Opens the camera in this video and reports each new picture. The picture is shown live and then gone: it is never
// saved and never sent. Gives back the function that turns the camera off.
export function watchHand(video: HTMLVideoElement, on: { ready: () => void; frame: (f: Frame) => void; failed: (why: string) => void }): () => void {
  let open = true, stream: MediaStream | undefined;
  const off = () => { open = false; stream?.getTracks().forEach(t => t.stop()); };
  (async () => {
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
    if (!open) return off(); // closed while the camera was starting
    video.srcObject = stream;
    await video.play();
    const hands = await load();
    if (open) on.ready();
    let last = -1;
    const tick = () => {
      if (!open) return;
      if (video.readyState >= 2 && video.currentTime !== last) {
        last = video.currentTime;
        const ms = performance.now(), r = hands.recognizeForVideo(video, ms);
        on.frame({ shape: r.gestures[0]?.[0]?.categoryName ?? "", hand: r.worldLandmarks[0] ? toHand(r.worldLandmarks[0]) : null, dots: r.landmarks[0] ?? [], ms });
      }
      requestAnimationFrame(tick);
    };
    tick();
  })().catch(e => { if (open) on.failed(e instanceof Error ? e.message : String(e)); off(); });
  return off;
}
