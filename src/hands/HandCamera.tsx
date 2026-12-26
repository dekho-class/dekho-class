import { useEffect, useRef, useState } from "react";
import { watchHand } from "./camera";
import { GESTURES, holder } from "./gestures";
import { HandPicture } from "./HandPicture";
import { reader } from "./signs";
import { T } from "../shared/lang";
import type { Sign } from "../shared/school";
import { isUrdu, written } from "../shared/script";

const OWN = "own ", NONE: Sign[] = [];
const whole = (s: string) => (/[۔.!?؟]$/.test(s) ? s : s + (isUrdu(s) ? "۔" : ".")); // so two of them do not run into each other
// The camera in the question box. A hand shape held still adds its sentence: one of the class's own signs, or one of
// Google's seven shapes. A click on a sentence adds it too. The camera is on only while this is open.
export default function HandCamera({ add, signs = NONE }: { add: (sentence: string) => void; signs?: Sign[] }) {
  const video = useRef<HTMLVideoElement>(null);
  const [seen, setSeen] = useState("");
  const [added, setAdded] = useState("");
  const [line, setLine] = useState(["کیمرا کھل رہا ہے", "Starting the camera…"]);
  // A shape that the class uses for something of its own is not offered with its general meaning too.
  const ready = Object.entries(GESTURES).filter(([name]) => !signs.some(s => s.shape === name));

  useEffect(() => {
    const sentence = (name: string) => name.startsWith(OWN) ? signs.find(s => OWN + s.id === name)?.means : ready.find(([n]) => n === name)?.[1].ur;
    const read = holder(name => !!sentence(name)), see = reader(signs, name => !!GESTURES[name]);
    return watchHand(video.current!, {
      ready: () => setLine(["ہاتھ کی شکل بنائیں اور ذرا رکیں", "Make a hand shape and hold it still"]),
      failed: why => setLine(["کیمرا نہیں کھلا۔ اپنا سوال لکھیں", `The camera did not start (${why}). Write your question.`]),
      frame: ({ shape, hand, ms }) => {
        const now = see(hand, shape), name = now.sign ? OWN + now.sign.id : now.shape;
        setSeen(name);
        const got = read(name, ms);
        if (got) { setAdded(got); add(whole(sentence(got)!)); }
        else if (!sentence(name)) setAdded("");
      },
    });
  }, [signs]);

  const look = (name: string) => (added === name ? "added" : seen === name ? "seen" : "");
  return (
    <div className="hands">
      <video ref={video} muted playsInline />
      <div>
        <p><T en={line[1]} ur={line[0]} /></p>
        {!!signs.length && <>
          <h3><T en="Our class's own signs" ur="ہماری کلاس کے اپنے اشارے" /></h3>
          <div className="shapes own">{signs.map(s => (
            <button key={s.id} type="button" className={look(OWN + s.id)} onClick={() => add(whole(s.means))}><HandPicture look={s.look} /><span {...written(s.means)}>{s.means}</span></button>
          ))}</div>
          <h3><T en="Other hand shapes" ur="دوسرے اشارے" /></h3>
        </>}
        <div className="shapes">
          {ready.map(([name, g]) => (
            <button key={name} type="button" className={look(name)} onClick={() => add(g.ur)}>
              <b>{g.icon}</b><T en={g.en} ur={g.ur} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
