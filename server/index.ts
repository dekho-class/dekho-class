import type { Content } from "@google/genai";
import express from "express";
import { resolve } from "node:path";
import { z } from "zod";
import { Scene, Way } from "../src/shared/contract.ts";
import { STUDENT_PORT } from "../src/shared/classroom.ts";
import { accountRoutes, isTeacher } from "./account.ts";
import { dropOld, repeats } from "../src/drawing/rules.ts";
import { askOutline } from "../src/teacher/notesSnapshot.ts";
import { createClassroom } from "./classroom.ts";
import { createSchool } from "./school.ts";
import { draw, explain, warmUp } from "./draw.ts";
import { agentTurn, callsToday, hasKey, modelName, pictureModel } from "./model.ts";
import { outline, OutlineRequest } from "./outline.ts";
import { remake } from "./picture.ts";

try { process.loadEnvFile(); } catch { /* no .env yet: the app still runs with the fake model */ }

const app = express();          // the teacher's app, on this laptop only
const students = express();     // what other devices can open: the student page and nothing else
const school = createSchool(undefined, hasKey() ? lesson => outline(OutlineRequest.parse(askOutline(lesson))) : undefined);
school.addSample();
const classroom = createClassroom(isTeacher, school.pupilOf, school.signsOf);
app.use("/api/school", school.teacherRoutes(isTeacher));
for (const a of [app, students]) a.use("/api/student", school.studentRoutes(classroom.live)); // a second tab on this laptop, or another device
app.use(express.json({ limit: "1mb" }));

// A request that fails a check is answered in plain words, not with zod's list of issues.
const fail = (res: express.Response, e: unknown) => {
  res.status(502).json({ error: (e instanceof z.ZodError ? e.issues[0].message : e instanceof Error ? e.message : String(e)).slice(0, 200) });
};

app.get("/api/health", (_req, res) => { res.json({ ok: true, hasKey: hasKey(), model: modelName(), pictureModel: pictureModel(), callsToday: callsToday() }); });

// One sentence to one scene. This is a single AI call, not an agent.
// The limit only stops a whole pasted document from being sent to the AI. A scene still has 5 parts at most.
const DrawRequest = z.object({ sentence: z.string().trim().min(1).max(2000, "That is too long for one drawing: 2000 characters at most"), previous: Scene.nullable(), useCache: z.boolean() });
app.post("/api/draw", async (req, res) => {
  try {
    const { sentence, previous, useCache } = DrawRequest.parse(req.body);
    const a = await draw(sentence, previous, useCache);
    const said = a.first ?? sentence;
    if (a.scene && repeats(said, a.scene, previous)) return void res.json({ ...a, canDraw: false, scene: undefined, missing: undefined });
    res.json(a.scene ? { ...a, scene: dropOld(said, a.scene, previous) } : a);
  } catch (e) { fail(res, e); }
});

// One turn of the agent for words. As with the agent for drawings, the browser runs the loop and sends the whole history.
const ExplainRequest = z.object({
  history: z.array(z.unknown()).min(1),
  allowed: z.array(z.enum(["explain_simpler", "explain_with_example", "explain_in_steps", "ask_question", "call_teacher"])).min(1),
});
app.post("/api/explain", async (req, res) => {
  try {
    const { history, allowed } = ExplainRequest.parse(req.body);
    res.json({ content: await explain(history as Content[], allowed) });
  } catch (e) { fail(res, e); }
});

// The title, summary, key words and headings for notes that are downloaded while the lesson is still on. One AI call.
// An ended lesson gets them from server/school.ts.
app.post("/api/outline", async (req, res) => {
  try {
    res.json(await outline(OutlineRequest.parse(req.body)));
  } catch (e) { fail(res, e); }
});

// "Make again": a new try at a picture the AI made. One call to the heavier model.
const PictureRequest = z.object({ name: z.string().max(40), urdu: z.string().max(60) });
app.post("/api/picture", async (req, res) => {
  try {
    const { name, urdu } = PictureRequest.parse(req.body);
    res.json({ src: await remake(name, urdu) });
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

app.use("/api/teacher", accountRoutes(classroom.end));

// Students can open /student and the files it needs. There is no AI route and no teacher route on their side.
const STUDENT_PAGES = ["/student", "/join"];
if (process.argv.includes("--dev")) {
  const { createServer } = await import("vite");
  const vite = await createServer({ server: { middlewareMode: true } });
  students.get(/^[^.@]*$/, (req, res, next) => { if (STUDENT_PAGES.includes(req.path)) next(); else res.redirect("/student"); });
  students.use(vite.middlewares);
  app.use(vite.middlewares);
} else {
  app.use(express.static("dist"));
  app.get(/^[^.]*$/, (_req, res) => { res.sendFile(resolve("dist/index.html")); }); // /stage, /board, /teacher, /impact, /student
  students.get(STUDENT_PAGES, (_req, res) => { res.sendFile(resolve("dist/index.html")); });
  for (const folder of ["assets", "pictures", "mediapipe"]) students.use(`/${folder}`, express.static(`dist/${folder}`));
  students.get(/.*/, (_req, res) => { res.redirect("/student"); });
}

// 127.0.0.1 only: nobody else on the Wi-Fi can open the teacher's app or spend our AI calls.
classroom.attachTeacher(app.listen(3000, "127.0.0.1", () => console.log("Dekho Class is running: http://localhost:3000")));
// All addresses: students on the same Wi-Fi or hotspot. If this fails, the one-laptop app still works.
const studentServer = students.listen(STUDENT_PORT, "0.0.0.0");
studentServer.on("error", e => console.error(`Student devices cannot join: port ${STUDENT_PORT} did not open (${e.message}). The one-laptop app still works.`));
classroom.attachStudents(studentServer);
if (hasKey()) warmUp().catch(e => console.error(`The AI did not answer at the start, so the first drawing may be slow or fail: ${e instanceof Error ? e.message : e}`));
