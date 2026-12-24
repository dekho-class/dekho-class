import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";
import { toDots, type Dots } from "./match";

export type Seen = { dots: Dots; outline: { x: number; y: number }[] } | null; // null: no hand in the picture

// The webcam picture goes to MediaPipe on this laptop and becomes dots on the hand. The picture is shown live and
// then gone: it is never saved and never sent. Every file comes from /mediapipe, so this works with Wi-Fi off.
// ponytail: the default CPU engine and one hand. Add delegate: "GPU" if a slow laptop cannot keep up.
export async function watchHand(video: HTMLVideoElement, onFrame: (seen: Seen) => void): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
  const stop = () => { on = false; stream.getTracks().forEach(t => t.stop()); video.srcObject = null; hands?.close(); };
  let on = true, last = -1, hands: HandLandmarker | undefined;
  try {
    video.srcObject = stream;
    await video.play();
    hands = await HandLandmarker.createFromOptions(await FilesetResolver.forVisionTasks("/mediapipe"),
      { baseOptions: { modelAssetPath: "/mediapipe/hand_landmarker.task" }, runningMode: "VIDEO", numHands: 1 });
  } catch (e) { stop(); throw e; }
  const tick = () => {
    if (!on) return;
    if (video.readyState >= 2 && video.currentTime !== last) {
      last = video.currentTime;
      const r = hands!.detectForVideo(video, performance.now());
      // World dots are in metres around the hand, so the shape does not change with the place in the picture.
      onFrame(r.worldLandmarks[0] ? { dots: toDots(r.worldLandmarks[0], r.handedness[0]?.[0]?.categoryName === "Left"), outline: r.landmarks[0] } : null);
    }
    requestAnimationFrame(tick);
  };
  tick();
  return stop;
}
