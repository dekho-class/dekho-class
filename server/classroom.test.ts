import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, expect, test } from "vitest";
import { WebSocket } from "ws";
import { createClassroom, phonesFirst } from "./classroom.ts";

let a: Server, b: Server, sockets: WebSocket[] = [];
const port = (s: Server) => (s.address() as AddressInfo).port;
const listen = (s: Server) => new Promise<void>(done => s.listen(0, "127.0.0.1", done));
beforeEach(async () => {
  [a, b, sockets] = [createServer(), createServer(), []];
  const room = createClassroom(cookie => cookie === "teacher=good", token => ({ ali4: { id: "p1", roll: "401", name: "Ali", level: "Class 4" }, sara5: { id: "p2", roll: "501", name: "Sara", level: "Class 5" } } as Record<string, any>)[token] ?? null, level => level ? [{ id: "s1", means: `sign of ${level}` } as any] : []);
  room.attachTeacher(a);
  room.attachStudents(b);
  await Promise.all([listen(a), listen(b)]);
});
afterEach(() => { sockets.forEach(s => s.terminate()); a.close(); b.close(); });

// A connection that remembers every message, and can wait for one.
async function client(url: string, headers = {}) {
  const ws = new WebSocket(url, { headers });
  sockets.push(ws);
  const got: any[] = [], waits: (() => void)[] = [];
  ws.on("message", m => { got.push(JSON.parse(String(m))); waits.splice(0).forEach(f => f()); });
  await new Promise((yes, no) => { ws.on("open", yes); ws.on("error", no); });
  const until = async (f: (m: any) => boolean): Promise<any> => { for (;;) { const m = got.findLast(f); if (m) return m; await new Promise<void>(r => waits.push(r)); } };
  return { got, until, send: (m: unknown) => ws.send(JSON.stringify(m)), close: () => ws.close() };
}
const teacherAt = (headers = {}) => client(`ws://127.0.0.1:${port(a)}/ws/teacher`, { cookie: "teacher=good", origin: `http://127.0.0.1:${port(a)}`, ...headers });
const student = () => client(`ws://127.0.0.1:${port(b)}/ws`);
const pause = () => new Promise(r => setTimeout(r, 60));
async function classWith(...names: string[]) {
  const t = await teacherAt();
  t.send({ t: "start" });
  const { code } = (await t.until(m => m.info)).info;
  const all = [];
  for (const name of names) {
    const s = await student();
    s.send({ t: "join", code, name });
    const { token } = await s.until(m => m.status === "waiting");
    const { id } = (await t.until(m => m.info?.students.some((x: any) => x.name === name))).info.students.find((x: any) => x.name === name);
    all.push({ ...s, id, token });
  }
  return { t, code, all };
}

test("the teacher's side needs a sign in, and the same website", async () => {
  await expect(teacherAt({ cookie: "teacher=bad" })).rejects.toThrow("401");
  await expect(teacherAt({ origin: "http://evil.example" })).rejects.toThrow("401");
});

test("live text is restricted to admitted students and cannot be injected by student clients", async () => {
  const { t, all: [ali, sara] } = await classWith("Ali", "Sara");
  t.send({ t: "admit", id: ali.id });
  await ali.until(m => m.status === "in");
  const update = { run: "lecture1", offset: 0, lines: ["پانی"], preview: "بادل", status: "listening" };
  t.send({ t: "captions", id: sara.id, update });
  ali.send({ t: "captions", id: ali.id, update: { ...update, preview: "forged" } });
  t.send({ t: "captions", id: ali.id, update });
  expect(await ali.until(m => m.t === "captions")).toEqual({ t: "captions", update });
  await pause();
  expect(sara.got.some(m => m.t === "captions")).toBe(false);
  expect(t.got.some(m => m.msg?.t === "captions")).toBe(false);
});

test("a student's server has no teacher door", async () => {
  await expect(client(`ws://127.0.0.1:${port(b)}/ws/teacher`, { cookie: "teacher=good" })).rejects.toThrow();
});

test("a wrong code is refused, and the right code only gets a student into the waiting list", async () => {
  const { t, code, all: [ali] } = await classWith("Ali");
  const wrong = await student();
  wrong.send({ t: "join", code: code === "1111" ? "2222" : "1111", name: "X" });
  await wrong.until(m => m.status === "wrong_code");
  // Before the teacher lets Ali in, he sees nothing and nothing he sends arrives.
  t.send({ t: "board", id: ali.id, state: { view: "blank", showLabels: true } });
  ali.send({ t: "hello" });
  await pause();
  expect(ali.got.some(m => m.t === "state")).toBe(false);
  expect(t.got.some(m => m.t === "from")).toBe(false);
});

test("a board goes only to the student it is for, and a student cannot act as the teacher", async () => {
  const { t, all: [ali, sara] } = await classWith("Ali", "Sara");
  t.send({ t: "admit", id: ali.id });
  t.send({ t: "admit", id: sara.id });
  await Promise.all([ali.until(m => m.status === "in"), sara.until(m => m.status === "in")]);
  t.send({ t: "board", id: ali.id, state: { view: "question", showLabels: true } });
  await ali.until(m => m.t === "state");
  sara.send({ t: "admit", id: ali.id });
  sara.send({ t: "end" });
  sara.send({ t: "key", key: "Enter" });
  sara.send({ t: "answer", questionId: "q", choice: "sun", id: ali.id });
  const ask = { t: "ask", meaning: "question", input: "button" };
  sara.send({ ...ask, text: "x".repeat(201) }); // too long: it is not passed on
  const from = await t.until(m => m.t === "from");
  expect(from).toEqual({ t: "from", id: sara.id, msg: { t: "answer", questionId: "q", choice: "sun" } }); // the server says who it is
  expect(sara.got.some(m => m.t === "state")).toBe(false);
  expect(t.got.filter(m => m.t === "from")).toHaveLength(1);
  sara.send({ ...ask, text: " پانی اوپر کیوں جاتا ہے؟ " });
  await t.until(m => m.msg?.text === "پانی اوپر کیوں جاتا ہے؟"); // a question in her own words reaches the teacher
});

test("a refresh keeps the place, and a removed student is out", async () => {
  const { t, all: [ali] } = await classWith("Ali");
  t.send({ t: "admit", id: ali.id });
  await ali.until(m => m.status === "in");
  ali.close();
  await t.until(m => m.info?.students[0]?.online === false);
  const again = await student();
  again.send({ t: "rejoin", token: ali.token });
  await again.until(m => m.status === "in");
  t.send({ t: "remove", id: ali.id });
  await again.until(m => m.status === "out");
  const third = await student();
  third.send({ t: "rejoin", token: ali.token });
  await third.until(m => m.status === "out");
});

test("a student with an account needs the class PIN and the teacher, only for a lesson of their own class, and has one screen at a time", async () => {
  const t = await teacherAt();
  t.send({ t: "start", about: { title: "پانی", level: "Class 4" } });
  const { code } = (await t.until(m => m.info)).info;
  const enter = async (token: string, code?: string) => { const s = await student(); s.send({ t: "enter", token, code }); return s; };
  await (await enter("ali4")).until(m => m.status === "out"); // no PIN, and no place yet
  await (await enter("ali4", code === "1111" ? "2222" : "1111")).until(m => m.status === "wrong_code");
  await (await enter("sara5", code)).until(m => m.status === "other_class");
  await (await enter("made-up", code)).until(m => m.status === "out");
  const ali = await enter("ali4", code);
  await ali.until(m => m.status === "waiting");
  expect((await t.until(m => m.info?.students.length)).info.students).toEqual([{ id: "p1", name: "Ali", roll: "401", status: "waiting", online: true }]); // the teacher sees who it is
  t.send({ t: "board", id: "p1", state: { view: "blank", showLabels: true } });
  await pause();
  expect(ali.got.some(m => m.t === "state")).toBe(false);
  t.send({ t: "admit", id: "p1" });
  await ali.until(m => m.status === "in");
  t.send({ t: "board", id: "p1", state: { view: "blank", showLabels: true } });
  await ali.until(m => m.t === "state");
  const phone = await enter("ali4"); // a refresh, or the same student on another device: the place is kept
  await phone.until(m => m.status === "in");
  expect((await t.until(m => m.info?.students.length)).info.students).toMatchObject([{ id: "p1", name: "Ali", status: "in", online: true }]);
  t.send({ t: "end" });
  await phone.until(m => m.status === "ended");
});

test("a student the teacher removed must ask again", async () => {
  const t = await teacherAt();
  t.send({ t: "start" });
  const { code } = (await t.until(m => m.info)).info;
  const s = await student();
  s.send({ t: "enter", token: "ali4", code });
  await s.until(m => m.status === "waiting");
  t.send({ t: "admit", id: "p1" });
  await s.until(m => m.status === "in");
  t.send({ t: "remove", id: "p1" });
  await s.until(m => m.status === "out");
  const again = await student();
  again.send({ t: "enter", token: "ali4" });
  await again.until(m => m.status === "out");
  const asks = await student();
  asks.send({ t: "enter", token: "ali4", code });
  await asks.until(m => m.status === "waiting");
});

test("the QR code holds the address a phone can reach, not one of a virtual machine or a VPN", () => {
  const all = ["26.122.62.246", "172.22.16.1", "192.168.56.1", "192.168.1.4"]; // a real laptop: VPN, WSL, a virtual machine, Wi-Fi
  expect(phonesFirst(all, "192.168.1.4")[0]).toBe("192.168.1.4");
  expect(phonesFirst(["10.0.0.7", ...all], "10.0.0.7")[0]).toBe("10.0.0.7");           // a school network
  expect(phonesFirst([...all, "192.168.137.1"], "192.168.1.4")[0]).toBe("192.168.137.1"); // this laptop's own hotspot
  expect(phonesFirst(all, "").slice(2)).toEqual(["26.122.62.246", "172.22.16.1"]);        // on no network: as before
});

test("the class's own signs go to a student only after the teacher let them in", async () => {
  const t = await teacherAt();
  t.send({ t: "start", about: { title: "پانی", subject: "Science", level: "Class 4" } });
  const { code } = (await t.until(m => m.info)).info;
  const ali = await student();
  ali.send({ t: "enter", token: "ali4", code });
  await ali.until(m => m.status === "waiting");
  await pause();
  expect(ali.got.some(m => m.t === "signs")).toBe(false);
  t.send({ t: "admit", id: "p1" });
  expect(await ali.until(m => m.t === "signs")).toEqual({ t: "signs", signs: [{ id: "s1", means: "sign of Class 4" }] });
});
