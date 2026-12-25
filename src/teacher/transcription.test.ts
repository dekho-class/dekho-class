import { afterEach, expect, test, vi } from "vitest";
import { collectSpeech, microphone } from "./transcription";

const interim = (transcript: string) => ({ isFinal: false, 0: { transcript } });
const final = (text: string) => ({ ...interim(text), isFinal: true });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

test("interim revisions replace words, multiple finals survive, and repeated events don't duplicate lines", () => {
  const receive = collectSpeech(t => t);
  expect(receive({ results: [interim("آج"), interim("ہم")] }).preview).toBe("آج ہم");
  expect(receive({ resultIndex: 1, results: [interim("آج"), interim("پانی")] }).preview).toBe("آج پانی");
  expect(receive({ resultIndex: 1, results: [interim("آج")] }).preview).toBe("آج");
  const results = [final("پانی"), final("پانی"), interim("12")];
  expect(receive({ results })).toEqual({ final: ["پانی", "پانی"], preview: "12" });
  expect(receive({ results })).toEqual({ final: [], preview: "12" });
  expect(receive({ resultIndex: 2, results: [...results.slice(0, 2), final("12")] })).toEqual({ final: ["12"], preview: "" });
});

test("stop drains the final result once, and stale results cannot cross a restart", () => {
  vi.useFakeTimers();
  let r: any;
  vi.stubGlobal("window", { webkitSpeechRecognition: class { constructor(){ r = this; } start() {} stop() {} } });
  const received: string[] = [];
  const mic = microphone({ language: () => "ur-PK", filter: t => t, status: vi.fn(), words: lines => received.push(...lines) });
  mic.start();
  expect(r).toMatchObject({ lang: "ur-PK", continuous: true, interimResults: true });
  const old = r;
  mic.stop();
  old.onresult({ results: [final("last")] });
  old.onend();
  mic.start();
  old.onresult({ results: [final("last"), final("late")] });
  r.onresult({ results: [final("new")] });
  mic.cancel();
  r.onresult({ results: [final("new"), final("late")] });
  expect(received).toEqual(["last", "new"]);
});

test("start errors leave the microphone off and show the keyboard fallback", () => {
  const status = vi.fn();
  const mic = microphone({ language: () => "ur-PK", filter: t => t, status, words: vi.fn() });
  vi.stubGlobal("window", {});
  mic.start();
  expect(status).toHaveBeenLastCalledWith(false, expect.stringContaining("typed box"));
  vi.stubGlobal("window", { SpeechRecognition: class { start() { throw new Error("denied"); } } });
  mic.start();
  expect(status).toHaveBeenLastCalledWith(false, expect.stringContaining("access"));
});
