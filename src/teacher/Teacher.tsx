import { useEffect, useSyncExternalStore } from "react";
import { SceneView } from "../drawing/SceneView";
import type { LogLine, Moment } from "../shared/contract";
import { LESSON_IDS } from "../store/lessons";
import { getState, key, loadClean, set, start, subscribe } from "./controller";
import { teacherKey } from "./keys";

const clock = (ms: number) => `${String(Math.floor(ms / 60000)).padStart(2, "0")}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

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

export function Teacher() {
  const s = useSyncExternalStore(subscribe, getState);
  useEffect(() => {
    start();
    const onKey = (e: KeyboardEvent) => { const k = teacherKey(e); if (k) key(k); };
    // After a click on a button, list or switch, give the keyboard back to the teacher keys.
    const blur = (e: Event) => { const el = e.target as HTMLElement; if (!(el instanceof HTMLInputElement && el.type === "text")) el.blur?.(); };
    window.addEventListener("keydown", onKey);
    document.addEventListener("change", blur);
    document.addEventListener("click", blur);
    return () => { window.removeEventListener("keydown", onKey); document.removeEventListener("change", blur); document.removeEventListener("click", blur); };
  }, []);

  const step = s.lesson.steps[s.cursor];
  const shown = !!step && s.onBoard === step.id;
  return (
    <div className="teacher">
      <header>
        <b className="ur">{s.lesson.title}</b>
        <select value={s.lesson.id} onChange={e => loadClean(e.target.value)} title="Lesson">
          {LESSON_IDS.map(id => <option key={id}>{id}</option>)}
        </select>
        <button onClick={() => loadClean(s.lesson.id)}>Load clean lesson</button>
        <select value={s.tag} onChange={e => set({ tag: e.target.value as Moment["tag"] })} title="Who is this run with? It is saved with every result.">
          <option>rehearsal</option><option>demo</option><option>hearing_adult</option>
        </select>
        <label><input type="checkbox" checked={s.showLabels} onChange={e => set({ showLabels: e.target.checked })} /> Labels</label>
        <label title="A fixed script instead of Gemini. No key, no internet, no AI.">
          <input type="checkbox" checked={s.fake || !s.health?.hasKey} disabled={!s.health?.hasKey} onChange={e => set({ fake: e.target.checked })} /> Fake model
        </label>
        <span className="status">
          {!s.health ? "Server not reached." : s.health.hasKey ? `AI: ${s.health.model} · ${s.health.callsToday} calls today` : "No AI key in .env: fake model only."}
        </span>
      </header>

      {s.alert && <div className="alert">{s.alert}<small>Press Enter when you have seen this.</small></div>}
      {s.need && <div className="need">{s.need}<small><kbd>T</kbd> take over and stop the AI</small></div>}

      {s.proposal ? (
        <section className="preview proposal">
          <div className="status">{s.proposal.saved ? "A fix saved on this part:" : "The AI proposes"} <b>{s.proposal.fix.way}</b>. The class sees it only if you approve.</div>
          <p><q>{s.proposal.why}</q>{s.proposal.mixUp && <> Likely mix-up: {s.proposal.mixUp}</>}</p>
          <div className="frames">
            {s.proposal.fix.frames.map((f, n) => <div key={n} className="mini"><SceneView scene={f} /></div>)}
          </div>
          <div className="status"><kbd>Enter</kbd> approve · <kbd>Backspace</kbd> reject</div>
        </section>
      ) : (
        <section className={shown ? "preview shown" : "preview"}>
          <div className="status">
            Step {s.cursor + 1} of {s.lesson.steps.length} · {shown ? "On the board" : "Only you can see this. Press Enter to show the class."}
          </div>
          {step && <p className="ur said">{step.said}</p>}
          {step?.scene && <div className="mini"><SceneView scene={step.scene} /></div>}
        </section>
      )}

      {s.outcome && <div className="outcome">{s.outcome}</div>}
      {s.log.length > 0 && <Log lines={s.log} />}

      <footer>
        <kbd>Enter</kbd> show or approve · <kbd>Backspace</kbd> remove or reject · <kbd>N</kbd> / <kbd>P</kbd> next or previous step · <kbd>T</kbd> teacher takes over
      </footer>
    </div>
  );
}
