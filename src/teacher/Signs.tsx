import { useEffect, useRef, useState } from "react";
import { watchHand, type Frame } from "../hands/camera";
import { GESTURES } from "../hands/gestures";
import { HandDots, HandPicture, mirrored } from "../hands/HandPicture";
import { reader, recorder, smooth, TAKES, type Recording } from "../hands/signs";
import { Icon } from "../shared/Icon";
import { T, t } from "../shared/lang";
import { MOST_SIGNS, type School, type Sign } from "../shared/school";
import { written } from "../shared/script";
import { say } from "../shared/urdu";
import { change } from "./schoolStore";

// The signs of one class. Every class has its own, and nobody else has to know them: the teacher adds each one with
// the students who know it in front of the camera. In a lesson a student shows it in the question box.
export default function Signs({ school }: { school: School }) {
  const levels = [...new Set([...school.classes, ...school.pupils, ...school.signs].map(x => x.level))].sort();
  const [chosen, setChosen] = useState(levels[0]);
  const [open, setOpen] = useState<"add" | "try" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const level = levels.includes(chosen) ? chosen : levels[0];
  const mine = school.signs.filter(s => s.level === level);
  const others = levels.filter(l => l !== level && school.signs.some(s => s.level === l && !mine.some(m => m.means === s.means)));
  if (!level) return <><header className="page"><h1><T en="Signs" ur="اشارے" /></h1></header>
    <div className="empty"><h2><T en="Add a class first" ur="پہلے ایک کلاس شامل کریں" /></h2><p><T en="Every class has its own signs. Add a class on the Today page." ur="ہر کلاس کے اپنے اشارے ہوتے ہیں۔ کلاس “آج” والے صفحے پر شامل کریں۔" /></p></div></>;
  return <>
    <header className="page"><div><p><bdi>{level}</bdi></p><h1><T en="Signs of this class" ur="اس کلاس کے اشارے" /></h1></div>
      {!!mine.length && mine.length < MOST_SIGNS && <button className="btn primary" onClick={() => setOpen("add")}><T en="Add a sign" ur="اشارہ شامل کریں" /></button>}</header>
    {levels.length > 1 && <div className="row">{levels.map(l => <button key={l} className="chip" aria-pressed={l === level} onClick={() => setChosen(l)}><bdi>{l}</bdi></button>)}</div>}
    {error && <p className="bad">{say(error)}</p>}
    {mine.length ? <>
      <p><T en="In a lesson, a student presses “I have a question”, then “Use your hands”, and shows one of these." ur="سبق میں طالب علم “میرا سوال ہے” اور پھر “ہاتھ سے بتائیں” دبا کر ان میں سے کوئی اشارہ دکھاتا ہے۔" /></p>
      <ul className="signs">{mine.map(s => (
        <li key={s.id}><HandPicture look={s.look} /><b {...written(s.means)}>{s.means}</b>
          <button className="link danger" onClick={async () => { if (confirm(t(`Remove the sign for “${s.means}”?`, `“${s.means}” کا اشارہ ہٹا دیں؟`))) setError(await change(`/sign/${s.id}`, "DELETE")); }}><T en="Remove" ur="ہٹائیں" /></button></li>
      ))}</ul>
      <div className="row"><button className="btn" onClick={() => setOpen("try")}><Icon name="camera" /><T en="Try them" ur="آزما کر دیکھیں" /></button></div>
    </> : (
      <div className="empty"><h2><T en="Teach the app your class's own signs" ur="ایپ کو اپنی کلاس کے اشارے سکھائیں" /></h2>
        <p><T en="Every class has signs of its own. Write what one means, then two or three students show it to the camera, one after the other. After that, the app can read it in a lesson." ur="ہر کلاس کے اپنے اشارے ہوتے ہیں۔ لکھیں کہ اشارے کا کیا مطلب ہے، پھر دو تین طلبہ باری باری اسے کیمرے کو دکھائیں۔ اس کے بعد ایپ سبق میں اسے پہچان لے گی۔" /></p>
        <div className="row"><button className="btn primary" onClick={() => setOpen("add")}><T en="Add the first sign" ur="پہلا اشارہ شامل کریں" /></button></div></div>
    )}
    {others.map(l => <button key={l} className="link" onClick={async () => setError(await change("/signs/copy", "POST", { from: l, to: level }))}><T en={`Copy the signs of ${l}`} ur={`${l} کے اشارے یہاں بھی لے آئیں`} /></button>)}
    <p className="status"><T en="One hand, held still. Only dots on the hand are kept, on this laptop: never a picture or a video." ur="ایک ہاتھ، ٹھہرا ہوا۔ صرف ہاتھ کے نقطے اسی لیپ ٹاپ پر محفوظ ہوتے ہیں، تصویر یا ویڈیو کبھی نہیں۔" /></p>
    {open === "add" && <AddSign level={level} mine={mine} close={() => setOpen(null)} />}
    {open === "try" && <TrySigns mine={mine} close={() => setOpen(null)} />}
  </>;
}

// The camera, as a mirror, with the dots on the hand. When it finds no hand for some seconds it says what helps: in a
// test with photos, a hand far away or in the dark was the usual reason. quiet: no hand is needed any more.
const NO_HAND_MS = 5000;
function Mirror({ frame, quiet, children }: { frame: (f: Frame) => void; quiet?: boolean; children?: React.ReactNode }) {
  const video = useRef<HTMLVideoElement>(null), on = useRef(frame);
  on.current = frame;
  const [look, setLook] = useState<number[]>([]);
  const [wait, setWait] = useState<{ failed?: string } | null>({});
  const handAt = useRef(0), [lost, setLost] = useState(false);
  useEffect(() => watchHand(video.current!, { ready: () => setWait(null), failed: failed => setWait({ failed }), frame: f => { if (f.hand || !handAt.current) handAt.current = f.ms; setLost(f.ms - handAt.current > NO_HAND_MS); setLook(mirrored(f.dots)); on.current(f); } }), []);
  return (
    <div className="mirror">
      <video ref={video} muted playsInline /><HandDots look={look} />
      {wait ? <p className="over">{wait.failed ? <T en={`The camera did not start (${wait.failed}). Allow the camera for this page and try again.`} ur="کیمرا نہیں کھلا۔ اس صفحے کو کیمرے کی اجازت دیں اور دوبارہ کوشش کریں۔" /> : <T en="Starting the camera…" ur="کیمرا کھل رہا ہے" />}</p> : <>{children}{lost && !quiet && <p className="over"><T en="No hand seen. Come closer, into the light." ur="ہاتھ نظر نہیں آ رہا۔ قریب آئیں، روشنی میں۔" /></p>}</>}
    </div>
  );
}

const IDEAS: [en: string, ur: string][] = [["Speak slowly", "آہستہ بولیں"], ["Write it on the board", "بورڈ پر لکھ دیں"], ["Give an example", "ایک مثال دیں"], ["I need to go out", "مجھے باہر جانا ہے"]];

function AddSign({ level, mine, close }: { level: string; mine: Sign[]; close: () => void }) {
  const [means, setMeans] = useState("");
  const [showing, setShowing] = useState(false);
  const [round, setRound] = useState(0); // "Start again"
  const [r, setR] = useState<Recording<Sign> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const kept = useRef<{ look: number[]; shapes: string[] }>({ look: [], shapes: [] });
  const read = useRef(recorder(mine));
  const still = useRef(smooth());
  const again = () => { read.current = recorder(mine); still.current = smooth(); kept.current = { look: [], shapes: [] }; setR(null); setRound(round + 1); };
  const frame = (f: Frame) => {
    const before = r?.at ?? 0, now = read.current(still.current(f.hand), f.ms);
    if (now.at > before && now.at <= TAKES) { kept.current.shapes.push(f.shape); if (now.at === 1) kept.current.look = mirrored(f.dots); }
    setR(now);
  };
  const save = async () => {
    const { look, shapes } = kept.current, shape = shapes.find((x, i) => GESTURES[x] && shapes.indexOf(x) < i); // seen in at least two of the three
    const failed = await change("/sign", "POST", { level, means: means.trim(), takes: r!.takes, look, shape });
    if (failed) setError(failed); else close();
  };
  const at = r?.at ?? 0, done = r?.step === "done", p = r?.problem;
  const [en, ur] = done ? ["The app knows this sign now.", "ایپ اب یہ اشارہ پہچانتی ہے۔"]
    : p === "different" ? ["That looked different. Lower your hand, then show the same sign.", "یہ الگ لگا۔ ہاتھ نیچے کریں، پھر وہی اشارہ دکھائیں۔"]
    : p === "not_known" ? ["Not sure yet. Lower your hand, then show it once more.", "ابھی پکا نہیں۔ ہاتھ نیچے کریں، پھر ایک بار اور دکھائیں۔"]
    : p ? [`This looks like the sign for “${p.like.means}”. Choose another one.`, `یہ “${p.like.means}” کے اشارے جیسا ہے۔ کوئی اور اشارہ چنیں۔`]
    : r?.step === "lower" ? ["Good. Now lower your hand.", "ٹھیک ہے۔ اب ہاتھ نیچے کریں۔"]
    : at === TAKES ? ["Show it once more, to check.", "جانچ کے لیے ایک بار اور دکھائیں۔"]
    : at ? ["Now the same sign again. Best by another student.", "اب وہی اشارہ دوبارہ۔ بہتر ہے کوئی اور طالب علم دکھائے۔"]
    : ["Show the sign and hold it still.", "اشارہ دکھائیں اور ہاتھ روک کر رکھیں۔"];
  return (
    <div className="veil"><form className="dialog addsign" role="dialog" aria-modal="true" aria-label={t("Add a sign", "اشارہ شامل کریں")} onSubmit={e => { e.preventDefault(); if (!showing) setShowing(true); else if (done) void save(); }}>
      <button type="button" className="btn close" aria-label={t("Close", "بند کریں")} onClick={close}><Icon name="close" /></button>
      {!showing ? <>
        <h2><T en="What does the sign mean?" ur="اشارے کا کیا مطلب ہے؟" /></h2>
        <input name="means" type="text" dir="auto" required maxLength={60} autoFocus autoComplete="off" value={means} onChange={e => setMeans(e.target.value)} aria-label={t("What the sign means", "اشارے کا مطلب")} />
        <div className="row">{IDEAS.map(i => t(i[0], i[1])).filter(i => !mine.some(m => m.means === i)).map(i => <button key={i} type="button" className="chip" aria-pressed={means === i} onClick={() => setMeans(i)}><span {...written(i)}>{i}</span></button>)}</div>
        <p className="status"><T en="The app writes these words for the student. Next, the sign is shown to the camera three times. It works best when different students show it." ur="ایپ طالب علم کے لیے یہی الفاظ لکھے گی۔ اس کے بعد اشارہ کیمرے کو تین بار دکھائیں۔ بہتر ہے کہ ہر بار کوئی اور طالب علم دکھائے۔" /></p>
        {mine.some(m => m.means === means.trim()) && <p className="bad"><T en="This class already has a sign for that." ur="اس کلاس میں اس بات کا اشارہ پہلے سے ہے۔" /></p>}
        <div className="row"><button className="btn primary" disabled={!means.trim() || mine.some(m => m.means === means.trim())}><T en="Show the sign" ur="اشارہ دکھائیں" /></button></div>
      </> : <>
        <h2 className="meaning"><span {...written(means)}>{means}</span></h2>
        <Mirror key={round} frame={frame} quiet={done}>
          <ol className="takes" aria-hidden="true">{[0, 1, 2, 3].map(i => <li key={i} className={at > i ? "ok" : at === i ? "now" : ""} style={{ "--held": at === i ? r?.held ?? 0 : 0 } as React.CSSProperties}>{at > i || i === TAKES ? <Icon name="tick" /> : i + 1}</li>)}</ol>
        </Mirror>
        <p className={done ? "tell-sign ok" : p ? "tell-sign no" : "tell-sign"} role="status"><T en={en} ur={ur} /></p>
        {error && <p className="bad">{say(error)}</p>}
        <div className="row"><button className="btn primary" disabled={!done}><T en="Save the sign" ur="اشارہ محفوظ کریں" /></button><button type="button" className="btn" onClick={again}><T en="Start again" ur="شروع سے" /></button></div>
      </>}
    </form></div>
  );
}

// The teacher and the class see for themselves which signs the app reads well.
function TrySigns({ mine, close }: { mine: Sign[]; close: () => void }) {
  const [seen, setSeen] = useState<Sign | null>(null);
  const see = useRef(reader(mine, name => !!GESTURES[name]));
  return (
    <div className="veil"><div className="dialog addsign" role="dialog" aria-modal="true" aria-label={t("Try the signs", "اشارے آزمائیں")}>
      <button type="button" className="btn close" aria-label={t("Close", "بند کریں")} onClick={close}><Icon name="close" /></button>
      <h2><T en="Show one of your signs" ur="اپنا کوئی اشارہ دکھائیں" /></h2>
      <Mirror frame={f => setSeen(see.current(f.hand, f.shape).sign)}>
        {seen && <p className="over found"><span {...written(seen.means)}>{seen.means}</span></p>}
      </Mirror>
      <ul className="signs small">{mine.map(s => <li key={s.id} className={seen?.id === s.id ? "on" : ""}><HandPicture look={s.look} /><b {...written(s.means)}>{s.means}</b></li>)}</ul>
    </div></div>
  );
}
