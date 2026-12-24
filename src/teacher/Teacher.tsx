import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { SceneView } from "../drawing/SceneView";
import { nameParts, type LogLine, type Moment } from "../shared/contract";
import { LESSON_IDS } from "../store/lessons";
import { addOwn, downloadLesson, downloadNotes, fixWords, getState, key, loadClean, openFile, openSaved, remakePicture, set, start, submit, subscribe, toggleMic, type Fixing } from "./controller";
import { ClassPanel } from "./ClassPanel";
import { teacherKey } from "./keys";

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
      <input ref={box} type="text" dir="rtl" className="ur" defaultValue={f.said} disabled={busy} autoFocus aria-label="Correct the sentence" />
      {canDraw && <button disabled={busy} title="The AI draws the corrected sentence. The step keeps its place. Explanations saved for the old drawing are removed.">{busy ? "Drawing…" : "Draw again"}</button>}
      {canKeep && <button type={canDraw ? "button" : "submit"} disabled={busy} title="Only the words change. No AI, no internet." onClick={canDraw ? () => go(false) : undefined}>Words only</button>}
      <button type="button" onClick={() => set({ fixing: null })}>Cancel</button>
      {error && <p className="bad">{error}</p>}
    </form>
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
  const step = s.lesson.steps[s.cursor];
  const shown = !!step && s.onBoard === step.id;
  const d = s.draft;
  return (
    <div className="teacher">
      <header>
        <b className="ur">{s.lesson.title}</b>
        <label>Lesson <select value={s.lesson.id} disabled={s.running} onChange={e => openSaved(e.target.value)} title="Lesson">
          {LESSON_IDS.map(id => <option key={id}>{id}</option>)}
        </select></label>
        <button disabled={s.running} onClick={() => loadClean(s.lesson.id)} title="Back to the original lesson file: saved fixes and memory are emptied. Results on /impact are kept.">Load clean lesson</button>
        <button onClick={downloadLesson} title="Save this lesson as one file: its drawings, saved fixes and memory. Give the file to another laptop.">Download lesson</button>
        <button onClick={downloadNotes} title="Save this lesson as a Word file: each step's sentence, its drawing and the names of its parts.">Download notes</button>
        <button disabled={s.running} onClick={() => file.current?.click()} title="Open a lesson file from another laptop. It takes the place of this laptop's copy of that lesson. No internet is needed.">Open lesson</button>
        <input ref={file} type="file" accept=".json,application/json" hidden
          onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) openFile(f); }} />
        <label title="Who is this run with? It is saved with every result, so the impact screen can count them apart.">Who is watching <select value={s.tag} onChange={e => set({ tag: e.target.value as Moment["tag"] })}>
          <option value="rehearsal">rehearsal (the team)</option><option value="demo">demo (on stage)</option><option value="hearing_adult">hearing_adult (a tester)</option>
        </select></label>
        <label title="The names under the pictures and the subtitle. Untick it for the test with hearing adults, so they cannot read the answers.">
          <input type="checkbox" checked={s.showLabels} onChange={e => set({ showLabels: e.target.checked })} /> Words on the board
        </label>
        <label title="Unticked: a new drawing and an explanation go straight to the class, and Backspace takes a drawing off again. Ticked: each one waits for your Enter first.">
          <input type="checkbox" checked={s.askFirst} onChange={e => set({ askFirst: e.target.checked })} /> Ask me first
        </label>
        <label title="A fixed script instead of the real model. No key, no internet, no AI, no cost.">
          <input type="checkbox" checked={s.fake || !s.health?.hasKey} disabled={!s.health?.hasKey} onChange={e => set({ fake: e.target.checked })} /> Fake model (no AI)
        </label>
        <a href="/impact" target="_blank">Impact</a>
        <span className="status">
          {!s.health ? "Server not reached." : s.health.hasKey ? `AI: ${s.health.model} · new pictures: ${s.health.pictureModel} · ${s.health.callsToday} calls today` : "No AI key in .env: fake model only."}
        </span>
      </header>

      {s.alert && <div className="alert">{s.alert}<small>Press any key when you have seen this.</small></div>}
      {s.need && <div className="need">{s.need}{s.now && <div className="now">Now: {s.now}</div>}<small><kbd>T</kbd> take over and stop the AI</small></div>}

      <ClassPanel />

      {s.proposal ? (
        <section className="preview proposal">
          <div className="turn">Your turn: press <kbd>Enter</kbd> to show this to the class, or <kbd>Backspace</kbd> to reject it.</div>
          <div className="status">{s.proposal.saved ? "This explanation worked on this part before, so it comes first, with no AI call" : "The AI proposes"}: <b>{WAYS[s.proposal.fix.way]}</b> ({s.proposal.fix.way}). The class sees it only if you approve.</div>
          <p><q>{s.proposal.why}</q>{s.proposal.mixUp && <> Likely mix-up: {s.proposal.mixUp}</>}</p>
          <div className="frames">
            {s.proposal.fix.frames.map((f, n) => <div key={n} className="mini"><SceneView scene={f} /></div>)}
          </div>
        </section>
      ) : d ? (
        <section className="preview">
          <div className="status">
            {d.busy ? "Drawing… Backspace skips this sentence." : d.errors.length ? "The checks rejected this drawing, so the class does not see it. Press Backspace."
              : `${d.scene ? "New drawing" : d.image ? "Your own picture" : "No drawing: the sentence alone"}. Only you can see it. Enter shows the class, Backspace rejects.`}
            {d.fromCache && " · from cache"}
          </div>
          <p className="ur said">{d.said}</p>
          {!d.busy && <button type="button" disabled={s.fixing?.target === d} title="Correct this sentence, or add to it." onClick={() => set({ fixing: { target: d, said: d.said } })}>Fix words</button>}
          {d.heard && <div className="status">The subtitle was cleaned. You said: <span className="ur">{d.heard}</span></div>}
          {d.scene && <div className="mini"><SceneView scene={d.scene} /></div>}
          {d.image && <img className="mini" src={d.image} alt="" />}
          {d.note && <p className="warn">{d.note}</p>}
          {s.queue.length > 0 && <div className="status">{s.queue.length} more waiting to be drawn.{s.askFirst && " The next one is drawn after Enter or Backspace. N drops the rest."}</div>}
          {d.errors.map(e => <p key={e} className="bad">Rejected: {e}</p>)}
          {d.warnings.map(w => <p key={w} className="warn">Check: {w}</p>)}
        </section>
      ) : (
        <section className={shown ? "preview shown" : "preview"}>
          <div className="status">
            {step ? `Step ${s.cursor + 1} of ${s.lesson.steps.length} · ${shown ? "On the board" : "Only you can see this. Press Enter to show the class."}`
              : "This lesson has no steps yet. Say or type a sentence."}
          </div>
          {step && <p className="ur said">{step.said}</p>}
          {step && <button type="button" disabled={s.fixing?.target === step.id} title="Correct this sentence, or add to it. The step keeps its place in the lesson." onClick={() => set({ fixing: { target: step.id, said: step.said } })}>Fix words</button>}
          {step?.scene && <div className="mini"><SceneView scene={step.scene} /></div>}
          {step?.image && <img className="mini" src={step.image} alt="" />}
          {step && s.notice[step.id] && <p className="warn">{s.notice[step.id]}</p>}
          {step?.scene?.items.filter(x => x.src).map(x => (
            <div key={x.id} className="status">
              The AI made the picture of part {step.scene!.items.indexOf(x) + 1} (<span className="ur">{x.label}</span>), because the library has none.{" "}
              <button type="button" disabled={!!s.remaking} title="One more AI call. The new picture replaces this one everywhere in the lesson." onClick={() => remakePicture(x.pic)}>
                {s.remaking === x.pic ? "Making…" : "Make again"}
              </button>
            </div>
          ))}
          {step?.scene && Object.entries(step.savedFixes).map(([id, f]) => (
            <div key={id} className="status">For {nameParts(step.scene, id)} there is an explanation that worked before ({WAYS[f.fix.way]}): {f.worked} of {f.tried} times. It is offered first, with no AI call.</div>
          ))}
        </section>
      )}

      {s.fixing && <FixWords key={`${typeof s.fixing.target === "string" ? s.fixing.target : "draft"} ${s.fixing.said}`} f={s.fixing} />}

      <form className="say" onSubmit={e => { e.preventDefault(); submit(box.current!.value); box.current!.value = ""; box.current!.blur(); }}>
        <input ref={box} type="text" dir="rtl" className="ur" placeholder="ایک جملہ لکھیں" aria-label="Type an Urdu sentence or a passage" title="One sentence, or a whole passage: each sentence becomes its own step, one drawing at a time." />
        <button title="The AI draws this sentence.">Draw</button>
        <button type="button" title="Add the sentence as it is, with no drawing and no AI. It goes into the notes." onClick={() => addOwn(takeText())}>Text only</button>
        <button type="button" title="Add your own picture or diagram, with the sentence in the box as its subtitle. No AI. It goes into the notes." onClick={() => own.current?.click()}>Add picture</button>
        <input ref={own} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) addOwn(takeText(), f); }} />
        <button type="button" className={s.mic ? "on" : ""} onClick={toggleMic} title="Speak the lesson in Urdu. Keep talking: every sentence is drawn in turn, and nothing you say is dropped.">{s.mic ? "Listening… (M)" : "Mic (M)"}</button>
        <label title="Reuse the saved drawing for a sentence drawn before. Costs no AI call.">
          <input type="checkbox" checked={s.useCache} onChange={e => set({ useCache: e.target.checked })} /> Cache
        </label>
      </form>
      {s.micNote && <p className="warn">{s.micNote}</p>}

      {s.missed.length > 0 && (
        <section className="missed">
          <b>The class did not get these sentences</b> <button type="button" onClick={() => set({ missed: [] })}>Clear</button>
          {s.missed.map((m, i) => (
            <p key={i}>
              <span className="ur">{m.said}</span><small>{m.why}</small>
              <button type="button" title="Put it in the box above, to change it, draw it, or show it as text only." onClick={() => {
                box.current!.value = [box.current!.value.trim(), m.said].filter(Boolean).join(" ");
                box.current!.focus();
                set({ missed: s.missed.filter(x => x !== m) });
              }}>Into the box</button>
            </p>
          ))}
        </section>
      )}

      {s.outcome && <div className="outcome">{s.outcome}</div>}
      {s.log.length > 0 && <Log lines={s.log} />}

      <footer>
        <kbd>Enter</kbd> show a step · <kbd>Backspace</kbd> take it off · <kbd>N</kbd> / <kbd>P</kbd> next or previous step · <kbd>T</kbd> teacher takes over · <kbd>M</kbd> microphone · <kbd>H</kbd> help the next student
      </footer>
    </div>
  );
}
