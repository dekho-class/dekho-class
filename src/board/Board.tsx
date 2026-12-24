import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { FromStudent } from "../shared/classroom";
import { ALL, chosen } from "../shared/contract";
import { HOW, type BoardState, type Msg } from "../shared/messages";
import { SceneView } from "../drawing/SceneView";
import { Tick } from "../drawing/Ring";
import { PICTURES } from "../drawing/pictures";
import { closest, held, loadSigns, passed } from "../signs/match";
import { forwardKeys } from "../teacher/keys";

const Hand = () => ( // a raised hand, drawn like the pictures: a black outline, white inside
  <svg viewBox="0 0 100 100" aria-hidden="true">
    {([["var(--ink)", 17], ["var(--safaid)", 10]] as const).map(([c, w]) => (
      <g key={w} stroke={c} fill={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
        <path d="M35 55V24M47 50V15M59 50V18M71 56V28M35 62L22 50" /><path d="M36 54H70V72Q68 86 53 86Q40 86 35 70Z" />
      </g>
    ))}
  </svg>
);
const Chevron = ({ back }: { back?: boolean }) => <svg viewBox="0 0 14 22" aria-hidden="true"><path d={back ? "M11 3L3 11l8 8" : "M3 3l8 8-8 8"} /></svg>;

// A screen with one word on it: the teacher is coming, right answers, waiting to be let in.
export const One = ({ ur, en, fixed }: { ur: string; en: string; fixed?: boolean }) => (
  <div className="board"><div className="surface one">
    {fixed ? <Tick /> : <Hand />}<p className="ur">{ur}</p><p>{en}</p>
  </div></div>
);

const SMALL = window.matchMedia("(max-width: 600px)");
const useSmall = () => useSyncExternalStore(f => { SMALL.addEventListener("change", f); return () => SMALL.removeEventListener("change", f); }, () => SMALL.matches);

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
  const small = useSmall();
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

  if (s.view === "teacher_coming") return <One ur="استاد آ رہے ہیں" en="The teacher is coming" />;
  if (s.view === "done") return <One fixed ur="ٹھیک جواب" en="Right answers. Back to the lesson." />;
  // "I have a question" works on every screen that has a lesson on it. It opens a box for the student's own words, at the
  // top of the screen so that a phone's keyboard does not cover it. Sent with or without words, it calls the teacher, with no AI.
  const callTeacher = <button className="btn question" disabled={s.view === "blank"} onClick={() => setWriting(writing ?? "")}><span className="ur">میرا سوال ہے</span><small>I have a question</small></button>;
  const askBox = writing !== null && s.view !== "blank" && (
    <form className="askbox" onSubmit={e => { e.preventDefault(); send({ t: "ask", meaning: "question", input: "button", text: writing.trim() || undefined }); setWriting(null); }}>
      <label><span className="ur">اپنا سوال لکھیں (لکھنا ضروری نہیں)</span><small>Write your question. You can also send it empty.</small>
        <input type="text" dir="auto" maxLength={200} autoFocus autoComplete="off" value={writing} onChange={e => setWriting(e.target.value)} />
      </label>
      <button className="btn main"><span className="ur">استاد کو بلائیں</span><small>Call the teacher</small></button>
      <button type="button" className="btn" onClick={() => setWriting(null)}><span className="ur">بند کریں</span><small>Close</small></button>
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
    if (!ns.length) return setHint(h => h + 1); // a part must be chosen first: the line beside the buttons turns yellow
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
    : ns.length && signing ? [`${got}۔ اشارہ کریں یا بٹن دبائیں`, `${gotEn}. Show a sign, or press a button`]
    : ns.length ? [`${got}۔ اب بٹن دبائیں`, `${gotEn}. Now press a button`]
    : ["جو حصہ سمجھ نہ آئے، اسے چھوئیں", "Tap the part you did not understand"];
  const waiting = !!s.place || s.view === "thinking";
  const pressed = live && ns.length > 0;
  return (
    <div className="board">
      {askBox}
      <div className="surface">
        {s.scene ? <SceneView scene={s.scene} slow={s.slow} showLabels={s.showLabels} trim={small} onTap={live ? tap : undefined} />
          : s.image ? <img className="own" src={s.image} alt="" />
          : s.showLabels && <p className="ur words">{s.said}</p>}
      </div>
      {(s.explain || s.nav?.n || s.said) && s.view !== "blank" && (
        <div className="saidRow">
          {s.explain ? ( // which picture of the explanation is playing
            <div className="pips">{Array.from({ length: s.explain.of }, (_, i) => <i key={i} className={i < s.explain!.n ? "on" : ""} />)}<small>{s.explain.n} / {s.explain.of}</small></div>
          ) : s.nav?.n ? ( // the student may look back at any step the class was shown
            <button className="btn step" disabled={!live || s.nav.n <= 1} onClick={() => go(-1)}><Chevron back /><span className="ur">پچھلا</span><small>Back</small></button>
          ) : null}
          {s.showLabels && (s.scene || s.image) ? (
            <p className={"said ur" + (live && parts ? " tap" : "") + (pieces.join("").length > 110 ? " long" : "")} onClick={live && parts ? () => tap(ALL) : undefined}>
              {pieces.map((w, i) => {
                const it = named.find(x => x.label === w);
                return it ? <span key={i} className={lit.includes(it.id) ? "word hl" : "word"} onClick={live ? e => { e.stopPropagation(); tap(it.id); } : undefined}>{w}</span> : w;
              })}
            </p>
          ) : <span className="said" />}
          {s.explain ? ( // which kind of explanation it is
            <div className="how"><span className="ur">{HOW[s.explain.way][0]}</span><small>{HOW[s.explain.way][1]}</small></div>
          ) : s.nav?.n ? (
            <button className="btn step" disabled={!live || s.nav.n >= s.nav.of} onClick={() => go(1)}><span className="ur">اگلا</span><small>Next</small><Chevron /></button>
          ) : null}
        </div>
      )}
      <div className="bar">
        {callTeacher}
        {(parts || s.view === "blank") && <button className={pressed ? "btn dont stuck" : "btn dont"} disabled={!live} onClick={dontUnderstand}><span className="ur">سمجھ نہیں آیا</span><small>I don't understand</small></button>}
        {parts && s.scene!.items.length > 1 && <button className="btn" aria-pressed={whole} disabled={!live} onClick={() => tap(ALL)}><span className="ur">پوری تصویر</span><small>Whole drawing</small></button>}
        {ur && <p className={waiting || hint ? "ack plate" : "ack"}><span className="ur">{ur}</span><small>{en}</small></p>}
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
    <div className={q.kind === "gap" ? "board question" : "board question steps"}>
      {askBox}
      <div className="surface"><SceneView scene={q.scene} hide={q.hide} showLabels={s.showLabels} numbers={false} trim /></div>
      <p className="ask"><span className="ur">{ASK[q.kind][0]}</span><small>{ASK[q.kind][1]}</small></p>
      <div className="options">
        {q.options.map(o => (
          <button key={o} className={picked === o ? "picked" : ""} disabled={!!picked} onClick={() => { setPicked(o); answer(o); }}>
            {q.kind === "gap"
              ? <img src={q.srcs?.[o] ?? `/pictures/${PICTURES[o]?.file}`} alt="" />
              : s.stepScenes?.[o] && <SceneView scene={s.stepScenes[o]} showLabels={s.showLabels} numbers={false} trim />}
          </button>
        ))}
      </div>
      <div className="bar">{callTeacher}</div>
    </div>
  );
}
