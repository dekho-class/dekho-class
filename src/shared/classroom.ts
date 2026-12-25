import { z } from "zod";
import type { BoardState } from "./messages";
import type { Sign } from "./school.ts";
import { Captions } from "./captions.ts";

// A class: students open the board on their own devices. Everything runs on the teacher's laptop.
// The teacher window still owns all state. The server only checks who may talk to whom and passes messages on.

// What a student's device may send. The server adds who sent it, so a student cannot speak for another one.
const short = z.string().max(80);
export const FromStudent = z.discriminatedUnion("t", [
  z.object({ t: z.literal("hello") }),
  z.object({ t: z.literal("tap"), itemId: short }),
  z.object({ t: z.literal("go"), dir: z.union([z.literal(-1), z.literal(1)]) }),
  z.object({ t: z.literal("ask"), meaning: z.enum(["dont_understand", "question"]), input: z.enum(["button", "sign"]), text: z.string().trim().max(200).optional(), words: z.string().trim().max(600).optional() }), // text: a question in the student's own words. words: what they marked in the live captions
  z.object({ t: z.literal("turn"), to: z.enum(["back", "next", "go", "again"]) }),
  z.object({ t: z.literal("answer"), questionId: short, choice: short }),
]);
export type FromStudent = z.infer<typeof FromStudent>;
export const Join = z.discriminatedUnion("t", [
  z.object({ t: z.literal("join"), code: z.string().max(10), name: z.string().trim().max(30) }),
  z.object({ t: z.literal("rejoin"), token: z.string().max(80) }), // after a refresh or a lost connection
  // A student with an account asks to join with the class PIN, and waits for the teacher. With no PIN: back to a place they have already.
  z.object({ t: z.literal("enter"), token: z.string().max(80), code: z.string().max(10).optional() }),
]);
export type Join = z.infer<typeof Join>;
export type JoinStatus = "wrong_code" | "too_many" | "waiting" | "in" | "out" | "other_class" | "ended"; // out: the teacher said no, or removed them. ended: the lesson is over
export type ToStudent =
  | { t: "captions"; update: Captions }
  | { t: "status"; status: JoinStatus; token?: string; teacherHere: boolean }
  | { t: "signs"; signs: Sign[] }      // the class's own signs, once a student is in
  | { t: "state"; state: BoardState };

export type Student = { id: string; name: string; roll?: string; status: "waiting" | "in"; online: boolean };
export type ClassInfo = { code: string; links: string[]; qr: string; students: Student[] };
export const FromTeacher = z.discriminatedUnion("t", [
  z.object({ t: z.literal("captions"), id: short, update: Captions }),
  z.object({ t: z.literal("start"), about: z.object({ title: z.string().max(200), subject: short.optional(), level: short.optional() }).optional() }),
  z.object({ t: z.literal("end") }),
  z.object({ t: z.literal("admit"), id: short }),
  z.object({ t: z.literal("remove"), id: short }),
  z.object({ t: z.literal("board"), id: short, state: z.custom<BoardState>(v => typeof v === "object" && v !== null) }),
]);
export type FromTeacher = z.infer<typeof FromTeacher>;
export type ToTeacher = { t: "class"; info: ClassInfo | null } | { t: "from"; id: string; msg: FromStudent };
export type Account = { hasAccount: boolean; name: string | null; signedIn: boolean };
export const STUDENT_PORT = 3001;
