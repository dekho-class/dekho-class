import { useEffect, useRef, useState } from "react";
import { Tick } from "../drawing/Ring";
import { watchHand, type Seen } from "./camera";
import { closest, distance, held, loadSigns, mean, NEEDED, PASS, passed, ready, saveSigns, type Dots, type Saved, type SignName } from "./match";

const LABEL: Record<SignName, [string, string]> = {
  dont: ["سمجھ نہیں آیا", "I don't understand"],
  question: ["میرا سوال ہے", "I have a question"],
  none: ["", "No sign: a resting hand, or a hand that is doing something else"],
};
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
type Try = { asked: "dont" | "question"; got: "dont" | "question" | "not_sure" };

// The class's own signs, on their own page: record two hand shapes, then 10 tries. They join the board only after they pass.
export default function Signs() {
  const video = useRef<HTMLVideoElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const [saved, setSaved] = useState(loadSigns);
  const [camera, setCamera] = useState("Starting the camera…");
  const [live, setLive] = useState<{ hand: boolean; name: string; distance: number }>({ hand: false, name: "", distance: 0 });
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);     // a recording or the 10 tries is running
  const [tries, setTries] = useState<Try[]>([]);
  const [asking, setAsking] = useState<{ sign: "dont" | "question"; phase: "ready" | "now" } | null>(null);
  const now = useRef<{ saved: Saved; frames: (Dots | null)[]; answers: string[] }>({ saved, frames: [], answers: [] });
  now.current.saved = saved;
  const keep = (s: Saved) => { saveSigns(s); setSaved(s); };

  useEffect(() => {
    let stop: (() => void) | undefined, gone = false;
    const onFrame = (seen: Seen) => {
      const n = now.current, c = canvas.current!, g = c.getContext("2d")!;
      g.clearRect(0, 0, c.width, c.height);
      g.fillStyle = "#F2B705";
      for (const p of seen?.outline ?? []) { g.beginPath(); g.arc(p.x * c.width, p.y * c.height, 5, 0, 7); g.fill(); }
      const a = seen ? closest(seen.dots, n.saved.recordings, n.saved.limit) : { name: "no_hand", distance: 0 };
      n.frames = [...n.frames.slice(-40), seen?.dots ?? null];
      n.answers = [...n.answers.slice(-40), a.name];
      setLive({ hand: !!seen, name: a.name, distance: a.distance });
    };
    watchHand(video.current!, onFrame).then(s => { if (gone) s(); else { stop = s; setCamera(""); } },
      e => setCamera(`The camera did not start (${e instanceof Error ? e.message : e}). Allow the camera for this page, and open it on this laptop: http://localhost:3000/signs`));
    return () => { gone = true; stop?.(); };
  }, []);

  // One recording: the hand held still for half a second, kept as one set of dots.
  const record = async (name: SignName) => {
    setBusy(name); setNote("");
    for (const n of [3, 2, 1]) { setNote(`Hold the hand shape… ${n}`); await sleep(700); }
    now.current.frames = [];
    await sleep(600);
    const got = now.current.frames.filter((d): d is Dots => !!d);
    const dots = got.length >= 4 ? mean(got) : null;
    if (!dots) setNote("No hand was seen. Nothing was recorded.");
    else if (got.some(d => distance(d, dots) > 0.12)) setNote("The hand moved. Nothing was recorded. Hold it still.");
    else {
      const s = now.current.saved;
      keep({ recordings: { ...s.recordings, [name]: [...s.recordings[name], dots].slice(-NEEDED) }, limit: s.limit }); // new recordings: the old score no longer counts
      setNote("Recorded.");
    }
    setBusy(null);
  };

  // 10 tries, 5 of each sign in a mixed order. The camera listens for 4 seconds: a sign held still is the answer.
  const score = async () => {
    setBusy("score"); setNote(""); setTries([]);
    const order = (["dont", "question"] as const).flatMap(s => Array<"dont" | "question">(5).fill(s)).map(s => [Math.random(), s] as const).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    const done: Try[] = [];
    for (const sign of order) {
      setAsking({ sign, phase: "ready" }); await sleep(2000);
      setAsking({ sign, phase: "now" }); now.current.answers = [];
      let got: Try["got"] = "not_sure";
      for (const end = Date.now() + 4000; Date.now() < end; await sleep(50)) { const h = held(now.current.answers); if (h) { got = h; break; } }
      done.push({ asked: sign, got }); setTries([...done]);
      setAsking(null); await sleep(900);
    }
    keep({ ...now.current.saved, score: { right: done.filter(t => t.got === t.asked).length, of: 10, at: new Date().toISOString() } });
    setBusy(null);
  };

  const sc = saved.score;
  const says = camera || (!live.hand ? "No hand in the picture."
    : `Hand seen. ${live.name === "not_sure" ? "Not sure: nothing would be sent" : live.name === "none" ? "No sign" : LABEL[live.name as SignName]?.[1] ?? ""}. ${live.distance === Infinity ? "Nothing recorded yet" : `${live.distance.toFixed(2)} from the closest recording`}`);
  return (
    <div className="page signs">
      <div>
        <h1>Signs, the class's own</h1>
        <div className="cam">
          <video ref={video} muted playsInline /><canvas ref={canvas} width="640" height="480" />
          {camera && <p>{camera}</p>}
          {asking && <div className={`asked ${asking.phase}`}><span><b>{LABEL[asking.sign][1]}</b><br />{asking.phase === "ready" ? "Get ready…" : "Show the sign now"}</span><span className="ur">{LABEL[asking.sign][0]}</span></div>}
        </div>
        <p className="seen">{camera ? "" : says}</p>
        <p>Two hand shapes, held still, that mean the same as the two buttons. Choose the two shapes with the class. These are the class's own signs.
          The camera picture is never saved and never sent: only the dots of the recordings are kept, on this laptop.</p>
      </div>
      <div>
        <h2>1. Record</h2>
        {(["dont", "question", "none"] as const).map(n => (
          <div key={n} className="rec">
            <span>{LABEL[n][0] && <span className="ur">{LABEL[n][0]}</span>}{LABEL[n][1]}</span>
            <b>{saved.recordings[n].length} of {NEEDED}</b>
            <button className="btn" disabled={!!busy || !!camera} onClick={() => record(n)}>{busy === n ? "Recording…" : "Record one"}</button>
            <button className="btn" disabled={!!busy || !saved.recordings[n].length} onClick={() => keep({ recordings: { ...saved.recordings, [n]: [] }, limit: saved.limit })}>Clear</button>
          </div>
        ))}
        <label className="rec close">How close a hand must be to a recording
          <input type="range" min="0.05" max="0.6" step="0.01" value={saved.limit} disabled={!!busy} onChange={e => keep({ recordings: saved.recordings, limit: Number(e.target.value) })} />
          <b>{saved.limit.toFixed(2)}</b>
        </label>
        <p className={note ? "plate" : "note"}>{note || "Smaller: fewer wrong answers, more \"not sure\". Changing a recording or this number clears the score."}</p>

        <h2>2. Ten tries</h2>
        <p>Do this in daylight, with the person who recorded the signs. Pass: {PASS} of 10 right.</p>
        {tries.length > 0 && (
          <ol className="tries">{tries.map((t, i) => (
            <li key={i}>{t.got === t.asked ? <Tick className="dot" /> : <svg className="dot miss" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44" /><path d="M34 34l32 32M66 34L34 66" /></svg>}
              Asked: {LABEL[t.asked][1]}. Seen: {t.got === "not_sure" ? "not sure" : LABEL[t.got][1]}. {t.got === t.asked ? "Right" : "Wrong"}</li>
          ))}</ol>
        )}
        {sc && !busy && <p className="reason">{sc.right} of {sc.of} right, on {new Date(sc.at).toLocaleString()}. {passed(saved) ? "Passed." : `Not passed: ${PASS} are needed.`}</p>}
        <button className="btn main" disabled={!!busy || !!camera || !ready(saved)} onClick={score}>{busy === "score" ? "Running…" : "Start 10 tries"}</button>
        {!ready(saved) && <p className="note">Record each of the three {NEEDED} times first.</p>}
      </div>
    </div>
  );
}
