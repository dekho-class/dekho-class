import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import express from "express";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createSchool, SAMPLE } from "./school.ts";
import { personal } from "../src/shared/school.ts";

let dir: string, server: Server, school: ReturnType<typeof createSchool>;
beforeEach(async () => {
  dir = mkdtempSync(`${tmpdir()}/dekho-`);
  school = createSchool(dir);
  const app = express();
  app.use("/api/school", school.teacherRoutes(cookie => cookie === "teacher=good"));
  app.use("/api/student", school.studentRoutes(level => (level === "Class 4" ? { title: "پانی" } : null)));
  await new Promise<void>(done => { server = app.listen(0, "127.0.0.1", () => done()); });
});
afterEach(() => { server.close(); rmSync(dir, { recursive: true, force: true }); });
const call = async (path: string, method = "GET", body?: unknown, headers: Record<string, string> = { cookie: "teacher=good" }) => {
  const r = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/${path}`, { method, headers: { ...headers, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json() as any };
};
const as = (token: string) => ({ authorization: `Bearer ${token}` });
const add = (roll: string, level: string, name = "Ali") => call("school/pupil", "POST", { roll, level, name, pin: "1234" });
const signIn = (roll: string, pin = "1234") => call("student/sign-in", "POST", { roll, pin }, {});
const lesson = (id: string, level: string, said = "پانی بخارات بن جاتا ہے۔") => ({
  taught: { id, lessonId: "l1", title: "پانی کا چکر", subject: "Science", level, startedAt: "2026-12-26T04:00:00Z", endedAt: "2026-12-26T04:40:00Z", drawings: 0, sentences: 1 },
  snapshot: { privateCopy: false, pending: [], exportedAt: "2026-12-26T04:40:00Z", lesson: { schemaVersion: 1, id: "l1", title: "پانی کا چکر", steps: [{ id: "s1", said, scene: null, approved: true, madeBy: "hand" }] } },
  helped: {} as Record<string, Record<string, string>>,
});

test("only the teacher reaches the school, and no PIN is ever sent or written down", async () => {
  expect((await call("school", "GET", undefined, {})).status).toBe(401);
  const { body } = await add("401", "Class 4");
  expect(body.pupils).toEqual([{ id: expect.any(String), roll: "401", name: "Ali", level: "Class 4" }]);
  expect(readFileSync(`${dir}/school.json`, "utf8")).not.toContain("1234");
  expect((await add("401", "Class 5")).body.error).toContain("taken");
});

test("a laptop with no student gets one to try the app with, once, and never beside real students", async () => {
  school.addSample();
  school.addSample();
  const { body } = await call("school");
  expect(body.pupils).toMatchObject([{ roll: SAMPLE.roll, name: SAMPLE.name, level: "Class 4" }]);
  expect(body.classes).toHaveLength(1);
  expect((await signIn(SAMPLE.roll, SAMPLE.pin)).status).toBe(200);
  await call(`school/pupil/${body.pupils[0].id}`, "DELETE");
  await add("7", "Class 5");
  school.addSample();
  expect((await call("school")).body.pupils).toMatchObject([{ roll: "7" }]);
});

test("a class needs a day, and a time that ends after it starts", async () => {
  const c = { subject: "Science", level: "Class 4", days: [6], from: "09:00", to: "09:40" };
  expect((await call("school/class", "POST", { ...c, days: [] })).status).toBe(400);
  expect((await call("school/class", "POST", { ...c, to: "08:00" })).status).toBe(400);
  const { body } = await call("school/class", "POST", c);
  expect((await call("school/class", "POST", { ...body.classes[0], subject: "Urdu" })).body.classes).toHaveLength(1); // changed, not added
});

test("a student signs in with a roll number and a PIN, and sees the lessons of their own class only", async () => {
  await add("401", "Class 4");
  await add("501", "Class 5", "Sara");
  await call("school/lesson", "PUT", lesson("lesson-class4", "Class 4"));
  expect((await signIn("401", "9999")).body).toEqual({ error: "wrong" });
  expect((await signIn("999")).body).toEqual({ error: "no_account" }); // the teacher has not added this student
  expect((await signIn(" ۴۰۱ ", "۱۲۳۴")).status).toBe(200);              // typed with an Urdu keyboard
  const ali = as((await signIn("401")).body.token), sara = as((await signIn("501")).body.token);
  expect((await call("student/me", "GET", undefined, ali)).body).toMatchObject({ name: "Ali", live: { title: "پانی" }, lessons: [{ id: "lesson-class4" }] });
  expect((await call("student/me", "GET", undefined, sara)).body).toMatchObject({ live: null, lessons: [] });
  expect((await call("student/lesson/lesson-class4", "GET", undefined, ali)).status).toBe(200);
  expect((await call("student/lesson/lesson-class4", "GET", undefined, sara)).status).toBe(404);
  expect((await call("student/lesson/..%2F..%2Fschool", "GET", undefined, ali)).status).toBe(404);
  expect((await call("student/me", "GET", undefined, as("made-up"))).status).toBe(401);
});

test("a student who was helped has the explanation in their own notes, and nobody else has it", async () => {
  const { id } = (await add("401", "Class 4")).body.pupils[0];
  await add("402", "Class 4", "Sara");
  const l = lesson("lesson-helped", "Class 4", "سورج چمکتا ہے۔ پانی بخارات بن جاتا ہے۔");
  l.helped = { [id]: { "پانی بخارات بن جاتا ہے": "پانی بھاپ بن کر اڑ جاتا ہے۔" } };
  await call("school/lesson", "PUT", l);
  const notes = async (roll: string) => (await call("student/lesson/lesson-helped", "GET", undefined, as((await signIn(roll)).body.token))).body.lesson.steps[0].said;
  expect(await notes("401")).toBe("سورج چمکتا ہے۔ پانی بھاپ بن کر اڑ جاتا ہے۔");
  expect(await notes("402")).toBe("سورج چمکتا ہے۔ پانی بخارات بن جاتا ہے۔");
});

test("private drafts are refused, and no half-written file is left", async () => {
  const l = lesson("lesson-private", "Class 4");
  expect((await call("school/lesson", "PUT", { ...l, snapshot: { ...l.snapshot, privateCopy: true } })).status).toBe(400);
  expect((await call("school/lesson", "PUT", { ...l, snapshot: { ...l.snapshot, pending: [{ said: "draft" }] } })).status).toBe(400);
  await call("school/lesson", "PUT", l);
  expect(readdirSync(`${dir}/lessons`)).toEqual(["lesson-private.json"]);
});

test("an explanation takes the place of the right sentence, also when the notes cleaned it, and is dropped when nothing fits", () => {
  const steps = [{ said: "Plants make food. They need light." }, { said: "Water rises as vapour." }];
  expect(personal(steps, { "uh water rises as vapour": "Water becomes a gas and goes up." }).map(s => s.said)).toEqual(["Plants make food. They need light.", "Water becomes a gas and goes up."]);
  expect(personal(steps, { "they need light": "No light, no food." })[0]).toEqual({ said: "Plants make food. No light, no food.", helped: true });
  expect(personal(steps, { "the moon is far away": "x" })).toEqual(steps);
});

test("an ended lesson gets its summary on the server, once, also when the first try fails, and whoever opens the notes waits for it", async () => {
  let calls = 0;
  const outline = { title: "پانی کا سفر", summary: "سورج۔", words: [], headings: [] };
  const mine = createSchool(dir, async () => { if (++calls === 1) throw new Error("the model stopped"); await new Promise(r => setTimeout(r, 30)); return outline; });
  const app = express();
  app.use("/api/school", mine.teacherRoutes(() => true));
  app.use("/api/student", mine.studentRoutes(() => null));
  server.close();
  await new Promise<void>(done => { server = app.listen(0, "127.0.0.1", () => done()); });
  const on = lesson("lesson-on-now", "Class 4");
  await call("school/lesson", "PUT", { ...on, taught: { ...on.taught, endedAt: undefined } }); // still on: saved every few seconds, and no AI is used
  expect((await call("school/lesson/lesson-on-now")).body.outline).toBeUndefined();
  expect(calls).toBe(0);
  await call("school/lesson", "PUT", on);
  const [a, b] = await Promise.all([call("school/lesson/lesson-on-now"), call("school/lesson/lesson-on-now")]);
  expect([a.body.outline, b.body.outline, calls]).toEqual([outline, outline, 2]);
  await add("401", "Class 4");
  const { token } = (await signIn("401")).body;
  expect((await call("student/lesson/lesson-on-now", "GET", undefined, as(token))).body.outline).toEqual(outline);
  expect(calls).toBe(2); // it is kept
});

test("when the AI cannot write the summary, the notes still open", async () => {
  const mine = createSchool(dir, async () => { throw new Error("no internet"); }), app = express();
  app.use("/api/school", mine.teacherRoutes(() => true));
  server.close();
  await new Promise<void>(done => { server = app.listen(0, "127.0.0.1", () => done()); });
  await call("school/lesson", "PUT", lesson("lesson-offline", "Class 4"));
  const { status, body } = await call("school/lesson/lesson-offline");
  expect([status, body.outline, body.lesson.steps.length]).toEqual([200, undefined, 1]);
});

test("a class has its own signs: numbers only, no two for one meaning, and another class can take them over", async () => {
  const sign = (level: string, means = "آہستہ بولیں") => ({ level, means, takes: [1, 2, 3].map(n => Array(66).fill(n / 10)), look: Array(42).fill(0.5) });
  expect((await call("school/sign", "POST", sign("Class 4"), {})).status).toBe(401);
  expect((await call("school/sign", "POST", { ...sign("Class 4"), takes: [[1, 2]] })).status).toBe(400);
  expect((await call("school/sign", "POST", sign("Class 4"))).body.signs).toMatchObject([{ level: "Class 4", means: "آہستہ بولیں" }]);
  expect((await call("school/sign", "POST", sign("Class 4"))).body.error).toContain("already has a sign");
  await call("school/sign", "POST", sign("Class 5"));
  await call("school/sign", "POST", sign("Class 4", "ایک مثال دیں"));
  const { body } = await call("school/signs/copy", "POST", { from: "Class 4", to: "Class 5" });
  expect(body.signs.filter((s: any) => s.level === "Class 5").map((s: any) => s.means)).toEqual(["آہستہ بولیں", "ایک مثال دیں"]);
  expect(new Set(body.signs.map((s: any) => s.id)).size).toBe(4);
  expect(school.signsOf("Class 4")).toHaveLength(2);
  expect(school.signsOf()).toHaveLength(4); // a lesson without a timetable has no class
  await call(`school/sign/${body.signs[0].id}`, "DELETE");
  expect(school.signsOf("Class 4").map(s => s.means)).toEqual(["ایک مثال دیں"]);
});
