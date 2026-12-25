import { useSyncExternalStore } from "react";
import { nameParts } from "../shared/contract";
import { T, t } from "../shared/lang";
import { say } from "../shared/urdu";
import { AddStudent } from "./AddStudent";
import { getState, helpNext, nameOf, quote, subscribe } from "./controller";
import { connect, tellRoom, useRoom } from "./room";

// The line for help. Always near the top, also when nobody uses their own device.
export function HelpLine() {
  useRoom();
  const s = useSyncExternalStore(subscribe, getState);
  if (!s.line.length) return null;
  return (
    <div className="need line">
      <p><T en={`${s.line.length} waiting for help`} ur={`${s.line.length} مدد کے انتظار میں`} />{s.line.map(x => {
        const step = s.lesson.steps.findIndex(y => y.id === x.stepId);
        const part = nameParts(s.lesson.steps[step]?.scene, x.itemId);
        return <small key={x.who}><bdi>{nameOf(x.who) ?? t("this laptop", "یہ لیپ ٹاپ")}</bdi>: {x.meaning === "question" ? <>{t("a question", "سوال")} {quote(x.text)}</> : t(`step ${step + 1}, ${part}`, say(`Step ${step + 1}, ${part} needs another go`))}</small>;
      })}</p>
      <button className="btn" disabled={s.running || !!s.alert} onClick={helpNext}><T en="Help the next student" ur="اگلے کی مدد کریں" /><kbd>H</kbd></button>
    </div>
  );
}

const Letting = ({ id, name }: { id: string; name: string }) => (
  <div className="need"><p><b><bdi>{name}</bdi></b> <T en="wants to join." ur="شامل ہونا چاہتے ہیں۔" /></p>
    <div className="row"><button className="btn primary" onClick={() => tellRoom({ t: "admit", id })}><T en="Let in" ur="آنے دیں" /></button><button className="btn" onClick={() => tellRoom({ t: "remove", id })}><T en="No" ur="نہیں" /></button></div></div>
);
// On /stage the class panel is not shown, so a student who asks to join is shown beside the help.
export function AskIn() {
  return (useRoom().info?.students.filter(x => x.status === "waiting") ?? []).map(x => <Letting key={x.id} id={x.id} name={x.name} />);
}

// Who is in the lesson, how a student's own device gets here, and a new account for a student who has none.
export function ClassPanel({ level }: { level?: string }) {
  const r = useRoom();
  if (r.link === "elsewhere") return <><h2><T en="Students" ur="طلبہ" /></h2><p><T en="This lesson is open in another window." ur="یہ سبق کسی اور ونڈو میں کھلا ہے۔" /></p><button className="btn" onClick={connect}><T en="Use this window" ur="یہ ونڈو استعمال کریں" /></button></>;
  if (!r.info) return <><h2><T en="Students" ur="طلبہ" /></h2><p className="status"><T en="Opening the class…" ur="کلاس کھل رہی ہے" /></p></>;
  const waiting = r.info.students.filter(x => x.status === "waiting"), inside = r.info.students.filter(x => x.status === "in");
  return <>
    <h2><T en="In this lesson" ur="اس سبق میں" /></h2>
    {waiting.map(x => <Letting key={x.id} id={x.id} name={x.name} />)}
    {!inside.length && <p className="status"><T en="No student has joined yet." ur="ابھی کوئی طالب علم شامل نہیں ہوا۔" /></p>}
    {!!inside.length && <ul className="pupils">{inside.map(x => <li key={x.id} className={x.online ? "" : "away"}><b><bdi>{x.name}</bdi></b>{!x.online && <small><T en="lost connection" ur="رابطہ ٹوٹ گیا" /></small>}<button className="link danger" onClick={() => tellRoom({ t: "remove", id: x.id })}><T en="Remove" ur="ہٹائیں" /></button></li>)}</ul>}
    <h2><T en="How students join" ur="طلبہ کیسے شامل ہوں" /></h2>
    <p><T en="They sign in with the roll number and PIN you gave them." ur="وہ اپنے رول نمبر اور پن سے جوائن کرتے ہیں۔" /></p>
    <p><a href="/student" target="dekho-student"><T en="Open the student page on this laptop" ur="اس لیپ ٹاپ پر طالب علم کا صفحہ کھولیں" /></a></p>
    <details className="add"><summary><T en="Add a student now" ur="ابھی طالب علم شامل کریں" /></summary><AddStudent level={level} /></details>
    {r.info.links.length ? <>
      <p><T en="On their own device, on the same Wi-Fi, they scan this or open the address:" ur="اپنے فون پر، اسی وائی فائی سے، یہ سکین کریں یا پتہ کھولیں:" /></p>
      <div className="qr" dangerouslySetInnerHTML={{ __html: r.info.qr }} />
      {r.info.links.map(l => <code key={l} dir="ltr">{l.replace("http://", "")}</code>)}
      <p className="status"><T en={`A guest with no account can use the code ${r.info.code}. You let guests in.`} ur={`جس مہمان کا اکاؤنٹ نہیں، وہ کوڈ ${r.info.code} استعمال کرے۔ اجازت آپ دیں گے۔`} /></p>
    </> : <p className="status"><T en="This laptop is on no Wi-Fi or hotspot, so other devices cannot join." ur="یہ لیپ ٹاپ وائی فائی پر نہیں ہے، اس لیے دوسرے فون شامل نہیں ہو سکتے۔" /></p>}
  </>;
}
