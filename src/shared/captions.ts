import { z } from "zod";

// A small update contains only changed text. A board asking for hello gets
// the published history from offset zero. No teacher-only record crosses here.
export const Captions = z.object({
  run: z.string().max(80), offset: z.number().int().nonnegative(),
  lines: z.array(z.string()), preview: z.string(), status: z.enum(["listening", "paused", "gap"]),
});
export type Captions = z.infer<typeof Captions>;

export function applyCaptions(previous: Captions | undefined, update: Captions): Captions | undefined {
  if (update.offset === 0) return update;
  if (previous?.run !== update.run || previous.lines.length !== update.offset) return undefined;
  return { ...update, lines: update.lines.length ? previous.lines.concat(update.lines) : previous.lines };
}

export function captionFeed() {
  let run = crypto.randomUUID();
  let lines: string[] = [], preview = "";
  let status: Captions["status"] = "paused";
  const since = (offset: number): Captions => ({ run, lines: lines.slice(offset), offset, preview, status });
  return {
    snapshot: () => since(0),
    clear() {
      run = crypto.randomUUID();
      lines = [];
      preview = "";
      status = "paused";
      return since(0);
    },
    push(final: string[], pending: string, next: Captions["status"]) {
      if (!final.length && preview === pending && status === next) return;
      const offset = lines.length;
      lines.push(...final);
      preview = pending;
      status = next;
      return since(offset);
    },
  };
}
