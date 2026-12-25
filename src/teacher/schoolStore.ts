import { useSyncExternalStore } from "react";
import type { School } from "../shared/school";
import type { NotesSnapshot } from "./notesSnapshot";

// The teacher's classes, students and taught lessons, as the server on this laptop has them.
let school: School | null = null;
const subs = new Set<() => void>();
const get = () => school;
export const useSchool = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f); }; }, get);

async function call(path: string, method = "GET", body?: unknown) {
  let r: Response;
  try { r = await fetch(`/api/school${path}`, { method, ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}) }); }
  catch { throw new Error("The Dekho Class server is not running on this laptop."); }
  const got = await r.json();
  if (!r.ok) throw new Error(got.error);
  return got;
}
// Every change answers with the whole school. Returns the reason when it did not work.
export async function change(path = "", method = "GET", body?: unknown): Promise<string | null> {
  try { school = await call(path, method, body); subs.forEach(f => f()); return null; }
  catch (e) { return e instanceof Error ? e.message : String(e); }
}
export const notesOf = (id: string): Promise<NotesSnapshot> => call(`/lesson/${id}`);
