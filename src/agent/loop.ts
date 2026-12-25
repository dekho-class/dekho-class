import { chosen, type Fix, type Lesson, type LogLine, type Moment } from "../shared/contract";
import { pickTwo, questionsFor, type Question } from "../shared/checks";
import { LIMITS, type Limits } from "../shared/limits";
import { firstMessage } from "./prompt";
import { Args, buildFix, type ProposeArgs, type ToolName, type WayName } from "./tools";
import { wrongText } from "./words";

// One model turn in Gemini's own format. The whole object goes back unchanged next turn,
// because it can hold a thoughtSignature that the next call needs.
export type ModelContent = { role?: string; parts?: { functionCall?: { name?: string; args?: unknown } }[] };
export type ModelRequest = { history: unknown[]; allowed: ToolName[]; ways: WayName[] };
export type ModelFn = (req: ModelRequest, signal: AbortSignal) => Promise<ModelContent>;

export type Deps = {
  lesson: Lesson; stepId: string; itemId: string; allPics: string[]; // itemId: one part, or a choice of several (see `chosen`)
  input: Moment["input"]; tag: Moment["tag"];
  model: ModelFn; modelName: string;
  // Enter or Backspace. Left out when the teacher chose not to be asked: the explanation is then shown at once.
  askTeacher?: (fix: Fix, note: { why: string; mixUp?: string; saved?: boolean }) => Promise<boolean>;
  showFix: (fix: Fix) => Promise<void>;                                            // ends when the student says they are ready for the questions
  askStudent: (q: Question) => Promise<string>;                                    // the option they picked
  onLog?: (line: LogLine) => void;
  signal?: AbortSignal;                                                            // the T key, or "I have a question"
  limits?: Partial<Limits>;
};

type Result = [Moment["outcome"], string];
type Answer = { kind: Question["kind"]; wanted: string; picked: string; right: boolean };
export class Stop extends Error {}

export const timeout = <T,>(p: Promise<T>, ms: number) => {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([p, new Promise<never>((_, no) => { t = setTimeout(() => no(new Error("timeout")), ms); })]).finally(() => clearTimeout(t));
};

// One confused moment, from the button press to fixed_first, fixed_second or teacher.
// The model decides. Code runs the tools, asks the picture questions, applies the limits, saves the fix and writes the log.
// It needs no screen: the model, the teacher and the student are callbacks.
export async function runMoment(d: Deps): Promise<{ moment: Moment; lesson: Lesson }> {
  const L = { ...LIMITS, ...d.limits };
  const t0 = Date.now();
  const log: LogLine[] = [];
  const say = (who: LogLine["who"], action: string, result: string, why?: string) => {
    const line: LogLine = { ms: Date.now() - t0, who, action, result, ...(why ? { why } : {}) };
    log.push(line);
    d.onLog?.(line);
  };
  const signal = d.signal ?? new AbortController().signal;
  // Every wait ends at once when the teacher presses T. Whatever arrives later is ignored.
  const wait = <T,>(p: Promise<T>) => new Promise<T>((yes, no) => {
    if (signal.aborted) return no(new Stop());
    signal.addEventListener("abort", () => no(new Stop()), { once: true });
    p.then(yes, no);
  });

  const steps = d.lesson.steps.filter(s => s.approved && s.scene);
  const i = steps.findIndex(s => s.id === d.stepId);
  const step = steps[i], before = steps[i - 1];
  const scene = step.scene!;
  const questions = questionsFor(d.lesson, d.stepId, d.itemId, d.allPics);
  const used: string[] = [];                 // question ids asked in this moment, the probe included
  const tries: Moment["tries"] = [];
  // An example from daily life is offered only when the lesson file has one for a part that was chosen.
  const mine = chosen(d.itemId);
  const examples = d.lesson.examples.filter(e => e.helpsWith.some(id => mine.includes(id)));
  let ways = (["everyday_example", "replay_slower", "go_back_one_step", "smaller_steps"] as WayName[])
    .filter(w => (before || w !== "go_back_one_step") && (examples.length || w !== "everyday_example"));
  let shown = 0, calls = 0, failed = 0, rejected = 0, aiMs = 0;
  const saved: Lesson["steps"][number]["savedFixes"][string] | undefined = step.savedFixes[d.itemId];
  let savedShown = false;
  let worked: Fix | undefined;

  // One approved explanation on the board, then two new picture questions. Both right means fixed.
  const tryFix = async (fix: Fix): Promise<Answer[] | null> => {
    const two = pickTwo(questions, used);
    if (two.length < 2) return null;
    await wait(d.showFix(fix));
    shown++;
    const answers: Answer[] = [];
    for (const q of two) {
      used.push(q.id);
      const picked = await wait(d.askStudent(q));
      answers.push({ kind: q.kind, wanted: q.answer, picked, right: picked === q.answer });
    }
    tries.push({ way: fix.way, approved: true, questionIds: two.map(q => q.id), right: answers.map(a => a.right) });
    say("student", "2 questions", answers.map(a => (a.right ? "right" : `picked ${a.picked}, wanted ${a.wanted}`)).join("; "));
    return answers;
  };
  const noQuestions: Result = ["teacher", "No new picture questions are left for this part."];
  // The log always says whether the teacher was asked.
  const allow = async (fix: Fix, note: { why: string; mixUp?: string; saved?: boolean }, what: string) => {
    if (!d.askTeacher) { say("code", "not_asked", `${what}: shown without asking the teacher`); return true; }
    const ok = await wait(d.askTeacher(fix, note));
    say("teacher", ok ? "approved" : "rejected", what);
    return ok;
  };

  const run = async (): Promise<Result> => {
    say("code", "start", d.modelName);
    let thisMoment: string | null = null;

    // A saved fix goes first, so no AI is needed. It counts as try 1.
    if (saved) {
      const ok = await allow(saved.fix, { why: `It worked ${saved.worked} of ${saved.tried} times.`, saved: true }, `saved fix: ${saved.fix.way}`);
      ways = ways.filter(w => w !== saved.fix.way);
      if (ok) {
        const answers = await tryFix(saved.fix);
        if (!answers) return noQuestions;
        savedShown = true;
        if (answers.every(a => a.right)) { worked = saved.fix; return ["fixed_first", "The saved fix worked: picked the right pictures."]; }
        thisMoment = `The saved fix (${saved.fix.way}) was shown first and did not work: ${JSON.stringify(answers)}`;
      } else {
        rejected++;
        tries.push({ way: saved.fix.way, approved: false, questionIds: [], right: [] });
        thisMoment = `The teacher rejected the saved fix (${saved.fix.way}).`;
      }
    }

    const history: unknown[] = [{ role: "user", parts: [{ text: JSON.stringify(firstMessage(d.lesson, d.stepId, d.itemId, ways, thisMoment)) }] }];
    let allowed: ToolName[] = before ? ["probe_student", "propose_fix", "call_teacher"] : ["propose_fix", "call_teacher"];

    for (;;) {
      if (shown >= L.explanations) return ["teacher", "Two explanations did not work."];
      if (rejected >= L.rejections) return ["teacher", "The teacher rejected two explanations."];
      if (!ways.length) return ["teacher", "No other way to explain is left."];
      if (calls >= L.modelCalls) return ["teacher", "The AI used all its calls."];

      calls++;
      const left = L.totalAiMs - aiMs;
      const stopCall = new AbortController();
      const began = Date.now();
      let content: ModelContent;
      try {
        content = await wait(timeout(d.model({ history, allowed, ways }, stopCall.signal), Math.min(L.callMs, left)));
      } catch (e) {
        stopCall.abort();
        if (e instanceof Stop) throw e;
        // No internet is the same as a failed call. A saved fix was already shown above, so the teacher is next.
        const slow = e instanceof Error && e.message === "timeout";
        say("code", "ai_failed", slow ? "no answer in time" : e instanceof Error ? e.message : String(e));
        return ["teacher", !slow ? "The AI call failed." : left < L.callMs ? "The AI used all its time." : "The AI was too slow."];
      } finally {
        aiMs += Date.now() - began; // waiting for a person is never counted
      }

      history.push(content);
      const callParts = (content?.parts ?? []).filter(p => p.functionCall);
      const call = callParts[0]?.functionCall; // several calls: only the first is used
      const name = call?.name as ToolName;
      // After a failed check, a rejection or a wrong answer, only a way not used yet or the teacher is offered.
      const next = (response: Record<string, unknown>) => {
        history.push(call
          ? { role: "user", parts: callParts.map((p, n) => ({ functionResponse: { name: p.functionCall!.name, response: n ? { ignored: "Only the first call is used." } : response } })) }
          : { role: "user", parts: [{ text: "Call one tool." }] });
        allowed = ["propose_fix", "call_teacher"];
      };

      const parsed = call && allowed.includes(name) ? Args[name].safeParse(call.args) : null;
      let problem = !call ? "no tool was called"
        : !parsed ? `tool "${call.name}" is not offered now`
        : parsed.success ? null
        : `${parsed.error.issues[0].path.join(".")}: ${parsed.error.issues[0].message}`;
      let fix: Fix | undefined;
      if (!problem && name === "propose_fix") {
        const built = buildFix(parsed!.data as ProposeArgs, scene, before?.scene ?? undefined, d.itemId, ways, examples);
        if (typeof built === "string") problem = built; else fix = built;
      }
      if (problem) {
        say("code", "failed_check", problem);
        if (++failed >= L.failedChecks) return ["teacher", "The AI made two mistakes in a row."];
        next({ error: problem });
        continue;
      }
      failed = 0;
      const args = parsed!.data!;

      if (name === "call_teacher") {
        say("model", name, "handed over", args.why);
        return ["teacher", args.why];
      }

      if (name === "probe_student") {
        const shared = before!.scene!.items.find(x => scene.items.some(y => y.id === x.id)) ?? before!.scene!.items[0];
        const q = questionsFor(d.lesson, before!.id, shared.id, d.allPics).find(x => !used.includes(x.id));
        if (!q) { next({ error: "No question is left about the step before." }); continue; }
        used.push(q.id);
        const picked = await wait(d.askStudent(q));
        say("model", name, picked === q.answer ? `right: ${q.answer}` : `picked ${picked}, wanted ${q.answer}`, args.why);
        next({ wanted: q.answer, picked, right: picked === q.answer });
        continue;
      }

      const p = args as ProposeArgs;
      say("model", name, `${p.way}, passed checks. Mix-up: ${p.mixUp}`, p.why);
      // The words beside the pictures. When they fail a check, the pupil still gets the pictures: words never cost a try.
      const text = p.text?.trim();
      const bad = !text ? null : text.length > 400 ? "longer than 400 characters" : wrongText(step.said, text, false);
      if (text && !bad) { fix = { ...fix!, text }; say("model", "in_words", text, p.why); }
      else if (bad) say("code", "words_left_out", bad);
      const ok = await allow(fix!, { why: p.why, mixUp: p.mixUp }, p.way);
      ways = ways.filter(w => w !== p.way); // never the same way twice in one moment
      if (!ok) {
        rejected++;
        tries.push({ way: p.way, approved: false, questionIds: [], right: [] });
        next({ rejected: "The teacher rejected this explanation." });
        continue;
      }
      const answers = await tryFix(fix!);
      if (!answers) return noQuestions;
      if (answers.every(a => a.right)) { worked = fix; return [shown === 1 ? "fixed_first" : "fixed_second", "Picked the right pictures."]; }
      next({ answers }); // the exact wrong picture is the model's best clue
    }
  };

  let outcome: Moment["outcome"], reason: string;
  try {
    [outcome, reason] = await run();
  } catch (e) {
    if (!(e instanceof Stop)) throw e;
    // T on the teacher's side, or "I have a question" on the board: both stop the agent at once.
    const asked = signal.reason === "question";
    say(asked ? "student" : "teacher", asked ? "question button" : "T key", "stopped the agent");
    [outcome, reason] = ["teacher", asked ? "The student has a question." : "The teacher took over."];
  }
  say("code", outcome, worked ? (mine.length > 1 ? "saved for these parts" : "saved for this part") : reason);

  // Save what worked on this part, and keep count of how the saved fix did.
  const savedFixes = { ...step.savedFixes };
  if (worked) savedFixes[d.itemId] = worked === saved?.fix ? { ...saved, worked: saved.worked + 1, tried: saved.tried + 1 } : { fix: worked, worked: 1, tried: 1 };
  else if (saved && savedShown) savedFixes[d.itemId] = { ...saved, tried: saved.tried + 1 };

  const moment: Moment = {
    id: crypto.randomUUID(), at: new Date(t0).toISOString(), stepId: d.stepId, itemId: d.itemId,
    input: d.input, tag: d.tag, tries, outcome, reason, log,
  };
  const lesson: Lesson = {
    ...d.lesson,
    moments: [...d.lesson.moments, moment],
    steps: d.lesson.steps.map(s => (s.id === step.id ? { ...s, savedFixes } : s)),
  };
  return { moment, lesson };
}
