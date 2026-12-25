import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Router, type Request } from "express";
import { z } from "zod";
import type { Account } from "../src/shared/classroom.ts";

// One teacher account for this laptop. The password itself is never saved, only a salted hash.
// Forgotten password: delete server/.data/teacher.json and make a new account. Lessons are not touched.
const FILE = "server/.data/teacher.json";
type Saved = { name: string; salt: string; hash: string };
const read = (): Saved | null => { try { return JSON.parse(readFileSync(FILE, "utf8")); } catch { return null; } };
const hashOf = (password: string, salt: string) => scryptSync(password, salt, 32);
const signedIn = new Set<string>(); // forgotten when the server stops: sign in again

const tokenOf = (cookie = "") => /(?:^|;\s*)teacher=([\w-]+)/.exec(cookie)?.[1] ?? "";
export const isTeacher = (cookie?: string) => signedIn.has(tokenOf(cookie));

export function accountRoutes(onSignOut: () => void) {
  const r = Router();
  const info = (req: Request): Account => { const a = read(), ok = isTeacher(req.headers.cookie); return { hasAccount: !!a, name: a?.name ?? null, signedIn: ok && !!a }; }; // the name is shown before signing in too: this page opens on this laptop only
  const Form = z.object({ name: z.string().trim().max(40).default(""), password: z.string().max(200) });
  const letIn = (res: { cookie: Function }) => {
    const token = randomBytes(24).toString("base64url");
    signedIn.add(token);
    res.cookie("teacher", token, { httpOnly: true, sameSite: "strict" });
  };

  r.get("/", (req, res) => { res.json(info(req)); });
  r.post("/create", (req, res) => {
    const f = Form.safeParse(req.body);
    if (read()) { res.status(409).json({ error: "This laptop already has a teacher account. Sign in." }); return; }
    if (!f.success || !f.data.name || f.data.password.length < 6) { res.status(400).json({ error: "Type a name, and a password of 6 characters or more." }); return; }
    const salt = randomBytes(16).toString("hex");
    mkdirSync("server/.data", { recursive: true });
    writeFileSync(FILE, JSON.stringify({ name: f.data.name, salt, hash: hashOf(f.data.password, salt).toString("hex") } satisfies Saved), { mode: 0o600 });
    letIn(res);
    res.json({ hasAccount: true, name: f.data.name, signedIn: true } satisfies Account);
  });
  r.post("/sign-in", async (req, res) => {
    const f = Form.safeParse(req.body), a = read();
    if (!a || !f.success || !timingSafeEqual(hashOf(f.data.password, a.salt), Buffer.from(a.hash, "hex"))) {
      await new Promise(done => setTimeout(done, 700)); // makes guessing slow
      res.status(401).json({ error: "That password is not right." });
      return;
    }
    letIn(res);
    res.json({ hasAccount: true, name: a.name, signedIn: true } satisfies Account);
  });
  r.post("/sign-out", (req, res) => {
    if (isTeacher(req.headers.cookie)) { signedIn.delete(tokenOf(req.headers.cookie)); onSignOut(); }
    res.clearCookie("teacher").json({ ok: true });
  });
  return r;
}
