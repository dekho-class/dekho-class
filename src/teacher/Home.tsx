import { useEffect, useState, useSyncExternalStore } from "react";
import { Icon } from "../shared/Icon";
import { NotesView } from "../shared/NotesView";
import type { SchoolClass, Taught } from "../shared/school";
import { LESSON_IDS } from "../store/lessons";
import { getState, subscribe } from "./controller";
import { saveNotes } from "./notes";
import type { NotesSnapshot } from "./notesSnapshot";
import { account, useRoom } from "./room";
import { change, notesOf, useSchool } from "./schoolStore";
import { begin, useLecture } from "./session";
import { READY } from "./Teacher";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const dayName = (d: Date) => d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });
const time = (t: string) => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const now = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const useClock = () => { const [t, set] = useState(now); useEffect(() => { const i = setInterval(() => set(now()), 10_000); return () => clearInterval(i); }, []); return t; };

type Page = "today" | "lessons" | "students";
export function Home() {
  const [page, setPage] = useState<Page>("today");
  const [starting, setStarting] = useState<SchoolClass | "other" | null>(null);
  const r = useRoom(), school = useSchool();
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => { void change().then(setProblem); }, []);
  const tab = (to: Page, icon: "calendar" | "book" | "people", text: string) =>
    <button aria-current={page === to ? "page" : undefined} onClick={() => setPage(to)}><Icon name={icon} />{text}</button>;
  return (
    <div className="desk">
      <nav className="rail" aria-label="Main">
        <Brand />
        {tab("today", "calendar", "Today")}
        {tab("lessons", "book", "Lessons")}
        {tab("students", "people", "Students")}
        <div className="me"><b>{r.account?.name}</b><button className="link" onClick={() => account("sign-out")}>Sign out</button></div>
      </nav>
      <main>
        {problem && <p className="bad">{problem}</p>}
        {!school ? null
          : page === "today" ? <Today classes={school.classes} lessons={school.lessons} start={setStarting} more={() => setPage("lessons")} />
          : page === "lessons" ? <Lessons lessons={school.lessons} />
          : <Students />}
      </main>
      {starting && <StartLesson of={starting === "other" ? null : starting} close={() => setStarting(null)} />}
    </div>
  );
}
export const Brand = () => <span className="brand"><i aria-hidden="true" />Dekho Class</span>;

// ---- today: the timetable ----
function Today({ classes, lessons, start, more }: { classes: SchoolClass[]; lessons: Taught[]; start: (c: SchoolClass | "other") => void; more: () => void }) {
  const clock = useClock(), today = new Date();
  const [editing, setEditing] = useState<SchoolClass | "new" | null>(null);
  const due = classes.filter(c => c.days.includes(today.getDay())).sort((a, b) => a.from.localeCompare(b.from));
  const rest = classes.filter(c => !due.includes(c));
  const state = (c: SchoolClass) => (clock < c.from ? "later" : clock >= c.to ? "over" : "now");
  const main = due.find(c => state(c) === "now") ?? due.find(c => state(c) === "later"); // the one with the large button
  const row = (c: SchoolClass, mode: "now" | "later" | "over" | "other") => (
    <li key={c.id} className={mode}>
      <time>{c.from}<small>{c.to}</small></time>
      <div className="what"><b>{c.subject}</b><span>{c.level}{mode === "other" && `, ${c.days.map(d => DAYS[d].slice(0, 3)).join(" ")}`}</span></div>
      {mode === "now" && <span className="tag on">Now</span>}
      <button className="link" onClick={() => setEditing(c)}>Edit</button>
      <button className={c === main ? "btn primary" : "btn"} onClick={() => start(c)}>Start lesson</button>
    </li>
  );
  return <>
    <header className="page"><div><p>{dayName(today)}</p><h1>Today's classes</h1></div>
      <button className="btn" onClick={() => setEditing("new")}>Add a class</button></header>
    {editing && <ClassForm c={editing === "new" ? null : editing} close={() => setEditing(null)} />}
    {!classes.length && !editing ? (
      <div className="empty"><h2>Add your first class</h2><p>Give it a subject, a class and a time. It then shows here on its days, ready to start.</p>
        <div className="row"><button className="btn primary" onClick={() => setEditing("new")}>Add a class</button><button className="btn" onClick={() => start("other")}>Teach without a timetable</button></div></div>
    ) : (
      <ul className="timetable">
        {due.map(c => row(c, state(c)))}
        {!due.length && !!classes.length && <li className="none">No class is planned for today.</li>}
      </ul>
    )}
    {!!classes.length && <button className="link" onClick={() => start("other")}>Start a lesson that is not in the timetable</button>}
    {!!rest.length && <><h2>Other days</h2><ul className="timetable">{rest.map(c => row(c, "other"))}</ul></>}
    {!!lessons.length && <><h2>Last lessons</h2><LessonList lessons={lessons.slice(0, 3)} />{lessons.length > 3 && <button className="link" onClick={more}>All lessons</button>}</>}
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
      <h2>{c ? "Change this class" : "New class"}</h2>
      <label>Subject<input name="subject" required maxLength={40} defaultValue={c?.subject} placeholder="Science" autoFocus /></label>
      <label>Class<input name="level" required maxLength={40} defaultValue={c?.level} placeholder="Class 4" /></label>
      <label>From<input name="from" type="time" required defaultValue={c?.from ?? "09:00"} /></label>
      <label>To<input name="to" type="time" required defaultValue={c?.to ?? "09:40"} /></label>
      <fieldset><legend>Days</legend>{[1, 2, 3, 4, 5, 6, 0].map(d =>
        <button key={d} type="button" className="chip" aria-pressed={days.includes(d)} onClick={() => setDays(days.includes(d) ? days.filter(x => x !== d) : [...days, d])}>{DAYS[d].slice(0, 3)}</button>)}</fieldset>
      {error && <p className="bad">{error}</p>}
      <div className="row"><button className="btn primary">Save class</button><button type="button" className="btn" onClick={close}>Cancel</button>
        {c && <button type="button" className="link danger" onClick={async () => { if (confirm(`Remove ${c.subject}, ${c.level} from the timetable? Its notes are kept.`)) { await change(`/class/${c.id}`, "DELETE"); close(); } }}>Remove class</button>}</div>
    </form>
  );
}

function StartLesson({ of, close }: { of: SchoolClass | null; close: () => void }) {
  const s = useSyncExternalStore(subscribe, getState);
  const [from, setFrom] = useState("new");
  const [lang, setLang] = useState<"ur" | "en">("ur");
  return (
    <div className="veil" onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <form className="dialog form" role="dialog" aria-modal="true" aria-label="Start a lesson" onSubmit={e => {
        e.preventDefault();
        const f = new FormData(e.currentTarget), text = (n: string) => String(f.get(n) ?? "").trim() || undefined;
        void begin({ from, title: text("title") ?? "", lang, subject: of?.subject ?? text("subject"), level: of?.level ?? text("level") });
        close();
      }}>
        <h2>{of ? `${of.subject}, ${of.level}` : "Start a lesson"}</h2>
        {!of && <><label>Subject<input name="subject" maxLength={40} placeholder="Science" /></label><label>Class<input name="level" maxLength={40} placeholder="Class 4" /></label></>}
        <label className="wide">Begin with
          <select value={from} onChange={e => setFrom(e.target.value)}>
            <option value="new">An empty lesson</option>
            <optgroup label="Ready to teach">{LESSON_IDS.filter(id => id !== "live").map(id => <option key={id} value={id}>{READY[id] ?? id}</option>)}</optgroup>
            {!!s.mine.length && <optgroup label="Taught before">{s.mine.map(x => <option key={x.id} value={x.id}>{x.title}</option>)}</optgroup>}
          </select></label>
        {from === "new" && <>
          <label className="wide">What is it about?<input name="title" dir="auto" maxLength={80} autoFocus placeholder="پودے, or: Plants" /></label>
          <fieldset><legend>You will speak</legend>
            <button type="button" className="chip" aria-pressed={lang === "ur"} onClick={() => setLang("ur")}><span className="ur">اردو</span></button>
            <button type="button" className="chip" aria-pressed={lang === "en"} onClick={() => setLang("en")}>English</button></fieldset></>}
        <div className="row"><button className="btn primary">Start lesson</button><button type="button" className="btn" onClick={close}>Cancel</button></div>
      </form>
    </div>
  );
}

// ---- lessons that were taught, with their notes ----
function LessonList({ lessons }: { lessons: Taught[] }) {
  const [open, setOpen] = useState<{ x: Taught; snapshot: NotesSnapshot } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { saving } = useLecture();
  const get = async (x: Taught, f: (s: NotesSnapshot) => unknown) => { setError(null); try { await f(await notesOf(x.id)); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } };
  return <>
    {error && <p className="bad">{error}</p>}
    {saving === "outline" && <p className="status">Writing the summary and the key words of the last lesson. Its notes can be opened already.</p>}
    <ul className="lessons">{lessons.map(x => (
      <li key={x.id}>
        <time>{new Date(x.startedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}<small>{time(x.startedAt)}</small></time>
        <div className="what"><b><bdi>{x.title}</bdi></b><span>{[x.subject, x.level].filter(Boolean).join(", ") || "No class"}</span></div>
        <span className="count">{x.drawings} {x.drawings === 1 ? "drawing" : "drawings"}</span>
        <button className="btn" onClick={() => get(x, snapshot => setOpen({ x, snapshot }))}>Read</button>
        <button className="btn" onClick={() => get(x, saveNotes)}><Icon name="download" />Word file</button>
        <button className="link danger" onClick={() => { if (confirm(`Delete the notes of "${x.title}"? The students lose them too.`)) void change(`/lesson/${x.id}`, "DELETE"); }}>Delete</button>
      </li>
    ))}</ul>
    {open && <div className="veil" onClick={e => { if (e.target === e.currentTarget) setOpen(null); }}><div className="dialog reader">
      <button className="btn close" aria-label="Close" onClick={() => setOpen(null)}><Icon name="close" /></button>
      <NotesView snapshot={open.snapshot} subject={open.x.subject} level={open.x.level} date={open.x.startedAt} /></div></div>}
  </>;
}
function Lessons({ lessons }: { lessons: Taught[] }) {
  return <><header className="page"><h1>Lessons</h1></header>
    {lessons.length ? <LessonList lessons={lessons} /> : <div className="empty"><h2>No lessons yet</h2><p>When you end a lesson, its notes are kept here for you, and on the students' own pages.</p></div>}</>;
}

// ---- the students' accounts ----
function Students() {
  const school = useSchool()!;
  const [error, setError] = useState<string | null>(null);
  const levels = [...new Set([...school.classes, ...school.pupils].map(x => x.level))].sort();
  return <>
    <header className="page"><h1>Students</h1></header>
    <form className="panel form" onSubmit={async e => {
      e.preventDefault();
      const form = e.currentTarget, failed = await change("/pupil", "POST", Object.fromEntries(new FormData(form)));
      setError(failed);
      if (!failed) { const level = (form.elements.namedItem("level") as HTMLInputElement).value; form.reset(); (form.elements.namedItem("level") as HTMLInputElement).value = level; (form.elements.namedItem("name") as HTMLInputElement).focus(); }
    }}>
      <h2>Add a student</h2>
      <label>Name<input name="name" dir="auto" required maxLength={40} autoComplete="off" /></label>
      <label>Class<input name="level" required maxLength={40} list="levels" defaultValue={levels[0]} placeholder="Class 4" /></label>
      <label>Roll number<input name="roll" required maxLength={12} autoComplete="off" /></label>
      <label>PIN, 4 numbers<input name="pin" required inputMode="numeric" pattern="[0-9]{4}" maxLength={4} autoComplete="off" /></label>
      <datalist id="levels">{levels.map(l => <option key={l} value={l} />)}</datalist>
      {error && <p className="bad">{error}</p>}
      <div className="row"><button className="btn primary">Add student</button><small>The student signs in with the roll number and the PIN. Names stay on this laptop and are never sent to the AI.</small></div>
    </form>
    {levels.map(level => {
      const all = school.pupils.filter(p => p.level === level).sort((a, b) => a.roll.localeCompare(b.roll, "en", { numeric: true }));
      return !!all.length && <section key={level}><h2>{level}</h2><ul className="pupils">{all.map(p => (
        <li key={p.id}><span>{p.roll}</span><b><bdi>{p.name}</bdi></b><button className="link danger" onClick={() => { if (confirm(`Remove ${p.name}? The account can no longer sign in.`)) void change(`/pupil/${p.id}`, "DELETE"); }}>Remove</button></li>
      ))}</ul></section>;
    })}
  </>;
}
