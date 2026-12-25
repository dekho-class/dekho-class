import { useEffect, useRef } from "react";
import type { LogLine } from "../shared/contract";
import { Icon } from "../shared/Icon";

const WAY: Record<string, string> = {
  replay_slower: "Showing the picture again, slowly",
  go_back_one_step: "Going back to the step before",
  smaller_steps: "Building the picture bit by bit",
  everyday_example: "Using an example from daily life",
  explain_simpler: "Saying it in simpler words", simple_words: "Saying it in simpler words",
  explain_with_example: "Giving an example from daily life",
  explain_in_steps: "Explaining it in small steps",
};
type Shown = { kind: "think" | "check" | "good" | "call"; what: string; why?: string; note?: string };

// The agent's log in words a teacher can read while she teaches. The exact log is one click away.
export function readable(l: LogLine, next?: LogLine): Shown | null {
  const right = !/picked|wrong/.test(l.result);
  if (l.who === "code") {
    if (l.action === "fixed_first" || l.action === "fixed_second") return { kind: "good", what: "The student answered right", note: l.result.startsWith("saved") ? "This explanation is saved for next time." : undefined };
    if (l.action === "failed_check") return { kind: "think", what: "A check stopped the AI's idea. It is trying again." };
    if (l.action === "ai_failed") return { kind: "call", what: "The AI did not answer in time" };
    if (l.action === "teacher") return { kind: "call", what: "You are needed", note: l.result };
    return null; // start, not_asked
  }
  if (l.who === "teacher") return { kind: l.action === "approved" ? "good" : "call", what: l.action === "approved" ? "You approved it" : l.action === "rejected" ? "You said no" : "You took over" };
  if (l.who === "student") return l.action === "question button" ? { kind: "call", what: "The student has a question" } : { kind: right ? "good" : "check", what: right ? "Checked: answered right" : "Checked: a wrong answer", note: right || next?.action === "teacher" || next?.action === "call_teacher" ? undefined : "It will try another way." };
  if (l.action === "call_teacher") return { kind: "call", what: "The AI asks for you", why: l.why };
  if (l.action === "probe_student") return { kind: right ? "good" : "check", what: right ? "Checked the step before: that was clear" : "Checked the step before: the problem starts there", why: l.why };
  const way = WAY[l.action] ?? WAY[Object.keys(WAY).find(w => l.result.startsWith(w)) ?? ""];
  const mix = /Mix-up: (.*)$/.exec(l.result)?.[1];
  return { kind: "think", what: way ?? l.action.replaceAll("_", " "), why: l.why, note: mix && `Probably mixed up: ${mix}` };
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
        <li key={n} className={x.kind}><Icon name={ICON[x.kind]} /><div><b>{x.what}</b>{x.why && <q>{x.why}</q>}{x.note && <small>{x.note}</small>}</div></li>
      ))}
      {busy && <li className="busy"><i className="dot" /><div><b>{busy}</b></div></li>}
    </ol>
  );
}
