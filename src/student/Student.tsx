import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Board, type Link } from "../board/Board";
import { Icon } from "../shared/Icon";
import { LangSwitch, locale, page, T, useLang } from "../shared/lang";
import { NotesView, Preparing } from "../shared/NotesView";
import { STUDENT_PORT, type FromStudent, type Join, type JoinStatus, type ToStudent } from "../shared/classroom";
import type { BoardState } from "../shared/messages";
import type { Captions } from "../shared/captions";
import { digits, type Me, type Sign, type Taught } from "../shared/school";
import { Brand } from "../teacher/Home";
import { saveNotes } from "../teacher/notes";
import type { NotesSnapshot } from "../teacher/notesSnapshot";

// The student's own system: sign in with a roll number and a PIN, join a class with the class PIN once the teacher lets
// them in, and read the notes of every lesson before it. On the student's own device or in a tab on the teacher's laptop.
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
  useLang(); // the whole page changes with it
  const [me, setMe] = useState<Me | null>(null);
  const [known, setKnown] = useState(!account.get()); // is it clear yet whether this tab is signed in?
  const [join, setJoin] = useState<Join | null>(() => { const t = guest.get(), a = inLesson.get() && account.get(); return a ? { t: "enter", token: a } : t ? { t: "rejoin", token: t } : null; });
  const [ended, setEnded] = useState(false);
  const [no, setNo] = useState<No | null>(null); // why the last try to join did not work
  const enter = (j: Join) => { setEnded(false); setNo(null); setJoin(j); };
  const look = useCallback(async () => {
    if (!account.get()) return setKnown(true);
    const got = await ask<Me>("me");
    if (typeof got !== "string") setMe(got);
    else if (got === "out") { account.set(null); setMe(null); }
    if (got !== "offline") setKnown(true);
  }, []);
  // New notes show by themselves.
  useEffect(() => { if (join) return; void look(); const i = setInterval(look, 2500); return () => clearInterval(i); }, [join, look]);

  if (join) return <Lesson join={join} leave={why => { guest.set(null); inLesson.set(null); setJoin(null); setEnded(why === "ended"); setNo(why === "ended" || why === "left" ? null : why); }} />;
  if (!known) return <div className="center peacock"><Brand /></div>;
  if (!me) return <SignIn no={no} done={() => { setNo(null); void look(); }} guest={(code, name) => enter({ t: "join", code, name })} />;
  return <Home me={me} ended={ended} no={no} join={code => { inLesson.set("1"); enter({ t: "enter", token: account.get()!, code }); }} out={() => { account.set(null); setMe(null); setEnded(false); setNo(null); }} />;
}

type No = Exclude<JoinStatus, "waiting" | "in" | "ended">;
const REFUSED: Record<No, [string, string]> = {
  wrong_code: ["کلاس کا پن درست نہیں۔ استاد کی سکرین پر دیکھیں۔", "That class PIN is not right. Look at your teacher's screen."],
  other_class: ["یہ پن کسی اور جماعت کا ہے۔", "This PIN is for another class."],
  too_many: ["بہت زیادہ کوششیں، یا کلاس بھر گئی ہے۔ ایک منٹ بعد کوشش کریں۔", "Too many tries, or the class is full. Wait a minute."],
  out: ["آپ اس سبق میں نہیں ہیں۔ استاد سے پوچھیں۔", "You are not in this lesson. Ask your teacher."],
};
const urlPin = () => new URLSearchParams(location.search).get("code") ?? ""; // from the QR code
const PinBox = () => <input name="code" className="pinbox" type="text" inputMode="numeric" maxLength={4} required autoComplete="off" autoFocus defaultValue={urlPin()} dir="ltr" />;

const WRONG: Record<string, [string, string]> = {
  no_account: ["اس رول نمبر کا کوئی طالب علم نہیں۔ استاد سے کہیں کہ وہ آپ کو شامل کریں۔", "No student has this roll number yet. Ask your teacher to add you."],
  wrong: ["پن درست نہیں", "The PIN is not right."],
  too_many: ["ایک منٹ بعد کوشش کریں", "Too many tries. Wait a minute."],
  offline: ["استاد کا لیپ ٹاپ نہیں مل رہا", "The teacher's laptop cannot be reached."],
};
let guestName = ""; // kept for a second try, after a wrong PIN
function SignIn({ no, done, guest: enter }: { no: No | null; done: () => void; guest: (code: string, name: string) => void }) {
  const [asGuest, setAsGuest] = useState(!!no);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const text = error ? WRONG[error] ?? WRONG.offline : asGuest && no && REFUSED[no];
  // Both languages at once, because nobody has chosen yet. The choice is for what comes after.
  return (
    <div className="center peacock">
      <Brand />
      <form className="signin form" autoComplete="off" onSubmit={async e => {
        e.preventDefault();
        const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        if (asGuest) return enter(digits(f.code.trim()), (guestName = f.name));
        setBusy(true);
        const got = await ask<{ token: string }>("sign-in", { roll: digits(f.roll.trim()), pin: digits(f.pin.trim()) });
        setBusy(false);
        if (typeof got === "string") return setError(got);
        account.set(got.token);
        done();
      }}>
        <h1><T both en={asGuest ? "Guest" : "Student"} ur={asGuest ? "مہمان" : "طالب علم"} /></h1>
        {asGuest ? <>
          <label><span><T both en="Name" ur="نام" /></span><input name="name" type="text" dir="auto" maxLength={30} required autoComplete="off" autoFocus={!guestName} defaultValue={guestName} /></label>
          <label><span><T both en="Class PIN" ur="کلاس کا پن" /></span><input name="code" type="text" inputMode="numeric" maxLength={4} required autoComplete="off" autoFocus={!!guestName} defaultValue={urlPin()} /></label>
        </> : <>
          <label><span><T both en="Roll number" ur="رول نمبر" /></span><input name="roll" type="text" maxLength={12} required autoComplete="off" autoFocus /></label>
          {/* Not a password box: the browser would fill in the teacher's own password, which is kept for the same address. */}
          <label><span><T both en="Your PIN" ur="آپ کا پن" /></span><input name="pin" className="secret" type="text" inputMode="numeric" maxLength={4} required autoComplete="off" /></label>
        </>}
        <div className="choose"><T both en="Language" ur="زبان" /><LangSwitch /></div>
        {text && <p className="bad"><span className="ur">{text[0]}</span><small>{text[1]}</small></p>}
        <button className="btn primary" disabled={busy}><T both en={asGuest ? "Join" : "Sign in"} ur="جوائن کریں" /></button>
        <button type="button" className="link" onClick={() => { setAsGuest(!asGuest); setError(null); }}>{asGuest ? <T both en="I have a roll number" ur="میرا رول نمبر ہے" /> : <T both en="I am a guest with a class PIN" ur="میرے پاس صرف کلاس کا پن ہے" />}</button>
      </form>
    </div>
  );
}

const day = (at: string) => new Date(at).toLocaleDateString(locale(), { weekday: "short", day: "numeric", month: "short" });
// "Join a class": the student types the PIN that is on the teacher's screen. The teacher then sees who is asking.
function JoinClass({ ended, no, join }: { ended: boolean; no: No | null; join: (code: string) => void }) {
  const [open, setOpen] = useState(!!no || !!urlPin());
  if (!open) return (
    <section className="on-now"><div><h2>{ended ? <T en="The lesson is over" ur="سبق ختم ہو گیا" /> : <T en="Is your class starting?" ur="کلاس شروع ہو رہی ہے؟" />}</h2>
      <p>{ended ? <T en="Your notes are below." ur="آپ کے نوٹس نیچے ہیں۔" /> : <T en="Your teacher shows a class PIN." ur="استاد کی سکرین پر کلاس کا پن ہوتا ہے۔" />}</p></div>
      <button className="btn primary" onClick={() => setOpen(true)}><T en="Join a class" ur="کلاس جوائن کریں" /></button></section>
  );
  return (
    <form className="on-now" autoComplete="off" onSubmit={e => { e.preventDefault(); join(digits(String(new FormData(e.currentTarget).get("code")).trim())); }}>
      <div><h2><T en="Class PIN" ur="کلاس کا پن" /></h2>
        <p className={no ? "bad" : ""}>{no ? <T en={REFUSED[no][1]} ur={REFUSED[no][0]} /> : <T en="Type the 4 numbers from your teacher's screen." ur="استاد کی سکرین سے 4 ہندسے لکھیں۔" />}</p></div>
      <div className="row"><PinBox /><button className="btn primary"><T en="Join" ur="جوائن کریں" /></button></div>
    </form>
  );
}

function Home({ me, ended, no, join, out }: { me: Me; ended: boolean; no: No | null; join: (code: string) => void; out: () => void }) {
  const [open, setOpen] = useState<{ x: Taught; snapshot: NotesSnapshot } | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null); // the lesson whose notes are being made
  const get = async (x: Taught, f: (s: NotesSnapshot) => unknown) => { setBusy(x.id); const got = await ask<NotesSnapshot>(`lesson/${x.id}`); setFailed(typeof got === "string"); if (typeof got !== "string") await f(got); setBusy(null); };
  const past = me.live ? me.lessons.filter(x => x.endedAt) : me.lessons; // the lesson that is on now is not a past one yet
  const top = <header className="band"><Brand /><div><b><bdi>{me.name}</bdi></b><span><bdi>{me.level}</bdi></span></div><LangSwitch /><button className="btn" onClick={out}><T en="Sign out" ur="لاگ آؤٹ" /></button></header>;
  if (open) return (
    <div className="desk student-desk" {...page()}>{top}<main className="reading-page">
      <div className="row"><button className="btn" onClick={() => setOpen(null)}><Icon name="back" /><T en="Back" ur="واپس" /></button>
        <button className="btn take" onClick={() => saveNotes(open.snapshot)}><Icon name="download" /><T en="Word file" ur="ورڈ فائل" /></button></div>
      <NotesView snapshot={open.snapshot} subject={open.x.subject} level={open.x.level} date={open.x.startedAt} />
    </main></div>
  );
  return (
    <div className="desk student-desk" {...page()}>{top}<main>
      <JoinClass ended={ended} no={no} join={join} />
      <h2><T en="My notes" ur="میرے نوٹس" /></h2>
      {failed && <p className="bad"><T en="These notes could not be opened. Try again." ur="یہ نوٹس نہیں کھلے۔ دوبارہ کوشش کریں۔" /></p>}
      {past.length ? <ul className="lessons">{past.map((x, i) => (
        <li key={x.id} className={ended && i === 0 ? "new" : ""}><time>{day(x.startedAt)}</time><div className="what"><b><bdi>{x.title}</bdi></b><span><bdi>{x.subject}</bdi></span></div>
          {busy === x.id ? <Preparing /> : <><button className="btn" disabled={!!busy} onClick={() => get(x, snapshot => setOpen({ x, snapshot }))}><T en="Read" ur="پڑھیں" /></button>
          <button className="btn take" disabled={!!busy} onClick={() => get(x, saveNotes)}><Icon name="download" /><T en="Word file" ur="ورڈ فائل" /></button></>}</li>
      ))}</ul> : <div className="empty"><p><T en="After each lesson, its notes are kept here." ur="ہر سبق کے بعد نوٹس یہاں ملیں گے۔" /></p></div>}
    </main></div>
  );
}

// The lesson that is on now. The student's screen is the same board as the classroom's, with help that only they see.
function Lesson({ join, leave }: { join: Join; leave: (why: "left" | "ended" | No) => void }) {
  const [status, setStatus] = useState<JoinStatus | null>(null);
  const [online, setOnline] = useState(false);
  const [teacherHere, setTeacherHere] = useState(true);
  const [elsewhere, setElsewhere] = useState(false);
  const [signs, setSigns] = useState<Sign[]>(); // the class's own signs, for the camera in the question box
  const ws = useRef<WebSocket | null>(null);
  const show = useRef<(s: BoardState) => void>(() => {});
  const caption = useRef<(update: Captions) => void>(() => {});
  const inside = useRef(false);
  const known = useRef(false); // the teacher has this student in the list: waiting, or let in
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
        if (m.t === "signs") return setSigns(m.signs);
        setTeacherHere(m.teacherHere);
        if (m.status === "ended") { closed = true; return gone.current("ended"); }
        if (m.status !== "waiting" && m.status !== "in") { // back to the page before, with the reason. After a refresh there is no reason: the lesson was over
          closed = true;
          return gone.current(m.status === "out" && !known.current ? "left" : m.status);
        }
        known.current = true;
        setStatus(m.status);
        if (join.t === "enter") hello = { t: "enter", token: join.token }; // the place is kept now: no PIN when the connection comes back
        else if (m.token) { guest.set(m.token); hello = { t: "rejoin", token: m.token }; }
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

  const back = <button className="btn" onClick={() => leave("left")}><T en="Back" ur="واپس" /></button>;
  if (elsewhere) return <div className="center" {...page()}><h2><T en="This lesson is open in another tab or on another device." ur="یہ سبق کسی اور جگہ کھلا ہے۔" /></h2>{back}</div>;
  if (status === "in") return (
    <div className="student">
      {(!online || !teacherHere) && <p className="warn">{online ? <T en="Waiting for the teacher's screen" ur="استاد کی سکرین کا انتظار ہے" /> : <T en="Connection lost. Trying again" ur="رابطہ ٹوٹ گیا۔ دوبارہ کوشش ہو رہی ہے" />}</p>}
      <Board link={link} signs={signs} tools={<button className="btn" onClick={() => leave("left")}><Icon name="close" /><T en="Leave" ur="باہر جائیں" /></button>} />
    </div>
  );
  return <div className="center" {...page()}><Icon name="clock" /><h2>{status === "waiting" ? <T en="Your teacher can see you are here. Wait to be let in." ur="استاد کو پتا چل گیا ہے۔ اجازت کا انتظار کریں۔" /> : <T en="Opening the lesson" ur="سبق کھل رہا ہے" />}</h2>{back}</div>;
}
