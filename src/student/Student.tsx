import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Board, type Link } from "../board/Board";
import { Icon } from "../shared/Icon";
import { NotesView } from "../shared/NotesView";
import { STUDENT_PORT, type FromStudent, type Join, type JoinStatus, type ToStudent } from "../shared/classroom";
import type { BoardState } from "../shared/messages";
import type { Captions } from "../shared/captions";
import type { Me, Taught } from "../shared/school";
import { Brand } from "../teacher/Home";
import { saveNotes } from "../teacher/notes";
import type { NotesSnapshot } from "../teacher/notesSnapshot";

// The student's own system: sign in with a roll number and a PIN, join the lesson that is on now, and read the notes of
// every lesson before it. On the student's own device or in a tab on the teacher's laptop.
const slot = (name: string) => ({ // kept for this tab only, so a refresh keeps the student's place
  get: () => { try { return sessionStorage.getItem(name); } catch { return null; } },
  set: (v: string | null) => { try { v ? sessionStorage.setItem(name, v) : sessionStorage.removeItem(name); } catch { /* private window */ } },
});
const account = slot("dekho-pupil"), guest = slot("dekho-student"), inLesson = slot("dekho-in");
const address = () => location.port === "3000" ? `ws://${location.hostname}:${STUDENT_PORT}/ws` : `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`;
async function ask<T>(path: string, body?: unknown): Promise<T | string> {
  try {
    const r = await fetch(`/api/student/${path}`, { headers: { authorization: `Bearer ${account.get()}`, ...(body ? { "content-type": "application/json" } : {}) }, ...(body ? { method: "POST", body: JSON.stringify(body) } : {}) });
    const got = await r.json();
    return r.ok ? got : got.error;
  } catch { return "offline"; }
}

export function StudentApp() {
  useEffect(() => { document.title = "Dekho Class, student"; }, []);
  const [me, setMe] = useState<Me | null>(null);
  const [known, setKnown] = useState(!account.get()); // is it clear yet whether this tab is signed in?
  const [join, setJoin] = useState<Join | null>(() => { const t = guest.get(), a = inLesson.get() && account.get(); return a ? { t: "enter", token: a } : t ? { t: "rejoin", token: t } : null; });
  const [ended, setEnded] = useState(false);
  const look = useCallback(async () => {
    if (!account.get()) return setKnown(true);
    const got = await ask<Me>("me");
    if (typeof got !== "string") setMe(got);
    else if (got === "out") { account.set(null); setMe(null); }
    if (got !== "offline") setKnown(true);
  }, []);
  // The page finds out by itself that a lesson has started, or that new notes are there.
  useEffect(() => { if (join) return; void look(); const i = setInterval(look, 2500); return () => clearInterval(i); }, [join, look]);

  if (join) return <Lesson join={join} leave={why => { guest.set(null); inLesson.set(null); setJoin(null); setEnded(why === "ended"); }} />;
  if (!known) return <div className="center"><Brand /></div>;
  if (!me) return <SignIn done={look} guest={(code, name) => setJoin({ t: "join", code, name })} />;
  return <Home me={me} ended={ended} join={() => { setEnded(false); inLesson.set("1"); setJoin({ t: "enter", token: account.get()! }); }} out={() => { account.set(null); setMe(null); setEnded(false); }} />;
}

const WRONG: Record<string, [string, string]> = {
  wrong: ["رول نمبر یا پن درست نہیں", "The roll number or the PIN is not right."],
  too_many: ["ایک منٹ بعد کوشش کریں", "Too many tries. Wait a minute."],
  offline: ["استاد کا لیپ ٹاپ نہیں مل رہا", "The teacher's laptop cannot be reached."],
};
function SignIn({ done, guest: enter }: { done: () => void; guest: (code: string, name: string) => void }) {
  const code = new URLSearchParams(location.search).get("code") ?? "";
  const [asGuest, setAsGuest] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const text = error && (WRONG[error] ?? WRONG.offline);
  return (
    <div className="center">
      <form className="signin form" onSubmit={async e => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        if (asGuest) return enter(f.code.trim(), f.name);
        setBusy(true);
        const got = await ask<{ token: string }>("sign-in", { roll: f.roll, pin: f.pin });
        setBusy(false);
        if (typeof got === "string") return setError(got);
        account.set(got.token);
        done();
      }}>
        <Brand />
        {asGuest ? <>
          <label><span><span className="ur">نام</span> Name</span><input name="name" type="text" dir="auto" maxLength={30} required autoComplete="off" autoFocus /></label>
          <label><span><span className="ur">کلاس کا کوڈ</span> Class code</span><input name="code" type="text" inputMode="numeric" maxLength={4} required autoComplete="off" defaultValue={code} /></label>
          <button className="btn primary"><span className="ur">شامل ہوں</span><small>Join</small></button>
        </> : <>
          <label><span><span className="ur">رول نمبر</span> Roll number</span><input name="roll" type="text" maxLength={12} required autoComplete="username" autoFocus /></label>
          <label><span><span className="ur">پن</span> PIN</span><input name="pin" type="password" inputMode="numeric" pattern="[0-9]{4}" maxLength={4} required autoComplete="current-password" /></label>
          {text && <p className="bad"><span className="ur">{text[0]}</span><small>{text[1]}</small></p>}
          <button className="btn primary" disabled={busy}><span className="ur">اندر آئیں</span><small>Sign in</small></button>
        </>}
        <button type="button" className="link" onClick={() => { setAsGuest(!asGuest); setError(null); }}>{asGuest ? "I have a roll number" : "I am a guest with a class code"}</button>
      </form>
    </div>
  );
}

const day = (t: string) => new Date(t).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
function Home({ me, ended, join, out }: { me: Me; ended: boolean; join: () => void; out: () => void }) {
  const [open, setOpen] = useState<{ x: Taught; snapshot: NotesSnapshot } | null>(null);
  const [failed, setFailed] = useState(false);
  const get = async (x: Taught, f: (s: NotesSnapshot) => unknown) => { const got = await ask<NotesSnapshot>(`lesson/${x.id}`); setFailed(typeof got === "string"); if (typeof got !== "string") await f(got); };
  const past = me.live ? me.lessons.filter(x => x.endedAt) : me.lessons; // the lesson that is on now is not a past one yet
  if (open) return (
    <div className="desk student-desk"><main className="reading-page">
      <div className="row"><button className="btn" onClick={() => setOpen(null)}><Icon name="back" /><span className="ur">واپس</span><small>Back</small></button>
        <button className="btn" onClick={() => saveNotes(open.snapshot)}><Icon name="download" /><span className="ur">ورڈ فائل</span><small>Word file</small></button></div>
      <NotesView snapshot={open.snapshot} subject={open.x.subject} level={open.x.level} date={open.x.startedAt} />
    </main></div>
  );
  return (
    <div className="desk student-desk"><main>
      <header className="page"><div><p>{me.level}</p><h1><bdi>{me.name}</bdi></h1></div><Brand /><button className="link" onClick={out}><span className="ur">باہر جائیں</span> Sign out</button></header>
      {me.live ? (
        <section className="on-now"><div><p><i className="dot" /><span className="ur">سبق ابھی جاری ہے</span><small>A lesson is on now</small></p>
          <h2><bdi>{me.live.title}</bdi></h2>{me.live.subject && <span>{me.live.subject}</span>}</div>
          <button className="btn primary" onClick={join}><span className="ur">سبق میں آئیں</span><small>Join the lesson</small></button></section>
      ) : (
        <section className="on-now quiet"><p>{ended ? <><span className="ur">سبق ختم ہو گیا۔ آپ کے نوٹس نیچے ہیں۔</span><small>The lesson is over. Your notes are below.</small></>
          : <><span className="ur">ابھی کوئی سبق نہیں۔ شروع ہوتے ہی یہاں نظر آئے گا۔</span><small>No lesson right now. It shows here as soon as it starts.</small></>}</p></section>
      )}
      <h2 className="both"><span className="ur">میرے نوٹس</span><small>My notes</small></h2>
      {failed && <p className="bad">These notes could not be opened. Try again.</p>}
      {past.length ? <ul className="lessons">{past.map((x, i) => (
        <li key={x.id} className={ended && i === 0 ? "new" : ""}><time>{day(x.startedAt)}</time><div className="what"><b><bdi>{x.title}</bdi></b><span>{x.subject}</span></div>
          <button className="btn" onClick={() => get(x, snapshot => setOpen({ x, snapshot }))}><span className="ur">پڑھیں</span><small>Read</small></button>
          <button className="btn" aria-label="Word file" onClick={() => get(x, saveNotes)}><Icon name="download" /></button></li>
      ))}</ul> : <div className="empty"><p><span className="ur">ہر سبق کے بعد نوٹس یہاں ملیں گے</span></p><p>After each lesson, its notes are kept here.</p></div>}
    </main></div>
  );
}

// The lesson that is on now. The student's screen is the same board as the classroom's, with help that only they see.
function Lesson({ join, leave }: { join: Join; leave: (why: "left" | "ended") => void }) {
  const [status, setStatus] = useState<JoinStatus | null>(null);
  const [online, setOnline] = useState(false);
  const [teacherHere, setTeacherHere] = useState(true);
  const [elsewhere, setElsewhere] = useState(false);
  const ws = useRef<WebSocket | null>(null);
  const show = useRef<(s: BoardState) => void>(() => {});
  const caption = useRef<(update: Captions) => void>(() => {});
  const inside = useRef(false);
  const unsent = useRef<FromStudent[]>([]); // pressed while the connection was lost
  const gone = useRef(leave);
  gone.current = leave;

  useEffect(() => {
    let closed = false, retry: ReturnType<typeof setTimeout>, hello: Join = join;
    const open = () => {
      const w = (ws.current = new WebSocket(address()));
      w.onopen = () => { setOnline(true); w.send(JSON.stringify(hello)); };
      w.onmessage = e => {
        const m: ToStudent = JSON.parse(e.data);
        if (m.t === "state") return show.current(m.state);
        if (m.t === "captions") return caption.current(m.update);
        setTeacherHere(m.teacherHere);
        if (m.status === "ended") { closed = true; return gone.current("ended"); }
        if (m.status === "out" && join.t === "enter" && !inside.current) { closed = true; return gone.current("left"); } // the lesson was over before this page came back
        setStatus(m.status);
        if (join.t !== "enter" && m.token) { guest.set(m.token); hello = { t: "rejoin", token: m.token }; }
        if (m.status === "out") unsent.current = [];
        inside.current = m.status === "in";
        if (inside.current) for (const x of [{ t: "hello" } as const, ...unsent.current.splice(0)]) w.send(JSON.stringify(x));
      };
      w.onclose = e => { inside.current = false; if (e.code === 4000) { closed = true; setElsewhere(true); } setOnline(false); if (!closed) retry = setTimeout(open, 1500); };
    };
    open();
    return () => { closed = true; clearTimeout(retry); ws.current?.close(); };
  }, [join]);

  const link = useMemo<Link>(() => (onState, onCaptions) => {
    show.current = onState;
    caption.current = onCaptions;
    return {
      send: m => { if (inside.current && ws.current?.readyState === 1) ws.current.send(JSON.stringify(m)); else if (m.t !== "hello") unsent.current.push(m); },
      close: () => { show.current = () => {}; caption.current = () => {}; },
    };
  }, []);

  const back = <button className="btn" onClick={() => leave("left")}><span className="ur">واپس</span><small>Back</small></button>;
  if (elsewhere) return <div className="center"><p className="ur">یہ سبق کسی اور جگہ کھلا ہے</p><p>This lesson is open in another tab or on another device.</p>{back}</div>;
  if (status === "in") return (
    <div className="student">
      {(!online || !teacherHere) && <p className="warn">{online ? "Waiting for the teacher's screen" : "Connection lost. Trying again"} <span className="ur">انتظار کریں</span></p>}
      <Board link={link} tools={<button className="btn" onClick={() => leave("left")}><Icon name="close" /><span className="ur">باہر</span><small>Leave</small></button>} />
    </div>
  );
  if (status === "wrong_code" || status === "too_many" || status === "out") return <div className="center"><p className="ur">{status === "wrong_code" ? "یہ کوڈ درست نہیں" : status === "out" ? "آپ اس سبق میں نہیں ہیں" : "تھوڑی دیر بعد کوشش کریں"}</p><p>{status === "wrong_code" ? "That code is not right." : status === "out" ? "You are not in this lesson." : "Too many tries, or the class is full. Wait a minute."}</p>{back}</div>;
  return <div className="center"><Icon name="clock" /><p className="ur">{status === "waiting" ? "استاد کا انتظار کریں" : "ذرا انتظار کریں"}</p><p>{status === "waiting" ? "Waiting for the teacher to let you in" : "Opening the lesson"}</p>{back}</div>;
}
