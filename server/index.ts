import { FunctionCallingConfigMode, type Content } from "@google/genai";
import express from "express";
import { resolve } from "node:path";
import { z } from "zod";
import { AGENT_PROMPT } from "../src/agent/prompt.ts";
import { declarations } from "../src/agent/tools.ts";
import { Scene, Way } from "../src/shared/contract.ts";
import { draw } from "./draw.ts";
import { callModel, callsToday, hasKey, modelName } from "./model.ts";

try { process.loadEnvFile(); } catch { /* no .env yet: the app still runs with the fake model */ }

const app = express();
app.use(express.json({ limit: "1mb" }));

const fail = (res: express.Response, e: unknown) => { res.status(502).json({ error: (e instanceof Error ? e.message : String(e)).slice(0, 200) }); };

app.get("/api/health", (_req, res) => { res.json({ ok: true, hasKey: hasKey(), model: modelName(), callsToday: callsToday() }); });

// One sentence to one scene. This is a single AI call, not an agent.
const DrawRequest = z.object({ sentence: z.string().trim().min(1).max(300), previous: Scene.nullable(), useCache: z.boolean() });
app.post("/api/draw", async (req, res) => {
  try {
    const { sentence, previous, useCache } = DrawRequest.parse(req.body);
    res.json(await draw(sentence, previous, useCache));
  } catch (e) { fail(res, e); }
});

// One turn of the agent. The browser runs the loop and sends the whole history each time.
const AgentRequest = z.object({
  history: z.array(z.unknown()).min(1),
  allowed: z.array(z.enum(["probe_student", "propose_fix", "call_teacher"])).min(1),
  ways: z.array(Way),
});
app.post("/api/agent", async (req, res) => {
  try {
    const { history, allowed, ways } = AgentRequest.parse(req.body);
    const out = await callModel(history as Content[], {
      systemInstruction: AGENT_PROMPT,
      tools: [{ functionDeclarations: declarations(ways) }],
      toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.ANY, allowedFunctionNames: allowed } },
    });
    // The whole content object goes back: it can hold a thoughtSignature that the next call needs.
    res.json({ content: out.candidates?.[0]?.content ?? {} });
  } catch (e) { fail(res, e); }
});

if (process.argv.includes("--dev")) {
  const { createServer } = await import("vite");
  app.use((await createServer({ server: { middlewareMode: true } })).middlewares);
} else {
  app.use(express.static("dist"));
  app.get(/^[^.]*$/, (_req, res) => { res.sendFile(resolve("dist/index.html")); }); // /stage, /board, /teacher, /impact
}

// 127.0.0.1 only: nobody else on the Wi-Fi can open the app or spend our AI calls.
app.listen(3000, "127.0.0.1", () => console.log("Dekho Class is running: http://localhost:3000/stage"));
