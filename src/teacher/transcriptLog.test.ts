import { expect, test, vi } from "vitest";
import { createTranscriptLog } from "./transcriptLog";
import { applyCaptions, captionFeed } from "../shared/captions";
import type { Recording } from "../store/transcripts";

test("refresh restores only finalized speech with original order and a stopped preview", async () => {
  let disk: Recording | null = null;
  const read = async () => disk;
  const write = vi.fn(async ({ lines, lessonId, lectureId }: Recording) => { disk = structuredClone({ lines, lessonId, lectureId }); });
  const log = createTranscriptLog(read, write);
  await log.open("live");
  log.receive([], "unfinished");
  expect(write).not.toHaveBeenCalled();
  log.receive(["one", "one"], "unfinished");
  log.receive(["three"], "more");
  await log.flush();
  expect(write.mock.calls).toHaveLength(2);
  const restored = createTranscriptLog(read, write);
  await restored.open("live");
  expect(restored.get()).toMatchObject({ restored: 3, preview: "", status: "saved", lectureId: log.get().lectureId });
  expect(restored.get().lines.map(x => [x.seq, x.text])).toEqual([[0,"one"],[1,"one"],[2,"three"]]);
  await restored.open("live", true);
  await restored.flush();
  expect(restored.get().lines).toEqual([]);
  expect(restored.get().lectureId).not.toBe(log.get().lectureId);
});

test("a failed storage write retains text, surfaces a warning and retries the unsaved range", async () => {
  const write = vi.fn().mockRejectedValueOnce(new Error("quota")).mockResolvedValue(undefined);
  const log = createTranscriptLog(async () => null, write);
  await log.open("live");
  log.receive(["first"], "");
  await log.flush();
  expect(log.get().status).toBe("failed");
  expect(log.get().lines[0].text).toBe("first");
  log.receive(["next"], "");
  await log.flush();
  expect(write.mock.calls[1][1]).toBe(0);
  expect(write.mock.calls[1][0].lines).toHaveLength(2);
  expect(log.get().status).toBe("saved");
});

test("caption updates replace guesses, detect gaps and reset at a lecture boundary", () => {
  const feed = captionFeed();
  let view = applyCaptions(undefined, feed.push(["one"], "tw", "listening")!);
  const second = feed.push(["two"], "thr", "listening")!;
  expect(second.lines).toEqual(["two"]);
  view = applyCaptions(view, second);
  expect(view?.lines).toEqual(["one","two"]);
  const next = feed.push([], "three", "listening")!;
  expect(applyCaptions(undefined, next)).toBeUndefined();
  expect(applyCaptions(view, next)).toMatchObject({ lines: ["one","two"], preview: "three" });
  expect(applyCaptions(view, feed.clear())).toMatchObject({ lines: [], preview: "" });
});
