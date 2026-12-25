import { useEffect, useMemo, useRef, useState } from "react";
import { Board, type Link } from "../board/Board";
import { Icon } from "../shared/Icon";
import { STUDENT_PORT, type FromStudent, type JoinStatus, type ToStudent } from "../shared/classroom";
import type { BoardState } from "../shared/messages";
import type { Captions } from "../shared/captions";

// A student's own device. It asks to join, waits for the teacher, then shows the same board as the classroom.
const TOKEN = "dekho-student"; // kept for this tab only, so a refresh keeps the student's place
const token = { get: () => { try { return sessionStorage.getItem(TOKEN); } catch { return null; } }, set: (v: string | null) => { try { v ? sessionStorage.setItem(TOKEN, v) : sessionStorage.removeItem(TOKEN); } catch { /* private window */ } } };
const address = () => location.port === "3000" ? `ws://${location.hostname}:${STUDENT_PORT}/ws` : `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`;
const TEXT: Partial<Record<JoinStatus, [string, string]>> = {
  wrong_code: ["یہ کوڈ درست نہیں", "That code is not right."],
  too_many: ["تھوڑی دیر بعد کوشش کریں", "Too many tries, or the class is full. Wait a minute."],
  out: ["آپ کلاس سے باہر ہیں", "You are not in the class. You can ask to join again."],
};

export function Student() {
  const [status, setStatus] = useState<JoinStatus | "new">("new");
  const [online, setOnline] = useState(false);
  const [teacherHere, setTeacherHere] = useState(true);
  const ws = useRef<WebSocket | null>(null);
  const show = useRef<(s: BoardState) => void>(() => {});
  const caption = useRef<(update: Captions) => void>(() => {});
  const inside = useRef(false);
  const unsent = useRef<FromStudent[]>([]); // pressed while the connection was lost

  useEffect(() => {
    let closed = false, retry: ReturnType<typeof setTimeout>;
    const open = () => {
      const w = (ws.current = new WebSocket(address()));
      w.onopen = () => { setOnline(true); const t = token.get(); if (t) w.send(JSON.stringify({ t: "rejoin", token: t })); };
      w.onmessage = e => {
        const m: ToStudent = JSON.parse(e.data);
        if (m.t === "state") return show.current(m.state);
        if (m.t === "captions") return caption.current(m.update);
        setTeacherHere(m.teacherHere);
        setStatus(m.status);
        if (m.token) token.set(m.token);
        if (m.status === "out") { token.set(null); unsent.current = []; }
        inside.current = m.status === "in";
        if (inside.current) for (const x of [{ t: "hello" } as const, ...unsent.current.splice(0)]) w.send(JSON.stringify(x));
      };
      w.onclose = () => { inside.current = false; setOnline(false); if (!closed) retry = setTimeout(open, 1500); };
    };
    open();
    return () => { closed = true; clearTimeout(retry); ws.current?.close(); };
  }, []);

  const link = useMemo<Link>(() => (onState, onCaptions) => {
    show.current = onState;
    caption.current = onCaptions;
    return {
      send: m => { if (inside.current && ws.current?.readyState === 1) ws.current.send(JSON.stringify(m)); else if (m.t !== "hello") unsent.current.push(m); },
      close: () => { show.current = () => {}; caption.current = () => {}; },
    };
  }, []);

  if (status === "in") return (
    <div className="student">
      {(!online || !teacherHere) && <p className="warn center-text">{online ? "Waiting for the teacher's screen…" : "Connection lost. Trying again…"} <span className="ur">انتظار کریں</span></p>}
      <Board link={link} />
    </div>
  );
  if (status === "waiting") return (
    <div className="board notice wait"><Icon name="clock" /><p className="ur big">استاد کا انتظار کریں</p><p>Waiting for the teacher to let you in</p></div>
  );
  const text = TEXT[status as JoinStatus];
  return (
    <form className="joinForm" onSubmit={e => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      ws.current?.send(JSON.stringify({ t: "join", code: String(f.get("code")).trim(), name: String(f.get("name")) }));
    }}>
      <h1>Dekho Class</h1>
      <label><span className="ur">نام</span> Name or nickname<input name="name" type="text" maxLength={30} required autoComplete="off" /></label>
      <label><span className="ur">کلاس کا کوڈ</span> Class code<input name="code" type="text" inputMode="numeric" maxLength={4} required autoComplete="off" defaultValue={new URLSearchParams(location.search).get("code") ?? ""} /></label>
      <button className="key" disabled={!online}><span className="ur">شامل ہوں</span> Join</button>
      {text && <p className="bad"><span className="ur">{text[0]}</span><br />{text[1]}</p>}
      {!online && <p className="warn">Connecting…</p>}
      <p className="status">Your name is shown to the teacher during this class. It is not saved.</p>
    </form>
  );
}
