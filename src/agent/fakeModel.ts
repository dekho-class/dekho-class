import type { ModelFn, ModelRequest } from "./loop";

export type Call = { name: string; args: Record<string, unknown> };

// A stand-in for Gemini: no key, no internet, no AI. Tests give it a script of tool calls.
// With no script it follows one fixed plan, so the whole app can be tried by hand:
// probe if that is offered, then propose each way that is left.
export const fakeModel = (script?: Call[]): ModelFn => async req => {
  const call = script ? script.shift() : plan(req);
  if (!call) throw new Error("the fake model's script ended");
  return { role: "model", parts: [{ functionCall: call }] };
};

function plan({ history, allowed, ways }: ModelRequest): Call {
  if (allowed.includes("probe_student")) return { name: "probe_student", args: { why: "Fake model: check the step before first." } };
  const first = JSON.parse((history[0] as { parts: { text: string }[] }).parts[0].text);
  const tapped: string = (first.tappedPart ?? first.tappedParts[0]).id;
  const all: string[] = first.step.parts.map((p: { id: string }) => p.id);
  return {
    name: "propose_fix",
    args: {
      why: `Fake model: try ${ways[0]}.`, mixUp: "not known, this is the fake model", way: ways[0],
      frames: [{ show: [tapped], highlight: tapped }, { show: all, highlight: tapped }], // only read for smaller_steps
      example: first.examples[0]?.id,                                                    // only read for everyday_example
    },
  };
}
