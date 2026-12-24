import { useEffect, useRef, useState } from "react";
import type { FromStudent } from "../shared/classroom";
import { ALL, chosen } from "../shared/contract";
import { HOW, type BoardState, type Msg } from "../shared/messages";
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
  const [writing, setWriting] = useState<string | null>(null); // a question in the student's own words. null: the box is closed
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
  // "I have a question" works on every screen that has a lesson on it. It opens a box for the student's own words, at the
  // top of the screen so that a phone's keyboard does not cover it. Sent with or without words, it calls the teacher, with no AI.
  const callTeacher = <button className="help" disabled={s.view === "blank"} onClick={() => setWriting(writing ?? "")}><span className="ur">میرا سوال ہے</span><small>I have a question</small></button>;
  const askBox = writing !== null && s.view !== "blank" && (
    <form className="askbox" onSubmit={e => { e.preventDefault(); send({ t: "ask", meaning: "question", input: "button", text: writing.trim() || undefined }); setWriting(null); }}>
      <label><span className="ur">اپنا سوال لکھیں (لکھنا ضروری نہیں)</span><small>Write your question. You can also send it empty.</small>
        <input type="text" dir="auto" maxLength={200} autoFocus autoComplete="off" value={writing} onChange={e => setWriting(e.target.value)} />
      </label>
      <button className="help"><span className="ur">استاد کو بلائیں</span><small>Call the teacher</small></button>
      <button type="button" className="help all" onClick={() => setWriting(null)}><span className="ur">بند کریں</span><small>Close</small></button>
    </form>
  );
  if (s.view === "question" && s.question) return (
    <QuestionView key={s.question.id} s={s} askBox={askBox} callTeacher={callTeacher} answer={choice => send({ t: "answer", questionId: s.question!.id, choice })} />
  );

  const live = s.view === "scene" && !s.explain;
  const parts = !!s.scene; // the teacher's own picture or text has no parts to choose: only "I have a question" works there
  // What is chosen: one part, several, or the whole drawing. A tap on a part adds it, a second tap takes it out again.
  const lit = chosen(s.scene?.highlight);
  const ns = lit.map(id => s.scene!.items.findIndex(x => x.id === id) + 1).filter(Boolean);
  const whole = ns.length > 1 && ns.length === s.scene!.items.length;
  const [got, gotEn] = whole ? ["پوری تصویر چن لی", "The whole drawing chosen"]
    : ns.length > 1 ? [`حصے ${ns.join("، ")} چن لیے`, `Parts ${ns.join(", ")} chosen`]
    : [`حصہ ${ns[0]} چن لیا`, `Part ${ns[0]} chosen`];
  const tap = (itemId: string) => send({ t: "tap", itemId });
  const dontUnderstand = () => {
    if (!ns.length) return setHint(h => h + 1); // a part must be chosen first: the line beside the buttons shakes
    send({ t: "ask", meaning: "dont_understand", input: "button" });
  };
  // The sentence under the drawing can be tapped too. A word that is the name of a part chooses that part, and lights
  // up with it. Anywhere else on the sentence chooses the whole drawing.
  const named = [...(s.scene?.items ?? [])].filter(x => x.label.trim()).sort((a, b) => b.label.length - a.label.length);
  const pieces = named.length && s.said ? s.said.split(new RegExp(`(${named.map(x => x.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`)) : [s.said || "\u00a0"];
  const go = (dir: -1 | 1) => send({ t: "go", dir });
  // One line that always tells the student what to do now.
  const [ur, en] = s.view === "blank" ? ["", ""]
    : s.place ? [`آپ کی باری کا نمبر: ${s.place}`, `Your place in the line: ${s.place}`]
    : !parts ? ["", ""]
    : s.view === "thinking" ? ["ذرا انتظار کریں", "Please wait"]
    : s.explain ? ["دوبارہ غور سے دیکھیں", "Watch again carefully"]
    : ns.length && signing ? [`✓ ${got}۔ اشارہ کریں یا بٹن دبائیں`, `${gotEn}. Show a sign, or press a button`]
    : ns.length ? [`✓ ${got}۔ اب بٹن دبائیں`, `${gotEn}. Now press a button`]
    : ["جو حصہ سمجھ نہ آئے، اسے چھوئیں", "Tap the part you did not understand"];
  return (
    <div className="board">
      {askBox}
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
        {s.scene ? <SceneView scene={s.scene} slow={s.slow} showLabels={s.showLabels} onTap={live ? tap : undefined} />
          : s.image ? <img className="own" src={s.image} alt="" />
          : s.showLabels && <p className="ur words">{s.said}</p>}
      </div>
      {s.showLabels && (s.scene || s.image) && (
        <p className={live && parts ? "sub ur tap" : "sub ur"} onClick={live && parts ? () => tap(ALL) : undefined}>
          {pieces.map((w, i) => {
            const it = named.find(x => x.label === w);
            return it ? <span key={i} className={lit.includes(it.id) ? "word hl" : "word"} onClick={live ? e => { e.stopPropagation(); tap(it.id); } : undefined}>{w}</span> : w;
          })}
        </p>
      )}
      <div className="bar">
        <p key={hint} className={hint ? "ack nudge" : "ack"}>
          <span className="ur">{ur}{s.view === "thinking" && !s.place && <i className="dots"> …</i>}</span><small>{en}</small>
        </p>
        {parts && s.scene!.items.length > 1 && <button className="help all" aria-pressed={whole} disabled={!live} onClick={() => tap(ALL)}><span className="ur">پوری تصویر</span><small>Whole drawing</small></button>}
        <button className="help" disabled={!live || !parts} onClick={dontUnderstand}><span className="ur">سمجھ نہیں آیا</span><small>I don't understand</small></button>
        {callTeacher}
      </div>
    </div>
  );
}

const ASK = {
  gap: ["؟ کی جگہ کون سی تصویر آئے گی", "Which picture goes in place of the ?"],
  next: ["اس کے بعد کیا ہوا؟", "What happened after this?"],
  before: ["اس سے پہلے کیا ہوا؟", "What happened before this?"],
};

function QuestionView({ s, answer, askBox, callTeacher }: { s: BoardState; answer: (choice: string) => void; askBox: React.ReactNode; callTeacher: React.ReactNode }) {
  const q = s.question!;
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <div className="board question">
      {askBox || <div className="corner">{callTeacher}</div>}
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
