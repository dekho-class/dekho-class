import { useSyncExternalStore } from "react";
import type { Account, ClassInfo, FromStudent, FromTeacher, ToTeacher } from "../shared/classroom";
import type { BoardState } from "../shared/messages";

// The teacher window's connection to the class: sign in, students' devices, and what each of them is shown.
// None of this is needed for the one-laptop app.
export type Room = {
  account: Account | null;          // null: not known yet, or the server is not running
  link: "off" | "on" | "elsewhere"; // elsewhere: another teacher window runs the class
  info: ClassInfo | null;
  error: string | null;
};
let room: Room = { account: null, link: "off", info: null, error: null };
const subs = new Set<() => void>();
export const roomState = () => room;
const put = (patch: Partial<Room>) => { room = { ...room, ...patch }; subs.forEach(f => f()); };
export const useRoom = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, roomState);

let ws: WebSocket | undefined;
let onFrom: (who: string, m: FromStudent) => void = () => {};
let onChange = () => {};
const last = new Map<string, string>(); // the board each student has now, so that only changes are sent
export const tellRoom = (m: FromTeacher) => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
export function sendBoard(id: string, state: BoardState) {
  const text = JSON.stringify(state);
  if (last.get(id) === text || ws?.readyState !== 1) return;
  last.set(id, text);
  tellRoom({ t: "board", id, state });
}

export function connect() {
  if (ws && ws.readyState < 2) return;
  const mine = (ws = new WebSocket(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws/teacher`));
  mine.onopen = () => { last.clear(); put({ link: "on" }); };
  mine.onmessage = e => {
    const m: ToTeacher = JSON.parse(e.data);
    if (m.t === "class") { put({ info: m.info }); onChange(); }
    if (m.t === "from") { if (m.msg.t === "hello") last.delete(m.id); onFrom(m.id, m.msg); }
  };
  mine.onclose = e => {
    if (ws !== mine) return;
    put({ link: e.code === 4000 ? "elsewhere" : "off", ...(e.code === 4000 ? { info: null } : {}) });
    if (e.code !== 4000 && room.account?.signedIn) setTimeout(whoAmI, 1500); // the server may have restarted
  };
}

async function whoAmI() {
  try {
    const account: Account = await (await fetch("/api/teacher")).json();
    put({ account, ...(account.signedIn ? {} : { info: null }) });
    if (account.signedIn) connect(); else onChange();
  } catch { setTimeout(whoAmI, 3000); }
}
export function openRoom(from: typeof onFrom, change: typeof onChange) { onFrom = from; onChange = change; whoAmI(); }

export async function account(what: "create" | "sign-in" | "sign-out", body: { name?: string; password?: string } = {}) {
  try {
    const r = await fetch(`/api/teacher/${what}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const got = await r.json();
    if (!r.ok) return put({ error: got.error });
    put({ error: null });
    if (what === "create") localStorage.removeItem("dekho-lecture"); // a new start: no lesson of an earlier account is still going on
    if (what === "sign-out") { put({ account: null, info: null }); ws?.close(); onChange(); }
    await whoAmI();
  } catch { put({ error: "The server is not running." }); }
}
