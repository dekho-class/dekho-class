import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { SceneView } from "../drawing/SceneView";
import { chosen, nameParts, type LogLine, type Moment, type Scene } from "../shared/contract";
import { LESSON_IDS } from "../store/lessons";
import { addOwn, downloadLesson, downloadNotes, fixWords, getState, key, loadClean, nameOf, openFile, openSaved, remakePicture, set, start, submit, subscribe, toggleMic, type Fixing } from "./controller";
import { ClassNotices, ClassPanel } from "./ClassPanel";
import { Ring, Tick } from "../drawing/Ring";
import { teacherKey } from "./keys";

const clock = (ms: number) => `${String(Math.floor(ms / 60000)).padStart(2, "0")}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

// The ways to explain, in plain words for the teacher.
const WAYS: Record<string, string> = {
  replay_slower: "the same picture again, slowly",
  go_back_one_step: "the step before, then this step",
  smaller_steps: "the picture built up in small steps",
  everyday_example: "an example from daily life",
};

// A line of the log as a sentence. The words after it are the line's own result, so nothing in the log is hidden.
const plain = (text: string) => Object.entries(WAYS).reduce((t, [way, words]) => t.replaceAll(way, words), text).replace(/\bs(\d+)\b/g, "step $1"); // s3 is the id of step 3
function sentence({ who, action, result }: LogLine): string {
  const r = plain(result);
  switch (action) {
    case "start": return `Code started the ${result}.`;
    case "probe_student": return `The model asked about the step before. The student ${result.startsWith("right") ? `was ${r}` : r}.`;
    case "propose_fix": return `The model chose ${r}`;
    case "call_teacher": return "The model called the teacher.";
    case "not_asked": return `Code showed ${r.replace(": shown", "")}.`;
    case "approved": case "rejected": return `The teacher ${action} it: ${r}`;
    case "2 questions": return `The student answered 2 questions: ${r}`;
    case "failed_check": return `Code refused the model's answer: ${r}`;
    case "ai_failed": return `The AI call failed: ${r}`;
    case "T key": return `The teacher pressed T and ${r}.`;
    case "question button": return `The student pressed "I have a question" and ${r}.`;
    case "fixed_first": return `Code counted it as fixed on the first try, ${r}.`;
    case "fixed_second": return `Code counted it as fixed on the second try, ${r}.`;
    case "teacher": return `Code handed it to the teacher. ${r}`;
    default: return `${who}, ${action}: ${r}`;
  }
}

// One line per decision, readable aloud: the reason is the largest text.
export function Log({ lines }: { lines: LogLine[] }) {
  return (
    <ol className="log">
      {lines.map((l, n) => (
        <li key={n} className={l.why ? "why" : ""}><time>{clock(l.ms)}</time><div>{l.why && <q>{l.why}</q>}{sentence(l)}</div></li>
      ))}
    </ol>
  );
}

// "Fix words": the box for a sentence that was heard wrong. It stays open until the correction is in, or Cancel.
function FixWords({ f }: { f: Fixing }) {
  const box = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { steps } = getState().lesson, n = steps.findIndex(x => x.id === f.target);
  const canDraw = !(typeof f.target === "string" ? steps[n]?.image : f.target.image);        // the teacher's own picture is never drawn over
  const canKeep = typeof f.target === "string" || !f.target.errors.length;                   // a drawing the checks rejected cannot be kept
  const go = async (redraw: boolean) => { setBusy(true); setError(null); setError(await fixWords(f, box.current!.value, redraw)); setBusy(false); };
  return (
    <form className="say fix" onSubmit={e => { e.preventDefault(); go(canDraw); }}>
      <b>Fix the words{n >= 0 && ` of step ${n + 1}`}</b>
      {error && <p className="plate">{error}</p>}
      <input ref={box} type="text" dir="rtl" className="ur" defaultValue={f.said} disabled={busy} autoFocus aria-label="Correct the sentence" />
      <div className="row">
      {canDraw && <button className="btn main" disabled={busy} title="The AI draws the corrected sentence. The step keeps its place. Explanations saved for the old drawing are removed.">{busy ? "Drawing…" : "Draw again"}</button>}
      {canKeep && <button className="btn" type={canDraw ? "button" : "submit"} disabled={busy} title="Only the words change. No AI, no internet." onClick={canDraw ? () => go(false) : undefined}>Words only</button>}
      <button className="btn" type="button" onClick={() => set({ fixing: null })}>Cancel</button>
      </div>
    </form>
  );
}

// A strip at the top: what needs the teacher's eyes now.
const Strip = ({ kind, mark, title, children, side }: { kind: string; mark?: React.ReactNode; title: React.ReactNode; children?: React.ReactNode; side?: React.ReactNode }) => (
  <div className={`strip ${kind}`}>{mark}<div className="txt"><h2>{title}</h2>{children}</div>{side}</div>
);

// One drawing on the teacher's side, with its sentence: what the class sees, what comes next, or a new drawing.
function Slot({ title, scene, image, said, empty, wide, children }: { title: string; scene?: Scene | null; image?: string | null; said?: string; empty?: string; wide?: boolean; children?: React.ReactNode }) {
  return (
    <section className={wide ? "wide" : ""}>
      <h2>{title}</h2>
      {scene ? <div className="surface"><SceneView scene={scene} /></div>
        : image ? <div className="surface"><img className="own" src={image} alt="" /></div>
        : <div className="empty">{empty ?? "No drawing: the sentence alone"}</div>}
      {said && <p className="said ur">{said}</p>}
      {children}
    </section>
  );
}

export function Teacher() {
  const s = useSyncExternalStore(subscribe, getState);
  useEffect(() => {
    start();
    const onKey = (e: KeyboardEvent) => { const k = teacherKey(e); if (k) key(k); };
    // After a click on a button or switch, or a choice in a list, give the keyboard back to the teacher keys.
    // A list keeps the keyboard on the click that opens it: without it the list closes at once.
    const blur = (e: Event) => {
      const el = e.target as HTMLElement;
      if ((el instanceof HTMLInputElement && /^(text|password)$/.test(el.type)) || (el instanceof HTMLSelectElement && e.type === "click")) return;
      el.blur?.();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("change", blur);
    document.addEventListener("click", blur);
    return () => { window.removeEventListener("keydown", onKey); document.removeEventListener("change", blur); document.removeEventListener("click", blur); };
  }, []);

  const box = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const own = useRef<HTMLInputElement>(null);
  const takeText = () => { const text = box.current!.value; box.current!.value = ""; return text; };
  const steps = s.lesson.steps, of = steps.length;
  const step = steps[s.cursor];
  const seen = steps.findIndex(x => x.id === s.onBoard), onBoard = steps[seen];
  const shown = !!step && onBoard === step;
  const next = shown ? steps[s.cursor + 1] : step;
  const d = s.draft;
  const helped = nameOf(s.overrideFor); // the student who is being helped, by name. No name on the class board
  const turn = !!d && !d.busy && !d.errors.length && !s.running; // Enter shows this draft, Backspace drops it
  const tapped = s.taps.board && onBoard?.scene ? s.taps.board : "";
  const tappedNs = chosen(tapped).map(id => onBoard!.scene!.items.findIndex(x => x.id === id) + 1);
  const tappedName = tapped && nameParts(onBoard!.scene, tapped);

  // Looks only. The menu, and whether the log or the lesson fills the middle: the log while a student is helped and
  // after it, until the teacher goes on with the lesson.
  const [menu, setMenu] = useState(false);
  const at = `${s.cursor} ${s.onBoard} ${d ? "draft" : ""} ${s.lesson.id}`;
  const [closed, setClosed] = useState<LogLine[] | null>(null); // the log the teacher has moved on from
  const lastAt = useRef(at);
  useEffect(() => { if (lastAt.current !== at) { lastAt.current = at; if (!s.running) setClosed(s.log); } }, [at, s.running, s.log]);
  const reading = s.running || (s.log.length > 0 && closed !== s.log);
  const [late, setLate] = useState(false); // the server had time to answer
  useEffect(() => { const t = setTimeout(() => setLate(true), 2000); return () => clearTimeout(t); }, []);
  const middle = useRef<HTMLDivElement>(null);
  useEffect(() => { if (reading) middle.current?.scrollTo(0, s.proposal ? 0 : middle.current.scrollHeight); }, [s.log.length, s.running, s.proposal, s.alert, reading]); // the newest decision is always in view
  const fixButton = (target: Fixing["target"], said: string) => (
    <button className="btn" type="button" disabled={s.fixing?.target === target} title="Correct this sentence, or add to it. The step keeps its place in the lesson." onClick={() => set({ fixing: { target, said } })}>Fix words</button>
  );
  // What the teacher is told about the step in her preview, and "Fix words" for it.
  const about = step && <>
    {s.notice[step.id] && <p className="plate">{s.notice[step.id]}</p>}
    {step.scene?.items.filter(x => x.src).map(x => (
      <p key={x.id} className="note">
        The AI made the picture of part {step.scene!.items.indexOf(x) + 1} (<span className="ur">{x.label}</span>), because the library has none.{" "}
        <button className="btn" type="button" disabled={!!s.remaking} title="One more AI call. The new picture replaces this one everywhere in the lesson." onClick={() => remakePicture(x.pic)}>
          {s.remaking === x.pic ? "Making…" : "Make again"}
        </button>
      </p>
    ))}
    {step.scene && Object.entries(step.savedFixes).map(([id, f]) => (
      <p key={id} className="note">For {nameParts(step.scene, id)} there is an explanation that worked before ({WAYS[f.fix.way]}): {f.worked} of {f.tried} times. It is offered first, with no AI call.</p>
    ))}
    {fixButton(step.id, step.said)}
  </>;
  const waitingLine = s.queue.length > 0 && <p className="note">{s.queue.length} more waiting to be drawn.{d && s.askFirst && " The next one is drawn after Enter or Backspace. N drops the rest."}</p>;
  const draft = d && (
    <Slot wide={turn && !!(d.scene || d.image)} title={d.busy ? "New sentence" : d.errors.length ? "Rejected" : `${d.scene ? "New drawing" : d.image ? "Your own picture" : "The sentence alone"}. Only you can see it`}
      scene={d.scene} image={d.image} said={d.said} empty={d.busy ? "Drawing…" : undefined}>
      {d.note && <p className="plate">{d.note}</p>}
      {d.errors.map(e => <p key={e} className="plate">Rejected: {e}</p>)}
      {d.warnings.map(w => <p key={w} className="plate">Check: {w}</p>)}
      {d.heard && <p className="note">The subtitle was cleaned. You said: <span className="ur">{d.heard}</span></p>}
      {d.fromCache && <p className="note">This drawing was saved before: no AI call.</p>}
      {d.busy ? <p className="note"><kbd>Backspace</kbd> skips this sentence.</p> : fixButton(d, d.said)}
      {waitingLine}
    </Slot>
  );
  const missed = s.missed.length > 0 && (
    <section className="missed">
      <div className="row"><h2>The class did not get these sentences</h2><button className="btn" type="button" onClick={() => set({ missed: [] })}>Clear</button></div>
      {s.missed.map((m, i) => (
        <div key={i} className="row">
          <span><span className="ur">{m.said}</span><small>{m.why}</small></span>
          <button className="btn" type="button" title="Put it in the box below, to change it, draw it, or show it as text only." onClick={() => {
            box.current!.value = [box.current!.value.trim(), m.said].filter(Boolean).join(" ");
            box.current!.focus();
            set({ missed: s.missed.filter(x => x !== m) });
          }}>Into the box</button>
        </div>
      ))}
    </section>
  );
  const sees = onBoard
    ? <Slot title={`The class sees step ${seen + 1} of ${of}`} scene={onBoard.scene && { ...onBoard.scene, highlight: tapped || undefined }} image={onBoard.image} said={onBoard.said}>{shown && about}</Slot>
    : <Slot title="The class sees nothing yet" empty="The board is empty" />;

  return (
    <div className="teacher">
      <header>
        <b className="ur title">{s.lesson.title}</b>
        <label className="check" title="Unticked: a new drawing and an explanation go straight to the class, and Backspace takes a drawing off again. Ticked: each one waits for your Enter first.">
          <input type="checkbox" checked={s.askFirst} onChange={e => set({ askFirst: e.target.checked })} />Ask me first
        </label>
        <label className="check" title="A fixed script instead of the real model. No key, no internet, no AI, no cost.">
          <input type="checkbox" checked={s.fake || !s.health?.hasKey} disabled={!s.health?.hasKey} onChange={e => set({ fake: e.target.checked })} />Fake model (no AI)
        </label>
        <button className="btn" aria-expanded={menu} onClick={() => setMenu(!menu)}>Files and class</button>
      </header>

      {s.running && s.need && <Strip kind="stuck" mark={<Ring>{s.need.match(/part (\d+)/)?.[1]}</Ring>} title={helped ? <><bdi>{helped}</bdi>: {s.need.replace(/^S/, "s")}</> : s.need} side={<div className="over"><kbd>T</kbd>take over</div>}>{s.now}</Strip>}
      {s.proposal && <Strip kind="plate" title="Your turn"><kbd>Enter</kbd> shows this to the class. <kbd>Backspace</kbd> rejects it.</Strip>}
      {s.alert && <Strip kind="plate" title={s.alert}>Press any key when you have seen this.</Strip>}
      <ClassNotices />
      {!s.health && late && <Strip kind="plate" title="Server not reached.">A saved lesson still plays. To draw new sentences, start the app again on this laptop.</Strip>}
      {turn && !s.alert && (d!.note && !d!.scene && !d!.image
        ? <Strip kind="plate" title="This sentence was not drawn"><kbd>Enter</kbd> shows it as text. <kbd>Backspace</kbd> drops it.</Strip>
        : <Strip kind="plate" title="Your turn"><kbd>Enter</kbd> shows this to the class. <kbd>Backspace</kbd> rejects it.</Strip>)}
      {!!d?.errors.length && !s.running && <Strip kind="plate" title="The checks rejected this drawing">The class does not see it. Press <kbd>Backspace</kbd></Strip>}
      {!s.running && !s.alert && !turn && !d?.errors.length && (
        reading && s.outcome ? <Strip kind="" mark={s.log.at(-1)?.action.startsWith("fixed") ? <Tick /> : <Ring />} title={s.outcome.split(/(?<=[.:]) /)[0].replace(/[.:]$/, "")}>{s.outcome.split(/(?<=[.:]) /).slice(1).join(" ").replace(/^./, c => c.toUpperCase())}</Strip>
        : tapped ? <Strip kind="" mark={<Ring>{tappedNs.length === onBoard!.scene!.items.length && tappedNs.length > 1 ? "" : tappedNs.join("+")}</Ring>} title={`${tappedName[0].toUpperCase()}${tappedName.slice(1)} ${tappedName.startsWith("parts") ? "are" : "is"} chosen on the board`}>No one has asked for help yet.</Strip>
        : !s.line.length && <p className="quiet">{s.outcome && !s.log.length ? s.outcome : "No student is stuck."}</p>
      )}

      <div className="middle" ref={middle}>
        {menu ? (
          <div className="menu">
            <ClassPanel />
            <section>
              <h2>Lesson</h2>
              <label className="row"><span>Lesson</span><select className="field" value={s.lesson.id} disabled={s.running} onChange={e => openSaved(e.target.value)} title="Lesson">
                {LESSON_IDS.map(id => <option key={id}>{id}</option>)}
              </select></label>
              <div className="row">
                <button className="btn" disabled={s.running} onClick={() => file.current?.click()} title="Open a lesson file from another laptop. It takes the place of this laptop's copy of that lesson. No internet is needed.">Open lesson</button>
                <button className="btn" onClick={downloadLesson} title="Save this lesson as one file: its drawings, saved fixes and memory. Give the file to another laptop.">Download lesson</button>
                <button className="btn" onClick={downloadNotes} title="Save this lesson as a Word file: each step's sentence, its drawing and the names of its parts.">Download notes</button>
                <button className="btn" disabled={s.running} onClick={() => loadClean(s.lesson.id)} title="Back to the original lesson file: saved fixes and memory are emptied. Results on /impact are kept.">Load clean lesson</button>
              </div>
              <p className="note">Load clean lesson empties the saved explanations of this lesson. Results are kept.</p>
            </section>
            <section>
              <h2>Settings</h2>
              <label className="row" title="Who is this run with? It is saved with every result, so the impact screen can count them apart."><span>Who is watching</span><select className="field" value={s.tag} onChange={e => set({ tag: e.target.value as Moment["tag"] })}>
                <option value="rehearsal">rehearsal (the team)</option><option value="demo">demo (on stage)</option><option value="hearing_adult">hearing_adult (a tester)</option>
              </select></label>
              <label className="check" title="The names under the pictures and the subtitle. Untick it for the test with hearing adults, so they cannot read the answers.">
                <input type="checkbox" checked={s.showLabels} onChange={e => set({ showLabels: e.target.checked })} />Words on the board
              </label>
              <label className="check" title="Reuse the saved drawing for a sentence drawn before. Costs no AI call.">
                <input type="checkbox" checked={s.useCache} onChange={e => set({ useCache: e.target.checked })} />Cache: reuse a saved drawing for the same sentence
              </label>
              <p>{!s.health ? "Server not reached." : s.health.hasKey ? `AI: ${s.health.model}. New pictures: ${s.health.pictureModel}. ${s.health.callsToday} calls today.` : "No AI key in .env: fake model only."}{" "}
                <a className="btn" href="/impact" target="_blank">Impact</a></p>
            </section>
          </div>
        ) : s.proposal ? (
          <div className="proposal">
            <p className="reason">{s.proposal.why}</p>
            <p>{s.proposal.saved ? "This explanation worked on this part before, so it comes first, with no AI call" : "The AI proposes"}: {WAYS[s.proposal.fix.way]}.{s.proposal.mixUp && ` Likely mix-up: ${s.proposal.mixUp}.`} The class sees it only if you approve.</p>
            <div className="frames">{s.proposal.fix.frames.map((f, n) => <div key={n} className="surface"><SceneView scene={f} /></div>)}</div>
            <Log lines={s.log} />
          </div>
        ) : reading ? <>
          {/* No drawing of the step here while the student answers: on one laptop it would show the answer beside the question. */}
          <div className="where"><span>The class is on step {seen + 1} of {of}</span>
            {!s.running && <button className="btn" onClick={() => setClosed(s.log)}>Show the lesson</button>}
            {step && fixButton(step.id, step.said)}
          </div>
          {d && <p className="where">{d.busy ? "A new sentence is being drawn." : d.errors.length ? "The checks rejected a new drawing. It is shown here after this." : "A new sentence waits for you after this."}</p>}
          <Log lines={s.log} />
        </> : <>
          <div className="lesson">
            {!(turn && (d!.scene || d!.image)) && sees}
            {draft || (next ? (
              <Slot title={`${shown || !onBoard ? "Next" : "Ready"}, step ${steps.indexOf(next) + 1} of ${of}`} scene={next.scene} image={next.image} said={next.said}>
                <p className="how2">{shown && <><kbd>N</kbd> then </>}<kbd>Enter</kbd> shows it</p>
                {!shown && about}
              </Slot>
            ) : <Slot title={of ? "This is the last step" : "This lesson has no steps yet"} empty="Say or type a sentence to add a step" />)}
          </div>
          {!d && waitingLine}
          {missed}
          {s.log.length > 0 && <Log lines={s.log} />}
        </>}
      </div>

      {s.fixing && <FixWords key={`${typeof s.fixing.target === "string" ? s.fixing.target : "draft"} ${s.fixing.said}`} f={s.fixing} />}

      <form className="say" onSubmit={e => { e.preventDefault(); submit(box.current!.value); box.current!.value = ""; box.current!.blur(); }}>
        {s.micNote && <p className="plate">{s.micNote}</p>}
        <div className="row">
          <input ref={box} type="text" dir="rtl" className="ur" placeholder="ایک جملہ لکھیں" aria-label="Type an Urdu sentence or a passage" title="One sentence, or a whole passage: each sentence becomes its own step, one drawing at a time." />
          <button className="btn main" title="The AI draws this sentence.">Draw</button>
        </div>
        <div className="row">
          <button type="button" className={s.mic ? "btn main" : "btn"} onClick={toggleMic} title="Speak the lesson in Urdu. Keep talking: every sentence is drawn in turn, and nothing you say is dropped.">{s.mic ? "Listening… (M)" : "Mic (M)"}</button>
          <button type="button" className="btn" title="Add the sentence as it is, with no drawing and no AI. It goes into the notes." onClick={() => addOwn(takeText())}>Text only</button>
          <button type="button" className="btn" title="Add your own picture or diagram, with the sentence in the box as its subtitle. No AI. It goes into the notes." onClick={() => own.current?.click()}>Add picture</button>
        </div>
        <input ref={own} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) addOwn(takeText(), f); }} />
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) openFile(f); }} />
        {!s.running && <footer>{/* while a student is helped only T works, and the strip shows it */}
          <span><kbd>T</kbd> take over</span><span title="Show the step to the class"><kbd>Enter</kbd> show</span><span title="Take the step off the board"><kbd>Backspace</kbd> take off</span><span title="Next or previous step"><kbd>N</kbd> <kbd>P</kbd> step</span>
        </footer>}
      </form>
    </div>
  );
}
