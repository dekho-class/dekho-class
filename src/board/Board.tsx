import { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { FromStudent } from "../shared/classroom";
import { ALL, chosen } from "../shared/contract";
import { press } from "../shared/buttons";
import { Icon } from "../shared/Icon";
import { place, T, t, useLang } from "../shared/lang";
import { HOW, type BoardState, type Msg, type Turn } from "../shared/messages";
import { written } from "../shared/script";
import { SceneView } from "../drawing/SceneView";
import { FitWords } from "./FitWords";
import { PICTURES } from "../drawing/pictures";
import { addSentence, MAX_QUESTION } from "../hands/gestures";
import { requestClassNotes } from "./localNotes";
import { forwardKeys } from "../teacher/keys";
import { saveNotes } from "../teacher/notes";
import { applyCaptions, type Captions } from "../shared/captions";
import type { Sign } from "../shared/school";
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

const canCamera = () => window.isSecureContext && !!navigator.mediaDevices; // on this laptop. A page that came over the class Wi-Fi gets no camera

// The board owns nothing. It draws the state the teacher window sends, and reports taps, buttons and answers.
// tools: what a student's own page adds to the top line.
// signs: the class's own signs, for the camera in the question box.
export function Board({ link = sameLaptop, tools, signs }: { link?: Link; tools?: React.ReactNode; signs?: Sign[] }) {
  useLang();
  const [s, setS] = useState<BoardState>({ view: "blank", showLabels: true });
  const [captions, setCaptions] = useState<Captions>();
  const [hint, setHint] = useState(0); // presses of "I don't understand" with nothing chosen
  const [marked, setMarked] = useState<{ line: number | null; words: string } | null>(null); // words chosen in the teacher's words
  const [writing, setWriting] = useState<string | null>(null); // a question in the student's own words. null: the box is closed
  const [hands, setHands] = useState(false); // the camera in that box: a hand shape adds a sentence
  const open = useRef<ReturnType<Link> | null>(null);
  const send = (m: FromStudent) => open.current?.send(m);

  useEffect(() => {
    let current: Captions | undefined;
    const l = (open.current = link(state => { setS(state); setHint(0); }, update => {
      const next = applyCaptions(current, update);
      if (!next) { open.current?.send({ t: "hello" }); return; }
      if (next.run !== current?.run) setMarked(null);
      current = next;
      setCaptions(next);
    }));
    l.send({ t: "hello" });
    return () => l.close();
  }, [link]);

  const reading = !!captions && s.showLabels && !!(captions.lines.length || captions.preview || captions.status !== "paused");
  const live = s.view === "scene" && !s.explain;
  const parts = !!s.scene; // the teacher's own picture or text has no parts to choose
  const alone = s.view === "scene" && !s.scene && s.showLabels && !!s.said?.trim(); // a sentence with no drawing: "I don't understand" means all of it
  // What is chosen: one part, several, or the whole drawing. A tap on a part adds it, a second tap takes it out again.
  const lit = chosen(s.scene?.highlight);
  const ns = live ? lit.map(id => s.scene!.items.findIndex(x => x.id === id) + 1).filter(Boolean) : [];
  const whole = ns.length > 1 && ns.length === s.scene!.items.length;
  const free = live || s.view === "blank"; // nobody is helping this student just now
  const tap = (itemId: string) => { setMarked(null); send({ t: "tap", itemId }); };
  const dontUnderstand = () => {
    if (marked) { send({ t: "ask", meaning: "dont_understand", input: "button", words: marked.words.slice(0, 600) }); setMarked(null); return; }
    if (!ns.length && !alone) return setHint(h => h + 1); // something must be chosen first: the line beside the buttons shakes
    send({ t: "ask", meaning: "dont_understand", input: "button" });
  };
  const look = (dir: -1 | 1) => send({ t: "go", dir });

  // One line that always tells the student what to do now.
  const [ur, en] = s.view === "teacher_coming" || s.view === "done" ? ["", ""]
    : s.place ? [`آپ کی باری کا نمبر: ${s.place}`, `Your place in the line: ${s.place}`]
    : s.view === "thinking" ? ["ذرا انتظار کریں", "Please wait"]
    : s.view === "question" || s.view === "quiz" ? ["ایک جواب چنیں", "Choose one answer"]
    : s.turn?.go === "question" ? ["دیکھ لیں تو سوال پر واپس جائیں", "Then go back to the question"]
    : s.explain || s.view === "words" ? ["آرام سے دیکھیں۔ جلدی نہیں ہے", "Take your time. Go on when you are ready"]
    : marked ? ["یہ الفاظ چن لیے۔ اب بٹن دبائیں", "Words chosen. Now press the button"]
    : whole ? ["پوری تصویر چن لی۔ اب بٹن دبائیں", "The whole drawing chosen. Now press the button"]
    : ns.length ? [`${ns.length > 1 ? "حصے" : "حصہ"} ${ns.join("، ")} چن ${ns.length > 1 ? "لیے" : "لیا"}۔ اب بٹن دبائیں`, `Part ${ns.join(", ")} chosen. Now press the button`]
    : alone ? ["سمجھ نہ آئے تو بٹن دبائیں", "If it is not clear, press the button"]
    : parts || reading ? ["جو سمجھ نہ آئے، اسے چھوئیں", "Tap what you did not understand"] : ["", ""];

  const askBox = writing !== null && (
    <form className="askbox" onSubmit={e => { e.preventDefault(); send({ t: "ask", meaning: "question", input: "button", text: writing.trim() || undefined }); setWriting(null); setHands(false); }}>
      <label><T en="Write your question. You can also send it empty." ur="اپنا سوال لکھیں۔ خالی بھی بھیج سکتے ہیں۔" />
        <input type="text" dir="auto" maxLength={MAX_QUESTION} autoFocus autoComplete="off" value={writing} onChange={e => setWriting(e.target.value)} />
      </label>
      <div className="row">
        <button className="btn call"><T en="Call the teacher" ur="استاد کو بلائیں" /></button>
        {canCamera() && <button type="button" className="btn" aria-pressed={hands} onClick={() => setHands(!hands)}><Icon name="camera" /><T en="Use your hands" ur="ہاتھ سے بتائیں" /></button>}
        <button type="button" className="btn" onClick={() => { setWriting(null); setHands(false); }}><T en="Close" ur="بند کریں" /></button>
      </div>
      {hands && <Suspense><HandCamera signs={signs} add={x => setWriting(w => addSentence(w ?? "", x))} /></Suspense>}
    </form>
  );

  // The sentence under the drawing can be tapped too. A word that is the name of a part chooses that part, and lights
  // up with it. Anywhere else on the sentence chooses the whole drawing.
  const named = [...(s.scene?.items ?? [])].filter(x => x.label.trim()).sort((a, b) => b.label.length - a.label.length);
  const pieces = named.length && s.said ? s.said.split(new RegExp(`(${named.map(x => x.label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`)) : [s.said ?? ""];
  const sentence = s.showLabels && s.said && (s.scene || s.image) && (
    <p {...written(s.said, live && parts ? "sub tap" : "sub")} onClick={live && parts ? () => tap(ALL) : undefined}>
      {pieces.map((w, i) => {
        const it = named.find(x => x.label === w);
        return it ? <span key={i} className={lit.includes(it.id) ? "word hl" : "word"} onClick={live ? e => { e.stopPropagation(); tap(it.id); } : undefined}>{w}</span> : w;
      })}
    </p>
  );
  // The student moves on when they are ready, and can come back from the question to the explanation.
  const go = (to: Turn) => () => send({ t: "turn", to });
  const turn = s.turn && (
    <div className="turn">
      {s.turn.again && <button className="btn" onClick={go("again")}><Icon name="again" /><T en="See the explanation again" ur="وضاحت دوبارہ دیکھیں" /></button>}
      {s.turn.back && <button className="btn" onClick={go("back")}><Icon name="back" /><T en="Picture before" ur="پچھلی تصویر" /></button>}
      {s.turn.next && <button className={s.turn.go ? "btn" : "btn primary"} onClick={go("next")}><T en="Next picture" ur="اگلی تصویر" /><Icon name="next" /></button>}
      {s.turn.go && <button className="btn primary" onClick={go("go")}>{s.turn.go === "ready" ? <T en="I'm ready for the question" ur="میں سوال کے لیے تیار ہوں" /> : <T en="Back to the question" ur="سوال پر واپس" />}</button>}
    </div>
  );
  const lesson = s.view === "teacher_coming" ? <Notice icon="hand" ur="استاد آ رہے ہیں" en="The teacher is coming" />
    : s.view === "done" ? <Notice icon="tick" good ur="ٹھیک جواب" en="Right. Back to the lesson." />
    : s.view === "question" && s.question ? <QuestionView key={s.question.id} s={s} answer={choice => send({ t: "answer", questionId: s.question!.id, choice })} />
    : s.view === "words" && s.words ? (
      <div className="in-words"><blockquote {...written(s.words.about)}>{s.words.about}</blockquote><p {...written(s.words.text)}>{s.words.text}</p></div>)
    : s.view === "quiz" && s.quiz ? <Quiz key={s.quiz.id} quiz={s.quiz} answer={choice => send({ t: "answer", questionId: s.quiz!.id, choice })} />
    : s.view === "blank" ? (reading ? <Notice icon="picture" ur="تصویر یہاں آئے گی" en="The drawing will come here" /> : <Notice icon="book" ur="استاد کی طرف دیکھیں" en="Look at your teacher" />)
    : <>
        <div className="boardScene">
          {s.scene ? <SceneView scene={s.scene} fit={s.fitTo ?? s.scene} slow={s.slow} showLabels={s.showLabels} onTap={live ? tap : undefined} />
            : s.image ? <img className="own" src={s.image} alt="" />
            : s.showLabels && <FitWords key={s.stepId} text={s.said ?? ""} />}
        </div>
        {sentence}
        {s.tell && s.showLabels && <p {...written(s.tell, "tell")}>{s.tell}</p>}
      </>;

  const how = HOW[s.explain?.way ?? "simple_words"];
  return (
    <div className={reading ? "board reading" : "board"} {...place()}>
      <main className="lesson">
        <header className="top">
          {s.explain || s.view === "words" ? ( // which kind of explanation is playing, and which picture of it
            <p className="how"><Icon name="again" /><T en={how[1]} ur={how[0]} />{s.explain && s.explain.of > 1 && <b dir="ltr">{s.explain.n} / {s.explain.of}</b>}</p>
          ) : s.nav?.n ? ( // the student may look back at any step the class was shown
            <nav>
              <button className="btn look" aria-label={t("Back", "پچھلا")} disabled={!live || s.nav.n <= 1} onClick={() => look(-1)}><Icon name="back" /></button>
              <Steps nav={s.nav} />
              <button className="btn look" aria-label={t("Next", "اگلا")} disabled={!live || s.nav.n >= s.nav.of} onClick={() => look(1)}><Icon name="next" /></button>
            </nav>
          ) : null}
          {s.showLabels && <b {...written(s.lesson?.title, "title")}>{s.lesson?.title}</b>}
          {tools ?? (s.localNotesKey && !!s.nav?.of && <Notes key={s.localNotesKey} notesKey={s.localNotesKey} />)}
        </header>
        {askBox}{lesson}{turn}
      </main>
      {/* The peacock side: what the teacher says, and under it the two buttons that never change place */}
      <aside className="side">
        {reading && <TranscriptReader key={captions.run} lines={captions.lines} preview={captions.preview} status={captions.status} marked={marked} onMark={free ? setMarked : undefined} />}
        <div className="press">
          <p key={hint} className={hint ? "ack nudge" : "ack"}><T en={en} ur={ur} />{s.view === "thinking" && !s.place && <i className="dots"> …</i>}</p>
          {parts && s.view === "scene" && s.scene!.items.length > 1 && <button className="btn whole" aria-pressed={whole} disabled={!live} onClick={() => tap(ALL)}><span><T en="Whole drawing" ur="پوری تصویر" /></span></button>}
          <button className={(ns.length || marked) && free ? "btn primary help ready" : "btn primary help"} disabled={!free || (!parts && !alone && !reading)} onPointerDown={press("again")} onClick={dontUnderstand}><Icon name="again" /><span><T en="I don't understand" ur="سمجھ نہیں آیا" /></span></button>
          <button className="btn call help" disabled={s.view === "blank" || s.view === "teacher_coming"} onPointerDown={press("wave")} onClick={() => setWriting(writing ?? "")}><Icon name="hand" /><span><T en="I have a question" ur="میرا سوال ہے" /></span></button>
        </div>
      </aside>
    </div>
  );
}

function Notice({ icon, good, ur, en }: { icon: "hand" | "tick" | "book" | "picture"; good?: boolean; ur: string; en: string }) {
  return <div className={good ? "notice good" : icon === "hand" ? "notice coming" : "notice"}><Icon name={icon} /><p><T en={en} ur={ur} /></p></div>;
}

// A question in words, with three answers in words.
function Quiz({ quiz, answer }: { quiz: NonNullable<BoardState["quiz"]>; answer: (choice: string) => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  return <div className="quiz"><p {...written(quiz.ask)}>{quiz.ask}</p>
    {quiz.options.map(o => <button key={o} {...written(o, picked === o ? "card picked" : "card")} disabled={!!picked} onClick={() => { setPicked(o); answer(o); }}>{o}</button>)}</div>;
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
  return <button className="btn take" disabled={busy} aria-busy={busy} onPointerDown={press("drop")} onClick={get}>
    <Icon name="download" />{failed ? <T en="Try again" ur="دوبارہ کوشش کریں" /> : busy ? <T en="Preparing" ur="تیاری جاری ہے" /> : <T en="Notes" ur="نوٹس" />}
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
      <p className="ask"><T en={ASK[q.kind][1]} ur={ASK[q.kind][0]} /></p>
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
