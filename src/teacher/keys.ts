import type { Msg } from "../shared/messages";

const KEYS = ["Enter", "Backspace", "t", "n", "p", "m", "h"];

// The teacher key for this press, "other" for any other key, or null. Keys are ignored while a text box has focus.
// "other" is only good for "press any key when you have seen this".
// A list (select) that gets a key is closed: an open list takes the keys itself. So the teacher keys work there too,
// and a letter such as T cannot jump the list to another lesson.
export function teacherKey(e: KeyboardEvent): string | null {
  const el = e.target as HTMLElement | null;
  if (e.ctrlKey || e.metaKey || e.altKey || e.key === "Shift" || (el && /^(INPUT|TEXTAREA)$/.test(el.tagName) && (el as HTMLInputElement).type !== "checkbox")) return null;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (!KEYS.includes(k)) return "other";
  e.preventDefault();
  return k;
}

// For the board and /stage: on /stage either side may have focus, so they pass the keys on.
export function forwardKeys() {
  const ch = new BroadcastChannel("dekho");
  const onKey = (e: KeyboardEvent) => { const k = teacherKey(e); if (k) ch.postMessage({ t: "key", key: k } satisfies Msg); };
  window.addEventListener("keydown", onKey);
  return () => { window.removeEventListener("keydown", onKey); ch.close(); };
}
