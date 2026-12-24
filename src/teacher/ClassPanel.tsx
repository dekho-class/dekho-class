import { useRef, useSyncExternalStore } from "react";
import { nameParts } from "../shared/contract";
import { getState, helpNext, nameOf, quote, subscribe } from "./controller";
import { account, connect, tellRoom, useRoom } from "./room";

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
      <button disabled={s.running || !!s.alert} onClick={helpNext}>Help the next student<kbd>H</kbd></button>
    </div>
  );
}

// On /stage the class panel is inside a closed menu, so a student who asks to join is also shown outside it.
export function AskIn() {
  const waiting = useRoom().info?.students.filter(x => x.status === "waiting") ?? [];
  return waiting.map(x => (
    <div key={x.id} className="need ask-out"><div><b>{x.name}</b> wants to join.</div>
      <span className="row">
        <button className="go" onClick={() => tellRoom({ t: "admit", id: x.id })}>Let in</button>
        <button onClick={() => tellRoom({ t: "remove", id: x.id })}>No</button>
      </span>
    </div>
  ));
}

// Students' own devices: sign in, start a class, and let students in.
export function ClassPanel() {
  const r = useRoom();
  const name = useRef<HTMLInputElement>(null), password = useRef<HTMLInputElement>(null);

  if (!r.account) return null;

  if (!r.account.signedIn) return (
    <>
      <form className="class" onSubmit={e => { e.preventDefault(); account(r.account!.hasAccount ? "sign-in" : "create", { name: name.current?.value, password: password.current!.value }); }}>
        <span>{r.account.hasAccount ? "Sign in to let students join from their own devices." : "Make a teacher account to let students join from their own devices."}</span>
        {!r.account.hasAccount && <input ref={name} type="text" placeholder="Your name" aria-label="Your name" autoComplete="username" />}
        <input ref={password} type="password" placeholder="Password" aria-label="Password" autoComplete={r.account.hasAccount ? "current-password" : "new-password"} />
        <button>{r.account.hasAccount ? "Sign in" : "Make account"}</button>
        {r.error && <p className="bad">{r.error}</p>}
      </form>
    </>
  );

  const who = <span className="status who"><span>Signed in as {r.account.name}</span> <button onClick={() => account("sign-out")}>Sign out</button></span>;
  if (r.link === "elsewhere") return <><div className="class">The class is open in another window. <button onClick={connect}>Use this window</button></div></>;
  if (!r.info) return <><div className="class"><button className="go" disabled={r.link !== "on"} onClick={() => tellRoom({ t: "start" })}>Start a class</button>{who}</div></>;

  const waiting = r.info.students.filter(x => x.status === "waiting"), inside = r.info.students.filter(x => x.status === "in");
  return (
    <>
      <div className="class">
        <div className="join">
          <div className="qr" dangerouslySetInnerHTML={{ __html: r.info.qr }} />
          <div>
            Class code <b className="code">{r.info.code}</b>
            {r.info.links.length ? r.info.links.map(l => <div key={l} className="status">{l.replace("http://", "")}</div>) : <p className="warn">This laptop is not on a Wi-Fi or hotspot, so no device can join.</p>}
          </div>
        </div>
        {waiting.map(x => (
          <div key={x.id} className="ask-in"><b>{x.name}</b> wants to join.
            <button className="go" onClick={() => tellRoom({ t: "admit", id: x.id })}>Let in</button>
            <button onClick={() => tellRoom({ t: "remove", id: x.id })}>No</button>
          </div>
        ))}
        <div>{inside.length === 0 ? "No students yet." : inside.map(x => (
          <span key={x.id} className={x.online ? "pupil" : "pupil away"}>{x.name}{!x.online && " (lost connection)"} <button title={`Remove ${x.name}`} onClick={() => tellRoom({ t: "remove", id: x.id })}>×</button></span>
        ))}</div>
        <div className="ends"><button onClick={() => { if (confirm("End the class? Every student leaves.")) tellRoom({ t: "end" }); }}>End class</button> {who}</div>
      </div>
    </>
  );
}
