import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { Icon } from "../shared/Icon";
import { LangSwitch, locale, page as inLang, T, t, useLang } from "../shared/lang";
import { NotesView, Preparing } from "../shared/NotesView";
import type { SchoolClass, Taught } from "../shared/school";
import { say } from "../shared/urdu";
import { LESSON_IDS } from "../store/lessons";
import { AddStudent } from "./AddStudent";
import { getState, subscribe } from "./controller";
import { saveNotes } from "./notes";
import type { NotesSnapshot } from "./notesSnapshot";
import { account, useRoom } from "./room";
import { change, notesOf, useSchool } from "./schoolStore";
import { begin, useLecture } from "./session";
import { ready } from "./Teacher";

const DAYS = [["Sun", "اتوار"], ["Mon", "پیر"], ["Tue", "منگل"], ["Wed", "بدھ"], ["Thu", "جمعرات"], ["Fri", "جمعہ"], ["Sat", "ہفتہ"]] as const;
const dayName = (d: Date) => d.toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" });
const time = (at: string) => new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const now = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const useClock = () => { const [c, set] = useState(now); useEffect(() => { const i = setInterval(() => set(now()), 10_000); return () => clearInterval(i); }, []); return c; };

const Signs = lazy(() => import("./Signs")); // it brings the hand recogniser with it

type Page = "today" | "lessons" | "students" | "signs";
export function Home() {
  useLang();
  const [page, setPage] = useState<Page>("today");
  const [starting, setStarting] = useState<SchoolClass | "other" | null>(null);
  const r = useRoom(), school = useSchool();
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => { void change().then(setProblem); }, []);
  const tab = (to: Page, icon: "calendar" | "book" | "people" | "hand", en: string, ur: string) =>
    <button aria-current={page === to ? "page" : undefined} onClick={() => setPage(to)}><Icon name={icon} /><T en={en} ur={ur} /></button>;
  return (
    <div className="desk" {...inLang()}>
      <nav className="rail" aria-label={t("Main", "مینو")}>
        <Brand />
        {tab("today", "calendar", "Today", "آج")}
        {tab("lessons", "book", "Lessons", "اسباق")}
        {tab("students", "people", "Students", "طلبہ")}
        {tab("signs", "hand", "Signs", "اشارے")}
        <div className="me"><LangSwitch /><b><bdi>{r.account?.name}</bdi></b><button className="link" onClick={() => account("sign-out")}><T en="Sign out" ur="لاگ آؤٹ" /></button></div>
      </nav>
      <main>
        {problem && <p className="bad">{say(problem)}</p>}
        {!school ? null
          : page === "today" ? <Today classes={school.classes} levels={new Set(school.pupils.map(p => p.level))} lessons={school.lessons} start={setStarting} go={setPage} />
          : page === "lessons" ? <Lessons lessons={school.lessons} />
          : page === "signs" ? <Suspense><Signs school={school} /></Suspense>
          : <Students />}
      </main>
      {starting && <StartLesson of={starting === "other" ? null : starting} close={() => setStarting(null)} />}
    </div>
  );
}
export const Brand = () => <span className="brand" dir="ltr"><i aria-hidden="true" />Dekho Class</span>;

// ---- today: the timetable ----
function Today({ classes, levels, lessons, start, go }: { classes: SchoolClass[]; levels: Set<string>; lessons: Taught[]; start: (c: SchoolClass | "other") => void; go: (p: Page) => void }) {
  const clock = useClock(), today = new Date();
  const [editing, setEditing] = useState<SchoolClass | "new" | null>(null);
  const due = classes.filter(c => c.days.includes(today.getDay())).sort((a, b) => a.from.localeCompare(b.from));
  const rest = classes.filter(c => !due.includes(c));
  const state = (c: SchoolClass) => (clock < c.from ? "later" : clock >= c.to ? "over" : "now");
  const main = due.find(c => state(c) === "now") ?? due.find(c => state(c) === "later"); // the one with the large button
  const empty = [...new Set(classes.map(c => c.level))].filter(l => !levels.has(l));
  const row = (c: SchoolClass, mode: "now" | "later" | "over" | "other") => (
    <li key={c.id} className={mode}>
      <time>{c.from}<small>{c.to}</small></time>
      <div className="what"><b><bdi>{c.subject}</bdi></b><span><bdi>{c.level}</bdi>{mode === "other" && ` (${c.days.map(d => t(DAYS[d][0], DAYS[d][1])).join(" ")})`}</span></div>
      {mode === "now" && <span className="tag on"><T en="Now" ur="ابھی" /></span>}
      <button className="link" onClick={() => setEditing(c)}><T en="Edit" ur="تبدیل کریں" /></button>
      <button className={c === main ? "btn primary" : "btn"} onClick={() => start(c)}><T en="Start lesson" ur="سبق شروع کریں" /></button>
    </li>
  );
  return <>
    <header className="page"><div><p>{dayName(today)}</p><h1><T en="Today's classes" ur="آج کی کلاسیں" /></h1></div>
      <button className="btn" onClick={() => setEditing("new")}><T en="Add a class" ur="کلاس شامل کریں" /></button></header>
    {editing && <ClassForm c={editing === "new" ? null : editing} close={() => setEditing(null)} />}
    {!classes.length ? !editing && (
      <div className="empty"><h2><T en="Add your first class" ur="اپنی پہلی کلاس شامل کریں" /></h2>
        <p><T en="Give it a subject, a class and a time. It then shows here on its days, ready to start." ur="مضمون، جماعت اور وقت لکھیں۔ پھر یہ کلاس اپنے دن یہاں نظر آئے گی۔" /></p>
        <div className="row"><button className="btn primary" onClick={() => setEditing("new")}><T en="Add a class" ur="کلاس شامل کریں" /></button><button className="btn" onClick={() => start("other")}><T en="Teach without a timetable" ur="ٹائم ٹیبل کے بغیر پڑھائیں" /></button></div></div>
    ) : (
      <ul className="timetable">
        {due.map(c => row(c, state(c)))}
        {!due.length && <li className="none"><T en="No class is planned for today." ur="آج کوئی کلاس نہیں ہے۔" /></li>}
      </ul>
    )}
    {!!empty.length && <p className="warn"><T en={`No student can sign in to ${empty.join(", ")} yet.`} ur={`${empty.join("، ")} میں ابھی کوئی طالب علم نہیں ہے۔`} /> <button className="link" onClick={() => go("students")}><T en="Add students" ur="طلبہ شامل کریں" /></button></p>}
    {!!classes.length && <button className="link" onClick={() => start("other")}><T en="Start a lesson that is not in the timetable" ur="ٹائم ٹیبل کے علاوہ سبق شروع کریں" /></button>}
    {!!rest.length && <><h2><T en="Other days" ur="باقی دن" /></h2><ul className="timetable">{rest.map(c => row(c, "other"))}</ul></>}
    {!!lessons.length && <><h2><T en="Last lessons" ur="پچھلے اسباق" /></h2><LessonList lessons={lessons.slice(0, 3)} />{lessons.length > 3 && <button className="link" onClick={() => go("lessons")}><T en="All lessons" ur="تمام اسباق" /></button>}</>}
  </>;
}

function ClassForm({ c, close }: { c: SchoolClass | null; close: () => void }) {
  const [days, setDays] = useState<number[]>(c?.days ?? [new Date().getDay()]);
  const [error, setError] = useState<string | null>(null);
  return (
    <form className="panel form" onSubmit={async e => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.currentTarget));
      const failed = await change("/class", "POST", { ...f, id: c?.id, days });
      if (failed) setError(failed); else close();
    }}>
      <h2>{c ? <T en="Change this class" ur="کلاس میں تبدیلی" /> : <T en="New class" ur="نئی کلاس" />}</h2>
      <label><T en="Subject" ur="مضمون" /><input name="subject" dir="auto" required maxLength={40} defaultValue={c?.subject} placeholder={t("Science", "سائنس")} autoFocus /></label>
      <label><T en="Class" ur="جماعت" /><input name="level" dir="auto" required maxLength={40} defaultValue={c?.level} placeholder={t("Class 4", "جماعت 4")} /></label>
      <label><T en="From" ur="شروع" /><input name="from" type="time" dir="ltr" required defaultValue={c?.from ?? "09:00"} /></label>
      <label><T en="To" ur="ختم" /><input name="to" type="time" dir="ltr" required defaultValue={c?.to ?? "09:40"} /></label>
      <fieldset><legend><T en="Days" ur="دن" /></legend>{[1, 2, 3, 4, 5, 6, 0].map(d =>
        <button key={d} type="button" className="chip" aria-pressed={days.includes(d)} onClick={() => setDays(days.includes(d) ? days.filter(x => x !== d) : [...days, d])}><T en={DAYS[d][0]} ur={DAYS[d][1]} /></button>)}</fieldset>
      {error && <p className="bad">{say(error)}</p>}
      <div className="row"><button className="btn primary"><T en="Save class" ur="محفوظ کریں" /></button><button type="button" className="btn" onClick={close}><T en="Cancel" ur="رہنے دیں" /></button>
        {c && <button type="button" className="link danger" onClick={async () => { if (confirm(t(`Remove ${c.subject}, ${c.level} from the timetable? Its notes are kept.`, `${c.subject}، ${c.level} کو ٹائم ٹیبل سے ہٹا دیں؟ نوٹس محفوظ رہیں گے۔`))) { await change(`/class/${c.id}`, "DELETE"); close(); } }}><T en="Remove class" ur="کلاس ہٹائیں" /></button>}</div>
    </form>
  );
}

function StartLesson({ of, close }: { of: SchoolClass | null; close: () => void }) {
  const s = useSyncExternalStore(subscribe, getState);
  const [from, setFrom] = useState("new");
  const [lang, setLang] = useState<"ur" | "en">("ur");
  return (
    <div className="veil" onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <form className="dialog form" role="dialog" aria-modal="true" aria-label={t("Start a lesson", "سبق شروع کریں")} onSubmit={e => {
        e.preventDefault();
        const f = new FormData(e.currentTarget), text = (n: string) => String(f.get(n) ?? "").trim() || undefined;
        void begin({ from, title: text("title") ?? "", lang, subject: of?.subject ?? text("subject"), level: of?.level ?? text("level") });
        close();
      }}>
        <h2>{of ? <bdi>{of.subject}{t(", ", "، ")}{of.level}</bdi> : <T en="Start a lesson" ur="سبق شروع کریں" />}</h2>
        {!of && <><label><T en="Subject" ur="مضمون" /><input name="subject" dir="auto" maxLength={40} placeholder={t("Science", "سائنس")} /></label><label><T en="Class" ur="جماعت" /><input name="level" dir="auto" maxLength={40} placeholder={t("Class 4", "جماعت 4")} /></label></>}
        <label className="wide"><T en="Begin with" ur="کس سے شروع کریں" />
          <select value={from} onChange={e => setFrom(e.target.value)}>
            <option value="new">{t("An empty lesson", "نیا خالی سبق")}</option>
            <optgroup label={t("Ready to teach", "تیار اسباق")}>{LESSON_IDS.filter(id => id !== "live").map(id => <option key={id} value={id}>{ready(id)}</option>)}</optgroup>
            {!!s.mine.length && <optgroup label={t("Taught before", "پہلے پڑھائے گئے")}>{s.mine.map(x => <option key={x.id} value={x.id}>{x.title}</option>)}</optgroup>}
          </select></label>
        {from === "new" && <>
          <label className="wide"><T en="What is it about?" ur="سبق کس بارے میں ہے؟" /><input name="title" dir="auto" maxLength={80} autoFocus placeholder={t("Plants", "پودے")} /></label>
          <fieldset><legend><T en="You will speak" ur="آپ کس زبان میں بولیں گے؟" /></legend>
            <button type="button" className="chip" aria-pressed={lang === "ur"} onClick={() => setLang("ur")}><span className="ur">اردو</span></button>
            <button type="button" className="chip" aria-pressed={lang === "en"} onClick={() => setLang("en")}>English</button></fieldset></>}
        <div className="row"><button className="btn primary"><T en="Start lesson" ur="سبق شروع کریں" /></button><button type="button" className="btn" onClick={close}><T en="Cancel" ur="رہنے دیں" /></button></div>
      </form>
    </div>
  );
}

// ---- lessons that were taught, with their notes ----
function LessonList({ lessons }: { lessons: Taught[] }) {
  const [open, setOpen] = useState<{ x: Taught; snapshot: NotesSnapshot } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { saving } = useLecture();
  const [busy, setBusy] = useState<string | null>(null); // the lesson whose notes are being made
  const get = async (x: Taught, f: (s: NotesSnapshot) => unknown) => { setError(null); setBusy(x.id); try { await f(await notesOf(x.id)); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(null); } };
  return <>
    {error && <p className="bad">{say(error)}</p>}
    {saving === "outline" && <p className="status"><T en="The AI is writing the summary and the key words of the last lesson. This takes up to a minute." ur="اے آئی پچھلے سبق کا خلاصہ اور اہم الفاظ لکھ رہی ہے۔ ایک منٹ تک لگ سکتا ہے۔" /></p>}
    <ul className="lessons">{lessons.map(x => (
      <li key={x.id}>
        <time>{new Date(x.startedAt).toLocaleDateString(locale(), { day: "numeric", month: "short" })}<small>{time(x.startedAt)}</small></time>
        <div className="what"><b><bdi>{x.title}</bdi></b><span><bdi>{[x.subject, x.level].filter(Boolean).join(t(", ", "، ")) || t("No class", "کوئی جماعت نہیں")}</bdi></span></div>
        <span className="count"><T en={`${x.drawings} ${x.drawings === 1 ? "drawing" : "drawings"}`} ur={`${x.drawings} ${x.drawings === 1 ? "تصویر" : "تصویریں"}`} /></span>
        {busy === x.id ? <Preparing /> : <><button className="btn" disabled={!!busy} onClick={() => get(x, snapshot => setOpen({ x, snapshot }))}><T en="Read" ur="پڑھیں" /></button>
        <button className="btn take" disabled={!!busy} onClick={() => get(x, saveNotes)}><Icon name="download" /><T en="Word file" ur="ورڈ فائل" /></button></>}
        <button className="link danger" onClick={() => { if (confirm(t(`Delete the notes of "${x.title}"? The students lose them too.`, `"${x.title}" کے نوٹس حذف کر دیں؟ یہ طلبہ کے پاس سے بھی ہٹ جائیں گے۔`))) void change(`/lesson/${x.id}`, "DELETE"); }}><T en="Delete" ur="حذف کریں" /></button>
      </li>
    ))}</ul>
    {open && <div className="veil" onClick={e => { if (e.target === e.currentTarget) setOpen(null); }}><div className="dialog reader">
      <button className="btn close" aria-label={t("Close", "بند کریں")} onClick={() => setOpen(null)}><Icon name="close" /></button>
      <NotesView snapshot={open.snapshot} subject={open.x.subject} level={open.x.level} date={open.x.startedAt} /></div></div>}
  </>;
}
function Lessons({ lessons }: { lessons: Taught[] }) {
  return <><header className="page"><h1><T en="Lessons" ur="اسباق" /></h1></header>
    {lessons.length ? <LessonList lessons={lessons} /> : <div className="empty"><h2><T en="No lessons yet" ur="ابھی کوئی سبق نہیں" /></h2><p><T en="When you end a lesson, its notes are kept here for you, and on the students' own pages." ur="سبق ختم کرنے پر اس کے نوٹس یہاں، اور طلبہ کے اپنے صفحوں پر محفوظ ہو جاتے ہیں۔" /></p></div>}</>;
}

// ---- the students' accounts ----
function Students() {
  const school = useSchool()!;
  const levels = [...new Set(school.pupils.map(x => x.level))].sort();
  return <>
    <header className="page"><h1><T en="Students" ur="طلبہ" /></h1></header>
    <AddStudent />
    <p className="status"><T en="A student signs in with the roll number and the PIN. Names stay on this laptop and are never sent to the AI." ur="طالب علم رول نمبر اور پن سے جوائن کرتا ہے۔ نام اسی لیپ ٹاپ پر رہتے ہیں اور اے آئی کو نہیں بھیجے جاتے۔" /></p>
    {levels.map(level => (
      <section key={level}><h2><bdi>{level}</bdi></h2><ul className="pupils">{school.pupils.filter(p => p.level === level).sort((a, b) => a.roll.localeCompare(b.roll, "en", { numeric: true })).map(p => (
        <li key={p.id}><span>{p.roll}</span><b><bdi>{p.name}</bdi></b><button className="link danger" onClick={() => { if (confirm(t(`Remove ${p.name}? The account can no longer sign in.`, `${p.name} کو ہٹا دیں؟ یہ اکاؤنٹ پھر جوائن نہیں کر سکے گا۔`))) void change(`/pupil/${p.id}`, "DELETE"); }}><T en="Remove" ur="ہٹائیں" /></button></li>
      ))}</ul></section>
    ))}
  </>;
}
