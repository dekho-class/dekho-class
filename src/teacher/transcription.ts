// One result index identifies a phrase within a recognition run. An interim
// hypothesis may change or disappear. Two different indices may say the same thing.
type Result = { isFinal: boolean; 0: { transcript: string } };
type SpeechEvent = { resultIndex?: number; results: ArrayLike<Result> };
type Recognizer = {
  lang: string; continuous: boolean; interimResults: boolean;
  start(): void; stop(): void; abort?(): void;
  onresult: (e: SpeechEvent) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
};
type Recognition = new () => Recognizer;
type SpeechWindow = Window & { SpeechRecognition?: Recognition; webkitSpeechRecognition?: Recognition };

export function collectSpeech(filter: (text: string) => string) {
  let next = 0;
  const interim: string[] = [];
  return ({ results, resultIndex = 0 }: SpeechEvent) => {
    // Some implementations deliver a standalone batch without resultIndex.
    if (resultIndex === 0 && results.length < next) next = 0;
    const final: string[] = [];
    interim.length = results.length;
    for (let i = Math.max(next, resultIndex); i < results.length; i++) {
      const text = filter(results[i][0].transcript).trim();
      if (results[i].isFinal) {
        next = i + 1;
        if (text) final.push(text);
      } else interim[i] = text;
    }
    return { final, preview: interim.slice(next).filter(Boolean).join(" ") };
  };
}

type Callbacks = {
  language: () => string; // asked at each start: the teacher may have changed it
  filter: (text: string) => string;
  words: (final: string[], preview: string) => void;
  status: (listening: boolean, note: string | null) => void;
};

export function microphone({ language, filter, words, status }: Callbacks) {
  let current: Recognizer | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let listening = false;
  let lost = false;
  let lastNote: string | null = null;
  function notify(active: boolean, note: string | null) {
    if (listening === active && note === lastNote) return;
    listening = active;
    lastNote = note;
    status(active, note);
  }

  function run() {
    const w = window as SpeechWindow;
    const Recognition = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Recognition) return notify(false, "This browser has no speech recognition. Use the typed box.");
    try {
      const r = current = new Recognition();
      const collect = collectSpeech(filter);
      r.lang = language();
      r.continuous = true;
      r.interimResults = true;
      r.onresult = event => {
        if (current !== r) return;
        lost = false;
        if (listening) notify(true, null);
        const { final, preview } = event.resultIndex === undefined ? collectSpeech(filter)(event) : collect(event);
        // stop() can deliver one last final result before the end event.
        words(final, listening ? preview : "");
      };
      r.onerror = ({ error }) => {
        if (current !== r || !listening) return;
        if (error === "no-speech") { lost = false; notify(true, null); return; }
        if (error === "network") {
          lost = true;
          notify(true, "No internet. Retrying automatically. Speech during this gap may be missing.");
        } else {
          current = undefined;
          notify(false, `Speech failed (${error}). Check microphone access or use the typed box.`);
        }
        words([], "");
      };
      r.onend = () => {
        if (current !== r) return;
        current = undefined;
        clearTimeout(timer);
        words([], "");
        if (!listening) return;
        if (lost) timer = setTimeout(run, 2000);
        else run();
      };
      notify(true, lastNote && lost ? lastNote : null);
      r.start();
    } catch {
      current = undefined;
      notify(false, "Speech could not start. Check microphone access or use the typed box.");
    }
  }
  function cancel() {
    clearTimeout(timer);
    const old = current;
    current = undefined;
    lost = false;
    if (listening) notify(false, null);
    if (old) {
      try { old.abort ? old.abort() : old.stop(); } catch { /* already stopped */ }
      words([], "");
    }
  }
  return {
    start() { if (!listening) { cancel(); run(); } },
    stop() {
      clearTimeout(timer);
      notify(false, null);
      words([], "");
      const r = current;
      if (!r) return;
      timer = setTimeout(() => { if (current === r) cancel(); }, 2000);
      try { r.stop(); } catch { cancel(); }
    },
    cancel,
  };
}
