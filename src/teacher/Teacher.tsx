import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { SceneView } from "../drawing/SceneView";
import { Icon } from "../shared/Icon";
import { nameParts, type LogLine, type Moment } from "../shared/contract";
import { LESSON_IDS, isOwn } from "../store/lessons";
import { written } from "../shared/script";
import { addOwn, downloadLesson, downloadNotes, fixWords, getState, key, loadClean, openFile, openSaved, remakePicture, removeLesson, set, speak, start, startLesson, submit, subscribe, toggleMic, type Fixing } from "./controller";
import { AskIn, ClassPanel, HelpLine } from "./ClassPanel";
import { teacherKey } from "./keys";
import { notesAvailable } from "./notesSnapshot";
import { LiveTranscript } from "./LiveTranscript";

const clock = (ms: number) => `${String(Math.floor(ms / 60000)).padStart(2, "0")}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

// The ways to explain, in plain words for the teacher.
const WAYS: Record<string, string> = {
  replay_slower: "the same picture again, slowly",
  go_back_one_step: "the step before, then this step",
  smaller_steps: "the picture built up in small steps",
  everyday_example: "an example from daily life",
};

// One line per decision, readable aloud.
export function Log({ lines }: { lines: LogLine[] }) {
  return (
    <table className="log"><tbody>
      {lines.map((l, n) => (
        <tr key={n} className={`by-${l.who}`}><td>{clock(l.ms)}</td><td>{l.who}</td><td>{l.action}</td><td>{l.why && <q>{l.why}</q>} {l.result}</td></tr>
      ))}
    </tbody></table>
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
      <input ref={box} type="text" {...written(f.said)} defaultValue={f.said} disabled={busy} autoFocus aria-label="Correct the sentence" />
      {canDraw && <button disabled={busy} title="The AI draws the corrected sentence. The step keeps its place. Explanations saved for the old drawing are removed.">{busy ? "Drawing…" : "Draw again"}</button>}
      {canKeep && <button type={canDraw ? "button" : "submit"} disabled={busy} title="Only the words change. No AI, no internet." onClick={canDraw ? () => go(false) : undefined}>Words only</button>}
      <button type="button" onClick={() => set({ fixing: null })}>Cancel</button>
      {error && <p className="bad">{error}</p>}
    </form>
  );
}

const READY: Record<string, string> = { "water-cycle": "Water cycle", "test-lesson": "Test lesson", live: "Quick lesson" };

// "New lesson": a name and a language. Everything else happens while teaching.
function NewLesson({ close }: { close: () => void }) {
  const name = useRef<HTMLInputElement>(null);
  const [lang, setLang] = useState<"ur" | "en">("ur");
  return (
    <form className="say new" onSubmit={e => { e.preventDefault(); startLesson(name.current!.value, lang); close(); }}>
      <b>New lesson · <span className="ur">نیا سبق</span></b>
      <input ref={name} type="text" dir="auto" maxLength={80} autoFocus placeholder="Name, for example: Plants · پودے" aria-label="Name of the lesson" />
      <Language lang={lang} pick={setLang} />
      <button className="go">Start</button>
      <button type="button" onClick={close}>Cancel</button>
    </form>
  );
}
function Language({ lang, pick }: { lang: "ur" | "en"; pick: (lang: "ur" | "en") => void }) {
  return <span className="lang" role="group" aria-label="Language of the lesson" title="What you speak. Chrome listens for one language at a time.">
    <button type="button" aria-pressed={lang === "ur"} onClick={() => pick("ur")}><span className="ur">اردو</span></button>
    <button type="button" aria-pressed={lang === "en"} onClick={() => pick("en")}>English</button>
  </span>;
}

// The student's screen as its own window, for a projector or a second display on this laptop.
export const openStudent = () => { window.open("/board", "dekho-board", "popup,width=1200,height=800"); };
const demo = new URLSearchParams(location.search).has("stage"); // /stage: both screens side by side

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
      (el.closest<HTMLElement>("button, summary, a") ?? el).blur?.(); // the click may land on the small letter inside a button
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("change", blur);
    document.addEventListener("click", blur);
    return () => { window.removeEventListener("keydown", onKey); document.removeEventListener("change", blur); document.removeEventListener("click", blur); };
  }, []);

  const [naming, setNaming] = useState(false);
  const lang = s.lesson.lang ?? "ur";
  const box = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const own = useRef<HTMLInputElement>(null);
  const takeText = () => { const text = box.current!.value; box.current!.value = ""; return text; };
  const step = s.lesson.steps[s.cursor];
  const shown = !!step && s.onBoard === step.id;
  const live = s.lesson.steps.find(x => x.id === s.onBoard);
  const d = s.draft;
  const notes = notesAvailable(s);
  const fake = s.fake || !s.health?.hasKey;
  // The same actions as the keys, for a teacher who uses the mouse.
  const act = (k: string, name: string, text: string, main = false, off = false) =>
    <button type="button" className={main ? "key" : ""} disabled={off} onClick={() => key(k)}>{text}{name && <kbd>{name}</kbd>}</button>;
  return (
    <div className="teacher">
      <aside className="side">
        <section className={s.mic ? "speech on" : "speech"}>
          <b><Icon name="mic" />{s.mic ? `Listening in ${lang === "en" ? "English" : "Urdu"}` : "Microphone off"}</b>
          <Language lang={lang} pick={speak} />
          <button type="button" className="quiet" onClick={toggleMic} title="Speak without stopping. Your browser may use an online speech service.">{s.mic ? "Stop · روکیں" : "Speak · بولیں"}<kbd>M</kbd></button>
          {!(demo && s.mic) && <small>{s.askFirst ? "Only you see your words until you show them." : s.showLabels ? "The class reads your words as you speak." : "The class does not see your words."} They are saved on this laptop.</small>}
          {s.micNote && <p className="warn">{s.micNote}</p>}
        </section>
        {!demo && <ClassPanel />}
        {!demo && (
          <section className="mirror">
            <b>On the class board</b>
            <div className="mini">{live?.scene ? <SceneView scene={live.scene} fit={live.scene} numbers={false} /> : live?.image ? <img src={live.image} alt="" /> : live ? <p {...written(live.said)}>{live.said}</p> : <p>Nothing yet</p>}</div>
          </section>
        )}
      </aside>

      <main>
      <header>
        <select value={s.lesson.id} disabled={s.running} onChange={e => openSaved(e.target.value)} title="Lesson" aria-label="Lesson">
          <optgroup label="My lessons">
            {s.mine.map(x => <option key={x.id} value={x.id}>{x.title}{x.created ? ` · ${new Date(x.created).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}` : ""}</option>)}
            {isOwn(s.lesson.id) && !s.mine.some(x => x.id === s.lesson.id) && <option value={s.lesson.id}>{s.lesson.title}</option>}
          </optgroup>
          <optgroup label="Ready-made">{LESSON_IDS.map(id => <option key={id} value={id}>{READY[id] ?? id}</option>)}</optgroup>
        </select>
        <button disabled={s.running} onClick={() => setNaming(!naming)} aria-expanded={naming} title="Start an empty lesson with its own notes. This one is kept.">New lesson</button>
        {!demo && <button onClick={openStudent} title="The class board in its own window, for the projector or a second display.">Open student screen</button>}
        <label title="Review speech and drawings before sharing. Changing this setting stops the microphone.">
          <input type="checkbox" checked={s.askFirst} onChange={e => set({ askFirst: e.target.checked })} /> Ask me first
        </label>
        {!isOwn(s.lesson.id) && !demo && <b {...written(s.lesson.title)}>{s.lesson.title}</b>}
      </header>
      {naming && <NewLesson close={() => setNaming(false)} />}
      <LiveTranscript listening={s.mic} warning={!!s.micNote} compact={demo && !s.askFirst && s.showLabels} />
      <details className="more">
        <summary>Notes, files and settings{(!s.health || fake) && <span className="status">{!s.health ? "Server not reached" : "Practice mode: no AI"}</span>}</summary>
        <div className="row">
          <button disabled={!notes.shared} onClick={() => downloadNotes()} title="Only the steps shown to this class">
            Download class notes · <span className="ur" lang="ur" dir="rtl">کلاس کے نوٹس</span>
          </button>
          <button disabled={!notes.privateCopy} onClick={() => downloadNotes(true)} title="Full lesson with unpublished drafts, queued text and missed sentences. For the teacher only.">
            Private copy + drafts · <span className="ur" lang="ur" dir="rtl">استاد کی ذاتی نقل اور مسودے</span>
          </button>
        </div>
        {!notes.shared && <p className="status" role="status">
          {notes.privateCopy ? "Nothing shared yet. Use Private copy to save unreleased material." : "Speak or add a sentence to start your notes."}
          {" "}<span className="ur" lang="ur" dir="rtl">{notes.privateCopy ? "غیر شائع شدہ مواد کے لیے ذاتی نقل محفوظ کریں۔" : "نوٹس کے لیے بولیں یا کوئی جملہ لکھیں۔"}</span>
        </p>}
        <div className="row">
          <button onClick={downloadLesson} title="Save this lesson as one file: its drawings, saved fixes and memory. Give the file to another laptop.">Download lesson</button>
          <button disabled={s.running} onClick={() => file.current?.click()} title="Open a lesson file from another laptop. It takes the place of this laptop's copy of that lesson. No internet is needed.">Open lesson</button>
          {isOwn(s.lesson.id) ? <>
            <button disabled={s.running} onClick={() => { if (confirm(`Empty "${s.lesson.title}"? Its steps, drawings and notes are removed.`)) loadClean(s.lesson.id); }}>Empty this lesson</button>
            <button disabled={s.running} onClick={() => { if (confirm(`Delete "${s.lesson.title}"? This cannot be undone.`)) removeLesson(); }}>Delete lesson</button>
          </> : <button disabled={s.running} onClick={() => loadClean(s.lesson.id)} title="Back to the original lesson file: saved fixes and memory are emptied. Results on /impact are kept.">Load clean lesson</button>}
          <input ref={file} type="file" accept=".json,application/json" hidden
            onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) openFile(f); }} />
        </div>
        <details className="team">
        <summary>For the team: testing</summary>
        <p className="status">{fake ? (s.health?.hasKey ? "Fake model" : "No AI key: fake model") : `AI on, ${s.health!.callsToday} calls today`}, {s.tag}</p>
        <div className="row">
          <label title="Who is this run with? It is saved with every result, so the impact screen can count them apart.">Who is watching <select value={s.tag} onChange={e => set({ tag: e.target.value as Moment["tag"] })}>
            <option value="rehearsal">rehearsal (the team)</option><option value="demo">demo (on stage)</option><option value="hearing_adult">hearing_adult (a tester)</option>
          </select></label>
          <label title="The names under the pictures and the subtitle. Untick it for the test with hearing adults, so they cannot read the answers.">
            <input type="checkbox" checked={s.showLabels} onChange={e => set({ showLabels: e.target.checked })} /> Words on the board
          </label>
          <label title="A fixed script instead of the real model. No key, no internet, no AI, no cost.">
            <input type="checkbox" checked={fake} disabled={!s.health?.hasKey} onChange={e => set({ fake: e.target.checked })} /> Fake model (no AI)
          </label>
          <label title="Reuse the saved drawing for a sentence drawn before. Costs no AI call.">
            <input type="checkbox" checked={s.useCache} onChange={e => set({ useCache: e.target.checked })} /> Cache
          </label>
        </div>
        <div className="row">
          <a href={demo ? "/teacher" : "/stage"} target="_top" title="The lesson is kept. The board starts empty again.">{demo ? "Use separate screens" : "Demo: both screens side by side"}</a>
          <a href="/impact" target="_blank">Impact</a>
          <a href="/" target="_top">Start page</a>
        </div>
        </details>
        {s.health?.hasKey && <p className="status">AI: {s.health.model}. New pictures: {s.health.pictureModel}.</p>}
        {demo && <ClassPanel />}
      </details>

      {s.alert && <div className="alert">{s.alert}<div className="row">{act("other", "", "Give the board back", true)}<small>or press any key</small></div></div>}
      {s.need && <div className="need"><div>{s.need}{s.now && <div className="now">Now: {s.now}</div>}</div><button type="button" onClick={() => key("t")} title="Stop the AI at once.">Take over<kbd>T</kbd></button></div>}
      {s.tooFar > 0 && <p className="status">To keep up with you, {s.tooFar} {s.tooFar === 1 ? "sentence stayed" : "sentences stayed"} as words with no drawing. The class read {s.tooFar === 1 ? "it" : "them"} live, and {s.tooFar === 1 ? "it is" : "they are"} in the notes.</p>}
      <HelpLine />
      {demo && <AskIn />}

      {s.proposal ? (
        <section className="preview proposal">
          <h2>Your turn: show this to the class?</h2>
          <div className="status">{s.proposal.saved ? "This explanation worked on this part before, so it comes first, with no AI call" : "The AI proposes"}: <b>{s.proposal.words ? "simpler words" : WAYS[s.proposal.fix.way]}</b>.</div>
          {s.proposal.words && <p {...written(s.proposal.words, "said")}>{s.proposal.words}</p>}
          <p><q>{s.proposal.why}</q>{s.proposal.mixUp && <> Likely mix-up: {s.proposal.mixUp}</>}</p>
          <div className="frames">
            {s.proposal.fix.frames.map((f, n) => <div key={n} className="mini"><SceneView scene={f} fit={s.proposal!.fix.way === "smaller_steps" ? s.proposal!.fix.frames.at(-1) : f} /></div>)}
          </div>
          <div className="row">{act("Enter", "Enter", "Show the class", true)}{act("Backspace", "Backspace", "Reject")}</div>
        </section>
      ) : d ? (
        <section className="preview">
          <div className="status">
            {d.busy ? "Drawing…" : d.errors.length ? "The checks rejected this drawing, so the class does not see it."
              : `${d.scene ? "New drawing" : d.image ? "Your own picture" : "No drawing: the sentence alone"}. Only you can see it.`}
            {d.fromCache && " Reused from an earlier drawing."}
          </div>
          <div className="sentence"><p {...written(d.said, "said")}>{d.said}</p>
          {!d.busy && <button type="button" disabled={s.fixing?.target === d} title="Correct this sentence, or add to it." onClick={() => set({ fixing: { target: d, said: d.said } })}>Fix words</button>}</div>
          {d.heard && <div className="status">The subtitle was cleaned. You said: <span {...written(d.heard)}>{d.heard}</span></div>}
          {d.scene && <div className="mini"><SceneView scene={d.scene} fit={d.scene} /></div>}
          {d.image && <img className="mini" src={d.image} alt="" />}
          {d.note && <p className="warn">{d.note}</p>}
          {s.queue.length > 0 && <div className="status">{s.queue.length} more waiting to be drawn.{s.askFirst && " The next one is drawn after Enter or Backspace. N drops the rest."}</div>}
          {d.errors.map(e => <p key={e} className="bad">Rejected: {e}</p>)}
          {d.warnings.map(w => <p key={w} className="warn">Check: {w}</p>)}
          {!s.running && !s.alert && <div className="row">
            {!d.busy && !d.errors.length && act("Enter", "Enter", "Show the class", true)}
            {act("Backspace", "Backspace", d.busy ? "Skip this sentence" : "Remove")}
          </div>}
        </section>
      ) : (
        <section className={shown ? "preview shown" : "preview"}>
          {step ? (
            <div className="where"><h2>Step {s.cursor + 1} of {s.lesson.steps.length}</h2><span className={shown ? "tag on" : "tag"}>{shown ? "On the board" : "Only you can see this"}</span></div>
          ) : <h2>This lesson has no steps yet. Say or type a sentence.</h2>}
          {step && <div className="sentence"><p {...written(step.said, "said")}>{step.said}</p>
          <button type="button" disabled={s.fixing?.target === step.id} title="Correct this sentence, or add to it. The step keeps its place in the lesson." onClick={() => set({ fixing: { target: step.id, said: step.said } })}>Fix words</button></div>}
          {step?.scene && <div className="mini"><SceneView scene={step.scene} fit={step.scene} /></div>}
          {step?.image && <img className="mini" src={step.image} alt="" />}
          {step && s.notice[step.id] && <p className="warn">{s.notice[step.id]}</p>}
          {step?.scene?.items.filter(x => x.src).map(x => (
            <div key={x.id} className="status">
              The AI made the picture of part {step.scene!.items.indexOf(x) + 1} (<span {...written(x.label)}>{x.label}</span>), because the library has none.{" "}
              <button type="button" disabled={!!s.remaking} title="One more AI call. The new picture replaces this one everywhere in the lesson." onClick={() => remakePicture(x.pic)}>
                {s.remaking === x.pic ? "Making…" : "Make again"}
              </button>
            </div>
          ))}
          {step?.scene && Object.entries(step.savedFixes).map(([id, f]) => (
            <div key={id} className="status">For {nameParts(step.scene, id)} there is an explanation that worked before ({WAYS[f.fix.way]}): {f.worked} of {f.tried} times. It is offered first, with no AI call.</div>
          ))}
          {step && !s.running && !s.alert && <div className="row">
            {act("p", "P", "Back", false, s.cursor === 0)}
            {shown ? act("Backspace", "Backspace", "Take off the board") : act("Enter", "Enter", "Show the class", true)}
            {act("n", "N", "Next", shown, s.cursor >= s.lesson.steps.length - 1)}
          </div>}
        </section>
      )}

      {s.fixing && <FixWords key={`${typeof s.fixing.target === "string" ? s.fixing.target : "draft"} ${s.fixing.said}`} f={s.fixing} />}

      {s.outcome && <div className="outcome">{s.outcome}</div>}
      {s.log.length > 0 && <details className="why">
        <summary>How the AI decided <small>step by step</small></summary>
        <Log lines={s.log} />
      </details>}

      <form className="say" onSubmit={e => { e.preventDefault(); submit(box.current!.value); box.current!.value = ""; box.current!.blur(); }}>
        <input ref={box} type="text" {...(lang === "en" ? { dir: "ltr" as const, className: "en" } : { dir: "rtl" as const, className: "ur" })} placeholder={lang === "en" ? "Type a sentence" : "ایک جملہ لکھیں"} aria-label="Type a sentence or a passage" title="One sentence, or a whole passage: each sentence becomes its own step, one drawing at a time." />
        <button title="The AI draws this sentence.">Draw</button>
        <button type="button" title="Add the sentence as it is, with no drawing and no AI. It goes into the notes." onClick={() => addOwn(takeText())}>Text only</button>
        <button type="button" title="Add your own picture or diagram, with the sentence in the box as its subtitle. No AI. It goes into the notes." onClick={() => own.current?.click()}>Add picture</button>
        <input ref={own} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) addOwn(takeText(), f); }} />
      </form>

      {s.missed.length > 0 && (
        <section className="missed">
          <b>The class did not get these sentences</b> <button type="button" onClick={() => set({ missed: [] })}>Clear</button>
          {s.missed.map((m, i) => (
            <p key={i}>
              <span {...written(m.said)}>{m.said}</span><small>{m.why}</small>
              <button type="button" title="Put it in the box above, to change it, draw it, or show it as text only." onClick={() => {
                box.current!.value = [box.current!.value.trim(), m.said].filter(Boolean).join(" ");
                box.current!.focus();
                set({ missed: s.missed.filter(x => x !== m) });
              }}>Into the box</button>
            </p>
          ))}
        </section>
      )}

      </main>
    </div>
  );
}
