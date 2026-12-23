import { useEffect, useRef, useState } from "react";
import type { BoardState, Msg } from "../shared/messages";
import { SceneView } from "../drawing/SceneView";
import { PICTURES } from "../drawing/pictures";
import { forwardKeys } from "../teacher/keys";

// The board owns nothing. It draws the state the teacher window sends, and reports taps, buttons and answers.
export function Board() {
  const [s, setS] = useState<BoardState>({ view: "blank", showLabels: true });
  const [hint, setHint] = useState(false);
  const ch = useRef<BroadcastChannel | null>(null);
  const send = (m: Msg) => ch.current?.postMessage(m);

  useEffect(() => {
    const c = (ch.current = new BroadcastChannel("dekho"));
    c.onmessage = (e: MessageEvent<Msg>) => { if (e.data.t === "state") { setS(e.data.state); setHint(false); } };
    c.postMessage({ t: "hello" } satisfies Msg);
    const stopKeys = forwardKeys();
    return () => { stopKeys(); c.close(); };
  }, []);

  if (s.view === "teacher_coming") return (
    <div className="board center"><div className="huge">✋</div><p className="ur big">استاد آ رہے ہیں</p><p>The teacher is coming</p></div>
  );
  if (s.view === "question" && s.question) return (
    <QuestionView key={s.question.id} s={s} answer={choice => send({ t: "answer", questionId: s.question!.id, choice })} />
  );

  const live = s.view === "scene";
  const ask = (meaning: "dont_understand" | "question") => {
    if (meaning === "dont_understand" && !s.scene?.highlight) return setHint(true); // tap a part first
    send({ t: "ask", meaning, input: "button" });
  };
  return (
    <div className="board">
      <div className="boardScene">
        {s.scene && <SceneView scene={s.scene} slow={s.slow} showLabels={s.showLabels} onTap={live ? itemId => send({ t: "tap", itemId }) : undefined} />}
      </div>
      <div className="bar">
        <span className="ack ur">
          {s.view === "thinking" ? <>✓ دیکھ لیا <i className="dots">…</i></> : hint ? "پہلے تصویر کا کوئی حصہ چھوئیں" : s.ack === "seen" ? "✓ دیکھ لیا" : ""}
        </span>
        <button className="help" disabled={!live} onClick={() => ask("dont_understand")}><span className="ur">سمجھ نہیں آیا</span><small>I don't understand</small></button>
        <button className="help" disabled={!live} onClick={() => ask("question")}><span className="ur">میرا سوال ہے</span><small>I have a question</small></button>
      </div>
    </div>
  );
}

const ASK = {
  gap: ["؟ کی جگہ کون سی تصویر آئے گی", "Which picture goes in place of the ?"],
  next: ["اس کے بعد کیا ہوا؟", "What happened after this?"],
  before: ["اس سے پہلے کیا ہوا؟", "What happened before this?"],
};

function QuestionView({ s, answer }: { s: BoardState; answer: (choice: string) => void }) {
  const q = s.question!;
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <div className="board question">
      <div className="boardScene"><SceneView scene={q.scene} hide={q.hide} showLabels={s.showLabels} numbers={false} /></div>
      <p className="ask"><span className="ur">{ASK[q.kind][0]}</span><small>{ASK[q.kind][1]}</small></p>
      <div className="options">
        {q.options.map(o => (
          <button key={o} className={picked === o ? "picked" : ""} disabled={!!picked} onClick={() => { setPicked(o); answer(o); }}>
            {q.kind === "gap"
              ? <img src={`/pictures/${PICTURES[o]?.file}`} alt="" />
              : s.stepScenes?.[o] && <SceneView scene={s.stepScenes[o]} showLabels={s.showLabels} numbers={false} />}
          </button>
        ))}
      </div>
    </div>
  );
}
