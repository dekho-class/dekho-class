import { useSyncExternalStore } from "react";
import { nameParts } from "../shared/contract";
import { getState, helpNext, nameOf, quote, subscribe } from "./controller";
import { connect, tellRoom, useRoom } from "./room";

// The line for help. Always near the top, also when nobody uses their own device.
export function HelpLine() {
  useRoom();
  const s = useSyncExternalStore(subscribe, getState);
  if (!s.line.length) return null;
  return (
    <div className="need">
      <div>{s.line.length} waiting for help: {s.line.map(x => {
        const step = s.lesson.steps.findIndex(y => y.id === x.stepId);
        return `${nameOf(x.who) ?? "this laptop"} (${x.meaning === "question" ? `question ${quote(x.text)}`.trim() : `step ${step + 1}, ${nameParts(s.lesson.steps[step]?.scene, x.itemId)}`})`;
      }).join(", ")}</div>
      <button className="btn" disabled={s.running || !!s.alert} onClick={helpNext}>Help the next student<kbd>H</kbd></button>
    </div>
  );
}

// On /stage the class panel is inside a closed menu, so a student who asks to join is also shown outside it.
export function AskIn() {
  const waiting = useRoom().info?.students.filter(x => x.status === "waiting") ?? [];
  return waiting.map(x => (
    <div key={x.id} className="need ask-out"><div><b>{x.name}</b> wants to join.</div>
      <span className="row">
        <button className="btn primary" onClick={() => tellRoom({ t: "admit", id: x.id })}>Let in</button>
        <button className="btn" onClick={() => tellRoom({ t: "remove", id: x.id })}>No</button>
      </span>
    </div>
  ));
}

// Who is in the lesson, and how a student's own device gets here.
export function ClassPanel() {
  const r = useRoom();
  if (r.link === "elsewhere") return <><h2>Students</h2><p>This lesson is open in another window.</p><button className="btn" onClick={connect}>Use this window</button></>;
  if (!r.info) return <><h2>Students</h2><p className="status">{r.link === "on" ? "Opening the class…" : "Looking for the server on this laptop…"}</p></>;
  const waiting = r.info.students.filter(x => x.status === "waiting"), inside = r.info.students.filter(x => x.status === "in");
  return <>
    <h2>In this lesson</h2>
    {waiting.map(x => <div key={x.id} className="need"><p><b>{x.name}</b> wants to join.</p>
      <div className="row"><button className="btn primary" onClick={() => tellRoom({ t: "admit", id: x.id })}>Let in</button><button className="btn" onClick={() => tellRoom({ t: "remove", id: x.id })}>No</button></div></div>)}
    {!inside.length && <p className="status">No student has joined yet.</p>}
    <ul className="pupils">{inside.map(x => <li key={x.id} className={x.online ? "" : "away"}><b><bdi>{x.name}</bdi></b>{!x.online && <small>lost connection</small>}<button className="link danger" onClick={() => tellRoom({ t: "remove", id: x.id })}>Remove</button></li>)}</ul>
    <h2>How students join</h2>
    <p>They sign in with their roll number and PIN.</p>
    <p><a href="/student" target="dekho-student">Open the student page on this laptop</a></p>
    {r.info.links.length ? <>
      <p>On their own device, on the same Wi-Fi, they scan this or open the address:</p>
      <div className="qr" dangerouslySetInnerHTML={{ __html: r.info.qr }} />
      {r.info.links.map(l => <code key={l}>{l.replace("http://", "")}</code>)}
      <p className="status">A guest with no account can use the code <b>{r.info.code}</b>. You let guests in.</p>
    </> : <p className="status">This laptop is on no Wi-Fi or hotspot, so other devices cannot join.</p>}
  </>;
}
