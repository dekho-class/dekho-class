import type { NotesSnapshot } from "../teacher/notesSnapshot";
import { SceneView } from "../drawing/SceneView";
import type { Outline } from "./school";
import { isUrdu, written } from "./script";

// The notes of one lesson, to read on the screen. The Word file has the same content.
export function NotesView({ snapshot, subject, level, date }: { snapshot: NotesSnapshot; subject?: string; level?: string; date: string }) {
  const { lesson } = snapshot, outline = (snapshot as NotesSnapshot & { outline?: Outline }).outline;
  const urdu = isUrdu(lesson.steps[0]?.said ?? lesson.title);
  const title = outline?.title || lesson.title;
  let n = 0;
  return (
    <article className="paper" dir={urdu ? "rtl" : "ltr"}>
      <header>
        <h1 {...written(title)}>{title}</h1>
        <p dir="ltr">{[subject, level, new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })].filter(Boolean).map(x => <span key={x}>{x}</span>)}</p>
      </header>
      {outline?.summary && <section className="summary"><h2>{urdu ? <span className="ur">خلاصہ</span> : "In short"}</h2><p {...written(outline.summary)}>{outline.summary}</p></section>}
      {!!outline?.words.length && (
        <section className="keywords"><h2>{urdu ? <span className="ur">اہم الفاظ</span> : "Key words"}</h2>
          <dl>{outline.words.map(w => <div key={w.word}><dt {...written(w.word)}>{w.word}</dt><dd {...written(w.meaning)}>{w.meaning}</dd></div>)}</dl>
        </section>
      )}
      {lesson.steps.map(s => {
        const heading = outline?.headings.find(h => h.before === s.id)?.text;
        const explained = outline?.explain?.find(x => x.step === s.id)?.text;
        const drawn = !!s.scene || !!s.image;
        if (drawn) n++;
        return (
          <section key={s.id} className={drawn ? "note drawn" : "note"}>
            {heading && <h2 {...written(heading)}>{heading}</h2>}
            <p {...written(s.said, (s as { helped?: true }).helped ? "helped" : "")}>{s.said}</p>
            {s.scene && <figure><SceneView scene={{ ...s.scene, highlight: undefined }} fit={s.scene} /></figure>}
            {s.image && <figure><img src={s.image} alt="" /></figure>}
            {drawn && explained && <div className="summary"><p {...written(explained)}>{explained}</p></div>}
          </section>
        );
      })}
    </article>
  );
}
