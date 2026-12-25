import { useEffect, useRef } from "react";
import type { LogLine } from "../shared/contract";
import { Icon } from "../shared/Icon";
import { T } from "../shared/lang";
import { written } from "../shared/script";
import { inUrdu } from "../shared/urdu";

type Two = [en: string, ur: string];
const WAY: Record<string, Two> = {
  replay_slower: ["Showing the picture again, slowly", "وہی تصویر دوبارہ، آہستہ"],
  go_back_one_step: ["Going back to the step before", "ایک قدم پیچھے سے"],
  smaller_steps: ["Building the picture bit by bit", "تصویر تھوڑی تھوڑی کر کے"],
  everyday_example: ["Using an example from daily life", "روزمرہ کی مثال سے"],
  explain_simpler: ["Saying it in simpler words", "آسان الفاظ میں"], simple_words: ["Saying it in simpler words", "آسان الفاظ میں"],
  explain_with_example: ["Giving an example from daily life", "روزمرہ کی مثال سے"],
  ask_question: ["Asking a question about it", "اس بارے میں ایک سوال"],
  explain_in_steps: ["Explaining it in small steps", "چھوٹے چھوٹے قدموں میں"],
};
type Shown = { kind: "think" | "check" | "good" | "call"; what: Two; why?: string; note?: Two; mix?: string; read?: string }; // read: what the student reads now

// The agent's log in words a teacher can read while she teaches. The exact log is one click away.
// why and mix are the AI's own words. It writes them in English.
export function readable(l: LogLine, next?: LogLine): Shown | null {
  const right = !/picked|wrong/.test(l.result);
  if (l.who === "code") {
    if (l.action === "fixed_first" || l.action === "fixed_second") return { kind: "good", what: ["The student answered right", "طالب علم نے درست جواب دیا"], note: l.result.startsWith("saved") ? ["This explanation is saved for next time.", "یہ وضاحت اگلی بار کے لیے محفوظ ہے۔"] : undefined };
    if (l.action === "failed_check") return { kind: "think", what: ["A check stopped the AI's idea. It is trying again.", "جانچ نے اے آئی کی تجویز روک دی۔ وہ دوبارہ سوچ رہی ہے۔"] };
    if (l.action === "ai_failed") return { kind: "call", what: ["The AI did not answer in time", "اے آئی نے وقت پر جواب نہیں دیا"] };
    if (l.action === "teacher") return { kind: "call", what: ["You are needed", "آپ کی ضرورت ہے"], note: [l.result, inUrdu(l.result)] };
    return null; // start, not_asked
  }
  if (l.who === "teacher") return { kind: l.action === "approved" ? "good" : "call", what: l.action === "approved" ? ["You approved it", "آپ نے اجازت دی"] : l.action === "rejected" ? ["You said no", "آپ نے منع کیا"] : ["You took over", "آپ نے سنبھال لیا"] };
  if (l.who === "student") return l.action === "question button" ? { kind: "call", what: ["The student has a question", "طالب علم کا سوال ہے"] }
    : { kind: right ? "good" : "check", what: right ? ["Checked: answered right", "سوال: درست جواب"] : ["Checked: a wrong answer", "سوال: غلط جواب"], note: right || next?.action === "teacher" || next?.action === "call_teacher" ? undefined : ["It will try another way.", "اب دوسرے طریقے سے سمجھائے گی۔"] };
  if (l.action === "call_teacher") return { kind: "call", what: ["The AI asks for you", "اے آئی آپ کو بلا رہی ہے"], why: l.why };
  if (l.action === "probe_student") return { kind: right ? "good" : "check", what: right ? ["Checked the step before: that was clear", "پچھلا قدم دیکھا: وہ واضح تھا"] : ["Checked the step before: the problem starts there", "پچھلا قدم دیکھا: مسئلہ وہیں سے ہے"], why: l.why };
  if (l.action === "in_words") return { kind: "think", what: ["In words, beside the pictures", "تصویروں کے ساتھ، الفاظ میں"], read: l.result };
  const way = WAY[l.action] ?? WAY[Object.keys(WAY).find(w => l.result.startsWith(w)) ?? ""];
  const name = l.action.replaceAll("_", " ");
  return { kind: "think", what: way ?? [name, name], why: l.why, mix: /Mix-up: (.*)$/.exec(l.result)?.[1], read: /^(explain_|ask_)/.test(l.action) ? l.result : undefined };
}

const ICON = { think: "bulb", check: "again", good: "tick", call: "hand" } as const;
export function AgentSteps({ lines, busy }: { lines: LogLine[]; busy?: string | null }) {
  const asked = lines.some(l => l.action === "call_teacher"); // then the last line would say the same again
  const shown = lines.map((l, n) => asked && l.who === "code" && l.action === "teacher" ? null : readable(l, lines[n + 1])).filter(x => !!x);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => { const box = list.current; if (box) box.scrollTop = box.scrollHeight; }, [shown.length, busy]); // the newest decision is in view
  return (
    <ol className="agent-steps" aria-live="polite" ref={list}>
      {shown.map((x, n) => (
        <li key={n} className={x.kind}><Icon name={ICON[x.kind]} /><div><b><T en={x.what[0]} ur={x.what[1]} /></b>{x.why && <q dir="ltr" lang="en">{x.why}</q>}{x.read && <p {...written(x.read, "read")}>{x.read}</p>}{x.mix && <small><T en="Probably mixed up:" ur="شاید ان میں الجھن ہوئی:" /> <bdi lang="en">{x.mix}</bdi></small>}{x.note && <small><T en={x.note[0]} ur={x.note[1]} /></small>}</div></li>
      ))}
      {busy && <li className="busy"><i className="dot" /><div><b>{busy}</b></div></li>}
    </ol>
  );
}
