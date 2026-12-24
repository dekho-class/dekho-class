import type { Content } from "@google/genai";
import express from "express";
import { resolve } from "node:path";
import { z } from "zod";
import { Scene, Way } from "../src/shared/contract.ts";
import { draw } from "./draw.ts";
import { agentTurn, callsToday, hasKey, modelName } from "./model.ts";

try { process.loadEnvFile(); } catch { /* no .env yet: the app still runs with the fake model */ }

const app = express();
app.use(express.json({ limit: "1mb" }));

// A request that fails a check is answered in plain words, not with zod's list of issues.
const fail = (res: express.Response, e: unknown) => {
  res.status(502).json({ error: (e instanceof z.ZodError ? e.issues[0].message : e instanceof Error ? e.message : String(e)).slice(0, 200) });
};

app.get("/api/health", (_req, res) => { res.json({ ok: true, hasKey: hasKey(), model: modelName(), callsToday: callsToday() }); });

// One sentence to one scene. This is a single AI call, not an agent.
// The limit only stops a whole pasted document from being sent to the AI. A scene still has 5 parts at most.
const DrawRequest = z.object({ sentence: z.string().trim().min(1).max(2000, "That is too long for one drawing: 2000 characters at most"), previous: Scene.nullable(), useCache: z.boolean() });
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
    res.json({ content: await agentTurn(history as Content[], allowed, ways) });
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
