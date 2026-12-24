import { useEffect, useRef, useState } from "react";
import type { FromStudent } from "../shared/classroom";
import type { BoardState, Msg } from "../shared/messages";
import { SceneView } from "../drawing/SceneView";
import { PICTURES } from "../drawing/pictures";
import { closest, held, loadSigns, passed } from "../signs/match";
import { forwardKeys } from "../teacher/keys";

// How a board talks to the teacher window. On the teacher's laptop: between windows. On a student's device: over the network.
export type Link = (onState: (s: BoardState) => void) => { send: (m: FromStudent) => void; close: () => void };
const sameLaptop: Link = onState => {
  const c = new BroadcastChannel("dekho");
  c.onmessage = (e: MessageEvent<Msg>) => { if (e.data.t === "state") onState(e.data.state); };
  const stopKeys = forwardKeys();
  return { send: m => c.postMessage(m satisfies Msg), close: () => { stopKeys(); c.close(); } };
};

// The board owns nothing. It draws the state the teacher window sends, and reports taps, buttons and answers.
export function Board({ link = sameLaptop }: { link?: Link }) {
  const [s, setS] = useState<BoardState>({ view: "blank", showLabels: true });
  const [hint, setHint] = useState(0); // presses of "I don't understand" with no part chosen
  const open = useRef<ReturnType<Link> | null>(null);
  const send = (m: FromStudent) => open.current?.send(m);

  useEffect(() => {
    const l = (open.current = link(state => { setS(state); setHint(0); }));
    l.send({ t: "hello" });
    return () => l.close();
  }, [link]);

  // Signs do the same job as the two buttons, on a laptop where the class's own signs passed their 10 tries on /signs.
  // The camera listens for a few seconds only, after the student taps a part. Its picture is never saved or sent.
  // Anywhere else nothing here runs, and the buttons always work.
  const tapped = s.view === "scene" && !s.explain ? s.scene?.highlight : undefined;
  const [signing, setSigning] = useState(false);
  useEffect(() => {
    const saved = loadSigns();
    if (!tapped || !passed(saved)) return;
    let stop: (() => void) | undefined, over = false, timer = 0;
    const end = () => { over = true; clearTimeout(timer); stop?.(); setSigning(false); };
    const answers: string[] = [];
    import("../signs/camera").then(({ watchHand }) => watchHand(document.createElement("video"), seen => {
      answers.push(seen ? closest(seen.dots, saved.recordings, saved.limit).name : "no_hand");
      const sign = held(answers);
      if (!sign || over) return;
      end();
      send({ t: "ask", meaning: sign === "dont" ? "dont_understand" : "question", input: "sign" });
    })).then(off => {
      if (over) return off();
      stop = off; setSigning(true);
      timer = window.setTimeout(end, 6000);
    }, () => {}); // no camera: the buttons are still there
    return end;
  }, [tapped]);

  if (s.view === "teacher_coming") return (
    <div className="board center"><div className="huge">✋</div><p className="ur big">استاد آ رہے ہیں</p><p>The teacher is coming</p></div>
  );
  if (s.view === "done") return (
    <div className="board center good"><div className="huge">✓</div><p className="ur big">ٹھیک جواب</p><p>Right answers. Back to the lesson.</p></div>
  );
  // "I have a question" works on every screen that has a lesson on it: it calls the teacher, with no AI.
  const callTeacher = <button className="help" disabled={s.view === "blank"} onClick={() => send({ t: "ask", meaning: "question", input: "button" })}><span className="ur">میرا سوال ہے</span><small>I have a question</small></button>;
  if (s.view === "question" && s.question) return (
    <QuestionView key={s.question.id} s={s} callTeacher={callTeacher} answer={choice => send({ t: "answer", questionId: s.question!.id, choice })} />
  );

  const live = s.view === "scene" && !s.explain;
  const parts = !!s.scene; // the teacher's own picture or text has no parts to choose: only "I have a question" works there
  const part = s.scene?.highlight ? s.scene.items.findIndex(x => x.id === s.scene!.highlight) + 1 : 0;
  const dontUnderstand = () => {
    if (!part) return setHint(h => h + 1); // a part must be chosen first: the line beside the buttons shakes
    send({ t: "ask", meaning: "dont_understand", input: "button" });
  };
  const go = (dir: -1 | 1) => send({ t: "go", dir });
  // One line that always tells the student what to do now.
  const [ur, en] = s.view === "blank" ? ["", ""]
    : s.place ? [`آپ کی باری کا نمبر: ${s.place}`, `Your place in the line: ${s.place}`]
    : !parts ? ["", ""]
    : s.view === "thinking" ? ["ذرا انتظار کریں", "Please wait"]
    : s.explain ? ["دوبارہ غور سے دیکھیں", "Watch again carefully"]
    : part && signing ? [`✓ حصہ ${part} چن لیا۔ اشارہ کریں یا بٹن دبائیں`, `Part ${part} chosen. Show a sign, or press a button`]
    : part ? [`✓ حصہ ${part} چن لیا۔ اب بٹن دبائیں`, `Part ${part} chosen. Now press a button`]
    : ["جو حصہ سمجھ نہ آئے، اسے چھوئیں", "Tap the part you did not understand"];
  return (
    <div className="board">
      {s.explain ? ( // which kind of explanation is playing, and which picture of it
        <div className="top how"><p><span className="ur">{HOW[s.explain.way][0]}</span><small>{HOW[s.explain.way][1]} · {s.explain.n} / {s.explain.of}</small></p></div>
      ) : s.nav?.n ? ( // the student may look back at any step the class was shown
        <div className="top">
          <button disabled={!live || s.nav.n <= 1} onClick={() => go(-1)}>◀ <span className="ur">پچھلا</span><small>Back</small></button>
          <p>{s.nav.n} / {s.nav.of}<small>Step {s.nav.n} of {s.nav.of}</small></p>
          <button disabled={!live || s.nav.n >= s.nav.of} onClick={() => go(1)}><span className="ur">اگلا</span><small>Next</small> ▶</button>
        </div>
      ) : null}
      <div className="boardScene">
        {s.scene ? <SceneView scene={s.scene} slow={s.slow} showLabels={s.showLabels} onTap={live ? itemId => send({ t: "tap", itemId }) : undefined} />
          : s.image ? <img className="own" src={s.image} alt="" />
          : s.showLabels && <p className="ur words">{s.said}</p>}
      </div>
      {s.showLabels && (s.scene || s.image) && <p className="sub ur">{s.said || "\u00a0"}</p>}
      <div className="bar">
        <p key={hint} className={hint ? "ack nudge" : "ack"}>
          <span className="ur">{ur}{s.view === "thinking" && !s.place && <i className="dots"> …</i>}</span><small>{en}</small>
        </p>
        <button className="help" disabled={!live || !parts} onClick={dontUnderstand}><span className="ur">سمجھ نہیں آیا</span><small>I don't understand</small></button>
        {callTeacher}
      </div>
    </div>
  );
}

// The kinds of explanation, named on the board while one plays.
const HOW: Record<string, [string, string]> = {
  replay_slower: ["دوبارہ، آہستہ آہستہ", "Again, slowly"],
  go_back_one_step: ["ایک قدم پیچھے سے", "From one step back"],
  smaller_steps: ["تھوڑا تھوڑا کر کے", "Bit by bit"],
  everyday_example: ["روزمرہ کی مثال", "An everyday example"],
};

const ASK = {
  gap: ["؟ کی جگہ کون سی تصویر آئے گی", "Which picture goes in place of the ?"],
  next: ["اس کے بعد کیا ہوا؟", "What happened after this?"],
  before: ["اس سے پہلے کیا ہوا؟", "What happened before this?"],
};

function QuestionView({ s, answer, callTeacher }: { s: BoardState; answer: (choice: string) => void; callTeacher: React.ReactNode }) {
  const q = s.question!;
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <div className="board question">
      <div className="corner">{callTeacher}</div>
      <div className="boardScene"><SceneView scene={q.scene} hide={q.hide} showLabels={s.showLabels} numbers={false} /></div>
      <p className="ask"><span className="ur">{ASK[q.kind][0]}</span><small>{ASK[q.kind][1]}</small></p>
      <div className="options">
        {q.options.map(o => (
          <button key={o} className={picked === o ? "picked" : ""} disabled={!!picked} onClick={() => { setPicked(o); answer(o); }}>
            {q.kind === "gap"
              ? <img src={q.srcs?.[o] ?? `/pictures/${PICTURES[o]?.file}`} alt="" />
              : s.stepScenes?.[o] && <SceneView scene={s.stepScenes[o]} showLabels={s.showLabels} numbers={false} />}
          </button>
        ))}
      </div>
    </div>
  );
}
