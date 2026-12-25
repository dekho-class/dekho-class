import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { SceneView } from "../drawing/SceneView";
import { Icon } from "../shared/Icon";
import { type LogLine, type Moment } from "../shared/contract";
import { LESSON_IDS, isOwn } from "../store/lessons";
import { written } from "../shared/script";
import { addOwn, downloadLesson, downloadNotes, fixWords, getState, key, loadClean, openFile, openSaved, remakePicture, removeLesson, set, speak, start, submit, subscribe, toggleMic, type Fixing } from "./controller";
import { AgentSteps } from "./AgentSteps";
import { AskIn, ClassPanel, HelpLine } from "./ClassPanel";
import { Brand } from "./Home";
import { useRoom } from "./room";
import { end, openDoor, useLecture } from "./session";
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
      {canDraw && <button className="btn primary" disabled={busy} title="The AI draws the corrected sentence. The step keeps its place. Explanations saved for the old drawing are removed.">{busy ? "Drawing…" : "Draw again"}</button>}
      {canKeep && <button className="btn" type={canDraw ? "button" : "submit"} disabled={busy} title="Only the words change. No AI, no internet." onClick={canDraw ? () => go(false) : undefined}>Words only</button>}
      <button type="button" className="btn" onClick={() => set({ fixing: null })}>Cancel</button>
      {error && <p className="bad">{error}</p>}
    </form>
  );
}

export const READY: Record<string, string> = { "water-cycle": "Water cycle", "test-lesson": "Test lesson", live: "Quick lesson" };

function Language({ lang, pick }: { lang: "ur" | "en"; pick: (lang: "ur" | "en") => void }) {
  return <span className="lang" role="group" aria-label="Language of the lesson" title="What you speak. Chrome listens for one language at a time.">
    <button type="button" aria-pressed={lang === "ur"} onClick={() => pick("ur")}><span className="ur">اردو</span></button>
    <button type="button" aria-pressed={lang === "en"} onClick={() => pick("en")}>English</button>
  </span>;
}

const demo = new URLSearchParams(location.search).has("stage"); // /stage: the class board and this page side by side, with no sign in

// How long the lesson has been going on.
function Since({ at }: { at: string }) {
  const [, tick] = useState(0);
  useEffect(() => { const i = setInterval(() => tick(n => n + 1), 15_000); return () => clearInterval(i); }, []);
  return <span>{Math.max(0, Math.floor((Date.now() - Date.parse(at)) / 60_000))} min</span>;
}

// The lesson, live. On the left what the class sees, on the right who needs help and what was said, below it the microphone.
export function Teacher() {
  const s = useSyncExternalStore(subscribe, getState);
  const { lecture, saving } = useLecture();
  const room = useRoom();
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
  // The students' devices can come in as soon as the lesson starts, and again after the server was restarted.
  useEffect(() => { if (lecture && room.link === "on" && !room.info) openDoor(); }, [lecture, room.link, room.info]);

  const [panel, setPanel] = useState<"students" | "more" | null>(null);
  const [ending, setEnding] = useState(false);
  const lang = s.lesson.lang ?? "ur";
  const box = useRef<HTMLInputElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const own = useRef<HTMLInputElement>(null);
  const takeText = () => { const text = box.current!.value; box.current!.value = ""; return text; };
  const step = s.lesson.steps[s.cursor];
  const shown = !!step && s.onBoard === step.id;
  const d = s.draft;
  const notes = notesAvailable(s);
  const fake = s.fake || !s.health?.hasKey;
  const inside = room.info?.students.filter(x => x.status === "in") ?? [], asking = room.info?.students.filter(x => x.status === "waiting") ?? [];
  // The same actions as the keys, for a teacher who uses the mouse.
  const act = (k: string, name: string, text: string, main = false, off = false) =>
    <button type="button" className={main ? "btn primary" : "btn"} disabled={off} onClick={() => key(k)}>{text}{name && <kbd>{name}</kbd>}</button>;
  const helping = !!s.need || !!s.alert || s.line.length > 0 || asking.length > 0;
  const toggle = (p: "students" | "more") => setPanel(panel === p ? null : p);

  return (
    <div className="live">
      <header className="bar">
        {lecture ? <div className="now-teaching"><b {...written(s.lesson.title)}>{s.lesson.title}</b><span>{[lecture.subject, lecture.level].filter(Boolean).join(", ")}</span></div>
          : <><Brand /><select value={s.lesson.id} disabled={s.running} onChange={e => openSaved(e.target.value)} aria-label="Lesson">
            {!!s.mine.length && <optgroup label="My lessons">{s.mine.map(x => <option key={x.id} value={x.id}>{x.title}</option>)}</optgroup>}
            <optgroup label="Ready to teach">{LESSON_IDS.map(id => <option key={id} value={id}>{READY[id] ?? id}</option>)}</optgroup>
          </select></>}
        {lecture && <span className="status"><Since at={lecture.startedAt} />{saving === "failed" ? <b className="bad">Not saved</b> : saving ? <span>Notes saved</span> : null}</span>}
        {(!s.health || fake) && <span className="tag">{!s.health ? "Server not reached" : "Practice: the AI is off"}</span>}
        <span className="gap" />
        {!demo && <button className="btn" aria-expanded={panel === "students"} onClick={() => toggle("students")}><Icon name="people" />{inside.length} {inside.length === 1 ? "student" : "students"}{asking.length > 0 && <i className="badge">{asking.length}</i>}</button>}
        <button className="btn" aria-expanded={panel === "more"} aria-label="More" onClick={() => toggle("more")}><Icon name="more" /></button>
        {lecture && <button className="btn end" disabled={ending} onClick={async () => { if (!confirm("End the lesson? The notes are saved and every student gets them.")) return; setEnding(true); await end(); setEnding(false); }}>{ending ? "Saving…" : "End lesson"}</button>}
      </header>

      {panel && <aside className="drawer" aria-label={panel === "more" ? "More" : "Students"}>
        <button className="btn close" aria-label="Close" onClick={() => setPanel(null)}><Icon name="close" /></button>
        {panel === "students" ? <ClassPanel /> : <>
          <h2>This lesson</h2>
          <label className="switch"><input type="checkbox" checked={s.askFirst} onChange={e => set({ askFirst: e.target.checked })} /><span><b>Ask me first</b><small>You approve each drawing and explanation. The class then gets no live words.</small></span></label>
          <label className="switch"><input type="checkbox" checked={s.showLabels} onChange={e => set({ showLabels: e.target.checked })} /><span><b>Words on the students' screens</b><small>Off: pictures only.</small></span></label>
          <h2>Notes</h2>
          <button className="btn" disabled={!notes.shared} onClick={() => downloadNotes()}>Class notes, so far</button>
          <button className="btn" disabled={!notes.privateCopy} onClick={() => downloadNotes(true)} title="The whole lesson with drafts, waiting text and the explanations that worked.">My private copy</button>
          <h2>Lesson file</h2>
          <button className="btn" onClick={downloadLesson} title="This lesson as one file, for another laptop.">Save to a file</button>
          <button className="btn" disabled={s.running} onClick={() => file.current?.click()}>Open a file</button>
          {isOwn(s.lesson.id) ? !lecture && <button className="btn" disabled={s.running} onClick={() => { if (confirm(`Delete "${s.lesson.title}"? This cannot be undone.`)) removeLesson(); }}>Delete this lesson</button>
            : <button className="btn" disabled={s.running} onClick={() => loadClean(s.lesson.id)} title="Saved explanations are emptied. Results on /impact are kept.">Back to the original</button>}
          <input ref={file} type="file" accept=".json,application/json" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) openFile(f); }} />
          <details><summary>Testing</summary>
            <label>Who is watching<select value={s.tag} onChange={e => set({ tag: e.target.value as Moment["tag"] })}>
              <option value="rehearsal">The team, rehearsal</option><option value="demo">On stage, demo</option><option value="hearing_adult">A hearing adult, tester</option></select></label>
            <label className="switch"><input type="checkbox" checked={fake} disabled={!s.health?.hasKey} onChange={e => set({ fake: e.target.checked })} /><span>Fixed script instead of the AI</span></label>
            <label className="switch"><input type="checkbox" checked={s.useCache} onChange={e => set({ useCache: e.target.checked })} /><span>Reuse a drawing made before</span></label>
            <p className="status">{s.health?.hasKey ? `${s.health.model}, ${s.health.pictureModel} for new pictures, ${s.health.callsToday} calls today` : "No AI key on this laptop"}</p>
            <a href="/impact" target="_blank">Results</a>
          </details>
        </>}
      </aside>}

      <main className="stageview">
        {s.proposal ? (
          <section className="sheet proposal">
            <h2>Show this to the student?</h2>
            <p>{s.proposal.saved ? "This explanation worked on this part before" : "The AI proposes"}: <b>{s.proposal.words ? "simpler words" : WAYS[s.proposal.fix.way]}</b>.</p>
            {s.proposal.words && <p {...written(s.proposal.words, "said")}>{s.proposal.words}</p>}
            <p className="status"><q>{s.proposal.why}</q>{s.proposal.mixUp && <> Probably mixed up: {s.proposal.mixUp}</>}</p>
            <div className="frames">{s.proposal.fix.frames.map((f, n) => <SceneView key={n} scene={f} fit={s.proposal!.fix.way === "smaller_steps" ? s.proposal!.fix.frames.at(-1) : f} />)}</div>
            <div className="row">{act("Enter", "Enter", "Show it", true)}{act("Backspace", "Backspace", "No")}</div>
          </section>
        ) : d ? (
          <section className="sheet">
            <div className="where"><span className={d.busy ? "tag busy" : "tag"}>{d.busy ? "Drawing this now" : d.errors.length ? "Not shown: a check stopped it" : "Only you see this"}</span>{d.fromCache && <span className="status">From an earlier drawing</span>}{s.queue.length > 0 && <span className="status">{s.queue.length} more waiting</span>}</div>
            <div className="sentence"><p {...written(d.said, "said")}>{d.said}</p>
              {!d.busy && <button type="button" className="link" disabled={s.fixing?.target === d} onClick={() => set({ fixing: { target: d, said: d.said } })}>Fix words</button>}</div>
            <div className={d.busy && !d.scene ? "picture old" : "picture"}>{d.scene ? <SceneView scene={d.scene} fit={d.scene} /> : d.image ? <img src={d.image} alt="" /> : d.busy && step?.scene ? <SceneView scene={step.scene} fit={step.scene} /> : null}</div>
            {d.heard && <p className="status">You said: <span {...written(d.heard)}>{d.heard}</span></p>}
            {d.note && <p className="warn">{d.note}</p>}
            {d.errors.map(e => <p key={e} className="bad">{e}</p>)}
            {d.warnings.map(w => <p key={w} className="warn">Check: {w}</p>)}
            {!s.running && !s.alert && <div className="row">
              {!d.busy && !d.errors.length && act("Enter", "Enter", "Show the class", true)}
              {act("Backspace", "Backspace", d.busy ? "Skip this sentence" : "Remove")}
            </div>}
          </section>
        ) : step ? (
          <section className={shown ? "sheet shown" : "sheet"}>
            <div className="where"><span className={shown ? "tag on" : "tag"}>{shown ? "The class sees this" : "Only you see this"}</span><span className="status">{s.cursor + 1} of {s.lesson.steps.length}</span></div>
            <div className="sentence"><p {...written(step.said, "said")}>{step.said}</p>
              <button type="button" className="link" disabled={s.fixing?.target === step.id} title="Correct this sentence. The drawing keeps its place." onClick={() => set({ fixing: { target: step.id, said: step.said } })}>Fix words</button></div>
            <div className="picture">{step.scene ? <SceneView scene={step.scene} fit={step.scene} /> : step.image ? <img src={step.image} alt="" /> : <p className="status">No drawing for this sentence. The class reads it as text.</p>}</div>
            {s.notice[step.id] && <p className="warn">{s.notice[step.id]}</p>}
            {step.scene?.items.filter(x => x.src).map(x => (
              <p key={x.id} className="status">The AI made the picture of <span {...written(x.label)}>{x.label}</span>. <button type="button" className="link" disabled={!!s.remaking} onClick={() => remakePicture(x.pic)}>{s.remaking === x.pic ? "Making another…" : "Make another"}</button></p>
            ))}
            {!s.running && !s.alert && <div className="row">
              {act("p", "P", "Back", false, s.cursor === 0)}
              {shown ? act("Backspace", "⌫", "Take off") : act("Enter", "Enter", "Show the class", true)}
              {act("n", "N", "Next", shown, s.cursor >= s.lesson.steps.length - 1)}
            </div>}
          </section>
        ) : (
          <section className="sheet begin"><Icon name="mic" /><h2>Press Speak and start teaching</h2>
            <p>Your words reach the students at once. When a sentence has something to see, its drawing follows. The rest stays as text.</p></section>
        )}
        {s.fixing && <FixWords key={`${typeof s.fixing.target === "string" ? s.fixing.target : "draft"} ${s.fixing.said}`} f={s.fixing} />}
      </main>

      <aside className="helpside">
        <section className={helping ? "help-card active" : "help-card"}>
          <h2>Help</h2>
          {!helping && !s.log.length && <p className="status">Nobody needs help. When a student is lost, the AI explains it again and calls you if that does not work.</p>}
          {s.alert && <div className="alert"><p>{s.alert}</p>{act("other", "", "I am with the student", true)}</div>}
          {s.need && <div className="need"><p>{s.need.replace(/ needs? another go/, " is not clear to a student")}</p><button type="button" className="btn" onClick={() => key("t")}>Take over<kbd>T</kbd></button></div>}
          <HelpLine />
          {demo ? <AskIn /> : asking.map(x => <div key={x.id} className="need"><p><b>{x.name}</b> wants to join.</p><button className="btn" onClick={() => setPanel("students")}>See</button></div>)}
          {(s.log.length > 0 || (s.running && s.now)) && <AgentSteps lines={s.log} busy={s.running ? s.now : null} />}
          {!s.running && !s.alert && s.outcome && <p className="outcome">{s.outcome}</p>}
          {s.log.length > 0 && <details className="exact"><summary>How the AI decided, line by line</summary><Log lines={s.log} /></details>}
        </section>
        {!helping && s.missed.length > 0 && <details className="missed">
          <summary>{s.missed.length === 1 ? "1 sentence was" : `${s.missed.length} sentences were`} not put on the board</summary>
          {s.missed.map((m, i) => <p key={i}><span {...written(m.said)}>{m.said}</span><small>{m.why}</small>
            <button type="button" className="link" onClick={() => {
              box.current!.value = [box.current!.value.trim(), m.said].filter(Boolean).join(" ");
              box.current!.focus();
              set({ missed: s.missed.filter(x => x !== m) });
            }}>Use it again</button></p>)}
          <button type="button" className="link" onClick={() => set({ missed: [] })}>Clear this list</button>
        </details>}
        <LiveTranscript listening={s.mic} warning={!!s.micNote} compact={demo && !s.askFirst && s.showLabels} />
      </aside>

      <footer className={s.mic ? "speakbar on" : "speakbar"}>
        <button type="button" className="mic" aria-pressed={s.mic} onClick={toggleMic}><Icon name="mic" /><span><b>{s.mic ? "Listening" : "Speak"}</b><small>{s.mic ? "Press to stop" : "Press once for the whole lesson"}</small></span><kbd>M</kbd></button>
        <Language lang={lang} pick={speak} />
        <form className="say" onSubmit={e => { e.preventDefault(); submit(box.current!.value); box.current!.value = ""; box.current!.blur(); }}>
          <input ref={box} type="text" {...(lang === "en" ? { dir: "ltr" as const, className: "en" } : { dir: "rtl" as const, className: "ur" })} placeholder={lang === "en" ? "Or type a sentence" : "یا جملہ لکھیں"} aria-label="Type a sentence or a passage" />
          <button className="btn" title="The AI draws this sentence.">Draw</button>
          <button type="button" className="btn" title="The sentence as it is, with no drawing." onClick={() => addOwn(takeText())}>Text only</button>
          <button type="button" className="btn" title="Your own picture, with the sentence in the box under it." onClick={() => own.current?.click()}><Icon name="picture" />Picture</button>
          <input ref={own} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) addOwn(takeText(), f); }} />
        </form>
        {s.micNote && <p className="warn">{s.micNote}</p>}
      </footer>
    </div>
  );
}
