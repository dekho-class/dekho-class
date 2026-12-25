import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { FunctionCallingConfigMode, GoogleGenAI, type Content, type Part } from "@google/genai";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { AGENT_PROMPT } from "../src/agent/prompt.ts";
import { declarations, type ToolName, type WayName } from "../src/agent/tools.ts";
import { LIMITS } from "../src/shared/limits.ts";

// Read .env late: this file is loaded before index.ts has read it.
// Gemini is the plan. Claude is used only when there is a Claude key and no Gemini key.
const useClaude = () => !process.env.GEMINI_API_KEY && !!process.env.ANTHROPIC_API_KEY;
export const hasKey = () => !!process.env.GEMINI_API_KEY || useClaude();
export const modelName = () => useClaude()
  ? process.env.ANTHROPIC_MODEL || "claude-haiku-5-5" // the light model: every live call must answer in 8 seconds
  : process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";

// A new picture is drawn by a heavier model: it is paid for once and kept. Everything live uses the light model above.
export const pictureModel = () => useClaude()
  ? process.env.ANTHROPIC_PICTURE_MODEL || "claude-opus-5-6"
  : process.env.GEMINI_PICTURE_MODEL || modelName();

// Real calls are limited each day, so every call is counted. The count survives a restart.
const FILE = "server/.cache/calls.json";
export function callsToday(add = 0): number {
  const day = new Date().toISOString().slice(0, 10);
  let n = 0;
  try {
    const saved = JSON.parse(readFileSync(FILE, "utf8"));
    if (saved.day === day) n = saved.n;
  } catch { /* first call today */ }
  if (add) {
    mkdirSync("server/.cache", { recursive: true });
    writeFileSync(FILE, JSON.stringify({ day, n: n + add }));
  }
  return n + add;
}

// Both AI calls start here. Every call is counted and is cut off after 8 seconds, with no second try.
let gemini: GoogleGenAI | undefined;
let claude: Anthropic | undefined;
function begin() {
  if (!hasKey()) throw new Error("No AI key is set in .env");
  callsToday(1);
  return useClaude()
    ? { claude: claude ??= new Anthropic({ timeout: LIMITS.callMs, maxRetries: 0 }) } // reads ANTHROPIC_API_KEY
    : { gemini: gemini ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }) };
}
// Tokens used since the start. `npm run real` works out the cost from them.
export const tokens = { in: 0, out: 0, pictureIn: 0, pictureOut: 0 };
const count = (i = 0, o = 0) => { tokens.in += i; tokens.out += o; };

// Claude: the 8 second limit matters more than long thought. Thinking counts in max_tokens.
const CLAUDE = { max_tokens: 16000, effort: "low" } as const;

// One turn of the agent for drawings.
export const agentTurn = (history: Content[], allowed: ToolName[], ways: WayName[]) => toolTurn(AGENT_PROMPT, declarations(ways), history, allowed);

// One turn of an agent: the model answers with one tool call. The answer is in Gemini's format for both models.
export async function toolTurn(system: string, tools: { name: string; description: string; parametersJsonSchema: object }[], history: Content[], allowed: string[]): Promise<Content> {
  const ai = begin();
  if (ai.gemini) {
    const out = await ai.gemini.models.generateContent({
      model: modelName(),
      contents: history,
      config: {
        systemInstruction: system,
        tools: [{ functionDeclarations: tools }],
        toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.ANY, allowedFunctionNames: allowed } },
        abortSignal: AbortSignal.timeout(LIMITS.callMs),
      },
    });
    count(out.usageMetadata?.promptTokenCount, (out.usageMetadata?.candidatesTokenCount ?? 0) + (out.usageMetadata?.thoughtsTokenCount ?? 0));
    // The whole content object goes back: it can hold a thoughtSignature that the next call needs.
    return out.candidates?.[0]?.content ?? {};
  }
  const out = await ai.claude.messages.create({
    model: modelName(),
    max_tokens: CLAUDE.max_tokens,
    output_config: { effort: CLAUDE.effort },
    // Claude cannot be forced to call a tool. It is told to, and it is sent only the tools allowed now.
    // The loop in the browser checks every answer anyway.
    system: `${system}\n\nAnswer only by calling one of these tools: ${allowed.join(", ")}. Never answer in plain text.`,
    tools: tools.filter(d => allowed.includes(d.name))
      .map(d => ({ name: d.name, description: d.description, input_schema: { ...d.parametersJsonSchema, type: "object" } })),
    tool_choice: { type: "auto", disable_parallel_tool_use: true },
    messages: toClaude(history),
  });
  count(out.usage.input_tokens, out.usage.output_tokens);
  if (out.stop_reason === "refusal") throw new Error("The model refused to answer");
  return {
    role: "model",
    parts: out.content.flatMap((b): Part[] =>
      b.type === "tool_use" && out.stop_reason === "tool_use" ? [{ functionCall: { id: b.id, name: b.name, args: b.input as Record<string, unknown> } }]
      : b.type === "text" ? [{ text: b.text }]
      : []),
  };
}

// The history, which is kept in Gemini's format, in Claude's format. A tool result belongs to the call at the same place.
// ponytail: Claude's thinking is not sent back. The tool list changes every turn, and Claude rejects old thinking
// after such a change. So it thinks afresh each turn, which is fine for 6 short turns. Keep the tool list fixed
// and return the thinking blocks if the turns ever get long.
export function toClaude(history: Content[]): Anthropic.MessageParam[] {
  let ids: string[] = [];
  return history.flatMap((c, turn): Anthropic.MessageParam[] => {
    const parts = c.parts ?? [];
    if (c.role !== "model") {
      return [{
        role: "user",
        content: parts.flatMap((p, n): Anthropic.ContentBlockParam[] =>
          p.functionResponse ? [{ type: "tool_result", tool_use_id: ids[n], content: JSON.stringify(p.functionResponse.response) }]
          : p.text ? [{ type: "text", text: p.text }]
          : []),
      }];
    }
    const content = parts.flatMap((p, n): Anthropic.ContentBlockParam[] =>
      p.functionCall ? [{ type: "tool_use", id: p.functionCall.id ?? `call_${turn}_${n}`, name: p.functionCall.name ?? "", input: p.functionCall.args ?? {} }]
      : p.text ? [{ type: "text", text: p.text }]
      : []);
    ids = content.flatMap(b => b.type === "tool_use" ? [b.id] : []);
    return content.length ? [{ role: "assistant", content }] : []; // Claude does not accept an empty turn
  });
}

// One new picture, as the model's text. It may take longer than the other calls: no confused student waits for it.
export async function askPicture(system: string, user: string, ms: number): Promise<string> {
  const ai = begin();
  if (ai.gemini) {
    const out = await ai.gemini.models.generateContent({ model: pictureModel(), contents: user, config: { systemInstruction: system, abortSignal: AbortSignal.timeout(ms) } });
    tokens.pictureIn += out.usageMetadata?.promptTokenCount ?? 0;
    tokens.pictureOut += (out.usageMetadata?.candidatesTokenCount ?? 0) + (out.usageMetadata?.thoughtsTokenCount ?? 0);
    return out.text ?? "";
  }
  const out = await ai.claude.messages.create({
    model: pictureModel(),
    max_tokens: CLAUDE.max_tokens,
    output_config: { effort: "medium" }, // a picture is made once and kept, so it may think longer than a live call
    system,
    messages: [{ role: "user", content: user }],
  }, { timeout: ms });
  tokens.pictureIn += out.usage.input_tokens;
  tokens.pictureOut += out.usage.output_tokens;
  if (out.stop_reason !== "end_turn") throw new Error(`The model stopped early: ${out.stop_reason}`);
  return out.content.findLast(b => b.type === "text")?.text ?? "";
}

// One question, one answer as JSON text that follows the schema.
export async function askJson(system: string, user: string, schema: z.ZodType, ms: number = LIMITS.callMs): Promise<string> {
  const ai = begin();
  if (ai.gemini) {
    const out = await ai.gemini.models.generateContent({
      model: modelName(),
      contents: user,
      config: { systemInstruction: system, responseMimeType: "application/json", responseJsonSchema: z.toJSONSchema(schema), abortSignal: AbortSignal.timeout(ms) },
    });
    count(out.usageMetadata?.promptTokenCount, (out.usageMetadata?.candidatesTokenCount ?? 0) + (out.usageMetadata?.thoughtsTokenCount ?? 0));
    return out.text ?? "";
  }
  const out = await ai.claude.messages.create({
    model: modelName(),
    max_tokens: CLAUDE.max_tokens,
    // The SDK takes out the limits that Claude's schemas cannot hold (such as "at most 5"). The caller checks the answer.
    output_config: { effort: CLAUDE.effort, format: zodOutputFormat(schema) },
    system,
    messages: [{ role: "user", content: user }],
  }, { timeout: ms });
  count(out.usage.input_tokens, out.usage.output_tokens);
  if (out.stop_reason !== "end_turn") throw new Error(`The model stopped early: ${out.stop_reason}`);
  return out.content.findLast(b => b.type === "text")?.text ?? "";
}
