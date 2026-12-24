import { useRef, useSyncExternalStore } from "react";
import { Ring } from "../drawing/Ring";
import { nameParts } from "../shared/contract";
import { getState, helpNext, nameOf, quote, subscribe } from "./controller";
import { account, connect, tellRoom, useRoom } from "./room";

// What the class needs from the teacher now, seen without opening the menu: who waits for help, and who wants to join.
export function ClassNotices() {
  const r = useRoom();
  const s = useSyncExternalStore(subscribe, getState);
  const n = s.line.length;
  return <>
    {n > 0 && (
      <div className="strip stuck"><Ring>{n}</Ring>
        <div className="txt"><h2>{n} waiting for help</h2>
          {s.line.map(x => {
            const step = s.lesson.steps.findIndex(y => y.id === x.stepId);
            return `${nameOf(x.who) ?? "this laptop"} (${x.meaning === "question" ? `question ${quote(x.text)}`.trim() : `step ${step + 1}, ${nameParts(s.lesson.steps[step]?.scene, x.itemId)}`})`;
          }).join(", ")}
        </div>
        <button className="btn main" disabled={s.running || !!s.alert} title="Help the next student in the line" onClick={helpNext}>Help next (H)</button>
      </div>
    )}
    {r.account?.signedIn && r.link !== "elsewhere" && r.info?.students.filter(x => x.status === "waiting").map(x => (
      <div key={x.id} className="strip plate"><div className="txt"><h2>{x.name} wants to join.</h2></div>
        <button className="btn" onClick={() => tellRoom({ t: "remove", id: x.id })}>No</button>
        <button className="btn main" onClick={() => tellRoom({ t: "admit", id: x.id })}>Let in</button>
      </div>
    ))}
  </>;
}

// Students' own devices: sign in, start a class, and who is in it. It sits in the teacher's menu.
export function ClassPanel() {
  const r = useRoom();
  const name = useRef<HTMLInputElement>(null), password = useRef<HTMLInputElement>(null);
  if (!r.account) return null;

  if (!r.account.signedIn) return (
    <form className="class" onSubmit={e => { e.preventDefault(); account(r.account!.hasAccount ? "sign-in" : "create", { name: name.current?.value, password: password.current!.value }); }}>
      <h2>Class</h2>
      <p>{r.account.hasAccount ? "Sign in to let students join from their own devices." : "Make a teacher account to let students join from their own devices."}</p>
      {r.error && <p className="plate">{r.error}</p>}
      <div className="row">
        {!r.account.hasAccount && <input ref={name} className="field" type="text" placeholder="Your name" aria-label="Your name" autoComplete="username" />}
        <input ref={password} className="field" type="password" placeholder="Password" aria-label="Password" autoComplete={r.account.hasAccount ? "current-password" : "new-password"} />
        <button className="btn main">{r.account.hasAccount ? "Sign in" : "Make account"}</button>
      </div>
    </form>
  );

  const who = <div className="row"><span>Signed in as {r.account.name}</span><button className="btn" onClick={() => account("sign-out")}>Sign out</button></div>;
  if (r.link === "elsewhere") return <section><h2>Class</h2><div className="row"><span>The class is open in another window.</span><button className="btn main" onClick={connect}>Use this window</button></div></section>;
  if (!r.info) return <section><h2>Class</h2><button className="btn main" disabled={r.link !== "on"} onClick={() => tellRoom({ t: "start" })}>Start a class</button>{who}</section>;

  const inside = r.info.students.filter(x => x.status === "in");
  return (
    <section>
      <h2>Class</h2>
      <div className="join">
        <div className="qr" dangerouslySetInnerHTML={{ __html: r.info.qr }} />
        <div>
          Class code <b className="code">{r.info.code}</b>
          {r.info.links.length ? r.info.links.map(l => <div key={l}>{l}</div>) : <p className="plate">This laptop is not on a Wi-Fi or hotspot, so no device can join.</p>}
        </div>
      </div>
      {inside.length === 0 ? <p>No students yet.</p> : <div className="pupils">{inside.map(x => (
        <div key={x.id}><span>{x.name}{!x.online && " (lost connection)"}</span><button className="btn" title={`Remove ${x.name}`} onClick={() => tellRoom({ t: "remove", id: x.id })}>Remove</button></div>
      ))}</div>}
      <div className="row"><button className="btn" onClick={() => { if (confirm("End the class? Every student leaves.")) tellRoom({ t: "end" }); }}>End class</button></div>
      {who}
    </section>
  );
}
