import type { NotesSnapshot } from "../teacher/notesSnapshot";
import { SceneView } from "../drawing/SceneView";
import type { Outline } from "./school";
import { T } from "./lang";
import { isUrdu, written } from "./script";

// Shown in the place of the buttons while the AI still writes the summary of a lesson that has just ended.
export const Preparing = () => <span className="tag busy preparing" role="status"><T en="Preparing the notes…" ur="نوٹس تیار ہو رہے ہیں" /></span>;

// The notes of one lesson, to read on the screen. The Word file has the same content.
export function NotesView({ snapshot, subject, level, date }: { snapshot: NotesSnapshot; subject?: string; level?: string; date: string }) {
  const { lesson } = snapshot, outline = (snapshot as NotesSnapshot & { outline?: Outline }).outline;
  const urdu = isUrdu(lesson.steps[0]?.said ?? lesson.title);
  const title = outline?.title || lesson.title;
  let n = 0;
  const parts = [...new Set(lesson.steps.flatMap(s => s.scene?.items.map(x => x.label) ?? []))]; // the key words when no AI wrote any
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
      {!outline && parts.length > 1 && <section className="keywords"><h2>{urdu ? <span className="ur">اہم الفاظ</span> : "Key words"}</h2><p {...written(parts.join(" "))}>{parts.join(urdu ? "،  " : ",  ")}</p></section>}
      {lesson.steps.map(s => {
        const heading = outline?.headings.find(h => h.before === s.id)?.text;
        const explained = outline?.explain?.find(x => x.step === s.id)?.text;
        const drawn = !!s.scene || !!s.image;
        if (drawn) n++;
        const said = s.said.trim() || (drawn ? (urdu ? "استاد کی تصویر" : "The teacher's picture") : "");
        return (
          <section key={s.id} className={drawn ? "note drawn" : "note"}>
            {heading && <h2 {...written(heading)}>{heading}</h2>}
            <p {...written(said, (s as { helped?: true }).helped ? "helped" : "")}>{drawn && <b className="n">{n}.</b>}{said}</p>
            {drawn && <div className="beside">
              <figure>{s.scene ? <SceneView scene={{ ...s.scene, highlight: undefined }} fit={s.scene} /> : <img src={s.image} alt="" />}</figure>
              {explained ? <div className="summary"><h3>{urdu ? <span className="ur">تصویر کو سمجھیں</span> : "Look at the picture"}</h3><p {...written(explained)}>{explained}</p></div>
                : s.scene && <div className="summary"><h3>{urdu ? <span className="ur">تصویر میں کیا ہے</span> : "In the picture"}</h3>{s.scene.items.map((x, i) => <p key={x.id} {...written(x.label)}>{i + 1}  {x.label}</p>)}</div>}
            </div>}
          </section>
        );
      })}
    </article>
  );
}
