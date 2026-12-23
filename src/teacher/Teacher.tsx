import { useEffect, useSyncExternalStore } from "react";
import { SceneView } from "../drawing/SceneView";
import { LESSON_IDS } from "../store/lessons";
import { getState, key, loadClean, set, start, subscribe } from "./controller";
import { teacherKey } from "./keys";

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
        <label><input type="checkbox" checked={s.showLabels} onChange={e => set({ showLabels: e.target.checked })} /> Labels</label>
      </header>

      {s.alert && <div className="alert">{s.alert}<small>Press Enter when you have seen this.</small></div>}

      <section className={shown ? "preview shown" : "preview"}>
        <div className="status">
          Step {s.cursor + 1} of {s.lesson.steps.length} · {shown ? "On the board" : "Only you can see this. Press Enter to show the class."}
        </div>
        {step && <p className="ur said">{step.said}</p>}
        {step?.scene && <div className="mini"><SceneView scene={step.scene} /></div>}
      </section>

      <footer><kbd>Enter</kbd> show · <kbd>Backspace</kbd> remove · <kbd>N</kbd> / <kbd>P</kbd> next or previous step</footer>
    </div>
  );
}
