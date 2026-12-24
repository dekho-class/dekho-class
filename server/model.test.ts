import { expect, test } from "vitest";
import { toClaude } from "./model.ts";

test("the history is turned into Claude's format and each tool result finds its call", () => {
  expect(toClaude([
    { role: "user", parts: [{ text: "first" }] },
    { role: "model", parts: [{ text: "hm" }, { functionCall: { id: "a", name: "probe_student", args: { why: "x" } } }, { functionCall: { id: "b", name: "call_teacher" } }] },
    { role: "user", parts: [{ functionResponse: { name: "probe_student", response: { right: false } } }, { functionResponse: { name: "call_teacher", response: { ignored: "y" } } }] },
    { role: "model", parts: [] }, // the model said nothing: Claude does not accept an empty turn
    { role: "user", parts: [{ text: "Call one tool." }] },
  ])).toEqual([
    { role: "user", content: [{ type: "text", text: "first" }] },
    { role: "assistant", content: [{ type: "text", text: "hm" }, { type: "tool_use", id: "a", name: "probe_student", input: { why: "x" } }, { type: "tool_use", id: "b", name: "call_teacher", input: {} }] },
    { role: "user", content: [{ type: "tool_result", tool_use_id: "a", content: '{"right":false}' }, { type: "tool_result", tool_use_id: "b", content: '{"ignored":"y"}' }] },
    { role: "user", content: [{ type: "text", text: "Call one tool." }] },
  ]);
});
