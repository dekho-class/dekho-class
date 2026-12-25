import { randomBytes, randomInt } from "node:crypto";
import { createSocket } from "node:dgram";
import type { IncomingMessage, Server } from "node:http";
import { networkInterfaces } from "node:os";
import QR from "qrcode";
import { WebSocketServer, type WebSocket } from "ws";
import type { Live, Pupil, Sign } from "../src/shared/school.ts";
import { FromStudent, FromTeacher, Join, STUDENT_PORT, type ClassInfo, type Student, type ToStudent, type ToTeacher } from "../src/shared/classroom.ts";

// One class at a time, kept in memory only. Names are never written to disk and never sent to the AI.
type Member = Student & { token: string; ws: WebSocket | null };
type Room = { code: string; members: Map<string, Member>; about?: Live };
const MAX_STUDENTS = 40;
const WRONG_PER_MINUTE = 30;

// A laptop can have several addresses: Wi-Fi, a VPN, virtual machines. All of them are shown, and the QR code holds the
// first. So the one that a phone can reach comes first: this laptop's own Windows hotspot (always 192.168.137.1), then
// the network that this laptop itself is on.
export const phonesFirst = (all: string[], main: string) => {
  const rank = (a: string) => (a === "192.168.137.1" ? 0 : a === main ? 1 : a.startsWith("192.168.") ? 2 : 3);
  return [...all].sort((a, b) => rank(a) - rank(b));
};
// The address this laptop would use to reach another network. Nothing is sent: the system only looks up the way.
const mainAddress = () => new Promise<string>(done => {
  const s = createSocket("udp4");
  s.connect(9, "192.0.2.1", () => { let a = ""; try { a = s.address().address; } catch { /* on no network */ } s.close(); done(a); });
});
const addresses = async () => phonesFirst(Object.values(networkInterfaces()).flat()
  .filter(a => a && a.family === "IPv4" && !a.internal && !a.address.startsWith("169.254.")).map(a => a!.address), await mainAddress());

export function createClassroom(isTeacher: (cookie?: string) => boolean, pupilOf: (token: string) => Pupil | null = () => null, signsOf: (level?: string) => Sign[] = () => []) {
  let room: Room | null = null;
  let teacher: WebSocket | null = null;
  let wrong: number[] = [];
  const send = (ws: WebSocket | null, m: ToStudent | ToTeacher) => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
  const status = (m: Member) => send(m.ws, { t: "status", status: m.status, token: m.token, teacherHere: !!teacher });
  // The class's own signs go to a student once, when they are in. Only the teacher's laptop has a camera for them.
  const signs = (m: Member) => { if (m.status === "in") send(m.ws, { t: "signs", signs: signsOf(room?.about?.level) }); };

  async function tellTeacher() {
    if (!room) return send(teacher, { t: "class", info: null });
    const { code, members } = room;
    const links = (await addresses()).map(a => `http://${a}:${STUDENT_PORT}/student`);
    const qr = links[0] ? await QR.toString(`${links[0]}?code=${code}`, { type: "svg", margin: 1 }) : "";
    if (room?.code !== code) return; // the class changed while the QR code was drawn
    const students = [...members.values()].map(({ id, name, roll, status, online }) => ({ id, name, ...(roll ? { roll } : {}), status, online }));
    send(teacher, { t: "class", info: { code, links, qr, students } satisfies ClassInfo });
  }
  function out(m: Member, why: "out" | "ended" = "out") {
    room?.members.delete(m.id);
    send(m.ws, { t: "status", status: why, teacherHere: !!teacher });
    m.ws?.close();
    m.ws = null;
  }
  function end() {
    if (room) for (const m of [...room.members.values()]) out(m, "ended");
    room = null;
    tellTeacher();
  }

  function onTeacher(ws: WebSocket) {
    teacher?.close(4000, "opened in another window"); // the newest teacher window runs the class
    teacher = ws;
    tellTeacher();
    room?.members.forEach(status);
    ws.on("message", raw => {
      if (ws !== teacher) return;
      const got = FromTeacher.safeParse(json(raw));
      if (!got.success) return;
      const m = got.data;
      if (m.t === "start" && !room) room = { code: String(randomInt(1000, 10000)), members: new Map(), about: m.about };
      if (m.t === "end") return end();
      const who = "id" in m ? room?.members.get(m.id) : undefined;
      if (m.t === "captions") {
        if (who?.status === "in") send(who.ws, { t: "captions", update: m.update });
        return;
      }
      if (m.t === "board") { if (who?.status === "in") send(who.ws, { t: "state", state: m.state }); return; } // never before the teacher lets them in
      if (m.t === "admit" && who) { who.status = "in"; status(who); signs(who); }
      if (m.t === "remove" && who) out(who);
      tellTeacher();
    });
    ws.on("close", () => { if (ws === teacher) { teacher = null; room?.members.forEach(status); } });
  }

  function onStudent(ws: WebSocket) {
    let me: Member | null = null;
    const refuse = (s: "wrong_code" | "too_many" | "out" | "other_class") => send(ws, { t: "status", status: s, teacherHere: !!teacher });
    // The class PIN, or the reason why not. Guessing is slowed down for everybody together.
    const pin = (code: string, had = false) => {
      const now = Date.now();
      wrong = wrong.filter(t => now - t < 60_000);
      if (wrong.length >= WRONG_PER_MINUTE || (!had && room && room.members.size >= MAX_STUDENTS)) return "too_many" as const;
      if (room && code === room.code) return null;
      wrong.push(now);
      return "wrong_code" as const;
    };
    ws.on("message", raw => {
      const data = json(raw);
      if (!me) {
        const got = Join.safeParse(data);
        if (!got.success) return;
        if (got.data.t === "rejoin") {
          const { token } = got.data;
          me = [...(room?.members.values() ?? [])].find(m => m.token === token) ?? null;
          if (!me) return refuse("out");
          const old = me.ws;
          me.ws = null;
          old?.close(4000);
        } else if (got.data.t === "enter") {
          const p = pupilOf(got.data.token), { code, token } = got.data;
          if (!p) return refuse("out");
          const had = room?.members.get(p.id); // let in already, or waiting: a refresh or another device keeps the place
          if (code === undefined && !had) return refuse("out");
          const no = code === undefined ? null : pin(code, !!had);
          if (no) return refuse(no);
          if (!had && room!.about?.level && room!.about.level !== p.level) return refuse("other_class");
          const old = had?.ws; // the newest screen of a student is the one that counts
          me = { id: p.id, name: p.name, roll: p.roll, status: had?.status ?? "waiting", online: true, token, ws: null };
          room!.members.set(me.id, me);
          old?.close(4000);
        } else {
          const no = pin(got.data.code);
          if (no) return refuse(no);
          me = { id: randomBytes(6).toString("hex"), name: got.data.name || `Student ${room!.members.size + 1}`, status: "waiting", online: true, token: randomBytes(24).toString("base64url"), ws: null };
          room!.members.set(me.id, me);
        }
        me.ws = ws;
        me.online = true;
        status(me);
        signs(me);
        tellTeacher();
        return;
      }
      if (me.ws !== ws || me.status !== "in" || !room?.members.has(me.id)) return;
      const got = FromStudent.safeParse(data);
      if (got.success) send(teacher, { t: "from", id: me.id, msg: got.data });
    });
    ws.on("close", () => { if (me?.ws === ws) { me.ws = null; me.online = false; tellTeacher(); } });
  }

  // Two doors: /ws/teacher on the teacher's own server, /ws on the students' server. Neither accepts the other's messages.
  function open(server: Server, path: string, allowed: (req: IncomingMessage) => boolean, use: (ws: WebSocket) => void, maxPayload: number) {
    const wss = new WebSocketServer({ noServer: true, maxPayload });
    server.on("upgrade", (req, socket, head) => {
      if ((req.url ?? "").split("?")[0] !== path) { socket.destroy(); return; }
      if (!allowed(req)) { socket.end("HTTP/1.1 401 Unauthorized\r\n\r\n"); return; }
      wss.handleUpgrade(req, socket, head, ws => {
        ws.on("error", () => ws.terminate());
        let alive = true; // a phone that sleeps or leaves the Wi-Fi does not say goodbye
        ws.on("pong", () => { alive = true; });
        const beat = setInterval(() => { if (!alive) return ws.terminate(); alive = false; ws.ping(); }, 8000);
        ws.on("close", () => clearInterval(beat));
        use(ws);
      });
    });
  }
  const sameSite = (req: IncomingMessage) => { try { return new URL(req.headers.origin ?? "").host === req.headers.host; } catch { return false; } };
  return {
    end,
    // The lesson a student of this level can join now.
    live: (level: string): Live | null => (room && (!room.about?.level || room.about.level === level) ? room.about ?? { title: "" } : null),
    attachTeacher: (s: Server) => open(s, "/ws/teacher", req => sameSite(req) && isTeacher(req.headers.cookie), onTeacher, 8_000_000),
    attachStudents: (s: Server) => open(s, "/ws", () => true, onStudent, 4000),
  };
}
const json = (raw: unknown): unknown => { try { return JSON.parse(String(raw)); } catch { return null; } };
