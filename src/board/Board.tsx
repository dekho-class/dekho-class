import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { FromStudent } from "../shared/classroom";
import { ALL, chosen } from "../shared/contract";
import { press } from "../shared/buttons";
import { Icon } from "../shared/Icon";
import { HOW, type BoardState, type Msg } from "../shared/messages";
import { written } from "../shared/script";
import { SceneView } from "../drawing/SceneView";
import { DemoWords } from "./DemoWords";
import { PICTURES } from "../drawing/pictures";
import { addSentence, MAX_QUESTION } from "../hands/gestures";
import { requestClassNotes } from "./localNotes";
import { forwardKeys } from "../teacher/keys";
import { saveNotes } from "../teacher/notes";
import { applyCaptions, type Captions } from "../shared/captions";
import { TranscriptReader } from "../shared/TranscriptReader";

// How a board talks to the teacher window. On the teacher's laptop: between windows. On a student's device: over the network.
export type Link = (onState: (s: BoardState) => void, onCaptions: (update: Captions) => void) => { send: (m: FromStudent) => void; close: () => void };
const sameLaptop: Link = (onState, onCaptions) => {
  const c = new BroadcastChannel("dekho");
  c.onmessage = ({ data }: MessageEvent<Msg>) => {
    if (data.t === "state") onState(data.state);
    if (data.t === "captions") onCaptions(data.update);
  };
  const stopKeys = forwardKeys();
  return { send: m => c.postMessage(m satisfies Msg), close: () => { stopKeys(); c.close(); } };
};

// It brings Google's gesture recogniser with it, so it is loaded only when a student opens the camera.
const HandCamera = lazy(() => import("../hands/HandCamera"));

// The board owns nothing. It draws the state the teacher window sends, and reports taps, buttons and answers.
export function Board({ link = sameLaptop }: { link?: Link }) {
  const demo = link === sameLaptop && new URLSearchParams(location.search).has("stage");
  const [s, setS] = useState<BoardState>({ view: "blank", showLabels: true });
  const [captions, setCaptions] = useState<Captions>();
  const [hint, setHint] = useState(0); // presses of "I don't understand" with no part chosen
  const [writing, setWriting] = useState<string | null>(null); // a question in the student's own words. null: the box is closed
  const [hands, setHands] = useState(false); // the camera in that box: a hand shape adds a sentence
  const open = useRef<ReturnType<Link> | null>(null);
  const send = (m: FromStudent) => open.current?.send(m);

  useEffect(() => {
    let current: Captions | undefined;
    const l = (open.current = link(state => { setS(state); setHint(0); }, update => {
      const next = applyCaptions(current, update);
      if (!next) { open.current?.send({ t: "hello" }); return; }
      current = next;
      setCaptions(next);
    }));
    l.send({ t: "hello" });
    return () => l.close();
  }, [link]);

  const reading = captions && s.showLabels && (captions.lines.length || captions.preview || captions.status !== "paused");
  const withCaptions = (board: React.ReactNode) => !reading || !captions ? board : (
    <div className={board ? "caption-board" : "caption-board caption-only"}>
      <TranscriptReader key={captions.run} lines={captions.lines} preview={captions.preview} status={captions.status} />
      {board}
    </div>
  );
  if (s.view === "teacher_coming") return withCaptions(<Notice icon="hand" ur="استاد آ رہے ہیں" en="The teacher is coming" />);
  if (s.view === "done") return withCaptions(<Notice icon="tick" good ur="ٹھیک جواب" en="Right answers. Back to the lesson." />);
  if (s.view === "blank") return withCaptions(reading ? null : <Notice ur="استاد کی طرف دیکھیں" en="Look at your teacher" />);
  // "I have a question" works on every screen that has a lesson on it. It opens a box for the student's own words, at the
  // top of the screen so that a phone's keyboard does not cover it. Sent with or without words, it calls the teacher, with no AI.
  const callTeacher = <button className="help call" onPointerDown={press("wave")} onClick={() => setWriting(writing ?? "")}><Icon name="hand" /><span><span className="ur">میرا سوال ہے</span><small>I have a question</small></span></button>;
  const askBox = writing !== null && (
    <form className="askbox" onSubmit={e => { e.preventDefault(); send({ t: "ask", meaning: "question", input: "button", text: writing.trim() || undefined }); setWriting(null); setHands(false); }}>
      <label><span className="ur">اپنا سوال لکھیں (لکھنا ضروری نہیں)</span><small>Write your question. You can also send it empty.</small>
        <input type="text" dir="auto" maxLength={MAX_QUESTION} autoFocus autoComplete="off" value={writing} onChange={e => setWriting(e.target.value)} />
      </label>
      {/* On the teacher's laptop only: a browser gives no camera to a page that came over the class Wi-Fi. */}
      {link === sameLaptop && <button type="button" className="help plain" aria-pressed={hands} onClick={() => setHands(!hands)}><Icon name="camera" /><span><span className="ur">ہاتھ سے بتائیں</span><small>Use your hands</small></span></button>}
      <button className="help call"><span><span className="ur">استاد کو بلائیں</span><small>Call the teacher</small></span></button>
      <button type="button" className="help plain" onClick={() => { setWriting(null); setHands(false); }}><span><span className="ur">بند کریں</span><small>Close</small></span></button>
      {hands && <Suspense><HandCamera add={x => setWriting(w => addSentence(w ?? "", x))} /></Suspense>}
    </form>
  );
  // Two halves: the lesson, and beside it the teacher's sentence and the buttons. The buttons never change place.
  const screen = (top: React.ReactNode, lesson: React.ReactNode, side: React.ReactNode, buttons: React.ReactNode) => withCaptions(
    <div className={demo ? "board board-demo" : "board"}>
      <main className="lesson">{askBox}{top}{lesson}</main>
      <aside className="side">{side}<div className="press">{buttons}</div></aside>
    </div>
  );
  const title = s.showLabels && <span {...written(s.lesson?.title, "title")}>{s.lesson?.title}</span>; // the name can give the topic away
  if (s.view === "question" && s.question) {
    const q = s.question;
    return screen(<header className="top"><Steps nav={s.nav} />{title}</header>,
      <QuestionView key={q.id} s={s} answer={choice => send({ t: "answer", questionId: q.id, choice })} />,
      <p className="ask"><span className="ur">{ASK[q.kind][0]}</span><small>{ASK[q.kind][1]}</small></p>, callTeacher);
  }

  const live = s.view === "scene" && !s.explain;
  const alone = !s.scene && s.showLabels && !!s.said?.trim(); // a sentence with no drawing: "I don't understand" means all of it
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
    if (!ns.length && !alone) return setHint(h => h + 1); // a part must be chosen first: the line beside the buttons shakes
    send({ t: "ask", meaning: "dont_understand", input: "button" });
  };
  // The sentence under the drawing can be tapped too. A word that is the name of a part chooses that part, and lights
  // up with it. Anywhere else on the sentence chooses the whole drawing.
  const named = [...(s.scene?.items ?? [])].filter(x => x.label.trim()).sort((a, b) => b.label.length - a.label.length);
  const pieces = named.length && s.said ? s.said.split(new RegExp(`(${named.map(x => x.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`)) : [s.said || "\u00a0"];
  const go = (dir: -1 | 1) => send({ t: "go", dir });
  // One line that always tells the student what to do now.
  const [ur, en] = s.place ? [`آپ کی باری کا نمبر: ${s.place}`, `Your place in the line: ${s.place}`]
    : !parts && !alone ? ["", ""]
    : s.view === "thinking" ? ["ذرا انتظار کریں", "Please wait"]
    : s.explain ? ["دوبارہ غور سے دیکھیں", "Watch again carefully"]
    : alone ? ["سمجھ نہ آئے تو بٹن دبائیں", "If it is not clear, press the button"]
    : ns.length ? [`${got}۔ اب بٹن دبائیں`, `${gotEn}. Now press a button`]
    : ["جو حصہ سمجھ نہ آئے، اسے چھوئیں", "Tap the part you did not understand"];
  return screen(
    <header className="top">
      {s.explain ? ( // which kind of explanation is playing, and which picture of it
        <p className="how"><Icon name="again" /><span className="ur">{HOW[s.explain.way][0]}</span><small>{HOW[s.explain.way][1]}{s.explain.of > 1 && `, ${s.explain.n} of ${s.explain.of}`}</small></p>
      ) : s.nav?.n ? ( // the student may look back at any step the class was shown
        <nav>
          <button className="look" aria-label="Back" disabled={!live || s.nav.n <= 1} onClick={() => go(-1)}>◀ <span className="ur">پچھلا</span><small>Back</small></button>
          <Steps nav={s.nav} />
          <button className="look" aria-label="Next" disabled={!live || s.nav.n >= s.nav.of} onClick={() => go(1)}><span className="ur">اگلا</span><small>Next</small> ▶</button>
        </nav>
      ) : null}
      {link === sameLaptop && !s.explain && s.localNotesKey && !!s.nav?.of && <Notes key={s.localNotesKey} notesKey={s.localNotesKey} />}
      {title}
    </header>,
    <div className="boardScene">
      {s.scene ? <SceneView scene={s.scene} fit={s.fitTo ?? s.scene} slow={s.slow} showLabels={s.showLabels} onTap={live ? tap : undefined} />
        : s.image ? <img className="own" src={s.image} alt="" />
        : s.showLabels && (demo
          ? <DemoWords key={s.stepId} text={s.said ?? ""} />
          : <p {...written(s.said, "words")}>{s.said}</p>)}
    </div>,
    s.showLabels && s.said && (s.scene || s.image) ? (
      <section className="told">
        {!s.explain && <h2><span className="ur">استاد کہہ رہے ہیں</span><small>Your teacher is saying</small></h2>}
        <p {...written(s.said, live && parts ? "sub tap" : "sub")} onClick={live && parts ? () => tap(ALL) : undefined}>
          {pieces.map((w, i) => {
            const it = named.find(x => x.label === w);
            return it ? <span key={i} className={lit.includes(it.id) ? "word hl" : "word"} onClick={live ? e => { e.stopPropagation(); tap(it.id); } : undefined}>{w}</span> : w;
          })}
        </p>
      </section>
    ) : <section className="told" />,
    <>
      <p key={hint} className={hint ? "ack nudge" : "ack"}>
        <span className="ur">{ur}{s.view === "thinking" && !s.place && <i className="dots"> …</i>}</span><small>{en}</small>
      </p>
      {parts && s.scene!.items.length > 1 && <button className="help all" aria-pressed={whole} disabled={!live} onClick={() => tap(ALL)}><span className="ur">پوری تصویر</span><small>Whole drawing</small></button>}
      <button className={ns.length && live ? "help key ready" : "help key"} disabled={!live || (!parts && !alone)} onPointerDown={press("again")} onClick={dontUnderstand}><Icon name="again" /><span><span className="ur">سمجھ نہیں آیا</span><small>I don't understand</small></span></button>
      {callTeacher}
    </>,
  );
}

function Notice({ icon, good, ur, en }: { icon?: "hand" | "tick"; good?: boolean; ur: string; en: string }) {
  return <div className={good ? "board notice good" : icon ? "board notice" : "board notice quiet"}>{icon && <Icon name={icon} />}<p className="ur big">{ur}</p><p>{en}</p></div>;
}

// One mark for each step the class was shown. A long lesson gets the numbers alone.
function Steps({ nav }: { nav: BoardState["nav"] }) {
  if (!nav?.n) return <span />;
  if (nav.of > 7) return <b className="count">{nav.n} / {nav.of}</b>;
  return (
    <ol className="steps" aria-label={`Step ${nav.n} of ${nav.of}`}>
      {Array.from({ length: nav.of }, (_, i) => <li key={i} className={i + 1 === nav.n ? "now" : ""}>{i + 1}</li>)}
    </ol>
  );
}

function Notes({ notesKey }: { notesKey: string }) {
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const get = async () => {
    setBusy(true);
    setFailed(false);
    try { await saveNotes(await requestClassNotes(notesKey)); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  };
  const label = failed ? "Try downloading again" : busy ? "Preparing notes" : "Download class notes";
  return <button className="notes" title={label} aria-label={label} disabled={busy} aria-busy={busy} onPointerDown={press("drop")} onClick={get}>
    <Icon name="download" /><span className="ur" lang="ur" dir="rtl">{failed ? "دوبارہ کوشش کریں" : busy ? "تیاری جاری ہے" : "نوٹس ڈاؤن لوڈ کریں"}</span>
  </button>;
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
    <div className={q.kind === "gap" ? "question" : "question order"}>
      <div className="boardScene"><SceneView scene={q.scene} fit={q.scene} hide={q.hide} showLabels={s.showLabels} numbers={false} /></div>
      <div className="options">
        {q.options.map(o => (
          <button key={o} className={picked === o ? "card picked" : "card"} disabled={!!picked} onClick={() => { setPicked(o); answer(o); }}>
            {q.kind === "gap"
              ? <img src={q.srcs?.[o] ?? `/pictures/${PICTURES[o]?.file}`} alt="" />
              : s.stepScenes?.[o] && <SceneView scene={s.stepScenes[o]} fit={s.stepScenes[o]} showLabels={s.showLabels} numbers={false} />}
          </button>
        ))}
      </div>
    </div>
  );
}
