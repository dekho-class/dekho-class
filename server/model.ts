import { GoogleGenAI, type GenerateContentParameters } from "@google/genai";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { LIMITS } from "../src/shared/limits.ts";

// Read .env late: this file is loaded before index.ts has read it.
export const modelName = () => process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
export const hasKey = () => !!process.env.GEMINI_API_KEY;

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

let ai: GoogleGenAI | undefined;

// The one way to Gemini, for both AI calls. Every call is cut off after 8 seconds.
export async function callModel(contents: GenerateContentParameters["contents"], config: GenerateContentParameters["config"]) {
  if (!hasKey()) throw new Error("GEMINI_API_KEY is not set in .env");
  ai ??= new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  callsToday(1);
  return ai.models.generateContent({ model: modelName(), contents, config: { ...config, abortSignal: AbortSignal.timeout(LIMITS.callMs) } });
}
