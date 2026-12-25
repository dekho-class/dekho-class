import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import express, { Router, type Request, type Response } from "express";
import { z } from "zod";
import { Lesson } from "../src/shared/contract.ts";
import { ClassForm, digits, Outline, personal, MOST_SIGNS, PupilForm, SignForm, Taught, type Live, type Me, type Pupil, type School, type SchoolClass, type Sign } from "../src/shared/school.ts";

// Classes, students and taught lessons, in files on this laptop. Nothing here is sent to the AI or to the internet.
// ponytail: JSON files, read and written whole. One school laptop has a few hundred rows; use SQLite if that grows.
type Row = Pupil & { salt: string; hash: string };
type Saved = { classes: SchoolClass[]; pupils: Row[]; lessons: Taught[]; signs: Sign[] };
const Notes = z.object({
  snapshot: z.looseObject({ lesson: Lesson, exportedAt: z.string(), privateCopy: z.literal(false), pending: z.array(z.unknown()).max(0), outline: Outline.optional() }), // only what the class was given
  helped: z.record(z.string(), z.record(z.string(), z.string())).default({}), // student -> the sentence -> the explanation that helped
});
const hashOf = (pin: string, salt: string) => scryptSync(pin, salt, 32).toString("hex");
const withSign = (all: Sign[], sign: Omit<Sign, "id">): Sign[] => {
  const mine = all.filter(x => x.level === sign.level);
  if (mine.some(x => x.means === sign.means)) throw new Error("This class already has a sign for that.");
  if (mine.length >= MOST_SIGNS) throw new Error(`A class can have ${MOST_SIGNS} signs. Remove one first.`);
  return [...all, { ...sign, id: `s${randomBytes(6).toString("hex")}` }];
};
const WRONG_PER_MINUTE = 20;
export const SAMPLE = { name: "Sample student", level: "Class 4", roll: "401", pin: "1234" };

const WAIT_MS = 75_000; // how long somebody who opens notes waits for the part that the AI writes
// writeOutline: the title, summary, key words, headings and explanations of the notes (server/outline.ts). Not given: there is no AI key.
export function createSchool(dir = "server/.data", writeOutline?: (lesson: Lesson) => Promise<Outline>) {
  const file = `${dir}/school.json`, notesFile = (id: string) => `${dir}/lessons/${id}.json`;
  const empty = (): Saved => ({ classes: [], pupils: [], lessons: [], signs: [] });
  const read = (): Saved => { try { return { ...empty(), ...JSON.parse(readFileSync(file, "utf8")) }; } catch { return empty(); } };
  const put = (path: string, data: unknown) => { // written beside the old file first, so a crash never leaves half a file
    mkdirSync(`${dir}/lessons`, { recursive: true });
    writeFileSync(`${path}.new`, JSON.stringify(data), { mode: 0o600 });
    renameSync(`${path}.new`, path);
  };
  const change = (f: (s: Saved) => void) => { const s = read(); f(s); put(file, s); return s; };
  const open = ({ salt: _, hash: __, ...pupil }: Row): Pupil => pupil;
  const all = (): School => { const s = read(); return { ...s, pupils: s.pupils.map(open) }; };
  const bad = (res: Response, e: unknown, code = 400) => { res.status(code).json({ error: e instanceof z.ZodError ? e.issues[0].message : e instanceof Error ? e.message : String(e) }); };
  const readNotes = (id: string) => { try { return Notes.parse(JSON.parse(readFileSync(notesFile(Taught.shape.id.parse(id)), "utf8"))); } catch { return null; } };

  // Every ended lesson gets its outline here, and not in the teacher's page: a page can be closed. It is written when the
  // lesson ends. When that did not work, or the notes are from before, it is written when somebody opens them.
  const writing = new Map<string, Promise<void>>(), failedAt = new Map<string, number>();
  function complete(id: string): Promise<void> {
    const now = writing.get(id);
    if (now) return now;
    const notes = readNotes(id);
    if (!writeOutline || !notes || notes.snapshot.outline || !read().lessons.find(x => x.id === id)?.endedAt || Date.now() - (failedAt.get(id) ?? 0) < 60_000) return Promise.resolve();
    const job = (async () => {
      for (let tries = 1; tries <= 2; tries++) {
        try {
          const outline = await writeOutline(notes.snapshot.lesson), latest = readNotes(id); // the lesson may have been deleted while the AI wrote
          if (latest) put(notesFile(id), { ...latest, snapshot: { ...latest.snapshot, outline } });
          return;
        } catch (e) { console.error(`The summary of a lesson was not written (try ${tries}): ${e instanceof Error ? e.message : e}`); }
      }
      failedAt.set(id, Date.now()); // the notes open without it, and the next one who opens them after a minute tries again
    })().finally(() => writing.delete(id));
    writing.set(id, job);
    return job;
  }
  const ready = (id: string) => Promise.race([complete(id), new Promise(done => setTimeout(done, WAIT_MS).unref())]);

  // A laptop with no student yet gets one to try the app with, and a class for it. The teacher can remove both.
  function addSample() {
    if (read().pupils.length) return;
    change(s => {
      if (!s.classes.length) s.classes.push({ id: "sample", subject: "Science", level: SAMPLE.level, days: [0, 1, 2, 3, 4, 5, 6], from: "08:00", to: "14:00" });
      const salt = randomBytes(12).toString("hex");
      s.pupils.push({ id: "psample", name: SAMPLE.name, roll: SAMPLE.roll, level: s.classes[0].level, salt, hash: hashOf(SAMPLE.pin, salt) });
    });
  }

  // ---- the teacher, on this laptop and signed in ----
  function teacherRoutes(isTeacher: (cookie?: string) => boolean) {
    const r = Router();
    r.use((req, res, next) => { if (isTeacher(req.headers.cookie)) next(); else res.status(401).json({ error: "Sign in first." }); });
    r.use(express.json({ limit: "40mb" })); // a lesson with the teacher's own photos in it
    r.get("/", (_req, res) => { res.json(all()); });
    r.post("/class", (req, res) => {
      try {
        const c = ClassForm.parse(req.body), id = c.id ?? randomBytes(6).toString("hex");
        change(s => { s.classes = [...s.classes.filter(x => x.id !== id), { ...c, id }]; });
        res.json(all());
      } catch (e) { bad(res, e); }
    });
    r.delete("/class/:id", (req, res) => { change(s => { s.classes = s.classes.filter(x => x.id !== req.params.id); }); res.json(all()); });
    r.post("/pupil", (req, res) => {
      try {
        const { pin, ...p } = PupilForm.parse(req.body);
        if (read().pupils.some(x => x.roll.toLowerCase() === p.roll.toLowerCase())) throw new Error(`Roll number ${p.roll} is taken.`);
        const salt = randomBytes(12).toString("hex");
        change(s => { s.pupils.push({ ...p, id: `p${randomBytes(6).toString("hex")}`, salt, hash: hashOf(pin, salt) }); });
        res.json(all());
      } catch (e) { bad(res, e); }
    });
    r.delete("/pupil/:id", (req, res) => {
      change(s => { s.pupils = s.pupils.filter(x => x.id !== req.params.id); });
      for (const [token, id] of inside) if (id === req.params.id) inside.delete(token);
      res.json(all());
    });
    r.post("/sign", (req, res) => {
      try {
        const sign = SignForm.parse(req.body);
        change(s => { s.signs = withSign(s.signs, sign); });
        res.json(all());
      } catch (e) { bad(res, e); }
    });
    r.delete("/sign/:id", (req, res) => { change(s => { s.signs = s.signs.filter(x => x.id !== req.params.id); }); res.json(all()); });
    // A new class, or a new year, begins with the signs of another class. One that the class has already is left out.
    r.post("/signs/copy", (req, res) => {
      try {
        const { from, to } = z.object({ from: z.string(), to: z.string().min(1).max(40) }).parse(req.body);
        change(s => { for (const x of s.signs.filter(x => x.level === from)) if (from !== to && !s.signs.some(y => y.level === to && y.means === x.means)) s.signs = withSign(s.signs, { ...x, level: to }); });
        res.json(all());
      } catch (e) { bad(res, e); }
    });
    r.put("/lesson", (req, res) => {
      try {
        const { taught, ...notes } = z.object({ taught: Taught }).extend(Notes.shape).parse(req.body);
        put(notesFile(taught.id), notes);
        change(s => { s.lessons = [taught, ...s.lessons.filter(x => x.id !== taught.id)].sort((a, b) => b.startedAt.localeCompare(a.startedAt)); });
        if (taught.endedAt) void complete(taught.id);
        res.json(all());
      } catch (e) { bad(res, e); }
    });
    r.get("/lesson/:id", async (req, res) => { await ready(req.params.id); const n = readNotes(req.params.id); if (n) res.json(n.snapshot); else bad(res, "These notes are not on this laptop.", 404); });
    r.delete("/lesson/:id", (req, res) => {
      if (Taught.shape.id.safeParse(req.params.id).success) rmSync(notesFile(req.params.id), { force: true });
      change(s => { s.lessons = s.lessons.filter(x => x.id !== req.params.id); });
      res.json(all());
    });
    return r;
  }

  // ---- a student, on any device in the class network ----
  const inside = new Map<string, string>(); // token -> student. Forgotten when the server stops: sign in again
  let wrong: number[] = [];
  const pupilOf = (token?: string): Pupil | null => { const id = token && inside.get(token), row = id && read().pupils.find(x => x.id === id); return row ? open(row) : null; };
  const mine = (p: Pupil) => read().lessons.filter(x => x.level === p.level);
  function studentRoutes(live: (level: string) => Live | null) {
    const r = Router();
    const who = (req: Request) => pupilOf(/^Bearer ([\w-]+)$/.exec(req.headers.authorization ?? "")?.[1]);
    r.use(express.json({ limit: "2kb" }));
    r.post("/sign-in", async (req, res) => {
      const got = z.object({ roll: z.string().trim().max(12).transform(digits), pin: z.string().trim().max(8).transform(digits) }).safeParse(req.body), now = Date.now();
      wrong = wrong.filter(t => now - t < 60_000);
      if (wrong.length >= WRONG_PER_MINUTE) return bad(res, "too_many", 429);
      const { pupils } = read(), row = got.success ? pupils.find(x => x.roll.toLowerCase() === got.data.roll.toLowerCase()) : undefined;
      // Said plainly, because it is the usual reason: the teacher has not added this student yet. A roll number is no secret in a class.
      if (got.success && !row) { wrong.push(now); return bad(res, "no_account", 401); }
      if (!row || !timingSafeEqual(Buffer.from(hashOf(got.data!.pin, row.salt)), Buffer.from(row.hash))) {
        wrong.push(now);
        await new Promise(done => setTimeout(done, 500)); // makes guessing slow
        return bad(res, "wrong", 401);
      }
      const token = randomBytes(24).toString("base64url");
      inside.set(token, row.id);
      res.json({ token });
    });
    r.get("/me", (req, res) => {
      const p = who(req);
      if (!p) return bad(res, "out", 401);
      res.json({ name: p.name, roll: p.roll, level: p.level, live: live(p.level), lessons: mine(p) } satisfies Me);
    });
    r.get("/lesson/:id", async (req, res) => { // only a lesson of their own class, with their own explanations in it
      const p = who(req), own = !!p && mine(p).some(x => x.id === req.params.id);
      if (own) await ready(req.params.id);
      const n = own ? readNotes(req.params.id) : null;
      if (!p || !n) return bad(res, "Not found.", 404);
      const { snapshot, helped } = n;
      res.json({ ...snapshot, lesson: { ...snapshot.lesson, steps: personal(snapshot.lesson.steps, helped[p.id] ?? {}) } });
    });
    return r;
  }
  // The signs of the class that is taught. A lesson without a timetable has no class: then all of them.
  const signsOf = (level?: string) => read().signs.filter(x => !level || x.level === level);
  return { teacherRoutes, studentRoutes, pupilOf, addSample, signsOf };
}
