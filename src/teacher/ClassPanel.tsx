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
        const part = x.itemId ? nameParts(s.lesson.steps[step]?.scene, x.itemId) : "";
        return <small key={x.who}><bdi>{nameOf(x.who) ?? t("this laptop", "یہ لیپ ٹاپ")}</bdi>: {x.meaning === "question" ? <>{t("a question", "سوال")} {quote(x.text)}</> : !part ? <>{t("words", "الفاظ")} {quote(x.words)}</> : t(`step ${step + 1}, ${part}`, say(`Step ${step + 1}, ${part} needs another go`))}</small>;
      })}</p>
      <button className="btn" disabled={s.running || !!s.alert} onClick={helpNext}><T en="Help the next student" ur="اگلے کی مدد کریں" /><kbd>H</kbd></button>
    </div>
  );
}

// A student who typed the class PIN. Nobody is in the lesson before the teacher says so.
export const Letting = ({ id, name, roll }: { id: string; name: string; roll?: string }) => (
  <div className="need joins"><p><b><bdi>{name}</bdi></b> <span>{roll ? <T en={`Roll number ${roll}`} ur={`رول نمبر ${roll}`} /> : <T en="Guest, no account" ur="مہمان، اکاؤنٹ نہیں" />}</span></p>
    <div className="row"><button className="btn primary" onClick={() => tellRoom({ t: "admit", id })}><T en="Let in" ur="آنے دیں" /></button><button className="btn" onClick={() => tellRoom({ t: "remove", id })}><T en="No" ur="نہیں" /></button></div></div>
);
// On the teacher's screen, for the students to read and type.
export const ClassPin = ({ code }: { code: string }) => <p className="classpin"><T en="Class PIN" ur="کلاس کا پن" /><b dir="ltr">{code}</b></p>;

// Who is in the lesson, how a student's own device gets here, and a new account for a student who has none.
export function ClassPanel({ level }: { level?: string }) {
  const r = useRoom();
  if (r.link === "elsewhere") return <><h2><T en="Students" ur="طلبہ" /></h2><p><T en="This lesson is open in another window." ur="یہ سبق کسی اور ونڈو میں کھلا ہے۔" /></p><button className="btn" onClick={connect}><T en="Use this window" ur="یہ ونڈو استعمال کریں" /></button></>;
  if (!r.info) return <><h2><T en="Students" ur="طلبہ" /></h2><p className="status"><T en="Opening the class…" ur="کلاس کھل رہی ہے" /></p></>;
  const waiting = r.info.students.filter(x => x.status === "waiting" && x.online), inside = r.info.students.filter(x => x.status === "in");
  return <>
    <h2><T en="In this lesson" ur="اس سبق میں" /></h2>
    {waiting.map(x => <Letting key={x.id} {...x} />)}
    {!inside.length && <p className="status"><T en="No student has joined yet." ur="ابھی کوئی طالب علم شامل نہیں ہوا۔" /></p>}
    {!!inside.length && <ul className="pupils">{inside.map(x => <li key={x.id} className={x.online ? "" : "away"}>{x.roll && <span>{x.roll}</span>}<b><bdi>{x.name}</bdi></b>{!x.online && <small><T en="lost connection" ur="رابطہ ٹوٹ گیا" /></small>}<button className="link danger" onClick={() => tellRoom({ t: "remove", id: x.id })}><T en="Remove" ur="ہٹائیں" /></button></li>)}</ul>}
    <h2><T en="How students join" ur="طلبہ کیسے شامل ہوں" /></h2>
    <ClassPin code={r.info.code} />
    <p><T en="They sign in, press “Join a class” and type this class PIN. Then you let them in." ur="وہ اپنے اکاؤنٹ میں آ کر “کلاس جوائن کریں” دبائیں اور یہ پن لکھیں۔ پھر آپ اجازت دیں۔" /></p>
    <p><a href="/student" target="dekho-student"><T en="Open the student page on this laptop" ur="اس لیپ ٹاپ پر طالب علم کا صفحہ کھولیں" /></a></p>
    <details className="add"><summary><T en="Add a student now" ur="ابھی طالب علم شامل کریں" /></summary><AddStudent level={level} /></details>
    {r.info.links.length ? <>
      <p><T en="On their own device, on the same Wi-Fi, they scan this or open the address:" ur="اپنے فون پر، اسی وائی فائی سے، یہ سکین کریں یا پتہ کھولیں:" /></p>
      <div className="qr" dangerouslySetInnerHTML={{ __html: r.info.qr }} />
      {r.info.links.map(l => <code key={l} dir="ltr">{l.replace("http://", "")}</code>)}
      <p className="status"><T en="A guest with no account can join with the class PIN too, but gets no notes." ur="جس مہمان کا اکاؤنٹ نہیں، وہ بھی کلاس کے پن سے شامل ہو سکتا ہے، مگر نوٹس نہیں ملتے۔" /></p>
    </> : <p className="status"><T en="This laptop is on no Wi-Fi or hotspot, so other devices cannot join." ur="یہ لیپ ٹاپ وائی فائی پر نہیں ہے، اس لیے دوسرے فون شامل نہیں ہو سکتے۔" /></p>}
  </>;
}
