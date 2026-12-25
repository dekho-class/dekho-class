import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { SceneView } from "../drawing/SceneView";
import { press } from "../shared/buttons";
import { Icon } from "../shared/Icon";
import type { LogLine, Moment } from "../shared/contract";
import { LangSwitch, page, place, T, t, useLang } from "../shared/lang";
import { written } from "../shared/script";
import { say } from "../shared/urdu";
import { Preparing } from "../shared/NotesView";
import { LESSON_IDS, isOwn } from "../store/lessons";
import { AgentSteps } from "./AgentSteps";
import { ClassPanel, ClassPin, HelpLine, Letting } from "./ClassPanel";
import { addOwn, downloadLesson, downloadNotes, fixWords, getState, key, loadClean, openFile, openSaved, remakePicture, removeLesson, set, speak, start, submit, subscribe, toggleMic, type Fixing } from "./controller";
import { Brand } from "./Home";
import { teacherKey } from "./keys";
import { LiveTranscript } from "./LiveTranscript";
import { notesAvailable } from "./notesSnapshot";
import { useRoom } from "./room";
import { end, openDoor, useLecture } from "./session";

const clock = (ms: number) => `${String(Math.floor(ms / 60000)).padStart(2, "0")}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

// The ways to explain, in plain words for the teacher.
const WAYS: Record<string, [string, string]> = {
  replay_slower: ["the same picture again, slowly", "وہی تصویر دوبارہ، آہستہ"],
  go_back_one_step: ["the step before, then this step", "پہلے پچھلا قدم، پھر یہ"],
  smaller_steps: ["the picture built up in small steps", "تصویر تھوڑی تھوڑی کر کے"],
  everyday_example: ["an example from daily life", "روزمرہ کی مثال"],
};
const READY: Record<string, [string, string]> = { "water-cycle": ["Water cycle", "پانی کا چکر"], "test-lesson": ["Test lesson", "آزمائشی سبق"], live: ["Quick lesson", "فوری سبق"] };
export const ready = (id: string) => (READY[id] ? t(...READY[id]) : id);

// One line per decision, exactly as it was logged.
export function Log({ lines }: { lines: LogLine[] }) {
  return (
    <table className="log" dir="ltr"><tbody>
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
    <form className="say fix" {...page()} onSubmit={e => { e.preventDefault(); go(canDraw); }}>
      <b><T en="Fix the words" ur="الفاظ درست کریں" /></b>
      <input ref={box} type="text" {...written(f.said)} defaultValue={f.said} disabled={busy} autoFocus aria-label={t("Correct the sentence", "جملہ درست کریں")} />
      {canDraw && <button className="btn primary" disabled={busy}>{busy ? <T en="Drawing…" ur="تصویر بن رہی ہے" /> : <T en="Draw again" ur="دوبارہ بنائیں" />}</button>}
      {canKeep && <button className="btn" type={canDraw ? "button" : "submit"} disabled={busy} onClick={canDraw ? () => go(false) : undefined}><T en="Words only" ur="صرف الفاظ" /></button>}
      <button type="button" className="btn" onClick={() => set({ fixing: null })}><T en="Cancel" ur="رہنے دیں" /></button>
      {error && <p className="bad">{say(error)}</p>}
    </form>
  );
}

const demo = new URLSearchParams(location.search).has("stage"); // /stage: the class board and this page side by side, with no sign in

// How long the lesson has been going on.
function Since({ at }: { at: string }) {
  const [, tick] = useState(0);
  useEffect(() => { const i = setInterval(() => tick(n => n + 1), 15_000); return () => clearInterval(i); }, []);
  const min = Math.max(0, Math.floor((Date.now() - Date.parse(at)) / 60_000));
  return <T en={`${min} min`} ur={`${min} منٹ`} />;
}

// The lesson, live. On the peacock side the microphone and what was said. In the middle what the class sees.
// On the other side who needs help, and what the AI does about it.
export function Teacher() {
  useLang();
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
  const [making, setMaking] = useState(false); // the notes so far: the AI writes their summary first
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
  const inside = room.info?.students.filter(x => x.status === "in") ?? [], asking = room.info?.students.filter(x => x.status === "waiting" && x.online) ?? [];
  // The same actions as the keys, for a teacher who uses the mouse.
  const act = (k: string, name: string, en: string, ur: string, main = false, off = false) =>
    <button type="button" className={main ? "btn primary" : "btn"} disabled={off} onClick={() => key(k)}><T en={en} ur={ur} />{name && <kbd>{name}</kbd>}</button>;
  const helping = !!s.need || !!s.alert || s.line.length > 0;
  const make = async (mine = false) => { setMaking(true); await downloadNotes(mine); setMaking(false); };
  const toggle = (p: "students" | "more") => setPanel(panel === p ? null : p);

  return (
    <div className="live" {...place()}>
      <aside className="side">
        {lecture ? <header><h1><bdi {...written(s.lesson.title)}>{s.lesson.title}</bdi></h1><p><bdi>{[lecture.subject, lecture.level].filter(Boolean).join(t(", ", "، "))}</bdi></p></header>
          : <header><Brand /><select value={s.lesson.id} disabled={s.running} onChange={e => openSaved(e.target.value)} aria-label={t("Lesson", "سبق")}>
            {!!s.mine.length && <optgroup label={t("My lessons", "میرے اسباق")}>{s.mine.map(x => <option key={x.id} value={x.id}>{x.title}</option>)}</optgroup>}
            <optgroup label={t("Ready to teach", "تیار اسباق")}>{LESSON_IDS.map(id => <option key={id} value={id}>{ready(id)}</option>)}</optgroup>
          </select></header>}
        <div className={s.mic ? "speech on" : "speech"}>
          <button type="button" className="mic" aria-pressed={s.mic} onClick={toggleMic}><Icon name="mic" /><span>{s.mic ? <T en="Listening" ur="سن رہے ہیں" /> : <T en="Speak" ur="بولیں" />}</span><kbd>M</kbd></button>
          <p>{s.mic ? <T en="Press to stop" ur="روکنے کے لیے دبائیں" /> : <T en="Press once for the whole lesson" ur="پورے سبق کے لیے ایک بار دبائیں" />}</p>
          <span className="lang" role="group" aria-label={t("What you speak", "آپ کی زبان")} title={t("What you speak. Chrome listens for one language at a time.", "آپ جو زبان بول رہے ہیں")}>
            <button type="button" aria-pressed={lang === "ur"} onClick={() => speak("ur")}><span className="ur">اردو</span></button>
            <button type="button" aria-pressed={lang === "en"} onClick={() => speak("en")}>English</button>
          </span>
          {s.micNote && <p className="warn">{say(s.micNote)}</p>}
        </div>
        <LiveTranscript listening={s.mic} warning={!!s.micNote} compact={demo && !s.askFirst && s.showLabels} />
      </aside>

      <main className="stageview">
        <header className="bar">
          {lecture && <span className="status"><Since at={lecture.startedAt} /></span>}
          {lecture && saving === "failed" ? <b className="bad"><T en="Not saved" ur="محفوظ نہیں ہوا" /></b> : lecture && saving ? <span className="status"><T en="Notes saved" ur="نوٹس محفوظ ہیں" /></span> : null}
          {(!s.health || fake) && <span className="tag">{!s.health ? <T en="Server not reached" ur="رابطہ نہیں" /> : <T en="Practice: the AI is off" ur="مشق: اے آئی بند ہے" />}</span>}
          <span className="gap" />
          {lecture && room.info && <ClassPin code={room.info.code} />}
          {!demo && <button className="btn" aria-expanded={panel === "students"} onClick={() => toggle("students")}><Icon name="people" /><T en={`${inside.length} ${inside.length === 1 ? "student" : "students"}`} ur={`${inside.length} ${inside.length === 1 ? "طالب علم" : "طلبہ"}`} />{asking.length > 0 && <i className="badge">{asking.length}</i>}</button>}
          <button className="btn" aria-expanded={panel === "more"} aria-label={t("More", "مزید")} onClick={() => toggle("more")}><Icon name="more" /></button>
          {lecture && <button className="btn end" disabled={ending} onClick={async () => { if (!confirm(t("End the lesson? The notes are saved and every student gets them.", "سبق ختم کریں؟ نوٹس محفوظ ہو جائیں گے اور تمام طلبہ کو ملیں گے۔"))) return; setEnding(true); await end(); setEnding(false); }}>{ending ? <T en="Saving…" ur="محفوظ ہو رہا ہے" /> : <T en="End lesson" ur="سبق ختم کریں" />}</button>}
        </header>
        {s.proposal ? (
          <section className="sheet proposal">
            <h2><T en="Show this to the student?" ur="یہ طالب علم کو دکھائیں؟" /></h2>
            <p>{s.proposal.saved ? <T en="This explanation worked on this part before" ur="یہ وضاحت پہلے کام آئی تھی" /> : <T en="The AI proposes" ur="اے آئی کی تجویز" />}: <b><T {...(([en, ur]) => ({ en, ur }))(s.proposal.words ? ["simpler words", "آسان الفاظ"] : WAYS[s.proposal.fix.way])} /></b></p>
            {(s.proposal.words ?? s.proposal.fix.text) && <p {...written(s.proposal.words ?? s.proposal.fix.text, "said")}>{s.proposal.words ?? s.proposal.fix.text}</p>}
            <p className="status" dir="ltr"><q>{s.proposal.why}</q>{s.proposal.mixUp && <> ({s.proposal.mixUp})</>}</p>
            <div className="frames">{s.proposal.fix.frames.map((f, n) => <SceneView key={n} scene={f} fit={s.proposal!.fix.way === "smaller_steps" ? s.proposal!.fix.frames.at(-1) : f} />)}</div>
            <div className="row">{act("Backspace", "⌫", "No", "نہیں")}{act("Enter", "Enter", "Show it", "دکھائیں", true)}</div>
          </section>
        ) : d ? (
          <section className="sheet">
            <div className="where"><span className={d.busy ? "tag busy" : "tag"}>{d.busy ? <T en="Drawing this now" ur="تصویر بن رہی ہے" /> : d.errors.length ? <T en="Not shown: a check stopped it" ur="نہیں دکھائی: جانچ نے روک دیا" /> : <T en="Only you see this" ur="یہ صرف آپ دیکھ رہے ہیں" />}</span>{d.fromCache && <span className="status"><T en="From an earlier drawing" ur="پہلے بنی ہوئی تصویر" /></span>}{s.queue.length > 0 && <span className="status"><T en={`${s.queue.length} more waiting`} ur={`${s.queue.length} اور باقی ہیں`} /></span>}</div>
            <div className="sentence"><p {...written(d.said, "said")}>{d.said}</p>
              {!d.busy && <button type="button" className="link" disabled={s.fixing?.target === d} onClick={() => set({ fixing: { target: d, said: d.said } })}><T en="Fix words" ur="الفاظ درست کریں" /></button>}</div>
            <div className={d.busy && !d.scene ? "picture old" : "picture"}>{d.scene ? <SceneView scene={d.scene} fit={d.scene} /> : d.image ? <img src={d.image} alt="" /> : d.busy && step?.scene ? <SceneView scene={step.scene} fit={step.scene} /> : null}</div>
            {d.heard && <p className="status"><T en="You said" ur="آپ نے کہا" />: <span {...written(d.heard)}>{d.heard}</span></p>}
            {d.note && <p className="warn">{say(d.note)}</p>}
            {d.errors.map(e => <p key={e} className="bad">{say(e)}</p>)}
            {d.warnings.map(w => <p key={w} className="warn">{say(`Check: ${w}`)}</p>)}
            {!s.running && !s.alert && <div className="row">
              {d.busy ? act("Backspace", "⌫", "Skip this sentence", "یہ جملہ چھوڑ دیں") : act("Backspace", "⌫", "Remove", "ہٹائیں")}
              {!d.busy && !d.errors.length && act("Enter", "Enter", "Show the class", "کلاس کو دکھائیں", true)}
            </div>}
          </section>
        ) : step ? (
          <section className={shown ? "sheet shown" : "sheet"}>
            <div className="where"><span className={shown ? "tag on" : "tag"}>{shown ? <T en="On the class board" ur="کلاس کے بورڈ پر" /> : <T en="Only you see this" ur="یہ صرف آپ دیکھ رہے ہیں" />}</span><span className="status" dir="ltr">{s.cursor + 1} / {s.lesson.steps.length}</span></div>
            <div className="sentence"><p {...written(step.said, "said")}>{step.said}</p>
              <button type="button" className="link" disabled={s.fixing?.target === step.id} onClick={() => set({ fixing: { target: step.id, said: step.said } })}><T en="Fix words" ur="الفاظ درست کریں" /></button></div>
            <div className="picture">{step.scene ? <SceneView scene={step.scene} fit={step.scene} /> : step.image ? <img src={step.image} alt="" /> : <p className="status"><T en="No drawing for this sentence. The class reads it as text." ur="اس جملے کی تصویر نہیں ہے۔ کلاس اسے پڑھ رہی ہے۔" /></p>}</div>
            {s.notice[step.id] && <p className="warn">{say(s.notice[step.id])}</p>}
            {step.scene?.items.filter(x => x.src).map(x => (
              <p key={x.id} className="status"><T en="The AI made this picture:" ur="یہ تصویر اے آئی نے بنائی:" /> <span {...written(x.label)}>{x.label}</span> <button type="button" className="link" disabled={!!s.remaking} onClick={() => remakePicture(x.pic)}>{s.remaking === x.pic ? <T en="Making another…" ur="نئی بن رہی ہے" /> : <T en="Make another" ur="دوسری بنائیں" />}</button></p>
            ))}
            {!s.running && !s.alert && <div className="row">
              {act("p", "P", "Back", "پچھلا", false, s.cursor === 0)}
              {shown ? act("Backspace", "⌫", "Take off the board", "بورڈ سے ہٹائیں") : act("Enter", "Enter", "Show the class", "کلاس کو دکھائیں", true)}
              {act("n", "N", "Next", "اگلا", shown, s.cursor >= s.lesson.steps.length - 1)}
            </div>}
          </section>
        ) : (
          <section className="sheet begin"><Icon name="mic" /><h2><T en="Press Speak and start teaching" ur="بولیں کا بٹن دبائیں اور پڑھانا شروع کریں" /></h2>
            <p><T en="Your words reach the students at once. When a sentence has something to see, its drawing follows. The rest stays as text." ur="آپ کے الفاظ فوراً طلبہ تک پہنچتے ہیں۔ جس جملے میں دیکھنے کی چیز ہو، اس کی تصویر بنتی ہے۔ باقی متن رہتا ہے۔" /></p></section>
        )}
        {s.fixing && <FixWords key={`${typeof s.fixing.target === "string" ? s.fixing.target : "draft"} ${s.fixing.said}`} f={s.fixing} />}
        <form className="say" onSubmit={e => { e.preventDefault(); submit(box.current!.value); box.current!.value = ""; box.current!.blur(); }}>
          <input ref={box} type="text" {...(lang === "en" ? { dir: "ltr" as const, className: "en" } : { dir: "rtl" as const, className: "ur" })} placeholder={lang === "en" ? "Or type a sentence" : "یا جملہ لکھیں"} aria-label={t("Type a sentence or a passage", "جملہ لکھیں")} />
          <button className="btn"><T en="Draw" ur="تصویر بنائیں" /></button>
          <button type="button" className="btn" onClick={() => addOwn(takeText())}><T en="Text only" ur="صرف متن" /></button>
          <button type="button" className="btn" onClick={() => own.current?.click()}><Icon name="picture" /><T en="My picture" ur="اپنی تصویر" /></button>
          <input ref={own} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) addOwn(takeText(), f); }} />
        </form>
      </main>

      <aside className="helpside" {...page()}>
        {asking.length > 0 && <section className="asking">
          <h2><T en={asking.length === 1 ? "Wants to join" : `${asking.length} want to join`} ur={asking.length === 1 ? "کلاس میں آنا چاہتے ہیں" : `${asking.length} طلبہ آنا چاہتے ہیں`} /></h2>
          {asking.map(x => <Letting key={x.id} {...x} />)}
        </section>}
        <section className={helping ? "help-card active" : "help-card"}>
          <h2><T en="Help" ur="مدد" /></h2>
          {!helping && !s.log.length && <p className="status"><T en="Nobody needs help. When a student is lost, the AI explains it again and calls you if that does not work." ur="ابھی کسی کو مدد نہیں چاہیے۔ جب کوئی طالب علم نہ سمجھے تو اے آئی دوبارہ سمجھاتی ہے، اور ضرورت پڑے تو آپ کو بلاتی ہے۔" /></p>}
          {s.alert && <div className="alert"><p>{say(s.alert)}</p>{act("other", "", "I am with the student", "میں طالب علم کے ساتھ ہوں", true)}</div>}
          {s.need && <div className="need"><p>{t(s.need.replace(/ needs? another go/, " is not clear to a student"), say(s.need))}</p><button type="button" className="btn" onClick={() => key("t")}><T en="Take over" ur="میں سمجھاؤں" /><kbd>T</kbd></button></div>}
          <HelpLine />
          {(s.log.length > 0 || (s.running && s.now)) && <AgentSteps lines={s.log} busy={s.running && s.now ? say(s.now) : null} />}
          {!s.running && !s.alert && s.outcome && <p className="outcome">{say(s.outcome)}</p>}
          {s.log.length > 0 && <details className="exact"><summary><T en="How the AI decided, line by line" ur="اے آئی کا مکمل ریکارڈ" /></summary><Log lines={s.log} /></details>}
        </section>
        {!helping && s.missed.length > 0 && <details className="missed">
          <summary><T en={s.missed.length === 1 ? "1 sentence was not put on the board" : `${s.missed.length} sentences were not put on the board`} ur={s.missed.length === 1 ? "1 جملہ بورڈ پر نہیں آیا" : `${s.missed.length} جملے بورڈ پر نہیں آئے`} /></summary>
          {s.missed.map((m, i) => <p key={i}><span {...written(m.said)}>{m.said}</span><small>{say(m.why)}</small>
            <button type="button" className="link" onClick={() => {
              box.current!.value = [box.current!.value.trim(), m.said].filter(Boolean).join(" ");
              box.current!.focus();
              set({ missed: s.missed.filter(x => x !== m) });
            }}><T en="Use it again" ur="دوبارہ استعمال کریں" /></button></p>)}
          <button type="button" className="link" onClick={() => set({ missed: [] })}><T en="Clear this list" ur="فہرست صاف کریں" /></button>
        </details>}
      </aside>

      {panel && <aside className="drawer" {...page()} aria-label={panel === "more" ? t("More", "مزید") : t("Students", "طلبہ")}>
        <button className="btn close" aria-label={t("Close", "بند کریں")} onClick={() => setPanel(null)}><Icon name="close" /></button>
        {panel === "students" ? <ClassPanel level={lecture?.level} /> : <>
          <h2><T en="Language of this page" ur="اس صفحے کی زبان" /></h2>
          <LangSwitch />
          <h2><T en="This lesson" ur="یہ سبق" /></h2>
          <label className="switch"><input type="checkbox" checked={s.askFirst} onChange={e => set({ askFirst: e.target.checked })} /><span><b><T en="Ask me first" ur="پہلے مجھ سے پوچھیں" /></b><small><T en="You approve each drawing and explanation. The class then gets no live words." ur="ہر تصویر اور وضاحت آپ کی اجازت سے دکھائی جائے گی۔ تب کلاس کو براہ راست الفاظ نہیں ملیں گے۔" /></small></span></label>
          <label className="switch"><input type="checkbox" checked={s.showLabels} onChange={e => set({ showLabels: e.target.checked })} /><span><b><T en="Words on the students' screens" ur="طلبہ کی سکرین پر الفاظ" /></b><small><T en="Off: pictures only." ur="بند: صرف تصویریں۔" /></small></span></label>
          <h2><T en="Notes" ur="نوٹس" /></h2>
          <button className="btn take" disabled={!notes.shared || making} onPointerDown={press("drop")} onClick={() => make()}><Icon name="download" /><T en="Class notes, so far" ur="اب تک کے نوٹس" /></button>
          <button className="btn take" disabled={!notes.privateCopy || making} onPointerDown={press("drop")} onClick={() => make(true)}><Icon name="download" /><T en="My private copy" ur="میری ذاتی کاپی" /></button>
          {making && <Preparing />}
          <h2><T en="Lesson file" ur="سبق کی فائل" /></h2>
          <button className="btn" onClick={downloadLesson}><T en="Save to a file" ur="فائل میں محفوظ کریں" /></button>
          <button className="btn" disabled={s.running} onClick={() => file.current?.click()}><T en="Open a file" ur="فائل کھولیں" /></button>
          {isOwn(s.lesson.id) ? !lecture && <button className="btn" disabled={s.running} onClick={() => { if (confirm(t(`Delete "${s.lesson.title}"? This cannot be undone.`, `"${s.lesson.title}" حذف کر دیں؟ یہ واپس نہیں آئے گا۔`))) removeLesson(); }}><T en="Delete this lesson" ur="یہ سبق حذف کریں" /></button>
            : <button className="btn" disabled={s.running} onClick={() => loadClean(s.lesson.id)}><T en="Back to the original" ur="اصل سبق پر واپس" /></button>}
          <input ref={file} type="file" accept=".json,application/json" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) openFile(f); }} />
          <details dir="ltr" data-ui="en"><summary>Testing (for the team)</summary>
            <label>Who is watching<select value={s.tag} onChange={e => set({ tag: e.target.value as Moment["tag"] })}>
              <option value="rehearsal">The team, rehearsal</option><option value="demo">On stage, demo</option><option value="hearing_adult">A hearing adult, tester</option></select></label>
            <label className="switch"><input type="checkbox" checked={fake} disabled={!s.health?.hasKey} onChange={e => set({ fake: e.target.checked })} /><span>Fixed script instead of the AI</span></label>
            <label className="switch"><input type="checkbox" checked={s.useCache} onChange={e => set({ useCache: e.target.checked })} /><span>Reuse a drawing made before</span></label>
            <p className="status">{s.health?.hasKey ? `${s.health.model}, ${s.health.pictureModel} for new pictures, ${s.health.callsToday} calls today` : "No AI key on this laptop"}</p>
            <a href="/impact" target="_blank">Results</a>
          </details>
        </>}
      </aside>}
    </div>
  );
}
