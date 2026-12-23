import express from "express";
import { resolve } from "node:path";

try { process.loadEnvFile(); } catch { /* no .env yet: the app still runs with the fake model */ }

const app = express();
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req, res) => { res.json({ ok: true }); });

if (process.argv.includes("--dev")) {
  const { createServer } = await import("vite");
  app.use((await createServer({ server: { middlewareMode: true } })).middlewares);
} else {
  app.use(express.static("dist"));
  app.get(/^[^.]*$/, (_req, res) => { res.sendFile(resolve("dist/index.html")); }); // /stage, /board, /teacher, /impact
}

// 127.0.0.1 only: nobody else on the Wi-Fi can open the app or spend our AI calls.
app.listen(3000, "127.0.0.1", () => console.log("Dekho Class is running: http://localhost:3000/stage"));
