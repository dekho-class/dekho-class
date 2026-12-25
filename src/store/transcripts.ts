import { z } from "zod";
import { db } from "./db";

const Line = z.object({
  seq: z.number().int().nonnegative(), text: z.string().min(1), capturedAt: z.number(),
});
export type TranscriptLine = z.infer<typeof Line>;
export type Recording = { lessonId: string; lectureId: string; lines: TranscriptLine[] };
const range = (id: string) => IDBKeyRange.bound([id, 0], [id, Number.MAX_SAFE_INTEGER]);

// The latest transcript for each lesson survives refresh. Only final words
// are stored here. No audio, interim guesses, identities or diagram jobs.
export async function readRecording(lessonId: string): Promise<Recording | null> {
  const tx = (await db()).transaction(["lectures", "segments"]);
  const meta = await tx.objectStore("lectures").get(lessonId);
  if (!meta) return null;
  const lectureId = z.string().parse(meta.lectureId);
  const rows = await tx.objectStore("segments").getAll(range(lectureId));
  return { lessonId, lectureId, lines: Line.array().parse(rows) };
}

// A stale teacher tab must never be able to replace another run's transcript.
export async function writeRecording(r: Recording, from: number, replace = false) {
  const tx = (await db()).transaction(["lectures", "segments"], "readwrite");
  const lectures = tx.objectStore("lectures"), segments = tx.objectStore("segments");
  const { lessonId, lectureId } = r;
  const previous = await lectures.get(lessonId);
  if (previous && !replace && (previous.lectureId !== lectureId || previous.count !== from)) {
    await tx.done;
    throw new Error("This transcript changed in another window.");
  }
  const writes = [];
  if (replace && previous) writes.push(segments.delete(range(previous.lectureId)));
  writes.push(lectures.put({ lessonId, lectureId, count: r.lines.length }));
  for (const line of r.lines.slice(previous && !replace ? from : 0)) {
    writes.push(segments.put({ ...line, lectureId }));
  }
  await Promise.all([...writes, tx.done]);
}
