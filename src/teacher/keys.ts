import type { Msg } from "../shared/messages";

const KEYS = ["Enter", "Backspace", "t", "n", "p", "m"];

// The teacher key for this press, or null. Keys are ignored while a text box or list has focus.
export function teacherKey(e: KeyboardEvent): string | null {
  const el = e.target as HTMLElement | null;
  if (e.ctrlKey || e.metaKey || e.altKey || (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && (el as HTMLInputElement).type !== "checkbox")) return null;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (!KEYS.includes(k)) return null;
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
